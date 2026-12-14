// Role-Based Access Control (RBAC) Permissions Helper for AR Control Lotes
export const ROLES = {
  SUPERADMIN: 'SUPERADMIN',
  ADMINISTRADOR: 'ADMINISTRADOR',
  GERENTE: 'GERENTE',
  CAJA: 'CAJA',
  ASESOR: 'ASESOR'
};

export const ROLE_LABELS = {
  SUPERADMIN: 'Super Administrador',
  ADMINISTRADOR: 'Administrador',
  GERENTE: 'Gerente',
  CAJA: 'Caja',
  ASESOR: 'Asesor Comercial'
};

export const MODULES = {
  DASHBOARD: 'dashboard',
  COMPANY_PROJECTS: 'company_projects',
  BLUEPRINTS: 'blueprints',
  STAGES_BLOCKS_MAP: 'stages_blocks_map',
  LOTS_INVENTORY: 'lots_inventory',
  CRM_PROSPECTS: 'crm_prospects',
  CLIENTS: 'clients',
  CATALOGS: 'catalogs',
  QUOTATIONS: 'quotations',
  RESERVATIONS: 'reservations',
  SALES: 'sales',
  CONTRACTS: 'contracts',
  FINANCING: 'financing',
  CASH_REGISTER: 'cash_register',
  ACCOUNTS_RECEIVABLE: 'accounts_receivable',
  EXPENSES_VENDORS: 'expenses_vendors',
  COMMISSIONS: 'commissions',
  URBANIZATION: 'urbanization',
  DEEDING_DELIVERY: 'deeding_delivery',
  DOCUMENTS: 'documents',
  REPORTS: 'reports',
  AI_ASSISTANT: 'ai_assistant',
  AGENDA_ALERTS: 'agenda_alerts',
  USAGE_ANALYTICS: 'usage_analytics',
  USERS_ROLES_SECURITY: 'users_roles_security',
  SYSTEM_SETTINGS: 'system_settings'
};

export const MODULE_LIST = [
  { code: 'dashboard', name: 'Dashboard Ejecutivo', category: 'Operación' },
  { code: 'company_projects', name: 'Empresa y Proyectos', category: 'Operación' },
  { code: 'blueprints', name: 'Planos CAD / PDF', category: 'Operación' },
  { code: 'stages_blocks_map', name: 'Lotificación Visual', category: 'Operación' },
  { code: 'lots_inventory', name: 'Inventario de Lotes', category: 'Operación' },
  { code: 'crm_prospects', name: 'CRM y Prospectos', category: 'Comercial' },
  { code: 'clients', name: 'Expediente de Clientes', category: 'Comercial' },
  { code: 'quotations', name: 'Cotizaciones', category: 'Comercial' },
  { code: 'reservations', name: 'Apartados y Reservas', category: 'Comercial' },
  { code: 'sales', name: 'Ventas Inmobiliarias', category: 'Comercial' },
  { code: 'financing', name: 'Financiamiento y Amortización', category: 'Finanzas' },
  { code: 'cash_register', name: 'Caja y Recibos', category: 'Finanzas' },
  { code: 'accounts_receivable', name: 'Cobranza y Cartera', category: 'Finanzas' },
  { code: 'expenses_vendors', name: 'Gastos y Proveedores', category: 'Finanzas' },
  { code: 'commissions', name: 'Comisiones de Asesores', category: 'Finanzas' },
  { code: 'urbanization', name: 'Urbanización y Obra', category: 'Gestión' },
  { code: 'deeding_delivery', name: 'Escrituración y Entregas', category: 'Gestión' },
  { code: 'documents', name: 'Documentos y Contratos', category: 'Gestión' },
  { code: 'reports', name: 'Reportes PDF/Excel', category: 'Gestión' },
  { code: 'ai_assistant', name: 'Asistente IA AR Control Lotes', category: 'Gestión' },
  { code: 'agenda_alerts', name: 'Espacio de Usuario y Chat', category: 'Gestión' },
  { code: 'usage_analytics', name: 'Uso y Analítica Funcional', category: 'Gestión' },
  { code: 'users_roles_security', name: 'Usuarios y Permisos', category: 'Administración' },
  { code: 'system_settings', name: 'Configuración del Sistema', category: 'Administración' }
];

