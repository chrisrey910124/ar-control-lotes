import React, { useState, useEffect } from 'react';
import { ErpService } from '../lib/erpService';
import { DataService } from '../lib/supabaseClient';
import { canEditInterestRate, canPerformAction, hasGerenteScope, MODULES } from '../lib/permissions';
import {
  PAYMENT_FREQUENCIES,
  calculateAmortization,
  calculateDebtRestructuring,
  calculateMoratoryInterest,
  formatMXN,
  round2
} from '../lib/financialEngine';
import { QuotationModal } from '../components/QuotationModal';
import { DocumentOutputCenterModal } from '../components/DocumentOutputCenterModal';
import { buildAccountStatementPdf, buildModificationAgreementPdf } from '../lib/pdfGenerator';
import { SkeletonTable, EmptyState, ActionSpinner, ResponsiveActionGroup } from '../components/UIPrimitives';
import { VoiceMicButton } from '../components/VoiceMicButton';
import { ReceiptIcon, PrinterIcon, ShareIcon, BellIcon, CheckIcon, XIcon, SearchIcon, PlusIcon, RefreshIcon } from '../components/Icons';

function getCountdownText(expiresAt) {
  if (!expiresAt) return 'Sin vencimiento';
  const diff = new Date(expiresAt).getTime() - Date.now();
  if (diff <= 0) return 'VENCIDO';
  const days = Math.floor(diff / 86400000);
  const hours = Math.floor((diff % 86400000) / 3600000);
  return `${days}d ${hours}h restantes`;
}

