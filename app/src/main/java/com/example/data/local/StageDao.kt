package com.example.data.local

import androidx.room.Dao
import androidx.room.Delete
import androidx.room.Insert
import androidx.room.OnConflictStrategy
import androidx.room.Query
import androidx.room.Update
import com.example.data.model.Stage
import kotlinx.coroutines.flow.Flow

@Dao
interface StageDao {
    @Query("SELECT * FROM stages WHERE projectId = :projectId ORDER BY stageNumber ASC")
    fun getStagesByProject(projectId: Long): Flow<List<Stage>>

    @Query("SELECT * FROM stages WHERE id = :id LIMIT 1")
    suspend fun getStageById(id: Long): Stage?

    @Insert(onConflict = OnConflictStrategy.REPLACE)
    suspend fun insertStage(stage: Stage): Long

    @Insert(onConflict = OnConflictStrategy.REPLACE)
    suspend fun insertStages(stages: List<Stage>): List<Long>

    @Update
    suspend fun updateStage(stage: Stage)

    @Delete
    suspend fun deleteStage(stage: Stage)
}
