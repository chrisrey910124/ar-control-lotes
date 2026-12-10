package com.example.data.repository

import com.example.data.local.AppDatabase
import com.example.data.model.AdvisorCommission
import com.example.data.model.Client
import com.example.data.model.FinancingPlanResult
import com.example.data.model.Lot
import com.example.data.model.LotStatus
import com.example.data.model.Payment
import com.example.data.model.PaymentFrequency
import com.example.data.model.Project
import com.example.data.model.Quote
import com.example.data.model.Reservation
import com.example.data.model.Stage
import com.example.data.model.SyncStatus
import com.example.data.remote.ApiClient
import com.example.data.remote.ArControlLotesApiService
import com.example.data.remote.AtomicReservationRpcRequest
import com.example.data.remote.AtomicSaleRpcRequest
import com.example.data.remote.SyncBatchRequest
import com.example.data.remote.toDto
import com.example.data.remote.toEntity
import com.example.domain.calculator.FinancingEngine
import kotlinx.coroutines.Dispatchers
import kotlinx.coroutines.flow.Flow
import kotlinx.coroutines.flow.MutableStateFlow
import kotlinx.coroutines.flow.StateFlow
import kotlinx.coroutines.flow.asStateFlow
import kotlinx.coroutines.withContext

enum class CloudSyncState {
    IDLE,
    SYNCING,
    SYNCED,
    OFFLINE_CACHED,
    ERROR
}

/**
 * ARControlLotesRepository implements the OFFLINE-FIRST / CLOUD-SYNC architectural pattern.
 *
 * 1. Room acts exclusively as the High-Speed Local Cache.
 * 2. Network operations communicate with the Cloud REST API (Supabase / PostgreSQL ready).
 * 3. All entity operations record 'syncStatus' and 'lastUpdatedAt' timestamps.
 * 4. Offline mode allows uninterrupted field work, automatically queueing sync requests.
 */
