import React, { useState, useEffect } from 'react';
import { SearchIcon, DownloadIcon, PrinterIcon } from '../components/Icons';
import { ErpService } from '../lib/erpService';
import { MODULE_LIST, isAdminOrSuper, hasGerenteScope, canPerformAction } from '../lib/permissions';
import { buildUsageAnalyticsPdf, shareOrDownloadPdf } from '../lib/pdfGenerator';
import { ActionSpinner } from '../components/UIPrimitives';

function getLogIso(log) {
  return log?.exact_timestamp || log?.created_at || log?.timestamp || '';
}

export function UsageAnalytics({ user, onNavigate, onToast, companySettings }) {
  const [auditLogs, setAuditLogs] = useState([]);
  const [loading, setLoading] = useState(true);
  const [searchTerm, setSearchTerm] = useState('');
  const [filterUser, setFilterUser] = useState('ALL');
  const [filterRole, setFilterRole] = useState('ALL');
  const [filterDevice, setFilterDevice] = useState('ALL');
  const [filterModule, setFilterModule] = useState('ALL');
  const [dateFrom, setDateFrom] = useState('');
  const [dateTo, setDateTo] = useState('');
  const [paperFormat, setPaperFormat] = useState('a4');
  const [exporting, setExporting] = useState(false);

  const hasGlobalScope = isAdminOrSuper(user) || hasGerenteScope(user, 'view_consolidated_audit');

  useEffect(() => {
    let active = true;
    ErpService.getAuditLogs().then(logs => {
      if (active) {
        const filtered = hasGlobalScope
          ? logs
          : logs.filter(l =>
              (l.user_email && user?.email && l.user_email.toLowerCase() === user.email.toLowerCase()) ||
              (l.user_name && user?.name && l.user_name === user.name) ||
              (l.user && user?.name && l.user.includes(user.name))
            );
        setAuditLogs(filtered);
        setLoading(false);
      }
    });
    return () => { active = false; };
  }, [user, hasGlobalScope]);

  if (loading) {
    return (
      <div style={{ maxWidth: '1400px', margin: '0 auto', padding: '24px' }}>
        <ActionSpinner /> Cargando analítica real de uso y funciones...
      </div>
    );
  }

  const uniqueUsers = ['ALL', ...Array.from(new Set(auditLogs.map(l => l.user_name || l.user).filter(Boolean)))];
  const uniqueRoles = ['ALL', ...Array.from(new Set(auditLogs.map(l => l.user_role).filter(Boolean)))];
  const uniqueDevices = ['ALL', ...Array.from(new Set(auditLogs.map(l => l.device_name || l.ip).filter(Boolean)))];

  const scopedLogs = auditLogs.filter(log => {
    const uLabel = log.user_name || log.user || '';
    const dLabel = log.device_name || log.ip || '';
    const dIso = getLogIso(log).slice(0, 10);
    const matchUser = filterUser === 'ALL' || uLabel === filterUser;
    const matchRole = filterRole === 'ALL' || log.user_role === filterRole;
    const matchDev = filterDevice === 'ALL' || dLabel === filterDevice;
    const matchFrom = !dateFrom || (dIso && dIso >= dateFrom);
    const matchTo = !dateTo || (dIso && dIso <= dateTo);
    return matchUser && matchRole && matchDev && matchFrom && matchTo;
  });

  // Agrupar conteo de uso real por módulo
  const usageStats = {};
  MODULE_LIST.forEach(m => {
    usageStats[m.code] = {
      ...m,
      realExecutions: 0,
      lastUsedAt: null,
      usersWhoUsed: new Set(),
      devicesUsed: new Set(),
      topAction: ''
    };
  });

  const actionCounters = {};
  scopedLogs.forEach(log => {
    const mod = (log.module || 'General').trim();
    const found = MODULE_LIST.find(
      m => m.name.toLowerCase() === mod.toLowerCase() || m.code.toLowerCase() === mod.toLowerCase() || mod.toLowerCase().includes(m.name.toLowerCase().split(' ')[0])
    );
    const codeKey = found ? found.code : 'GENERAL';
    if (!usageStats[codeKey]) {
      usageStats[codeKey] = { code: codeKey, name: mod, category: 'Operación', realExecutions: 0, lastUsedAt: null, usersWhoUsed: new Set(), devicesUsed: new Set() };
    }
    usageStats[codeKey].realExecutions += 1;
    const actor = log.user_email || log.user_name || log.user;
    if (actor) usageStats[codeKey].usersWhoUsed.add(actor);
    if (log.device_name || log.device_mac_or_id) usageStats[codeKey].devicesUsed.add(log.device_name || log.device_mac_or_id);
    const iso = getLogIso(log);
    if (iso && (!usageStats[codeKey].lastUsedAt || new Date(iso) > new Date(usageStats[codeKey].lastUsedAt))) {
      usageStats[codeKey].lastUsedAt = iso;
      usageStats[codeKey].topAction = log.action;
    }
    if (log.action) actionCounters[log.action] = (actionCounters[log.action] || 0) + 1;
  });

  const statsList = Object.values(usageStats);
  const maxExec = Math.max(1, ...statsList.map(s => s.realExecutions));

  const filteredStats = statsList.filter(item => {
    const matchSearch = !searchTerm || item.name.toLowerCase().includes(searchTerm.toLowerCase()) || (item.category || '').toLowerCase().includes(searchTerm.toLowerCase());
    const matchMod = filterModule === 'ALL' || item.code === filterModule;
    return matchSearch && matchMod;
  });

  const handleExportCsv = async () => {
    if (exporting) return;
    setExporting(true);
    try {
      const esc = (v) => `"${String(v ?? '').replace(/"/g, '""')}"`;
      const csvHeader = 'Fecha,Usuario,Rol,Modulo,Accion,Detalles,Dispositivo,ID_Terminal\n';
      const csvBody = scopedLogs.map(l => [
        esc(getLogIso(l)),
        esc(l.user_name || l.user || l.user_email),
        esc(l.user_role || ''),
        esc(l.module),
        esc(l.action),
        esc(l.details),
        esc(l.device_name || l.ip || 'Web'),
        esc(l.device_mac_or_id || '')
      ].join(',')).join('\n');
      const blob = new Blob([csvHeader + csvBody], { type: 'text/csv;charset=utf-8;' });
      const url = URL.createObjectURL(blob);
      const a = document.createElement('a');
      a.href = url;
      a.download = `AR_CONTROL_USO_FUNCIONES_${new Date().toISOString().slice(0, 10)}.csv`;
      document.body.appendChild(a);
      a.click();
      a.remove();
      setTimeout(() => URL.revokeObjectURL(url), 1000);
      await ErpService.logAuditAction({
        user,
        action: 'EXPORTAR_USO_CSV',
        module: 'Uso y Analítica Funcional',
        details: `Exportación CSV de ${scopedLogs.length} eventos de uso.`
      });
      if (onToast) onToast('✅ CSV real de uso de funciones exportado y auditado.');
    } finally {
      setExporting(false);
    }
  };

  const handleExportPdf = async () => {
    if (exporting) return;
    setExporting(true);
    try {
      const breakdown = statsList
        .filter(s => s.realExecutions > 0)
        .sort((a, b) => b.realExecutions - a.realExecutions)
        .map(s => ({
          module: s.name,
          count: s.realExecutions,
          lastAt: s.lastUsedAt ? new Date(s.lastUsedAt).toLocaleString('es-MX') : '—'
        }));
      const blob = buildUsageAnalyticsPdf({
        user,
        logs: scopedLogs,
        moduleBreakdown: breakdown,
        format: paperFormat,
        companySettings
      });
      await shareOrDownloadPdf({
        blob,
        fileName: `AR_CONTROL_USO_FUNCIONES_${paperFormat === 'oficio' ? 'OFICIO' : 'CARTA'}_${new Date().toISOString().slice(0, 10)}.pdf`,
        title: 'Reporte Real de Uso de Funciones',
        text: 'Extracción de actividad funcional auditada — AR CONTROL INTELIGENTE',
        onToast
      });
      await ErpService.logAuditAction({
        user,
        action: 'EXPORTAR_USO_PDF',
        module: 'Uso y Analítica Funcional',
        details: `Exportación PDF de ${scopedLogs.length} eventos de uso.`
      });
    } finally {
      setExporting(false);
    }
  };

  const routeMap = {
    dashboard: 'dashboard',
    company_projects: 'projects',
    stages_blocks_map: 'map',
    lots_inventory: 'lots',
    crm_prospects: 'crm',
    clients: 'clients',
    quotations: 'quotations',
    reservations: 'reservations',
    sales: 'sales',
    financing: 'financing',
    cash_register: 'cash_register',
    accounts_receivable: 'finance',
    expenses_vendors: 'expenses',
    commissions: 'commissions',
    urbanization: 'urbanization',
    deeding_delivery: 'deeding',
    documents: 'documents',
    reports: 'reports',
    ai_assistant: 'ai',
    usage_analytics: 'usage',
    users_roles_security: 'users_permissions',
    system_settings: 'settings'
  };

  return (
    <div style={{ maxWidth: '1480px', margin: '0 auto', padding: '24px 20px', color: 'var(--text-main)', display: 'flex', flexDirection: 'column', gap: '20px' }}>
      <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', flexWrap: 'wrap', gap: '12px' }}>
        <div>
          <div style={{ fontSize: '11px', fontWeight: 800, color: 'var(--accent-cyan)', textTransform: 'uppercase', letterSpacing: '1px' }}>
            ANALÍTICA Y TRAZABILIDAD REAL • {hasGlobalScope ? 'Vista Global Consolidada' : 'Mi Actividad y Alcance RBAC'}
          </div>
          <h1 style={{ fontSize: '24px', fontWeight: 800, margin: '2px 0 0 0' }}>Menú Interactivo de Uso de Funciones</h1>
          <p style={{ fontSize: '13px', color: 'var(--text-muted)', margin: '4px 0 0 0' }}>
            Monitoreo en tiempo real de {scopedLogs.length} ejecuciones reales extraídas de `audit_logs` y sesión actual.
          </p>
        </div>
        <div className="ar-toolbar">
          <select
            className="ar-input"
            aria-label="Formato de papel PDF"
            value={paperFormat}
            onChange={e => setPaperFormat(e.target.value)}
          >
            <option value="a4">Carta</option>
            <option value="oficio">Oficio</option>
          </select>
          <button type="button" onClick={handleExportCsv} disabled={exporting || scopedLogs.length === 0} className="ar-btn ar-btn-outline-green">
            {exporting ? <ActionSpinner size={14} /> : <DownloadIcon size={16} />}
            Exportar CSV ({scopedLogs.length})
          </button>
          <button type="button" onClick={handleExportPdf} disabled={exporting} className="ar-btn ar-btn-primary">
            <PrinterIcon size={16} /> Exportar PDF ({paperFormat === 'oficio' ? 'Oficio' : 'Carta'})
          </button>
        </div>
      </div>

      {/* Search & Global Scope Filters */}
      <div className="ar-card" style={{ padding: '16px', display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(175px, 1fr))', gap: '10px', alignItems: 'end' }}>
        <div>
          <label style={{ fontSize: '11px', color: 'var(--text-muted)' }}>Buscar función o categoría</label>
          <div style={{ position: 'relative' }}>
            <input
              className="ar-input"
              style={{ width: '100%', paddingLeft: '32px' }}
              placeholder="Ej. Caja, Mapa, CRM..."
              value={searchTerm}
              onChange={e => setSearchTerm(e.target.value)}
            />
            <span style={{ position: 'absolute', left: '10px', top: '50%', transform: 'translateY(-50%)', pointerEvents: 'none' }}>
              <SearchIcon size={14} color="var(--text-muted)" />
            </span>
          </div>
        </div>
        <div>
          <label style={{ fontSize: '11px', color: 'var(--text-muted)' }}>Módulo</label>
          <select className="ar-input" style={{ width: '100%', fontWeight: 700 }} value={filterModule} onChange={e => setFilterModule(e.target.value)}>
            <option value="ALL">Todos ({MODULE_LIST.length})</option>
            {MODULE_LIST.map(m => <option key={m.code} value={m.code}>{m.name}</option>)}
          </select>
        </div>
        {hasGlobalScope && (
          <>
            <div>
              <label style={{ fontSize: '11px', color: 'var(--text-muted)' }}>Usuario</label>
              <select className="ar-input" style={{ width: '100%' }} value={filterUser} onChange={e => setFilterUser(e.target.value)}>
                {uniqueUsers.map(u => <option key={u} value={u}>{u === 'ALL' ? 'Todos los usuarios' : u}</option>)}
              </select>
            </div>
            <div>
              <label style={{ fontSize: '11px', color: 'var(--text-muted)' }}>Rol</label>
              <select className="ar-input" style={{ width: '100%' }} value={filterRole} onChange={e => setFilterRole(e.target.value)}>
                {uniqueRoles.map(r => <option key={r} value={r}>{r === 'ALL' ? 'Todos los roles' : r}</option>)}
              </select>
            </div>
            <div>
              <label style={{ fontSize: '11px', color: 'var(--text-muted)' }}>Dispositivo</label>
              <select className="ar-input" style={{ width: '100%' }} value={filterDevice} onChange={e => setFilterDevice(e.target.value)}>
                {uniqueDevices.map(d => <option key={d} value={d}>{d === 'ALL' ? 'Todos' : d}</option>)}
              </select>
            </div>
          </>
        )}
        <div>
          <label style={{ fontSize: '11px', color: 'var(--text-muted)' }}>Desde</label>
          <input type="date" className="ar-input" style={{ width: '100%' }} value={dateFrom} onChange={e => setDateFrom(e.target.value)} />
        </div>
        <div>
          <label style={{ fontSize: '11px', color: 'var(--text-muted)' }}>Hasta</label>
          <input type="date" className="ar-input" style={{ width: '100%' }} value={dateTo} onChange={e => setDateTo(e.target.value)} />
        </div>
      </div>

      {/* Interactive Visual Function Grid / Nodes */}
      <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fill, minmax(310px, 1fr))', gap: '16px' }}>
        {filteredStats.map(item => {
          const hasAccess = canPerformAction(user, item.code, 'view');
          const execCount = item.realExecutions || 0;
          const pctBar = execCount === 0 ? 0 : Math.max(8, Math.round((execCount / maxExec) * 100));
          return (
            <div
              key={item.code}
              className="ar-card"
              style={{
                padding: '18px',
                display: 'flex',
                flexDirection: 'column',
                gap: '10px',
                border: hasAccess ? '1px solid var(--border-subtle)' : '1px dashed var(--border-subtle)',
                opacity: hasAccess ? 1 : 0.72
              }}
            >
              <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'flex-start', gap: '8px' }}>
                <div>
                  <span style={{ fontSize: '10px', fontWeight: 800, textTransform: 'uppercase', color: 'var(--accent-cyan)' }}>
                    {item.category}
                  </span>
                  <h3 style={{ fontSize: '15px', fontWeight: 800, margin: '2px 0 0 0' }}>{item.name}</h3>
                </div>
                <span className={`ar-badge ${hasAccess ? 'ar-badge-green' : 'ar-badge-amber'}`}>
                  {hasAccess ? 'Activa' : 'Restringida'}
                </span>
              </div>

              <div style={{ width: '100%', height: '6px', borderRadius: '999px', backgroundColor: 'var(--bg-input)', overflow: 'hidden' }}>
                <div style={{ width: `${pctBar}%`, height: '100%', background: 'linear-gradient(90deg, var(--accent-cyan), var(--accent-purple))', transition: 'width 0.3s ease' }} />
              </div>

              <div className="tabular-nums" style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: '8px', padding: '10px', borderRadius: '10px', backgroundColor: 'var(--bg-input)' }}>
                <div>
                  <div style={{ fontSize: '10px', color: 'var(--text-muted)', fontWeight: 700 }}>Ejecuciones Reales</div>
                  <div style={{ fontSize: '18px', fontWeight: 800, color: 'var(--accent-green)' }}>{execCount}</div>
                </div>
                <div>
                  <div style={{ fontSize: '10px', color: 'var(--text-muted)', fontWeight: 700 }}>Usuarios / Equipos</div>
                  <div style={{ fontSize: '18px', fontWeight: 800, color: 'var(--accent-cyan)' }}>
                    {item.usersWhoUsed?.size || 0} / {item.devicesUsed?.size || 0}
                  </div>
                </div>
              </div>

              <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginTop: 'auto', paddingTop: '8px', borderTop: '1px solid var(--border-subtle)', gap: '8px' }}>
                <span style={{ fontSize: '11px', color: 'var(--text-muted)' }}>
                  Último uso: {item.lastUsedAt ? new Date(item.lastUsedAt).toLocaleString('es-MX') : 'Sin registros'}
                </span>
                {hasAccess && item.code !== 'GENERAL' && (
                  <button
                    type="button"
                    onClick={() => onNavigate && onNavigate(routeMap[item.code] || 'dashboard', item.code)}
                    className="ar-btn ar-btn-sm ar-btn-outline-cyan"
                  >
                    Abrir
                  </button>
                )}
              </div>
            </div>
          );
        })}
      </div>
    </div>
  );
}
