package com.example.data.remote

import com.example.data.model.AdvisorCommission
import com.example.data.model.Client
import com.example.data.model.Lot
import com.example.data.model.LotStatus
import com.example.data.model.Payment
import com.example.data.model.Project
import com.example.data.model.Quote
import com.example.data.model.Reservation
import com.example.data.model.SyncStatus

data class ProjectDto(
    val id: Long,
    val name: String,
    val code: String,
    val description: String,
    val location: String,
    val totalStages: Int,
    val totalLots: Int,
    val createdAt: Long,
    val lastUpdatedAt: Long
)

data class LotDto(
    val id: Long,
    val projectId: Long,
    val stageId: Long,
    val blockNumber: String,
    val lotNumber: String,
    val areaM2: Double,
    val pricePerM2: Double,
    val listPrice: Double,
    val cashPrice: Double,
    val minDownPaymentPercentage: Double,
    val status: String,
    val northBoundary: String,
    val southBoundary: String,
    val eastBoundary: String,
    val westBoundary: String,
    val features: String,
    val gridRow: Int,
    val gridCol: Int,
    val canvasX: Float,
    val canvasY: Float,
    val canvasWidth: Float,
    val canvasHeight: Float,
    val notes: String,
    val lastUpdatedAt: Long
)

data class ClientDto(
    val id: Long,
    val fullName: String,
    val phone: String,
    val email: String,
    val identificationNumber: String,
    val address: String,
    val notes: String,
    val status: String,
    val assignedAdvisor: String,
    val createdAt: Long,
    val lastUpdatedAt: Long
)

data class QuoteDto(
    val id: Long,
    val quoteFolio: String,
    val lotId: Long?,
    val lotDescription: String,
    val clientId: Long?,
    val clientName: String,
    val clientPhone: String,
    val areaM2: Double,
    val pricePerM2: Double,
    val totalPrice: Double,
    val downPaymentPercentage: Double,
    val downPaymentAmount: Double,
    val balanceToFinance: Double,
    val termMonths: Int,
    val annualInterestRate: Double,
    val monthlyPayment: Double,
    val totalFinancedWithInterest: Double,
    val totalInterestAmount: Double,
    val createdAt: Long,
    val validUntil: Long,
    val status: String,
    val notes: String,
    val lastUpdatedAt: Long
)

data class ReservationDto(
    val id: Long,
    val reservationFolio: String,
    val lotId: Long,
    val lotDescription: String,
    val clientId: Long,
    val clientName: String,
    val clientPhone: String,
    val advisorName: String,
    val depositAmount: Double,
    val minRequiredDeposit: Double,
    val paymentMethod: String,
    val transactionReference: String,
    val reservationDate: Long,
    val expirationDate: Long,
    val status: String,
    val receiptFolio: String,
    val notes: String,
    val lastUpdatedAt: Long
)

data class PaymentDto(
    val id: Long,
    val receiptFolio: String,
    val lotId: Long,
    val clientId: Long,
    val installmentNumber: Int,
    val paymentConcept: String,
    val dueDate: Long,
    val paymentDate: Long?,
    val amountDue: Double,
    val amountPaid: Double,
    val principalAmount: Double,
    val interestAmount: Double,
    val penaltyFee: Double,
    val status: String,
    val paymentMethod: String,
    val transactionReference: String,
    val notes: String,
    val lastUpdatedAt: Long
)

data class AdvisorCommissionDto(
    val id: Long,
    val commissionFolio: String,
    val advisorName: String,
    val lotId: Long,
    val lotDescription: String,
    val clientId: Long,
    val clientName: String,
    val concept: String,
    val baseAmount: Double,
    val commissionPercentage: Double,
    val commissionEarned: Double,
    val status: String,
    val generatedDate: Long,
    val paidDate: Long?,
    val notes: String,
    val lastUpdatedAt: Long
)

data class SyncBatchRequest(
    val deviceId: String,
    val lastSyncTimestamp: Long,
    val modifiedLots: List<LotDto> = emptyList(),
    val modifiedClients: List<ClientDto> = emptyList(),
    val modifiedQuotes: List<QuoteDto> = emptyList(),
    val modifiedReservations: List<ReservationDto> = emptyList(),
    val modifiedPayments: List<PaymentDto> = emptyList()
)

