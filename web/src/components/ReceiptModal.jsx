import React, { useState, useEffect } from 'react';
import { XIcon, PenToolIcon, PrinterIcon, DownloadIcon, ShareIcon, CheckCircleIcon, AlertCircleIcon, MailIcon } from './Icons';
import { ActionSpinner } from './UIPrimitives';
import { formatMXN } from '../lib/financialEngine';
import { ErpService } from '../lib/erpService';
import { buildReceiptPdf, buildCommissionReceiptPdf, downloadBlobFile, shareOrDownloadPdf } from '../lib/pdfGenerator';
import { SignaturePadModal } from './SignaturePadModal';
import { VoiceMicButton } from './VoiceMicButton';

export const ReceiptModal = ({ isOpen, onClose, paymentData, companySettings, user, onToast }) => {
  const defaultFmt = companySettings?.receiptDefaultFormat === 'pos58'
    ? 'pos58'
    : companySettings?.receiptDefaultFormat === 'pos' || companySettings?.receiptDefaultFormat === 'pos80'
      ? 'pos80'
      : companySettings?.receiptDefaultFormat === 'oficio'
        ? 'oficio'
        : 'a4';
  const [receiptFormat, setReceiptFormat] = useState(defaultFmt);
  const [notes, setNotes] = useState('');
  const [clientSignature, setClientSignature] = useState(null);
  const [advisorSignature, setAdvisorSignature] = useState(null);
  const [signTarget, setSignTarget] = useState(null);
  const [savingNote, setSavingNote] = useState(false);
  const [showEmailBox, setShowEmailBox] = useState(false);
  const [emailTo, setEmailTo] = useState('');
  const [sendingEmail, setSendingEmail] = useState(false);

  const receipt = paymentData || null;
  const isCommission = receipt?.receiptType === 'COMMISSION';

  useEffect(() => {
    if (isOpen && receipt?.folio) {
      setReceiptFormat(isCommission ? 'a4' : defaultFmt);
      const savedNote = ErpService.getDocumentNotes(receipt.folio);
      setNotes(savedNote?.notes || '');
      const savedClientSig = ErpService.getDigitalSignatureStamp(`${receipt.folio}::CLIENT`) || ErpService.getDigitalSignatureStamp(receipt.folio);
      const savedAdvisorSig = ErpService.getDigitalSignatureStamp(`${receipt.folio}::ADVISOR`);
      setClientSignature(savedClientSig || null);
      setAdvisorSignature(savedAdvisorSig || null);
    }
  }, [isOpen, defaultFmt, receipt?.folio, isCommission]);

  if (!isOpen) return null;

  if (!receipt) {
    return (
      <div className="ar-modal-backdrop" onClick={onClose}>
        <div className="ar-card ar-modal-panel" onClick={e => e.stopPropagation()} style={{ maxWidth: '440px', padding: '24px', textAlign: 'center' }}>
          <AlertCircleIcon size={34} color="var(--accent-amber)" />
          <h3 style={{ margin: '10px 0 6px 0', fontSize: '18px', fontWeight: 800 }}>Sin comprobante seleccionado</h3>
          <p style={{ fontSize: '13px', color: 'var(--text-muted)', marginBottom: '16px' }}>
            Registra un cobro real en Caja o selecciona un pago o comisión liquidada del historial para emitir su recibo oficial.
          </p>
          <button type="button" onClick={onClose} className="ar-btn ar-btn-primary">Entendido</button>
        </div>
      </div>
    );
  }

  const validation = ErpService.validateReceiptPreEmission({ receipt, companySettings });

  const isTicket = !isCommission && (receiptFormat === 'pos80' || receiptFormat === 'pos58');
  const brandName = companySettings?.name || 'AR CONTROL INTELIGENTE';
  const brandRfc = String(companySettings?.rfc || '').trim();
  const brandAddress = String(companySettings?.fiscalAddress || '').trim();
  const brandPhone = String(companySettings?.phone || '').trim();
  const brandEmail = String(companySettings?.email || '').trim();
  const brandInstEmail = String(companySettings?.institutionalEmail || '').trim();
  const brandWebsite = String(companySettings?.website || '').trim();
  const brandRegime = String(companySettings?.fiscalRegime || '').trim();
  const brandSlogan = companySettings?.slogan || 'Control Inmobiliario Inteligente';
  const paymentLegend = companySettings?.paymentLegend || 'Este comprobante acredita el abono aplicado a su estado de cuenta inmobiliario.';
  const showLogo = companySettings?.showLogoOnReceipts !== false;
  const logoSrc = companySettings?.useOfficialLogo !== false
    ? '/app_logo_action.png'
    : (companySettings?.logoUrl || '/ar_control_lotes_logo.png');
  const combinedEmails = [brandEmail, brandInstEmail].filter((v, i, a) => v && a.indexOf(v) === i).join(' • ');

  const handleSaveNotes = async () => {
    setSavingNote(true);
    try {
      await ErpService.saveDocumentNotes({
        docType: isCommission ? 'RECIBO_COMISION' : 'RECIBO',
        folio: receipt.folio,
        notes,
        user
      });
      onToast && onToast(`✅ Nota auditada guardada en recibo ${receipt.folio}.`, 'success');
    } finally {
      setSavingNote(false);
    }
  };

  const combinedSignature = (clientSignature || advisorSignature)
    ? { clientSignature, advisorSignature }
    : null;

  const buildPdf = () => {
    if (isCommission) {
      return buildCommissionReceiptPdf({
        commission: {
          folio: receipt.folio,
          id: receipt.folio,
          advisor_name: receipt.clientName,
          sale_id: receipt.reference,
          lot_label: receipt.lotNumber,
          project_name: receipt.projectName,
          status: receipt.status || 'PENDIENTE',
          rate_pct: receipt.ratePct || 0,
          base_amount: receipt.baseAmount || 0,
          commission_amount: receipt.amount
        },
        companySettings,
        notes,
        signature: combinedSignature
      });
    }
    return buildReceiptPdf({
      receipt,
      format: receiptFormat,
      companySettings,
      notes,
      signature: combinedSignature
    });
  };

  const pdfFileName = `AR_CONTROL_${receipt.folio}_${receiptFormat.toUpperCase()}.pdf`;

  return (
    <div className="ar-modal-backdrop" onClick={onClose}>
      <div
        className="ar-modal-panel"
        onClick={(e) => e.stopPropagation()}
        style={{
          backgroundColor: isTicket ? '#1E293B' : '#FFFFFF',
          color: isTicket ? '#F8FAFC' : '#1E293B',
          border: '1px solid var(--accent-cyan)',
          boxShadow: '0 20px 45px rgba(0,0,0,0.45)',
          borderRadius: '20px',
          maxWidth: receiptFormat === 'pos58' ? '330px' : receiptFormat === 'pos80' ? '410px' : '780px',
          padding: '22px',
          position: 'relative',
          fontFamily: isTicket ? 'var(--font-mono)' : 'var(--font-sans)'
        }}
      >
        <button
          type="button"
          onClick={onClose}
          aria-label="Cerrar recibo"
          className="no-print ar-btn ar-btn-sm ar-btn-secondary"
          style={{
            position: 'absolute', top: '14px', right: '14px',
            backgroundColor: isTicket ? '#334155' : '#E2E8F0',
            borderRadius: '50%', width: '34px', minHeight: '34px', padding: 0,
            color: isTicket ? '#FFF' : '#0F172A'
          }}
        >
          <XIcon size={17} />
        </button>

        {/* Validation banner */}
        <div
          className="no-print"
          style={{
            marginBottom: '12px',
            marginRight: '38px',
            padding: '8px 12px',
            borderRadius: '10px',
            fontSize: '12px',
            fontWeight: 700,
            display: 'flex',
            alignItems: 'center',
            gap: '8px',
            backgroundColor: validation.valid ? 'rgba(5, 150, 105, 0.12)' : 'rgba(220, 38, 38, 0.14)',
            color: validation.valid ? (isTicket ? '#34D399' : '#047857') : '#DC2626',
            border: `1px solid ${validation.valid ? 'rgba(5,150,105,0.4)' : '#DC2626'}`
          }}
        >
          {validation.valid ? <CheckCircleIcon size={15} /> : <AlertCircleIcon size={15} />}
          <span>
            {validation.valid
              ? `Validación previa aprobada (${isCommission ? 'Comprobante de Comisión' : 'Comprobante Oficial'})`
              : validation.error}
          </span>
        </div>

        {/* Format Switcher */}
        {!isCommission && (
          <div className="ar-toolbar no-print" style={{ justifyContent: 'center', marginBottom: '16px' }}>
            {[
              { id: 'a4', label: 'Carta / A4 (Oficial)' },
              { id: 'oficio', label: 'Oficio (Legal MX)' },
              { id: 'pos80', label: 'Ticket 80mm' },
              { id: 'pos58', label: 'Ticket 58mm' }
            ].map(f => (
              <button
                key={f.id}
                type="button"
                onClick={() => setReceiptFormat(f.id)}
                className={`ar-btn ar-btn-sm ${receiptFormat === f.id ? 'ar-btn-primary' : 'ar-btn-secondary'}`}
                style={receiptFormat === f.id ? { backgroundColor: '#0284C7', color: '#FFF' } : { color: isTicket ? '#E2E8F0' : '#0F172A', backgroundColor: isTicket ? '#334155' : '#E2E8F0' }}
              >
                {f.label}
              </button>
            ))}
          </div>
        )}

        {/* Printable Sheet */}
        <div className={receiptFormat === 'pos58' ? 'ar-print-58mm' : receiptFormat === 'pos80' ? 'ar-print-80mm' : receiptFormat === 'oficio' ? 'ar-print-oficio' : 'ar-print-a4'}>
          {!isTicket ? (
            <div style={{ padding: '20px', border: '1px solid #CBD5E1', borderRadius: '12px', backgroundColor: '#FFF', color: '#0F172A' }}>
              <div style={{ display: 'flex', flexWrap: 'wrap', justifyContent: 'space-between', alignItems: 'center', gap: '12px', borderBottom: '2px solid #0284C7', paddingBottom: '14px', marginBottom: '18px' }}>
                <div style={{ display: 'flex', alignItems: 'center', gap: '12px' }}>
                  {showLogo && (
                    <img src={logoSrc} alt={brandName} style={{ height: '48px', width: 'auto', maxWidth: '110px', objectFit: 'contain' }} />
                  )}
                  <div>
                    <h2 style={{ fontSize: '18px', fontWeight: 800, margin: 0 }}>{brandName}</h2>
                    <p style={{ fontSize: '10.5px', color: '#0284C7', fontWeight: 700, margin: '2px 0 0 0' }}>{brandSlogan}</p>
                    <p style={{ fontSize: '10.5px', color: '#475569', margin: '3px 0 0 0' }}>
                      {[brandRfc ? `RFC: ${brandRfc}` : '', brandRegime, brandPhone ? `Tel: ${brandPhone}` : '', combinedEmails, brandWebsite].filter(Boolean).join(' • ')}
                    </p>
                    <p style={{ fontSize: '10px', color: '#64748B', margin: '1px 0 0 0' }}>{brandAddress ? `${brandAddress} • ` : ''}Emitió: {receipt.cashierName || user?.name || 'Caja Central'}</p>
                  </div>
                </div>
                <div style={{ textAlign: 'right' }}>
                  <div style={{ fontSize: '15px', fontWeight: 800, color: isCommission ? '#7C3AED' : '#0284C7' }}>
                    {isCommission ? 'RECIBO DE COMISIÓN' : 'RECIBO OFICIAL DE PAGO'}
                  </div>
                  <div className="tabular-nums" style={{ fontSize: '14px', fontWeight: 800, marginTop: '3px' }}>Folio: {receipt.folio}</div>
                  <div className="tabular-nums" style={{ fontSize: '11px', color: '#475569' }}>{receipt.date} · Formato {receiptFormat === 'oficio' ? 'Oficio' : 'Carta'}</div>
                </div>
              </div>

              <div style={{ marginBottom: '16px', backgroundColor: '#F8FAFC', padding: '14px', borderRadius: '8px', border: '1px solid #E2E8F0' }}>
                <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(220px, 1fr))', gap: '8px', fontSize: '12px' }}>
                  <div><strong>{isCommission ? 'Asesor:' : 'Cliente:'}</strong> {receipt.clientName}</div>
                  <div><strong>Proyecto:</strong> {receipt.projectName || brandName}</div>
                  <div><strong>Lote:</strong> {receipt.lotNumber}</div>
                  <div><strong>Método:</strong> {receipt.method}</div>
                  <div><strong>Referencia:</strong> {receipt.reference || 'N/A'}</div>
                </div>
              </div>

              <div className="ar-table-scroll">
                <table className="tabular-nums" style={{ width: '100%', borderCollapse: 'collapse', marginBottom: '18px', fontSize: '13px', minWidth: '380px' }}>
                  <thead>
                    <tr style={{ backgroundColor: '#F1F5F9', textAlign: 'left' }}>
                      <th style={{ padding: '10px', borderBottom: '1px solid #CBD5E1' }}>Concepto</th>
                      <th style={{ padding: '10px', borderBottom: '1px solid #CBD5E1', textAlign: 'right' }}>Importe</th>
                    </tr>
                  </thead>
                  <tbody>
                    <tr>
                      <td style={{ padding: '10px', borderBottom: '1px solid #E2E8F0' }}>{receipt.concept} ({receipt.lotNumber})</td>
                      <td style={{ padding: '10px', borderBottom: '1px solid #E2E8F0', textAlign: 'right', fontWeight: 700 }}>${formatMXN(receipt.amount)} MXN</td>
                    </tr>
                    {receipt.moratoryPaid > 0 && (
                      <tr>
                        <td style={{ padding: '10px', borderBottom: '1px solid #E2E8F0', color: '#B91C1C' }}>Incluye Interés Moratorio</td>
                        <td style={{ padding: '10px', borderBottom: '1px solid #E2E8F0', textAlign: 'right', color: '#B91C1C' }}>${formatMXN(receipt.moratoryPaid)} MXN</td>
                      </tr>
                    )}
                  </tbody>
                </table>
              </div>

              <div style={{ display: 'flex', justifyContent: 'flex-end', marginBottom: '16px' }}>
                <div className="tabular-nums" style={{ width: '100%', maxWidth: '280px', backgroundColor: '#F8FAFC', padding: '12px', borderRadius: '8px', border: '1px solid #E2E8F0', fontSize: '12px' }}>
                  <div style={{ display: 'flex', justifyContent: 'space-between', marginBottom: '4px', color: '#475569' }}>
                    <span>{isCommission ? 'Monto Base Venta:' : 'Saldo Anterior:'}</span>
                    <span>${formatMXN(isCommission ? (receipt.baseAmount || receipt.amount) : (receipt.previousBalance ?? (receipt.balanceRemaining + receipt.amount)))} MXN</span>
                  </div>
                  <div style={{ display: 'flex', justifyContent: 'space-between', fontWeight: 800, color: '#0284C7', marginBottom: '4px' }}>
                    <span>{isCommission ? 'Comisión Neta:' : 'Monto Pagado:'}</span>
                    <span>${formatMXN(receipt.amount)} MXN</span>
                  </div>
                  <div style={{ display: 'flex', justifyContent: 'space-between', fontWeight: 800, color: '#059669', borderTop: '1px solid #CBD5E1', paddingTop: '6px' }}>
                    <span>{isCommission ? 'Saldo Comisión:' : 'Saldo Nuevo:'}</span>
                    <span>${formatMXN(receipt.balanceRemaining)} MXN</span>
                  </div>
                </div>
              </div>

              {notes.trim() && (
                <div style={{ marginBottom: '14px', padding: '10px', borderRadius: '8px', backgroundColor: '#F8FAFC', border: '1px solid #E2E8F0', fontSize: '11px' }}>
                  <strong style={{ color: '#475569' }}>Observaciones:</strong> {notes}
                </div>
              )}

              {combinedSignature && (
                <div style={{ marginBottom: '14px', display: 'grid', gridTemplateColumns: clientSignature && advisorSignature ? '1fr 1fr' : '1fr', gap: '10px' }}>
                  {[
                    { label: 'FIRMA CLIENTE', sig: clientSignature },
                    { label: 'FIRMA ASESOR / CAJA', sig: advisorSignature }
                  ].filter(x => x.sig).map(entry => (
                    <div key={entry.label} style={{ padding: '10px', borderRadius: '8px', border: '1px solid #0284C7', backgroundColor: '#F0F9FF', display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: '8px', flexWrap: 'wrap' }}>
                      <div style={{ fontSize: '10px' }}>
                        <div style={{ fontWeight: 800, color: '#0284C7' }}>{entry.label}</div>
                        <div><strong>{entry.sig.signerName}</strong></div>
                        <div style={{ color: '#64748B' }}>{entry.sig.stampedAt?.replace('T', ' ').slice(0, 16)}</div>
                      </div>
                      <img src={entry.sig.dataUrl} alt={`Firma ${entry.sig.signerName}`} style={{ height: '44px', width: 'auto', objectFit: 'contain', backgroundColor: '#FFF', borderRadius: '4px', padding: '2px 6px' }} />
                    </div>
                  ))}
                </div>
              )}

              <div style={{ textAlign: 'center', fontSize: '10px', color: '#64748B', borderTop: '1px solid #E2E8F0', paddingTop: '10px', lineHeight: 1.5 }}>
                <div>{paymentLegend}</div>
                <div style={{ fontWeight: 700, marginTop: '3px', color: '#334155' }}>
                  {[brandName, brandPhone ? `Tel: ${brandPhone}` : '', combinedEmails, brandWebsite || 'www.arcontrolinteligente.com'].filter(Boolean).join(' · ')}
                </div>
              </div>
            </div>
          ) : (
            <div className="tabular-nums" style={{ padding: receiptFormat === 'pos58' ? '4px' : '8px', fontSize: receiptFormat === 'pos58' ? '10.5px' : '12px', lineHeight: 1.45 }}>
              <div style={{ textAlign: 'center', marginBottom: '10px' }}>
                {showLogo && (
                  <div style={{ display: 'inline-block', backgroundColor: '#FFF', padding: '4px 10px', borderRadius: '8px', marginBottom: '6px' }}>
                    <img src={logoSrc} alt={brandName} style={{ height: receiptFormat === 'pos58' ? '28px' : '34px', width: 'auto', objectFit: 'contain', display: 'block' }} />
                  </div>
                )}
                <div style={{ fontSize: receiptFormat === 'pos58' ? '13px' : '15px', fontWeight: 800, color: '#00F5FF' }}>{brandName}</div>
                <div style={{ fontSize: '10px', color: '#CBD5E1' }}>{brandSlogan}</div>
                {brandRfc && <div style={{ fontSize: '10px', color: '#94A3B8' }}>RFC: {brandRfc}</div>}
                <div style={{ fontSize: '10px', color: '#94A3B8' }}>{receipt.projectName || brandName}</div>
                <div style={{ margin: '8px 0', borderBottom: '1px dashed #64748B' }} />
                <div style={{ fontWeight: 800, fontSize: receiptFormat === 'pos58' ? '12px' : '13px' }}>FOLIO: {receipt.folio}</div>
                <div style={{ fontSize: '10px', color: '#94A3B8' }}>{receipt.date}</div>
              </div>

              <div style={{ marginBottom: '10px', fontSize: receiptFormat === 'pos58' ? '10px' : '11px' }}>
                <div><strong>CLIENTE:</strong> {receipt.clientName}</div>
                <div><strong>LOTE:</strong> {receipt.lotNumber}</div>
                <div><strong>MÉTODO:</strong> {receipt.method}</div>
                {receipt.reference && <div><strong>REF:</strong> {receipt.reference}</div>}
              </div>

              <div style={{ borderBottom: '1px dashed #64748B', margin: '8px 0' }} />
              <div style={{ display: 'flex', justifyContent: 'space-between', marginBottom: '6px', gap: '8px' }}>
                <span>{receipt.concept}</span>
                <span>${formatMXN(receipt.amount)}</span>
              </div>
              <div style={{ borderBottom: '1px dashed #64748B', margin: '8px 0' }} />

              <div style={{ display: 'flex', justifyContent: 'space-between', fontSize: '11px', color: '#CBD5E1' }}>
                <span>SALDO ANTERIOR:</span>
                <span>${formatMXN(receipt.previousBalance ?? (receipt.balanceRemaining + receipt.amount))}</span>
              </div>
              <div style={{ display: 'flex', justifyContent: 'space-between', fontWeight: 800, fontSize: receiptFormat === 'pos58' ? '12.5px' : '14px', color: '#00F5FF', margin: '4px 0' }}>
                <span>TOTAL PAGADO:</span>
                <span>${formatMXN(receipt.amount)} MXN</span>
              </div>
              <div style={{ display: 'flex', justifyContent: 'space-between', fontSize: '11px', color: '#00FF7F', fontWeight: 700 }}>
                <span>SALDO NUEVO:</span>
                <span>${formatMXN(receipt.balanceRemaining)} MXN</span>
              </div>

              {notes.trim() && (
                <div style={{ marginTop: '8px', fontSize: '10px', color: '#E2E8F0', borderTop: '1px dashed #64748B', paddingTop: '6px' }}>
                  <strong>NOTAS:</strong> {notes}
                </div>
              )}

              {combinedSignature && (
                <div style={{ marginTop: '8px', display: 'flex', gap: '6px', flexWrap: 'wrap' }}>
                  {[clientSignature, advisorSignature].filter(Boolean).map((sig, i) => (
                    <div key={i} style={{ flex: 1, minWidth: '110px', textAlign: 'center', backgroundColor: '#FFF', padding: '5px', borderRadius: '6px', color: '#0F172A' }}>
                      <img src={sig.dataUrl} alt="Firma" style={{ height: '34px', width: 'auto', objectFit: 'contain' }} />
                      <div style={{ fontSize: '8.5px', fontWeight: 700 }}>{sig.signerName} · {sig.stampedAt?.slice(0, 10)}</div>
                    </div>
                  ))}
                </div>
              )}

              <div style={{ textAlign: 'center', marginTop: '12px', fontSize: '10px', color: '#94A3B8' }}>
                <div style={{ marginBottom: '4px' }}>{paymentLegend}</div>
                *** GRACIAS POR SU PAGO ***<br />
                www.arcontrolinteligente.com
              </div>
            </div>
          )}
        </div>

        {/* Editable Audited Notes (no-print) */}
        <div className="no-print" style={{ marginTop: '14px', padding: '10px 12px', borderRadius: '10px', backgroundColor: isTicket ? '#0F172A' : '#F8FAFC', border: '1px solid #475569' }}>
          <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '6px', gap: '8px', flexWrap: 'wrap' }}>
            <span style={{ fontSize: '11px', fontWeight: 700, color: isTicket ? '#00F5FF' : '#0284C7' }}>Observaciones / Notas del Recibo</span>
            <button type="button" onClick={handleSaveNotes} disabled={savingNote} className="ar-btn ar-btn-sm ar-btn-outline-purple" style={{ color: isTicket ? '#E9D5FF' : '#6D28D9' }}>
              {savingNote ? <ActionSpinner size={12} /> : <CheckCircleIcon size={12} />}
              Guardar Nota
            </button>
          </div>
          <div className="ar-input-mic-row" style={{ alignItems: 'flex-start' }}>
            <textarea
              rows={2}
              value={notes}
              onChange={e => setNotes(e.target.value)}
              placeholder="Notas aclaratorias o referencia..."
              style={{
                flex: 1, minWidth: 0, padding: '8px', borderRadius: '8px', fontSize: '12px',
                backgroundColor: isTicket ? '#1E293B' : '#FFFFFF',
                color: isTicket ? '#F8FAFC' : '#0F172A',
                border: '1px solid #64748B'
              }}
            />
            <VoiceMicButton
              onTranscript={(t) => setNotes(prev => (prev ? `${prev} ${t}` : t))}
            />
          </div>
        </div>

        {/* Output Actions */}
        <div className="ar-toolbar no-print" style={{ marginTop: '14px' }}>
          <button type="button" onClick={() => setSignTarget('CLIENT')} className="ar-btn ar-btn-sm ar-btn-outline-cyan" style={{ flex: '1 1 125px', color: isTicket ? '#67E8F9' : '#0369A1' }}>
            <PenToolIcon size={14} /> {clientSignature ? 'Re-firmar Cliente' : 'Firma Cliente'}
          </button>
          <button type="button" onClick={() => setSignTarget('ADVISOR')} className="ar-btn ar-btn-sm ar-btn-outline-purple" style={{ flex: '1 1 125px', color: isTicket ? '#E9D5FF' : '#6D28D9' }}>
            <PenToolIcon size={14} /> {advisorSignature ? 'Re-firmar Asesor' : 'Firma Asesor'}
          </button>
          <button type="button" onClick={() => window.print()} disabled={!validation.valid} className="ar-btn ar-btn-sm ar-btn-secondary" style={{ flex: '1 1 130px', color: isTicket ? '#F8FAFC' : '#0F172A', backgroundColor: isTicket ? '#334155' : '#E2E8F0' }}>
            <PrinterIcon size={14} /> Imprimir ({receiptFormat.toUpperCase()})
          </button>
          <button
            type="button"
            disabled={!validation.valid}
            onClick={() => {
              downloadBlobFile(buildPdf(), pdfFileName);
              onToast && onToast(`✅ PDF "${pdfFileName}" descargado.`, 'success');
            }}
            className="ar-btn ar-btn-sm ar-btn-primary"
            style={{ flex: '1 1 130px' }}
          >
            <DownloadIcon size={14} /> Descargar PDF
          </button>
          <button
            type="button"
            disabled={!validation.valid}
            onClick={() => shareOrDownloadPdf({
              blob: buildPdf(),
              fileName: pdfFileName,
              title: `Recibo ${receipt.folio}`,
              text: `Recibo oficial ${receipt.folio} — ${receipt.clientName}`,
              onToast
            })}
            className="ar-btn ar-btn-sm ar-btn-success"
            style={{ flex: '1 1 120px' }}
          >
            <ShareIcon size={14} /> Compartir
          </button>
          <button
            type="button"
            disabled={!validation.valid}
            onClick={() => {
              const waText = `*${brandName} — ${isCommission ? 'Recibo de Comisión' : 'Recibo Oficial'}*\nFolio: ${receipt.folio}\nTitular: ${receipt.clientName}\nLote: ${receipt.lotNumber}\nConcepto: ${receipt.concept}\nImporte: $${formatMXN(receipt.amount)} MXN\nSaldo Nuevo: $${formatMXN(receipt.balanceRemaining)} MXN`;
              window.open(`https://api.whatsapp.com/send?text=${encodeURIComponent(waText)}`, '_blank', 'noopener,noreferrer');
            }}
            className="ar-btn ar-btn-sm ar-btn-outline-green"
            style={{ flex: '1 1 110px', color: isTicket ? '#6EE7B7' : '#047857' }}
          >
            WhatsApp
          </button>
          <button
            type="button"
            disabled={!validation.valid}
            onClick={() => setShowEmailBox(v => !v)}
            className="ar-btn ar-btn-sm ar-btn-outline-purple"
            style={{ flex: '1 1 120px', color: isTicket ? '#E9D5FF' : '#6D28D9' }}
          >
            <MailIcon size={14} /> Enviar Correo
          </button>
        </div>

        {showEmailBox && (
          <form
            className="no-print"
            onSubmit={async (e) => {
              e.preventDefault();
              if (!emailTo.trim() || sendingEmail) return;
              setSendingEmail(true);
              try {
                const res = await ErpService.sendInstitutionalEmail({
                  to: emailTo.trim(),
                  subject: `${isCommission ? 'Recibo de Comisión' : 'Recibo de Pago'} ${receipt.folio} — ${brandName}`,
                  textBody: `Estimado(a) ${receipt.clientName},\n\nCompartimos su ${isCommission ? 'recibo de comisión' : 'comprobante oficial de pago'} con folio ${receipt.folio}.\nImporte: $${formatMXN(receipt.amount)} MXN\nConcepto: ${receipt.concept}\nSaldo restante: $${formatMXN(receipt.balanceRemaining)} MXN.`,
                  attachmentName: pdfFileName,
                  docType: isCommission ? 'RECIBO_COMISION' : 'RECIBO_PAGO',
                  folio: receipt.folio,
                  user
                });
                if (!res.success) {
                  onToast && onToast(res.error || 'Error enviando correo.', 'error');
                  return;
                }
                if (res.deliveryStatus === 'LISTO_CORREO_LOCAL' && res.mailtoUrl) {
                  window.open(res.mailtoUrl, '_blank');
                }
                setShowEmailBox(false);
                onToast && onToast(`✅ Recibo ${receipt.folio} despachado por correo a ${emailTo}.`, 'success');
              } finally {
                setSendingEmail(false);
              }
            }}
            style={{ marginTop: '10px', display: 'flex', gap: '8px', flexWrap: 'wrap', padding: '10px', borderRadius: '10px', backgroundColor: isTicket ? '#0F172A' : '#F8FAFC', border: '1px solid #7C3AED' }}
          >
            <input
              type="email"
              required
              placeholder="correo@cliente.com"
              value={emailTo}
              onChange={e => setEmailTo(e.target.value)}
              style={{ flex: '1 1 200px', padding: '7px 10px', borderRadius: '8px', border: '1px solid #64748B', fontSize: '12px', backgroundColor: isTicket ? '#1E293B' : '#FFF', color: isTicket ? '#FFF' : '#0F172A' }}
            />
            <button type="submit" disabled={sendingEmail} className="ar-btn ar-btn-sm ar-btn-purple">
              {sendingEmail ? <ActionSpinner size={12} /> : <MailIcon size={13} />}
              {sendingEmail ? 'Enviando...' : 'Despachar'}
            </button>
          </form>
        )}
      </div>

      <SignaturePadModal
        isOpen={Boolean(signTarget)}
        onClose={() => setSignTarget(null)}
        docType={`${isCommission ? 'RECIBO_COMISION' : 'RECIBO'}_${signTarget || 'CLIENT'}`}
        folio={`${receipt.folio}::${signTarget || 'CLIENT'}`}
        defaultSignerName={signTarget === 'ADVISOR' ? (user?.name || 'Asesor / Caja') : receipt.clientName}
        user={user}
        onToast={onToast}
        onConfirm={(stamp) => {
          if (signTarget === 'ADVISOR') setAdvisorSignature(stamp);
          else setClientSignature(stamp);
        }}
      />
    </div>
  );
};
