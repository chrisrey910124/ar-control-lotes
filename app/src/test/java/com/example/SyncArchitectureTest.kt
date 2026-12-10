package com.example

import com.example.data.model.Lot
import com.example.data.model.LotStatus
import com.example.data.model.SyncStatus
import com.example.data.remote.toDto
import com.example.data.remote.toEntity
import org.junit.Assert.assertEquals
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
}
