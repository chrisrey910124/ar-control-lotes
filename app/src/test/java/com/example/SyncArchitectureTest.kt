package com.example

import com.example.data.model.Lot
import com.example.data.model.LotStatus
import com.example.data.model.Project
import com.example.data.model.SyncStatus
import com.example.data.remote.toDto
import com.example.data.remote.toEntity
import com.example.data.repository.ARControlLotesRepository
import com.example.domain.map.LotGpsHelper
import org.junit.Assert.assertEquals
import org.junit.Assert.assertFalse
import org.junit.Assert.assertTrue
import org.junit.Test

class SyncArchitectureTest {

    @Test
    fun `test lot entity to DTO conversion and back`() {
        val originalLot = Lot(
            id = 42L,
            projectId = 1L,
            stageId = 2L,
            blockNumber = "MZA-B",
            lotNumber = "L-05",
            areaM2 = 250.0,
            pricePerM2 = 3000.0,
            listPrice = 750000.0,
            cashPrice = 675000.0,
            status = LotStatus.AVAILABLE,
            canvasX = 120f,
            canvasY = 290f,
            canvasWidth = 100f,
            canvasHeight = 130f,
            syncStatus = SyncStatus.PENDING_UPDATE,
            lastUpdatedAt = 1729340000000L
        )

        val dto = originalLot.toDto()
        assertEquals(originalLot.id, dto.id)
        assertEquals(originalLot.blockNumber, dto.blockNumber)
        assertEquals("AVAILABLE", dto.status)
        assertEquals(originalLot.canvasX, dto.canvasX, 0.01f)

        val restoredEntity = dto.toEntity(syncStatus = SyncStatus.SYNCED)
        assertEquals(originalLot.id, restoredEntity.id)
        assertEquals(LotStatus.AVAILABLE, restoredEntity.status)
        assertEquals(SyncStatus.SYNCED, restoredEntity.syncStatus)
        assertEquals(originalLot.canvasX, restoredEntity.canvasX, 0.01f)
    }

    @Test
    fun `test offline-first guard rejects cloud overwrite on pending or stale lot`() {
        val pendingLocal = Lot(
            id = 10L,
            projectId = 1L,
            stageId = 1L,
            blockNumber = "MZA-A",
            lotNumber = "L-01",
            areaM2 = 200.0,
            pricePerM2 = 2500.0,
            listPrice = 500000.0,
            cashPrice = 450000.0,
            syncStatus = SyncStatus.PENDING_UPDATE,
            lastUpdatedAt = 1000L
        )
        assertFalse(ARControlLotesRepository.shouldAcceptCloudLotUpdate(pendingLocal, 9999L))

        val newerSyncedLocal = pendingLocal.copy(syncStatus = SyncStatus.SYNCED, lastUpdatedAt = 5000L)
        assertFalse(ARControlLotesRepository.shouldAcceptCloudLotUpdate(newerSyncedLocal, 4000L))
        assertTrue(ARControlLotesRepository.shouldAcceptCloudLotUpdate(newerSyncedLocal, 6000L))
        assertTrue(ARControlLotesRepository.shouldAcceptCloudLotUpdate(null, 4000L))
    }

    @Test
    fun `test lot GPS helper builds coordinates and Google Maps url`() {
        val updatedFeatures = LotGpsHelper.withGps("Esquina", 25.686614, -100.316113)
        assertTrue(updatedFeatures.contains("[GPS:25.686614,-100.316113]"))
        val coords = LotGpsHelper.extractLatLng(updatedFeatures)
        assertEquals(25.686614, coords!!.first, 0.0001)
        assertEquals(-100.316113, coords.second, 0.0001)

        val lotWithGps = Lot(
            projectId = 1L,
            stageId = 1L,
            blockNumber = "MZA-A",
            lotNumber = "L-02",
            areaM2 = 200.0,
            pricePerM2 = 2500.0,
            listPrice = 500000.0,
            cashPrice = 450000.0,
            features = updatedFeatures
        )
        val url = LotGpsHelper.buildGoogleMapsUrl(
            lotWithGps,
            Project(name = "Residencial Norte", code = "RN", description = "", location = "Monterrey NL")
        )
        assertEquals("https://www.google.com/maps/search/?api=1&query=25.686614,-100.316113", url)
    }

    @Test
    fun `test pending insert lot is never overwritten and equal timestamp synced accepts cloud`() {
        val pendingInsertLot = Lot(
            id = 99L,
            projectId = 1L,
            stageId = 1L,
            blockNumber = "MZA-C",
            lotNumber = "L-09",
            areaM2 = 180.0,
            pricePerM2 = 2400.0,
            listPrice = 432000.0,
            cashPrice = 388800.0,
            syncStatus = SyncStatus.PENDING_INSERT,
            lastUpdatedAt = 500L
        )
        assertFalse(ARControlLotesRepository.shouldAcceptCloudLotUpdate(pendingInsertLot, 999999L))

        val syncedEqual = pendingInsertLot.copy(syncStatus = SyncStatus.SYNCED, lastUpdatedAt = 5000L)
        assertTrue(ARControlLotesRepository.shouldAcceptCloudLotUpdate(syncedEqual, 5000L))
    }
}
