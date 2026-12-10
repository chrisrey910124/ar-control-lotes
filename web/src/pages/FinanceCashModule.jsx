import React, { useState, useEffect } from 'react';
import { ErpService } from '../lib/erpService';
import { DataService } from '../lib/supabaseClient';
import { canPerformAction, MODULES } from '../lib/permissions';
import {
  PAYMENT_FREQUENCIES,
  calculateAmortization,
  calculateMoratoryInterest,
  formatMXN,
  round2
} from '../lib/financialEngine';
import { QuotationModal } from '../components/QuotationModal';
import { DocumentOutputCenterModal } from '../components/DocumentOutputCenterModal';
import { buildAccountStatementPdf } from '../lib/pdfGenerator';
import { SkeletonTable, EmptyState, ActionSpinner, ResponsiveActionGroup } from '../components/UIPrimitives';
import { DollarIcon, ReceiptIcon, FileTextIcon, ShieldLockIcon, PrinterIcon } from '../components/Icons';

function getCountdownText(expiresAt) {
  if (!expiresAt) return 'Sin vencimiento';
  const diff = new Date(expiresAt).getTime() - Date.now();
  if (diff <= 0) return 'VENCIDO';
  const days = Math.floor(diff / 86400000);
  const hours = Math.floor((diff % 86400000) / 3600000);
  return `${days}d ${hours}h restantes`;
}

