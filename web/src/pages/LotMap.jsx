import React, { useState, useEffect } from 'react';
import { DataService, isSupabaseConfigured } from '../lib/supabaseClient';
import { ErpService } from '../lib/erpService';
import { canEditInterestRate, canPerformAction, hasGerenteScope, MODULES } from '../lib/permissions';
import { calculateAmortization, formatMXN } from '../lib/financialEngine';
import { LOT_STATUS_META, normalizeLotStatus, LotStatusBadge, SkeletonTable, EmptyState, ActionSpinner, ResponsiveActionGroup } from '../components/UIPrimitives';
import { MapIcon, SearchIcon, RefreshIcon, SparklesIcon, XIcon, EyeIcon, CubeIcon, MapPinIcon } from '../components/Icons';
import { QuotationModal } from '../components/QuotationModal';
import { ProjectImporterModal } from '../components/ProjectImporterModal';
import { MapBuilderModal } from '../components/MapBuilderModal';
import { DocumentPreviewModal } from '../components/DocumentPreviewModal';
import { VoiceMicButton } from '../components/VoiceMicButton';
import { parseGeoFileToPolygons } from '../lib/geoParser';

export default function LotMap({ user, onNavigate, currentProject, viewMode: initialMode = 'map', advisorMode = false, onToast }) {
  const savedState = (() => {
    try { return JSON.parse(sessionStorage.getItem('ar_lotmap_state') || '{}'); } catch { return {}; }
  })();

  const [lots, setLots] = useState([]);
  const [projects, setProjects] = useState([]);
  const [clients, setClients] = useState([]);
  const [lotDocs, setLotDocs] = useState([]);
  const [loading, setLoading] = useState(true);
  const [selectedLot, setSelectedLot] = useState(null);
  const [displayMode, setDisplayMode] = useState(savedState.displayMode || initialMode); // 'map' | '3d' | 'table'
  const [filterProject, setFilterProject] = useState(savedState.filterProject || 'ALL');
  const [filterBlock, setFilterBlock] = useState(savedState.filterBlock || 'ALL');
  const [filterStatus, setFilterStatus] = useState(savedState.filterStatus || 'ALL');
  const [searchTerm, setSearchTerm] = useState(savedState.searchTerm || '');
  const [zoomLevel, setZoomLevel] = useState(savedState.zoomLevel || 1);
  const [tiltAngle, setTiltAngle] = useState(savedState.tiltAngle ?? 52);
  const [rotateAngle, setRotateAngle] = useState(savedState.rotateAngle ?? -24);

  const [showReservationModal, setShowReservationModal] = useState(false);
  const [showSaleModal, setShowSaleModal] = useState(false);
  const [showQuotationModal, setShowQuotationModal] = useState(false);
  const [showImporterModal, setShowImporterModal] = useState(false);
  const [showMapBuilderModal, setShowMapBuilderModal] = useState(false);
  const [showCancelModal, setShowCancelModal] = useState(false);
  const [cancelReason, setCancelReason] = useState('');
  const [showPriceModal, setShowPriceModal] = useState(false);
  const [editPriceM2, setEditPriceM2] = useState('');
  const [editPriceReason, setEditPriceReason] = useState('');
  const [showGpsModal, setShowGpsModal] = useState(false);
  const [gpsLatInput, setGpsLatInput] = useState('');
  const [gpsLngInput, setGpsLngInput] = useState('');
  const [gpsBoundariesInput, setGpsBoundariesInput] = useState('');
  const [capturingFieldGps, setCapturingFieldGps] = useState(false);

  const [selectedClientId, setSelectedClientId] = useState('');
  const [reservationClient, setReservationClient] = useState('');
  const [reservationDeposit, setReservationDeposit] = useState(15000);
  const [reservationMethod, setReservationMethod] = useState('TRANSFERENCIA');
  const [reservationRef, setReservationRef] = useState('');
  const [reservationNotes, setReservationNotes] = useState('');
  const [reservationDays, setReservationDays] = useState(7);
  const [linkedQuotationId, setLinkedQuotationId] = useState(null);
  const [geoPolygons, setGeoPolygons] = useState([]);
  const [showGeoOverlay, setShowGeoOverlay] = useState(true);

  const [quoteMonths, setQuoteMonths] = useState(36);
  const [quoteDownPaymentPercent, setQuoteDownPaymentPercent] = useState(20);
  const [quoteInterestRate, setQuoteInterestRate] = useState(12);
  const [saleDiscount, setSaleDiscount] = useState(0);
  const [processingTx, setProcessingTx] = useState(false);
  const [uploadingLotDoc, setUploadingLotDoc] = useState(false);
  const [previewDoc, setPreviewDoc] = useState(null);

  const canReserve = canPerformAction(user, MODULES.RESERVATIONS, 'create');
  const canCancelReserve = canPerformAction(user, MODULES.RESERVATIONS, 'cancel') || hasGerenteScope(user, 'approve_cancellations');
  const canSell = canPerformAction(user, MODULES.SALES, 'create');
  const canQuote = canPerformAction(user, MODULES.QUOTATIONS, 'create');
  const canEditMap = canPerformAction(user, MODULES.STAGES_BLOCKS_MAP, 'edit');
  const canImportLots = canPerformAction(user, MODULES.LOTS_INVENTORY, 'create');
  const canEditRate = canEditInterestRate(user);

  useEffect(() => {
    setDisplayMode(initialMode);
  }, [initialMode]);

  useEffect(() => {
    try {
      sessionStorage.setItem('ar_lotmap_state', JSON.stringify({
        displayMode, filterProject, filterBlock, filterStatus, searchTerm, zoomLevel, tiltAngle, rotateAngle,
        selectedLotId: selectedLot?.id || null
      }));
    } catch { /* ignore */ }
  }, [displayMode, filterProject, filterBlock, filterStatus, searchTerm, zoomLevel, tiltAngle, rotateAngle, selectedLot?.id]);

  useEffect(() => {
    loadData();
    return ErpService.subscribeToLotsAndSalesRealtime(() => {
      DataService.getLots().then(data => {
        if (Array.isArray(data)) {
          setLots(data);
          setSelectedLot(prev => (prev ? (data.find(l => l.id === prev.id) || prev) : null));
        }
      });
    });
  }, []);

  useEffect(() => {
    try {
      const geoKey = `ar_geo_polygons_${currentProject || 'GLOBAL'}`;
      const savedGeo = localStorage.getItem(geoKey);
      setGeoPolygons(savedGeo ? JSON.parse(savedGeo) : []);
    } catch {
      setGeoPolygons([]);
    }
  }, [currentProject]);

  useEffect(() => {
    if (selectedLot?.id) {
      ErpService.getRecordDocuments({ entityType: 'lote', entityId: selectedLot.id }).then(setLotDocs);
    } else {
      setLotDocs([]);
    }
  }, [selectedLot?.id]);

  const loadData = async () => {
    setLoading(true);
    const [lotsData, clientsData, projData] = await Promise.all([
      DataService.getLots(),
      DataService.getClients(),
      DataService.getProjects()
    ]);
    setLots(lotsData || []);
    setClients(clientsData || []);
    setProjects(projData || []);
    if (!selectedLot && savedState.selectedLotId) {
      const restored = (lotsData || []).find(l => l.id === savedState.selectedLotId);
      if (restored) setSelectedLot(restored);
    }
    setLoading(false);
  };

  const notify = (msg, type = 'success') => {
    if (onToast) onToast(msg, type);
  };

  const projectLots = lots.filter(l => {
    if (currentProject && currentProject !== '__ALL__') {
      return !l.project_name || l.project_name === currentProject;
    }
    if (filterProject !== 'ALL') {
      return l.project_name === filterProject;
    }
    return true;
  });

  const projectNamesList = ['ALL', ...Array.from(new Set([
    ...projects.map(p => p.name).filter(Boolean),
    ...lots.map(l => l.project_name).filter(Boolean)
  ]))];

  const activeProjObj = projects.find(p => p.name === (currentProject === '__ALL__' ? (filterProject !== 'ALL' ? filterProject : '') : currentProject)) || projects[0] || null;
  const activeProjGps = activeProjObj && (activeProjObj.gps_lat != null || activeProjObj.latitude != null)
    ? { lat: activeProjObj.gps_lat ?? activeProjObj.latitude, lng: activeProjObj.gps_lng ?? activeProjObj.longitude }
    : null;

  const getLotMapsHref = (lot) => {
    if (!lot) return '';
    const lotProj = projects.find(p => p.name === lot.project_name) || activeProjObj;
    const lat = lot.gps_lat ?? lot.polygon_geojson?.gpsCenter?.lat ?? lotProj?.gps_lat ?? lotProj?.latitude;
    const lng = lot.gps_lng ?? lot.polygon_geojson?.gpsCenter?.lng ?? lotProj?.gps_lng ?? lotProj?.longitude;
    if (lat != null && lng != null && lat !== '' && lng !== '') {
      return `https://www.google.com/maps?q=${lat},${lng}`;
    }
    const query = [lot.project_name || lotProj?.name, lotProj?.location || lotProj?.location_text, `${lot.block || ''} Lote ${lot.lot_number || ''}`]
      .filter(Boolean)
      .join(', ');
    return `https://www.google.com/maps/search/?api=1&query=${encodeURIComponent(query || 'Desarrollo inmobiliario')}`;
  };

  const handleOpenGpsModal = (lot) => {
    if (!lot) return;
    const lotProj = projects.find(p => p.name === lot.project_name) || activeProjObj;
    setGpsLatInput(String(lot.gps_lat ?? lot.polygon_geojson?.gpsCenter?.lat ?? lotProj?.gps_lat ?? ''));
    setGpsLngInput(String(lot.gps_lng ?? lot.polygon_geojson?.gpsCenter?.lng ?? lotProj?.gps_lng ?? ''));
    setGpsBoundariesInput(String(lot.boundaries || lot.boundaries_text || ''));
    setShowGpsModal(true);
  };

  const handleCaptureDeviceGpsForLot = () => {
    if (typeof navigator === 'undefined' || !navigator.geolocation) {
      notify('Geolocalización del navegador no disponible. Captura latitud y longitud manualmente.', 'info');
      return;
    }
    setCapturingFieldGps(true);
    navigator.geolocation.getCurrentPosition(
      (pos) => {
        setCapturingFieldGps(false);
        setGpsLatInput(String(Number(pos.coords.latitude.toFixed(6))));
        setGpsLngInput(String(Number(pos.coords.longitude.toFixed(6))));
        notify(`📍 Coordenadas GPS capturadas (±${Math.round(pos.coords.accuracy || 0)}m). Guarda para confirmar.`);
      },
      (err) => {
        setCapturingFieldGps(false);
        notify(`No se obtuvo GPS automático (${err?.message || 'sin permiso'}). Puedes ingresar coordenadas manuales.`, 'info');
      },
      { enableHighAccuracy: true, timeout: 10000, maximumAge: 0 }
    );
  };

  const handleSaveLotGps = async (e) => {
    e.preventDefault();
    if (!selectedLot) return;
    setProcessingTx(true);
    const res = await ErpService.saveLotGpsDetails({
      lotId: selectedLot.id,
      gps_lat: gpsLatInput,
      gps_lng: gpsLngInput,
      boundaries: gpsBoundariesInput,
      user
    });
    setProcessingTx(false);
    if (!res.success) {
      notify(res.error || 'No se pudieron guardar las coordenadas.', 'error');
      return;
    }
    setLots(res.lots);
    setSelectedLot(res.lot);
    setShowGpsModal(false);
    notify(res.synced
      ? `✅ Ubicación GPS guardada y sincronizada en Lote ${res.lot.block}-${res.lot.lot_number}.`
      : `💾 Ubicación GPS guardada en local (pendiente de nube).`);
  };

  const handleConfirmCancelRelease = async (e) => {
    e.preventDefault();
    if (!selectedLot) return;
    setProcessingTx(true);
    const res = await ErpService.cancelReservationAtomic({
      lotId: selectedLot.id,
      reason: cancelReason,
      user
    });
    setProcessingTx(false);
    if (!res.success) {
      notify(res.error || 'No se pudo cancelar/liberar el lote.', 'error');
      return;
    }
    await loadData();
    const fresh = (await DataService.getLots()).find(l => l.id === selectedLot.id);
    setSelectedLot(fresh || null);
    setCancelReason('');
    setShowCancelModal(false);
    notify(`✅ Lote ${fresh?.block}-${fresh?.lot_number} liberado a DISPONIBLE con bitácora.`);
  };

  const handleConfirmPriceEdit = async (e) => {
    e.preventDefault();
    if (!selectedLot) return;
    setProcessingTx(true);
    const res = await ErpService.updateLotPriceAuthorized({
      lot: selectedLot,
      newPricePerM2: Number(editPriceM2),
      reason: editPriceReason,
      user
    });
    setProcessingTx(false);
    if (!res.success) {
      notify(res.error || 'Error al actualizar precio.', 'error');
      return;
    }
    setLots(res.lots);
    setSelectedLot(res.lots.find(l => l.id === selectedLot.id) || null);
    setEditPriceReason('');
    setShowPriceModal(false);
    notify('✅ Precio actualizado y auditado.');
  };

  const handleConfirmReservation = async (e) => {
    e.preventDefault();
    if (!selectedLot || (!reservationClient.trim() && !selectedClientId)) return;
    setProcessingTx(true);

    const existingClient = clients.find(c => c.id === selectedClientId);
    const clientObj = existingClient || { id: `CLI-${Date.now().toString().slice(-4)}`, full_name: reservationClient.trim() };

    if (!existingClient) {
      const updatedClients = await DataService.addClient({
        full_name: reservationClient.trim(),
        phone: '',
        email: '',
        advisor_name: user?.name || '',
        status: 'Apartado',
        interested_lot: `${selectedLot.block}-${selectedLot.lot_number}`,
        budget: `$${formatMXN(selectedLot.total_price)} MXN`,
        notes: reservationNotes
      });
      setClients(updatedClients);
    }

    const res = await ErpService.createReservationChained({
      lot: selectedLot,
      client: clientObj,
      amount: Number(reservationDeposit) || 10000,
      paymentMethod: reservationMethod,
      bankReference: reservationRef,
      notes: reservationNotes,
      daysValid: Number(reservationDays) || 7,
      user
    });

    setProcessingTx(false);
    if (!res.success) {
      notify(res.error || 'No se pudo completar el apartado.', 'error');
      return;
    }

    await loadData();
    const fresh = (await DataService.getLots()).find(l => l.id === selectedLot.id);
    setSelectedLot(fresh || null);
    setShowReservationModal(false);
    setReservationClient('');
    setReservationRef('');
    setReservationNotes('');
    notify(`✅ Apartado ${res.reservation.folio} registrado (${res.source.toUpperCase()}).`);
  };

  const handleConfirmSale = async (e) => {
    e.preventDefault();
    if (!selectedLot) return;
    setProcessingTx(true);

    const existingClient = clients.find(c => c.id === selectedClientId);
    const clientObj = existingClient || {
      id: `CLI-${Date.now().toString().slice(-4)}`,
      full_name: reservationClient.trim() || selectedLot.client_name || 'Comprador Directo'
    };

    const downAmt = ((selectedLot.total_price - saleDiscount) * quoteDownPaymentPercent) / 100;
    const res = await ErpService.createSaleAtomic({
      lot: selectedLot,
      client: clientObj,
      quotationId: linkedQuotationId,
      discountAmount: saleDiscount,
      downPaymentAmount: downAmt,
      termCount: quoteMonths,
      annualRate: quoteInterestRate,
      frequency: 'MENSUAL',
      user
    });

    setProcessingTx(false);
    if (!res.success) {
      notify(res.error || 'Error al ejecutar create_sale_atomic.', 'error');
      return;
    }

    await loadData();
    const fresh = (await DataService.getLots()).find(l => l.id === selectedLot.id);
    setSelectedLot(fresh || null);
    setShowSaleModal(false);
    notify(`🎉 Venta ${res.sale.folio} formalizada: ${res.installments.length} cuotas y comisión generadas (${res.source.toUpperCase()}).`);
  };

  const blocks = ['ALL', ...Array.from(new Set(projectLots.map(l => l.block).filter(Boolean)))];

  const filteredLots = projectLots.filter(lot => {
    const normStatus = normalizeLotStatus(lot.status);
    const matchesBlock = filterBlock === 'ALL' || lot.block === filterBlock;
    const matchesStatus = filterStatus === 'ALL' || normStatus === filterStatus;
    const q = searchTerm.trim().toLowerCase();
    const matchesSearch = !q ||
      (lot.id || '').toLowerCase().includes(q) ||
      String(lot.lot_number || '').toLowerCase().includes(q) ||
      (lot.block || '').toLowerCase().includes(q) ||
      (lot.client_name || '').toLowerCase().includes(q);
    return matchesBlock && matchesStatus && matchesSearch;
  });

  const getLotCoordinates = (lot, idx) => {
    const num = parseInt(lot.lot_number, 10) || (idx + 1);
    if (lot.block === 'MZA-A') {
      const col = (num - 1) % 5;
      const row = num <= 5 ? 0 : 1;
      return { x: 80 + col * 88, y: 120 + row * 102, width: 78, height: 92 };
    } else if (lot.block === 'MZA-B') {
      const col = (num - 1) % 5;
      const row = num <= 5 ? 0 : 1;
      return { x: 540 + col * 88, y: 120 + row * 102, width: 78, height: 92 };
    }
    const blockNames = blocks.filter(b => b !== 'ALL');
    const bIdx = Math.max(0, blockNames.indexOf(lot.block));
    const col = idx % 6;
    const row = Math.floor(idx / 6);
    return { x: 80 + col * 150, y: 110 + (row + (bIdx > 1 ? 0 : 2)) * 112, width: 132, height: 96 };
  };

  const drawerCalc = selectedLot
    ? calculateAmortization({
        areaM2: selectedLot.area || selectedLot.area_m2 || 0,
        pricePerM2: selectedLot.price_per_m2 || 0,
        listPrice: selectedLot.total_price || 0,
        downPaymentPercent: quoteDownPaymentPercent,
        termCount: quoteMonths,
        annualRate: quoteInterestRate
      })
    : null;

  return (
    <div style={{ maxWidth: '1600px', margin: '0 auto', padding: '24px 20px', color: 'var(--text-main)' }}>
      {/* Header */}
      <div className="ar-section-header" style={{ display: 'flex', flexWrap: 'wrap', justifyContent: 'space-between', alignItems: 'center', gap: '14px', marginBottom: '18px' }}>
        <div>
          <div style={{ display: 'flex', alignItems: 'center', gap: '10px', marginBottom: '4px', flexWrap: 'wrap' }}>
            <MapIcon size={22} color="var(--accent-cyan)" />
            <h1 style={{ fontSize: '24px', fontWeight: 800, margin: 0 }}>Lotificación Visual 2D / 3D e Inventario</h1>
            <span style={{
              backgroundColor: 'rgba(0, 255, 127, 0.12)', color: 'var(--accent-green)',
              border: '1px solid rgba(0,255,127,0.35)', padding: '2px 8px', borderRadius: '6px', fontSize: '11px', fontWeight: 800
            }}>
              {isSupabaseConfigured() ? 'NUBE ACTIVA' : 'MODO LOCAL'}
            </span>
          </div>
          <div style={{ display: 'flex', alignItems: 'center', gap: '12px', flexWrap: 'wrap', fontSize: '13px', color: 'var(--text-muted)' }}>
            <span>
              Desarrollo activo:{' '}
              <strong style={{ color: 'var(--text-main)' }}>
                {currentProject === '__ALL__' ? 'Todos los Desarrollos' : (currentProject || activeProjObj?.name || 'Sin desarrollo seleccionado')}
              </strong>
            </span>
            {activeProjGps && (
              <a
                href={`https://www.google.com/maps?q=${activeProjGps.lat},${activeProjGps.lng}`}
                target="_blank"
                rel="noopener noreferrer"
                className="ar-btn ar-btn-sm ar-btn-outline-cyan"
                style={{ minHeight: '28px', padding: '2px 10px', fontSize: '11px' }}
              >
                <MapPinIcon size={12} /> Google Maps ({activeProjGps.lat}, {activeProjGps.lng})
              </a>
            )}
          </div>
        </div>

        <div className="ar-toolbar">
          <div style={{ display: 'flex', borderRadius: '10px', overflow: 'hidden', border: '1px solid var(--border-subtle)' }}>
            <button
              type="button"
              onClick={() => setDisplayMode('map')}
              className={`ar-btn ar-btn-sm ${displayMode === 'map' ? 'ar-btn-primary' : 'ar-btn-secondary'}`}
              style={{ borderRadius: 0, border: 'none' }}
            >
              Plano 2D
            </button>
            <button
              type="button"
              onClick={() => setDisplayMode('3d')}
              className={`ar-btn ar-btn-sm ${displayMode === '3d' ? 'ar-btn-purple' : 'ar-btn-secondary'}`}
              style={{ borderRadius: 0, border: 'none' }}
            >
              <CubeIcon size={14} /> Vista 3D
            </button>
            <button
              type="button"
              onClick={() => setDisplayMode('table')}
              className={`ar-btn ar-btn-sm ${displayMode === 'table' ? 'ar-btn-primary' : 'ar-btn-secondary'}`}
              style={{ borderRadius: 0, border: 'none' }}
            >
              Tabla
            </button>
          </div>
          <ResponsiveActionGroup
            compact
            maxVisibleMobile={2}
            actions={[
              {
                key: 'refresh',
                label: 'Recargar',
                variant: 'ar-btn-outline-cyan',
                icon: <RefreshIcon size={15} />,
                onClick: loadData
              },
              canImportLots && !advisorMode && {
                key: 'import',
                label: 'Importar Excel / CSV',
                variant: 'ar-btn-outline-green',
                onClick: () => setShowImporterModal(true)
              },
              canEditMap && !advisorMode && {
                key: 'builder',
                label: 'Editor CAD/GeoJSON',
                variant: 'ar-btn-outline-purple',
                onClick: () => setShowMapBuilderModal(true)
              }
            ]}
          />
          <label
            className="ar-btn ar-btn-sm ar-btn-outline-cyan"
            style={{ cursor: 'pointer' }}
            title="Cargar polígonos de mapa desde archivo .kml o .geojson"
          >
            <MapPinIcon size={14} /> KML / GeoJSON
            <input
              type="file"
              accept=".kml,.geojson,.json"
              style={{ display: 'none' }}
              onChange={(e) => {
                const file = e.target.files?.[0];
                if (!file) return;
                const reader = new FileReader();
                reader.onload = () => {
                  const text = typeof reader.result === 'string' ? reader.result : '';
                  const parsed = parseGeoFileToPolygons(text, file.name);
                  if (!parsed.polygons.length) {
                    notify('No se detectaron polígonos válidos en el archivo KML/GeoJSON.', 'error');
                    return;
                  }
                  setGeoPolygons(parsed.polygons);
                  setShowGeoOverlay(true);
                  try {
                    localStorage.setItem(`ar_geo_polygons_${currentProject || 'GLOBAL'}`, JSON.stringify(parsed.polygons));
                  } catch { /* ignore */ }
                  notify(`🗺️ ${parsed.polygons.length} polígonos importados (${parsed.format}).`);
                };
                reader.readAsText(file);
                e.target.value = '';
              }}
            />
          </label>
          {geoPolygons.length > 0 && (
            <button
              type="button"
              onClick={() => setShowGeoOverlay(v => !v)}
              className={`ar-btn ar-btn-sm ${showGeoOverlay ? 'ar-btn-primary' : 'ar-btn-secondary'}`}
            >
              {showGeoOverlay ? `Ocultar Capa KML (${geoPolygons.length})` : `Mostrar Capa KML (${geoPolygons.length})`}
            </button>
          )}
        </div>
      </div>

      {/* Fixed 6-Color Legend & Quick Filters */}
      <div className="ar-card" style={{ padding: '14px 18px', marginBottom: '18px', display: 'flex', flexWrap: 'wrap', gap: '10px', alignItems: 'center', justifyContent: 'space-between' }}>
        <div style={{ display: 'flex', flexWrap: 'wrap', gap: '8px', alignItems: 'center' }}>
          <button
            onClick={() => setFilterStatus('ALL')}
            style={{
              backgroundColor: filterStatus === 'ALL' ? 'var(--accent-cyan)' : 'var(--bg-input)',
              color: filterStatus === 'ALL' ? '#030712' : 'var(--text-muted)',
              border: '1px solid var(--border-subtle)', padding: '6px 12px', borderRadius: '999px', fontSize: '12px', fontWeight: 700, cursor: 'pointer'
            }}
          >
            Todos ({projectLots.length})
          </button>
          {Object.entries(LOT_STATUS_META).map(([key, meta]) => {
            const count = projectLots.filter(l => normalizeLotStatus(l.status) === key).length;
            const active = filterStatus === key;
            return (
              <button
                key={key}
                onClick={() => setFilterStatus(active ? 'ALL' : key)}
                style={{
                  display: 'inline-flex', alignItems: 'center', gap: '6px',
                  backgroundColor: active ? meta.bg : 'var(--bg-input)',
                  color: active ? meta.color : 'var(--text-main)',
                  border: `1px solid ${active ? meta.color : 'var(--border-subtle)'}`,
                  padding: '6px 12px', borderRadius: '999px', fontSize: '12px', fontWeight: 700, cursor: 'pointer'
                }}
              >
                <span style={{ width: '8px', height: '8px', borderRadius: '50%', backgroundColor: meta.color }} />
                {meta.label} (<span className="tabular-nums">{count}</span>)
              </button>
            );
          })}
        </div>

        <div style={{ display: 'flex', flexWrap: 'wrap', gap: '10px', alignItems: 'center' }}>
          {(!currentProject || currentProject === '__ALL__') && projectNamesList.length > 1 && (
            <select className="ar-input" value={filterProject} onChange={(e) => { setFilterProject(e.target.value); setFilterBlock('ALL'); }} style={{ padding: '7px 12px' }}>
              {projectNamesList.map(p => <option key={p} value={p}>{p === 'ALL' ? 'Todos los Desarrollos' : p}</option>)}
            </select>
          )}
          <select className="ar-input" value={filterBlock} onChange={(e) => setFilterBlock(e.target.value)} style={{ padding: '7px 12px' }}>
            {blocks.map(b => <option key={b} value={b}>{b === 'ALL' ? 'Todas las Manzanas' : b}</option>)}
          </select>
          <div className="ar-input-mic-row" style={{ minWidth: '230px', flex: '1 1 230px' }}>
            <SearchIcon size={15} color="var(--text-muted)" />
            <input
              type="text"
              placeholder="Buscar lote o cliente..."
              value={searchTerm}
              onChange={(e) => setSearchTerm(e.target.value)}
            />
            <VoiceMicButton
              onTranscript={(txt) => setSearchTerm(prev => (prev ? `${prev} ${txt}` : txt))}
            />
          </div>
          <div style={{ display: 'flex', alignItems: 'center', gap: '4px' }}>
            <button onClick={() => setZoomLevel(z => Math.max(0.65, Number((z - 0.15).toFixed(2))))} className="ar-input" style={{ padding: '6px 10px', cursor: 'pointer' }}>-</button>
            <span className="tabular-nums" style={{ fontSize: '12px', minWidth: '42px', textAlign: 'center' }}>{Math.round(zoomLevel * 100)}%</span>
            <button onClick={() => setZoomLevel(z => Math.min(1.6, Number((z + 0.15).toFixed(2))))} className="ar-input" style={{ padding: '6px 10px', cursor: 'pointer' }}>+</button>
          </div>
        </div>
      </div>

      {loading ? (
        <SkeletonTable rows={6} />
      ) : projectLots.length === 0 ? (
        <EmptyState
          title="Sin lotes cargados en este desarrollo"
          description="El inventario inicia vacío para garantizar cero datos ficticios. Importa tus lotes desde Excel/CSV o configura polígonos en el Editor."
          actionLabel={canImportLots ? 'Importar Lotes Excel / CSV' : 'Ir a Proyectos'}
          onAction={canImportLots ? () => setShowImporterModal(true) : () => onNavigate('projects')}
        />
      ) : filteredLots.length === 0 ? (
        <EmptyState
          title="No hay lotes coincidentes"
          description="Ajusta el filtro de desarrollo, estatus, manzana o búsqueda."
          actionLabel="Restablecer Filtros"
          onAction={() => { setFilterProject('ALL'); setFilterBlock('ALL'); setFilterStatus('ALL'); setSearchTerm(''); }}
        />
      ) : (
        <div style={{ display: 'flex', gap: '20px', alignItems: 'flex-start', flexWrap: 'wrap', minWidth: 0 }}>
          {displayMode === 'table' ? (
            <div className="ar-card ar-table-scroll" style={{ flex: '2 1 560px', minWidth: 0, padding: '16px' }}>
              <table className="tabular-nums" style={{ width: '100%', borderCollapse: 'collapse', fontSize: '13px' }}>
                <thead>
                  <tr style={{ textAlign: 'left', color: 'var(--text-muted)', borderBottom: '1px solid var(--border-subtle)' }}>
                    <th style={{ padding: '10px' }}>Lote</th>
                    <th style={{ padding: '10px' }}>Proyecto / Etapa</th>
                    <th style={{ padding: '10px' }}>Superficie</th>
                    <th style={{ padding: '10px' }}>Medidas</th>
                    <th style={{ padding: '10px' }}>Precio Total</th>
                    <th style={{ padding: '10px' }}>Estatus</th>
                    <th style={{ padding: '10px' }}>Titular</th>
                  </tr>
                </thead>
                <tbody>
                  {filteredLots.map(lot => {
                    const isSelected = selectedLot?.id === lot.id;
                    return (
                      <tr
                        key={lot.id}
                        onClick={() => setSelectedLot(lot)}
                        style={{
                          borderBottom: '1px solid var(--border-subtle)',
                          cursor: 'pointer',
                          backgroundColor: isSelected ? 'rgba(0, 245, 255, 0.08)' : 'transparent'
                        }}
                      >
                        <td style={{ padding: '10px', fontWeight: 800, color: 'var(--accent-cyan)' }}>{lot.block}-{lot.lot_number}</td>
                        <td style={{ padding: '10px' }}>{lot.project_name || '—'} · {lot.stage || 'Etapa 1'}</td>
                        <td style={{ padding: '10px' }}>{lot.area || lot.area_m2 || 0} m²</td>
                        <td style={{ padding: '10px' }}>{lot.frontage || 0}m × {lot.depth || 0}m</td>
                        <td style={{ padding: '10px', fontWeight: 700 }}>${formatMXN(lot.total_price)}</td>
                        <td style={{ padding: '10px' }}><LotStatusBadge status={lot.status} /></td>
                        <td style={{ padding: '10px', color: 'var(--text-muted)' }}>{lot.client_name || '—'}</td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
          ) : displayMode === '3d' ? (
            <div className="ar-card" style={{ flex: '2 1 560px', minWidth: 0, padding: '16px', overflow: 'hidden', minHeight: '460px', backgroundColor: '#050811' }}>
              <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', flexWrap: 'wrap', gap: '10px', marginBottom: '12px', padding: '10px 14px', borderRadius: '12px', backgroundColor: 'rgba(15,23,42,0.75)', border: '1px solid rgba(176,38,255,0.35)' }}>
                <span style={{ fontSize: '12px', fontWeight: 800, color: '#00F5FF', display: 'inline-flex', alignItems: 'center', gap: '6px' }}>
                  <CubeIcon size={15} /> Maqueta Volumétrica 3D Interactiva ({projectLots.length} lotes reales)
                </span>
                <div style={{ display: 'flex', gap: '14px', alignItems: 'center', flexWrap: 'wrap', fontSize: '11px', color: '#CBD5E1' }}>
                  <label style={{ display: 'flex', alignItems: 'center', gap: '6px' }}>
                    Inclinación ({tiltAngle}°)
                    <input type="range" min="25" max="68" value={tiltAngle} onChange={e => setTiltAngle(Number(e.target.value))} />
                  </label>
                  <label style={{ display: 'flex', alignItems: 'center', gap: '6px' }}>
                    Rotación ({rotateAngle}°)
                    <input type="range" min="-55" max="55" value={rotateAngle} onChange={e => setRotateAngle(Number(e.target.value))} />
                  </label>
                </div>
              </div>

              <div style={{ overflow: 'auto', minHeight: '400px', maxHeight: '66dvh', display: 'flex', justifyContent: 'center', alignItems: 'center', perspective: '1100px' }}>
                <div
                  style={{
                    transform: `scale(${zoomLevel}) rotateX(${tiltAngle}deg) rotateZ(${rotateAngle}deg)`,
                    transformStyle: 'preserve-3d',
                    transition: 'transform 0.25s ease',
                    display: 'grid',
                    gridTemplateColumns: 'repeat(auto-fill, minmax(108px, 1fr))',
                    gap: '14px',
                    width: '880px',
                    padding: '28px',
                    borderRadius: '20px',
                    background: 'radial-gradient(circle at center, #0F172A 0%, #050811 100%)',
                    border: '2px solid rgba(0,245,255,0.28)',
                    boxShadow: '0 26px 60px rgba(0,0,0,0.75)'
                  }}
                >
                  {projectLots.map((lot) => {
                    const statusKey = normalizeLotStatus(lot.status);
                    const meta = LOT_STATUS_META[statusKey] || LOT_STATUS_META.disponible;
                    const isSelected = selectedLot?.id === lot.id;
                    const isFiltered = filteredLots.some(fl => fl.id === lot.id);
                    const extrudeZ = statusKey === 'vendido' ? 22 : statusKey === 'apartado' || statusKey === 'reservado' ? 16 : 10;
                    return (
                      <button
                        key={lot.id}
                        type="button"
                        onClick={() => setSelectedLot(lot)}
                        style={{
                          cursor: 'pointer',
                          opacity: isFiltered ? 1 : 0.25,
                          transform: `translateZ(${isSelected ? extrudeZ + 12 : extrudeZ}px)`,
                          transformStyle: 'preserve-3d',
                          padding: '10px 8px',
                          borderRadius: '10px',
                          backgroundColor: isSelected ? '#172554' : '#0B1120',
                          border: `2px solid ${isSelected ? '#00F5FF' : meta.color}`,
                          boxShadow: `0 ${extrudeZ}px 0 ${meta.color}44, 0 ${extrudeZ + 8}px 16px rgba(0,0,0,0.55)`,
                          color: '#F8FAFC',
                          textAlign: 'center',
                          transition: 'transform 0.2s ease, opacity 0.2s ease'
                        }}
                      >
                        <div style={{ fontSize: '9px', fontWeight: 800, color: meta.color }}>{lot.block}</div>
                        <div style={{ fontSize: '15px', fontWeight: 900, margin: '2px 0' }}>{lot.lot_number}</div>
                        <div className="tabular-nums" style={{ fontSize: '10px', color: '#CBD5E1' }}>{lot.area || lot.area_m2 || 0} m²</div>
                        <div style={{ fontSize: '9px', fontWeight: 700, color: meta.color, marginTop: '3px' }}>{meta.label}</div>
                      </button>
                    );
                  })}
                </div>
              </div>
            </div>
          ) : (
            <div className="ar-card" style={{ flex: '2 1 560px', minWidth: 0, padding: '16px', overflow: 'auto', minHeight: '420px', maxHeight: '72dvh', backgroundColor: '#050811' }}>
              <div style={{ transform: `scale(${zoomLevel})`, transformOrigin: 'top left', transition: 'transform 0.15s ease' }}>
                <svg width="1060" height="680" viewBox="0 0 1060 680" preserveAspectRatio="xMidYMid meet" style={{ display: 'block', maxWidth: '100%' }}>
                  <rect x="20" y="20" width="1020" height="640" rx="20" fill="#070B14" stroke="#1E293B" strokeWidth="2" />
                  <text x="530" y="54" fill="#94A3B8" fontSize="13" fontWeight="800" textAnchor="middle" letterSpacing="2">
                    {(currentProject && currentProject !== '__ALL__' ? currentProject : (activeProjObj?.name || 'PLANO DE LOTIFICACIÓN')).toUpperCase()}
                  </text>

                  {projectLots.map((lot, idx) => {
                    const statusKey = normalizeLotStatus(lot.status);
                    const meta = LOT_STATUS_META[statusKey] || LOT_STATUS_META.disponible;
                    const isSelected = selectedLot?.id === lot.id;
                    const isFiltered = filteredLots.some(fl => fl.id === lot.id);
                    const coords = getLotCoordinates(lot, idx);
                    const isRecentSold = statusKey === 'vendido' && (
                      lot.sold_recently ||
                      (lot.updated_at && (Date.now() - new Date(lot.updated_at).getTime()) < 48 * 3600000)
                    );

                    return (
                      <g
                        key={lot.id}
                        className={isRecentSold ? 'ar-lot-sold-pulse' : undefined}
                        onClick={() => setSelectedLot(lot)}
                        style={{ cursor: 'pointer', opacity: isFiltered ? 1 : 0.22, transition: 'opacity 0.2s' }}
                      >
                        {lot.polygon_geojson?.coordinates?.[0] ? (
                          <polygon
                            points={lot.polygon_geojson.coordinates[0].map(c => `${c[0]},${c[1]}`).join(' ')}
                            fill={isSelected ? '#111C2E' : meta.bg}
                            stroke={isSelected ? '#00F5FF' : meta.color}
                            strokeWidth={isSelected ? 3.5 : 2}
                          />
                        ) : (
                          <>
                            <rect
                              x={coords.x} y={coords.y} width={coords.width} height={coords.height} rx="8"
                              fill={isSelected ? '#111C2E' : '#0B0F19'}
                              stroke={isSelected ? '#00F5FF' : meta.color}
                              strokeWidth={isSelected ? 3.5 : 1.8}
                            />
                            <rect x={coords.x + 4} y={coords.y + 4} width={coords.width - 8} height={6} rx="3" fill={meta.color} />
                            <text x={coords.x + coords.width / 2} y={coords.y + 38} fill="#FFFFFF" fontSize="14" fontWeight="800" textAnchor="middle">
                              {lot.lot_number}
                            </text>
                            <text x={coords.x + coords.width / 2} y={coords.y + 56} fill="#9CA3AF" fontSize="9.5" fontWeight="600" textAnchor="middle">
                              {lot.block}
                            </text>
                            <text x={coords.x + coords.width / 2} y={coords.y + 74} fill={meta.color} fontSize="10" fontWeight="700" textAnchor="middle">
                              {lot.area || lot.area_m2 || 0} m²
                            </text>
                          </>
                        )}
                      </g>
                    );
                  })}

                  {showGeoOverlay && geoPolygons.length > 0 && (
                    <g opacity={0.92}>
                      {geoPolygons.map(poly => {
                        const matchedLot = projectLots.find(l =>
                          (poly.lotNumber && String(l.lot_number).toLowerCase() === String(poly.lotNumber).toLowerCase()) ||
                          String(l.lot_number).toLowerCase() === String(poly.name || '').toLowerCase() ||
                          String(l.id).toLowerCase() === String(poly.name || '').toLowerCase()
                        );
                        const stKey = matchedLot ? normalizeLotStatus(matchedLot.status) : normalizeLotStatus(poly.status || 'disponible');
                        const polyStroke = stKey === 'vendido' ? '#FF3366' : (stKey === 'apartado' || stKey === 'reservado') ? '#FFB800' : '#00FF7F';
                        const polyFill = stKey === 'vendido' ? 'rgba(255, 51, 102, 0.24)' : (stKey === 'apartado' || stKey === 'reservado') ? 'rgba(255, 184, 0, 0.24)' : 'rgba(0, 255, 127, 0.2)';
                        const isSel = matchedLot && selectedLot?.id === matchedLot.id;
                        return (
                          <g
                            key={poly.id}
                            style={{ cursor: 'pointer' }}
                            onClick={() => {
                              if (matchedLot) {
                                setSelectedLot(matchedLot);
                                notify(`📍 Polígono KML vinculado a ${matchedLot.block} Lote ${matchedLot.lot_number}.`, 'info');
                              } else {
                                notify(`Polígono geográfico "${poly.name}" (${poly.gpsCenter?.lat}, ${poly.gpsCenter?.lng}).`, 'info');
                              }
                            }}
                          >
                            <polygon
                              points={poly.pointsAttr}
                              fill={polyFill}
                              stroke={isSel ? '#00F5FF' : polyStroke}
                              strokeWidth={isSel ? 3.5 : 2}
                            />
                            {poly.centroid && (
                              <text x={poly.centroid.x} y={poly.centroid.y} fill="#F8FAFC" fontSize="10" fontWeight="800" textAnchor="middle">
                                {matchedLot ? `${matchedLot.block}-${matchedLot.lot_number}` : poly.name}
                              </text>
                            )}
                          </g>
                        );
                      })}
                    </g>
                  )}
                </svg>
              </div>
            </div>
          )}

          {/* Lot Technical Drawer */}
          <div className="ar-card" style={{ flex: '1 1 340px', minWidth: 0, padding: '22px' }}>
            {selectedLot ? (
              <div>
                <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'flex-start', marginBottom: '14px' }}>
                  <div>
                    <div style={{ fontSize: '11px', color: 'var(--text-muted)', textTransform: 'uppercase', fontWeight: 700 }}>
                      Ficha Técnica del Lote
                    </div>
                    <h2 style={{ fontSize: '20px', fontWeight: 800, margin: '2px 0 0 0' }}>
                      {selectedLot.block} • Lote {selectedLot.lot_number}
                    </h2>
                  </div>
                  <div style={{ display: 'flex', flexDirection: 'column', alignItems: 'flex-end', gap: '4px' }}>
                    <LotStatusBadge status={selectedLot.status} />
                    {selectedLot.collection_alert && !advisorMode && (
                      <span style={{ fontSize: '10px', fontWeight: 800, color: 'var(--accent-rose)', backgroundColor: 'rgba(244,63,94,0.14)', border: '1px solid rgba(244,63,94,0.45)', borderRadius: '6px', padding: '2px 6px' }}>
                        ⚠️ Mora / Cobranza
                      </span>
                    )}
                  </div>
                </div>

                <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: '10px', marginBottom: '14px' }}>
                  <div style={{ backgroundColor: 'var(--bg-surface)', padding: '10px', borderRadius: '10px', border: '1px solid var(--border-subtle)' }}>
                    <div style={{ fontSize: '11px', color: 'var(--text-muted)' }}>Superficie</div>
                    <div className="tabular-nums" style={{ fontSize: '15px', fontWeight: 800, color: 'var(--accent-cyan)' }}>{selectedLot.area || selectedLot.area_m2 || 0} m²</div>
                  </div>
                  <div style={{ backgroundColor: 'var(--bg-surface)', padding: '10px', borderRadius: '10px', border: '1px solid var(--border-subtle)' }}>
                    <div style={{ fontSize: '11px', color: 'var(--text-muted)' }}>Dimensiones</div>
                    <div className="tabular-nums" style={{ fontSize: '14px', fontWeight: 700 }}>{selectedLot.frontage || 0}m × {selectedLot.depth || 0}m</div>
                  </div>
                  <div style={{ backgroundColor: 'var(--bg-surface)', padding: '10px', borderRadius: '10px', border: '1px solid var(--border-subtle)' }}>
                    <div style={{ fontSize: '11px', color: 'var(--text-muted)' }}>Precio / m²</div>
                    <div className="tabular-nums" style={{ fontSize: '14px', fontWeight: 700 }}>${formatMXN(selectedLot.price_per_m2)}</div>
                  </div>
                  <div style={{ backgroundColor: 'var(--bg-surface)', padding: '10px', borderRadius: '10px', border: '1px solid var(--border-subtle)' }}>
                    <div style={{ fontSize: '11px', color: 'var(--text-muted)' }}>Precio Lista</div>
                    <div className="tabular-nums" style={{ fontSize: '14px', fontWeight: 800, color: 'var(--accent-green)' }}>${formatMXN(selectedLot.total_price)}</div>
                  </div>
                </div>

                <div style={{ backgroundColor: 'var(--bg-surface)', padding: '10px 12px', borderRadius: '10px', border: '1px solid var(--border-subtle)', marginBottom: '12px', fontSize: '12px' }}>
                  <div style={{ color: 'var(--text-muted)', fontSize: '11px' }}>Colindancias y Orientación ({selectedLot.stage || 'Etapa 1'})</div>
                  <div style={{ fontWeight: 600, marginTop: '2px' }}>{selectedLot.boundaries || selectedLot.boundaries_text || selectedLot.orientation || 'Sin colindancias capturadas aún.'}</div>
                  {selectedLot.gps_lat != null && selectedLot.gps_lng != null && (
                    <div className="tabular-nums" style={{ fontSize: '11px', color: 'var(--accent-green)', marginTop: '4px' }}>
                      GPS: {selectedLot.gps_lat}, {selectedLot.gps_lng}
                    </div>
                  )}
                  <div className="ar-toolbar" style={{ marginTop: '8px', gap: '6px' }}>
                    <a
                      href={getLotMapsHref(selectedLot)}
                      target="_blank"
                      rel="noopener noreferrer"
                      className="ar-btn ar-btn-sm ar-btn-outline-cyan"
                      style={{ minHeight: '32px', fontSize: '11px', textDecoration: 'none' }}
                    >
                      <MapPinIcon size={12} /> Abrir en Google Maps
                    </a>
                    {canEditMap && (
                      <button
                        type="button"
                        onClick={() => handleOpenGpsModal(selectedLot)}
                        className="ar-btn ar-btn-sm ar-btn-outline-green"
                        style={{ minHeight: '32px', fontSize: '11px' }}
                      >
                        📍 Capturar GPS Predio
                      </button>
                    )}
                  </div>
                </div>

                {selectedLot.client_name && (
                  <div style={{ backgroundColor: 'var(--bg-surface)', padding: '10px 12px', borderRadius: '10px', border: '1px solid var(--border-subtle)', marginBottom: '12px', fontSize: '12px' }}>
                    <div style={{ color: 'var(--text-muted)', fontSize: '11px' }}>Titular / Operación Activa</div>
                    <div style={{ fontWeight: 700 }}>{selectedLot.client_name}</div>
                    {selectedLot.deposit > 0 && <div style={{ fontSize: '11px', color: 'var(--accent-amber)' }}>Anticipo registrado: ${formatMXN(selectedLot.deposit)} MXN</div>}
                  </div>
                )}

                <div style={{ backgroundColor: 'var(--bg-surface)', padding: '10px 12px', borderRadius: '10px', border: '1px solid var(--border-subtle)', marginBottom: '12px', fontSize: '12px' }}>
                  <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: '8px', marginBottom: '8px', flexWrap: 'wrap' }}>
                    <span style={{ color: 'var(--text-muted)', fontSize: '11px', fontWeight: 700 }}>
                      Documentos del Lote ({lotDocs.length})
                    </span>
                    <label className="ar-btn ar-btn-sm ar-btn-outline-cyan" style={{ cursor: uploadingLotDoc ? 'not-allowed' : 'pointer' }}>
                      {uploadingLotDoc && <ActionSpinner size={12} />}
                      {uploadingLotDoc ? 'Subiendo...' : '+ Adjuntar'}
                      <input
                        type="file"
                        disabled={uploadingLotDoc}
                        accept=".pdf,.doc,.docx,.txt,image/*"
                        style={{ display: 'none' }}
                        onChange={async (e) => {
                          const file = e.target.files?.[0];
                          if (!file || !selectedLot || uploadingLotDoc) return;
                          setUploadingLotDoc(true);
                          try {
                            await ErpService.uploadRecordDocument({
                              entityType: 'lote',
                              entityId: selectedLot.id,
                              entityLabel: `${selectedLot.block}-${selectedLot.lot_number}`,
                              file,
                              user
                            });
                            const refreshed = await ErpService.getRecordDocuments({ entityType: 'lote', entityId: selectedLot.id });
                            setLotDocs(refreshed);
                            notify(`✅ Documento "${file.name}" adjuntado al lote.`);
                          } finally {
                            setUploadingLotDoc(false);
                            e.target.value = '';
                          }
                        }}
                      />
                    </label>
                  </div>
                  {lotDocs.length === 0 ? (
                    <div style={{ fontSize: '11px', color: 'var(--text-subtle)' }}>Sin planos o archivos cargados aún.</div>
                  ) : (
                    <div style={{ display: 'flex', flexDirection: 'column', gap: '6px' }}>
                      {lotDocs.map(d => (
                        <div key={d.id} style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: '6px' }}>
                          <span style={{ color: 'var(--accent-cyan)', fontWeight: 600, minWidth: 0, overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>
                            • {d.title || d.file_name} <small style={{ color: 'var(--accent-purple)' }}>({d.version_label || `v${d.version || 1}`})</small>
                          </span>
                          <button type="button" onClick={() => setPreviewDoc(d)} className="ar-btn ar-btn-sm ar-btn-outline-purple" style={{ minHeight: '30px', padding: '4px 8px' }}>
                            <EyeIcon size={13} /> Ver
                          </button>
                        </div>
                      ))}
                    </div>
                  )}
                </div>

                {/* Quick Financial Simulator */}
                {drawerCalc && (
                  <div style={{ backgroundColor: 'var(--bg-surface)', padding: '14px', borderRadius: '12px', border: '1px solid var(--border-subtle)', marginBottom: '14px' }}>
                    <div style={{ display: 'flex', alignItems: 'center', gap: '6px', marginBottom: '10px', fontSize: '12px', fontWeight: 700, color: 'var(--accent-purple)' }}>
                      <SparklesIcon size={15} /> Simulador ({quoteMonths}M • {quoteInterestRate}% anual {!canEditRate ? '· Fija' : ''})
                    </div>
                    <div style={{ display: 'flex', gap: '6px', marginBottom: '10px', flexWrap: 'wrap' }}>
                      {[10, 20, 30].map(pct => (
                        <button
                          key={pct}
                          type="button"
                          onClick={() => setQuoteDownPaymentPercent(pct)}
                          className={`ar-btn ar-btn-sm ${quoteDownPaymentPercent === pct ? 'ar-btn-outline-purple' : 'ar-btn-secondary'}`}
                          style={{ flex: 1 }}
                        >
                          {pct}% Eng.
                        </button>
                      ))}
                    </div>
                    <div style={{ display: 'flex', gap: '6px', marginBottom: '10px', flexWrap: 'wrap' }}>
                      {[12, 24, 36, 48].map(m => (
                        <button
                          key={m}
                          type="button"
                          onClick={() => setQuoteMonths(m)}
                          className={`ar-btn ar-btn-sm ${quoteMonths === m ? 'ar-btn-outline-cyan' : 'ar-btn-secondary'}`}
                          style={{ flex: 1 }}
                        >
                          {m}M
                        </button>
                      ))}
                    </div>
                    <div style={{ display: 'flex', justifyContent: 'space-between', fontSize: '12px', paddingTop: '6px', borderTop: '1px solid var(--border-subtle)' }}>
                      <span style={{ color: 'var(--text-muted)' }}>Mensualidad exacta:</span>
                      <strong className="tabular-nums" style={{ color: 'var(--accent-green)' }}>${formatMXN(drawerCalc.installmentPayment)} MXN</strong>
                    </div>
                  </div>
                )}

                <div style={{ display: 'flex', flexDirection: 'column', gap: '8px' }}>
                  {canQuote && (
                    <button onClick={() => setShowQuotationModal(true)} className="ar-btn ar-btn-outline-cyan" style={{ width: '100%' }}>
                      📄 Cotizar y Tabla de Amortización
                    </button>
                  )}

                  {normalizeLotStatus(selectedLot.status) === 'disponible' && canReserve && (
                    <button onClick={() => setShowReservationModal(true)} className="ar-btn ar-btn-amber" style={{ width: '100%' }}>
                      🟡 Apartar Lote (Atómico)
                    </button>
                  )}

                  {['disponible', 'apartado', 'reservado'].includes(normalizeLotStatus(selectedLot.status)) && canSell && (
                    <button
                      onClick={() => {
                        if (selectedLot.client_name) {
                          setReservationClient(selectedLot.client_name);
                          const matchedClient = clients.find(c => c.full_name === selectedLot.client_name);
                          if (matchedClient) setSelectedClientId(matchedClient.id);
                        }
                        setShowSaleModal(true);
                      }}
                      className="ar-btn ar-btn-danger-solid"
                      style={{ width: '100%' }}
                    >
                      🔴 Formalizar Venta (RPC Atómica)
                    </button>
                  )}

                  {canEditMap && !advisorMode && normalizeLotStatus(selectedLot.status) === 'disponible' && (
                    <button
                      onClick={() => { setEditPriceM2(String(selectedLot.price_per_m2 || 0)); setShowPriceModal(true); }}
                      className="ar-btn ar-btn-sm ar-btn-secondary"
                      style={{ width: '100%' }}
                    >
                      💲 Ajustar Precio / m² (Con Auditoría)
                    </button>
                  )}

                  {['apartado', 'reservado', 'bloqueado', 'en_proceso'].includes(normalizeLotStatus(selectedLot.status)) && canCancelReserve && !advisorMode && (
                    <button onClick={() => setShowCancelModal(true)} className="ar-btn ar-btn-sm ar-btn-outline-green" style={{ width: '100%' }}>
                      🔓 Cancelar / Liberar a Disponible (Con Motivo)
                    </button>
                  )}
                </div>
              </div>
            ) : (
              <div style={{ textAlign: 'center', padding: '40px 12px', color: 'var(--text-muted)' }}>
                <MapIcon size={42} color="var(--text-subtle)" />
                <h3 style={{ fontSize: '16px', color: 'var(--text-main)', margin: '12px 0 6px 0' }}>Selecciona un Lote</h3>
                <p style={{ fontSize: '13px' }}>Haz clic sobre cualquier parcela en vista 2D, 3D o Tabla para consultar su ficha técnica y operar.</p>
              </div>
            )}
          </div>
        </div>
      )}

      {/* Modal Apartado */}
      {showReservationModal && selectedLot && (
        <div className="ar-modal-backdrop">
          <div className="ar-card ar-modal-panel" style={{ maxWidth: '460px', padding: '24px', border: '1px solid var(--accent-amber)' }}>
            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '16px' }}>
              <h3 style={{ margin: 0, fontSize: '18px', fontWeight: 800 }}>Apartar {selectedLot.block} Lote {selectedLot.lot_number}</h3>
              <button onClick={() => setShowReservationModal(false)} className="ar-btn ar-btn-sm ar-btn-secondary" style={{ width: '34px', padding: 0 }} aria-label="Cerrar"><XIcon size={18} /></button>
            </div>
            <form onSubmit={handleConfirmReservation} style={{ display: 'flex', flexDirection: 'column', gap: '12px' }}>
              <select className="ar-input" value={selectedClientId} onChange={(e) => { setSelectedClientId(e.target.value); const c = clients.find(x => x.id === e.target.value); if (c) setReservationClient(c.full_name); }}>
                <option value="">-- Nuevo Cliente o Manual --</option>
                {clients.map(c => <option key={c.id} value={c.id}>{c.full_name}</option>)}
              </select>
              <input type="text" required className="ar-input" placeholder="Nombre del cliente *" value={reservationClient} onChange={(e) => setReservationClient(e.target.value)} />
              <input type="number" required min="1000" step="500" className="ar-input tabular-nums" placeholder="Monto de apartado MXN *" value={reservationDeposit} onChange={(e) => setReservationDeposit(e.target.value)} />
              <select className="ar-input" value={reservationMethod} onChange={(e) => setReservationMethod(e.target.value)}>
                <option value="TRANSFERENCIA">Transferencia SPEI</option>
                <option value="EFECTIVO">Efectivo</option>
                <option value="TARJETA">Tarjeta</option>
              </select>
              <input type="text" className="ar-input" placeholder="Referencia bancaria / folio" value={reservationRef} onChange={(e) => setReservationRef(e.target.value)} />
              <div>
                <label style={{ fontSize: '11px', color: 'var(--text-muted)', display: 'block', marginBottom: '6px' }}>Vigencia del Apartado (Auto-liberación)</label>
                <div style={{ display: 'flex', gap: '8px' }}>
                  {[7, 15].map(d => (
                    <button
                      key={d}
                      type="button"
                      onClick={() => setReservationDays(d)}
                      className={`ar-btn ar-btn-sm ${reservationDays === d ? 'ar-btn-amber' : 'ar-btn-secondary'}`}
                      style={{ flex: 1 }}
                    >
                      {d} días naturales
                    </button>
                  ))}
                </div>
              </div>
              <button type="submit" disabled={processingTx} className="ar-btn ar-btn-amber" style={{ width: '100%' }}>
                {processingTx && <ActionSpinner />}
                {processingTx ? 'Procesando...' : `Confirmar Apartado (${reservationDays}d)`}
              </button>
            </form>
          </div>
        </div>
      )}

      {/* Modal Venta Atómica */}
      {showSaleModal && selectedLot && (
        <div className="ar-modal-backdrop">
          <div className="ar-card ar-modal-panel" style={{ maxWidth: '480px', padding: '24px', border: '1px solid var(--accent-rose)' }}>
            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '14px' }}>
              <h3 style={{ margin: 0, fontSize: '18px', fontWeight: 800 }}>Formalizar Venta — {selectedLot.block} Lote {selectedLot.lot_number}</h3>
              <button onClick={() => setShowSaleModal(false)} className="ar-btn ar-btn-sm ar-btn-secondary" style={{ width: '34px', padding: 0 }} aria-label="Cerrar"><XIcon size={18} /></button>
            </div>
            <form onSubmit={handleConfirmSale} style={{ display: 'flex', flexDirection: 'column', gap: '12px' }}>
              <select className="ar-input" value={selectedClientId} onChange={(e) => { setSelectedClientId(e.target.value); const c = clients.find(x => x.id === e.target.value); if (c) setReservationClient(c.full_name); }}>
                <option value="">-- Seleccionar Cliente CRM --</option>
                {clients.map(c => <option key={c.id} value={c.id}>{c.full_name}</option>)}
              </select>
              <input type="text" className="ar-input" placeholder="Nombre del Comprador" value={reservationClient || selectedLot.client_name || ''} onChange={(e) => setReservationClient(e.target.value)} required />
              <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(150px, 1fr))', gap: '10px' }}>
                <div>
                  <label style={{ fontSize: '11px', color: 'var(--text-muted)' }}>Enganche (%)</label>
                  <input type="number" min="0" max="100" className="ar-input tabular-nums" style={{ width: '100%' }} value={quoteDownPaymentPercent} onChange={(e) => setQuoteDownPaymentPercent(Number(e.target.value) || 0)} />
                </div>
                <div>
                  <label style={{ fontSize: '11px', color: 'var(--text-muted)' }}>Plazo (Meses)</label>
                  <input type="number" min="1" max="120" className="ar-input tabular-nums" style={{ width: '100%' }} value={quoteMonths} onChange={(e) => setQuoteMonths(Number(e.target.value) || 1)} />
                </div>
              </div>
              <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(150px, 1fr))', gap: '10px' }}>
                <div>
                  <label style={{ fontSize: '11px', color: 'var(--text-muted)' }}>
                    Tasa Anual (%) {!canEditRate && '🔒'}
                  </label>
                  <input
                    type="number"
                    min="0"
                    step="0.5"
                    disabled={!canEditRate}
                    className="ar-input tabular-nums"
                    style={{ width: '100%', opacity: canEditRate ? 1 : 0.7 }}
                    value={quoteInterestRate}
                    onChange={(e) => canEditRate && setQuoteInterestRate(Number(e.target.value) || 0)}
                  />
                </div>
                <div>
                  <label style={{ fontSize: '11px', color: 'var(--text-muted)' }}>Descuento (MXN)</label>
                  <input type="number" min="0" step="1000" className="ar-input tabular-nums" style={{ width: '100%' }} value={saleDiscount} onChange={(e) => setSaleDiscount(Number(e.target.value) || 0)} />
                </div>
              </div>
              <button type="submit" disabled={processingTx} className="ar-btn ar-btn-danger-solid" style={{ width: '100%' }}>
                {processingTx && <ActionSpinner />}
                {processingTx ? 'Procesando...' : 'Confirmar Venta Atómica'}
              </button>
            </form>
          </div>
        </div>
      )}

      <QuotationModal
        isOpen={showQuotationModal}
        onClose={() => setShowQuotationModal(false)}
        lot={selectedLot}
        clients={clients}
        user={user}
        quoteParams={{ downPaymentPercent: quoteDownPaymentPercent, months: quoteMonths, interestRate: quoteInterestRate, discountAmount: saleDiscount }}
        onToast={onToast}
        onConvertToReserve={({ client, quotationId, calc }) => {
          setLinkedQuotationId(quotationId);
          if (client?.id) setSelectedClientId(client.id);
          if (client?.full_name) setReservationClient(client.full_name);
          setReservationDeposit(Math.max(10000, Math.round(calc.downPaymentAmount * 0.25)));
          setShowReservationModal(true);
        }}
        onConvertToSale={({ client, quotationId, discountAmount: d, downPaymentAmount, termCount, annualRate }) => {
          setLinkedQuotationId(quotationId);
          if (client?.id) setSelectedClientId(client.id);
          if (client?.full_name) setReservationClient(client.full_name);
          setSaleDiscount(d || 0);
          setQuoteDownPaymentPercent(selectedLot?.total_price ? Math.round((downPaymentAmount / selectedLot.total_price) * 100) : 20);
          setQuoteMonths(termCount);
          setQuoteInterestRate(annualRate);
          setShowSaleModal(true);
        }}
      />

      <ProjectImporterModal
        isOpen={showImporterModal}
        onClose={() => setShowImporterModal(false)}
        projectName={currentProject === '__ALL__' ? (activeProjObj?.name || '') : currentProject}
        user={user}
        onToast={onToast}
        onImported={(updatedLots) => setLots(updatedLots)}
      />

      <MapBuilderModal
        isOpen={showMapBuilderModal}
        onClose={() => setShowMapBuilderModal(false)}
        projectName={currentProject === '__ALL__' ? (activeProjObj?.name || '') : currentProject}
        lots={projectLots}
        user={user}
        onToast={onToast}
        onSaved={(updatedLots) => setLots(updatedLots)}
      />

      {showCancelModal && selectedLot && (
        <div className="ar-modal-backdrop">
          <div className="ar-card ar-modal-panel" style={{ maxWidth: '440px', padding: '24px', border: '1px solid var(--accent-green)' }}>
            <h3 style={{ margin: '0 0 8px 0', fontSize: '17px', fontWeight: 800 }}>Liberar Lote {selectedLot.block}-{selectedLot.lot_number}</h3>
            <p style={{ fontSize: '12px', color: 'var(--text-muted)', marginBottom: '12px' }}>El historial del apartado/reserva se conservará intacto en auditoría como CANCELADA.</p>
            <form onSubmit={handleConfirmCancelRelease} style={{ display: 'flex', flexDirection: 'column', gap: '10px' }}>
              <textarea required minLength={5} rows={3} className="ar-input" placeholder="Motivo obligatorio de cancelación/liberación *" value={cancelReason} onChange={e => setCancelReason(e.target.value)} />
              <div className="ar-toolbar">
                <button type="button" onClick={() => setShowCancelModal(false)} className="ar-btn ar-btn-secondary" style={{ flex: 1 }}>Cerrar</button>
                <button type="submit" disabled={processingTx} className="ar-btn ar-btn-success" style={{ flex: 1 }}>
                  {processingTx && <ActionSpinner />}
                  {processingTx ? 'Procesando...' : 'Confirmar Liberación'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {showPriceModal && selectedLot && (
        <div className="ar-modal-backdrop">
          <div className="ar-card ar-modal-panel" style={{ maxWidth: '440px', padding: '24px', border: '1px solid var(--accent-cyan)' }}>
            <h3 style={{ margin: '0 0 8px 0', fontSize: '17px', fontWeight: 800 }}>Ajustar Precio — {selectedLot.block}-{selectedLot.lot_number}</h3>
            <form onSubmit={handleConfirmPriceEdit} style={{ display: 'flex', flexDirection: 'column', gap: '10px' }}>
              <input type="number" required min="1" step="10" className="ar-input tabular-nums" placeholder="Nuevo precio por m² *" value={editPriceM2} onChange={e => setEditPriceM2(e.target.value)} />
              <input type="text" required className="ar-input" placeholder="Motivo del ajuste de precio *" value={editPriceReason} onChange={e => setEditPriceReason(e.target.value)} />
              <div className="ar-toolbar">
                <button type="button" onClick={() => setShowPriceModal(false)} className="ar-btn ar-btn-secondary" style={{ flex: 1 }}>Cerrar</button>
                <button type="submit" disabled={processingTx} className="ar-btn ar-btn-primary" style={{ flex: 1 }}>
                  {processingTx && <ActionSpinner />}
                  {processingTx ? 'Guardando...' : 'Guardar Precio'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {showGpsModal && selectedLot && (
        <div className="ar-modal-backdrop" onClick={() => setShowGpsModal(false)}>
          <div className="ar-card ar-modal-panel" onClick={e => e.stopPropagation()} style={{ maxWidth: '460px', padding: '24px', border: '1px solid var(--accent-green)' }}>
            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '10px' }}>
              <h3 style={{ margin: 0, fontSize: '17px', fontWeight: 800 }}>Geolocalización — {selectedLot.block} Lote {selectedLot.lot_number}</h3>
              <button type="button" onClick={() => setShowGpsModal(false)} className="ar-btn ar-btn-sm ar-btn-secondary" style={{ width: '34px', padding: 0 }} aria-label="Cerrar"><XIcon size={18} /></button>
            </div>
            <p style={{ fontSize: '12px', color: 'var(--text-muted)', marginBottom: '12px' }}>
              Captura tu ubicación GPS actual en campo o ingresa coordenadas manualmente para habilitar el enlace exacto en Google Maps.
            </p>
            <button
              type="button"
              disabled={capturingFieldGps}
              onClick={handleCaptureDeviceGpsForLot}
              className="ar-btn ar-btn-outline-cyan"
              style={{ width: '100%', marginBottom: '12px' }}
            >
              {capturingFieldGps ? <ActionSpinner size={14} /> : <MapPinIcon size={15} />}
              {capturingFieldGps ? 'Obteniendo GPS del dispositivo...' : 'Obtener Ubicación Actual (GPS)'}
            </button>
            <form onSubmit={handleSaveLotGps} style={{ display: 'flex', flexDirection: 'column', gap: '10px' }}>
              <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: '10px' }}>
                <div>
                  <label style={{ fontSize: '11px', color: 'var(--text-muted)' }}>Latitud *</label>
                  <input type="number" step="0.000001" required className="ar-input tabular-nums" style={{ width: '100%' }} placeholder="Ej. 25.686614" value={gpsLatInput} onChange={e => setGpsLatInput(e.target.value)} />
                </div>
                <div>
                  <label style={{ fontSize: '11px', color: 'var(--text-muted)' }}>Longitud *</label>
                  <input type="number" step="0.000001" required className="ar-input tabular-nums" style={{ width: '100%' }} placeholder="Ej. -100.316113" value={gpsLngInput} onChange={e => setGpsLngInput(e.target.value)} />
                </div>
              </div>
              <div>
                <label style={{ fontSize: '11px', color: 'var(--text-muted)' }}>Colindancias / Referencia (opcional)</label>
                <input type="text" className="ar-input" style={{ width: '100%' }} placeholder="Norte 10m con Calle, Sur 10m..." value={gpsBoundariesInput} onChange={e => setGpsBoundariesInput(e.target.value)} />
              </div>
              <div className="ar-toolbar">
                <button type="button" onClick={() => setShowGpsModal(false)} className="ar-btn ar-btn-secondary" style={{ flex: 1 }}>Cancelar</button>
                <button type="submit" disabled={processingTx} className="ar-btn ar-btn-success" style={{ flex: 1 }}>
                  {processingTx && <ActionSpinner />}
                  {processingTx ? 'Guardando...' : 'Guardar Ubicación'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      <DocumentPreviewModal
        isOpen={Boolean(previewDoc)}
        onClose={() => setPreviewDoc(null)}
        doc={previewDoc}
        user={user}
        allVersions={previewDoc ? lotDocs.filter(x =>
          (x.doc_group || x.title || x.file_name) === (previewDoc.doc_group || previewDoc.title || previewDoc.file_name)
        ) : []}
        onSelectVersion={(v) => setPreviewDoc(v)}
      />
    </div>
  );
}
