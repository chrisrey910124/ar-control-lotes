package com.example.data.local

import androidx.room.Dao
import androidx.room.Delete
import androidx.room.Insert
import androidx.room.OnConflictStrategy
import androidx.room.Query
import androidx.room.Update
import com.example.data.model.Lot
import com.example.data.model.LotStatus
import com.example.data.model.SyncStatus
import kotlinx.coroutines.flow.Flow

@Dao
interface LotDao {
    @Query("SELECT * FROM lots ORDER BY blockNumber ASC, lotNumber ASC")
    fun getAllLots(): Flow<List<Lot>>

    @Query("SELECT * FROM lots WHERE projectId = :projectId ORDER BY blockNumber ASC, lotNumber ASC")
    fun getLotsByProject(projectId: Long): Flow<List<Lot>>

    @Query("SELECT * FROM lots WHERE stageId = :stageId ORDER BY blockNumber ASC, lotNumber ASC")
    fun getLotsByStage(stageId: Long): Flow<List<Lot>>

    @Query("SELECT * FROM lots WHERE status = :status ORDER BY blockNumber ASC, lotNumber ASC")
    fun getLotsByStatus(status: LotStatus): Flow<List<Lot>>

    @Query("SELECT * FROM lots WHERE id = :id LIMIT 1")
    fun getLotById(id: Long): Flow<Lot?>

    @Query("SELECT * FROM lots WHERE id = :id LIMIT 1")
    suspend fun getLotByIdDirect(id: Long): Lot?

    @Query("SELECT COUNT(*) FROM lots")
    suspend fun getLotCount(): Int

    @Query("SELECT COUNT(*) FROM lots WHERE status = :status")
    fun countLotsByStatus(status: LotStatus): Flow<Int>

    @Query("UPDATE lots SET status = :status, syncStatus = :syncStatus, lastUpdatedAt = :lastUpdated WHERE id = :id")
    suspend fun updateLotStatusWithSync(id: Long, status: LotStatus, syncStatus: SyncStatus, lastUpdated: Long)

    @Query("UPDATE lots SET status = :status WHERE id = :id")
    suspend fun updateLotStatus(id: Long, status: LotStatus)

    @Query("SELECT * FROM lots WHERE syncStatus != 'SYNCED'")
    suspend fun getPendingSyncLots(): List<Lot>

    @Insert(onConflict = OnConflictStrategy.REPLACE)
    suspend fun insertLot(lot: Lot): Long

    @Insert(onConflict = OnConflictStrategy.REPLACE)
    suspend fun insertLots(lots: List<Lot>): List<Long>

    @Update
    suspend fun updateLot(lot: Lot)

    @Delete
    suspend fun deleteLot(lot: Lot)
}
