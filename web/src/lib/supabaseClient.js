import { createClient } from '@supabase/supabase-js';
import {
  DEFAULT_ROLE_PERMISSIONS,
  DEFAULT_GERENTE_SCOPES,
  ROLES,
  normalizeRoleCode
} from './permissions.js';

// ============================================================================
// AR CONTROL LOTES — CLIENTE OFICIAL DE SUPABASE
// Ecosistema: AR CONTROL INTELIGENTE | Desarrollador: ChrisRey91
// ============================================================================

export const SUPABASE_URL =
  (typeof import.meta !== 'undefined' && import.meta.env && import.meta.env.VITE_SUPABASE_URL) ||
  'https://sjjpdgdoexavpmugwhcb.supabase.co';

export const SUPABASE_ANON_KEY =
  (typeof import.meta !== 'undefined' && import.meta.env && import.meta.env.VITE_SUPABASE_ANON_KEY) ||
  'sb_publishable_5JnL3fqkeqiRw7ecWscxiA_bOcO3jG_';

export const isSupabaseConfigured = () => {
  return (
    SUPABASE_URL &&
    !SUPABASE_URL.includes('TU_PROYECTO_SUPABASE') &&
    SUPABASE_ANON_KEY &&
    !SUPABASE_ANON_KEY.includes('TU_LLAVE_ANON')
  );
};

export const supabase = createClient(SUPABASE_URL, SUPABASE_ANON_KEY, {
  auth: {
    persistSession: true,
    autoRefreshToken: true,
  },
});

// CERO DATOS FICTICIOS: Estado inicial limpio basado 100% en registros reales de Supabase / usuario.
export const INITIAL_PROJECTS = [];
export const INITIAL_LOTS = [];
export const INITIAL_CLIENTS = [];
export const INITIAL_USERS = [
  {
    id: 'u-superadmin',
    name: 'Super Usuario (SOPORTE)',
    full_name: 'Super Usuario (SOPORTE)',
    username: 'soporte',
    email: 'soporte@arcontrolinteligente.com',
    personalEmail: 'soporte@arcontrolinteligente.com',
    businessPhone: '',
    personalPhone: '',
    address: '',
    importantDates: '',
    avatarUrl: '',
    signatureDataUrl: '',
    signaturePdfUrl: '',
    role: 'SUPERADMIN',
    status: 'Activo',
    is_active: true,
    avatar: 'SA',
    permissionsOverrides: {},
    gerenteScopes: {}
  }
];

export const SUPERADMIN_DEFAULT_EMAIL = 'soporte@arcontrolinteligente.com';
export const SUPERADMIN_DEFAULT_PASS = '12345abc..';

const normalizeDigits = (v = '') => String(v || '').replace(/\D/g, '');

function emitClientSyncStatus(synced, label) {
  if (typeof window === 'undefined') return;
  try {
    const manualOffline = localStorage.getItem('ar_manual_offline_mode') === 'true';
    const online = !manualOffline && (typeof navigator === 'undefined' || navigator.onLine !== false);
    const isSynced = Boolean(synced && online);
    const payload = {
      status: isSynced ? 'synced' : 'pending',
      label: isSynced ? 'Guardado y sincronizado' : 'Pendiente de sincronización en nube',
      detail: label || '',
      timestamp: new Date().toISOString()
    };
    localStorage.setItem('ar_erp_last_save_status_v1', JSON.stringify(payload));
    window.dispatchEvent(new CustomEvent('ar_save_sync_status', { detail: payload }));
  } catch { /* ignore */ }
}

// ============================================================================
// SERVICIO DE DATOS UNIFICADO (SUPABASE + LOCAL STORAGE OFFLINE FIRST)
// ============================================================================

const withTimeout = (promise, ms = 2000) => Promise.race([
  promise,
  new Promise((_, reject) => setTimeout(() => reject(new Error('SUPABASE_TIMEOUT')), ms))
]);

const isManualOfflineActive = () => {
  try {
    return typeof localStorage !== 'undefined' && localStorage.getItem('ar_manual_offline_mode') === 'true';
  } catch {
    return false;
  }
};

const canQueryOnline = () => (
  isSupabaseConfigured() &&
  !isManualOfflineActive() &&
  (typeof navigator === 'undefined' || navigator.onLine !== false)
);

