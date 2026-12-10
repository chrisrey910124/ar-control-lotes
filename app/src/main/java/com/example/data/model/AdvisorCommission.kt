package com.example.data.model

import androidx.room.Entity
import androidx.room.ForeignKey
import androidx.room.Index
import androidx.room.PrimaryKey

@Entity(
    tableName = "advisor_commissions",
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
        Index(value = ["commissionFolio"], unique = true)
    ]
)
data class AdvisorCommission(
    @PrimaryKey(autoGenerate = true)
    val id: Long = 0,
    val commissionFolio: String,
    val advisorName: String = "ChrisRey91",
    val lotId: Long,
    val lotDescription: String,
    val clientId: Long,
    val clientName: String,
    val concept: String, // APARTADO, ENGANCHE, LIQUIDACION_CONTADO, MENSUALIDAD
    val baseAmount: Double,
    val commissionPercentage: Double = 3.0, // 3% estándar
    val commissionEarned: Double,
    val status: String = "PENDIENTE", // PENDIENTE, LIQUIDADA, CANCELADA
    val generatedDate: Long = System.currentTimeMillis(),
    val paidDate: Long? = null,
    val notes: String = "",
    val syncStatus: SyncStatus = SyncStatus.SYNCED,
    val lastUpdatedAt: Long = System.currentTimeMillis()
)
