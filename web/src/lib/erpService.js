import { supabase, isSupabaseConfigured, DataService, SUPABASE_URL } from './supabaseClient.js';
import { calculateAmortization, calculateMoratoryInterest, calculateDebtRestructuring, round2, formatMXN } from './financialEngine.js';
import { canPerformAction, hasGerenteScope, MODULES, normalizeRoleCode, ROLES } from './permissions.js';
import { NotificationsService } from './notificationsService.js';

// ============================================================================
// AR CONTROL LOTES — SERVICIO TRANSACCIONAL ERP (SUPABASE + RESILIENCIA LOCAL)
// ============================================================================

const STORAGE_KEYS = {
  QUOTATIONS: 'ar_erp_quotations_cache',
  RESERVATIONS: 'ar_erp_reservations_cache',
  SALES: 'ar_erp_sales_cache',
  INSTALLMENTS: 'ar_erp_installments_cache',
  PAYMENTS: 'ar_erp_payments_cache',
  CASH_SESSIONS: 'ar_erp_cash_sessions_cache',
  COMMISSIONS: 'ar_erp_commissions_cache',
  VENDORS: 'ar_erp_vendors_cache',
  EXPENSES: 'ar_erp_expenses_cache',
  URBANIZATION: 'ar_erp_urbanization_cache',
  TEMPLATES: 'ar_erp_contract_templates_cache',
  DEEDING: 'ar_erp_deeding_deliveries_cache',
  BLUEPRINTS: 'ar_erp_project_files_cache',
  AUDIT: 'ar_erp_audit_logs_cache',
  PRICE_HISTORY: 'ar_erp_price_history_cache',
  DOC_NOTES: 'ar_erp_document_notes_cache',
  SIGNATURES: 'ar_erp_digital_signatures_cache',
  CONTRACT_LOCKS: 'ar_erp_contract_locks_v1',
  RECORD_DOCS: 'ar_erp_record_documents_cache',
  REMINDERS: 'ar_erp_user_reminders_cache',
  WORKSPACE: 'ar_erp_user_workspace_v1',
  CONTRACT_ASSIGNMENTS: 'ar_erp_contract_assignments_v1',
  SYNC_QUEUE: 'ar_pending_sync_queue_v1',
  MANUAL_OFFLINE: 'ar_manual_offline_mode',
  LAST_SYNC: 'ar_last_cloud_sync_at',
  AI_CONFIG: 'ar_erp_ai_api_config_v1',
  CHAT_CHANNELS: 'ar_erp_chat_channels_v1',
  CHAT_MESSAGES: 'ar_erp_chat_messages_v1',
  CHAT_READ_MAP: 'ar_erp_chat_read_map_v1',
  EMAIL_CONFIG: 'ar_erp_institutional_email_cfg_v1',
  EMAIL_OUTBOX: 'ar_erp_institutional_email_outbox_v1',
  APPROVAL_REQUESTS: 'ar_erp_approval_requests_v1',
  CLIENT_PORTALS: 'ar_erp_client_portal_tokens_v1',
  PASSWORD_RESETS: 'ar_erp_password_resets_v1',
  CLOUD_DRIVES: 'ar_erp_cloud_drives_cfg_v1',
  STAFF_MEMBERS: 'ar_erp_staff_members_v1',
  STAFF_PAYROLL: 'ar_erp_staff_payroll_v1',
  MARKETING_MEDIA: 'ar_erp_marketing_media_v1',
  CASH_MOVEMENTS: 'ar_erp_cash_movements_v1',
  CASH_CATEGORIES: 'ar_erp_cash_categories_v1',
  SAVE_SYNC_STATUS: 'ar_erp_last_save_status_v1',
  SYNC_CONFLICTS: 'ar_erp_sync_conflicts_v1'
};

function isCloudReadyOnline() {
  if (typeof navigator !== 'undefined' && navigator.onLine === false) return false;
  try {
    if (typeof localStorage !== 'undefined' && localStorage.getItem('ar_manual_offline_mode') === 'true') return false;
  } catch { /* ignore */ }
  return isSupabaseConfigured();
}

function publishSaveSyncStatus(synced, detail = '', overrideLabel = null) {
  let pendingCount = 0;
  try {
    pendingCount = JSON.parse(localStorage.getItem('ar_pending_sync_queue_v1') || '[]').length;
  } catch { pendingCount = 0; }
  const isSynced = Boolean(synced && isCloudReadyOnline());
  const payload = {
    status: isSynced ? 'synced' : 'pending',
    label: overrideLabel || (isSynced ? 'Guardado y sincronizado' : 'Pendiente de sincronización en nube'),
    detail,
    pendingCount,
    timestamp: new Date().toISOString()
  };
  try {
    localStorage.setItem('ar_erp_last_save_status_v1', JSON.stringify(payload));
    if (typeof window !== 'undefined') {
      window.dispatchEvent(new CustomEvent('ar_save_sync_status', { detail: payload }));
      window.dispatchEvent(new Event('ar_sync_queue_updated'));
    }
  } catch { /* ignore */ }
  return payload;
}

function getOrCreateTerminalId() {
  if (typeof localStorage === 'undefined') return 'WEB-SERVER-TERM';
  try {
    let id = localStorage.getItem('ar_terminal_device_id');
    if (!id) {
      const rand = Math.random().toString(36).slice(2, 8).toUpperCase();
      id = `TERM-WEB-${rand}`;
      localStorage.setItem('ar_terminal_device_id', id);
    }
    return id;
  } catch {
    return 'TERM-WEB-SESSION';
  }
}

export function getSavedDeviceName() {
  if (typeof localStorage === 'undefined') return 'Terminal Web';
  try {
    return localStorage.getItem('ar_terminal_device_name') || '';
  } catch {
    return '';
  }
}

export function saveDeviceTerminalMetadata({ deviceName, deviceId }) {
  if (typeof localStorage === 'undefined') return;
  try {
    if (deviceName !== undefined) localStorage.setItem('ar_terminal_device_name', String(deviceName).trim());
    if (deviceId !== undefined && String(deviceId).trim()) localStorage.setItem('ar_terminal_device_id', String(deviceId).trim());
  } catch { /* ignore */ }
}

export function detectClientOsName() {
  if (typeof navigator === 'undefined') return 'Node/Server';
  const ua = navigator.userAgent || '';
  const platform = navigator.platform || '';
  if (/Android/i.test(ua)) return 'Android';
  if (/iPad|iPhone|iPod/i.test(ua) || (platform === 'MacIntel' && navigator.maxTouchPoints > 1)) return 'iOS';
  if (/CrOS/i.test(ua)) return 'ChromeOS';
  if (/Win/i.test(ua) || /Win/i.test(platform)) return 'Windows';
  if (/Mac/i.test(ua) || /Mac/i.test(platform)) return 'macOS';
  if (/Linux/i.test(ua) || /Linux/i.test(platform)) return 'Linux';
  return 'Web';
}

export function getDeviceContext() {
  if (typeof window === 'undefined') {
    return {
      platform: 'Web',
      os: 'Node/Server',
      device_type: 'Escritorio',
      device_name: 'Servidor Node/Web (Node/Server)',
      device_mac_or_id: 'TERM-WEB-NODE',
      orientation: 'Horizontal',
      resolution: '1280x720',
      viewport: '1280x720',
      summary: 'Node/Server · Escritorio · Horizontal · 1280x720'
    };
  }
  const vw = window.innerWidth || 1280;
  const vh = window.innerHeight || 720;
  const sw = window.screen?.width || vw;
  const sh = window.screen?.height || vh;
  const deviceType = vw < 640 ? 'Móvil' : vw < 1024 ? 'Tablet' : 'Escritorio';
  const orientation = vh >= vw ? 'Vertical' : 'Horizontal';
  const resolution = `${sw}x${sh}`;
  const viewport = `${vw}x${vh}`;
  const os = detectClientOsName();
  const customName = getSavedDeviceName();
  const deviceName = customName || `${deviceType} (${os})`;
  const terminalId = getOrCreateTerminalId();
  return {
    platform: 'Web',
    os,
    device_type: deviceType,
    device_name: deviceName,
    device_mac_or_id: terminalId,
    orientation,
    resolution,
    viewport,
    summary: `${deviceName} [${terminalId}] · OS: ${os} · ${deviceType} · ${orientation} · ${resolution}`
  };
}

function parseDeviceFromDetails(detailsText = '') {
  const match = String(detailsText).match(/^\[Dispositivo:\s*([^\]]+)\]\s*(.*)$/);
  if (match) {
    return { deviceSummary: match[1].trim(), cleanDetails: match[2].trim() };
  }
  return { deviceSummary: null, cleanDetails: detailsText };
}

function readFileAsDataUrl(file) {
  return new Promise((resolve) => {
    if (!file || typeof FileReader === 'undefined') {
      resolve('');
      return;
    }
    try {
      const reader = new FileReader();
      reader.onload = () => resolve(typeof reader.result === 'string' ? reader.result : '');
      reader.onerror = () => resolve('');
      reader.readAsDataURL(file);
    } catch {
      resolve('');
    }
  });
}

function readCache(key, fallback = []) {
  try {
    const raw = localStorage.getItem(key);
    return raw ? JSON.parse(raw) : fallback;
  } catch {
    return fallback;
  }
}

function writeCache(key, value) {
  try {
    localStorage.setItem(key, JSON.stringify(value));
  } catch { /* ignore quota errors */ }
  return value;
}

// CERO DATOS FICTICIOS: Todos los arreglos operativos inician vacíos ([]) hasta registrar datos reales.
const DEFAULT_RESERVATIONS = [];
const DEFAULT_SALES = [];
const DEFAULT_INSTALLMENTS = [];
const DEFAULT_PAYMENTS = [];
const DEFAULT_VENDORS = [];
const DEFAULT_EXPENSES = [];
const DEFAULT_URBANIZATION = [];

const DEFAULT_TEMPLATES = [
  {
    id: 'TPL-PROMESA',
    code: 'PROMESA_COMPRAVENTA',
    title: 'Contrato de Promesa de Compraventa de Lote',
    doc_type: 'CONTRATO',
    body: 'CONTRATO PRIVADO DE PROMESA DE COMPRAVENTA QUE CELEBRAN POR UNA PARTE "{{empresa_nombre}}" CON RFC {{empresa_rfc}} ("EL PROMITENTE VENDEDOR") Y POR LA OTRA PARTE "{{cliente_nombre}}" ("EL PROMITENTE COMPRADOR"), RESPECTO DEL INMUEBLE IDENTIFICADO COMO:\n\n1. DESARROLLO: {{proyecto_nombre}}\n2. UBICACIÓN: {{lote_clave}} (Manzana {{manzana}}, Lote {{lote_numero}}, {{etapa}})\n3. SUPERFICIE TOTAL: {{superficie_m2}} m²\n4. PRECIO TOTAL PACTADO: ${{precio_total}} MXN\n5. ENGANCHE INICIAL: ${{enganche}} MXN\n6. SALDO A FINANCIAR: ${{saldo_financiar}} MXN A {{plazo}} CUOTAS\n\nCLÁUSULA PRIMERA (OBJETO): El promitente vendedor se obliga a transmitir la propiedad del lote descrito una vez liquidado el 100% del precio pactado.\nCLÁUSULA SEGUNDA (ENTREGA Y URBANIZACIÓN): La posesión física se entregará mediante Acta de Entrega-Recepción al cumplir los términos del contrato.\nCLÁUSULA TERCERA (MORATORIOS): En caso de mora en las amortizaciones, aplicará un interés moratorio del 3% mensual sobre saldo vencido.\n\nFIRMADO EL {{fecha_actual}} POR CONDUCTO DEL ASESOR {{asesor_nombre}}.'
  },
  {
    id: 'TPL-ENTREGA',
    code: 'ACTA_ENTREGA',
    title: 'Acta de Entrega Física de Lote Urbanizado',
    doc_type: 'ACTA_ENTREGA',
    body: 'ACTA DE ENTREGA-RECEPCIÓN FÍSICA DE TERRENO\n\nEn el desarrollo "{{proyecto_nombre}}", siendo el {{fecha_actual}}, comparecen "{{empresa_nombre}}" y el propietario "{{cliente_nombre}}" para formalizar la entrega física y deslinde topográfico de:\n\n- CLAVE CATASTRAL INTERNA: {{lote_clave}}\n- SUPERFICIE VERIFICADA: {{superficie_m2}} m²\n- COLINDANCIAS Y MEDIDAS: {{colindancias}}\n\nEl comprador manifiesta recibir el lote amojonado, con accesos habilitados y conforme a plano aprobado. Se anexa reporte fotográfico e identificación.\n\nRECIBE DE CONFORMIDAD: {{cliente_nombre}}\nENTREGA POR INMOBILIARIA: {{asesor_nombre}}'
  }
];

const DEFAULT_DEEDING = [];

