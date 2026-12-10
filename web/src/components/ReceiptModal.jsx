import React, { useState, useEffect } from 'react';
import { XIcon, PenToolIcon, PrinterIcon, DownloadIcon, ShareIcon, CheckCircleIcon } from './Icons';
import { ActionSpinner } from './UIPrimitives';
import { formatMXN } from '../lib/financialEngine';
import { ErpService } from '../lib/erpService';
import { buildReceiptPdf, downloadBlobFile, shareOrDownloadPdf } from '../lib/pdfGenerator';
import { SignaturePadModal } from './SignaturePadModal';

export const ReceiptModal = ({ isOpen, onClose, paymentData, companySettings, user, onToast }) => {
  const defaultFmt = companySettings?.receiptDefaultFormat === 'pos58'
    ? 'pos58'
    : companySettings?.receiptDefaultFormat === 'pos'
      ? 'pos80'
      : 'a4';
  const [receiptFormat, setReceiptFormat] = useState(defaultFmt);
  const [notes, setNotes] = useState('');
  const [signature, setSignature] = useState(null);
  const [showSignPad, setShowSignPad] = useState(false);
  const [savingNote, setSavingNote] = useState(false);

  const folioPrefix = companySettings?.folioPrefix || 'REC-';
  const receipt = paymentData || {
    folio: `${folioPrefix}${companySettings?.nextFolioNumber || 1024}`,
    date: new Date().toLocaleString('es-MX'),
    clientName: 'Lic. Fernando Garza',
    lotNumber: 'MZA-A Lote 07',
    projectName: 'Residencial Campestre Los Encinos',
    amount: 10356.16,
    moratoryPaid: 0,
    method: 'Transferencia Bancaria SPEI',
    reference: 'SPEI-889120',
    concept: 'Pago de Mensualidad 01/24',
    previousBalance: 195356.16,
    balanceRemaining: 185000.00,
    cashierName: 'Ana Sofía Caja'
  };

  useEffect(() => {
    if (isOpen) {
      setReceiptFormat(defaultFmt);
      const savedNote = ErpService.getDocumentNotes(receipt.folio);
      setNotes(savedNote?.notes || '');
      const savedSig = ErpService.getDigitalSignatureStamp(receipt.folio);
      setSignature(savedSig || null);
    }
  }, [isOpen, defaultFmt, receipt.folio]);

  if (!isOpen) return null;

  const isTicket = receiptFormat === 'pos80' || receiptFormat === 'pos58';
  const brandName = companySettings?.name || 'AR CONTROL INTELIGENTE';
  const brandRfc = companySettings?.rfc || 'ACI261019HDR';
  const brandAddress = companySettings?.fiscalAddress || 'Carretera Nacional Km 42, Monterrey, Nuevo León';
  const brandRegime = companySettings?.fiscalRegime || '601 - General de Ley Personas Morales';
  const brandSlogan = companySettings?.slogan || 'Control Inmobiliario Inteligente y Trazabilidad Financiera';
  const paymentLegend = companySettings?.paymentLegend || 'Este comprobante acredita el abono aplicado a su estado de cuenta inmobiliario.';
  const showLogo = companySettings?.showLogoOnReceipts !== false;
  const logoSrc = companySettings?.useOfficialLogo !== false
    ? '/assets/aistudio/app_logo_action_3fb2cecf.png'
    : (companySettings?.logoUrl || '/ar_control_lotes_logo.png');

  const handleSaveNotes = async () => {
    setSavingNote(true);
    try {
      await ErpService.saveDocumentNotes({ docType: 'RECIBO', folio: receipt.folio, notes, user });
      onToast && onToast(`✅ Nota auditada guardada en recibo ${receipt.folio}.`, 'success');
    } finally {
      setSavingNote(false);
    }
  };

  const buildPdf = () => buildReceiptPdf({
    receipt,
    format: receiptFormat,
    companySettings,
    notes,
    signature
  });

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

        {/* Format Switcher */}
        <div className="ar-toolbar no-print" style={{ justifyContent: 'center', marginBottom: '18px', paddingRight: '32px' }}>
          {[
            { id: 'a4', label: 'Carta / A4 (Oficial)' },
            { id: 'pos80', label: 'Ticket 80mm' },
            { id: 'pos58', label: 'Ticket 58mm' }
          ].map(f => (
            <button
              key={f.id}
              type="button"
              onClick={() => setReceiptFormat(f.id)}
              className={`ar-btn ar-btn-sm ${receiptFormat === f.id ? 'ar-btn-primary' : 'ar-btn-secondary'}`}
              style={receiptFormat === f.id ? { backgroundColor: '#0284C7', color: '#FFF' } : undefined}
            >
              {f.label}
            </button>
          ))}
        </div>

        {/* Printable Sheet */}
        <div className={receiptFormat === 'pos58' ? 'ar-print-58mm' : receiptFormat === 'pos80' ? 'ar-print-80mm' : 'ar-print-a4'}>
          {receiptFormat === 'a4' ? (
            <div style={{ padding: '20px', border: '1px solid #CBD5E1', borderRadius: '12px', backgroundColor: '#FFF', color: '#0F172A' }}>
              <div style={{ display: 'flex', flexWrap: 'wrap', justifyContent: 'space-between', alignItems: 'center', gap: '12px', borderBottom: '2px solid #0284C7', paddingBottom: '14px', marginBottom: '18px' }}>
                <div style={{ display: 'flex', alignItems: 'center', gap: '12px' }}>
                  {showLogo && (
                    <img
                      src={logoSrc}
                      alt={brandName}
                      style={{ height: '48px', width: 'auto', maxWidth: '110px', objectFit: 'contain' }}
                    />
                  )}
                  <div>
                    <h2 style={{ fontSize: '18px', fontWeight: 800, margin: 0 }}>{brandName}</h2>
                    <p style={{ fontSize: '10.5px', color: '#0284C7', fontWeight: 700, margin: '2px 0 0 0' }}>{brandSlogan}</p>
                    <p style={{ fontSize: '11px', color: '#475569', margin: '3px 0 0 0' }}>RFC: {brandRfc} • {brandRegime}</p>
                    <p style={{ fontSize: '10.5px', color: '#64748B', margin: '1px 0 0 0' }}>{brandAddress} • Cajero: {receipt.cashierName || 'Caja Central'}</p>
                  </div>
                </div>
                <div style={{ textAlign: 'right' }}>
                  <div style={{ fontSize: '15px', fontWeight: 800, color: '#0284C7' }}>RECIBO OFICIAL DE PAGO</div>
                  <div className="tabular-nums" style={{ fontSize: '14px', fontWeight: 800, marginTop: '3px' }}>Folio: {receipt.folio}</div>
                  <div className="tabular-nums" style={{ fontSize: '11px', color: '#475569' }}>{receipt.date}</div>
                </div>
              </div>

              <div style={{ marginBottom: '16px', backgroundColor: '#F8FAFC', padding: '14px', borderRadius: '8px', border: '1px solid #E2E8F0' }}>
                <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(220px, 1fr))', gap: '8px', fontSize: '12px' }}>
                  <div><strong>Cliente:</strong> {receipt.clientName}</div>
                  <div><strong>Proyecto:</strong> {receipt.projectName}</div>
                  <div><strong>Lote:</strong> {receipt.lotNumber}</div>
                  <div><strong>Método de Pago:</strong> {receipt.method}</div>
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
                    <span>Saldo Anterior:</span>
                    <span>${formatMXN(receipt.previousBalance ?? (receipt.balanceRemaining + receipt.amount))} MXN</span>
                  </div>
                  <div style={{ display: 'flex', justifyContent: 'space-between', fontWeight: 800, color: '#0284C7', marginBottom: '4px' }}>
                    <span>Monto Pagado:</span>
                    <span>-${formatMXN(receipt.amount)} MXN</span>
                  </div>
                  <div style={{ display: 'flex', justifyContent: 'space-between', fontWeight: 800, color: '#059669', borderTop: '1px solid #CBD5E1', paddingTop: '6px' }}>
                    <span>Saldo Nuevo:</span>
                    <span>${formatMXN(receipt.balanceRemaining)} MXN</span>
                  </div>
                </div>
              </div>

              {notes.trim() && (
                <div style={{ marginBottom: '14px', padding: '10px', borderRadius: '8px', backgroundColor: '#F8FAFC', border: '1px solid #E2E8F0', fontSize: '11px' }}>
                  <strong style={{ color: '#475569' }}>Observaciones:</strong> {notes}
                </div>
              )}

              {signature && (
                <div style={{ marginBottom: '14px', padding: '10px', borderRadius: '8px', border: '1px solid #0284C7', backgroundColor: '#F0F9FF', display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: '10px', flexWrap: 'wrap' }}>
                  <div style={{ fontSize: '10.5px' }}>
                    <div style={{ fontWeight: 800, color: '#0284C7' }}>FIRMA DIGITAL CERTIFICADA</div>
                    <div><strong>{signature.signerName}</strong> • {signature.stampedAt?.replace('T', ' ').slice(0, 19)}</div>
                    <div style={{ color: '#64748B' }}>{signature.deviceSummary}</div>
                  </div>
                  <img src={signature.dataUrl} alt="Firma" style={{ height: '48px', width: 'auto', objectFit: 'contain', backgroundColor: '#FFF', borderRadius: '4px', padding: '2px 6px' }} />
                </div>
              )}

              <div style={{ textAlign: 'center', fontSize: '10px', color: '#64748B', borderTop: '1px solid #E2E8F0', paddingTop: '10px', lineHeight: 1.5 }}>
                <div>{paymentLegend}</div>
                <div style={{ fontWeight: 700, marginTop: '2px' }}>Comprobante emitido por AR CONTROL LOTES — www.arcontrolinteligente.com</div>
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
                <div style={{ fontSize: '10px', color: '#94A3B8' }}>RFC: {brandRfc}</div>
                <div style={{ fontSize: '10px', color: '#94A3B8' }}>{receipt.projectName}</div>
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

              {signature && (
                <div style={{ marginTop: '8px', textAlign: 'center', backgroundColor: '#FFF', padding: '6px', borderRadius: '6px', color: '#0F172A' }}>
                  <img src={signature.dataUrl} alt="Firma" style={{ height: '38px', width: 'auto', objectFit: 'contain' }} />
                  <div style={{ fontSize: '9px', fontWeight: 700 }}>{signature.signerName} · {signature.stampedAt?.slice(0, 10)}</div>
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
            <button type="button" onClick={handleSaveNotes} disabled={savingNote} className="ar-btn ar-btn-sm ar-btn-outline-purple">
              {savingNote ? <ActionSpinner size={12} /> : <CheckCircleIcon size={12} />}
              Guardar Nota
            </button>
          </div>
          <textarea
            rows={2}
            value={notes}
            onChange={e => setNotes(e.target.value)}
            placeholder="Notas aclaratorias o referencia de caja..."
            style={{
              width: '100%', padding: '8px', borderRadius: '8px', fontSize: '12px',
              backgroundColor: isTicket ? '#1E293B' : '#FFFFFF',
              color: isTicket ? '#F8FAFC' : '#0F172A',
              border: '1px solid #64748B'
            }}
          />
        </div>

        {/* Output Actions */}
        <div className="ar-toolbar no-print" style={{ marginTop: '14px' }}>
          <button type="button" onClick={() => setShowSignPad(true)} className="ar-btn ar-btn-sm ar-btn-outline-cyan" style={{ flex: '1 1 130px' }}>
            <PenToolIcon size={14} /> {signature ? 'Re-firmar' : 'Firmar'}
          </button>
          <button type="button" onClick={() => window.print()} className="ar-btn ar-btn-sm ar-btn-secondary" style={{ flex: '1 1 130px' }}>
            <PrinterIcon size={14} /> Imprimir ({receiptFormat.toUpperCase()})
          </button>
          <button
            type="button"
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
            onClick={() => shareOrDownloadPdf({
              blob: buildPdf(),
              fileName: pdfFileName,
              title: `Recibo ${receipt.folio}`,
              text: `Recibo oficial ${receipt.folio} — ${receipt.clientName}`,
              onToast
            })}
            className="ar-btn ar-btn-sm ar-btn-success"
            style={{ flex: '1 1 130px' }}
          >
            <ShareIcon size={14} /> Compartir
          </button>
        </div>
      </div>

      <SignaturePadModal
        isOpen={showSignPad}
        onClose={() => setShowSignPad(false)}
        docType="RECIBO"
        folio={receipt.folio}
        defaultSignerName={receipt.clientName}
        user={user}
        onToast={onToast}
        onConfirm={(stamp) => setSignature(stamp)}
      />
    </div>
  );
};
