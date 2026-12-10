import { createClient } from '@supabase/supabase-js';
import { DEFAULT_ROLE_PERMISSIONS, normalizeRoleCode } from './permissions.js';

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

export const INITIAL_PROJECTS = [
  { id: 'ENC-01', code: 'ENC-01', name: 'Residencial Campestre Los Encinos', location_text: 'Carretera Nacional Km 42', status: 'ACTIVO', total_area_m2: 18500 },
  { id: 'HSM-02', code: 'HSM-02', name: 'Hacienda Real San Miguel', location_text: 'Valle de Santiago Sur', status: 'ACTIVO', total_area_m2: 24000 },
  { id: 'RVE-03', code: 'RVE-03', name: 'Residencial Vista Esmeralda', location_text: 'Loma Dorada Poniente', status: 'ACTIVO', total_area_m2: 14200 }
];

// ============================================================================
// DATOS PRECARGADOS INICIALES (MANZANAS A, B Y C) CON LOS 6 ESTADOS OFICIALES
// ============================================================================
export const INITIAL_LOTS = [
  // MANZANA A (10 Lotes)
  { id: 'LOT-A01', project_code: 'ENC-01', block: 'MZA-A', lot_number: '01', area: 200.0, price_per_m2: 1250, total_price: 250000, status: 'disponible', frontage: 10, depth: 20, stage: 'Etapa 1', orientation: 'Norte', client_name: null, advisor: 'ChrisRey91' },
  { id: 'LOT-A02', project_code: 'ENC-01', block: 'MZA-A', lot_number: '02', area: 200.0, price_per_m2: 1250, total_price: 250000, status: 'apartado', frontage: 10, depth: 20, stage: 'Etapa 1', orientation: 'Norte', client_name: 'Dr. Roberto Méndez', advisor: 'ChrisRey91', deposit: 10000, reservation_date: '2026-10-18' },
  { id: 'LOT-A03', project_code: 'ENC-01', block: 'MZA-A', lot_number: '03', area: 250.0, price_per_m2: 1300, total_price: 325000, status: 'vendido', frontage: 12.5, depth: 20, stage: 'Etapa 1', orientation: 'Norte - Esquina', client_name: 'Arq. Mariana Silva', advisor: 'ChrisRey91', contract_date: '2026-09-15' },
  { id: 'LOT-A04', project_code: 'ENC-01', block: 'MZA-A', lot_number: '04', area: 200.0, price_per_m2: 1250, total_price: 250000, status: 'reservado', frontage: 10, depth: 20, stage: 'Etapa 1', orientation: 'Norte', client_name: 'Lic. Jorge Domínguez', advisor: 'Laura Gómez', deposit: 15000 },
  { id: 'LOT-A05', project_code: 'ENC-01', block: 'MZA-A', lot_number: '05', area: 200.0, price_per_m2: 1250, total_price: 250000, status: 'apartado', frontage: 10, depth: 20, stage: 'Etapa 1', orientation: 'Norte', client_name: 'Ing. Carlos Peralta', advisor: 'Laura Gómez', deposit: 15000, reservation_date: '2026-10-19' },
  { id: 'LOT-A06', project_code: 'ENC-01', block: 'MZA-A', lot_number: '06', area: 200.0, price_per_m2: 1250, total_price: 250000, status: 'disponible', frontage: 10, depth: 20, stage: 'Etapa 1', orientation: 'Sur', client_name: null, advisor: 'ChrisRey91' },
  { id: 'LOT-A07', project_code: 'ENC-01', block: 'MZA-A', lot_number: '07', area: 220.0, price_per_m2: 1250, total_price: 275000, status: 'vendido', frontage: 11, depth: 20, stage: 'Etapa 1', orientation: 'Sur', client_name: 'Lic. Fernando Garza', advisor: 'ChrisRey91', contract_date: '2026-08-30' },
  { id: 'LOT-A08', project_code: 'ENC-01', block: 'MZA-A', lot_number: '08', area: 200.0, price_per_m2: 1250, total_price: 250000, status: 'en_proceso', frontage: 10, depth: 20, stage: 'Etapa 1', orientation: 'Sur', client_name: 'Valeria Guzmán Díaz', advisor: 'ChrisRey91' },
  { id: 'LOT-A09', project_code: 'ENC-01', block: 'MZA-A', lot_number: '09', area: 200.0, price_per_m2: 1250, total_price: 250000, status: 'disponible', frontage: 10, depth: 20, stage: 'Etapa 1', orientation: 'Sur', client_name: null, advisor: 'ChrisRey91' },
  { id: 'LOT-A10', project_code: 'ENC-01', block: 'MZA-A', lot_number: '10', area: 260.0, price_per_m2: 1350, total_price: 351000, status: 'vendido', frontage: 13, depth: 20, stage: 'Etapa 1', orientation: 'Sur - Esquina', client_name: 'Dra. Patricia Morales', advisor: 'Laura Gómez', contract_date: '2026-07-22' },

  // MANZANA B (10 Lotes)
  { id: 'LOT-B01', project_code: 'ENC-01', block: 'MZA-B', lot_number: '01', area: 240.0, price_per_m2: 1300, total_price: 312000, status: 'apartado', frontage: 12, depth: 20, stage: 'Etapa 1', orientation: 'Este - Esquina', client_name: 'C.P. Samuel Treviño', advisor: 'ChrisRey91', deposit: 20000, reservation_date: '2026-10-17' },
  { id: 'LOT-B02', project_code: 'ENC-01', block: 'MZA-B', lot_number: '02', area: 180.0, price_per_m2: 1200, total_price: 216000, status: 'disponible', frontage: 9, depth: 20, stage: 'Etapa 1', orientation: 'Este', client_name: null, advisor: 'ChrisRey91' },
  { id: 'LOT-B03', project_code: 'ENC-01', block: 'MZA-B', lot_number: '03', area: 180.0, price_per_m2: 1200, total_price: 216000, status: 'bloqueado', frontage: 9, depth: 20, stage: 'Etapa 1', orientation: 'Este', client_name: 'Reserva Técnica Obra', advisor: 'Dirección' },
  { id: 'LOT-B04', project_code: 'ENC-01', block: 'MZA-B', lot_number: '04', area: 180.0, price_per_m2: 1200, total_price: 216000, status: 'vendido', frontage: 9, depth: 20, stage: 'Etapa 1', orientation: 'Este', client_name: 'Lic. Claudia Vázquez', advisor: 'ChrisRey91', contract_date: '2026-09-02' },
  { id: 'LOT-B05', project_code: 'ENC-01', block: 'MZA-B', lot_number: '05', area: 210.0, price_per_m2: 1250, total_price: 262500, status: 'disponible', frontage: 10.5, depth: 20, stage: 'Etapa 1', orientation: 'Este', client_name: null, advisor: 'ChrisRey91' },
  { id: 'LOT-B06', project_code: 'ENC-01', block: 'MZA-B', lot_number: '06', area: 210.0, price_per_m2: 1250, total_price: 262500, status: 'apartado', frontage: 10.5, depth: 20, stage: 'Etapa 1', orientation: 'Oeste', client_name: 'Ing. Alejandro Rivas', advisor: 'Laura Gómez', deposit: 10000, reservation_date: '2026-10-18' },
  { id: 'LOT-B07', project_code: 'ENC-01', block: 'MZA-B', lot_number: '07', area: 180.0, price_per_m2: 1200, total_price: 216000, status: 'disponible', frontage: 9, depth: 20, stage: 'Etapa 1', orientation: 'Oeste', client_name: null, advisor: 'ChrisRey91' },
  { id: 'LOT-B08', project_code: 'ENC-01', block: 'MZA-B', lot_number: '08', area: 180.0, price_per_m2: 1200, total_price: 216000, status: 'disponible', frontage: 9, depth: 20, stage: 'Etapa 1', orientation: 'Oeste', client_name: null, advisor: 'ChrisRey91' },
  { id: 'LOT-B09', project_code: 'ENC-01', block: 'MZA-B', lot_number: '09', area: 180.0, price_per_m2: 1200, total_price: 216000, status: 'vendido', frontage: 9, depth: 20, stage: 'Etapa 1', orientation: 'Oeste', client_name: 'Dra. Gabriela Soto', advisor: 'ChrisRey91', contract_date: '2026-06-11' },
  { id: 'LOT-B10', project_code: 'ENC-01', block: 'MZA-B', lot_number: '10', area: 250.0, price_per_m2: 1300, total_price: 325000, status: 'disponible', frontage: 12.5, depth: 20, stage: 'Etapa 1', orientation: 'Oeste - Esquina', client_name: null, advisor: 'ChrisRey91' },

  // MANZANA C (10 Lotes - Etapa 2 Premium)
  { id: 'LOT-C01', project_code: 'ENC-01', block: 'MZA-C', lot_number: '01', area: 300.0, price_per_m2: 1450, total_price: 435000, status: 'disponible', frontage: 15, depth: 20, stage: 'Etapa 2', orientation: 'Norte - Frente Parque', client_name: null, advisor: 'ChrisRey91' },
  { id: 'LOT-C02', project_code: 'ENC-01', block: 'MZA-C', lot_number: '02', area: 250.0, price_per_m2: 1400, total_price: 350000, status: 'apartado', frontage: 12.5, depth: 20, stage: 'Etapa 2', orientation: 'Norte - Frente Parque', client_name: 'Mtro. Héctor Salgado', advisor: 'ChrisRey91', deposit: 25000, reservation_date: '2026-10-19' },
  { id: 'LOT-C03', project_code: 'ENC-01', block: 'MZA-C', lot_number: '03', area: 250.0, price_per_m2: 1400, total_price: 350000, status: 'disponible', frontage: 12.5, depth: 20, stage: 'Etapa 2', orientation: 'Norte - Frente Parque', client_name: null, advisor: 'ChrisRey91' },
  { id: 'LOT-C04', project_code: 'ENC-01', block: 'MZA-C', lot_number: '04', area: 250.0, price_per_m2: 1400, total_price: 350000, status: 'disponible', frontage: 12.5, depth: 20, stage: 'Etapa 2', orientation: 'Norte - Frente Parque', client_name: null, advisor: 'ChrisRey91' },
  { id: 'LOT-C05', project_code: 'ENC-01', block: 'MZA-C', lot_number: '05', area: 320.0, price_per_m2: 1500, total_price: 480000, status: 'vendido', frontage: 16, depth: 20, stage: 'Etapa 2', orientation: 'Norte - Esquina Premium', client_name: 'Ing. Rodrigo Benítez', advisor: 'ChrisRey91', contract_date: '2026-08-14' },
  { id: 'LOT-C06', project_code: 'ENC-01', block: 'MZA-C', lot_number: '06', area: 280.0, price_per_m2: 1400, total_price: 392000, status: 'disponible', frontage: 14, depth: 20, stage: 'Etapa 2', orientation: 'Sur - Vista Panorámica', client_name: null, advisor: 'ChrisRey91' },
  { id: 'LOT-C07', project_code: 'ENC-01', block: 'MZA-C', lot_number: '07', area: 250.0, price_per_m2: 1400, total_price: 350000, status: 'apartado', frontage: 12.5, depth: 20, stage: 'Etapa 2', orientation: 'Sur - Vista Panorámica', client_name: 'Lic. Sofía Valenzuela', advisor: 'Laura Gómez', deposit: 20000, reservation_date: '2026-10-16' },
  { id: 'LOT-C08', project_code: 'ENC-01', block: 'MZA-C', lot_number: '08', area: 250.0, price_per_m2: 1400, total_price: 350000, status: 'reservado', frontage: 12.5, depth: 20, stage: 'Etapa 2', orientation: 'Sur - Vista Panorámica', client_name: 'Arq. Diego Mendoza', advisor: 'ChrisRey91', deposit: 30000 },
  { id: 'LOT-C09', project_code: 'ENC-01', block: 'MZA-C', lot_number: '09', area: 250.0, price_per_m2: 1400, total_price: 350000, status: 'disponible', frontage: 12.5, depth: 20, stage: 'Etapa 2', orientation: 'Sur - Vista Panorámica', client_name: null, advisor: 'ChrisRey91' },
  { id: 'LOT-C10', project_code: 'ENC-01', block: 'MZA-C', lot_number: '10', area: 310.0, price_per_m2: 1480, total_price: 458800, status: 'disponible', frontage: 15.5, depth: 20, stage: 'Etapa 2', orientation: 'Sur - Esquina', client_name: null, advisor: 'ChrisRey91' },
];

