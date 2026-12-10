package com.example.data.local

import androidx.room.Dao
import androidx.room.Delete
import androidx.room.Insert
import androidx.room.OnConflictStrategy
import androidx.room.Query
import androidx.room.Update
import com.example.data.model.Reservation
import kotlinx.coroutines.flow.Flow

@Dao
interface ReservationDao {
    @Query("SELECT * FROM reservations ORDER BY reservationDate DESC")
    fun getAllReservations(): Flow<List<Reservation>>

    @Query("SELECT * FROM reservations WHERE lotId = :lotId AND status = 'ACTIVA' LIMIT 1")
    suspend fun getActiveReservationForLot(lotId: Long): Reservation?

    @Query("SELECT * FROM reservations WHERE id = :id LIMIT 1")
    suspend fun getReservationByIdDirect(id: Long): Reservation?

    @Query("SELECT * FROM reservations WHERE clientId = :clientId ORDER BY reservationDate DESC")
    fun getReservationsByClient(clientId: Long): Flow<List<Reservation>>

    @Query("SELECT * FROM reservations WHERE advisorName = :advisorName ORDER BY reservationDate DESC")
    fun getReservationsByAdvisor(advisorName: String): Flow<List<Reservation>>

    @Query("SELECT COUNT(*) FROM reservations WHERE status = 'ACTIVA'")
    fun countActiveReservations(): Flow<Int>

    @Insert(onConflict = OnConflictStrategy.REPLACE)
    suspend fun insertReservation(reservation: Reservation): Long

    @Update
    suspend fun updateReservation(reservation: Reservation)

    @Delete
    suspend fun deleteReservation(reservation: Reservation)
}
