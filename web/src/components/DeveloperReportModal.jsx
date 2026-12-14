import React, { useState } from 'react';
import { SparklesIcon, XIcon } from './Icons';
import { ErpService } from '../lib/erpService';
import { ActionSpinner } from './UIPrimitives';

export function DeveloperReportModal({ isOpen, onClose, user, connectionStatus, companySettings, onToast }) {
  const [adminNote, setAdminNote] = useState('');
  const [sending, setSending] = useState(false);
  const [lastError] = useState(() => {
    try { return sessionStorage.getItem('ar_last_error_log') || 'Ninguno registrado en esta sesión.'; } catch { return 'Ninguno'; }
  });

  if (!isOpen) return null;

  const deviceCtx = ErpService.getDeviceContext();
  const deviceInfo = {
    platform: typeof navigator !== 'undefined' && /Mobi|Android/i.test(navigator.userAgent) ? 'Android / Móvil' : 'Escritorio / Web',
    deviceName: deviceCtx.device_name,
    deviceId: deviceCtx.device_mac_or_id,
    resolution: typeof window !== 'undefined' ? `${window.innerWidth}x${window.innerHeight}` : 'Desconocida',
    orientation: typeof window !== 'undefined' && window.innerHeight > window.innerWidth ? 'Vertical (Portrait)' : 'Horizontal (Landscape)',
    connection: connectionStatus?.online ? `Conexión Nube Activa (${connectionStatus.mode})` : 'Modo Respaldo Local (Offline)',
    user: user ? `${user.name} (${user.role} - ${user.email})` : 'No autenticado'
  };

  const reportText = `=== REPORTE TÉCNICO AR CONTROL INTELIGENTE ===
Desarrollador: ChrisRey91 | www.arcontrolinteligente.com
Fecha/Hora: ${new Date().toISOString()}
Empresa: ${companySettings?.name || 'AR CONTROL INTELIGENTE'}

[ESTADO TÉCNICO DEL DISPOSITIVO]
• Terminal / Nombre: ${deviceInfo.deviceName}
• Identificador de Terminal: ${deviceInfo.deviceId}
• Plataforma: ${deviceInfo.platform}
• Resolución: ${deviceInfo.resolution}
• Orientación: ${deviceInfo.orientation}
• Conexión: ${deviceInfo.connection}
• Usuario Activo: ${deviceInfo.user}
• Último Error Capturado: ${lastError}

[NOTA / COMENTARIO DEL ADMINISTRADOR]
${adminNote.trim() || 'Sin observaciones adicionales.'}

=============================================`;

  const handleSendEmail = async () => {
    if (sending) return;
    setSending(true);
    try {
      await ErpService.logAuditAction({
        user,
        action: 'REPORTE_ENVIADO_DESARROLLADOR',
        module: 'Soporte y Desarrollador',
        details: `Reporte técnico generado y enviado a chrisrey910124@gmail.com por ${user?.name} (${user?.role}).`
      });

      const subject = encodeURIComponent(`Soporte AR Control Lotes - Reporte Técnico (${user?.name || 'Admin'})`);
      const body = encodeURIComponent(reportText);
      window.open(`mailto:chrisrey910124@gmail.com?subject=${subject}&body=${body}`, '_blank');

      if (onToast) onToast('✅ Reporte técnico preparado para envío a chrisrey910124@gmail.com.', 'success');
      onClose();
    } finally {
      setSending(false);
    }
  };

  const handleCopyClipboard = async () => {
    try {
      await navigator.clipboard.writeText(reportText);
      if (onToast) onToast('📋 Reporte copiado al portapapeles.', 'success');
    } catch {
      if (onToast) onToast('No se pudo copiar al portapapeles.', 'error');
    }
  };

  return (
    <div
      onClick={onClose}
      className="no-print ar-modal-backdrop"
      style={{ zIndex: 10200 }}
    >
      <div
        onClick={e => e.stopPropagation()}
        className="ar-card ar-modal-panel"
        style={{
          maxWidth: '680px',
          padding: '24px',
          display: 'flex',
          flexDirection: 'column',
          gap: '16px'
        }}
      >
        <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', borderBottom: '1px solid var(--border-subtle)', paddingBottom: '12px' }}>
          <div>
            <div style={{ fontSize: '11px', fontWeight: 800, color: 'var(--accent-purple)', textTransform: 'uppercase', letterSpacing: '1px' }}>
              Soporte Técnico Oficial • ChrisRey91
            </div>
            <h2 style={{ fontSize: '18px', fontWeight: 800, margin: '2px 0 0 0' }}>Enviar Reporte al Desarrollador</h2>
          </div>
          <button type="button" onClick={onClose} aria-label="Cerrar reporte" className="ar-btn ar-btn-sm ar-btn-secondary" style={{ width: '36px', padding: 0 }}>
            <XIcon size={18} />
          </button>
        </div>

        <div style={{ fontSize: '13px', color: 'var(--text-muted)' }}>
          Este asistente recopila la telemetría real del dispositivo ({deviceInfo.deviceName} · {deviceInfo.deviceId}), estado de sincronización, usuario y último error capturado para enviarlo a <strong>chrisrey910124@gmail.com</strong>.
        </div>

        <div style={{
          backgroundColor: 'var(--bg-input)',
          border: '1px solid var(--border-subtle)',
          borderRadius: '14px',
          padding: '14px',
          fontFamily: 'var(--font-mono)',
          fontSize: '11.5px',
          color: 'var(--text-main)',
          whiteSpace: 'pre-wrap',
          maxHeight: '190px',
          overflowY: 'auto'
        }}>
          {reportText}
        </div>

        <div>
          <label style={{ fontSize: '11px', fontWeight: 700, color: 'var(--text-muted)' }}>Observaciones o Nota del Administrador</label>
          <textarea
            rows={3}
            className="ar-input"
            style={{ width: '100%', marginTop: '4px' }}
            placeholder="Describe el incidente, flujo o mejora requerida..."
            value={adminNote}
            onChange={e => setAdminNote(e.target.value)}
          />
        </div>

        <div style={{ display: 'flex', justifyContent: 'flex-end', gap: '12px', flexWrap: 'wrap', paddingTop: '8px', borderTop: '1px solid var(--border-subtle)' }}>
          <button type="button" onClick={handleCopyClipboard} className="ar-btn ar-btn-secondary">
            Copiar Reporte
          </button>
          <button type="button" disabled={sending} onClick={handleSendEmail} className="ar-btn ar-btn-primary">
            {sending ? <ActionSpinner /> : <SparklesIcon size={16} />}
            {sending ? 'Preparando...' : 'Enviar Correo a chrisrey910124@gmail.com'}
          </button>
        </div>
      </div>
    </div>
  );
}
