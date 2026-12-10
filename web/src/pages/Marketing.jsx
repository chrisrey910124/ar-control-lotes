import React, { useState, useEffect } from 'react';
import { PlusIcon, XIcon } from '../components/Icons';
import { ActionSpinner } from '../components/UIPrimitives';

export const Marketing = ({ currentProject }) => {
  const [selectedCategory, setSelectedCategory] = useState(() => {
    try { return sessionStorage.getItem('ar_marketing_cat') || 'all'; } catch { return 'all'; }
  });
  const [mediaList, setMediaList] = useState([
    {
      id: 1,
      title: 'Brochure Comercial Oficial 2026',
      category: 'brochure',
      project: 'Residencial Campestre Los Encinos',
      type: 'PDF',
      size: '14.2 MB',
      date: '15 Oct 2026',
      thumbnail: '📖',
      url: '#'
    },
    {
      id: 2,
      title: 'Render 3D Ingreso Principal y Amenidades',
      category: 'render',
      project: 'Residencial Campestre Los Encinos',
      type: 'PNG / HD',
      size: '8.5 MB',
      date: '14 Oct 2026',
      thumbnail: '🖼️',
      url: '#'
    },
    {
      id: 3,
      title: 'Flyer Publicitario Preventa Fase 1',
      category: 'flyer',
      project: 'Torres del Sol',
      type: 'JPG',
      size: '4.1 MB',
      date: '12 Oct 2026',
      thumbnail: '📄',
      url: '#'
    },
    {
      id: 4,
      title: 'Video Recorrido Aéreo con Dron (4K)',
      category: 'video',
      project: 'Residencial Las Palmas',
      type: 'MP4',
      size: '128.0 MB',
      date: '10 Oct 2026',
      thumbnail: '🎬',
      url: '#'
    },
    {
      id: 5,
      title: 'Plano Topográfico General Autocad/PDF',
      category: 'plano',
      project: 'Residencial Campestre Los Encinos',
      type: 'PDF',
      size: '22.0 MB',
      date: '08 Oct 2026',
      thumbnail: '🗺️',
      url: '#'
    }
  ]);

  const [isUploadOpen, setIsUploadOpen] = useState(false);
  const [newTitle, setNewTitle] = useState('');
  const [newCategory, setNewCategory] = useState('flyer');
  const [uploading, setUploading] = useState(false);
  const [toast, setToast] = useState(null);

  useEffect(() => {
    try { sessionStorage.setItem('ar_marketing_cat', selectedCategory); } catch { /* ignore */ }
  }, [selectedCategory]);

  const notify = (msg) => {
    setToast(msg);
    setTimeout(() => setToast(null), 3200);
  };

  const filteredMedia = mediaList.filter(item => {
    const matchesProject = !currentProject || item.project === currentProject;
    const matchesCategory = selectedCategory === 'all' || item.category === selectedCategory;
    return matchesProject && matchesCategory;
  });

  const handleUpload = async (e) => {
    e.preventDefault();
    if (!newTitle.trim() || uploading) return;
    setUploading(true);
    try {
      await new Promise(resolve => setTimeout(resolve, 120));
      const newItem = {
        id: Date.now(),
        title: newTitle.trim(),
        category: newCategory,
        project: currentProject || 'Residencial Campestre Los Encinos',
        type: 'PDF/IMG',
        size: '5.0 MB',
        date: new Date().toLocaleDateString('es-MX'),
        thumbnail: newCategory === 'video' ? '🎬' : newCategory === 'render' ? '🖼️' : '📄',
        url: '#'
      };
      setMediaList(prev => [newItem, ...prev]);
      setNewTitle('');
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
        marginBottom: '22px',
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
              <span>{item.thumbnail}</span>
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
                <button
                  type="button"
                  onClick={() => notify(`Descargando archivo oficial: "${item.title}" (${item.size})`)}
                  className="ar-btn ar-btn-sm ar-btn-outline-cyan"
                  style={{ flex: 1 }}
                >
                  Descargar
                </button>
                <button
                  type="button"
                  onClick={() => notify(`Enlace de marketing copiado para: ${item.title}`)}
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
          <p style={{ fontSize: '13px', margin: 0 }}>
            Selecciona otra categoría o sube un nuevo archivo usando el botón superior.
          </p>
        </div>
      )}

      {/* Upload Modal */}
      {isUploadOpen && (
        <div className="ar-modal-backdrop">
          <div className="ar-card ar-modal-panel" style={{
            border: '1px solid var(--accent-cyan)',
            maxWidth: '500px',
            padding: '26px'
          }}>
            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '18px' }}>
              <h2 style={{ fontSize: '19px', fontWeight: 800, color: 'var(--text-main)', margin: 0 }}>
                Subir Nuevo Material Multimedia
              </h2>
              <button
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
                <input
                  type="text"
                  value={newTitle}
                  onChange={(e) => setNewTitle(e.target.value)}
                  placeholder="Ej. Brochure Lote Fases 2 y 3"
                  required
                  className="ar-input"
                  style={{ width: '100%' }}
                />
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
                  Proyecto Asociado
                </label>
                <input
                  type="text"
                  value={currentProject}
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
                  disabled={uploading}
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
