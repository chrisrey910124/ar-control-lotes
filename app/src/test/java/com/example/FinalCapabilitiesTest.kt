package com.example

import android.content.Context
import androidx.room.Room
import androidx.test.core.app.ApplicationProvider
import com.example.data.backup.BackupManager
import com.example.data.local.AppDatabase
import com.example.data.model.Client
import com.example.data.model.FinancingPlanResult
import com.example.data.model.Lot
import com.example.data.model.LotStatus
import com.example.data.model.Project
import com.example.data.model.Stage
import com.example.domain.ai.ArAiAssistant
import com.example.domain.calculator.FinancingEngine
import com.example.domain.docs.DocumentGenerator
import kotlinx.coroutines.flow.first
import kotlinx.coroutines.runBlocking
import org.json.JSONObject
import org.junit.After
import org.junit.Assert.assertEquals
import org.junit.Assert.assertFalse
import org.junit.Assert.assertNotNull
import org.junit.Assert.assertTrue
import org.junit.Before
import org.junit.Test
import org.junit.runner.RunWith
import org.robolectric.RobolectricTestRunner
import org.robolectric.annotation.Config

@RunWith(RobolectricTestRunner::class)
@Config(sdk = [36])
class FinalCapabilitiesTest {

    private lateinit var db: AppDatabase

    @Before
    fun setup() {
        val context = ApplicationProvider.getApplicationContext<Context>()
        db = Room.inMemoryDatabaseBuilder(context, AppDatabase::class.java)
            .allowMainThreadQueries()
            .build()
    }

    @After
    fun tearDown() {
        db.close()
    }

    @Test
    fun `test purchase agreement document generator`() {
        val lot = Lot(
            projectId = 1,
            stageId = 1,
            blockNumber = "MZA-A",
            lotNumber = "L-03",
            areaM2 = 250.0,
            pricePerM2 = 2800.0,
            listPrice = 700000.0,
            cashPrice = 630000.0
        )
        val client = Client(
            fullName = "Ing. Roberto Garza",
            phone = "81 1234 5678",
            identificationNumber = "GARI800101XYZ",
            address = "San Pedro Garza García, N.L."
        )

        val contract = DocumentGenerator.generatePurchaseAgreement(
            lot = lot,
            client = client,
            reservation = null,
            quote = null,
            advisorName = "ChrisRey91"
        )

        assertNotNull(contract)
        assertTrue(contract.contains("CONTRATO DE PROMESA DE COMPRAVENTA"))
        assertTrue(contract.contains("Ing. Roberto Garza"))
        assertTrue(contract.contains("MZA-A"))
        assertTrue(contract.contains("L-03"))
        assertTrue(contract.contains("ChrisRey91"))
        assertTrue(contract.contains("www.arcontrolinteligente.com"))
    }

    @Test
    fun `test commercial summary quote generation`() {
        val lot = Lot(
            projectId = 1,
            stageId = 1,
            blockNumber = "MZA-B",
            lotNumber = "L-05",
            areaM2 = 200.0,
            pricePerM2 = 2500.0,
            listPrice = 500000.0,
            cashPrice = 450000.0
        )
        val plan = FinancingEngine.calculatePlan(500000.0, 10.0, 36, 6.0)

        val summary = DocumentGenerator.generateCommercialSummary(
            lot = lot,
            clientName = "Lic. Andrea Lozano",
            clientPhone = "81 9876 5432",
            result = plan,
            advisorName = "ChrisRey91"
        )

        assertNotNull(summary)
        assertTrue(summary.contains("CARÁTULA COMERCIAL"))
        assertTrue(summary.contains("Lic. Andrea Lozano"))
        assertTrue(summary.contains("MZA-B L-05"))
        assertTrue(summary.contains("36 exhibiciones"))
    }

