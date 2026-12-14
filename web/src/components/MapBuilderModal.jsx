import React, { useState, useRef } from 'react';
import { XIcon, CheckCircleIcon, MapIcon, DownloadIcon } from './Icons';
import { ActionSpinner } from './UIPrimitives';
import { ErpService } from '../lib/erpService';
import { round2 } from '../lib/financialEngine';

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

function normalizePointsToCanvas(rawRings = []) {
  const flat = rawRings.flat();
  if (flat.length === 0) return rawRings;
  const xs = flat.map(p => p[0]);
  const ys = flat.map(p => p[1]);
  const minX = Math.min(...xs);
  const maxX = Math.max(...xs);
  const minY = Math.min(...ys);
  const maxY = Math.max(...ys);
  // Si ya está dentro del lienzo 900x540, mantener escala directa
  if (minX >= 0 && maxX <= 920 && minY >= 0 && maxY <= 560 && (maxX - minX) > 20) {
    return rawRings;
  }
  const spanX = Math.max(1e-7, maxX - minX);
  const spanY = Math.max(1e-7, maxY - minY);
  const pad = 40;
  const scale = Math.min((900 - pad * 2) / spanX, (540 - pad * 2) / spanY);
  return rawRings.map(ring =>
    ring.map(([x, y]) => [
      Math.round(pad + (x - minX) * scale),
      Math.round(540 - pad - (y - minY) * scale)
    ])
  );
}

function parseDxfPolylines(text) {
  const lines = String(text || '').split(/\r?\n/).map(s => s.trim());
  const polys = [];
  let current = null;
  let pendingX = null;
  for (let i = 0; i < lines.length - 1; i += 2) {
    const code = lines[i];
    const val = lines[i + 1];
    if (code === '0' && val === 'LWPOLYLINE') {
      if (current && current.length >= 3) polys.push(current);
      current = [];
      pendingX = null;
    } else if (code === '0' && current) {
      if (current.length >= 3) polys.push(current);
      current = null;
    } else if (current && code === '10') {
      pendingX = parseFloat(val);
    } else if (current && code === '20' && pendingX != null) {
      const y = parseFloat(val);
      if (Number.isFinite(pendingX) && Number.isFinite(y)) {
        current.push([pendingX, y]);
      }
      pendingX = null;
    }
  }
  if (current && current.length >= 3) polys.push(current);
  return polys;
}