export const INITIAL_CLIENTS = [
  { id: 'CLI-001', full_name: 'Dr. Roberto Méndez', phone: '+52 55 4321 8765', email: 'roberto.mendez@medicina.com', advisor_name: 'ChrisRey91', status: 'Apartado', interested_lot: 'LOT-A02 (MZA-A-02)', budget: '$250,000 - $350,000 MXN', notes: 'Apartó con $10,000 MXN. Cita de firma de contrato el próximo lunes.', created_at: '2026-10-18T14:30:00Z', source: 'Facebook Ads Inmobiliario' },
  { id: 'CLI-002', full_name: 'Arq. Mariana Silva', phone: '+52 81 9876 5432', email: 'mariana.silva@diseno.mx', advisor_name: 'ChrisRey91', status: 'Cerrado', interested_lot: 'LOT-A03 (MZA-A-03)', budget: '$325,000 MXN', notes: 'Venta formalizada de contado. Comisión liquidada al 100%.', created_at: '2026-09-12T11:00:00Z', source: 'Recomendación Directa' },
  { id: 'CLI-003', full_name: 'Mtro. Héctor Salgado', phone: '+52 33 2233 4455', email: 'hector.salgado@universidad.edu', advisor_name: 'ChrisRey91', status: 'Apartado', interested_lot: 'LOT-C02 (MZA-C-02)', budget: '$350,000 MXN', notes: 'Interesado en crédito directo a 36 mensualidades.', created_at: '2026-10-19T10:15:00Z', source: 'Portal Web Inmobiliario' },
  { id: 'CLI-004', full_name: 'Lic. Fernando Garza', phone: '+52 81 1122 3344', email: 'fgarza@corporativo.com', advisor_name: 'ChrisRey91', status: 'Cerrado', interested_lot: 'LOT-A07 (MZA-A-07)', budget: '$275,000 MXN', notes: 'Contrato de compraventa firmado.', created_at: '2026-08-25T16:40:00Z', source: 'Google Ads' },
  { id: 'CLI-005', full_name: 'Ing. Carlos Peralta', phone: '+52 55 9988 7766', email: 'carlos.peralta@tech.mx', advisor_name: 'Laura Gómez', status: 'Apartado', interested_lot: 'LOT-A05 (MZA-A-05)', budget: '$250,000 MXN', notes: 'Apartó con depósito de $15,000 MXN.', created_at: '2026-10-19T17:20:00Z', source: 'Instagram' },
  { id: 'CLI-006', full_name: 'Lic. Sofía Valenzuela', phone: '+52 44 2345 6789', email: 'sofia.valenzuela@finanzas.com', advisor_name: 'Laura Gómez', status: 'Apartado', interested_lot: 'LOT-C07 (MZA-C-07)', budget: '$350,000 MXN', notes: 'Etapa 2 con vista panorámica.', created_at: '2026-10-16T12:00:00Z', source: 'Stand Comercial' },
  { id: 'CLI-007', full_name: 'Ing. Rodrigo Benítez', phone: '+52 55 6677 8899', email: 'r.benitez@constructora.com', advisor_name: 'ChrisRey91', status: 'Cerrado', interested_lot: 'LOT-C05 (MZA-C-05)', budget: '$480,000 MXN', notes: 'Lote esquina premium en Etapa 2.', created_at: '2026-08-10T09:30:00Z', source: 'Campaña WhatsApp' },
  { id: 'CLI-008', full_name: 'Dra. Patricia Morales', phone: '+52 33 8877 6655', email: 'pmorales@clinica.org', advisor_name: 'Laura Gómez', status: 'Cerrado', interested_lot: 'LOT-A10 (MZA-A-10)', budget: '$351,000 MXN', notes: 'Escrituración en proceso ante Notaría 14.', created_at: '2026-07-15T15:00:00Z', source: 'Recomendación' },
  { id: 'CLI-009', full_name: 'Ing. Mauricio Cantú', phone: '+52 81 4455 6677', email: 'mcantu@energias.com', advisor_name: 'ChrisRey91', status: 'Visita Agendada', interested_lot: 'LOT-C01 (MZA-C-01)', budget: '$400,000 - $450,000 MXN', notes: 'Visita técnica presencial agendada.', created_at: '2026-10-19T18:00:00Z', source: 'Llamada Entrante' },
  { id: 'CLI-010', full_name: 'C.P. Samuel Treviño', phone: '+52 81 7788 9900', email: 'samuel.trevino@auditoria.com', advisor_name: 'ChrisRey91', status: 'Apartado', interested_lot: 'LOT-B01 (MZA-B-01)', budget: '$312,000 MXN', notes: 'Apartado registrado formalmente.', created_at: '2026-10-17T13:45:00Z', source: 'Feria Inmobiliaria' },
  { id: 'CLI-011', full_name: 'Valeria Guzmán Díaz', phone: '+52 55 3344 5566', email: 'valeria.guzman@estudio.com', advisor_name: 'ChrisRey91', status: 'En Negociación', interested_lot: 'LOT-B05 (MZA-B-05)', budget: '$260,000 MXN', notes: 'Revisando corrida financiera a 18 meses.', created_at: '2026-10-19T19:30:00Z', source: 'WhatsApp Web' },
  { id: 'CLI-012', full_name: 'Ing. Esteban Villanueva', phone: '+52 44 9900 1122', email: 'esteban.v@logistica.mx', advisor_name: 'Laura Gómez', status: 'Prospecto', interested_lot: 'LOT-A01 (MZA-A-01)', budget: '$250,000 MXN', notes: 'Solicitó información de enganche mínimo.', created_at: '2026-10-20T02:00:00Z', source: 'Formulario Web' }
];

