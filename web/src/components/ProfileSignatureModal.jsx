import React, { useState } from 'react';
import { XIcon, CameraIcon, PaperclipIcon, PenToolIcon, CheckCircleIcon } from './Icons';
import { SignaturePadModal } from './SignaturePadModal';
import { CameraCaptureModal } from './CameraCaptureModal';
import { DataService } from '../lib/supabaseClient';
import { ErpService } from '../lib/erpService';
import { ActionSpinner } from './UIPrimitives';

export function ProfileSignatureModal({
  isOpen,
  onClose,
  user,
  onUserUpdated,
  onToast
}) {
  const [fullName, setFullName] = useState(user?.name || '');
  const [avatarUrl, setAvatarUrl] = useState(user?.avatarUrl || '');
  const [signatureDataUrl, setSignatureDataUrl] = useState(user?.signatureDataUrl || '');
  const [signaturePdfUrl, setSignaturePdfUrl] = useState(user?.signaturePdfUrl || user?.signatureDataUrl || '');
  const [showSigPad, setShowSigPad] = useState(false);
  const [showCamera, setShowCamera] = useState(false);
  const [saving, setSaving] = useState(false);

  if (!isOpen || !user) return null;

  const handleImageFile = (e, target) => {
    const file = e.target.files?.[0];
    if (!file) return;
    if (file.size > 1500000) {
      onToast && onToast('El archivo excede 1.5 MB. Usa una imagen más ligera.', 'error');
      return;
    }
    const reader = new FileReader();
    reader.onload = () => {
      if (typeof reader.result !== 'string') return;
      if (target === 'avatar') {
        setAvatarUrl(reader.result);
      } else {
        // Convert uploaded signature to JPEG on white canvas for direct PDF XObject embedding
        const img = new Image();
        img.onload = () => {
          const w = 640;
          const h = 260;
          const jpgCanvas = document.createElement('canvas');
          jpgCanvas.width = w;
          jpgCanvas.height = h;
          const jctx = jpgCanvas.getContext('2d');
          jctx.fillStyle = '#FFFFFF';
          jctx.fillRect(0, 0, w, h);
          const ratio = Math.min((w - 24) / Math.max(1, img.width), (h - 24) / Math.max(1, img.height));
          const dw = img.width * ratio;
          const dh = img.height * ratio;
          jctx.drawImage(img, (w - dw) / 2, (h - dh) / 2, dw, dh);
          setSignatureDataUrl(reader.result);
          setSignaturePdfUrl(jpgCanvas.toDataURL('image/jpeg', 0.92));
        };
        img.src = reader.result;
      }
    };
    reader.readAsDataURL(file);
  };

  const handleSaveProfile = async (e) => {
    e.preventDefault();
    if (saving) return;
    setSaving(true);
    try {
      const res = await DataService.updateOwnProfileSignatureAndAvatar({
        userId: user.id,
        email: user.email,
        fullName: fullName.trim() || user.name,
        avatarUrl,
        signatureDataUrl,
        signaturePdfUrl
      });
      if (res?.success && res.user) {
        const merged = { ...user, ...res.user };
        onUserUpdated && onUserUpdated(merged);
        await ErpService.logAuditAction({
          user: merged,
          action: 'ACTUALIZAR_PERFIL_FIRMA',
          module: 'Perfil y Firma Autógrafa',
          details: `Actualización de foto/firma habitual del usuario ${merged.email}.`
        });
        onToast && onToast('✅ Perfil y firma habitual guardados (nube + respaldo local).', 'success');
        onClose && onClose();
      } else {
        onToast && onToast('No se pudo actualizar el perfil.', 'error');
      }
    } finally {
      setSaving(false);
    }
  };

  return (
    <div className="ar-modal-backdrop" style={{ zIndex: 10050 }} onClick={onClose}>
      <div
        className="ar-card ar-modal-panel"
        onClick={e => e.stopPropagation()}
        style={{ maxWidth: '580px', padding: '22px', border: '1px solid var(--accent-cyan)', display: 'flex', flexDirection: 'column', gap: '14px' }}
      >
        <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
          <div>
            <span style={{ fontSize: '11px', fontWeight: 800, color: 'var(--accent-cyan)' }}>
              PERFIL DE COLABORADOR • {user.role}
            </span>
            <h3 style={{ margin: '2px 0 0 0', fontSize: '18px', fontWeight: 800 }}>
              Foto de Perfil y Firma Autógrafa Registrada
            </h3>
          </div>
          <button type="button" onClick={onClose} aria-label="Cerrar perfil" className="ar-btn ar-btn-sm ar-btn-secondary" style={{ width: '36px', padding: 0 }}>
            <XIcon size={17} />
          </button>
        </div>

        <form onSubmit={handleSaveProfile} style={{ display: 'flex', flexDirection: 'column', gap: '14px' }}>
          <div style={{ display: 'flex', flexWrap: 'wrap', alignItems: 'center', gap: '14px', padding: '12px', borderRadius: '12px', backgroundColor: 'var(--bg-input)', border: '1px solid var(--border-subtle)' }}>
            <div style={{ width: '60px', height: '60px', borderRadius: '50%', overflow: 'hidden', backgroundColor: 'var(--accent-purple)', color: '#FFF', display: 'flex', alignItems: 'center', justifyContent: 'center', fontWeight: 800, fontSize: '18px', flexShrink: 0 }}>
              {avatarUrl ? (
                <img src={avatarUrl} alt={user.name} style={{ width: '100%', height: '100%', objectFit: 'cover' }} />
              ) : (
                user.avatar || 'AR'
              )}
            </div>
            <div style={{ flex: 1, minWidth: '180px' }}>
              <div style={{ fontSize: '12px', fontWeight: 700, marginBottom: '6px' }}>{user.email}</div>
              <div className="ar-toolbar" style={{ gap: '6px' }}>
                <label className="ar-btn ar-btn-sm ar-btn-outline-purple" style={{ cursor: 'pointer' }}>
                  <PaperclipIcon size={13} /> Subir Foto
                  <input type="file" accept="image/*" onChange={e => handleImageFile(e, 'avatar')} style={{ display: 'none' }} />
                </label>
                <button type="button" onClick={() => setShowCamera(true)} className="ar-btn ar-btn-sm ar-btn-outline-cyan">
                  <CameraIcon size={13} /> Cámara
                </button>
                {avatarUrl && (
                  <button type="button" onClick={() => setAvatarUrl('')} className="ar-btn ar-btn-sm ar-btn-secondary">
                    Quitar
                  </button>
                )}
              </div>
            </div>
          </div>

          <div>
            <label style={{ fontSize: '11px', color: 'var(--text-muted)', display: 'block', marginBottom: '4px' }}>Nombre Visible en Contratos y Recibos</label>
            <input className="ar-input" style={{ width: '100%' }} value={fullName} onChange={e => setFullName(e.target.value)} />
          </div>

          <div style={{ padding: '14px', borderRadius: '12px', backgroundColor: 'var(--bg-surface)', border: '1px solid var(--border-subtle)', display: 'flex', flexDirection: 'column', gap: '10px' }}>
            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', flexWrap: 'wrap', gap: '8px' }}>
              <div>
                <div style={{ fontSize: '12.5px', fontWeight: 800, color: 'var(--accent-cyan)' }}>Firma Autógrafa Habitual (Auto-cargada en Contratos)</div>
                <div style={{ fontSize: '11px', color: 'var(--text-muted)' }}>
                  Compatible con Apple Pencil, Samsung S Pen, dedo o imagen limpia con fondo transparente/blanco.
                </div>
              </div>
            </div>

            {signatureDataUrl ? (
              <div style={{ backgroundColor: '#FFFFFF', borderRadius: '10px', padding: '10px', border: '1px solid #CBD5E1', display: 'flex', flexDirection: 'column', alignItems: 'center', gap: '6px' }}>
                <img src={signatureDataUrl} alt="Firma registrada" style={{ height: '76px', width: 'auto', maxWidth: '100%', objectFit: 'contain' }} />
                <span style={{ fontSize: '10px', color: '#475569' }}>Firma registrada lista para estampar en PDF Carta / Oficio</span>
              </div>
            ) : (
              <div style={{ padding: '16px', textAlign: 'center', borderRadius: '10px', border: '1px dashed var(--border-subtle)', fontSize: '12px', color: 'var(--text-muted)' }}>
                Aún no has registrado tu firma habitual.
              </div>
            )}

            <div className="ar-toolbar" style={{ gap: '8px' }}>
              <button type="button" onClick={() => setShowSigPad(true)} className="ar-btn ar-btn-sm ar-btn-primary">
                <PenToolIcon size={14} /> {signatureDataUrl ? 'Dibujar Nueva Firma' : 'Dibujar Firma en Pantalla'}
              </button>
              <label className="ar-btn ar-btn-sm ar-btn-outline-purple" style={{ cursor: 'pointer' }}>
                <PaperclipIcon size={14} /> Subir Imagen de Firma
                <input type="file" accept="image/*" onChange={e => handleImageFile(e, 'signature')} style={{ display: 'none' }} />
              </label>
              {signatureDataUrl && (
                <button type="button" onClick={() => { setSignatureDataUrl(''); setSignaturePdfUrl(''); }} className="ar-btn ar-btn-sm ar-btn-danger">
                  Borrar Firma
                </button>
              )}
            </div>
          </div>

          <div className="ar-toolbar" style={{ justifyContent: 'flex-end' }}>
            <button type="button" onClick={onClose} className="ar-btn ar-btn-secondary">Cancelar</button>
            <button type="submit" disabled={saving} className="ar-btn ar-btn-success">
              {saving ? <ActionSpinner /> : <CheckCircleIcon size={16} />}
              {saving ? 'Guardando...' : 'Guardar Perfil y Firma'}
            </button>
          </div>
        </form>
      </div>

      <SignaturePadModal
        isOpen={showSigPad}
        onClose={() => setShowSigPad(false)}
        mode="profile"
        defaultSignerName={fullName || user.name}
        user={user}
        onToast={onToast}
        onConfirm={(res) => {
          setSignatureDataUrl(res.dataUrl);
          setSignaturePdfUrl(res.pdfImageDataUrl || res.dataUrl);
        }}
      />

      <CameraCaptureModal
        isOpen={showCamera}
        title="Tomar Foto de Perfil"
        onClose={() => setShowCamera(false)}
        onCapture={(dataUrl) => setAvatarUrl(dataUrl)}
      />
    </div>
  );
}
