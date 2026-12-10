package com.example.data.model

import androidx.room.Entity
import androidx.room.ForeignKey
import androidx.room.Index
import androidx.room.PrimaryKey

@Entity(
    tableName = "quotes",
    foreignKeys = [
        ForeignKey(
            entity = Lot::class,
            parentColumns = ["id"],
            childColumns = ["lotId"],
            onDelete = ForeignKey.SET_NULL
        ),
        ForeignKey(
            entity = Client::class,
            parentColumns = ["id"],
            childColumns = ["clientId"],
            onDelete = ForeignKey.SET_NULL
        )
    ],
    indices = [
        Index(value = ["lotId"]),
        Index(value = ["clientId"])
    ]
)
data class Quote(
    @PrimaryKey(autoGenerate = true)
    val id: Long = 0,
    val quoteFolio: String,
    val lotId: Long?,
    val lotDescription: String,
    val clientId: Long?,
    val clientName: String,
    val clientPhone: String = "",
    val areaM2: Double,
    val pricePerM2: Double,
    val totalPrice: Double,
    val downPaymentPercentage: Double,
    val downPaymentAmount: Double,
    val balanceToFinance: Double,
    val termMonths: Int,
    val annualInterestRate: Double,
    val monthlyPayment: Double,
    val totalFinancedWithInterest: Double,
    val totalInterestAmount: Double,
    val createdAt: Long = System.currentTimeMillis(),
    val validUntil: Long = System.currentTimeMillis() + (15L * 24 * 60 * 60 * 1000), // 15 días de vigencia
    val status: String = "VIGENTE", // VIGENTE, APARTADA, VENDIDA, EXPIRADA
    val notes: String = "",
    val syncStatus: SyncStatus = SyncStatus.SYNCED,
    val lastUpdatedAt: Long = System.currentTimeMillis()
)
