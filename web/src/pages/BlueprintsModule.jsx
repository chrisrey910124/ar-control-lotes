import React, { useState, useEffect, useRef } from 'react';
import { ErpService } from '../lib/erpService';
import { DataService } from '../lib/supabaseClient';
import { canUploadBlueprints, isAdminOrSuper } from '../lib/permissions';
import { round2 } from '../lib/financialEngine';
import { EmptyState, ActionSpinner } from '../components/UIPrimitives';
import { CompassIcon, PlusIcon, CheckCircleIcon, MapPinIcon, ShieldLockIcon, XIcon } from '../components/Icons';

function parseDxfPolygons(text) {
  const lines = String(text || '').split(/\r?\n/).map(l => l.trim());
  const polygons = [];
  let inEntities = false;
  for (let i = 0; i < lines.length - 1; i++) {
    if (lines[i] === 'SECTION' && lines[i + 2] === 'ENTITIES') {
      inEntities = true;
    }
    if (inEntities && lines[i] === 'ENDSEC') {
      break;
    }
    if (lines[i] === '0' && lines[i + 1] === 'LWPOLYLINE') {
      const pts = [];
      let j = i + 2;
      let curX = null;
      let layer = 'DEFAULT';
      while (j < lines.length - 1 && lines[j] !== '0') {
        const code = lines[j];
        const val = lines[j + 1];
        if (code === '8') layer = val;
        if (code === '10') curX = parseFloat(val);
        if (code === '20' && curX !== null) {
          const y = parseFloat(val);
          if (Number.isFinite(curX) && Number.isFinite(y)) pts.push([curX, y]);
          curX = null;
        }
        j += 2;
      }
      if (pts.length >= 3) {
        polygons.push({ id: `DXF-${polygons.length + 1}`, label: `Polígono DXF #${polygons.length + 1} (${layer})`, rawPoints: pts });
      }
      i = j - 1;
    }
  }
  return normalizeDetectedPolygons(polygons);
}

function parseGeoJsonPolygons(jsonText) {
  try {
    const parsed = JSON.parse(jsonText);
    const features = parsed?.type === 'FeatureCollection' ? (parsed.features || []) : [parsed];
    const raw = [];
    features.forEach((f, idx) => {
      const geom = f?.geometry || f;
      const ring = geom?.type === 'Polygon'
        ? geom.coordinates?.[0]
        : geom?.type === 'MultiPolygon'
          ? geom.coordinates?.[0]?.[0]
          : null;
      if (Array.isArray(ring) && ring.length >= 3) {
        raw.push({
          id: `GEO-${idx + 1}`,
          label: f?.properties?.name || f?.properties?.lote || `Zona GeoJSON #${idx + 1}`,
          rawPoints: ring.map(c => [Number(c[0]) || 0, Number(c[1]) || 0])
        });
      }
    });
    return normalizeDetectedPolygons(raw);
  } catch {
    return [];
  }
}

function parseSvgPolygons(svgText) {
  try {
    const parser = new DOMParser();
    const doc = parser.parseFromString(svgText, 'image/svg+xml');
    const raw = [];
    doc.querySelectorAll('polygon, polyline').forEach((el, idx) => {
      const ptsAttr = el.getAttribute('points') || '';
      const pts = ptsAttr.trim().split(/[\s]+/).map(pair => {
        const [x, y] = pair.split(',').map(Number);
        return Number.isFinite(x) && Number.isFinite(y) ? [x, y] : null;
      }).filter(Boolean);
      if (pts.length >= 3) {
        raw.push({ id: `SVG-${idx + 1}`, label: el.getAttribute('id') || `Zona SVG #${idx + 1}`, rawPoints: pts });
      }
    });
    doc.querySelectorAll('rect').forEach((el, idx) => {
      const x = Number(el.getAttribute('x')) || 0;
      const y = Number(el.getAttribute('y')) || 0;
      const w = Number(el.getAttribute('width')) || 0;
      const h = Number(el.getAttribute('height')) || 0;
      if (w > 5 && h > 5 && w < 980) {
        raw.push({
          id: `RECT-${idx + 1}`,
          label: el.getAttribute('id') || `Lote SVG #${idx + 1}`,
          rawPoints: [[x, y], [x + w, y], [x + w, y + h], [x, y + h]]
        });
      }
    });
    return normalizeDetectedPolygons(raw);
  } catch {
    return [];
  }
}

