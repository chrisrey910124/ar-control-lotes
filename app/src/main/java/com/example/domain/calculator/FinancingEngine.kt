package com.example.domain.calculator

import com.example.data.model.AmortizationItem
import com.example.data.model.FinancingPlanResult
import com.example.data.model.FinancingPreset
import com.example.data.model.MoratoryInterestResult
import com.example.data.model.PaymentFrequency
import kotlin.math.floor
import kotlin.math.pow
import kotlin.math.round

object FinancingEngine {

    val STANDARD_PRESETS = listOf(
        FinancingPreset(termMonths = 12, title = "12 Meses", annualRatePercentage = 0.0, isPromotional = true, badge = "0% Interés"),
        FinancingPreset(termMonths = 24, title = "24 Meses", annualRatePercentage = 0.0, isPromotional = true, badge = "0% Interés"),
        FinancingPreset(termMonths = 36, title = "36 Meses", annualRatePercentage = 6.0, isPromotional = false, badge = "Tasa Preferencial"),
        FinancingPreset(termMonths = 48, title = "48 Meses", annualRatePercentage = 10.0, isPromotional = false, badge = "Plan Estándar"),
        FinancingPreset(termMonths = 60, title = "60 Meses", annualRatePercentage = 12.0, isPromotional = false, badge = "Mayor Plazo")
    )

    fun roundToTwoDecimals(value: Double): Double {
        return round(value * 100.0) / 100.0
    }

    fun calculateListPrice(areaM2: Double, pricePerM2: Double): Double {
        return roundToTwoDecimals(areaM2.coerceAtLeast(0.0) * pricePerM2.coerceAtLeast(0.0))
    }