export function MapBuilderModal({ isOpen, onClose, projectName, currentProject, lots = [], user, onSaved, onToast }) {
  const activeProjectName = projectName || currentProject || 'Proyecto sin nombre';
  const [blueprintUrl, setBlueprintUrl] = useState(null);
  const [blueprintType, setBlueprintType] = useState('image'); // 'image' | 'pdf' | 'svg'
  const [fileName, setFileName] = useState('');
  const [scaleMetersPerPx, setScaleMetersPerPx] = useState(0.25);
  const [zoom, setZoom] = useState(1);
  const [points, setPoints] = useState([]);
  const [selectedLotId, setSelectedLotId] = useState(lots?.[0]?.id || '');
  const [originLat, setOriginLat] = useState('');
  const [originLng, setOriginLng] = useState('');
  const [saving, setSaving] = useState(false);
  const svgRef = useRef(null);

  if (!isOpen) return null;

  const measuredAreaM2 = calculatePolygonAreaM2(points, scaleMetersPerPx);

  const handleGeometryOrBlueprintUpload = async (e) => {
    const file = e.target.files?.[0];
    if (!file) return;
    const lower = file.name.toLowerCase();
    setFileName(file.name);

    // 1. GeoJSON / JSON de polígonos
    if (lower.endsWith('.geojson') || lower.endsWith('.json')) {
      const txt = await file.text();
      try {
        const gj = JSON.parse(txt);
        const features = gj.type === 'FeatureCollection' ? (gj.features || []) : [gj];
        const rings = features
          .map(f => (f.geometry || f)?.coordinates?.[0])
          .filter(r => Array.isArray(r) && r.length >= 3);
        const normalized = normalizePointsToCanvas(rings);
        if (normalized[0]) {
          setPoints(normalized[0].map(([x, y]) => ({ x: Math.round(x), y: Math.round(y) })));
          onToast && onToast(`GeoJSON cargado: ${normalized[0].length} vértices listos para vincular al lote.`, 'success');
        } else {
          onToast && onToast('El archivo GeoJSON no contiene polígonos válidos.', 'error');
        }
      } catch {
        onToast && onToast('Error al leer archivo GeoJSON/JSON.', 'error');
      }
      e.target.value = '';
      return;
    }

    // 2. DXF (CAD LWPOLYLINE)
    if (lower.endsWith('.dxf')) {
      const txt = await file.text();
      const polys = parseDxfPolylines(txt);
      if (polys.length > 0) {
        const normalized = normalizePointsToCanvas(polys);
        setPoints(normalized[0].map(([x, y]) => ({ x: Math.round(x), y: Math.round(y) })));
        onToast && onToast(`DXF CAD leído (${polys.length} polilíneas detectadas). Ajusta escala y vincula al lote.`, 'success');
      } else {
        onToast && onToast('No se detectaron polilíneas cerradas (LWPOLYLINE) en el DXF.', 'info');
      }
      e.target.value = '';
      return;
    }

    // 3. CSV de vértices (x,y)
    if (lower.endsWith('.csv')) {
      const txt = await file.text();
      const coords = txt.split(/\r?\n/).map(line => {
        const cols = line.split(',').map(Number);
        return cols.length >= 2 && Number.isFinite(cols[0]) && Number.isFinite(cols[1]) ? [cols[0], cols[1]] : null;
      }).filter(Boolean);
      if (coords.length >= 3) {
        const normalized = normalizePointsToCanvas([coords]);
        setPoints(normalized[0].map(([x, y]) => ({ x: Math.round(x), y: Math.round(y) })));
        onToast && onToast(`CSV cargado con ${coords.length} vértices.`, 'success');
      } else {
        onToast && onToast('El CSV debe contener al menos 3 filas numéricas x,y.', 'error');
      }
      e.target.value = '';
      return;
    }

    // 4. SVG / PNG / JPG / WebP / PDF como fondo trazable
    const isPdf = file.type === 'application/pdf' || lower.endsWith('.pdf');
    setBlueprintType(isPdf ? 'pdf' : 'image');

    const reader = new FileReader();
    reader.onload = async () => {
      const dataUrl = reader.result;
      setBlueprintUrl(dataUrl);
      await ErpService.uploadProjectBlueprint({
        projectName: activeProjectName,
        fileName: file.name,
        fileType: isPdf ? 'PDF' : lower.endsWith('.svg') ? 'SVG' : 'IMAGE',
        dataUrl,
        fileBlob: file,
        scaleMetersPerPx,
        user
      });
      onToast && onToast(`Plano "${file.name}" cargado en el editor visual.`, 'success');
    };
    reader.readAsDataURL(file);
    e.target.value = '';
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
      onToast && onToast('Dibuja o importa al menos 3 vértices y selecciona un lote.', 'error');
      return;
    }
    setSaving(true);
    try {
      const geoJson = {
        type: 'Polygon',
        coordinates: [[...points.map(p => [p.x, p.y]), [points[0].x, points[0].y]]],
        scale_m_per_px: scaleMetersPerPx,
        origin_gps: originLat && originLng ? { lat: Number(originLat), lng: Number(originLng) } : null,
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

  const handleExportGeoJson = () => {
    const fc = {
      type: 'FeatureCollection',
      project: activeProjectName,
      features: lots.filter(l => l.polygon_geojson?.coordinates?.[0]).map(l => ({
        type: 'Feature',
        properties: {
          id: l.id,
          block: l.block,
          lot_number: l.lot_number,
          area_m2: l.area || l.area_m2 || 0,
          status: l.status
        },
        geometry: l.polygon_geojson
      }))
    };
    const blob = new Blob([JSON.stringify(fc, null, 2)], { type: 'application/geo+json' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `${activeProjectName.replace(/[^a-z0-9]/gi, '_')}_lotificacion.geojson`;
    document.body.appendChild(a);
    a.click();
    a.remove();
    setTimeout(() => URL.revokeObjectURL(url), 1000);
    onToast && onToast('GeoJSON exportado correctamente.', 'success');
  };

  return (
    <div className="ar-modal-backdrop" onClick={onClose}>
      <div
        className="ar-card ar-modal-panel"
        onClick={(e) => e.stopPropagation()}
        style={{ maxWidth: '1200px', display: 'flex', flexDirection: 'column', overflow: 'hidden', border: '1px solid var(--accent-purple)' }}
      >
        <div style={{ padding: '16px 24px', borderBottom: '1px solid var(--border-subtle)', display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: '12px' }}>
          <div style={{ display: 'flex', alignItems: 'center', gap: '10px', minWidth: 0 }}>
            <MapIcon size={22} color="var(--accent-purple)" />
            <div style={{ minWidth: 0 }}>
              <div style={{ fontSize: '11px', fontWeight: 800, color: 'var(--accent-purple)', textTransform: 'uppercase' }}>
                MAP BUILDER • PLANOS, DXF, GEOJSON, SVG & POLÍGONOS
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

        <div style={{
          padding: '12px 24px', borderBottom: '1px solid var(--border-subtle)',
          backgroundColor: 'var(--bg-surface)', display: 'flex', flexWrap: 'wrap', gap: '12px', alignItems: 'center', justifyContent: 'space-between'
        }}>
          <div className="ar-toolbar">
            <label className="ar-btn ar-btn-sm ar-btn-outline-purple" style={{ cursor: 'pointer' }}>
              📂 Importar Plano / GeoJSON / DXF / SVG / CSV
              <input
                type="file"
                accept=".png,.jpg,.jpeg,.webp,.pdf,.svg,.geojson,.json,.dxf,.csv,image/*,application/pdf"
                onChange={handleGeometryOrBlueprintUpload}
                style={{ display: 'none' }}
              />
            </label>

            <button type="button" onClick={handleExportGeoJson} className="ar-btn ar-btn-sm ar-btn-outline-cyan">
              <DownloadIcon size={13} /> Exportar GeoJSON
            </button>

            <div style={{ display: 'flex', alignItems: 'center', gap: '6px' }}>
              <span style={{ fontSize: '12px', color: 'var(--text-muted)' }}>Escala (m/px):</span>
              <input
                type="number" step="0.05" min="0.01" value={scaleMetersPerPx}
                onChange={(e) => setScaleMetersPerPx(Number(e.target.value) || 0.25)}
                className="ar-input tabular-nums" style={{ width: '80px', padding: '5px 8px', minHeight: '34px' }}
              />
            </div>

            <div style={{ display: 'flex', alignItems: 'center', gap: '6px' }}>
              <span style={{ fontSize: '12px', color: 'var(--text-muted)' }}>Vincular Lote:</span>
              <select className="ar-input" style={{ padding: '6px 10px', minHeight: '34px' }} value={selectedLotId} onChange={(e) => setSelectedLotId(e.target.value)}>
                {lots.length === 0 && <option value="">Sin lotes en el proyecto</option>}
                {lots.map(l => (
                  <option key={l.id} value={l.id}>{l.block} Lote {l.lot_number} ({l.area || l.area_m2 || 0} m²)</option>
                ))}
              </select>
            </div>
          </div>

          <div className="ar-toolbar">
            <span className="tabular-nums" style={{ fontSize: '12px', fontWeight: 800, color: 'var(--accent-cyan)', padding: '6px 10px', borderRadius: '8px', border: '1px solid var(--border-glow)' }}>
              Área Medida: {measuredAreaM2} m² ({points.length} vértices)
            </span>
            <button type="button" onClick={() => setPoints(prev => prev.slice(0, -1))} className="ar-btn ar-btn-sm ar-btn-secondary">
              Deshacer Punto
            </button>
            <button type="button" onClick={() => setPoints([])} className="ar-btn ar-btn-sm ar-btn-danger">
              Limpiar
            </button>
          </div>
        </div>

        <div style={{ padding: '8px 24px', borderBottom: '1px solid var(--border-subtle)', display: 'flex', gap: '10px', flexWrap: 'wrap', alignItems: 'center', fontSize: '12px' }}>
          <span style={{ color: 'var(--text-muted)', fontWeight: 700 }}>Origen GPS opcional:</span>
          <input type="number" step="any" placeholder="Latitud" value={originLat} onChange={e => setOriginLat(e.target.value)} className="ar-input tabular-nums" style={{ width: '130px', minHeight: '32px', padding: '4px 8px' }} />
          <input type="number" step="any" placeholder="Longitud" value={originLng} onChange={e => setOriginLng(e.target.value)} className="ar-input tabular-nums" style={{ width: '130px', minHeight: '32px', padding: '4px 8px' }} />
        </div>

        <div style={{ flex: 1, overflow: 'auto', padding: '16px', backgroundColor: '#050811', position: 'relative', minHeight: '300px' }}>
          <div className="ar-toolbar" style={{ marginBottom: '10px' }}>
            <button type="button" onClick={() => setZoom(z => Math.max(0.5, z - 0.15))} className="ar-btn ar-btn-sm ar-btn-secondary">-</button>
            <span className="tabular-nums" style={{ fontSize: '12px', color: '#E2E8F0' }}>{Math.round(zoom * 100)}%</span>
            <button type="button" onClick={() => setZoom(z => Math.min(2.5, z + 0.15))} className="ar-btn ar-btn-sm ar-btn-secondary">+</button>
            <span style={{ fontSize: '12px', color: '#94A3B8', marginLeft: '6px' }}>
              Haz clic sobre el plano o importa un archivo GeoJSON / DXF / CSV / SVG para digitalizar los polígonos.
            </span>
          </div>

          <div style={{ position: 'relative', width: `${900 * zoom}px`, height: `${540 * zoom}px`, border: '1px solid #1E293B', borderRadius: '10px', overflow: 'hidden', backgroundColor: '#0B1120' }}>
            {blueprintUrl && blueprintType === 'image' && (
              <img src={blueprintUrl} alt="Plano maestro" style={{ position: 'absolute', inset: 0, width: '100%', height: '100%', objectFit: 'contain', pointerEvents: 'none' }} />
            )}
            {blueprintUrl && blueprintType === 'pdf' && (
              <iframe src={blueprintUrl} title="Plano PDF" style={{ position: 'absolute', inset: 0, width: '100%', height: '100%', border: 'none', pointerEvents: 'none', opacity: 0.75 }} />
            )}

            <svg
              ref={svgRef}
              onClick={handleCanvasClick}
              width={900 * zoom}
              height={540 * zoom}
              viewBox="0 0 900 540"
              preserveAspectRatio="xMidYMid meet"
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
                <polygon points={points.map(p => `${p.x},${p.y}`).join(' ')} fill="rgba(0, 245, 255, 0.25)" stroke="#00F5FF" strokeWidth="2.5" />
              )}
              {points.map((p, idx) => (
                <circle key={idx} cx={p.x} cy={p.y} r="4.5" fill="#FFB800" stroke="#030712" strokeWidth="1.5" />
              ))}
            </svg>
          </div>
        </div>

        <div className="ar-toolbar" style={{ padding: '14px 24px', borderTop: '1px solid var(--border-subtle)', justifyContent: 'flex-end' }}>
          <button type="button" onClick={onClose} className="ar-btn ar-btn-secondary">Cerrar</button>
          <button type="button" disabled={saving || points.length < 3 || !selectedLotId} onClick={handleSavePolygon} className="ar-btn ar-btn-success">
            {saving ? <ActionSpinner /> : <CheckCircleIcon size={16} />}
            {saving ? 'Guardando...' : 'Guardar Polígono en Lote'}
          </button>
        </div>
      </div>
    </div>
  );
}
