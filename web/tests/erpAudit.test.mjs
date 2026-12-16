import test from 'node:test';
import assert from 'node:assert/strict';

// Mock global browser storage & navigator before importing ErpService/DataService
const memStore = new Map();
globalThis.localStorage = {
  getItem: (k) => (memStore.has(k) ? memStore.get(k) : null),
  setItem: (k, v) => memStore.set(k, String(v)),
  removeItem: (k) => memStore.delete(k),
  clear: () => memStore.clear(),
};
if (!globalThis.navigator) {
  Object.defineProperty(globalThis, 'navigator', {
    value: { onLine: false },
    configurable: true,
  });
} else {
  try {
    Object.defineProperty(globalThis.navigator, 'onLine', { value: false, configurable: true });
  } catch { /* ignore */ }
}

const {
  round2,
  calculateListPrice,
  calculateFinalPrice,
  calculateAmortization,
  calculateMoratoryInterest,
  calculateDebtRestructuring
} = await import('../src/lib/financialEngine.js');

const { ErpService } = await import('../src/lib/erpService.js');
const { DataService } = await import('../src/lib/supabaseClient.js');
const { parseGeoFileToPolygons } = await import('../src/lib/geoParser.js');
const {
  hasGerenteScope,
  canEditInterestRate,
  canManageContractTemplates,
  canPreviewRoles
} = await import('../src/lib/permissions.js');
const {
  buildReceiptPdf,
  buildQuotePdf,
  buildExecutiveReportPdf,
  buildClientExpedientePdf,
  buildUsageAnalyticsPdf,
  buildModificationAgreementPdf
} = await import('../src/lib/pdfGenerator.js');

const SUPERADMIN_USER = {
  id: 'u-superadmin',
  name: 'ChrisRey91 (SUPERADMIN)',
  email: 'chrisrey91@arcontrolinteligente.com',
  role: 'SUPERADMIN',
  permissionsOverrides: {}
};

const ADMIN_USER = {
  id: 'u-admin',
  name: 'Administrador Test',
  email: 'admin@test.mx',
  role: 'ADMINISTRADOR',
  permissionsOverrides: {}
};

const ASESOR_USER = {
  id: 'u-asesor',
  name: 'Carlos Venegas',
  email: 'carlos@test.mx',
  role: 'ASESOR',
  permissionsOverrides: {}
};

async function seedTestLots() {
  const res = await ErpService.bulkImportProjectInventory({
    projectName: 'Proyecto Real Prueba',
    rows: [
      { etapa: 'Etapa 1', manzana: 'MZA-A', lote: '01', superficie_m2: 200, frente: 10, fondo: 20, precio_m2: 1250, colindancias: 'Norte 10m Calle', estatus: 'disponible' },
      { etapa: 'Etapa 1', manzana: 'MZA-A', lote: '02', superficie_m2: 220, frente: 11, fondo: 20, precio_m2: 1250, colindancias: 'Norte 11m Calle', estatus: 'disponible' }
    ],
    user: ADMIN_USER
  });
  return res.lots;
}

test('Cero datos ficticios: estado inicial limpio retorna arreglos vacíos', async () => {
  localStorage.clear();
  const [projects, lots, clients, sales, payments] = await Promise.all([
    DataService.getProjects(),
    DataService.getLots(),
    DataService.getClients(),
    ErpService.getSales(),
    ErpService.getPayments()
  ]);
  assert.equal(projects.length, 0);
  assert.equal(lots.length, 0);
  assert.equal(clients.length, 0);
  assert.equal(sales.length, 0);
  assert.equal(payments.length, 0);
});

test('Motor Financiero: cálculo exacto a 2 decimales, descuento, anticipos y 0% ajuste de centavos', () => {
  const listPrice = calculateListPrice(213.45, 1345.67);
  assert.equal(listPrice, 287233.26);

  // Descuento excesivo bloqueado para ASESOR
  const unauthorized = calculateFinalPrice({
    listPrice: 300000,
    discountAmount: 80000,
    minAuthorizedPrice: 270000,
    canAuthorize: false
  });
  assert.equal(unauthorized.authorizedValid, false);
  assert.equal(unauthorized.finalPrice, 270000);

  // 0% interés en 7 quincenas sobre $100,000 con enganche $20,000 y anticipo $10,000 -> saldo $70,000.01
  const plan = calculateAmortization({
    listPrice: 100000.01,
    downPaymentAmount: 20000,
    priorDeposits: 10000,
    termCount: 7,
    annualRate: 0,
    frequency: 'QUINCENAL',
    startDate: '2026-01-01'
  });

  assert.equal(plan.financedBalance, 70000.01);
  assert.equal(plan.schedule.length, 7);
  const sumPrincipal = round2(plan.schedule.reduce((acc, r) => acc + r.principal_amount, 0));
  assert.equal(sumPrincipal, 70000.01);
  assert.equal(plan.schedule[plan.schedule.length - 1].final_balance, 0);
});

test('Motor Financiero: interés moratorio automático por días de atraso', () => {
  const mor = calculateMoratoryInterest({
    overdueBalance: 10000,
    dueDate: '2026-10-01',
    referenceDate: '2026-10-16',
    monthlyMoratoryRatePct: 3.0
  });
  assert.equal(mor.isOverdue, true);
  assert.equal(mor.daysLate, 15);
  assert.equal(mor.moratoryInterest, 150);

  const onTime = calculateMoratoryInterest({
    overdueBalance: 10000,
    dueDate: '2026-10-16',
    referenceDate: '2026-10-16',
    monthlyMoratoryRatePct: 3.0
  });
  assert.equal(onTime.isOverdue, false);
  assert.equal(onTime.moratoryInterest, 0);
});

