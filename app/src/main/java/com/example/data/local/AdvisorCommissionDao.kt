package com.example.data.local

import androidx.room.Dao
import androidx.room.Delete
import androidx.room.Insert
import androidx.room.OnConflictStrategy
import androidx.room.Query
import androidx.room.Update
import com.example.data.model.AdvisorCommission
import kotlinx.coroutines.flow.Flow

@Dao
interface AdvisorCommissionDao {
    @Query("SELECT * FROM advisor_commissions ORDER BY generatedDate DESC")
    fun getAllCommissions(): Flow<List<AdvisorCommission>>

    @Query("SELECT * FROM advisor_commissions WHERE advisorName = :advisorName ORDER BY generatedDate DESC")
    fun getCommissionsByAdvisor(advisorName: String): Flow<List<AdvisorCommission>>

    @Query("SELECT * FROM advisor_commissions WHERE status = 'PENDIENTE' ORDER BY generatedDate DESC")
    fun getPendingCommissions(): Flow<List<AdvisorCommission>>

    @Query("SELECT SUM(commissionEarned) FROM advisor_commissions WHERE advisorName = :advisorName")
    fun getTotalCommissionByAdvisor(advisorName: String): Flow<Double?>

    @Query("UPDATE advisor_commissions SET status = 'LIQUIDADA', paidDate = :paidDate WHERE id = :id")
    suspend fun markCommissionAsLiquidated(id: Long, paidDate: Long)

    @Insert(onConflict = OnConflictStrategy.REPLACE)
    suspend fun insertCommission(commission: AdvisorCommission): Long

    @Update
    suspend fun updateCommission(commission: AdvisorCommission)

    @Delete
    suspend fun deleteCommission(commission: AdvisorCommission)
}
