package com.example.data.model

import androidx.room.Entity
import androidx.room.ForeignKey
import androidx.room.Index
import androidx.room.PrimaryKey

@Entity(
    tableName = "payments",
    foreignKeys = [
        ForeignKey(
            entity = Lot::class,
            parentColumns = ["id"],
            childColumns = ["lotId"],
            onDelete = ForeignKey.CASCADE
        ),
        ForeignKey(
            entity = Client::class,
            parentColumns = ["id"],
            childColumns = ["clientId"],
            onDelete = ForeignKey.CASCADE
        )
    ],
    indices = [
        Index(value = ["lotId"]),
        Index(value = ["clientId"]),
        Index(value = ["receiptFolio"], unique = true)
    ]
)
data class Payment(
    @PrimaryKey(autoGenerate = true)
    val id: Long = 0,
    val receiptFolio: String,
    val lotId: Long,
    val clientId: Long,
    val installmentNumber: Int = 0, // 0 = Apartado / Enganche, 1..N = Mensualidad
    val paymentConcept: String = "MENSUALIDAD", // APARTADO, ENGANCHE, MENSUALIDAD, ABONO_CAPITAL
    val dueDate: Long = System.currentTimeMillis(),
    val paymentDate: Long? = System.currentTimeMillis(),
    val amountDue: Double = 0.0,
    val amountPaid: Double = 0.0,
    val principalAmount: Double = 0.0, // Abono a capital
    val interestAmount: Double = 0.0,  // Pago de interés
    val penaltyFee: Double = 0.0,      // Moratorio si aplica
    val status: String = "PAGADO",     // PENDIENTE, PAGADO, VENCIDO, CANCELADO
    val paymentMethod: String = "TRANSFERENCIA", // TRANSFERENCIA, EFECTIVO, CHEQUE, TARJETA
    val transactionReference: String = "",
    val notes: String = "",
    val syncStatus: SyncStatus = SyncStatus.SYNCED,
    val lastUpdatedAt: Long = System.currentTimeMillis()
)
