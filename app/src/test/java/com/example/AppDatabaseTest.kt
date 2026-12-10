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
class AppDatabaseTest {

    private lateinit var db: AppDatabase

    @Before
    fun createDb() {
        val context = ApplicationProvider.getApplicationContext<Context>()
        db = Room.inMemoryDatabaseBuilder(context, AppDatabase::class.java)
            .allowMainThreadQueries()
            .build()
    }

    @After
    fun closeDb() {
        db.close()
    }

    @Test
    fun `test insert and query project, stage and lots with sync fields`() = runBlocking {
        val project = Project(
            name = "Prueba Campestre",
            code = "TST-01",
            description = "Proyecto de prueba",
            location = "Zona Norte",
            totalStages = 1,
            totalLots = 5,
            syncStatus = SyncStatus.SYNCED
        )
        val projectId = db.projectDao().insertProject(project)
        assertTrue(projectId > 0)

        val stage = Stage(
            projectId = projectId,
            stageNumber = 1,
            name = "Etapa Alfa",
            totalLots = 5
        )
        val stageId = db.stageDao().insertStage(stage)
        assertTrue(stageId > 0)

        val lot = Lot(
            projectId = projectId,
            stageId = stageId,
            blockNumber = "MZA-01",
            lotNumber = "L-01",
            areaM2 = 200.0,
            pricePerM2 = 2500.0,
            listPrice = 500000.0,
            cashPrice = 450000.0,
            status = LotStatus.AVAILABLE,
            canvasX = 80f,
            canvasY = 100f,
            syncStatus = SyncStatus.SYNCED
        )
        val lotId = db.lotDao().insertLot(lot)
        assertTrue(lotId > 0)

        val retrievedLot = db.lotDao().getLotByIdDirect(lotId)
        assertNotNull(retrievedLot)
        assertEquals("MZA-01", retrievedLot?.blockNumber)
        assertEquals(LotStatus.AVAILABLE, retrievedLot?.status)
        assertEquals(SyncStatus.SYNCED, retrievedLot?.syncStatus)
        assertEquals(80f, retrievedLot?.canvasX ?: 0f, 0.01f)

        // Test update status with sync status change
        val updateTime = System.currentTimeMillis()
        db.lotDao().updateLotStatusWithSync(lotId, LotStatus.RESERVED, SyncStatus.PENDING_UPDATE, updateTime)
        val updatedLot = db.lotDao().getLotByIdDirect(lotId)
        assertEquals(LotStatus.RESERVED, updatedLot?.status)
        assertEquals(SyncStatus.PENDING_UPDATE, updatedLot?.syncStatus)
        assertEquals(updateTime, updatedLot?.lastUpdatedAt)

        // Test pending sync lots query
        val pendingLots = db.lotDao().getPendingSyncLots()
        assertEquals(1, pendingLots.size)
        assertEquals(lotId, pendingLots[0].id)
    }

    @Test
    fun `test insert client and search`() = runBlocking {
        val client = Client(
            fullName = "Carlos Rodríguez",
            phone = "81 1234 5678",
            email = "carlos@correo.com",
            status = "PROSPECTO",
            syncStatus = SyncStatus.SYNCED
        )
        val clientId = db.clientDao().insertClient(client)
        assertTrue(clientId > 0)

        val searchResult = db.clientDao().searchClients("Carlos").first()
        assertEquals(1, searchResult.size)
        assertEquals("Carlos Rodríguez", searchResult[0].fullName)
    }
}