export default function FinanceCashModule({ viewId, user, lots = [], clients = [], companySettings, advisorMode = false, onNavigate, onOpenReceipt, onToast }) {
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
  const [approvals, setApprovals] = useState([]);
  const [approvalModal, setApprovalModal] = useState(null);
  const [approvalReason, setApprovalReason] = useState('');
  const [approvalDiscount, setApprovalDiscount] = useState(0);

  const [quoteModalLot, setQuoteModalLot] = useState(null);
  const [quoteModalClient, setQuoteModalClient] = useState(null);
  const [simLotId, setSimLotId] = useState('');
  const [simArea, setSimArea] = useState(savedFin.simArea ?? 0);
  const [simPriceM2, setSimPriceM2] = useState(savedFin.simPriceM2 ?? 0);
  const [simDiscount, setSimDiscount] = useState(savedFin.simDiscount ?? 0);
  const [simDownPct, setSimDownPct] = useState(savedFin.simDownPct ?? 20);
  const [simTerm, setSimTerm] = useState(savedFin.simTerm ?? 36);
  const [simRate, setSimRate] = useState(savedFin.simRate ?? 12);
  const [simFreq, setSimFreq] = useState(savedFin.simFreq || 'MENSUAL');

  const [saleLotId, setSaleLotId] = useState(savedFin.saleLotId || '');
  const [saleClientId, setSaleClientId] = useState(savedFin.saleClientId || '');
  const [saleDownPct, setSaleDownPct] = useState(savedFin.saleDownPct ?? 20);
  const [saleTerm, setSaleTerm] = useState(savedFin.saleTerm ?? 36);
  const [saleRate, setSaleRate] = useState(savedFin.saleRate ?? 12);
  const [saleFreq, setSaleFreq] = useState(savedFin.saleFreq || 'MENSUAL');
  const [saleDiscount, setSaleDiscount] = useState(savedFin.saleDiscount ?? 0);
  const [selectedSaleId, setSelectedSaleId] = useState(savedFin.selectedSaleId || null);

  const [openingAmt, setOpeningAmt] = useState(savedFin.openingAmt ?? 0);
  const [countedAmt, setCountedAmt] = useState('');
  const [paySaleId, setPaySaleId] = useState(savedFin.paySaleId || '');
  const [payInstallmentId, setPayInstallmentId] = useState('');
  const [payAmount, setPayAmount] = useState('');
  const [payMethod, setPayMethod] = useState('Transferencia Bancaria SPEI');
  const [payRef, setPayRef] = useState('');
  const [payConcept, setPayConcept] = useState('Pago de Mensualidad');
  const [applyMoratory, setApplyMoratory] = useState(true);
  const [payEvidence, setPayEvidence] = useState(null);
  const [pendingPaymentPreview, setPendingPaymentPreview] = useState(null);
  const [processing, setProcessing] = useState(false);
  const [liquidatingId, setLiquidatingId] = useState(null);
  const [statementSale, setStatementSale] = useState(null);
  const [localClients, setLocalClients] = useState(clients || []);
  const [teamUsers, setTeamUsers] = useState([]);
  const [inlineAdvisors, setInlineAdvisors] = useState([]);
  const [selectedAdvisorName, setSelectedAdvisorName] = useState(user?.name || '');
  const [simClientMode, setSimClientMode] = useState('general'); // 'general' | 'registered' | 'new'
  const [simClientId, setSimClientId] = useState('');
  const [newQuickClient, setNewQuickClient] = useState({ full_name: '', phone: '', email: '' });
  const [showNewAdvisorBox, setShowNewAdvisorBox] = useState(false);
  const [newQuickAdvisor, setNewQuickAdvisor] = useState('');
  const [saleCashMode, setSaleCashMode] = useState(false);
  const [commissionSearch, setCommissionSearch] = useState('');
  const [runningSweep, setRunningSweep] = useState(false);
  const [restructureSale, setRestructureSale] = useState(null);
  const [restructureMode, setRestructureMode] = useState('REDUCE_PAYMENT');
  const [restructurePrepay, setRestructurePrepay] = useState(0);
  const [restructureTerm, setRestructureTerm] = useState(24);
  const [restructureRate, setRestructureRate] = useState(12);
  const [restructurePdfPreview, setRestructurePdfPreview] = useState(null);

  const graceDays = Number(companySettings?.graceDays ?? 5);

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

  const activeClients = localClients.length > 0 ? localClients : clients;

  const loadAll = async () => {
    setLoading(true);
    const [q, r, s, inst, p, cs, com, apr, cliList, usrList, vndList] = await Promise.all([
      ErpService.getQuotations(),
      ErpService.getReservations(),
      ErpService.getSales(),
      ErpService.getSaleInstallments(),
      ErpService.getPayments(),
      ErpService.getCashSessions(),
      ErpService.getCommissions(),
      ErpService.getApprovalRequests(),
      DataService.getClients(),
      DataService.getUsersWithPermissions(),
      ErpService.getVendors()
    ]);
    setQuotations(q);
    setReservations(r);
    setSales(s);
    setInstallments(inst);
    setPayments(p);
    setSessions(cs);
    setCommissions(com);
    setApprovals(Array.isArray(apr) ? apr : []);
    if (Array.isArray(cliList) && cliList.length > 0) setLocalClients(cliList);
    setTeamUsers(Array.isArray(usrList) ? usrList : []);
    setInlineAdvisors(Array.isArray(vndList) ? vndList.filter(v => (v.category || '').toUpperCase() === 'ASESOR') : []);
    if (s.length > 0 && !paySaleId) {
      const active = s.find(x => x.status !== 'LIQUIDADA') || s[0];
      setPaySaleId(active.id);
    }
    setLoading(false);
  };

  useEffect(() => {
    loadAll();
  }, [viewId]);

  const advisorChoices = Array.from(new Set([
    user?.name,
    ...teamUsers.map(u => u.name),
    ...inlineAdvisors.map(v => v.name)
  ].filter(Boolean)));

  const handleQuickCreateClient = async () => {
    if (!newQuickClient.full_name.trim()) {
      notify('Captura al menos el nombre completo del cliente.', 'error');
      return null;
    }
    const updated = await DataService.addClient({
      full_name: newQuickClient.full_name.trim(),
      phone: newQuickClient.phone.trim(),
      email: newQuickClient.email.trim(),
      advisor_name: selectedAdvisorName && selectedAdvisorName !== 'Sin asesor' ? selectedAdvisorName : (user?.name || ''),
      status: 'En Negociación'
    });
    setLocalClients(updated);
    const created = updated[0];
    if (created) {
      setSaleClientId(created.id);
      setSimClientId(created.id);
      setSimClientMode('registered');
    }
    setNewQuickClient({ full_name: '', phone: '', email: '' });
    notify(`✅ Cliente "${created?.full_name}" registrado en CRM.`);
    return created;
  };

  const handleQuickCreateAdvisor = async () => {
    if (!newQuickAdvisor.trim()) return;
    await ErpService.saveVendor({ name: newQuickAdvisor.trim(), category: 'ASESOR' }, user);
    const clean = newQuickAdvisor.trim();
    setInlineAdvisors(prev => [{ id: `ADV-${Date.now()}`, name: clean, category: 'ASESOR' }, ...prev]);
    setSelectedAdvisorName(clean);
    setNewQuickAdvisor('');
    setShowNewAdvisorBox(false);
    notify(`✅ Asesor "${clean}" disponible para selección.`);
  };

  const activeSession = sessions.find(s => s.status === 'ABIERTA');
  const canCreateSale = canPerformAction(user, MODULES.SALES, 'create');
  const canAuthorizeDiscount = canPerformAction(user, MODULES.SALES, 'authorize') || hasGerenteScope(user, 'approve_special_discounts');
  const canCreateCash = canPerformAction(user, MODULES.CASH_REGISTER, 'create');
  const canAuthorize = canPerformAction(user, MODULES.COMMISSIONS, 'authorize');
  const canEditRate = canEditInterestRate(user);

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

  const handleConvertToSale = async ({ lotId, clientId, clientName, quotationId, discountAmount = 0, downPayment, term = 36, rate = 12, freq = 'MENSUAL', advisorName = null }) => {
    const lot = lots.find(l => l.id === lotId);
    if (!lot) return notify('Lote no encontrado en catálogo.', 'error');
    const client = activeClients.find(c => c.id === clientId) || { id: clientId || 'CLI-GENERAL', full_name: clientName || 'Cliente General' };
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
      advisorName: advisorName ?? selectedAdvisorName,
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

  const handlePaymentEvidenceUpload = (e) => {
    const file = e.target.files?.[0];
    if (!file) return;
    if (file.size > 2500000) {
      notify('El comprobante adjunto excede 2.5 MB.', 'error');
      return;
    }
    const reader = new FileReader();
    reader.onload = () => {
      setPayEvidence({
        fileName: file.name,
        fileType: file.type || 'application/octet-stream',
        dataUrl: typeof reader.result === 'string' ? reader.result : ''
      });
    };
    reader.readAsDataURL(file);
  };

  const handlePreparePaymentPreview = (e) => {
    e.preventDefault();
    if (!paySaleId || !payAmount) return;
    const numericAmt = round2(Number(payAmount));
    if (!numericAmt || numericAmt <= 0) {
      notify('Captura un importe de cobro válido mayor a $0.00.', 'error');
      return;
    }
    const sale = sales.find(s => s.id === paySaleId || s.folio === paySaleId);
    if (!sale) {
      notify('Selecciona una venta activa válida.', 'error');
      return;
    }
    const targetInst = payInstallmentId ? installments.find(i => i.id === payInstallmentId) : null;
    const moraInfo = targetInst && applyMoratory
      ? calculateMoratoryInterest({ overdueBalance: targetInst.balance, dueDate: targetInst.due_date, graceDays })
      : { moratoryInterest: 0, daysLate: 0 };
    const moratoryPaid = round2(Math.min(numericAmt, moraInfo.moratoryInterest || 0));
    const capitalApplied = round2(Math.max(0, numericAmt - moratoryPaid));
    const prevBalance = round2(Number(sale.current_balance) || 0);
    if (capitalApplied > prevBalance + 0.01) {
      notify(`El abono a capital ($${formatMXN(capitalApplied)}) excede el saldo insoluto actual ($${formatMXN(prevBalance)}).`, 'error');
      return;
    }
    const resultingBalance = round2(Math.max(0, prevBalance - capitalApplied));
    setPendingPaymentPreview({
      sale,
      targetInst,
      numericAmt,
      moratoryPaid,
      daysLate: moraInfo.daysLate || 0,
      capitalApplied,
      prevBalance,
      resultingBalance,
      paymentMethod: payMethod,
      bankReference: payRef,
      concept: payConcept,
      evidence: payEvidence
    });
  };

  const handleConfirmPaymentExecution = async () => {
    if (!pendingPaymentPreview || processing) return;
    const { sale, targetInst, numericAmt, paymentMethod, bankReference, concept, evidence } = pendingPaymentPreview;
    setProcessing(true);
    const res = await ErpService.registerPaymentAtomic({
      sessionId: activeSession?.id || null,
      saleId: sale.id,
      installmentId: targetInst?.id || null,
      lotId: sale.lot_id,
      lotLabel: sale.lot_label,
      clientId: sale.client_id,
      clientName: sale.client_name,
      amount: numericAmt,
      paymentMethod,
      bankReference,
      concept,
      applyMoratory,
      evidenceFileName: evidence?.fileName || '',
      evidenceDataUrl: evidence?.dataUrl || '',
      user
    });
    setProcessing(false);
    if (!res.success) return notify(res.error || 'Error registrando cobro.', 'error');
    setPendingPaymentPreview(null);
    notify(`✅ Cobro ${res.payment.folio} aplicado correctamente.`);
    setPayAmount('');
    setPayRef('');
    setPayInstallmentId('');
    setPayEvidence(null);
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
            <h1 style={{ fontSize: '20px', fontWeight: 800, color: 'var(--text-main)' }}>Cotizaciones Guardadas</h1>
            <p style={{ fontSize: '13px', color: 'var(--text-muted)' }}>Flujo comercial encadenado: genera cotización con tabla de amortización y conviértela en Apartado o Venta.</p>
          </div>
          {availLots[0] && (
            <button onClick={() => setQuoteModalLot(availLots[0])} className="ar-btn ar-btn-primary">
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
                        <button disabled={processing} onClick={() => handleConvertQuoteToReserve(q)} className="ar-btn ar-btn-sm ar-btn-outline-amber">
                          {processing && <ActionSpinner size={12} />}
                          {processing ? 'Procesando...' : 'Convertir a Apartado'}
                        </button>
                        {canCreateSale && (
                          <button
                            disabled={processing}
                            onClick={() => handleConvertToSale({
                              lotId: q.lot_id, clientId: q.client_id, clientName: q.client_name,
                              quotationId: q.id, discountAmount: q.discount_amount || 0,
                              downPayment: q.down_payment, term: q.term_count || q.term_months || 36,
                              rate: q.annual_rate || q.annual_interest_rate || 12, freq: q.frequency || 'MENSUAL'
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
          clients={clients}
          user={user}
          onToast={notify}
          onConvertToReserve={({ client, quotationId, calc }) => {
            setQuoteModalLot(null);
            handleConvertQuoteToReserve({ ...calc, id: quotationId, lot_id: quoteModalLot?.id, client_id: client?.id, client_name: client?.full_name, folio: quotationId, down_payment: calc.downPaymentAmount });
          }}
          onConvertToSale={({ client, quotationId, discountAmount, downPaymentAmount, termCount, annualRate }) => {
            setQuoteModalLot(null);
            handleConvertToSale({
              lotId: quoteModalLot?.id, clientId: client?.id, clientName: client?.full_name,
              quotationId, discountAmount, downPayment: downPaymentAmount, term: termCount, rate: annualRate, freq: 'MENSUAL'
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
          <button onClick={() => onNavigate('map')} className="ar-btn ar-btn-amber">+ Apartar en Mapa</button>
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
                        <div className="ar-toolbar" style={{ gap: '6px' }}>
                          {canCreateSale && r.status === 'ACTIVA' && (
                            <button
                              disabled={processing}
                              onClick={() => handleConvertToSale({
                                lotId: r.lot_id, clientId: r.client_id, clientName: r.client_name,
                                downPayment: r.amount * 3, term: 36, rate: 12, freq: 'MENSUAL'
                              })}
                              className="ar-btn ar-btn-sm ar-btn-outline-green"
                            >
                              {processing && <ActionSpinner size={12} />}
                              {processing ? 'Procesando...' : 'Formalizar Venta'}
                            </button>
                          )}
                          {r.status === 'ACTIVA' && countdown === 'VENCIDO' && (
                            <button
                              type="button"
                              disabled={processing}
                              onClick={async () => {
                                setProcessing(true);
                                const rel = await ErpService.releaseExpiredReservation({ reservationId: r.id, user });
                                setProcessing(false);
                                if (!rel.success) return notify(rel.error || 'No se pudo liberar.', 'error');
                                notify(`✅ Lote de apartado ${r.folio} liberado a DISPONIBLE.`);
                                loadAll();
                              }}
                              className="ar-btn ar-btn-sm ar-btn-danger"
                            >
                              Liberar Lote Vencido
                            </button>
                          )}
                          {r.status === 'ACTIVA' && (
                            <button
                              type="button"
                              onClick={async () => {
                                const cli = clients.find(c => c.id === r.client_id || c.full_name === r.client_name);
                                const mail = cli?.email;
                                if (!mail) return notify('El cliente no tiene correo electrónico capturado en CRM.', 'info');
                                const res = await ErpService.sendInstitutionalEmail({
                                  to: mail,
                                  subject: `Recordatorio de Apartado ${r.folio} — AR CONTROL LOTES`,
                                  textBody: `Hola ${r.client_name}, tu apartado ${r.folio} (${r.lot_label || r.lot_id}) tiene estatus: ${countdown}. Contáctanos para formalizar tu operación.`,
                                  docType: 'AVISO_APARTADO',
                                  folio: r.folio,
                                  user
                                });
                                if (res.deliveryStatus === 'LISTO_CORREO_LOCAL' && res.mailtoUrl) window.open(res.mailtoUrl, '_blank');
                                notify(`✅ Aviso enviado/preparado para ${mail}.`);
                              }}
                              className="ar-btn ar-btn-sm ar-btn-outline-cyan"
                            >
                              <BellIcon size={13} /> Aviso Cliente
                            </button>
                          )}
                        </div>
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
      areaM2: selectedLot.area || selectedLot.area_m2 || 0,
      pricePerM2: selectedLot.price_per_m2 || 0,
      listPrice: selectedLot.total_price || 0,
      discountAmount: Number(saleDiscount) || 0,
      minAuthorizedPrice: selectedLot.min_authorized_price,
      canAuthorize: canAuthorizeDiscount,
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
            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', flexWrap: 'wrap', gap: '8px', marginBottom: '12px' }}>
              <h2 style={{ fontSize: '17px', fontWeight: 800, color: 'var(--accent-green)', margin: 0 }}>Formalizar Nueva Venta Atómica (`create_sale_atomic`)</h2>
              <button
                type="button"
                onClick={() => {
                  const next = !saleCashMode;
                  setSaleCashMode(next);
                  if (next) {
                    setSaleDownPct(100);
                    setSaleTerm(1);
                    setSaleRate(0);
                  } else {
                    setSaleDownPct(20);
                    setSaleTerm(36);
                    setSaleRate(12);
                  }
                }}
                className={`ar-btn ar-btn-sm ${saleCashMode ? 'ar-btn-success' : 'ar-btn-outline-cyan'}`}
              >
                {saleCashMode ? '✓ Venta Rápida de Contado (100%)' : 'Cambiar a Contado Rápido'}
              </button>
            </div>
            <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(170px, 1fr))', gap: '12px' }}>
              <div>
                <label style={{ fontSize: '11px', color: 'var(--text-muted)', display: 'block', marginBottom: '4px' }}>Lote Disponible/Apartado</label>
                <select value={selectedLot.id} onChange={e => setSaleLotId(e.target.value)} className="ar-input" style={{ width: '100%' }}>
                  {sellableLots.map(l => <option key={l.id} value={l.id}>{l.block} Lote {l.lot_number} (${formatMXN(l.total_price)})</option>)}
                </select>
              </div>
              <div>
                <label style={{ fontSize: '11px', color: 'var(--text-muted)', display: 'block', marginBottom: '4px' }}>Cliente / Comprador</label>
                <select value={saleClientId} onChange={e => setSaleClientId(e.target.value)} className="ar-input" style={{ width: '100%' }}>
                  <option value="CLI-GENERAL">Cliente General (Mostrador)</option>
                  {activeClients.map(c => <option key={c.id} value={c.id}>{c.full_name}</option>)}
                </select>
              </div>
              <div>
                <label style={{ fontSize: '11px', color: 'var(--text-muted)', display: 'block', marginBottom: '4px' }}>Asesor Comercial</label>
                <div style={{ display: 'flex', gap: '4px' }}>
                  <select value={selectedAdvisorName} onChange={e => setSelectedAdvisorName(e.target.value)} className="ar-input" style={{ flex: 1, minWidth: 0 }}>
                    <option value="Sin asesor">Sin asesor</option>
                    {advisorChoices.map(n => <option key={n} value={n}>{n}</option>)}
                  </select>
                  <button type="button" onClick={() => setShowNewAdvisorBox(v => !v)} className="ar-btn ar-btn-sm ar-btn-outline-purple" title="Registrar nuevo asesor">+</button>
                </div>
              </div>
              <div>
                <label style={{ fontSize: '11px', color: 'var(--text-muted)', display: 'block', marginBottom: '4px' }}>Descuento ($)</label>
                <input type="number" value={saleDiscount} onChange={e => setSaleDiscount(Number(e.target.value))} className="ar-input tabular-nums" style={{ width: '100%' }} />
              </div>
              <div>
                <label style={{ fontSize: '11px', color: 'var(--text-muted)', display: 'block', marginBottom: '4px' }}>Enganche (%)</label>
                <input type="number" value={saleDownPct} onChange={e => setSaleDownPct(Number(e.target.value))} className="ar-input tabular-nums" style={{ width: '100%' }} />
              </div>
              <div>
                <label style={{ fontSize: '11px', color: 'var(--text-muted)', display: 'block', marginBottom: '4px' }}>Frecuencia</label>
                <select value={saleFreq} onChange={e => setSaleFreq(e.target.value)} className="ar-input" style={{ width: '100%' }}>
                  {Object.values(PAYMENT_FREQUENCIES).map(f => <option key={f.code} value={f.code}>{f.label}</option>)}
                </select>
              </div>
              <div>
                <label style={{ fontSize: '11px', color: 'var(--text-muted)', display: 'block', marginBottom: '4px' }}>
                  Cuotas / Tasa % {!canEditRate && '🔒'}
                </label>
                <div style={{ display: 'flex', gap: '6px' }}>
                  <input type="number" value={saleTerm} onChange={e => setSaleTerm(Number(e.target.value))} className="ar-input tabular-nums" style={{ width: '50%' }} />
                  <input
                    type="number"
                    disabled={!canEditRate}
                    value={saleRate}
                    onChange={e => canEditRate && setSaleRate(Number(e.target.value))}
                    className="ar-input tabular-nums"
                    style={{ width: '50%', opacity: canEditRate ? 1 : 0.7 }}
                  />
                </div>
              </div>
            </div>

            {showNewAdvisorBox && (
              <div style={{ marginTop: '10px', display: 'flex', gap: '8px', flexWrap: 'wrap', alignItems: 'center' }}>
                <input className="ar-input" placeholder="Nombre de nuevo asesor..." value={newQuickAdvisor} onChange={e => setNewQuickAdvisor(e.target.value)} style={{ flex: '1 1 200px' }} />
                <button type="button" onClick={handleQuickCreateAdvisor} className="ar-btn ar-btn-sm ar-btn-purple">Agregar Asesor</button>
              </div>
            )}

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
                    clientId: saleClientId || 'CLI-GENERAL',
                    clientName: activeClients.find(c => c.id === saleClientId)?.full_name || 'Cliente General',
                    discountAmount: Number(saleDiscount) || 0,
                    downPayment: salePreview.downPaymentAmount,
                    term: saleTerm,
                    rate: saleRate,
                    freq: saleFreq,
                    advisorName: selectedAdvisorName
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
          <h2 style={{ fontSize: '17px', fontWeight: 800, marginBottom: '12px' }}>Contratos y Ventas Registradas ({sales.length})</h2>
          {sales.length === 0 ? (
            <EmptyState title="Sin ventas registradas" description="Formaliza una venta desde un lote disponible o apartado para generar cuotas y comisiones reales." actionLabel="Ir al Mapa" onAction={() => onNavigate('map')} />
          ) : (
            <table className="tabular-nums" style={{ width: '100%', borderCollapse: 'collapse', fontSize: '13px' }}>
              <thead>
                <tr style={{ textAlign: 'left', color: 'var(--text-muted)', borderBottom: '1px solid var(--border-subtle)' }}>
                  <th style={{ padding: '10px' }}>Folio</th>
                  <th style={{ padding: '10px' }}>Lote</th>
                  <th style={{ padding: '10px' }}>Cliente</th>
                  <th style={{ padding: '10px' }}>Precio Venta</th>
                  <th style={{ padding: '10px' }}>Saldo Insoluto</th>
                  <th style={{ padding: '10px' }}>Estatus</th>
                  <th style={{ padding: '10px' }}>Acciones</th>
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
                    <td style={{ padding: '10px', fontWeight: 700 }}>
                      <div>{s.status}</div>
                      {s.collection_alert && !advisorMode && (
                        <span style={{ display: 'inline-block', marginTop: '3px', fontSize: '10px', fontWeight: 800, color: 'var(--accent-rose)', backgroundColor: 'rgba(244,63,94,0.14)', border: '1px solid rgba(244,63,94,0.45)', borderRadius: '6px', padding: '1px 6px' }}>
                          ⚠️ Alerta Cobranza
                        </span>
                      )}
                    </td>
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
                          },
                          s.current_balance > 0 && s.status !== 'CANCELADA' ? {
                            key: 'restructure',
                            label: 'Reestructurar / Abono',
                            variant: 'ar-btn-outline-amber',
                            onClick: () => {
                              const pendingInsts = installments.filter(i => i.sale_id === s.id && i.status !== 'PAGADO');
                              setRestructureSale(s);
                              setRestructureMode('REDUCE_PAYMENT');
                              setRestructurePrepay(0);
                              setRestructureTerm(Math.max(1, pendingInsts.length || Number(s.term_count) || 24));
                              setRestructureRate(Number(s.annual_rate ?? 12));
                            }
                          } : null,
                          {
                            key: 'portal',
                            label: 'Portal Cliente',
                            variant: 'ar-btn-outline-green',
                            icon: <ShareIcon size={13} />,
                            onClick: async () => {
                              const stmtInsts = installments.filter(i => i.sale_id === s.id);
                              const stmtPays = payments.filter(p => p.sale_id === s.id);
                              const portal = await ErpService.generateClientPortalSnapshot({
                                sale: s,
                                installments: stmtInsts,
                                payments: stmtPays,
                                companySettings,
                                user
                              });
                              if (portal?.url) {
                                try { await navigator.clipboard.writeText(portal.url); } catch { /* ignore */ }
                                notify(`✅ Enlace de Portal Cliente generado y copiado: ${portal.token}`);
                              }
                            }
                          },
                          s.status !== 'CANCELADA' && !advisorMode ? {
                            key: 'req_cancel',
                            label: 'Solicitar Cancelación',
                            variant: 'ar-btn-danger',
                            onClick: () => {
                              setApprovalModal({ type: 'CANCELACION', sale: s });
                              setApprovalReason('');
                              setApprovalDiscount(0);
                            }
                          } : null
                        ]}
                      />
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          )}

          {/* Panel de Solicitudes de Descuento y Cancelación */}
          <div style={{ marginTop: '18px', padding: '14px', borderRadius: '12px', backgroundColor: 'var(--bg-surface)', border: '1px solid var(--border-subtle)' }}>
            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', flexWrap: 'wrap', gap: '8px', marginBottom: '10px' }}>
              <div>
                <h3 style={{ margin: 0, fontSize: '14px', fontWeight: 800, color: 'var(--accent-purple)' }}>
                  Flujo de Aprobación: Descuentos Especiales y Cancelaciones ({approvals.length})
                </h3>
                <div style={{ fontSize: '11.5px', color: 'var(--text-muted)' }}>
                  Asesores envían solicitud con justificación; Gerente/Administrador/Superadmin autoriza o rechaza en 1 clic.
                </div>
              </div>
              {selectedLot && (
                <button
                  type="button"
                  onClick={() => {
                    setApprovalModal({ type: 'DESCUENTO', lot: selectedLot });
                    setApprovalDiscount(Number(saleDiscount) || 0);
                    setApprovalReason('');
                  }}
                  className="ar-btn ar-btn-sm ar-btn-outline-amber"
                >
                  + Solicitar Descuento Especial
                </button>
              )}
            </div>

            {approvals.length === 0 ? (
              <div style={{ fontSize: '12px', color: 'var(--text-muted)' }}>Sin solicitudes registradas todavía.</div>
            ) : (
              <div style={{ display: 'flex', flexDirection: 'column', gap: '8px' }}>
                {approvals.slice(0, 10).map(a => (
                  <div key={a.id} style={{ padding: '10px 12px', borderRadius: '10px', backgroundColor: 'var(--bg-card)', border: '1px solid var(--border-subtle)', display: 'flex', justifyContent: 'space-between', alignItems: 'center', flexWrap: 'wrap', gap: '10px', fontSize: '12px' }}>
                    <div>
                      <strong style={{ color: a.type === 'CANCELACION' ? 'var(--accent-rose)' : 'var(--accent-amber)' }}>
                        [{a.type}] {a.target_label}
                      </strong>{' '}
                      · Estatus: <strong style={{ color: a.status === 'APROBADA' ? 'var(--accent-green)' : a.status === 'RECHAZADA' ? 'var(--accent-rose)' : 'var(--accent-cyan)' }}>{a.status}</strong>
                      <div style={{ color: 'var(--text-muted)', fontSize: '11px' }}>
                        {a.reason} · Solicitó: {a.requested_by}{a.requested_discount > 0 ? ` · Descuento: $${formatMXN(a.requested_discount)}` : ''}
                      </div>
                    </div>
                    {a.status === 'PENDIENTE' && (canAuthorizeDiscount || hasGerenteScope(user, 'approve_cancellations')) && (
                      <div style={{ display: 'flex', gap: '6px' }}>
                        <button
                          type="button"
                          onClick={async () => {
                            const res = await ErpService.resolveApprovalRequest({ requestId: a.id, decision: 'APROBADA', user });
                            if (!res.success) return notify(res.error, 'error');
                            notify(`✅ Solicitud ${a.id} APROBADA.`);
                            loadAll();
                          }}
                          className="ar-btn ar-btn-sm ar-btn-success"
                        >
                          <CheckIcon size={13} /> Aprobar
                        </button>
                        <button
                          type="button"
                          onClick={async () => {
                            const res = await ErpService.resolveApprovalRequest({ requestId: a.id, decision: 'RECHAZADA', user });
                            if (!res.success) return notify(res.error, 'error');
                            notify(`Solicitud ${a.id} rechazada.`, 'info');
                            loadAll();
                          }}
                          className="ar-btn ar-btn-sm ar-btn-danger"
                        >
                          <XIcon size={13} /> Rechazar
                        </button>
                      </div>
                    )}
                  </div>
                ))}
              </div>
            )}
          </div>

          {approvalModal && (
            <div className="ar-modal-backdrop" onClick={() => setApprovalModal(null)}>
              <form
                onClick={e => e.stopPropagation()}
                onSubmit={async (e) => {
                  e.preventDefault();
                  const isCancel = approvalModal.type === 'CANCELACION';
                  const res = await ErpService.submitApprovalRequest({
                    type: approvalModal.type,
                    targetId: isCancel ? approvalModal.sale?.id : approvalModal.lot?.id,
                    targetLabel: isCancel ? `${approvalModal.sale?.folio} (${approvalModal.sale?.lot_label})` : `${approvalModal.lot?.block} Lote ${approvalModal.lot?.lot_number}`,
                    clientName: isCancel ? approvalModal.sale?.client_name : (clients.find(c => c.id === saleClientId)?.full_name || ''),
                    requestedDiscount: isCancel ? 0 : approvalDiscount,
                    originalPrice: isCancel ? approvalModal.sale?.sale_price : approvalModal.lot?.total_price,
                    reason: approvalReason,
                    user
                  });
                  if (!res.success) return notify(res.error, 'error');
                  setApprovalModal(null);
                  notify(`✅ Solicitud ${res.request.id} enviada a Gerencia/Administración.`);
                  loadAll();
                }}
                className="ar-card ar-modal-panel"
                style={{ maxWidth: '460px', padding: '20px', display: 'flex', flexDirection: 'column', gap: '12px' }}
              >
                <h3 style={{ margin: 0, fontSize: '16px', fontWeight: 800 }}>
                  {approvalModal.type === 'CANCELACION' ? 'Solicitar Cancelación de Venta' : 'Solicitar Descuento Especial'}
                </h3>
                {approvalModal.type === 'DESCUENTO' && (
                  <div>
                    <label style={{ fontSize: '11px', color: 'var(--text-muted)' }}>Descuento Solicitado ($ MXN)</label>
                    <input type="number" min="1" required className="ar-input tabular-nums" style={{ width: '100%' }} value={approvalDiscount} onChange={e => setApprovalDiscount(Number(e.target.value) || 0)} />
                  </div>
                )}
                <div>
                  <label style={{ fontSize: '11px', color: 'var(--text-muted)' }}>Justificación Comercial / Operativa</label>
                  <textarea rows={3} required className="ar-input" style={{ width: '100%' }} placeholder="Explica el motivo para autorización..." value={approvalReason} onChange={e => setApprovalReason(e.target.value)} />
                </div>
                <div className="ar-toolbar" style={{ justifyContent: 'flex-end' }}>
                  <button type="button" onClick={() => setApprovalModal(null)} className="ar-btn ar-btn-sm ar-btn-secondary">Cancelar</button>
                  <button type="submit" className="ar-btn ar-btn-sm ar-btn-primary">Enviar Solicitud</button>
                </div>
              </form>
            </div>
          )}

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
          allowPaperFormats={true}
          pdfFileName={statementSale ? `Estado_Cuenta_${statementSale.folio}.pdf` : 'Estado_Cuenta.pdf'}
          user={user}
          onToast={notify}
          buildPdfBlob={({ format, notes, signature }) => {
            const stmtInsts = installments.filter(i => i.sale_id === statementSale?.id);
            const stmtPays = payments.filter(p => p.sale_id === statementSale?.id);
            return buildAccountStatementPdf({
              sale: statementSale,
              installments: stmtInsts,
              payments: stmtPays,
              format,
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

        {/* Simulador Reestructura de Deuda y Abonos a Capital */}
        {restructureSale && (() => {
          const pendingInsts = installments.filter(i => i.sale_id === restructureSale.id && i.status !== 'PAGADO');
          const baseInst = Number(pendingInsts[0]?.amount_due || restructureSale.installment_amount || (restructureSale.current_balance / Math.max(1, restructureTerm)));
          const simRestructure = calculateDebtRestructuring({
            principalBalance: Number(restructureSale.current_balance) || 0,
            overdueMoratory: 0,
            capitalPrepayment: Number(restructurePrepay) || 0,
            currentInstallment: baseInst,
            remainingTermCount: Number(restructureTerm) || 1,
            annualRate: Number(restructureRate) || 0,
            frequency: restructureSale.frequency || 'MENSUAL',
            mode: restructureMode
          });
          return (
            <div className="ar-modal-backdrop" onClick={() => setRestructureSale(null)} style={{ zIndex: 10200 }}>
              <div className="ar-card ar-modal-panel tabular-nums" onClick={e => e.stopPropagation()} style={{ maxWidth: '720px', padding: '24px', border: '1px solid var(--accent-amber)' }}>
                <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '14px' }}>
                  <div>
                    <div style={{ fontSize: '11px', fontWeight: 800, color: 'var(--accent-amber)' }}>CONVENIO MODIFICATORIO Y ABONO A CAPITAL</div>
                    <h3 style={{ margin: '2px 0 0 0', fontSize: '18px', fontWeight: 800 }}>
                      {restructureSale.folio} · {restructureSale.client_name}
                    </h3>
                  </div>
                  <button type="button" onClick={() => setRestructureSale(null)} className="ar-btn ar-btn-sm ar-btn-secondary" style={{ width: '34px', padding: 0 }} aria-label="Cerrar"><XIcon size={17} /></button>
                </div>

                <div style={{ display: 'flex', gap: '8px', flexWrap: 'wrap', marginBottom: '14px' }}>
                  <button
                    type="button"
                    onClick={() => setRestructureMode('REDUCE_PAYMENT')}
                    className={`ar-btn ar-btn-sm ${restructureMode === 'REDUCE_PAYMENT' ? 'ar-btn-primary' : 'ar-btn-secondary'}`}
                    style={{ flex: 1 }}
                  >
                    Reducir Mensualidad (Mantener Plazo)
                  </button>
                  <button
                    type="button"
                    onClick={() => setRestructureMode('REDUCE_TERM')}
                    className={`ar-btn ar-btn-sm ${restructureMode === 'REDUCE_TERM' ? 'ar-btn-purple' : 'ar-btn-secondary'}`}
                    style={{ flex: 1 }}
                  >
                    Reducir Plazo (Mantener Cuota)
                  </button>
                </div>

                <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(160px, 1fr))', gap: '10px', marginBottom: '14px' }}>
                  <div>
                    <label style={{ fontSize: '11px', color: 'var(--text-muted)' }}>Abono Extra a Capital ($ MXN)</label>
                    <input type="number" min="0" step="500" className="ar-input" style={{ width: '100%' }} value={restructurePrepay} onChange={e => setRestructurePrepay(Number(e.target.value) || 0)} />
                  </div>
                  <div>
                    <label style={{ fontSize: '11px', color: 'var(--text-muted)' }}>Plazo Restante Base (Cuotas)</label>
                    <input type="number" min="1" max="180" className="ar-input" style={{ width: '100%' }} value={restructureTerm} onChange={e => setRestructureTerm(Number(e.target.value) || 1)} />
                  </div>
                  <div>
                    <label style={{ fontSize: '11px', color: 'var(--text-muted)' }}>Tasa Anual (%)</label>
                    <input type="number" min="0" step="0.5" disabled={!canEditRate} className="ar-input" style={{ width: '100%', opacity: canEditRate ? 1 : 0.7 }} value={restructureRate} onChange={e => canEditRate && setRestructureRate(Number(e.target.value) || 0)} />
                  </div>
                </div>

                <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(150px, 1fr))', gap: '10px', marginBottom: '14px' }}>
                  <div style={{ padding: '10px', borderRadius: '10px', backgroundColor: 'var(--bg-surface)' }}>
                    <div style={{ fontSize: '10px', color: 'var(--text-muted)' }}>NUEVO CAPITAL</div>
                    <strong style={{ fontSize: '15px', color: 'var(--accent-cyan)' }}>${formatMXN(simRestructure.newPrincipal)}</strong>
                  </div>
                  <div style={{ padding: '10px', borderRadius: '10px', backgroundColor: 'var(--bg-surface)' }}>
                    <div style={{ fontSize: '10px', color: 'var(--text-muted)' }}>NUEVA CUOTA</div>
                    <strong style={{ fontSize: '15px', color: 'var(--accent-green)' }}>${formatMXN(simRestructure.newInstallment)}</strong>
                  </div>
                  <div style={{ padding: '10px', borderRadius: '10px', backgroundColor: 'var(--bg-surface)' }}>
                    <div style={{ fontSize: '10px', color: 'var(--text-muted)' }}>NUEVO PLAZO</div>
                    <strong style={{ fontSize: '15px' }}>{simRestructure.newTermCount} cuotas {simRestructure.termSaved > 0 ? `(-${simRestructure.termSaved})` : ''}</strong>
                  </div>
                  <div style={{ padding: '10px', borderRadius: '10px', backgroundColor: 'var(--bg-surface)' }}>
                    <div style={{ fontSize: '10px', color: 'var(--text-muted)' }}>INTERÉS PROYECTADO</div>
                    <strong style={{ fontSize: '15px', color: 'var(--accent-purple)' }}>${formatMXN(simRestructure.totalInterest)}</strong>
                  </div>
                </div>

                <div style={{ maxHeight: '170px', overflowY: 'auto', marginBottom: '14px', border: '1px solid var(--border-subtle)', borderRadius: '10px', padding: '8px' }}>
                  <table style={{ width: '100%', borderCollapse: 'collapse', fontSize: '11.5px' }}>
                    <thead>
                      <tr style={{ textAlign: 'left', color: 'var(--text-muted)', borderBottom: '1px solid var(--border-subtle)' }}>
                        <th style={{ padding: '5px' }}>#</th>
                        <th style={{ padding: '5px' }}>Fecha</th>
                        <th style={{ padding: '5px' }}>Cuota</th>
                        <th style={{ padding: '5px' }}>Capital</th>
                        <th style={{ padding: '5px' }}>Saldo Final</th>
                      </tr>
                    </thead>
                    <tbody>
                      {simRestructure.schedule.slice(0, 12).map(r => (
                        <tr key={r.installment_number} style={{ borderBottom: '1px solid var(--border-subtle)' }}>
                          <td style={{ padding: '5px' }}>{r.installment_number}</td>
                          <td style={{ padding: '5px' }}>{r.due_date}</td>
                          <td style={{ padding: '5px', color: 'var(--accent-cyan)', fontWeight: 700 }}>${formatMXN(r.payment_amount)}</td>
                          <td style={{ padding: '5px' }}>${formatMXN(r.principal_amount)}</td>
                          <td style={{ padding: '5px' }}>${formatMXN(r.final_balance)}</td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>

                <div className="ar-toolbar" style={{ justifyContent: 'space-between' }}>
                  <button
                    type="button"
                    onClick={() => setRestructurePdfPreview({ sale: restructureSale, restructuring: simRestructure })}
                    className="ar-btn ar-btn-sm ar-btn-outline-purple"
                  >
                    <PrinterIcon size={14} /> Convenio Modificatorio PDF (Carta / Oficio)
                  </button>
                  <button
                    type="button"
                    disabled={processing}
                    onClick={async () => {
                      setProcessing(true);
                      const res = await ErpService.applyDebtRestructuring({
                        saleId: restructureSale.id,
                        mode: restructureMode,
                        capitalPrepayment: Number(restructurePrepay) || 0,
                        remainingTermCount: Number(restructureTerm) || 1,
                        currentInstallment: baseInst,
                        annualRate: Number(restructureRate) || 0,
                        frequency: restructureSale.frequency || 'MENSUAL',
                        user
                      });
                      setProcessing(false);
                      if (!res.success) return notify(res.error || 'No se pudo aplicar la reestructura.', 'error');
                      notify(`✅ Reestructura aplicada a ${restructureSale.folio}: nueva cuota $${formatMXN(res.result.newInstallment)} MXN.`);
                      setRestructureSale(null);
                      loadAll();
                    }}
                    className="ar-btn ar-btn-sm ar-btn-success"
                  >
                    {processing && <ActionSpinner size={12} />}
                    Aplicar Reestructura en Cuenta
                  </button>
                </div>
              </div>
            </div>
          );
        })()}

        <DocumentOutputCenterModal
          isOpen={Boolean(restructurePdfPreview)}
          onClose={() => setRestructurePdfPreview(null)}
          title={restructurePdfPreview ? `Convenio Modificatorio — ${restructurePdfPreview.sale.folio}` : 'Convenio Modificatorio'}
          docType="CONVENIO_MODIFICATORIO"
          folio={restructurePdfPreview ? `CONV-${restructurePdfPreview.sale.folio}` : 'CONV-001'}
          allowPaperFormats={true}
          pdfFileName={restructurePdfPreview ? `Convenio_Modificatorio_${restructurePdfPreview.sale.folio}.pdf` : 'Convenio_Modificatorio.pdf'}
          user={user}
          onToast={notify}
          buildPdfBlob={({ format, notes, signature }) => buildModificationAgreementPdf({
            sale: restructurePdfPreview?.sale,
            restructuring: restructurePdfPreview?.restructuring,
            format,
            companySettings,
            notes,
            signature
          })}
          renderPreview={({ format }) => restructurePdfPreview ? (
            <div style={{ fontSize: '12px', color: '#0F172A' }}>
              <div style={{ borderBottom: '2px solid #0284C7', paddingBottom: '8px', marginBottom: '10px', display: 'flex', justifyContent: 'space-between', flexWrap: 'wrap', gap: '8px' }}>
                <div>
                  <strong style={{ fontSize: '15px', color: '#0284C7' }}>{companySettings?.name || 'AR CONTROL INTELIGENTE'}</strong>
                  <div style={{ fontSize: '11px', color: '#475569' }}>Convenio Modificatorio de Reestructura · Papel {format === 'oficio' ? 'Oficio' : 'Carta'}</div>
                </div>
                <div style={{ textAlign: 'right', fontSize: '11px' }}>
                  <strong>CONV-{restructurePdfPreview.sale.folio}</strong>
                  <div>{restructurePdfPreview.sale.lot_label || restructurePdfPreview.sale.lot_id}</div>
                </div>
              </div>
              <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(150px, 1fr))', gap: '8px' }}>
                <div><strong>Cliente:</strong> {restructurePdfPreview.sale.client_name}</div>
                <div><strong>Modalidad:</strong> {restructurePdfPreview.restructuring.mode === 'REDUCE_TERM' ? 'Reducir Plazo' : 'Reducir Mensualidad'}</div>
                <div><strong>Abono a Capital:</strong> ${formatMXN(restructurePdfPreview.restructuring.capitalPrepayment)}</div>
                <div><strong>Nuevo Capital:</strong> ${formatMXN(restructurePdfPreview.restructuring.newPrincipal)}</div>
                <div><strong>Nueva Cuota:</strong> ${formatMXN(restructurePdfPreview.restructuring.newInstallment)}</div>
                <div><strong>Nuevo Plazo:</strong> {restructurePdfPreview.restructuring.newTermCount} cuotas</div>
              </div>
            </div>
          ) : null}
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
      canAuthorize: canAuthorizeDiscount,
      downPaymentPercent: simDownPct,
      termCount: simTerm,
      annualRate: simRate,
      frequency: simFreq
    });

    return (
      <div style={{ display: 'flex', flexDirection: 'column', gap: '20px' }}>
        <div className="ar-card" style={{ padding: '20px' }}>
          <h1 style={{ fontSize: '20px', fontWeight: 800, marginBottom: '4px' }}>Motor de Financiamiento y Amortización Exacta</h1>
          <p style={{ fontSize: '13px', color: 'var(--text-muted)', marginBottom: '16px' }}>
            Amortización francesa sobre saldos insolutos con ajuste de centavos en tasa 0%. Carga un lote real o captura superficie y precio reales.
          </p>
          {lots.length > 0 && (
            <div style={{ marginBottom: '12px' }}>
              <label style={{ fontSize: '11px', color: 'var(--text-muted)', display: 'block', marginBottom: '4px' }}>Cargar dimensiones y precio desde lote real</label>
              <select
                className="ar-input"
                value={simLotId}
                onChange={(e) => {
                  const lid = e.target.value;
                  setSimLotId(lid);
                  const found = lots.find(l => l.id === lid);
                  if (found) {
                    setSimArea(Number(found.area || found.area_m2 || 0));
                    setSimPriceM2(Number(found.price_per_m2 || 0));
                  }
                }}
              >
                <option value="">-- Entrada manual / Seleccionar lote --</option>
                {lots.map(l => <option key={l.id} value={l.id}>{l.block} Lote {l.lot_number} ({l.area || l.area_m2 || 0} m² · ${formatMXN(l.price_per_m2)}/m²)</option>)}
              </select>
            </div>
          )}
          <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(150px, 1fr))', gap: '12px' }}>
            <div><label style={{ fontSize: '11px', color: 'var(--text-muted)' }}>Superficie (m²)</label><input type="number" value={simArea} onChange={e => setSimArea(Number(e.target.value) || 0)} className="ar-input tabular-nums" style={{ width: '100%' }} /></div>
            <div><label style={{ fontSize: '11px', color: 'var(--text-muted)' }}>Precio / m² ($)</label><input type="number" value={simPriceM2} onChange={e => setSimPriceM2(Number(e.target.value) || 0)} className="ar-input tabular-nums" style={{ width: '100%' }} /></div>
            <div><label style={{ fontSize: '11px', color: 'var(--text-muted)' }}>Descuento ($)</label><input type="number" value={simDiscount} onChange={e => setSimDiscount(Number(e.target.value) || 0)} className="ar-input tabular-nums" style={{ width: '100%' }} /></div>
            <div><label style={{ fontSize: '11px', color: 'var(--text-muted)' }}>Enganche (%)</label><input type="number" value={simDownPct} onChange={e => setSimDownPct(Number(e.target.value) || 0)} className="ar-input tabular-nums" style={{ width: '100%' }} /></div>
            <div><label style={{ fontSize: '11px', color: 'var(--text-muted)' }}>Frecuencia</label><select value={simFreq} onChange={e => setSimFreq(e.target.value)} className="ar-input" style={{ width: '100%' }}>{Object.values(PAYMENT_FREQUENCIES).map(f => <option key={f.code} value={f.code}>{f.label}</option>)}</select></div>
            <div><label style={{ fontSize: '11px', color: 'var(--text-muted)' }}>Cuotas</label><input type="number" value={simTerm} onChange={e => setSimTerm(Number(e.target.value) || 1)} className="ar-input tabular-nums" style={{ width: '100%' }} /></div>
            <div>
              <label style={{ fontSize: '11px', color: 'var(--text-muted)' }}>Tasa Anual (%) {!canEditRate && '🔒'}</label>
              <input
                type="number"
                step="0.5"
                disabled={!canEditRate}
                value={simRate}
                onChange={e => canEditRate && setSimRate(Number(e.target.value) || 0)}
                className="ar-input tabular-nums"
                style={{ width: '100%', opacity: canEditRate ? 1 : 0.7 }}
              />
            </div>
          </div>

          <div className="tabular-nums" style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(170px, 1fr))', gap: '12px', marginTop: '16px' }}>
            <div style={{ padding: '12px', borderRadius: '10px', backgroundColor: 'var(--bg-surface)' }}><div style={{ fontSize: '11px', color: 'var(--text-muted)' }}>Precio Lista / Final</div><div style={{ fontWeight: 800, fontSize: '16px' }}>${formatMXN(plan.finalPrice)}</div></div>
            <div style={{ padding: '12px', borderRadius: '10px', backgroundColor: 'var(--bg-surface)' }}><div style={{ fontSize: '11px', color: 'var(--text-muted)' }}>Saldo a Financiar</div><div style={{ fontWeight: 800, fontSize: '16px', color: 'var(--accent-cyan)' }}>${formatMXN(plan.financedBalance)}</div></div>
            <div style={{ padding: '12px', borderRadius: '10px', backgroundColor: 'var(--bg-surface)' }}><div style={{ fontSize: '11px', color: 'var(--text-muted)' }}>Cuota {plan.frequencyLabel}</div><div style={{ fontWeight: 800, fontSize: '16px', color: 'var(--accent-green)' }}>${formatMXN(plan.installmentPayment)}</div></div>
            <div style={{ padding: '12px', borderRadius: '10px', backgroundColor: 'var(--bg-surface)' }}><div style={{ fontSize: '11px', color: 'var(--text-muted)' }}>Interés Total</div><div style={{ fontWeight: 800, fontSize: '16px', color: 'var(--accent-purple)' }}>${formatMXN(plan.totalInterest)}</div></div>
          </div>

          {/* Cliente General / Registrado / Alta rápida + Asesor */}
          <div style={{ marginTop: '16px', padding: '14px', borderRadius: '12px', backgroundColor: 'var(--bg-surface)', border: '1px solid var(--border-subtle)', display: 'flex', flexDirection: 'column', gap: '10px' }}>
            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', flexWrap: 'wrap', gap: '10px' }}>
              <span style={{ fontSize: '12px', fontWeight: 800, color: 'var(--accent-cyan)' }}>Destinatario de Cotización y Asesor Asignado</span>
              <div className="ar-toolbar">
                {[
                  { id: 'general', label: 'Cliente General' },
                  { id: 'registered', label: 'Cliente Registrado' },
                  { id: 'new', label: '+ Registrar Nuevo' }
                ].map(m => (
                  <button key={m.id} type="button" onClick={() => setSimClientMode(m.id)} className={`ar-btn ar-btn-sm ${simClientMode === m.id ? 'ar-btn-primary' : 'ar-btn-secondary'}`}>
                    {m.label}
                  </button>
                ))}
              </div>
            </div>

            <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(210px, 1fr))', gap: '10px', alignItems: 'end' }}>
              {simClientMode === 'registered' && (
                <div>
                  <label style={{ fontSize: '11px', color: 'var(--text-muted)' }}>Cliente CRM</label>
                  <select className="ar-input" value={simClientId} onChange={e => setSimClientId(e.target.value)} style={{ width: '100%' }}>
                    <option value="">Selecciona un cliente...</option>
                    {activeClients.map(c => <option key={c.id} value={c.id}>{c.full_name} {c.phone ? `(${c.phone})` : ''}</option>)}
                  </select>
                </div>
              )}

              <div>
                <label style={{ fontSize: '11px', color: 'var(--text-muted)' }}>Asesor Comercial</label>
                <div style={{ display: 'flex', gap: '6px' }}>
                  <select className="ar-input" value={selectedAdvisorName} onChange={e => setSelectedAdvisorName(e.target.value)} style={{ flex: 1, minWidth: 0 }}>
                    <option value="Sin asesor">Sin asesor</option>
                    {advisorChoices.map(n => <option key={n} value={n}>{n}</option>)}
                  </select>
                  <button type="button" onClick={() => setShowNewAdvisorBox(v => !v)} className="ar-btn ar-btn-sm ar-btn-outline-purple">
                    <PlusIcon size={13} />
                  </button>
                </div>
              </div>

              <div className="ar-toolbar" style={{ justifyContent: 'flex-end' }}>
                <button
                  type="button"
                  disabled={processing}
                  onClick={async () => {
                    const targetLot = lots.find(l => l.id === simLotId) || { id: 'SIM-MANUAL', block: 'SIM', lot_number: '01', project_name: 'Simulación Financiera' };
                    const cli = simClientMode === 'registered'
                      ? (activeClients.find(c => c.id === simClientId) || { id: 'CLI-GENERAL', full_name: 'Cliente General' })
                      : { id: 'CLI-GENERAL', full_name: 'Cliente General' };
                    await ErpService.saveQuotation({ lot: targetLot, client: cli, calc: plan, user });
                    notify(`✅ Cotización guardada para ${cli.full_name} (${selectedAdvisorName}).`);
                    loadAll();
                  }}
                  className="ar-btn ar-btn-sm ar-btn-outline-cyan"
                >
                  Guardar Cotización
                </button>
              </div>
            </div>

            {simClientMode === 'new' && (
              <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(170px, 1fr))', gap: '8px', paddingTop: '6px' }}>
                <input className="ar-input" placeholder="Nombre completo *" value={newQuickClient.full_name} onChange={e => setNewQuickClient({ ...newQuickClient, full_name: e.target.value })} />
                <input className="ar-input" placeholder="Teléfono" value={newQuickClient.phone} onChange={e => setNewQuickClient({ ...newQuickClient, phone: e.target.value })} />
                <input className="ar-input" placeholder="Correo electrónico" value={newQuickClient.email} onChange={e => setNewQuickClient({ ...newQuickClient, email: e.target.value })} />
                <button type="button" onClick={handleQuickCreateClient} className="ar-btn ar-btn-sm ar-btn-success">Guardar Cliente y Seleccionar</button>
              </div>
            )}

            {showNewAdvisorBox && (
              <div style={{ display: 'flex', gap: '8px', flexWrap: 'wrap' }}>
                <input className="ar-input" placeholder="Nombre completo del nuevo asesor..." value={newQuickAdvisor} onChange={e => setNewQuickAdvisor(e.target.value)} style={{ flex: '1 1 200px' }} />
                <button type="button" onClick={handleQuickCreateAdvisor} className="ar-btn ar-btn-sm ar-btn-purple">Registrar Asesor</button>
              </div>
            )}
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
    if (advisorMode) {
      return (
        <div className="ar-card" style={{ padding: '24px', textAlign: 'center' }}>
          <h2 style={{ margin: '0 0 8px 0', fontSize: '18px' }}>Vista Oculta en Modo Presentación</h2>
          <p style={{ margin: 0, fontSize: '13px', color: 'var(--text-muted)' }}>
            Las comisiones internas permanecen ocultas mientras presentas ante tu cliente.
          </p>
        </div>
      );
    }
    const qComm = commissionSearch.trim().toLowerCase();
    const visibleComms = qComm
      ? commissions.filter(c => [c.folio, c.advisor_name, c.lot_label, c.sale_id, c.status].some(v => String(v || '').toLowerCase().includes(qComm)))
      : commissions;
    const totalPend = round2(commissions.filter(c => c.status !== 'PAGADA').reduce((s, c) => s + (Number(c.commission_amount) || 0), 0));
    const totalPaid = round2(commissions.filter(c => c.status === 'PAGADA').reduce((s, c) => s + (Number(c.commission_amount) || 0), 0));

    return (
      <div style={{ display: 'flex', flexDirection: 'column', gap: '16px' }}>
        <div className="tabular-nums" style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(190px, 1fr))', gap: '12px' }}>
          <div className="ar-card" style={{ padding: '14px 16px' }}>
            <div style={{ fontSize: '11px', color: 'var(--text-muted)', fontWeight: 700 }}>COMISIONES PENDIENTES</div>
            <div style={{ fontSize: '22px', fontWeight: 800, color: 'var(--accent-amber)' }}>${formatMXN(totalPend)}</div>
          </div>
          <div className="ar-card" style={{ padding: '14px 16px' }}>
            <div style={{ fontSize: '11px', color: 'var(--text-muted)', fontWeight: 700 }}>COMISIONES LIQUIDADAS</div>
            <div style={{ fontSize: '22px', fontWeight: 800, color: 'var(--accent-green)' }}>${formatMXN(totalPaid)}</div>
          </div>
          <div className="ar-card" style={{ padding: '14px 16px', display: 'flex', alignItems: 'center' }}>
            <div className="ar-input-mic-row" style={{ width: '100%' }}>
              <SearchIcon size={15} color="var(--text-subtle)" style={{ flexShrink: 0 }} />
              <input className="ar-input" placeholder="Filtrar asesor, lote o folio..." value={commissionSearch} onChange={e => setCommissionSearch(e.target.value)} style={{ flex: 1, minWidth: 0 }} />
              <VoiceMicButton onTranscript={(t) => setCommissionSearch(prev => (prev ? `${prev} ${t}` : t))} />
            </div>
          </div>
        </div>

        <div className="ar-card" style={{ padding: '20px', overflowX: 'auto' }}>
          <h1 style={{ fontSize: '20px', fontWeight: 800, marginBottom: '4px' }}>Comisiones de Asesores (`advisor_commissions`)</h1>
          <p style={{ fontSize: '13px', color: 'var(--text-muted)', marginBottom: '16px' }}>Generación automática al cerrar venta atómica, autorización y emisión de recibo oficial de comisión.</p>
          {visibleComms.length === 0 ? (
            <EmptyState title="Sin comisiones registradas" description="Las comisiones se generan automáticamente al formalizar ventas inmobiliarias con asesor asignado." actionLabel="Ir a Ventas" onAction={() => onNavigate('sales')} />
          ) : (
            <table className="tabular-nums" style={{ width: '100%', borderCollapse: 'collapse', fontSize: '13px' }}>
              <thead>
                <tr style={{ textAlign: 'left', color: 'var(--text-muted)', borderBottom: '1px solid var(--border-subtle)' }}>
                  <th style={{ padding: '10px' }}>Folio</th>
                  <th style={{ padding: '10px' }}>Asesor</th>
                  <th style={{ padding: '10px' }}>Lote / Venta</th>
                  <th style={{ padding: '10px' }}>Base Venta</th>
                  <th style={{ padding: '10px' }}>%</th>
                  <th style={{ padding: '10px' }}>Comisión</th>
                  <th style={{ padding: '10px' }}>Cobrado en Caja</th>
                  <th style={{ padding: '10px' }}>Estatus</th>
                  <th style={{ padding: '10px' }}>Acciones</th>
                </tr>
              </thead>
              <tbody>
                {visibleComms.map(c => {
                const elig = ErpService.computeCommissionCollectionEligibility(c, sales, payments);
                return (
                <tr key={c.id} style={{ borderBottom: '1px solid var(--border-subtle)' }}>
                  <td style={{ padding: '10px', fontWeight: 700, color: 'var(--accent-purple)' }}>{c.folio}</td>
                  <td style={{ padding: '10px' }}>{c.advisor_name}</td>
                  <td style={{ padding: '10px' }}>{c.lot_label} ({c.sale_id})</td>
                  <td style={{ padding: '10px' }}>${formatMXN(c.base_amount)}</td>
                  <td style={{ padding: '10px' }}>{c.rate_pct}%</td>
                  <td style={{ padding: '10px', fontWeight: 800, color: 'var(--accent-green)' }}>${formatMXN(c.commission_amount)}</td>
                  <td style={{ padding: '10px' }}>
                    <span style={{ fontWeight: 700, color: elig.eligibleToSettle ? 'var(--accent-cyan)' : 'var(--text-muted)' }}>
                      {elig.collectedPct}% ({elig.confirmedCajaPayments} cobros)
                    </span>
                  </td>
                  <td style={{ padding: '10px', fontWeight: 700 }}>{c.status}</td>
                  <td style={{ padding: '10px' }}>
                    <div className="ar-toolbar" style={{ gap: '6px' }}>
                      {canAuthorize && c.status !== 'PAGADA' && (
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
                          {liquidatingId === c.id ? 'Procesando...' : 'Liquidar'}
                        </button>
                      )}
                      <button
                        type="button"
                        onClick={() => onOpenReceipt && onOpenReceipt(ErpService.buildCommissionReceiptPayload({ commission: c, companySettings, user }))}
                        className="ar-btn ar-btn-sm ar-btn-outline-purple"
                      >
                        <ReceiptIcon size={13} /> Emitir Recibo
                      </button>
                    </div>
                  </td>
                </tr>
                );
              })}
            </tbody>
          </table>
        )}
        </div>
      </div>
    );
  }

  // -------------------- VISTA: CAJA Y COBRANZA --------------------
  const saleInsts = installments.filter(i => i.sale_id === paySaleId && i.status !== 'PAGADO');
  const overdueList = installments
    .filter(i => i.status !== 'PAGADO' && i.balance > 0 && new Date(i.due_date) < new Date())
    .map(i => ({ ...i, ...calculateMoratoryInterest({ overdueBalance: i.balance, dueDate: i.due_date, graceDays }) }))
    .filter(i => i.isOverdue || i.daysLate > 0);

  return (
    <div style={{ display: 'flex', flexDirection: 'column', gap: '20px' }}>
      <div className="ar-card" style={{ padding: '20px' }}>
        <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', flexWrap: 'wrap', gap: '12px' }}>
          <div>
            <h1 style={{ fontSize: '20px', fontWeight: 800, color: 'var(--text-main)' }}>
              {viewId === 'finance' ? 'Cobranza, Moratorios y Cartera Vencida' : 'Caja Operativa y Cobros Atómicos'}
            </h1>
            <p style={{ fontSize: '13px', color: 'var(--text-muted)' }}>
              {activeSession
                ? `Turno abierto (${activeSession.id}) • Fondo: $${formatMXN(activeSession.opening_amount)} • Esperado en corte: $${formatMXN(activeSession.expected_amount)} MXN`
                : 'Sin sesión de caja abierta. Abre turno con el fondo real de caja.'}
            </p>
          </div>
          <div className="ar-toolbar">
            <button
              type="button"
              disabled={runningSweep}
              onClick={async () => {
                setRunningSweep(true);
                try {
                  const res = await ErpService.runAutomatedCollectionAndExpirationSweep({ user, graceDays });
                  notify(`✅ Recálculo completo: ${res.releasedReservationsCount} apartados liberados, ${res.overdueInstallmentsCount} cuotas en mora (${graceDays}d gracia).`);
                  loadAll();
                } finally {
                  setRunningSweep(false);
                }
              }}
              className="ar-btn ar-btn-sm ar-btn-outline-amber"
            >
              {runningSweep ? <ActionSpinner size={12} /> : <RefreshIcon size={14} />}
              {runningSweep ? 'Recalculando...' : `Recalcular Mora y Vencimientos (${graceDays}d)`}
            </button>
            {canCreateCash && (
              activeSession ? (
                <div className="ar-toolbar">
                  <input type="number" placeholder="Monto contado ($)" value={countedAmt} onChange={e => setCountedAmt(e.target.value)} className="ar-input tabular-nums" style={{ width: '160px' }} />
                  <button onClick={handleCloseCash} disabled={processing} className="ar-btn ar-btn-sm ar-btn-danger-solid">
                    {processing && <ActionSpinner size={12} />}
                    {processing ? 'Cerrando...' : 'Cerrar / Corte Caja'}
                  </button>
                </div>
              ) : (
                <div className="ar-toolbar">
                  <input type="number" min="0" placeholder="Fondo inicial $" value={openingAmt} onChange={e => setOpeningAmt(e.target.value)} className="ar-input tabular-nums" style={{ width: '140px' }} />
                  <button onClick={handleOpenCash} disabled={processing} className="ar-btn ar-btn-sm ar-btn-success">
                    {processing && <ActionSpinner size={12} />}
                    {processing ? 'Abriendo...' : 'Abrir Sesión de Caja'}
                  </button>
                </div>
              )
            )}
          </div>
        </div>
      </div>

      {canCreateCash && (
        <form onSubmit={handlePreparePaymentPreview} className="ar-card" style={{ padding: '20px' }}>
          <h2 style={{ fontSize: '16px', fontWeight: 800, color: 'var(--accent-cyan)', marginBottom: '12px', display: 'flex', alignItems: 'center', gap: '8px' }}>
            <ReceiptIcon size={18} color="var(--accent-cyan)" /> Registrar Cobro con Vista Previa de Comprobante
          </h2>
          <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(180px, 1fr))', gap: '12px' }}>
            <div>
              <label style={{ fontSize: '11px', color: 'var(--text-muted)', display: 'block', marginBottom: '4px' }}>Contrato / Venta</label>
              <select value={paySaleId} onChange={e => { setPaySaleId(e.target.value); setPayInstallmentId(''); }} className="ar-input" style={{ width: '100%' }}>
                {sales.length === 0 && <option value="">Sin ventas activas</option>}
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
                    const m = calculateMoratoryInterest({ overdueBalance: inst.balance, dueDate: inst.due_date, graceDays });
                    setPayAmount(round2(inst.balance + (applyMoratory ? m.moratoryInterest : 0)));
                    setPayConcept(`Mensualidad #${inst.installment_number}${m.isOverdue ? ` (+$${formatMXN(m.moratoryInterest)} mora)` : ''}`);
                  }
                }}
                className="ar-input"
                style={{ width: '100%' }}
              >
                <option value="">Abono directo a capital</option>
                {saleInsts.map(i => (
                  <option key={i.id} value={i.id}>Cuota #{i.installment_number} ({i.due_date}) — ${formatMXN(i.balance)}</option>
                ))}
              </select>
            </div>
            <div>
              <label style={{ fontSize: '11px', color: 'var(--text-muted)', display: 'block', marginBottom: '4px' }}>Importe a Cobrar ($ MXN)</label>
              <input type="number" step="0.01" required value={payAmount} onChange={e => setPayAmount(e.target.value)} className="ar-input tabular-nums" style={{ width: '100%' }} />
            </div>
            <div>
              <label style={{ fontSize: '11px', color: 'var(--text-muted)', display: 'block', marginBottom: '4px' }}>Método de Pago</label>
              <select value={payMethod} onChange={e => setPayMethod(e.target.value)} className="ar-input" style={{ width: '100%' }}>
                <option>Transferencia Bancaria SPEI</option>
                <option>Efectivo en Caja</option>
                <option>Tarjeta Débito / Crédito</option>
                <option>Depósito Referenciado</option>
              </select>
            </div>
            <div>
              <label style={{ fontSize: '11px', color: 'var(--text-muted)', display: 'block', marginBottom: '4px' }}>Referencia / Concepto</label>
              <div className="ar-input-mic-row">
                <input type="text" placeholder="Ej. SPEI-9981" value={payRef} onChange={e => setPayRef(e.target.value)} className="ar-input" style={{ flex: 1, minWidth: 0 }} />
                <VoiceMicButton onTranscript={(t) => setPayRef(prev => (prev ? `${prev} ${t}` : t))} />
              </div>
            </div>
            <div>
              <label style={{ fontSize: '11px', color: 'var(--text-muted)', display: 'block', marginBottom: '4px' }}>Comprobante Adjunto (Opc.)</label>
              <label className="ar-btn ar-btn-sm ar-btn-outline-purple" style={{ width: '100%', cursor: 'pointer', justifyContent: 'center' }}>
                {payEvidence ? `📎 ${payEvidence.fileName.slice(0, 18)}` : 'Adjuntar Voucher / Foto'}
                <input type="file" accept="image/*,.pdf" onChange={handlePaymentEvidenceUpload} style={{ display: 'none' }} />
              </label>
            </div>
          </div>

          <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginTop: '14px', flexWrap: 'wrap', gap: '10px' }}>
            <label style={{ fontSize: '12px', color: 'var(--text-muted)', display: 'flex', alignItems: 'center', gap: '6px', cursor: 'pointer' }}>
              <input type="checkbox" checked={applyMoratory} onChange={e => setApplyMoratory(e.target.checked)} />
              Calcular interés moratorio automático (3% mensual sobre días vencidos)
            </label>
            <button type="submit" disabled={processing || sales.length === 0} className="ar-btn ar-btn-primary">
              {processing && <ActionSpinner />}
              {processing ? 'Procesando...' : 'Previsualizar Comprobante y Confirmar'}
            </button>
          </div>
        </form>
      )}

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

      <div className="ar-card ar-table-scroll" style={{ padding: '20px' }}>
        <h3 style={{ fontSize: '16px', fontWeight: 800, marginBottom: '10px' }}>Historial de Recibos y Cobros ({payments.length})</h3>
        {payments.length === 0 ? (
          <div style={{ fontSize: '13px', color: 'var(--text-muted)', padding: '12px 0' }}>
            Sin pagos registrados todavía.
          </div>
        ) : (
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
                        paymentId: p.id,
                        isReprint: true,
                        folio: p.folio,
                        date: new Date(p.payment_date).toLocaleString('es-MX'),
                        clientName: p.client_name,
                        lotNumber: p.lot_label,
                        projectName: p.project_name || companySettings?.name || 'Sin proyecto asignado',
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
        )}
      </div>

      {/* Modal Obligatorio de Previsualización Visual del Comprobante antes de Aplicar Pago */}
      {pendingPaymentPreview && (
        <div className="no-print" style={{
          position: 'fixed', inset: 0, zIndex: 2400, backgroundColor: 'rgba(3, 7, 18, 0.85)', backdropFilter: 'blur(8px)',
          display: 'flex', alignItems: 'center', justifyContent: 'center', padding: '16px'
        }}>
          <div className="ar-card tabular-nums" style={{
            width: '100%', maxWidth: '580px', maxHeight: '90dvh', overflowY: 'auto', padding: '24px',
            borderColor: 'var(--accent-cyan)', display: 'flex', flexDirection: 'column', gap: '16px'
          }}>
            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', borderBottom: '1px solid var(--border-subtle)', paddingBottom: '12px' }}>
              <div>
                <div style={{ fontSize: '11px', fontWeight: 800, color: 'var(--accent-cyan)', textTransform: 'uppercase' }}>
                  Previsualización Previa al Cobro
                </div>
                <h3 style={{ margin: '2px 0 0 0', fontSize: '18px', fontWeight: 800 }}>
                  Verifica el Comprobante antes de Emitir Recibo
                </h3>
              </div>
            </div>

            <div style={{ backgroundColor: '#FFFFFF', color: '#0F172A', padding: '18px', borderRadius: '14px', border: '1px solid #CBD5E1', fontSize: '12.5px', display: 'flex', flexDirection: 'column', gap: '10px' }}>
              <div style={{ display: 'flex', justifyContent: 'space-between', borderBottom: '2px solid #0284C7', paddingBottom: '8px' }}>
                <div>
                  <strong style={{ fontSize: '14px', color: '#0284C7' }}>{companySettings?.name || 'AR CONTROL INTELIGENTE'}</strong>
                  <div style={{ fontSize: '11px', color: '#475569' }}>BORRADOR DE RECIBO DE CAJA</div>
                </div>
                <div style={{ textAlign: 'right', fontSize: '11px', color: '#475569' }}>
                  <div>Venta: <strong>{pendingPaymentPreview.sale.folio}</strong></div>
                  <div>{new Date().toLocaleDateString('es-MX')}</div>
                </div>
              </div>

              <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: '8px' }}>
                <div><span style={{ color: '#64748B', fontSize: '11px' }}>Cliente:</span><br /><strong>{pendingPaymentPreview.sale.client_name}</strong></div>
                <div><span style={{ color: '#64748B', fontSize: '11px' }}>Lote / Proyecto:</span><br /><strong>{pendingPaymentPreview.sale.lot_label || pendingPaymentPreview.sale.lot_id}</strong></div>
                <div><span style={{ color: '#64748B', fontSize: '11px' }}>Método / Referencia:</span><br /><strong>{pendingPaymentPreview.paymentMethod}</strong> {pendingPaymentPreview.bankReference ? `(${pendingPaymentPreview.bankReference})` : ''}</div>
                <div><span style={{ color: '#64748B', fontSize: '11px' }}>Concepto:</span><br /><strong>{pendingPaymentPreview.concept}</strong></div>
              </div>

              <div style={{ backgroundColor: '#F8FAFC', padding: '12px', borderRadius: '10px', border: '1px solid #E2E8F0', display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(120px, 1fr))', gap: '8px' }}>
                <div>
                  <div style={{ fontSize: '10px', color: '#64748B' }}>SALDO ANTERIOR</div>
                  <strong>${formatMXN(pendingPaymentPreview.prevBalance)}</strong>
                </div>
                <div>
                  <div style={{ fontSize: '10px', color: '#64748B' }}>ABONO A CAPITAL</div>
                  <strong style={{ color: '#0284C7' }}>${formatMXN(pendingPaymentPreview.capitalApplied)}</strong>
                </div>
                <div>
                  <div style={{ fontSize: '10px', color: '#64748B' }}>MORATORIO ({pendingPaymentPreview.daysLate}d)</div>
                  <strong style={{ color: '#D97706' }}>${formatMXN(pendingPaymentPreview.moratoryPaid)}</strong>
                </div>
                <div>
                  <div style={{ fontSize: '10px', color: '#64748B' }}>SALDO RESULTANTE</div>
                  <strong style={{ color: '#059669' }}>${formatMXN(pendingPaymentPreview.resultingBalance)}</strong>
                </div>
              </div>

              <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', paddingTop: '6px', borderTop: '1px dashed #CBD5E1' }}>
                <span style={{ fontWeight: 700 }}>IMPORTE TOTAL A COBRAR:</span>
                <span style={{ fontSize: '20px', fontWeight: 900, color: '#059669' }}>${formatMXN(pendingPaymentPreview.numericAmt)} MXN</span>
              </div>

              {pendingPaymentPreview.evidence?.dataUrl && (
                <div style={{ marginTop: '6px', padding: '8px', borderRadius: '8px', backgroundColor: '#F1F5F9', border: '1px solid #CBD5E1' }}>
                  <div style={{ fontSize: '11px', fontWeight: 700, color: '#475569', marginBottom: '6px' }}>
                    Comprobante adjunto: {pendingPaymentPreview.evidence.fileName}
                  </div>
                  {pendingPaymentPreview.evidence.fileType?.startsWith('image/') && (
                    <img src={pendingPaymentPreview.evidence.dataUrl} alt="Evidencia" style={{ maxHeight: '140px', maxWidth: '100%', borderRadius: '6px', objectFit: 'contain' }} />
                  )}
                </div>
              )}
            </div>

            <div className="ar-toolbar" style={{ justifyContent: 'flex-end' }}>
              <button type="button" disabled={processing} onClick={() => setPendingPaymentPreview(null)} className="ar-btn ar-btn-secondary">
                Corregir Datos
              </button>
              <button type="button" disabled={processing} onClick={handleConfirmPaymentExecution} className="ar-btn ar-btn-success">
                {processing && <ActionSpinner />}
                {processing ? 'Aplicando Cobro...' : 'Confirmar Cobro y Emitir Recibo'}
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
