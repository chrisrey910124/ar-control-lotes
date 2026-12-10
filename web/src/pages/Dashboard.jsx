import React, { useState, useEffect } from 'react';
import * as XLSX from 'xlsx';
import { ErpService } from '../lib/erpService';
import { canPerformAction, MODULES } from '../lib/permissions';
import { formatMXN } from '../lib/financialEngine';
import { buildExecutiveReportPdf, downloadBlobFile } from '../lib/pdfGenerator';
import { LOT_STATUS_META, LotStatusBadge, SkeletonCards, SkeletonTable, ActionSpinner } from '../components/UIPrimitives';
import { BuildingIcon, DollarIcon, MapIcon, DownloadIcon, TrendingUpIcon, UsersIcon, PrinterIcon } from '../components/Icons';

export default function Dashboard({ user, onNavigate, currentProject, projectsList = [], onProjectChange, companySettings }) {
  const savedDash = (() => {
    try { return JSON.parse(sessionStorage.getItem('ar_dash_filters') || '{}'); } catch { return {}; }
  })();
  const [loading, setLoading] = useState(true);
  const [exporting, setExporting] = useState(false);
  const [analytics, setAnalytics] = useState(null);
  const [filterStatus, setFilterStatus] = useState(savedDash.filterStatus || 'ALL');
  const [searchTerm, setSearchTerm] = useState(savedDash.searchTerm || '');

  useEffect(() => {
    try {
      sessionStorage.setItem('ar_dash_filters', JSON.stringify({ filterStatus, searchTerm }));
    } catch { /* ignore */ }
  }, [filterStatus, searchTerm]);

  useEffect(() => {
    let active = true;
    ErpService.computeExecutiveAnalytics().then(res => {
      if (active) {
        setAnalytics(res);
        setLoading(false);
      }
    });
    return () => { active = false; };
  }, [currentProject]);

  if (loading || !analytics) {
    return (
      <div style={{ maxWidth: '1500px', margin: '0 auto', padding: '24px' }}>
        <SkeletonCards count={4} />
        <SkeletonTable rows={6} />
      </div>
    );
  }

  const projects = projectsList.length ? projectsList : analytics.projects;
  const canExport = canPerformAction(user, MODULES.REPORTS, 'export');

  const projectLots = analytics.lots.filter(l => {
    const activeProjObj = projects.find(p => p.name === currentProject);
    if (!currentProject || !activeProjObj) return true;
    return !l.project_code || l.project_code === activeProjObj.code || l.project_name === currentProject;
  });

  const statusCounts = {
    disponible: projectLots.filter(l => (l.status || '').toLowerCase() === 'disponible').length,
    apartado: projectLots.filter(l => (l.status || '').toLowerCase() === 'apartado').length,
    reservado: projectLots.filter(l => (l.status || '').toLowerCase() === 'reservado').length,
    vendido: projectLots.filter(l => (l.status || '').toLowerCase() === 'vendido').length,
    bloqueado: projectLots.filter(l => (l.status || '').toLowerCase() === 'bloqueado').length,
    en_proceso: projectLots.filter(l => (l.status || '').toLowerCase() === 'en_proceso').length
  };

  const filteredLots = projectLots.filter(l => {
    const st = (l.status || 'disponible').toLowerCase();
    const matchStatus = filterStatus === 'ALL' || st === filterStatus;
    const q = searchTerm.trim().toLowerCase();
    const matchSearch = !q ||
      String(l.lot_number || '').toLowerCase().includes(q) ||
      (l.block || '').toLowerCase().includes(q) ||
      (l.client_name || '').toLowerCase().includes(q);
    return matchStatus && matchSearch;
  });

  const handleExportDashboardXlsx = async () => {
    if (exporting) return;
    setExporting(true);
    try {
      await new Promise(resolve => setTimeout(resolve, 60));
      const wb = XLSX.utils.book_new();
      XLSX.utils.book_append_sheet(wb, XLSX.utils.json_to_sheet(projectLots), 'Inventario_Proyecto');
      XLSX.utils.book_append_sheet(wb, XLSX.utils.json_to_sheet(analytics.payments), 'Cobranza');
      XLSX.utils.book_append_sheet(wb, XLSX.utils.json_to_sheet(analytics.advisorPerformance), 'Asesores');
      XLSX.writeFile(wb, `Dashboard_AR_Control_${new Date().toISOString().slice(0, 10)}.xlsx`);
    } finally {
      setExporting(false);
    }
  };

  const handleExportDashboardPdf = async () => {
    const report = await ErpService.computeConsolidatedExecutiveReport();
    const blob = buildExecutiveReportPdf({ report, companySettings });
    downloadBlobFile(blob, `AR_CONTROL_EJECUTIVO_${new Date().toISOString().slice(0, 10)}.pdf`);
  };

  const dashLogoSrc = companySettings?.useOfficialLogo !== false
    ? '/assets/aistudio/app_logo_action_3fb2cecf.png'
    : (companySettings?.logoUrl || '/ar_control_lotes_logo.png');

  return (
    <div style={{ maxWidth: '1540px', margin: '0 auto', padding: '24px 20px', color: 'var(--text-main)' }}>
      {/* Executive Header */}
      <div style={{ display: 'flex', flexWrap: 'wrap', justifyContent: 'space-between', alignItems: 'center', gap: '16px', marginBottom: '22px' }}>
        <div style={{ display: 'flex', alignItems: 'center', gap: '14px' }}>
          <div style={{ width: '54px', height: '54px', padding: '4px', borderRadius: '12px', border: '1px solid var(--border-subtle)', backgroundColor: 'rgba(255,255,255,0.95)', display: 'flex', alignItems: 'center', justifyContent: 'center', flexShrink: 0 }}>
            <img
              src={dashLogoSrc}
              alt={companySettings?.name || 'AR Control Lotes'}
              style={{ width: '100%', height: '100%', objectFit: 'contain' }}
            />
          </div>
          <div>
            <div style={{ fontSize: '11px', fontWeight: 800, color: 'var(--accent-cyan)', letterSpacing: '1.2px', textTransform: 'uppercase' }}>
              DASHBOARD EJECUTIVO REAL • {companySettings?.name || 'AR CONTROL INTELIGENTE'}
            </div>
            <h1 style={{ fontSize: '24px', fontWeight: 800, margin: '2px 0' }}>Resumen Operativo y Financiero</h1>
            <p style={{ fontSize: '13px', color: 'var(--text-muted)', margin: 0 }}>
              Sesión: <strong>{user?.name}</strong> ({user?.role}) • Avance Urbanización: <strong style={{ color: 'var(--accent-green)' }}>{analytics.avgUrbanizationPct}%</strong>
            </p>
          </div>
        </div>

        <div className="ar-toolbar no-print">
          <select
            className="ar-input"
            value={currentProject || ''}
            onChange={e => onProjectChange && onProjectChange(e.target.value)}
            style={{ fontWeight: 700 }}
          >
            {projects.map(p => <option key={p.id} value={p.name}>{p.name} ({p.code})</option>)}
          </select>
          {canExport && (
            <>
              <button
                onClick={handleExportDashboardXlsx}
                disabled={exporting}
                className="ar-btn ar-btn-sm ar-btn-outline-green"
              >
                {exporting ? <ActionSpinner size={13} /> : <DownloadIcon size={15} />}
                {exporting ? 'Exportando...' : 'Excel (.xlsx)'}
              </button>
              <button onClick={handleExportDashboardPdf} className="ar-btn ar-btn-sm ar-btn-outline-cyan">
                <PrinterIcon size={15} /> PDF Ejecutivo
              </button>
            </>
          )}
        </div>
      </div>

      {/* Real KPI Grid */}
      <div className="tabular-nums" style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(230px, 1fr))', gap: '16px', marginBottom: '22px' }}>
        <div className="ar-card" style={{ padding: '18px', borderLeft: '4px solid var(--accent-cyan)' }}>
          <div style={{ display: 'flex', justifyContent: 'space-between', color: 'var(--text-muted)', fontSize: '12px', fontWeight: 700 }}>
            <span>VALOR INVENTARIO TOTAL</span>
            <BuildingIcon size={17} color="var(--accent-cyan)" />
          </div>
          <div style={{ fontSize: '24px', fontWeight: 800, marginTop: '8px' }}>${formatMXN(analytics.totalInventoryValue)}</div>
          <div style={{ fontSize: '12px', color: 'var(--accent-green)', marginTop: '4px' }}>
            Disponible: ${formatMXN(analytics.availableInventoryValue)} ({statusCounts.disponible} lotes)
          </div>
        </div>

        <div className="ar-card" style={{ padding: '18px', borderLeft: '4px solid var(--accent-green)' }}>
          <div style={{ display: 'flex', justifyContent: 'space-between', color: 'var(--text-muted)', fontSize: '12px', fontWeight: 700 }}>
            <span>COBRANZA REAL (MES / TOTAL)</span>
            <DollarIcon size={17} color="var(--accent-green)" />
          </div>
          <div style={{ fontSize: '24px', fontWeight: 800, color: 'var(--accent-green)', marginTop: '8px' }}>${formatMXN(analytics.collectedMonth)}</div>
          <div style={{ fontSize: '12px', color: 'var(--text-muted)', marginTop: '4px' }}>
            Hoy: ${formatMXN(analytics.collectedToday)} • 7d: ${formatMXN(analytics.collectedWeek)}
          </div>
        </div>

        <div className="ar-card" style={{ padding: '18px', borderLeft: '4px solid var(--accent-rose)' }}>
          <div style={{ display: 'flex', justifyContent: 'space-between', color: 'var(--text-muted)', fontSize: '12px', fontWeight: 700 }}>
            <span>CARTERA VENCIDA + MORA</span>
            <TrendingUpIcon size={17} color="var(--accent-rose)" />
          </div>
          <div style={{ fontSize: '24px', fontWeight: 800, color: 'var(--accent-rose)', marginTop: '8px' }}>
            ${formatMXN(analytics.overduePortfolio + analytics.totalMoratoryPending)}
          </div>
          <div style={{ fontSize: '12px', color: 'var(--accent-amber)', marginTop: '4px' }}>
            {analytics.overdueInstallments.length} cuotas vencidas • {analytics.upcomingReservations.length} apartados activos
          </div>
        </div>

        <div className="ar-card" style={{ padding: '18px', borderLeft: '4px solid var(--accent-purple)' }}>
          <div style={{ display: 'flex', justifyContent: 'space-between', color: 'var(--text-muted)', fontSize: '12px', fontWeight: 700 }}>
            <span>UTILIDAD REAL DEL PROYECTO</span>
            <UsersIcon size={17} color="var(--accent-purple)" />
          </div>
          <div style={{ fontSize: '24px', fontWeight: 800, color: analytics.realProfit >= 0 ? 'var(--accent-cyan)' : 'var(--accent-rose)', marginTop: '8px' }}>
            ${formatMXN(analytics.realProfit)}
          </div>
          <div style={{ fontSize: '12px', color: 'var(--text-muted)', marginTop: '4px' }}>
            Comisiones pendientes: ${formatMXN(analytics.pendingCommissions)}
          </div>
        </div>
      </div>

      {/* 6-Status Distribution Chart & Advisor Leaderboard */}
      <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(320px, 1fr))', gap: '16px', marginBottom: '22px' }}>
        <div className="ar-card" style={{ padding: '20px' }}>
          <h3 style={{ fontSize: '15px', fontWeight: 800, marginBottom: '12px' }}>Distribución Real de Inventario (6 Estados)</h3>
          <div style={{ display: 'flex', flexDirection: 'column', gap: '10px' }} className="tabular-nums">
            {Object.entries(LOT_STATUS_META).map(([key, meta]) => {
              const count = statusCounts[key] || 0;
              const pct = projectLots.length ? Math.round((count / projectLots.length) * 100) : 0;
              return (
                <div key={key}>
                  <div style={{ display: 'flex', justifyContent: 'space-between', fontSize: '12px', marginBottom: '4px' }}>
                    <span style={{ fontWeight: 700, color: meta.color }}>{meta.label}</span>
                    <span>{count} lotes ({pct}%)</span>
                  </div>
                  <div style={{ height: '8px', borderRadius: '999px', backgroundColor: 'var(--bg-surface)', overflow: 'hidden' }}>
                    <div style={{ width: `${pct}%`, height: '100%', backgroundColor: meta.color }} />
                  </div>
                </div>
              );
            })}
          </div>
        </div>

        <div className="ar-card" style={{ padding: '20px', overflowX: 'auto' }}>
          <h3 style={{ fontSize: '15px', fontWeight: 800, marginBottom: '12px' }}>Rendimiento de Asesores y Prospectos</h3>
          <table className="tabular-nums" style={{ width: '100%', borderCollapse: 'collapse', fontSize: '12px' }}>
            <thead>
              <tr style={{ textAlign: 'left', color: 'var(--text-muted)', borderBottom: '1px solid var(--border-subtle)' }}>
                <th style={{ padding: '8px' }}>Asesor</th>
                <th style={{ padding: '8px' }}>Ventas</th>
                <th style={{ padding: '8px' }}>Colocado</th>
                <th style={{ padding: '8px' }}>Comisión Pend.</th>
              </tr>
            </thead>
            <tbody>
              {analytics.advisorPerformance.map(a => (
                <tr key={a.advisor} style={{ borderBottom: '1px solid var(--border-subtle)' }}>
                  <td style={{ padding: '8px', fontWeight: 700 }}>{a.advisor}</td>
                  <td style={{ padding: '8px' }}>{a.salesCount}</td>
                  <td style={{ padding: '8px', color: 'var(--accent-green)', fontWeight: 700 }}>${formatMXN(a.salesAmount)}</td>
                  <td style={{ padding: '8px', color: 'var(--accent-amber)' }}>${formatMXN(a.pendingCommissions)}</td>
                </tr>
              ))}
            </tbody>
          </table>
          <div className="ar-toolbar" style={{ marginTop: '12px' }}>
            <button onClick={() => onNavigate('map')} className="ar-btn ar-btn-sm ar-btn-outline-cyan">
              Ir a Lotificación
            </button>
            <button onClick={() => onNavigate('cash_register')} className="ar-btn ar-btn-sm ar-btn-outline-green">
              Abrir Caja
            </button>
          </div>
        </div>
      </div>

      {/* Live Inventory Quick Table */}
      <div className="ar-card ar-table-scroll" style={{ padding: '20px' }}>
        <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', flexWrap: 'wrap', gap: '10px', marginBottom: '14px' }}>
          <h3 style={{ fontSize: '16px', fontWeight: 800, margin: 0 }}>Lotes del Desarrollo ({filteredLots.length})</h3>
          <div className="ar-toolbar">
            <select className="ar-input" value={filterStatus} onChange={e => setFilterStatus(e.target.value)}>
              <option value="ALL">Todos los estatus</option>
              {Object.entries(LOT_STATUS_META).map(([k, m]) => <option key={k} value={k}>{m.label}</option>)}
            </select>
            <input className="ar-input" placeholder="Buscar lote o cliente..." value={searchTerm} onChange={e => setSearchTerm(e.target.value)} />
          </div>
        </div>

        <table className="tabular-nums" style={{ width: '100%', borderCollapse: 'collapse', fontSize: '13px' }}>
          <thead>
            <tr style={{ textAlign: 'left', color: 'var(--text-muted)', borderBottom: '1px solid var(--border-subtle)' }}>
              <th style={{ padding: '10px' }}>Lote</th>
              <th style={{ padding: '10px' }}>Superficie</th>
              <th style={{ padding: '10px' }}>Precio Total</th>
              <th style={{ padding: '10px' }}>Estatus</th>
              <th style={{ padding: '10px' }}>Titular</th>
              <th style={{ padding: '10px' }}>Acción</th>
            </tr>
          </thead>
          <tbody>
            {filteredLots.slice(0, 15).map(lot => (
              <tr key={lot.id} style={{ borderBottom: '1px solid var(--border-subtle)' }}>
                <td style={{ padding: '10px', fontWeight: 800 }}>{lot.block}-{lot.lot_number}</td>
                <td style={{ padding: '10px' }}>{lot.area} m²</td>
                <td style={{ padding: '10px', fontWeight: 700 }}>${formatMXN(lot.total_price)}</td>
                <td style={{ padding: '10px' }}><LotStatusBadge status={lot.status} /></td>
                <td style={{ padding: '10px', color: 'var(--text-muted)' }}>{lot.client_name || '—'}</td>
                <td style={{ padding: '10px' }}>
                  <button onClick={() => onNavigate('lots')} className="ar-btn ar-btn-sm ar-btn-outline-cyan">
                    <MapIcon size={12} /> Ver Ficha
                  </button>
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </div>
  );
}
