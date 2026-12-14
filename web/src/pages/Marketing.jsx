import React, { useState, useEffect } from 'react';
import { PlusIcon, XIcon, SearchIcon, EyeIcon, SparklesIcon } from '../components/Icons';
import { ActionSpinner } from '../components/UIPrimitives';
import { VoiceMicButton } from '../components/VoiceMicButton';
import { ErpService } from '../lib/erpService';

const MARKETING_STORAGE_KEY = 'ar_marketing_media_v1';

export const Marketing = ({ currentProject }) => {
  const [selectedCategory, setSelectedCategory] = useState(() => {
    try { return sessionStorage.getItem('ar_marketing_cat') || 'all'; } catch { return 'all'; }
  });
  const [searchTerm, setSearchTerm] = useState('');
  const [mediaList, setMediaList] = useState(() => {
    try {
      const saved = localStorage.getItem(MARKETING_STORAGE_KEY);
      return saved ? JSON.parse(saved) : [];
    } catch { return []; }
  });

  const [isUploadOpen, setIsUploadOpen] = useState(false);
  const [previewItem, setPreviewItem] = useState(null);
  const [newTitle, setNewTitle] = useState('');
  const [newCategory, setNewCategory] = useState('flyer');
  const [selectedFile, setSelectedFile] = useState(null);
  const [uploading, setUploading] = useState(false);
  const [toast, setToast] = useState(null);

  useEffect(() => {
    ErpService.getMarketingMedia().then((erpItems) => {
      if (Array.isArray(erpItems) && erpItems.length > 0) {
        setMediaList(prev => {
          const seen = new Set(prev.map(x => String(x.id)));
          const merged = [...prev];
          erpItems.forEach(item => {
            if (!seen.has(String(item.id))) {
              merged.push({
                id: item.id,
                title: item.title,
                category: (item.category || 'flyer').toLowerCase(),
                project: item.project_name || 'General',
                type: item.format || 'PDF',
                size: 'Archivo',
                date: (item.created_at || '').slice(0, 10) || new Date().toLocaleDateString('es-MX'),
                thumbnail: (item.category || '').toLowerCase() === 'video' ? '🎬' : (item.category || '').toLowerCase() === 'render' ? '🖼️' : '📄',
                url: item.url_or_data || ''
              });
            }
          });
          return merged;
        });
      }
    });
  }, []);

  useEffect(() => {
    try { sessionStorage.setItem('ar_marketing_cat', selectedCategory); } catch { /* ignore */ }
  }, [selectedCategory]);

  useEffect(() => {
    try { localStorage.setItem(MARKETING_STORAGE_KEY, JSON.stringify(mediaList)); } catch { /* ignore */ }
  }, [mediaList]);

  const notify = (msg) => {
    setToast(msg);
    setTimeout(() => setToast(null), 3200);
  };

  const q = searchTerm.trim().toLowerCase();
  const filteredMedia = mediaList.filter(item => {
    const matchesProject = !currentProject || currentProject === '__ALL__' || item.project === currentProject;
    const matchesCategory = selectedCategory === 'all' || item.category === selectedCategory;
    const matchesSearch = !q || [item.title, item.category, item.type, item.project].some(v => String(v || '').toLowerCase().includes(q));
    return matchesProject && matchesCategory && matchesSearch;
  });

  const handleUpload = async (e) => {
    e.preventDefault();
    if (!newTitle.trim() || !selectedFile || uploading) return;
    setUploading(true);
    try {
      const dataUrl = await new Promise((resolve) => {
        const reader = new FileReader();
        reader.onload = () => resolve(String(reader.result || ''));
        reader.onerror = () => resolve('');
        reader.readAsDataURL(selectedFile);
      });
      const sizeMb = `${Math.max(0.01, selectedFile.size / (1024 * 1024)).toFixed(2)} MB`;
      const ext = (selectedFile.name.split('.').pop() || 'FILE').toUpperCase();
      const projLabel = currentProject && currentProject !== '__ALL__' ? currentProject : 'General';
      const newItem = {
        id: Date.now(),
        title: newTitle.trim(),
        fileName: selectedFile.name,
        category: newCategory,
        project: projLabel,
        type: ext,
        size: sizeMb,
        date: new Date().toLocaleDateString('es-MX'),
        thumbnail: newCategory === 'video' ? '🎬' : newCategory === 'render' ? '🖼️' : '📄',
        url: dataUrl
      };
      setMediaList(prev => [newItem, ...prev]);
      await ErpService.saveMarketingMedia({
        id: String(newItem.id),
        title: newItem.title,
        category: newItem.category,
        project_name: projLabel,
        format: ext,
        url_or_data: dataUrl
      });
      setNewTitle('');
      setSelectedFile(null);
      setIsUploadOpen(false);
      notify(`Material "${newItem.title}" publicado.`);
    } finally {
      setUploading(false);
    }
  };

  return (
    <div style={{ maxWidth: '1440px', margin: '0 auto', padding: '24px 20px', color: 'var(--text-main)' }}>
      {toast && (
        <div style={{
          position: 'fixed', top: '76px', right: '20px', zIndex: 10000,
          backgroundColor: 'var(--bg-card)', border: '1px solid var(--accent-cyan)',
          borderRadius: '12px', padding: '12px 18px', fontSize: '13px', fontWeight: 700, color: 'var(--accent-cyan)'
        }}>
          {toast}
        </div>
      )}

      {/* Header */}
      <div className="ar-card" style={{
        padding: '22px 26px',
        marginBottom: '18px',
        display: 'flex',
        flexWrap: 'wrap',
        alignItems: 'center',
        justifyContent: 'space-between',
        gap: '16px'
      }}>
        <div style={{ minWidth: 0 }}>
          <div style={{ display: 'flex', alignItems: 'center', gap: '8px', marginBottom: '6px', flexWrap: 'wrap' }}>
            <span style={{ fontSize: '11px', fontWeight: 800, backgroundColor: 'rgba(176,38,255,0.15)', color: 'var(--accent-purple)', padding: '3px 8px', borderRadius: '6px', border: '1px solid rgba(176,38,255,0.3)' }}>
              OFIMÁTICA Y MARKETING
            </span>
            <span style={{ fontSize: '11px', color: 'var(--accent-cyan)', fontWeight: 700 }}>
              Proyecto Actual: {currentProject}
            </span>
          </div>
          <h1 style={{ fontSize: '22px', fontWeight: 800, color: 'var(--text-main)', margin: 0 }}>
            Gestor Multimedia y Brochures
          </h1>
          <p style={{ fontSize: '13px', color: 'var(--text-muted)', margin: '4px 0 0 0' }}>
            Repositorio centralizado de renders, flyers, videos y planos topográficos para asesores y clientes.
          </p>
        </div>

        <div className="ar-toolbar">
          <button
            onClick={() => setIsUploadOpen(true)}
            className="ar-btn ar-btn-primary"
          >
            <PlusIcon size={16} color="#030712" />
            Subir Material
          </button>
        </div>
      </div>

      {/* Search & AI Keywords Strip */}
      <div className="ar-card" style={{ padding: '14px 18px', marginBottom: '18px', display: 'flex', flexWrap: 'wrap', alignItems: 'center', justifyContent: 'space-between', gap: '12px' }}>
        <div className="ar-input-mic-row" style={{ flex: '1 1 260px', minWidth: 0 }}>
          <SearchIcon size={16} color="var(--text-subtle)" style={{ flexShrink: 0 }} />
          <input
            type="text"
            className="ar-input"
            value={searchTerm}
            onChange={e => setSearchTerm(e.target.value)}
            placeholder="Buscar brochure, render, video, proyecto..."
            style={{ flex: 1, minWidth: 0 }}
          />
          <VoiceMicButton onTranscript={(t) => setSearchTerm(prev => (prev ? `${prev} ${t}` : t))} />
        </div>
        <div className="ar-toolbar" style={{ gap: '6px' }}>
          <span style={{ fontSize: '11px', color: 'var(--accent-purple)', fontWeight: 800, display: 'inline-flex', alignItems: 'center', gap: '4px' }}>
            <SparklesIcon size={13} /> Sugerencias:
          </span>
          {['Brochure', 'Render', 'Enganche', 'Plano'].map(kw => (
            <button key={kw} type="button" onClick={() => setSearchTerm(kw)} className="ar-btn ar-btn-sm ar-btn-secondary">
              {kw}
            </button>
          ))}
        </div>
      </div>

      {/* Category Filter Tabs */}
      <div className="ar-toolbar" style={{ marginBottom: '22px' }}>
        {[
          { id: 'all', label: 'Todo el Material' },
          { id: 'brochure', label: 'Brochures' },
          { id: 'render', label: 'Renders 3D' },
          { id: 'flyer', label: 'Flyers' },
          { id: 'video', label: 'Videos y Recorridos' },
          { id: 'plano', label: 'Planos' }
        ].map(cat => (
          <button
            key={cat.id}
            onClick={() => setSelectedCategory(cat.id)}
            className={`ar-btn ar-btn-sm ${selectedCategory === cat.id ? 'ar-btn-outline-cyan' : 'ar-btn-secondary'}`}
          >
            {cat.label}
          </button>
        ))}
      </div>

      {/* Media Grid */}
      <div style={{
        display: 'grid',
        gridTemplateColumns: 'repeat(auto-fill, minmax(260px, 1fr))',
        gap: '18px'
      }}>
        {filteredMedia.map(item => (
          <div
            key={item.id}
            className="ar-card"
            style={{
              overflow: 'hidden',
              display: 'flex',
              flexDirection: 'column'
            }}
          >
            <div style={{
              height: '135px',
              backgroundColor: 'var(--bg-surface)',
              display: 'flex',
              alignItems: 'center',
              justifyContent: 'center',
              fontSize: '46px',
              borderBottom: '1px solid var(--border-subtle)',
              position: 'relative'
            }}>
              {item.url && String(item.url).startsWith('data:image') ? (
                <img src={item.url} alt={item.title} style={{ width: '100%', height: '100%', objectFit: 'cover' }} />
              ) : (
                <span>{item.thumbnail}</span>
              )}
              <span style={{
                position: 'absolute',
                top: '12px',
                right: '12px',
                backgroundColor: 'var(--bg-card)',
                border: '1px solid var(--border-subtle)',
                color: 'var(--accent-cyan)',
                fontSize: '10px',
                fontWeight: 700,
                padding: '2px 8px',
                borderRadius: '6px'
              }}>
                {item.type}
              </span>
            </div>

            <div style={{ padding: '18px', flex: 1, display: 'flex', flexDirection: 'column', justifyContent: 'space-between' }}>
              <div>
                <div style={{ fontSize: '11px', color: 'var(--accent-purple)', fontWeight: 700, marginBottom: '4px', textTransform: 'uppercase' }}>
                  {item.category} • {item.size}
                </div>
                <h3 style={{ fontSize: '15px', fontWeight: 700, color: 'var(--text-main)', margin: '0 0 8px 0', lineHeight: 1.4 }}>
                  {item.title}
                </h3>
                <div style={{ fontSize: '12px', color: 'var(--text-muted)' }}>
                  Actualizado: {item.date}
                </div>
              </div>

              <div className="ar-toolbar" style={{ marginTop: '16px' }}>
                {item.url && (
                  <button
                    type="button"
                    onClick={() => setPreviewItem(item)}
                    className="ar-btn ar-btn-sm ar-btn-outline-cyan"
                  >
                    <EyeIcon size={13} /> Ver
                  </button>
                )}
                {item.url ? (
                  <a
                    href={item.url}
                    download={item.fileName || `${item.title}.${(item.type || 'file').toLowerCase()}`}
                    onClick={() => notify(`Descargando archivo: "${item.title}" (${item.size})`)}
                    className="ar-btn ar-btn-sm ar-btn-outline-cyan"
                    style={{ flex: 1, textDecoration: 'none' }}
                  >
                    Descargar
                  </a>
                ) : (
                  <button
                    type="button"
                    disabled
                    className="ar-btn ar-btn-sm ar-btn-secondary"
                    style={{ flex: 1 }}
                  >
                    Sin archivo adjunto
                  </button>
                )}
                <button
                  type="button"
                  onClick={async () => {
                    try {
                      if (navigator.clipboard && item.url) {
                        await navigator.clipboard.writeText(item.fileName || item.title);
                      }
                      notify(`Referencia de "${item.title}" lista para compartir.`);
                    } catch {
                      notify(`Material "${item.title}" listo para compartir.`);
                    }
                  }}
                  className="ar-btn ar-btn-sm ar-btn-outline-purple"
                  title="Compartir con Cliente"
                >
                  Compartir
                </button>
              </div>
            </div>
          </div>
        ))}
      </div>

      {filteredMedia.length === 0 && (
        <div className="ar-card" style={{ textAlign: 'center', padding: '48px 20px', color: 'var(--text-muted)' }}>
          <p style={{ fontSize: '16px', fontWeight: 700, color: 'var(--text-main)', marginBottom: '6px' }}>
            No hay material multimedia en esta categoría para el proyecto actual.
          </p>
          <p style={{ fontSize: '13px', margin: '0 0 14px 0' }}>
            Selecciona otra categoría o sube un archivo real (imagen, PDF, plano o video) usando el botón superior.
          </p>
          <button
            type="button"
            onClick={() => setIsUploadOpen(true)}
            className="ar-btn ar-btn-primary"
          >
            <PlusIcon size={15} color="#030712" /> Subir Primer Material
          </button>
        </div>
      )}

      {/* Preview Modal */}
      {previewItem && (
        <div className="ar-modal-backdrop" onClick={() => setPreviewItem(null)}>
          <div className="ar-card ar-modal-panel" onClick={e => e.stopPropagation()} style={{ maxWidth: '760px', padding: '20px', border: '1px solid var(--accent-cyan)', display: 'flex', flexDirection: 'column', gap: '12px' }}>
            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
              <h3 style={{ margin: 0, fontSize: '17px', fontWeight: 800 }}>{previewItem.title} ({previewItem.type})</h3>
              <button type="button" onClick={() => setPreviewItem(null)} className="ar-btn ar-btn-sm ar-btn-secondary" style={{ width: '34px', padding: 0 }}>
                <XIcon size={17} />
              </button>
            </div>
            {String(previewItem.url || '').startsWith('data:image') ? (
              <img src={previewItem.url} alt={previewItem.title} style={{ maxHeight: '62dvh', width: '100%', objectFit: 'contain', borderRadius: '10px' }} />
            ) : String(previewItem.url || '').startsWith('data:video') ? (
              <video src={previewItem.url} controls style={{ maxHeight: '62dvh', width: '100%', borderRadius: '10px' }} />
            ) : (
              <iframe title={previewItem.title} src={previewItem.url} style={{ width: '100%', height: '60dvh', border: 'none', borderRadius: '10px', backgroundColor: '#FFF' }} />
            )}
          </div>
        </div>
      )}

      {/* Upload Modal */}
      {isUploadOpen && (
        <div className="ar-modal-backdrop" onClick={() => setIsUploadOpen(false)}>
          <div className="ar-card ar-modal-panel" onClick={e => e.stopPropagation()} style={{
            border: '1px solid var(--accent-cyan)',
            maxWidth: '500px',
            padding: '26px'
          }}>
            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '18px' }}>
              <h2 style={{ fontSize: '19px', fontWeight: 800, color: 'var(--text-main)', margin: 0 }}>
                Subir Nuevo Material Multimedia
              </h2>
              <button
                type="button"
                onClick={() => setIsUploadOpen(false)}
                className="ar-btn ar-btn-sm ar-btn-secondary"
                style={{ width: '34px', padding: 0 }}
                aria-label="Cerrar"
              >
                <XIcon size={18} />
              </button>
            </div>

            <form onSubmit={handleUpload} style={{ display: 'flex', flexDirection: 'column', gap: '14px' }}>
              <div>
                <label style={{ display: 'block', fontSize: '12px', fontWeight: 700, color: 'var(--text-muted)', marginBottom: '6px' }}>
                  Título del Documento / Render / Video
                </label>
                <div className="ar-input-mic-row">
                  <input
                    type="text"
                    value={newTitle}
                    onChange={(e) => setNewTitle(e.target.value)}
                    placeholder="Ej. Brochure Lote Fases 2 y 3"
                    required
                    className="ar-input"
                    style={{ flex: 1, minWidth: 0 }}
                  />
                  <VoiceMicButton onTranscript={(t) => setNewTitle(prev => (prev ? `${prev} ${t}` : t))} />
                </div>
              </div>

              <div>
                <label style={{ display: 'block', fontSize: '12px', fontWeight: 700, color: 'var(--text-muted)', marginBottom: '6px' }}>
                  Categoría
                </label>
                <select
                  value={newCategory}
                  onChange={(e) => setNewCategory(e.target.value)}
                  className="ar-input"
                  style={{ width: '100%' }}
                >
                  <option value="brochure">Brochure</option>
                  <option value="render">Render 3D</option>
                  <option value="flyer">Flyer Publicitario</option>
                  <option value="video">Video / Recorrido</option>
                  <option value="plano">Plano Topográfico</option>
                </select>
              </div>

              <div>
                <label style={{ display: 'block', fontSize: '12px', fontWeight: 700, color: 'var(--text-muted)', marginBottom: '6px' }}>
                  Archivo Multimedia Real (PDF / Imagen / Video / Plano) *
                </label>
                <input
                  type="file"
                  required
                  accept="image/*,video/*,.pdf,.dwg,.dxf,.svg"
                  onChange={(e) => setSelectedFile(e.target.files?.[0] || null)}
                  className="ar-input"
                  style={{ width: '100%', padding: '8px' }}
                />
              </div>

              <div>
                <label style={{ display: 'block', fontSize: '12px', fontWeight: 700, color: 'var(--text-muted)', marginBottom: '6px' }}>
                  Proyecto Asociado
                </label>
                <input
                  type="text"
                  value={currentProject && currentProject !== '__ALL__' ? currentProject : 'General / Todos'}
                  disabled
                  className="ar-input"
                  style={{ width: '100%', color: 'var(--accent-cyan)', fontWeight: 700 }}
                />
              </div>

              <div className="ar-toolbar" style={{ marginTop: '6px' }}>
                <button
                  type="button"
                  onClick={() => setIsUploadOpen(false)}
                  className="ar-btn ar-btn-secondary"
                  style={{ flex: 1 }}
                >
                  Cancelar
                </button>
                <button
                  type="submit"
                  disabled={uploading || !selectedFile}
                  className="ar-btn ar-btn-primary"
                  style={{ flex: 1 }}
                >
                  {uploading && <ActionSpinner />}
                  {uploading ? 'Publicando...' : 'Guardar y Publicar'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
};