test('Gobernanza RBAC: solo SUPERADMIN registra ADMINISTRADOR y alcances GERENTE granulares', async () => {
  localStorage.clear();

  // ADMINISTRADOR no puede registrar otro ADMINISTRADOR
  const deniedAdmin = await DataService.registerUserByGovernance({
    actorUser: ADMIN_USER,
    fullName: 'Otro Admin',
    email: 'otro@admin.mx',
    roleCode: 'ADMINISTRADOR',
    password: 'password123'
  });
  assert.equal(deniedAdmin.success, false);
  assert.match(deniedAdmin.error, /SUPERADMIN/i);

  // SUPERADMIN sí registra al ADMINISTRADOR
  const okAdmin = await DataService.registerUserByGovernance({
    actorUser: SUPERADMIN_USER,
    fullName: 'Admin Oficial',
    email: 'admin.oficial@test.mx',
    roleCode: 'ADMINISTRADOR',
    password: 'password123'
  });
  assert.equal(okAdmin.success, true);

  // Tasa de interés, plantillas y vista previa bloqueadas para ASESOR/GERENTE
  assert.equal(canEditInterestRate(ASESOR_USER), false);
  assert.equal(canEditInterestRate(ADMIN_USER), true);
  assert.equal(canManageContractTemplates(ASESOR_USER), false);
  assert.equal(canPreviewRoles(ASESOR_USER), false);

  // Alcances granulares de GERENTE
  const gerenteConAudit = {
    id: 'u-gerente',
    name: 'Gerente Zona',
    role: 'GERENTE',
    gerenteScopes: { approve_special_discounts: false, view_consolidated_audit: true }
  };
  assert.equal(hasGerenteScope(gerenteConAudit, 'approve_special_discounts'), false);
  assert.equal(hasGerenteScope(gerenteConAudit, 'view_consolidated_audit'), true);
});

test('Reglas ERP: doble apartado bloqueado, venta mismo cliente permitida, otro cliente bloqueada', async () => {
  localStorage.clear();
  const lots = await seedTestLots();
  const targetLot = lots.find((l) => l.status === 'disponible');
  assert.ok(targetLot, 'Debe existir un lote disponible');

  // 1. Primer apartado válido
  const res1 = await ErpService.createReservationChained({
    lot: targetLot,
    client: { id: 'CLI-001', full_name: 'Cliente Uno' },
    amount: 15000,
    paymentMethod: 'TRANSFERENCIA',
    user: ADMIN_USER
  });
  assert.equal(res1.success, true);

  // 2. Doble apartado sobre el mismo lote debe fallar
  const updatedLot = (await DataService.getLots()).find((l) => l.id === targetLot.id);
  const res2 = await ErpService.createReservationChained({
    lot: updatedLot,
    client: { id: 'CLI-009', full_name: 'Cliente Dos' },
    amount: 20000,
    paymentMethod: 'EFECTIVO',
    user: ADMIN_USER
  });
  assert.equal(res2.success, false);
  assert.match(res2.error, /no puede apartarse nuevamente/i);

  // 3. Venta a nombre de OTRO cliente debe fallar
  const wrongClientSale = await ErpService.createSaleAtomic({
    lot: updatedLot,
    client: { id: 'CLI-009', full_name: 'Cliente Dos' },
    discountAmount: 0,
    downPaymentAmount: 50000,
    termCount: 12,
    annualRate: 0,
    frequency: 'MENSUAL',
    user: ADMIN_USER
  });
  assert.equal(wrongClientSale.success, false);
  assert.match(wrongClientSale.error, /titular del apartado/i);

  // 4. Venta legítima a nombre del MISMO cliente convierte apartado y descuenta anticipo
  const sameClientSale = await ErpService.createSaleAtomic({
    lot: updatedLot,
    client: { id: 'CLI-001', full_name: 'Cliente Uno' },
    discountAmount: 0,
    downPaymentAmount: 50000,
    termCount: 12,
    annualRate: 0,
    frequency: 'MENSUAL',
    user: ADMIN_USER
  });
  assert.equal(sameClientSale.success, true);
  assert.equal(sameClientSale.sale.financed_balance, round2(updatedLot.total_price - 50000 - 15000));
});