export const GERENTE_SCOPES = [
  { key: 'approve_special_discounts', label: 'Autorizar descuentos especiales' },
  { key: 'approve_cancellations', label: 'Aprobar cancelaciones y reversiones' },
  { key: 'global_projects_access', label: 'Supervisión de cartera global (todos los proyectos)' },
  { key: 'view_net_costs_profit', label: 'Visibilidad de costos y utilidades netas' },
  { key: 'reassign_clients', label: 'Reasignar prospectos y clientes entre asesores' },
  { key: 'view_consolidated_audit', label: 'Consultar auditoría consolidada operativa' }
];

export const DEFAULT_GERENTE_SCOPES = {
  approve_special_discounts: true,
  approve_cancellations: true,
  global_projects_access: true,
  view_net_costs_profit: true,
  reassign_clients: true,
  view_consolidated_audit: false
};

export const ACTION_KEYS = [
  { key: 'view', dbKey: 'can_view', label: 'Ver' },
  { key: 'create', dbKey: 'can_create', label: 'Crear' },
  { key: 'edit', dbKey: 'can_edit', label: 'Editar' },
  { key: 'authorize', dbKey: 'can_authorize', label: 'Autorizar' },
  { key: 'cancel', dbKey: 'can_cancel', label: 'Cancelar' },
  { key: 'export', dbKey: 'can_export', label: 'Exportar' }
];