export const INITIAL_USERS = [
  { id: 'u-superadmin', name: 'Chris Reynaldo (ChrisRey91)', full_name: 'Chris Reynaldo (ChrisRey91)', email: 'chrisrey91@arcontrolinteligente.com', role: 'SUPERADMIN', status: 'Activo', is_active: true, avatar: 'CR', permissionsOverrides: {} },
  { id: 'u-admin', name: 'Dirección Administrativa', full_name: 'Dirección Administrativa', email: 'admin@arcontrolinteligente.com', role: 'ADMINISTRADOR', status: 'Activo', is_active: true, avatar: 'AD', permissionsOverrides: {} },
  { id: 'u-gerente', name: 'Laura Gómez', full_name: 'Laura Gómez', email: 'laura.gomez@arcontrolinteligente.com', role: 'GERENTE', status: 'Activo', is_active: true, avatar: 'LG', permissionsOverrides: {} },
  { id: 'u-caja', name: 'Ana Sofía Caja', full_name: 'Ana Sofía Caja', email: 'caja@arcontrolinteligente.com', role: 'CAJA', status: 'Activo', is_active: true, avatar: 'AC', permissionsOverrides: {} },
  { id: 'u-asesor', name: 'Carlos Venegas', full_name: 'Carlos Venegas', email: 'carlos.venegas@arcontrolinteligente.com', role: 'ASESOR', status: 'Activo', is_active: true, avatar: 'CV', permissionsOverrides: {} }
];

