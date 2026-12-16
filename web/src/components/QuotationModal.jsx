import React, { useState, useMemo } from 'react';
import { XIcon, CheckCircleIcon, PrinterIcon } from './Icons';
import { ActionSpinner, ResponsiveActionGroup } from './UIPrimitives';
import { calculateAmortization, PAYMENT_FREQUENCIES, formatMXN } from '../lib/financialEngine';
import { ErpService } from '../lib/erpService';
import { canPerformAction, canEditInterestRate, MODULES } from '../lib/permissions';
import { DocumentOutputCenterModal } from './DocumentOutputCenterModal';
import { buildQuotePdf } from '../lib/pdfGenerator';

export const QuotationModal = ({
  isOpen,
  onClose,
  lot,
  clients = [],
  user,
  quoteParams,
  onConvertToReserve,
  onConvertToSale,
  onToast
}) => {
  const [clientName, setClientName] = useState(lot?.client_name || '');
  const [selectedClientId, setSelectedClientId] = useState('');
  const [downPaymentPercent, setDownPaymentPercent] = useState(quoteParams?.downPaymentPercent ?? 20);
  const [discountAmount, setDiscountAmount] = useState(quoteParams?.discountAmount ?? 0);
  const [termCount, setTermCount] = useState(quoteParams?.months ?? 36);
  const [annualRate, setAnnualRate] = useState(quoteParams?.interestRate ?? 12);
  const [frequency, setFrequency] = useState(quoteParams?.frequency ?? 'MENSUAL');
  const [saving, setSaving] = useState(false);
  const [chainingAction, setChainingAction] = useState(null); // 'reserve' | 'sale' | null
  const [savedFolio, setSavedFolio] = useState(null);
  const [showOutputCenter, setShowOutputCenter] = useState(false);

  const canAuthorizeDiscount = canPerformAction(user, MODULES.QUOTATIONS, 'authorize');
  const canChangeInterest = canEditInterestRate(user);

  const calc = useMemo(() => {
    if (!lot) return null;
    const area = Number(lot.area || lot.area_m2 || 200);
    const priceM2 = Number(lot.price_per_m2 || (lot.total_price ? lot.total_price / area : 1250));
    return calculateAmortization({
      areaM2: area,
      pricePerM2: priceM2,
      listPrice: lot.total_price || area * priceM2,
      discountAmount,
      minAuthorizedPrice: lot.min_authorized_price,
      canAuthorize: canAuthorizeDiscount,
      downPaymentPercent,
      termCount,
      annualRate,
      frequency
    });
  }, [lot, discountAmount, canAuthorizeDiscount, downPaymentPercent, termCount, annualRate, frequency]);

  if (!isOpen || !lot || !calc) return null;

  const areaVal = lot.area || lot.area_m2 || 200;
  const selectedClient = clients.find(c => c.id === selectedClientId) || (clientName ? { id: null, full_name: clientName } : null);
  const isBusy = saving || Boolean(chainingAction);

  const handleSaveQuotation = async () => {
    if (saving) return null;
    setSaving(true);
    try {
      const saved = await ErpService.saveQuotation({
        lot,
        client: selectedClient,
        params: { clientName: clientName || 'Prospecto General' },
        calcResult: calc,
        user
      });
      setSavedFolio(saved.folio);
      onToast && onToast(`Cotización ${saved.folio} guardada en la Nube.`, 'success');
      return saved;
    } finally {
      setSaving(false);
    }
  };

  const handleWhatsAppShare = () => {
    const text = `*COTIZACIÓN OFICIAL - AR CONTROL INTELIGENTE*%0A%0A` +
      `🏢 *Proyecto:* ${lot.project_name || 'Sin proyecto asignado'}%0A` +
      `📍 *Ubicación:* ${lot.block} - Lote ${lot.lot_number}%0A` +
      `📐 *Superficie:* ${areaVal} m²%0A` +
      `💰 *Precio Final:* $${formatMXN(calc.finalPrice)} MXN%0A` +
      `💵 *Enganche (${calc.downPaymentPercent}%):* $${formatMXN(calc.downPaymentAmount)} MXN%0A` +
      `📊 *Plazo:* ${calc.termCount} cuotas (${calc.frequencyLabel}) @ ${calc.annualRate}% Anual%0A` +
      `🏷️ *Cuota:* $${formatMXN(calc.installmentPayment)} MXN%0A%0A` +
      `¡Contáctanos para asegurar tu lote hoy mismo!`;
    window.open(`https://api.whatsapp.com/send?text=${text}`, '_blank');
  };

  const handleChainReserve = async () => {
    if (isBusy) return;
    setChainingAction('reserve');
    try {
      const saved = savedFolio ? { id: savedFolio } : await handleSaveQuotation();
      onClose();
      onConvertToReserve && onConvertToReserve({
        lot,
        client: selectedClient,
        quotationId: saved?.id,
        calc
      });
    } finally {
      setChainingAction(null);
    }
  };

  const handleChainSale = async () => {
    if (isBusy) return;
    setChainingAction('sale');
    try {
      const saved = savedFolio ? { id: savedFolio } : await handleSaveQuotation();
      onClose();
      onConvertToSale && onConvertToSale({
        lot,
        client: selectedClient,
        quotationId: saved?.id,
        calc,
        discountAmount,
        downPaymentAmount: calc.downPaymentAmount,
        termCount,
        annualRate,
        frequency
      });
    } finally {
      setChainingAction(null);
    }
  };

  return (
    <div className="ar-modal-backdrop" onClick={onClose}>
      <div
        className="ar-modal-panel"
        onClick={(e) => e.stopPropagation()}
        style={{
          backgroundColor: '#FFFFFF', color: '#111827', border: '1px solid #0284C7',
          boxShadow: '0 20px 50px rgba(0,0,0,0.45)', borderRadius: '20px',
          maxWidth: '880px', padding: '24px', position: 'relative'
        }}
      >
        <button
          type="button"
          onClick={onClose}
          aria-label="Cerrar cotización"
          className="no-print ar-btn ar-btn-sm ar-btn-secondary"
          style={{
            position: 'absolute', top: '16px', right: '16px', backgroundColor: '#E5E7EB',
            borderRadius: '50%', width: '34px', minHeight: '34px', padding: 0, color: '#111827'
          }}
        >
          <XIcon size={18} />
        </button>

        {/* Printable Header */}
        <div style={{ display: 'flex', flexWrap: 'wrap', justifyContent: 'space-between', gap: '10px', borderBottom: '2px solid #0284C7', paddingBottom: '14px', marginBottom: '18px', paddingRight: '40px' }}>
          <div>
            <h2 style={{ fontSize: '18px', fontWeight: 800, color: '#0B0F19', margin: 0 }}>AR CONTROL INTELIGENTE S.A. de C.V.</h2>
            <p style={{ fontSize: '11px', color: '#4B5563', margin: '4px 0 0 0' }}>Cotización Oficial con Corrida Financiera</p>
          </div>
          <div style={{ textAlign: 'right' }}>
            <div style={{ fontSize: '15px', fontWeight: 800, color: '#0284C7' }}>{savedFolio || 'COTIZACIÓN PRELIMINAR'}</div>
            <div className="tabular-nums" style={{ fontSize: '12px', color: '#4B5563' }}>Fecha: {new Date().toLocaleDateString('es-MX')}</div>
          </div>
        </div>

        {/* Interactive Parameters (hidden on print) */}
        <div className="no-print" style={{ backgroundColor: '#F1F5F9', padding: '14px', borderRadius: '12px', marginBottom: '18px', border: '1px solid #CBD5E1' }}>
          <div style={{ fontSize: '11px', fontWeight: 800, color: '#0F172A', marginBottom: '10px', textTransform: 'uppercase' }}>
            Parámetros Financieros Interactivos
          </div>
          <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(150px, 1fr))', gap: '10px' }}>
            <div>
              <label style={{ fontSize: '11px', fontWeight: 700, color: '#475569' }}>Cliente CRM</label>
              <select
                value={selectedClientId}
                onChange={(e) => {
                  setSelectedClientId(e.target.value);
                  const c = clients.find(x => x.id === e.target.value);
                  if (c) setClientName(c.full_name);
                }}
                style={{ width: '100%', padding: '7px', borderRadius: '8px', border: '1px solid #CBD5E1', fontSize: '12px', backgroundColor: '#FFF' }}
              >
                <option value="">-- Prospecto Manual --</option>
                {clients.map(c => <option key={c.id} value={c.id}>{c.full_name}</option>)}
              </select>
            </div>
            <div>
              <label style={{ fontSize: '11px', fontWeight: 700, color: '#475569' }}>Nombre Prospecto</label>
              <input
                type="text"
                value={clientName}
                onChange={(e) => setClientName(e.target.value)}
                placeholder="Nombre completo"
                style={{ width: '100%', padding: '7px', borderRadius: '8px', border: '1px solid #CBD5E1', fontSize: '12px' }}
              />
            </div>
            <div>
              <label style={{ fontSize: '11px', fontWeight: 700, color: '#475569' }}>Descuento (MXN)</label>
              <input
                type="number"
                min="0"
                step="1000"
                value={discountAmount}
                onChange={(e) => setDiscountAmount(Number(e.target.value) || 0)}
                style={{ width: '100%', padding: '7px', borderRadius: '8px', border: '1px solid #CBD5E1', fontSize: '12px' }}
              />
            </div>
            <div>
              <label style={{ fontSize: '11px', fontWeight: 700, color: '#475569' }}>Enganche (%)</label>
              <input
                type="number"
                min="0"
                max="100"
                value={downPaymentPercent}
                onChange={(e) => setDownPaymentPercent(Number(e.target.value) || 0)}
                style={{ width: '100%', padding: '7px', borderRadius: '8px', border: '1px solid #CBD5E1', fontSize: '12px' }}
              />
            </div>
            <div>
              <label style={{ fontSize: '11px', fontWeight: 700, color: '#475569' }}>Frecuencia</label>
              <select
                value={frequency}
                onChange={(e) => setFrequency(e.target.value)}
                style={{ width: '100%', padding: '7px', borderRadius: '8px', border: '1px solid #CBD5E1', fontSize: '12px', backgroundColor: '#FFF' }}
              >
                {Object.values(PAYMENT_FREQUENCIES).map(f => <option key={f.code} value={f.code}>{f.label}</option>)}
              </select>
            </div>
            <div>
              <label style={{ fontSize: '11px', fontWeight: 700, color: '#475569' }}>Plazo (Cuotas)</label>
              <input
                type="number"
                min="1"
                max="240"
                value={termCount}
                onChange={(e) => setTermCount(Number(e.target.value) || 1)}
                style={{ width: '100%', padding: '7px', borderRadius: '8px', border: '1px solid #CBD5E1', fontSize: '12px' }}
              />
            </div>
            <div>
              <label style={{ fontSize: '11px', fontWeight: 700, color: '#475569' }}>
                Tasa Anual (%) {!canChangeInterest && '🔒 Solo Admin'}
              </label>
              <input
                type="number"
                min="0"
                step="0.5"
                disabled={!canChangeInterest}
                value={annualRate}
                onChange={(e) => canChangeInterest && setAnnualRate(Number(e.target.value) || 0)}
                style={{ width: '100%', padding: '7px', borderRadius: '8px', border: '1px solid #CBD5E1', fontSize: '12px', backgroundColor: canChangeInterest ? '#FFF' : '#E2E8F0' }}
              />
            </div>
          </div>
          {calc.warning && (
            <div style={{ marginTop: '10px', padding: '8px 12px', borderRadius: '8px', backgroundColor: '#FEE2E2', color: '#B91C1C', fontSize: '12px', fontWeight: 700 }}>
              ⚠️ {calc.warning}
            </div>
          )}
        </div>

        {/* Technical Sheet & Financial Summary */}
        <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(220px, 1fr))', gap: '14px', marginBottom: '16px' }}>
          <div style={{ backgroundColor: '#F8FAFC', padding: '14px', borderRadius: '10px', border: '1px solid #E2E8F0' }}>
            <div style={{ fontSize: '12px', fontWeight: 800, color: '#0F172A', marginBottom: '6px' }}>FICHA TÉCNICA DEL LOTE</div>
            <div style={{ fontSize: '12px', color: '#334155', display: 'flex', flexDirection: 'column', gap: '4px' }}>
              <div><strong>Cliente:</strong> {clientName || 'Prospecto General'}</div>
              <div><strong>Desarrollo:</strong> {lot.project_name || 'Sin proyecto asignado'}</div>
              <div><strong>Ubicación:</strong> {lot.block} • Lote {lot.lot_number} ({lot.stage || 'Etapa 1'})</div>
              <div className="tabular-nums"><strong>Superficie:</strong> {areaVal} m² ({lot.frontage || 10}m × {lot.depth || 20}m)</div>
            </div>
          </div>

          <div style={{ backgroundColor: '#F8FAFC', padding: '14px', borderRadius: '10px', border: '1px solid #E2E8F0' }}>
            <div style={{ fontSize: '12px', fontWeight: 800, color: '#0F172A', marginBottom: '6px' }}>CONDICIONES FINANCIERAS</div>
            <div className="tabular-nums" style={{ fontSize: '12px', color: '#334155', display: 'flex', flexDirection: 'column', gap: '4px' }}>
              <div><strong>Precio Lista:</strong> ${formatMXN(calc.listPrice)} MXN</div>
              <div><strong>Descuento Aplicado:</strong> -${formatMXN(calc.discountApplied)} MXN</div>
              <div><strong>Precio Final:</strong> ${formatMXN(calc.finalPrice)} MXN</div>
              <div><strong>Enganche ({calc.downPaymentPercent}%):</strong> ${formatMXN(calc.downPaymentAmount)} MXN</div>
              <div><strong>Saldo a Financiar:</strong> ${formatMXN(calc.financedBalance)} MXN</div>
            </div>
          </div>
        </div>

        {/* Highlight Banner */}
        <div style={{
          backgroundColor: '#0B0F19', color: '#FFF', padding: '14px 20px', borderRadius: '12px',
          display: 'flex', flexWrap: 'wrap', justifyContent: 'space-between', alignItems: 'center', gap: '10px', marginBottom: '16px'
        }}>
          <div>
            <div style={{ fontSize: '11px', color: '#00F5FF', fontWeight: 800 }}>CUOTA {calc.frequencyLabel.toUpperCase()} ({calc.termCount} PAGOS)</div>
            <div className="tabular-nums" style={{ fontSize: '11px', color: '#94A3B8' }}>
              Interés total: ${formatMXN(calc.totalInterest)} MXN • Total operación: ${formatMXN(calc.totalToPay)} MXN
            </div>
          </div>
          <div className="tabular-nums" style={{ fontSize: '22px', fontWeight: 800, color: '#00FF7F' }}>
            ${formatMXN(calc.installmentPayment)} MXN
          </div>
        </div>

        {/* Amortization Schedule Table */}
        <div style={{ marginBottom: '18px' }}>
          <div style={{ fontSize: '12px', fontWeight: 800, color: '#0F172A', marginBottom: '8px' }}>
            TABLA DE AMORTIZACIÓN ({calc.annualRate === 0 ? 'MESES SIN INTERESES - AJUSTE EXACTO' : 'SISTEMA FRANCÉS SALDOS INSOLUTOS'})
          </div>
          <div className="ar-table-scroll" style={{ maxHeight: '210px', overflowY: 'auto', border: '1px solid #E2E8F0', borderRadius: '10px' }}>
            <table className="tabular-nums" style={{ width: '100%', borderCollapse: 'collapse', fontSize: '11px', textAlign: 'right', minWidth: '520px' }}>
              <thead>
                <tr style={{ backgroundColor: '#F1F5F9', color: '#475569', position: 'sticky', top: 0 }}>
                  <th style={{ padding: '7px 10px', textAlign: 'center' }}>#</th>
                  <th style={{ padding: '7px 10px', textAlign: 'center' }}>Vencimiento</th>
                  <th style={{ padding: '7px 10px' }}>Saldo Inicial</th>
                  <th style={{ padding: '7px 10px' }}>Cuota</th>
                  <th style={{ padding: '7px 10px' }}>Capital</th>
                  <th style={{ padding: '7px 10px' }}>Interés</th>
                  <th style={{ padding: '7px 10px' }}>Saldo Final</th>
                </tr>
              </thead>
              <tbody>
                {calc.schedule.map(row => (
                  <tr key={row.installment_number} style={{ borderBottom: '1px solid #F1F5F9' }}>
                    <td style={{ padding: '6px 10px', textAlign: 'center', fontWeight: 700 }}>{row.installment_number}</td>
                    <td style={{ padding: '6px 10px', textAlign: 'center' }}>{row.due_date}</td>
                    <td style={{ padding: '6px 10px' }}>${formatMXN(row.initial_balance)}</td>
                    <td style={{ padding: '6px 10px', fontWeight: 700 }}>${formatMXN(row.payment_amount)}</td>
                    <td style={{ padding: '6px 10px', color: '#059669' }}>${formatMXN(row.principal_amount)}</td>
                    <td style={{ padding: '6px 10px', color: '#D97706' }}>${formatMXN(row.interest_amount)}</td>
                    <td style={{ padding: '6px 10px', fontWeight: 700 }}>${formatMXN(row.final_balance)}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>

        {/* Action Buttons (Responsive + Overflow on Mobile) */}
        <div className="no-print">
          <ResponsiveActionGroup
            maxVisibleMobile={3}
            actions={[
              {
                key: 'save',
                label: saving ? 'Guardando...' : savedFolio ? `Guardada (${savedFolio})` : 'Guardar Cotización',
                variant: 'ar-btn-primary',
                disabled: isBusy,
                icon: saving ? <ActionSpinner /> : <CheckCircleIcon size={15} />,
                onClick: handleSaveQuotation
              },
              {
                key: 'output',
                label: 'Vista Previa / PDF / Firma',
                variant: 'ar-btn-outline-cyan',
                disabled: isBusy,
                icon: <PrinterIcon size={15} />,
                onClick: () => setShowOutputCenter(true)
              },
              {
                key: 'wa',
                label: 'WhatsApp',
                variant: 'ar-btn-success',
                disabled: isBusy,
                onClick: handleWhatsAppShare
              },
              onConvertToReserve && (lot.status || '').toLowerCase() === 'disponible' ? {
                key: 'reserve',
                label: chainingAction === 'reserve' ? 'Procesando...' : 'Apartar Lote',
                variant: 'ar-btn-amber',
                disabled: isBusy,
                icon: chainingAction === 'reserve' ? <ActionSpinner /> : null,
                onClick: handleChainReserve
              } : null,
              onConvertToSale && (lot.status || '').toLowerCase() !== 'vendido' ? {
                key: 'sale',
                label: chainingAction === 'sale' ? 'Procesando...' : 'Convertir a Venta',
                variant: 'ar-btn-danger-solid',
                disabled: isBusy,
                icon: chainingAction === 'sale' ? <ActionSpinner /> : null,
                onClick: handleChainSale
              } : null
            ]}
          />
        </div>
      </div>

      <DocumentOutputCenterModal
        isOpen={showOutputCenter}
        onClose={() => setShowOutputCenter(false)}
        title={`Cotización Oficial — ${lot.block} Lote ${lot.lot_number}`}
        docType="COTIZACION"
        folio={savedFolio || `COT-${lot.id}`}
        allowPaperFormats={true}
        pdfFileName={`AR_CONTROL_COTIZACION_${lot.block}_${lot.lot_number}.pdf`}
        user={user}
        onToast={onToast}
        buildPdfBlob={({ format, notes, signature }) => buildQuotePdf({
          lot,
          calc,
          clientName: clientName || 'Prospecto General',
          folio: savedFolio || `COT-${lot.id}`,
          format,
          notes,
          signature
        })}
        renderPreview={() => (
          <div style={{ fontSize: '12px' }}>
            <div style={{ display: 'flex', justifyContent: 'space-between', borderBottom: '2px solid #0284C7', paddingBottom: '8px', marginBottom: '10px', flexWrap: 'wrap', gap: '8px' }}>
              <div>
                <div style={{ fontSize: '15px', fontWeight: 800 }}>AR CONTROL INTELIGENTE</div>
                <div style={{ fontSize: '11px', color: '#475569' }}>Cotización Oficial • {lot.project_name || 'Sin proyecto asignado'}</div>
              </div>
              <div style={{ textAlign: 'right' }}>
                <div style={{ fontWeight: 800, color: '#0284C7' }}>{savedFolio || 'PRELIMINAR'}</div>
                <div>{new Date().toLocaleDateString('es-MX')}</div>
              </div>
            </div>
            <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(180px, 1fr))', gap: '6px', marginBottom: '10px' }}>
              <div><strong>Cliente:</strong> {clientName || 'Prospecto General'}</div>
              <div><strong>Ubicación:</strong> {lot.block} · Lote {lot.lot_number}</div>
              <div><strong>Superficie:</strong> {areaVal} m²</div>
              <div><strong>Precio Final:</strong> ${formatMXN(calc.finalPrice)} MXN</div>
              <div><strong>Enganche ({calc.downPaymentPercent}%):</strong> ${formatMXN(calc.downPaymentAmount)} MXN</div>
              <div><strong>Cuota ({calc.termCount} {calc.frequencyLabel}):</strong> ${formatMXN(calc.installmentPayment)} MXN</div>
            </div>
          </div>
        )}
      />
    </div>
  );
};