function normalizeDetectedPolygons(rawList) {
  if (!rawList.length) return [];
  let minX = Infinity, maxX = -Infinity, minY = Infinity, maxY = -Infinity;
  rawList.forEach(p => {
    p.rawPoints.forEach(([x, y]) => {
      if (x < minX) minX = x;
      if (x > maxX) maxX = x;
      if (y < minY) minY = y;
      if (y > maxY) maxY = y;
    });
  });
  const spanX = Math.max(0.0001, maxX - minX);
  const spanY = Math.max(0.0001, maxY - minY);
  const scale = Math.min(860 / spanX, 520 / spanY);
  return rawList.map(p => ({
    ...p,
    points: p.rawPoints.map(([x, y]) => [
      round2(70 + (x - minX) * scale),
      round2(60 + (y - minY) * scale)
    ])
  }));
}

function computePolygonAreaPx(points) {
  if (!Array.isArray(points) || points.length < 3) return 0;
  let sum = 0;
  for (let i = 0; i < points.length; i++) {
    const [x1, y1] = points[i];
    const [x2, y2] = points[(i + 1) % points.length];
    sum += x1 * y2 - x2 * y1;
  }
  return Math.abs(sum) / 2;
}

export default function BlueprintsModule({ user, projects = [], currentProject, lots = [], onNavigate, onToast }) {
  const canAccess = canUploadBlueprints(user) || isAdminOrSuper(user);
  const [blueprints, setBlueprints] = useState([]);
  const [activeBlueprint, setActiveBlueprint] = useState(null);
  const [detectedPolygons, setDetectedPolygons] = useState([]);
  const [selectedPoly, setSelectedPoly] = useState(null);
  const [tracingPoints, setTracingPoints] = useState([]);
  const [isTracing, setIsTracing] = useState(false);
  const [scaleMetersPerPx, setScaleMetersPerPx] = useState(0.25);
  const [gpsLat, setGpsLat] = useState('');
  const [gpsLng, setGpsLng] = useState('');
  const [targetLotId, setTargetLotId] = useState('');
  const [newLotBlock, setNewLotBlock] = useState('MZA-A');
  const [newLotNum, setNewLotNum] = useState('');
  const [newLotPriceM2, setNewLotPriceM2] = useState('1500');
  const [uploading, setUploading] = useState(false);
  const [linking, setLinking] = useState(false);
  const [localLots, setLocalLots] = useState(lots);
  const svgRef = useRef(null);

  const notify = (msg, type = 'success') => onToast && onToast(msg, type);

  const projectFilterName = currentProject && currentProject !== '__ALL__'
    ? currentProject
    : (projects[0]?.name || 'Desarrollo General');

  const projectLots = localLots.filter(l =>
    !currentProject || currentProject === '__ALL__' || !l.project_name || l.project_name === currentProject
  );

  const loadData = async () => {
    const [bps, allLots] = await Promise.all([
      ErpService.getProjectBlueprints(currentProject === '__ALL__' ? null : projectFilterName),
      DataService.getLots()
    ]);
    setBlueprints(bps);
    setLocalLots(allLots);
    if (!activeBlueprint && bps[0]) {
      setActiveBlueprint(bps[0]);
      setScaleMetersPerPx(Number(bps[0].scale_m_per_px) || 0.25);
    }
    if (!targetLotId && allLots[0]) setTargetLotId(allLots[0].id);
  };

  useEffect(() => {
    loadData();
  }, [currentProject]);

  if (!canAccess) {
    return (
      <div className="ar-card" style={{ padding: '36px 24px', textAlign: 'center', maxWidth: '560px', margin: '30px auto' }}>
        <ShieldLockIcon size={40} color="var(--accent-rose)" />
        <h2 style={{ fontSize: '20px', fontWeight: 800, marginTop: '12px' }}>Acceso Exclusivo Administrativo</h2>
        <p style={{ fontSize: '13px', color: 'var(--text-muted)', marginBottom: '18px' }}>
          Únicamente los roles <strong>SUPERADMIN</strong> y <strong>ADMINISTRADOR</strong> pueden importar planos CAD/PDF y asignar lotes sobre planos maestros.
        </p>
        <button type="button" onClick={() => onNavigate && onNavigate('map')} className="ar-btn ar-btn-primary">
          Ir a Lotificación Visual
        </button>
      </div>
    );
  }

  const handleUploadBlueprint = async (e) => {
    const file = e.target.files?.[0];
    if (!file || uploading) return;
    setUploading(true);
    try {
      const ext = file.name.split('.').pop()?.toLowerCase() || '';
      const isTextVector = ['dxf', 'geojson', 'json', 'svg'].includes(ext);

      let dataUrl = '';
      let parsedPolys = [];

      if (isTextVector) {
        const textContent = await file.text();
        if (ext === 'dxf') parsedPolys = parseDxfPolygons(textContent);
        else if (ext === 'geojson' || ext === 'json') parsedPolys = parseGeoJsonPolygons(textContent);
        else if (ext === 'svg') parsedPolys = parseSvgPolygons(textContent);

        dataUrl = await new Promise((resolve) => {
          const r = new FileReader();
          r.onload = () => resolve(typeof r.result === 'string' ? r.result : '');
          r.readAsDataURL(file);
        });
      } else {
        dataUrl = await new Promise((resolve) => {
          const r = new FileReader();
          r.onload = () => resolve(typeof r.result === 'string' ? r.result : '');
          r.readAsDataURL(file);
        });
      }

      const fileType = ext === 'pdf'
        ? 'PDF'
        : ['dxf', 'dwg'].includes(ext)
          ? `CAD (${ext.toUpperCase()})`
          : ['geojson', 'json'].includes(ext)
            ? 'GeoJSON'
            : ext === 'svg'
              ? 'SVG Vector'
              : 'Plano Imagen';

      const saved = await ErpService.uploadProjectBlueprint({
        projectName: projectFilterName,
        fileName: file.name,
        fileType,
        dataUrl,
        fileBlob: file,
        scaleMetersPerPx: Number(scaleMetersPerPx) || 0.25,
        user
      });

      setActiveBlueprint(saved);
      setDetectedPolygons(parsedPolys);
      setSelectedPoly(parsedPolys[0] || null);

      if (ext === 'dwg' && parsedPolys.length === 0) {
        notify(`Plano DWG "${file.name}" cargado. Exporta a DXF/SVG/GeoJSON o traza los polígonos directamente sobre el lienzo para vincular lotes.`, 'info');
      } else if (parsedPolys.length > 0) {
        notify(`Plano "${file.name}" procesado: ${parsedPolys.length} polígonos cerrados detectados listos para asignar a lotes.`);
      } else {
        notify(`Plano "${file.name}" cargado. Usa el trazado interactivo para delimitar y asignar cada lote.`);
      }
      await loadData();
    } catch (err) {
      notify(`Error al procesar el plano: ${err.message}`, 'error');
    } finally {
      setUploading(false);
      e.target.value = '';
    }
  };

  const handleSvgClick = (e) => {
    if (!isTracing || !svgRef.current) return;
    const rect = svgRef.current.getBoundingClientRect();
    const x = round2(((e.clientX - rect.left) / rect.width) * 1000);
    const y = round2(((e.clientY - rect.top) / rect.height) * 650);
    setTracingPoints(prev => [...prev, [x, y]]);
  };

  const handleFinishTrace = () => {
    if (tracingPoints.length < 3) {
      notify('Marca al menos 3 vértices para cerrar el polígono del lote.', 'error');
      return;
    }
    const newPoly = {
      id: `TRACE-${Date.now().toString().slice(-5)}`,
      label: `Polígono Trazado #${detectedPolygons.length + 1}`,
      points: tracingPoints
    };
    setDetectedPolygons(prev => [...prev, newPoly]);
    setSelectedPoly(newPoly);
    setTracingPoints([]);
    setIsTracing(false);
    notify('Polígono cerrado. Selecciona el lote destino y presiona "Vincular Polígono al Lote".');
  };

  const selectedAreaM2 = selectedPoly
    ? round2(computePolygonAreaPx(selectedPoly.points) * Math.pow(Number(scaleMetersPerPx) || 0.25, 2))
    : 0;

  const handleLinkPolygonToLot = async () => {
    if (!selectedPoly || linking) return;
    setLinking(true);
    try {
      let lotIdToLink = targetLotId;
      if (!lotIdToLink && newLotNum.trim()) {
        const created = await ErpService.createOrUpdateLotSafe({
          lot: {
            project_name: projectFilterName,
            block: newLotBlock || 'MZA-A',
            lot_number: newLotNum.trim(),
            area: selectedAreaM2 || 150,
            price_per_m2: Number(newLotPriceM2) || 1500,
            gps_lat: gpsLat ? Number(gpsLat) : null,
            gps_lng: gpsLng ? Number(gpsLng) : null,
            status: 'disponible'
          },
          user
        });
        if (!created.success) {
          notify(created.error, 'error');
          setLinking(false);
          return;
        }
        lotIdToLink = created.lot.id;
        setNewLotNum('');
      }

      if (!lotIdToLink) {
        notify('Selecciona un lote existente o captura Manzana y Número para crear uno nuevo.', 'error');
        setLinking(false);
        return;
      }

      const geoJson = {
        type: 'Polygon',
        coordinates: [selectedPoly.points],
        gpsCenter: gpsLat && gpsLng ? { lat: Number(gpsLat), lng: Number(gpsLng) } : null
      };

      await ErpService.saveLotPolygon({
        lotId: lotIdToLink,
        polygonGeoJson: geoJson,
        measuredArea: selectedAreaM2,
        user
      });

      notify(`Polígono vinculado al lote (${selectedAreaM2} m²). Ya visible en Lotificación 2D/3D.`);
      await loadData();
    } finally {
      setLinking(false);
    }
  };

  const isPdfBlueprint = activeBlueprint && (
    activeBlueprint.file_type === 'PDF' ||
    String(activeBlueprint.file_name || '').toLowerCase().endsWith('.pdf')
  );
  const isImageBlueprint = activeBlueprint && /\.(png|jpe?g|webp|gif|svg)$/i.test(activeBlueprint.file_name || '');

  return (
    <div style={{ display: 'flex', flexDirection: 'column', gap: '20px', minWidth: 0 }}>
      {/* Header Planos CAD / PDF */}
      <div className="ar-card" style={{ padding: '20px', display: 'flex', justifyContent: 'space-between', alignItems: 'center', flexWrap: 'wrap', gap: '12px' }}>
        <div>
          <div style={{ fontSize: '11px', fontWeight: 800, color: 'var(--accent-cyan)', textTransform: 'uppercase', letterSpacing: '0.8px' }}>
            Módulo Exclusivo SUPERADMIN / ADMINISTRADOR
          </div>
          <h1 style={{ fontSize: '21px', fontWeight: 800, margin: '2px 0', display: 'flex', alignItems: 'center', gap: '8px' }}>
            <CompassIcon size={22} color="var(--accent-cyan)" /> Planos CAD / PDF y Detección de Lotes
          </h1>
          <p style={{ fontSize: '13px', color: 'var(--text-muted)', margin: 0 }}>
            Importa planos maestros (<strong>.pdf, .dxf, .dwg, .geojson, .svg, PNG/JPG</strong>) para <strong>{projectFilterName}</strong>, detecta o traza polígonos y asígnalos directo a lotes.
          </p>
        </div>

        <div className="ar-toolbar">
          <label className="ar-btn ar-btn-primary" style={{ cursor: uploading ? 'not-allowed' : 'pointer' }}>
            {uploading ? <ActionSpinner size={15} /> : <PlusIcon size={16} color="#030712" />}
            {uploading ? 'Procesando Plano...' : 'Importar Plano PDF / CAD'}
            <input
              type="file"
              disabled={uploading}
              accept=".pdf,.dxf,.dwg,.geojson,.json,.svg,image/png,image/jpeg,image/webp"
              onChange={handleUploadBlueprint}
              style={{ display: 'none' }}
            />
          </label>
          <button type="button" onClick={() => onNavigate && onNavigate('map')} className="ar-btn ar-btn-outline-cyan">
            Ver en Mapa 2D/3D
          </button>
        </div>
      </div>

      {/* Selector de Planos Cargados & Calibración */}
      <div className="ar-card" style={{ padding: '16px 20px', display: 'flex', flexWrap: 'wrap', gap: '14px', alignItems: 'flex-end' }}>
        <div style={{ flex: '1 1 240px' }}>
          <label style={{ fontSize: '11px', color: 'var(--text-muted)', display: 'block', marginBottom: '4px' }}>
            Plano Activo del Proyecto ({blueprints.length})
          </label>
          <select
            className="ar-input"
            style={{ width: '100%' }}
            value={activeBlueprint?.id || ''}
            onChange={(e) => {
              const found = blueprints.find(b => b.id === e.target.value) || null;
              setActiveBlueprint(found);
              if (found?.scale_m_per_px) setScaleMetersPerPx(Number(found.scale_m_per_px));
            }}
          >
            {blueprints.length === 0 && <option value="">Sin planos importados aún</option>}
            {blueprints.map(bp => (
              <option key={bp.id} value={bp.id}>{bp.file_name} ({bp.file_type}) — {bp.project_name}</option>
            ))}
          </select>
        </div>

        <div style={{ width: '160px' }}>
          <label style={{ fontSize: '11px', color: 'var(--text-muted)', display: 'block', marginBottom: '4px' }}>
            Escala (m / px)
          </label>
          <input
            type="number"
            step="0.01"
            min="0.01"
            className="ar-input tabular-nums"
            style={{ width: '100%' }}
            value={scaleMetersPerPx}
            onChange={e => setScaleMetersPerPx(Number(e.target.value) || 0.25)}
          />
        </div>

        <div style={{ width: '150px' }}>
          <label style={{ fontSize: '11px', color: 'var(--text-muted)', display: 'block', marginBottom: '4px' }}>
            Latitud GPS (opcional)
          </label>
          <input
            type="text"
            placeholder="25.6866"
            className="ar-input tabular-nums"
            style={{ width: '100%' }}
            value={gpsLat}
            onChange={e => setGpsLat(e.target.value)}
          />
        </div>

        <div style={{ width: '150px' }}>
          <label style={{ fontSize: '11px', color: 'var(--text-muted)', display: 'block', marginBottom: '4px' }}>
            Longitud GPS (opcional)
          </label>
          <input
            type="text"
            placeholder="-100.3161"
            className="ar-input tabular-nums"
            style={{ width: '100%' }}
            value={gpsLng}
            onChange={e => setGpsLng(e.target.value)}
          />
        </div>

        <div className="ar-toolbar">
          {!isTracing ? (
            <button type="button" onClick={() => { setTracingPoints([]); setIsTracing(true); }} className="ar-btn ar-btn-outline-purple">
              <MapPinIcon size={15} /> Trazar Lote Manualmente
            </button>
          ) : (
            <>
              <button type="button" onClick={handleFinishTrace} className="ar-btn ar-btn-success">
                <CheckCircleIcon size={15} /> Cerrar Polígono ({tracingPoints.length} pts)
              </button>
              <button type="button" onClick={() => { setTracingPoints([]); setIsTracing(false); }} className="ar-btn ar-btn-secondary">
                <XIcon size={15} /> Cancelar
              </button>
            </>
          )}
        </div>
      </div>

      {/* Lienzo de Detección y Asignación */}
      {!activeBlueprint && detectedPolygons.length === 0 ? (
        <EmptyState
          title="Importa tu primer plano PDF o CAD"
          description="Sube un plano arquitectónico o de lotificación (.pdf, .dxf, .dwg, .geojson, .svg o imagen HD) para detectar polígonos automáticamente o trazar y asignar lotes."
        />
      ) : (
        <div style={{ display: 'flex', gap: '20px', flexWrap: 'wrap', alignItems: 'flex-start' }}>
          {/* Visor Plano + SVG Overlay */}
          <div className="ar-card" style={{ flex: '2 1 560px', minWidth: 0, padding: '14px', backgroundColor: '#050811' }}>
            <div style={{ fontSize: '12px', fontWeight: 700, color: isTracing ? 'var(--accent-purple)' : 'var(--accent-cyan)', marginBottom: '8px' }}>
              {isTracing
                ? 'MODO TRAZADO ACTIVO: Haz clic sobre cada esquina del lote en el plano y luego presiona "Cerrar Polígono".'
                : `Visor Interactivo (${detectedPolygons.length} polígonos detectados / trazados · ${projectLots.filter(l => l.polygon_geojson).length} lotes vinculados)`}
            </div>

            <div style={{ position: 'relative', width: '100%', aspectRatio: '1000 / 650', borderRadius: '14px', overflow: 'hidden', border: '1px solid #1E293B', backgroundColor: '#070B14' }}>
              {isPdfBlueprint && activeBlueprint?.file_url && (
                <iframe
                  src={activeBlueprint.file_url}
                  title={activeBlueprint.file_name}
                  style={{ position: 'absolute', inset: 0, width: '100%', height: '100%', border: 'none', pointerEvents: isTracing ? 'none' : 'auto', opacity: 0.72 }}
                />
              )}
              {isImageBlueprint && activeBlueprint?.file_url && (
                <img
                  src={activeBlueprint.file_url}
                  alt={activeBlueprint.file_name}
                  style={{ position: 'absolute', inset: 0, width: '100%', height: '100%', objectFit: 'contain', opacity: 0.78 }}
                />
              )}

              <svg
                ref={svgRef}
                viewBox="0 0 1000 650"
                preserveAspectRatio="xMidYMid meet"
                onClick={handleSvgClick}
                style={{ position: 'relative', zIndex: 2, width: '100%', height: '100%', cursor: isTracing ? 'crosshair' : 'default' }}
              >
                {/* Polígonos ya vinculados en el proyecto */}
                {projectLots.filter(l => l.polygon_geojson?.coordinates?.[0]).map(lot => (
                  <polygon
                    key={`linked-${lot.id}`}
                    points={lot.polygon_geojson.coordinates[0].map(c => `${c[0]},${c[1]}`).join(' ')}
                    fill="rgba(0, 255, 127, 0.2)"
                    stroke="#00FF7F"
                    strokeWidth="2"
                  />
                ))}

                {/* Polígonos detectados / trazados en sesión */}
                {detectedPolygons.map(poly => {
                  const active = selectedPoly?.id === poly.id;
                  return (
                    <polygon
                      key={poly.id}
                      points={poly.points.map(c => `${c[0]},${c[1]}`).join(' ')}
                      fill={active ? 'rgba(0, 245, 255, 0.32)' : 'rgba(176, 38, 255, 0.2)'}
                      stroke={active ? '#00F5FF' : '#B026FF'}
                      strokeWidth={active ? 3.5 : 2}
                      onClick={(ev) => {
                        if (isTracing) return;
                        ev.stopPropagation();
                        setSelectedPoly(poly);
                      }}
                      style={{ cursor: 'pointer' }}
                    />
                  );
                })}

                {/* Trazado en curso */}
                {tracingPoints.length > 0 && (
                  <>
                    <polyline
                      points={tracingPoints.map(c => `${c[0]},${c[1]}`).join(' ')}
                      fill="rgba(0, 245, 255, 0.14)"
                      stroke="#00F5FF"
                      strokeWidth="2.5"
                      strokeDasharray="6 4"
                    />
                    {tracingPoints.map((pt, idx) => (
                      <circle key={idx} cx={pt[0]} cy={pt[1]} r="5" fill="#00F5FF" stroke="#030712" strokeWidth="1.5" />
                    ))}
                  </>
                )}
              </svg>
            </div>
          </div>

          {/* Panel de Asignación de Polígono a Lote */}
          <div className="ar-card" style={{ flex: '1 1 320px', minWidth: 0, padding: '20px', display: 'flex', flexDirection: 'column', gap: '14px' }}>
            <h2 style={{ fontSize: '16px', fontWeight: 800, margin: 0 }}>Asignar Polígono a Lote</h2>

            {!selectedPoly ? (
              <p style={{ fontSize: '12.5px', color: 'var(--text-muted)', margin: 0 }}>
                Haz clic en un polígono detectado en el plano o presiona <strong>Trazar Lote Manualmente</strong> para delimitar una zona y vincularla a un lote.
              </p>
            ) : (
              <>
                <div style={{ padding: '12px', borderRadius: '12px', backgroundColor: 'var(--bg-surface)', border: '1px solid rgba(0,245,255,0.35)' }}>
                  <div style={{ fontSize: '11px', color: 'var(--accent-cyan)', fontWeight: 800 }}>POLÍGONO SELECCIONADO</div>
                  <div style={{ fontSize: '14px', fontWeight: 800, marginTop: '2px' }}>{selectedPoly.label}</div>
                  <div className="tabular-nums" style={{ fontSize: '12px', color: 'var(--accent-green)', fontWeight: 700, marginTop: '4px' }}>
                    Superficie estimada por escala: {selectedAreaM2} m² ({selectedPoly.points.length} vértices)
                  </div>
                </div>

                <div>
                  <label style={{ fontSize: '11px', color: 'var(--text-muted)', display: 'block', marginBottom: '4px' }}>
                    Vincular a Lote Existente
                  </label>
                  <select className="ar-input" style={{ width: '100%' }} value={targetLotId} onChange={e => setTargetLotId(e.target.value)}>
                    <option value="">-- Crear lote nuevo abajo --</option>
                    {projectLots.map(l => (
                      <option key={l.id} value={l.id}>
                        {l.block} Lote {l.lot_number} ({l.area || l.area_m2 || 0} m²) {l.polygon_geojson ? '✓' : ''}
                      </option>
                    ))}
                  </select>
                </div>

                {!targetLotId && (
                  <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: '8px', padding: '10px', borderRadius: '12px', backgroundColor: 'var(--bg-input)', border: '1px solid var(--border-subtle)' }}>
                    <div>
                      <label style={{ fontSize: '10px', color: 'var(--text-muted)' }}>Manzana</label>
                      <input className="ar-input" style={{ width: '100%' }} value={newLotBlock} onChange={e => setNewLotBlock(e.target.value)} />
                    </div>
                    <div>
                      <label style={{ fontSize: '10px', color: 'var(--text-muted)' }}>No. Lote</label>
                      <input className="ar-input" style={{ width: '100%' }} placeholder="Ej. 01" value={newLotNum} onChange={e => setNewLotNum(e.target.value)} />
                    </div>
                    <div style={{ gridColumn: '1 / -1' }}>
                      <label style={{ fontSize: '10px', color: 'var(--text-muted)' }}>Precio / m² ($ MXN)</label>
                      <input type="number" className="ar-input tabular-nums" style={{ width: '100%' }} value={newLotPriceM2} onChange={e => setNewLotPriceM2(e.target.value)} />
                    </div>
                  </div>
                )}

                <button
                  type="button"
                  disabled={linking}
                  onClick={handleLinkPolygonToLot}
                  className="ar-btn ar-btn-success"
                  style={{ width: '100%' }}
                >
                  {linking ? <ActionSpinner size={15} /> : <CheckCircleIcon size={16} />}
                  {linking ? 'Vinculando...' : 'Vincular Polígono al Lote'}
                </button>
              </>
            )}
          </div>
        </div>
      )}
    </div>
  );
}
