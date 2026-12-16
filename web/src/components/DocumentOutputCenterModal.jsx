import React, { useState, useEffect } from 'react';
import { XIcon, PrinterIcon, PenToolIcon, DownloadIcon, ShareIcon, CheckCircleIcon, MailIcon, ShieldLockIcon } from './Icons';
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
  saleId = null,
  allowTicketFormats = false,
  allowPaperFormats = false,
  defaultFormat = 'a4',
  renderPreview,
  buildPdfBlob,
  pdfFileName = 'AR_CONTROL_DOCUMENTO.pdf',
  user,
  onContractLocked,
  onToast
}) {
  const [format, setFormat] = useState(defaultFormat);
  const [notes, setNotes] = useState('');
  const [clientSignature, setClientSignature] = useState(null);
  const [advisorSignature, setAdvisorSignature] = useState(null);
  const [signTarget, setSignTarget] = useState(null); // 'CLIENT' | 'ADVISOR' | null
  const [contractLock, setContractLock] = useState(null);
  const [savingNotes, setSavingNotes] = useState(false);
  const [exportingPdf, setExportingPdf] = useState(false);
  const [showEmailForm, setShowEmailForm] = useState(false);
  const [recipientEmail, setRecipientEmail] = useState('');
  const [sendingEmail, setSendingEmail] = useState(false);

  const isLockableContract = docType === 'CONTRATO' && !String(folio || '').startsWith('CONV-');

  useEffect(() => {
    if (!isOpen) return;
    setFormat(defaultFormat);
    const savedNote = ErpService.getDocumentNotes(folio);
    setNotes(savedNote?.notes || '');
    const savedClientSig = ErpService.getDigitalSignatureStamp(`${folio}::CLIENT`) || ErpService.getDigitalSignatureStamp(folio);
    const savedAdvisorSig = ErpService.getDigitalSignatureStamp(`${folio}::ADVISOR`);
    setClientSignature(savedClientSig || null);
    setAdvisorSignature(savedAdvisorSig || null);
    setContractLock(isLockableContract ? ErpService.getSignedContractRecord(folio) : null);
  }, [isOpen, folio, defaultFormat, isLockableContract]);

  if (!isOpen) return null;

  const isLocked = Boolean(isLockableContract && contractLock?.locked);
  const verificationCode = contractLock?.verificationCode || clientSignature?.verificationCode || '';
  const combinedSignature = (clientSignature || advisorSignature)
    ? { clientSignature, advisorSignature, verificationCode }
    : null;

  const loadStaffProfileSignature = async () => {
    if (advisorSignature) return advisorSignature;
    if (!user?.signatureDataUrl) return null;
    const stamp = await ErpService.saveDigitalSignatureStamp({
      docType: `${docType}_ADVISOR`,
      folio: `${folio}::ADVISOR`,
      signerName: user.name || 'Asesor Inmobiliario',
      pointerType: 'Firma Registrada del Colaborador',
      dataUrl: user.signatureDataUrl,
      pdfImageDataUrl: user.signaturePdfUrl || user.signatureDataUrl,
      strokesCount: 1,
      user
    });
    setAdvisorSignature(stamp);
    return stamp;
  };

  const handleStartScreenContractSigning = async () => {
    if (isLocked) {
      onToast && onToast(`Contrato ${folio} ya sellado (${contractLock.verificationCode}). Solo admite Convenio Modificatorio en Cobranza.`, 'info');
      return;
    }
    const loadedAdvisor = await loadStaffProfileSignature();
    if (!loadedAdvisor) {
      onToast && onToast('Firma autógrafa de cliente lista. También puedes capturar o registrar la firma del vendedor.', 'info');
    } else {
      onToast && onToast(`Firma registrada de "${user?.name}" cargada automáticamente. Captura ahora la firma del cliente.`, 'info');
    }
    setSignTarget('CLIENT');
  };

  const handleSaveNotes = async () => {
    if (isLocked) return;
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
          text: `${title} (${folio}) — AR CONTROL LOTES`,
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
        textBody: `Estimado cliente/equipo,\n\nSe adjunta el documento oficial "${title}" con folio ${folio}.${verificationCode ? `\nFolio de verificación: ${verificationCode}` : ''}${notes ? `\nObservaciones: ${notes}` : ''}\n\nAtentamente,\nAR CONTROL LOTES`,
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
              {combinedSignature ? 'DOCUMENTO CON FIRMA AUTÓGRAFA' : 'VISTA PREVIA LIMPIA (SIN FIRMAS)'} • {folio}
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

        {isLocked && (
          <div className="no-print" style={{ padding: '10px 14px', borderRadius: '10px', backgroundColor: 'rgba(0, 255, 127, 0.1)', border: '1px solid var(--accent-green)', color: 'var(--accent-green)', fontSize: '12px', display: 'flex', alignItems: 'center', gap: '8px', flexWrap: 'wrap' }}>
            <ShieldLockIcon size={16} color="var(--accent-green)" />
            <span>
              <strong>Contrato Firmado y Sellado</strong> · Folio de Verificación: <code>{contractLock.verificationCode}</code> · Protegido contra alteraciones posteriores (solo admite Convenio Modificatorio por reestructura).
            </span>
          </div>
        )}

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
              marginTop: '16px',
              display: 'grid',
              gridTemplateColumns: clientSignature && advisorSignature ? 'repeat(auto-fit, minmax(230px, 1fr))' : '1fr',
              gap: '12px'
            }}>
              {[
                { label: 'FIRMA DEL CLIENTE / TITULAR', sig: clientSignature },
                { label: 'FIRMA DEL ASESOR / INMOBILIARIA', sig: advisorSignature }
              ].filter(x => x.sig).map((entry) => (
                <div key={entry.label} style={{
                  padding: '12px',
                  borderRadius: '10px',
                  border: '1px solid #0284C7',
                  backgroundColor: '#F0F9FF',
                  display: 'flex',
                  flexDirection: 'column',
                  alignItems: 'center',
                  textAlign: 'center',
                  gap: '6px'
                }}>
                  <div style={{ fontWeight: 800, color: '#0284C7', fontSize: '9.5px' }}>{entry.label}</div>
                  <img
                    src={entry.sig.dataUrl}
                    alt={`Firma de ${entry.sig.signerName}`}
                    style={{ height: '56px', width: 'auto', maxWidth: '190px', objectFit: 'contain', backgroundColor: '#FFF', borderRadius: '6px', padding: '3px 8px', border: '1px solid #CBD5E1' }}
                  />
                  <div style={{ width: '82%', borderTop: '1px solid #475569', paddingTop: '4px', fontSize: '10.5px', lineHeight: 1.35 }}>
                    <div><strong>{entry.sig.signerName}</strong></div>
                    <div style={{ color: '#475569', fontSize: '9.5px' }}>
                      {entry.sig.stampedAt?.replace('T', ' ').slice(0, 19)}
                      {verificationCode ? ` · Verificación: ${verificationCode}` : ''}
                    </div>
                  </div>
                </div>
              ))}
            </div>
          )}
        </div>

        {/* Editable Audited Notes */}
        <div className="no-print" style={{ backgroundColor: 'var(--bg-surface)', padding: '12px', borderRadius: '12px', border: '1px solid var(--border-subtle)' }}>
          <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: '8px', marginBottom: '6px', flexWrap: 'wrap' }}>
            <label style={{ fontSize: '11px', fontWeight: 800, color: 'var(--accent-purple)' }}>
              Notas / Observaciones {isLocked ? '(Bloqueadas por firma sellada)' : 'antes de imprimir o compartir'}
            </label>
            <button type="button" onClick={handleSaveNotes} disabled={savingNotes || isLocked} className="ar-btn ar-btn-sm ar-btn-outline-purple">
              {savingNotes ? <ActionSpinner size={12} /> : <CheckCircleIcon size={13} />}
              {savingNotes ? 'Guardando...' : 'Guardar Nota Auditada'}
            </button>
          </div>
          <div className="ar-input-mic-row" style={{ alignItems: 'flex-start' }}>
            <textarea
              rows={2}
              readOnly={isLocked}
              className="ar-input"
              style={{ flex: 1, minWidth: 0, resize: 'vertical' }}
              placeholder="Agrega acuerdos, aclaraciones de pago, entrega o condiciones especiales..."
              value={notes}
              onChange={e => setNotes(e.target.value)}
            />
            {!isLocked && (
              <VoiceMicButton
                onTranscript={(t) => setNotes(prev => (prev ? `${prev} ${t}` : t))}
              />
            )}
          </div>
        </div>

        {/* Action Toolbar */}
        <div className="ar-toolbar no-print" style={{ justifyContent: 'space-between' }}>
          <div className="ar-toolbar" style={{ gap: '8px' }}>
            {!isLocked && (
              <button type="button" onClick={handleStartScreenContractSigning} className="ar-btn ar-btn-sm ar-btn-primary">
                <PenToolIcon size={14} />
                {isLockableContract ? 'Firmar Contrato en Pantalla' : (clientSignature ? 'Re-firmar Cliente' : 'Firmar en Pantalla')}
              </button>
            )}
            {!isLocked && (
              <button
                type="button"
                onClick={async () => {
                  if (user?.signatureDataUrl && !advisorSignature) {
                    await loadStaffProfileSignature();
                    onToast && onToast(`✅ Firma habitual de ${user.name} aplicada.`, 'success');
                  } else {
                    setSignTarget('ADVISOR');
                  }
                }}
                className="ar-btn ar-btn-sm ar-btn-outline-purple"
              >
                <PenToolIcon size={14} />
                {advisorSignature ? 'Cambiar Firma Vendedor' : (user?.signatureDataUrl ? 'Cargar Mi Firma' : 'Firma Vendedor')}
              </button>
            )}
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
                const msg = `*${title}* (${folio})${verificationCode ? `\nVerificación: ${verificationCode}` : ''}\nFormato: ${format === 'oficio' ? 'Oficio' : format === 'pos80' ? '80mm' : format === 'pos58' ? '58mm' : 'Carta'}${notes ? `\nObservaciones: ${notes}` : ''}\nEmitido desde AR CONTROL LOTES`;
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
        onConfirm={async (stamp) => {
          if (signTarget === 'ADVISOR') {
            setAdvisorSignature(stamp);
          } else {
            setClientSignature(stamp);
            if (isLockableContract) {
              const lockRes = await ErpService.lockSignedContract({
                folio,
                saleId,
                docType,
                clientSignature: stamp,
                advisorSignature,
                user
              });
              if (lockRes?.success && lockRes.lockRecord) {
                setContractLock(lockRes.lockRecord);
                onContractLocked && onContractLocked(lockRes.lockRecord);
                onToast && onToast(`🔒 Contrato ${folio} sellado y protegido (${lockRes.lockRecord.verificationCode}). Ya puedes descargar o compartir el PDF.`, 'success');
              }
            }
          }
        }}
      />
    </div>
  );
}
