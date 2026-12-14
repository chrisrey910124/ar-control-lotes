package com.example.domain.ai

import com.example.data.model.AdvisorCommission
import com.example.data.model.Client
import com.example.data.model.Lot
import com.example.data.model.LotStatus
import com.example.data.model.Payment
import com.example.data.model.Quote
import com.example.data.model.Reservation
import com.example.domain.security.ErpAction
import com.example.domain.security.ErpModule
import com.example.domain.security.ErpRole
import com.example.domain.security.RbacManager
import java.text.NumberFormat
import java.util.Locale

object ArAiAssistant {

    private val currencyFormat = NumberFormat.getCurrencyInstance(Locale.forLanguageTag("es-MX"))

    data class AiMessage(
        val isUser: Boolean,
        val text: String,
        val requiresConfirmation: Boolean = false,
        val timestamp: Long = System.currentTimeMillis()
    )

    fun isMutationPrompt(prompt: String): Boolean {
        val query = prompt.lowercase(Locale.getDefault())
        return listOf("cambiar", "apartar", "vender", "cancelar", "eliminar", "liquidar", "modificar precio")
            .any { query.contains(it) }
    }

    /**
     * Responde consultas reales sobre el inventario Room/Supabase sin inventar cifras
     * y exige confirmación humana explícita antes de cualquier acción mutante.
     */
    fun answerQuery(
        prompt: String,
        lots: List<Lot>,
        clients: List<Client>,
        quotes: List<Quote>,
        payments: List<Payment>,
        reservations: List<Reservation>,
        commissions: List<AdvisorCommission>,
        roleCode: String = "SUPERADMIN",
        humanConfirmed: Boolean = false
    ): String {
        val query = prompt.lowercase(Locale.getDefault()).trim()
        val role = ErpRole.fromCode(roleCode)

        if (isMutationPrompt(query) && !humanConfirmed) {
            return """
                ⚠️ CONFIRMACIÓN HUMANA REQUERIDA (${role.displayName}):
                
                Detecté una solicitud operativa que modifica registros ("$prompt").
                Por política de integridad ERP de AR CONTROL LOTES:
                1. Ninguna mutación (apartado, venta, cancelación, liquidación o cambio de precio) se ejecuta automáticamente sin autorización explícita.
                2. Verifica los datos del lote/cliente y confirma manualmente la acción en el módulo correspondiente.
            """.trimIndent()
        }

        return when {
            query.contains("manzana a") && (query.contains("disponible") || query.contains("cuanto") || query.contains("cuánto") || query.contains("quedan")) -> {
                val mzaALots = lots.filter { it.blockNumber.contains("A", ignoreCase = true) }
                val available = mzaALots.filter { it.status == LotStatus.AVAILABLE }
                val lotNumbers = available.joinToString(", ") { "${it.lotNumber} (${it.areaM2.toInt()}m²)" }

                """
                📊 ANÁLISIS DE DISPONIBILIDAD — MANZANA A:
                
                Actualmente quedan ${available.size} lotes disponibles de un total de ${mzaALots.size} en la Manzana A:
                • Lotes libres: ${lotNumbers.ifBlank { "Ninguno" }}
                • Precio promedio: ${currencyFormat.format(mzaALots.firstOrNull()?.pricePerM2 ?: 0.0)} / m²
                • Lotes apartados en MZA-A: ${mzaALots.count { it.status == LotStatus.RESERVED }}
                • Lotes vendidos en MZA-A: ${mzaALots.count { it.status == LotStatus.SOLD }}
                """.trimIndent()
            }

            query.contains("manzana b") && (query.contains("disponible") || query.contains("cuanto") || query.contains("cuánto") || query.contains("quedan")) -> {
                val mzaBLots = lots.filter { it.blockNumber.contains("B", ignoreCase = true) }
                val available = mzaBLots.filter { it.status == LotStatus.AVAILABLE }
                val lotNumbers = available.joinToString(", ") { "${it.lotNumber} (${it.areaM2.toInt()}m²)" }

                """
                📊 ANÁLISIS DE DISPONIBILIDAD — MANZANA B:
                
                Quedan ${available.size} lotes disponibles de ${mzaBLots.size} en Manzana B:
                • Lotes libres: ${lotNumbers.ifBlank { "Ninguno" }}
                • Precio promedio: ${currencyFormat.format(mzaBLots.firstOrNull()?.pricePerM2 ?: 0.0)} / m²
                """.trimIndent()
            }

            query.contains("manzana c") && (query.contains("disponible") || query.contains("cuanto") || query.contains("cuánto") || query.contains("quedan")) -> {
                val mzaCLots = lots.filter { it.blockNumber.contains("C", ignoreCase = true) }
                val available = mzaCLots.filter { it.status == LotStatus.AVAILABLE }

                """
                📊 ANÁLISIS DE DISPONIBILIDAD — MANZANA C:
                
                Quedan ${available.size} lotes disponibles de ${mzaCLots.size} en Manzana C:
                • Precio promedio: ${currencyFormat.format(mzaCLots.firstOrNull()?.pricePerM2 ?: 0.0)} / m²
                """.trimIndent()
            }

            query.contains("total vendido") || query.contains("ventas") || query.contains("cuanto se ha vendido") || query.contains("cuánto se ha vendido") -> {
                if (!RbacManager.canPerformAction(role, ErpModule.DASHBOARD, ErpAction.VIEW)) {
                    return "🔒 Acceso denegado: tu rol (${role.displayName}) no tiene permiso para consultar métricas financieras."
                }
                val soldLots = lots.filter { it.status == LotStatus.SOLD }
                val reservedLots = lots.filter { it.status == LotStatus.RESERVED || it.status == LotStatus.PRE_RESERVED }
                val soldValue = soldLots.sumOf { it.listPrice }
                val reservedValue = reservedLots.sumOf { it.listPrice }
                val totalCollected = payments.filter { it.status == "PAGADO" }.sumOf { it.amountPaid }
                val pct = if (lots.isEmpty()) 0.0 else ((soldLots.size + reservedLots.size).toDouble() / lots.size.toDouble()) * 100.0

                """
                📈 BALANCE COMERCIAL EN TIEMPO REAL:
                
                • Lotes Vendidos: ${soldLots.size} (${currencyFormat.format(soldValue)})
                • Lotes Apartados / Reservados: ${reservedLots.size} (${currencyFormat.format(reservedValue)})
                • Total Cobranza Recibida: ${currencyFormat.format(totalCollected)}
                • Porcentaje de Inventario Colocado: ${String.format(Locale.US, "%.1f", pct)}%
                """.trimIndent()
            }

            query.contains("más barato") || query.contains("mas barato") || query.contains("económico") || query.contains("economico") || query.contains("menor precio") -> {
                val cheapestAvailable = lots.filter { it.status == LotStatus.AVAILABLE }.minByOrNull { it.listPrice }
                if (cheapestAvailable != null) {
                    """
                    🏷️ LOTE DISPONIBLE MÁS ACCESIBLE:
                    
                    • Lote: ${cheapestAvailable.blockNumber} ${cheapestAvailable.lotNumber}
                    • Superficie: ${cheapestAvailable.areaM2} m²
                    • Precio de Lista: ${currencyFormat.format(cheapestAvailable.listPrice)}
                    • Precio de Contado (-10%): ${currencyFormat.format(cheapestAvailable.cashPrice)}
                    • Enganche ${cheapestAvailable.minDownPaymentPercentage.toInt()}%: ${currencyFormat.format(cheapestAvailable.listPrice * (cheapestAvailable.minDownPaymentPercentage / 100.0))}
                    • Características: ${cheapestAvailable.features}
                    """.trimIndent()
                } else {
                    "No hay lotes disponibles en este momento."
                }
            }

            query.contains("comision") || query.contains("comisión") || query.contains("asesor") -> {
                if (!RbacManager.canPerformAction(role, ErpModule.COMMISSIONS, ErpAction.VIEW)) {
                    return "🔒 Acceso denegado: el rol ${role.displayName} no tiene acceso a comisiones."
                }
                val totalCommission = commissions.sumOf { it.commissionEarned }
                val pending = commissions.filter { it.status == "PENDIENTE" }.sumOf { it.commissionEarned }
                val paid = commissions.filter { it.status == "LIQUIDADA" }.sumOf { it.commissionEarned }

                """
                💼 ESTADO DE COMISIONES REALES:
                
                • Total de Comisiones Generadas: ${currencyFormat.format(totalCommission)}
                • Comisiones Pendientes por Liquidar: ${currencyFormat.format(pending)}
                • Comisiones Liquidadas: ${currencyFormat.format(paid)}
                """.trimIndent()
            }

            query.contains("apartado") || query.contains("reserva") -> {
                val activeRes = reservations.filter { it.status == "ACTIVA" }
                val totalDeposits = activeRes.sumOf { it.depositAmount }

                """
                🔒 REPORTE DE APARTADOS ACTIVOS:
                
                • Apartados Vigentes: ${activeRes.size}
                • Total en Depósitos de Garantía: ${currencyFormat.format(totalDeposits)}
                • Lotes en Estatus Apartado (Amarillo): ${lots.count { it.status == LotStatus.RESERVED }}
                • Lotes en Estatus Reservado (Azul): ${lots.count { it.status == LotStatus.PRE_RESERVED }}
                """.trimIndent()
            }

            else -> {
                val availableCount = lots.count { it.status == LotStatus.AVAILABLE }
                val totalCount = lots.size

                if (totalCount == 0 && clients.isEmpty()) {
                    """
                    🤖 ASISTENTE AR AI (Datos reales — ${role.displayName}):
                    
                    • Inventario actual: 0 lotes registrados.
                    • Clientes en CRM: 0 expedientes.
                    • Cotizaciones: 0 • Apartados: 0
                    
                    Crea tu primer proyecto o importa lotes para comenzar a consultar métricas reales.
                    """.trimIndent()
                } else {
                    """
                    🤖 ASISTENTE AR AI (Datos reales — ${role.displayName}):
                    
                    • Disponibilidad General: $availableCount de $totalCount lotes disponibles.
                    • Clientes Registrados en CRM: ${clients.size} expedientes.
                    • Cotizaciones Guardadas: ${quotes.size}
                    • Apartados Vigentes: ${reservations.count { it.status == "ACTIVA" }}
                    
                    Consultas sugeridas:
                    - "¿Cuántos lotes disponibles quedan en la Manzana A?"
                    - "¿Cuál es el total vendido y la cobranza?"
                    - "¿Cuál es el lote más económico disponible?"
                    - "¿Cómo van las comisiones?"
                    """.trimIndent()
                }
            }
        }
    }
}
