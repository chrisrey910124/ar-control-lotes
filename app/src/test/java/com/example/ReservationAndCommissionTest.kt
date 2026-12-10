package com.example

import android.content.Context
import androidx.room.Room
import androidx.test.core.app.ApplicationProvider
import com.example.data.local.AppDatabase
import com.example.data.model.Client
import com.example.data.model.Lot
import com.example.data.model.LotStatus
import com.example.data.model.Project
import com.example.data.model.Stage
import com.example.data.model.SyncStatus
import com.example.data.repository.ARControlLotesRepository
import kotlinx.coroutines.flow.first
import kotlinx.coroutines.runBlocking
import org.junit.After
import org.junit.Assert.assertEquals
import org.junit.Assert.assertNotNull
import org.junit.Assert.assertTrue
import org.junit.Before
import org.junit.Test
import org.junit.runner.RunWith
import org.robolectric.RobolectricTestRunner
import org.robolectric.annotation.Config

@RunWith(RobolectricTestRunner::class)
@Config(sdk = [36])
class ReservationAndCommissionTest {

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
    fun `test formal reservation flow, double booking prevention and commissions`() = runBlocking {
        // 1. Setup sample project, stage, client and available lot
        val projId = db.projectDao().insertProject(
            Project(name = "Proyecto Test", code = "PT-01", description = "Desc", location = "Loc")
        )
        val stageId = db.stageDao().insertStage(
            Stage(projectId = projId, stageNumber = 1, name = "Etapa 1")
        )
        val clientId = db.clientDao().insertClient(
            Client(fullName = "Juan Pérez", phone = "8111223344", status = "PROSPECTO", assignedAdvisor = "ChrisRey91")
        )
        val lotId = db.lotDao().insertLot(
            Lot(
                projectId = projId,
                stageId = stageId,
                blockNumber = "MZA-A",
                lotNumber = "L-01",
                areaM2 = 200.0,
                pricePerM2 = 2500.0,
                listPrice = 500000.0,
                cashPrice = 450000.0,
                status = LotStatus.AVAILABLE
            )
        )

        // 2. Test Minimum Deposit Validation (< $10,000 should fail)
        val lowDepositResult = repository.createReservation(
            lotId = lotId,
            clientId = clientId,
            depositAmount = 5000.0,
            advisorName = "ChrisRey91"
        )
        assertTrue("Deposit below 10,000 must fail", lowDepositResult.isFailure)

        // 3. Test Successful Reservation
        val successResult = repository.createReservation(
            lotId = lotId,
            clientId = clientId,
            depositAmount = 20000.0,
            advisorName = "ChrisRey91",
            paymentMethod = "TRANSFERENCIA",
            reference = "SPEI-TEST-123",
            notes = "Apartado formal"
        )
        assertTrue("Valid reservation must succeed", successResult.isSuccess)
        val reservation = successResult.getOrThrow()
        assertTrue(reservation.reservationFolio.startsWith("RES-"))
        assertTrue(reservation.receiptFolio.startsWith("REC-"))

        // 4. Verify Lot Status transition in local cache
        val lotAfterReservation = db.lotDao().getLotByIdDirect(lotId)
        assertNotNull(lotAfterReservation)
        assertEquals(LotStatus.RESERVED, lotAfterReservation?.status)
        assertEquals(SyncStatus.PENDING_UPDATE, lotAfterReservation?.syncStatus)

        // 5. Test Double-Reservation Prevention (attempting to reserve the same lot again must fail)
        val doubleBookingResult = repository.createReservation(
            lotId = lotId,
            clientId = clientId,
            depositAmount = 25000.0,
            advisorName = "Otro Asesor"
        )
        assertTrue("Double booking on an already reserved lot must fail", doubleBookingResult.isFailure)

        // 6. Verify Advisor Commission creation (3% on $20,000 deposit = $600)
        val commissions = db.advisorCommissionDao().getCommissionsByAdvisor("ChrisRey91").first()
        assertEquals(1, commissions.size)
        val commission = commissions[0]
        assertEquals("ChrisRey91", commission.advisorName)
        assertEquals(600.0, commission.commissionEarned, 0.01)
        assertEquals("PENDIENTE", commission.status)

        // 7. Test Commission Liquidation
        repository.liquidateCommission(commission.id)
        val updatedCommissions = db.advisorCommissionDao().getCommissionsByAdvisor("ChrisRey91").first()
        assertEquals("LIQUIDADA", updatedCommissions[0].status)
    }

    @Test
    fun `test payment registration and receipt generation`() = runBlocking {
        val projId = db.projectDao().insertProject(Project(name = "P", code = "C", description = "D", location = "L"))
        val stageId = db.stageDao().insertStage(Stage(projectId = projId, stageNumber = 1, name = "S"))
        val clientId = db.clientDao().insertClient(Client(fullName = "María Garza", phone = "8188990011"))
        val lotId = db.lotDao().insertLot(
            Lot(projectId = projId, stageId = stageId, blockNumber = "MZA-B", lotNumber = "L-02", areaM2 = 200.0, pricePerM2 = 2500.0, listPrice = 500000.0, cashPrice = 450000.0)
        )

        val paymentResult = repository.registerPaymentRecord(
            lotId = lotId,
            clientId = clientId,
            amount = 15000.0,
            concept = "ABONO_CAPITAL",
            paymentMethod = "TRANSFERENCIA",
            reference = "SPEI-9988",
            advisorName = "ChrisRey91"
        )

        assertTrue(paymentResult.isSuccess)
        val payment = paymentResult.getOrThrow()
        assertTrue(payment.receiptFolio.startsWith("REC-"))
        assertEquals(15000.0, payment.amountPaid, 0.01)
        assertEquals("ABONO_CAPITAL", payment.paymentConcept)
        assertEquals(SyncStatus.PENDING_INSERT, payment.syncStatus)
    }
}