    /**
     * Calcula el plan financiero con precisión a 2 decimales, descuentos con control
     * de autorización, anticipos previos (apartado), amortización francesa exacta en
     * Mensual/Quincenal/Semanal y ajuste de centavos en la última cuota.
     */
    fun calculatePlan(
        totalPrice: Double,
        downPaymentPercentage: Double = 10.0,
        termMonths: Int = 36,
        annualInterestRate: Double = 0.0,
        cashDiscountPercentage: Double = 10.0,
        discountAmount: Double = 0.0,
        priorDeposits: Double = 0.0,
        frequency: PaymentFrequency = PaymentFrequency.MENSUAL,
        minAuthorizedPrice: Double? = null,
        canAuthorize: Boolean = false
    ): FinancingPlanResult {
        val safeListPrice = roundToTwoDecimals(totalPrice.coerceAtLeast(0.0))
        val safeDiscount = roundToTwoDecimals(discountAmount.coerceAtLeast(0.0))
        val proposedFinal = roundToTwoDecimals((safeListPrice - safeDiscount).coerceAtLeast(0.0))
        val floorPrice = if (minAuthorizedPrice != null && minAuthorizedPrice > 0.0) {
            roundToTwoDecimals(minAuthorizedPrice)
        } else {
            roundToTwoDecimals(safeListPrice * 0.85)
        }

        val belowMinimum = proposedFinal < floorPrice
        val authorizedValid = !belowMinimum || canAuthorize
        val effectiveFinalPrice = if (authorizedValid) proposedFinal else floorPrice
        val effectiveDiscount = roundToTwoDecimals((safeListPrice - effectiveFinalPrice).coerceAtLeast(0.0))

        val safeDownPct = downPaymentPercentage.coerceIn(0.0, 100.0)
        val safeTerm = termMonths.coerceAtLeast(1)
        val safeAnnualRate = annualInterestRate.coerceAtLeast(0.0)

        val downPaymentAmount = roundToTwoDecimals(effectiveFinalPrice * (safeDownPct / 100.0))
        val remainingAfterDown = roundToTwoDecimals((effectiveFinalPrice - downPaymentAmount).coerceAtLeast(0.0))
        val safePriorDeposits = roundToTwoDecimals(priorDeposits.coerceAtLeast(0.0).coerceAtMost(remainingAfterDown))
        val financedBalance = roundToTwoDecimals((remainingAfterDown - safePriorDeposits).coerceAtLeast(0.0))

        val cashDiscountedPrice = roundToTwoDecimals(safeListPrice * (1.0 - (cashDiscountPercentage / 100.0)))
        val periodInterestRate = (safeAnnualRate / 100.0) / frequency.periodsPerYear.toDouble()

        val installmentPayment: Double
        if (financedBalance <= 0.0) {
            installmentPayment = 0.0
        } else if (periodInterestRate == 0.0) {
            installmentPayment = roundToTwoDecimals(financedBalance / safeTerm)
        } else {
            val factor = (1.0 + periodInterestRate).pow(safeTerm.toDouble())
            val pmt = financedBalance * (periodInterestRate * factor) / (factor - 1.0)
            installmentPayment = roundToTwoDecimals(pmt)
        }

        val schedule = mutableListOf<AmortizationItem>()
        var currentBalance = financedBalance
        var accumulatedInterest = 0.0

        for (period in 1..safeTerm) {
            val interestPart: Double
            val principalPart: Double
            val paymentForPeriod: Double
            val nextBalance: Double

            if (financedBalance <= 0.0) {
                interestPart = 0.0
                principalPart = 0.0
                paymentForPeriod = 0.0
                nextBalance = 0.0
            } else if (periodInterestRate == 0.0) {
                interestPart = 0.0
                if (period == safeTerm) {
                    principalPart = roundToTwoDecimals(currentBalance)
                    paymentForPeriod = principalPart
                    nextBalance = 0.0
                } else {
                    principalPart = installmentPayment.coerceAtMost(currentBalance)
                    paymentForPeriod = principalPart
                    nextBalance = roundToTwoDecimals((currentBalance - principalPart).coerceAtLeast(0.0))
                }
            } else {
                interestPart = roundToTwoDecimals(currentBalance * periodInterestRate)
                if (period == safeTerm) {
                    principalPart = roundToTwoDecimals(currentBalance)
                    paymentForPeriod = roundToTwoDecimals(principalPart + interestPart)
                    nextBalance = 0.0
                } else {
                    val idealPrincipal = (installmentPayment - interestPart).coerceAtLeast(0.0)
                    principalPart = roundToTwoDecimals(idealPrincipal.coerceAtMost(currentBalance))
                    paymentForPeriod = roundToTwoDecimals(principalPart + interestPart)
                    nextBalance = roundToTwoDecimals((currentBalance - principalPart).coerceAtLeast(0.0))
                }
            }

            accumulatedInterest = roundToTwoDecimals(accumulatedInterest + interestPart)

            schedule.add(
                AmortizationItem(
                    installmentNumber = period,
                    initialBalance = roundToTwoDecimals(currentBalance),
                    monthlyPayment = paymentForPeriod,
                    principalPayment = principalPart,
                    interestPayment = interestPart,
                    finalBalance = nextBalance
                )
            )

            currentBalance = nextBalance
        }

        val totalInterest = roundToTwoDecimals(accumulatedInterest)
        val totalAmountPaid = roundToTwoDecimals(downPaymentAmount + safePriorDeposits + financedBalance + totalInterest)

        return FinancingPlanResult(
            totalPrice = safeListPrice,
            downPaymentPercentage = safeDownPct,
            downPaymentAmount = downPaymentAmount,
            financedBalance = financedBalance,
            termMonths = safeTerm,
            annualInterestRate = safeAnnualRate,
            monthlyInterestRate = roundToTwoDecimals(periodInterestRate * 100.0),
            fixedMonthlyPayment = installmentPayment,
            totalInterest = totalInterest,
            totalAmountPaid = totalAmountPaid,
            cashDiscountPercentage = cashDiscountPercentage,
            cashDiscountedPrice = cashDiscountedPrice,
            amortizationSchedule = schedule,
            discountAmount = effectiveDiscount,
            priorDeposits = safePriorDeposits,
            finalPrice = effectiveFinalPrice,
            frequency = frequency,
            authorizedValid = authorizedValid,
            authorizationWarning = if (belowMinimum && !canAuthorize) {
                "El precio propuesto ($proposedFinal) es menor al mínimo autorizado ($floorPrice). Requiere autorización gerencial."
            } else null
        )
    }