    @Test
    fun `test database backup export to json`() = runBlocking {
        val projId = db.projectDao().insertProject(
            Project(name = "Residencial Campestre Los Encinos", code = "RCLE", description = "Lotes campestres", location = "Carretera Nacional")
        )
        val stageId = db.stageDao().insertStage(
            Stage(projectId = projId, stageNumber = 1, name = "Etapa 1")
        )
        db.lotDao().insertLot(
            Lot(projectId = projId, stageId = stageId, blockNumber = "MZA-A", lotNumber = "L-01", areaM2 = 200.0, pricePerM2 = 2800.0, listPrice = 560000.0, cashPrice = 504000.0)
        )
        db.clientDao().insertClient(
            Client(fullName = "Carlos Ramos", phone = "81 0000 1111", assignedAdvisor = "ChrisRey91")
        )

        val jsonString = BackupManager.exportDatabaseToJson(db)
        assertNotNull(jsonString)

        val json = JSONObject(jsonString)
        val metadata = json.getJSONObject("metadata")
        assertEquals("AR CONTROL INTELIGENTE", metadata.getString("ecosystem"))
        assertEquals("AR CONTROL LOTES", metadata.getString("product"))
        assertEquals("AR CONTROL INTELIGENTE", metadata.getString("author"))

        val projectsArray = json.getJSONArray("projects")
        assertEquals(1, projectsArray.length())

        val lotsArray = json.getJSONArray("lots")
        assertEquals(1, lotsArray.length())

        val clientsArray = json.getJSONArray("clients")
        assertEquals(1, clientsArray.length())
    }

    @Test
    fun `test AR AI Assistant query processing`() {
        val sampleLots = listOf(
            Lot(projectId = 1, stageId = 1, blockNumber = "MZA-A", lotNumber = "L-01", areaM2 = 200.0, pricePerM2 = 2800.0, listPrice = 560000.0, cashPrice = 504000.0, status = LotStatus.AVAILABLE),
            Lot(projectId = 1, stageId = 1, blockNumber = "MZA-A", lotNumber = "L-02", areaM2 = 220.0, pricePerM2 = 2800.0, listPrice = 616000.0, cashPrice = 554400.0, status = LotStatus.RESERVED),
            Lot(projectId = 1, stageId = 1, blockNumber = "MZA-B", lotNumber = "L-01", areaM2 = 300.0, pricePerM2 = 3000.0, listPrice = 900000.0, cashPrice = 810000.0, status = LotStatus.SOLD)
        )

        // Query 1: Manzana A availability
        val answerMzaA = ArAiAssistant.answerQuery(
            prompt = "¿Cuántos lotes disponibles quedan en la Manzana A?",
            lots = sampleLots,
            clients = emptyList(),
            quotes = emptyList(),
            payments = emptyList(),
            reservations = emptyList(),
            commissions = emptyList()
        )
        assertTrue(answerMzaA.contains("MANZANA A"))
        assertTrue(answerMzaA.contains("1 lotes disponibles"))

        // Query 2: Sales and total
        val answerSales = ArAiAssistant.answerQuery(
            prompt = "¿Cuál es el total vendido?",
            lots = sampleLots,
            clients = emptyList(),
            quotes = emptyList(),
            payments = emptyList(),
            reservations = emptyList(),
            commissions = emptyList()
        )
        assertTrue(answerSales.contains("BALANCE COMERCIAL"))
        assertTrue(answerSales.contains("Lotes Vendidos: 1"))
    }

    @Test
    fun `test backup json validation rejects corrupted payload and restores valid backup`() = runBlocking {
        val badResult = BackupManager.importDatabaseFromJson(db, "{ \"corrupt\": true }")
        assertTrue(badResult.isFailure)
        assertFalse(BackupManager.validateBackupJson("not-json").isSuccess)
        assertEquals(0, db.projectDao().getAllProjects().first().size)

        val projId = db.projectDao().insertProject(
            Project(name = "Campestre Sol", code = "CS-01", description = "Prueba", location = "Sur")
        )
        val stageId = db.stageDao().insertStage(Stage(projectId = projId, stageNumber = 1, name = "Etapa 1"))
        db.lotDao().insertLot(
            Lot(projectId = projId, stageId = stageId, blockNumber = "MZA-A", lotNumber = "L-01", areaM2 = 200.0, pricePerM2 = 2500.0, listPrice = 500000.0, cashPrice = 450000.0)
        )
        val exported = BackupManager.exportDatabaseToJson(db)

        db.clearAllTables()
        assertEquals(0, db.lotDao().getAllLots().first().size)

        val restored = BackupManager.importDatabaseFromJson(db, exported)
        assertTrue(restored.isSuccess)
        assertEquals(1, db.projectDao().getAllProjects().first().size)
        assertEquals(1, db.lotDao().getAllLots().first().size)
    }
}
