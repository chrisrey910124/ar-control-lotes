package com.example

import android.content.Context
import androidx.room.Room
import androidx.test.core.app.ApplicationProvider
import com.example.data.local.AppDatabase
import com.example.data.model.Client
import com.example.data.model.Lot
import com.example.data.model.LotStatus
import com.example.data.model.PaymentFrequency
import com.example.data.model.Project
import com.example.data.model.Stage
import com.example.data.repository.ARControlLotesRepository
import com.example.domain.ai.ArAiAssistant
import com.example.domain.calculator.FinancingEngine
import com.example.domain.security.ErpAction
import com.example.domain.security.ErpModule
import com.example.domain.security.ErpRole
import com.example.domain.security.GerenteScope
import com.example.domain.security.RbacManager
import kotlinx.coroutines.flow.first
import kotlinx.coroutines.runBlocking
import org.junit.After
import org.junit.Assert.assertEquals
import org.junit.Assert.assertFalse
import org.junit.Assert.assertTrue
import org.junit.Before
import org.junit.Test
import org.junit.runner.RunWith
import org.robolectric.RobolectricTestRunner
import org.robolectric.annotation.Config

@RunWith(RobolectricTestRunner::class)
@Config(sdk = [36])
class PreProductionAuditTest {

    private lateinit var db: AppDatabase
    private lateinit var repository: ARControlLotesRepository

    @Before
    fun setup() {
        val context = ApplicationProvider.getApplicationContext<Context>()
        db = Room.inMemoryDatabaseBuilder(context, AppDatabase::class.java)
            .allowMainThreadQueries()
            .build()
        repository = ARControlLotesRepository(db)
    }

    @After
    fun tearDown() {
        db.close()
    }

    @Test
    fun `test clean initial state has zero fictitious data`() = runBlocking {
        repository.seedInitialDataIfNeeded()
        assertEquals(0, db.projectDao().getProjectCount())
        assertEquals(0, db.lotDao().getLotCount())
        assertTrue(db.clientDao().getAllClients().first().isEmpty())
        assertTrue(db.paymentDao().getAllPayments().first().isEmpty())
        assertTrue(db.reservationDao().getAllReservations().first().isEmpty())
        assertTrue(db.advisorCommissionDao().getAllCommissions().first().isEmpty())

        val emptyRadar = RbacManager.computePaymentRadar(emptyList(), emptyList(), emptyList())
        assertEquals(0, emptyRadar.pendingCount)
        assertEquals(0.0, emptyRadar.pendingAmount, 0.001)
        assertEquals(0, emptyRadar.overdueCount)
        assertEquals(0, emptyRadar.activeProspectsCount)
    }

