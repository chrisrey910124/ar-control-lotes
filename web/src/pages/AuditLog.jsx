import React, { useState, useEffect, useMemo } from 'react';
import * as XLSX from 'xlsx';
import { ErpService } from '../lib/erpService';
import { formatMXN } from '../lib/financialEngine';
import { isAdminOrSuper, hasGerenteScope } from '../lib/permissions';
import { buildExecutiveReportPdf, shareOrDownloadPdf } from '../lib/pdfGenerator';
import { DocumentOutputCenterModal } from '../components/DocumentOutputCenterModal';
import { ActionSpinner, ResponsiveActionGroup } from '../components/UIPrimitives';
import { VoiceMicButton } from '../components/VoiceMicButton';
import { RefreshIcon, DownloadIcon, SearchIcon, ShieldLockIcon, BarChartIcon, PrinterIcon, ShareIcon } from '../components/Icons';

const FILTER_KEY = 'ar_audit_filter_state';

function formatAuditDiff(val) {
  if (!val) return null;
  if (typeof val === 'string') return val;
  try {
    return JSON.stringify(val);
  } catch {
    return String(val);
  }
}

export const AuditLog = ({ user, companySettings, onToast }) => {
  const savedState = (() => {
    try { return JSON.parse(sessionStorage.getItem(FILTER_KEY) || '{}'); } catch { return {}; }
  })();

  const [activeTab, setActiveTab] = useState(savedState.activeTab || 'logs');
  const [logs, setLogs] = useState([]);
  const [priceHistory, setPriceHistory] = useState([]);
  const [execReport, setExecReport] = useState(null);
  const [filterAction, setFilterAction] = useState(savedState.filterAction || 'ALL');
  const [filterModule, setFilterModule] = useState(savedState.filterModule || 'ALL');
  const [searchTerm, setSearchTerm] = useState(savedState.searchTerm || '');
  const [dateFrom, setDateFrom] = useState(savedState.dateFrom || '');
  const [dateTo, setDateTo] = useState(savedState.dateTo || '');
  const [refreshing, setRefreshing] = useState(false);
  const [exporting, setExporting] = useState(false);
  const [showReportModal, setShowReportModal] = useState(false);
  const [quickReportFormat, setQuickReportFormat] = useState('a4');

  const isAuthorized = isAdminOrSuper(user) || hasGerenteScope(user, 'view_consolidated_audit');

  const loadLogs = async () => {
    setRefreshing(true);
    try {
      const [auditData, priceData, repData] = await Promise.all([
        ErpService.getAuditLogs(),
        ErpService.getLotPriceHistory(),
        ErpService.computeConsolidatedExecutiveReport()
      ]);
      setLogs(auditData);
      setPriceHistory(priceData);
      setExecReport(repData);
    } finally {
      setRefreshing(false);
    }
  };

  useEffect(() => {
    if (isAuthorized) loadLogs();
  }, [isAuthorized]);

  useEffect(() => {
    try {
      sessionStorage.setItem(FILTER_KEY, JSON.stringify({
        activeTab,
        filterAction,
        filterModule,
        searchTerm,
        dateFrom,
        dateTo
      }));
    } catch { /* ignore */ }
  }, [activeTab, filterAction, filterModule, searchTerm, dateFrom, dateTo]);

  const modulesList = useMemo(() => {
    return ['ALL', ...Array.from(new Set(logs.map(l => l.module).filter(Boolean)))];
  }, [logs]);

  const filteredLogs = useMemo(() => {
    const q = searchTerm.trim().toLowerCase();
    return logs.filter(log => {
      const roleUp = String(log.user_role || '').toUpperCase();
      const actorUp = String(log.user || '').toUpperCase();
      if (roleUp === 'SUPERADMIN' || actorUp.includes('(SUPERADMIN)') || actorUp.startsWith('SUPERADMIN')) {
        return false;
      }
      const act = (log.action || '').toUpperCase();
      const matchAction = filterAction === 'ALL' || (
        filterAction === 'CONFIG'
          ? (act.includes('CONFIG') || act.includes('PERMISO') || act.includes('ROL') || act.includes('USUARIO') || act.includes('PLANTILLA'))
          : filterAction === 'AUTORIZACIONES'
            ? (act.includes('AUTORIZ') || act.includes('LIQUIDAR') || act.includes('VENTA') || act.includes('PRECIO'))
            : filterAction === 'ALTA'
              ? (act.includes('ALTA') || act.includes('IMPORT') || act.includes('CAMBIO_ESTATUS') || act.includes('CARGA'))
              : act.includes(filterAction)
      );
      const matchModule = filterModule === 'ALL' || log.module === filterModule;
      const logDate = (log.timestamp || '').slice(0, 10);
      const matchFrom = !dateFrom || (logDate && logDate >= dateFrom);
      const matchTo = !dateTo || (logDate && logDate <= dateTo);
      const matchSearch = !q ||
        (log.user || '').toLowerCase().includes(q) ||
        (log.action || '').toLowerCase().includes(q) ||
        (log.module || '').toLowerCase().includes(q) ||
        (log.details || '').toLowerCase().includes(q) ||
        (log.device_name || '').toLowerCase().includes(q) ||
        (log.device_mac_or_id || '').toLowerCase().includes(q) ||
        (log.ip || '').toLowerCase().includes(q);
      return matchAction && matchModule && matchFrom && matchTo && matchSearch;
    });
  }, [logs, filterAction, filterModule, searchTerm, dateFrom, dateTo]);

  const handleExportAuditExcel = async () => {
    if (exporting || filteredLogs.length === 0) return;
    setExporting(true);
    try {
      const wb = XLSX.utils.book_new();
      const wsLogs = XLSX.utils.json_to_sheet(filteredLogs.map(l => ({
        Hora_Exacta: l.exact_timestamp || l.timestamp,
        Usuario: l.user,
        Accion: l.action,
        Modulo: l.module,
        Detalles: l.details,
        Dispositivo_Nombre: l.device_name || l.ip || 'Web',
        ID_Terminal_MAC: l.device_mac_or_id || '',
        Antes: formatAuditDiff(l.before_data) || '',
        Despues: formatAuditDiff(l.after_data) || '',
        Inmutable: 'SI'
      })));
      XLSX.utils.book_append_sheet(wb, wsLogs, 'Auditoria_Inmutable');
      if (priceHistory.length > 0) {
        XLSX.utils.book_append_sheet(wb, XLSX.utils.json_to_sheet(priceHistory), 'Historial_Precios');
      }
      XLSX.writeFile(wb, `AR_CONTROL_AUDITORIA_${new Date().toISOString().slice(0, 10)}.xlsx`);
      await ErpService.logAuditAction({
        user,
        action: 'EXPORTAR_AUDITORIA_EXCEL',
        module: 'Auditoría',
        details: `Exportados ${filteredLogs.length} registros inmutables a Excel.`
      });
      onToast && onToast('✅ Bitácora de auditoría exportada en Excel (.xlsx).', 'success');
    } finally {
      setExporting(false);
    }
  };

  const handleExportAuditJson = async () => {
    if (exporting || filteredLogs.length === 0) return;
    setExporting(true);
    try {
      const dataStr = 'data:text/json;charset=utf-8,' + encodeURIComponent(JSON.stringify(filteredLogs, null, 2));
      const a = document.createElement('a');
      a.href = dataStr;
      a.download = `AR_CONTROL_AUDITORIA_INMUTABLE_${new Date().toISOString().slice(0, 10)}.json`;
      document.body.appendChild(a);
      a.click();
      a.remove();
      await ErpService.logAuditAction({
        user,
        action: 'EXPORTAR_AUDITORIA_JSON',
        module: 'Auditoría',
        details: `Exportados ${filteredLogs.length} registros inmutables a JSON.`
      });
      onToast && onToast('✅ Log inmutable exportado en JSON.', 'success');
    } finally {
      setExporting(false);
    }
  };

  const handleExportExecutiveExcel = async () => {
    if (exporting || !execReport) return;
    setExporting(true);
    try {
      const s = execReport.summary;
      const wb = XLSX.utils.book_new();
      XLSX.utils.book_append_sheet(wb, XLSX.utils.json_to_sheet([
        { Indicador: 'Ingresos Totales Cobrados', Valor: s.totalCollected, Unidad: 'MXN' },
        { Indicador: 'Cobrado en el Mes', Valor: s.collectedMonth, Unidad: 'MXN' },
        { Indicador: 'Cartera Vencida (Capital)', Valor: s.overdueCapital, Unidad: 'MXN' },
        { Indicador: 'Intereses Moratorios Devengados', Valor: s.overdueMoratory, Unidad: 'MXN' },
        { Indicador: 'Lotes Disponibles (Cantidad)', Valor: s.availableLotsCount, Unidad: 'Lotes' },
        { Indicador: 'Superficie Disponible Total', Valor: s.availableAreaM2, Unidad: 'm²' },
        { Indicador: 'Valor Comercial Disponible', Valor: s.availableCommercialValue, Unidad: 'MXN' },
        { Indicador: 'Egresos Totales de Obra', Valor: s.totalExpenses, Unidad: 'MXN' },
        { Indicador: 'Utilidad Neta Real', Valor: s.realProfit, Unidad: 'MXN' }
      ]), 'Resumen_Ejecutivo');
      XLSX.utils.book_append_sheet(wb, XLSX.utils.json_to_sheet(execReport.collectedIncomeRows.length ? execReport.collectedIncomeRows : [{ Nota: 'Sin cobros registrados' }]), 'Ingresos_Cobrados');
      XLSX.utils.book_append_sheet(wb, XLSX.utils.json_to_sheet(execReport.overduePortfolioRows.length ? execReport.overduePortfolioRows : [{ Nota: 'Sin cartera vencida' }]), 'Cartera_Vencida');
      XLSX.utils.book_append_sheet(wb, XLSX.utils.json_to_sheet(execReport.availableLotsRows.length ? execReport.availableLotsRows : [{ Nota: 'Sin lotes disponibles' }]), 'Lotes_Disponibles');

      XLSX.writeFile(wb, `AR_CONTROL_REPORTE_EJECUTIVO_${new Date().toISOString().slice(0, 10)}.xlsx`);
      await ErpService.logAuditAction({
        user,
        action: 'EXPORTAR_REPORTE_EJECUTIVO_EXCEL',
        module: 'Auditoría y Reportes',
        details: 'Reporte Financiero Ejecutivo Consolidado (4 hojas) exportado.'
      });
      onToast && onToast('✅ Reporte Financiero Ejecutivo Multi-Hoja (.xlsx) descargado.', 'success');
    } finally {
      setExporting(false);
    }
  };

  const handleQuickShareExecutivePdf = async () => {
    if (!execReport) return;
    const blob = buildExecutiveReportPdf({ report: execReport, format: quickReportFormat, companySettings });
    await shareOrDownloadPdf({
      blob,
      fileName: `AR_CONTROL_REPORTE_EJECUTIVO_${quickReportFormat === 'oficio' ? 'OFICIO' : 'CARTA'}_${new Date().toISOString().slice(0, 10)}.pdf`,
      title: 'Reporte Financiero Ejecutivo Consolidado',
      text: 'Consolidado de Ingresos Cobrados, Cartera Vencida y Lotes Disponibles — AR CONTROL INTELIGENTE',
      onToast
    });
    await ErpService.logAuditAction({
      user,
      action: 'EXPORTAR_REPORTE_EJECUTIVO_PDF',
      module: 'Auditoría y Reportes',
      details: `Reporte Financiero Ejecutivo Consolidado emitido en PDF (${quickReportFormat === 'oficio' ? 'Oficio' : 'Carta'}).`
    });
  };

  if (!isAuthorized) {
    return (
      <div style={{ maxWidth: '720px', margin: '48px auto', padding: '24px' }}>
        <div className="ar-card" style={{ padding: '28px', textAlign: 'center' }}>
          <ShieldLockIcon size={36} color="var(--accent-rose)" />
          <h2 style={{ fontSize: '18px', fontWeight: 800, marginTop: '10px' }}>Acceso Restringido</h2>
          <p style={{ fontSize: '13px', color: 'var(--text-muted)', marginTop: '6px' }}>
            El Visor de Log y Auditoría está reservado para SUPERADMIN, ADMINISTRADOR y GERENTE con alcance autorizado.
          </p>
        </div>
      </div>
    );
  }

  const sum = execReport?.summary;

  return (
    <div style={{ maxWidth: '1440px', margin: '0 auto', padding: '24px 20px', color: 'var(--text-main)', minWidth: 0 }}>
      {/* Header */}
      <div className="ar-card" style={{ padding: '22px 26px', marginBottom: '18px', display: 'flex', flexWrap: 'wrap', alignItems: 'center', justifyContent: 'space-between', gap: '14px' }}>
        <div style={{ minWidth: 0 }}>
          <div style={{ display: 'flex', flexWrap: 'wrap', gap: '8px', alignItems: 'center' }}>
            <span style={{ fontSize: '11px', fontWeight: 800, backgroundColor: 'rgba(0,245,255,0.14)', color: 'var(--accent-cyan)', padding: '3px 8px', borderRadius: '6px' }}>
              VISOR DE AUDITORÍA EN LA NUBE · SOLO LECTURA
            </span>
            <span style={{ fontSize: '11px', fontWeight: 800, backgroundColor: 'rgba(0,255,127,0.14)', color: 'var(--accent-green)', padding: '3px 8px', borderRadius: '6px' }}>
              REGISTRO INMUTABLE · SIN EDICIÓN NI BORRADO
            </span>
          </div>
          <h1 style={{ fontSize: '22px', fontWeight: 800, margin: '8px 0 4px 0' }}>Auditoría Inmutable y Reporte Ejecutivo</h1>
          <p style={{ fontSize: '13px', color: 'var(--text-muted)', margin: 0 }}>
            Trazabilidad con usuario, movimiento, hora exacta, nombre de dispositivo, ID de terminal/MAC y valores antes/después ({filteredLogs.length} eventos).
          </p>
        </div>

        <ResponsiveActionGroup
          maxVisibleMobile={3}
          actions={[
            {
              key: 'refresh',
              label: refreshing ? 'Actualizando...' : 'Actualizar',
              variant: 'ar-btn-outline-cyan',
              disabled: refreshing,
              icon: refreshing ? <ActionSpinner /> : <RefreshIcon size={15} />,
              onClick: loadLogs
            },
            {
              key: 'audit_xlsx',
              label: 'Log Excel (.xlsx)',
              variant: 'ar-btn-outline-green',
              disabled: exporting || filteredLogs.length === 0,
              icon: <DownloadIcon size={15} />,
              onClick: handleExportAuditExcel
            },
            {
              key: 'audit_json',
              label: 'Log JSON',
              variant: 'ar-btn-secondary',
              disabled: exporting || filteredLogs.length === 0,
              icon: <DownloadIcon size={15} />,
              onClick: handleExportAuditJson
            },
            {
              key: 'exec_xlsx',
              label: 'Ejecutivo Excel',
              variant: 'ar-btn-success',
              disabled: exporting || !execReport,
              icon: <DownloadIcon size={15} />,
              onClick: handleExportExecutiveExcel
            },
            {
              key: 'exec_pdf',
              label: 'Reporte PDF / Firma',
              variant: 'ar-btn-primary',
              disabled: !execReport,
              icon: <PrinterIcon size={15} />,
              onClick: () => setShowReportModal(true)
            },
            {
              key: 'exec_share',
              label: 'Compartir PDF',
              variant: 'ar-btn-purple',
              disabled: !execReport,
              icon: <ShareIcon size={15} />,
              onClick: handleQuickShareExecutivePdf
            }
          ]}
        />
      </div>

      {/* Consolidated Executive Report Snapshot */}
      {sum && (
        <div className="ar-card" style={{ padding: '18px 20px', marginBottom: '18px', borderColor: 'rgba(176, 38, 255, 0.35)' }}>
          <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', flexWrap: 'wrap', gap: '8px', marginBottom: '12px' }}>
            <h2 style={{ fontSize: '15px', fontWeight: 800, margin: 0, display: 'flex', alignItems: 'center', gap: '8px', color: 'var(--accent-purple)' }}>
              <BarChartIcon size={18} color="var(--accent-purple)" /> Consolidado Financiero Ejecutivo en Tiempo Real
            </h2>
            <span style={{ fontSize: '11px', color: 'var(--text-muted)' }}>
              Terminal actual: {execReport.deviceContext?.summary}
            </span>
          </div>
          <div className="tabular-nums" style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(210px, 1fr))', gap: '12px' }}>
            <div style={{ padding: '12px', borderRadius: '10px', backgroundColor: 'var(--bg-surface)', border: '1px solid var(--border-subtle)' }}>
              <div style={{ fontSize: '11px', color: 'var(--text-muted)', fontWeight: 700 }}>A. INGRESOS COBRADOS</div>
              <div style={{ fontSize: '19px', fontWeight: 800, color: 'var(--accent-green)', marginTop: '4px' }}>${formatMXN(sum.totalCollected)}</div>
              <div style={{ fontSize: '11px', color: 'var(--text-muted)' }}>Mes: ${formatMXN(sum.collectedMonth)} • {execReport.collectedIncomeRows.length} recibos</div>
            </div>
            <div style={{ padding: '12px', borderRadius: '10px', backgroundColor: 'var(--bg-surface)', border: '1px solid var(--border-subtle)' }}>
              <div style={{ fontSize: '11px', color: 'var(--text-muted)', fontWeight: 700 }}>B. CARTERA VENCIDA + MORA</div>
              <div style={{ fontSize: '19px', fontWeight: 800, color: 'var(--accent-rose)', marginTop: '4px' }}>${formatMXN(sum.overdueTotalWithMoratory)}</div>
              <div style={{ fontSize: '11px', color: 'var(--accent-amber)' }}>{sum.overdueCount} cuotas • Mora: ${formatMXN(sum.overdueMoratory)}</div>
            </div>
            <div style={{ padding: '12px', borderRadius: '10px', backgroundColor: 'var(--bg-surface)', border: '1px solid var(--border-subtle)' }}>
              <div style={{ fontSize: '11px', color: 'var(--text-muted)', fontWeight: 700 }}>C. LOTES DISPONIBLES</div>
              <div style={{ fontSize: '19px', fontWeight: 800, color: 'var(--accent-cyan)', marginTop: '4px' }}>{sum.availableLotsCount} lotes ({formatMXN(sum.availableAreaM2)} m²)</div>
              <div style={{ fontSize: '11px', color: 'var(--text-muted)' }}>Valor comercial: ${formatMXN(sum.availableCommercialValue)}</div>
            </div>
            <div style={{ padding: '12px', borderRadius: '10px', backgroundColor: 'var(--bg-surface)', border: '1px solid var(--border-subtle)' }}>
              <div style={{ fontSize: '11px', color: 'var(--text-muted)', fontWeight: 700 }}>UTILIDAD NETA REAL</div>
              <div style={{ fontSize: '19px', fontWeight: 800, color: sum.realProfit >= 0 ? 'var(--accent-green)' : 'var(--accent-rose)', marginTop: '4px' }}>${formatMXN(sum.realProfit)}</div>
              <div style={{ fontSize: '11px', color: 'var(--text-muted)' }}>Egresos obra: ${formatMXN(sum.totalExpenses)}</div>
            </div>
          </div>
        </div>
      )}

      {/* View Tabs */}
      <div className="ar-toolbar" style={{ marginBottom: '14px' }}>
        <button
          type="button"
          onClick={() => setActiveTab('logs')}
          className={`ar-btn ar-btn-sm ${activeTab === 'logs' ? 'ar-btn-primary' : 'ar-btn-secondary'}`}
        >
          Bitácora Inmutable ({filteredLogs.length})
        </button>
        <button
          type="button"
          onClick={() => setActiveTab('prices')}
          className={`ar-btn ar-btn-sm ${activeTab === 'prices' ? 'ar-btn-purple' : 'ar-btn-secondary'}`}
        >
          Cambios de Precio de Lotes ({priceHistory.length})
        </button>
      </div>

      {activeTab === 'prices' ? (
        <div className="ar-card">
          <div className="ar-table-scroll">
            <table className="tabular-nums" style={{ width: '100%', borderCollapse: 'collapse', textAlign: 'left', fontSize: '13px', minWidth: '720px' }}>
              <thead>
                <tr style={{ backgroundColor: 'var(--bg-surface)', borderBottom: '1px solid var(--border-subtle)', color: 'var(--text-muted)', fontSize: '11px', textTransform: 'uppercase' }}>
                  <th style={{ padding: '12px 16px' }}>Fecha</th>
                  <th style={{ padding: '12px 16px' }}>Lote</th>
                  <th style={{ padding: '12px 16px' }}>Precio Anterior</th>
                  <th style={{ padding: '12px 16px' }}>Precio Nuevo</th>
                  <th style={{ padding: '12px 16px' }}>Motivo Obligatorio</th>
                  <th style={{ padding: '12px 16px' }}>Usuario / Dispositivo</th>
                </tr>
              </thead>
              <tbody>
                {priceHistory.length === 0 ? (
                  <tr>
                    <td colSpan={6} style={{ padding: '26px', textAlign: 'center', color: 'var(--text-muted)' }}>
                      No hay ajustes de precio registrados en `lot_price_history` todavía.
                    </td>
                  </tr>
                ) : priceHistory.map(p => (
                  <tr key={p.id} style={{ borderBottom: '1px solid var(--border-subtle)' }}>
                    <td style={{ padding: '12px 16px', fontFamily: 'var(--font-mono)', fontSize: '12px', color: 'var(--accent-cyan)' }}>{(p.created_at || '').replace('T', ' ').slice(0, 19)}</td>
                    <td style={{ padding: '12px 16px', fontWeight: 700 }}>{p.lot_label || p.lot_id}</td>
                    <td style={{ padding: '12px 16px' }}>${formatMXN(p.previous_price ?? p.old_total_price)}</td>
                    <td style={{ padding: '12px 16px', fontWeight: 800, color: 'var(--accent-green)' }}>${formatMXN(p.new_price ?? p.new_total_price)}</td>
                    <td style={{ padding: '12px 16px' }}>{p.reason}</td>
                    <td style={{ padding: '12px 16px', fontSize: '12px', color: 'var(--text-muted)' }}>{p.changed_by || p.changed_by_name} • {p.device_summary || 'Nube'}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>
      ) : (
        <>
          {/* Filters Row */}
          <div className="ar-card" style={{ padding: '16px', marginBottom: '16px', display: 'flex', flexDirection: 'column', gap: '12px' }}>
            <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(190px, 1fr))', gap: '10px', alignItems: 'end' }}>
              <div>
                <label style={{ fontSize: '11px', color: 'var(--text-muted)' }}>Buscar usuario, OS, folio, motivo o ID terminal</label>
                <div className="ar-input-mic-row">
                  <input
                    className="ar-input"
                    placeholder="Ej. Windows, TERM-WEB, REC-..."
                    value={searchTerm}
                    onChange={e => setSearchTerm(e.target.value)}
                  />
                  <VoiceMicButton onTranscript={(txt) => setSearchTerm(txt)} title="Dictar búsqueda en bitácora" />
                </div>
              </div>

              <div>
                <label style={{ fontSize: '11px', color: 'var(--text-muted)' }}>Módulo</label>
                <select className="ar-input" style={{ width: '100%' }} value={filterModule} onChange={e => setFilterModule(e.target.value)}>
                  {modulesList.map(m => (
                    <option key={m} value={m}>{m === 'ALL' ? 'Todos los módulos' : m}</option>
                  ))}
                </select>
              </div>

              <div>
                <label style={{ fontSize: '11px', color: 'var(--text-muted)' }}>Desde</label>
                <input type="date" className="ar-input" style={{ width: '100%' }} value={dateFrom} onChange={e => setDateFrom(e.target.value)} />
              </div>

              <div>
                <label style={{ fontSize: '11px', color: 'var(--text-muted)' }}>Hasta</label>
                <input type="date" className="ar-input" style={{ width: '100%' }} value={dateTo} onChange={e => setDateTo(e.target.value)} />
              </div>
            </div>

            <div className="ar-toolbar">
              {[
                { id: 'ALL', label: 'Todas' },
                { id: 'PRECIO', label: 'Precios' },
                { id: 'CANCELACION', label: 'Cancelaciones' },
                { id: 'AUTORIZACIONES', label: 'Autorizaciones' },
                { id: 'FIRMA', label: 'Firmas Digitales' },
                { id: 'DOCUMENTO', label: 'Documentos' },
                { id: 'PAGO', label: 'Cobros / Caja' },
                { id: 'SESION', label: 'Sesiones' },
                { id: 'CONFIG', label: 'Config / RBAC' }
              ].map(tab => (
                <button
                  key={tab.id}
                  type="button"
                  onClick={() => setFilterAction(tab.id)}
                  className={`ar-btn ar-btn-sm ${filterAction === tab.id ? 'ar-btn-primary' : 'ar-btn-secondary'}`}
                >
                  {tab.label}
                </button>
              ))}
            </div>
          </div>

          <div className="ar-card">
            <div className="ar-table-scroll">
              <table className="tabular-nums" style={{ width: '100%', borderCollapse: 'collapse', textAlign: 'left', fontSize: '13px', minWidth: '860px' }}>
                <thead>
                  <tr style={{ backgroundColor: 'var(--bg-surface)', borderBottom: '1px solid var(--border-subtle)', color: 'var(--text-muted)', fontSize: '11px', textTransform: 'uppercase' }}>
                    <th style={{ padding: '12px 16px' }}>Fecha y Hora</th>
                    <th style={{ padding: '12px 16px' }}>Usuario</th>
                    <th style={{ padding: '12px 16px' }}>Movimiento</th>
                    <th style={{ padding: '12px 16px' }}>Módulo</th>
                    <th style={{ padding: '12px 16px' }}>Detalles y Antes / Después</th>
                    <th style={{ padding: '12px 16px' }}>Dispositivo y MAC / ID</th>
                  </tr>
                </thead>
                <tbody>
                  {filteredLogs.length === 0 ? (
                    <tr>
                      <td colSpan={6} style={{ padding: '28px', textAlign: 'center', color: 'var(--text-muted)' }}>
                        No hay eventos de auditoría registrados para este filtro todavía.
                      </td>
                    </tr>
                  ) : filteredLogs.map(log => {
                    const beforeTxt = formatAuditDiff(log.before_data);
                    const afterTxt = formatAuditDiff(log.after_data);
                    return (
                      <tr key={log.id} style={{ borderBottom: '1px solid var(--border-subtle)' }}>
                        <td style={{ padding: '12px 16px', fontFamily: 'var(--font-mono)', color: 'var(--accent-cyan)', fontSize: '12px' }}>
                          {log.timestamp}
                        </td>
                        <td style={{ padding: '12px 16px', fontWeight: 700 }}>{log.user}</td>
                        <td style={{ padding: '12px 16px' }}>
                          <span style={{ backgroundColor: 'rgba(176,38,255,0.12)', color: 'var(--accent-purple)', border: '1px solid rgba(176,38,255,0.35)', padding: '3px 8px', borderRadius: '6px', fontSize: '11px', fontWeight: 700 }}>
                            {log.action}
                          </span>
                        </td>
                        <td style={{ padding: '12px 16px', color: 'var(--text-muted)' }}>{log.module}</td>
                        <td style={{ padding: '12px 16px', maxWidth: '380px' }}>
                          <div>{log.details}</div>
                          {(beforeTxt || afterTxt) && (
                            <div style={{ marginTop: '4px', fontSize: '10.5px', fontFamily: 'var(--font-mono)', color: 'var(--text-muted)' }}>
                              {beforeTxt && <span>Antes: {beforeTxt.slice(0, 90)} </span>}
                              {afterTxt && <span style={{ color: 'var(--accent-cyan)' }}>→ Después: {afterTxt.slice(0, 90)}</span>}
                            </div>
                          )}
                        </td>
                        <td style={{ padding: '12px 16px', fontFamily: 'var(--font-mono)', fontSize: '11px' }}>
                          <div style={{ color: 'var(--accent-green)', fontWeight: 700 }}>{log.device_name || log.ip}</div>
                          {log.device_mac_or_id && (
                            <div style={{ color: 'var(--text-muted)', fontSize: '10px' }}>ID/MAC: {log.device_mac_or_id}</div>
                          )}
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
          </div>
        </>
      )}

      {execReport && (
        <DocumentOutputCenterModal
          isOpen={showReportModal}
          onClose={() => setShowReportModal(false)}
          title="Reporte Financiero Ejecutivo Consolidado"
          docType="REPORTE_EJECUTIVO"
          folio={`REP-EJEC-${new Date().toISOString().slice(0, 10)}`}
          allowPaperFormats={true}
          defaultFormat={quickReportFormat}
          pdfFileName={`AR_CONTROL_REPORTE_EJECUTIVO_${new Date().toISOString().slice(0, 10)}.pdf`}
          user={user}
          onToast={onToast}
          buildPdfBlob={({ format, notes, signature }) => buildExecutiveReportPdf({
            report: execReport,
            format,
            companySettings,
            notes,
            signature
          })}
          renderPreview={({ format }) => {
            const logoSrc = companySettings?.useOfficialLogo !== false
              ? '/app_logo_action.png'
              : (companySettings?.logoUrl || '/app_logo_action.png');
            return (
              <div style={{ fontSize: '12px' }}>
                <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', borderBottom: '2px solid #0284C7', paddingBottom: '10px', marginBottom: '12px', flexWrap: 'wrap', gap: '10px' }}>
                  <div style={{ display: 'flex', alignItems: 'center', gap: '10px' }}>
                    {companySettings?.showLogoOnReceipts !== false && (
                      <img src={logoSrc} alt={companySettings?.name || 'AR Control Lotes'} style={{ width: '44px', height: '44px', objectFit: 'contain', borderRadius: '8px', border: '1px solid #CBD5E1', padding: '2px', backgroundColor: '#FFF' }} />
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
                    <div style={{ fontWeight: 700, color: '#0F172A' }}>Fecha: {new Date().toLocaleString('es-MX')}</div>
                    {companySettings?.rfc && <div>RFC: {companySettings.rfc}</div>}
                    {(companySettings?.phone || companySettings?.email) && (
                      <div>{[companySettings.phone, companySettings.email].filter(Boolean).join(' · ')}</div>
                    )}
                    <div>{execReport.deviceContext?.summary}</div>
                  </div>
                </div>
                <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(170px, 1fr))', gap: '8px', marginBottom: '12px' }}>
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
};
