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
  calculateMoratoryInterest
} = await import('../src/lib/financialEngine.js');

const { ErpService } = await import('../src/lib/erpService.js');
const { DataService } = await import('../src/lib/supabaseClient.js');
const {
  hasGerenteScope,
  canEditInterestRate,
  canManageContractTemplates,
  canPreviewRoles
} = await import('../src/lib/permissions.js');
const { buildReceiptPdf } = await import('../src/lib/pdfGenerator.js');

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
