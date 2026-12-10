import React, { useState, useEffect } from 'react';
import { LayersIcon, SearchIcon, ShieldLockIcon, DownloadIcon, CheckIcon, XIcon, BarChartIcon } from '../components/Icons';
import { ErpService } from '../lib/erpService';
import { MODULE_LIST, normalizeRoleCode, ROLES, canPerformAction } from '../lib/permissions';
import { ActionSpinner } from '../components/UIPrimitives';

export function UsageAnalytics({ user, onNavigate, onToast }) {
  const [auditLogs, setAuditLogs] = useState([]);
  const [loading, setLoading] = useState(true);
  const [searchTerm, setSearchTerm] = useState('');
  const [filterUser, setFilterUser] = useState('ALL');
  const [filterModule, setFilterModule] = useState('ALL');
  const [exporting, setExporting] = useState(false);

  const roleCode = normalizeRoleCode(user?.role);
  const isAdminOrSuper = roleCode === ROLES.SUPERADMIN || roleCode === ROLES.ADMINISTRADOR;

  useEffect(() => {
    let active = true;
    ErpService.getAuditLogs().then(logs => {
      if (active) {
        // Filtrar si no es admin: solo ver su propia actividad
        const filtered = isAdminOrSuper ? logs : logs.filter(l => l.user_email === user?.email || l.user_name === user?.name);
        setAuditLogs(filtered);
        setLoading(false);
      }
    });
    return () => { active = false; };
  }, [user]);

  if (loading) {
    return (
      <div style={{ maxWidth: '1400px', margin: '0 auto', padding: '24px' }}>
        <ActionSpinner /> Cargando analítica de uso y funciones...
      </div>
    );
  }

  // Agrupar conteo de uso por módulo / acción
  const usageStats = {};
  MODULE_LIST.forEach(m => {
    usageStats[m.code] = {
      ...m,
      realExecutions: 0,
      lastUsedAt: null,
      usersWhoUsed: new Set()
    };
  });

  auditLogs.forEach(log => {
    const mod = log.module || 'General';
    const found = MODULE_LIST.find(m => m.name.toLowerCase() === mod.toLowerCase() || m.code.toLowerCase() === mod.toLowerCase());
    const codeKey = found ? found.code : 'GENERAL';
    if (!usageStats[codeKey]) {
      usageStats[codeKey] = { code: codeKey, name: mod, category: 'Operación', realExecutions: 0, usersWhoUsed: new Set() };
    }
    usageStats[codeKey].realExecutions += 1;
    if (log.user_email) usageStats[codeKey].usersWhoUsed.add(log.user_email);
    if (!usageStats[codeKey].lastUsedAt || new Date(log.created_at) > new Date(usageStats[codeKey].lastUsedAt)) {
      usageStats[codeKey].lastUsedAt = log.created_at;
    }
  });

  const statsList = Object.values(usageStats);

  const filteredStats = statsList.filter(item => {
    const matchSearch = !searchTerm || item.name.toLowerCase().includes(searchTerm.toLowerCase()) || item.category.toLowerCase().includes(searchTerm.toLowerCase());
    const matchMod = filterModule === 'ALL' || item.code === filterModule;
    return matchSearch && matchMod;
  });

  const handleExportCsv = () => {
    if (exporting) return;
    setExporting(true);
    try {
      const rows = auditLogs.map(l => ({
        Fecha: l.created_at,
        Usuario: l.user_name || l.user_email,
        Rol: l.user_role,
        Modulo: l.module,
        Accion: l.action,
        Detalles: l.details,
        Dispositivo: l.device_context || 'Web'
      }));
      const csvHeader = 'Fecha,Usuario,Rol,Modulo,Accion,Detalles,Dispositivo\n';
      const csvBody = rows.map(r => `"${r.Fecha}","${r.Usuario}","${r.Rol}","${r.Modulo}","${r.Accion}","${r.Detalles}","${r.Dispositivo}"`).join('\n');
      const blob = new Blob([csvHeader + csvBody], { type: 'text/csv;charset=utf-8;' });
      const url = URL.createObjectURL(blob);
      const a = document.createElement('a');
      a.href = url;
      a.download = `AR_CONTROL_USO_FUNCIONES_${new Date().toISOString().slice(0, 10)}.csv`;
      document.body.appendChild(a);
      a.click();
      a.remove();
      if (onToast) onToast('✅ CSV de uso de funciones exportado correctamente.');
    } finally {
      setExporting(false);
    }
  };

  return (
    <div style={{ maxWidth: '1480px', margin: '0 auto', padding: '24px 20px', color: 'var(--text-main)', display: 'flex', flexDirection: 'column', gap: '20px' }}>
      <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', flexWrap: 'wrap', gap: '12px' }}>
        <div>
          <div style={{ fontSize: '11px', fontWeight: 800, color: 'var(--accent-cyan)', textTransform: 'uppercase', letterSpacing: '1px' }}>
            ANÁLITICA Y TRAZABILIDAD REAL • {isAdminOrSuper ? 'Vista Global de Administrador' : 'Mi Actividad y Alcance'}
          </div>
          <h1 style={{ fontSize: '24px', fontWeight: 800, margin: '2px 0 0 0' }}>Menú Interactivo de Uso de Funciones</h1>
          <p style={{ fontSize: '13px', color: 'var(--text-muted)', margin: '4px 0 0 0' }}>
            Monitoreo en tiempo real de ejecuciones, permisos RBAC y estadísticas extraídas de `audit_logs`.
          </p>
        </div>
        <div className="ar-toolbar">
          <button type="button" onClick={handleExportCsv} disabled={exporting} className="ar-btn ar-btn-outline-green">
            {exporting ? <ActionSpinner size={14} /> : <DownloadIcon size={16} />}
            Exportar CSV de Uso
          </button>
        </div>
      </div>

      {/* Search & Filter Toolbar */}
      <div className="ar-card ar-toolbar" style={{ padding: '16px' }}>
        <div style={{ display: 'flex', alignItems: 'center', gap: '10px', flex: '1 1 280px' }}>
          <SearchIcon size={18} color="var(--text-muted)" />
          <input
            className="ar-input"
            style={{ width: '100%', border: 'none', background: 'transparent' }}
            placeholder="Buscar módulo o función..."
            value={searchTerm}
            onChange={e => setSearchTerm(e.target.value)}
          />
        </div>
        <select
          className="ar-input"
          value={filterModule}
          onChange={e => setFilterModule(e.target.value)}
          style={{ fontWeight: 700 }}
        >
          <option value="ALL">Todos los Módulos ({MODULE_LIST.length})</option>
          {MODULE_LIST.map(m => <option key={m.code} value={m.code}>{m.name}</option>)}
        </select>
      </div>

      {/* Interactive Visual Function Grid / Cards */}
      <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fill, minmax(320px, 1fr))', gap: '16px' }}>
        {filteredStats.map(item => {
          const hasAccess = canPerformAction(user, item.code, 'view');
          const execCount = item.realExecutions || 0;
          return (
            <div
              key={item.code}
              className="ar-card"
              style={{
                padding: '20px',
                display: 'flex',
                flexDirection: 'column',
                gap: '12px',
                border: hasAccess ? '1px solid var(--border-subtle)' : '1px dashed var(--border-subtle)',
                opacity: hasAccess ? 1 : 0.75,
                transition: 'all 0.2s ease'
              }}
            >
              <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'flex-start', gap: '8px' }}>
                <div>
                  <span style={{ fontSize: '10px', fontWeight: 800, textTransform: 'uppercase', color: 'var(--accent-cyan)' }}>
                    {item.category}
                  </span>
                  <h3 style={{ fontSize: '16px', fontWeight: 800, margin: '2px 0 0 0' }}>{item.name}</h3>
                </div>
                <span className={`ar-badge ${hasAccess ? 'ar-badge-green' : 'ar-badge-amber'}`}>
                  {hasAccess ? 'Disponible' : 'Restringido'}
                </span>
              </div>

              <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: '8px', padding: '10px', borderRadius: '10px', backgroundColor: 'var(--bg-input)' }}>
                <div>
                  <div style={{ fontSize: '10px', color: 'var(--text-muted)', fontWeight: 700 }}>Ejecuciones Reales</div>
                  <div style={{ fontSize: '18px', fontWeight: 800, color: 'var(--accent-green)' }}>{execCount}</div>
                </div>
                <div>
                  <div style={{ fontSize: '10px', color: 'var(--text-muted)', fontWeight: 700 }}>Usuarios Únicos</div>
                  <div style={{ fontSize: '18px', fontWeight: 800, color: 'var(--accent-cyan)' }}>{item.usersWhoUsed?.size || (execCount > 0 ? 1 : 0)}</div>
                </div>
              </div>

              <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginTop: 'auto', paddingTop: '8px', borderTop: '1px solid var(--border-subtle)' }}>
                <span style={{ fontSize: '11px', color: 'var(--text-muted)' }}>
                  Último uso: {item.lastUsedAt ? new Date(item.lastUsedAt).toLocaleString('es-MX') : 'Sin registros'}
                </span>
                {hasAccess && (
                  <button
                    type="button"
                    onClick={() => {
                      if (onNavigate) {
                        const routeMap = {
                          dashboard: 'dashboard',
                          projects: 'projects',
                          map: 'map',
                          lots: 'lots',
                          crm: 'crm',
                          clients: 'clients',
                          quotations: 'quotations',
                          reservations: 'reservations',
                          sales: 'sales',
                          financing: 'financing',
                          cash_register: 'cash_register',
                          finance: 'finance',
                          expenses: 'expenses',
                          commissions: 'commissions',
                          urbanization: 'urbanization',
                          deeding: 'deeding',
                          documents: 'documents',
                          reports: 'reports',
                          marketing: 'marketing',
                          chat: 'chat',
                          ai: 'ai',
                          users_permissions: 'users_permissions',
                          settings: 'settings'
                        };
                        const target = routeMap[item.code.toLowerCase()] || 'dashboard';
                        onNavigate(target);
                      }
                    }}
                    className="ar-btn ar-btn-sm ar-btn-outline-cyan"
                  >
                    Abrir Módulo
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
