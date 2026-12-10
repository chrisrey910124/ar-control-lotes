package com.example.data.model

import androidx.room.Entity
import androidx.room.PrimaryKey

@Entity(tableName = "clients")
data class Client(
    @PrimaryKey(autoGenerate = true)
    val id: Long = 0,
    val fullName: String,
    val phone: String,
    val email: String = "",
    val identificationNumber: String = "", // RFC, CURP o Identificación oficial
    val address: String = "",
    val notes: String = "",
    val status: String = "PROSPECTO", // PROSPECTO, CLIENTE_ACTIVO, CLIENTE_LIQUIDADO
    val assignedAdvisor: String = "ChrisRey91",
    val createdAt: Long = System.currentTimeMillis(),
    val syncStatus: SyncStatus = SyncStatus.SYNCED,
    val lastUpdatedAt: Long = System.currentTimeMillis()
)
