package com.example.data.local

import androidx.room.Dao
import androidx.room.Delete
import androidx.room.Insert
import androidx.room.OnConflictStrategy
import androidx.room.Query
import androidx.room.Update
import com.example.data.model.Payment
import kotlinx.coroutines.flow.Flow

@Dao
interface PaymentDao {
    @Query("SELECT * FROM payments ORDER BY dueDate ASC")
    fun getAllPayments(): Flow<List<Payment>>

    @Query("SELECT * FROM payments WHERE lotId = :lotId ORDER BY installmentNumber ASC")
    fun getPaymentsByLot(lotId: Long): Flow<List<Payment>>

    @Query("SELECT * FROM payments WHERE clientId = :clientId ORDER BY dueDate ASC")
    fun getPaymentsByClient(clientId: Long): Flow<List<Payment>>

    @Query("SELECT * FROM payments WHERE status = :status ORDER BY dueDate ASC")
    fun getPaymentsByStatus(status: String): Flow<List<Payment>>

    @Query("SELECT COUNT(*) FROM payments")
    suspend fun getPaymentCount(): Int

    @Query("SELECT * FROM payments WHERE lotId = :lotId AND transactionReference = :reference AND :reference != '' LIMIT 1")
    suspend fun getPaymentByReference(lotId: Long, reference: String): Payment?

    @Insert(onConflict = OnConflictStrategy.REPLACE)
    suspend fun insertPayment(payment: Payment): Long

    @Insert(onConflict = OnConflictStrategy.REPLACE)
    suspend fun insertPayments(payments: List<Payment>): List<Long>

    @Update
    suspend fun updatePayment(payment: Payment)

    @Delete
    suspend fun deletePayment(payment: Payment)
}