    @Test
    fun `test strict governance SUPERADMIN to ADMINISTRADOR, GERENTE scopes, locks and receipt validation`() {
        // Strict registration hierarchy
        assertTrue(RbacManager.canRegisterRole(ErpRole.SUPERADMIN, ErpRole.ADMINISTRADOR))
        assertFalse(RbacManager.canRegisterRole(ErpRole.ADMINISTRADOR, ErpRole.ADMINISTRADOR))
        assertFalse(RbacManager.canRegisterRole(ErpRole.ADMINISTRADOR, ErpRole.SUPERADMIN))
        assertTrue(RbacManager.canRegisterRole(ErpRole.ADMINISTRADOR, ErpRole.GERENTE))
        assertFalse(RbacManager.canRegisterRole(ErpRole.GERENTE, ErpRole.ASESOR))

        // Role preview, interest rate & contract template locks
        assertTrue(RbacManager.canPreviewRoles(ErpRole.SUPERADMIN))
        assertTrue(RbacManager.canPreviewRoles(ErpRole.ADMINISTRADOR))
        assertFalse(RbacManager.canPreviewRoles(ErpRole.GERENTE))
        assertFalse(RbacManager.canEditInterestRate(ErpRole.ASESOR))
        assertFalse(RbacManager.canEditInterestRate(ErpRole.GERENTE))
        assertTrue(RbacManager.canEditInterestRate(ErpRole.ADMINISTRADOR))
        assertFalse(RbacManager.canManageContractTemplates(ErpRole.CAJA))

        // Granular GERENTE scopes
        val customUserScopes = setOf(GerenteScope.VIEW_NET_COSTS_PROFIT, GerenteScope.VIEW_CONSOLIDATED_AUDIT)
        assertTrue(RbacManager.hasGerenteScope(ErpRole.GERENTE, GerenteScope.VIEW_NET_COSTS_PROFIT, customUserScopes))
        assertFalse(RbacManager.hasGerenteScope(ErpRole.GERENTE, GerenteScope.APPROVE_CANCELLATIONS, customUserScopes))
        assertFalse(RbacManager.hasGerenteScope(ErpRole.ASESOR, GerenteScope.VIEW_CONSOLIDATED_AUDIT))

        // Receipt pre-emission validation
        val invalid = RbacManager.validateReceiptPreEmission("", "", 0.0, "", "")
        assertFalse(invalid.valid)
        assertTrue(invalid.errors.size >= 4)
        val valid = RbacManager.validateReceiptPreEmission("REC-1001", "Cliente Real", 15000.0, "MENSUALIDAD", "TRANSFERENCIA")
        assertTrue(valid.valid)
    }

    @Test
    fun `test financing precision, prior deposits, frequency and moratory interest`() {
        val plan = FinancingEngine.calculatePlan(
            totalPrice = 100000.01,
            downPaymentPercentage = 20.0,
            termMonths = 7,
            annualInterestRate = 0.0,
            priorDeposits = 10000.0,
            frequency = PaymentFrequency.QUINCENAL
        )
        assertEquals(20000.0, plan.downPaymentAmount, 0.01)
        assertEquals(10000.0, plan.priorDeposits, 0.01)
        assertEquals(70000.01, plan.financedBalance, 0.01)
        assertEquals(7, plan.amortizationSchedule.size)
        val totalPrincipal = FinancingEngine.roundToTwoDecimals(plan.amortizationSchedule.sumOf { it.principalPayment })
        assertEquals(70000.01, totalPrincipal, 0.001)
        assertEquals(0.0, plan.amortizationSchedule.last().finalBalance, 0.001)

        val dayMillis = 24L * 60 * 60 * 1000
        val due = 1_700_000_000_000L
        val moratory = FinancingEngine.calculateMoratoryInterest(
            overdueBalance = 10000.0,
            dueDateMillis = due,
            referenceDateMillis = due + (15 * dayMillis),
            monthlyMoratoryRatePct = 3.0
        )
        assertTrue(moratory.isOverdue)
        assertEquals(15, moratory.daysLate)
        assertEquals(150.0, moratory.moratoryInterest, 0.01)
    }

