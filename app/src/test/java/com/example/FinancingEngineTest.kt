package com.example

import com.example.domain.calculator.FinancingEngine
import org.junit.Assert.assertEquals
import org.junit.Assert.assertTrue
import org.junit.Test

class FinancingEngineTest {

    @Test
    fun `test zero percent interest calculation for 24 months`() {
        val totalPrice = 600000.0
        val downPaymentPct = 10.0 // $60,000 enganche
        val termMonths = 24
        val rate = 0.0

        val result = FinancingEngine.calculatePlan(
            totalPrice = totalPrice,
            downPaymentPercentage = downPaymentPct,
            termMonths = termMonths,
            annualInterestRate = rate
        )

        assertEquals(60000.0, result.downPaymentAmount, 0.01)
        assertEquals(540000.0, result.financedBalance, 0.01)
        assertEquals(22500.0, result.fixedMonthlyPayment, 0.01) // 540,000 / 24 = 22,500
        assertEquals(0.0, result.totalInterest, 0.01)
        assertEquals(600000.0, result.totalAmountPaid, 0.01)
        assertEquals(24, result.amortizationSchedule.size)
        assertEquals(0.0, result.amortizationSchedule.last().finalBalance, 0.01)
    }

    @Test
    fun `test interest bearing financing for 36 months at 6 percent`() {
        val totalPrice = 500000.0
        val downPaymentPct = 10.0 // $50,000 enganche
        val termMonths = 36
        val annualRate = 6.0

        val result = FinancingEngine.calculatePlan(
            totalPrice = totalPrice,
            downPaymentPercentage = downPaymentPct,
            termMonths = termMonths,
            annualInterestRate = annualRate
        )

        assertEquals(50000.0, result.downPaymentAmount, 0.01)
        assertEquals(450000.0, result.financedBalance, 0.01)
        assertTrue("Monthly payment must be greater than zero-interest payment", result.fixedMonthlyPayment > (450000.0 / 36))
        assertTrue("Total interest must be positive", result.totalInterest > 0.0)
        assertEquals(36, result.amortizationSchedule.size)
        assertEquals(0.0, result.amortizationSchedule.last().finalBalance, 0.01)
    }

    @Test
    fun `test cash discount price calculation`() {
        val totalPrice = 800000.0
        val result = FinancingEngine.calculatePlan(
            totalPrice = totalPrice,
            cashDiscountPercentage = 10.0
        )

        assertEquals(720000.0, result.cashDiscountedPrice, 0.01)
    }
}
