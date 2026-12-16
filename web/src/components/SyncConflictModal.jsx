import React, { useState } from 'react';
import { ErpService } from '../lib/erpService';
import { ActionSpinner } from './UIPrimitives';
import { AlertCircleIcon, CheckCircleIcon, XIcon } from './Icons';

export function SyncConflictModal({ isOpen, onClose, conflicts = [], user, onResolved, onToast }) {
  const [resolvingId, setResolvingId] = useState(null);

  if (!isOpen) return null;

  const pendingConflicts = (conflicts || []).filter(c => c.status !== 'RESUELTO');

  const handleResolve = async (conflictId, winner) => {
    if (resolvingId) return;
    setResolvingId(conflictId);
    try {
      const res = await ErpService.resolveSyncConflict({ conflictId, winner, user });
      if (!res?.success) {
        onToast && onToast(res?.error || 'No se pudo resolver el conflicto.', 'error');
        return;
      }
      onToast && onToast(
        winner === 'local'
          ? 'Conflicto resuelto: se mantuvo el registro Local y el cliente de la Nube fue resguardado en CRM.'
          : 'Conflicto resuelto: se mantuvo el registro de la Nube y el cliente Local fue resguardado en CRM.',
        'success'
      );
      onResolved && onResolved(res.conflicts || []);
    } finally {
      setResolvingId(null);
    }
  };

  return (
    <div className="ar-modal-backdrop" onClick={onClose} style={{ zIndex: 10300 }}>
      <div
        className="ar-card ar-modal-panel"
        onClick={(e) => e.stopPropagation()}
        style={{ maxWidth: '720px', padding: '24px', border: '1px solid var(--accent-amber)' }}
      >
        <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: '12px', marginBottom: '14px' }}>
          <div style={{ display: 'flex', alignItems: 'center', gap: '8px' }}>
            <AlertCircleIcon size={20} color="var(--accent-amber)" />
            <div>
              <h3 style={{ margin: 0, fontSize: '18px', fontWeight: 800 }}>
                Resolución de Conflictos de Sincronización ({pendingConflicts.length})
              </h3>
              <p style={{ margin: 0, fontSize: '12px', color: 'var(--text-muted)' }}>
                Se detectaron operaciones simultáneas offline vs. nube sobre el mismo lote. Ningún cliente se pierde: el registro desplazado se preserva en CRM.
              </p>
            </div>
          </div>
          <button type="button" onClick={onClose} className="ar-btn ar-btn-sm ar-btn-secondary" style={{ width: '34px', padding: 0 }} aria-label="Cerrar">
            <XIcon size={17} />
          </button>
        </div>

        {pendingConflicts.length === 0 ? (
          <div style={{ padding: '24px', textAlign: 'center', color: 'var(--accent-green)', fontWeight: 700, fontSize: '13px', display: 'flex', flexDirection: 'column', alignItems: 'center', gap: '8px' }}>
            <CheckCircleIcon size={28} color="var(--accent-green)" />
            Todos los conflictos de sincronización han sido resueltos limpiamente.
          </div>
        ) : (
          <div style={{ display: 'flex', flexDirection: 'column', gap: '14px' }}>
            {pendingConflicts.map(conflict => {
              const isBusy = resolvingId === conflict.id;
              return (
                <div
                  key={conflict.id}
                  style={{
                    padding: '14px',
                    borderRadius: '14px',
                    backgroundColor: 'var(--bg-surface)',
                    border: '1px solid var(--border-subtle)',
                    display: 'flex',
                    flexDirection: 'column',
                    gap: '12px'
                  }}
                >
                  <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', flexWrap: 'wrap', gap: '8px' }}>
                    <strong style={{ fontSize: '14px', color: 'var(--accent-cyan)' }}>
                      {conflict.lotLabel || conflict.recordId}
                    </strong>
                    <span style={{ fontSize: '11px', color: 'var(--text-muted)' }}>
                      Detectado: {conflict.detectedAt ? new Date(conflict.detectedAt).toLocaleString('es-MX') : 'Reciente'}
                    </span>
                  </div>

                  <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(220px, 1fr))', gap: '10px' }}>
                    <div style={{ padding: '12px', borderRadius: '12px', backgroundColor: 'var(--bg-card)', border: '1px solid rgba(255, 184, 0, 0.45)' }}>
                      <div style={{ fontSize: '10px', fontWeight: 800, color: 'var(--accent-amber)', textTransform: 'uppercase', marginBottom: '4px' }}>
                        Versión Local (Offline)
                      </div>
                      <div style={{ fontWeight: 800, fontSize: '13.5px' }}>{conflict.local?.client_name || 'Sin cliente'}</div>
                      <div style={{ fontSize: '11.5px', color: 'var(--text-muted)', marginTop: '2px' }}>
                        Estatus: <strong>{conflict.local?.status || '—'}</strong> · Asesor: {conflict.local?.advisor_name || 'Local'}
                      </div>
                      <div style={{ fontSize: '10.5px', color: 'var(--text-subtle)', marginTop: '4px' }}>
                        {conflict.local?.updated_at ? new Date(conflict.local.updated_at).toLocaleString('es-MX') : 'Cola offline'}
                      </div>
                      <button
                        type="button"
                        disabled={Boolean(resolvingId)}
                        onClick={() => handleResolve(conflict.id, 'local')}
                        className="ar-btn ar-btn-sm ar-btn-amber"
                        style={{ width: '100%', marginTop: '10px' }}
                      >
                        {isBusy && <ActionSpinner size={12} />}
                        Mantener Local (Resguardar Nube en CRM)
                      </button>
                    </div>

                    <div style={{ padding: '12px', borderRadius: '12px', backgroundColor: 'var(--bg-card)', border: '1px solid rgba(0, 245, 255, 0.45)' }}>
                      <div style={{ fontSize: '10px', fontWeight: 800, color: 'var(--accent-cyan)', textTransform: 'uppercase', marginBottom: '4px' }}>
                        Versión Nube (Supabase)
                      </div>
                      <div style={{ fontWeight: 800, fontSize: '13.5px' }}>{conflict.cloud?.client_name || 'Sin cliente'}</div>
                      <div style={{ fontSize: '11.5px', color: 'var(--text-muted)', marginTop: '2px' }}>
                        Estatus: <strong>{conflict.cloud?.status || '—'}</strong> · Asesor: {conflict.cloud?.advisor_name || 'Nube'}
                      </div>
                      <div style={{ fontSize: '10.5px', color: 'var(--text-subtle)', marginTop: '4px' }}>
                        {conflict.cloud?.updated_at ? new Date(conflict.cloud.updated_at).toLocaleString('es-MX') : 'Sincronizado'}
                      </div>
                      <button
                        type="button"
                        disabled={Boolean(resolvingId)}
                        onClick={() => handleResolve(conflict.id, 'cloud')}
                        className="ar-btn ar-btn-sm ar-btn-primary"
                        style={{ width: '100%', marginTop: '10px' }}
                      >
                        {isBusy && <ActionSpinner size={12} />}
                        Mantener Nube (Resguardar Local en CRM)
                      </button>
                    </div>
                  </div>
                </div>
              );
            })}
          </div>
        )}
      </div>
    </div>
  );
}
