package com.example.data.model

import androidx.room.Entity
import androidx.room.ForeignKey
import androidx.room.Index
import androidx.room.PrimaryKey

@Entity(
    tableName = "reservations",
    foreignKeys = [
        ForeignKey(
            entity = Lot::class,
            parentColumns = ["id"],
            childColumns = ["lotId"],
            onDelete = ForeignKey.RESTRICT
        ),
        ForeignKey(
            entity = Client::class,
            parentColumns = ["id"],
            childColumns = ["clientId"],
            onDelete = ForeignKey.RESTRICT
        )
    ],
    indices = [
        Index(value = ["lotId"]),
        Index(value = ["clientId"]),
        Index(value = ["reservationFolio"], unique = true)
    ]
)
data class Reservation(
    @PrimaryKey(autoGenerate = true)
    val id: Long = 0,
    val reservationFolio: String,
    val lotId: Long,
    val lotDescription: String,
    val clientId: Long,
    val clientName: String,
    val clientPhone: String = "",
    val advisorName: String = "ChrisRey91",
    val depositAmount: Double,
    val minRequiredDeposit: Double = 10000.0,
    val paymentMethod: String = "TRANSFERENCIA", // TRANSFERENCIA, EFECTIVO, TARJETA, CHEQUE
    val transactionReference: String = "",
    val reservationDate: Long = System.currentTimeMillis(),
    val expirationDate: Long = System.currentTimeMillis() + (15L * 24 * 60 * 60 * 1000), // 15 días
    val status: String = "ACTIVA", // ACTIVA, CONVERTIDA_A_VENTA, CANCELADA, EXPIRADA
    val receiptFolio: String = "",
    val notes: String = "",
    val syncStatus: SyncStatus = SyncStatus.SYNCED,
    val lastUpdatedAt: Long = System.currentTimeMillis()
)
