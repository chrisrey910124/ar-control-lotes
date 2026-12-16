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
import com.example.domain.map.LotGpsHelper
import kotlinx.coroutines.Dispatchers
import kotlinx.coroutines.flow.Flow
import kotlinx.coroutines.flow.MutableStateFlow
import kotlinx.coroutines.flow.StateFlow
import kotlinx.coroutines.flow.asStateFlow
import kotlinx.coroutines.flow.first
import kotlinx.coroutines.withContext

enum class CloudSyncState {
    IDLE,
    SYNCING,
    SYNCED,
    OFFLINE_CACHED,
    ERROR
}

data class SyncConflictRecord(
    val id: String,
    val lotId: Long,
    val lotLabel: String,
    val localClientName: String,
    val localStatus: String,
    val cloudClientName: String,
    val cloudStatus: String,
    val cloudPayloadStatus: LotStatus,
    val detectedAtMillis: Long = System.currentTimeMillis(),
    val localClientHint: String = "",
    val cloudUpdatedAt: String = ""
)

data class CollectionSweepSummary(
    val overdueLotIds: Set<Long>,
    val overdueCount: Int,
    val totalMoratory: Double,
    val releasedReservationsCount: Int,
    val releasedLotLabels: List<String>
)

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

    fun setCloudSyncState(state: CloudSyncState) {
        _syncState.value = state
    }

    private val _lastSyncTimestamp = MutableStateFlow<Long>(System.currentTimeMillis())
    val lastSyncTimestamp: StateFlow<Long> = _lastSyncTimestamp.asStateFlow()

    private val _syncConflicts = MutableStateFlow<List<SyncConflictRecord>>(emptyList())
    val syncConflicts: StateFlow<List<SyncConflictRecord>> = _syncConflicts.asStateFlow()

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
        advisorName: String = "",
        paymentMethod: String = "TRANSFERENCIA",
        reference: String = "",
        notes: String = "",
        validityDays: Int = 15,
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
            expirationDate = now + (validityDays.coerceIn(1, 30).toLong() * 24L * 60 * 60 * 1000),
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
                lotDao.updateLotStatusWithSync(
                    id = lotId,
                    status = LotStatus.RESERVED,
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
        try {
            _syncState.value = CloudSyncState.SYNCING
            val response = apiService.updateLotStatus(lotId, mapOf("status" to LotStatus.AVAILABLE.name))
            if (response.isSuccessful) {
                lotDao.updateLotStatusWithSync(
                    id = lotId,
                    status = LotStatus.AVAILABLE,
                    syncStatus = SyncStatus.SYNCED,
                    lastUpdated = System.currentTimeMillis()
                )
                reservationDao.updateReservation(updatedRes.copy(syncStatus = SyncStatus.SYNCED))
                _syncState.value = CloudSyncState.SYNCED
            } else {
                _syncState.value = CloudSyncState.OFFLINE_CACHED
            }
        } catch (_: Exception) {
            _syncState.value = CloudSyncState.OFFLINE_CACHED
        }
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
        advisorName: String = "",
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
            _syncState.value = CloudSyncState.SYNCING
            val response = apiService.createSaleAtomic(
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
            if (response.isSuccessful) {
                lotDao.updateLotStatusWithSync(
                    id = lotId,
                    status = LotStatus.SOLD,
                    syncStatus = SyncStatus.SYNCED,
                    lastUpdated = System.currentTimeMillis()
                )
                _syncState.value = CloudSyncState.SYNCED
            } else {
                _syncState.value = CloudSyncState.OFFLINE_CACHED
            }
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
        advisorName: String = "",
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
            val pendingIds = pendingLots.map { it.id }.toSet()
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
                    val localLot = lotDao.getLotByIdDirect(dto.id)
                    val incomingTimestamp = maxOf(dto.lastUpdatedAt, syncData.serverTimestamp)
                    val cloudStatus = try { LotStatus.valueOf(dto.status) } catch (_: Exception) { LotStatus.AVAILABLE }
                    if (pendingIds.contains(dto.id) && localLot != null && cloudStatus != localLot.status) {
                        val activeRes = reservationDao.getActiveReservationForLot(dto.id)
                        val conflict = SyncConflictRecord(
                            id = "CONF-${dto.id}-${System.currentTimeMillis()}",
                            lotId = dto.id,
                            lotLabel = "${localLot.blockNumber} ${localLot.lotNumber}",
                            localClientName = activeRes?.clientName ?: "Operación local",
                            localStatus = localLot.status.displayName,
                            cloudClientName = "Registro remoto sincronizado",
                            cloudStatus = cloudStatus.displayName,
                            cloudPayloadStatus = cloudStatus
                        )
                        _syncConflicts.value = _syncConflicts.value.filterNot { it.lotId == dto.id } + conflict
                    } else if (!pendingIds.contains(dto.id) && shouldAcceptCloudLotUpdate(localLot, incomingTimestamp)) {
                        lotDao.insertLot(dto.toEntity(SyncStatus.SYNCED))
                    }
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

    suspend fun resolveSyncConflict(conflictId: String, keepLocal: Boolean): Boolean = withContext(Dispatchers.IO) {
        val conflict = _syncConflicts.value.firstOrNull { it.id == conflictId } ?: return@withContext false
        val lot = lotDao.getLotByIdDirect(conflict.lotId)
        val now = System.currentTimeMillis()
        if (lot != null) {
            if (keepLocal) {
                lotDao.updateLotStatusWithSync(
                    id = lot.id,
                    status = lot.status,
                    syncStatus = SyncStatus.PENDING_UPDATE,
                    lastUpdated = now
                )
            } else {
                lotDao.updateLotStatusWithSync(
                    id = lot.id,
                    status = conflict.cloudPayloadStatus,
                    syncStatus = SyncStatus.SYNCED,
                    lastUpdated = now
                )
                val activeRes = reservationDao.getActiveReservationForLot(lot.id)
                if (activeRes != null) {
                    val existingClient = clientDao.getClientByIdDirect(activeRes.clientId)
                    if (existingClient != null) {
                        clientDao.updateClient(
                            existingClient.copy(
                                status = "SEGUIMIENTO_CONFLICTO",
                                notes = "${existingClient.notes}\n[CONFLICTO SINCRONIZACIÓN]: Prioridad otorgada a nube en ${conflict.lotLabel}".trim(),
                                lastUpdatedAt = now
                            )
                        )
                    }
                }
            }
        }
        _syncConflicts.value = _syncConflicts.value.filterNot { it.id == conflictId }
        true
    }

    suspend fun runAutomatedCollectionAndExpirationSweep(graceDays: Int = 5): CollectionSweepSummary = withContext(Dispatchers.IO) {
        val now = System.currentTimeMillis()
        val reservations = reservationDao.getAllReservations().first()
        var releasedCount = 0
        val releasedLabels = mutableListOf<String>()

        reservations.filter { it.status == "ACTIVA" && it.expirationDate > 0L && it.expirationDate < now }
            .forEach { res ->
                val lot = lotDao.getLotByIdDirect(res.lotId)
                if (lot != null && lot.status != LotStatus.SOLD) {
                    reservationDao.updateReservation(
                        res.copy(
                            status = "VENCIDA",
                            notes = "${res.notes}\n[AUTO-LIBERADO]: Vigencia expirada automáticamente".trim(),
                            syncStatus = SyncStatus.PENDING_UPDATE,
                            lastUpdatedAt = now
                        )
                    )
                    lotDao.updateLotStatusWithSync(
                        id = lot.id,
                        status = LotStatus.AVAILABLE,
                        syncStatus = SyncStatus.PENDING_UPDATE,
                        lastUpdated = now
                    )
                    releasedCount++
                    releasedLabels.add("${lot.blockNumber} ${lot.lotNumber}")
                }
            }

        val allPays = paymentDao.getAllPayments().first()
        val overdueIds = mutableSetOf<Long>()
        var overdueCount = 0
        var totalMoratory = 0.0

        allPays.filter { it.status != "PAGADO" && it.amountDue > it.amountPaid }
            .forEach { pay ->
                val pending = (pay.amountDue - pay.amountPaid).coerceAtLeast(0.0)
                val mor = FinancingEngine.calculateMoratoryInterest(
                    overdueBalance = pending,
                    dueDateMillis = pay.dueDate,
                    referenceDateMillis = now,
                    graceDays = graceDays
                )
                if (mor.isOverdue) {
                    overdueIds.add(pay.lotId)
                    overdueCount++
                    totalMoratory = FinancingEngine.roundToTwoDecimals(totalMoratory + mor.moratoryInterest)
                }
            }

        CollectionSweepSummary(
            overdueLotIds = overdueIds,
            overdueCount = overdueCount,
            totalMoratory = totalMoratory,
            releasedReservationsCount = releasedCount,
            releasedLotLabels = releasedLabels
        )
    }

    suspend fun updateLotGps(lotId: Long, lat: Double, lng: Double): Boolean = withContext(Dispatchers.IO) {
        val lot = lotDao.getLotByIdDirect(lotId) ?: return@withContext false
        val now = System.currentTimeMillis()
        val updatedLot = lot.copy(
            features = LotGpsHelper.withGps(lot.features, lat, lng),
            syncStatus = SyncStatus.PENDING_UPDATE,
            lastUpdatedAt = now
        )
        lotDao.updateLot(updatedLot)
        try {
            _syncState.value = CloudSyncState.SYNCING
            val response = apiService.syncBatch(
                SyncBatchRequest(
                    deviceId = "android-device-primary",
                    lastSyncTimestamp = _lastSyncTimestamp.value,
                    modifiedLots = listOf(updatedLot.toDto())
                )
            )
            if (response.isSuccessful) {
                lotDao.updateLot(updatedLot.copy(syncStatus = SyncStatus.SYNCED))
                _syncState.value = CloudSyncState.SYNCED
            } else {
                _syncState.value = CloudSyncState.OFFLINE_CACHED
            }
        } catch (_: Exception) {
            _syncState.value = CloudSyncState.OFFLINE_CACHED
        }
        true
    }

    suspend fun createProjectWithStage(
        name: String,
        code: String,
        description: String,
        location: String,
        stageName: String = "Etapa 1"
    ): Pair<Long, Long> = withContext(Dispatchers.IO) {
        val now = System.currentTimeMillis()
        val projectId = projectDao.insertProject(
            Project(
                name = name.trim(),
                code = code.trim().uppercase(),
                description = description.trim(),
                location = location.trim(),
                totalStages = 1,
                totalLots = 0,
                syncStatus = SyncStatus.PENDING_INSERT,
                lastUpdatedAt = now
            )
        )
        val stageId = stageDao.insertStage(
            Stage(
                projectId = projectId,
                stageNumber = 1,
                name = stageName.trim().ifBlank { "Etapa 1" },
                totalLots = 0,
                isReleased = true
            )
        )
        projectId to stageId
    }

    suspend fun bulkImportLots(
        projectId: Long,
        lotsToInsert: List<Lot>
    ): Int = withContext(Dispatchers.IO) {
        if (lotsToInsert.isEmpty()) return@withContext 0
        val now = System.currentTimeMillis()
        val normalized = lotsToInsert.map { lot ->
            lot.copy(
                projectId = projectId,
                syncStatus = SyncStatus.PENDING_INSERT,
                lastUpdatedAt = now
            )
        }
        lotDao.insertLots(normalized)
        val existingProject = projectDao.getProjectByIdDirect(projectId)
        if (existingProject != null) {
            projectDao.updateProject(
                existingProject.copy(
                    totalLots = existingProject.totalLots + normalized.size,
                    lastUpdatedAt = now,
                    syncStatus = SyncStatus.PENDING_UPDATE
                )
            )
        }
        normalized.size
    }

    suspend fun updateProject(project: Project) = withContext(Dispatchers.IO) {
        projectDao.updateProject(project.copy(lastUpdatedAt = System.currentTimeMillis(), syncStatus = SyncStatus.PENDING_UPDATE))
    }

    suspend fun deleteProject(project: Project) = withContext(Dispatchers.IO) {
        projectDao.deleteProject(project)
    }

    suspend fun reassignClientAdvisor(clientId: Long, newAdvisor: String): Boolean = withContext(Dispatchers.IO) {
        val client = clientDao.getClientByIdDirect(clientId) ?: return@withContext false
        clientDao.updateClient(
            client.copy(
                assignedAdvisor = newAdvisor.trim(),
                lastUpdatedAt = System.currentTimeMillis(),
                syncStatus = SyncStatus.PENDING_UPDATE
            )
        )
        true
    }

    /**
     * Cero datos ficticios: el sistema arranca limpio hasta que el usuario cree su proyecto
     * o importe inventario real desde Supabase o archivo local.
     */
    suspend fun seedInitialDataIfNeeded() {
        // Deliberadamente vacío: 0 proyectos, 0 lotes, 0 clientes y 0 cobros ficticios.
    }

    companion object {
        fun shouldAcceptCloudLotUpdate(localLot: Lot?, incomingTimestamp: Long): Boolean {
            if (localLot == null) return true
            if (localLot.syncStatus != SyncStatus.SYNCED) return false
            if (incomingTimestamp > 0L && localLot.lastUpdatedAt > incomingTimestamp) return false
            return true
        }
    }
}