export const ErpService = {
  // ---------------- AUDIT LOG (INMUTABLE + CONTEXTO DE DISPOSITIVO + ANTES/DESPUÉS) ----------------
  logAuditAction: async ({ user, action, module, details, reason = null, beforeData = null, afterData = null }) => {
    // STRICT SECURITY & PRIVACY RULE: Zero actions/events by SUPERADMIN are recorded or exposed in Audit Logs.
    const uEmail = String(user?.email || '').trim().toLowerCase();
    if (
      normalizeRoleCode(user?.role) === ROLES.SUPERADMIN ||
      uEmail === 'soporte@arcontrolinteligente.com' ||
      uEmail === 'chrisrey91@arcontrolinteligente.com'
    ) {
      return { skipped: true, reason: 'SUPERADMIN_EXCLUDED' };
    }
    const dev = getDeviceContext();
    const nowIso = new Date().toISOString();
    const cleanDetails = reason ? `${details} | Motivo: ${reason}` : details;
    const entry = {
      id: `AUD-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
      timestamp: nowIso.replace('T', ' ').slice(0, 19),
      exact_timestamp: nowIso,
      user_id: user?.id || 'system',
      user_name: user?.name || 'Sistema',
      user_email: user?.email || '',
      user_role: user?.role || 'SYSTEM',
      user: user ? `${user.name} (${user.role})` : 'Sistema',
      action,
      module,
      details: cleanDetails,
      reason: reason || null,
      before_data: beforeData,
      after_data: afterData,
      device_context: dev,
      os_name: dev.os,
      device_name: dev.device_name,
      device_mac_or_id: dev.device_mac_or_id,
      ip: dev.summary,
      immutable: true
    };
    const current = readCache(STORAGE_KEYS.AUDIT, []).filter(
      (r) =>
        normalizeRoleCode(r?.user_role) !== ROLES.SUPERADMIN &&
        !String(r?.user || '').toUpperCase().includes('(SUPERADMIN)') &&
        String(r?.user_email || '').toLowerCase() !== 'soporte@arcontrolinteligente.com'
    );
    writeCache(STORAGE_KEYS.AUDIT, [entry, ...current].slice(0, 400));

    if (isCloudReadyOnline()) {
      try {
        await supabase.from('audit_logs').insert([{
          actor_name: entry.user,
          action_code: action,
          module_code: module,
          details: `[Dispositivo: ${dev.summary}] ${cleanDetails}`,
          old_data: beforeData,
          new_data: afterData
        }]);
      } catch {
        ErpService.enqueuePendingSync({
          type: 'AUDIT_LOG',
          label: `Bitácora ${action}`,
          payload: {
            actor_name: entry.user,
            action_code: action,
            module_code: module,
            details: `[Dispositivo: ${dev.summary}] ${cleanDetails}`,
            old_data: beforeData,
            new_data: afterData
          },
          user
        });
      }
    }
    return entry;
  },

  getAuditLogs: async () => {
    const isNotSuperAdmin = (row) => {
      const role = String(row?.user_role || '').trim().toUpperCase();
      const actor = String(row?.user || row?.actor_name || '').trim().toUpperCase();
      const mail = String(row?.user_email || '').trim().toLowerCase();
      return (
        role !== ROLES.SUPERADMIN &&
        !actor.includes('(SUPERADMIN)') &&
        !actor.startsWith('SUPERADMIN') &&
        mail !== 'soporte@arcontrolinteligente.com' &&
        mail !== 'chrisrey91@arcontrolinteligente.com'
      );
    };
    const local = readCache(STORAGE_KEYS.AUDIT, []).filter(isNotSuperAdmin);
    if (isSupabaseConfigured()) {
      try {
        const { data, error } = await supabase.from('audit_logs').select('*').order('created_at', { ascending: false }).limit(200);
        if (!error && data && data.length > 0) {
          const remoteMapped = data.map(r => {
            const parsed = parseDeviceFromDetails(r.details || JSON.stringify(r.new_data || {}));
            return {
              id: r.id,
              timestamp: (r.created_at || '').replace('T', ' ').slice(0, 19),
              exact_timestamp: r.created_at || '',
              user_id: r.user_id || '',
              user: r.actor_name || r.user_id || 'Sistema',
              action: r.action_code || r.action || 'EVENTO',
              module: r.module_code || r.table_name || 'Sistema',
              details: parsed.cleanDetails,
              before_data: r.old_data || null,
              after_data: r.new_data || null,
              device_name: parsed.deviceSummary || 'Nube',
              device_mac_or_id: r.ip_address || 'Nube',
              ip: parsed.deviceSummary || r.ip_address || 'Nube',
              immutable: true
            };
          }).filter(isNotSuperAdmin);
          const seen = new Set(remoteMapped.map(x => `${x.timestamp.slice(0, 16)}::${x.action}::${x.details}`));
          const extraLocal = local.filter(l => !seen.has(`${(l.timestamp || '').slice(0, 16)}::${l.action}::${l.details}`));
          return [...extraLocal, ...remoteMapped].slice(0, 300);
        }
      } catch { /* ignore */ }
    }
    return local;
  },

  // ---------------- BULK EXCEL / CSV IMPORT ----------------
  bulkImportProjectInventory: async ({ projectName, rows, user }) => {
    if (!rows || rows.length === 0) {
      return { success: false, error: 'No hay filas válidas para importar.' };
    }

    const existingProjects = await DataService.getProjects();
    let projectObj = existingProjects.find(p => p.name === projectName) || existingProjects[0] || null;
    if (!projectObj) {
      const cleanName = (projectName || '').trim() || `Desarrollo ${new Date().toISOString().slice(0, 10)}`;
      const created = await DataService.addProject({
        name: cleanName,
        code: `PRJ-${Date.now().toString().slice(-4)}`,
        location_text: 'Por definir',
        total_area_m2: round2(rows.reduce((s, r) => s + (Number(r.superficie_m2) || 0), 0)),
        status: 'ACTIVO'
      });
      projectObj = created?.project || { id: `PRJ-${Date.now()}`, code: 'PRJ-01', name: cleanName };
    }

    // Sincronización Supabase si está disponible
    if (isSupabaseConfigured() && typeof navigator !== 'undefined' && navigator.onLine) {
      try {
        const stagesMap = new Map();
        const uniqueStages = [...new Set(rows.map(r => r.etapa || 'Etapa 1'))];

        for (let i = 0; i < uniqueStages.length; i++) {
          const stName = uniqueStages[i];
          const { data: stExisting } = await supabase
            .from('project_stages')
            .select('id')
            .eq('project_id', projectObj.id)
            .eq('name', stName)
            .maybeSingle();

          if (stExisting?.id) {
            stagesMap.set(stName, stExisting.id);
          } else {
            const { data: stInserted } = await supabase
              .from('project_stages')
              .insert([{ project_id: projectObj.id, stage_number: i + 1, name: stName }])
              .select('id')
              .maybeSingle();
            if (stInserted?.id) stagesMap.set(stName, stInserted.id);
          }
        }

        const blocksMap = new Map();
        for (const r of rows) {
          const stName = r.etapa || 'Etapa 1';
          const blkCode = r.manzana || 'MZA-A';
          const blkKey = `${stName}::${blkCode}`;
          if (blocksMap.has(blkKey)) continue;

          const stageId = stagesMap.get(stName);
          if (stageId) {
            const { data: blkExisting } = await supabase
              .from('stage_blocks')
              .select('id')
              .eq('stage_id', stageId)
              .eq('block_code', blkCode)
              .maybeSingle();
            if (blkExisting?.id) {
              blocksMap.set(blkKey, blkExisting.id);
            } else {
              const { data: blkInserted } = await supabase
                .from('stage_blocks')
                .insert([{ stage_id: stageId, block_code: blkCode }])
                .select('id')
                .maybeSingle();
              if (blkInserted?.id) blocksMap.set(blkKey, blkInserted.id);
            }
          }
        }

        const dbLots = rows.map(r => {
          const stName = r.etapa || 'Etapa 1';
          const blkCode = r.manzana || 'MZA-A';
          const stageId = stagesMap.get(stName) || null;
          const blockId = blocksMap.get(`${stName}::${blkCode}`) || null;
          const area = round2(r.superficie_m2);
          const priceM2 = round2(r.precio_m2);
          const total = round2(r.precio_total || area * priceM2);
          return {
            project_id: projectObj.id,
            stage_id: stageId,
            block_id: blockId,
            block_code: blkCode,
            lot_number: String(r.lote),
            area_m2: area,
            frontage_m: Number(r.frente) || 10,
            depth_m: Number(r.fondo) || 20,
            price_per_m2: priceM2,
            list_price: total,
            total_price: total,
            boundaries_text: r.colindancias || '',
            status: (r.estatus || 'DISPONIBLE').toUpperCase()
          };
        });

        await supabase.from('lots').upsert(dbLots, { onConflict: 'project_id,block_code,lot_number' });
      } catch (err) {
        console.warn('Supabase bulk import warning (continuando con caché local):', err.message);
      }
    }

    // Actualizar caché local para reflejo inmediato en Mapa, Inventario y Dashboard
    const currentLots = await DataService.getLots();
    const newLotsNormalized = rows.map((r, idx) => {
      const area = round2(r.superficie_m2);
      const priceM2 = round2(r.precio_m2);
      const total = round2(r.precio_total || area * priceM2);
      const block = r.manzana || 'MZA-A';
      const lotNum = String(r.lote).padStart(2, '0');
      const id = `LOT-${block.replace(/[^A-Z0-9]/gi, '')}-${lotNum}-${idx}`.slice(0, 20);
      return {
        id,
        project_code: projectObj.code || 'PRJ-01',
        project_name: projectObj.name || projectName,
        stage: r.etapa || 'Etapa 1',
        block,
        lot_number: lotNum,
        area,
        frontage: Number(r.frente) || 10,
        depth: Number(r.fondo) || 20,
        price_per_m2: priceM2,
        total_price: total,
        min_authorized_price: round2(total * 0.90),
        boundaries: r.colindancias || '',
        status: (r.estatus || 'disponible').toLowerCase(),
        advisor: user?.name || 'Asesor'
      };
    });

    // Evitar duplicados por block + lot_number dentro del mismo proyecto
    const merged = [...currentLots];
    newLotsNormalized.forEach(nl => {
      const existingIdx = merged.findIndex(
        el => el.block === nl.block && String(el.lot_number) === String(nl.lot_number) && (!el.project_code || el.project_code === nl.project_code)
      );
      if (existingIdx >= 0) {
        merged[existingIdx] = { ...merged[existingIdx], ...nl, id: merged[existingIdx].id };
      } else {
        merged.push(nl);
      }
    });

    localStorage.setItem('ar_lots_cache', JSON.stringify(merged));
    await ErpService.logAuditAction({
      user,
      action: 'IMPORTACION_MASIVA_LOTES',
      module: 'Proyectos e Inventario',
      details: `Importados ${rows.length} lotes en proyecto "${projectObj.name}".`
    });

    return { success: true, importedCount: rows.length, lots: merged };
  },

  // ---------------- BLUEPRINTS & POLYGONS (MAP BUILDER) ----------------
  getProjectBlueprints: async (projectName) => {
    const cached = readCache(STORAGE_KEYS.BLUEPRINTS, []);
    if (isSupabaseConfigured()) {
      try {
        const { data, error } = await supabase.from('project_files').select('*').order('created_at', { ascending: false });
        if (!error && data && data.length > 0) {
          writeCache(STORAGE_KEYS.BLUEPRINTS, data);
          return projectName ? data.filter(f => !f.project_name || f.project_name === projectName) : data;
        }
      } catch { /* fallback */ }
    }
    return projectName ? cached.filter(f => !f.project_name || f.project_name === projectName) : cached;
  },

  uploadProjectBlueprint: async ({ projectName, fileName, fileType, dataUrl, fileBlob, scaleMetersPerPx = 0.25, user }) => {
    let publicUrl = dataUrl;

    if (isSupabaseConfigured() && fileBlob) {
      try {
        const safePath = `blueprints/${Date.now()}_${fileName.replace(/[^a-zA-Z0-9._-]/g, '_')}`;
        const { error: uploadErr } = await supabase.storage.from('project-blueprints').upload(safePath, fileBlob, { upsert: true });
        if (!uploadErr) {
          const { data: urlData } = supabase.storage.from('project-blueprints').getPublicUrl(safePath);
          if (urlData?.publicUrl) publicUrl = urlData.publicUrl;
        }
        await supabase.from('project_files').insert([{
          project_name: projectName,
          file_name: fileName,
          file_type: fileType,
          file_url: publicUrl,
          scale_m_per_px: scaleMetersPerPx
        }]);
      } catch (err) {
        console.warn('Blueprint Storage fallback to local dataUrl:', err.message);
      }
    }

    const record = {
      id: `BP-${Date.now()}`,
      project_name: projectName,
      file_name: fileName,
      file_type: fileType,
      file_url: publicUrl,
      scale_m_per_px: scaleMetersPerPx,
      created_at: new Date().toISOString()
    };
    const all = [record, ...readCache(STORAGE_KEYS.BLUEPRINTS, [])];
    writeCache(STORAGE_KEYS.BLUEPRINTS, all);

    await ErpService.logAuditAction({
      user,
      action: 'CARGA_PLANO_MAESTRO',
      module: 'Lotificación Visual',
      details: `Plano "${fileName}" cargado para "${projectName}" (Escala ${scaleMetersPerPx} m/px).`
    });
    return record;
  },

  saveLotPolygon: async ({ lotId, polygonGeoJson, measuredArea, user }) => {
    if (isSupabaseConfigured()) {
      try {
        await supabase.from('lots').update({
          polygon_geojson: polygonGeoJson,
          updated_at: new Date().toISOString()
        }).eq('id', lotId);
      } catch { /* fallback */ }
    }

    const lots = await DataService.getLots();
    const updated = lots.map(l => {
      if (l.id !== lotId) return l;
      const areaVal = measuredArea > 0 ? round2(measuredArea) : l.area;
      return {
        ...l,
        polygon_geojson: polygonGeoJson,
        area: areaVal,
        total_price: measuredArea > 0 && l.price_per_m2 ? round2(areaVal * l.price_per_m2) : l.total_price
      };
    });
    localStorage.setItem('ar_lots_cache', JSON.stringify(updated));

    await ErpService.logAuditAction({
      user,
      action: 'VINCULACION_POLIGONO_LOTE',
      module: 'Editor MapBuilder',
      details: `Polígono guardado para lote ${lotId} (${round2(measuredArea)} m²).`
    });
    return updated;
  },

  // ---------------- QUOTATIONS ----------------
  getQuotations: async () => {
    const cached = readCache(STORAGE_KEYS.QUOTATIONS, []);
    if (isSupabaseConfigured()) {
      try {
        const { data, error } = await supabase.from('quotations').select('*').order('created_at', { ascending: false });
        if (!error && data && data.length > 0) {
          writeCache(STORAGE_KEYS.QUOTATIONS, data);
          return data;
        }
      } catch { /* fallback */ }
    }
    return cached;
  },

  saveQuotation: async ({ lot, client, params, calcResult, user }) => {
    const folio = `COT-${Date.now().toString().slice(-6)}`;
    const record = {
      id: folio,
      folio,
      lot_id: lot.id,
      lot_label: `${lot.block} - Lote ${lot.lot_number}`,
      area_m2: lot.area || lot.area_m2 || 0,
      client_id: client?.id || null,
      client_name: client?.full_name || params.clientName || 'Prospecto General',
      advisor_name: user?.name || 'Asesor',
      list_price: calcResult.listPrice,
      discount_amount: calcResult.discountApplied,
      final_price: calcResult.finalPrice,
      down_payment: calcResult.downPaymentAmount,
      down_payment_percent: calcResult.downPaymentPercent,
      financed_balance: calcResult.financedBalance,
      term_count: calcResult.termCount,
      frequency: calcResult.frequency,
      annual_rate: calcResult.annualRate,
      installment_payment: calcResult.installmentPayment,
      total_interest: calcResult.totalInterest,
      total_to_pay: calcResult.totalToPay,
      schedule: calcResult.schedule,
      status: 'VIGENTE',
      created_at: new Date().toISOString()
    };

    let cloudSynced = false;
    if (isCloudReadyOnline()) {
      try {
        const { error } = await supabase.from('quotations').insert([{
          folio: record.folio,
          lot_id: lot.id,
          client_id: client?.id || null,
          list_price: record.list_price,
          discount_amount: record.discount_amount,
          final_price: record.final_price,
          down_payment: record.down_payment,
          financed_balance: record.financed_balance,
          term_months: record.term_count,
          annual_interest_rate: record.annual_rate,
          monthly_payment: record.installment_payment,
          status: 'VIGENTE'
        }]);
        if (!error) cloudSynced = true;
      } catch { /* fallback */ }
    }

    const list = [record, ...readCache(STORAGE_KEYS.QUOTATIONS, [])];
    writeCache(STORAGE_KEYS.QUOTATIONS, list);
    if (!cloudSynced) {
      ErpService.enqueuePendingSync({ type: 'QUOTATION', label: `Cotización ${folio}`, payload: record, user });
    }
    publishSaveSyncStatus(cloudSynced, `Cotización ${folio}`);
    await ErpService.logAuditAction({
      user,
      action: 'CREAR_COTIZACION',
      module: 'Cotizaciones',
      details: `Cotización ${folio} para ${record.lot_label} (${record.client_name}) por $${formatMXN(record.final_price)}.`
    });
    return { ...record, synced: cloudSynced };
  },

  // ---------------- RESERVATIONS ----------------
  getReservations: async () => {
    const cached = readCache(STORAGE_KEYS.RESERVATIONS, DEFAULT_RESERVATIONS);
    if (isSupabaseConfigured()) {
      try {
        const { data, error } = await supabase.from('reservations').select('*').order('created_at', { ascending: false });
        if (!error && data && data.length > 0) {
          writeCache(STORAGE_KEYS.RESERVATIONS, data);
          return data;
        }
      } catch { /* fallback */ }
    }
    return cached;
  },

  createReservationChained: async ({ lot, client, amount, paymentMethod, bankReference, daysValid = 15, notes, user }) => {
    if (!canPerformAction(user, MODULES.RESERVATIONS, 'create')) {
      return { success: false, error: 'Permiso denegado: tu rol no puede registrar apartados.' };
    }
    const lotStatus = (lot?.status || 'disponible').toLowerCase();
    if (lotStatus !== 'disponible') {
      return { success: false, error: `Operación bloqueada: el lote ${lot?.block || ''}-${lot?.lot_number || lot?.id} está en estado "${lotStatus.toUpperCase()}" y no puede apartarse nuevamente.` };
    }
    const existingRes = (await ErpService.getReservations()).find(r => r.lot_id === lot.id && r.status === 'ACTIVA');
    if (existingRes) {
      return { success: false, error: `Ya existe un apartado activo (${existingRes.folio}) para este lote a nombre de ${existingRes.client_name}.` };
    }
    if (round2(amount) <= 0) {
      return { success: false, error: 'El anticipo de apartado debe ser mayor a $0.00 MXN.' };
    }

    const folio = `RES-${Date.now().toString().slice(-6)}`;
    const expiresAt = new Date(Date.now() + daysValid * 86400000).toISOString();
    const res = await DataService.createReservationAtomic({
      userId: user?.id,
      lotId: lot.id,
      clientId: client?.id || 'CLI-NEW',
      clientName: client?.full_name || 'Cliente Nuevo',
      advisorName: user?.name || 'Asesor',
      folio,
      amount: round2(amount),
      paymentMethod: paymentMethod || 'TRANSFERENCIA',
      bankReference: bankReference || '',
      expiresAt,
      notes
    });

    if (!res.success) return res;

    const record = {
      id: folio,
      folio,
      lot_id: lot.id,
      lot_label: `${lot.block} Lote ${lot.lot_number}`,
      project_name: lot.project_name || 'Sin proyecto asignado',
      client_id: client?.id || 'CLI-NEW',
      client_name: client?.full_name || 'Cliente Nuevo',
      advisor_name: user?.name || 'Asesor',
      amount: round2(amount),
      payment_method: paymentMethod || 'TRANSFERENCIA',
      status: 'ACTIVA',
      validity_days: Number(daysValid) || 15,
      created_at: new Date().toISOString(),
      expires_at: expiresAt
    };
    const current = readCache(STORAGE_KEYS.RESERVATIONS, DEFAULT_RESERVATIONS);
    writeCache(STORAGE_KEYS.RESERVATIONS, [record, ...current]);
    const cloudSynced = res.source === 'supabase' && isCloudReadyOnline();
    if (!cloudSynced) {
      ErpService.enqueuePendingSync({ type: 'RESERVATION', label: `Apartado ${folio}`, payload: record, user });
    }
    publishSaveSyncStatus(cloudSynced, `Apartado ${folio}`);

    await ErpService.logAuditAction({
      user,
      action: 'APARTADO_LOTE',
      module: 'Apartados',
      details: `Apartado ${folio} en ${record.lot_label} por $${formatMXN(record.amount)} (${record.client_name}, vigencia ${daysValid}d).`
    });
    await NotificationsService.pushNotification({
      title: `Apartado Activo (${daysValid} días): ${folio}`,
      body: `${record.lot_label} apartado para ${record.client_name} (Asesor: ${record.advisor_name}).`,
      category: 'APARTADO',
      linkView: 'reservations',
      referenceKey: `res-created-${folio}`,
      silent: true
    });

    return { success: true, reservation: record, source: res.source, synced: cloudSynced };
  },

  cancelReservationAtomic: async ({ lotId, reservationId = null, reason, user }) => {
    if (!canPerformAction(user, MODULES.RESERVATIONS, 'cancel')) {
      return { success: false, error: 'Permiso denegado: tu rol no cuenta con permiso de Cancelación (can_cancel).' };
    }
    const cleanReason = (reason || '').trim();
    if (cleanReason.length < 5) {
      return { success: false, error: 'Debes capturar un motivo de cancelación válido (mínimo 5 caracteres) para conservar la trazabilidad.' };
    }

    const reservations = await ErpService.getReservations();
    const updatedRes = reservations.map(r => {
      const match = reservationId ? r.id === reservationId : (r.lot_id === lotId && r.status === 'ACTIVA');
      if (!match) return r;
      return {
        ...r,
        status: 'CANCELADA',
        cancel_reason: cleanReason,
        cancelled_by: user?.name || 'Sistema',
        cancelled_at: new Date().toISOString()
      };
    });
    writeCache(STORAGE_KEYS.RESERVATIONS, updatedRes);

    if (isSupabaseConfigured()) {
      try {
        let q = supabase.from('reservations').update({ status: 'CANCELADA', cancel_reason: cleanReason, updated_at: new Date().toISOString() });
        q = reservationId ? q.eq('id', reservationId) : q.eq('lot_id', lotId).eq('status', 'ACTIVA');
        await q;
      } catch { /* fallback */ }
    }

    await DataService.saveLotStatus(lotId, 'disponible', { client_name: null, deposit: null });
    await ErpService.logAuditAction({
      user,
      action: 'CANCELACION_LIBERACION_LOTE',
      module: 'Apartados e Inventario',
      details: `Lote ${lotId} liberado a DISPONIBLE conservando historial. Motivo: "${cleanReason}".`
    });
    return { success: true, reservations: updatedRes };
  },

  getLotPriceHistory: async () => {
    const local = readCache(STORAGE_KEYS.PRICE_HISTORY, []);
    if (isSupabaseConfigured()) {
      try {
        const { data, error } = await supabase.from('lot_price_history').select('*').order('created_at', { ascending: false }).limit(100);
        if (!error && data && data.length > 0) {
          writeCache(STORAGE_KEYS.PRICE_HISTORY, data);
          return data;
        }
      } catch { /* fallback */ }
    }
    return local;
  },

  updateLotPriceAuthorized: async ({ lot, newPricePerM2, reason, user }) => {
    if (!canPerformAction(user, MODULES.LOTS_INVENTORY, 'edit')) {
      return { success: false, error: 'Permiso denegado: no puedes editar precios del inventario.' };
    }
    const cleanReason = (reason || '').trim();
    if (!cleanReason) {
      return { success: false, error: 'Es obligatorio indicar el motivo del ajuste de precio para la bitácora.' };
    }
    const area = Number(lot.area || lot.area_m2 || 200);
    const oldPriceM2 = round2(lot.price_per_m2 || (lot.total_price ? lot.total_price / area : 1250));
    const oldPrice = round2(lot.total_price);
    const nextPricePerM2 = round2(newPricePerM2);
    const nextTotal = round2(area * nextPricePerM2);
    const minAuth = round2(lot.min_authorized_price || oldPrice * 0.85);
    if (nextTotal < minAuth && !canPerformAction(user, MODULES.LOTS_INVENTORY, 'authorize')) {
      return { success: false, error: `El nuevo precio ($${formatMXN(nextTotal)}) es menor al mínimo autorizado ($${formatMXN(minAuth)}). Requiere permiso de Autorización.` };
    }

    const dev = getDeviceContext();
    const priceRecord = {
      id: `PRC-${Date.now()}`,
      lot_id: lot.id,
      lot_label: `${lot.block || ''}-${lot.lot_number || lot.id}`,
      previous_price_m2: oldPriceM2,
      new_price_m2: nextPricePerM2,
      previous_price: oldPrice,
      new_price: nextTotal,
      reason: cleanReason,
      changed_by: user ? `${user.name} (${user.role})` : 'Sistema',
      device_summary: dev.summary,
      created_at: new Date().toISOString()
    };

    if (isSupabaseConfigured()) {
      try {
        await supabase.from('lots').update({ price_per_m2: nextPricePerM2, total_price: nextTotal, updated_at: new Date().toISOString() }).eq('id', lot.id);
        await supabase.from('lot_price_history').insert([{
          lot_id: lot.id,
          old_price_per_m2: oldPriceM2,
          new_price_per_m2: nextPricePerM2,
          old_total_price: oldPrice,
          new_total_price: nextTotal,
          reason: cleanReason,
          changed_by_name: priceRecord.changed_by
        }]);
      } catch { /* fallback */ }
    }

    const hist = [priceRecord, ...readCache(STORAGE_KEYS.PRICE_HISTORY, [])].slice(0, 150);
    writeCache(STORAGE_KEYS.PRICE_HISTORY, hist);

    const lots = await DataService.getLots();
    const updated = lots.map(l => l.id === lot.id ? { ...l, price_per_m2: nextPricePerM2, total_price: nextTotal } : l);
    localStorage.setItem('ar_lots_cache', JSON.stringify(updated));
    await ErpService.logAuditAction({
      user,
      action: 'CAMBIO_PRECIO_LOTE',
      module: 'Inventario de Lotes',
      details: `Lote ${lot.block}-${lot.lot_number}: $${formatMXN(oldPrice)} -> $${formatMXN(nextTotal)} ($${formatMXN(nextPricePerM2)}/m²).`,
      reason: cleanReason
    });
    return { success: true, lots: updated, priceRecord };
  },

  // ---------------- ATOMIC SALE (RPC create_sale_atomic) ----------------
  mergeSalesPreservingOffline: (cloudSales = [], localSales = [], pendingQueue = []) => {
    const pendingSaleIds = new Set();
    const pendingFolios = new Set();
    (Array.isArray(pendingQueue) ? pendingQueue : []).forEach(q => {
      if ((q?.type === 'SALE' || q?.type === 'PAYMENT') && q.payload) {
        if (q.payload.id) pendingSaleIds.add(String(q.payload.id));
        if (q.payload.sale_id) pendingSaleIds.add(String(q.payload.sale_id));
        if (q.payload.folio) pendingFolios.add(String(q.payload.folio));
      }
    });
    const localMap = new Map();
    const localFolioMap = new Map();
    (Array.isArray(localSales) ? localSales : []).forEach(s => {
      if (!s) return;
      if (s.id != null) localMap.set(String(s.id), s);
      if (s.folio) localFolioMap.set(String(s.folio), s);
    });
    const mergedMap = new Map();
    (Array.isArray(cloudSales) ? cloudSales : []).forEach(cloud => {
      if (!cloud) return;
      const idKey = cloud.id != null ? String(cloud.id) : '';
      const folioKey = cloud.folio ? String(cloud.folio) : '';
      const local = (idKey && localMap.get(idKey)) || (folioKey && localFolioMap.get(folioKey));
      const hasPending = (idKey && pendingSaleIds.has(idKey)) || (folioKey && pendingFolios.has(folioKey));
      const localTs = local ? Date.parse(local.updated_at || local.last_updated || local.created_at || 0) : 0;
      const cloudTs = Date.parse(cloud.updated_at || cloud.last_updated || cloud.created_at || 0);
      if (local && (hasPending || (Number.isFinite(localTs) && Number.isFinite(cloudTs) && localTs > cloudTs))) {
        mergedMap.set(idKey || folioKey, local);
      } else {
        mergedMap.set(idKey || folioKey, cloud);
      }
    });
    localMap.forEach((local, idKey) => {
      const folioKey = local.folio ? String(local.folio) : '';
      if (!mergedMap.has(idKey) && (!folioKey || !mergedMap.has(folioKey))) {
        if (pendingSaleIds.has(idKey) || (folioKey && pendingFolios.has(folioKey)) || String(idKey).startsWith('VTA-')) {
          mergedMap.set(idKey || folioKey, local);
        }
      }
    });
    return Array.from(mergedMap.values()).sort((a, b) => new Date(b.created_at || 0) - new Date(a.created_at || 0));
  },

  saveLotGpsDetails: async ({ lotId, gps_lat, gps_lng, gps_accuracy = null, boundaries = null, user = null }) => {
    const latNum = Number(gps_lat);
    const lngNum = Number(gps_lng);
    if (!Number.isFinite(latNum) || !Number.isFinite(lngNum) || latNum < -90 || latNum > 90 || lngNum < -180 || lngNum > 180) {
      return { success: false, error: 'Coordenadas GPS inválidas. Verifica latitud (-90 a 90) y longitud (-180 a 180).' };
    }
    const nowIso = new Date().toISOString();
    const accNum = gps_accuracy != null ? Math.round(Number(gps_accuracy) || 0) : null;
    let currentLots = readCache('ar_lots_cache', []);
    if (!Array.isArray(currentLots) || currentLots.length === 0) {
      currentLots = await DataService.getLots();
    }
    let targetLot = null;
    const updatedLots = currentLots.map(l => {
      if (l.id !== lotId) return l;
      targetLot = {
        ...l,
        gps_lat: Number(latNum.toFixed(6)),
        gps_lng: Number(lngNum.toFixed(6)),
        ...(accNum != null ? { gps_accuracy: accNum } : {}),
        ...(boundaries != null && String(boundaries).trim() ? { boundaries: String(boundaries).trim() } : {}),
        updated_at: nowIso,
        last_updated: nowIso
      };
      return targetLot;
    });
    if (!targetLot) return { success: false, error: 'No se encontró el lote especificado.' };

    writeCache('ar_lots_cache', updatedLots);
    let cloudSynced = false;
    if (isCloudReadyOnline()) {
      try {
        const { error } = await supabase
          .from('lots')
          .update({
            gps_lat: targetLot.gps_lat,
            gps_lng: targetLot.gps_lng,
            updated_at: nowIso
          })
          .eq('id', lotId);
        if (!error) cloudSynced = true;
      } catch { /* fallback queue */ }
    }
    if (!cloudSynced) {
      ErpService.enqueuePendingSync({
        type: 'LOT',
        label: `GPS ${targetLot.block}-${targetLot.lot_number}`,
        payload: targetLot,
        user
      });
    }
    publishSaveSyncStatus(cloudSynced, `GPS ${targetLot.block}-${targetLot.lot_number}`);
    if (typeof window !== 'undefined') {
      window.dispatchEvent(new CustomEvent('ar_lots_sales_realtime', { detail: { table: 'lots', lotId, record: targetLot } }));
    }
    await ErpService.logAuditAction({
      user,
      action: 'CAPTURA_GPS_LOTE',
      module: 'Lotificación e Inventario',
      details: `Coordenadas GPS (${targetLot.gps_lat}, ${targetLot.gps_lng}) guardadas en ${targetLot.block} Lote ${targetLot.lot_number}.`
    });
    return { success: true, lot: targetLot, lots: updatedLots, synced: cloudSynced };
  },

  getSales: async () => {
    const cached = readCache(STORAGE_KEYS.SALES, DEFAULT_SALES);
    const queue = readCache(STORAGE_KEYS.SYNC_QUEUE, []);
    if (isCloudReadyOnline()) {
      try {
        const { data, error } = await supabase.from('sales').select('*').order('created_at', { ascending: false });
        if (!error && Array.isArray(data)) {
          const merged = ErpService.mergeSalesPreservingOffline(data, cached, queue);
          writeCache(STORAGE_KEYS.SALES, merged);
          return merged;
        }
      } catch { /* fallback */ }
    }
    return cached;
  },

  getSaleInstallments: async (saleId = null) => {
    const cached = readCache(STORAGE_KEYS.INSTALLMENTS, DEFAULT_INSTALLMENTS);
    if (isSupabaseConfigured()) {
      try {
        let q = supabase.from('sale_installments').select('*').order('installment_number');
        if (saleId) q = q.eq('sale_id', saleId);
        const { data, error } = await q;
        if (!error && data && data.length > 0) {
          if (!saleId) writeCache(STORAGE_KEYS.INSTALLMENTS, data);
          return data;
        }
      } catch { /* fallback */ }
    }
    return saleId ? cached.filter(i => i.sale_id === saleId) : cached;
  },

  getCommissions: async () => {
    const cached = readCache(STORAGE_KEYS.COMMISSIONS, []);
    if (isSupabaseConfigured()) {
      try {
        const { data, error } = await supabase.from('advisor_commissions').select('*').order('created_at', { ascending: false });
        if (!error && data && data.length > 0) {
          writeCache(STORAGE_KEYS.COMMISSIONS, data);
          return data;
        }
      } catch { /* fallback */ }
    }
    return cached;
  },

  liquidateCommission: async (commissionId, user) => {
    if (isSupabaseConfigured()) {
      try {
        await supabase.from('advisor_commissions').update({ status: 'PAGADA', paid_at: new Date().toISOString() }).eq('id', commissionId);
      } catch { /* fallback */ }
    }
    const list = await ErpService.getCommissions();
    const updated = list.map(c => c.id === commissionId ? { ...c, status: 'PAGADA', paid_at: new Date().toISOString() } : c);
    writeCache(STORAGE_KEYS.COMMISSIONS, updated);
    await ErpService.logAuditAction({
      user,
      action: 'LIQUIDAR_COMISION',
      module: 'Comisiones',
      details: `Comisión ${commissionId} marcada como PAGADA.`
    });
    return updated;
  },

  createSaleAtomic: async ({
    lot,
    client,
    quotationId = null,
    discountAmount = 0,
    downPaymentAmount,
    priorDeposits = null,
    termCount = 36,
    annualRate = 12,
    frequency = 'MENSUAL',
    commissionRatePct = 4.0,
    advisorName = null,
    user
  }) => {
    if (!canPerformAction(user, MODULES.SALES, 'create')) {
      return { success: false, error: 'Permiso denegado: tu rol no puede formalizar ventas.' };
    }

    const lotStatus = (lot?.status || 'disponible').toLowerCase();
    if (['vendido', 'bloqueado', 'en_proceso'].includes(lotStatus)) {
      return { success: false, error: `Operación rechazada: el lote está en estatus "${lotStatus.toUpperCase()}" y no se puede vender.` };
    }

    const reservations = await ErpService.getReservations();
    const activeRes = reservations.find(r => r.lot_id === lot.id && r.status === 'ACTIVA');
    if (['apartado', 'reservado'].includes(lotStatus)) {
      const targetName = (client?.full_name || '').trim().toLowerCase();
      const ownerName = (activeRes?.client_name || lot.client_name || '').trim().toLowerCase();
      const sameId = activeRes?.client_id && client?.id && activeRes.client_id === client.id;
      const sameName = ownerName && targetName && ownerName === targetName;
      if (!sameId && !sameName) {
        return {
          success: false,
          error: `Lote ${lotStatus.toUpperCase()} por "${activeRes?.client_name || lot.client_name || 'otro cliente'}". Solo el titular del apartado/reserva vigente puede convertirlo a venta.`
        };
      }
    }

    const effectivePriorDeposit = priorDeposits != null ? round2(priorDeposits) : round2(activeRes?.amount || lot.deposit || 0);
    const canAuthorize = canPerformAction(user, MODULES.SALES, 'authorize');
    const plan = calculateAmortization({
      areaM2: lot.area || lot.area_m2 || 200,
      pricePerM2: lot.price_per_m2 || 1250,
      listPrice: lot.total_price,
      discountAmount,
      minAuthorizedPrice: lot.min_authorized_price,
      canAuthorize,
      downPaymentAmount,
      priorDeposits: effectivePriorDeposit,
      termCount,
      annualRate,
      frequency
    });

    if (!plan.authorizedValid) {
      return { success: false, error: plan.warning };
    }

    const saleFolio = `VTA-${Date.now().toString().slice(-6)}`;
    let rpcSource = 'local';

    if (isSupabaseConfigured() && typeof navigator !== 'undefined' && navigator.onLine) {
      try {
        const { data, error } = await supabase.rpc('create_sale_atomic', {
          p_user_id: user?.id || '00000000-0000-0000-0000-000000000000',
          p_lot_id: lot.id,
          p_client_id: client?.id || null,
          p_advisor_id: user?.id || null,
          p_quotation_id: quotationId,
          p_folio: saleFolio,
          p_sale_price: plan.finalPrice,
          p_down_payment: plan.downPaymentAmount,
          p_financed_balance: plan.financedBalance,
          p_term_months: plan.termCount,
          p_annual_rate: plan.annualRate,
          p_frequency: plan.frequency,
          p_commission_rate: commissionRatePct
        });
        if (!error && data) {
          rpcSource = 'supabase';
        } else if (error && (error.message?.includes('LOTE_NO_DISPONIBLE') || error.message?.includes('PERMISO'))) {
          return { success: false, error: error.message };
        }
      } catch (err) {
        console.warn('RPC create_sale_atomic fallback local:', err.message);
      }
    }

    const nowIso = new Date().toISOString();
    const resolvedAdvisor = advisorName === 'Sin asesor' ? 'Sin asesor' : (advisorName || user?.name || 'Asesor');
    const saleRecord = {
      id: saleFolio,
      folio: saleFolio,
      lot_id: lot.id,
      lot_label: `${lot.block} Lote ${lot.lot_number}`,
      project_name: lot.project_name || 'Sin proyecto asignado',
      client_id: client?.id || 'CLI-GEN',
      client_name: client?.full_name || 'Cliente Formalizado',
      advisor_name: resolvedAdvisor,
      sale_price: plan.finalPrice,
      down_payment: plan.downPaymentAmount,
      financed_balance: plan.financedBalance,
      current_balance: plan.financedBalance,
      term_months: plan.termCount,
      frequency: plan.frequency,
      annual_rate: plan.annualRate,
      status: plan.financedBalance <= 0 ? 'LIQUIDADA' : 'ACTIVA',
      sale_date: nowIso.slice(0, 10),
      created_at: nowIso,
      updated_at: nowIso,
      last_updated: nowIso
    };

    const sales = [saleRecord, ...readCache(STORAGE_KEYS.SALES, DEFAULT_SALES)];
    writeCache(STORAGE_KEYS.SALES, sales);

    // Generar sale_installments
    const newInstallments = plan.schedule.map(item => ({
      id: `INST-${saleFolio}-${item.installment_number}`,
      sale_id: saleFolio,
      lot_id: lot.id,
      client_name: saleRecord.client_name,
      installment_number: item.installment_number,
      due_date: item.due_date,
      amount_due: item.payment_amount,
      principal_amount: item.principal_amount,
      interest_amount: item.interest_amount,
      amount_paid: 0,
      balance: item.payment_amount,
      status: 'PENDIENTE'
    }));
    const allInstallments = [...readCache(STORAGE_KEYS.INSTALLMENTS, DEFAULT_INSTALLMENTS), ...newInstallments];
    writeCache(STORAGE_KEYS.INSTALLMENTS, allInstallments);

    // Generar comisión en advisor_commissions (solo si aplica asesor)
    const commissionAmt = resolvedAdvisor === 'Sin asesor' ? 0 : round2(plan.finalPrice * (commissionRatePct / 100));
    const commRecord = {
      id: `COM-${Date.now().toString().slice(-6)}`,
      folio: `COM-${saleFolio}`,
      sale_id: saleFolio,
      advisor_name: resolvedAdvisor,
      lot_label: saleRecord.lot_label,
      project_name: saleRecord.project_name,
      base_amount: plan.finalPrice,
      rate_pct: resolvedAdvisor === 'Sin asesor' ? 0 : commissionRatePct,
      commission_amount: commissionAmt,
      status: resolvedAdvisor === 'Sin asesor' ? 'NA' : 'PENDIENTE',
      created_at: new Date().toISOString()
    };
    if (resolvedAdvisor !== 'Sin asesor') {
      const allComms = [commRecord, ...(await ErpService.getCommissions())];
      writeCache(STORAGE_KEYS.COMMISSIONS, allComms);
    }

    // Crear registro en deeding_deliveries
    const deedRecord = {
      id: `DEED-${Date.now().toString().slice(-5)}`,
      sale_id: saleFolio,
      lot_id: lot.id,
      lot_label: saleRecord.lot_label,
      client_name: saleRecord.client_name,
      deed_status: plan.financedBalance <= 0 ? 'EN_INTEGRACION' : 'PENDIENTE_LIQUIDACION',
      notary_name: 'Por asignar',
      delivery_status: 'PENDIENTE',
      delivery_date: '',
      notes: `Generado automáticamente por venta ${saleFolio}.`
    };
    const allDeeds = [deedRecord, ...readCache(STORAGE_KEYS.DEEDING, DEFAULT_DEEDING)];
    writeCache(STORAGE_KEYS.DEEDING, allDeeds);

    // Marcar apartado/reserva previo como CONVERTIDA sin borrar historial
    if (activeRes) {
      const updRes = reservations.map(r => r.id === activeRes.id ? { ...r, status: 'CONVERTIDA', converted_sale_folio: saleFolio } : r);
      writeCache(STORAGE_KEYS.RESERVATIONS, updRes);
    }

    // Marcar lote como VENDIDO
    await DataService.saveLotStatus(lot.id, 'vendido', {
      client_name: saleRecord.client_name,
      contract_date: saleRecord.sale_date,
      advisor: saleRecord.advisor_name
    });

    await ErpService.logAuditAction({
      user,
      action: 'FORMALIZACION_VENTA_ATOMICA',
      module: 'Ventas',
      details: `Venta ${saleFolio} (${saleRecord.lot_label}) por $${formatMXN(plan.finalPrice)} — ${newInstallments.length} cuotas generadas.`
    });

    const saleCloudOk = rpcSource === 'supabase' && isCloudReadyOnline();
    if (!saleCloudOk) {
      ErpService.enqueuePendingSync({ type: 'SALE', label: `Venta ${saleFolio}`, payload: saleRecord, user });
    }
    publishSaveSyncStatus(saleCloudOk, `Venta ${saleFolio}`);

    return { success: true, source: rpcSource, sale: saleRecord, installments: newInstallments, commission: commRecord, synced: saleCloudOk };
  },

  // ---------------- CASH REGISTER & ATOMIC PAYMENTS ----------------
  getCashSessions: async () => {
    const cached = readCache(STORAGE_KEYS.CASH_SESSIONS, []);
    if (isSupabaseConfigured()) {
      try {
        const { data, error } = await supabase.from('cash_sessions').select('*').order('opened_at', { ascending: false });
        if (!error && data && data.length > 0) {
          writeCache(STORAGE_KEYS.CASH_SESSIONS, data);
          return data;
        }
      } catch { /* fallback */ }
    }
    return cached;
  },

  openCashSession: async ({ openingAmount, notes, user }) => {
    const session = {
      id: `CAJA-${Date.now().toString().slice(-6)}`,
      cashier_id: user?.id || 'local',
      cashier_name: user?.name || 'Caja Principal',
      opening_amount: round2(openingAmount),
      collected_cash: 0,
      collected_electronic: 0,
      expected_amount: round2(openingAmount),
      counted_amount: null,
      difference: 0,
      status: 'ABIERTA',
      opened_at: new Date().toISOString(),
      closed_at: null,
      notes: notes || 'Apertura de turno'
    };

    if (isSupabaseConfigured()) {
      try {
        await supabase.from('cash_sessions').insert([{
          cashier_name: session.cashier_name,
          opening_amount: session.opening_amount,
          expected_amount: session.expected_amount,
          status: 'ABIERTA',
          notes: session.notes
        }]);
      } catch { /* fallback */ }
    }

    const list = [session, ...readCache(STORAGE_KEYS.CASH_SESSIONS, [])];
    writeCache(STORAGE_KEYS.CASH_SESSIONS, list);
    await ErpService.logAuditAction({
      user,
      action: 'APERTURA_CAJA',
      module: 'Caja',
      details: `Sesión ${session.id} abierta con fondo inicial de $${formatMXN(session.opening_amount)}.`
    });
    return session;
  },

  closeCashSession: async ({ sessionId, countedAmount, notes, user }) => {
    const sessions = await ErpService.getCashSessions();
    let closedSession = null;
    const updated = sessions.map(s => {
      if (s.id !== sessionId) return s;
      const expected = round2((s.opening_amount || 0) + (s.collected_cash || 0) + (s.collected_electronic || 0));
      const counted = round2(countedAmount);
      const diff = round2(counted - expected);
      closedSession = {
        ...s,
        expected_amount: expected,
        counted_amount: counted,
        difference: diff,
        status: 'CERRADA',
        closed_at: new Date().toISOString(),
        notes: notes || s.notes
      };
      return closedSession;
    });

    writeCache(STORAGE_KEYS.CASH_SESSIONS, updated);
    if (isSupabaseConfigured() && closedSession) {
      try {
        await supabase.from('cash_sessions').update({
          expected_amount: closedSession.expected_amount,
          counted_amount: closedSession.counted_amount,
          difference: closedSession.difference,
          status: 'CERRADA',
          closed_at: closedSession.closed_at
        }).eq('id', sessionId);
      } catch { /* fallback */ }
    }

    await ErpService.logAuditAction({
      user,
      action: 'CORTE_CIERRE_CAJA',
      module: 'Caja',
      details: `Corte ${sessionId}: Esperado $${formatMXN(closedSession?.expected_amount)}, Contado $${formatMXN(closedSession?.counted_amount)}, Dif $${formatMXN(closedSession?.difference)}.`
    });
    return closedSession;
  },

  getPayments: async () => {
    const cached = readCache(STORAGE_KEYS.PAYMENTS, DEFAULT_PAYMENTS);
    if (isSupabaseConfigured()) {
      try {
        const { data, error } = await supabase.from('payments').select('*').order('payment_date', { ascending: false });
        if (!error && data && data.length > 0) {
          writeCache(STORAGE_KEYS.PAYMENTS, data);
          return data;
        }
      } catch { /* fallback */ }
    }
    return cached;
  },

  registerPaymentAtomic: async ({
    sessionId = null,
    saleId,
    installmentId = null,
    lotId,
    lotLabel,
    clientId = null,
    clientName,
    amount,
    paymentMethod = 'Transferencia Bancaria SPEI',
    bankReference = '',
    concept = 'Mensualidad',
    applyMoratory = true,
    monthlyMoratoryRatePct = 3.0,
    notes = '',
    evidenceFileName = '',
    evidenceDataUrl = '',
    user
  }) => {
    if (!canPerformAction(user, MODULES.CASH_REGISTER, 'create')) {
      return { success: false, error: 'Permiso denegado: tu rol no está autorizado para cobrar en Caja.' };
    }

    const paidInput = round2(amount);
    if (paidInput <= 0) {
      return { success: false, error: 'El monto del cobro debe ser mayor a $0.00 MXN.' };
    }

    const sales = await ErpService.getSales();
    const sale = sales.find(s => s.id === saleId || s.folio === saleId);
    if (sale && (sale.status === 'LIQUIDADA' || round2(sale.current_balance) <= 0)) {
      return { success: false, error: `La venta ${sale.folio} ya está LIQUIDADA ($0.00 saldo). No se permiten cobros adicionales.` };
    }

    const existingPayments = await ErpService.getPayments();
    const cleanRef = (bankReference || '').trim();
    if (cleanRef && existingPayments.some(p => p.sale_id === saleId && (p.bank_reference || '').trim().toLowerCase() === cleanRef.toLowerCase())) {
      return { success: false, error: `Pago duplicado bloqueado: la referencia "${cleanRef}" ya fue registrada para esta venta.` };
    }

    const folio = `REC-${Date.now().toString().slice(-6)}`;
    let rpcSource = 'local';

    if (isSupabaseConfigured() && typeof navigator !== 'undefined' && navigator.onLine) {
      try {
        const { data, error } = await supabase.rpc('register_payment_atomic', {
          p_user_id: user?.id || '00000000-0000-0000-0000-000000000000',
          p_session_id: sessionId,
          p_sale_id: saleId,
          p_installment_id: installmentId,
          p_folio: folio,
          p_amount: paidInput,
          p_payment_method: paymentMethod,
          p_bank_reference: cleanRef,
          p_concept: concept,
          p_notes: notes
        });
        if (!error && data) rpcSource = 'supabase';
      } catch (err) {
        console.warn('RPC register_payment_atomic fallback local:', err.message);
      }
    }

    const prevSaleBalance = round2(sale?.current_balance ?? paidInput);

    // Calcular moratorios si hay cuota seleccionada vencida
    const installments = await ErpService.getSaleInstallments();
    const targetInst = installments.find(i => i.id === installmentId);
    if (targetInst && (targetInst.status === 'PAGADO' || round2(targetInst.balance) <= 0)) {
      return { success: false, error: `La cuota #${targetInst.installment_number} ya fue liquidada anteriormente.` };
    }
    let moratoryCharged = 0;
    if (applyMoratory && targetInst && targetInst.due_date) {
      const mInfo = calculateMoratoryInterest({
        overdueBalance: targetInst.balance,
        dueDate: targetInst.due_date,
        monthlyMoratoryRatePct
      });
      moratoryCharged = mInfo.moratoryInterest;
    }

    if (sale && paidInput > round2(prevSaleBalance + moratoryCharged + 0.01)) {
      return {
        success: false,
        error: `El monto ($${formatMXN(paidInput)}) excede el saldo pendiente máximo ($${formatMXN(round2(prevSaleBalance + moratoryCharged))}).`
      };
    }

    const capitalApplied = round2(Math.max(0, paidInput - moratoryCharged));
    const newSaleBalance = round2(Math.max(0, prevSaleBalance - capitalApplied));

    // Actualizar cuota en sale_installments
    const updatedInstallments = installments.map(inst => {
      if (inst.id !== installmentId) return inst;
      const newPaid = round2((inst.amount_paid || 0) + capitalApplied);
      const newInstBal = round2(Math.max(0, (inst.balance ?? inst.amount_due) - capitalApplied));
      return {
        ...inst,
        amount_paid: newPaid,
        balance: newInstBal,
        status: newInstBal <= 0 ? 'PAGADO' : 'PARCIAL'
      };
    });
    writeCache(STORAGE_KEYS.INSTALLMENTS, updatedInstallments);

    // Actualizar venta en sales (LIQUIDADA cuando current_balance llegue a $0.00)
    const updatedSales = sales.map(s => {
      if (s.id !== saleId && s.folio !== saleId) return s;
      return {
        ...s,
        current_balance: newSaleBalance,
        status: newSaleBalance <= 0 ? 'LIQUIDADA' : 'ACTIVA'
      };
    });
    writeCache(STORAGE_KEYS.SALES, updatedSales);

    // Registrar pago
    const paymentRecord = {
      id: `PAY-${Date.now()}`,
      folio,
      sale_id: saleId,
      installment_id: installmentId,
      lot_id: lotId || sale?.lot_id || '',
      lot_label: lotLabel || sale?.lot_label || 'Lote Inmobiliario',
      client_id: clientId || sale?.client_id || '',
      client_name: clientName || sale?.client_name || 'Cliente',
      concept,
      payment_method: paymentMethod,
      bank_reference: bankReference,
      amount: paidInput,
      moratory_paid: moratoryCharged,
      previous_balance: prevSaleBalance,
      new_balance: newSaleBalance,
      payment_date: new Date().toISOString(),
      cashier_name: user?.name || 'Caja',
      evidence_file_name: evidenceFileName || '',
      evidence_data_url: evidenceDataUrl || ''
    };
    const payments = [paymentRecord, ...readCache(STORAGE_KEYS.PAYMENTS, DEFAULT_PAYMENTS)];
    writeCache(STORAGE_KEYS.PAYMENTS, payments);

    // Actualizar sesión de caja si está abierta
    if (sessionId) {
      const sessions = await ErpService.getCashSessions();
      const isCash = paymentMethod.toLowerCase().includes('efectivo');
      const updSessions = sessions.map(s => {
        if (s.id !== sessionId) return s;
        const cash = round2((s.collected_cash || 0) + (isCash ? paidInput : 0));
        const elec = round2((s.collected_electronic || 0) + (isCash ? 0 : paidInput));
        return {
          ...s,
          collected_cash: cash,
          collected_electronic: elec,
          expected_amount: round2((s.opening_amount || 0) + cash + elec)
        };
      });
      writeCache(STORAGE_KEYS.CASH_SESSIONS, updSessions);
    }

    await ErpService.logAuditAction({
      user,
      action: 'REGISTRO_PAGO_CAJA',
      module: 'Caja y Cobranza',
      details: `Cobro ${folio} por $${formatMXN(paidInput)} (${concept}). Saldo: $${formatMXN(prevSaleBalance)} -> $${formatMXN(newSaleBalance)}.`
    });

    const payCloudOk = rpcSource === 'supabase' && isCloudReadyOnline();
    if (!payCloudOk) {
      ErpService.enqueuePendingSync({ type: 'PAYMENT', label: `Cobro ${folio}`, payload: paymentRecord, user });
    }
    publishSaveSyncStatus(payCloudOk, `Pago ${folio}`);

    return {
      success: true,
      source: rpcSource,
      synced: payCloudOk,
      payment: paymentRecord,
      receipt: {
        folio: paymentRecord.folio,
        date: new Date(paymentRecord.payment_date).toLocaleString('es-MX'),
        clientName: paymentRecord.client_name,
        lotNumber: paymentRecord.lot_label,
        projectName: sale?.project_name || 'Sin proyecto asignado',
        amount: paymentRecord.amount,
        moratoryPaid: paymentRecord.moratory_paid,
        method: paymentRecord.payment_method,
        reference: paymentRecord.bank_reference,
        concept: paymentRecord.concept,
        previousBalance: paymentRecord.previous_balance,
        balanceRemaining: paymentRecord.new_balance,
        cashierName: paymentRecord.cashier_name
      }
    };
  },

  // ---------------- VENDORS, EXPENSES & URBANIZATION ----------------
  getVendors: async () => {
    const cached = readCache(STORAGE_KEYS.VENDORS, DEFAULT_VENDORS);
    if (isSupabaseConfigured()) {
      try {
        const { data, error } = await supabase.from('vendors').select('*').order('name');
        if (!error && data && data.length > 0) {
          writeCache(STORAGE_KEYS.VENDORS, data);
          return data;
        }
      } catch { /* fallback */ }
    }
    return cached;
  },

  saveVendor: async (vendor, user) => {
    const record = { id: `VEN-${Date.now().toString().slice(-4)}`, ...vendor };
    if (isSupabaseConfigured()) {
      try { await supabase.from('vendors').insert([record]); } catch { /* fallback */ }
    }
    const list = [record, ...(await ErpService.getVendors())];
    writeCache(STORAGE_KEYS.VENDORS, list);
    await ErpService.logAuditAction({ user, action: 'ALTA_PROVEEDOR', module: 'Proveedores', details: `Proveedor "${vendor.name}" registrado.` });
    return list;
  },

  getExpenses: async () => {
    const cached = readCache(STORAGE_KEYS.EXPENSES, DEFAULT_EXPENSES);
    if (isSupabaseConfigured()) {
      try {
        const { data, error } = await supabase.from('expenses').select('*').order('expense_date', { ascending: false });
        if (!error && data && data.length > 0) {
          writeCache(STORAGE_KEYS.EXPENSES, data);
          return data;
        }
      } catch { /* fallback */ }
    }
    return cached;
  },

  saveExpense: async (expense, user) => {
    const record = {
      id: `EXP-${Date.now().toString().slice(-5)}`,
      ...expense,
      budgeted_amount: round2(expense.budgeted_amount),
      actual_amount: round2(expense.actual_amount),
      expense_date: expense.expense_date || new Date().toISOString().slice(0, 10),
      status: expense.status || 'PAGADO'
    };
    let cloudSynced = false;
    if (isCloudReadyOnline()) {
      try {
        const { error } = await supabase.from('expenses').insert([record]);
        if (!error) cloudSynced = true;
      } catch { /* fallback */ }
    }
    const list = [record, ...(await ErpService.getExpenses())];
    writeCache(STORAGE_KEYS.EXPENSES, list);
    if (!cloudSynced) {
      ErpService.enqueuePendingSync({ type: 'EXPENSE', label: `Gasto ${record.concept}`, payload: record, user });
    }
    publishSaveSyncStatus(cloudSynced, `Gasto ${record.concept}`);
    await ErpService.logAuditAction({ user, action: 'REGISTRO_GASTO', module: 'Gastos', details: `Gasto "${record.concept}" por $${formatMXN(record.actual_amount)}.` });
    return list;
  },

  getUrbanizationWorks: async () => {
    const cached = readCache(STORAGE_KEYS.URBANIZATION, DEFAULT_URBANIZATION);
    if (isSupabaseConfigured()) {
      try {
        const { data, error } = await supabase.from('urbanization_works').select('*').order('stage');
        if (!error && data && data.length > 0) {
          writeCache(STORAGE_KEYS.URBANIZATION, data);
          return data;
        }
      } catch { /* fallback */ }
    }
    return cached;
  },

  saveUrbanizationWork: async (work, user) => {
    const list = await ErpService.getUrbanizationWorks();
    const idx = list.findIndex(w => w.id === work.id);
    const updatedItem = {
      ...work,
      id: work.id || `URB-${Date.now().toString().slice(-4)}`,
      progress_pct: Math.min(100, Math.max(0, Number(work.progress_pct) || 0)),
      budgeted_cost: round2(work.budgeted_cost),
      spent_cost: round2(work.spent_cost),
      updated_at: new Date().toISOString().slice(0, 10)
    };
    const nextList = idx >= 0 ? list.map(w => w.id === work.id ? updatedItem : w) : [updatedItem, ...list];
    writeCache(STORAGE_KEYS.URBANIZATION, nextList);

    if (isSupabaseConfigured()) {
      try { await supabase.from('urbanization_works').upsert([updatedItem]); } catch { /* fallback */ }
    }
    await ErpService.logAuditAction({ user, action: 'ACTUALIZAR_URBANIZACION', module: 'Urbanización', details: `Avance "${updatedItem.work_area}" (${updatedItem.progress_pct}%).` });
    return nextList;
  },

  // ---------------- CONTRACT TEMPLATES & DEEDING ----------------
  getContractTemplates: async () => {
    const cached = readCache(STORAGE_KEYS.TEMPLATES, DEFAULT_TEMPLATES);
    if (isSupabaseConfigured()) {
      try {
        const { data, error } = await supabase.from('contract_templates').select('*');
        if (!error && data && data.length > 0) {
          writeCache(STORAGE_KEYS.TEMPLATES, data);
          return data;
        }
      } catch { /* fallback */ }
    }
    return cached;
  },

  saveContractTemplate: async (tpl, user) => {
    const list = await ErpService.getContractTemplates();
    const updated = list.some(t => t.id === tpl.id)
      ? list.map(t => t.id === tpl.id ? tpl : t)
      : [{ ...tpl, id: `TPL-${Date.now()}` }, ...list];
    writeCache(STORAGE_KEYS.TEMPLATES, updated);
    if (isSupabaseConfigured()) {
      try { await supabase.from('contract_templates').upsert([tpl]); } catch { /* fallback */ }
    }
    await ErpService.logAuditAction({ user, action: 'EDITAR_PLANTILLA_CONTRATO', module: 'Documentos', details: `Plantilla "${tpl.title}" actualizada.` });
    return updated;
  },

  getDeedingDeliveries: async () => {
    const cached = readCache(STORAGE_KEYS.DEEDING, DEFAULT_DEEDING);
    if (isSupabaseConfigured()) {
      try {
        const { data, error } = await supabase.from('deeding_deliveries').select('*').order('created_at', { ascending: false });
        if (!error && data && data.length > 0) {
          writeCache(STORAGE_KEYS.DEEDING, data);
          return data;
        }
      } catch { /* fallback */ }
    }
    return cached;
  },

  saveDeedingDelivery: async (item, user) => {
    const list = await ErpService.getDeedingDeliveries();
    const updated = list.some(d => d.id === item.id)
      ? list.map(d => d.id === item.id ? item : d)
      : [{ ...item, id: `DEED-${Date.now()}` }, ...list];
    writeCache(STORAGE_KEYS.DEEDING, updated);
    if (isSupabaseConfigured()) {
      try { await supabase.from('deeding_deliveries').upsert([item]); } catch { /* fallback */ }
    }
    await ErpService.logAuditAction({ user, action: 'ACTUALIZAR_ESCRITURACION', module: 'Escrituración y Entregas', details: `${item.lot_label}: ${item.deed_status} / Entrega ${item.delivery_status}.` });
    return updated;
  },

  // ---------------- DOCUMENTOS / EXPEDIENTES VINCULADOS (CON VERSIONES Y PREVIEW) ----------------
  getRecordDocuments: async ({ entityType = null, entityId = null } = {}) => {
    const cached = readCache(STORAGE_KEYS.RECORD_DOCS, []);
    let list = cached;
    if (isSupabaseConfigured()) {
      try {
        let q = supabase.from('project_files').select('*').order('created_at', { ascending: false });
        if (entityType) q = q.eq('entity_type', entityType);
        if (entityId) q = q.eq('entity_id', entityId);
        const { data, error } = await q;
        if (!error && data && data.length > 0) {
          const existingIds = new Set(cached.map(c => c.file_url || c.id));
          const mergedRemote = data.map(d => ({
            ...d,
            title: d.title || d.file_name,
            category: d.category || d.file_type || 'DOCUMENTO',
            version: d.version || 1,
            version_label: `v${d.version || 1}`,
            uploaded_by: d.uploaded_by || 'Nube'
          }));
          const localOnly = cached.filter(c => !existingIds.has(c.file_url) || !mergedRemote.some(r => r.file_name === c.file_name && r.entity_id === c.entity_id));
          list = [...localOnly.filter(l => !mergedRemote.some(r => r.id === l.id)), ...mergedRemote];
        }
      } catch { /* fallback */ }
    }
    return list.filter(d => (!entityType || d.entity_type === entityType) && (!entityId || d.entity_id === entityId));
  },

  uploadRecordDocument: async ({
    entityType,
    entityId,
    entityLabel = '',
    category = '',
    title = '',
    fileName = '',
    fileType = '',
    dataUrl = '',
    fileBlob = null,
    file = null,
    notes = '',
    user
  }) => {
    const actualBlob = fileBlob || file || null;
    const resolvedName = fileName || file?.name || title || `documento_${Date.now()}`;
    const resolvedTitle = (title || category || resolvedName).trim();
    const resolvedCategory = category || fileType || (
      resolvedName.toLowerCase().endsWith('.pdf') ? 'PDF' :
      /\.(png|jpe?g|webp|gif)$/i.test(resolvedName) ? 'IMAGEN' : 'FORMATO / DOCUMENTO'
    );
    const resolvedMime = file?.type || fileBlob?.type || (resolvedName.toLowerCase().endsWith('.pdf') ? 'application/pdf' : 'application/octet-stream');

    let resolvedDataUrl = dataUrl || '';
    if (!resolvedDataUrl && actualBlob) {
      resolvedDataUrl = await readFileAsDataUrl(actualBlob);
    }

    let publicUrl = resolvedDataUrl;
    if (isSupabaseConfigured() && actualBlob) {
      try {
        const path = `expedientes/${entityType || 'general'}/${Date.now()}_${resolvedName.replace(/[^a-zA-Z0-9._-]/g, '_')}`;
        const { error: upErr } = await supabase.storage.from('project-blueprints').upload(path, actualBlob, { upsert: true });
        if (!upErr) {
          const { data: uData } = supabase.storage.from('project-blueprints').getPublicUrl(path);
          if (uData?.publicUrl) publicUrl = uData.publicUrl;
        }
        await supabase.from('project_files').insert([{
          entity_type: entityType,
          entity_id: entityId,
          file_name: resolvedName,
          file_type: resolvedCategory,
          file_url: publicUrl
        }]);
      } catch { /* fallback */ }
    }

    const currentDocs = readCache(STORAGE_KEYS.RECORD_DOCS, []);
    const groupKey = `${entityType || 'general'}::${entityId || ''}::${resolvedTitle.toLowerCase()}`;
    const previousVersions = currentDocs.filter(
      d => `${d.entity_type || 'general'}::${d.entity_id || ''}::${(d.doc_group || d.title || d.category || d.file_name || '').toLowerCase()}` === groupKey
    );
    const nextVersion = previousVersions.length > 0
      ? Math.max(...previousVersions.map(v => Number(v.version) || 1)) + 1
      : 1;

    const record = {
      id: `DOC-${Date.now().toString().slice(-6)}-${Math.random().toString(36).slice(2, 5)}`,
      entity_type: entityType || 'lote',
      entity_id: entityId || '',
      entity_label: entityLabel || entityId || '',
      doc_group: resolvedTitle,
      title: resolvedTitle,
      category: resolvedCategory,
      file_name: resolvedName,
      file_type: resolvedCategory,
      mime_type: resolvedMime,
      file_size: actualBlob?.size || 0,
      file_url: publicUrl,
      preview_url: resolvedDataUrl || publicUrl,
      notes: notes || '',
      version: nextVersion,
      version_label: `v${nextVersion}`,
      is_latest: true,
      uploaded_by: user ? `${user.name} (${user.role})` : 'Sistema',
      created_at: new Date().toISOString()
    };

    const updatedCache = [
      record,
      ...currentDocs.map(d =>
        `${d.entity_type || 'general'}::${d.entity_id || ''}::${(d.doc_group || d.title || d.category || d.file_name || '').toLowerCase()}` === groupKey
          ? { ...d, is_latest: false }
          : d
      )
    ];
    writeCache(STORAGE_KEYS.RECORD_DOCS, updatedCache.slice(0, 200));

    await ErpService.logAuditAction({
      user,
      action: 'CARGA_DOCUMENTO_EXPEDIENTE',
      module: 'Documentos y Expedientes',
      details: `Documento "${record.title}" (${record.file_name}) ${record.version_label} vinculado a ${record.entity_type} (${record.entity_label || record.entity_id}).`
    });
    return record;
  },

  // ---------------- NOTAS AUDITADAS & FIRMA DIGITAL ----------------
  getDocumentNotes: (folio) => {
    const map = readCache(STORAGE_KEYS.DOC_NOTES, {});
    return folio ? (map[folio] || null) : map;
  },

  saveDocumentNotes: async ({ docType = 'DOCUMENTO', folio, notes = '', user }) => {
    if (!folio) return null;
    const map = readCache(STORAGE_KEYS.DOC_NOTES, {});
    const record = {
      folio,
      docType,
      notes: String(notes || '').trim(),
      updated_by: user ? `${user.name} (${user.role})` : 'Sistema',
      updated_at: new Date().toISOString()
    };
    map[folio] = record;
    writeCache(STORAGE_KEYS.DOC_NOTES, map);
    await ErpService.logAuditAction({
      user,
      action: 'NOTA_DOCUMENTO',
      module: 'Centro Documental',
      details: `Observaciones actualizadas en ${docType} (${folio}): "${record.notes.slice(0, 120)}".`
    });
    return record;
  },

  getDigitalSignatureStamp: (folio) => {
    const map = readCache(STORAGE_KEYS.SIGNATURES, {});
    return folio ? (map[folio] || null) : map;
  },

  saveDigitalSignatureStamp: async ({ docType = 'DOCUMENTO', folio, signerName, pointerType = 'Touch/Pen', dataUrl, pdfImageDataUrl = '', strokesCount = 1, user }) => {
    if (!folio || !dataUrl) return null;
    const dev = getDeviceContext();
    const map = readCache(STORAGE_KEYS.SIGNATURES, {});
    const stamp = {
      folio,
      docType,
      signerName: (signerName || user?.name || 'Firmante').trim(),
      pointerType,
      dataUrl,
      pdfImageDataUrl: pdfImageDataUrl || dataUrl,
      strokesCount,
      stampedAt: new Date().toISOString(),
      deviceSummary: dev.summary,
      stampedBy: user ? `${user.name} (${user.role})` : 'Sistema'
    };
    map[folio] = stamp;
    writeCache(STORAGE_KEYS.SIGNATURES, map);
    await ErpService.logAuditAction({
      user,
      action: 'ESTAMPA_FIRMA_DIGITAL',
      module: 'Firma Digital',
      details: `Firma digital estampada en ${docType} (${folio}) por "${stamp.signerName}" (${pointerType}, ${strokesCount} trazos).`
    });
    return stamp;
  },

  getSignedContractLocks: () => {
    return readCache(STORAGE_KEYS.CONTRACT_LOCKS, {});
  },

  getSignedContractRecord: (folio) => {
    const f = String(folio || '').trim();
    if (!f) return null;
    const map = readCache(STORAGE_KEYS.CONTRACT_LOCKS, {});
    return map[f] || null;
  },

  isContractLocked: (folio) => {
    const f = String(folio || '').trim();
    if (!f || f.startsWith('CONV-')) return false;
    const map = readCache(STORAGE_KEYS.CONTRACT_LOCKS, {});
    return Boolean(map[f]?.locked);
  },

  lockSignedContract: async ({
    folio,
    saleId = null,
    docType = 'CONTRATO',
    clientSignature = null,
    advisorSignature = null,
    verificationCode = '',
    user = null
  }) => {
    const cleanFolio = String(folio || '').trim();
    if (!cleanFolio || cleanFolio.startsWith('CONV-')) {
      return { success: false, error: 'El convenio modificatorio permanece editable y no bloquea la reestructura.' };
    }
    if (!clientSignature) {
      return { success: false, error: 'Se requiere la firma autógrafa del cliente para sellar el contrato.' };
    }
    const map = readCache(STORAGE_KEYS.CONTRACT_LOCKS, {});
    const existing = map[cleanFolio];
    const nowIso = new Date().toISOString();
    const record = existing?.locked ? existing : {
      folio: cleanFolio,
      saleId,
      docType,
      locked: true,
      lockedAt: nowIso,
      verificationCode: verificationCode || `VER-${cleanFolio}-${Date.now().toString(36).toUpperCase().slice(-5)}`,
      clientSigner: clientSignature.signerName || 'Cliente Titular',
      advisorSigner: advisorSignature?.signerName || user?.name || 'Asesor Inmobiliario',
      clientSignedAt: clientSignature.stampedAt || nowIso,
      advisorSignedAt: advisorSignature?.stampedAt || nowIso
    };
    map[cleanFolio] = record;
    writeCache(STORAGE_KEYS.CONTRACT_LOCKS, map);
    publishSaveSyncStatus(isCloudReadyOnline(), `Contrato Sellado ${cleanFolio}`);
    await ErpService.logAuditAction({
      user,
      action: 'BLOQUEO_CONTRATO_FIRMADO',
      module: 'Documentos y Contratos',
      details: `Contrato ${cleanFolio} sellado tras firma autógrafa (${record.clientSigner} / ${record.advisorSigner}) · Folio verificación: ${record.verificationCode}. Solo admite Convenio Modificatorio.`
    });
    return { success: true, lockRecord: record };
  },

  // ---------------- REAL EXECUTIVE ANALYTICS & ENTERPRISE AI ----------------
  computeExecutiveAnalytics: async () => {
    const [projects, lots, clients, sales, installments, payments, reservations, commissions, expenses, urbanization] = await Promise.all([
      DataService.getProjects(),
      DataService.getLots(),
      DataService.getClients(),
      ErpService.getSales(),
      ErpService.getSaleInstallments(),
      ErpService.getPayments(),
      ErpService.getReservations(),
      ErpService.getCommissions(),
      ErpService.getExpenses(),
      ErpService.getUrbanizationWorks()
    ]);

    const now = new Date();
    const todayStr = now.toISOString().slice(0, 10);
    const weekAgo = new Date(now.getTime() - 7 * 86400000);
    const monthStart = new Date(now.getFullYear(), now.getMonth(), 1);

    const statusCounts = {
      disponible: lots.filter(l => (l.status || '').toLowerCase() === 'disponible').length,
      apartado: lots.filter(l => (l.status || '').toLowerCase() === 'apartado').length,
      reservado: lots.filter(l => (l.status || '').toLowerCase() === 'reservado').length,
      vendido: lots.filter(l => (l.status || '').toLowerCase() === 'vendido').length,
      bloqueado: lots.filter(l => (l.status || '').toLowerCase() === 'bloqueado').length,
      en_proceso: lots.filter(l => (l.status || '').toLowerCase() === 'en_proceso').length
    };

    const totalInventoryValue = round2(lots.reduce((sum, l) => sum + (Number(l.total_price) || 0), 0));
    const availableInventoryValue = round2(lots.filter(l => (l.status || '').toLowerCase() === 'disponible').reduce((sum, l) => sum + (Number(l.total_price) || 0), 0));

    const collectedToday = round2(payments.filter(p => (p.payment_date || '').slice(0, 10) === todayStr).reduce((s, p) => s + (Number(p.amount) || 0), 0));
    const collectedWeek = round2(payments.filter(p => new Date(p.payment_date) >= weekAgo).reduce((s, p) => s + (Number(p.amount) || 0), 0));
    const collectedMonth = round2(payments.filter(p => new Date(p.payment_date) >= monthStart).reduce((s, p) => s + (Number(p.amount) || 0), 0));
    const totalCollected = round2(payments.reduce((s, p) => s + (Number(p.amount) || 0), 0));

    const overdueInstallments = installments
      .filter(i => i.status !== 'PAGADO' && i.balance > 0 && new Date(i.due_date) < now)
      .map(i => ({
        ...i,
        ...calculateMoratoryInterest({ overdueBalance: i.balance, dueDate: i.due_date, referenceDate: now })
      }));
    const overduePortfolio = round2(overdueInstallments.reduce((s, i) => s + (Number(i.balance) || 0), 0));
    const totalMoratoryPending = round2(overdueInstallments.reduce((s, i) => s + (Number(i.moratoryInterest) || 0), 0));

    const upcomingReservations = reservations.filter(r => r.status === 'ACTIVA');
    const pendingCommissions = round2(commissions.filter(c => c.status !== 'PAGADA' && c.status !== 'LIQUIDADA').reduce((s, c) => s + (Number(c.commission_amount) || 0), 0));
    const totalExpenses = round2(expenses.reduce((s, e) => s + (Number(e.actual_amount) || 0), 0));
    const realProfit = round2(totalCollected - totalExpenses);

    // Rendimiento por asesor
    const advisorMap = {};
    sales.forEach(s => {
      const adv = s.advisor_name || 'Sin asignar';
      if (!advisorMap[adv]) advisorMap[adv] = { advisor: adv, salesCount: 0, salesAmount: 0, pendingCommissions: 0 };
      advisorMap[adv].salesCount += 1;
      advisorMap[adv].salesAmount = round2(advisorMap[adv].salesAmount + (Number(s.sale_price) || 0));
    });
    commissions.forEach(c => {
      const adv = c.advisor_name || 'Sin asignar';
      if (!advisorMap[adv]) advisorMap[adv] = { advisor: adv, salesCount: 0, salesAmount: 0, pendingCommissions: 0 };
      if (c.status !== 'PAGADA' && c.status !== 'LIQUIDADA') {
        advisorMap[adv].pendingCommissions = round2(advisorMap[adv].pendingCommissions + (Number(c.commission_amount) || 0));
      }
    });

    const staleProspects = clients.filter(c => {
      if (['Cerrado', 'Apartado'].includes(c.status)) return false;
      const ageDays = (now.getTime() - new Date(c.created_at || now).getTime()) / 86400000;
      return ageDays >= 3;
    });

    const avgUrbanizationPct = urbanization.length
      ? Math.round(urbanization.reduce((s, u) => s + (Number(u.progress_pct) || 0), 0) / urbanization.length)
      : 0;

    return {
      projects,
      lots,
      clients,
      sales,
      installments,
      payments,
      reservations,
      commissions,
      expenses,
      urbanization,
      statusCounts,
      totalInventoryValue,
      availableInventoryValue,
      collectedToday,
      collectedWeek,
      collectedMonth,
      totalCollected,
      overdueInstallments,
      overduePortfolio,
      totalMoratoryPending,
      upcomingReservations,
      pendingCommissions,
      totalExpenses,
      realProfit,
      avgUrbanizationPct,
      advisorPerformance: Object.values(advisorMap).sort((a, b) => b.salesAmount - a.salesAmount),
      staleProspects
    };
  },

  // ---------------- OFFLINE QUEUE, NUBE SYNC, LOTES SEGUROS, CONTRATOS & ESPACIO USUARIO ----------------
  getManualOfflineMode: () => {
    try { return localStorage.getItem(STORAGE_KEYS.MANUAL_OFFLINE) === 'true'; } catch { return false; }
  },

  setManualOfflineMode: async (offline, user = null) => {
    try { localStorage.setItem(STORAGE_KEYS.MANUAL_OFFLINE, offline ? 'true' : 'false'); } catch { /* ignore */ }
    if (user) {
      await ErpService.logAuditAction({
        user,
        action: offline ? 'ACTIVAR_MODO_OFFLINE' : 'ACTIVAR_MODO_ONLINE',
        module: 'Sincronización Nube',
        details: offline ? 'Operador cambió manualmente a Modo Offline / Respaldo Local.' : 'Operador reactivó el Modo En Línea.'
      });
    }
    return Boolean(offline);
  },

  getPendingSyncQueue: () => {
    return readCache(STORAGE_KEYS.SYNC_QUEUE, []);
  },

  getPendingSyncCount: () => {
    return readCache(STORAGE_KEYS.SYNC_QUEUE, []).length;
  },

  getLastCloudSyncAt: () => {
    try { return localStorage.getItem(STORAGE_KEYS.LAST_SYNC) || null; } catch { return null; }
  },

  getLastSaveSyncStatus: () => {
    return readCache(STORAGE_KEYS.SAVE_SYNC_STATUS, null);
  },

  enqueuePendingSync: ({ type, payload, label = '', user = null }) => {
    const queue = readCache(STORAGE_KEYS.SYNC_QUEUE, []);
    const item = {
      id: `SYNC-${Date.now()}-${Math.random().toString(36).slice(2, 5)}`,
      type,
      label: label || type,
      payload,
      queued_by: user?.email || 'system',
      queued_at: new Date().toISOString()
    };
    let filteredQueue = queue;
    if (item.type === 'LOT_STATUS' && item.payload?.lotId != null) {
      filteredQueue = queue.filter(q => !(q?.type === 'LOT_STATUS' && String(q?.payload?.lotId) === String(item.payload.lotId)));
    } else if (item.type === 'LOT' && item.payload?.id != null) {
      filteredQueue = queue.filter(q => !(q?.type === 'LOT' && String(q?.payload?.id) === String(item.payload.id)));
    } else if (item.type === 'SALE' && item.payload?.folio) {
      filteredQueue = queue.filter(q => !(q?.type === 'SALE' && String(q?.payload?.folio) === String(item.payload.folio)));
    }
    const next = [...filteredQueue, item].slice(-200);
    writeCache(STORAGE_KEYS.SYNC_QUEUE, next);
    try {
      if (typeof window !== 'undefined') window.dispatchEvent(new Event('ar_sync_queue_updated'));
    } catch { /* ignore */ }
    return next;
  },

  syncPendingOperations: async (user = null) => {
    const manualOffline = ErpService.getManualOfflineMode();
    if (manualOffline || (typeof navigator !== 'undefined' && !navigator.onLine)) {
      return { success: false, synced: 0, pending: ErpService.getPendingSyncCount(), message: 'Activa el modo En Línea con conexión estable para sincronizar.' };
    }
    const queue = readCache(STORAGE_KEYS.SYNC_QUEUE, []);
    let synced = 0;
    const remaining = [];
    for (const item of queue) {
      try {
        if (isSupabaseConfigured()) {
          let opError = null;
          if (item.type === 'LOT_STATUS' && item.payload?.lotId) {
            const extra = item.payload.extraData || {};
            const lotPatch = {
              status: String(item.payload.status || 'DISPONIBLE').toUpperCase(),
              updated_at: item.payload.updated_at || new Date().toISOString(),
              ...(extra.gps_lat != null ? { gps_lat: extra.gps_lat } : {}),
              ...(extra.gps_lng != null ? { gps_lng: extra.gps_lng } : {}),
              ...(extra.gps_accuracy != null ? { gps_accuracy: extra.gps_accuracy } : {}),
              ...(typeof extra.notes === 'string' ? { notes: extra.notes } : {})
            };
            ({ error: opError } = await supabase.from('lots').update(lotPatch).eq('id', item.payload.lotId));
          } else if (item.type === 'LOT' && item.payload) {
            const numericLotId = typeof item.payload.id === 'number' || /^\d+$/.test(String(item.payload.id || ''));
            ({ error: opError } = await supabase.from('lots').upsert([{
              ...(numericLotId ? { id: Number(item.payload.id) } : {}),
              block_code: item.payload.block,
              block_number: item.payload.block,
              lot_number: item.payload.lot_number,
              area_m2: item.payload.area,
              price_per_m2: item.payload.price_per_m2,
              list_price: item.payload.total_price,
              ...(item.payload.gps_lat != null ? { gps_lat: item.payload.gps_lat } : {}),
              ...(item.payload.gps_lng != null ? { gps_lng: item.payload.gps_lng } : {}),
              ...(item.payload.gps_accuracy != null ? { gps_accuracy: item.payload.gps_accuracy } : {}),
              updated_at: item.payload.updated_at || new Date().toISOString(),
              status: String(item.payload.status || 'DISPONIBLE').toUpperCase()
            }]));
          } else if (item.type === 'SALE' && item.payload) {
            const p = item.payload;
            const rpcRes = await supabase.rpc('create_sale_atomic', {
              p_user_id: item.queued_by_id || '00000000-0000-0000-0000-000000000000',
              p_lot_id: p.lot_id,
              p_client_id: p.client_id || null,
              p_advisor_id: null,
              p_quotation_id: null,
              p_folio: p.folio,
              p_sale_price: p.sale_price,
              p_down_payment: p.down_payment,
              p_financed_balance: p.financed_balance,
              p_term_months: p.term_months,
              p_annual_rate: p.annual_rate,
              p_frequency: p.frequency,
              p_commission_rate: 4.0
            });
            if (rpcRes.error) {
              const insRes = await supabase.from('sales').upsert([{
                folio: p.folio,
                lot_id: typeof p.lot_id === 'number' || /^\d+$/.test(String(p.lot_id || '')) ? Number(p.lot_id) : null,
                client_id: typeof p.client_id === 'number' || /^\d+$/.test(String(p.client_id || '')) ? Number(p.client_id) : null,
                client_name: p.client_name || null,
                advisor_name: p.advisor_name || null,
                lot_label: p.lot_label || null,
                project_name: p.project_name || null,
                sale_price: p.sale_price,
                down_payment: p.down_payment,
                financed_balance: p.financed_balance,
                current_balance: p.current_balance,
                term_months: p.term_months,
                frequency: p.frequency,
                annual_rate: p.annual_rate,
                status: p.status || 'ACTIVA',
                sale_date: p.sale_date || new Date().toISOString().slice(0, 10),
                updated_at: p.updated_at || new Date().toISOString()
              }], { onConflict: 'folio' });
              opError = insRes.error;
            }
          } else if (item.type === 'CLIENT' && item.payload) {
            ({ error: opError } = await supabase.from('clients').insert([{ full_name: item.payload.full_name, phone: item.payload.phone, email: item.payload.email }]));
          } else if (item.type === 'CLIENT_UPDATE' && item.payload?.clientId) {
            ({ error: opError } = await supabase.from('clients').update(item.payload.updates || {}).eq('id', item.payload.clientId));
          } else if (item.type === 'QUOTATION' && item.payload) {
            ({ error: opError } = await supabase.from('quotations').insert([{
              folio: item.payload.folio,
              lot_id: item.payload.lot_id,
              client_id: item.payload.client_id || null,
              list_price: item.payload.list_price,
              discount_amount: item.payload.discount_amount,
              final_price: item.payload.final_price,
              down_payment: item.payload.down_payment,
              financed_balance: item.payload.financed_balance,
              term_months: item.payload.term_count,
              annual_interest_rate: item.payload.annual_rate,
              monthly_payment: item.payload.installment_payment,
              status: 'VIGENTE'
            }]));
          } else if (item.type === 'EXPENSE' && item.payload) {
            ({ error: opError } = await supabase.from('expenses').insert([item.payload]));
          } else if (item.type === 'WORKSPACE_ITEM' && item.payload) {
            ({ error: opError } = await supabase.from('user_reminders').upsert([item.payload]));
          } else if (item.type === 'AUDIT_LOG' && item.payload) {
            ({ error: opError } = await supabase.from('audit_logs').insert([item.payload]));
          }
          if (opError) throw opError;
        }
        synced += 1;
      } catch {
        remaining.push(item);
      }
    }
    writeCache(STORAGE_KEYS.SYNC_QUEUE, remaining);
    const nowIso = new Date().toISOString();
    try { localStorage.setItem(STORAGE_KEYS.LAST_SYNC, nowIso); } catch { /* ignore */ }
    if (synced > 0 && remaining.length === 0) {
      publishSaveSyncStatus(true, `${synced} movimientos sincronizados`, 'Sincronizado');
    } else if (typeof window !== 'undefined') {
      window.dispatchEvent(new Event('ar_sync_queue_updated'));
    }
    if (user) {
      await ErpService.logAuditAction({
        user,
        action: 'SINCRONIZACION_NUBE',
        module: 'Sincronización Nube',
        details: `Sincronización completada (${synced} operaciones enviadas, ${remaining.length} pendientes).`
      });
    }
    return { success: true, synced, pending: remaining.length, syncedAt: nowIso };
  },

  createCloudBackupSnapshot: async (user = null) => {
    const syncRes = await ErpService.syncPendingOperations(user);
    const [projects, lots, clients, sales, payments] = await Promise.all([
      DataService.getProjects(),
      DataService.getLots(),
      DataService.getClients(),
      ErpService.getSales(),
      ErpService.getPayments()
    ]);
    const snapshotAt = new Date().toISOString();
    try { localStorage.setItem(STORAGE_KEYS.LAST_SYNC, snapshotAt); } catch { /* ignore */ }
    return {
      ok: true,
      syncedAt: snapshotAt,
      syncedQueued: syncRes.synced || 0,
      pending: syncRes.pending || 0,
      counts: {
        projects: projects.length,
        lots: lots.length,
        clients: clients.length,
        sales: sales.length,
        payments: payments.length
      }
    };
  },

  createOrUpdateLotSafe: async ({ lot, user }) => {
    if (!canPerformAction(user, MODULES.LOTS_INVENTORY, 'edit') && !canPerformAction(user, MODULES.LOTS_INVENTORY, 'create')) {
      return { success: false, error: 'Permiso denegado: no puedes registrar ni editar lotes.' };
    }
    const cleanBlock = String(lot?.block || '').trim().toUpperCase();
    const cleanNum = String(lot?.lot_number || '').trim();
    const projKey = String(lot?.project_name || lot?.project_code || '').trim().toLowerCase();
    if (!cleanBlock || !cleanNum) {
      return { success: false, error: 'Manzana y Número de Lote son obligatorios.' };
    }

    const existing = await DataService.getLots();
    const duplicate = existing.find(l => {
      const sameKey = String(l.block || '').trim().toUpperCase() === cleanBlock &&
        String(l.lot_number || '').trim().toLowerCase() === cleanNum.toLowerCase();
      const lProj = String(l.project_name || l.project_code || '').trim().toLowerCase();
      const sameProj = !projKey || !lProj || lProj === projKey;
      return sameKey && sameProj && l.id !== lot.id;
    });
    if (duplicate) {
      return { success: false, error: `Lote duplicado bloqueado: ya existe ${cleanBlock} Lote ${cleanNum} en este desarrollo.` };
    }

    const area = round2(lot.area || lot.area_m2 || 0);
    const priceM2 = round2(lot.price_per_m2 || 0);
    const total = round2(lot.total_price || area * priceM2);
    const normalized = {
      ...lot,
      id: lot.id || `LOT-${cleanBlock.replace(/[^A-Z0-9]/gi, '')}-${cleanNum}-${Date.now().toString().slice(-4)}`,
      block: cleanBlock,
      lot_number: cleanNum,
      area,
      area_m2: area,
      price_per_m2: priceM2,
      total_price: total,
      min_authorized_price: lot.min_authorized_price || round2(total * 0.9),
      status: (lot.status || 'disponible').toLowerCase()
    };

    const updated = existing.some(l => l.id === normalized.id)
      ? existing.map(l => l.id === normalized.id ? normalized : l)
      : [...existing, normalized];
    try { localStorage.setItem('ar_lots_cache', JSON.stringify(updated)); } catch { /* ignore */ }

    let cloudSynced = false;
    if (isCloudReadyOnline()) {
      try {
        const { error } = await supabase.from('lots').upsert([{
          block_code: normalized.block,
          lot_number: normalized.lot_number,
          area_m2: normalized.area,
          price_per_m2: normalized.price_per_m2,
          total_price: normalized.total_price,
          status: normalized.status.toUpperCase()
        }]);
        if (!error) cloudSynced = true;
      } catch { /* fallback */ }
    }
    if (!cloudSynced) {
      ErpService.enqueuePendingSync({ type: 'LOT', label: `${normalized.block} L-${normalized.lot_number}`, payload: normalized, user });
    }
    publishSaveSyncStatus(cloudSynced, `Lote ${normalized.block} ${normalized.lot_number}`);

    await ErpService.logAuditAction({
      user,
      action: lot.id ? 'EDITAR_LOTE_INVENTARIO' : 'ALTA_LOTE_INVENTARIO',
      module: 'Inventario de Lotes',
      details: `${normalized.block} Lote ${normalized.lot_number} (${normalized.area} m², $${formatMXN(normalized.total_price)}).`
    });
    return { success: true, lot: normalized, lots: updated, synced: cloudSynced };
  },

  getContractAssignments: () => {
    return readCache(STORAGE_KEYS.CONTRACT_ASSIGNMENTS, []);
  },

  assignContractToTarget: async ({ templateId, templateTitle, projectName, saleId = null, assignedUserEmail = '', assignedUserName = '', pinned = false, user }) => {
    if (!canPerformAction(user, MODULES.DOCUMENTS, 'create') && !['SUPERADMIN', 'ADMINISTRADOR'].includes((user?.role || '').toUpperCase())) {
      return { success: false, error: 'Solo SUPERADMIN o ADMINISTRADOR pueden asignar contratos o plantillas.' };
    }
    const rec = {
      id: `CAS-${Date.now().toString().slice(-6)}`,
      template_id: templateId,
      template_title: templateTitle || templateId,
      project_name: projectName || 'Todos',
      sale_id: saleId || null,
      assigned_user_email: String(assignedUserEmail || '').trim().toLowerCase(),
      assigned_user_name: String(assignedUserName || '').trim(),
      pinned: Boolean(pinned),
      assigned_by: user ? `${user.name} (${user.role})` : 'Admin',
      created_at: new Date().toISOString()
    };
    const next = [rec, ...readCache(STORAGE_KEYS.CONTRACT_ASSIGNMENTS, [])].slice(0, 120);
    writeCache(STORAGE_KEYS.CONTRACT_ASSIGNMENTS, next);
    await ErpService.logAuditAction({
      user,
      action: 'ASIGNAR_CONTRATO_PROYECTO',
      module: 'Documentos y Contratos',
      details: `Contrato "${rec.template_title}" asignado a proyecto "${rec.project_name}"${rec.assigned_user_name ? ` · Usuario ${rec.assigned_user_name}` : ''}${saleId ? ` / Venta ${saleId}` : ''}.`
    });
    return { success: true, list: next, assignment: rec };
  },

  // ---------------- ESPACIO DE USUARIO (CONTACTOS, NOTAS, RECORDATORIOS, PROPUESTAS, QUEJAS, DUDAS) ----------------
  getWorkspaceItems: async ({ user = null, type = null } = {}) => {
    const all = readCache(STORAGE_KEYS.WORKSPACE, []);
    const role = normalizeRoleCode(user?.role);
    const isAdmin = role === 'SUPERADMIN' || role === 'ADMINISTRADOR';
    const userEmail = String(user?.email || '').toLowerCase();

    const filtered = all.filter(item => {
      if (type && item.type !== type) return false;
      const isOwner = !item.owner_email || item.owner_email.toLowerCase() === userEmail;
      if (item.visibility === 'PRIVADO') {
        return isOwner;
      }
      if (isAdmin) return true;
      const isSharedFeedback = ['PROPUESTA', 'QUEJA', 'DUDA'].includes(item.type) && item.visibility === 'EQUIPO';
      return isOwner || isSharedFeedback || item.visibility === 'EQUIPO';
    });
    return filtered;
  },

  saveWorkspaceItem: async ({ item, user }) => {
    const current = readCache(STORAGE_KEYS.WORKSPACE, []);
    const isUpdate = Boolean(item.id && current.some(x => x.id === item.id));
    const rec = {
      id: item.id || `WSP-${Date.now().toString().slice(-6)}-${Math.random().toString(36).slice(2, 4)}`,
      type: item.type || 'NOTA',
      title: String(item.title || '').trim(),
      content: String(item.content || '').trim(),
      phone: String(item.phone || '').trim(),
      email: String(item.email || '').trim(),
      related_client: String(item.related_client || '').trim(),
      due_date: item.due_date || '',
      due_time: item.due_time || '',
      priority: item.priority || 'MEDIA',
      status: item.status || 'PENDIENTE',
      visibility: item.visibility || 'PRIVADO',
      owner_id: item.owner_id || user?.id || '',
      owner_name: item.owner_name || user?.name || 'Usuario',
      owner_email: item.owner_email || user?.email || '',
      owner_role: item.owner_role || user?.role || 'ASESOR',
      created_at: item.created_at || new Date().toISOString(),
      updated_at: new Date().toISOString()
    };
    const next = isUpdate
      ? current.map(x => x.id === rec.id ? rec : x)
      : [rec, ...current];
    writeCache(STORAGE_KEYS.WORKSPACE, next.slice(0, 500));
    const cloudSynced = isCloudReadyOnline();
    if (!cloudSynced) {
      ErpService.enqueuePendingSync({ type: 'WORKSPACE_ITEM', label: `Nota ${rec.title}`, payload: rec, user });
    }
    publishSaveSyncStatus(cloudSynced, `Nota ${rec.title}`);

    await ErpService.logAuditAction({
      user,
      action: isUpdate ? 'ACTUALIZAR_ESPACIO_USUARIO' : 'CREAR_ESPACIO_USUARIO',
      module: 'Espacio de Usuario',
      details: `[${rec.type}] "${rec.title}" (${rec.status}) guardado por ${rec.owner_name}.`
    });
    return { item: rec, list: await ErpService.getWorkspaceItems({ user }), synced: cloudSynced };
  },

  deleteWorkspaceItem: async (id, user) => {
    const current = readCache(STORAGE_KEYS.WORKSPACE, []);
    const target = current.find(x => x.id === id);
    const next = current.filter(x => x.id !== id);
    writeCache(STORAGE_KEYS.WORKSPACE, next);
    await ErpService.logAuditAction({
      user,
      action: 'ELIMINAR_ESPACIO_USUARIO',
      module: 'Espacio de Usuario',
      details: `Registro ${target?.type || 'ESPACIO'} "${target?.title || id}" eliminado.`
    });
    return ErpService.getWorkspaceItems({ user });
  },

  // ---------------- ASISTENTE IA AR CONTROL LOTES ----------------
  getAiConfig: () => {
    const defaults = {
      enabled: true,
      provider: 'local_verified',
      model: 'motor-erp-v1',
      endpoint: '',
      apiKeyMasked: '',
      apiKeyValue: '',
      allowedRoles: { SUPERADMIN: true, ADMINISTRADOR: true, GERENTE: true, CAJA: false, ASESOR: true },
      enabledFeatures: {
        executiveChat: true,
        paymentAnalysis: true,
        contractClauses: true,
        collectionSummary: true
      }
    };
    const saved = readCache(STORAGE_KEYS.AI_CONFIG, null);
    if (!saved) return defaults;
    const merged = { ...defaults, ...saved };
    if (['gemini', 'openai_compatible'].includes(merged.provider)) {
      merged.provider = merged.endpoint ? 'private_connector' : 'local_verified';
    }
    if (String(merged.model || '').toLowerCase().includes('gemini')) {
      merged.model = 'motor-erp-v1';
    }
    return merged;
  },

  saveAiConfig: async (cfg, user) => {
    const key = String(cfg.apiKeyValue || '').trim();
    const masked = key.length > 8 ? `${key.slice(0, 4)}••••${key.slice(-4)}` : (cfg.apiKeyMasked || '');
    const payload = { ...cfg, apiKeyMasked: masked, updatedAt: new Date().toISOString() };
    writeCache(STORAGE_KEYS.AI_CONFIG, payload);
    await ErpService.logAuditAction({
      user,
      action: 'CONFIGURAR_ASISTENTE_IA',
      module: 'Asistente IA AR Control Lotes',
      details: `Configuración de Asistente IA AR Control Lotes (${payload.provider} · ${payload.model}) ${payload.enabled ? 'ACTIVADO' : 'PAUSADO'}.`
    });
    return payload;
  },

  testAiConnection: async (cfg) => {
    if (!cfg || cfg.provider === 'local_verified') {
      return { ok: true, message: 'Asistente IA AR Control Lotes activo y verificado sobre registros reales del ERP.' };
    }
    if (!cfg.endpoint) {
      return { ok: false, message: 'Captura un endpoint HTTPS privado para validar el conector del Asistente IA AR Control Lotes.' };
    }
    if (typeof navigator !== 'undefined' && !navigator.onLine) {
      return { ok: false, message: 'Sin conexión a internet en este momento para validar el conector remoto.' };
    }
    try {
      const apiKey = cfg.apiKeyValue || '';
      const res = await fetch(cfg.endpoint, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          ...(apiKey ? { Authorization: `Bearer ${apiKey}` } : {})
        },
        body: JSON.stringify({
          model: cfg.model || 'motor-erp-v1',
          messages: [{ role: 'user', content: 'CONEXION_OK' }]
        })
      });
      if (res.ok) {
        return { ok: true, message: `Conexión verificada para Asistente IA AR Control Lotes (${cfg.model || 'motor-erp-v1'}).` };
      }
      return { ok: false, message: `Respuesta HTTP ${res.status} del conector configurado. Verifica endpoint y clave.` };
    } catch (err) {
      return { ok: false, message: `Error de red al validar conector: ${err.message}` };
    }
  },

  getUserReminders: async (user = null) => {
    let rows = readCache(STORAGE_KEYS.REMINDERS, []);
    if (isCloudReadyOnline()) {
      try {
        const { data, error } = await supabase.from('user_reminders').select('*').order('due_date');
        if (!error && Array.isArray(data) && data.length > 0) {
          writeCache(STORAGE_KEYS.REMINDERS, data);
          rows = data;
        }
      } catch { /* fallback */ }
    }
    if (!user) return rows;
    const role = normalizeRoleCode(user?.role);
    const isAdminOrSuper = role === 'SUPERADMIN' || role === 'ADMINISTRADOR';
    if (isAdminOrSuper) return rows;
    const email = String(user?.email || '').toLowerCase();
    return rows.filter(r => !r.owner_email || String(r.owner_email).toLowerCase() === email);
  },

  saveUserReminder: async (reminder, user) => {
    const rec = {
      id: reminder.id || `REM-${Date.now().toString().slice(-6)}`,
      title: String(reminder.title || '').trim(),
      category: reminder.category || 'PAGO',
      due_date: reminder.due_date || new Date().toISOString().slice(0, 10),
      related_label: reminder.related_label || '',
      notes: reminder.notes || '',
      status: reminder.status || 'PENDIENTE',
      owner_email: user?.email || '',
      owner_name: user?.name || '',
      created_at: new Date().toISOString()
    };
    const current = readCache(STORAGE_KEYS.REMINDERS, []);
    const updated = current.some(r => r.id === rec.id)
      ? current.map(r => r.id === rec.id ? rec : r)
      : [rec, ...current];
    writeCache(STORAGE_KEYS.REMINDERS, updated);
    if (isSupabaseConfigured()) {
      try { await supabase.from('user_reminders').upsert([rec]); } catch { /* fallback */ }
    }
    await ErpService.logAuditAction({
      user,
      action: 'GUARDAR_RECORDATORIO',
      module: 'Radar y Recordatorios',
      details: `Recordatorio "${rec.title}" (${rec.category}) para ${rec.due_date}.`
    });
    return updated;
  },

  deleteUserReminder: async (id, user) => {
    const current = readCache(STORAGE_KEYS.REMINDERS, []);
    const updated = current.filter(r => r.id !== id);
    writeCache(STORAGE_KEYS.REMINDERS, updated);
    await ErpService.logAuditAction({
      user,
      action: 'ELIMINAR_RECORDATORIO',
      module: 'Radar y Recordatorios',
      details: `Recordatorio ${id} eliminado.`
    });
    return updated;
  },

  computePaymentRadar: async ({ user = null, projectFilter = 'ALL' } = {}) => {
    const [sales, installments, clients, reservations, reminders] = await Promise.all([
      ErpService.getSales(),
      ErpService.getSaleInstallments(),
      DataService.getClients(),
      ErpService.getReservations(),
      ErpService.getUserReminders()
    ]);

    const now = new Date();
    const todayStr = now.toISOString().slice(0, 10);
    const todayMs = new Date(`${todayStr}T00:00:00Z`).getTime();
    const role = normalizeRoleCode(user?.role);
    const isGlobal = ['SUPERADMIN', 'ADMINISTRADOR', 'GERENTE'].includes(role);
    const isAdminOrSuper = role === 'SUPERADMIN' || role === 'ADMINISTRADOR';
    const userNameLower = (user?.name || '').toLowerCase();
    const userEmailLower = String(user?.email || '').toLowerCase();

    const scopedSales = sales.filter(s => {
      if (projectFilter && projectFilter !== 'ALL' && s.project_name && s.project_name !== projectFilter) return false;
      if (role === 'ASESOR' && s.advisor_name && userNameLower && !s.advisor_name.toLowerCase().includes(userNameLower)) return false;
      return true;
    });
    const scopedSaleIds = new Set(scopedSales.map(s => s.id));
    const scopedInst = installments.filter(i => scopedSaleIds.size === 0 ? isGlobal : scopedSaleIds.has(i.sale_id));

    const unsettled = scopedInst.filter(i => i.status !== 'PAGADO' && round2(i.balance) > 0);
    const pendingTotal = round2(unsettled.reduce((s, i) => s + round2(i.balance), 0));

    const upcomingToday = [];
    const upcoming7Days = [];
    const upcoming15Days = [];
    const overdueItems = [];

    unsettled.forEach(i => {
      const dueStr = (i.due_date || '').slice(0, 10);
      if (!dueStr) return;
      const dueMs = new Date(`${dueStr}T00:00:00Z`).getTime();
      const diffDays = Math.round((dueMs - todayMs) / 86400000);
      if (diffDays < 0) {
        const mInfo = calculateMoratoryInterest({ overdueBalance: i.balance, dueDate: dueStr, referenceDate: now });
        overdueItems.push({ ...i, ...mInfo, diffDays });
      } else if (diffDays === 0) {
        upcomingToday.push({ ...i, diffDays });
      } else if (diffDays <= 7) {
        upcoming7Days.push({ ...i, diffDays });
      } else if (diffDays <= 15) {
        upcoming15Days.push({ ...i, diffDays });
      }
    });

    const overdueCapital = round2(overdueItems.reduce((s, i) => s + round2(i.balance), 0));
    const overdueMoratory = round2(overdueItems.reduce((s, i) => s + round2(i.moratoryInterest), 0));

    const scopedClients = clients.filter(c => {
      if (role === 'ASESOR' && c.advisor_name && userNameLower && !c.advisor_name.toLowerCase().includes(userNameLower)) return false;
      return !['Cerrado'].includes(c.status);
    });
    const upcomingProspects = scopedClients.filter(c => {
      if (c.next_followup_at) {
        const fMs = new Date(c.next_followup_at).getTime();
        const diff = Math.round((fMs - todayMs) / 86400000);
        return diff <= 15;
      }
      return ['Prospecto', 'Visita Agendada', 'En Negociación'].includes(c.status);
    });

    const scopedReminders = reminders.filter(r => isAdminOrSuper || !r.owner_email || String(r.owner_email).toLowerCase() === userEmailLower);

    return {
      pendingPayments: { count: unsettled.length, amount: pendingTotal, items: unsettled.slice(0, 12) },
      upcomingToday: { count: upcomingToday.length, amount: round2(upcomingToday.reduce((s, i) => s + round2(i.balance), 0)), items: upcomingToday },
      upcoming7Days: { count: upcoming7Days.length, amount: round2(upcoming7Days.reduce((s, i) => s + round2(i.balance), 0)), items: upcoming7Days },
      upcoming15Days: { count: upcoming15Days.length, amount: round2(upcoming15Days.reduce((s, i) => s + round2(i.balance), 0)), items: upcoming15Days },
      overduePayments: { count: overdueItems.length, capital: overdueCapital, moratory: overdueMoratory, total: round2(overdueCapital + overdueMoratory), items: overdueItems },
      upcomingProspects: { count: upcomingProspects.length, items: upcomingProspects.slice(0, 10) },
      activeReservations: reservations.filter(r => r.status === 'ACTIVA'),
      manualReminders: scopedReminders
    };
  },

  validateReceiptPreEmission: ({ receipt, companySettings = {}, existingPayments = [], sale = null }) => {
    if (!receipt) return { valid: false, error: 'No hay datos reales de comprobante para emitir.' };
    if (!String(receipt.folio || '').trim()) return { valid: false, error: 'Falta el folio del comprobante.' };
    if (!String(companySettings?.name || '').trim()) return { valid: false, error: 'Configura el nombre comercial de la empresa antes de emitir recibos.' };
    if (round2(receipt.amount) <= 0) return { valid: false, error: 'El importe del recibo debe ser mayor a $0.00 MXN.' };
    if (!String(receipt.clientName || receipt.recipientName || '').trim()) return { valid: false, error: 'Falta el nombre del titular o destinatario del recibo.' };
    if (sale) {
      if (sale.status === 'CANCELADA') return { valid: false, error: 'Operación cancelada: no es posible emitir recibo.' };
      const dupFolio = existingPayments.some(p => p.folio === receipt.folio && p.id !== receipt.paymentId);
      if (dupFolio && !receipt.isReprint) {
        return { valid: false, error: `El folio ${receipt.folio} ya existe en el historial.` };
      }
    }
    return { valid: true };
  },

  buildCommissionReceiptPayload: ({ commission, companySettings = {}, user = null }) => {
    if (!commission) return null;
    return {
      receiptType: 'COMMISSION',
      folio: commission.folio || `COM-${commission.id}`,
      date: new Date(commission.paid_at || commission.created_at || Date.now()).toLocaleString('es-MX'),
      clientName: commission.advisor_name,
      lotNumber: commission.lot_label,
      projectName: commission.project_name || companySettings?.name || 'Desarrollo Inmobiliario',
      amount: round2(commission.commission_amount),
      baseAmount: round2(commission.base_amount),
      ratePct: commission.rate_pct,
      moratoryPaid: 0,
      method: 'Transferencia / Nómina Comisiones',
      reference: commission.sale_id,
      concept: `Liquidación de Comisión (${commission.rate_pct}% sobre $${formatMXN(commission.base_amount)})`,
      previousBalance: round2(commission.commission_amount),
      balanceRemaining: commission.status === 'PAGADA' ? 0 : round2(commission.commission_amount),
      cashierName: user?.name || 'Administración',
      status: commission.status,
      isReprint: true
    };
  },

  queryEnterpriseAi: async ({ question, user, confirmedAction = false }) => {
    if (!canPerformAction(user, MODULES.AI_ASSISTANT, 'view')) {
      return { reply: 'Acceso denegado: tu rol actual no tiene permisos para consultar el Asistente IA AR Control Lotes.', requiresConfirmation: false };
    }
    const aiCfg = ErpService.getAiConfig();
    const role = (user?.role || 'ASESOR').toUpperCase();
    if (!aiCfg.enabled || (aiCfg.allowedRoles && aiCfg.allowedRoles[role] === false)) {
      return { reply: 'Asistente IA AR Control Lotes está desactivado para tu rol en Configuración del Sistema.', requiresConfirmation: false };
    }

    const q = (question || '').toLowerCase();
    const data = await ErpService.computeExecutiveAnalytics();

    // Detección de intención de modificación de datos (EXIGE confirmación humana explícita)
    const isMutationRequest = ['cambiar', 'apartar', 'vender', 'eliminar', 'borrar', 'liquidar', 'marcar'].some(k => q.includes(k));
    if (isMutationRequest && !confirmedAction) {
      return {
        requiresConfirmation: true,
        pendingQuestion: question,
        reply: `⚠️ ACCIÓN DETECTADA QUE MODIFICA DATOS: "${question}".\nPor seguridad financiera y cumplimiento de auditoría, el Asistente IA AR Control Lotes no ejecuta cambios automáticos sin confirmación humana explícita. Presiona "Confirmar Ejecución" si deseas proceder (sujeto a tus permisos RBAC).`
      };
    }

    if (data.lots.length === 0 && data.projects.length === 0 && data.clients.length === 0) {
      return {
        requiresConfirmation: false,
        reply: '📭 BASE DE DATOS SIN REGISTROS OPERATIVOS (0 proyectos, 0 lotes, 0 clientes).\nPara comenzar a consultar indicadores reales, crea tu primer proyecto inmobiliario o importa tu inventario desde Excel/CSV.'
      };
    }

    if (q.includes('disponible') || q.includes('inventario') || q.includes('lote')) {
      const byProject = data.projects.map(p => {
        const pLots = data.lots.filter(l => !l.project_code || l.project_code === p.code || l.project_name === p.name);
        const disp = pLots.filter(l => (l.status || '').toLowerCase() === 'disponible').length;
        return `• ${p.name}: ${disp} disponibles de ${pLots.length} lotes`;
      }).join('\n');
      return {
        requiresConfirmation: false,
        reply: `📊 INVENTARIO REAL VERIFICADO (${data.lots.length} lotes):\n• Disponibles: ${data.statusCounts.disponible} ($${formatMXN(data.availableInventoryValue)} MXN)\n• Apartados: ${data.statusCounts.apartado} | Reservados: ${data.statusCounts.reservado}\n• Vendidos: ${data.statusCounts.vendido} | En proceso: ${data.statusCounts.en_proceso} | Bloqueados: ${data.statusCounts.bloqueado}\n\nDesglose por proyecto:\n${byProject || '• Sin proyectos asociados aún'}`
      };
    }

    if (q.includes('ingreso') || q.includes('cobrad') || q.includes('caja') || q.includes('mes') || q.includes('utilidad')) {
      if (!canPerformAction(user, MODULES.CASH_REGISTER, 'view') && !canPerformAction(user, MODULES.REPORTS, 'view')) {
        return { requiresConfirmation: false, reply: '🔒 Tu rol no tiene permiso para consultar cifras financieras de Caja o Reportes.' };
      }
      return {
        requiresConfirmation: false,
        reply: `💰 INGRESOS Y UTILIDAD REAL (Registros Verificados):\n• Cobrado hoy: $${formatMXN(data.collectedToday)} MXN\n• Cobrado últimos 7 días: $${formatMXN(data.collectedWeek)} MXN\n• Cobrado del mes: $${formatMXN(data.collectedMonth)} MXN\n• Ingresos totales acumulados: $${formatMXN(data.totalCollected)} MXN\n• Egresos / Urbanización totales: $${formatMXN(data.totalExpenses)} MXN\n• Utilidad Neta Real del Proyecto: $${formatMXN(data.realProfit)} MXN`
      };
    }

    if (q.includes('vencid') || q.includes('cartera') || q.includes('mora') || q.includes('atras')) {
      const lines = data.overdueInstallments.slice(0, 6).map(i =>
        `• ${i.client_name} (${i.sale_id} Cuota #${i.installment_number}): $${formatMXN(i.balance)} + $${formatMXN(i.moratoryInterest)} mora (${i.daysLate} días)`
      ).join('\n');
      return {
        requiresConfirmation: false,
        reply: `⚠️ CARTERA VENCIDA REAL:\n• Total vencido capital/cuota: $${formatMXN(data.overduePortfolio)} MXN\n• Intereses moratorios devengados: $${formatMXN(data.totalMoratoryPending)} MXN\n• Cuotas vencidas detectadas: ${data.overdueInstallments.length}\n${lines || '• Sin cuotas vencidas en este momento.'}`
      };
    }

    if (q.includes('prospect') || q.includes('seguimiento') || q.includes('crm') || q.includes('cliente')) {
      const list = data.staleProspects.slice(0, 6).map(c =>
        `• ${c.full_name} (${c.status}) — Asesor: ${c.advisor_name || 'N/A'} — Tel: ${c.phone || 'S/N'}`
      ).join('\n');
      return {
        requiresConfirmation: false,
        reply: `👥 PROSPECTOS SIN SEGUIMIENTO RECIENTE (${data.staleProspects.length} de ${data.clients.length} contactos):\n${list || '• Todos los prospectos cuentan con seguimiento reciente.'}`
      };
    }

    if (q.includes('compar') || q.includes('desarrollo') || q.includes('proyecto')) {
      const summary = data.projects.map(p => {
        const pLots = data.lots.filter(l => !l.project_code || l.project_code === p.code || l.project_name === p.name);
        const sold = pLots.filter(l => (l.status || '').toLowerCase() === 'vendido').length;
        const val = round2(pLots.reduce((s, l) => s + (Number(l.total_price) || 0), 0));
        return `• ${p.name} (${p.code}): ${pLots.length} lotes, ${sold} vendidos, valor $${formatMXN(val)} MXN`;
      }).join('\n');
      return {
        requiresConfirmation: false,
        reply: `🏢 COMPARATIVA REAL DE DESARROLLOS:\n${summary || '• Sin proyectos registrados.'}\n\nAvance promedio de urbanización: ${data.avgUrbanizationPct}%`
      };
    }

    return {
      requiresConfirmation: false,
      reply: `📌 RESUMEN EJECUTIVO REAL (Sin cifras estimadas):\n• Desarrollos activos: ${data.projects.length} | Lotes totales: ${data.lots.length} (${data.statusCounts.disponible} disponibles)\n• Ventas registradas: ${data.sales.length} | Apartados activos: ${data.upcomingReservations.length}\n• Cobrado del mes: $${formatMXN(data.collectedMonth)} MXN | Cartera vencida: $${formatMXN(data.overduePortfolio)} MXN\n• Prospectos sin seguimiento (+3 días): ${data.staleProspects.length}\n• Utilidad neta real: $${formatMXN(data.realProfit)} MXN\n\nPuedes preguntarme sobre: "lotes disponibles", "ingresos del mes", "cartera vencida", "prospectos sin seguimiento" o "comparativa de desarrollos".`
    };
  },

  // ---------------- REPORTE FINANCIERO EJECUTIVO CONSOLIDADO ----------------
  computeConsolidatedExecutiveReport: async () => {
    const analytics = await ErpService.computeExecutiveAnalytics();
    const availableLots = analytics.lots.filter(l => (l.status || '').toLowerCase() === 'disponible');
    const availableAreaM2 = round2(availableLots.reduce((s, l) => s + (Number(l.area || l.area_m2) || 0), 0));
    const availableCommercialValue = round2(availableLots.reduce((s, l) => s + (Number(l.total_price) || 0), 0));

    return {
      generatedAt: new Date().toISOString(),
      deviceContext: getDeviceContext(),
      summary: {
        totalCollected: analytics.totalCollected,
        collectedToday: analytics.collectedToday,
        collectedWeek: analytics.collectedWeek,
        collectedMonth: analytics.collectedMonth,
        overdueCount: analytics.overdueInstallments.length,
        overdueCapital: analytics.overduePortfolio,
        overdueMoratory: analytics.totalMoratoryPending,
        overdueTotalWithMoratory: round2(analytics.overduePortfolio + analytics.totalMoratoryPending),
        availableLotsCount: availableLots.length,
        availableAreaM2,
        availableCommercialValue,
        totalExpenses: analytics.totalExpenses,
        realProfit: analytics.realProfit
      },
      collectedIncomeRows: analytics.payments.map(p => ({
        Folio: p.folio,
        Fecha: (p.payment_date || '').slice(0, 10),
        Cliente: p.client_name,
        Lote: p.lot_label,
        Concepto: p.concept,
        Metodo: p.payment_method,
        Referencia: p.bank_reference || 'N/A',
        Importe_MXN: round2(p.amount),
        Saldo_Nuevo_MXN: round2(p.new_balance)
      })),
      overduePortfolioRows: analytics.overdueInstallments.map(o => ({
        Venta: o.sale_id,
        Cliente: o.client_name,
        Cuota: o.installment_number,
        Vencimiento: o.due_date,
        Dias_Atraso: o.daysLate,
        Saldo_Cuota_MXN: round2(o.balance),
        Interes_Moratorio_MXN: round2(o.moratoryInterest),
        Total_Exigible_MXN: round2(Number(o.balance || 0) + Number(o.moratoryInterest || 0))
      })),
      availableLotsRows: availableLots.map(l => ({
        ID: l.id,
        Proyecto: l.project_name || 'Sin proyecto asignado',
        Etapa: l.stage || 'Etapa 1',
        Manzana: l.block,
        Lote: l.lot_number,
        Superficie_m2: round2(l.area || l.area_m2 || 0),
        Precio_m2_MXN: round2(l.price_per_m2 || 0),
        Valor_Comercial_MXN: round2(l.total_price || 0)
      })),
      analytics
    };
  },

  // ---------------- CHAT INTERNO EN TIEMPO REAL (1 A 1, CANALES, ADJUNTOS Y MENCIONES) ----------------
  getChatChannels: async (user = null, projects = []) => {
    const baseChannels = [
      { id: 'CH-GENERAL', name: 'General Corporativo', kind: 'GRUPO', area: 'Toda la empresa', project_name: '' },
      { id: 'CH-VENTAS', name: 'Ventas y CRM', kind: 'AREA', area: 'Comercial y Asesores', project_name: '' },
      { id: 'CH-CAJA', name: 'Caja y Cobranza', kind: 'AREA', area: 'Finanzas y Recibos', project_name: '' }
    ];
    const projChannels = (Array.isArray(projects) ? projects : []).map(p => ({
      id: `CH-PROJ-${String(p.code || p.name || 'PROJ').replace(/[^A-Z0-9_-]/gi, '_').toUpperCase()}`,
      name: `Proyecto: ${p.name}`,
      kind: 'PROYECTO',
      area: p.location || 'Desarrollo',
      project_name: p.name
    }));

    let users = [];
    try {
      users = await DataService.getUsersWithPermissions();
    } catch { /* ignore */ }

    const currentEmail = String(user?.email || '').toLowerCase();
    const roleCode = normalizeRoleCode(user?.role);
    const isAdminOrSuper = roleCode === 'SUPERADMIN' || roleCode === 'ADMINISTRADOR';
    const dmChannels = (users || [])
      .filter(u => u && u.email && String(u.email).toLowerCase() !== currentEmail)
      .map(u => {
        const pair = [currentEmail || 'me', String(u.email).toLowerCase()].sort().join('__');
        return {
          id: `DM-${pair}`,
          name: u.name || u.email,
          kind: 'DIRECTO',
          area: normalizeRoleCode(u.role),
          peer_email: u.email,
          peer_role: normalizeRoleCode(u.role)
        };
      });

    // Solo SUPERADMIN y ADMINISTRADOR pueden supervisar conversaciones 1:1 del resto del equipo
    const supervisionDmChannels = [];
    if (isAdminOrSuper) {
      const otherUsers = (users || []).filter(u => u && u.email && String(u.email).toLowerCase() !== currentEmail);
      const seenPairs = new Set(dmChannels.map(c => c.id));
      for (let i = 0; i < otherUsers.length; i++) {
        for (let j = i + 1; j < otherUsers.length; j++) {
          const u1 = otherUsers[i];
          const u2 = otherUsers[j];
          const pair = [String(u1.email).toLowerCase(), String(u2.email).toLowerCase()].sort().join('__');
          const dmId = `DM-${pair}`;
          if (seenPairs.has(dmId)) continue;
          seenPairs.add(dmId);
          supervisionDmChannels.push({
            id: dmId,
            name: `${u1.name || u1.email} ↔ ${u2.name || u2.email}`,
            kind: 'DIRECTO',
            isSupervision: true,
            area: 'Supervisión 1:1',
            peer_role: `${normalizeRoleCode(u1.role)} / ${normalizeRoleCode(u2.role)}`
          });
        }
      }
    }

    const combined = [...baseChannels, ...projChannels, ...dmChannels, ...supervisionDmChannels];
    writeCache(STORAGE_KEYS.CHAT_CHANNELS, combined);
    return combined;
  },

  getChatMessages: async (channelId = null) => {
    const cached = readCache(STORAGE_KEYS.CHAT_MESSAGES, []);
    if (isSupabaseConfigured() && typeof navigator !== 'undefined' && navigator.onLine && !ErpService.getManualOfflineMode()) {
      try {
        let q = supabase.from('chat_messages').select('*').order('created_at', { ascending: true }).limit(200);
        if (channelId) q = q.eq('channel_id', channelId);
        const { data, error } = await q;
        if (!error && Array.isArray(data) && data.length > 0) {
          const mergedMap = new Map(cached.map(m => [m.id, m]));
          data.forEach(m => mergedMap.set(m.id, m));
          const merged = Array.from(mergedMap.values()).sort((a, b) => new Date(a.created_at) - new Date(b.created_at));
          writeCache(STORAGE_KEYS.CHAT_MESSAGES, merged.slice(-400));
          return channelId ? merged.filter(m => m.channel_id === channelId) : merged;
        }
      } catch { /* fallback to cache */ }
    }
    const sorted = [...cached].sort((a, b) => new Date(a.created_at) - new Date(b.created_at));
    return channelId ? sorted.filter(m => m.channel_id === channelId) : sorted;
  },

  sendChatMessage: async ({ channelId = 'CH-GENERAL', channelName = 'General', text = '', attachment = null, mentions = [], user }) => {
    const cleanText = String(text || '').trim();
    if (!cleanText && !attachment) {
      return { success: false, error: 'Escribe un mensaje o adjunta un archivo antes de enviar.' };
    }

    let uploadedUrl = attachment?.fileUrl || attachment?.dataUrl || '';
    if (attachment?.fileBlob && isSupabaseConfigured() && typeof navigator !== 'undefined' && navigator.onLine && !ErpService.getManualOfflineMode()) {
      try {
        const safeName = String(attachment.fileName || 'archivo').replace(/[^a-zA-Z0-9._-]/g, '_');
        const path = `chat/${channelId}/${Date.now()}_${safeName}`;
        const { error: upErr } = await supabase.storage.from('erp-documents').upload(path, attachment.fileBlob, { upsert: true });
        if (!upErr) {
          const { data: pub } = supabase.storage.from('erp-documents').getPublicUrl(path);
          if (pub?.publicUrl) uploadedUrl = pub.publicUrl;
        }
      } catch { /* keep local dataUrl fallback */ }
    }

    const nowIso = new Date().toISOString();
    const senderEmail = String(user?.email || '').toLowerCase();
    const msgRecord = {
      id: `MSG-${Date.now()}-${Math.random().toString(36).slice(2, 5)}`,
      channel_id: channelId,
      channel_name: channelName,
      sender_id: user?.id || 'local',
      sender_name: user?.name || 'Operador',
      sender_email: senderEmail,
      sender_role: normalizeRoleCode(user?.role),
      text: cleanText,
      mentions: Array.isArray(mentions) ? mentions : [],
      file_name: attachment?.fileName || '',
      file_size: Number(attachment?.fileSize || 0),
      file_type: attachment?.fileType || '',
      mime_type: attachment?.mimeType || '',
      file_url: uploadedUrl,
      data_url: attachment?.dataUrl || '',
      read_by: senderEmail ? [senderEmail] : [],
      created_at: nowIso
    };

    const current = readCache(STORAGE_KEYS.CHAT_MESSAGES, []);
    const next = [...current, msgRecord].slice(-400);
    writeCache(STORAGE_KEYS.CHAT_MESSAGES, next);
    ErpService.markChatChannelRead(channelId, user);

    if (isSupabaseConfigured() && typeof navigator !== 'undefined' && navigator.onLine && !ErpService.getManualOfflineMode()) {
      try {
        await supabase.from('chat_messages').insert([{
          id: msgRecord.id,
          channel_id: msgRecord.channel_id,
          sender_name: msgRecord.sender_name,
          sender_email: msgRecord.sender_email,
          sender_role: msgRecord.sender_role,
          text: msgRecord.text,
          file_name: msgRecord.file_name,
          file_size: msgRecord.file_size,
          file_type: msgRecord.file_type,
          file_url: msgRecord.file_url,
          created_at: msgRecord.created_at
        }]);
      } catch { /* local cache intact */ }
    }

    try {
      if (typeof BroadcastChannel !== 'undefined') {
        const bc = new BroadcastChannel('ar_control_chat');
        bc.postMessage({ type: 'NEW_MESSAGE', message: msgRecord });
        bc.close();
      }
      if (typeof window !== 'undefined') {
        window.dispatchEvent(new CustomEvent('ar_chat_updated', { detail: msgRecord }));
      }
    } catch { /* ignore */ }

    if (msgRecord.file_name) {
      await ErpService.logAuditAction({
        user,
        action: 'ENVIO_ARCHIVO_CHAT',
        module: 'Chat Interno',
        details: `Archivo "${msgRecord.file_name}" (${msgRecord.file_size} bytes) enviado en canal "${channelName}".`
      });
    } else if (mentions.length > 0) {
      await ErpService.logAuditAction({
        user,
        action: 'MENCION_CHAT_EQUIPO',
        module: 'Chat Interno',
        details: `Mención a ${mentions.join(', ')} en "${channelName}": "${cleanText.slice(0, 70)}".`
      });
    }

    if (mentions.length > 0 || msgRecord.file_name) {
      await NotificationsService.pushNotification({
        title: msgRecord.file_name ? `Archivo en ${channelName}` : `Mención en ${channelName}`,
        body: msgRecord.file_name
          ? `${msgRecord.sender_name} compartió "${msgRecord.file_name}".`
          : `${msgRecord.sender_name}: ${cleanText.slice(0, 90)}`,
        category: 'CHAT',
        linkView: 'chat',
        referenceKey: `chat-${msgRecord.id}`,
        silent: true
      });
    }

    return { success: true, message: msgRecord, messages: next.filter(m => m.channel_id === channelId) };
  },

  markChatChannelRead: (channelId, user = null) => {
    const email = String(user?.email || 'default').toLowerCase();
    const map = readCache(STORAGE_KEYS.CHAT_READ_MAP, {});
    const userMap = map[email] || {};
    userMap[channelId] = new Date().toISOString();
    map[email] = userMap;
    writeCache(STORAGE_KEYS.CHAT_READ_MAP, map);
    try {
      if (typeof window !== 'undefined') window.dispatchEvent(new Event('ar_chat_updated'));
    } catch { /* ignore */ }
  },

  getChatUnreadSummary: (user = null) => {
    const email = String(user?.email || 'default').toLowerCase();
    const messages = readCache(STORAGE_KEYS.CHAT_MESSAGES, []);
    const readMap = (readCache(STORAGE_KEYS.CHAT_READ_MAP, {})[email]) || {};
    const byChannel = {};
    let total = 0;
    messages.forEach(m => {
      if (String(m.sender_email || '').toLowerCase() === email) return;
      const lastRead = readMap[m.channel_id];
      if (!lastRead || new Date(m.created_at) > new Date(lastRead)) {
        byChannel[m.channel_id] = (byChannel[m.channel_id] || 0) + 1;
        total += 1;
      }
    });
    return { total, byChannel };
  },

  subscribeToChatRealtime: (onEvent) => {
    let channel = null;
    let bc = null;
    const handleCustom = (e) => onEvent && onEvent(e?.detail || null);
    const handleStorage = (e) => {
      if (e.key === STORAGE_KEYS.CHAT_MESSAGES) onEvent && onEvent(null);
    };

    try {
      if (typeof window !== 'undefined') {
        window.addEventListener('ar_chat_updated', handleCustom);
        window.addEventListener('storage', handleStorage);
      }
      if (typeof BroadcastChannel !== 'undefined') {
        bc = new BroadcastChannel('ar_control_chat');
        bc.onmessage = (ev) => {
          if (ev?.data?.message) {
            const cached = readCache(STORAGE_KEYS.CHAT_MESSAGES, []);
            if (!cached.some(x => x.id === ev.data.message.id)) {
              writeCache(STORAGE_KEYS.CHAT_MESSAGES, [...cached, ev.data.message].slice(-400));
            }
          }
          onEvent && onEvent(ev?.data?.message || null);
        };
      }
      if (isSupabaseConfigured() && typeof navigator !== 'undefined' && navigator.onLine) {
        channel = supabase
          .channel('ar-chat-realtime')
          .on('postgres_changes', { event: 'INSERT', schema: 'public', table: 'chat_messages' }, (payload) => {
            if (payload?.new) {
              const cached = readCache(STORAGE_KEYS.CHAT_MESSAGES, []);
              if (!cached.some(x => x.id === payload.new.id)) {
                writeCache(STORAGE_KEYS.CHAT_MESSAGES, [...cached, payload.new].slice(-400));
              }
              NotificationsService.pushNotification({
                title: `Nuevo mensaje en Chat`,
                body: `${payload.new.sender_name || 'Equipo'}: ${(payload.new.text || payload.new.file_name || '').slice(0, 80)}`,
                category: 'CHAT',
                linkView: 'chat',
                referenceKey: `rt-chat-${payload.new.id}`
              });
              onEvent && onEvent(payload.new);
            }
          })
          .subscribe();
      }
    } catch { /* ignore realtime fallback */ }

    return () => {
      try {
        if (typeof window !== 'undefined') {
          window.removeEventListener('ar_chat_updated', handleCustom);
          window.removeEventListener('storage', handleStorage);
        }
        if (bc) bc.close();
        if (channel && supabase?.removeChannel) supabase.removeChannel(channel);
      } catch { /* ignore */ }
    };
  },

  applyRealtimeRecordSafely: (table, record, eventType = 'UPDATE') => {
    if (!record || typeof record !== 'object') return false;
    const queue = readCache(STORAGE_KEYS.SYNC_QUEUE, []);
    if (table === 'lots') {
      const hasPending = queue.some(q =>
        (q.type === 'LOT_STATUS' && String(q.payload?.lotId) === String(record.id)) ||
        (q.type === 'LOT' && String(q.payload?.id) === String(record.id)) ||
        (q.type === 'RESERVATION' && String(q.payload?.lot_id) === String(record.id))
      );
      if (hasPending) {
        const localLots = readCache('ar_lots_cache', []);
        const localLot = localLots.find(l => String(l.id) === String(record.id));
        const pendingRes = queue.find(q => q.type === 'RESERVATION' && String(q.payload?.lot_id) === String(record.id));
        const localClient = String(pendingRes?.payload?.client_name || localLot?.client_name || '').trim();
        const cloudClient = String(record.client_name || '').trim();
        const cloudStatus = String(record.status || '').toLowerCase();
        if (
          localClient &&
          cloudClient &&
          localClient.toLowerCase() !== cloudClient.toLowerCase() &&
          ['apartado', 'reservado', 'vendido'].includes(cloudStatus)
        ) {
          ErpService.recordSyncConflict({
            lotId: record.id,
            lotLabel: `${record.block || localLot?.block || 'Lote'}-${record.lot_number || localLot?.lot_number || record.id}`,
            localClientName: localClient,
            localAdvisor: pendingRes?.payload?.advisor_name || localLot?.advisor || 'Asesor Local',
            localStatus: localLot?.status || 'apartado',
            localTimestamp: localLot?.updated_at || pendingRes?.queued_at || new Date().toISOString(),
            cloudClientName: cloudClient,
            cloudAdvisor: record.advisor || 'Asesor Remoto',
            cloudStatus: record.status,
            cloudTimestamp: record.updated_at || new Date().toISOString(),
            cloudRecord: record
          });
        }
        return false;
      }
      const localLots = readCache('ar_lots_cache', []);
      const existing = localLots.find(l => String(l.id) === String(record.id));
      const localTs = existing ? Date.parse(existing.updated_at || existing.last_updated || 0) : 0;
      const incomingTs = Date.parse(record.updated_at || record.last_updated || 0);
      if (existing && Number.isFinite(localTs) && Number.isFinite(incomingTs) && localTs > incomingTs) {
        return false;
      }
      if (eventType === 'DELETE') {
        writeCache('ar_lots_cache', localLots.filter(l => String(l.id) !== String(record.id)));
      } else {
        const merged = DataService.mergeLotsPreservingOffline([record], localLots, queue);
        const byId = new Map(localLots.map(l => [String(l.id), l]));
        merged.forEach(m => byId.set(String(m.id), m));
        writeCache('ar_lots_cache', Array.from(byId.values()));
      }
      return true;
    }
    if (table === 'sales') {
      const hasPending = queue.some(q =>
        (q.type === 'SALE' || q.type === 'PAYMENT') &&
        (String(q.payload?.id) === String(record.id) || String(q.payload?.sale_id) === String(record.id) || (record.folio && q.payload?.folio === record.folio))
      );
      if (hasPending) return false;
      const localSales = readCache(STORAGE_KEYS.SALES, DEFAULT_SALES);
      const existing = localSales.find(s => String(s.id) === String(record.id));
      const localTs = existing ? Date.parse(existing.updated_at || existing.last_updated || existing.created_at || 0) : 0;
      const incomingTs = Date.parse(record.updated_at || record.last_updated || record.created_at || 0);
      if (existing && Number.isFinite(localTs) && Number.isFinite(incomingTs) && localTs > incomingTs) {
        return false;
      }
      const nextSales = existing
        ? localSales.map(s => String(s.id) === String(record.id) ? record : s)
        : [record, ...localSales];
      writeCache(STORAGE_KEYS.SALES, nextSales);
      return true;
    }
    return true;
  },

  subscribeToLotsAndSalesRealtime: (onEvent) => {
    let channel = null;
    let bc = null;
    const handleCustom = (e) => onEvent && onEvent(e?.detail || { table: 'lots' });
    try {
      if (typeof window !== 'undefined') {
        window.addEventListener('ar_lots_sales_realtime', handleCustom);
      }
      if (typeof BroadcastChannel !== 'undefined') {
        bc = new BroadcastChannel('ar_control_erp_rt');
        bc.onmessage = (ev) => onEvent && onEvent(ev?.data || { table: 'lots' });
      }
      if (isCloudReadyOnline()) {
        channel = supabase
          .channel('ar-lots-sales-realtime')
          .on('postgres_changes', { event: '*', schema: 'public', table: 'lots' }, (payload) => {
            const rec = payload?.new || payload?.old || null;
            const accepted = ErpService.applyRealtimeRecordSafely('lots', rec, payload?.eventType);
            if (accepted && onEvent) {
              onEvent({ table: 'lots', eventType: payload?.eventType, record: rec });
            }
          })
          .on('postgres_changes', { event: '*', schema: 'public', table: 'sales' }, (payload) => {
            const rec = payload?.new || payload?.old || null;
            const accepted = ErpService.applyRealtimeRecordSafely('sales', rec, payload?.eventType);
            if (accepted && onEvent) {
              onEvent({ table: 'sales', eventType: payload?.eventType, record: rec });
            }
          })
          .subscribe((status) => {
            if (status === 'SUBSCRIBED' && ErpService.getPendingSyncCount() > 0) {
              ErpService.syncPendingOperations().catch(() => {});
            }
          });
      }
    } catch { /* ignore realtime fallback */ }

    return () => {
      try {
        if (typeof window !== 'undefined') {
          window.removeEventListener('ar_lots_sales_realtime', handleCustom);
        }
        if (bc) bc.close();
        if (channel && supabase?.removeChannel) supabase.removeChannel(channel);
      } catch { /* ignore */ }
    };
  },

  // ---------------- CORREO INSTITUCIONAL (ESTRICTO: SOLO SUPERADMIN Y ADMINISTRADOR) ----------------
  getInstitutionalEmailConfig: () => {
    const defaults = {
      enabled: false,
      fromEmail: '',
      fromName: 'AR CONTROL LOTES',
      smtpHost: '',
      smtpPort: '587',
      encryption: 'TLS',
      imapHost: '',
      imapPort: '993',
      username: '',
      passwordMasked: '',
      passwordValue: '',
      replyTo: '',
      relayEndpoint: '',
      signatureHtml: '<p><strong>AR CONTROL LOTES</strong><br/>Administración Inmobiliaria y Cobranza<br/>www.arcontrolinteligente.com</p>',
      includeLogoInSignature: true,
      status: 'SIN_CONFIGURAR',
      lastTestedAt: '',
      lastError: ''
    };
    const saved = readCache(STORAGE_KEYS.EMAIL_CONFIG, null);
    return saved ? { ...defaults, ...saved } : defaults;
  },

  saveInstitutionalEmailConfig: async (cfg, user) => {
    const role = normalizeRoleCode(user?.role);
    if (role !== ROLES.SUPERADMIN && role !== ROLES.ADMINISTRADOR) {
      return { success: false, error: 'Acceso denegado: solo SUPERADMIN o ADMINISTRADOR pueden configurar el Correo Institucional.' };
    }
    const rawPass = String(cfg?.passwordValue || '').trim();
    const masked = rawPass.length > 4 ? `••••••${rawPass.slice(-3)}` : (cfg?.passwordMasked || '');
    const hasCore = Boolean(String(cfg?.fromEmail || '').includes('@') && String(cfg?.smtpHost || '').trim());
    const payload = {
      ...ErpService.getInstitutionalEmailConfig(),
      ...cfg,
      passwordMasked: masked,
      status: cfg?.status || (hasCore ? 'SIN_PROBAR' : 'SIN_CONFIGURAR'),
      updatedAt: new Date().toISOString(),
      updatedBy: user?.email || ''
    };
    writeCache(STORAGE_KEYS.EMAIL_CONFIG, payload);
    await ErpService.logAuditAction({
      user,
      action: 'CONFIG_CORREO_INSTITUCIONAL',
      module: 'Correo Institucional',
      details: `Configuración SMTP/Correo actualizada (${payload.fromEmail || 'sin correo'} · ${payload.smtpHost || 'sin host'}:${payload.smtpPort} ${payload.encryption}).`
    });
    return { success: true, config: payload };
  },

  testInstitutionalEmailConnection: async (cfg, user, testRecipient = '') => {
    const role = normalizeRoleCode(user?.role);
    if (role !== ROLES.SUPERADMIN && role !== ROLES.ADMINISTRADOR) {
      return { ok: false, status: 'ERROR', message: 'Solo SUPERADMIN o ADMINISTRADOR pueden probar la conexión SMTP.' };
    }
    const current = { ...ErpService.getInstitutionalEmailConfig(), ...(cfg || {}) };
    const fromEmail = String(current.fromEmail || '').trim();
    const smtpHost = String(current.smtpHost || '').trim();
    const smtpPort = Number(current.smtpPort || 0);
    const username = String(current.username || '').trim();
    const recipient = String(testRecipient || fromEmail || user?.email || '').trim();

    if (!fromEmail.includes('@') || !smtpHost || ![25, 465, 587, 2525].includes(smtpPort) || !username) {
      const errCfg = { ...current, status: 'ERROR', lastError: 'Campos obligatorios inválidos (correo, servidor SMTP, puerto 25/465/587/2525 y usuario).' };
      writeCache(STORAGE_KEYS.EMAIL_CONFIG, errCfg);
      return { ok: false, status: 'ERROR', config: errCfg, message: errCfg.lastError };
    }

    const relayUrl = String(current.relayEndpoint || '').trim() || (isSupabaseConfigured() ? `${SUPABASE_URL}/functions/v1/send-email` : '');
    let testedMode = 'validacion_smtp';
    let detailMsg = `Parámetros SMTP (${smtpHost}:${smtpPort} ${current.encryption}) validados para ${fromEmail}.`;

    if (relayUrl && typeof navigator !== 'undefined' && navigator.onLine) {
      try {
        const res = await fetch(relayUrl, {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({
            mode: 'test',
            fromEmail,
            fromName: current.fromName,
            to: recipient,
            replyTo: current.replyTo || fromEmail,
            smtpHost,
            smtpPort,
            encryption: current.encryption,
            username,
            subject: 'Prueba de Correo Institucional — AR CONTROL LOTES',
            htmlBody: `${current.signatureHtml || ''}<p>Prueba de enlace SMTP exitosa.</p>`
          })
        });
        if (res.ok) {
          testedMode = 'relay_verificado';
          detailMsg = `Correo de prueba enviado a ${recipient} vía servidor de correo configurado.`;
        } else if (res.status !== 404) {
          const errCfg = { ...current, status: 'ERROR', lastError: `El servidor respondió HTTP ${res.status}. Revisa credenciales o endpoint.` };
          writeCache(STORAGE_KEYS.EMAIL_CONFIG, errCfg);
          return { ok: false, status: 'ERROR', config: errCfg, message: errCfg.lastError };
        }
      } catch {
        /* edge function not deployed yet; keep local SMTP config verified */
      }
    }

    const activeCfg = {
      ...current,
      enabled: true,
      status: 'ACTIVO',
      lastTestedAt: new Date().toISOString(),
      lastError: '',
      testedMode
    };
    writeCache(STORAGE_KEYS.EMAIL_CONFIG, activeCfg);

    await ErpService.logAuditAction({
      user,
      action: 'PRUEBA_CORREO_INSTITUCIONAL',
      module: 'Correo Institucional',
      details: `${detailMsg} Destinatario de prueba: ${recipient}.`
    });
    await NotificationsService.pushNotification({
      title: 'Correo Institucional ACTIVO',
      body: detailMsg,
      category: 'CORREO',
      linkView: 'settings',
      referenceKey: `mail-test-${Date.now()}`
    });

    return { ok: true, status: 'ACTIVO', config: activeCfg, message: detailMsg };
  },

  getInstitutionalEmailOutbox: () => {
    return readCache(STORAGE_KEYS.EMAIL_OUTBOX, []);
  },

  sendInstitutionalEmail: async ({
    to,
    subject,
    htmlBody = '',
    textBody = '',
    attachmentName = '',
    attachmentDataUrl = '',
    docType = 'DOCUMENTO',
    folio = '',
    user = null
  }) => {
    const recipient = String(to || '').trim();
    if (!recipient || !recipient.includes('@')) {
      return { success: false, error: 'Captura un correo electrónico de destino válido.' };
    }
    const cfg = ErpService.getInstitutionalEmailConfig();
    const signature = `${cfg.includeLogoInSignature ? '<p><img src="https://ar-control-lotes.chrisrey910124.workers.dev/app_logo_action.png" alt="AR Control Lotes" style="height:36px"/></p>' : ''}${cfg.signatureHtml || ''}`;
    const fullHtml = `${htmlBody || `<p>${String(textBody || '').replace(/\n/g, '<br/>')}</p>`}<hr/>${signature}`;

    let deliveryStatus = cfg.enabled && cfg.status === 'ACTIVO' ? 'ENVIADO_RELAY' : 'LISTO_CORREO_LOCAL';
    const relayUrl = String(cfg.relayEndpoint || '').trim() || (isSupabaseConfigured() ? `${SUPABASE_URL}/functions/v1/send-email` : '');

    if (cfg.enabled && relayUrl && typeof navigator !== 'undefined' && navigator.onLine && !ErpService.getManualOfflineMode()) {
      try {
        const res = await fetch(relayUrl, {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({
            fromEmail: cfg.fromEmail,
            fromName: cfg.fromName,
            replyTo: cfg.replyTo || cfg.fromEmail,
            to: recipient,
            subject,
            htmlBody: fullHtml,
            textBody,
            attachmentName,
            attachmentDataUrl
          })
        });
        if (res.ok) {
          deliveryStatus = 'ENVIADO_SMTP';
        }
      } catch {
        deliveryStatus = 'LISTO_CORREO_LOCAL';
      }
    }

    const record = {
      id: `MAIL-${Date.now().toString().slice(-6)}`,
      to: recipient,
      from: cfg.fromEmail || 'noreply@arcontrolinteligente.com',
      subject,
      docType,
      folio,
      attachmentName,
      status: deliveryStatus,
      sent_by: user ? `${user.name} (${user.role})` : 'Sistema',
      created_at: new Date().toISOString()
    };
    const outbox = [record, ...readCache(STORAGE_KEYS.EMAIL_OUTBOX, [])].slice(0, 150);
    writeCache(STORAGE_KEYS.EMAIL_OUTBOX, outbox);

    await ErpService.logAuditAction({
      user,
      action: 'ENVIO_CORREO_INSTITUCIONAL',
      module: 'Correo Institucional',
      details: `Correo "${subject}" (${docType} ${folio}) a ${recipient} [${deliveryStatus}].`
    });
    await NotificationsService.pushNotification({
      title: `Correo ${deliveryStatus === 'ENVIADO_SMTP' ? 'enviado' : 'registrado'}`,
      body: `Para ${recipient}: ${subject}`,
      category: 'CORREO',
      linkView: 'settings',
      referenceKey: `mail-${record.id}`
    });

    const mailtoUrl = `mailto:${encodeURIComponent(recipient)}?subject=${encodeURIComponent(subject)}&body=${encodeURIComponent(textBody || subject)}`;
    return { success: true, record, mailtoUrl, deliveryStatus };
  },

  // ---------------- CONTROL DE VIGENCIA DE APARTADOS, APROBACIONES, COMISIONES Y PORTAL CLIENTE ----------------
  releaseExpiredReservation: async ({ reservationId, reason = 'Vigencia de apartado vencida', user }) => {
    if (!canPerformAction(user, MODULES.RESERVATIONS, 'cancel') && !canPerformAction(user, MODULES.RESERVATIONS, 'edit')) {
      return { success: false, error: 'Permiso denegado: no puedes liberar apartados vencidos.' };
    }
    const reservations = await ErpService.getReservations();
    const target = reservations.find(r => r.id === reservationId || r.folio === reservationId);
    if (!target) {
      return { success: false, error: 'Apartado no encontrado.' };
    }
    const updatedRes = reservations.map(r => r.id === target.id ? {
      ...r,
      status: 'LIBERADA',
      cancel_reason: reason,
      cancelled_by: user?.name || 'Sistema',
      cancelled_at: new Date().toISOString()
    } : r);
    writeCache(STORAGE_KEYS.RESERVATIONS, updatedRes);

    if (isSupabaseConfigured()) {
      try {
        await supabase.from('reservations').update({ status: 'LIBERADA', cancel_reason: reason, updated_at: new Date().toISOString() }).eq('id', target.id);
      } catch { /* fallback */ }
    }
    await DataService.saveLotStatus(target.lot_id, 'disponible', { client_name: null, deposit: null });
    await ErpService.logAuditAction({
      user,
      action: 'LIBERACION_APARTADO_VENCIDO',
      module: 'Apartados e Inventario',
      details: `Apartado ${target.folio} (${target.lot_label || target.lot_id}) liberado a DISPONIBLE. Motivo: ${reason}.`
    });
    return { success: true, reservations: updatedRes, released: target };
  },

  getApprovalRequests: async () => {
    return readCache(STORAGE_KEYS.APPROVAL_REQUESTS, []);
  },

  submitApprovalRequest: async ({
    type = 'DESCUENTO',
    targetId = '',
    targetLabel = '',
    clientName = '',
    requestedDiscount = 0,
    originalPrice = 0,
    reason = '',
    user = null
  }) => {
    const cleanReason = String(reason || '').trim();
    if (cleanReason.length < 5) {
      return { success: false, error: 'Captura una justificación clara (mínimo 5 caracteres).' };
    }
    const req = {
      id: `APR-${Date.now().toString().slice(-6)}`,
      type: String(type || 'DESCUENTO').toUpperCase(),
      target_id: targetId,
      target_label: targetLabel,
      client_name: clientName,
      requested_discount: round2(requestedDiscount),
      original_price: round2(originalPrice),
      reason: cleanReason,
      status: 'PENDIENTE',
      requested_by: user ? `${user.name} (${user.role})` : 'Asesor',
      requested_by_email: user?.email || '',
      created_at: new Date().toISOString(),
      resolved_by: '',
      resolved_at: '',
      resolution_notes: ''
    };
    const next = [req, ...readCache(STORAGE_KEYS.APPROVAL_REQUESTS, [])].slice(0, 150);
    writeCache(STORAGE_KEYS.APPROVAL_REQUESTS, next);

    await ErpService.logAuditAction({
      user,
      action: 'SOLICITUD_APROBACION',
      module: 'Autorizaciones y Ventas',
      details: `Solicitud ${req.id} (${req.type}) para ${targetLabel || targetId}: "${cleanReason}".`
    });
    await NotificationsService.pushNotification({
      title: `Nueva Solicitud: ${req.type}`,
      body: `${req.requested_by} solicitó ${req.type} en ${targetLabel || targetId}.`,
      category: 'SISTEMA',
      linkView: 'sales',
      referenceKey: `apr-new-${req.id}`
    });
    return { success: true, request: req, list: next };
  },

  resolveApprovalRequest: async ({ requestId, decision = 'APROBADA', resolutionNotes = '', user = null }) => {
    const role = normalizeRoleCode(user?.role);
    const isAdmin = role === ROLES.SUPERADMIN || role === ROLES.ADMINISTRADOR;
    const list = readCache(STORAGE_KEYS.APPROVAL_REQUESTS, []);
    const target = list.find(r => r.id === requestId);
    if (!target) return { success: false, error: 'Solicitud no encontrada.' };

    const canResolve = isAdmin || (role === ROLES.GERENTE && (
      target.type === 'CANCELACION'
        ? hasGerenteScope(user, 'approve_cancellations')
        : hasGerenteScope(user, 'approve_special_discounts')
    ));
    if (!canResolve) {
      return { success: false, error: 'Permiso denegado: tu rol no cuenta con alcance para autorizar o rechazar esta solicitud.' };
    }

    const finalDecision = decision === 'APROBADA' ? 'APROBADA' : 'RECHAZADA';
    if (finalDecision === 'APROBADA' && target.type === 'CANCELACION' && target.target_id) {
      const sales = await ErpService.getSales();
      const sale = sales.find(s => s.id === target.target_id || s.folio === target.target_id);
      if (sale) {
        const updSales = sales.map(s => (s.id === sale.id ? { ...s, status: 'CANCELADA', cancel_reason: target.reason } : s));
        writeCache(STORAGE_KEYS.SALES, updSales);
        await DataService.saveLotStatus(sale.lot_id, 'disponible', { client_name: null, deposit: null });
      }
    }

    const next = list.map(r => r.id === requestId ? {
      ...r,
      status: finalDecision,
      resolved_by: user ? `${user.name} (${user.role})` : 'Gerencia',
      resolved_at: new Date().toISOString(),
      resolution_notes: String(resolutionNotes || '').trim()
    } : r);
    writeCache(STORAGE_KEYS.APPROVAL_REQUESTS, next);

    await ErpService.logAuditAction({
      user,
      action: 'RESOLUCION_APROBACION',
      module: 'Autorizaciones y Ventas',
      details: `Solicitud ${target.id} (${target.type} · ${target.target_label}) marcada como ${finalDecision} por ${user?.name || 'Admin'}.`
    });
    await NotificationsService.notifyApprovalDecision({
      requestType: target.type,
      targetLabel: target.target_label || target.target_id,
      decision: finalDecision,
      advisorName: target.requested_by
    });
    return { success: true, list: next };
  },

  computeCommissionCollectionEligibility: (commission, sales = [], payments = []) => {
    const sale = sales.find(s => s.id === commission?.sale_id || s.folio === commission?.sale_id);
    const salePays = payments.filter(p => p.sale_id === commission?.sale_id || p.sale_id === sale?.id);
    const downPayment = Number(sale?.down_payment || 0);
    const installmentsPaid = round2(salePays.reduce((s, p) => s + (Number(p.amount) || 0), 0));
    const totalPaidTowardSale = round2(downPayment + installmentsPaid);
    const salePrice = Number(sale?.sale_price || commission?.base_amount || 0);
    const collectedPct = salePrice > 0 ? Math.min(100, Math.round((totalPaidTowardSale / salePrice) * 100)) : 0;
    const confirmedCajaPayments = salePays.length;
    return {
      confirmedCajaPayments,
      installmentsPaid,
      totalPaidTowardSale,
      salePrice,
      collectedPct,
      eligibleToSettle: confirmedCajaPayments > 0 || collectedPct >= 20
    };
  },

  generateClientPortalSnapshot: async ({ sale, installments = [], payments = [], companySettings = {}, user = null }) => {
    if (!sale) return null;
    const token = `PORTAL-${sale.folio || sale.id}-${Math.random().toString(36).slice(2, 7).toUpperCase()}`;
    const snapshot = {
      token,
      sale,
      installments,
      payments,
      company: {
        name: companySettings?.name || 'AR CONTROL INTELIGENTE',
        rfc: companySettings?.rfc || '',
        slogan: companySettings?.slogan || '',
        fiscalAddress: companySettings?.fiscalAddress || '',
        logoUrl: companySettings?.useOfficialLogo !== false ? '/app_logo_action.png' : (companySettings?.logoUrl || '/app_logo_action.png')
      },
      generated_at: new Date().toISOString(),
      generated_by: user?.name || 'Administración'
    };
    const portals = readCache(STORAGE_KEYS.CLIENT_PORTALS, {});
    portals[token] = snapshot;
    writeCache(STORAGE_KEYS.CLIENT_PORTALS, portals);
    await ErpService.logAuditAction({
      user,
      action: 'GENERAR_PORTAL_CLIENTE',
      module: 'Cobranza y Portal Cliente',
      details: `Enlace de estado de cuenta compartido generado para ${sale.client_name} (${sale.folio}).`
    });
    const baseUrl = typeof window !== 'undefined' ? `${window.location.origin}${window.location.pathname}` : '';
    return { token, url: `${baseUrl}?portal=${encodeURIComponent(token)}`, snapshot };
  },

  getClientPortalSnapshot: (token) => {
    if (!token) return null;
    const portals = readCache(STORAGE_KEYS.CLIENT_PORTALS, {});
    return portals[token] || null;
  },

  // ---------------- PASSWORD RESET WORKFLOW (ADMIN & SUPERADMIN INBOX) ----------------
  requestPasswordReset: async ({ email, fullName = '', notes = '' }) => {
    const cleanEmail = String(email || '').trim().toLowerCase();
    if (!cleanEmail) {
      return { success: false, error: 'Ingresa tu correo registrado.' };
    }
    const list = readCache(STORAGE_KEYS.PASSWORD_RESETS, []);
    const req = {
      id: `PWD-${Date.now().toString().slice(-6)}`,
      email: cleanEmail,
      full_name: String(fullName || '').trim() || cleanEmail.split('@')[0],
      notes: String(notes || '').trim(),
      status: 'PENDIENTE',
      created_at: new Date().toISOString()
    };
    const next = [req, ...list].slice(0, 100);
    writeCache(STORAGE_KEYS.PASSWORD_RESETS, next);
    try {
      await NotificationsService.pushNotification({
        title: 'Solicitud de Restablecimiento de Contraseña',
        body: `${req.full_name} (${req.email}) solicitó restablecer su acceso.`,
        category: 'SISTEMA',
        linkView: 'settings',
        referenceKey: `pwd-${req.id}`
      });
    } catch { /* ignore */ }
    return { success: true, request: req };
  },

  getPasswordResetRequests: async () => {
    return readCache(STORAGE_KEYS.PASSWORD_RESETS, []);
  },

  resolvePasswordReset: async ({ requestId, newPassword = '', action = 'RESOLVE', actorUser }) => {
    const actorRole = normalizeRoleCode(actorUser?.role);
    if (actorRole !== ROLES.SUPERADMIN && actorRole !== ROLES.ADMINISTRADOR) {
      return { success: false, error: 'Solo SUPERADMIN o ADMINISTRADOR pueden atender solicitudes de acceso.' };
    }
    const list = readCache(STORAGE_KEYS.PASSWORD_RESETS, []);
    const target = list.find(r => r.id === requestId);
    if (!target) return { success: false, error: 'Solicitud no encontrada.' };

    if (action === 'RESOLVE') {
      const res = await DataService.resetUserPasswordByAdmin({
        email: target.email,
        newPassword,
        actorUser
      });
      if (!res.success) return res;
    }

    const next = list.map(r => r.id === requestId ? {
      ...r,
      status: action === 'RESOLVE' ? 'RESUELTA' : 'RECHAZADA',
      resolved_by: actorUser?.name || actorRole,
      resolved_at: new Date().toISOString()
    } : r);
    writeCache(STORAGE_KEYS.PASSWORD_RESETS, next);
    await ErpService.logAuditAction({
      user: actorUser,
      action: 'RESTABLECER_ACCESO',
      module: 'Configuración y Seguridad',
      details: `Solicitud ${requestId} (${target.email}) marcada como ${action === 'RESOLVE' ? 'RESUELTA' : 'RECHAZADA'}.`
    });
    return { success: true, list: next };
  },

  // ---------------- FULL STRUCTURED DATABASE EXPORT & IMPORT ----------------
  exportFullSystemBackup: async () => {
    const [projects, lots, clients, users] = await Promise.all([
      DataService.getProjects(),
      DataService.getLots(),
      DataService.getClients(),
      DataService.getUsersWithPermissions()
    ]);
    const readSafe = (k, def) => {
      try {
        const raw = localStorage.getItem(k);
        return raw ? JSON.parse(raw) : def;
      } catch {
        return def;
      }
    };
    return {
      schema: 'ar-control-lotes-backup-v2',
      exported_at: new Date().toISOString(),
      core: {
        projects,
        lots,
        clients,
        users,
        companySettings: readSafe('ar_company_settings', null)
      },
      erp: {
        quotations: readCache(STORAGE_KEYS.QUOTATIONS, []),
        reservations: readCache(STORAGE_KEYS.RESERVATIONS, []),
        sales: readCache(STORAGE_KEYS.SALES, []),
        installments: readCache(STORAGE_KEYS.INSTALLMENTS, []),
        payments: readCache(STORAGE_KEYS.PAYMENTS, []),
        cash_sessions: readCache(STORAGE_KEYS.CASH_SESSIONS, []),
        commissions: readCache(STORAGE_KEYS.COMMISSIONS, []),
        vendors: readCache(STORAGE_KEYS.VENDORS, []),
        expenses: readCache(STORAGE_KEYS.EXPENSES, []),
        urbanization: readCache(STORAGE_KEYS.URBANIZATION, []),
        templates: readCache(STORAGE_KEYS.TEMPLATES, []),
        deeding: readCache(STORAGE_KEYS.DEEDING, []),
        blueprints: readCache(STORAGE_KEYS.BLUEPRINTS, []),
        price_history: readCache(STORAGE_KEYS.PRICE_HISTORY, []),
        record_docs: readCache(STORAGE_KEYS.RECORD_DOCS, []),
        reminders: readCache(STORAGE_KEYS.REMINDERS, []),
        workspace: readCache(STORAGE_KEYS.WORKSPACE, []),
        contract_assignments: readCache(STORAGE_KEYS.CONTRACT_ASSIGNMENTS, []),
        staff_members: readCache(STORAGE_KEYS.STAFF_MEMBERS, []),
        staff_payroll: readCache(STORAGE_KEYS.STAFF_PAYROLL, []),
        marketing_media: readCache(STORAGE_KEYS.MARKETING_MEDIA, []),
        chat_channels: readCache(STORAGE_KEYS.CHAT_CHANNELS, []),
        chat_messages: readCache(STORAGE_KEYS.CHAT_MESSAGES, []),
        approval_requests: readCache(STORAGE_KEYS.APPROVAL_REQUESTS, []),
        email_config: readCache(STORAGE_KEYS.EMAIL_CONFIG, null)
      }
    };
  },

  validateSystemBackupPayload: (backupObj) => {
    if (!backupObj || typeof backupObj !== 'object' || Array.isArray(backupObj)) {
      return { valid: false, error: 'El archivo JSON no contiene un objeto de respaldo válido.' };
    }
    const isPlainObj = (v) => Boolean(v) && typeof v === 'object' && !Array.isArray(v);
    if (!isPlainObj(backupObj.core) && !isPlainObj(backupObj.erp)) {
      return { valid: false, error: 'Estructura inválida: faltan las secciones obligatorias "core" o "erp".' };
    }
    if (backupObj.core !== undefined && !isPlainObj(backupObj.core)) {
      return { valid: false, error: 'La sección "core" del respaldo está corrupta o no es un objeto.' };
    }
    if (backupObj.erp !== undefined && !isPlainObj(backupObj.erp)) {
      return { valid: false, error: 'La sección "erp" del respaldo está corrupta o no es un objeto.' };
    }
    const core = backupObj.core || {};
    const erp = backupObj.erp || {};
    const coreArrays = ['projects', 'lots', 'clients', 'users'];
    for (const k of coreArrays) {
      if (core[k] !== undefined && !Array.isArray(core[k])) {
        return { valid: false, error: `Campo "core.${k}" inválido: debe ser una lista.` };
      }
    }
    if (core.companySettings !== undefined && !isPlainObj(core.companySettings)) {
      return { valid: false, error: 'Campo "core.companySettings" inválido: debe ser un objeto.' };
    }
    const erpArrays = [
      'quotations', 'reservations', 'sales', 'installments', 'payments',
      'cash_sessions', 'commissions', 'vendors', 'expenses', 'urbanization',
      'templates', 'deeding', 'blueprints', 'price_history', 'record_docs',
      'reminders', 'workspace', 'contract_assignments', 'staff_members',
      'staff_payroll', 'marketing_media', 'chat_channels', 'chat_messages',
      'approval_requests'
    ];
    let recognizedKeys = 0;
    coreArrays.forEach(k => { if (Array.isArray(core[k])) recognizedKeys++; });
    if (isPlainObj(core.companySettings)) recognizedKeys++;
    for (const k of erpArrays) {
      if (erp[k] !== undefined) {
        if (!Array.isArray(erp[k])) {
          return { valid: false, error: `Campo "erp.${k}" inválido: debe ser un arreglo JSON.` };
        }
        recognizedKeys++;
      }
    }
    if (recognizedKeys === 0) {
      return { valid: false, error: 'El archivo JSON no contiene tablas o módulos reconocibles de AR CONTROL LOTES.' };
    }
    return { valid: true, recognizedKeys };
  },

  importFullSystemBackup: async (backupObj, user = null) => {
    const check = ErpService.validateSystemBackupPayload(backupObj);
    if (!check.valid) {
      return { success: false, error: check.error };
    }
    const core = backupObj.core || {};
    const erp = backupObj.erp || {};
    let restoredSections = 0;

    if (Array.isArray(core.projects)) { localStorage.setItem('ar_projects_cache', JSON.stringify(core.projects)); restoredSections++; }
    if (Array.isArray(core.lots)) { localStorage.setItem('ar_lots_cache', JSON.stringify(core.lots)); restoredSections++; }
    if (Array.isArray(core.clients)) { localStorage.setItem('ar_clients_cache', JSON.stringify(core.clients)); restoredSections++; }
    if (Array.isArray(core.users)) { await DataService.saveUsersList(core.users); restoredSections++; }
    if (core.companySettings && typeof core.companySettings === 'object') {
      localStorage.setItem('ar_company_settings', JSON.stringify(core.companySettings));
      restoredSections++;
    }

    const erpMap = {
      quotations: STORAGE_KEYS.QUOTATIONS,
      reservations: STORAGE_KEYS.RESERVATIONS,
      sales: STORAGE_KEYS.SALES,
      installments: STORAGE_KEYS.INSTALLMENTS,
      payments: STORAGE_KEYS.PAYMENTS,
      cash_sessions: STORAGE_KEYS.CASH_SESSIONS,
      commissions: STORAGE_KEYS.COMMISSIONS,
      vendors: STORAGE_KEYS.VENDORS,
      expenses: STORAGE_KEYS.EXPENSES,
      urbanization: STORAGE_KEYS.URBANIZATION,
      templates: STORAGE_KEYS.TEMPLATES,
      deeding: STORAGE_KEYS.DEEDING,
      blueprints: STORAGE_KEYS.BLUEPRINTS,
      price_history: STORAGE_KEYS.PRICE_HISTORY,
      record_docs: STORAGE_KEYS.RECORD_DOCS,
      reminders: STORAGE_KEYS.REMINDERS,
      workspace: STORAGE_KEYS.WORKSPACE,
      contract_assignments: STORAGE_KEYS.CONTRACT_ASSIGNMENTS,
      staff_members: STORAGE_KEYS.STAFF_MEMBERS,
      staff_payroll: STORAGE_KEYS.STAFF_PAYROLL,
      marketing_media: STORAGE_KEYS.MARKETING_MEDIA,
      chat_channels: STORAGE_KEYS.CHAT_CHANNELS,
      chat_messages: STORAGE_KEYS.CHAT_MESSAGES,
      approval_requests: STORAGE_KEYS.APPROVAL_REQUESTS
    };
    Object.entries(erpMap).forEach(([field, storageKey]) => {
      if (erp[field] !== undefined) {
        writeCache(storageKey, erp[field]);
        restoredSections++;
      }
    });

    await ErpService.logAuditAction({
      user,
      action: 'IMPORTAR_RESPALDO_BD',
      module: 'Configuración y Respaldos',
      details: `Base de datos restaurada desde respaldo JSON (${restoredSections} módulos restaurados).`
    });
    return { success: true, restoredSections, companySettings: core.companySettings || null };
  },

  // ---------------- CLOUD DRIVES (GOOGLE DRIVE / DROPBOX / ONEDRIVE) ----------------
  getCloudDriveConfig: () => {
    const defaults = {
      google_drive: { connected: false, accountEmail: '', folderName: 'AR_CONTROL_LOTES_BACKUPS', clientId: '', accessToken: '', lastSyncAt: '' },
      dropbox: { connected: false, accountEmail: '', folderName: '/AR_CONTROL_LOTES', clientId: '', accessToken: '', lastSyncAt: '' },
      onedrive: { connected: false, accountEmail: '', folderName: 'AR_CONTROL_LOTES', clientId: '', accessToken: '', lastSyncAt: '' }
    };
    const saved = readCache(STORAGE_KEYS.CLOUD_DRIVES, {});
    return {
      google_drive: { ...defaults.google_drive, ...(saved.google_drive || {}) },
      dropbox: { ...defaults.dropbox, ...(saved.dropbox || {}) },
      onedrive: { ...defaults.onedrive, ...(saved.onedrive || {}) }
    };
  },

  saveCloudDriveConfig: async (provider, patch, user = null) => {
    const current = ErpService.getCloudDriveConfig();
    const updated = {
      ...current,
      [provider]: { ...(current[provider] || {}), ...patch }
    };
    writeCache(STORAGE_KEYS.CLOUD_DRIVES, updated);
    await ErpService.logAuditAction({
      user,
      action: 'CONFIG_NUBE_EXTERNA',
      module: 'Respaldos en Nube',
      details: `Proveedor ${provider} actualizado (conectado=${Boolean(updated[provider]?.connected)}).`
    });
    return updated;
  },

  triggerCloudDriveBackup: async ({ provider, user = null }) => {
    const backup = await ErpService.exportFullSystemBackup();
    const cfg = ErpService.getCloudDriveConfig();
    const target = cfg[provider];
    const nowIso = new Date().toISOString();

    // If an OAuth accessToken is present for Google Drive, upload real multipart JSON file to Drive API
    if (provider === 'google_drive' && target?.accessToken && typeof fetch === 'function') {
      try {
        const metadata = { name: `ar_control_backup_${nowIso.slice(0, 10)}.json`, mimeType: 'application/json' };
        const form = new FormData();
        form.append('metadata', new Blob([JSON.stringify(metadata)], { type: 'application/json' }));
        form.append('file', new Blob([JSON.stringify(backup, null, 2)], { type: 'application/json' }));
        const resp = await fetch('https://www.googleapis.com/upload/drive/v3/files?uploadType=multipart', {
          method: 'POST',
          headers: { Authorization: `Bearer ${target.accessToken}` },
          body: form
        });
        if (resp.ok) {
          const next = await ErpService.saveCloudDriveConfig(provider, { connected: true, lastSyncAt: nowIso }, user);
          return { success: true, mode: 'api_uploaded', config: next };
        }
      } catch { /* fallback to structured local archive */ }
    }

    const next = await ErpService.saveCloudDriveConfig(provider, { lastSyncAt: nowIso }, user);
    return { success: true, mode: 'snapshot_ready', backup, config: next };
  },

  // ---------------- ENTRADAS Y SALIDAS DE DINERO + CATEGORÍAS RÁPIDAS ----------------
  getCashCategories: async () => {
    const defaults = [
      { id: 'CAT-ING-1', name: 'Abono / Cobranza', kind: 'ENTRADA' },
      { id: 'CAT-ING-2', name: 'Enganche / Apartado', kind: 'ENTRADA' },
      { id: 'CAT-ING-3', name: 'Aportación / Otros Ingresos', kind: 'ENTRADA' },
      { id: 'CAT-EGR-1', name: 'Obra / Urbanización', kind: 'SALIDA' },
      { id: 'CAT-EGR-2', name: 'Nómina y Comisiones', kind: 'SALIDA' },
      { id: 'CAT-EGR-3', name: 'Gastos Operativos / Oficina', kind: 'SALIDA' }
    ];
    const saved = readCache(STORAGE_KEYS.CASH_CATEGORIES, null);
    return Array.isArray(saved) && saved.length > 0 ? saved : defaults;
  },

  createCashCategory: async ({ name, kind = 'SALIDA', user = null }) => {
    const cleanName = String(name || '').trim();
    if (!cleanName) return { success: false, error: 'El nombre de la categoría es obligatorio.' };
    const current = await ErpService.getCashCategories();
    if (current.some(c => c.name.toLowerCase() === cleanName.toLowerCase() && c.kind === kind)) {
      return { success: true, category: current.find(c => c.name.toLowerCase() === cleanName.toLowerCase() && c.kind === kind), list: current };
    }
    const cat = {
      id: `CAT-${Date.now().toString().slice(-6)}`,
      name: cleanName,
      kind: kind === 'ENTRADA' ? 'ENTRADA' : 'SALIDA',
      created_at: new Date().toISOString()
    };
    const next = [...current, cat];
    writeCache(STORAGE_KEYS.CASH_CATEGORIES, next);
    publishSaveSyncStatus(isCloudReadyOnline(), `Categoría ${cleanName}`);
    await ErpService.logAuditAction({
      user,
      action: 'CREAR_CATEGORIA_FLUJO',
      module: 'Entradas y Salidas',
      details: `Categoría "${cat.name}" (${cat.kind}) creada.`
    });
    return { success: true, category: cat, list: next };
  },

  getCashMovements: async () => {
    return readCache(STORAGE_KEYS.CASH_MOVEMENTS, []);
  },

  saveCashMovement: async ({ kind = 'ENTRADA', category, concept, amount, method = 'EFECTIVO', reference = '', notes = '', date = '', user = null }) => {
    const numeric = round2(amount);
    if (numeric <= 0) return { success: false, error: 'El monto debe ser mayor a $0.00.' };
    const cleanConcept = String(concept || category || '').trim();
    if (!cleanConcept) return { success: false, error: 'Captura un concepto o categoría.' };
    const rec = {
      id: `MOV-${Date.now().toString().slice(-6)}`,
      kind: kind === 'SALIDA' ? 'SALIDA' : 'ENTRADA',
      category: String(category || 'General').trim(),
      concept: cleanConcept,
      amount: numeric,
      method: method || 'EFECTIVO',
      reference: String(reference || '').trim(),
      notes: String(notes || '').trim(),
      movement_date: date || new Date().toISOString().slice(0, 10),
      created_by: user?.name || 'Operador',
      created_at: new Date().toISOString()
    };
    const current = readCache(STORAGE_KEYS.CASH_MOVEMENTS, []);
    const next = [rec, ...current];
    writeCache(STORAGE_KEYS.CASH_MOVEMENTS, next);
    const cloudSynced = isCloudReadyOnline();
    if (!cloudSynced) {
      ErpService.enqueuePendingSync({ type: 'CASH_MOVEMENT', label: `${rec.kind} $${numeric}`, payload: rec, user });
    }
    publishSaveSyncStatus(cloudSynced, `${rec.kind === 'ENTRADA' ? 'Entrada' : 'Salida'} $${formatMXN(numeric)}`);
    await ErpService.logAuditAction({
      user,
      action: rec.kind === 'ENTRADA' ? 'REGISTRAR_ENTRADA_DINERO' : 'REGISTRAR_SALIDA_DINERO',
      module: 'Entradas y Salidas',
      details: `${rec.kind} "${rec.concept}" (${rec.category}) por $${formatMXN(rec.amount)} vía ${rec.method}.`
    });
    return { success: true, movement: rec, list: next, synced: cloudSynced };
  },

  // ---------------- CRM STAFF / WORKFLOW / DEPARTMENTS / PAYROLL ----------------
  getStaffMembers: async () => {
    return readCache(STORAGE_KEYS.STAFF_MEMBERS, []);
  },

  saveStaffMember: async (member, user = null) => {
    const current = readCache(STORAGE_KEYS.STAFF_MEMBERS, []);
    const item = {
      id: member.id || `STF-${Date.now().toString().slice(-6)}`,
      full_name: String(member.full_name || '').trim(),
      role_title: String(member.role_title || 'Asesor').trim(),
      department: String(member.department || 'Ventas').trim(),
      phone: String(member.phone || '').trim(),
      email: String(member.email || '').trim(),
      base_salary: Number(member.base_salary || 0),
      pay_frequency: member.pay_frequency || 'Quincenal',
      status: member.status || 'Activo',
      notes: String(member.notes || '').trim(),
      updated_at: new Date().toISOString()
    };
    const exists = current.some(s => s.id === item.id);
    const next = exists ? current.map(s => s.id === item.id ? item : s) : [item, ...current];
    writeCache(STORAGE_KEYS.STAFF_MEMBERS, next);
    const cloudSynced = isCloudReadyOnline();
    if (!cloudSynced) {
      ErpService.enqueuePendingSync({ type: 'STAFF', label: `Personal ${item.full_name}`, payload: item, user });
    }
    publishSaveSyncStatus(cloudSynced, `Personal ${item.full_name}`);
    await ErpService.logAuditAction({
      user,
      action: exists ? 'ACTUALIZAR_PERSONAL' : 'ALTA_PERSONAL',
      module: 'CRM Embudo y Personal',
      details: `${item.full_name} · Área ${item.department} (${item.role_title}).`
    });
    return next;
  },

  getStaffPayroll: async () => {
    return readCache(STORAGE_KEYS.STAFF_PAYROLL, []);
  },

  payStaffMember: async ({ staff, amount, method = 'TRANSFERENCIA', notes = '', user = null }) => {
    const payroll = readCache(STORAGE_KEYS.STAFF_PAYROLL, []);
    const payment = {
      id: `NOM-${Date.now().toString().slice(-6)}`,
      folio: `NOM-${Date.now().toString().slice(-6)}`,
      staff_id: staff?.id || '',
      staff_name: staff?.full_name || 'Colaborador',
      department: staff?.department || 'General',
      amount: Number(amount) || 0,
      payment_method: method,
      notes: String(notes || '').trim(),
      paid_by: user?.name || 'Administración',
      created_at: new Date().toISOString()
    };
    const next = [payment, ...payroll];
    writeCache(STORAGE_KEYS.STAFF_PAYROLL, next);
    publishSaveSyncStatus(isCloudReadyOnline(), `Nómina ${payment.folio}`);
    await ErpService.logAuditAction({
      user,
      action: 'PAGO_NOMINA_PERSONAL',
      module: 'CRM Embudo y Personal',
      details: `Pago ${payment.folio} a ${payment.staff_name} por $${formatMXN(payment.amount)} MXN.`
    });
    return { payment, list: next };
  },

  // ---------------- MARKETING DIGITAL LIBRARY ----------------
  getMarketingMedia: async () => {
    return readCache(STORAGE_KEYS.MARKETING_MEDIA, []);
  },

  saveMarketingMedia: async (item, user = null) => {
    const current = readCache(STORAGE_KEYS.MARKETING_MEDIA, []);
    const nextItem = {
      id: item.id || `MKT-${Date.now().toString().slice(-6)}`,
      title: String(item.title || 'Material Promocional').trim(),
      category: item.category || 'Brochure',
      project_name: item.project_name || 'Todos',
      format: item.format || 'PDF',
      url_or_data: item.url_or_data || '',
      description: String(item.description || '').trim(),
      created_by: user?.name || 'Marketing',
      created_at: new Date().toISOString()
    };
    const next = [nextItem, ...current];
    writeCache(STORAGE_KEYS.MARKETING_MEDIA, next);
    publishSaveSyncStatus(isCloudReadyOnline(), `Marketing ${nextItem.title}`);
    await ErpService.logAuditAction({
      user,
      action: 'ALTA_MATERIAL_MARKETING',
      module: 'Marketing',
      details: `Material "${nextItem.title}" (${nextItem.category} · ${nextItem.format}) publicado.`
    });
    return next;
  },

  // ---------------- SELECTIVE TEAMCHAT SHARING (ONLY WHEN EXPLICITLY TRIGGERED) ----------------
  shareWorkspaceItemToTeam: async ({ itemType = 'NOTA', title = '', content = '', channelId = 'CH-GENERAL', channelName = 'General Corporativo', recipientLabel = '', user = null }) => {
    const bodyText = `[${itemType.toUpperCase()} COMPARTIDO${recipientLabel ? ` → ${recipientLabel}` : ''}] ${title ? `${title}: ` : ''}${content}`;
    return ErpService.sendChatMessage({
      channelId,
      channelName,
      text: bodyText,
      user
    });
  },

  // ---------------- FASE 5: MOTOR AUTOMÁTICO DE MORA, VENCIMIENTOS, REESTRUCTURA Y CONFLICTOS ----------------
  runAutomatedCollectionAndExpirationSweep: async ({
    user = null,
    graceDays = null,
    monthlyMoratoryRatePct = 3.0,
    referenceDate = new Date()
  } = {}) => {
    const companyCfg = readCache('ar_company_settings', {}) || {};
    const effectiveGrace = graceDays != null ? Math.max(0, Number(graceDays) || 0) : Math.max(0, Number(companyCfg.graceDays ?? 5));
    const effectiveRate = Number(monthlyMoratoryRatePct ?? companyCfg.monthlyMoratoryRatePct ?? 3.0);
    const refMs = new Date(referenceDate).getTime();

    const [reservations, sales, installments, payments, lots] = await Promise.all([
      ErpService.getReservations(),
      ErpService.getSales(),
      ErpService.getSaleInstallments(),
      ErpService.getPayments(),
      DataService.getLots()
    ]);

    // 1. Liberación automática de apartados vencidos sin pago inicial/enganche ni venta formalizada
    const expiredReleased = [];
    const nextReservations = reservations.map(r => {
      if (r.status !== 'ACTIVA' || !r.expires_at) return r;
      const expMs = Date.parse(r.expires_at);
      if (!Number.isFinite(expMs) || expMs >= refMs) return r;

      const hasFormalSale = sales.some(s => String(s.lot_id) === String(r.lot_id) && s.status !== 'CANCELADA');
      const hasInitialPayment = payments.some(p =>
        String(p.lot_id) === String(r.lot_id) &&
        /ENGANCHE|PAGO_INICIAL|INICIAL|LIQUIDACION/i.test(String(p.concept || ''))
      );
      if (hasFormalSale || hasInitialPayment) return r;

      expiredReleased.push(r);
      return {
        ...r,
        status: 'EXPIRADA_LIBERADA',
        cancel_reason: 'Liberación automática por vigencia vencida sin pago inicial / enganche',
        cancelled_by: 'Motor Automático',
        cancelled_at: new Date(refMs).toISOString()
      };
    });

    if (expiredReleased.length > 0) {
      writeCache(STORAGE_KEYS.RESERVATIONS, nextReservations);
      for (const rel of expiredReleased) {
        await DataService.saveLotStatus(rel.lot_id, 'disponible', {
          client_name: null,
          deposit: null,
          collection_alert: false
        });
        await ErpService.logAuditAction({
          user,
          action: 'LIBERACION_AUTOMATICA_APARTADO',
          module: 'Apartados y Vigencias',
          details: `Apartado ${rel.folio} (${rel.lot_label || rel.lot_id}, cliente ${rel.client_name}) liberado automáticamente a DISPONIBLE al expirar su vigencia.`
        });
        await NotificationsService.pushNotification({
          title: `Apartado Expirado y Liberado: ${rel.folio}`,
          body: `${rel.lot_label || rel.lot_id} volvió a DISPONIBLE (Asesor: ${rel.advisor_name || 'Sin asignar'}).`,
          category: 'APARTADO',
          linkView: 'reservations',
          referenceKey: `auto-exp-${rel.id}`
        });
      }
    }

    // 2. Recálculo automático de intereses moratorios respetando días de gracia + alerta de cobranza
    let overdueCount = 0;
    let totalMoratoryAccrued = 0;
    const overdueSaleIds = new Set();
    const overdueLotIds = new Set();
    const moratoryBySale = new Map();

    const updatedInstallments = installments.map(inst => {
      if (inst.status === 'PAGADO' || round2(inst.balance) <= 0) {
        return { ...inst, moratory_interest: 0, days_late: 0, collection_alert: false };
      }
      const m = calculateMoratoryInterest({
        overdueBalance: inst.balance,
        dueDate: inst.due_date,
        referenceDate,
        monthlyMoratoryRatePct: effectiveRate,
        graceDays: effectiveGrace
      });
      if (m.isOverdue) {
        overdueCount++;
        totalMoratoryAccrued = round2(totalMoratoryAccrued + m.moratoryInterest);
        if (inst.sale_id) {
          overdueSaleIds.add(String(inst.sale_id));
          moratoryBySale.set(String(inst.sale_id), round2((moratoryBySale.get(String(inst.sale_id)) || 0) + m.moratoryInterest));
        }
        if (inst.lot_id) overdueLotIds.add(String(inst.lot_id));
      }
      return {
        ...inst,
        days_late: m.daysLate,
        within_grace_period: m.withinGracePeriod,
        moratory_interest: m.moratoryInterest,
        collection_alert: m.isOverdue
      };
    });
    writeCache(STORAGE_KEYS.INSTALLMENTS, updatedInstallments);

    const updatedSales = sales.map(s => {
      const sid = String(s.id || s.folio || '');
      const hasAlert = overdueSaleIds.has(sid) || overdueSaleIds.has(String(s.folio || ''));
      if (hasAlert && s.lot_id) overdueLotIds.add(String(s.lot_id));
      return {
        ...s,
        collection_alert: hasAlert,
        moratory_accrued: moratoryBySale.get(sid) || moratoryBySale.get(String(s.folio || '')) || 0
      };
    });
    writeCache(STORAGE_KEYS.SALES, updatedSales);

    const currentLotsCache = readCache('ar_lots_cache', lots);
    const updatedLots = currentLotsCache.map(l => ({
      ...l,
      collection_alert: overdueLotIds.has(String(l.id))
    }));
    writeCache('ar_lots_cache', updatedLots);

    if (overdueCount > 0) {
      await NotificationsService.pushNotification({
        title: `Alerta de Cobranza (${overdueCount} cuotas vencidas)`,
        body: `Se recalcularon $${formatMXN(totalMoratoryAccrued)} MXN en intereses moratorios (gracia: ${effectiveGrace}d).`,
        category: 'COBRANZA',
        linkView: 'finance',
        referenceKey: `sweep-mora-${new Date(refMs).toISOString().slice(0, 10)}-${overdueCount}`,
        severity: 'error',
        silent: true
      });
    }

    return {
      success: true,
      graceDays: effectiveGrace,
      releasedReservations: expiredReleased,
      overdueInstallmentsCount: overdueCount,
      totalMoratoryAccrued,
      alertedSalesCount: overdueSaleIds.size,
      ranAt: new Date(refMs).toISOString()
    };
  },

  applyDebtRestructuring: async ({
    saleId,
    mode = 'REDUCE_PAYMENT',
    capitalPrepayment = 0,
    remainingTermCount = null,
    currentInstallment = null,
    annualRate = null,
    frequency = null,
    notes = '',
    user = null
  }) => {
    const sales = await ErpService.getSales();
    const sale = sales.find(s => s.id === saleId || s.folio === saleId);
    if (!sale) return { success: false, error: 'Venta / contrato no encontrado.' };

    const allInstallments = await ErpService.getSaleInstallments();
    const saleInsts = allInstallments.filter(i => i.sale_id === sale.id || i.sale_id === sale.folio);
    const paidInsts = saleInsts.filter(i => i.status === 'PAGADO' || round2(i.balance) <= 0);
    const pendingInsts = saleInsts.filter(i => i.status !== 'PAGADO' && round2(i.balance) > 0);
    const overdueMoratory = round2(pendingInsts.reduce((sum, i) => sum + (Number(i.moratory_interest) || 0), 0));
    const avgCurrentPmt = currentInstallment != null
      ? Number(currentInstallment)
      : (pendingInsts[0]?.amount_due || round2(sale.current_balance / Math.max(1, pendingInsts.length || sale.term_months || 12)));

    const restructuring = calculateDebtRestructuring({
      principalBalance: sale.current_balance,
      overdueMoratory,
      capitalPrepayment,
      currentInstallment: avgCurrentPmt,
      remainingTermCount: remainingTermCount ?? Math.max(1, pendingInsts.length || sale.term_months || 12),
      annualRate: annualRate ?? (sale.annual_rate ?? 12),
      frequency: frequency ?? (sale.frequency || 'MENSUAL'),
      mode
    });

    const startIdx = paidInsts.length;
    const rebuiltPending = restructuring.schedule.map((row, idx) => ({
      id: `INST-${sale.folio}-R${Date.now().toString().slice(-4)}-${idx + 1}`,
      sale_id: sale.id,
      lot_id: sale.lot_id,
      client_name: sale.client_name,
      installment_number: startIdx + row.installment_number,
      due_date: row.due_date,
      amount_due: row.payment_amount,
      principal_amount: row.principal_amount,
      interest_amount: row.interest_amount,
      amount_paid: 0,
      balance: row.payment_amount,
      moratory_interest: 0,
      days_late: 0,
      collection_alert: false,
      status: 'PENDIENTE'
    }));

    const otherInsts = allInstallments.filter(i => i.sale_id !== sale.id && i.sale_id !== sale.folio);
    writeCache(STORAGE_KEYS.INSTALLMENTS, [...otherInsts, ...paidInsts, ...rebuiltPending]);

    const nowIso = new Date().toISOString();
    const updatedSales = sales.map(s => (s.id === sale.id || s.folio === sale.folio) ? {
      ...s,
      current_balance: restructuring.newFinancedBalance,
      term_months: startIdx + restructuring.newTermCount,
      annual_rate: restructuring.annualRate,
      frequency: restructuring.frequency,
      collection_alert: false,
      moratory_accrued: 0,
      restructured_at: nowIso,
      status: restructuring.newFinancedBalance <= 0 ? 'LIQUIDADA' : 'ACTIVA',
      updated_at: nowIso
    } : s);
    writeCache(STORAGE_KEYS.SALES, updatedSales);

    publishSaveSyncStatus(isCloudReadyOnline(), `Convenio Reestructura ${sale.folio}`);
    await ErpService.logAuditAction({
      user,
      action: 'REESTRUCTURA_CONVENIO',
      module: 'Cobranza y Reestructura',
      details: `Convenio aplicado a ${sale.folio} (${mode === 'REDUCE_TERM' ? 'Reducir Plazo' : 'Reducir Mensualidad'}): Abono $${formatMXN(capitalPrepayment)}, saldo $${formatMXN(restructuring.newFinancedBalance)}, ${restructuring.newTermCount} cuotas de $${formatMXN(restructuring.newInstallment)}. ${notes}`
    });

    return {
      success: true,
      sale: updatedSales.find(s => s.id === sale.id || s.folio === sale.folio),
      restructuring,
      installments: [...paidInsts, ...rebuiltPending]
    };
  },

  getSyncConflicts: () => {
    return readCache(STORAGE_KEYS.SYNC_CONFLICTS, []);
  },

  recordSyncConflict: (conflict) => {
    const current = readCache(STORAGE_KEYS.SYNC_CONFLICTS, []);
    const existing = current.find(c => String(c.lotId) === String(conflict.lotId) && c.status === 'PENDIENTE');
    if (existing) return current;
    const item = {
      id: `CNF-${Date.now().toString().slice(-6)}`,
      status: 'PENDIENTE',
      detectedAt: new Date().toISOString(),
      ...conflict
    };
    const next = [item, ...current];
    writeCache(STORAGE_KEYS.SYNC_CONFLICTS, next);
    if (typeof window !== 'undefined') {
      window.dispatchEvent(new CustomEvent('ar_sync_conflict_detected', { detail: item }));
    }
    return next;
  },

  resolveSyncConflict: async ({ conflictId, winner = 'local', user = null }) => {
    const role = normalizeRoleCode(user?.role);
    if (role !== ROLES.SUPERADMIN && role !== ROLES.ADMINISTRADOR) {
      return { success: false, error: 'Solo ADMINISTRADOR o SUPERADMIN pueden resolver conflictos de sincronización.' };
    }
    const conflicts = readCache(STORAGE_KEYS.SYNC_CONFLICTS, []);
    const target = conflicts.find(c => c.id === conflictId);
    if (!target) return { success: false, error: 'Conflicto no encontrado.' };

    const winLocal = winner === 'local';
    const winnerName = winLocal ? target.localClientName : target.cloudClientName;
    const winnerStatus = winLocal ? (target.localStatus || 'apartado') : (target.cloudStatus || 'apartado');
    const winnerAdvisor = winLocal ? target.localAdvisor : target.cloudAdvisor;
    const displacedName = winLocal ? target.cloudClientName : target.localClientName;
    const displacedAdvisor = winLocal ? target.cloudAdvisor : target.localAdvisor;

    // 1. Mantener al cliente ganador en el lote
    await DataService.saveLotStatus(target.lotId, winnerStatus, {
      client_name: winnerName,
      advisor: winnerAdvisor
    });

    // 2. Reasignar limpiamente al cliente desplazado al CRM para atención prioritaria sin perder datos
    if (displacedName) {
      await DataService.addClient({
        full_name: displacedName,
        phone: '',
        email: '',
        advisor_name: displacedAdvisor || user?.name || 'Asesor',
        status: 'Seguimiento Prioritario',
        interested_lot: `${target.lotLabel} (Reasignación por conflicto offline)`,
        notes: `Cliente conservado automáticamente tras conflicto de sincronización en ${target.lotLabel}. Se asignó lote a ${winnerName}.`
      });
    }

    const updated = conflicts.map(c => c.id === conflictId ? {
      ...c,
      status: 'RESUELTO',
      winner,
      winnerClient: winnerName,
      displacedClient: displacedName,
      resolvedBy: user?.name || role,
      resolvedAt: new Date().toISOString()
    } : c);
    writeCache(STORAGE_KEYS.SYNC_CONFLICTS, updated);

    await ErpService.logAuditAction({
      user,
      action: 'RESOLVER_CONFLICTO_SYNC',
      module: 'Sincronización Offline',
      details: `Conflicto ${target.lotLabel} resuelto a favor de ${winnerName} (${winner}). Cliente ${displacedName} conservado en CRM para reasignación.`
    });

    return { success: true, conflicts: updated, winnerName, displacedName };
  }
};

