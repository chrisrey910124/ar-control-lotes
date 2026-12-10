package com.example.domain.security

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

object RbacManager {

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
}
