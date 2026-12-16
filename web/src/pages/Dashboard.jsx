import React, { useState, useEffect } from 'react';
import * as XLSX from 'xlsx';
import { ErpService } from '../lib/erpService';
import { canPerformAction, canSelectProjects, hasGerenteScope, isAdminOrSuper, MODULES } from '../lib/permissions';
import { formatMXN } from '../lib/financialEngine';
import { buildExecutiveReportPdf } from '../lib/pdfGenerator';
import { DocumentOutputCenterModal } from '../components/DocumentOutputCenterModal';
import { LOT_STATUS_META, LotStatusBadge, SkeletonCards, SkeletonTable, ActionSpinner } from '../components/UIPrimitives';
import {
  BuildingIcon, DollarIcon, MapIcon, DownloadIcon, TrendingUpIcon,
  UsersIcon, PrinterIcon, BellIcon, PlusIcon, XIcon
} from '../components/Icons';

export default function Dashboard({ user, onNavigate, currentProject, projectsList = [], onProjectChange, companySettings, advisorMode = false }) {
  const savedDash = (() => {
    try { return JSON.parse(sessionStorage.getItem('ar_dash_filters') || '{}'); } catch { return {}; }
  })();
  const [loading, setLoading] = useState(true);
  const [exporting, setExporting] = useState(false);
  const [analytics, setAnalytics] = useState(null);
  const [radar, setRadar] = useState(null);
  const [execReportForModal, setExecReportForModal] = useState(null);
  const [showExecPdfModal, setShowExecPdfModal] = useState(false);
  const [filterStatus, setFilterStatus] = useState(savedDash.filterStatus || 'ALL');
  const [searchTerm, setSearchTerm] = useState(savedDash.searchTerm || '');
  const [remTitle, setRemTitle] = useState('');
  const [remCategory, setRemCategory] = useState('PAGO');
  const [remDate, setRemDate] = useState(new Date().toISOString().slice(0, 10));
  const [savingRem, setSavingRem] = useState(false);

  useEffect(() => {
    try {
      sessionStorage.setItem('ar_dash_filters', JSON.stringify({ filterStatus, searchTerm }));
    } catch { /* ignore */ }
  }, [filterStatus, searchTerm]);

  const loadDashboardData = async () => {
    const projectFilter = !currentProject || currentProject === '__ALL__' ? 'ALL' : currentProject;
    const [res, radarRes] = await Promise.all([
      ErpService.computeExecutiveAnalytics(),
      ErpService.computePaymentRadar({ user, projectFilter })
    ]);
    setAnalytics(res);
    setRadar(radarRes);
    setLoading(false);
  };

  useEffect(() => {
    let active = true;
    setLoading(true);
    const projectFilter = !currentProject || currentProject === '__ALL__' ? 'ALL' : currentProject;
    Promise.all([
      ErpService.computeExecutiveAnalytics(),
      ErpService.computePaymentRadar({ user, projectFilter })
    ]).then(([res, radarRes]) => {
      if (active) {
        setAnalytics(res);
        setRadar(radarRes);
        setLoading(false);
      }
    });
    return () => { active = false; };
  }, [currentProject, user?.email, user?.role]);

  if (loading || !analytics) {
    return (
      <div style={{ maxWidth: '1500px', margin: '0 auto', padding: '24px' }}>
        <SkeletonCards count={4} />
        <SkeletonTable rows={6} />
      </div>
    );
  }

  const projects = projectsList.length ? projectsList : analytics.projects;
  const canExport = canPerformAction(user, MODULES.REPORTS, 'export') && !advisorMode;
  const canSeeProfit = (isAdminOrSuper(user) || hasGerenteScope(user, 'view_net_costs_profit')) && !advisorMode;
  const canSeeAllProjects = canSelectProjects(user);

  const isAllMode = !currentProject || currentProject === '__ALL__';
  const activeProjObj = isAllMode ? null : projects.find(p => p.name === currentProject);

  const projectLots = analytics.lots.filter(l => {
    if (isAllMode || !activeProjObj) return true;
    return !l.project_code || l.project_code === activeProjObj.code || l.project_name === currentProject;
  });

  const totalInventoryValue = projectLots.reduce((s, l) => s + (Number(l.total_price) || 0), 0);
  const availableInventoryValue = projectLots
    .filter(l => (l.status || '').toLowerCase() === 'disponible')
    .reduce((s, l) => s + (Number(l.total_price) || 0), 0);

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

  const handleSaveReminder = async (e) => {
    e.preventDefault();
    if (!remTitle.trim() || savingRem) return;
    setSavingRem(true);
    try {
      await ErpService.saveUserReminder({
        title: remTitle.trim(),
        category: remCategory,
        due_date: remDate
      }, user);
      setRemTitle('');
      await loadDashboardData();
    } finally {
      setSavingRem(false);
    }
  };

  const handleDeleteReminder = async (id) => {
    await ErpService.deleteUserReminder(id, user);
    await loadDashboardData();
  };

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
    setExecReportForModal(report);
    setShowExecPdfModal(true);
  };

  const dashLogoSrc = companySettings?.useOfficialLogo !== false
    ? '/app_logo_action.png'
    : (companySettings?.logoUrl || '/app_logo_action.png');

  const isEmptySystem = projects.length === 0 && analytics.lots.length === 0 && analytics.clients.length === 0;

  return (
    <div style={{ maxWidth: '1540px', margin: '0 auto', padding: '24px 20px', color: 'var(--text-main)' }}>
      {/* Executive Header */}
      <div className="ar-section-panel" style={{ display: 'flex', flexWrap: 'wrap', justifyContent: 'space-between', alignItems: 'center', gap: '16px', marginBottom: '22px' }}>
        <div style={{ display: 'flex', alignItems: 'center', gap: '14px' }}>
          <div style={{ width: '54px', height: '54px', padding: '4px', borderRadius: '14px', border: '1px solid var(--border-subtle)', backgroundColor: 'rgba(255,255,255,0.95)', display: 'flex', alignItems: 'center', justifyContent: 'center', flexShrink: 0 }}>
            <img
              src={dashLogoSrc}
              alt={companySettings?.name || 'AR Control Lotes'}
              style={{ width: '100%', height: '100%', objectFit: 'contain' }}
              onError={(e) => {
                if (e.currentTarget.dataset.fallbackDone) return;
                e.currentTarget.dataset.fallbackDone = '1';
                e.currentTarget.src = '/ar_control_lotes_logo.png';
              }}
            />
          </div>
          <div>
            <div style={{ fontSize: '11px', fontWeight: 800, color: 'var(--accent-cyan)', letterSpacing: '1.2px', textTransform: 'uppercase' }}>
              DASHBOARD EJECUTIVO REAL • {companySettings?.name || 'AR CONTROL INTELIGENTE'}
            </div>
            <h1 style={{ fontSize: '24px', fontWeight: 800, margin: '2px 0' }}>Resumen Operativo y Financiero</h1>
            <p style={{ fontSize: '13px', color: 'var(--text-muted)', margin: 0 }}>
              Sesión: <strong>{user?.name}</strong> ({user?.role}) • Proyectos: <strong>{projects.length}</strong> • Avance Urbanización: <strong style={{ color: 'var(--accent-green)' }}>{analytics.avgUrbanizationPct}%</strong>
            </p>
          </div>
        </div>

        <div className="ar-toolbar no-print">
          {projects.length > 0 && canSeeAllProjects && (
            <select
              className="ar-input"
              value={currentProject || '__ALL__'}
              onChange={e => onProjectChange && onProjectChange(e.target.value)}
              style={{ fontWeight: 700 }}
            >
              <option value="__ALL__">Todos los proyectos ({projects.length})</option>
              {projects.map(p => <option key={p.id} value={p.name}>{p.name} ({p.code})</option>)}
            </select>
          )}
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

      {/* Onboarding Empty State CTA when no real data exists yet */}
      {isEmptySystem && (
        <div className="ar-card" style={{ padding: '24px', marginBottom: '22px', border: '1px solid var(--accent-cyan)', display: 'flex', flexWrap: 'wrap', justifyContent: 'space-between', alignItems: 'center', gap: '16px' }}>
          <div>
            <div style={{ fontSize: '11px', fontWeight: 800, color: 'var(--accent-cyan)', textTransform: 'uppercase' }}>
              SISTEMA LIMPIO — 100% DATOS REALES (SIN REGISTROS FICTICIOS)
            </div>
            <h2 style={{ fontSize: '18px', fontWeight: 800, margin: '4px 0' }}>Comienza registrando tu primer desarrollo o cliente</h2>
            <p style={{ fontSize: '13px', color: 'var(--text-muted)', margin: 0 }}>
              Los indicadores muestran $0.00 MXN y 0 registros hasta que captures tu operación real en la plataforma.
            </p>
          </div>
          <div className="ar-toolbar">
            <button type="button" onClick={() => onNavigate('projects')} className="ar-btn ar-btn-primary">
              <PlusIcon size={15} color="#030712" /> Crear Proyecto
            </button>
            <button type="button" onClick={() => onNavigate('map')} className="ar-btn ar-btn-outline-green">
              Importar Lotes (Excel/CSV)
            </button>
            <button type="button" onClick={() => onNavigate('crm')} className="ar-btn ar-btn-outline-purple">
              Registrar Cliente
            </button>
          </div>
        </div>
      )}

      {/* Real KPI Grid */}
      <div className="tabular-nums" style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(230px, 1fr))', gap: '16px', marginBottom: '22px' }}>
        <div className="ar-card ar-card-stagger" style={{ padding: '18px', borderLeft: '4px solid var(--accent-cyan)', animationDelay: '20ms' }}>
          <div style={{ display: 'flex', justifyContent: 'space-between', color: 'var(--text-muted)', fontSize: '12px', fontWeight: 700 }}>
            <span>VALOR INVENTARIO REAL</span>
            <BuildingIcon size={17} color="var(--accent-cyan)" />
          </div>
          <div style={{ fontSize: '24px', fontWeight: 800, marginTop: '8px' }}>${formatMXN(totalInventoryValue)}</div>
          <div style={{ fontSize: '12px', color: 'var(--accent-green)', marginTop: '4px' }}>
            Disponible: ${formatMXN(availableInventoryValue)} ({statusCounts.disponible} lotes)
          </div>
        </div>

        <div className="ar-card ar-card-stagger" style={{ padding: '18px', borderLeft: '4px solid var(--accent-green)', animationDelay: '65ms' }}>
          <div style={{ display: 'flex', justifyContent: 'space-between', color: 'var(--text-muted)', fontSize: '12px', fontWeight: 700 }}>
            <span>COBRANZA REAL (MES / TOTAL)</span>
            <DollarIcon size={17} color="var(--accent-green)" />
          </div>
          <div style={{ fontSize: '24px', fontWeight: 800, color: 'var(--accent-green)', marginTop: '8px' }}>${formatMXN(analytics.collectedMonth)}</div>
          <div style={{ fontSize: '12px', color: 'var(--text-muted)', marginTop: '4px' }}>
            Hoy: ${formatMXN(analytics.collectedToday)} • 7d: ${formatMXN(analytics.collectedWeek)}
          </div>
        </div>

        <div className="ar-card ar-card-stagger" style={{ padding: '18px', borderLeft: '4px solid var(--accent-rose)', animationDelay: '110ms' }}>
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

        {canSeeProfit ? (
          <div className="ar-card ar-card-stagger" style={{ padding: '18px', borderLeft: '4px solid var(--accent-purple)', animationDelay: '155ms' }}>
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
        ) : (
          <div className="ar-card ar-card-stagger" style={{ padding: '18px', borderLeft: '4px solid var(--accent-purple)', animationDelay: '155ms' }}>
            <div style={{ display: 'flex', justifyContent: 'space-between', color: 'var(--text-muted)', fontSize: '12px', fontWeight: 700 }}>
              <span>{advisorMode ? 'AVANCE COMERCIAL' : 'VENTAS Y COMISIONES'}</span>
              <UsersIcon size={17} color="var(--accent-purple)" />
            </div>
            <div style={{ fontSize: '24px', fontWeight: 800, color: 'var(--accent-cyan)', marginTop: '8px' }}>
              {analytics.sales.length} operaciones
            </div>
            <div style={{ fontSize: '12px', color: 'var(--text-muted)', marginTop: '4px' }}>
              {advisorMode
                ? `${statusCounts.disponible} lotes disponibles para cotizar`
                : `Comisiones pendientes: $${formatMXN(analytics.pendingCommissions)}`}
            </div>
          </div>
        )}
      </div>

      {/* Radar de Pagos, Vencimientos y Recordatorios */}
      {radar && (
        <div className="ar-section-panel" style={{ marginBottom: '22px' }}>
          <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', flexWrap: 'wrap', gap: '10px', marginBottom: '14px' }}>
            <div style={{ display: 'flex', alignItems: 'center', gap: '8px' }}>
              <BellIcon size={18} color="var(--accent-amber)" />
              <h2 style={{ fontSize: '16px', fontWeight: 800, margin: 0 }}>Radar de Pagos, Vencimientos y Seguimiento CRM</h2>
            </div>
            <span style={{ fontSize: '11px', color: 'var(--text-muted)', fontWeight: 700 }}>
              Calculado 100% desde cuotas y clientes reales
            </span>
          </div>

          <div className="tabular-nums" style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(185px, 1fr))', gap: '12px', marginBottom: '16px' }}>
            <div style={{ padding: '12px', borderRadius: '14px', backgroundColor: 'var(--bg-surface)', border: '1px solid var(--border-subtle)' }}>
              <div style={{ fontSize: '11px', color: 'var(--text-muted)', fontWeight: 700 }}>PAGOS PENDIENTES</div>
              <div style={{ fontSize: '18px', fontWeight: 800, color: 'var(--accent-cyan)' }}>{radar.pendingPayments.count} cuotas</div>
              <div style={{ fontSize: '11px', color: 'var(--text-muted)' }}>${formatMXN(radar.pendingPayments.amount)} MXN</div>
            </div>
            <div style={{ padding: '12px', borderRadius: '14px', backgroundColor: 'var(--bg-surface)', border: '1px solid var(--border-subtle)' }}>
              <div style={{ fontSize: '11px', color: 'var(--text-muted)', fontWeight: 700 }}>HOY / PRÓXIMOS 7 DÍAS</div>
              <div style={{ fontSize: '18px', fontWeight: 800, color: 'var(--accent-amber)' }}>
                {radar.upcomingToday.count} hoy · {radar.upcoming7Days.count} (7d)
              </div>
              <div style={{ fontSize: '11px', color: 'var(--text-muted)' }}>
                ${formatMXN(radar.upcomingToday.amount + radar.upcoming7Days.amount)} MXN
              </div>
            </div>
            <div style={{ padding: '12px', borderRadius: '14px', backgroundColor: 'var(--bg-surface)', border: '1px solid var(--border-subtle)' }}>
              <div style={{ fontSize: '11px', color: 'var(--text-muted)', fontWeight: 700 }}>PRÓXIMOS 15 DÍAS</div>
              <div style={{ fontSize: '18px', fontWeight: 800, color: 'var(--accent-green)' }}>{radar.upcoming15Days.count} cuotas</div>
              <div style={{ fontSize: '11px', color: 'var(--text-muted)' }}>${formatMXN(radar.upcoming15Days.amount)} MXN</div>
            </div>
            <div style={{ padding: '12px', borderRadius: '14px', backgroundColor: 'var(--bg-surface)', border: '1px solid rgba(244,63,94,0.35)' }}>
              <div style={{ fontSize: '11px', color: 'var(--accent-rose)', fontWeight: 700 }}>VENCIDOS + MORA</div>
              <div style={{ fontSize: '18px', fontWeight: 800, color: 'var(--accent-rose)' }}>{radar.overduePayments.count} cuotas</div>
              <div style={{ fontSize: '11px', color: 'var(--text-muted)' }}>${formatMXN(radar.overduePayments.total)} MXN</div>
            </div>
            <div style={{ padding: '12px', borderRadius: '14px', backgroundColor: 'var(--bg-surface)', border: '1px solid var(--border-subtle)' }}>
              <div style={{ fontSize: '11px', color: 'var(--accent-purple)', fontWeight: 700 }}>PRÓXIMOS PROSPECTOS</div>
              <div style={{ fontSize: '18px', fontWeight: 800, color: 'var(--accent-purple)' }}>{radar.upcomingProspects.count} activos</div>
              <div style={{ fontSize: '11px', color: 'var(--text-muted)' }}>{radar.activeReservations.length} apartados vigentes</div>
            </div>
          </div>

          <form onSubmit={handleSaveReminder} className="ar-toolbar" style={{ marginBottom: radar.manualReminders.length ? '10px' : 0 }}>
            <input
              type="text"
              className="ar-input"
              placeholder="Nuevo recordatorio (cobro, llamada o visita)..."
              value={remTitle}
              onChange={(e) => setRemTitle(e.target.value)}
              style={{ flex: '1 1 220px' }}
            />
            <select className="ar-input" value={remCategory} onChange={(e) => setRemCategory(e.target.value)}>
              <option value="PAGO">Cobro / Pago</option>
              <option value="PROSPECTO">Seguimiento Prospecto</option>
              <option value="ESCRITURA">Escrituración</option>
            </select>
            <input type="date" className="ar-input" value={remDate} onChange={(e) => setRemDate(e.target.value)} />
            <button type="submit" disabled={savingRem || !remTitle.trim()} className="ar-btn ar-btn-sm ar-btn-outline-amber">
              {savingRem ? <ActionSpinner size={12} /> : <PlusIcon size={14} />}
              Agendar Recordatorio
            </button>
          </form>

          {radar.manualReminders.length > 0 && (
            <div style={{ display: 'flex', flexWrap: 'wrap', gap: '8px', marginTop: '8px' }}>
              {radar.manualReminders.map(r => (
                <div key={r.id} style={{
                  display: 'inline-flex', alignItems: 'center', gap: '8px', padding: '6px 12px',
                  borderRadius: '999px', backgroundColor: 'var(--bg-surface)', border: '1px solid var(--border-subtle)', fontSize: '12px'
                }}>
                  <span style={{ fontWeight: 800, color: 'var(--accent-amber)' }}>{r.category}</span>
                  <span>{r.title}</span>
                  <span style={{ color: 'var(--text-muted)' }}>({r.due_date})</span>
                  <button
                    type="button"
                    aria-label="Eliminar recordatorio"
                    onClick={() => handleDeleteReminder(r.id)}
                    style={{ background: 'none', border: 'none', color: 'var(--accent-rose)', cursor: 'pointer', padding: 0, display: 'inline-flex' }}
                  >
                    <XIcon size={14} />
                  </button>
                </div>
              ))}
            </div>
          )}
        </div>
      )}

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
          <h3 style={{ fontSize: '15px', fontWeight: 800, marginBottom: '12px' }}>Rendimiento Real de Asesores</h3>
          {analytics.advisorPerformance.length === 0 ? (
            <div style={{ padding: '18px 0', fontSize: '13px', color: 'var(--text-muted)' }}>
              Sin ventas ni comisiones registradas todavía.
            </div>
          ) : (
            <table className="tabular-nums" style={{ width: '100%', borderCollapse: 'collapse', fontSize: '12px' }}>
              <thead>
                <tr style={{ textAlign: 'left', color: 'var(--text-muted)', borderBottom: '1px solid var(--border-subtle)' }}>
                  <th style={{ padding: '8px' }}>Asesor</th>
                  <th style={{ padding: '8px' }}>Ventas</th>
                  <th style={{ padding: '8px' }}>Colocado</th>
                  {!advisorMode && <th style={{ padding: '8px' }}>Comisión Pend.</th>}
                </tr>
              </thead>
              <tbody>
                {analytics.advisorPerformance.map(a => (
                  <tr key={a.advisor} style={{ borderBottom: '1px solid var(--border-subtle)' }}>
                    <td style={{ padding: '8px', fontWeight: 700 }}>{a.advisor}</td>
                    <td style={{ padding: '8px' }}>{a.salesCount}</td>
                    <td style={{ padding: '8px', color: 'var(--accent-green)', fontWeight: 700 }}>${formatMXN(a.salesAmount)}</td>
                    {!advisorMode && <td style={{ padding: '8px', color: 'var(--accent-amber)' }}>${formatMXN(a.pendingCommissions)}</td>}
                  </tr>
                ))}
              </tbody>
            </table>
          )}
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
            {filteredLots.length === 0 ? (
              <tr>
                <td colSpan={6} style={{ padding: '24px', textAlign: 'center', color: 'var(--text-muted)' }}>
                  No hay lotes registrados en este desarrollo todavía.
                </td>
              </tr>
            ) : filteredLots.slice(0, 15).map(lot => (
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
      {execReportForModal && (
        <DocumentOutputCenterModal
          isOpen={showExecPdfModal}
          onClose={() => setShowExecPdfModal(false)}
          title="Reporte Financiero Ejecutivo Consolidado"
          docType="REPORTE_EJECUTIVO"
          folio={`DASH-EJEC-${new Date().toISOString().slice(0, 10)}`}
          allowPaperFormats={true}
          pdfFileName={`AR_CONTROL_EJECUTIVO_${new Date().toISOString().slice(0, 10)}.pdf`}
          user={user}
          buildPdfBlob={({ format, notes, signature }) => buildExecutiveReportPdf({
            report: execReportForModal,
            format,
            companySettings,
            notes,
            signature
          })}
          renderPreview={({ format }) => {
            const sum = execReportForModal.summary || {};
            return (
              <div style={{ fontSize: '12px', color: '#0F172A' }}>
                <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', borderBottom: '2px solid #0284C7', paddingBottom: '10px', marginBottom: '12px', flexWrap: 'wrap', gap: '10px' }}>
                  <div style={{ display: 'flex', alignItems: 'center', gap: '10px' }}>
                    {companySettings?.showLogoOnReceipts !== false && (
                      <img src={dashLogoSrc} alt={companySettings?.name || 'AR Control Lotes'} style={{ width: '44px', height: '44px', objectFit: 'contain', borderRadius: '8px', border: '1px solid #CBD5E1', padding: '2px', backgroundColor: '#FFF' }} />
                    )}
                    <div>
                      <div style={{ fontSize: '16px', fontWeight: 800, color: '#0284C7' }}>{companySettings?.name || 'AR CONTROL INTELIGENTE'}</div>
                      <div style={{ fontSize: '11px', color: '#334155', fontWeight: 600 }}>
                        {companySettings?.slogan || 'Control Inmobiliario Inteligente'} · Formato {format === 'oficio' ? 'Oficio (Legal MX)' : 'Carta'}
                      </div>
                      {companySettings?.fiscalAddress && (
                        <div style={{ fontSize: '10px', color: '#475569' }}>{companySettings.fiscalAddress}</div>
                      )}
                    </div>
                  </div>
                  <div style={{ textAlign: 'right', fontSize: '10.5px', color: '#475569' }}>
                    <div style={{ fontWeight: 700, color: '#0F172A' }}>Corte: {new Date().toLocaleDateString('es-MX')}</div>
                    {companySettings?.rfc && <div>RFC: {companySettings.rfc}</div>}
                    {(companySettings?.phone || companySettings?.email) && (
                      <div>{[companySettings.phone, companySettings.email].filter(Boolean).join(' · ')}</div>
                    )}
                  </div>
                </div>
                <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(170px, 1fr))', gap: '8px' }}>
                  <div><strong>Ingresos Cobrados:</strong> ${formatMXN(sum.totalCollected)} MXN</div>
                  <div><strong>Cartera Vencida + Mora:</strong> ${formatMXN(sum.overdueTotalWithMoratory)} MXN</div>
                  <div><strong>Lotes Disponibles:</strong> {sum.availableLotsCount} ({formatMXN(sum.availableAreaM2)} m²)</div>
                  <div><strong>Valor Disponible:</strong> ${formatMXN(sum.availableCommercialValue)} MXN</div>
                  <div><strong>Egresos Obra:</strong> ${formatMXN(sum.totalExpenses)} MXN</div>
                  <div><strong>Utilidad Real:</strong> ${formatMXN(sum.realProfit)} MXN</div>
                </div>
              </div>
            );
          }}
        />
      )}
    </div>
  );
}