    @Test
    fun `test same-client sale conversion, cross-client blocking and mandatory cancellation reason`() = runBlocking {
        val projId = db.projectDao().insertProject(Project(name = "P", code = "C", description = "D", location = "L"))
        val stageId = db.stageDao().insertStage(Stage(projectId = projId, stageNumber = 1, name = "S1"))
        val c1 = db.clientDao().insertClient(Client(fullName = "Titular Uno", phone = "8111111111"))
        val c2 = db.clientDao().insertClient(Client(fullName = "Otro Cliente", phone = "8122222222"))
        val lotId = db.lotDao().insertLot(
            Lot(projectId = projId, stageId = stageId, blockNumber = "MZA-A", lotNumber = "L-01", areaM2 = 200.0, pricePerM2 = 2500.0, listPrice = 500000.0, cashPrice = 450000.0, status = LotStatus.AVAILABLE)
        )

        val res = repository.createReservation(lotId = lotId, clientId = c1, depositAmount = 20000.0)
        assertTrue(res.isSuccess)

        val crossClientSale = repository.createSaleFromLot(lotId = lotId, clientId = c2)
        assertTrue(crossClientSale.isFailure)

        val deniedCancel = repository.cancelReservationWithReason(lotId = lotId, reason = "Cambio de plan", hasCancelPermission = false)
        assertTrue(deniedCancel.isFailure)

        val shortCancel = repository.cancelReservationWithReason(lotId = lotId, reason = "no", hasCancelPermission = true)
        assertTrue(shortCancel.isFailure)

        val validCancel = repository.cancelReservationWithReason(lotId = lotId, reason = "Cliente solicita reubicación a esquina", hasCancelPermission = true)
        assertTrue(validCancel.isSuccess)
        assertEquals("CANCELADA", validCancel.getOrThrow().status)
        assertEquals(LotStatus.AVAILABLE, db.lotDao().getLotByIdDirect(lotId)?.status)

        val res2 = repository.createReservation(lotId = lotId, clientId = c1, depositAmount = 25000.0)
        assertTrue(res2.isSuccess)
        val sameClientSale = repository.createSaleFromLot(
            lotId = lotId,
            clientId = c1,
            downPaymentPercentage = 20.0,
            termCount = 24,
            annualInterestRate = 0.0
        )
        assertTrue(sameClientSale.isSuccess)
        assertEquals(375000.0, sameClientSale.getOrThrow().financedBalance, 0.01)
        assertEquals(LotStatus.SOLD, db.lotDao().getLotByIdDirect(lotId)?.status)
        val allRes = db.reservationDao().getAllReservations().first()
        assertEquals(2, allRes.size)
    }

    @Test
    fun `test duplicate payment reference blocked, RBAC matrix and AI confirmation gate`() = runBlocking {
        val projId = db.projectDao().insertProject(Project(name = "P", code = "C", description = "D", location = "L"))
        val stageId = db.stageDao().insertStage(Stage(projectId = projId, stageNumber = 1, name = "S1"))
        val c1 = db.clientDao().insertClient(Client(fullName = "Cliente Pago", phone = "8100000000"))
        val lotId = db.lotDao().insertLot(
            Lot(projectId = projId, stageId = stageId, blockNumber = "MZA-B", lotNumber = "L-03", areaM2 = 200.0, pricePerM2 = 2500.0, listPrice = 500000.0, cashPrice = 450000.0)
        )

        val p1 = repository.registerPaymentRecord(lotId = lotId, clientId = c1, amount = 12000.0, reference = "SPEI-UNICO-1")
        assertTrue(p1.isSuccess)
        val pDup = repository.registerPaymentRecord(lotId = lotId, clientId = c1, amount = 12000.0, reference = "SPEI-UNICO-1")
        assertTrue("Duplicate bank reference must fail", pDup.isFailure)

        assertTrue(RbacManager.canPerformAction(ErpRole.SUPERADMIN, ErpModule.SETTINGS, ErpAction.EDIT))
        assertFalse(RbacManager.canPerformAction(ErpRole.ASESOR, ErpModule.RESERVATIONS, ErpAction.CANCEL))
        assertFalse(RbacManager.canPerformAction(ErpRole.ASESOR, ErpModule.CASH, ErpAction.CREATE))
        assertTrue(RbacManager.canPerformAction(ErpRole.CAJA, ErpModule.CASH, ErpAction.CREATE))

        val unconfirmed = ArAiAssistant.answerQuery(
            prompt = "Quiero cancelar el apartado del lote L-01",
            lots = emptyList(),
            clients = emptyList(),
            quotes = emptyList(),
            payments = emptyList(),
            reservations = emptyList(),
            commissions = emptyList(),
            humanConfirmed = false
        )
        assertTrue(unconfirmed.contains("CONFIRMACIÓN HUMANA REQUERIDA"))
    }
}
