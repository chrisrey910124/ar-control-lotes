package com.example.domain.security

import com.example.data.model.Client
import com.example.data.model.Payment
import com.example.data.model.Reservation
import java.util.Calendar

enum class ErpRole(val code: String, val displayName: String, val isFullAccess: Boolean) {
    SUPERADMIN("SUPERADMIN", "Super Administrador", true),
    ADMINISTRADOR("ADMINISTRADOR", "Administrador", true),
    GERENTE("GERENTE", "Gerente Comercial", false),
    CAJA("CAJA", "Caja / Cobranza", false),
    ASESOR("ASESOR", "Asesor Comercial", false);

    companion object {
        fun fromCode(code: String?): ErpRole {
            return entries.firstOrNull { it.code.equals(code?.trim(), ignoreCase = true) } ?: ASESOR
        }
    }
}

enum class ErpModule(val key: String, val label: String) {
    DASHBOARD("dashboard", "Dashboard Ejecutivo"),
    LOTS("lots", "Inventario de Lotes"),
    RESERVATIONS("reservations", "Apartados"),
    SALES("sales", "Ventas y Contratos"),
    CASH("cash_register", "Caja y Cobranza"),
    CRM("clients", "Clientes CRM"),
    COMMISSIONS("commissions", "Comisiones"),
    SETTINGS("settings", "Usuarios y Permisos")
}

enum class ErpAction(val key: String, val label: String) {
    VIEW("can_view", "Ver"),
    CREATE("can_create", "Crear"),
    EDIT("can_edit", "Editar"),
    AUTHORIZE("can_authorize", "Autorizar"),
    CANCEL("can_cancel", "Cancelar"),
    EXPORT("can_export", "Exportar")
}

enum class GerenteScope(val key: String, val label: String) {
    APPROVE_SPECIAL_DISCOUNTS("approve_special_discounts", "Autorizar descuentos especiales"),
    APPROVE_CANCELLATIONS("approve_cancellations", "Aprobar cancelaciones y reversiones"),
    GLOBAL_PROJECTS_ACCESS("global_projects_access", "Supervisión global de proyectos"),
    VIEW_NET_COSTS_PROFIT("view_net_costs_profit", "Visibilidad de costos y utilidades netas"),
    REASSIGN_CLIENTS("reassign_clients", "Reasignar prospectos y clientes"),
    VIEW_CONSOLIDATED_AUDIT("view_consolidated_audit", "Ver auditoría y uso consolidado")
}

data class ErpUserAccount(
    val id: String,
    val fullName: String,
    val email: String,
    val role: ErpRole,
    val assignedProjectIds: Set<Long> = emptySet(),
    val gerenteScopes: Set<GerenteScope> = emptySet(),
    val isActive: Boolean = true,
    val registeredBy: String = "",
    val createdAt: Long = System.currentTimeMillis(),
    val avatarUri: String = "",
    val signatureDataUrl: String = "",
    val address: String = ""
)

data class PaymentRadarSummary(
    val pendingCount: Int,
    val pendingAmount: Double,
    val upcomingTodayCount: Int,
    val upcomingTodayAmount: Double,
    val upcoming7DaysCount: Int,
    val upcoming7DaysAmount: Double,
    val overdueCount: Int,
    val overdueAmount: Double,
    val activeProspectsCount: Int,
    val activeReservationsCount: Int
)

data class ReceiptPreValidationResult(
    val valid: Boolean,
    val errors: List<String>
)

object RbacManager {

    val defaultGerenteScopes: Set<GerenteScope> = setOf(
        GerenteScope.APPROVE_SPECIAL_DISCOUNTS,
        GerenteScope.APPROVE_CANCELLATIONS,
        GerenteScope.REASSIGN_CLIENTS
    )

    fun canPerformAction(
        role: ErpRole,
        module: ErpModule,
        action: ErpAction,
        overrides: Map<Pair<ErpModule, ErpAction>, Boolean> = emptyMap()
    ): Boolean {
        if (role.isFullAccess) return true
        overrides[module to action]?.let { return it }

        return when (role) {
            ErpRole.SUPERADMIN, ErpRole.ADMINISTRADOR -> true
            ErpRole.GERENTE -> when (module) {
                ErpModule.SETTINGS -> action == ErpAction.VIEW
                ErpModule.CASH -> action == ErpAction.VIEW || action == ErpAction.EXPORT || action == ErpAction.AUTHORIZE
                else -> true
            }
            ErpRole.CAJA -> when (module) {
                ErpModule.CASH -> action != ErpAction.CANCEL
                ErpModule.DASHBOARD, ErpModule.LOTS, ErpModule.SALES, ErpModule.RESERVATIONS, ErpModule.CRM ->
                    action == ErpAction.VIEW || action == ErpAction.EXPORT
                ErpModule.COMMISSIONS -> action == ErpAction.VIEW || action == ErpAction.EDIT
                ErpModule.SETTINGS -> false
            }
            ErpRole.ASESOR -> when (module) {
                ErpModule.DASHBOARD, ErpModule.LOTS -> action == ErpAction.VIEW
                ErpModule.CRM, ErpModule.RESERVATIONS -> action == ErpAction.VIEW || action == ErpAction.CREATE || action == ErpAction.EDIT
                ErpModule.SALES -> action == ErpAction.VIEW || action == ErpAction.CREATE
                ErpModule.COMMISSIONS -> action == ErpAction.VIEW
                ErpModule.CASH, ErpModule.SETTINGS -> false
            }
        }
    }

