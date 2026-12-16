import React, { useEffect, useRef, useState } from 'react';
import { XIcon, CameraIcon, CheckCircleIcon } from './Icons';

export function CameraCaptureModal({
  isOpen,
  title = 'Capturar Fotografía',
  onClose,
  onCapture
}) {
  const videoRef = useRef(null);
  const streamRef = useRef(null);
  const [errorMsg, setErrorMsg] = useState('');
  const [ready, setReady] = useState(false);

  useEffect(() => {
    if (!isOpen) return undefined;
    let cancelled = false;
    setErrorMsg('');
    setReady(false);

    const startCamera = async () => {
      if (typeof navigator === 'undefined' || !navigator.mediaDevices || !navigator.mediaDevices.getUserMedia) {
        setErrorMsg('Este navegador o dispositivo no tiene cámara disponible. Puedes subir una imagen desde tus archivos.');
        return;
      }
      try {
        const stream = await navigator.mediaDevices.getUserMedia({
          video: { facingMode: 'environment' },
          audio: false
        });
        if (cancelled) {
          stream.getTracks().forEach(t => t.stop());
          return;
        }
        streamRef.current = stream;
        if (videoRef.current) {
          videoRef.current.srcObject = stream;
          await videoRef.current.play().catch(() => {});
          setReady(true);
        }
      } catch {
        setErrorMsg('No se detectó cámara disponible o se denegó el permiso en este dispositivo. Puedes subir una imagen desde tus archivos.');
      }
    };

    startCamera();

    return () => {
      cancelled = true;
      if (streamRef.current) {
        streamRef.current.getTracks().forEach(t => t.stop());
        streamRef.current = null;
      }
    };
  }, [isOpen]);

  if (!isOpen) return null;

  const handleTakePhoto = () => {
    const video = videoRef.current;
    if (!video || !ready) return;
    const w = Math.max(320, Math.min(720, video.videoWidth || 640));
    const h = Math.max(240, Math.round((w * (video.videoHeight || 480)) / Math.max(1, video.videoWidth || 640)));
    const canvas = document.createElement('canvas');
    canvas.width = w;
    canvas.height = h;
    const ctx = canvas.getContext('2d');
    if (ctx) {
      ctx.drawImage(video, 0, 0, w, h);
      const dataUrl = canvas.toDataURL('image/jpeg', 0.88);
      onCapture && onCapture(dataUrl);
      onClose && onClose();
    }
  };

  return (
    <div className="ar-modal-backdrop" style={{ zIndex: 10500 }} onClick={onClose}>
      <div
        className="ar-card ar-modal-panel"
        onClick={e => e.stopPropagation()}
        style={{ maxWidth: '480px', padding: '20px', border: '1px solid var(--accent-cyan)', display: 'flex', flexDirection: 'column', gap: '12px' }}
      >
        <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
          <h3 style={{ margin: 0, fontSize: '16px', fontWeight: 800, display: 'flex', alignItems: 'center', gap: '8px' }}>
            <CameraIcon size={18} color="var(--accent-cyan)" /> {title}
          </h3>
          <button type="button" onClick={onClose} aria-label="Cerrar cámara" className="ar-btn ar-btn-sm ar-btn-secondary" style={{ width: '36px', padding: 0 }}>
            <XIcon size={16} />
          </button>
        </div>

        {errorMsg ? (
          <div style={{ padding: '14px', borderRadius: '12px', backgroundColor: 'rgba(245, 158, 11, 0.12)', border: '1px solid var(--accent-amber)', color: 'var(--accent-amber)', fontSize: '12.5px', lineHeight: 1.5 }}>
            {errorMsg}
          </div>
        ) : (
          <div style={{ borderRadius: '12px', overflow: 'hidden', backgroundColor: '#020617', border: '1px solid var(--border-subtle)', position: 'relative' }}>
            <video ref={videoRef} playsInline muted style={{ width: '100%', maxHeight: '300px', objectFit: 'cover', display: 'block' }} />
            {!ready && (
              <div style={{ padding: '20px', textAlign: 'center', fontSize: '12px', color: 'var(--text-muted)' }}>
                Iniciando cámara del dispositivo...
              </div>
            )}
          </div>
        )}

        <div className="ar-toolbar" style={{ justifyContent: 'flex-end' }}>
          <button type="button" onClick={onClose} className="ar-btn ar-btn-sm ar-btn-secondary">
            Cerrar
          </button>
          {!errorMsg && (
            <button type="button" disabled={!ready} onClick={handleTakePhoto} className="ar-btn ar-btn-sm ar-btn-success">
              <CheckCircleIcon size={15} /> Usar Fotografía
            </button>
          )}
        </div>
      </div>
    </div>
  );
}