test('Reglas ERP: cancelación exige permiso y motivo sin borrar historial, y pago duplicado bloqueado', async () => {
  localStorage.clear();
  const lots = await seedTestLots();
  const targetLot = lots[0];
  const secondLot = lots[1];

  const res = await ErpService.createReservationChained({
    lot: targetLot,
    client: { id: 'CLI-003', full_name: 'Cliente Tres' },
    amount: 12000,
    paymentMethod: 'TRANSFERENCIA',
    user: ADMIN_USER
  });
  assert.equal(res.success, true);

  const deniedCancel = await ErpService.cancelReservationAtomic({
    lotId: targetLot.id,
    reservationId: res.reservation.id,
    reason: 'Cliente cambió de opinión',
    user: ASESOR_USER
  });
  assert.equal(deniedCancel.success, false);

  const shortReasonCancel = await ErpService.cancelReservationAtomic({
    lotId: targetLot.id,
    reservationId: res.reservation.id,
    reason: 'ok',
    user: ADMIN_USER
  });
  assert.equal(shortReasonCancel.success, false);

  const okCancel = await ErpService.cancelReservationAtomic({
    lotId: targetLot.id,
    reservationId: res.reservation.id,
    reason: 'Solicitó cambio a otro lote de mayor superficie',
    user: ADMIN_USER
  });
  assert.equal(okCancel.success, true);
  const allRes = await ErpService.getReservations();
  const hist = allRes.find((r) => r.id === res.reservation.id);
  assert.equal(hist.status, 'CANCELADA');

  // Crear venta activa real sobre segundo lote para probar pago duplicado + recibo comisión
  const saleRes = await ErpService.createSaleAtomic({
    lot: secondLot,
    client: { id: 'CLI-004', full_name: 'Cliente Cuatro' },
    discountAmount: 0,
    downPaymentAmount: 50000,
    termCount: 12,
    annualRate: 0,
    frequency: 'MENSUAL',
    user: ADMIN_USER
  });
  assert.equal(saleRes.success, true);

  const pay1 = await ErpService.registerPaymentAtomic({
    saleId: saleRes.sale.id,
    amount: 5000,
    paymentMethod: 'TRANSFERENCIA',
    bankReference: 'REF-UNICA-2026',
    concept: 'MENSUALIDAD',
    user: ADMIN_USER
  });
  assert.equal(pay1.success, true);

  const payDup = await ErpService.registerPaymentAtomic({
    saleId: saleRes.sale.id,
    amount: 5000,
    paymentMethod: 'TRANSFERENCIA',
    bankReference: 'REF-UNICA-2026',
    concept: 'MENSUALIDAD',
    user: ADMIN_USER
  });
  assert.equal(payDup.success, false);
  assert.match(payDup.error, /duplicado/i);

  // Validación previa a emisión de recibos y recibo de comisión
  const invalidCheck = ErpService.validateReceiptPreEmission({
    receipt: { folio: '', amount: 0 },
    companySettings: { name: 'AR CONTROL' }
  });
  assert.equal(invalidCheck.valid, false);

  const commPayload = ErpService.buildCommissionReceiptPayload({
    commission: saleRes.commission,
    companySettings: { name: 'AR CONTROL' },
    user: ADMIN_USER
  });
  assert.equal(commPayload.receiptType, 'COMMISSION');
  const validComm = ErpService.validateReceiptPreEmission({
    receipt: commPayload,
    companySettings: { name: 'AR CONTROL' }
  });
  assert.equal(validComm.valid, true);

  // Radar de pagos y prospectos basado en cuotas reales
  const radar = await ErpService.computePaymentRadar({ user: ADMIN_USER });
  assert.ok(radar.pendingPayments.count >= 1);
  assert.ok(radar.pendingPayments.amount > 0);
});

test('Auditoría Inmutable, Precios, Documentos con Versiones, Firma Digital y Reporte Consolidado', async () => {
  localStorage.clear();
  const lots = await seedTestLots();
  const availLot = lots.find(l => (l.status || '').toLowerCase() === 'disponible');
  assert.ok(availLot);

  const entry = await ErpService.logAuditAction({
    user: ADMIN_USER,
    action: 'AUTORIZACION_TEST',
    module: 'Auditoría',
    details: 'Prueba de registro inmutable'
  });
  assert.equal(entry.immutable, true);
  assert.ok(entry.device_context && entry.device_context.platform);
  assert.ok(entry.device_mac_or_id);
  assert.match(entry.ip, /Web|Móvil|Escritorio|Tablet/i);

  const priceRes = await ErpService.updateLotPriceAuthorized({
    lot: availLot,
    newPricePerM2: Number(availLot.price_per_m2 || 1250) + 100,
    reason: 'Actualización por avance de pavimentación',
    user: ADMIN_USER
  });
  assert.equal(priceRes.success, true);
  const priceHist = await ErpService.getLotPriceHistory();
  assert.ok(priceHist.length >= 1);
  assert.equal(priceHist[0].lot_id, availLot.id);
  assert.match(priceHist[0].reason, /pavimentación/i);

  const docV1 = await ErpService.uploadRecordDocument({
    entityType: 'lote',
    entityId: availLot.id,
    entityLabel: `${availLot.block}-${availLot.lot_number}`,
    category: 'Plano Oficial',
    title: 'Plano Oficial',
    fileName: 'plano_v1.pdf',
    dataUrl: 'data:application/pdf;base64,JVBERi0xLjQ=',
    user: ADMIN_USER
  });
  assert.equal(docV1.version, 1);
  assert.equal(docV1.version_label, 'v1');
  assert.equal(docV1.is_latest, true);

  const docV2 = await ErpService.uploadRecordDocument({
    entityType: 'lote',
    entityId: availLot.id,
    entityLabel: `${availLot.block}-${availLot.lot_number}`,
    category: 'Plano Oficial',
    title: 'Plano Oficial',
    fileName: 'plano_v2.pdf',
    dataUrl: 'data:application/pdf;base64,JVBERi0xLjQ=',
    user: ADMIN_USER
  });
  assert.equal(docV2.version, 2);
  assert.equal(docV2.version_label, 'v2');
  const lotDocs = await ErpService.getRecordDocuments({ entityType: 'lote', entityId: availLot.id });
  const latestCount = lotDocs.filter(d => d.doc_group === 'Plano Oficial' && d.is_latest).length;
  assert.equal(latestCount, 1);

  const savedNote = await ErpService.saveDocumentNotes({
    docType: 'RECIBO',
    folio: 'REC-TEST-01',
    notes: 'Entrega programada con escritura en trámite.',
    user: ADMIN_USER
  });
  assert.equal(savedNote.folio, 'REC-TEST-01');
  assert.equal(ErpService.getDocumentNotes('REC-TEST-01').notes, 'Entrega programada con escritura en trámite.');

  const stamp = await ErpService.saveDigitalSignatureStamp({
    docType: 'RECIBO',
    folio: 'REC-TEST-01',
    signerName: 'Cliente Firmante',
    pointerType: 'Stylus',
    dataUrl: 'data:image/png;base64,iVBORw0KGgo=',
    strokesCount: 3,
    user: ADMIN_USER
  });
  assert.equal(stamp.signerName, 'Cliente Firmante');
  assert.equal(ErpService.getDigitalSignatureStamp('REC-TEST-01').strokesCount, 3);


  const report = await ErpService.computeConsolidatedExecutiveReport();
  assert.ok(report.summary);
  assert.equal(
    report.summary.overdueTotalWithMoratory,
    round2(report.summary.overdueCapital + report.summary.overdueMoratory)
  );
  assert.equal(report.availableLotsRows.length, report.summary.availableLotsCount);
});