data class SyncBatchResponse(
    val serverTimestamp: Long,
    val success: Boolean,
    val updatedProjects: List<ProjectDto> = emptyList(),
    val updatedLots: List<LotDto> = emptyList(),
    val updatedClients: List<ClientDto> = emptyList(),
    val updatedQuotes: List<QuoteDto> = emptyList(),
    val updatedReservations: List<ReservationDto> = emptyList(),
    val updatedPayments: List<PaymentDto> = emptyList(),
    val updatedCommissions: List<AdvisorCommissionDto> = emptyList()
)

data class AtomicReservationRpcRequest(
    val p_lot_id: String,
    val p_client_id: String,
    val p_amount: Double,
    val p_payment_method: String,
    val p_advisor_name: String,
    val p_notes: String = ""
)

data class AtomicSaleRpcRequest(
    val p_lot_id: String,
    val p_client_id: String,
    val p_discount_amount: Double,
    val p_down_payment: Double,
    val p_term_count: Int,
    val p_annual_rate: Double,
    val p_frequency: String,
    val p_advisor_name: String
)

data class AtomicPaymentRpcRequest(
    val p_sale_id: String,
    val p_amount: Double,
    val p_payment_method: String,
    val p_bank_reference: String,
    val p_concept: String
)

data class RpcActionResponse(
    val ok: Boolean = false,
    val folio: String? = null,
    val message: String? = null,
    val error: String? = null
)

// Mapping extensions
fun Lot.toDto(): LotDto = LotDto(
    id = id,
    projectId = projectId,
    stageId = stageId,
    blockNumber = blockNumber,
    lotNumber = lotNumber,
    areaM2 = areaM2,
    pricePerM2 = pricePerM2,
    listPrice = listPrice,
    cashPrice = cashPrice,
    minDownPaymentPercentage = minDownPaymentPercentage,
    status = status.name,
    northBoundary = northBoundary,
    southBoundary = southBoundary,
    eastBoundary = eastBoundary,
    westBoundary = westBoundary,
    features = features,
    gridRow = gridRow,
    gridCol = gridCol,
    canvasX = canvasX,
    canvasY = canvasY,
    canvasWidth = canvasWidth,
    canvasHeight = canvasHeight,
    notes = notes,
    lastUpdatedAt = lastUpdatedAt
)

fun LotDto.toEntity(syncStatus: SyncStatus = SyncStatus.SYNCED): Lot = Lot(
    id = id,
    projectId = projectId,
    stageId = stageId,
    blockNumber = blockNumber,
    lotNumber = lotNumber,
    areaM2 = areaM2,
    pricePerM2 = pricePerM2,
    listPrice = listPrice,
    cashPrice = cashPrice,
    minDownPaymentPercentage = minDownPaymentPercentage,
    status = LotStatus.fromRaw(status),
    northBoundary = northBoundary,
    southBoundary = southBoundary,
    eastBoundary = eastBoundary,
    westBoundary = westBoundary,
    features = features,
    gridRow = gridRow,
    gridCol = gridCol,
    canvasX = canvasX,
    canvasY = canvasY,
    canvasWidth = canvasWidth,
    canvasHeight = canvasHeight,
    notes = notes,
    syncStatus = syncStatus,
    lastUpdatedAt = lastUpdatedAt
)

fun Reservation.toDto(): ReservationDto = ReservationDto(
    id = id,
    reservationFolio = reservationFolio,
    lotId = lotId,
    lotDescription = lotDescription,
    clientId = clientId,
    clientName = clientName,
    clientPhone = clientPhone,
    advisorName = advisorName,
    depositAmount = depositAmount,
    minRequiredDeposit = minRequiredDeposit,
    paymentMethod = paymentMethod,
    transactionReference = transactionReference,
    reservationDate = reservationDate,
    expirationDate = expirationDate,
    status = status,
    receiptFolio = receiptFolio,
    notes = notes,
    lastUpdatedAt = lastUpdatedAt
)

fun Payment.toDto(): PaymentDto = PaymentDto(
    id = id,
    receiptFolio = receiptFolio,
    lotId = lotId,
    clientId = clientId,
    installmentNumber = installmentNumber,
    paymentConcept = paymentConcept,
    dueDate = dueDate,
    paymentDate = paymentDate,
    amountDue = amountDue,
    amountPaid = amountPaid,
    principalAmount = principalAmount,
    interestAmount = interestAmount,
    penaltyFee = penaltyFee,
    status = status,
    paymentMethod = paymentMethod,
    transactionReference = transactionReference,
    notes = notes,
    lastUpdatedAt = lastUpdatedAt
)