export default function FinanceCashModule({ viewId, user, lots = [], clients = [], companySettings, onNavigate, onOpenReceipt, onToast }) {
  const savedFin = (() => {
    try { return JSON.parse(sessionStorage.getItem('ar_finance_state') || '{}'); } catch { return {}; }
  })();

  const [loading, setLoading] = useState(true);
  const [quotations, setQuotations] = useState([]);
  const [reservations, setReservations] = useState([]);
  const [sales, setSales] = useState([]);
  const [installments, setInstallments] = useState([]);
  const [payments, setPayments] = useState([]);
  const [sessions, setSessions] = useState([]);
  const [commissions, setCommissions] = useState([]);

  // Cotizador modal & Simulador Financiamiento
  const [quoteModalLot, setQuoteModalLot] = useState(null);
  const [quoteModalClient, setQuoteModalClient] = useState(null);
  const [simArea, setSimArea] = useState(savedFin.simArea ?? 200);
  const [simPriceM2, setSimPriceM2] = useState(savedFin.simPriceM2 ?? 1250);
  const [simDiscount, setSimDiscount] = useState(savedFin.simDiscount ?? 0);
  const [simDownPct, setSimDownPct] = useState(savedFin.simDownPct ?? 20);
  const [simTerm, setSimTerm] = useState(savedFin.simTerm ?? 36);
  const [simRate, setSimRate] = useState(savedFin.simRate ?? 12);
  const [simFreq, setSimFreq] = useState(savedFin.simFreq || 'MENSUAL');

  // Formulario de Venta Directa / Encadenada
  const [saleLotId, setSaleLotId] = useState(savedFin.saleLotId || '');
  const [saleClientId, setSaleClientId] = useState(savedFin.saleClientId || '');
  const [saleDownPct, setSaleDownPct] = useState(savedFin.saleDownPct ?? 20);
  const [saleTerm, setSaleTerm] = useState(savedFin.saleTerm ?? 36);
  const [saleRate, setSaleRate] = useState(savedFin.saleRate ?? 12);
  const [saleFreq, setSaleFreq] = useState(savedFin.saleFreq || 'MENSUAL');
  const [saleDiscount, setSaleDiscount] = useState(savedFin.saleDiscount ?? 0);
  const [selectedSaleId, setSelectedSaleId] = useState(savedFin.selectedSaleId || null);

  // Caja y Cobros Atómicos
  const [openingAmt, setOpeningAmt] = useState(savedFin.openingAmt ?? 5000);
  const [countedAmt, setCountedAmt] = useState('');
  const [paySaleId, setPaySaleId] = useState(savedFin.paySaleId || '');
  const [payInstallmentId, setPayInstallmentId] = useState('');
  const [payAmount, setPayAmount] = useState('');
  const [payMethod, setPayMethod] = useState('Transferencia Bancaria SPEI');
  const [payRef, setPayRef] = useState('');
  const [payConcept, setPayConcept] = useState('Pago de Mensualidad');
  const [applyMoratory, setApplyMoratory] = useState(true);
  const [processing, setProcessing] = useState(false);
  const [liquidatingId, setLiquidatingId] = useState(null);
  const [statementSale, setStatementSale] = useState(null);

  useEffect(() => {
    try {
      sessionStorage.setItem('ar_finance_state', JSON.stringify({
        simArea, simPriceM2, simDiscount, simDownPct, simTerm, simRate, simFreq,
        saleLotId, saleClientId, saleDownPct, saleTerm, saleRate, saleFreq, saleDiscount,
        selectedSaleId, openingAmt, paySaleId
      }));
    } catch { /* ignore */ }
  }, [
    simArea, simPriceM2, simDiscount, simDownPct, simTerm, simRate, simFreq,
    saleLotId, saleClientId, saleDownPct, saleTerm, saleRate, saleFreq, saleDiscount,
    selectedSaleId, openingAmt, paySaleId
  ]);

  const notify = (msg, type = 'success') => onToast && onToast(msg, type);

  const loadAll = async () => {
    setLoading(true);
    const [q, r, s, inst, p, cs, com] = await Promise.all([
      ErpService.getQuotations(),
      ErpService.getReservations(),
      ErpService.getSales(),
      ErpService.getSaleInstallments(),
      ErpService.getPayments(),
      ErpService.getCashSessions(),
      ErpService.getCommissions()
    ]);
    setQuotations(q);
    setReservations(r);
    setSales(s);
    setInstallments(inst);
    setPayments(p);
    setSessions(cs);
    setCommissions(com);
    if (s.length > 0 && !paySaleId) {
      const active = s.find(x => x.status !== 'LIQUIDADA') || s[0];
      setPaySaleId(active.id);
    }
    setLoading(false);
  };

  useEffect(() => {
    loadAll();
  }, [viewId]);

  const activeSession = sessions.find(s => s.status === 'ABIERTA');
  const canCreateSale = canPerformAction(user, MODULES.SALES, 'create');
  const canCreateCash = canPerformAction(user, MODULES.CASH_REGISTER, 'create');
  const canAuthorize = canPerformAction(user, MODULES.COMMISSIONS, 'authorize');

  const handleConvertQuoteToReserve = async (quote) => {
    const lot = lots.find(l => l.id === quote.lot_id) || { id: quote.lot_id, block: 'MZA', lot_number: quote.lot_label, total_price: quote.final_price };
    const client = clients.find(c => c.id === quote.client_id) || { id: quote.client_id, full_name: quote.client_name };
    setProcessing(true);
    const res = await ErpService.createReservationChained({
      lot,
      client,
      amount: round2(quote.down_payment * 0.25) || 10000,
      paymentMethod: 'TRANSFERENCIA',
      notes: `Convertido desde cotización ${quote.folio}`,
      user
    });
    setProcessing(false);
    if (!res.success) return notify(res.error || 'Error al apartar lote.', 'error');
    notify(`✅ Apartado ${res.reservation.folio} creado desde ${quote.folio}.`);
    loadAll();
  };

  const handleConvertToSale = async ({ lotId, clientId, clientName, quotationId, discountAmount = 0, downPayment, term = 36, rate = 12, freq = 'MENSUAL' }) => {
    const lot = lots.find(l => l.id === lotId);
    if (!lot) return notify('Lote no encontrado en catálogo.', 'error');
    const client = clients.find(c => c.id === clientId) || { id: clientId, full_name: clientName || 'Comprador' };
    setProcessing(true);
    const res = await ErpService.createSaleAtomic({
      lot,
      client,
      quotationId,
      discountAmount,
      downPaymentAmount: downPayment,
      termCount: term,
      annualRate: rate,
      frequency: freq,
      user
    });
    setProcessing(false);
    if (!res.success) return notify(res.error || 'No se pudo formalizar la venta.', 'error');
    notify(`🎉 Venta atómica ${res.sale.folio} creada (${res.installments.length} cuotas).`);
    loadAll();
  };

  const handleOpenCash = async () => {
    setProcessing(true);
    await ErpService.openCashSession({ openingAmount: Number(openingAmt) || 0, user });
    setProcessing(false);
    notify('✅ Sesión de caja abierta.');
    loadAll();
  };

  const handleCloseCash = async () => {
    if (!activeSession) return;
    setProcessing(true);
    const closed = await ErpService.closeCashSession({
      sessionId: activeSession.id,
      countedAmount: Number(countedAmt) || activeSession.expected_amount,
      user
    });
    setProcessing(false);
    setCountedAmt('');
    notify(`✅ Corte de caja cerrado. Diferencia: $${formatMXN(closed?.difference || 0)} MXN.`);
    loadAll();
  };

  const handleRegisterPayment = async (e) => {
    e.preventDefault();
    if (!paySaleId || !payAmount) return;
    const sale = sales.find(s => s.id === paySaleId || s.folio === paySaleId);
    setProcessing(true);
    const res = await ErpService.registerPaymentAtomic({
      sessionId: activeSession?.id || null,
      saleId: sale?.id || paySaleId,
      installmentId: payInstallmentId || null,
      lotId: sale?.lot_id,
      lotLabel: sale?.lot_label,
      clientId: sale?.client_id,
      clientName: sale?.client_name,
      amount: Number(payAmount),
      paymentMethod: payMethod,
      bankReference: payRef,
      concept: payConcept,
      applyMoratory,
      user
    });
    setProcessing(false);
    if (!res.success) return notify(res.error || 'Error registrando cobro.', 'error');
    notify(`✅ Cobro ${res.payment.folio} aplicado (${res.source.toUpperCase()}).`);
    setPayAmount('');
    setPayRef('');
    setPayInstallmentId('');
    loadAll();
    if (onOpenReceipt) onOpenReceipt(res.receipt);
  };

  if (loading) return <SkeletonTable rows={6} />;

  // -------------------- VISTA: COTIZACIONES --------------------
  if (viewId === 'quotations') {
    const availLots = lots.filter(l => ['disponible', 'apartado'].includes((l.status || '').toLowerCase()));
    return (
      <div style={{ display: 'flex', flexDirection: 'column', gap: '20px' }}>
        <div className="ar-card" style={{ padding: '20px', display: 'flex', justifyContent: 'space-between', alignItems: 'center', flexWrap: 'wrap', gap: '12px' }}>
          <div>
            <h1 style={{ fontSize: '20px', fontWeight: 800, color: 'var(--text-main)' }}>Cotizaciones Guardadas (Supabase)</h1>
            <p style={{ fontSize: '13px', color: 'var(--text-muted)' }}>Flujo comercial encadenado: genera cotización con tabla de amortización y conviértela en Apartado o Venta.</p>
          </div>
          {availLots[0] && (
            <button
              onClick={() => setQuoteModalLot(availLots[0])}
              className="ar-btn ar-btn-primary"
            >
              + Nueva Cotización Rápida
            </button>
          )}
        </div>

        {quotations.length === 0 ? (
          <EmptyState title="Sin cotizaciones guardadas" description="Abre el Mapa de Lotificación o presiona Nueva Cotización para generar una corrida financiera." actionLabel="Ir al Mapa" onAction={() => onNavigate('map')} />
        ) : (
          <div className="ar-card ar-table-scroll" style={{ padding: '16px' }}>
            <table className="tabular-nums" style={{ width: '100%', borderCollapse: 'collapse', fontSize: '13px' }}>
              <thead>
                <tr style={{ textAlign: 'left', color: 'var(--text-muted)', borderBottom: '1px solid var(--border-subtle)' }}>
                  <th style={{ padding: '10px' }}>Folio</th>
                  <th style={{ padding: '10px' }}>Lote</th>
                  <th style={{ padding: '10px' }}>Cliente</th>
                  <th style={{ padding: '10px' }}>Precio Final</th>
                  <th style={{ padding: '10px' }}>Enganche</th>
                  <th style={{ padding: '10px' }}>Cuota ({quotations[0]?.frequency || 'MENSUAL'})</th>
                  <th style={{ padding: '10px' }}>Acciones Encadenadas</th>
                </tr>
              </thead>
              <tbody>
                {quotations.map(q => (
                  <tr key={q.id} style={{ borderBottom: '1px solid var(--border-subtle)' }}>
                    <td style={{ padding: '10px', fontWeight: 700, color: 'var(--accent-cyan)' }}>{q.folio}</td>
                    <td style={{ padding: '10px' }}>{q.lot_label || q.lot_id}</td>
                    <td style={{ padding: '10px' }}>{q.client_name}</td>
                    <td style={{ padding: '10px', fontWeight: 700 }}>${formatMXN(q.final_price)}</td>
                    <td style={{ padding: '10px' }}>${formatMXN(q.down_payment)}</td>
                    <td style={{ padding: '10px', color: 'var(--accent-green)', fontWeight: 700 }}>${formatMXN(q.installment_payment || q.monthly_payment)} ({q.term_count || q.term_months}p)</td>
                    <td style={{ padding: '10px' }}>
                      <div className="ar-toolbar" style={{ gap: '8px' }}>
                        <button
                          disabled={processing}
                          onClick={() => handleConvertQuoteToReserve(q)}
                          className="ar-btn ar-btn-sm ar-btn-outline-amber"
                        >
                          {processing && <ActionSpinner size={12} />}
                          {processing ? 'Procesando...' : 'Convertir a Apartado'}
                        </button>
                        {canCreateSale && (
                          <button
                            disabled={processing}
                            onClick={() => handleConvertToSale({
                              lotId: q.lot_id,
                              clientId: q.client_id,
                              clientName: q.client_name,
                              quotationId: q.id,
                              discountAmount: q.discount_amount || 0,
                              downPayment: q.down_payment,
                              term: q.term_count || q.term_months || 36,
                              rate: q.annual_rate || q.annual_interest_rate || 12,
                              freq: q.frequency || 'MENSUAL'
                            })}
                            className="ar-btn ar-btn-sm ar-btn-outline-green"
                          >
                            {processing && <ActionSpinner size={12} />}
                            {processing ? 'Procesando...' : 'Convertir a Venta'}
                          </button>
                        )}
                      </div>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}

        <QuotationModal
          isOpen={Boolean(quoteModalLot)}
          onClose={() => { setQuoteModalLot(null); loadAll(); }}
          lot={quoteModalLot}
          client={quoteModalClient}
          user={user}
          onToast={notify}
          onConvertToReservation={(q) => { setQuoteModalLot(null); handleConvertQuoteToReserve(q); }}
          onConvertToSale={(q) => {
            setQuoteModalLot(null);
            handleConvertToSale({
              lotId: q.lot_id,
              clientId: q.client_id,
              clientName: q.client_name,
              quotationId: q.id,
              discountAmount: q.discount_amount,
              downPayment: q.down_payment,
              term: q.term_count,
              rate: q.annual_rate,
              freq: q.frequency
            });
          }}
        />
      </div>
    );
  }

  // -------------------- VISTA: APARTADOS --------------------
  if (viewId === 'reservations') {
    return (
      <div style={{ display: 'flex', flexDirection: 'column', gap: '20px' }}>
        <div className="ar-card" style={{ padding: '20px', display: 'flex', justifyContent: 'space-between', alignItems: 'center', flexWrap: 'wrap', gap: '12px' }}>
          <div>
            <h1 style={{ fontSize: '20px', fontWeight: 800, color: 'var(--text-main)' }}>Apartados y Reservas con Vigencia</h1>
            <p style={{ fontSize: '13px', color: 'var(--text-muted)' }}>Control de concurrencia atómica (`create_reservation_atomic`) y contador regresivo hacia vencimiento.</p>
          </div>
          <button onClick={() => onNavigate('map')} className="ar-btn ar-btn-amber">
            + Apartar en Mapa
          </button>
        </div>

        {reservations.length === 0 ? (
          <EmptyState title="Sin apartados vigentes" description="Selecciona un lote disponible en Lotificación para apartar con bloqueo atómico." actionLabel="Abrir Mapa" onAction={() => onNavigate('map')} />
        ) : (
          <div className="ar-card ar-table-scroll" style={{ padding: '16px' }}>
            <table className="tabular-nums" style={{ width: '100%', borderCollapse: 'collapse', fontSize: '13px' }}>
              <thead>
                <tr style={{ textAlign: 'left', color: 'var(--text-muted)', borderBottom: '1px solid var(--border-subtle)' }}>
                  <th style={{ padding: '10px' }}>Folio</th>
                  <th style={{ padding: '10px' }}>Lote</th>
                  <th style={{ padding: '10px' }}>Cliente</th>
                  <th style={{ padding: '10px' }}>Anticipo</th>
                  <th style={{ padding: '10px' }}>Vigencia</th>
                  <th style={{ padding: '10px' }}>Estatus</th>
                  <th style={{ padding: '10px' }}>Acción</th>
                </tr>
              </thead>
              <tbody>
                {reservations.map(r => {
                  const countdown = getCountdownText(r.expires_at);
                  return (
                    <tr key={r.id} style={{ borderBottom: '1px solid var(--border-subtle)' }}>
                      <td style={{ padding: '10px', fontWeight: 700, color: 'var(--accent-amber)' }}>{r.folio}</td>
                      <td style={{ padding: '10px' }}>{r.lot_label || r.lot_id}</td>
                      <td style={{ padding: '10px' }}>{r.client_name}</td>
                      <td style={{ padding: '10px', fontWeight: 700 }}>${formatMXN(r.amount)}</td>
                      <td style={{ padding: '10px', color: countdown === 'VENCIDO' ? 'var(--accent-rose)' : 'var(--accent-cyan)', fontWeight: 700 }}>{countdown}</td>
                      <td style={{ padding: '10px' }}>{r.status}</td>
                      <td style={{ padding: '10px' }}>
                        {canCreateSale && r.status === 'ACTIVA' && (
                          <button
                            disabled={processing}
                            onClick={() => handleConvertToSale({
                              lotId: r.lot_id,
                              clientId: r.client_id,
                              clientName: r.client_name,
                              downPayment: r.amount * 3,
                              term: 36,
                              rate: 12,
                              freq: 'MENSUAL'
                            })}
                            className="ar-btn ar-btn-sm ar-btn-outline-green"
                          >
                            {processing && <ActionSpinner size={12} />}
                            {processing ? 'Procesando...' : 'Formalizar Venta'}
                          </button>
                        )}
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        )}
      </div>
    );
  }

  // -------------------- VISTA: VENTAS --------------------
  if (viewId === 'sales') {
    const sellableLots = lots.filter(l => ['disponible', 'apartado', 'reservado'].includes((l.status || '').toLowerCase()));
    const selectedLot = sellableLots.find(l => l.id === saleLotId) || sellableLots[0];
    const salePreview = selectedLot ? calculateAmortization({
      areaM2: selectedLot.area || 200,
      pricePerM2: selectedLot.price_per_m2 || 1250,
      listPrice: selectedLot.total_price,
      discountAmount: Number(saleDiscount) || 0,
      minAuthorizedPrice: selectedLot.min_authorized_price,
      canAuthorize: canPerformAction(user, MODULES.SALES, 'authorize'),
      downPaymentPercent: Number(saleDownPct) || 20,
      termCount: Number(saleTerm) || 36,
      annualRate: Number(saleRate) || 0,
      frequency: saleFreq
    }) : null;
    const saleInstallments = selectedSaleId ? installments.filter(i => i.sale_id === selectedSaleId) : [];

    return (
      <div style={{ display: 'flex', flexDirection: 'column', gap: '20px' }}>
        {canCreateSale && selectedLot && (
          <div className="ar-card" style={{ padding: '20px' }}>
            <h2 style={{ fontSize: '17px', fontWeight: 800, color: 'var(--accent-green)', marginBottom: '12px' }}>Formalizar Nueva Venta Atómica (`create_sale_atomic`)</h2>
            <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(170px, 1fr))', gap: '12px' }}>
              <div>
                <label style={{ fontSize: '11px', color: 'var(--text-muted)', display: 'block', marginBottom: '4px' }}>Lote Disponible/Apartado</label>
                <select value={selectedLot.id} onChange={e => setSaleLotId(e.target.value)} style={{ width: '100%', padding: '9px', borderRadius: '8px', backgroundColor: 'var(--bg-surface)', color: 'var(--text-main)', border: '1px solid var(--border-subtle)' }}>
                  {sellableLots.map(l => <option key={l.id} value={l.id}>{l.block} Lote {l.lot_number} (${formatMXN(l.total_price)})</option>)}
                </select>
              </div>
              <div>
                <label style={{ fontSize: '11px', color: 'var(--text-muted)', display: 'block', marginBottom: '4px' }}>Cliente</label>
                <select value={saleClientId} onChange={e => setSaleClientId(e.target.value)} style={{ width: '100%', padding: '9px', borderRadius: '8px', backgroundColor: 'var(--bg-surface)', color: 'var(--text-main)', border: '1px solid var(--border-subtle)' }}>
                  {clients.map(c => <option key={c.id} value={c.id}>{c.full_name}</option>)}
                </select>
              </div>
              <div>
                <label style={{ fontSize: '11px', color: 'var(--text-muted)', display: 'block', marginBottom: '4px' }}>Descuento ($)</label>
                <input type="number" value={saleDiscount} onChange={e => setSaleDiscount(Number(e.target.value))} style={{ width: '100%', padding: '9px', borderRadius: '8px', backgroundColor: 'var(--bg-surface)', color: 'var(--text-main)', border: '1px solid var(--border-subtle)' }} />
              </div>
              <div>
                <label style={{ fontSize: '11px', color: 'var(--text-muted)', display: 'block', marginBottom: '4px' }}>Enganche (%)</label>
                <input type="number" value={saleDownPct} onChange={e => setSaleDownPct(Number(e.target.value))} style={{ width: '100%', padding: '9px', borderRadius: '8px', backgroundColor: 'var(--bg-surface)', color: 'var(--text-main)', border: '1px solid var(--border-subtle)' }} />
              </div>
              <div>
                <label style={{ fontSize: '11px', color: 'var(--text-muted)', display: 'block', marginBottom: '4px' }}>Frecuencia</label>
                <select value={saleFreq} onChange={e => setSaleFreq(e.target.value)} style={{ width: '100%', padding: '9px', borderRadius: '8px', backgroundColor: 'var(--bg-surface)', color: 'var(--text-main)', border: '1px solid var(--border-subtle)' }}>
                  {Object.values(PAYMENT_FREQUENCIES).map(f => <option key={f.code} value={f.code}>{f.label}</option>)}
                </select>
              </div>
              <div>
                <label style={{ fontSize: '11px', color: 'var(--text-muted)', display: 'block', marginBottom: '4px' }}>Cuotas / Tasa %</label>
                <div style={{ display: 'flex', gap: '6px' }}>
                  <input type="number" value={saleTerm} onChange={e => setSaleTerm(Number(e.target.value))} style={{ width: '50%', padding: '9px', borderRadius: '8px', backgroundColor: 'var(--bg-surface)', color: 'var(--text-main)', border: '1px solid var(--border-subtle)' }} />
                  <input type="number" value={saleRate} onChange={e => setSaleRate(Number(e.target.value))} style={{ width: '50%', padding: '9px', borderRadius: '8px', backgroundColor: 'var(--bg-surface)', color: 'var(--text-main)', border: '1px solid var(--border-subtle)' }} />
                </div>
              </div>
            </div>

            {salePreview && (
              <div className="tabular-nums" style={{ marginTop: '14px', display: 'flex', justifyContent: 'space-between', alignItems: 'center', flexWrap: 'wrap', gap: '12px', padding: '12px', borderRadius: '10px', backgroundColor: 'var(--bg-surface)' }}>
                <div style={{ fontSize: '13px' }}>
                  Precio Final: <strong>${formatMXN(salePreview.finalPrice)}</strong> • Enganche: <strong>${formatMXN(salePreview.downPaymentAmount)}</strong> • Cuota: <strong style={{ color: 'var(--accent-cyan)' }}>${formatMXN(salePreview.installmentPayment)}</strong>
                  {salePreview.warning && <div style={{ color: 'var(--accent-rose)', fontSize: '12px', marginTop: '4px' }}>{salePreview.warning}</div>}
                </div>
                <button
                  disabled={processing || !salePreview.authorizedValid}
                  onClick={() => handleConvertToSale({
                    lotId: selectedLot.id,
                    clientId: saleClientId || clients[0]?.id,
                    clientName: clients.find(c => c.id === saleClientId)?.full_name || clients[0]?.full_name,
                    discountAmount: Number(saleDiscount) || 0,
                    downPayment: salePreview.downPaymentAmount,
                    term: saleTerm,
                    rate: saleRate,
                    freq: saleFreq
                  })}
                  className="ar-btn ar-btn-success"
                >
                  {processing && <ActionSpinner />}
                  {processing ? 'Procesando...' : 'Confirmar Venta y Generar Pagarés'}
                </button>
              </div>
            )}
          </div>
        )}

        <div className="ar-card ar-table-scroll" style={{ padding: '20px' }}>
          <h2 style={{ fontSize: '17px', fontWeight: 800, marginBottom: '12px' }}>Contratos y Ventas Registradas</h2>
          <table className="tabular-nums" style={{ width: '100%', borderCollapse: 'collapse', fontSize: '13px' }}>
            <thead>
              <tr style={{ textAlign: 'left', color: 'var(--text-muted)', borderBottom: '1px solid var(--border-subtle)' }}>
                <th style={{ padding: '10px' }}>Folio</th>
                <th style={{ padding: '10px' }}>Lote</th>
                <th style={{ padding: '10px' }}>Cliente</th>
                <th style={{ padding: '10px' }}>Precio Venta</th>
                <th style={{ padding: '10px' }}>Saldo Insoluto</th>
                <th style={{ padding: '10px' }}>Estatus</th>
                <th style={{ padding: '10px' }}>Cuotas</th>
              </tr>
            </thead>
            <tbody>
              {sales.map(s => (
                <tr key={s.id} style={{ borderBottom: '1px solid var(--border-subtle)' }}>
                  <td style={{ padding: '10px', fontWeight: 700, color: 'var(--accent-cyan)' }}>{s.folio}</td>
                  <td style={{ padding: '10px' }}>{s.lot_label || s.lot_id}</td>
                  <td style={{ padding: '10px' }}>{s.client_name}</td>
                  <td style={{ padding: '10px' }}>${formatMXN(s.sale_price)}</td>
                  <td style={{ padding: '10px', fontWeight: 700, color: s.current_balance <= 0 ? 'var(--accent-green)' : 'var(--accent-amber)' }}>${formatMXN(s.current_balance)}</td>
                  <td style={{ padding: '10px', fontWeight: 700 }}>{s.status}</td>
                  <td style={{ padding: '10px' }}>
                    <ResponsiveActionGroup
                      compact
                      maxVisibleMobile={2}
                      actions={[
                        {
                          key: 'installments',
                          label: selectedSaleId === s.id ? 'Ocultar' : 'Ver Cuotas',
                          variant: 'ar-btn-outline-cyan',
                          onClick: () => setSelectedSaleId(selectedSaleId === s.id ? null : s.id)
                        },
                        {
                          key: 'statement',
                          label: 'Estado de Cuenta',
                          variant: 'ar-btn-outline-purple',
                          icon: <PrinterIcon size={13} />,
                          onClick: () => setStatementSale(s)
                        }
                      ]}
                    />
                  </td>
                </tr>
              ))}
            </tbody>
          </table>

          {selectedSaleId && (
            <div style={{ marginTop: '16px', padding: '14px', borderRadius: '10px', backgroundColor: 'var(--bg-surface)' }}>
              <div style={{ fontWeight: 700, marginBottom: '8px', fontSize: '13px' }}>Tabla de Cuotas (`sale_installments`) — {selectedSaleId}</div>
              <div style={{ maxHeight: '220px', overflowY: 'auto' }}>
                <table className="tabular-nums" style={{ width: '100%', fontSize: '12px', borderCollapse: 'collapse' }}>
                  <thead>
                    <tr style={{ color: 'var(--text-muted)', textAlign: 'left' }}>
                      <th style={{ padding: '6px' }}>#</th>
                      <th style={{ padding: '6px' }}>Vencimiento</th>
                      <th style={{ padding: '6px' }}>Cuota</th>
                      <th style={{ padding: '6px' }}>Pagado</th>
                      <th style={{ padding: '6px' }}>Saldo</th>
                      <th style={{ padding: '6px' }}>Estatus</th>
                    </tr>
                  </thead>
                  <tbody>
                    {saleInstallments.map(i => (
                      <tr key={i.id} style={{ borderTop: '1px solid var(--border-subtle)' }}>
                        <td style={{ padding: '6px' }}>{i.installment_number}</td>
                        <td style={{ padding: '6px' }}>{i.due_date}</td>
                        <td style={{ padding: '6px' }}>${formatMXN(i.amount_due)}</td>
                        <td style={{ padding: '6px' }}>${formatMXN(i.amount_paid)}</td>
                        <td style={{ padding: '6px', fontWeight: 700 }}>${formatMXN(i.balance)}</td>
                        <td style={{ padding: '6px' }}>{i.status}</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </div>
          )}
        </div>

        <DocumentOutputCenterModal
          isOpen={Boolean(statementSale)}
          onClose={() => setStatementSale(null)}
          title={statementSale ? `Estado de Cuenta — ${statementSale.folio}` : 'Estado de Cuenta'}
          docType="ESTADO_DE_CUENTA"
          folio={statementSale ? `EDO-${statementSale.folio}` : 'EDO-001'}
          pdfFileName={statementSale ? `Estado_Cuenta_${statementSale.folio}.pdf` : 'Estado_Cuenta.pdf'}
          user={user}
          onToast={notify}
          buildPdfBlob={({ notes, signature }) => {
            const stmtInsts = installments.filter(i => i.sale_id === statementSale?.id);
            const stmtPays = payments.filter(p => p.sale_id === statementSale?.id);
            return buildAccountStatementPdf({
              sale: statementSale,
              installments: stmtInsts,
              payments: stmtPays,
              companySettings,
              notes,
              signature
            });
          }}
          renderPreview={() => {
            if (!statementSale) return null;
            const stmtInsts = installments.filter(i => i.sale_id === statementSale.id);
            const stmtPays = payments.filter(p => p.sale_id === statementSale.id);
            return (
              <div style={{ fontSize: '12px', color: '#0F172A' }}>
                <div style={{ borderBottom: '2px solid #0284C7', paddingBottom: '8px', marginBottom: '10px', display: 'flex', justifyContent: 'space-between', flexWrap: 'wrap', gap: '8px' }}>
                  <div>
                    <strong style={{ fontSize: '15px', color: '#0284C7' }}>{companySettings?.name || 'AR CONTROL INTELIGENTE'}</strong>
                    <div style={{ fontSize: '11px', color: '#475569' }}>Estado de Cuenta Oficial · {statementSale.client_name}</div>
                  </div>
                  <div style={{ textAlign: 'right', fontSize: '11px' }}>
                    <strong>FOLIO: {statementSale.folio}</strong>
                    <div>{statementSale.lot_label || statementSale.lot_id}</div>
                  </div>
                </div>
                <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(150px, 1fr))', gap: '8px', marginBottom: '12px' }}>
                  <div style={{ backgroundColor: '#F8FAFC', padding: '8px', borderRadius: '6px' }}>
                    <div style={{ fontSize: '10px', color: '#64748B' }}>PRECIO PACTADO</div>
                    <strong>${formatMXN(statementSale.sale_price)} MXN</strong>
                  </div>
                  <div style={{ backgroundColor: '#F8FAFC', padding: '8px', borderRadius: '6px' }}>
                    <div style={{ fontSize: '10px', color: '#64748B' }}>SALDO INSOLUTO ACTUAL</div>
                    <strong style={{ color: '#D97706' }}>${formatMXN(statementSale.current_balance)} MXN</strong>
                  </div>
                  <div style={{ backgroundColor: '#F8FAFC', padding: '8px', borderRadius: '6px' }}>
                    <div style={{ fontSize: '10px', color: '#64748B' }}>CUOTAS / PAGOS</div>
                    <strong>{stmtInsts.length} cuotas · {stmtPays.length} recibos</strong>
                  </div>
                </div>
                <table style={{ width: '100%', fontSize: '11px', borderCollapse: 'collapse' }}>
                  <thead>
                    <tr style={{ textAlign: 'left', borderBottom: '1px solid #CBD5E1', color: '#475569' }}>
                      <th style={{ padding: '4px' }}>#</th>
                      <th style={{ padding: '4px' }}>Vence</th>
                      <th style={{ padding: '4px' }}>Importe</th>
                      <th style={{ padding: '4px' }}>Saldo</th>
                      <th style={{ padding: '4px' }}>Estatus</th>
                    </tr>
                  </thead>
                  <tbody>
                    {stmtInsts.slice(0, 12).map(i => (
                      <tr key={i.id} style={{ borderBottom: '1px solid #E2E8F0' }}>
                        <td style={{ padding: '4px' }}>#{i.installment_number}</td>
                        <td style={{ padding: '4px' }}>{i.due_date}</td>
                        <td style={{ padding: '4px' }}>${formatMXN(i.amount_due)}</td>
                        <td style={{ padding: '4px' }}>${formatMXN(i.balance)}</td>
                        <td style={{ padding: '4px' }}>{i.status}</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            );
          }}
        />
      </div>
    );
  }

  // -------------------- VISTA: SIMULADOR FINANCIAMIENTO --------------------
  if (viewId === 'financing') {
    const plan = calculateAmortization({
      areaM2: simArea,
      pricePerM2: simPriceM2,
      discountAmount: simDiscount,
      canAuthorize: canPerformAction(user, MODULES.SALES, 'authorize'),
      downPaymentPercent: simDownPct,
      termCount: simTerm,
      annualRate: simRate,
      frequency: simFreq
    });

    return (
      <div style={{ display: 'flex', flexDirection: 'column', gap: '20px' }}>
        <div className="ar-card" style={{ padding: '20px' }}>
          <h1 style={{ fontSize: '20px', fontWeight: 800, marginBottom: '4px' }}>Motor de Financiamiento y Amortización Exacta</h1>
          <p style={{ fontSize: '13px', color: 'var(--text-muted)', marginBottom: '16px' }}>Amortización francesa sobre saldos insolutos con ajuste de centavos en tasa 0% y validación de precio mínimo.</p>
          <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(150px, 1fr))', gap: '12px' }}>
            <div><label style={{ fontSize: '11px', color: 'var(--text-muted)' }}>Superficie (m²)</label><input type="number" value={simArea} onChange={e => setSimArea(Number(e.target.value))} style={{ width: '100%', padding: '9px', borderRadius: '8px', backgroundColor: 'var(--bg-surface)', color: 'var(--text-main)', border: '1px solid var(--border-subtle)' }} /></div>
            <div><label style={{ fontSize: '11px', color: 'var(--text-muted)' }}>Precio / m² ($)</label><input type="number" value={simPriceM2} onChange={e => setSimPriceM2(Number(e.target.value))} style={{ width: '100%', padding: '9px', borderRadius: '8px', backgroundColor: 'var(--bg-surface)', color: 'var(--text-main)', border: '1px solid var(--border-subtle)' }} /></div>
            <div><label style={{ fontSize: '11px', color: 'var(--text-muted)' }}>Descuento ($)</label><input type="number" value={simDiscount} onChange={e => setSimDiscount(Number(e.target.value))} style={{ width: '100%', padding: '9px', borderRadius: '8px', backgroundColor: 'var(--bg-surface)', color: 'var(--text-main)', border: '1px solid var(--border-subtle)' }} /></div>
            <div><label style={{ fontSize: '11px', color: 'var(--text-muted)' }}>Enganche (%)</label><input type="number" value={simDownPct} onChange={e => setSimDownPct(Number(e.target.value))} style={{ width: '100%', padding: '9px', borderRadius: '8px', backgroundColor: 'var(--bg-surface)', color: 'var(--text-main)', border: '1px solid var(--border-subtle)' }} /></div>
            <div><label style={{ fontSize: '11px', color: 'var(--text-muted)' }}>Frecuencia</label><select value={simFreq} onChange={e => setSimFreq(e.target.value)} style={{ width: '100%', padding: '9px', borderRadius: '8px', backgroundColor: 'var(--bg-surface)', color: 'var(--text-main)', border: '1px solid var(--border-subtle)' }}>{Object.values(PAYMENT_FREQUENCIES).map(f => <option key={f.code} value={f.code}>{f.label}</option>)}</select></div>
            <div><label style={{ fontSize: '11px', color: 'var(--text-muted)' }}>Cuotas</label><input type="number" value={simTerm} onChange={e => setSimTerm(Number(e.target.value))} style={{ width: '100%', padding: '9px', borderRadius: '8px', backgroundColor: 'var(--bg-surface)', color: 'var(--text-main)', border: '1px solid var(--border-subtle)' }} /></div>
            <div><label style={{ fontSize: '11px', color: 'var(--text-muted)' }}>Tasa Anual (%)</label><input type="number" step="0.5" value={simRate} onChange={e => setSimRate(Number(e.target.value))} style={{ width: '100%', padding: '9px', borderRadius: '8px', backgroundColor: 'var(--bg-surface)', color: 'var(--text-main)', border: '1px solid var(--border-subtle)' }} /></div>
          </div>

          <div className="tabular-nums" style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(170px, 1fr))', gap: '12px', marginTop: '16px' }}>
            <div style={{ padding: '12px', borderRadius: '10px', backgroundColor: 'var(--bg-surface)' }}><div style={{ fontSize: '11px', color: 'var(--text-muted)' }}>Precio Lista / Final</div><div style={{ fontWeight: 800, fontSize: '16px' }}>${formatMXN(plan.finalPrice)}</div></div>
            <div style={{ padding: '12px', borderRadius: '10px', backgroundColor: 'var(--bg-surface)' }}><div style={{ fontSize: '11px', color: 'var(--text-muted)' }}>Saldo a Financiar</div><div style={{ fontWeight: 800, fontSize: '16px', color: 'var(--accent-cyan)' }}>${formatMXN(plan.financedBalance)}</div></div>
            <div style={{ padding: '12px', borderRadius: '10px', backgroundColor: 'var(--bg-surface)' }}><div style={{ fontSize: '11px', color: 'var(--text-muted)' }}>Cuota {plan.frequencyLabel}</div><div style={{ fontWeight: 800, fontSize: '16px', color: 'var(--accent-green)' }}>${formatMXN(plan.installmentPayment)}</div></div>
            <div style={{ padding: '12px', borderRadius: '10px', backgroundColor: 'var(--bg-surface)' }}><div style={{ fontSize: '11px', color: 'var(--text-muted)' }}>Interés Total</div><div style={{ fontWeight: 800, fontSize: '16px', color: 'var(--accent-purple)' }}>${formatMXN(plan.totalInterest)}</div></div>
          </div>
        </div>

        <div className="ar-card" style={{ padding: '18px', maxHeight: '360px', overflowY: 'auto' }}>
          <table className="tabular-nums" style={{ width: '100%', borderCollapse: 'collapse', fontSize: '12px' }}>
            <thead>
              <tr style={{ textAlign: 'left', color: 'var(--text-muted)', borderBottom: '1px solid var(--border-subtle)' }}>
                <th style={{ padding: '8px' }}>#</th>
                <th style={{ padding: '8px' }}>Fecha</th>
                <th style={{ padding: '8px' }}>Saldo Inicial</th>
                <th style={{ padding: '8px' }}>Cuota</th>
                <th style={{ padding: '8px' }}>Capital</th>
                <th style={{ padding: '8px' }}>Interés</th>
                <th style={{ padding: '8px' }}>Saldo Final</th>
              </tr>
            </thead>
            <tbody>
              {plan.schedule.map(row => (
                <tr key={row.installment_number} style={{ borderBottom: '1px solid var(--border-subtle)' }}>
                  <td style={{ padding: '8px', fontWeight: 700 }}>{row.installment_number}</td>
                  <td style={{ padding: '8px' }}>{row.due_date}</td>
                  <td style={{ padding: '8px' }}>${formatMXN(row.initial_balance)}</td>
                  <td style={{ padding: '8px', fontWeight: 700, color: 'var(--accent-cyan)' }}>${formatMXN(row.payment_amount)}</td>
                  <td style={{ padding: '8px' }}>${formatMXN(row.principal_amount)}</td>
                  <td style={{ padding: '8px' }}>${formatMXN(row.interest_amount)}</td>
                  <td style={{ padding: '8px' }}>${formatMXN(row.final_balance)}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </div>
    );
  }

  // -------------------- VISTA: COMISIONES --------------------
  if (viewId === 'commissions') {
    return (
      <div className="ar-card" style={{ padding: '20px', overflowX: 'auto' }}>
        <h1 style={{ fontSize: '20px', fontWeight: 800, marginBottom: '4px' }}>Comisiones de Asesores (`advisor_commissions`)</h1>
        <p style={{ fontSize: '13px', color: 'var(--text-muted)', marginBottom: '16px' }}>Generación automática al cerrar venta atómica y autorización de liquidación.</p>
        <table className="tabular-nums" style={{ width: '100%', borderCollapse: 'collapse', fontSize: '13px' }}>
          <thead>
            <tr style={{ textAlign: 'left', color: 'var(--text-muted)', borderBottom: '1px solid var(--border-subtle)' }}>
              <th style={{ padding: '10px' }}>Folio</th>
              <th style={{ padding: '10px' }}>Asesor</th>
              <th style={{ padding: '10px' }}>Lote / Venta</th>
              <th style={{ padding: '10px' }}>Base Venta</th>
              <th style={{ padding: '10px' }}>%</th>
              <th style={{ padding: '10px' }}>Comisión</th>
              <th style={{ padding: '10px' }}>Estatus</th>
              <th style={{ padding: '10px' }}>Acción</th>
            </tr>
          </thead>
          <tbody>
            {commissions.map(c => (
              <tr key={c.id} style={{ borderBottom: '1px solid var(--border-subtle)' }}>
                <td style={{ padding: '10px', fontWeight: 700, color: 'var(--accent-purple)' }}>{c.folio}</td>
                <td style={{ padding: '10px' }}>{c.advisor_name}</td>
                <td style={{ padding: '10px' }}>{c.lot_label} ({c.sale_id})</td>
                <td style={{ padding: '10px' }}>${formatMXN(c.base_amount)}</td>
                <td style={{ padding: '10px' }}>{c.rate_pct}%</td>
                <td style={{ padding: '10px', fontWeight: 800, color: 'var(--accent-green)' }}>${formatMXN(c.commission_amount)}</td>
                <td style={{ padding: '10px', fontWeight: 700 }}>{c.status}</td>
                <td style={{ padding: '10px' }}>
                  {canAuthorize && c.status !== 'PAGADA' ? (
                    <button
                      disabled={liquidatingId === c.id}
                      onClick={async () => {
                        setLiquidatingId(c.id);
                        try {
                          await ErpService.liquidateCommission(c.id, user);
                          notify(`✅ Comisión ${c.folio} liquidada.`);
                          loadAll();
                        } finally {
                          setLiquidatingId(null);
                        }
                      }}
                      className="ar-btn ar-btn-sm ar-btn-success"
                    >
                      {liquidatingId === c.id && <ActionSpinner size={12} />}
                      {liquidatingId === c.id ? 'Procesando...' : 'Autorizar y Liquidar'}
                    </button>
                  ) : (
                    <span style={{ fontSize: '12px', color: 'var(--text-muted)' }}>—</span>
                  )}
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    );
  }

  // -------------------- VISTA: CAJA Y COBRANZA (`cash_register` & `finance`) --------------------
  const saleInsts = installments.filter(i => i.sale_id === paySaleId && i.status !== 'PAGADO');
  const overdueList = installments
    .filter(i => i.status !== 'PAGADO' && i.balance > 0 && new Date(i.due_date) < new Date())
    .map(i => ({ ...i, ...calculateMoratoryInterest({ overdueBalance: i.balance, dueDate: i.due_date }) }));

  return (
    <div style={{ display: 'flex', flexDirection: 'column', gap: '20px' }}>
      {/* Sesión de Caja (Apertura / Corte) */}
      <div className="ar-card" style={{ padding: '20px' }}>
        <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', flexWrap: 'wrap', gap: '12px' }}>
          <div>
            <h1 style={{ fontSize: '20px', fontWeight: 800, color: 'var(--text-main)' }}>
              {viewId === 'finance' ? 'Cobranza, Moratorios y Cartera Vencida' : 'Caja Operativa y Cobros Atómicos'}
            </h1>
            <p style={{ fontSize: '13px', color: 'var(--text-muted)' }}>
              {activeSession
                ? `Turno abierto (${activeSession.id}) • Fondo: $${formatMXN(activeSession.opening_amount)} • Esperado en corte: $${formatMXN(activeSession.expected_amount)} MXN`
                : 'Sin sesión de caja abierta. Abre turno para controlar efectivo y corte diario.'}
            </p>
          </div>
          {canCreateCash && (
            activeSession ? (
              <div className="ar-toolbar">
                <input
                  type="number"
                  placeholder="Monto contado ($)"
                  value={countedAmt}
                  onChange={e => setCountedAmt(e.target.value)}
                  className="ar-input tabular-nums"
                  style={{ width: '160px' }}
                />
                <button onClick={handleCloseCash} disabled={processing} className="ar-btn ar-btn-sm ar-btn-danger-solid">
                  {processing && <ActionSpinner size={12} />}
                  {processing ? 'Cerrando...' : 'Cerrar / Corte Caja'}
                </button>
              </div>
            ) : (
              <div className="ar-toolbar">
                <input
                  type="number"
                  value={openingAmt}
                  onChange={e => setOpeningAmt(e.target.value)}
                  className="ar-input tabular-nums"
                  style={{ width: '140px' }}
                />
                <button onClick={handleOpenCash} disabled={processing} className="ar-btn ar-btn-sm ar-btn-success">
                  {processing && <ActionSpinner size={12} />}
                  {processing ? 'Abriendo...' : 'Abrir Sesión de Caja'}
                </button>
              </div>
            )
          )}
        </div>
      </div>

      {/* Formulario de Cobro Atómico (register_payment_atomic) */}
      {canCreateCash && (
        <form onSubmit={handleRegisterPayment} className="ar-card" style={{ padding: '20px' }}>
          <h2 style={{ fontSize: '16px', fontWeight: 800, color: 'var(--accent-cyan)', marginBottom: '12px', display: 'flex', alignItems: 'center', gap: '8px' }}>
            <ReceiptIcon size={18} color="var(--accent-cyan)" /> Registrar Cobro Atómico (`register_payment_atomic`)
          </h2>
          <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(180px, 1fr))', gap: '12px' }}>
            <div>
              <label style={{ fontSize: '11px', color: 'var(--text-muted)', display: 'block', marginBottom: '4px' }}>Contrato / Venta</label>
              <select value={paySaleId} onChange={e => { setPaySaleId(e.target.value); setPayInstallmentId(''); }} style={{ width: '100%', padding: '9px', borderRadius: '8px', backgroundColor: 'var(--bg-surface)', color: 'var(--text-main)', border: '1px solid var(--border-subtle)' }}>
                {sales.map(s => <option key={s.id} value={s.id}>{s.folio} — {s.client_name} (Saldo ${formatMXN(s.current_balance)})</option>)}
              </select>
            </div>
            <div>
              <label style={{ fontSize: '11px', color: 'var(--text-muted)', display: 'block', marginBottom: '4px' }}>Cuota / Abono</label>
              <select
                value={payInstallmentId}
                onChange={e => {
                  const id = e.target.value;
                  setPayInstallmentId(id);
                  const inst = saleInsts.find(x => x.id === id);
                  if (inst) {
                    const m = calculateMoratoryInterest({ overdueBalance: inst.balance, dueDate: inst.due_date });
                    setPayAmount(round2(inst.balance + (applyMoratory ? m.moratoryInterest : 0)));
                    setPayConcept(`Mensualidad #${inst.installment_number}${m.isOverdue ? ` (+$${formatMXN(m.moratoryInterest)} mora)` : ''}`);
                  }
                }}
                style={{ width: '100%', padding: '9px', borderRadius: '8px', backgroundColor: 'var(--bg-surface)', color: 'var(--text-main)', border: '1px solid var(--border-subtle)' }}
              >
                <option value="">Abono directo a capital</option>
                {saleInsts.map(i => (
                  <option key={i.id} value={i.id}>Cuota #{i.installment_number} ({i.due_date}) — ${formatMXN(i.balance)}</option>
                ))}
              </select>
            </div>
            <div>
              <label style={{ fontSize: '11px', color: 'var(--text-muted)', display: 'block', marginBottom: '4px' }}>Importe a Cobrar ($ MXN)</label>
              <input type="number" step="0.01" required value={payAmount} onChange={e => setPayAmount(e.target.value)} style={{ width: '100%', padding: '9px', borderRadius: '8px', backgroundColor: 'var(--bg-surface)', color: 'var(--text-main)', border: '1px solid var(--border-subtle)' }} />
            </div>
            <div>
              <label style={{ fontSize: '11px', color: 'var(--text-muted)', display: 'block', marginBottom: '4px' }}>Método de Pago</label>
              <select value={payMethod} onChange={e => setPayMethod(e.target.value)} style={{ width: '100%', padding: '9px', borderRadius: '8px', backgroundColor: 'var(--bg-surface)', color: 'var(--text-main)', border: '1px solid var(--border-subtle)' }}>
                <option>Transferencia Bancaria SPEI</option>
                <option>Efectivo en Caja</option>
                <option>Tarjeta Débito / Crédito</option>
                <option>Depósito Referenciado</option>
              </select>
            </div>
            <div>
              <label style={{ fontSize: '11px', color: 'var(--text-muted)', display: 'block', marginBottom: '4px' }}>Referencia / Concepto</label>
              <input type="text" placeholder="Ej. SPEI-9981" value={payRef} onChange={e => setPayRef(e.target.value)} style={{ width: '100%', padding: '9px', borderRadius: '8px', backgroundColor: 'var(--bg-surface)', color: 'var(--text-main)', border: '1px solid var(--border-subtle)' }} />
            </div>
          </div>

          <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginTop: '14px', flexWrap: 'wrap', gap: '10px' }}>
            <label style={{ fontSize: '12px', color: 'var(--text-muted)', display: 'flex', alignItems: 'center', gap: '6px', cursor: 'pointer' }}>
              <input type="checkbox" checked={applyMoratory} onChange={e => setApplyMoratory(e.target.checked)} />
              Calcular interés moratorio automático (3% mensual sobre días vencidos)
            </label>
            <button type="submit" disabled={processing} className="ar-btn ar-btn-primary">
              {processing && <ActionSpinner />}
              {processing ? 'Procesando...' : 'Cobrar y Emitir Recibo'}
            </button>
          </div>
        </form>
      )}

      {/* Cartera Vencida con Moratorios */}
      {overdueList.length > 0 && (
        <div className="ar-card ar-table-scroll" style={{ padding: '20px', borderColor: 'rgba(255, 51, 102, 0.4)' }}>
          <h3 style={{ fontSize: '15px', fontWeight: 800, color: 'var(--accent-rose)', marginBottom: '10px' }}>Cuotas Vencidas con Moratorios Automáticos ({overdueList.length})</h3>
          <table className="tabular-nums" style={{ width: '100%', borderCollapse: 'collapse', fontSize: '12px' }}>
            <thead>
              <tr style={{ textAlign: 'left', color: 'var(--text-muted)', borderBottom: '1px solid var(--border-subtle)' }}>
                <th style={{ padding: '8px' }}>Cliente / Venta</th>
                <th style={{ padding: '8px' }}>Cuota</th>
                <th style={{ padding: '8px' }}>Vencimiento</th>
                <th style={{ padding: '8px' }}>Días Mora</th>
                <th style={{ padding: '8px' }}>Saldo Cuota</th>
                <th style={{ padding: '8px' }}>Moratorio</th>
                <th style={{ padding: '8px' }}>Total</th>
              </tr>
            </thead>
            <tbody>
              {overdueList.map(o => (
                <tr key={o.id} style={{ borderBottom: '1px solid var(--border-subtle)' }}>
                  <td style={{ padding: '8px' }}>{o.client_name} ({o.sale_id})</td>
                  <td style={{ padding: '8px' }}>#{o.installment_number}</td>
                  <td style={{ padding: '8px' }}>{o.due_date}</td>
                  <td style={{ padding: '8px', color: 'var(--accent-rose)', fontWeight: 700 }}>{o.daysLate} días</td>
                  <td style={{ padding: '8px' }}>${formatMXN(o.balance)}</td>
                  <td style={{ padding: '8px', color: 'var(--accent-amber)' }}>+${formatMXN(o.moratoryInterest)}</td>
                  <td style={{ padding: '8px', fontWeight: 800 }}>${formatMXN(round2(o.balance + o.moratoryInterest))}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}

      {/* Historial de Recibos Emitidos */}
      <div className="ar-card ar-table-scroll" style={{ padding: '20px' }}>
        <h3 style={{ fontSize: '16px', fontWeight: 800, marginBottom: '10px' }}>Historial de Recibos y Cobros</h3>
        <table className="tabular-nums" style={{ width: '100%', borderCollapse: 'collapse', fontSize: '12px' }}>
          <thead>
            <tr style={{ textAlign: 'left', color: 'var(--text-muted)', borderBottom: '1px solid var(--border-subtle)' }}>
              <th style={{ padding: '8px' }}>Folio</th>
              <th style={{ padding: '8px' }}>Cliente / Lote</th>
              <th style={{ padding: '8px' }}>Concepto</th>
              <th style={{ padding: '8px' }}>Método</th>
              <th style={{ padding: '8px' }}>Importe</th>
              <th style={{ padding: '8px' }}>Saldo Nuevo</th>
              <th style={{ padding: '8px' }}>Recibo</th>
            </tr>
          </thead>
          <tbody>
            {payments.map(p => (
              <tr key={p.id} style={{ borderBottom: '1px solid var(--border-subtle)' }}>
                <td style={{ padding: '8px', fontWeight: 800, color: 'var(--accent-cyan)' }}>{p.folio}</td>
                <td style={{ padding: '8px' }}>{p.client_name} • {p.lot_label}</td>
                <td style={{ padding: '8px' }}>{p.concept}</td>
                <td style={{ padding: '8px' }}>{p.payment_method}</td>
                <td style={{ padding: '8px', fontWeight: 800, color: 'var(--accent-green)' }}>${formatMXN(p.amount)}</td>
                <td style={{ padding: '8px' }}>${formatMXN(p.new_balance)}</td>
                <td style={{ padding: '8px' }}>
                  <button
                    onClick={() => onOpenReceipt && onOpenReceipt({
                      folio: p.folio,
                      date: new Date(p.payment_date).toLocaleString('es-MX'),
                      clientName: p.client_name,
                      lotNumber: p.lot_label,
                      projectName: 'Residencial Campestre Los Encinos',
                      amount: p.amount,
                      moratoryPaid: p.moratory_paid || 0,
                      method: p.payment_method,
                      reference: p.bank_reference,
                      concept: p.concept,
                      previousBalance: p.previous_balance,
                      balanceRemaining: p.new_balance,
                      cashierName: p.cashier_name
                    })}
                    className="ar-btn ar-btn-sm ar-btn-outline-cyan"
                  >
                    Ver / Imprimir
                  </button>
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </div>
  );
}