test('Auditoría estricta: SUPERADMIN excluido de logAuditAction y de getAuditLogs incluso con caché heredado', async () => {
  localStorage.clear();

  const superResult = await ErpService.logAuditAction({
    user: SUPERADMIN_USER,
    action: 'PRUEBA_OCULTA',
    module: 'Gobernanza',
    details: 'No debe aparecer en auditoría'
  });
  assert.equal(superResult.skipped, true);
  assert.equal(superResult.reason, 'SUPERADMIN_EXCLUDED');

  // Simular registro legado de SUPERADMIN en caché local
  const legacyRaw = JSON.parse(localStorage.getItem('ar_control_audit_cache_v2') || '[]');
  legacyRaw.push({
    id: 'AUD-LEGACY-SA',
    user: 'ChrisRey91 (SUPERADMIN)',
    user_role: 'SUPERADMIN',
    action: 'LEGACY_SA_ACTION',
    module: 'Sistema',
    details: 'Registro legado'
  });
  localStorage.setItem('ar_control_audit_cache_v2', JSON.stringify(legacyRaw));

  await ErpService.logAuditAction({
    user: ADMIN_USER,
    action: 'ACCION_ADMIN_VISIBLE',
    module: 'Inventario',
    details: 'Acción operativa normal'
  });

  const logs = await ErpService.getAuditLogs();
  assert.equal(logs.some(l => l.user_role === 'SUPERADMIN'), false);
  assert.equal(logs.some(l => l.action === 'PRUEBA_OCULTA' || l.action === 'LEGACY_SA_ACTION'), false);
  assert.equal(logs.some(l => l.action === 'ACCION_ADMIN_VISIBLE'), true);
});

test('PDF Recibo formato Oficio (612x1008 pt) y espacio de trabajo PRIVADO aislado por usuario', async () => {
  localStorage.clear();

  const pdfBlob = buildReceiptPdf({
    receipt: {
      folio: 'REC-OF-001',
      date: '2026-12-14',
      clientName: 'Cliente Oficio',
      projectName: 'Residencial Test',
      lotNumber: 'MZA-A L-01',
      concept: 'MENSUALIDAD',
      method: 'TRANSFERENCIA',
      amount: 12500,
      balanceRemaining: 87500,
      cashierName: 'Caja Central'
    },
    companySettings: { name: 'Inmobiliaria MX', rfc: 'IMX010101AAA', phone: '8110001122' },
    format: 'oficio'
  });
  const pdfText = await pdfBlob.text();
  assert.match(pdfText, /\/MediaBox \[0 0 612 1008\]/);
  assert.match(pdfText, /\\\(OFICIO\\\)/);

  // Espacio de usuario: un registro PRIVADO de ASESOR_USER no es visible para ADMIN_USER
  await ErpService.saveWorkspaceItem({
    item: {
      type: 'NOTA',
      title: 'Nota Privada Asesor',
      content: 'Seguimiento confidencial',
      visibility: 'PRIVADO'
    },
    user: ASESOR_USER
  });

  const asesorItems = await ErpService.getWorkspaceItems({ user: ASESOR_USER });
  const adminItems = await ErpService.getWorkspaceItems({ user: ADMIN_USER });
  assert.equal(asesorItems.some(i => i.title === 'Nota Privada Asesor'), true);
  assert.equal(adminItems.some(i => i.title === 'Nota Privada Asesor'), false);
});

test('Realtime lotes y ventas: protege cola offline-first, timestamps recientes y captura GPS en predio', async () => {
  localStorage.clear();
  const lots = await seedTestLots();
  const targetLot = lots[0];

  // Captura GPS en campo guarda coordenadas y encola cambio offline cuando navigator.onLine = false
  const gpsRes = await ErpService.saveLotGpsDetails({
    lotId: targetLot.id,
    gps_lat: 25.686614,
    gps_lng: -100.316113,
    gps_accuracy: 4.5,
    boundaries: 'Norte 10m Calle',
    user: ADMIN_USER
  });
  assert.equal(gpsRes.success, true);
  assert.equal(gpsRes.lot.gps_lat, 25.686614);
  assert.equal(gpsRes.lot.gps_lng, -100.316113);

  // Evento Realtime sobre un lote con operación pendiente en cola debe ser ignorado
  const blockedPending = ErpService.applyRealtimeRecordSafely('lots', {
    ...targetLot,
    status: 'vendido',
    gps_lat: 19.0,
    updated_at: '2099-01-01T00:00:00.000Z'
  });
  assert.equal(blockedPending, false);

  // Evento Realtime más antiguo que el registro local debe ser rechazado (anti out-of-order)
  localStorage.removeItem('ar_pending_sync_queue_v1');
  const newerLocalLot = {
    ...lots[1],
    status: 'apartado',
    updated_at: '2026-12-15T12:00:00.000Z'
  };
  localStorage.setItem('ar_lots_cache', JSON.stringify([targetLot, newerLocalLot]));

  const staleCloudEvent = ErpService.applyRealtimeRecordSafely('lots', {
    ...lots[1],
    status: 'disponible',
    updated_at: '2026-12-15T10:00:00.000Z'
  });
  assert.equal(staleCloudEvent, false);
  const currentLots = await DataService.getLots();
  assert.equal(currentLots.find(l => l.id === lots[1].id)?.status, 'apartado');

  // Evento Realtime más reciente y sin cola pendiente sí actualiza sin perder consistencia
  const freshCloudEvent = ErpService.applyRealtimeRecordSafely('lots', {
    ...lots[1],
    status: 'vendido',
    updated_at: '2026-12-15T14:00:00.000Z'
  });
  assert.equal(freshCloudEvent, true);
  const refreshedLots = await DataService.getLots();
  assert.equal(refreshedLots.find(l => l.id === lots[1].id)?.status, 'vendido');

  // mergeSalesPreservingOffline conserva venta con cola pendiente SALE
  const mergedSales = ErpService.mergeSalesPreservingOffline(
    [{ id: 'SAL-1', status: 'ACTIVA', folio: 'F-1', updated_at: '2026-12-15T10:00:00.000Z' }],
    [{ id: 'SAL-1', status: 'LIQUIDADA', folio: 'F-1', updated_at: '2026-12-15T09:00:00.000Z' }],
    [{ id: 'Q-1', type: 'SALE', payload: { id: 'SAL-1' } }]
  );
  assert.equal(mergedSales[0].status, 'LIQUIDADA');
});