// Default role permissions matrix matching supabase_schema.sql
export const DEFAULT_ROLE_PERMISSIONS = {
  SUPERADMIN: { default: { view: true, create: true, edit: true, authorize: true, cancel: true, export: true } },
  ADMINISTRADOR: { default: { view: true, create: true, edit: true, authorize: true, cancel: true, export: true } },
  GERENTE: {
    dashboard: { view: true, create: false, edit: false, authorize: false, cancel: false, export: true },
    company_projects: { view: true, create: false, edit: false, authorize: false, cancel: false, export: true },
    stages_blocks_map: { view: true, create: false, edit: true, authorize: false, cancel: false, export: true },
    lots_inventory: { view: true, create: false, edit: true, authorize: false, cancel: false, export: true },
    crm_prospects: { view: true, create: true, edit: true, authorize: false, cancel: false, export: true },
    clients: { view: true, create: true, edit: true, authorize: false, cancel: false, export: true },
    quotations: { view: true, create: true, edit: true, authorize: true, cancel: true, export: true },
    reservations: { view: true, create: true, edit: true, authorize: true, cancel: true, export: true },
    sales: { view: true, create: true, edit: false, authorize: true, cancel: false, export: true },
    financing: { view: true, create: false, edit: false, authorize: false, cancel: false, export: true },
    cash_register: { view: true, create: false, edit: false, authorize: false, cancel: false, export: true },
    accounts_receivable: { view: true, create: false, edit: false, authorize: false, cancel: false, export: true },
    expenses_vendors: { view: true, create: true, edit: false, authorize: true, cancel: false, export: true },
    commissions: { view: true, create: false, edit: false, authorize: true, cancel: false, export: true },
    urbanization: { view: true, create: false, edit: true, authorize: false, cancel: false, export: true },
    deeding_delivery: { view: true, create: false, edit: true, authorize: false, cancel: false, export: true },
    documents: { view: true, create: false, edit: false, authorize: false, cancel: false, export: true },
    reports: { view: true, create: false, edit: false, authorize: false, cancel: false, export: true },
    ai_assistant: { view: true, create: true, edit: false, authorize: false, cancel: false, export: true },
    usage_analytics: { view: true, create: false, edit: false, authorize: false, cancel: false, export: true },
    agenda_alerts: { view: true, create: true, edit: true, authorize: false, cancel: false, export: true },
    users_roles_security: { view: false, create: false, edit: false, authorize: false, cancel: false, export: false },
    system_settings: { view: false, create: false, edit: false, authorize: false, cancel: false, export: false },
    default: { view: true, create: false, edit: false, authorize: false, cancel: false, export: true }
  },
  CAJA: {
    dashboard: { view: true, create: false, edit: false, authorize: false, cancel: false, export: false },
    clients: { view: true, create: false, edit: false, authorize: false, cancel: false, export: false },
    financing: { view: true, create: false, edit: false, authorize: false, cancel: false, export: false },
    cash_register: { view: true, create: true, edit: true, authorize: false, cancel: false, export: true },
    accounts_receivable: { view: true, create: false, edit: true, authorize: false, cancel: false, export: true },
    documents: { view: true, create: false, edit: false, authorize: false, cancel: false, export: true },
    usage_analytics: { view: true, create: false, edit: false, authorize: false, cancel: false, export: true },
    agenda_alerts: { view: true, create: true, edit: true, authorize: false, cancel: false, export: true },
    default: { view: false, create: false, edit: false, authorize: false, cancel: false, export: false }
  },
  ASESOR: {
    dashboard: { view: true, create: false, edit: false, authorize: false, cancel: false, export: false },
    company_projects: { view: true, create: false, edit: false, authorize: false, cancel: false, export: false },
    stages_blocks_map: { view: true, create: false, edit: false, authorize: false, cancel: false, export: false },
    lots_inventory: { view: true, create: false, edit: false, authorize: false, cancel: false, export: false },
    crm_prospects: { view: true, create: true, edit: true, authorize: false, cancel: false, export: false },
    clients: { view: true, create: true, edit: true, authorize: false, cancel: false, export: false },
    catalogs: { view: true, create: false, edit: false, authorize: false, cancel: false, export: true },
    quotations: { view: true, create: true, edit: true, authorize: false, cancel: false, export: true },
    reservations: { view: true, create: true, edit: false, authorize: false, cancel: false, export: false },
    sales: { view: true, create: false, edit: false, authorize: false, cancel: false, export: false },
    financing: { view: true, create: false, edit: false, authorize: false, cancel: false, export: false },
    commissions: { view: true, create: false, edit: false, authorize: false, cancel: false, export: false },
    documents: { view: true, create: false, edit: false, authorize: false, cancel: false, export: true },
    usage_analytics: { view: true, create: false, edit: false, authorize: false, cancel: false, export: true },
    agenda_alerts: { view: true, create: true, edit: true, authorize: false, cancel: false, export: true },
    default: { view: false, create: false, edit: false, authorize: false, cancel: false, export: false }
  }
};

export function normalizeRoleCode(role) {
  if (!role) return ROLES.ASESOR;
  const upper = role.toUpperCase();
  if (upper === 'ADMIN' || upper === 'ADMINISTRADOR' || upper.includes('ADMINISTRADOR')) return ROLES.ADMINISTRADOR;
  if (upper === 'SUPERADMIN' || upper.includes('SUPER')) return ROLES.SUPERADMIN;
  if (upper === 'GERENTE' || upper.includes('GERENTE')) return ROLES.GERENTE;
  if (upper === 'CAJA' || upper.includes('CAJA')) return ROLES.CAJA;
  return ROLES.ASESOR;
}

export function isAdminOrSuper(user) {
  if (!user) return false;
  const roleCode = normalizeRoleCode(user.role);
  return roleCode === ROLES.SUPERADMIN || roleCode === ROLES.ADMINISTRADOR;
}

export function canPreviewRoles(user) {
  return isAdminOrSuper(user);
}