// ============================================================================
// SERVICIO DE DATOS UNIFICADO (SUPABASE + LOCAL STORAGE OFFLINE FIRST)
// ============================================================================

export const DataService = {
  // Verificar estado de conexión con Supabase
  checkSupabaseHealth: async () => {
    if (typeof navigator !== 'undefined' && !navigator.onLine) {
      return { online: false, mode: 'offline' };
    }
    if (!isSupabaseConfigured()) {
      return { online: false, mode: 'unconfigured' };
    }
    try {
      const { error } = await supabase.from('roles').select('code').limit(1);
      if (error && error.message && error.message.toLowerCase().includes('fetch')) {
        return { online: false, mode: 'offline' };
      }
      return { online: true, mode: 'synced' };
    } catch {
      return { online: false, mode: 'offline' };
    }
  },

  // Autenticación real con Supabase Auth + carga de perfil y matriz RBAC
  signInWithSupabase: async (email, password, fallbackRole = 'ASESOR') => {
    const cleanEmail = email.trim();
    if (isSupabaseConfigured() && typeof navigator !== 'undefined' && navigator.onLine) {
      try {
        const { data: authData, error: authError } = await supabase.auth.signInWithPassword({
          email: cleanEmail,
          password,
        });

        if (!authError && authData?.user) {
          const userId = authData.user.id;
          // Consultar users_profile + roles
          const { data: profile } = await supabase
            .from('users_profile')
            .select('*, roles(code, name, is_full_access)')
            .eq('id', userId)
            .maybeSingle();

          const roleCode = normalizeRoleCode(profile?.roles?.code || fallbackRole);
          const roleId = profile?.role_id;

          // Consultar role_permissions y user_permission_overrides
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

          const fullName = profile?.full_name || authData.user.user_metadata?.full_name || cleanEmail.split('@')[0];
          const initials = fullName.split(' ').slice(0, 2).map(w => w[0]).join('').toUpperCase() || 'AR';

          return {
            success: true,
            source: 'supabase',
            user: {
              id: userId,
              email: cleanEmail,
              name: fullName,
              role: roleCode,
              avatar: initials,
              rolePermissions,
              permissionsOverrides,
              token: authData.session?.access_token
            }
          };
        }

        // Si el error es explícitamente credenciales inválidas en Supabase cuando existen usuarios reales, devolver aviso si aplica,
        // pero permitir respaldo local si el usuario está probando cuentas locales offline/demo
        if (authError && !authError.message?.toLowerCase().includes('invalid login')) {
          console.warn('Supabase Auth warning:', authError.message);
        }
      } catch (err) {
        console.warn('Error en Supabase Auth, usando modo respaldo local:', err);
      }
    }

    // Respaldo local (Offline / Demo)
    const users = DataService.getUsersLocal();
    const matched = users.find(u => u.email.toLowerCase() === cleanEmail.toLowerCase());
    const roleCode = normalizeRoleCode(matched?.role || fallbackRole);
    const fullName = matched?.name || (roleCode === 'SUPERADMIN' ? 'Chris Reynaldo (ChrisRey91)' : `${roleCode} AR Control`);
    const initials = fullName.split(' ').slice(0, 2).map(w => w[0]).join('').toUpperCase() || 'CR';

    return {
      success: true,
      source: 'local',
      user: {
        id: matched?.id || `local-${roleCode.toLowerCase()}`,
        email: cleanEmail,
        name: fullName,
        role: roleCode,
        avatar: initials,
        rolePermissions: DEFAULT_ROLE_PERMISSIONS[roleCode] || DEFAULT_ROLE_PERMISSIONS.ASESOR,
        permissionsOverrides: matched?.permissionsOverrides || {},
        token: 'local-offline-session'
      }
    };
  },

  getProjects: async () => {
    if (isSupabaseConfigured()) {
      try {
        const { data, error } = await supabase.from('projects').select('*').order('created_at');
        if (!error && data && data.length > 0) {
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
    return [
      { id: 'st-1', stage_number: 1, name: 'Etapa 1', stage_blocks: [{ id: 'blk-a', block_code: 'MZA-A' }, { id: 'blk-b', block_code: 'MZA-B' }] },
      { id: 'st-2', stage_number: 2, name: 'Etapa 2', stage_blocks: [{ id: 'blk-c', block_code: 'MZA-C' }] }
    ];
  },

  getUsersLocal: () => {
    try {
      const saved = localStorage.getItem('ar_users_rbac_cache');
      if (saved) return JSON.parse(saved);
    } catch { /* ignore */ }
    return INITIAL_USERS;
  },

  getUsersWithPermissions: async () => {
    if (isSupabaseConfigured()) {
      try {
        const { data: profiles, error } = await supabase
          .from('users_profile')
          .select('*, roles(code, name)')
          .order('created_at');
        if (!error && profiles && profiles.length > 0) {
          const { data: overrides } = await supabase
            .from('user_permission_overrides')
            .select('*, system_modules(code)');

          const mapped = profiles.map(p => {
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
              status: p.is_active ? 'Activo' : 'Inactivo',
              is_active: p.is_active,
              permissionsOverrides: userOverrides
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

  updateUserRole: async (userId, newRoleCode) => {
    const users = DataService.getUsersLocal();
    const updated = users.map(u => u.id === userId ? { ...u, role: newRoleCode } : u);
    localStorage.setItem('ar_users_rbac_cache', JSON.stringify(updated));

    if (isSupabaseConfigured()) {
      try {
        const { data: roleRow } = await supabase
          .from('roles')
          .select('id')
          .eq('code', newRoleCode)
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

  // Obtener todos los lotes
  getLots: async () => {
    if (isSupabaseConfigured()) {
      try {
        const { data, error } = await supabase.from('lots').select('*').order('lot_number');
        if (!error && data && data.length > 0) {
          const normalized = data.map(d => ({
            ...d,
            area: d.area_m2 || d.area || 200,
            block: d.block_code || d.block || 'MZA-A',
            status: (d.status || 'disponible').toLowerCase()
          }));
          localStorage.setItem('ar_lots_cache', JSON.stringify(normalized));
          return normalized;
        }
      } catch (err) {
        console.warn('Fallo consulta Supabase, usando respaldo local:', err);
      }
    }

    try {
      const saved = localStorage.getItem('ar_lots_cache');
      if (saved) return JSON.parse(saved);
    } catch { /* ignore */ }
    return INITIAL_LOTS;
  },

  // Guardar/Actualizar estado de un lote
  saveLotStatus: async (lotId, newStatus, extraData = {}) => {
    if (isSupabaseConfigured()) {
      try {
        await supabase
          .from('lots')
          .update({
            status: newStatus.toUpperCase(),
            updated_at: new Date().toISOString()
          })
          .eq('id', lotId);
      } catch (err) {
        console.warn('Error guardando en Supabase:', err);
      }
    }

    try {
      const currentLots = await DataService.getLots();
      const updatedLots = currentLots.map(lot => {
        if (lot.id === lotId) {
          return {
            ...lot,
            status: newStatus.toLowerCase(),
            ...extraData,
            last_updated: new Date().toISOString()
          };
        }
        return lot;
      });
      localStorage.setItem('ar_lots_cache', JSON.stringify(updatedLots));
      return updatedLots;
    } catch (e) {
      console.error('Error al guardar localmente lote:', e);
      return INITIAL_LOTS;
    }
  },

  // Obtener prospectos y clientes
  getClients: async () => {
    if (isSupabaseConfigured()) {
      try {
        const { data, error } = await supabase.from('clients').select('*').order('created_at', { ascending: false });
        if (!error && data && data.length > 0) {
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

    if (isSupabaseConfigured()) {
      try {
        await supabase.from('clients').insert([{
          full_name: newClient.full_name,
          phone: newClient.phone,
          email: newClient.email,
        }]);
      } catch (err) {
        console.warn('Error insertando cliente en Supabase:', err);
      }
    }

    try {
      const current = await DataService.getClients();
      const updated = [newClient, ...current];
      localStorage.setItem('ar_clients_cache', JSON.stringify(updated));
      return updated;
    } catch {
      return [newClient, ...INITIAL_CLIENTS];
    }
  },

  // Actualizar cliente
  updateClient: async (clientId, updates) => {
    if (isSupabaseConfigured()) {
      try {
        await supabase.from('clients').update(updates).eq('id', clientId);
      } catch (err) {
        console.warn('Error actualizando cliente en Supabase:', err);
      }
    }

    try {
      const current = await DataService.getClients();
      const updated = current.map(c => c.id === clientId ? { ...c, ...updates } : c);
      localStorage.setItem('ar_clients_cache', JSON.stringify(updated));
      return updated;
    } catch {
      return INITIAL_CLIENTS;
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
        advisor: reservationData.advisorName || 'ChrisRey91',
        reservation_date: new Date().toISOString().slice(0, 10)
      });

      return { success: true, source: 'local', data: { id: `RES-${Date.now()}`, ...reservationData } };
    } catch (e) {
      return { success: false, error: e.message };
    }
  }
};
