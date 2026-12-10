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
  // 10,000 * (0.03 / 30) * 15 = 150.00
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

test('Reglas ERP: doble apartado bloqueado, venta mismo cliente permitida, otro cliente bloqueada', async () => {
  localStorage.clear();
  const lots = await DataService.getLots();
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
  const lots = await DataService.getLots();
  const targetLot = lots.find((l) => l.status === 'disponible');

  const res = await ErpService.createReservationChained({
    lot: targetLot,
    client: { id: 'CLI-003', full_name: 'Cliente Tres' },
    amount: 12000,
    paymentMethod: 'TRANSFERENCIA',
    user: ADMIN_USER
  });
  assert.equal(res.success, true);

  // Asesor sin can_cancel no puede cancelar
  const deniedCancel = await ErpService.cancelReservationAtomic({
    lotId: targetLot.id,
    reservationId: res.reservation.id,
    reason: 'Cliente cambió de opinión',
    user: ASESOR_USER
  });
  assert.equal(deniedCancel.success, false);

  // Motivo vacío o muy corto rechazado
  const shortReasonCancel = await ErpService.cancelReservationAtomic({
    lotId: targetLot.id,
    reservationId: res.reservation.id,
    reason: 'ok',
    user: ADMIN_USER
  });
  assert.equal(shortReasonCancel.success, false);

  // Cancelación válida conserva historial CANCELADA y libera lote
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

  // Pago duplicado por misma referencia bancaria en misma venta bloqueado
  const sale = (await ErpService.getSales()).find((s) => s.status === 'ACTIVA');
  const pay1 = await ErpService.registerPaymentAtomic({
    saleId: sale.id,
    amount: 5000,
    paymentMethod: 'TRANSFERENCIA',
    bankReference: 'REF-UNICA-2026',
    concept: 'MENSUALIDAD',
    user: ADMIN_USER
  });
  assert.equal(pay1.success, true);

  const payDup = await ErpService.registerPaymentAtomic({
    saleId: sale.id,
    amount: 5000,
    paymentMethod: 'TRANSFERENCIA',
    bankReference: 'REF-UNICA-2026',
    concept: 'MENSUALIDAD',
    user: ADMIN_USER
  });
  assert.equal(payDup.success, false);
  assert.match(payDup.error, /duplicado/i);
});

test('Auditoría Inmutable, Precios, Documentos con Versiones, Firma Digital y Reporte Consolidado', async () => {
  localStorage.clear();

  // 1. Auditoría inmutable registra contexto de dispositivo
  const entry = await ErpService.logAuditAction({
    user: ADMIN_USER,
    action: 'AUTORIZACION_TEST',
    module: 'Auditoría',
    details: 'Prueba de registro inmutable'
  });
  assert.equal(entry.immutable, true);
  assert.ok(entry.device_context && entry.device_context.platform);
  assert.match(entry.ip, /Web|Móvil|Escritorio|Tablet/i);

  // 2. Cambio de precio autorizado genera lot_price_history
  const lots = await DataService.getLots();
  const availLot = lots.find(l => (l.status || '').toLowerCase() === 'disponible');
  assert.ok(availLot);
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

  // 3. Control de versiones documentales (v1 -> v2 -> is_latest)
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

  // 4. Notas auditadas y firma digital estampada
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

  // 5. Reporte Financiero Ejecutivo Consolidado
  const report = await ErpService.computeConsolidatedExecutiveReport();
  assert.ok(report.summary);
  assert.equal(
    report.summary.overdueTotalWithMoratory,
    round2(report.summary.overdueCapital + report.summary.overdueMoratory)
  );
  assert.equal(report.availableLotsRows.length, report.summary.availableLotsCount);
});

