import React, { useState, useEffect } from 'react';
import { XIcon, DownloadIcon, EyeIcon, FileTextIcon, FolderIcon } from './Icons';
import { ErpService } from '../lib/erpService';

const OPENING_FORMATS = [
  { id: 'expediente', label: 'Expediente Integral' },
  { id: 'visor', label: 'Visor Imagen / Archivo' },
  { id: 'contrato', label: 'Formulario / Contrato' },
  { id: 'pdf', label: 'PDF Imprimible' }
];

export function DocumentPreviewModal({ isOpen, onClose, doc, allVersions = [], onSelectVersion, user }) {
  const [openFormat, setOpenFormat] = useState('visor');

  useEffect(() => {
    if (!doc) return;
    const isPdf = (doc.mime_type || '').includes('pdf') || (doc.file_type || '').toUpperCase().includes('PDF') || (doc.file_name || '').toLowerCase().endsWith('.pdf');
    setOpenFormat(isPdf ? 'pdf' : 'visor');
  }, [doc]);

  if (!isOpen || !doc) return null;

  const src = doc.preview_url || doc.file_url || '';
  const isPdf = (doc.mime_type || '').includes('pdf') || (doc.file_type || '').toUpperCase().includes('PDF') || (doc.file_name || '').toLowerCase().endsWith('.pdf');
  const isImage = !isPdf && (src.startsWith('data:image') || /\.(png|jpe?g|webp|gif|svg)$/i.test(doc.file_name || ''));

  const handleSelectFormat = (fmt) => {
    setOpenFormat(fmt.id);
    if (user) {
      ErpService.logAuditAction({
        user,
        action: 'FORMATO_APERTURA_DOCUMENTO',
        module: 'Expediente Documental',
        details: `Documento ${doc.file_name} abierto en formato "${fmt.label}".`
      });
    }
  };

  return (
    <div className="ar-modal-backdrop" style={{ zIndex: 10150 }} onClick={onClose}>
      <div
        className="ar-card ar-modal-panel"
        onClick={e => e.stopPropagation()}
        style={{ maxWidth: '880px', padding: '22px', border: '1px solid var(--accent-purple)', display: 'flex', flexDirection: 'column', gap: '14px' }}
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

        {/* Selector de Formato de Apertura */}
        <div className="ar-section-panel" style={{ padding: '10px 12px', display: 'flex', alignItems: 'center', justifyContent: 'space-between', flexWrap: 'wrap', gap: '8px' }}>
          <span style={{ fontSize: '11px', fontWeight: 800, color: 'var(--accent-cyan)', display: 'inline-flex', alignItems: 'center', gap: '6px' }}>
            <FolderIcon size={14} /> Formato de Apertura:
          </span>
          <div style={{ display: 'flex', gap: '8px', flexWrap: 'wrap' }}>
            {OPENING_FORMATS.map(fmt => (
              <button
                key={fmt.id}
                type="button"
                onClick={() => handleSelectFormat(fmt)}
                className={`ar-btn ar-btn-sm ${openFormat === fmt.id ? 'ar-btn-primary ar-btn-validated' : 'ar-btn-secondary'}`}
              >
                {fmt.label}
              </button>
            ))}
          </div>
        </div>

        {/* Version History Strip */}
        {allVersions.length > 1 && (
          <div style={{ backgroundColor: 'var(--bg-surface)', padding: '10px 12px', borderRadius: '12px', border: '1px solid var(--border-subtle)' }}>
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
          minHeight: '320px',
          maxHeight: '58dvh',
          overflow: 'auto',
          backgroundColor: 'var(--bg-surface)',
          borderRadius: '14px',
          border: '1px solid var(--border-subtle)',
          display: 'flex',
          flexDirection: 'column',
          alignItems: openFormat === 'expediente' || openFormat === 'contrato' ? 'stretch' : 'center',
          justifyContent: openFormat === 'expediente' || openFormat === 'contrato' ? 'flex-start' : 'center',
          padding: '14px',
          gap: '12px'
        }}>
          {openFormat === 'expediente' && (
            <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(200px, 1fr))', gap: '10px' }}>
              <div className="ar-section-panel" style={{ padding: '12px' }}>
                <div style={{ fontSize: '10px', fontWeight: 800, color: 'var(--text-muted)' }}>TITULO / FOLIO</div>
                <div style={{ fontWeight: 800, marginTop: '4px' }}>{doc.title || doc.file_name}</div>
              </div>
              <div className="ar-section-panel" style={{ padding: '12px' }}>
                <div style={{ fontSize: '10px', fontWeight: 800, color: 'var(--text-muted)' }}>ENTIDAD ASOCIADA</div>
                <div style={{ fontWeight: 700, marginTop: '4px' }}>{doc.entity_label || doc.entity_id || 'General'}</div>
              </div>
              <div className="ar-section-panel" style={{ padding: '12px' }}>
                <div style={{ fontSize: '10px', fontWeight: 800, color: 'var(--text-muted)' }}>VERSIÓN Y REGISTRO</div>
                <div style={{ fontWeight: 700, marginTop: '4px' }}>{doc.version_label || 'v1'} · {doc.uploaded_by || 'Sistema'}</div>
              </div>
            </div>
          )}

          {openFormat === 'contrato' && (
            <div className="ar-section-panel" style={{ padding: '16px', fontSize: '13px', lineHeight: 1.6 }}>
              <div style={{ display: 'flex', alignItems: 'center', gap: '8px', fontWeight: 800, color: 'var(--accent-purple)', marginBottom: '8px' }}>
                <FileTextIcon size={16} /> Vista Estructurada de Documento / Contrato
              </div>
              <p style={{ margin: '0 0 8px 0', color: 'var(--text-main)' }}>
                Documento verificado para expediente <strong>{doc.entity_label || doc.entity_id}</strong>.
              </p>
              <p style={{ margin: 0, fontSize: '12px', color: 'var(--text-muted)' }}>
                Tipo MIME: {doc.mime_type || doc.file_type || 'Archivo binario'} • Captura: {(doc.created_at || '').replace('T', ' ').slice(0, 19)}
              </p>
            </div>
          )}

          {openFormat === 'pdf' && (
            <div style={{ width: '100%', display: 'flex', justifyContent: 'flex-end' }}>
              <button type="button" onClick={() => window.print()} className="ar-btn ar-btn-sm ar-btn-outline-cyan no-print">
                Imprimir / Guardar PDF
              </button>
            </div>
          )}

          {isImage && src ? (
            <img src={src} alt={doc.title || doc.file_name} style={{ maxWidth: '100%', maxHeight: '52dvh', objectFit: 'contain', borderRadius: '10px', alignSelf: 'center' }} />
          ) : isPdf && src ? (
            <iframe title={doc.file_name} src={src} style={{ width: '100%', height: '52dvh', border: 'none', borderRadius: '10px', backgroundColor: '#FFF' }} />
          ) : (
            <div style={{ textAlign: 'center', padding: '24px', color: 'var(--text-muted)' }}>
              <div style={{ fontSize: '14px', fontWeight: 700, color: 'var(--text-main)', marginBottom: '6px' }}>
                {doc.file_name}
              </div>
              <p style={{ fontSize: '12px', marginBottom: '12px' }}>
                Este formato está disponible para descarga directa o apertura en su editor compatible.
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
