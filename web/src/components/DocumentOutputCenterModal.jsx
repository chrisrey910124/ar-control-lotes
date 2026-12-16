import React, { useState, useEffect } from 'react';
import { XIcon, PrinterIcon, PenToolIcon, DownloadIcon, ShareIcon, CheckCircleIcon, MailIcon } from './Icons';
import { ActionSpinner } from './UIPrimitives';
import { ErpService } from '../lib/erpService';
import { SignaturePadModal } from './SignaturePadModal';
import { VoiceMicButton } from './VoiceMicButton';
import { shareOrDownloadPdf, downloadBlobFile } from '../lib/pdfGenerator';

export function DocumentOutputCenterModal({
  isOpen,
  onClose,
  title = 'Vista Previa y Salida Documental',
  docType = 'DOCUMENTO',
  folio = 'DOC-001',
  defaultClientName = '',
  allowTicketFormats = false,
  allowPaperFormats = false,
  defaultFormat = 'a4',
  renderPreview,
  buildPdfBlob,
  pdfFileName = 'AR_CONTROL_DOCUMENTO.pdf',
  user,
  onToast
}) {
  const [format, setFormat] = useState(defaultFormat);
  const [notes, setNotes] = useState('');
  const [clientSignature, setClientSignature] = useState(null);
  const [advisorSignature, setAdvisorSignature] = useState(null);
  const [signTarget, setSignTarget] = useState(null); // 'CLIENT' | 'ADVISOR' | null
  const [savingNotes, setSavingNotes] = useState(false);
  const [exportingPdf, setExportingPdf] = useState(false);
  const [showEmailForm, setShowEmailForm] = useState(false);
  const [recipientEmail, setRecipientEmail] = useState('');
  const [sendingEmail, setSendingEmail] = useState(false);

  useEffect(() => {
    if (!isOpen) return;
    setFormat(defaultFormat);
    const savedNote = ErpService.getDocumentNotes(folio);
    setNotes(savedNote?.notes || '');
    const savedClientSig = ErpService.getDigitalSignatureStamp(`${folio}::CLIENT`) || ErpService.getDigitalSignatureStamp(folio);
    const savedAdvisorSig = ErpService.getDigitalSignatureStamp(`${folio}::ADVISOR`);
    setClientSignature(savedClientSig || null);
    setAdvisorSignature(savedAdvisorSig || null);
  }, [isOpen, folio, defaultFormat]);

  if (!isOpen) return null;

  const combinedSignature = (clientSignature || advisorSignature)
    ? { clientSignature, advisorSignature }
    : null;

  const handleSaveNotes = async () => {
    setSavingNotes(true);
    try {
      await ErpService.saveDocumentNotes({ docType, folio, notes, user });
      onToast && onToast(`✅ Observaciones guardadas y auditadas en ${folio}.`, 'success');
    } finally {
      setSavingNotes(false);
    }
  };

  const handlePdfAction = async (mode) => {
    if (!buildPdfBlob || exportingPdf) return;
    setExportingPdf(true);
    try {
      const blob = buildPdfBlob({ format, notes, signature: combinedSignature });
      if (mode === 'share') {
        await shareOrDownloadPdf({
          blob,
          fileName: pdfFileName,
          title,
          text: `${title} (${folio}) — AR CONTROL INTELIGENTE`,
          onToast
        });
      } else {
        downloadBlobFile(blob, pdfFileName);
        onToast && onToast(`✅ PDF "${pdfFileName}" descargado.`, 'success');
      }
    } finally {
      setExportingPdf(false);
    }
  };

  const handleSendEmail = async (e) => {
    e.preventDefault();
    if (!recipientEmail.trim() || sendingEmail) return;
    setSendingEmail(true);
    try {
      const res = await ErpService.sendInstitutionalEmail({
        to: recipientEmail.trim(),
        subject: `${title} (${folio}) — AR CONTROL LOTES`,
        textBody: `Estimado cliente/equipo,\n\nSe adjunta el documento oficial "${title}" con folio ${folio}.\n${notes ? `\nObservaciones: ${notes}` : ''}\n\nAtentamente,\nAR CONTROL LOTES`,
        attachmentName: pdfFileName,
        docType,
        folio,
        user
      });
      if (!res.success) {
        onToast && onToast(res.error || 'No se pudo enviar el correo.', 'error');
        return;
      }
      if (res.deliveryStatus === 'LISTO_CORREO_LOCAL' && res.mailtoUrl) {
        window.open(res.mailtoUrl, '_blank');
      }
      setShowEmailForm(false);
      onToast && onToast(
        res.deliveryStatus === 'ENVIADO_SMTP'
          ? `✅ Documento enviado por correo institucional a ${recipientEmail}.`
          : `✅ Correo registrado en bitácora para ${recipientEmail}.`,
        'success'
      );
    } finally {
      setSendingEmail(false);
    }
  };

  const maxPreviewWidth = format === 'pos58' ? '300px' : (format === 'pos80' || format === 'pos') ? '390px' : '820px';
  const pageSizeCss = format === 'pos58'
    ? '58mm auto'
    : (format === 'pos80' || format === 'pos')
      ? '80mm auto'
      : format === 'oficio'
        ? '8.5in 14in'
        : 'letter';

  return (
    <div className="ar-modal-backdrop" onClick={onClose}>
      <style>{`@media print { @page { size: ${pageSizeCss}; margin: ${format === 'pos58' || format === 'pos80' || format === 'pos' ? '3mm' : '12mm'}; } }`}</style>
      <div
        className="ar-card ar-modal-panel"
        onClick={e => e.stopPropagation()}
        style={{
          maxWidth: '920px',
          padding: '22px',
          border: '1px solid var(--accent-cyan)',
          display: 'flex',
          flexDirection: 'column',
          gap: '14px'
        }}
      >
        {/* Top Bar */}
        <div className="no-print" style={{ display: 'flex', flexWrap: 'wrap', justifyContent: 'space-between', alignItems: 'center', gap: '10px' }}>
          <div>
            <span style={{ fontSize: '11px', fontWeight: 800, color: 'var(--accent-cyan)' }}>
              CENTRO DE IMPRESIÓN, FIRMA AUTÓGRAFA Y SALIDA • {folio}
            </span>
            <h3 style={{ margin: '2px 0 0 0', fontSize: '18px', fontWeight: 800 }}>{title}</h3>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Cerrar centro de documentos"
            className="ar-btn ar-btn-sm ar-btn-secondary"
            style={{ width: '36px', padding: 0 }}
          >
            <XIcon size={18} />
          </button>
        </div>

        {/* Format Selector */}
        {(allowTicketFormats || allowPaperFormats) && (
          <div className="ar-toolbar no-print">
            {(allowTicketFormats
              ? [
                  { id: 'a4', label: 'Carta / A4 (Oficial)' },
                  { id: 'oficio', label: 'Oficio (Legal MX)' },
                  { id: 'pos80', label: 'Ticket Térmico 80mm' },
                  { id: 'pos58', label: 'Ticket Térmico 58mm' }
                ]
              : [
                  { id: 'a4', label: 'Tamaño Carta (216 × 279 mm)' },
                  { id: 'oficio', label: 'Tamaño Oficio (216 × 356 mm)' }
                ]
            ).map(fmt => (
              <button
                key={fmt.id}
                type="button"
                onClick={() => setFormat(fmt.id)}
                className={`ar-btn ar-btn-sm ${format === fmt.id ? 'ar-btn-primary' : 'ar-btn-secondary'}`}
              >
                {fmt.label}
              </button>
            ))}
          </div>
        )}

        {/* Integrated Preview Paper */}
        <div
          className={`ar-print-sheet ${format === 'pos58' ? 'ar-print-58mm' : (format === 'pos80' || format === 'pos') ? 'ar-print-80mm' : format === 'oficio' ? 'ar-print-oficio' : 'ar-print-a4'}`}
          style={{
            margin: '0 auto',
            width: '100%',
            maxWidth: maxPreviewWidth,
            backgroundColor: '#FFFFFF',
            color: '#0F172A',
            borderRadius: '12px',
            border: '1px solid #CBD5E1',
            padding: format === 'a4' || format === 'oficio' ? '22px' : '14px',
            boxShadow: '0 8px 24px rgba(0,0,0,0.2)'
          }}
        >
          {renderPreview && renderPreview({ format, notes, signature: combinedSignature })}

          {notes.trim() && (
            <div style={{ marginTop: '14px', padding: '10px 12px', borderRadius: '8px', backgroundColor: '#F8FAFC', border: '1px solid #E2E8F0', fontSize: '11.5px' }}>
              <div style={{ fontWeight: 800, color: '#475569', fontSize: '10px', textTransform: 'uppercase', marginBottom: '3px' }}>
                Observaciones / Notas del Expediente
              </div>
              <div style={{ whiteSpace: 'pre-wrap' }}>{notes}</div>
            </div>
          )}

          {combinedSignature && (
            <div style={{
              marginTop: '14px',
              display: 'grid',
              gridTemplateColumns: clientSignature && advisorSignature ? 'repeat(auto-fit, minmax(220px, 1fr))' : '1fr',
              gap: '10px'
            }}>
              {[
                { label: 'FIRMA DEL CLIENTE / TITULAR', sig: clientSignature },
                { label: 'FIRMA DEL ASESOR / INMOBILIARIA', sig: advisorSignature }
              ].filter(x => x.sig).map((entry) => (
                <div key={entry.label} style={{
                  padding: '10px 12px',
                  borderRadius: '10px',
                  border: '1px solid #0284C7',
                  backgroundColor: '#F0F9FF',
                  display: 'flex',
                  flexWrap: 'wrap',
                  justifyContent: 'space-between',
                  alignItems: 'center',
                  gap: '10px'
                }}>
                  <div style={{ fontSize: '10.5px', lineHeight: 1.4 }}>
                    <div style={{ fontWeight: 800, color: '#0284C7', fontSize: '9.5px' }}>{entry.label}</div>
                    <div><strong>{entry.sig.signerName}</strong></div>
                    <div style={{ color: '#475569' }}>{entry.sig.stampedAt?.replace('T', ' ').slice(0, 19)}</div>
                    <div style={{ color: '#64748B', fontSize: '9.5px' }}>{entry.sig.pointerType} · {entry.sig.deviceSummary}</div>
                  </div>
                  <img
                    src={entry.sig.dataUrl}
                    alt={`Firma de ${entry.sig.signerName}`}
                    style={{ height: '50px', width: 'auto', maxWidth: '170px', objectFit: 'contain', backgroundColor: '#FFF', borderRadius: '6px', padding: '2px 6px', border: '1px solid #CBD5E1' }}
                  />
                </div>
              ))}
            </div>
          )}
        </div>

        {/* Editable Audited Notes */}
        <div className="no-print" style={{ backgroundColor: 'var(--bg-surface)', padding: '12px', borderRadius: '12px', border: '1px solid var(--border-subtle)' }}>
          <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: '8px', marginBottom: '6px', flexWrap: 'wrap' }}>
            <label style={{ fontSize: '11px', fontWeight: 800, color: 'var(--accent-purple)' }}>
              Notas / Observaciones antes de imprimir o compartir (se guardan en expediente y auditoría)
            </label>
            <button type="button" onClick={handleSaveNotes} disabled={savingNotes} className="ar-btn ar-btn-sm ar-btn-outline-purple">
              {savingNotes ? <ActionSpinner size={12} /> : <CheckCircleIcon size={13} />}
              {savingNotes ? 'Guardando...' : 'Guardar Nota Auditada'}
            </button>
          </div>
          <div className="ar-input-mic-row" style={{ alignItems: 'flex-start' }}>
            <textarea
              rows={2}
              className="ar-input"
              style={{ flex: 1, minWidth: 0, resize: 'vertical' }}
              placeholder="Agrega acuerdos, aclaraciones de pago, entrega o condiciones especiales..."
              value={notes}
              onChange={e => setNotes(e.target.value)}
            />
            <VoiceMicButton
              onTranscript={(t) => setNotes(prev => (prev ? `${prev} ${t}` : t))}
            />
          </div>
        </div>

        {/* Action Toolbar */}
        <div className="ar-toolbar no-print" style={{ justifyContent: 'space-between' }}>
          <div className="ar-toolbar" style={{ gap: '8px' }}>
            <button type="button" onClick={() => setSignTarget('CLIENT')} className="ar-btn ar-btn-sm ar-btn-outline-cyan">
              <PenToolIcon size={14} />
              {clientSignature ? 'Re-firmar Cliente' : 'Firma Cliente'}
            </button>
            <button type="button" onClick={() => setSignTarget('ADVISOR')} className="ar-btn ar-btn-sm ar-btn-outline-purple">
              <PenToolIcon size={14} />
              {advisorSignature ? 'Re-firmar Asesor' : 'Firma Asesor'}
            </button>
          </div>

          <div className="ar-toolbar">
            <button type="button" onClick={() => window.print()} className="ar-btn ar-btn-secondary">
              <PrinterIcon size={15} /> Imprimir ({format === 'pos58' ? '58mm' : format === 'pos80' || format === 'pos' ? '80mm' : format === 'oficio' ? 'Oficio' : 'Carta'})
            </button>
            {buildPdfBlob && (
              <>
                <button type="button" disabled={exportingPdf} onClick={() => handlePdfAction('download')} className="ar-btn ar-btn-primary">
                  {exportingPdf ? <ActionSpinner size={14} /> : <DownloadIcon size={15} />}
                  Descargar PDF
                </button>
                <button type="button" disabled={exportingPdf} onClick={() => handlePdfAction('share')} className="ar-btn ar-btn-success">
                  <ShareIcon size={15} /> Compartir PDF
                </button>
              </>
            )}
            <button
              type="button"
              onClick={() => {
                const msg = `*${title}* (${folio})\nFormato: ${format === 'oficio' ? 'Oficio' : format === 'pos80' ? '80mm' : format === 'pos58' ? '58mm' : 'Carta'}${notes ? `\nObservaciones: ${notes}` : ''}\nEmitido desde AR CONTROL LOTES`;
                window.open(`https://api.whatsapp.com/send?text=${encodeURIComponent(msg)}`, '_blank', 'noopener,noreferrer');
              }}
              className="ar-btn ar-btn-outline-green"
            >
              WhatsApp
            </button>
            <button type="button" onClick={() => setShowEmailForm(v => !v)} className="ar-btn ar-btn-outline-purple">
              <MailIcon size={15} /> Enviar por Correo
            </button>
          </div>
        </div>

        {showEmailForm && (
          <form onSubmit={handleSendEmail} className="no-print" style={{ display: 'flex', gap: '8px', flexWrap: 'wrap', padding: '10px 12px', borderRadius: '10px', backgroundColor: 'var(--bg-surface)', border: '1px solid var(--accent-purple)' }}>
            <input
              type="email"
              required
              className="ar-input"
              placeholder="Correo destinatario (cliente o equipo)"
              value={recipientEmail}
              onChange={e => setRecipientEmail(e.target.value)}
              style={{ flex: '1 1 220px' }}
            />
            <button type="submit" disabled={sendingEmail} className="ar-btn ar-btn-sm ar-btn-purple">
              {sendingEmail ? <ActionSpinner size={12} /> : <MailIcon size={14} />}
              {sendingEmail ? 'Enviando...' : 'Despachar Correo'}
            </button>
          </form>
        )}
      </div>

      <SignaturePadModal
        isOpen={Boolean(signTarget)}
        onClose={() => setSignTarget(null)}
        docType={`${docType}_${signTarget || 'CLIENT'}`}
        folio={`${folio}::${signTarget || 'CLIENT'}`}
        defaultSignerName={signTarget === 'ADVISOR' ? (user?.name || 'Asesor Inmobiliario') : (defaultClientName || 'Cliente Titular')}
        user={user}
        onToast={onToast}
        onConfirm={(stamp) => {
          if (signTarget === 'ADVISOR') setAdvisorSignature(stamp);
          else setClientSignature(stamp);
        }}
      />
    </div>
  );
}