    /**
     * Calcula días de atraso e interés moratorio automático sobre saldo vencido,
     * respetando los días de gracia configurados.
     */
    fun calculateMoratoryInterest(
        overdueBalance: Double,
        dueDateMillis: Long,
        referenceDateMillis: Long = System.currentTimeMillis(),
        monthlyMoratoryRatePct: Double = 3.0,
        graceDays: Int = 0
    ): MoratoryInterestResult {
        val safeGrace = graceDays.coerceAtLeast(0)
        val balance = roundToTwoDecimals(overdueBalance.coerceAtLeast(0.0))
        if (balance <= 0.0 || referenceDateMillis <= dueDateMillis) {
            return MoratoryInterestResult(
                daysLate = 0,
                moratoryInterest = 0.0,
                isOverdue = false,
                graceDays = safeGrace,
                withinGracePeriod = false
            )
        }
        val millisPerDay = 24.0 * 60.0 * 60.0 * 1000.0
        val daysLate = floor((referenceDateMillis - dueDateMillis) / millisPerDay).toInt()
        if (daysLate <= 0) {
            return MoratoryInterestResult(
                daysLate = 0,
                moratoryInterest = 0.0,
                isOverdue = false,
                graceDays = safeGrace,
                withinGracePeriod = false
            )
        }
        if (safeGrace > 0 && daysLate <= safeGrace) {
            return MoratoryInterestResult(
                daysLate = daysLate,
                moratoryInterest = 0.0,
                isOverdue = false,
                graceDays = safeGrace,
                withinGracePeriod = true
            )
        }
        val dailyRate = (monthlyMoratoryRatePct.coerceAtLeast(0.0) / 100.0) / 30.0
        val moratory = roundToTwoDecimals(balance * dailyRate * daysLate)
        return MoratoryInterestResult(
            daysLate = daysLate,
            moratoryInterest = moratory,
            isOverdue = true,
            graceDays = safeGrace,
            withinGracePeriod = false
        )
    }