export const DataService = {
  // Verificar estado de conexión con Supabase (máximo 4s para redes móviles sin congelar arranque)
  checkSupabaseHealth: async () => {
    if (typeof navigator !== 'undefined' && !navigator.onLine) {
      return { online: false, mode: 'offline' };
    }
    if (!isSupabaseConfigured()) {
      return { online: false, mode: 'unconfigured' };
    }
    try {
      const { error } = await withTimeout(supabase.from('roles').select('code').limit(1), 4000);
      if (error && error.message && error.message.toLowerCase().includes('fetch')) {
        return { online: false, mode: 'offline' };
      }
      return { online: !error, mode: error ? 'offline' : 'synced' };
    } catch {
      return { online: false, mode: 'offline' };
    }
  },

  getUsers: async () => {
    return DataService.getUsersWithPermissions();
  },

  // Autenticación flexible (correo empresarial/personal, teléfono o usuario/apodo) + Supabase Auth + respaldo local
  signInWithSupabase: async (identifier, password) => {
    const cleanIdentifier = String(identifier || '').trim();
    const cleanLower = cleanIdentifier.toLowerCase();
    const cleanDigits = normalizeDigits(cleanIdentifier);
    const cleanPassword = String(password || '');
    if (!cleanIdentifier || !cleanPassword) {
      return { success: false, error: 'Usuario, correo, teléfono o contraseña incorrectos. Verifica tus datos.' };
    }

    const localUsers = DataService.getUsersLocal();
    const localMatch = localUsers.find((u) => {
      const em = String(u.email || '').trim().toLowerCase();
      const pem = String(u.personalEmail || '').trim().toLowerCase();
      const uname = String(u.username || '').trim().toLowerCase();
      if (em === cleanLower || (pem && pem === cleanLower) || (uname && uname === cleanLower)) return true;
      if (cleanDigits.length >= 7) {
        const bp = normalizeDigits(u.businessPhone || u.phone || '');
        const pp = normalizeDigits(u.personalPhone || '');
        if ((bp && bp === cleanDigits) || (pp && pp === cleanDigits)) return true;
      }
      return false;
    });

    const authEmail = localMatch?.email || (cleanLower.includes('@') ? cleanLower : '');

    if (isSupabaseConfigured() && typeof navigator !== 'undefined' && navigator.onLine && authEmail) {
      try {
        const { data: authData, error: authError } = await supabase.auth.signInWithPassword({
          email: authEmail,
          password: cleanPassword,
        });

        if (!authError && authData?.user) {
          const userId = authData.user.id;
          let { data: profile } = await supabase
            .from('users_profile')
            .select('*, roles(code, name, is_full_access)')
            .eq('id', userId)
            .maybeSingle();

          const metaRole = authData.user.user_metadata?.role_code || localMatch?.role || ROLES.ASESOR;
          const fullName = profile?.full_name || authData.user.user_metadata?.full_name || localMatch?.name || authEmail.split('@')[0];

          // Auto-crear fila en users_profile si no existe para evitar fallos en pantalla
          if (!profile) {
            try {
              const targetRoleCode = normalizeRoleCode(metaRole);
              const { data: roleRow } = await supabase
                .from('roles')
                .select('id, code')
                .eq('code', targetRoleCode)
                .maybeSingle();
              if (roleRow?.id) {
                const { data: createdProfile } = await supabase
                  .from('users_profile')
                  .upsert({
                    id: userId,
                    email: authEmail,
                    full_name: fullName,
                    role_id: roleRow.id,
                    is_active: true,
                    updated_at: new Date().toISOString()
                  }, { onConflict: 'id' })
                  .select('*, roles(code, name, is_full_access)')
                  .maybeSingle();
                if (createdProfile) profile = createdProfile;
              }
            } catch (_) {
              // Continuar con metadatos seguros si RLS restringe upsert
            }
          }

          const roleCode = normalizeRoleCode(profile?.roles?.code || metaRole);
          const roleId = profile?.role_id;
          const rolePermissions = {};
          const permissionsOverrides = {};

          if (roleId) {
            const { data: rpRows } = await supabase
              .from('role_permissions')
              .select('*, system_modules(code)')
              .eq('role_id', roleId);

            (rpRows || []).forEach(row => {
              const mCode = row.system_modules?.code;
              if (mCode) {
                rolePermissions[mCode] = {
                  view: row.can_view,
                  create: row.can_create,
                  edit: row.can_edit,
                  authorize: row.can_authorize,
                  cancel: row.can_cancel,
                  export: row.can_export
                };
              }
            });
          }

          const { data: overrideRows } = await supabase
            .from('user_permission_overrides')
            .select('*, system_modules(code)')
            .eq('user_id', userId);

          (overrideRows || []).forEach(row => {
            const mCode = row.system_modules?.code;
            if (mCode) {
              permissionsOverrides[mCode] = {
                view: row.can_view,
                create: row.can_create,
                edit: row.can_edit,
                authorize: row.can_authorize,
                cancel: row.can_cancel,
                export: row.can_export
              };
            }
          });

          const initials = fullName.split(' ').slice(0, 2).map(w => w[0]).join('').toUpperCase() || 'AR';

          return {
            success: true,
            source: 'supabase',
            user: {
              id: userId,
              email: authEmail,
              personalEmail: localMatch?.personalEmail || '',
              username: localMatch?.username || '',
              businessPhone: localMatch?.businessPhone || '',
              personalPhone: localMatch?.personalPhone || '',
              avatarUrl: authData.user.user_metadata?.avatar_url || localMatch?.avatarUrl || '',
              signatureDataUrl: authData.user.user_metadata?.signature_data_url || localMatch?.signatureDataUrl || '',
              signaturePdfUrl: authData.user.user_metadata?.signature_pdf_url || localMatch?.signaturePdfUrl || '',
              name: fullName,
              role: roleCode,
              assignedProject: profile?.assigned_project || localMatch?.assignedProject || null,
              avatar: initials,
              rolePermissions,
              permissionsOverrides,
              gerenteScopes: localMatch?.gerenteScopes || DataService.getGerenteScopes(userId),
              token: authData.session?.access_token
            }
          };
        }

        // Si existen credenciales inválidas, verificar si coincide estrictamente con contraseña local registrada (p. ej. bootstrap inicial)
        if (authError) {
          const validLocalFallback = localMatch && (
            (localMatch.password && localMatch.password === cleanPassword) ||
            (localMatch.id === 'u-superadmin' && cleanPassword === SUPERADMIN_DEFAULT_PASS)
          );
          if (!validLocalFallback) {
            return {
              success: false,
              error: 'Correo, teléfono, usuario o contraseña incorrectos. Verifica tus datos.'
            };
          }
        }
      } catch (err) {
        console.warn('Error en autenticación en línea, validando respaldo local:', err);
      }
    }

    // Respaldo local con validación estricta de contraseña
    if (!localMatch) {
      return {
        success: false,
        error: 'Usuario, correo, teléfono o contraseña incorrectos. Verifica tus datos.'
      };
    }

    const expectedPass = localMatch.password || (localMatch.id === 'u-superadmin' ? SUPERADMIN_DEFAULT_PASS : '');
    if (!expectedPass || cleanPassword !== expectedPass) {
      return {
        success: false,
        error: 'Usuario, correo, teléfono o contraseña incorrectos. Verifica tus datos.'
      };
    }

    const roleCode = normalizeRoleCode(localMatch.role);
    const fullName = localMatch.name || localMatch.full_name || localMatch.email.split('@')[0];
    const initials = fullName.split(' ').slice(0, 2).map(w => w[0]).join('').toUpperCase() || 'AR';

    return {
      success: true,
      source: 'local',
      user: {
        id: localMatch.id,
        email: localMatch.email,
        personalEmail: localMatch.personalEmail || '',
        username: localMatch.username || '',
        businessPhone: localMatch.businessPhone || '',
        personalPhone: localMatch.personalPhone || '',
        avatarUrl: localMatch.avatarUrl || '',
        signatureDataUrl: localMatch.signatureDataUrl || '',
        signaturePdfUrl: localMatch.signaturePdfUrl || '',
        name: fullName,
        role: roleCode,
        assignedProject: localMatch.assignedProject || null,
        avatar: initials,
        rolePermissions: DEFAULT_ROLE_PERMISSIONS[roleCode] || DEFAULT_ROLE_PERMISSIONS.ASESOR,
        permissionsOverrides: localMatch.permissionsOverrides || {},
        gerenteScopes: localMatch.gerenteScopes || DataService.getGerenteScopes(localMatch.id),
        token: 'local-offline-session'
      }
    };
  },

  getProjects: async () => {
    if (canQueryOnline()) {
      try {
        const { data, error } = await withTimeout(supabase.from('projects').select('*').order('created_at'), 2000);
        if (!error && data) {
          localStorage.setItem('ar_projects_cache', JSON.stringify(data));
          return data;
        }
      } catch (err) {
        console.warn('Fallo consulta proyectos Supabase:', err);
      }
    }
    try {
      const saved = localStorage.getItem('ar_projects_cache');
      if (saved) return JSON.parse(saved);
    } catch { /* ignore */ }
    return INITIAL_PROJECTS;
  },

  isProjectCodeUnique: async (code, excludeId = null) => {
    const clean = String(code || '').trim().toUpperCase();
    if (!clean) return false;
    const all = await DataService.getProjects();
    return !all.some(p => (p.code || '').trim().toUpperCase() === clean && p.id !== excludeId);
  },

  addProject: async (projectPayload, actorUser = null) => {
    if (actorUser && ![ROLES.SUPERADMIN, ROLES.ADMINISTRADOR].includes(normalizeRoleCode(actorUser.role))) {
      return { success: false, error: 'Permiso denegado: únicamente SUPERADMIN o ADMINISTRADOR pueden crear proyectos.' };
    }
    const cleanCode = String(projectPayload.code || '').trim().toUpperCase();
    if (!cleanCode || !(await DataService.isProjectCodeUnique(cleanCode))) {
      return { success: false, error: `La clave de proyecto "${cleanCode}" ya existe o es inválida.` };
    }
    const newProj = {
      id: projectPayload.id || `PROJ-${Date.now().toString().slice(-6)}`,
      ...projectPayload,
      code: cleanCode,
      status: projectPayload.status || 'ACTIVO',
      created_at: new Date().toISOString(),
      updated_at: new Date().toISOString()
    };

    if (isSupabaseConfigured() && typeof navigator !== 'undefined' && navigator.onLine) {
      try {
        const { data, error } = await supabase.from('projects').insert([{
          code: newProj.code,
          name: newProj.name,
          location_text: newProj.location_text || '',
          total_area_m2: Number(newProj.total_area_m2) || 0,
          status: newProj.status
        }]).select().maybeSingle();
        if (!error && data?.id) {
          newProj.id = data.id;
        }
      } catch (err) {
        console.warn('Supabase addProject fallback:', err);
      }
    }

    const current = await DataService.getProjects();
    const updated = [newProj, ...current.filter(p => p.id !== newProj.id)];
    try { localStorage.setItem('ar_projects_cache', JSON.stringify(updated)); } catch { /* ignore */ }
    return { success: true, project: newProj, projects: updated };
  },

  updateProject: async (projectId, updates) => {
    const cleanCode = updates.code ? String(updates.code).trim().toUpperCase() : undefined;
    if (cleanCode && !(await DataService.isProjectCodeUnique(cleanCode, projectId))) {
      return { success: false, error: `La clave de proyecto "${cleanCode}" ya está en uso.` };
    }
    const current = await DataService.getProjects();
    let updatedItem = null;
    const updated = current.map(p => {
      if (p.id !== projectId) return p;
      updatedItem = { ...p, ...updates, ...(cleanCode ? { code: cleanCode } : {}), updated_at: new Date().toISOString() };
      return updatedItem;
    });
    try { localStorage.setItem('ar_projects_cache', JSON.stringify(updated)); } catch { /* ignore */ }

    if (isSupabaseConfigured() && typeof navigator !== 'undefined' && navigator.onLine) {
      try {
        await supabase.from('projects').update({
          ...(updates.name ? { name: updates.name } : {}),
          ...(cleanCode ? { code: cleanCode } : {}),
          ...(updates.location_text !== undefined ? { location_text: updates.location_text } : {}),
          ...(updates.total_area_m2 !== undefined ? { total_area_m2: Number(updates.total_area_m2) || 0 } : {}),
          ...(updates.status ? { status: updates.status } : {}),
          updated_at: new Date().toISOString()
        }).eq('id', projectId);
      } catch (err) {
        console.warn('Supabase updateProject fallback:', err);
      }
    }
    return { success: true, project: updatedItem, projects: updated };
  },

  archiveProject: async (projectId, archived = true) => {
    return DataService.updateProject(projectId, { status: archived ? 'ARCHIVADO' : 'ACTIVO' });
  },

  getStagesAndBlocks: async (projectId = null) => {
    if (isSupabaseConfigured()) {
      try {
        let query = supabase.from('project_stages').select('*, stage_blocks(*)').order('stage_number');
        if (projectId) query = query.eq('project_id', projectId);
        const { data, error } = await query;
        if (!error && data) return data;
      } catch (err) {
        console.warn('Error consultando etapas/manzanas Supabase:', err);
      }
    }
    return [];
  },

  getUsersLocal: () => {
    try {
      const saved = localStorage.getItem('ar_users_rbac_cache');
      if (saved) {
        const parsed = JSON.parse(saved);
        if (Array.isArray(parsed) && parsed.length > 0) {
          // Migrar credenciales legadas del SuperAdmin hacia soporte@arcontrolinteligente.com
          let migrated = false;
          const next = parsed.map((u) => {
            if (u && (u.id === 'u-superadmin' || normalizeRoleCode(u.role) === ROLES.SUPERADMIN)) {
              const em = String(u.email || '').toLowerCase();
              if (em === 'chrisrey91@arcontrolinteligente.com' || em === 'admin@arcontrolinteligente.com' || !em) {
                migrated = true;
                return {
                  ...INITIAL_USERS[0],
                  ...u,
                  email: SUPERADMIN_DEFAULT_EMAIL,
                  username: 'soporte',
                  password: u.password && u.password !== 'arcontrol2026' ? u.password : SUPERADMIN_DEFAULT_PASS,
                  role: ROLES.SUPERADMIN
                };
              }
            }
            return u;
          });
          if (migrated) {
            try { localStorage.setItem('ar_users_rbac_cache', JSON.stringify(next)); } catch { /* ignore */ }
          }
          return next;
        }
      }
    } catch { /* ignore */ }
    return INITIAL_USERS;
  },

  getUsersWithPermissions: async () => {
    if (canQueryOnline()) {
      try {
        const { data: profiles, error } = await withTimeout(
          supabase.from('users_profile').select('*, roles(code, name)').order('created_at'),
          2000
        );
        if (!error && profiles && profiles.length > 0) {
          const { data: overrides } = await supabase
            .from('user_permission_overrides')
            .select('*, system_modules(code)');

          const localCache = DataService.getUsersLocal();
          const mapped = profiles.map(p => {
            const localRecord = localCache.find(l => l.id === p.id || (l.email || '').toLowerCase() === (p.email || '').toLowerCase());
            const userOverrides = {};
            (overrides || []).filter(o => o.user_id === p.id).forEach(o => {
              const code = o.system_modules?.code;
              if (code) {
                userOverrides[code] = {
                  view: o.can_view,
                  create: o.can_create,
                  edit: o.can_edit,
                  authorize: o.can_authorize,
                  cancel: o.can_cancel,
                  export: o.can_export
                };
              }
            });
            return {
              id: p.id,
              name: p.full_name,
              full_name: p.full_name,
              email: p.email,
              role: p.roles?.code || 'ASESOR',
              assignedProject: p.assigned_project || localRecord?.assignedProject || null,
              username: localRecord?.username || (p.email ? p.email.split('@')[0] : ''),
              personalEmail: localRecord?.personalEmail || '',
              businessPhone: localRecord?.businessPhone || '',
              personalPhone: localRecord?.personalPhone || '',
              address: localRecord?.address || '',
              importantDates: localRecord?.importantDates || '',
              avatarUrl: p.avatar_url || localRecord?.avatarUrl || '',
              signatureDataUrl: p.signature_data_url || localRecord?.signatureDataUrl || '',
              signaturePdfUrl: p.signature_pdf_url || localRecord?.signaturePdfUrl || '',
              password: localRecord?.password || '',
              status: p.is_active ? 'Activo' : 'Inactivo',
              is_active: p.is_active,
              permissionsOverrides: userOverrides,
              gerenteScopes: localRecord?.gerenteScopes || {}
            };
          });
          localStorage.setItem('ar_users_rbac_cache', JSON.stringify(mapped));
          return mapped;
        }
      } catch (err) {
        console.warn('Error consultando usuarios Supabase:', err);
      }
    }
    return DataService.getUsersLocal();
  },

  saveUsersList: async (usersList) => {
    try {
      localStorage.setItem('ar_users_rbac_cache', JSON.stringify(usersList));
    } catch { /* ignore */ }
    return usersList;
  },

  saveUserPermissionOverride: async (userId, moduleCode, actionKey, value) => {
    const users = DataService.getUsersLocal();
    const updated = users.map(u => {
      if (u.id !== userId) return u;
      const overrides = { ...(u.permissionsOverrides || {}) };
      overrides[moduleCode] = {
        ...(overrides[moduleCode] || {}),
        [actionKey]: value
      };
      return { ...u, permissionsOverrides: overrides };
    });
    localStorage.setItem('ar_users_rbac_cache', JSON.stringify(updated));

    if (isSupabaseConfigured()) {
      try {
        const { data: modRow } = await supabase
          .from('system_modules')
          .select('id')
          .eq('code', moduleCode)
          .maybeSingle();

        if (modRow?.id) {
          const dbColMap = {
            view: 'can_view',
            create: 'can_create',
            edit: 'can_edit',
            authorize: 'can_authorize',
            cancel: 'can_cancel',
            export: 'can_export'
          };
          const dbCol = dbColMap[actionKey];
          if (dbCol) {
            await supabase
              .from('user_permission_overrides')
              .upsert({
                user_id: userId,
                module_id: modRow.id,
                [dbCol]: value,
                updated_at: new Date().toISOString()
              }, { onConflict: 'user_id,module_id' });
          }
        }
      } catch (err) {
        console.warn('Error guardando override en Supabase:', err);
      }
    }

    return updated;
  },

  updateUserRole: async (userId, newRoleCode, actorUser = null) => {
    const targetRole = normalizeRoleCode(newRoleCode);
    const actorRole = actorUser ? normalizeRoleCode(actorUser.role) : ROLES.SUPERADMIN;
    if ((targetRole === ROLES.ADMINISTRADOR || targetRole === ROLES.SUPERADMIN) && actorRole !== ROLES.SUPERADMIN) {
      throw new Error('Gobernanza estricta: solo el SUPERADMIN puede registrar o promover al ADMINISTRADOR.');
    }
    const users = DataService.getUsersLocal();
    const updated = users.map(u => u.id === userId ? { ...u, role: targetRole } : u);
    localStorage.setItem('ar_users_rbac_cache', JSON.stringify(updated));

    if (isSupabaseConfigured()) {
      try {
        const { data: roleRow } = await supabase
          .from('roles')
          .select('id')
          .eq('code', targetRole)
          .maybeSingle();
        if (roleRow?.id) {
          await supabase
            .from('users_profile')
            .update({ role_id: roleRow.id, updated_at: new Date().toISOString() })
            .eq('id', userId);
        }
      } catch (err) {
        console.warn('Error actualizando rol en Supabase:', err);
      }
    }
    return updated;
  },

  updateUserProjectAssignment: async (userId, assignedProject, actorUser = null) => {
    const actorRole = actorUser ? normalizeRoleCode(actorUser.role) : ROLES.SUPERADMIN;
    if (actorRole !== ROLES.SUPERADMIN && actorRole !== ROLES.ADMINISTRADOR) {
      throw new Error('Solo SUPERADMIN o ADMINISTRADOR pueden asignar proyectos al personal.');
    }
    const cleanProject = assignedProject ? String(assignedProject).trim() : null;
    const users = DataService.getUsersLocal();
    const updated = users.map(u => u.id === userId ? { ...u, assignedProject: cleanProject } : u);
    localStorage.setItem('ar_users_rbac_cache', JSON.stringify(updated));
    return updated;
  },

  registerUserByGovernance: async ({
    actorUser,
    fullName,
    email,
    roleCode,
    password = '',
    assignedProject = null,
    username = '',
    personalEmail = '',
    businessPhone = '',
    personalPhone = '',
    address = '',
    importantDates = '',
    avatarUrl = '',
    signatureDataUrl = '',
    signaturePdfUrl = ''
  }) => {
    const actorRole = normalizeRoleCode(actorUser?.role);
    const targetRole = normalizeRoleCode(roleCode);

    if (actorRole !== ROLES.SUPERADMIN && actorRole !== ROLES.ADMINISTRADOR) {
      return { success: false, error: 'Permiso denegado: solo SUPERADMIN o ADMINISTRADOR pueden registrar usuarios.' };
    }
    if ((targetRole === ROLES.ADMINISTRADOR || targetRole === ROLES.SUPERADMIN) && actorRole !== ROLES.SUPERADMIN) {
      return { success: false, error: 'Gobernanza inicial estricta: únicamente el SUPERADMIN puede registrar al ADMINISTRADOR.' };
    }
    const cleanEmail = String(email || '').trim().toLowerCase();
    const cleanName = String(fullName || '').trim();
    const cleanPassword = String(password || '').trim();
    if (!cleanEmail || !cleanName || cleanPassword.length < 6) {
      return { success: false, error: 'Nombre completo, correo y contraseña (mínimo 6 caracteres) son obligatorios.' };
    }

    const existing = DataService.getUsersLocal();
    if (existing.some(u => (u.email || '').toLowerCase() === cleanEmail)) {
      return { success: false, error: `Ya existe un usuario registrado con el correo ${cleanEmail}.` };
    }

    const newUser = {
      id: `usr-${Date.now().toString().slice(-6)}`,
      name: cleanName,
      full_name: cleanName,
      username: String(username || '').trim() || cleanEmail.split('@')[0],
      email: cleanEmail,
      personalEmail: String(personalEmail || '').trim().toLowerCase(),
      businessPhone: String(businessPhone || '').trim(),
      personalPhone: String(personalPhone || '').trim(),
      address: String(address || '').trim(),
      importantDates: String(importantDates || '').trim(),
      avatarUrl: String(avatarUrl || '').trim(),
      signatureDataUrl: String(signatureDataUrl || '').trim(),
      signaturePdfUrl: String(signaturePdfUrl || '').trim(),
      password: cleanPassword,
      role: targetRole,
      assignedProject: assignedProject || null,
      status: 'Activo',
      is_active: true,
      avatar: cleanName.split(' ').slice(0, 2).map(w => w[0]).join('').toUpperCase() || 'AR',
      permissionsOverrides: {},
      gerenteScopes: targetRole === ROLES.GERENTE ? DataService.getGerenteScopes(null) : {},
      registered_by: actorUser?.email || actorUser?.name || 'SUPERADMIN',
      created_at: new Date().toISOString()
    };

    let cloudSynced = false;
    if (isSupabaseConfigured() && typeof navigator !== 'undefined' && navigator.onLine) {
      try {
        const { data: authRes, error: signUpErr } = await supabase.auth.signUp({
          email: cleanEmail,
          password: cleanPassword,
          options: { data: { full_name: cleanName, role_code: targetRole } }
        });
        if (!signUpErr && authRes?.user?.id) {
          newUser.id = authRes.user.id;
          cloudSynced = true;
        }
      } catch (err) {
        console.warn('Supabase signUp user fallback:', err);
      }
    }

    const updated = [...existing, newUser];
    await DataService.saveUsersList(updated);
    emitClientSyncStatus(cloudSynced, `Usuario ${cleanName}`);
    return { success: true, user: newUser, users: updated, synced: cloudSynced };
  },

  updateUserRecord: async ({ userId, patch = {}, actorUser }) => {
    const actorRole = normalizeRoleCode(actorUser?.role);
    if (actorRole !== ROLES.SUPERADMIN && actorRole !== ROLES.ADMINISTRADOR) {
      return { success: false, error: 'Solo SUPERADMIN o ADMINISTRADOR pueden editar usuarios.' };
    }
    const users = DataService.getUsersLocal();
    const target = users.find(u => u.id === userId);
    if (!target) return { success: false, error: 'Usuario no encontrado.' };
    if (normalizeRoleCode(target.role) === ROLES.SUPERADMIN && actorRole !== ROLES.SUPERADMIN) {
      return { success: false, error: 'Solo el SUPERADMIN puede modificar su propia cuenta maestra.' };
    }
    const nextRole = patch.role ? normalizeRoleCode(patch.role) : normalizeRoleCode(target.role);
    if ((nextRole === ROLES.ADMINISTRADOR || nextRole === ROLES.SUPERADMIN) && actorRole !== ROLES.SUPERADMIN && normalizeRoleCode(target.role) !== nextRole) {
      return { success: false, error: 'Solo el SUPERADMIN puede asignar el rol ADMINISTRADOR o SUPERADMIN.' };
    }

    const cleanName = String(patch.fullName ?? patch.name ?? target.name ?? '').trim();
    const cleanEmail = String(patch.email ?? target.email ?? '').trim().toLowerCase();
    const updatedUser = {
      ...target,
      ...patch,
      name: cleanName || target.name,
      full_name: cleanName || target.full_name,
      email: cleanEmail || target.email,
      role: nextRole,
      avatar: (cleanName || target.name || 'AR').split(' ').slice(0, 2).map(w => w[0]).join('').toUpperCase() || 'AR',
      updated_at: new Date().toISOString()
    };
    const updated = users.map(u => u.id === userId ? updatedUser : u);
    await DataService.saveUsersList(updated);
    emitClientSyncStatus(Boolean(isSupabaseConfigured() && typeof navigator !== 'undefined' && navigator.onLine), `Usuario ${updatedUser.name}`);
    return { success: true, user: updatedUser, users: updated };
  },

  deleteUserRecord: async ({ userId, actorUser }) => {
    const actorRole = normalizeRoleCode(actorUser?.role);
    if (actorRole !== ROLES.SUPERADMIN && actorRole !== ROLES.ADMINISTRADOR) {
      return { success: false, error: 'Solo SUPERADMIN o ADMINISTRADOR pueden eliminar usuarios.' };
    }
    const users = DataService.getUsersLocal();
    const target = users.find(u => u.id === userId);
    if (!target) return { success: false, error: 'Usuario no encontrado.' };
    if (target.id === 'u-superadmin' || normalizeRoleCode(target.role) === ROLES.SUPERADMIN) {
      return { success: false, error: 'La cuenta maestra SUPERADMIN no puede eliminarse.' };
    }
    if (normalizeRoleCode(target.role) === ROLES.ADMINISTRADOR && actorRole !== ROLES.SUPERADMIN) {
      return { success: false, error: 'Solo el SUPERADMIN puede eliminar al ADMINISTRADOR.' };
    }
    const updated = users.filter(u => u.id !== userId);
    await DataService.saveUsersList(updated);
    emitClientSyncStatus(Boolean(isSupabaseConfigured() && typeof navigator !== 'undefined' && navigator.onLine), `Baja de ${target.name}`);
    return { success: true, users: updated };
  },

  completeInitialSetupWizard: async ({ agencySettings, adminData, superUser }) => {
    if (!superUser || normalizeRoleCode(superUser.role) !== ROLES.SUPERADMIN) {
      return { success: false, error: 'Solo el Super Usuario puede completar la configuración inicial.' };
    }
    if (!String(agencySettings?.name || '').trim()) {
      return { success: false, error: 'El nombre oficial de la inmobiliaria es obligatorio.' };
    }
    const adminName = String(adminData?.fullName || '').trim();
    const adminEmail = String(adminData?.email || '').trim().toLowerCase();
    const adminPassword = String(adminData?.password || '').trim();
    if (!adminName || !adminEmail || adminPassword.length < 6) {
      return { success: false, error: 'Completa el Administrador Inicial: nombre completo, correo y contraseña (mínimo 6 caracteres).' };
    }

    const users = DataService.getUsersLocal();
    const existingAdmin = users.find(u => normalizeRoleCode(u.role) === ROLES.ADMINISTRADOR || (u.email || '').toLowerCase() === adminEmail);
    let adminResult;
    if (existingAdmin) {
      adminResult = await DataService.updateUserRecord({
        userId: existingAdmin.id,
        actorUser: superUser,
        patch: {
          fullName: adminName,
          email: adminEmail,
          username: adminData.username || adminEmail.split('@')[0],
          personalEmail: adminData.personalEmail || '',
          businessPhone: adminData.businessPhone || '',
          personalPhone: adminData.personalPhone || '',
          address: adminData.address || '',
          importantDates: adminData.importantDates || '',
          avatarUrl: adminData.avatarUrl || '',
          password: adminPassword,
          role: ROLES.ADMINISTRADOR
        }
      });
    } else {
      adminResult = await DataService.registerUserByGovernance({
        actorUser: superUser,
        fullName: adminName,
        email: adminEmail,
        roleCode: ROLES.ADMINISTRADOR,
        password: adminPassword,
        username: adminData.username || '',
        personalEmail: adminData.personalEmail || '',
        businessPhone: adminData.businessPhone || '',
        personalPhone: adminData.personalPhone || '',
        address: adminData.address || '',
        importantDates: adminData.importantDates || '',
        avatarUrl: adminData.avatarUrl || ''
      });
    }
    if (!adminResult.success) return adminResult;

    const savedCompany = {
      ...agencySettings,
      adminEmail,
      setupCompleted: true,
      updatedAt: new Date().toISOString()
    };
    try { localStorage.setItem('ar_company_settings', JSON.stringify(savedCompany)); } catch { /* ignore */ }

    let cloudSynced = false;
    if (canQueryOnline()) {
      try {
        await supabase.auth.updateUser({
          data: {
            company_setup_v1: savedCompany,
            setup_completed: true
          }
        });
        await supabase.from('system_settings').upsert({
          key: 'company_profile',
          value: savedCompany,
          updated_at: savedCompany.updatedAt
        }, { onConflict: 'key' }).then(() => { cloudSynced = true; }).catch(() => {});
      } catch { /* fallback to local + metadata */ }
    }
    emitClientSyncStatus(cloudSynced || canQueryOnline(), 'Configuración Inicial');
    return { success: true, companySettings: savedCompany, adminUser: adminResult.user, cloudSynced };
  },

  fetchCloudSetupState: async (currentCompanySettings = {}) => {
    const localUsers = DataService.getUsersLocal() || [];
    let resolvedCompany = currentCompanySettings || {};
    let hasAdmin = localUsers.some(
      u => normalizeRoleCode(u.role) === ROLES.ADMINISTRADOR && String(u.email || '').toLowerCase() !== SUPERADMIN_DEFAULT_EMAIL
    );

    if (canQueryOnline()) {
      try {
        const [{ data: authUserRes }, { data: sysRow }, { data: cloudProfiles }] = await Promise.all([
          withTimeout(supabase.auth.getUser(), 2000).catch(() => ({ data: null })),
          withTimeout(supabase.from('system_settings').select('value').eq('key', 'company_profile').maybeSingle(), 2000).catch(() => ({ data: null })),
          withTimeout(supabase.from('users_profile').select('id, email, roles(code)').eq('is_active', true), 2000).catch(() => ({ data: null }))
        ]);

        const metaCompany = authUserRes?.user?.user_metadata?.company_setup_v1;
        const dbCompany = sysRow?.value && typeof sysRow.value === 'object' ? sysRow.value : null;
        const cloudCompany = dbCompany || metaCompany;
        if (cloudCompany?.name && cloudCompany.name !== 'AR CONTROL INTELIGENTE') {
          resolvedCompany = { ...resolvedCompany, ...cloudCompany, setupCompleted: true };
          try { localStorage.setItem('ar_company_settings', JSON.stringify(resolvedCompany)); } catch { /* ignore */ }
          const cloudAdminEmail = String(cloudCompany.adminEmail || '').trim().toLowerCase();
          if (cloudAdminEmail && cloudAdminEmail.includes('@') && cloudAdminEmail !== SUPERADMIN_DEFAULT_EMAIL) {
            hasAdmin = true;
          }
        }
        if (Array.isArray(cloudProfiles)) {
          const cloudHasAdmin = cloudProfiles.some(
            p => normalizeRoleCode(p.roles?.code) === ROLES.ADMINISTRADOR && String(p.email || '').toLowerCase() !== SUPERADMIN_DEFAULT_EMAIL
          );
          if (cloudHasAdmin) hasAdmin = true;
        }
      } catch { /* keep local fallback */ }
    } else {
      const cachedAdminEmail = String(resolvedCompany?.adminEmail || '').trim().toLowerCase();
      if (resolvedCompany?.setupCompleted && cachedAdminEmail.includes('@') && cachedAdminEmail !== SUPERADMIN_DEFAULT_EMAIL) {
        hasAdmin = true;
      }
    }

    const isConfigured = Boolean(
      resolvedCompany?.setupCompleted &&
      resolvedCompany?.name &&
      resolvedCompany.name !== 'AR CONTROL INTELIGENTE'
    );
    return {
      isConfigured: isConfigured && hasAdmin,
      hasCompany: isConfigured,
      hasAdmin,
      companySettings: resolvedCompany
    };
  },

  updateOwnProfileSignatureAndAvatar: async ({ userId, email, signatureDataUrl, signaturePdfUrl, avatarUrl, fullName }) => {
    const users = DataService.getUsersLocal();
    const cleanEmail = String(email || '').trim().toLowerCase();
    let updatedUser = null;
    const updated = users.map(u => {
      const match = (userId && u.id === userId) || (cleanEmail && String(u.email || '').toLowerCase() === cleanEmail);
      if (!match) return u;
      const nextName = String(fullName || u.name || '').trim() || u.name;
      updatedUser = {
        ...u,
        name: nextName,
        full_name: nextName,
        ...(avatarUrl !== undefined ? { avatarUrl } : {}),
        ...(signatureDataUrl !== undefined ? { signatureDataUrl } : {}),
        ...(signaturePdfUrl !== undefined ? { signaturePdfUrl } : {}),
        avatar: nextName.split(' ').slice(0, 2).map(w => w[0]).join('').toUpperCase() || u.avatar || 'AR',
        updated_at: new Date().toISOString()
      };
      return updatedUser;
    });

    await DataService.saveUsersList(updated);
    let cloudSynced = false;
    if (canQueryOnline() && updatedUser) {
      try {
        await supabase.auth.updateUser({
          data: {
            full_name: updatedUser.name,
            ...(updatedUser.avatarUrl ? { avatar_url: updatedUser.avatarUrl } : {}),
            ...(updatedUser.signatureDataUrl ? { signature_data_url: updatedUser.signatureDataUrl } : {}),
            ...(updatedUser.signaturePdfUrl ? { signature_pdf_url: updatedUser.signaturePdfUrl } : {})
          }
        });
        cloudSynced = true;
      } catch { /* ignore if auth session is local fallback */ }
    }
    emitClientSyncStatus(cloudSynced, `Perfil ${updatedUser?.name || ''}`);
    return { success: Boolean(updatedUser), user: updatedUser, users: updated, synced: cloudSynced };
  },

  getGerenteScopes: (userId = null) => {
    try {
      if (userId) {
        const users = DataService.getUsersLocal();
        const found = users.find(u => u.id === userId);
        if (found?.gerenteScopes && Object.keys(found.gerenteScopes).length > 0) {
          return { ...DEFAULT_GERENTE_SCOPES, ...found.gerenteScopes };
        }
      }
      const raw = localStorage.getItem('ar_gerente_role_scopes');
      return raw ? { ...DEFAULT_GERENTE_SCOPES, ...JSON.parse(raw) } : { ...DEFAULT_GERENTE_SCOPES };
    } catch {
      return { ...DEFAULT_GERENTE_SCOPES };
    }
  },

  saveGerenteScopes: async (scopes, userId = null) => {
    if (userId) {
      const users = DataService.getUsersLocal();
      const updated = users.map(u => u.id === userId ? { ...u, gerenteScopes: { ...DEFAULT_GERENTE_SCOPES, ...scopes } } : u);
      localStorage.setItem('ar_users_rbac_cache', JSON.stringify(updated));
      return updated;
    }
    try {
      localStorage.setItem('ar_gerente_role_scopes', JSON.stringify({ ...DEFAULT_GERENTE_SCOPES, ...scopes }));
    } catch { /* ignore */ }
    return scopes;
  },

  resetUserPasswordByAdmin: async ({ email, newPassword, actorUser }) => {
    const actorRole = normalizeRoleCode(actorUser?.role);
    if (actorRole !== ROLES.SUPERADMIN && actorRole !== ROLES.ADMINISTRADOR) {
      return { success: false, error: 'Solo SUPERADMIN o ADMINISTRADOR pueden restablecer contraseñas.' };
    }
    const cleanEmail = String(email || '').trim().toLowerCase();
    const cleanPass = String(newPassword || '').trim();
    if (!cleanEmail || cleanPass.length < 6) {
      return { success: false, error: 'Correo válido y nueva contraseña (mínimo 6 caracteres) son requeridos.' };
    }
    const users = DataService.getUsersLocal();
    const target = users.find(u => (u.email || '').toLowerCase() === cleanEmail);
    if (!target) {
      return { success: false, error: `No existe usuario registrado con el correo ${cleanEmail}.` };
    }
    if (normalizeRoleCode(target.role) === ROLES.SUPERADMIN && actorRole !== ROLES.SUPERADMIN) {
      return { success: false, error: 'Solo el SUPERADMIN puede restablecer su propia contraseña maestra.' };
    }
    const updated = users.map(u => (u.email || '').toLowerCase() === cleanEmail ? { ...u, password: cleanPass, updated_at: new Date().toISOString() } : u);
    await DataService.saveUsersList(updated);
    return { success: true, user: updated.find(u => (u.email || '').toLowerCase() === cleanEmail), users: updated };
  },

  updateSuperAdminProfile: async ({ fullName, email, password }) => {
    const cleanEmail = String(email || '').trim().toLowerCase();
    const cleanName = String(fullName || '').trim();
    const cleanPass = String(password || '').trim();
    if (!cleanEmail || !cleanName || cleanPass.length < 6) {
      return { success: false, error: 'Nombre, correo y contraseña (mínimo 6 caracteres) son obligatorios.' };
    }
    const users = DataService.getUsersLocal();
    const idx = users.findIndex(u => u.id === 'u-superadmin' || normalizeRoleCode(u.role) === ROLES.SUPERADMIN);
    let updated;
    if (idx >= 0) {
      updated = users.map((u, i) => i === idx ? {
        ...u,
        name: cleanName,
        full_name: cleanName,
        email: cleanEmail,
        password: cleanPass,
        role: ROLES.SUPERADMIN,
        is_active: true,
        status: 'Activo'
      } : u);
    } else {
      updated = [{
        id: 'u-superadmin',
        name: cleanName,
        full_name: cleanName,
        email: cleanEmail,
        password: cleanPass,
        role: ROLES.SUPERADMIN,
        status: 'Activo',
        is_active: true,
        avatar: cleanName.split(' ').slice(0, 2).map(w => w[0]).join('').toUpperCase() || 'SA',
        permissionsOverrides: {},
        gerenteScopes: {}
      }, ...users];
    }
    await DataService.saveUsersList(updated);
    return { success: true, users: updated };
  },

  // Fusión segura offline-first y contra eventos fuera de orden
  mergeLotsPreservingOffline: (cloudLots = [], localLots = [], pendingQueue = []) => {
    const normalizeLot = (d) => ({
      ...d,
      area: d.area_m2 || d.area || 0,
      block: d.block_code || d.block || 'MZA-A',
      status: String(d.status || 'disponible').toLowerCase()
    });
    const pendingLotIds = new Set();
    const pendingLotKeys = new Set();
    (Array.isArray(pendingQueue) ? pendingQueue : []).forEach(q => {
      if (q?.type === 'LOT_STATUS' && q.payload?.lotId) pendingLotIds.add(String(q.payload.lotId));
      if (q?.type === 'LOT' && q.payload) {
        if (q.payload.id) pendingLotIds.add(String(q.payload.id));
        if (q.payload.block && q.payload.lot_number) {
          pendingLotKeys.add(`${String(q.payload.block).toUpperCase()}::${String(q.payload.lot_number).toUpperCase()}`);
        }
      }
    });
    const localMap = new Map();
    const localKeyMap = new Map();
    (Array.isArray(localLots) ? localLots : []).forEach(raw => {
      const l = normalizeLot(raw);
      if (l.id != null) localMap.set(String(l.id), l);
      if (l.block && l.lot_number) {
        localKeyMap.set(`${String(l.block).toUpperCase()}::${String(l.lot_number).toUpperCase()}`, l);
      }
    });
    const mergedMap = new Map();
    (Array.isArray(cloudLots) ? cloudLots : []).forEach(raw => {
      const cloud = normalizeLot(raw);
      const idKey = cloud.id != null ? String(cloud.id) : '';
      const compKey = `${String(cloud.block).toUpperCase()}::${String(cloud.lot_number).toUpperCase()}`;
      const local = (idKey && localMap.get(idKey)) || localKeyMap.get(compKey);
      const hasPending = (idKey && pendingLotIds.has(idKey)) || pendingLotKeys.has(compKey);
      const localTs = local ? Date.parse(local.updated_at || local.last_updated || 0) : 0;
      const cloudTs = Date.parse(cloud.updated_at || cloud.last_updated || 0);
      if (local && (hasPending || (Number.isFinite(localTs) && Number.isFinite(cloudTs) && localTs > cloudTs))) {
        mergedMap.set(idKey || compKey, local);
      } else {
        const preservedGps = local ? {
          gps_lat: cloud.gps_lat ?? local.gps_lat,
          gps_lng: cloud.gps_lng ?? local.gps_lng,
          gps_accuracy: cloud.gps_accuracy ?? local.gps_accuracy
        } : {};
        mergedMap.set(idKey || compKey, { ...cloud, ...preservedGps });
      }
    });
    // Preserve offline-created local lots not yet in cloud
    localMap.forEach((local, idKey) => {
      const compKey = `${String(local.block).toUpperCase()}::${String(local.lot_number).toUpperCase()}`;
      if (!mergedMap.has(idKey) && !mergedMap.has(compKey)) {
        if (pendingLotIds.has(idKey) || pendingLotKeys.has(compKey) || String(idKey).startsWith('LOT-')) {
          mergedMap.set(idKey || compKey, local);
        }
      }
    });
    return Array.from(mergedMap.values());
  },

  // Obtener todos los lotes
  getLots: async () => {
    let localCache = [];
    try {
      const saved = localStorage.getItem('ar_lots_cache');
      if (saved) localCache = JSON.parse(saved);
    } catch { /* ignore */ }
    let pendingQueue = [];
    try {
      pendingQueue = JSON.parse(localStorage.getItem('ar_pending_sync_queue_v1') || '[]');
    } catch { /* ignore */ }

    if (canQueryOnline()) {
      try {
        const { data, error } = await withTimeout(supabase.from('lots').select('*').order('lot_number'), 2000);
        if (!error && data) {
          const merged = DataService.mergeLotsPreservingOffline(data, localCache, pendingQueue);
          localStorage.setItem('ar_lots_cache', JSON.stringify(merged));
          return merged;
        }
      } catch (err) {
        console.warn('Fallo consulta Supabase, usando respaldo local:', err);
      }
    }

    if (Array.isArray(localCache) && localCache.length > 0) return localCache;
    return INITIAL_LOTS;
  },

  // Guardar/Actualizar estado de un lote
  saveLotStatus: async (lotId, newStatus, extraData = {}) => {
    let cloudSynced = false;
    const nowIso = new Date().toISOString();
    const safeCloudPatch = {
      status: String(newStatus || 'DISPONIBLE').toUpperCase(),
      updated_at: nowIso,
      ...(extraData?.gps_lat != null ? { gps_lat: extraData.gps_lat } : {}),
      ...(extraData?.gps_lng != null ? { gps_lng: extraData.gps_lng } : {}),
      ...(extraData?.gps_accuracy != null ? { gps_accuracy: extraData.gps_accuracy } : {}),
      ...(typeof extraData?.notes === 'string' ? { notes: extraData.notes } : {})
    };
    if (canQueryOnline()) {
      try {
        const { error } = await supabase
          .from('lots')
          .update(safeCloudPatch)
          .eq('id', lotId);
        if (!error) cloudSynced = true;
      } catch (err) {
        console.warn('Error guardando en Supabase:', err);
      }
    }

    try {
      let currentLots = [];
      try {
        currentLots = JSON.parse(localStorage.getItem('ar_lots_cache') || '[]');
      } catch { /* ignore */ }
      if (!Array.isArray(currentLots) || currentLots.length === 0) {
        currentLots = await DataService.getLots();
      }
      const updatedLots = currentLots.map(lot => {
        if (lot.id === lotId) {
          return {
            ...lot,
            status: newStatus.toLowerCase(),
            ...extraData,
            updated_at: nowIso,
            last_updated: nowIso
          };
        }
        return lot;
      });
      localStorage.setItem('ar_lots_cache', JSON.stringify(updatedLots));
      if (!cloudSynced) {
        try {
          const prevQ = JSON.parse(localStorage.getItem('ar_pending_sync_queue_v1') || '[]');
          const filteredQ = prevQ.filter(q => !(q?.type === 'LOT_STATUS' && String(q?.payload?.lotId) === String(lotId)));
          filteredQ.push({
            id: `SYNC-${Date.now()}`,
            type: 'LOT_STATUS',
            label: `Lote ${lotId}`,
            payload: { lotId, status: newStatus, extraData, updated_at: nowIso },
            queued_at: nowIso
          });
          localStorage.setItem('ar_pending_sync_queue_v1', JSON.stringify(filteredQ.slice(-200)));
          if (typeof window !== 'undefined') window.dispatchEvent(new Event('ar_sync_queue_updated'));
        } catch { /* ignore */ }
      }
      emitClientSyncStatus(cloudSynced, `Lote ${newStatus.toUpperCase()}`);
      if (typeof window !== 'undefined') {
        window.dispatchEvent(new CustomEvent('ar_lots_sales_realtime', { detail: { table: 'lots', lotId } }));
      }
      if (typeof BroadcastChannel !== 'undefined') {
        try {
          const bc = new BroadcastChannel('ar_control_erp_rt');
          bc.postMessage({ table: 'lots', lotId });
          bc.close();
        } catch { /* ignore */ }
      }
      return updatedLots;
    } catch (e) {
      console.error('Error al guardar localmente lote:', e);
      return INITIAL_LOTS;
    }
  },

  // Obtener prospectos y clientes
  getClients: async () => {
    if (canQueryOnline()) {
      try {
        const { data, error } = await withTimeout(supabase.from('clients').select('*').order('created_at', { ascending: false }), 2000);
        if (!error && data) {
          localStorage.setItem('ar_clients_cache', JSON.stringify(data));
          return data;
        }
      } catch (err) {
        console.warn('Fallo consulta clientes Supabase:', err);
      }
    }

    try {
      const saved = localStorage.getItem('ar_clients_cache');
      if (saved) return JSON.parse(saved);
    } catch { /* ignore */ }
    return INITIAL_CLIENTS;
  },

  // Agregar nuevo prospecto / cliente
  addClient: async (clientPayload) => {
    const newClient = {
      id: `CLI-${Date.now().toString().slice(-4)}`,
      created_at: new Date().toISOString(),
      ...clientPayload
    };

    let cloudSynced = false;
    const manualOffline = typeof localStorage !== 'undefined' && localStorage.getItem('ar_manual_offline_mode') === 'true';
    if (isSupabaseConfigured() && !manualOffline && (typeof navigator === 'undefined' || navigator.onLine !== false)) {
      try {
        const { error } = await supabase.from('clients').insert([{
          full_name: newClient.full_name,
          phone: newClient.phone,
          email: newClient.email,
        }]);
        if (!error) cloudSynced = true;
      } catch (err) {
        console.warn('Error insertando cliente en Supabase:', err);
      }
    }

    try {
      const current = await DataService.getClients();
      const updated = [newClient, ...current];
      localStorage.setItem('ar_clients_cache', JSON.stringify(updated));
      if (!cloudSynced) {
        try {
          const q = JSON.parse(localStorage.getItem('ar_pending_sync_queue_v1') || '[]');
          q.push({ id: `SYNC-${Date.now()}`, type: 'CLIENT', label: newClient.full_name || 'Cliente', payload: newClient, queued_at: new Date().toISOString() });
          localStorage.setItem('ar_pending_sync_queue_v1', JSON.stringify(q.slice(-200)));
          if (typeof window !== 'undefined') window.dispatchEvent(new Event('ar_sync_queue_updated'));
        } catch { /* ignore */ }
      }
      emitClientSyncStatus(cloudSynced, `Cliente ${newClient.full_name || ''}`);
      return updated;
    } catch {
      return [newClient];
    }
  },

  // Actualizar cliente
  updateClient: async (clientId, updates) => {
    let cloudSynced = false;
    const manualOffline = typeof localStorage !== 'undefined' && localStorage.getItem('ar_manual_offline_mode') === 'true';
    if (isSupabaseConfigured() && !manualOffline && (typeof navigator === 'undefined' || navigator.onLine !== false)) {
      try {
        const { error } = await supabase.from('clients').update(updates).eq('id', clientId);
        if (!error) cloudSynced = true;
      } catch (err) {
        console.warn('Error actualizando cliente en Supabase:', err);
      }
    }

    try {
      const current = await DataService.getClients();
      const updated = current.map(c => c.id === clientId ? { ...c, ...updates } : c);
      localStorage.setItem('ar_clients_cache', JSON.stringify(updated));
      if (!cloudSynced) {
        try {
          const q = JSON.parse(localStorage.getItem('ar_pending_sync_queue_v1') || '[]');
          q.push({ id: `SYNC-${Date.now()}`, type: 'CLIENT_UPDATE', label: `Cliente ${clientId}`, payload: { clientId, updates }, queued_at: new Date().toISOString() });
          localStorage.setItem('ar_pending_sync_queue_v1', JSON.stringify(q.slice(-200)));
          if (typeof window !== 'undefined') window.dispatchEvent(new Event('ar_sync_queue_updated'));
        } catch { /* ignore */ }
      }
      emitClientSyncStatus(cloudSynced, `Actualización de cliente`);
      return updated;
    } catch {
      return [];
    }
  },

  // Función atómica para apartados (RPC create_reservation_atomic o respaldo local anti-concurrencia)
  createReservationAtomic: async (reservationData) => {
    if (isSupabaseConfigured() && typeof navigator !== 'undefined' && navigator.onLine) {
      try {
        const { data, error } = await supabase.rpc('create_reservation_atomic', {
          p_user_id: reservationData.userId || '00000000-0000-0000-0000-000000000000',
          p_lot_id: reservationData.lotId,
          p_client_id: reservationData.clientId,
          p_advisor_id: reservationData.advisorId || null,
          p_folio: reservationData.folio || `RES-${Date.now().toString().slice(-6)}`,
          p_amount: reservationData.amount,
          p_payment_method: reservationData.paymentMethod || 'TRANSFERENCIA',
          p_bank_reference: reservationData.bankReference || '',
          p_expires_at: reservationData.expiresAt || new Date(Date.now() + 15 * 24 * 3600 * 1000).toISOString(),
          p_notes: reservationData.notes || ''
        });
        if (!error && data) {
          await DataService.saveLotStatus(reservationData.lotId, 'apartado', {
            client_name: reservationData.clientName || 'Cliente Asignado',
            deposit: reservationData.amount,
            reservation_date: new Date().toISOString().slice(0, 10)
          });
          return { success: true, source: 'supabase', data };
        }
        if (error && error.message && (error.message.includes('LOTE_NO_DISPONIBLE') || error.message.includes('PERMISO_DENEGADO'))) {
          return { success: false, error: error.message };
        }
      } catch (err) {
        console.warn('RPC Supabase create_reservation_atomic fallo, aplicando control local:', err);
      }
    }

    // Control local atómico robusto
    try {
      const lots = await DataService.getLots();
      const lot = lots.find(l => l.id === reservationData.lotId);
      if (!lot) return { success: false, error: 'LOTE_NO_ENCONTRADO' };
      if ((lot.status || '').toLowerCase() !== 'disponible') {
        return { success: false, error: `LOTE_NO_DISPONIBLE: Estado actual ${lot.status.toUpperCase()}` };
      }

      await DataService.saveLotStatus(reservationData.lotId, 'apartado', {
        client_name: reservationData.clientName || 'Cliente Asignado',
        deposit: reservationData.amount,
        advisor: reservationData.advisorName || 'Asesor',
        reservation_date: new Date().toISOString().slice(0, 10)
      });

      return { success: true, source: 'local', data: { id: `RES-${Date.now()}`, ...reservationData } };
    } catch (e) {
      return { success: false, error: e.message };
    }
  }
};
