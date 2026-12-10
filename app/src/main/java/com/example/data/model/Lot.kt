package com.example.data.model

import androidx.room.Entity
import androidx.room.ForeignKey
import androidx.room.Index
import androidx.room.PrimaryKey

@Entity(
    tableName = "lots",
    foreignKeys = [
        ForeignKey(
            entity = Project::class,
            parentColumns = ["id"],
            childColumns = ["projectId"],
            onDelete = ForeignKey.CASCADE
        ),
        ForeignKey(
            entity = Stage::class,
            parentColumns = ["id"],
            childColumns = ["stageId"],
            onDelete = ForeignKey.CASCADE
        )
    ],
    indices = [
        Index(value = ["projectId"]),
        Index(value = ["stageId"]),
        Index(value = ["blockNumber", "lotNumber", "projectId"], unique = true)
    ]
)
data class Lot(
    @PrimaryKey(autoGenerate = true)
    val id: Long = 0,
    val projectId: Long,
    val stageId: Long,
    val blockNumber: String, // Manzana (e.g., "MZA-A", "MZA-B", "MZA-C")
    val lotNumber: String,   // Lote (e.g., "L-01")
    val areaM2: Double,      // Superficie en m²
    val pricePerM2: Double,  // Precio por m²
    val listPrice: Double,   // Precio total de lista
    val cashPrice: Double,   // Precio de contado con descuento
    val minDownPaymentPercentage: Double = 10.0, // Enganche mínimo (e.g., 10%)
    val status: LotStatus = LotStatus.AVAILABLE,
    val northBoundary: String = "", // Colindancia Norte
    val southBoundary: String = "", // Colindancia Sur
    val eastBoundary: String = "",  // Colindancia Este
    val westBoundary: String = "",  // Colindancia Oeste
    val features: String = "",      // Características (e.g., esquina, frente a parque)
    val gridRow: Int = 0,           // Coordenada visual para plano (fila)
    val gridCol: Int = 0,           // Coordenada visual para plano (columna)
    val canvasX: Float = 0f,        // Coordenada absoluta X en lienzo
    val canvasY: Float = 0f,        // Coordenada absoluta Y en lienzo
    val canvasWidth: Float = 100f,  // Ancho en lienzo
    val canvasHeight: Float = 140f, // Alto en lienzo
    val notes: String = "",
    val syncStatus: SyncStatus = SyncStatus.SYNCED,
    val lastUpdatedAt: Long = System.currentTimeMillis()
)
