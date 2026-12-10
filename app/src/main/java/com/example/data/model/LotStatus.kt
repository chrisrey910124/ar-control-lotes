package com.example.data.model

enum class LotStatus(val displayName: String) {
    AVAILABLE("Disponible"),
    RESERVED("Apartado"),
    PRE_RESERVED("Reservado"),
    SOLD("Vendido"),
    BLOCKED("Bloqueado"),
    IN_PROCESS("En proceso");

    companion object {
        fun fromRaw(raw: String?): LotStatus {
            return when (raw?.trim()?.uppercase()) {
                "DISPONIBLE", "AVAILABLE" -> AVAILABLE
                "APARTADO", "RESERVED" -> RESERVED
                "RESERVADO", "PRE_RESERVED" -> PRE_RESERVED
                "VENDIDO", "SOLD" -> SOLD
                "BLOQUEADO", "BLOCKED" -> BLOCKED
                "EN_PROCESO", "EN PROCESO", "IN_PROCESS" -> IN_PROCESS
                else -> AVAILABLE
            }
        }
    }
}