test('Privacidad estricta: GERENTE aislado en notas/recordatorios y supervisión DM exclusiva de ADMIN/SUPERADMIN', async () => {
  localStorage.clear();
  const gerenteUser = { id: 'u-gerente', name: 'Gerente Zona', email: 'gerente@test.mx', role: 'GERENTE' };

  await DataService.saveUsersList([SUPERADMIN_USER, ADMIN_USER, gerenteUser, ASESOR_USER]);

  // Nota compartida del ASESOR y recordatorio personal del ASESOR
  await ErpService.saveWorkspaceItem({
    item: { type: 'NOTA', title: 'Seguimiento Visita', content: 'Visita viernes', visibility: 'COMPARTIDO' },
    user: ASESOR_USER
  });
  await ErpService.saveUserReminder({
    title: 'Llamar Prospecto',
    category: 'CITA',
    due_date: '2026-12-20',
    notes: 'Confirmar documentación'
  }, ASESOR_USER);

  const gerenteNotes = await ErpService.getWorkspaceItems({ user: gerenteUser });
  const adminNotes = await ErpService.getWorkspaceItems({ user: ADMIN_USER });
  assert.equal(gerenteNotes.some(i => i.title === 'Seguimiento Visita'), false);
  assert.equal(adminNotes.some(i => i.title === 'Seguimiento Visita'), true);

  const gerenteReminders = await ErpService.getUserReminders(gerenteUser);
  const adminReminders = await ErpService.getUserReminders(ADMIN_USER);
  assert.equal(gerenteReminders.some(r => r.title === 'Llamar Prospecto'), false);
  assert.equal(adminReminders.some(r => r.title === 'Llamar Prospecto'), true);

  // Canales DM de supervisión 1:1 entre terceros solo visibles para SUPERADMIN/ADMINISTRADOR
  const gerenteChannels = await ErpService.getChatChannels(gerenteUser, []);
  const adminChannels = await ErpService.getChatChannels(ADMIN_USER, []);
  assert.equal(gerenteChannels.some(c => c.isSupervision === true), false);
  assert.equal(adminChannels.some(c => c.isSupervision === true), true);
});

test('Respaldos JSON estrictos, formatos PDF Carta/Oficio, Expediente de Cliente y RFC opcional limpio', async () => {
  localStorage.clear();
  await seedTestLots();
  const beforeLotsCount = (await DataService.getLots()).length;

  // Rechazo seguro ante archivo JSON corrupto o incompleto sin destruir caché
  const badBackup1 = await ErpService.importFullSystemBackup({ corrupt: true }, ADMIN_USER);
  assert.equal(badBackup1.success, false);
  const badBackup2 = await ErpService.importFullSystemBackup({ core: { lots: 'NO_ARRAY' }, erp: {} }, ADMIN_USER);
  assert.equal(badBackup2.success, false);
  assert.equal((await DataService.getLots()).length, beforeLotsCount);

  // Cotización en Oficio sin RFC ficticio ACI261019HDR
  const quotePdf = buildQuotePdf({
    lot: { block: 'MZA-A', lot_number: '01', area_m2: 200, project_name: 'Campestre Sol' },
    calc: { listPrice: 250000, discountAmount: 0, finalPrice: 250000, downPaymentAmount: 25000, downPaymentPct: 10, financedBalance: 225000, periodicPayment: 7500, termCount: 30, frequency: 'MENSUAL', annualRate: 0, totalInterest: 0, totalPayable: 250000, schedule: [] },
    clientName: 'Cliente Prueba',
    folio: 'COT-OF-01',
    format: 'oficio',
    companySettings: { name: 'Inmobiliaria Sin RFC', city: 'Monterrey' }
  });
  const quoteText = await quotePdf.text();
  assert.match(quoteText, /\/MediaBox \[0 0 612 1008\]/);
  assert.equal(quoteText.includes('ACI261019HDR'), false);

  // Expediente completo de cliente en formato Carta
  const expPdf = buildClientExpedientePdf({
    client: { id: 'CLI-100', full_name: 'María López', phone: '8180001234', status: 'Activo', curp_rfc: '' },
    docs: [{ title: 'INE Frente', category: 'Identificación', file_name: 'ine.jpg', version_label: 'v1' }],
    quotes: [{ folio: 'COT-1', lot_label: 'MZA-A L-01', final_price: 250000, term_count: 24, status: 'VIGENTE' }],
    sales: [],
    format: 'a4',
    companySettings: { name: 'Inmobiliaria Sin RFC' }
  });
  const expText = await expPdf.text();
  assert.match(expText, /\/MediaBox \[0 0 612 792\]/);
  assert.match(expText, /EXPEDIENTE INTEGRAL DE CLIENTE/i);
  assert.equal(expText.includes('ACI261019HDR'), false);

  // Reporte ejecutivo Oficio con domicilio institucional sin RFC ficticio
  const execPdf = buildExecutiveReportPdf({
    report: {
      summary: { totalLots: 2, availableLotsCount: 2, reservedLotsCount: 0, soldLotsCount: 0, availableValue: 500000, soldGrossTotal: 0, totalCollected: 0, pendingPortfolio: 0, overdueCapital: 0, overdueMoratory: 0, overdueTotalWithMoratory: 0, totalExpenses: 0, netUtility: 0, paidCommissions: 0, pendingCommissions: 0 },
      availableLotsRows: [],
      collectedIncomeRows: [],
      receivableRows: [],
      overdueRows: [],
      expenseRows: [],
      commissionRows: []
    },
    format: 'oficio',
    companySettings: { name: 'Inmobiliaria Sin RFC', fiscalAddress: 'Av. Constitución 450, Monterrey', phone: '8180009900' }
  });
  const execText = await execPdf.text();
  assert.match(execText, /\/MediaBox \[0 0 612 1008\]/);
  assert.equal(execText.includes('ACI261019HDR'), false);

  // Reporte de Analítica de Uso en Carta y Oficio
  const usageCarta = buildUsageAnalyticsPdf({
    user: ADMIN_USER,
    logs: [],
    moduleBreakdown: [{ module: 'Caja', count: 3, lastAt: '2026-12-15' }],
    format: 'a4',
    companySettings: { name: 'Inmobiliaria Sin RFC', fiscalAddress: 'Av. Constitución 450' }
  });
  assert.match(await usageCarta.text(), /\/MediaBox \[0 0 612 792\]/);

  const usageOficio = buildUsageAnalyticsPdf({
    user: ADMIN_USER,
    logs: [],
    moduleBreakdown: [],
    format: 'oficio',
    companySettings: { name: 'Inmobiliaria Sin RFC' }
  });
  assert.match(await usageOficio.text(), /\/MediaBox \[0 0 612 1008\]/);
});