class ARControlLotesRepository(
    private val database: AppDatabase,
    private val apiService: ArControlLotesApiService = ApiClient.apiService
) {

    private val projectDao = database.projectDao()
    private val stageDao = database.stageDao()
    private val lotDao = database.lotDao()
    private val clientDao = database.clientDao()
    private val quoteDao = database.quoteDao()
    private val paymentDao = database.paymentDao()
    private val reservationDao = database.reservationDao()
    private val advisorCommissionDao = database.advisorCommissionDao()

    private val _syncState = MutableStateFlow(CloudSyncState.IDLE)
    val syncState: StateFlow<CloudSyncState> = _syncState.asStateFlow()

    private val _lastSyncTimestamp = MutableStateFlow<Long>(System.currentTimeMillis())
    val lastSyncTimestamp: StateFlow<Long> = _lastSyncTimestamp.asStateFlow()

    // Reactive Local Cache Flows
    val allProjects: Flow<List<Project>> = projectDao.getAllProjects()
    val allLots: Flow<List<Lot>> = lotDao.getAllLots()
    val allClients: Flow<List<Client>> = clientDao.getAllClients()
    val allQuotes: Flow<List<Quote>> = quoteDao.getAllQuotes()
    val allPayments: Flow<List<Payment>> = paymentDao.getAllPayments()
    val allReservations: Flow<List<Reservation>> = reservationDao.getAllReservations()
    val allCommissions: Flow<List<AdvisorCommission>> = advisorCommissionDao.getAllCommissions()

    fun getLotsByStatus(status: LotStatus): Flow<List<Lot>> = lotDao.getLotsByStatus(status)
    fun getLotsByProject(projectId: Long): Flow<List<Lot>> = lotDao.getLotsByProject(projectId)
    fun getLotById(id: Long): Flow<Lot?> = lotDao.getLotById(id)
    suspend fun getLotByIdDirect(id: Long): Lot? = lotDao.getLotByIdDirect(id)

    /**
     * Formal lot booking with strict business rule validation and double-reservation prevention.
     */
    suspend fun createReservation(
        lotId: Long,
        clientId: Long,
        depositAmount: Double,
        advisorName: String = "ChrisRey91",
        paymentMethod: String = "TRANSFERENCIA",
        reference: String = "",
        notes: String = "",
        hasCreatePermission: Boolean = true
    ): Result<Reservation> = withContext(Dispatchers.IO) {
        if (!hasCreatePermission) {
            return@withContext Result.failure(SecurityException("Sin permiso para registrar apartados."))
        }
        val lot = lotDao.getLotByIdDirect(lotId)
            ?: return@withContext Result.failure(IllegalArgumentException("Lote no encontrado con ID $lotId"))

        // Rule 1: Double Reservation Prevention
        if (lot.status != LotStatus.AVAILABLE) {
            return@withContext Result.failure(
                IllegalStateException("El lote ${lot.blockNumber} ${lot.lotNumber} no está disponible. Estatus actual: ${lot.status.displayName}")
            )
        }

        // Rule 2: Minimum Required Deposit
        val minDeposit = 10000.0
        if (depositAmount < minDeposit) {
            return@withContext Result.failure(
                IllegalArgumentException("El monto mínimo de apartado es de $10,000.00 MXN (Ingresado: $depositAmount)")
            )
        }

        val client = clientDao.getClientByIdDirect(clientId)
        val clientName = client?.fullName ?: "Cliente Registrado"
        val clientPhone = client?.phone ?: ""

        val now = System.currentTimeMillis()
        val randomSuffix = (1000..9999).random()
        val resFolio = "RES-${now.toString().takeLast(5)}-$randomSuffix"
        val recFolio = "REC-${now.toString().takeLast(5)}-$randomSuffix"
        val comFolio = "COM-${now.toString().takeLast(5)}-$randomSuffix"

        // 1. Immediately update Lot in local cache to RESERVED (preventing simultaneous sales)
        lotDao.updateLotStatusWithSync(
            id = lotId,
            status = LotStatus.RESERVED,
            syncStatus = SyncStatus.PENDING_UPDATE,
            lastUpdated = now
        )

        // 2. Insert formal reservation record
        val reservation = Reservation(
            reservationFolio = resFolio,
            lotId = lotId,
            lotDescription = "${lot.blockNumber} ${lot.lotNumber} (${lot.areaM2} m²)",
            clientId = clientId,
            clientName = clientName,
            clientPhone = clientPhone,
            advisorName = advisorName,
            depositAmount = depositAmount,
            minRequiredDeposit = minDeposit,
            paymentMethod = paymentMethod,
            transactionReference = reference,
            reservationDate = now,
            expirationDate = now + (15L * 24 * 60 * 60 * 1000), // 15 días hábiles
            status = "ACTIVA",
            receiptFolio = recFolio,
            notes = notes,
            syncStatus = SyncStatus.PENDING_INSERT,
            lastUpdatedAt = now
        )
        val resId = reservationDao.insertReservation(reservation)
        val createdReservation = reservation.copy(id = resId)

        // 3. Generate initial Payment receipt for the deposit
        val payment = Payment(
            receiptFolio = recFolio,
            lotId = lotId,
            clientId = clientId,
            installmentNumber = 0,
            paymentConcept = "APARTADO",
            dueDate = now,
            paymentDate = now,
            amountDue = depositAmount,
            amountPaid = depositAmount,
            principalAmount = depositAmount,
            interestAmount = 0.0,
            status = "PAGADO",
            paymentMethod = paymentMethod,
            transactionReference = reference,
            notes = "Depósito de Apartado Formal para $resFolio",
            syncStatus = SyncStatus.PENDING_INSERT,
            lastUpdatedAt = now
        )
        paymentDao.insertPayment(payment)

        // 4. Generate Advisor Commission (3% del depósito o venta)
        val commissionRate = 3.0
        val commissionEarned = FinancingEngine.roundToTwoDecimals(depositAmount * (commissionRate / 100.0))
        val commission = AdvisorCommission(
            commissionFolio = comFolio,
            advisorName = advisorName,
            lotId = lotId,
            lotDescription = "${lot.blockNumber} ${lot.lotNumber}",
            clientId = clientId,
            clientName = clientName,
            concept = "APARTADO",
            baseAmount = depositAmount,
            commissionPercentage = commissionRate,
            commissionEarned = commissionEarned,
            status = "PENDIENTE",
            generatedDate = now,
            notes = "Comisión por Apartado Folio $resFolio",
            syncStatus = SyncStatus.PENDING_INSERT,
            lastUpdatedAt = now
        )
        advisorCommissionDao.insertCommission(commission)

        // 5. Cloud Sync Attempt (Background)
        try {
            _syncState.value = CloudSyncState.SYNCING
            val response = apiService.createReservation(createdReservation.toDto())
            if (response.isSuccessful) {
                reservationDao.updateReservation(createdReservation.copy(syncStatus = SyncStatus.SYNCED))
                _syncState.value = CloudSyncState.SYNCED
            } else {
                _syncState.value = CloudSyncState.OFFLINE_CACHED
            }
        } catch (e: Exception) {
            _syncState.value = CloudSyncState.OFFLINE_CACHED
        }

        return@withContext Result.success(createdReservation)
    }

    /**
     * Cancela un apartado conservando el historial (status = CANCELADA) y exige permiso + motivo obligatorio.
     */
    suspend fun cancelReservationWithReason(
        lotId: Long,
        reservationId: Long? = null,
        reason: String,
        hasCancelPermission: Boolean = true
    ): Result<Reservation> = withContext(Dispatchers.IO) {
        if (!hasCancelPermission) {
            return@withContext Result.failure(SecurityException("Sin permiso de cancelación (can_cancel) para liberar lotes."))
        }
        val cleanReason = reason.trim()
        if (cleanReason.length < 5) {
            return@withContext Result.failure(IllegalArgumentException("El motivo de cancelación debe tener al menos 5 caracteres."))
        }

        val activeRes = (if (reservationId != null) reservationDao.getReservationByIdDirect(reservationId) else null)
            ?: reservationDao.getActiveReservationForLot(lotId)
            ?: return@withContext Result.failure(IllegalStateException("No existe apartado activo para liberar en este lote."))

        val now = System.currentTimeMillis()
        val updatedRes = activeRes.copy(
            status = "CANCELADA",
            notes = "${activeRes.notes}\n[CANCELACIÓN]: $cleanReason".trim(),
            syncStatus = SyncStatus.PENDING_UPDATE,
            lastUpdatedAt = now
        )
        reservationDao.updateReservation(updatedRes)
        lotDao.updateLotStatusWithSync(
            id = lotId,
            status = LotStatus.AVAILABLE,
            syncStatus = SyncStatus.PENDING_UPDATE,
            lastUpdated = now
        )
        return@withContext Result.success(updatedRes)
    }

    /**
     * Convierte un lote disponible o apartado (solo por el MISMO cliente) en venta formal,
     * descontando el anticipo previo y generando corrida de pagos y comisión.
     */
    suspend fun createSaleFromLot(
        lotId: Long,
        clientId: Long,
        discountAmount: Double = 0.0,
        downPaymentPercentage: Double = 20.0,
        termCount: Int = 36,
        annualInterestRate: Double = 6.0,
        frequency: PaymentFrequency = PaymentFrequency.MENSUAL,
        advisorName: String = "ChrisRey91",
        hasCreatePermission: Boolean = true,
        hasAuthorizePermission: Boolean = false
    ): Result<FinancingPlanResult> = withContext(Dispatchers.IO) {
        if (!hasCreatePermission) {
            return@withContext Result.failure(SecurityException("Sin permiso para registrar ventas."))
        }
        val lot = lotDao.getLotByIdDirect(lotId)
            ?: return@withContext Result.failure(IllegalArgumentException("Lote no encontrado con ID $lotId"))

        if (lot.status == LotStatus.SOLD || lot.status == LotStatus.BLOCKED || lot.status == LotStatus.IN_PROCESS) {
            return@withContext Result.failure(
                IllegalStateException("El lote ${lot.blockNumber} ${lot.lotNumber} no se puede vender en estatus ${lot.status.displayName}.")
            )
        }

        val activeReservation = reservationDao.getActiveReservationForLot(lotId)
        if (lot.status == LotStatus.RESERVED || lot.status == LotStatus.PRE_RESERVED) {
            if (activeReservation != null && activeReservation.clientId != clientId) {
                return@withContext Result.failure(
                    IllegalStateException("El lote está apartado a nombre de otro cliente (${activeReservation.clientName}). Solo ese titular puede convertirlo a venta.")
                )
            }
        }

        val priorDeposit = if (activeReservation != null && activeReservation.clientId == clientId) {
            activeReservation.depositAmount
        } else 0.0

        val plan = FinancingEngine.calculatePlan(
            totalPrice = lot.listPrice,
            downPaymentPercentage = downPaymentPercentage,
            termMonths = termCount,
            annualInterestRate = annualInterestRate,
            discountAmount = discountAmount,
            priorDeposits = priorDeposit,
            frequency = frequency,
            canAuthorize = hasAuthorizePermission
        )

        if (!plan.authorizedValid) {
            return@withContext Result.failure(
                SecurityException(plan.authorizationWarning ?: "Descuento fuera de rango sin autorización.")
            )
        }

        val now = System.currentTimeMillis()
        val randomSuffix = (1000..9999).random()
        val client = clientDao.getClientByIdDirect(clientId)
        val clientName = client?.fullName ?: activeReservation?.clientName ?: "Cliente Comprador"

        if (activeReservation != null) {
            reservationDao.updateReservation(
                activeReservation.copy(
                    status = "CONVERTIDA",
                    syncStatus = SyncStatus.PENDING_UPDATE,
                    lastUpdatedAt = now
                )
            )
        }

        lotDao.updateLotStatusWithSync(
            id = lotId,
            status = LotStatus.SOLD,
            syncStatus = SyncStatus.PENDING_UPDATE,
            lastUpdated = now
        )

        if (plan.downPaymentAmount > 0.0) {
            paymentDao.insertPayment(
                Payment(
                    receiptFolio = "ENG-${now.toString().takeLast(5)}-$randomSuffix",
                    lotId = lotId,
                    clientId = clientId,
                    installmentNumber = 0,
                    paymentConcept = "ENGANCHE",
                    dueDate = now,
                    paymentDate = now,
                    amountDue = plan.downPaymentAmount,
                    amountPaid = plan.downPaymentAmount,
                    principalAmount = plan.downPaymentAmount,
                    interestAmount = 0.0,
                    status = "PAGADO",
                    paymentMethod = "TRANSFERENCIA",
                    transactionReference = "VTA-$randomSuffix",
                    notes = "Enganche formal de venta ${lot.blockNumber} ${lot.lotNumber}",
                    syncStatus = SyncStatus.PENDING_INSERT,
                    lastUpdatedAt = now
                )
            )
        }

        val commissionEarned = FinancingEngine.roundToTwoDecimals(plan.finalPrice * 0.03)
        advisorCommissionDao.insertCommission(
            AdvisorCommission(
                commissionFolio = "COM-${now.toString().takeLast(5)}-$randomSuffix",
                advisorName = advisorName,
                lotId = lotId,
                lotDescription = "${lot.blockNumber} ${lot.lotNumber}",
                clientId = clientId,
                clientName = clientName,
                concept = "VENTA",
                baseAmount = plan.finalPrice,
                commissionPercentage = 3.0,
                commissionEarned = commissionEarned,
                status = "PENDIENTE",
                generatedDate = now,
                notes = "Comisión de venta (${frequency.displayName})",
                syncStatus = SyncStatus.PENDING_INSERT,
                lastUpdatedAt = now
            )
        )

        try {
            apiService.createSaleAtomic(
                AtomicSaleRpcRequest(
                    p_lot_id = lotId.toString(),
                    p_client_id = clientId.toString(),
                    p_discount_amount = plan.discountAmount,
                    p_down_payment = plan.downPaymentAmount,
                    p_term_count = plan.termMonths,
                    p_annual_rate = plan.annualInterestRate,
                    p_frequency = plan.frequency.code,
                    p_advisor_name = advisorName
                )
            )
        } catch (_: Exception) {
            _syncState.value = CloudSyncState.OFFLINE_CACHED
        }

        return@withContext Result.success(plan)
    }

    /**
     * Registers a payment, preventing duplicate bank references and calculating advisor commissions.
     */
    suspend fun registerPaymentRecord(
        lotId: Long,
        clientId: Long,
        amount: Double,
        concept: String = "MENSUALIDAD", // MENSUALIDAD, ABONO_CAPITAL, ENGANCHE
        paymentMethod: String = "TRANSFERENCIA",
        reference: String = "",
        advisorName: String = "ChrisRey91",
        notes: String = "",
        hasCreatePermission: Boolean = true
    ): Result<Payment> = withContext(Dispatchers.IO) {
        if (!hasCreatePermission) {
            return@withContext Result.failure(SecurityException("Sin permiso para registrar cobros en caja."))
        }
        if (amount <= 0.0) {
            return@withContext Result.failure(IllegalArgumentException("El monto a registrar debe ser mayor a 0."))
        }
        val cleanRef = reference.trim()
        if (cleanRef.isNotEmpty()) {
            val existingRef = paymentDao.getPaymentByReference(lotId, cleanRef)
            if (existingRef != null) {
                return@withContext Result.failure(
                    IllegalStateException("Pago duplicado bloqueado: la referencia '$cleanRef' ya fue registrada en el recibo ${existingRef.receiptFolio}.")
                )
            }
        }

        val lot = lotDao.getLotByIdDirect(lotId)
        val client = clientDao.getClientByIdDirect(clientId)
        val now = System.currentTimeMillis()
        val randomSuffix = (1000..9999).random()
        val recFolio = "REC-${now.toString().takeLast(5)}-$randomSuffix"
        val comFolio = "COM-${now.toString().takeLast(5)}-$randomSuffix"

        val principalPart = if (concept == "ABONO_CAPITAL") amount else amount * 0.85
        val interestPart = if (concept == "ABONO_CAPITAL") 0.0 else amount * 0.15

        val payment = Payment(
            receiptFolio = recFolio,
            lotId = lotId,
            clientId = clientId,
            installmentNumber = 1,
            paymentConcept = concept,
            dueDate = now,
            paymentDate = now,
            amountDue = amount,
            amountPaid = amount,
            principalAmount = FinancingEngine.roundToTwoDecimals(principalPart),
            interestAmount = FinancingEngine.roundToTwoDecimals(interestPart),
            status = "PAGADO",
            paymentMethod = paymentMethod,
            transactionReference = reference,
            notes = notes.ifBlank { "Pago de $concept registrado" },
            syncStatus = SyncStatus.PENDING_INSERT,
            lastUpdatedAt = now
        )
        val paymentId = paymentDao.insertPayment(payment)
        val createdPayment = payment.copy(id = paymentId)

        // Commission calculation (2% sobre cobros ordinarios)
        val commissionEarned = FinancingEngine.roundToTwoDecimals(amount * 0.02)
        if (commissionEarned > 0.0) {
            val commission = AdvisorCommission(
                commissionFolio = comFolio,
                advisorName = advisorName,
                lotId = lotId,
                lotDescription = "${lot?.blockNumber ?: ""} ${lot?.lotNumber ?: ""}".trim(),
                clientId = clientId,
                clientName = client?.fullName ?: "Cliente",
                concept = concept,
                baseAmount = amount,
                commissionPercentage = 2.0,
                commissionEarned = commissionEarned,
                status = "PENDIENTE",
                generatedDate = now,
                notes = "Comisión por cobro de $concept ($recFolio)",
                syncStatus = SyncStatus.PENDING_INSERT,
                lastUpdatedAt = now
            )
            advisorCommissionDao.insertCommission(commission)
        }

        // Cloud sync attempt
        try {
            _syncState.value = CloudSyncState.SYNCING
            val response = apiService.registerPayment(createdPayment.toDto())
            if (response.isSuccessful) {
                paymentDao.updatePayment(createdPayment.copy(syncStatus = SyncStatus.SYNCED))
                _syncState.value = CloudSyncState.SYNCED
            } else {
                _syncState.value = CloudSyncState.OFFLINE_CACHED
            }
        } catch (e: Exception) {
            _syncState.value = CloudSyncState.OFFLINE_CACHED
        }

        return@withContext Result.success(createdPayment)
    }

    suspend fun liquidateCommission(id: Long) = withContext(Dispatchers.IO) {
        advisorCommissionDao.markCommissionAsLiquidated(id, System.currentTimeMillis())
    }

    suspend fun updateLotStatus(id: Long, status: LotStatus) = withContext(Dispatchers.IO) {
        val now = System.currentTimeMillis()
        lotDao.updateLotStatusWithSync(
            id = id,
            status = status,
            syncStatus = SyncStatus.PENDING_UPDATE,
            lastUpdated = now
        )

        try {
            _syncState.value = CloudSyncState.SYNCING
            val response = apiService.updateLotStatus(id, mapOf("status" to status.name))
            if (response.isSuccessful && response.body() != null) {
                lotDao.updateLotStatusWithSync(
                    id = id,
                    status = status,
                    syncStatus = SyncStatus.SYNCED,
                    lastUpdated = System.currentTimeMillis()
                )
                _syncState.value = CloudSyncState.SYNCED
            } else {
                _syncState.value = CloudSyncState.OFFLINE_CACHED
            }
        } catch (e: Exception) {
            _syncState.value = CloudSyncState.OFFLINE_CACHED
        }
    }

    suspend fun insertQuote(quote: Quote): Long = withContext(Dispatchers.IO) {
        val now = System.currentTimeMillis()
        val quoteWithSync = quote.copy(
            syncStatus = SyncStatus.PENDING_INSERT,
            lastUpdatedAt = now
        )
        val id = quoteDao.insertQuote(quoteWithSync)
        try {
            _syncState.value = CloudSyncState.SYNCING
            val response = apiService.createQuote(quoteWithSync.copy(id = id).let {
                com.example.data.remote.QuoteDto(
                    id = id,
                    quoteFolio = it.quoteFolio,
                    lotId = it.lotId,
                    lotDescription = it.lotDescription,
                    clientId = it.clientId,
                    clientName = it.clientName,
                    clientPhone = it.clientPhone,
                    areaM2 = it.areaM2,
                    pricePerM2 = it.pricePerM2,
                    totalPrice = it.totalPrice,
                    downPaymentPercentage = it.downPaymentPercentage,
                    downPaymentAmount = it.downPaymentAmount,
                    balanceToFinance = it.balanceToFinance,
                    termMonths = it.termMonths,
                    annualInterestRate = it.annualInterestRate,
                    monthlyPayment = it.monthlyPayment,
                    totalFinancedWithInterest = it.totalFinancedWithInterest,
                    totalInterestAmount = it.totalInterestAmount,
                    createdAt = it.createdAt,
                    validUntil = it.validUntil,
                    status = it.status,
                    notes = it.notes,
                    lastUpdatedAt = it.lastUpdatedAt
                )
            })
            if (response.isSuccessful) {
                quoteDao.updateQuote(quoteWithSync.copy(id = id, syncStatus = SyncStatus.SYNCED))
                _syncState.value = CloudSyncState.SYNCED
            } else {
                _syncState.value = CloudSyncState.OFFLINE_CACHED
            }
        } catch (e: Exception) {
            _syncState.value = CloudSyncState.OFFLINE_CACHED
        }
        id
    }

    suspend fun insertClient(client: Client): Long = withContext(Dispatchers.IO) {
        val now = System.currentTimeMillis()
        val clientWithSync = client.copy(
            syncStatus = SyncStatus.PENDING_INSERT,
            lastUpdatedAt = now
        )
        val id = clientDao.insertClient(clientWithSync)
        try {
            _syncState.value = CloudSyncState.SYNCING
            val response = apiService.createClient(
                com.example.data.remote.ClientDto(
                    id = id,
                    fullName = client.fullName,
                    phone = client.phone,
                    email = client.email,
                    identificationNumber = client.identificationNumber,
                    address = client.address,
                    notes = client.notes,
                    status = client.status,
                    assignedAdvisor = client.assignedAdvisor,
                    createdAt = client.createdAt,
                    lastUpdatedAt = now
                )
            )
            if (response.isSuccessful) {
                clientDao.updateClient(clientWithSync.copy(id = id, syncStatus = SyncStatus.SYNCED))
                _syncState.value = CloudSyncState.SYNCED
            } else {
                _syncState.value = CloudSyncState.OFFLINE_CACHED
            }
        } catch (e: Exception) {
            _syncState.value = CloudSyncState.OFFLINE_CACHED
        }
        id
    }

    suspend fun syncWithCloud(): Boolean = withContext(Dispatchers.IO) {
        _syncState.value = CloudSyncState.SYNCING
        try {
            val pendingLots = lotDao.getPendingSyncLots()
            val request = SyncBatchRequest(
                deviceId = "android-device-primary",
                lastSyncTimestamp = _lastSyncTimestamp.value,
                modifiedLots = pendingLots.map { it.toDto() }
            )

            val response = apiService.syncBatch(request)
            if (response.isSuccessful && response.body() != null) {
                val syncData = response.body()!!
                pendingLots.forEach { lot ->
                    lotDao.updateLot(lot.copy(syncStatus = SyncStatus.SYNCED))
                }
                syncData.updatedLots.forEach { dto ->
                    lotDao.insertLot(dto.toEntity(SyncStatus.SYNCED))
                }
                _lastSyncTimestamp.value = syncData.serverTimestamp
                _syncState.value = CloudSyncState.SYNCED
                return@withContext true
            } else {
                _syncState.value = CloudSyncState.OFFLINE_CACHED
                return@withContext false
            }
        } catch (e: Exception) {
            _syncState.value = CloudSyncState.OFFLINE_CACHED
            return@withContext false
        }
    }

    suspend fun seedInitialDataIfNeeded() = withContext(Dispatchers.IO) {
        if (projectDao.getProjectCount() > 0) return@withContext

        val now = System.currentTimeMillis()

        // 1. Project
        val projectId = projectDao.insertProject(
            Project(
                name = "Residencial Campestre Los Encinos",
                code = "RCL-01",
                description = "Desarrollo residencial campestre con amenidades premium, lago artificial y acceso controlado.",
                location = "Valle Real, Carretera Nacional Km 14.5",
                totalStages = 2,
                totalLots = 24,
                syncStatus = SyncStatus.SYNCED,
                lastUpdatedAt = now
            )
        )

        // 2. Stages
        val stage1Id = stageDao.insertStage(
            Stage(
                projectId = projectId,
                stageNumber = 1,
                name = "Etapa 1 - El Roble",
                totalLots = 16,
                isReleased = true
            )
        )

        val stage2Id = stageDao.insertStage(
            Stage(
                projectId = projectId,
                stageNumber = 2,
                name = "Etapa 2 - Los Cedros",
                totalLots = 8,
                isReleased = true
            )
        )

        // 3. Lots with absolute Canvas Layout Coordinates (all 6 official statuses)
        val sampleLots = mutableListOf<Lot>()
        val mzaAStatuses = listOf(
            LotStatus.AVAILABLE, LotStatus.AVAILABLE, LotStatus.RESERVED, LotStatus.PRE_RESERVED,
            LotStatus.SOLD, LotStatus.AVAILABLE, LotStatus.IN_PROCESS, LotStatus.BLOCKED
        )
        val lotWidth = 100f
        val lotHeight = 130f
        val lotSpacing = 8f

        for (i in 1..8) {
            val area = 200.0 + (i * 10.0)
            val priceM2 = 2800.0
            val listPrice = FinancingEngine.roundToTwoDecimals(area * priceM2)
            val cashPrice = FinancingEngine.roundToTwoDecimals(listPrice * 0.90)
            val posX = 80f + ((i - 1) * (lotWidth + lotSpacing))
            val posY = 100f

            sampleLots.add(
                Lot(
                    projectId = projectId,
                    stageId = stage1Id,
                    blockNumber = "MZA-A",
                    lotNumber = String.format("L-%02d", i),
                    areaM2 = area,
                    pricePerM2 = priceM2,
                    listPrice = listPrice,
                    cashPrice = cashPrice,
                    minDownPaymentPercentage = 10.0,
                    status = mzaAStatuses[i - 1],
                    northBoundary = "10.00 m con Calle Roble Norte",
                    southBoundary = "10.00 m con Andador Peatonal",
                    eastBoundary = "${area / 10.0} m con Lote ${i + 1}",
                    westBoundary = "${area / 10.0} m con Lote ${i - 1}",
                    features = if (i == 1 || i == 8) "Lote en Esquina con Doble Frente" else "Lote Regular Frente a Camellón Verde",
                    gridRow = 0,
                    gridCol = i - 1,
                    canvasX = posX,
                    canvasY = posY,
                    canvasWidth = lotWidth,
                    canvasHeight = lotHeight,
                    syncStatus = SyncStatus.SYNCED,
                    lastUpdatedAt = now
                )
            )
        }

        val mzaBStatuses = listOf(
            LotStatus.SOLD, LotStatus.AVAILABLE, LotStatus.AVAILABLE, LotStatus.RESERVED,
            LotStatus.AVAILABLE, LotStatus.SOLD, LotStatus.AVAILABLE, LotStatus.AVAILABLE
        )
        for (i in 1..8) {
            val area = 180.0 + (i * 15.0)
            val priceM2 = 2950.0
            val listPrice = FinancingEngine.roundToTwoDecimals(area * priceM2)
            val cashPrice = FinancingEngine.roundToTwoDecimals(listPrice * 0.90)
            val posX = 80f + ((i - 1) * (lotWidth + lotSpacing))
            val posY = 290f

            sampleLots.add(
                Lot(
                    projectId = projectId,
                    stageId = stage1Id,
                    blockNumber = "MZA-B",
                    lotNumber = String.format("L-%02d", i),
                    areaM2 = area,
                    pricePerM2 = priceM2,
                    listPrice = listPrice,
                    cashPrice = cashPrice,
                    minDownPaymentPercentage = 10.0,
                    status = mzaBStatuses[i - 1],
                    northBoundary = "11.00 m con Avenida Los Encinos",
                    southBoundary = "11.00 m con Parque Central y Lago",
                    eastBoundary = "${area / 11.0} m con Lote ${i + 1}",
                    westBoundary = "${area / 11.0} m con Lote ${i - 1}",
                    features = if (i == 4) "Vista Panorámica a la Cañada" else "Excelente Orientación Solar",
                    gridRow = 1,
                    gridCol = i - 1,
                    canvasX = posX,
                    canvasY = posY,
                    canvasWidth = lotWidth,
                    canvasHeight = lotHeight,
                    syncStatus = SyncStatus.SYNCED,
                    lastUpdatedAt = now
                )
            )
        }

        val mzaCStatuses = listOf(
            LotStatus.AVAILABLE, LotStatus.RESERVED, LotStatus.AVAILABLE, LotStatus.AVAILABLE,
            LotStatus.SOLD, LotStatus.AVAILABLE, LotStatus.BLOCKED, LotStatus.RESERVED
        )
        for (i in 1..8) {
            val area = 250.0 + (i * 10.0)
            val priceM2 = 3200.0
            val listPrice = FinancingEngine.roundToTwoDecimals(area * priceM2)
            val cashPrice = FinancingEngine.roundToTwoDecimals(listPrice * 0.90)
            val posX = 80f + ((i - 1) * (lotWidth + lotSpacing))
            val posY = 520f

            sampleLots.add(
                Lot(
                    projectId = projectId,
                    stageId = stage2Id,
                    blockNumber = "MZA-C",
                    lotNumber = String.format("L-%02d", i),
                    areaM2 = area,
                    pricePerM2 = priceM2,
                    listPrice = listPrice,
                    cashPrice = cashPrice,
                    minDownPaymentPercentage = 15.0,
                    status = mzaCStatuses[i - 1],
                    northBoundary = "12.00 m con Parque Central y Casa Club",
                    southBoundary = "12.00 m con Boulevard Principal",
                    eastBoundary = "${area / 12.0} m con Lote ${i + 1}",
                    westBoundary = "${area / 12.0} m con Lote ${i - 1}",
                    features = "Frente a Parque Central y Casa Club",
                    gridRow = 2,
                    gridCol = i - 1,
                    canvasX = posX,
                    canvasY = posY,
                    canvasWidth = lotWidth,
                    canvasHeight = lotHeight,
                    syncStatus = SyncStatus.SYNCED,
                    lastUpdatedAt = now
                )
            )
        }

        lotDao.insertLots(sampleLots)

        // 4. Clients / Prospects
        val client1Id = clientDao.insertClient(
            Client(
                fullName = "Ing. Fernando Morales Rivera",
                phone = "81 8392 4410",
                email = "fernando.morales@correo.com",
                identificationNumber = "MORF801124HNL",
                address = "Av. Bosques del Valle 402, San Pedro Garza García",
                notes = "Interesado en lote MZA-A L-03. Busca plan a 36 meses.",
                status = "CLIENTE_ACTIVO",
                assignedAdvisor = "ChrisRey91",
                syncStatus = SyncStatus.SYNCED,
                lastUpdatedAt = now
            )
        )

        val client2Id = clientDao.insertClient(
            Client(
                fullName = "Dra. Sofía Alarcón Treviño",
                phone = "81 1204 8839",
                email = "sofia.alarcon@clinica.mx",
                identificationNumber = "AATS860514MDF",
                address = "Calle Mirador 1820, Col. Obispado, Monterrey",
                notes = "Compradora de contado lote MZA-B L-01. Escrituración en proceso.",
                status = "CLIENTE_ACTIVO",
                assignedAdvisor = "ChrisRey91",
                syncStatus = SyncStatus.SYNCED,
                lastUpdatedAt = now
            )
        )

        // 5. Initial Active Reservation for MZA-A L-03
        val lotMzaA03 = sampleLots.firstOrNull { it.blockNumber == "MZA-A" && it.lotNumber == "L-03" }
        if (lotMzaA03 != null) {
            reservationDao.insertReservation(
                Reservation(
                    reservationFolio = "RES-2026-001",
                    lotId = 3L,
                    lotDescription = "${lotMzaA03.blockNumber} ${lotMzaA03.lotNumber} (${lotMzaA03.areaM2} m²)",
                    clientId = client1Id,
                    clientName = "Ing. Fernando Morales Rivera",
                    clientPhone = "81 8392 4410",
                    advisorName = "ChrisRey91",
                    depositAmount = 25000.0,
                    minRequiredDeposit = 10000.0,
                    paymentMethod = "TRANSFERENCIA",
                    transactionReference = "SPEI-BANORTE-881293",
                    reservationDate = now - (2L * 24 * 60 * 60 * 1000),
                    expirationDate = now + (13L * 24 * 60 * 60 * 1000),
                    status = "ACTIVA",
                    receiptFolio = "REC-2026-001",
                    notes = "Apartado formal con 15 días de vigencia para firma de contrato",
                    syncStatus = SyncStatus.SYNCED,
                    lastUpdatedAt = now
                )
            )

            advisorCommissionDao.insertCommission(
                AdvisorCommission(
                    commissionFolio = "COM-2026-001",
                    advisorName = "ChrisRey91",
                    lotId = 3L,
                    lotDescription = "${lotMzaA03.blockNumber} ${lotMzaA03.lotNumber}",
                    clientId = client1Id,
                    clientName = "Ing. Fernando Morales Rivera",
                    concept = "APARTADO",
                    baseAmount = 25000.0,
                    commissionPercentage = 3.0,
                    commissionEarned = 750.0,
                    status = "LIQUIDADA",
                    generatedDate = now - (2L * 24 * 60 * 60 * 1000),
                    paidDate = now - (1L * 24 * 60 * 60 * 1000),
                    notes = "Comisión pagada en quincena",
                    syncStatus = SyncStatus.SYNCED,
                    lastUpdatedAt = now
                )
            )
        }

        // 6. Initial Payment Records
        paymentDao.insertPayment(
            Payment(
                receiptFolio = "REC-2026-001",
                lotId = 3L,
                clientId = client1Id,
                installmentNumber = 0,
                paymentConcept = "APARTADO",
                dueDate = now - (2L * 24 * 60 * 60 * 1000),
                paymentDate = now - (2L * 24 * 60 * 60 * 1000),
                amountDue = 25000.0,
                amountPaid = 25000.0,
                principalAmount = 25000.0,
                interestAmount = 0.0,
                status = "PAGADO",
                paymentMethod = "TRANSFERENCIA",
                transactionReference = "SPEI-BANORTE-881293",
                notes = "Depósito de Apartado Lote MZA-A L-03",
                syncStatus = SyncStatus.SYNCED,
                lastUpdatedAt = now
            )
        )

        paymentDao.insertPayment(
            Payment(
                receiptFolio = "REC-2026-002",
                lotId = 9L,
                clientId = client2Id,
                installmentNumber = 0,
                paymentConcept = "LIQUIDACION_CONTADO",
                dueDate = now - (5L * 24 * 60 * 60 * 1000),
                paymentDate = now - (4L * 24 * 60 * 60 * 1000),
                amountDue = 517050.0,
                amountPaid = 517050.0,
                principalAmount = 517050.0,
                interestAmount = 0.0,
                status = "PAGADO",
                paymentMethod = "TRANSFERENCIA",
                transactionReference = "SPEI-BBVA-994821",
                notes = "Pago de Contado con 10% Descuento Aplicado",
                syncStatus = SyncStatus.SYNCED,
                lastUpdatedAt = now
            )
        )
    }
}
