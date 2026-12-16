import React from 'react';
import { XIcon, DownloadAppIcon, CheckCircleIcon } from './Icons';
import { getManualInstallSteps } from '../lib/pwaInstall';

export default function PwaInstallModal({ isOpen, onClose, osInfo, canNativeInstall, onTriggerNative, pwa }) {
  if (!isOpen) return null;
  const resolvedOsInfo = osInfo || pwa?.osInfo || { os: 'windows', label: 'Escritorio / Navegador' };
  const resolvedCanNative = Boolean(canNativeInstall ?? pwa?.canNativeInstall);
  const resolvedTriggerNative = onTriggerNative || pwa?.promptInstall;
  const steps = getManualInstallSteps(resolvedOsInfo?.os || 'windows');

  return (
    <div
      style={{
        position: 'fixed',
        inset: 0,
        zIndex: 1400,
        backgroundColor: 'rgba(2, 6, 23, 0.84)',
        backdropFilter: 'blur(8px)',
        display: 'flex',
        alignItems: 'center',
        justifyContent: 'center',
        padding: '16px',
        paddingBottom: 'calc(58px + env(safe-area-inset-bottom, 0px))'
      }}
      onClick={onClose}
    >
      <div
        className="ar-card"
        style={{
          width: '100%',
          maxWidth: '480px',
          padding: '24px',
          borderColor: 'rgba(0, 245, 255, 0.4)',
          boxShadow: '0 24px 64px rgba(0, 0, 0, 0.65)'
        }}
        onClick={(e) => e.stopPropagation()}
      >
        <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: '12px', marginBottom: '14px' }}>
          <div style={{ display: 'flex', alignItems: 'center', gap: '10px' }}>
            <div style={{ width: '40px', height: '40px', borderRadius: '14px', backgroundColor: 'rgba(0,245,255,0.14)', border: '1px solid rgba(0,245,255,0.35)', display: 'flex', alignItems: 'center', justifyContent: 'center', color: 'var(--accent-cyan)' }}>
              <DownloadAppIcon size={20} />
            </div>
            <div>
              <h2 style={{ margin: 0, fontSize: '17px', fontWeight: 900 }}>Instalar AR CONTROL LOTES</h2>
              <div style={{ fontSize: '12px', color: 'var(--text-muted)' }}>
                Sistema detectado: <strong style={{ color: 'var(--accent-cyan)' }}>{resolvedOsInfo?.label || 'Navegador'}</strong>
              </div>
            </div>
          </div>
          <button type="button" onClick={onClose} className="ar-btn ar-btn-sm ar-btn-secondary" aria-label="Cerrar">
            <XIcon size={16} />
          </button>
        </div>

        {resolvedCanNative && (
          <div style={{ marginBottom: '16px', padding: '14px', borderRadius: '14px', backgroundColor: 'rgba(0, 255, 127, 0.08)', border: '1px solid rgba(0, 255, 127, 0.35)' }}>
            <div style={{ fontSize: '13px', fontWeight: 700, color: 'var(--accent-green)', marginBottom: '8px', display: 'flex', alignItems: 'center', gap: '6px' }}>
              <CheckCircleIcon size={16} /> Instalación directa disponible en este dispositivo
            </div>
            <button
              type="button"
              onClick={async () => {
                if (resolvedTriggerNative) await resolvedTriggerNative();
                onClose();
              }}
              className="ar-btn ar-btn-success"
              style={{ width: '100%' }}
            >
              <DownloadAppIcon size={16} /> Instalar Aplicación Ahora
            </button>
          </div>
        )}

        <div style={{ fontSize: '13px', fontWeight: 700, marginBottom: '10px', color: 'var(--text-primary)' }}>
          Pasos de instalación en {resolvedOsInfo?.label || 'tu dispositivo'}:
        </div>
        <ol style={{ margin: '0 0 18px 0', paddingLeft: '20px', display: 'flex', flexDirection: 'column', gap: '8px', fontSize: '13px', color: 'var(--text-muted)', lineHeight: 1.5 }}>
          {steps.map((step, idx) => (
            <li key={idx}>{step}</li>
          ))}
        </ol>

        <div style={{ display: 'flex', justifyContent: 'flex-end' }}>
          <button type="button" onClick={onClose} className="ar-btn ar-btn-primary">
            Entendido
          </button>
        </div>
      </div>
    </div>
  );
}