test('Cola offline-first: deduplica LOT_STATUS conservando extraData y genera updated_at en venta atómica', async () => {
  localStorage.clear();
  localStorage.setItem('ar_manual_offline_mode', 'true');
  const lots = await seedTestLots();
  const targetLot = lots[0];

  await DataService.saveLotStatus(targetLot.id, 'bloqueado', { notes: 'Mantenimiento 1' });
  await DataService.saveLotStatus(targetLot.id, 'apartado', { gps_lat: 25.701, gps_lng: -100.301, notes: 'Reserva campo' });

  const queue = JSON.parse(localStorage.getItem('ar_pending_sync_queue_v1') || '[]');
  const lotStatusEntries = queue.filter(q => q.type === 'LOT_STATUS' && q.payload?.lotId === targetLot.id);
  assert.equal(lotStatusEntries.length, 1);
  assert.equal(lotStatusEntries[0].payload.status, 'apartado');
  assert.equal(lotStatusEntries[0].payload.extraData.gps_lat, 25.701);

  const saleRes = await ErpService.createSaleAtomic({
    lot: lots[1],
    client: { id: 'CLI-77', full_name: 'Comprador Offline' },
    discountAmount: 0,
    downPaymentAmount: 50000,
    termCount: 12,
    annualRate: 0,
    frequency: 'MENSUAL',
    user: ADMIN_USER
  });
  assert.equal(saleRes.success, true);
  assert.ok(saleRes.sale.updated_at, 'Venta debe registrar updated_at');
  assert.equal(saleRes.synced, false);
});

test('Fase 5 Motor Financiero: días de gracia en mora y reestructura de deuda (Reducir Cuota / Reducir Plazo)', () => {
  const inGrace = calculateMoratoryInterest({
    overdueBalance: 10000,
    dueDate: '2026-10-01',
    referenceDate: '2026-10-05',
    monthlyMoratoryRatePct: 3.0,
    graceDays: 5
  });
  assert.equal(inGrace.withinGracePeriod, true);
  assert.equal(inGrace.isOverdue, false);
  assert.equal(inGrace.moratoryInterest, 0);

  const pastGrace = calculateMoratoryInterest({
    overdueBalance: 10000,
    dueDate: '2026-10-01',
    referenceDate: '2026-10-07',
    monthlyMoratoryRatePct: 3.0,
    graceDays: 5
  });
  assert.equal(pastGrace.withinGracePeriod, false);
  assert.equal(pastGrace.isOverdue, true);
  assert.equal(pastGrace.moratoryInterest, 60);

  const reducePay = calculateDebtRestructuring({
    principalBalance: 180000,
    overdueMoratory: 0,
    capitalPrepayment: 30000,
    currentInstallment: 8500,
    remainingTermCount: 24,
    annualRate: 0,
    frequency: 'MENSUAL',
    mode: 'REDUCE_PAYMENT',
    startDate: '2026-12-01'
  });
  assert.equal(reducePay.newFinancedBalance, 150000);
  assert.equal(reducePay.newTermCount, 24);
  assert.equal(reducePay.newInstallment, 6250);
  assert.equal(reducePay.schedule.at(-1).final_balance, 0);

  const reduceTerm = calculateDebtRestructuring({
    principalBalance: 120000,
    overdueMoratory: 0,
    capitalPrepayment: 20000,
    currentInstallment: 10000,
    remainingTermCount: 20,
    annualRate: 0,
    frequency: 'MENSUAL',
    mode: 'REDUCE_TERM',
    startDate: '2026-12-01'
  });
  assert.equal(reduceTerm.newFinancedBalance, 100000);
  assert.equal(reduceTerm.newTermCount, 10);
  assert.equal(reduceTerm.schedule.at(-1).final_balance, 0);
});

