import React, { useState, useEffect } from 'react';
import { DataService, isSupabaseConfigured } from '../lib/supabaseClient';
import { ErpService } from '../lib/erpService';
import { canPerformAction, MODULES } from '../lib/permissions';
import { calculateAmortization, formatMXN } from '../lib/financialEngine';
import { LOT_STATUS_META, normalizeLotStatus, LotStatusBadge, SkeletonTable, EmptyState, ActionSpinner, ResponsiveActionGroup } from '../components/UIPrimitives';
import { MapIcon, SearchIcon, RefreshIcon, SparklesIcon, XIcon, EyeIcon } from '../components/Icons';
import { QuotationModal } from '../components/QuotationModal';
import { ProjectImporterModal } from '../components/ProjectImporterModal';
import { MapBuilderModal } from '../components/MapBuilderModal';
import { DocumentPreviewModal } from '../components/DocumentPreviewModal';

export default function LotMap({ user, onNavigate, currentProject, viewMode: initialMode = 'map', onToast }) {
  const savedState = (() => {
    try { return JSON.parse(sessionStorage.getItem('ar_lotmap_state') || '{}'); } catch { return {}; }
  })();

  const [lots, setLots] = useState([]);
  const [clients, setClients] = useState([]);
  const [lotDocs, setLotDocs] = useState([]);
  const [loading, setLoading] = useState(true);
  const [selectedLot, setSelectedLot] = useState(null);
  const [displayMode, setDisplayMode] = useState(savedState.displayMode || initialMode);
  const [filterBlock, setFilterBlock] = useState(savedState.filterBlock || 'ALL');
  const [filterStatus, setFilterStatus] = useState(savedState.filterStatus || 'ALL');
  const [searchTerm, setSearchTerm] = useState(savedState.searchTerm || '');
  const [zoomLevel, setZoomLevel] = useState(savedState.zoomLevel || 1);

  // Modales operativos encadenados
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

  // Parámetros de apartado / venta / cotizador
  const [selectedClientId, setSelectedClientId] = useState('');
  const [reservationClient, setReservationClient] = useState('');
  const [reservationDeposit, setReservationDeposit] = useState(15000);
  const [reservationMethod, setReservationMethod] = useState('TRANSFERENCIA');
  const [reservationRef, setReservationRef] = useState('');
  const [reservationNotes, setReservationNotes] = useState('');
  const [linkedQuotationId, setLinkedQuotationId] = useState(null);

  const [quoteMonths, setQuoteMonths] = useState(36);
  const [quoteDownPaymentPercent, setQuoteDownPaymentPercent] = useState(20);
  const [quoteInterestRate, setQuoteInterestRate] = useState(12);
  const [saleDiscount, setSaleDiscount] = useState(0);
  const [processingTx, setProcessingTx] = useState(false);
  const [uploadingLotDoc, setUploadingLotDoc] = useState(false);
  const [previewDoc, setPreviewDoc] = useState(null);

  const canReserve = canPerformAction(user, MODULES.RESERVATIONS, 'create');
  const canCancelReserve = canPerformAction(user, MODULES.RESERVATIONS, 'cancel');
  const canSell = canPerformAction(user, MODULES.SALES, 'create');
  const canQuote = canPerformAction(user, MODULES.QUOTATIONS, 'create');
  const canEditMap = canPerformAction(user, MODULES.STAGES_BLOCKS_MAP, 'edit');
  const canImportLots = canPerformAction(user, MODULES.LOTS_INVENTORY, 'create');

  useEffect(() => {
    setDisplayMode(initialMode);
  }, [initialMode]);

  useEffect(() => {
    try {
      sessionStorage.setItem('ar_lotmap_state', JSON.stringify({
        displayMode,
        filterBlock,
        filterStatus,
        searchTerm,
        zoomLevel,
        selectedLotId: selectedLot?.id || null
      }));
    } catch { /* ignore */ }
  }, [displayMode, filterBlock, filterStatus, searchTerm, zoomLevel, selectedLot?.id]);

  useEffect(() => {
    loadData();
  }, []);

  useEffect(() => {
    if (selectedLot?.id) {
      ErpService.getRecordDocuments({ entityType: 'lote', entityId: selectedLot.id }).then(setLotDocs);
    } else {
      setLotDocs([]);
    }
  }, [selectedLot?.id]);

  const loadData = async () => {
    setLoading(true);
    const [lotsData, clientsData] = await Promise.all([
      DataService.getLots(),
      DataService.getClients()
    ]);
    setLots(lotsData);
    setClients(clientsData);
    if (!selectedLot && savedState.selectedLotId) {
      const restored = lotsData.find(l => l.id === savedState.selectedLotId);
      if (restored) setSelectedLot(restored);
    }
    setLoading(false);
  };

  const notify = (msg, type = 'success') => {
    if (onToast) onToast(msg, type);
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
        phone: '+52 55 0000 0000',
        email: `${reservationClient.trim().toLowerCase().replace(/\s+/g, '.')}@cliente.com`,
        advisor_name: user?.name || 'ChrisRey91',
        status: 'Apartado',
        interested_lot: `${selectedLot.id} (${selectedLot.block}-${selectedLot.lot_number})`,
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
    const clientObj = existingClient || { id: `CLI-${Date.now().toString().slice(-4)}`, full_name: reservationClient.trim() || selectedLot.client_name || 'Comprador Directo' };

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

  const blocks = ['ALL', ...Array.from(new Set(lots.map(l => l.block).filter(Boolean)))];

  const filteredLots = lots.filter(lot => {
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
      return { x: 80 + col * 74, y: 130 + row * 95, width: 70, height: 90 };
    } else if (lot.block === 'MZA-B') {
      const col = (num - 1) % 5;
      const row = num <= 5 ? 0 : 1;
      return { x: 530 + col * 74, y: 130 + row * 95, width: 70, height: 90 };
    } else {
      const col = (num - 1) % 5;
      const row = Math.floor((num - 1) / 5) % 2;
      return { x: 230 + col * 92, y: 470 + row * 105, width: 88, height: 100 };
    }
  };

  const drawerCalc = selectedLot
    ? calculateAmortization({
        areaM2: selectedLot.area || 200,
        pricePerM2: selectedLot.price_per_m2 || 1250,
        listPrice: selectedLot.total_price,
        downPaymentPercent: quoteDownPaymentPercent,
        termCount: quoteMonths,
        annualRate: quoteInterestRate
      })
    : null;

  return (
    <div style={{ maxWidth: '1600px', margin: '0 auto', padding: '24px 20px', color: 'var(--text-main)' }}>
      {/* Header */}
      <div style={{ display: 'flex', flexWrap: 'wrap', justifyContent: 'space-between', alignItems: 'center', gap: '14px', marginBottom: '18px' }}>
        <div>
          <div style={{ display: 'flex', alignItems: 'center', gap: '10px', marginBottom: '4px' }}>
            <MapIcon size={22} color="var(--accent-cyan)" />
            <h1 style={{ fontSize: '24px', fontWeight: 800, margin: 0 }}>Lotificación Visual e Inventario</h1>
            <span style={{
              backgroundColor: 'rgba(0, 255, 127, 0.12)', color: 'var(--accent-green)',
              border: '1px solid rgba(0,255,127,0.35)', padding: '2px 8px', borderRadius: '6px', fontSize: '11px', fontWeight: 800
            }}>
              {isSupabaseConfigured() ? 'SUPABASE LIVE' : 'LOCAL CACHE'}
            </span>
          </div>
          <p style={{ margin: 0, fontSize: '13px', color: 'var(--text-muted)' }}>
            Desarrollo activo: <strong style={{ color: 'var(--text-main)' }}>{currentProject || 'Residencial Campestre Los Encinos'}</strong>
          </p>
        </div>

        <div className="ar-toolbar">
          <div style={{ display: 'flex', borderRadius: '10px', overflow: 'hidden', border: '1px solid var(--border-subtle)' }}>
            <button
              type="button"
              onClick={() => setDisplayMode('map')}
              className={`ar-btn ar-btn-sm ${displayMode === 'map' ? 'ar-btn-primary' : 'ar-btn-secondary'}`}
              style={{ borderRadius: 0, border: 'none' }}
            >
              Plano Visual
            </button>
            <button
              type="button"
              onClick={() => setDisplayMode('table')}
              className={`ar-btn ar-btn-sm ${displayMode === 'table' ? 'ar-btn-primary' : 'ar-btn-secondary'}`}
              style={{ borderRadius: 0, border: 'none' }}
            >
              Inventario Tabla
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
              canImportLots && {
                key: 'import',
                label: 'Importar Excel / CSV',
                variant: 'ar-btn-outline-green',
                onClick: () => setShowImporterModal(true)
              },
              canEditMap && {
                key: 'builder',
                label: 'Editor Plano / Polígonos',
                variant: 'ar-btn-outline-purple',
                onClick: () => setShowMapBuilderModal(true)
              }
            ]}
          />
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
            Todos ({lots.length})
          </button>
          {Object.entries(LOT_STATUS_META).map(([key, meta]) => {
            const count = lots.filter(l => normalizeLotStatus(l.status) === key).length;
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
          <select className="ar-input" value={filterBlock} onChange={(e) => setFilterBlock(e.target.value)} style={{ padding: '7px 12px' }}>
            {blocks.map(b => <option key={b} value={b}>{b === 'ALL' ? 'Todas las Manzanas' : b}</option>)}
          </select>
          <div style={{ position: 'relative' }}>
            <span style={{ position: 'absolute', left: '10px', top: '9px', color: 'var(--text-muted)' }}><SearchIcon size={15} /></span>
            <input
              type="text"
              className="ar-input"
              placeholder="Buscar lote o cliente..."
              value={searchTerm}
              onChange={(e) => setSearchTerm(e.target.value)}
              style={{ paddingLeft: '32px', width: '210px' }}
            />
          </div>
          <div style={{ display: 'flex', alignItems: 'center', gap: '4px' }}>
            <button onClick={() => setZoomLevel(z => Math.max(0.7, z - 0.15))} className="ar-input" style={{ padding: '6px 10px', cursor: 'pointer' }}>-</button>
            <span className="tabular-nums" style={{ fontSize: '12px', minWidth: '42px', textAlign: 'center' }}>{Math.round(zoomLevel * 100)}%</span>
            <button onClick={() => setZoomLevel(z => Math.min(1.6, z + 0.15))} className="ar-input" style={{ padding: '6px 10px', cursor: 'pointer' }}>+</button>
          </div>
        </div>
      </div>

      {loading ? (
        <SkeletonTable rows={6} />
      ) : filteredLots.length === 0 ? (
        <EmptyState
          title="No hay lotes coincidentes"
          description="Ajusta el filtro de estatus o importa nuevos lotes desde Excel."
          actionLabel="Restablecer Filtros"
          onAction={() => { setFilterBlock('ALL'); setFilterStatus('ALL'); setSearchTerm(''); }}
        />
      ) : (
        <div style={{ display: 'flex', gap: '20px', alignItems: 'flex-start', flexWrap: 'wrap', minWidth: 0 }}>
          {displayMode === 'table' ? (
            <div className="ar-card ar-table-scroll" style={{ flex: '2 1 560px', minWidth: 0, padding: '16px' }}>
              <table className="tabular-nums" style={{ width: '100%', borderCollapse: 'collapse', fontSize: '13px' }}>
                <thead>
                  <tr style={{ textAlign: 'left', color: 'var(--text-muted)', borderBottom: '1px solid var(--border-subtle)' }}>
                    <th style={{ padding: '10px' }}>Lote</th>
                    <th style={{ padding: '10px' }}>Etapa / Mza</th>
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
                        <td style={{ padding: '10px' }}>{lot.stage || 'Etapa 1'}</td>
                        <td style={{ padding: '10px' }}>{lot.area} m²</td>
                        <td style={{ padding: '10px' }}>{lot.frontage || 10}m × {lot.depth || 20}m</td>
                        <td style={{ padding: '10px', fontWeight: 700 }}>${formatMXN(lot.total_price)}</td>
                        <td style={{ padding: '10px' }}><LotStatusBadge status={lot.status} /></td>
                        <td style={{ padding: '10px', color: 'var(--text-muted)' }}>{lot.client_name || '—'}</td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
          ) : (
          <div className="ar-card" style={{ flex: '2 1 560px', minWidth: 0, padding: '16px', overflow: 'auto', minHeight: '420px', maxHeight: '72dvh', backgroundColor: '#050811' }}>
            <div style={{ transform: `scale(${zoomLevel})`, transformOrigin: 'top left', transition: 'transform 0.15s ease' }}>
              <svg width="1060" height="680" viewBox="0 0 1060 680" style={{ display: 'block' }}>
                <rect x="20" y="20" width="1020" height="640" rx="20" fill="#070B14" stroke="#1E293B" strokeWidth="2" />
                <rect x="40" y="360" width="980" height="60" fill="#0C1322" stroke="#1F2937" strokeWidth="1.5" />
                <text x="530" y="395" fill="#64748B" fontSize="12" fontWeight="700" textAnchor="middle" letterSpacing="3">
                  AVENIDA CAMPESTRE PRINCIPAL
                </text>
                <rect x="475" y="40" width="45" height="320" fill="#0C1322" stroke="#1F2937" strokeWidth="1.5" />
                <rect x="915" y="80" width="100" height="260" rx="14" fill="#061B14" stroke="#00FF7F" strokeWidth="1.5" strokeDasharray="4 3" />
                <text x="965" y="210" fill="#00FF7F" fontSize="10" fontWeight="800" textAnchor="middle">CASA CLUB</text>
                <rect x="50" y="470" width="160" height="180" rx="14" fill="#061B14" stroke="#00FF7F" strokeWidth="1.5" strokeDasharray="4 3" />
                <text x="130" y="560" fill="#00FF7F" fontSize="11" fontWeight="800" textAnchor="middle">PARQUE LINEAL</text>

                {lots.map((lot, idx) => {
                  const statusKey = normalizeLotStatus(lot.status);
                  const meta = LOT_STATUS_META[statusKey] || LOT_STATUS_META.disponible;
                  const isSelected = selectedLot?.id === lot.id;
                  const isFiltered = filteredLots.some(fl => fl.id === lot.id);
                  const coords = getLotCoordinates(lot, idx);

                  return (
                    <g
                      key={lot.id}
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
                            x={coords.x} y={coords.y} width={coords.width} height={coords.height} rx="6"
                            fill={isSelected ? '#111C2E' : '#0B0F19'}
                            stroke={isSelected ? '#00F5FF' : meta.color}
                            strokeWidth={isSelected ? 3.5 : 1.8}
                          />
                          <rect x={coords.x + 4} y={coords.y + 4} width={coords.width - 8} height={6} rx="3" fill={meta.color} />
                          <text x={coords.x + coords.width / 2} y={coords.y + 36} fill="#FFFFFF" fontSize="14" fontWeight="800" textAnchor="middle">
                            {lot.lot_number}
                          </text>
                          <text x={coords.x + coords.width / 2} y={coords.y + 53} fill="#9CA3AF" fontSize="9" fontWeight="600" textAnchor="middle">
                            {lot.block}
                          </text>
                          <text x={coords.x + coords.width / 2} y={coords.y + 70} fill={meta.color} fontSize="10" fontWeight="700" textAnchor="middle">
                            {lot.area} m²
                          </text>
                        </>
                      )}
                    </g>
                  );
                })}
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
                  <LotStatusBadge status={selectedLot.status} />
                </div>

                <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: '10px', marginBottom: '14px' }}>
                  <div style={{ backgroundColor: 'var(--bg-surface)', padding: '10px', borderRadius: '10px', border: '1px solid var(--border-subtle)' }}>
                    <div style={{ fontSize: '11px', color: 'var(--text-muted)' }}>Superficie</div>
                    <div className="tabular-nums" style={{ fontSize: '15px', fontWeight: 800, color: 'var(--accent-cyan)' }}>{selectedLot.area} m²</div>
                  </div>
                  <div style={{ backgroundColor: 'var(--bg-surface)', padding: '10px', borderRadius: '10px', border: '1px solid var(--border-subtle)' }}>
                    <div style={{ fontSize: '11px', color: 'var(--text-muted)' }}>Dimensiones</div>
                    <div className="tabular-nums" style={{ fontSize: '14px', fontWeight: 700 }}>{selectedLot.frontage || 10}m × {selectedLot.depth || 20}m</div>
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
                  <div style={{ fontWeight: 600, marginTop: '2px' }}>{selectedLot.boundaries || selectedLot.boundaries_text || selectedLot.orientation || 'Norte 10m Calle Principal; Sur 10m Colindante'}</div>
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
                          <button
                            type="button"
                            onClick={() => setPreviewDoc(d)}
                            className="ar-btn ar-btn-sm ar-btn-outline-purple"
                            style={{ minHeight: '30px', padding: '4px 8px' }}
                          >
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
                      <SparklesIcon size={15} /> Simulador Rápido ({quoteMonths}M • {quoteInterestRate}% anual)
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

                {/* Chained Action Buttons respecting RBAC */}
                <div style={{ display: 'flex', flexDirection: 'column', gap: '8px' }}>
                  {canQuote && (
                    <button
                      onClick={() => setShowQuotationModal(true)}
                      className="ar-btn ar-btn-outline-cyan"
                      style={{ width: '100%' }}
                    >
                      📄 Cotizar y Tabla de Amortización
                    </button>
                  )}

                  {normalizeLotStatus(selectedLot.status) === 'disponible' && canReserve && (
                    <button
                      onClick={() => { setShowReservationModal(true); }}
                      className="ar-btn ar-btn-amber"
                      style={{ width: '100%' }}
                    >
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

                  {canEditMap && normalizeLotStatus(selectedLot.status) === 'disponible' && (
                    <button
                      onClick={() => { setEditPriceM2(String(selectedLot.price_per_m2 || 1250)); setShowPriceModal(true); }}
                      className="ar-btn ar-btn-sm ar-btn-secondary"
                      style={{ width: '100%' }}
                    >
                      💲 Ajustar Precio / m² (Con Auditoría)
                    </button>
                  )}

                  {['apartado', 'reservado', 'bloqueado', 'en_proceso'].includes(normalizeLotStatus(selectedLot.status)) && canCancelReserve && (
                    <button
                      onClick={() => setShowCancelModal(true)}
                      className="ar-btn ar-btn-sm ar-btn-outline-green"
                      style={{ width: '100%' }}
                    >
                      🔓 Cancelar / Liberar a Disponible (Con Motivo)
                    </button>
                  )}
                </div>
              </div>
            ) : (
              <div style={{ textAlign: 'center', padding: '40px 12px', color: 'var(--text-muted)' }}>
                <MapIcon size={42} color="var(--text-subtle)" />
                <h3 style={{ fontSize: '16px', color: 'var(--text-main)', margin: '12px 0 6px 0' }}>Selecciona un Lote</h3>
                <p style={{ fontSize: '13px' }}>Haz clic sobre cualquier parcela en el plano interactivo para ver su ficha técnica, cotizar, apartar o vender.</p>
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
              <button type="submit" disabled={processingTx} className="ar-btn ar-btn-amber" style={{ width: '100%' }}>
                {processingTx && <ActionSpinner />}
                {processingTx ? 'Procesando...' : 'Confirmar Apartado Atómico'}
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
                  <label style={{ fontSize: '11px', color: 'var(--text-muted)' }}>Tasa Anual (%)</label>
                  <input type="number" min="0" step="0.5" className="ar-input tabular-nums" style={{ width: '100%' }} value={quoteInterestRate} onChange={(e) => setQuoteInterestRate(Number(e.target.value) || 0)} />
                </div>
                <div>
                  <label style={{ fontSize: '11px', color: 'var(--text-muted)' }}>Descuento (MXN)</label>
                  <input type="number" min="0" step="1000" className="ar-input tabular-nums" style={{ width: '100%' }} value={saleDiscount} onChange={(e) => setSaleDiscount(Number(e.target.value) || 0)} />
                </div>
              </div>
              <div style={{ fontSize: '12px', color: 'var(--text-muted)', backgroundColor: 'var(--bg-surface)', padding: '10px', borderRadius: '8px' }}>
                Se ejecutará <strong>create_sale_atomic</strong> generando cuotas en <code>sale_installments</code>, comisión en <code>advisor_commissions</code> y entrega en <code>deeding_deliveries</code>.
              </div>
              <button type="submit" disabled={processingTx} className="ar-btn ar-btn-danger-solid" style={{ width: '100%' }}>
                {processingTx && <ActionSpinner />}
                {processingTx ? 'Procesando...' : 'Confirmar Venta Atómica'}
              </button>
            </form>
          </div>
        </div>
      )}

      {/* Chained Quotation Modal */}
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
        projectName={currentProject}
        user={user}
        onToast={onToast}
        onImported={(updatedLots) => setLots(updatedLots)}
      />

      <MapBuilderModal
        isOpen={showMapBuilderModal}
        onClose={() => setShowMapBuilderModal(false)}
        projectName={currentProject}
        lots={lots}
        user={user}
        onToast={onToast}
        onSaved={(updatedLots) => setLots(updatedLots)}
      />

      {/* Modal Cancelación / Liberación con Motivo Obligatorio */}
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

      {/* Modal Cambio de Precio Auditado */}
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
      <DocumentPreviewModal
        isOpen={Boolean(previewDoc)}
        onClose={() => setPreviewDoc(null)}
        doc={previewDoc}
        allVersions={previewDoc ? lotDocs.filter(x =>
          (x.doc_group || x.title || x.file_name) === (previewDoc.doc_group || previewDoc.title || previewDoc.file_name)
        ) : []}
        onSelectVersion={(v) => setPreviewDoc(v)}
      />
    </div>
  );
}
