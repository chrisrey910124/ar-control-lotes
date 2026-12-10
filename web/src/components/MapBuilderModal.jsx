import React, { useState, useRef } from 'react';
import { XIcon, CheckCircleIcon, MapIcon } from './Icons';
import { ActionSpinner } from './UIPrimitives';
import { ErpService } from '../lib/erpService';
import { round2 } from '../lib/financialEngine';

/**
 * Fórmula de Shoelace para área de polígono en coordenadas píxel * escala²
 */
function calculatePolygonAreaM2(points, metersPerPx) {
  if (!points || points.length < 3) return 0;
  let sum = 0;
  for (let i = 0; i < points.length; i++) {
    const p1 = points[i];
    const p2 = points[(i + 1) % points.length];
    sum += (p1.x * p2.y) - (p2.x * p1.y);
  }
  const pxArea = Math.abs(sum) / 2;
  return round2(pxArea * metersPerPx * metersPerPx);
}

export function MapBuilderModal({ isOpen, onClose, projectName, currentProject, lots = [], user, onSaved, onToast }) {
  const activeProjectName = projectName || currentProject || 'Residencial Campestre Los Encinos';
  const [blueprintUrl, setBlueprintUrl] = useState(null);
  const [blueprintType, setBlueprintType] = useState('image'); // 'image' | 'pdf'
  const [fileName, setFileName] = useState('');
  const [scaleMetersPerPx, setScaleMetersPerPx] = useState(0.25);
  const [zoom, setZoom] = useState(1);
  const [points, setPoints] = useState([]);
  const [selectedLotId, setSelectedLotId] = useState(lots?.[0]?.id || '');
  const [saving, setSaving] = useState(false);
  const svgRef = useRef(null);

  if (!isOpen) return null;

  const measuredAreaM2 = calculatePolygonAreaM2(points, scaleMetersPerPx);

  const handleFileUpload = async (e) => {
    const file = e.target.files?.[0];
    if (!file) return;
    const isPdf = file.type === 'application/pdf' || file.name.toLowerCase().endsWith('.pdf');
    setFileName(file.name);
    setBlueprintType(isPdf ? 'pdf' : 'image');

    const reader = new FileReader();
    reader.onload = async () => {
      const dataUrl = reader.result;
      setBlueprintUrl(dataUrl);
      await ErpService.uploadProjectBlueprint({
        projectName: activeProjectName,
        fileName: file.name,
        fileType: isPdf ? 'PDF' : 'IMAGE',
        dataUrl,
        fileBlob: file,
        scaleMetersPerPx,
        user
      });
      onToast && onToast(`Plano "${file.name}" cargado en el editor visual.`, 'success');
    };
    reader.readAsDataURL(file);
  };

  const handleCanvasClick = (e) => {
    if (!svgRef.current) return;
    const rect = svgRef.current.getBoundingClientRect();
    const x = Math.round((e.clientX - rect.left) / zoom);
    const y = Math.round((e.clientY - rect.top) / zoom);
    setPoints(prev => [...prev, { x, y }]);
  };

  const handleSavePolygon = async () => {
    if (saving) return;
    if (!selectedLotId || points.length < 3) {
      onToast && onToast('Dibuja al menos 3 vértices sobre el plano y selecciona un lote.', 'error');
      return;
    }
    setSaving(true);
    try {
      const geoJson = {
        type: 'Polygon',
        coordinates: [[...points.map(p => [p.x, p.y]), [points[0].x, points[0].y]]],
        scale_m_per_px: scaleMetersPerPx,
        blueprint_file: fileName || 'plano_base'
      };
      const updatedLots = await ErpService.saveLotPolygon({
        lotId: selectedLotId,
        polygonGeoJson: geoJson,
        measuredArea: measuredAreaM2,
        user
      });
      setPoints([]);
      onToast && onToast(`Polígono vinculado al lote (${measuredAreaM2} m² aprox).`, 'success');
      onSaved && onSaved(updatedLots);
    } finally {
      setSaving(false);
    }
  };

  return (
    <div className="ar-modal-backdrop" onClick={onClose}>
      <div
        className="ar-card ar-modal-panel"
        onClick={(e) => e.stopPropagation()}
        style={{
          maxWidth: '1200px',
          display: 'flex', flexDirection: 'column', overflow: 'hidden',
          border: '1px solid var(--accent-purple)'
        }}
      >
        {/* Header */}
        <div style={{
          padding: '16px 24px', borderBottom: '1px solid var(--border-subtle)',
          display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: '12px'
        }}>
          <div style={{ display: 'flex', alignItems: 'center', gap: '10px', minWidth: 0 }}>
            <MapIcon size={22} color="var(--accent-purple)" />
            <div style={{ minWidth: 0 }}>
              <div style={{ fontSize: '11px', fontWeight: 800, color: 'var(--accent-purple)', textTransform: 'uppercase' }}>
                MAP BUILDER • EDITOR DE PLANOS Y POLÍGONOS
              </div>
              <h2 style={{ fontSize: '18px', fontWeight: 800, color: 'var(--text-main)', margin: 0 }}>
                Digitalización de Lotificación — {activeProjectName}
              </h2>
            </div>
          </div>
          <button type="button" onClick={onClose} aria-label="Cerrar editor" className="ar-btn ar-btn-sm ar-btn-secondary" style={{ width: '36px', padding: 0 }}>
            <XIcon size={20} />
          </button>
        </div>

        {/* Toolbar */}
        <div style={{
          padding: '12px 24px', borderBottom: '1px solid var(--border-subtle)',
          backgroundColor: 'var(--bg-surface)', display: 'flex', flexWrap: 'wrap',
          gap: '12px', alignItems: 'center', justifyContent: 'space-between'
        }}>
          <div className="ar-toolbar">
            <label className="ar-btn ar-btn-sm ar-btn-outline-purple" style={{ cursor: 'pointer' }}>
              📂 Subir Plano (PNG / JPG / WebP / PDF)
              <input type="file" accept="image/png,image/jpeg,image/webp,application/pdf" onChange={handleFileUpload} style={{ display: 'none' }} />
            </label>

            <div style={{ display: 'flex', alignItems: 'center', gap: '6px' }}>
              <span style={{ fontSize: '12px', color: 'var(--text-muted)' }}>Escala (m/px):</span>
              <input
                type="number"
                step="0.05"
                min="0.01"
                value={scaleMetersPerPx}
                onChange={(e) => setScaleMetersPerPx(Number(e.target.value) || 0.25)}
                className="ar-input tabular-nums"
                style={{ width: '80px', padding: '5px 8px', minHeight: '34px' }}
              />
            </div>

            <div style={{ display: 'flex', alignItems: 'center', gap: '6px' }}>
              <span style={{ fontSize: '12px', color: 'var(--text-muted)' }}>Vincular Lote:</span>
              <select
                className="ar-input"
                style={{ padding: '6px 10px', minHeight: '34px' }}
                value={selectedLotId}
                onChange={(e) => setSelectedLotId(e.target.value)}
              >
                {lots.map(l => (
                  <option key={l.id} value={l.id}>
                    {l.block} Lote {l.lot_number} ({l.area} m²)
                  </option>
                ))}
              </select>
            </div>
          </div>

          <div className="ar-toolbar">
            <span className="tabular-nums" style={{ fontSize: '12px', fontWeight: 800, color: 'var(--accent-cyan)', padding: '6px 10px', borderRadius: '8px', border: '1px solid var(--border-glow)' }}>
              Área Medida: {measuredAreaM2} m² ({points.length} vértices)
            </span>
            <button
              type="button"
              onClick={() => setPoints(prev => prev.slice(0, -1))}
              className="ar-btn ar-btn-sm ar-btn-secondary"
            >
              Deshacer Punto
            </button>
            <button
              type="button"
              onClick={() => setPoints([])}
              className="ar-btn ar-btn-sm ar-btn-danger"
            >
              Limpiar
            </button>
          </div>
        </div>

        {/* Drawing Area */}
        <div style={{ flex: 1, overflow: 'auto', padding: '16px', backgroundColor: '#050811', position: 'relative', minHeight: '300px' }}>
          <div className="ar-toolbar" style={{ marginBottom: '10px' }}>
            <button type="button" onClick={() => setZoom(z => Math.max(0.5, z - 0.15))} className="ar-btn ar-btn-sm ar-btn-secondary">-</button>
            <span className="tabular-nums" style={{ fontSize: '12px', color: '#E2E8F0' }}>{Math.round(zoom * 100)}%</span>
            <button type="button" onClick={() => setZoom(z => Math.min(2.5, z + 0.15))} className="ar-btn ar-btn-sm ar-btn-secondary">+</button>
            <span style={{ fontSize: '12px', color: '#94A3B8', marginLeft: '6px' }}>
              Haz clic sobre el plano para trazar los vértices del polígono del lote seleccionado.
            </span>
          </div>

          <div style={{ position: 'relative', width: `${900 * zoom}px`, height: `${540 * zoom}px`, border: '1px solid #1E293B', borderRadius: '10px', overflow: 'hidden', backgroundColor: '#0B1120' }}>
            {blueprintUrl && blueprintType === 'image' && (
              <img
                src={blueprintUrl}
                alt="Plano maestro"
                style={{ position: 'absolute', inset: 0, width: '100%', height: '100%', objectFit: 'contain', pointerEvents: 'none' }}
              />
            )}
            {blueprintUrl && blueprintType === 'pdf' && (
              <iframe
                src={blueprintUrl}
                title="Plano PDF"
                style={{ position: 'absolute', inset: 0, width: '100%', height: '100%', border: 'none', pointerEvents: 'none', opacity: 0.75 }}
              />
            )}

            <svg
              ref={svgRef}
              onClick={handleCanvasClick}
              width={900 * zoom}
              height={540 * zoom}
              viewBox="0 0 900 540"
              style={{ position: 'absolute', inset: 0, cursor: 'crosshair' }}
            >
              {lots.filter(l => l.polygon_geojson?.coordinates?.[0]).map(l => {
                const pts = l.polygon_geojson.coordinates[0].map(c => `${c[0]},${c[1]}`).join(' ');
                return (
                  <g key={l.id}>
                    <polygon points={pts} fill="rgba(0, 255, 127, 0.2)" stroke="#00FF7F" strokeWidth="1.8" />
                  </g>
                );
              })}

              {points.length > 0 && (
                <polygon
                  points={points.map(p => `${p.x},${p.y}`).join(' ')}
                  fill="rgba(0, 245, 255, 0.25)"
                  stroke="#00F5FF"
                  strokeWidth="2.5"
                />
              )}
              {points.map((p, idx) => (
                <circle key={idx} cx={p.x} cy={p.y} r="4.5" fill="#FFB800" stroke="#030712" strokeWidth="1.5" />
              ))}
            </svg>
          </div>
        </div>

        {/* Footer */}
        <div className="ar-toolbar" style={{ padding: '14px 24px', borderTop: '1px solid var(--border-subtle)', justifyContent: 'flex-end' }}>
          <button
            type="button"
            onClick={onClose}
            className="ar-btn ar-btn-secondary"
          >
            Cerrar
          </button>
          <button
            type="button"
            disabled={saving || points.length < 3}
            onClick={handleSavePolygon}
            className="ar-btn ar-btn-success"
          >
            {saving ? <ActionSpinner /> : <CheckCircleIcon size={16} />}
            {saving ? 'Guardando...' : 'Guardar Polígono en Lote'}
          </button>
        </div>
      </div>
    </div>
  );
}