test('Fase 5 Mapas KML/GeoJSON y PDF Convenio Modificatorio con firmas duales', async () => {
  const geoJsonRaw = JSON.stringify({
    type: 'FeatureCollection',
    features: [
      {
        type: 'Feature',
        properties: { name: 'MZA-A LOTE 01', block: 'MZA-A', lot_number: '01', area_m2: 200 },
        geometry: {
          type: 'Polygon',
          coordinates: [[[-100.31, 25.68], [-100.30, 25.68], [-100.30, 25.69], [-100.31, 25.69], [-100.31, 25.68]]]
        }
      }
    ]
  });
  const parsedGeo = parseGeoFileToPolygons(geoJsonRaw, 'lotes.geojson');
  assert.equal(parsedGeo.format, 'geojson');
  assert.equal(parsedGeo.polygons.length, 1);
  assert.equal(parsedGeo.polygons[0].block, 'MZA-A');

  const kmlRaw = `<kml><Document><Placemark><name>MZA-B LOTE 05</name><Polygon><outerBoundaryIs><LinearRing><coordinates>-100.31,25.68,0 -100.30,25.68,0 -100.30,25.69,0 -100.31,25.68,0</coordinates></LinearRing></outerBoundaryIs></Polygon></Placemark></Document></kml>`;
  const parsedKml = parseGeoFileToPolygons(kmlRaw, 'plano.kml');
  assert.equal(parsedKml.format, 'kml');
  assert.equal(parsedKml.polygons.length, 1);
  assert.equal(parsedKml.polygons[0].lotNumber, '05');

  const restructuring = calculateDebtRestructuring({
    principalBalance: 150000,
    capitalPrepayment: 25000,
    remainingTermCount: 15,
    annualRate: 6,
    frequency: 'MENSUAL',
    mode: 'REDUCE_PAYMENT',
    startDate: '2026-12-01'
  });
  const convBlob = buildModificationAgreementPdf({
    sale: { id: 'SAL-1', folio: 'VTA-001', client_name: 'Ana Torres', lot_label: 'MZA-A L-01', current_balance: 150000 },
    restructuring,
    format: 'oficio',
    companySettings: { name: 'Inmobiliaria Fase 5' },
    signature: {
      signerName: 'Ana Torres',
      advisorName: 'Carlos Venegas',
      signedAt: '2026-12-15'
    }
  });
  const convText = await convBlob.text();
  assert.match(convText, /\/MediaBox \[0 0 612 1008\]/);
  assert.match(convText, /CONVENIO MODIFICATORIO DE REESTRUCTURA/i);
});

test('Fase 5 Barrido Automático Mora/Vencimientos y Resolución de Conflictos de Sincronización', async () => {
  localStorage.clear();
  localStorage.setItem('ar_manual_offline_mode', 'true');
  const lots = await seedTestLots();

  // Crear apartado vencido sin enganche en lote 0 y verificar liberación automática
  const res = await ErpService.createReservationChained({
    lot: lots[0],
    client: { id: 'CLI-EXP', full_name: 'Cliente Expirado' },
    amount: 10000,
    paymentMethod: 'TRANSFERENCIA',
    validityDays: 7,
    user: ADMIN_USER
  });
  assert.equal(res.success, true);
  const cachedRes = JSON.parse(localStorage.getItem('ar_erp_reservations_cache') || '[]');
  cachedRes[0].expires_at = '2020-01-01T00:00:00.000Z';
  localStorage.setItem('ar_erp_reservations_cache', JSON.stringify(cachedRes));

  // Venta formal en lote 1 con cuota vencida hace 20 días
  const sale = await ErpService.createSaleAtomic({
    lot: lots[1],
    client: { id: 'CLI-MORA', full_name: 'Cliente Con Mora' },
    discountAmount: 0,
    downPaymentAmount: 50000,
    termCount: 10,
    annualRate: 0,
    frequency: 'MENSUAL',
    user: ADMIN_USER
  });
  assert.equal(sale.success, true);
  const insts = JSON.parse(localStorage.getItem('ar_erp_installments_cache') || '[]');
  insts[0].due_date = '2026-11-01';
  localStorage.setItem('ar_erp_installments_cache', JSON.stringify(insts));

  const sweep = await ErpService.runAutomatedCollectionAndExpirationSweep({
    user: SUPERADMIN_USER,
    graceDays: 5,
    monthlyMoratoryRatePct: 3.0,
    referenceDate: '2026-12-15'
  });
  assert.equal(sweep.releasedReservations.length, 1);
  assert.ok(sweep.overdueInstallmentsCount >= 1);
  assert.ok(sweep.totalMoratoryAccrued > 0);

  const afterLots = await DataService.getLots();
  assert.equal(afterLots.find(l => l.id === lots[0].id)?.status, 'disponible');
  assert.equal(afterLots.find(l => l.id === lots[1].id)?.status, 'vendido');
  // SUPERADMIN sigue excluido de auditoría incluso durante el barrido
  const auditLogs = await ErpService.getAuditLogs();
  assert.equal(auditLogs.some(l => l.user_role === 'SUPERADMIN'), false);

  // Conflicto de sincronización: ASESOR bloqueado, ADMINISTRADOR resuelve conservando cliente desplazado en CRM
  ErpService.recordSyncConflict({
    lotId: lots[0].id,
    lotLabel: 'MZA-A L-01',
    localStatus: 'apartado',
    localClientName: 'Prospecto Campo Offline',
    localAdvisor: 'Carlos Venegas',
    cloudStatus: 'apartado',
    cloudClientName: 'Prospecto Oficina Nube',
    cloudAdvisor: 'Admin'
  });
  const conflicts = ErpService.getSyncConflicts();
  assert.equal(conflicts.length, 1);

  const denied = await ErpService.resolveSyncConflict({ conflictId: conflicts[0].id, winner: 'cloud', user: ASESOR_USER });
  assert.equal(denied.success, false);

  const resolved = await ErpService.resolveSyncConflict({ conflictId: conflicts[0].id, winner: 'cloud', user: ADMIN_USER });
  assert.equal(resolved.success, true);
  assert.equal(resolved.winnerName, 'Prospecto Oficina Nube');
  assert.equal(resolved.displacedName, 'Prospecto Campo Offline');
  const crmClients = await DataService.getClients();
  assert.equal(crmClients.some(c => c.full_name === 'Prospecto Campo Offline'), true);
});