export function canEditInterestRate(user) {
  return isAdminOrSuper(user);
}

export function canManageContractTemplates(user) {
  return isAdminOrSuper(user);
}

export function canSelectProjects(user) {
  return isAdminOrSuper(user);
}

export function canUploadBlueprints(user) {
  return isAdminOrSuper(user);
}

export function resolveEffectiveProjectScope(user, requestedProject = '__ALL__') {
  if (!user) return '__NONE__';
  if (isAdminOrSuper(user)) {
    return requestedProject || '__ALL__';
  }
  return user.assignedProject || '__ALL__';
}

export function filterRecordsByProjectScope(records = [], user, requestedProject = '__ALL__') {
  if (!Array.isArray(records)) return [];
  const scope = resolveEffectiveProjectScope(user, requestedProject);
  if (scope === '__ALL__') return records;
  const cleanScope = String(scope || '').trim().toLowerCase();
  return records.filter((item) => {
    const pName = String(item?.project_name || item?.project || item?.projectName || '').trim().toLowerCase();
    const pId = String(item?.project_id || item?.projectId || '').trim().toLowerCase();
    return !pName && !pId ? true : (pName === cleanScope || pId === cleanScope);
  });
}

export function getSavedGerenteScopes() {
  try {
    const raw = typeof localStorage !== 'undefined' && localStorage.getItem('ar_gerente_role_scopes');
    return raw ? { ...DEFAULT_GERENTE_SCOPES, ...JSON.parse(raw) } : { ...DEFAULT_GERENTE_SCOPES };
  } catch {
    return { ...DEFAULT_GERENTE_SCOPES };
  }
}

export function hasGerenteScope(user, scopeKey) {
  if (!user) return false;
  if (isAdminOrSuper(user)) return true;
  const roleCode = normalizeRoleCode(user.role);
  if (roleCode !== ROLES.GERENTE) return false;
  const userScopes = user.gerenteScopes || {};
  if (userScopes[scopeKey] !== undefined && userScopes[scopeKey] !== null) {
    return Boolean(userScopes[scopeKey]);
  }
  const roleScopes = getSavedGerenteScopes();
  return Boolean(roleScopes[scopeKey]);
}

/**
 * Checks if a user has permission to perform an action on a module.
 * @param {Object} user - Current user object { role, rolePermissions, permissionsOverrides }
 * @param {string} moduleCode - Module identifier (e.g., 'quotations', 'cash_register')
 * @param {string} action - Action type: 'view' | 'create' | 'edit' | 'authorize' | 'cancel' | 'export'
 * @returns {boolean}
 */
export function canPerformAction(user, moduleCode, action = 'view') {
  if (!user) return false;

  const roleCode = normalizeRoleCode(user.role);

  // SUPERADMIN and ADMINISTRADOR always have full access
  if (roleCode === ROLES.SUPERADMIN || roleCode === ROLES.ADMINISTRADOR) {
    return true;
  }

  // 1. Check user-specific overrides if present (null/undefined means inherit from role)
  const userOverrideModule = user.permissionsOverrides?.[moduleCode];
  if (userOverrideModule && userOverrideModule[action] !== undefined && userOverrideModule[action] !== null) {
    return Boolean(userOverrideModule[action]);
  }

  // 2. Check DB-loaded role permissions if present on user object
  const dbRoleModule = user.rolePermissions?.[moduleCode];
  if (dbRoleModule && dbRoleModule[action] !== undefined && dbRoleModule[action] !== null) {
    return Boolean(dbRoleModule[action]);
  }

  // 3. Fallback to default matrix
  const roleMatrix = DEFAULT_ROLE_PERMISSIONS[roleCode] || DEFAULT_ROLE_PERMISSIONS.ASESOR;
  const modulePerms = roleMatrix[moduleCode] || roleMatrix.default;
  return Boolean(modulePerms && modulePerms[action]);
}