    /**
     * Simulador de Reestructura de Deuda y Abonos a Capital (Reducir Mensualidad o Reducir Plazo).
     */
    fun calculateDebtRestructuring(
        principalBalance: Double,
        overdueMoratory: Double = 0.0,
        capitalPrepayment: Double = 0.0,
        currentInstallment: Double = 0.0,
        remainingTermCount: Int = 24,
        annualRate: Double = 12.0,
        frequency: PaymentFrequency = PaymentFrequency.MENSUAL,
        mode: com.example.data.model.DebtRestructuringMode = com.example.data.model.DebtRestructuringMode.REDUCE_PAYMENT
    ): com.example.data.model.DebtRestructuringResult {
        val safePrincipal = roundToTwoDecimals(principalBalance.coerceAtLeast(0.0))
        val safeMoratory = roundToTwoDecimals(overdueMoratory.coerceAtLeast(0.0))
        val safePrepayment = roundToTwoDecimals(capitalPrepayment.coerceAtLeast(0.0))
        val grossDebt = roundToTwoDecimals(safePrincipal + safeMoratory)
        val newBalance = roundToTwoDecimals((grossDebt - safePrepayment).coerceAtLeast(0.0))

        val safeAnnualRate = annualRate.coerceAtLeast(0.0)
        val periodRate = (safeAnnualRate / 100.0) / frequency.periodsPerYear.toDouble()
        val origTerm = remainingTermCount.coerceAtLeast(1)
        val safeCurrentPmt = roundToTwoDecimals(currentInstallment.coerceAtLeast(0.0))

        if (newBalance <= 0.0) {
            return com.example.data.model.DebtRestructuringResult(
                mode = mode,
                previousDebt = grossDebt,
                overdueMoratory = safeMoratory,
                capitalPrepayment = safePrepayment,
                newFinancedBalance = 0.0,
                previousTermCount = origTerm,
                newTermCount = 0,
                previousInstallment = safeCurrentPmt,
                newInstallment = 0.0,
                termSaved = origTerm,
                paymentDelta = safeCurrentPmt,
                totalInterest = 0.0,
                totalToPay = 0.0,
                frequency = frequency,
                annualRate = safeAnnualRate,
                schedule = emptyList()
            )
        }

        var targetTerm = origTerm
        val targetPayment: Double

        if (mode == com.example.data.model.DebtRestructuringMode.REDUCE_TERM) {
            val minNeededInterest = if (periodRate > 0.0) roundToTwoDecimals(newBalance * periodRate) + 1.0 else 1.0
            val effectivePmt = if (safeCurrentPmt > minNeededInterest) {
                safeCurrentPmt
            } else {
                roundToTwoDecimals(maxOf(minNeededInterest, newBalance / (origTerm / 2).coerceAtLeast(1)))
            }
            if (periodRate == 0.0) {
                targetTerm = kotlin.math.ceil(newBalance / effectivePmt).toInt().coerceAtLeast(1)
            } else {
                val ratio = 1.0 - (newBalance * periodRate) / effectivePmt
                targetTerm = if (ratio <= 0.0) {
                    origTerm
                } else {
                    kotlin.math.ceil(-kotlin.math.ln(ratio) / kotlin.math.ln(1.0 + periodRate)).toInt()
                        .coerceIn(1, origTerm * 2)
                }
            }
            targetPayment = effectivePmt
        } else {
            targetTerm = origTerm
            targetPayment = if (periodRate == 0.0) {
                roundToTwoDecimals(newBalance / targetTerm)
            } else {
                val factor = (1.0 + periodRate).pow(targetTerm.toDouble())
                roundToTwoDecimals((newBalance * periodRate * factor) / (factor - 1.0))
            }
        }

        val schedule = mutableListOf<AmortizationItem>()
        var running = newBalance
        var totalInterest = 0.0

        for (idx in 1..targetTerm) {
            val interest = if (periodRate == 0.0) 0.0 else roundToTwoDecimals(running * periodRate)
            val principal: Double
            val pmt: Double
            val nextBal: Double
            if (idx == targetTerm) {
                principal = roundToTwoDecimals(running)
                pmt = roundToTwoDecimals(principal + interest)
                nextBal = 0.0
            } else {
                principal = roundToTwoDecimals((targetPayment - interest).coerceAtLeast(0.0).coerceAtMost(running))
                pmt = roundToTwoDecimals(principal + interest)
                nextBal = roundToTwoDecimals((running - principal).coerceAtLeast(0.0))
            }
            totalInterest = roundToTwoDecimals(totalInterest + interest)
            schedule.add(
                AmortizationItem(
                    installmentNumber = idx,
                    initialBalance = roundToTwoDecimals(running),
                    monthlyPayment = pmt,
                    principalPayment = principal,
                    interestPayment = interest,
                    finalBalance = nextBal
                )
            )
            running = nextBal
            if (running <= 0.0 && idx < targetTerm) {
                break
            }
        }

        val firstPayment = schedule.firstOrNull()?.monthlyPayment ?: targetPayment
        return com.example.data.model.DebtRestructuringResult(
            mode = mode,
            previousDebt = grossDebt,
            overdueMoratory = safeMoratory,
            capitalPrepayment = safePrepayment,
            newFinancedBalance = newBalance,
            previousTermCount = origTerm,
            newTermCount = schedule.size,
            previousInstallment = safeCurrentPmt,
            newInstallment = firstPayment,
            termSaved = (origTerm - schedule.size).coerceAtLeast(0),
            paymentDelta = roundToTwoDecimals(safeCurrentPmt - firstPayment),
            totalInterest = totalInterest,
            totalToPay = roundToTwoDecimals(newBalance + totalInterest),
            frequency = frequency,
            annualRate = safeAnnualRate,
            schedule = schedule
        )
    }
}