test('Cierre Integral: firma habitual y avatar de personal, setup único tras SuperAdmin y bloqueo post-firma con reestructura', async () => {
  localStorage.clear();
  localStorage.setItem('ar_manual_offline_mode', 'true');

  // 1. Estado inicial antes del Setup tras SuperAdmin
  const initialState = await DataService.fetchCloudSetupState({ name: 'AR CONTROL INTELIGENTE', setupCompleted: false });
  assert.equal(initialState.isConfigured, false);

  // 2. Completar setup único tras login de SuperAdmin
  const setupRes = await DataService.completeInitialSetupWizard({
    agencySettings: {
      name: 'Desarrollos Tecuala',
      city: 'Tecuala, Nayarit',
      fiscalAddress: 'Salida a Acaponeta, Boulevard Tecuala, Nayarit',
      phone: '3891002233',
      email: 'hola@tecuala.mx'
    },
    adminData: {
      fullName: 'Administrador Principal',
      email: 'admin@tecuala.mx',
      password: 'AdminPassword2026',
      address: 'Salida a Acaponeta, Boulevard Tecuala, Nayarit',
      avatarUrl: 'data:image/png;base64,iVBORw0KGgo='
    },
    superUser: {
      id: 'u-superadmin',
      name: 'Soporte AR CONTROL',
      email: 'soporte@arcontrolinteligente.com',
      role: 'SUPERADMIN'
    }
  });
  assert.equal(setupRes.success, true);
  assert.equal(setupRes.companySettings.setupCompleted, true);
  assert.equal(setupRes.adminUser.role, 'ADMINISTRADOR');

  // El setup queda marcado como completado y SuperAdmin sigue intacto
  const afterSetupState = await DataService.fetchCloudSetupState(setupRes.companySettings);
  assert.equal(afterSetupState.isConfigured, true);
  const usersAfterSetup = DataService.getUsersLocal();
  assert.equal(usersAfterSetup.some(u => u.email === 'soporte@arcontrolinteligente.com' && u.role === 'SUPERADMIN'), true);

  // 3. Guardar firma autógrafa habitual y avatar en perfil del colaborador
  const sigDataUrl = 'data:image/png;base64,iVBORw0KGgo=';
  const sigPdfUrl = 'data:image/jpeg;base64,/9j/4AAQSkZJRg==';
  const profRes = await DataService.updateOwnProfileSignatureAndAvatar({
    userId: setupRes.adminUser.id,
    email: setupRes.adminUser.email,
    signatureDataUrl: sigDataUrl,
    signaturePdfUrl: sigPdfUrl,
    avatarUrl: 'data:image/png;base64,iVBORw0KGgo='
  });
  assert.equal(profRes.success, true);
  assert.equal(profRes.user.signatureDataUrl, sigDataUrl);
  assert.equal(profRes.user.signaturePdfUrl, sigPdfUrl);

  const reloadedUsers = await DataService.getUsersWithPermissions();
  const reloadedAdmin = reloadedUsers.find(u => u.email === 'admin@tecuala.mx');
  assert.equal(reloadedAdmin.signatureDataUrl, sigDataUrl);

  // 4. Sellar contrato tras firma autógrafa y permitir reestructura por Convenio Modificatorio
  const lots = await seedTestLots();
  const saleRes = await ErpService.createSaleAtomic({
    lot: lots[0],
    client: { id: 'CLI-FIRM-1', full_name: 'Comprador Firmante' },
    discountAmount: 0,
    downPaymentAmount: 50000,
    termCount: 24,
    annualRate: 6,
    frequency: 'MENSUAL',
    user: ADMIN_USER
  });
  assert.equal(saleRes.success, true);

  const contractFolio = `CTR-${saleRes.sale.folio}`;
  assert.equal(ErpService.isContractLocked(contractFolio), false);

  const lockRes = await ErpService.lockSignedContract({
    folio: contractFolio,
    saleId: saleRes.sale.id,
    docType: 'CONTRATO',
    clientSignature: { signerName: 'Comprador Firmante', dataUrl: sigDataUrl, stampedAt: '2026-12-16T10:00:00.000Z' },
    advisorSignature: { signerName: reloadedAdmin.name, dataUrl: reloadedAdmin.signatureDataUrl, stampedAt: '2026-12-16T10:00:00.000Z' },
    user: ADMIN_USER
  });
  assert.equal(lockRes.success, true);
  assert.equal(ErpService.isContractLocked(contractFolio), true);
  assert.ok(ErpService.getSignedContractRecord(contractFolio).verificationCode.startsWith('VER-'));

  // Convenio modificatorio permanece editable y permite reestructurar deuda
  const convFolio = `CONV-${saleRes.sale.folio}`;
  assert.equal(ErpService.isContractLocked(convFolio), false);
  const convLockAttempt = await ErpService.lockSignedContract({
    folio: convFolio,
    saleId: saleRes.sale.id,
    docType: 'CONVENIO',
    clientSignature: { signerName: 'Comprador Firmante', dataUrl: sigDataUrl },
    user: ADMIN_USER
  });
  assert.equal(convLockAttempt.success, false);

  const restructRes = await ErpService.applyDebtRestructuring({
    saleId: saleRes.sale.id,
    mode: 'REDUCE_PAYMENT',
    capitalPrepayment: 20000,
    user: ADMIN_USER
  });
  assert.equal(restructRes.success, true);
});



