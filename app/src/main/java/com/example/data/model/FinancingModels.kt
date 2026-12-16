package com.example.data.model

enum class PaymentFrequency(
    val code: String,
    val displayName: String,
    val periodsPerYear: Int
) {
    MENSUAL("MENSUAL", "Mensual", 12),
    QUINCENAL("QUINCENAL", "Quincenal", 24),
    SEMANAL("SEMANAL", "Semanal", 52)
}

data class AmortizationItem(
    val installmentNumber: Int,
    val initialBalance: Double,
    val monthlyPayment: Double,
    val principalPayment: Double, // Amortización a Capital
    val interestPayment: Double,  // Interés ordinario
    val finalBalance: Double      // Saldo insoluto final
)

data class FinancingPlanResult(
    val totalPrice: Double,
    val downPaymentPercentage: Double,
    val downPaymentAmount: Double,
    val financedBalance: Double,
    val termMonths: Int,
    val annualInterestRate: Double,
    val monthlyInterestRate: Double,
    val fixedMonthlyPayment: Double,
    val totalInterest: Double,
    val totalAmountPaid: Double,
    val cashDiscountPercentage: Double = 0.0,
    val cashDiscountedPrice: Double = totalPrice,
    val amortizationSchedule: List<AmortizationItem> = emptyList(),
    val discountAmount: Double = 0.0,
    val priorDeposits: Double = 0.0,
    val finalPrice: Double = totalPrice,
    val frequency: PaymentFrequency = PaymentFrequency.MENSUAL,
    val authorizedValid: Boolean = true,
    val authorizationWarning: String? = null
)

data class FinancingPreset(
    val termMonths: Int,
    val title: String,
    val annualRatePercentage: Double,
    val isPromotional: Boolean = false,
    val badge: String = ""
)

data class MoratoryInterestResult(
    val daysLate: Int,
    val moratoryInterest: Double,
    val isOverdue: Boolean,
    val graceDays: Int = 0,
    val withinGracePeriod: Boolean = false
)

enum class DebtRestructuringMode(
    val code: String,
    val displayName: String
) {
    REDUCE_PAYMENT("REDUCE_PAYMENT", "Reducir Mensualidad"),
    REDUCE_TERM("REDUCE_TERM", "Reducir Plazo")
}

data class DebtRestructuringResult(
    val mode: DebtRestructuringMode,
    val previousDebt: Double,
    val overdueMoratory: Double,
    val capitalPrepayment: Double,
    val newFinancedBalance: Double,
    val previousTermCount: Int,
    val newTermCount: Int,
    val previousInstallment: Double,
    val newInstallment: Double,
    val termSaved: Int,
    val paymentDelta: Double,
    val totalInterest: Double,
    val totalToPay: Double,
    val frequency: PaymentFrequency,
    val annualRate: Double,
    val schedule: List<AmortizationItem>
)