    /**
     * Regla estricta de gobernanza:
     * - Únicamente SUPERADMIN puede registrar o promover un ADMINISTRADOR (o SUPERADMIN).
     * - ADMINISTRADOR configura el proyecto, usuarios operativos (GERENTE, CAJA, ASESOR) y permisos.
     */
    fun canRegisterRole(actorRole: ErpRole, targetRole: ErpRole): Boolean {
        return when (actorRole) {
            ErpRole.SUPERADMIN -> true
            ErpRole.ADMINISTRADOR -> targetRole != ErpRole.SUPERADMIN && targetRole != ErpRole.ADMINISTRADOR
            else -> false
        }
    }

    fun canPreviewRoles(actorRole: ErpRole): Boolean {
        return actorRole == ErpRole.SUPERADMIN || actorRole == ErpRole.ADMINISTRADOR
    }

    fun canEditInterestRate(actorRole: ErpRole): Boolean {
        return actorRole == ErpRole.SUPERADMIN || actorRole == ErpRole.ADMINISTRADOR
    }

    fun canManageContractTemplates(actorRole: ErpRole): Boolean {
        return actorRole == ErpRole.SUPERADMIN || actorRole == ErpRole.ADMINISTRADOR
    }

    fun hasGerenteScope(
        role: ErpRole,
        scope: GerenteScope,
        userScopes: Set<GerenteScope>? = null,
        roleTemplateScopes: Set<GerenteScope> = defaultGerenteScopes
    ): Boolean {
        if (role == ErpRole.SUPERADMIN || role == ErpRole.ADMINISTRADOR) return true
        if (role != ErpRole.GERENTE) return false
        val effectiveScopes = if (userScopes != null && userScopes.isNotEmpty()) userScopes else roleTemplateScopes
        return effectiveScopes.contains(scope)
    }

    fun validateReceiptPreEmission(
        folio: String,
        recipientName: String,
        amount: Double,
        concept: String,
        paymentMethod: String
    ): ReceiptPreValidationResult {
        val errors = mutableListOf<String>()
        if (folio.isBlank()) errors.add("Folio obligatorio antes de emitir.")
        if (recipientName.isBlank()) errors.add("Titular / receptor obligatorio.")
        if (amount <= 0.0 || amount.isNaN()) errors.add("El importe debe ser mayor a $0.00.")
        if (concept.isBlank()) errors.add("Concepto obligatorio.")
        if (paymentMethod.isBlank()) errors.add("Método de pago obligatorio.")
        return ReceiptPreValidationResult(valid = errors.isEmpty(), errors = errors)
    }

    fun computePaymentRadar(
        payments: List<Payment>,
        clients: List<Client>,
        reservations: List<Reservation>,
        nowMillis: Long = System.currentTimeMillis()
    ): PaymentRadarSummary {
        val cal = Calendar.getInstance().apply {
            timeInMillis = nowMillis
            set(Calendar.HOUR_OF_DAY, 0)
            set(Calendar.MINUTE, 0)
            set(Calendar.SECOND, 0)
            set(Calendar.MILLISECOND, 0)
        }
        val startOfToday = cal.timeInMillis
        val endOfToday = startOfToday + (24L * 60 * 60 * 1000) - 1L
        val endOf7Days = startOfToday + (8L * 24 * 60 * 60 * 1000) - 1L

        val unpaid = payments.filter { it.status == "PENDIENTE" || it.status == "VENCIDO" }
        val overdue = unpaid.filter { it.status == "VENCIDO" || it.dueDate < startOfToday }
        val today = unpaid.filter { it.status == "PENDIENTE" && it.dueDate in startOfToday..endOfToday }
        val next7 = unpaid.filter { it.status == "PENDIENTE" && it.dueDate in (endOfToday + 1)..endOf7Days }

        val activeProspects = clients.count { it.status.equals("PROSPECTO", ignoreCase = true) }
        val activeReservations = reservations.count { it.status.equals("ACTIVA", ignoreCase = true) }

        return PaymentRadarSummary(
            pendingCount = unpaid.size,
            pendingAmount = unpaid.sumOf { if (it.amountDue > 0.0) it.amountDue else it.amountPaid },
            upcomingTodayCount = today.size,
            upcomingTodayAmount = today.sumOf { if (it.amountDue > 0.0) it.amountDue else it.amountPaid },
            upcoming7DaysCount = next7.size,
            upcoming7DaysAmount = next7.sumOf { if (it.amountDue > 0.0) it.amountDue else it.amountPaid },
            overdueCount = overdue.size,
            overdueAmount = overdue.sumOf { if (it.amountDue > 0.0) it.amountDue else it.amountPaid },
            activeProspectsCount = activeProspects,
            activeReservationsCount = activeReservations
        )
    }
}
