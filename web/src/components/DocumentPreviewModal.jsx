import React from 'react';
import { XIcon, DownloadIcon, EyeIcon } from './Icons';

export function DocumentPreviewModal({ isOpen, onClose, doc, allVersions = [], onSelectVersion }) {
  if (!isOpen || !doc) return null;

  const src = doc.preview_url || doc.file_url || '';
  const isPdf = (doc.mime_type || '').includes('pdf') || (doc.file_type || '').toUpperCase().includes('PDF') || (doc.file_name || '').toLowerCase().endsWith('.pdf');
  const isImage = !isPdf && (src.startsWith('data:image') || /\.(png|jpe?g|webp|gif|svg)$/i.test(doc.file_name || ''));

  return (
    <div className="ar-modal-backdrop" style={{ zIndex: 10150 }} onClick={onClose}>
      <div
        className="ar-card ar-modal-panel"
        onClick={e => e.stopPropagation()}
        style={{ maxWidth: '860px', padding: '22px', border: '1px solid var(--accent-purple)', display: 'flex', flexDirection: 'column', gap: '14px' }}
      >
        <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: '10px', flexWrap: 'wrap' }}>
          <div>
            <span style={{ fontSize: '11px', fontWeight: 800, color: 'var(--accent-purple)' }}>
              VISOR DOCUMENTAL EN APP • {doc.version_label || 'v1'} · {doc.entity_type?.toUpperCase()} ({doc.entity_label || doc.entity_id})
            </span>
            <h3 style={{ margin: '2px 0 0 0', fontSize: '18px', fontWeight: 800, display: 'flex', alignItems: 'center', gap: '8px' }}>
              <EyeIcon size={18} color="var(--accent-purple)" /> {doc.title || doc.file_name}
            </h3>
            <p style={{ margin: '2px 0 0 0', fontSize: '11.5px', color: 'var(--text-muted)' }}>
              Archivo: {doc.file_name} • Cargado por: {doc.uploaded_by || 'Sistema'} • {(doc.created_at || '').replace('T', ' ').slice(0, 19)}
            </p>
          </div>
          <div className="ar-toolbar">
            {src && (
              <a href={src} download={doc.file_name || 'documento'} className="ar-btn ar-btn-sm ar-btn-outline-cyan">
                <DownloadIcon size={14} /> Descargar
              </a>
            )}
            <button
              type="button"
              onClick={onClose}
              aria-label="Cerrar vista previa"
              className="ar-btn ar-btn-sm ar-btn-secondary"
              style={{ width: '36px', padding: 0 }}
            >
              <XIcon size={17} />
            </button>
          </div>
        </div>

        {/* Version History Strip */}
        {allVersions.length > 1 && (
          <div style={{ backgroundColor: 'var(--bg-surface)', padding: '10px 12px', borderRadius: '10px', border: '1px solid var(--border-subtle)' }}>
            <div style={{ fontSize: '11px', fontWeight: 800, color: 'var(--text-muted)', marginBottom: '6px' }}>
              Historial de Versiones ({allVersions.length})
            </div>
            <div className="ar-toolbar">
              {allVersions.map(v => (
                <button
                  key={v.id}
                  type="button"
                  onClick={() => onSelectVersion && onSelectVersion(v)}
                  className={`ar-btn ar-btn-sm ${v.id === doc.id ? 'ar-btn-purple' : 'ar-btn-secondary'}`}
                >
                  {v.version_label || `v${v.version || 1}`} · {(v.created_at || '').slice(0, 10)}
                </button>
              ))}
            </div>
          </div>
        )}

        {/* Content Viewer */}
        <div style={{
          minHeight: '340px',
          maxHeight: '62dvh',
          overflow: 'auto',
          backgroundColor: 'var(--bg-surface)',
          borderRadius: '12px',
          border: '1px solid var(--border-subtle)',
          display: 'flex',
          alignItems: 'center',
          justifyContent: 'center',
          padding: '12px'
        }}>
          {isImage && src ? (
            <img src={src} alt={doc.title || doc.file_name} style={{ maxWidth: '100%', maxHeight: '58dvh', objectFit: 'contain', borderRadius: '8px' }} />
          ) : isPdf && src ? (
            <iframe title={doc.file_name} src={src} style={{ width: '100%', height: '56dvh', border: 'none', borderRadius: '8px', backgroundColor: '#FFF' }} />
          ) : (
            <div style={{ textAlign: 'center', padding: '28px', color: 'var(--text-muted)' }}>
              <div style={{ fontSize: '14px', fontWeight: 700, color: 'var(--text-main)', marginBottom: '6px' }}>
                {doc.file_name}
              </div>
              <p style={{ fontSize: '12px', marginBottom: '12px' }}>
                Este formato puede descargarse directamente para abrirse en su editor nativo o plantilla.
              </p>
              {src && (
                <a href={src} download={doc.file_name} className="ar-btn ar-btn-sm ar-btn-primary">
                  <DownloadIcon size={14} /> Descargar Archivo ({doc.version_label || 'v1'})
                </a>
              )}
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
