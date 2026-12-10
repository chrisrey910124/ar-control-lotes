import { supabase, isSupabaseConfigured, DataService, INITIAL_PROJECTS } from './supabaseClient.js';
import { calculateAmortization, calculateMoratoryInterest, round2, formatMXN } from './financialEngine.js';
import { canPerformAction, MODULES } from './permissions.js';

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
  RECORD_DOCS: 'ar_erp_record_documents_cache'
};

export function getDeviceContext() {
  if (typeof window === 'undefined') {
    return {
      platform: 'Web',
      device_type: 'Escritorio',
      orientation: 'Horizontal',
      resolution: '1280x720',
      viewport: '1280x720',
      summary: 'Web · Escritorio · Horizontal · 1280x720'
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
  return {
    platform: 'Web',
    device_type: deviceType,
    orientation,
    resolution,
    viewport,
    summary: `Web · ${deviceType} · ${orientation} · ${resolution}`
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

const DEFAULT_RESERVATIONS = [
  {
    id: 'RES-2026-001',
    folio: 'RES-2026-001',
    lot_id: 'LOT-A02',
    lot_label: 'MZA-A Lote 02',
    project_name: 'Residencial Campestre Los Encinos',
    client_id: 'CLI-001',
    client_name: 'Dr. Roberto Méndez',
    advisor_name: 'ChrisRey91',
    amount: 10000,
    payment_method: 'TRANSFERENCIA',
    status: 'ACTIVA',
    created_at: new Date(Date.now() - 2 * 86400000).toISOString(),
    expires_at: new Date(Date.now() + 13 * 86400000).toISOString()
  },
  {
    id: 'RES-2026-002',
    folio: 'RES-2026-002',
    lot_id: 'LOT-C02',
    lot_label: 'MZA-C Lote 02',
    project_name: 'Residencial Campestre Los Encinos',
    client_id: 'CLI-003',
    client_name: 'Mtro. Héctor Salgado',
    advisor_name: 'ChrisRey91',
    amount: 25000,
    payment_method: 'TRANSFERENCIA',
    status: 'ACTIVA',
    created_at: new Date(Date.now() - 5 * 86400000).toISOString(),
    expires_at: new Date(Date.now() + 10 * 86400000).toISOString()
  }
];

const DEFAULT_SALES = [
  {
    id: 'VTA-2026-001',
    folio: 'VTA-2026-001',
    lot_id: 'LOT-A03',
    lot_label: 'MZA-A Lote 03',
    project_name: 'Residencial Campestre Los Encinos',
    client_id: 'CLI-002',
    client_name: 'Arq. Mariana Silva',
    advisor_name: 'ChrisRey91',
    sale_price: 325000,
    down_payment: 325000,
    financed_balance: 0,
    current_balance: 0,
    term_months: 1,
    frequency: 'MENSUAL',
    annual_rate: 0,
    status: 'LIQUIDADA',
    sale_date: '2026-09-15'
  },
  {
    id: 'VTA-2026-002',
    folio: 'VTA-2026-002',
    lot_id: 'LOT-A07',
    lot_label: 'MZA-A Lote 07',
    project_name: 'Residencial Campestre Los Encinos',
    client_id: 'CLI-004',
    client_name: 'Lic. Fernando Garza',
    advisor_name: 'ChrisRey91',
    sale_price: 275000,
    down_payment: 55000,
    financed_balance: 220000,
    current_balance: 185000,
    term_months: 24,
    frequency: 'MENSUAL',
    annual_rate: 12,
    status: 'ACTIVA',
    sale_date: '2026-08-30'
  }
];

const DEFAULT_INSTALLMENTS = [
  {
    id: 'INST-101',
    sale_id: 'VTA-2026-002',
    lot_id: 'LOT-A07',
    client_name: 'Lic. Fernando Garza',
    installment_number: 1,
    due_date: '2026-09-30',
    amount_due: 10356.16,
    principal_amount: 8156.16,
    interest_amount: 2200.00,
    amount_paid: 10356.16,
    balance: 0,
    status: 'PAGADO'
  },
  {
    id: 'INST-102',
    sale_id: 'VTA-2026-002',
    lot_id: 'LOT-A07',
    client_name: 'Lic. Fernando Garza',
    installment_number: 2,
    due_date: '2026-10-30',
    amount_due: 10356.16,
    principal_amount: 8237.72,
    interest_amount: 2118.44,
    amount_paid: 0,
    balance: 10356.16,
    status: 'PENDIENTE'
  },
  {
    id: 'INST-103',
    sale_id: 'VTA-2026-002',
    lot_id: 'LOT-A07',
    client_name: 'Lic. Fernando Garza',
    installment_number: 3,
    due_date: '2026-11-30',
    amount_due: 10356.16,
    principal_amount: 8320.10,
    interest_amount: 2036.06,
    amount_paid: 0,
    balance: 10356.16,
    status: 'PENDIENTE'
  }
];

const DEFAULT_PAYMENTS = [
  {
    id: 'PAY-001',
    folio: 'REC-1024',
    sale_id: 'VTA-2026-002',
    installment_id: 'INST-101',
    lot_id: 'LOT-A07',
    lot_label: 'MZA-A Lote 07',
    client_name: 'Lic. Fernando Garza',
    concept: 'Mensualidad 01/24',
    payment_method: 'Transferencia Bancaria SPEI',
    bank_reference: 'SPEI-889120',
    amount: 10356.16,
    moratory_paid: 0,
    previous_balance: 195356.16,
    new_balance: 185000.00,
    payment_date: new Date().toISOString(),
    cashier_name: 'Ana Sofía Caja'
  },
  {
    id: 'PAY-002',
    folio: 'REC-1023',
    sale_id: 'VTA-2026-001',
    lot_id: 'LOT-A03',
    lot_label: 'MZA-A Lote 03',
    client_name: 'Arq. Mariana Silva',
    concept: 'Liquidación Contado',
    payment_method: 'Transferencia Bancaria SPEI',
    bank_reference: 'SPEI-442119',
    amount: 325000.00,
    moratory_paid: 0,
    previous_balance: 325000.00,
    new_balance: 0,
    payment_date: '2026-09-15T12:00:00Z',
    cashier_name: 'Ana Sofía Caja'
  }
];

const DEFAULT_VENDORS = [
  { id: 'VEN-01', name: 'Constructora Vial del Norte S.A.', rfc: 'CVN180412AB1', category: 'Pavimentación y Calles', phone: '+52 81 8000 1122', contact: 'Ing. Arturo Salinas' },
  { id: 'VEN-02', name: 'Redes Hidráulicas e Infraestructura', rfc: 'RHI200901CD4', category: 'Agua y Drenaje', phone: '+52 81 8000 3344', contact: 'Arq. Lorena Garza' },
  { id: 'VEN-03', name: 'Electrificación Subterránea MX', rfc: 'ESM191120EF7', category: 'Red Eléctrica', phone: '+52 81 8000 5566', contact: 'Ing. Pablo Ortiz' }
];

const DEFAULT_EXPENSES = [
  { id: 'EXP-01', project_name: 'Residencial Campestre Los Encinos', stage: 'Etapa 1', vendor_name: 'Constructora Vial del Norte S.A.', category: 'Calles y Guarniciones', concept: 'Terracerías y carpeta asfáltica Av. Principal', budgeted_amount: 1450000, actual_amount: 1380000, expense_date: '2026-09-20', status: 'PAGADO' },
  { id: 'EXP-02', project_name: 'Residencial Campestre Los Encinos', stage: 'Etapa 1', vendor_name: 'Redes Hidráulicas e Infraestructura', category: 'Agua y Drenaje', concept: 'Red de agua potable y tomas domiciliarias MZA A/B', budgeted_amount: 820000, actual_amount: 845000, expense_date: '2026-10-05', status: 'PAGADO' }
];

const DEFAULT_URBANIZATION = [
  { id: 'URB-01', project_name: 'Residencial Campestre Los Encinos', stage: 'Etapa 1', work_area: 'Calles y Vialidades', progress_pct: 88, budgeted_cost: 1450000, spent_cost: 1380000, supervisor: 'Ing. Marcos Reyes', updated_at: '2026-10-18' },
  { id: 'URB-02', project_name: 'Residencial Campestre Los Encinos', stage: 'Etapa 1', work_area: 'Agua Potable', progress_pct: 95, budgeted_cost: 450000, spent_cost: 440000, supervisor: 'Arq. Lorena Garza', updated_at: '2026-10-18' },
  { id: 'URB-03', project_name: 'Residencial Campestre Los Encinos', stage: 'Etapa 1', work_area: 'Drenaje Sanitario', progress_pct: 90, budgeted_cost: 370000, spent_cost: 405000, supervisor: 'Arq. Lorena Garza', updated_at: '2026-10-18' },
  { id: 'URB-04', project_name: 'Residencial Campestre Los Encinos', stage: 'Etapa 1', work_area: 'Luz / Electrificación', progress_pct: 72, budgeted_cost: 680000, spent_cost: 490000, supervisor: 'Ing. Pablo Ortiz', updated_at: '2026-10-18' },
  { id: 'URB-05', project_name: 'Residencial Campestre Los Encinos', stage: 'Etapa 1', work_area: 'Áreas Verdes y Casa Club', progress_pct: 64, budgeted_cost: 520000, spent_cost: 330000, supervisor: 'Arq. Mariana Silva', updated_at: '2026-10-18' }
];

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

const DEFAULT_DEEDING = [
  {
    id: 'DEED-01',
    sale_id: 'VTA-2026-001',
    lot_id: 'LOT-A03',
    lot_label: 'MZA-A Lote 03',
    client_name: 'Arq. Mariana Silva',
    deed_status: 'EN_NOTARIA',
    notary_name: 'Notaría Pública No. 14',
    delivery_status: 'ENTREGADO',
    delivery_date: '2026-09-28',
    notes: 'Escritura en firma y lote entregado físicamente con mojoneras.'
  },
  {
    id: 'DEED-02',
    sale_id: 'VTA-2026-002',
    lot_id: 'LOT-A07',
    lot_label: 'MZA-A Lote 07',
    client_name: 'Lic. Fernando Garza',
    deed_status: 'PENDIENTE_LIQUIDACION',
    notary_name: 'Por asignar',
    delivery_status: 'PROGRAMADA',
    delivery_date: '2026-11-15',
    notes: 'Entrega física programada tras cubrir 3ra mensualidad.'
  }
];

export const ErpService = {
  // ---------------- AUDIT LOG (INMUTABLE + CONTEXTO DE DISPOSITIVO) ----------------
  logAuditAction: async ({ user, action, module, details, reason = null }) => {
    const dev = getDeviceContext();
    const cleanDetails = reason ? `${details} | Motivo: ${reason}` : details;
    const entry = {
      id: `AUD-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
      timestamp: new Date().toISOString().replace('T', ' ').slice(0, 19),
      user: user ? `${user.name} (${user.role})` : 'Sistema',
      action,
      module,
      details: cleanDetails,
      reason: reason || null,
      device_context: dev,
      ip: dev.summary,
      immutable: true
    };
    const current = readCache(STORAGE_KEYS.AUDIT, []);
    writeCache(STORAGE_KEYS.AUDIT, [entry, ...current].slice(0, 300));

    if (isSupabaseConfigured()) {
      try {
        await supabase.from('audit_logs').insert([{
          actor_name: entry.user,
          action_code: action,
          module_code: module,
          details: `[Dispositivo: ${dev.summary}] ${cleanDetails}`
        }]);
      } catch { /* fallback already cached */ }
    }
    return entry;
  },

  getAuditLogs: async () => {
    const local = readCache(STORAGE_KEYS.AUDIT, []);
    if (isSupabaseConfigured()) {
      try {
        const { data, error } = await supabase.from('audit_logs').select('*').order('created_at', { ascending: false }).limit(150);
        if (!error && data && data.length > 0) {
          const remoteMapped = data.map(r => {
            const parsed = parseDeviceFromDetails(r.details || JSON.stringify(r.new_data || {}));
            return {
              id: r.id,
              timestamp: (r.created_at || '').replace('T', ' ').slice(0, 19),
              user: r.actor_name || r.user_id || 'Sistema',
              action: r.action_code || r.action || 'EVENTO',
              module: r.module_code || r.table_name || 'Sistema',
              details: parsed.cleanDetails,
              ip: parsed.deviceSummary || r.ip_address || 'Supabase',
              immutable: true
            };
          });
          // Combinar eventos locales recientes no presentes aún en respuesta remota
          const seen = new Set(remoteMapped.map(x => `${x.timestamp.slice(0, 16)}::${x.action}::${x.details}`));
          const extraLocal = local.filter(l => !seen.has(`${(l.timestamp || '').slice(0, 16)}::${l.action}::${l.details}`));
          return [...extraLocal, ...remoteMapped].slice(0, 250);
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
    let projectObj = existingProjects.find(p => p.name === projectName) || existingProjects[0] || INITIAL_PROJECTS[0];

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
        project_code: projectObj.code || 'ENC-01',
        project_name: projectName,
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
        advisor: user?.name || 'ChrisRey91'
      };
    });

    // Evitar duplicados por block + lot_number dentro del mismo proyecto
    const merged = [...currentLots];
    newLotsNormalized.forEach(nl => {
      const existingIdx = merged.findIndex(
        el => el.block === nl.block && String(el.lot_number) === String(nl.lot_number)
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
      details: `Importados ${rows.length} lotes en proyecto "${projectName}".`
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
      area_m2: lot.area || lot.area_m2 || 200,
      client_id: client?.id || null,
      client_name: client?.full_name || params.clientName || 'Prospecto General',
      advisor_name: user?.name || 'ChrisRey91',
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

    if (isSupabaseConfigured()) {
      try {
        await supabase.from('quotations').insert([{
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
      } catch { /* fallback */ }
    }

    const list = [record, ...readCache(STORAGE_KEYS.QUOTATIONS, [])];
    writeCache(STORAGE_KEYS.QUOTATIONS, list);
    await ErpService.logAuditAction({
      user,
      action: 'CREAR_COTIZACION',
      module: 'Cotizaciones',
      details: `Cotización ${folio} para ${record.lot_label} (${record.client_name}) por $${formatMXN(record.final_price)}.`
    });
    return record;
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
      advisorName: user?.name || 'ChrisRey91',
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
      project_name: lot.project_name || 'Residencial Campestre Los Encinos',
      client_id: client?.id || 'CLI-NEW',
      client_name: client?.full_name || 'Cliente Nuevo',
      advisor_name: user?.name || 'ChrisRey91',
      amount: round2(amount),
      payment_method: paymentMethod || 'TRANSFERENCIA',
      status: 'ACTIVA',
      created_at: new Date().toISOString(),
      expires_at: expiresAt
    };
    const current = readCache(STORAGE_KEYS.RESERVATIONS, DEFAULT_RESERVATIONS);
    writeCache(STORAGE_KEYS.RESERVATIONS, [record, ...current]);

    await ErpService.logAuditAction({
      user,
      action: 'APARTADO_LOTE',
      module: 'Apartados',
      details: `Apartado ${folio} en ${record.lot_label} por $${formatMXN(record.amount)} (${record.client_name}).`
    });

    return { success: true, reservation: record, source: res.source };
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
  getSales: async () => {
    const cached = readCache(STORAGE_KEYS.SALES, DEFAULT_SALES);
    if (isSupabaseConfigured()) {
      try {
        const { data, error } = await supabase.from('sales').select('*').order('created_at', { ascending: false });
        if (!error && data && data.length > 0) {
          writeCache(STORAGE_KEYS.SALES, data);
          return data;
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
    const cached = readCache(STORAGE_KEYS.COMMISSIONS, [
      { id: 'COM-01', folio: 'COM-2026-001', sale_id: 'VTA-2026-001', advisor_name: 'ChrisRey91', lot_label: 'MZA-A Lote 03', base_amount: 325000, rate_pct: 4.0, commission_amount: 13000, status: 'PAGADA' },
      { id: 'COM-02', folio: 'COM-2026-002', sale_id: 'VTA-2026-002', advisor_name: 'ChrisRey91', lot_label: 'MZA-A Lote 07', base_amount: 275000, rate_pct: 4.0, commission_amount: 11000, status: 'PENDIENTE' }
    ]);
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

    const saleRecord = {
      id: saleFolio,
      folio: saleFolio,
      lot_id: lot.id,
      lot_label: `${lot.block} Lote ${lot.lot_number}`,
      project_name: lot.project_name || 'Residencial Campestre Los Encinos',
      client_id: client?.id || 'CLI-GEN',
      client_name: client?.full_name || 'Cliente Formalizado',
      advisor_name: user?.name || 'ChrisRey91',
      sale_price: plan.finalPrice,
      down_payment: plan.downPaymentAmount,
      financed_balance: plan.financedBalance,
      current_balance: plan.financedBalance,
      term_months: plan.termCount,
      frequency: plan.frequency,
      annual_rate: plan.annualRate,
      status: plan.financedBalance <= 0 ? 'LIQUIDADA' : 'ACTIVA',
      sale_date: new Date().toISOString().slice(0, 10)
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

    // Generar comisión en advisor_commissions
    const commissionAmt = round2(plan.finalPrice * (commissionRatePct / 100));
    const commRecord = {
      id: `COM-${Date.now().toString().slice(-6)}`,
      folio: `COM-${saleFolio}`,
      sale_id: saleFolio,
      advisor_name: user?.name || 'ChrisRey91',
      lot_label: saleRecord.lot_label,
      base_amount: plan.finalPrice,
      rate_pct: commissionRatePct,
      commission_amount: commissionAmt,
      status: 'PENDIENTE'
    };
    const allComms = [commRecord, ...(await ErpService.getCommissions())];
    writeCache(STORAGE_KEYS.COMMISSIONS, allComms);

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

    return { success: true, source: rpcSource, sale: saleRecord, installments: newInstallments, commission: commRecord };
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
      cashier_name: user?.name || 'Caja'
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

    return {
      success: true,
      source: rpcSource,
      payment: paymentRecord,
      receipt: {
        folio: paymentRecord.folio,
        date: new Date(paymentRecord.payment_date).toLocaleString('es-MX'),
        clientName: paymentRecord.client_name,
        lotNumber: paymentRecord.lot_label,
        projectName: sale?.project_name || 'Residencial Campestre Los Encinos',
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
    if (isSupabaseConfigured()) {
      try { await supabase.from('expenses').insert([record]); } catch { /* fallback */ }
    }
    const list = [record, ...(await ErpService.getExpenses())];
    writeCache(STORAGE_KEYS.EXPENSES, list);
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
            uploaded_by: d.uploaded_by || 'Supabase'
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

  queryEnterpriseAi: async ({ question, user, confirmedAction = false }) => {
    if (!canPerformAction(user, MODULES.AI_ASSISTANT, 'view')) {
      return { reply: 'Acceso denegado: tu rol actual no tiene permisos para consultar el Asistente de IA.', requiresConfirmation: false };
    }

    const q = (question || '').toLowerCase();
    const data = await ErpService.computeExecutiveAnalytics();

    // Detección de intención de modificación de datos (EXIGE confirmación humana explícita)
    const isMutationRequest = ['cambiar', 'apartar', 'vender', 'eliminar', 'borrar', 'liquidar', 'marcar'].some(k => q.includes(k));
    if (isMutationRequest && !confirmedAction) {
      return {
        requiresConfirmation: true,
        pendingQuestion: question,
        reply: `⚠️ ACCIÓN DETECTADA QUE MODIFICA DATOS: "${question}".\nPor seguridad financiera y cumplimiento de auditoría, el Asistente IA no ejecuta cambios automáticos sin confirmación humana explícita. Presiona "Confirmar Ejecución" si deseas proceder (sujeto a tus permisos RBAC).`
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
        reply: `📊 INVENTARIO REAL VERIFICADO (${data.lots.length} lotes):\n• Disponibles: ${data.statusCounts.disponible} ($${formatMXN(data.availableInventoryValue)} MXN)\n• Apartados: ${data.statusCounts.apartado} | Reservados: ${data.statusCounts.reservado}\n• Vendidos: ${data.statusCounts.vendido} | En proceso: ${data.statusCounts.en_proceso} | Bloqueados: ${data.statusCounts.bloqueado}\n\nDesglose por proyecto:\n${byProject}`
      };
    }

    if (q.includes('ingreso') || q.includes('cobrad') || q.includes('caja') || q.includes('mes') || q.includes('utilidad')) {
      if (!canPerformAction(user, MODULES.CASH_REGISTER, 'view') && !canPerformAction(user, MODULES.REPORTS, 'view')) {
        return { requiresConfirmation: false, reply: '🔒 Tu rol no tiene permiso para consultar cifras financieras de Caja o Reportes.' };
      }
      return {
        requiresConfirmation: false,
        reply: `💰 INGRESOS Y UTILIDAD REAL (Datos de Supabase):\n• Cobrado hoy: $${formatMXN(data.collectedToday)} MXN\n• Cobrado últimos 7 días: $${formatMXN(data.collectedWeek)} MXN\n• Cobrado del mes: $${formatMXN(data.collectedMonth)} MXN\n• Ingresos totales acumulados: $${formatMXN(data.totalCollected)} MXN\n• Egresos / Urbanización totales: $${formatMXN(data.totalExpenses)} MXN\n• Utilidad Neta Real del Proyecto: $${formatMXN(data.realProfit)} MXN`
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
        `• ${c.full_name} (${c.status}) — Asesor: ${c.advisor_name || 'N/A'} — Tel: ${c.phone}`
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
        reply: `🏢 COMPARATIVA REAL DE DESARROLLOS:\n${summary}\n\nAvance promedio de urbanización: ${data.avgUrbanizationPct}%`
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
        Proyecto: l.project_name || 'Desarrollo Principal',
        Etapa: l.stage || 'Etapa 1',
        Manzana: l.block,
        Lote: l.lot_number,
        Superficie_m2: round2(l.area || l.area_m2 || 0),
        Precio_m2_MXN: round2(l.price_per_m2 || 0),
        Valor_Comercial_MXN: round2(l.total_price || 0)
      })),
      analytics
    };
  }
};
