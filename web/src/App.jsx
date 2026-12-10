import React, { useState, useEffect, useMemo } from 'react';
import Intro from './pages/Intro';
import Login from './pages/Login';
import Dashboard from './pages/Dashboard';
import LotMap from './pages/LotMap';
import CRM from './pages/CRM';
import SettingsView from './pages/SettingsView';
import { Marketing } from './pages/Marketing';
import { AuditLog } from './pages/AuditLog';
import { TeamChat } from './pages/TeamChat';
import { OperationalModuleView } from './pages/OperationalModules';
import { Footer } from './components/Footer';
import { GlobalSearchModal } from './components/GlobalSearchModal';
import { ReceiptModal } from './components/ReceiptModal';
import { FloatingMenu } from './components/FloatingMenu';
import { UsageAnalytics } from './pages/UsageAnalytics';
import { DataService } from './lib/supabaseClient';
import { ErpService } from './lib/erpService';
import { canPerformAction, MODULES, normalizeRoleCode, ROLES } from './lib/permissions';
import {
  BuildingIcon, MapIcon, UsersIcon, DollarIcon, LogOutIcon, SparklesIcon,
  ShieldLockIcon, SearchIcon, SunIcon, MoonIcon, MenuIcon, ChevronLeftIcon,
  ChevronRightIcon, FileTextIcon, LayersIcon, SettingsIcon, ReceiptIcon,
  BarChartIcon, MessageCircleIcon, HardHatIcon, XIcon
} from './components/Icons';

const DEFAULT_COMPANY_SETTINGS = {
  name: 'AR CONTROL INTELIGENTE',
  rfc: 'ACI261019HDR',
  fiscalRegime: '601 - General de Ley Personas Morales',
  fiscalAddress: 'Carretera Nacional Km 42, Monterrey, Nuevo León',
  slogan: 'Control Inmobiliario Inteligente y Trazabilidad Financiera',
  useOfficialLogo: true,
  logoUrl: '/assets/aistudio/app_logo_action_3fb2cecf.png',
  bankAccounts: 'BBVA Bancomer: 0123456789 | CLABE: 012180001234567890',
  receiptDefaultFormat: 'a4',
  folioPrefix: 'REC-',
  nextFolioNumber: 1025,
  paymentLegend: 'Este comprobante acredita el abono aplicado a su estado de cuenta inmobiliario.',
  cancellationLegend: 'Cancelación sujeta a autorización administrativa y conservación de historial.',
  showLogoOnReceipts: true,
  uiDensity: 'comfortable',
  defaultLotsView: 'map',
  ambientBackgroundEnabled: true,
  ambientBackgroundLogo: '/assets/aistudio/app_logo_action_3fb2cecf.png',
  ambientBackgroundIntensity: 0.05
};

const NAV_GROUPS = [
  {
    group: 'Operación',
    items: [
      { id: 'dashboard', label: 'Dashboard', moduleCode: MODULES.DASHBOARD, icon: BarChartIcon, accent: 'var(--accent-cyan)' },
      { id: 'projects', label: 'Desarrollos', moduleCode: MODULES.COMPANY_PROJECTS, icon: BuildingIcon, accent: 'var(--accent-cyan)' },
      { id: 'map', label: 'Lotificación', moduleCode: MODULES.STAGES_BLOCKS_MAP, icon: MapIcon, accent: 'var(--accent-cyan)' },
      { id: 'lots', label: 'Inventario', moduleCode: MODULES.LOTS_INVENTORY, icon: LayersIcon, accent: 'var(--accent-green)' }
    ]
  },
  {
    group: 'Comercial',
    items: [
      { id: 'crm', label: 'CRM Embudo', moduleCode: MODULES.CRM_PROSPECTS, icon: UsersIcon, accent: 'var(--accent-purple)' },
      { id: 'clients', label: 'Clientes', moduleCode: MODULES.CLIENTS, icon: UsersIcon, accent: 'var(--accent-purple)' },
      { id: 'quotations', label: 'Cotizaciones', moduleCode: MODULES.QUOTATIONS, icon: FileTextIcon, accent: 'var(--accent-cyan)' },
      { id: 'reservations', label: 'Apartados', moduleCode: MODULES.RESERVATIONS, icon: ShieldLockIcon, accent: 'var(--accent-amber)' },
      { id: 'sales', label: 'Ventas', moduleCode: MODULES.SALES, icon: DollarIcon, accent: 'var(--accent-green)' }
    ]
  },
  {
    group: 'Finanzas',
    items: [
      { id: 'financing', label: 'Financiamiento', moduleCode: MODULES.FINANCING, icon: BarChartIcon, accent: 'var(--accent-cyan)' },
      { id: 'cash_register', label: 'Caja y Recibos', moduleCode: MODULES.CASH_REGISTER, icon: ReceiptIcon, accent: 'var(--accent-green)' },
      { id: 'finance', label: 'Cobranza', moduleCode: MODULES.ACCOUNTS_RECEIVABLE, icon: DollarIcon, accent: 'var(--accent-green)' },
      { id: 'expenses', label: 'Gastos', moduleCode: MODULES.EXPENSES_VENDORS, icon: FileTextIcon, accent: 'var(--accent-amber)' },
      { id: 'commissions', label: 'Comisiones', moduleCode: MODULES.COMMISSIONS, icon: DollarIcon, accent: 'var(--accent-purple)' }
    ]
  },
  {
    group: 'Gestión',
    items: [
      { id: 'urbanization', label: 'Urbanización', moduleCode: MODULES.URBANIZATION, icon: HardHatIcon, accent: 'var(--accent-orange)' },
      { id: 'deeding', label: 'Escrituración', moduleCode: MODULES.DEEDING_DELIVERY, icon: FileTextIcon, accent: 'var(--accent-cyan)' },
      { id: 'delivery', label: 'Entregas', moduleCode: MODULES.DEEDING_DELIVERY, icon: LayersIcon, accent: 'var(--accent-green)' },
      { id: 'documents', label: 'Documentos', moduleCode: MODULES.DOCUMENTS, icon: FileTextIcon, accent: 'var(--accent-cyan)' },
      { id: 'reports', label: 'Reportes', moduleCode: MODULES.REPORTS, icon: BarChartIcon, accent: 'var(--accent-purple)' },
      { id: 'marketing', label: 'Marketing', moduleCode: MODULES.CATALOGS, icon: SparklesIcon, accent: 'var(--accent-purple)' },
      { id: 'chat', label: 'Chat Equipo', moduleCode: MODULES.AGENDA_ALERTS, icon: MessageCircleIcon, accent: 'var(--accent-green)' },
      { id: 'ai', label: 'Asistente IA', moduleCode: MODULES.AI_ASSISTANT, icon: SparklesIcon, accent: 'var(--accent-purple)' }
    ]
  },
  {
    group: 'Administración',
    items: [
      { id: 'users_permissions', label: 'Usuarios y Permisos', moduleCode: MODULES.USERS_ROLES_SECURITY, icon: ShieldLockIcon, accent: 'var(--accent-purple)' },
      { id: 'audit', label: 'Log / Auditoría', moduleCode: MODULES.USERS_ROLES_SECURITY, adminOnly: true, icon: ShieldLockIcon, accent: 'var(--accent-cyan)' },
      { id: 'settings', label: 'Configuración', moduleCode: MODULES.SYSTEM_SETTINGS, icon: SettingsIcon, accent: 'var(--accent-cyan)' }
    ]
  }
];

export default function App() {
  const [showIntro, setShowIntro] = useState(() => {
    try { return !sessionStorage.getItem('ar_intro_seen'); } catch { return true; }
  });

  const [currentUser, setCurrentUser] = useState(() => {
    try {
      const saved = localStorage.getItem('ar_control_user');
      return saved ? JSON.parse(saved) : null;
    } catch { return null; }
  });

  const [currentView, setCurrentView] = useState(() => {
    try { return sessionStorage.getItem('ar_active_view') || 'dashboard'; } catch { return 'dashboard'; }
  });
  const [notification, setNotification] = useState(null);
  const [isDarkMode, setIsDarkMode] = useState(() => {
    try { return localStorage.getItem('ar_theme_mode') !== 'light'; } catch { return true; }
  });
  const [sidebarCollapsed, setSidebarCollapsed] = useState(() => {
    try { return localStorage.getItem('ar_sidebar_collapsed') === 'true'; } catch { return false; }
  });
  const [mobileMenuOpen, setMobileMenuOpen] = useState(false);
  const [isSearchOpen, setIsSearchOpen] = useState(false);
  const [showReceiptModal, setShowReceiptModal] = useState(false);
  const [activeReceiptData, setActiveReceiptData] = useState(null);

  const [projects, setProjects] = useState([]);
  const [currentProject, setCurrentProject] = useState(() => {
    try { return localStorage.getItem('ar_active_project') || 'Residencial Campestre Los Encinos'; } catch { return 'Residencial Campestre Los Encinos'; }
  });
  const [lots, setLots] = useState([]);
  const [clients, setClients] = useState([]);
  const [connectionStatus, setConnectionStatus] = useState({ online: navigator.onLine, mode: 'synced' });
  const [companySettings, setCompanySettings] = useState(() => {
    try {
      const saved = localStorage.getItem('ar_company_settings');
      return saved ? { ...DEFAULT_COMPANY_SETTINGS, ...JSON.parse(saved) } : DEFAULT_COMPANY_SETTINGS;
    } catch {
      return DEFAULT_COMPANY_SETTINGS;
    }
  });

  useEffect(() => {
    const theme = isDarkMode ? 'dark' : 'light';
    document.documentElement.setAttribute('data-theme', theme);
    try { localStorage.setItem('ar_theme_mode', theme); } catch { /* ignore */ }
  }, [isDarkMode]);

  useEffect(() => {
    const density = companySettings.uiDensity === 'compact' ? 'compact' : 'comfortable';
    document.documentElement.setAttribute('data-density', density);
    try { localStorage.setItem('ar_company_settings', JSON.stringify(companySettings)); } catch { /* ignore */ }
  }, [companySettings]);

  useEffect(() => {
    try { sessionStorage.setItem('ar_active_view', currentView); } catch { /* ignore */ }
  }, [currentView]);

  useEffect(() => {
    try { localStorage.setItem('ar_active_project', currentProject); } catch { /* ignore */ }
  }, [currentProject]);

  useEffect(() => {
    try { localStorage.setItem('ar_sidebar_collapsed', String(sidebarCollapsed)); } catch { /* ignore */ }
  }, [sidebarCollapsed]);

  useEffect(() => {
    const handleResize = () => {
      if (window.innerWidth > 1024) {
        setMobileMenuOpen(false);
      }
    };
    window.addEventListener('resize', handleResize);
    window.addEventListener('orientationchange', handleResize);
    return () => {
      window.removeEventListener('resize', handleResize);
      window.removeEventListener('orientationchange', handleResize);
    };
  }, []);

  useEffect(() => {
    const verifyConnection = async () => {
      const status = await DataService.checkSupabaseHealth();
      setConnectionStatus(status);
    };
    verifyConnection();

    const handleOnline = () => {
      verifyConnection();
      showToast('Conexión restablecida. Sincronizando con Supabase.', 'success');
    };
    const handleOffline = () => {
      setConnectionStatus({ online: false, mode: 'offline' });
      showToast('Sin conexión a internet. Operando en modo respaldo local.', 'error');
    };

    window.addEventListener('online', handleOnline);
    window.addEventListener('offline', handleOffline);
    const interval = setInterval(verifyConnection, 45000);
    return () => {
      window.removeEventListener('online', handleOnline);
      window.removeEventListener('offline', handleOffline);
      clearInterval(interval);
    };
  }, []);

  useEffect(() => {
    const loadShared = async () => {
      const [projData, lotsData, clientsData] = await Promise.all([
        DataService.getProjects(),
        DataService.getLots(),
        DataService.getClients()
      ]);
      setProjects(projData);
      if (projData.length > 0 && !projData.some(p => p.name === currentProject)) {
        setCurrentProject(projData[0].name);
      }
      setLots(lotsData);
      setClients(clientsData);
    };
    loadShared();
  }, [currentView]);

  const showToast = (message, type = 'info') => {
    setNotification({ message, type });
    setTimeout(() => setNotification(null), 3800);
  };

  const handleIntroFinished = () => {
    setShowIntro(false);
    try { sessionStorage.setItem('ar_intro_seen', 'true'); } catch { /* ignore */ }
  };

  const handleLoginSuccess = (user, source) => {
    setCurrentUser(user);
    setCurrentView('dashboard');
    try { localStorage.setItem('ar_control_user', JSON.stringify(user)); } catch { /* ignore */ }
    ErpService.logAuditAction({
      user,
      action: 'INICIO_SESION',
      module: 'Seguridad y Sesión',
      details: `Inicio de sesión de ${user.email} (${user.role}) vía ${source === 'supabase' ? 'Supabase Auth' : 'Respaldo Local'}.`
    });
    showToast(`Bienvenido ${user.name} (${user.role})${source === 'local' ? ' — Modo Local' : ''}`, 'success');
  };

  const handleLogout = () => {
    const prevUser = currentUser;
    if (prevUser) {
      ErpService.logAuditAction({
        user: prevUser,
        action: 'CIERRE_SESION',
        module: 'Seguridad y Sesión',
        details: `Cierre de sesión voluntario de ${prevUser.email} (${prevUser.role}).`
      });
    }
    setCurrentUser(null);
    try { localStorage.removeItem('ar_control_user'); } catch { /* ignore */ }
  };

  const handleNavigate = (viewId, moduleCodeOverride) => {
    const allItems = NAV_GROUPS.flatMap(g => g.items);
    const targetItem = allItems.find(i => i.id === viewId);
    const modCode = moduleCodeOverride || targetItem?.moduleCode;
    const roleCode = normalizeRoleCode(currentUser?.role);

    if (targetItem?.adminOnly && roleCode !== ROLES.SUPERADMIN && roleCode !== ROLES.ADMINISTRADOR) {
      showToast('Acceso restringido: solo SUPERADMIN y ADMINISTRADOR pueden consultar el Visor de Auditoría.', 'error');
      return;
    }

    if (modCode && currentUser && !canPerformAction(currentUser, modCode, 'view')) {
      showToast(`Acceso restringido: tu rol (${roleCode}) no tiene permiso para ver este módulo.`, 'error');
      return;
    }

    setCurrentView(viewId);
    setMobileMenuOpen(false);
  };

  const visibleGroups = useMemo(() => {
    const roleCode = normalizeRoleCode(currentUser?.role);
    const isAdminOrSuper = roleCode === ROLES.SUPERADMIN || roleCode === ROLES.ADMINISTRADOR;
    return NAV_GROUPS.map(group => ({
      ...group,
      items: group.items.filter(item => {
        if (item.adminOnly && !isAdminOrSuper) return false;
        return canPerformAction(currentUser, item.moduleCode, 'view');
      })
    })).filter(group => group.items.length > 0);
  }, [currentUser]);

  if (showIntro) {
    return <Intro onFinished={handleIntroFinished} />;
  }

  if (!currentUser) {
    return <Login onLoginSuccess={handleLoginSuccess} />;
  }

  const userRole = normalizeRoleCode(currentUser.role);
  const brandLogoSrc = companySettings.useOfficialLogo
    ? '/assets/aistudio/app_logo_action_3fb2cecf.png'
    : (companySettings.logoUrl || '/ar_control_lotes_logo.png');

  return (
    <div style={{
      minHeight: '100dvh',
      backgroundColor: 'var(--bg-pitch)',
      color: 'var(--text-main)',
      display: 'flex',
      flexDirection: 'column',
      minWidth: 0
    }}>
      {notification && (
        <div
          role="status"
          style={{
            position: 'fixed',
            top: '72px',
            right: '16px',
            left: 'auto',
            zIndex: 9999,
            backgroundColor: 'var(--bg-card)',
            border: `1px solid ${notification.type === 'error' ? 'var(--accent-rose)' : notification.type === 'success' ? 'var(--accent-green)' : 'var(--accent-cyan)'}`,
            boxShadow: '0 12px 32px rgba(0, 0, 0, 0.45)',
            borderRadius: '12px',
            padding: '12px 18px',
            color: 'var(--text-main)',
            fontSize: '13px',
            fontWeight: 600,
            display: 'flex',
            alignItems: 'center',
            gap: '10px',
            maxWidth: 'min(400px, calc(100vw - 32px))'
          }}
        >
          <span style={{
            width: '8px',
            height: '8px',
            borderRadius: '50%',
            flexShrink: 0,
            backgroundColor: notification.type === 'error' ? 'var(--accent-rose)' : notification.type === 'success' ? 'var(--accent-green)' : 'var(--accent-cyan)'
          }} />
          <span>{notification.message}</span>
        </div>
      )}

      {!connectionStatus.online && (
        <div style={{
          backgroundColor: 'rgba(249, 115, 22, 0.16)',
          borderBottom: '1px solid var(--accent-orange)',
          color: 'var(--accent-orange)',
          padding: '8px 20px',
          fontSize: '12px',
          fontWeight: 700,
          textAlign: 'center'
        }}>
          ⚠️ Sin conexión a internet — Trabajando con respaldo local seguro. Los cambios se sincronizarán al reconectar.
        </div>
      )}

      <header
        className="no-print"
        style={{
          backgroundColor: 'var(--topbar-bg)',
          backdropFilter: 'blur(12px)',
          WebkitBackdropFilter: 'blur(12px)',
          borderBottom: '1px solid var(--border-subtle)',
          padding: '10px 16px',
          position: 'sticky',
          top: 0,
          zIndex: 100
        }}
      >
        <div style={{ display: 'flex', flexWrap: 'wrap', alignItems: 'center', justifyContent: 'space-between', gap: '10px', minWidth: 0 }}>
          <div style={{ display: 'flex', alignItems: 'center', gap: '10px', minWidth: 0 }}>
            <button
              onClick={() => setMobileMenuOpen(true)}
              className="ar-mobile-only ar-btn ar-btn-secondary"
              aria-label="Abrir menú"
              style={{ width: '40px', padding: 0 }}
            >
              <MenuIcon size={20} />
            </button>

            <button
              onClick={() => setSidebarCollapsed(!sidebarCollapsed)}
              className="ar-desktop-sidebar ar-btn ar-btn-sm ar-btn-secondary"
              title={sidebarCollapsed ? 'Expandir menú lateral' : 'Colapsar menú lateral'}
              style={{ width: '36px', minHeight: '36px', padding: 0 }}
            >
              {sidebarCollapsed ? <ChevronRightIcon size={18} /> : <ChevronLeftIcon size={18} />}
            </button>

            <div
              onClick={() => handleNavigate('dashboard')}
              style={{ display: 'flex', alignItems: 'center', gap: '10px', cursor: 'pointer', minWidth: 0 }}
            >
              <div style={{
                height: '38px',
                padding: '3px 6px',
                borderRadius: '10px',
                border: '1px solid var(--border-subtle)',
                backgroundColor: 'rgba(255,255,255,0.95)',
                display: 'flex',
                alignItems: 'center',
                justifyContent: 'center',
                flexShrink: 0
              }}>
                <img
                  src={brandLogoSrc}
                  alt={companySettings.name || 'AR Control Lotes'}
                  style={{ height: '100%', width: 'auto', maxWidth: '72px', objectFit: 'contain', display: 'block' }}
                />
              </div>
              <div style={{ minWidth: 0 }}>
                <div style={{ display: 'flex', alignItems: 'center', gap: '6px' }}>
                  <span style={{ fontSize: '15px', fontWeight: 800, color: 'var(--text-main)', letterSpacing: '-0.3px', whiteSpace: 'nowrap' }}>
                    AR CONTROL LOTES
                  </span>
                </div>
                <div style={{
                  fontSize: '10px',
                  color: 'var(--text-muted)',
                  letterSpacing: '0.3px',
                  maxWidth: '240px',
                  overflow: 'hidden',
                  textOverflow: 'ellipsis',
                  whiteSpace: 'nowrap'
                }}>
                  {companySettings.slogan || companySettings.name || 'AR CONTROL INTELIGENTE'}
                </div>
              </div>
            </div>
          </div>

          <div
            className="ar-desktop-sidebar"
            style={{
              alignItems: 'center',
              gap: '8px',
              backgroundColor: 'var(--bg-input)',
              border: '1px solid var(--border-subtle)',
              padding: '6px 12px',
              borderRadius: '10px'
            }}
          >
            <BuildingIcon size={15} color="var(--accent-cyan)" />
            <span style={{ fontSize: '11px', fontWeight: 700, color: 'var(--text-muted)' }}>Proyecto:</span>
            <select
              value={currentProject}
              onChange={(e) => {
                setCurrentProject(e.target.value);
                showToast(`Proyecto activo: ${e.target.value}`, 'info');
              }}
              style={{
                backgroundColor: 'transparent',
                border: 'none',
                color: 'var(--accent-cyan)',
                fontWeight: 700,
                fontSize: '12px',
                outline: 'none',
                cursor: 'pointer'
              }}
            >
              {(projects.length > 0 ? projects : [{ name: 'Residencial Campestre Los Encinos' }]).map(proj => (
                <option key={proj.code || proj.name} value={proj.name} style={{ backgroundColor: 'var(--bg-card)', color: 'var(--text-main)' }}>
                  {proj.name}
                </option>
              ))}
            </select>
          </div>

          <div style={{ display: 'flex', alignItems: 'center', gap: '8px' }}>
            <div
              className="ar-desktop-sidebar"
              title="Estado de conexión con Supabase PostgreSQL"
              style={{
                alignItems: 'center',
                gap: '6px',
                padding: '6px 12px',
                borderRadius: '999px',
                fontSize: '11px',
                fontWeight: 700,
                backgroundColor: connectionStatus.online ? 'rgba(0, 255, 127, 0.1)' : 'rgba(249, 115, 22, 0.12)',
                border: `1px solid ${connectionStatus.online ? 'rgba(0, 255, 127, 0.35)' : 'var(--accent-orange)'}`,
                color: connectionStatus.online ? 'var(--accent-green)' : 'var(--accent-orange)'
              }}
            >
              <span style={{
                width: '7px',
                height: '7px',
                borderRadius: '50%',
                backgroundColor: connectionStatus.online ? 'var(--accent-green)' : 'var(--accent-orange)',
                boxShadow: connectionStatus.online ? '0 0 8px var(--accent-green)' : 'none'
              }} />
              {connectionStatus.online ? 'En línea / Sincronizado' : 'Modo Local (Offline)'}
            </div>

            <button
              onClick={() => setIsSearchOpen(true)}
              title="Búsqueda rápida de lotes y clientes"
              className="ar-btn ar-btn-sm ar-btn-secondary"
              style={{ color: 'var(--accent-cyan)', minHeight: '38px' }}
            >
              <SearchIcon size={16} />
              <span className="ar-desktop-sidebar">Buscar</span>
            </button>

            <button
              onClick={() => setIsDarkMode(!isDarkMode)}
              title={isDarkMode ? 'Cambiar a Modo Claro' : 'Cambiar a Modo Oscuro'}
              className="ar-btn ar-btn-sm ar-btn-secondary"
              style={{ width: '38px', minHeight: '38px', padding: 0 }}
            >
              {isDarkMode ? <SunIcon size={17} color="#FACC15" /> : <MoonIcon size={17} color="#475569" />}
            </button>

            <div style={{
              display: 'flex',
              alignItems: 'center',
              gap: '8px',
              padding: '4px 10px',
              backgroundColor: 'var(--bg-input)',
              border: '1px solid var(--border-subtle)',
              borderRadius: '10px'
            }}>
              <div style={{
                width: '30px',
                height: '30px',
                borderRadius: '50%',
                backgroundColor: userRole === 'SUPERADMIN' || userRole === 'ADMINISTRADOR' ? 'var(--accent-purple)' : 'var(--accent-cyan)',
                color: userRole === 'SUPERADMIN' || userRole === 'ADMINISTRADOR' ? '#FFF' : '#030712',
                fontWeight: 800,
                fontSize: '11px',
                display: 'flex',
                alignItems: 'center',
                justifyContent: 'center'
              }}>
                {currentUser.avatar || 'AR'}
              </div>
              <div className="ar-desktop-sidebar" style={{ flexDirection: 'column', alignItems: 'flex-start' }}>
                <span style={{ fontSize: '12px', fontWeight: 700, color: 'var(--text-main)', lineHeight: 1.2 }}>
                  {currentUser.name}
                </span>
                <span style={{ fontSize: '10px', fontWeight: 800, color: 'var(--accent-cyan)', letterSpacing: '0.4px' }}>
                  {userRole}
                </span>
              </div>
            </div>

            <button
              onClick={handleLogout}
              title="Cerrar sesión"
              className="ar-btn ar-btn-sm ar-btn-danger"
              style={{ width: '38px', minHeight: '38px', padding: 0 }}
            >
              <LogOutIcon size={17} color="var(--accent-rose)" />
            </button>
          </div>
        </div>
      </header>

      <div style={{ display: 'flex', flex: 1, minWidth: 0 }}>
        <aside
          className="ar-desktop-sidebar no-print"
          style={{
            width: sidebarCollapsed ? '74px' : '256px',
            flexShrink: 0,
            backgroundColor: 'var(--sidebar-bg)',
            borderRight: '1px solid var(--border-subtle)',
            flexDirection: 'column',
            padding: '16px 10px',
            gap: '16px',
            overflowY: 'auto',
            maxHeight: 'calc(100dvh - 64px)',
            position: 'sticky',
            top: '60px',
            transition: 'width 0.2s ease'
          }}
        >
          {visibleGroups.map(group => (
            <div key={group.group}>
              {!sidebarCollapsed && (
                <div style={{
                  fontSize: '10px',
                  fontWeight: 800,
                  textTransform: 'uppercase',
                  letterSpacing: '1px',
                  color: 'var(--text-subtle)',
                  padding: '0 10px 6px 10px'
                }}>
                  {group.group}
                </div>
              )}
              <div style={{ display: 'flex', flexDirection: 'column', gap: '4px' }}>
                {group.items.map(item => {
                  const Icon = item.icon;
                  const active = currentView === item.id;
                  return (
                    <button
                      key={item.id}
                      onClick={() => handleNavigate(item.id, item.moduleCode)}
                      title={item.label}
                      className="ar-nav-btn"
                      style={{
                        display: 'flex',
                        alignItems: 'center',
                        justifyContent: sidebarCollapsed ? 'center' : 'flex-start',
                        gap: '10px',
                        minHeight: '40px',
                        padding: sidebarCollapsed ? '10px' : '9px 12px',
                        borderRadius: '10px',
                        border: active ? `1px solid ${item.accent}` : '1px solid transparent',
                        backgroundColor: active ? 'rgba(0, 245, 255, 0.08)' : 'transparent',
                        color: active ? item.accent : 'var(--text-muted)',
                        fontSize: '13px',
                        fontWeight: active ? 700 : 600,
                        cursor: 'pointer',
                        textAlign: 'left'
                      }}
                    >
                      <Icon size={17} color={active ? item.accent : 'var(--text-muted)'} />
                      {!sidebarCollapsed && <span>{item.label}</span>}
                    </button>
                  );
                })}
              </div>
            </div>
          ))}
        </aside>

        {mobileMenuOpen && (
          <div
            onClick={() => setMobileMenuOpen(false)}
            className="no-print"
            style={{
              position: 'fixed',
              inset: 0,
              backgroundColor: 'rgba(3, 7, 18, 0.72)',
              backdropFilter: 'blur(6px)',
              zIndex: 1500,
              display: 'flex'
            }}
          >
            <div
              onClick={(e) => e.stopPropagation()}
              style={{
                width: '290px',
                maxWidth: '86vw',
                height: '100dvh',
                backgroundColor: 'var(--sidebar-bg)',
                borderRight: '1px solid var(--border-subtle)',
                padding: '18px 14px 28px 14px',
                overflowY: 'auto',
                display: 'flex',
                flexDirection: 'column',
                gap: '14px'
              }}
            >
              <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', paddingBottom: '10px', borderBottom: '1px solid var(--border-subtle)' }}>
                <div>
                  <div style={{ fontWeight: 800, fontSize: '14px', color: 'var(--text-main)' }}>AR CONTROL LOTES</div>
                  <div style={{ fontSize: '11px', color: 'var(--accent-cyan)', fontWeight: 700 }}>{userRole}</div>
                </div>
                <button
                  onClick={() => setMobileMenuOpen(false)}
                  aria-label="Cerrar menú"
                  className="ar-btn ar-btn-sm ar-btn-secondary"
                  style={{ width: '36px', padding: 0 }}
                >
                  <XIcon size={18} />
                </button>
              </div>

              <div style={{ display: 'flex', flexDirection: 'column', gap: '6px', padding: '10px', borderRadius: '10px', backgroundColor: 'var(--bg-input)', border: '1px solid var(--border-subtle)' }}>
                <span style={{ fontSize: '10px', fontWeight: 800, textTransform: 'uppercase', color: 'var(--text-muted)' }}>Proyecto Activo</span>
                <select
                  className="ar-input"
                  value={currentProject}
                  onChange={(e) => {
                    setCurrentProject(e.target.value);
                    showToast(`Proyecto activo: ${e.target.value}`, 'info');
                  }}
                  style={{ width: '100%', padding: '6px 10px', minHeight: '36px', fontWeight: 700, color: 'var(--accent-cyan)' }}
                >
                  {(projects.length > 0 ? projects : [{ name: 'Residencial Campestre Los Encinos' }]).map(proj => (
                    <option key={proj.code || proj.name} value={proj.name}>
                      {proj.name}
                    </option>
                  ))}
                </select>
              </div>

              {visibleGroups.map(group => (
                <div key={group.group}>
                  <div style={{ fontSize: '10px', fontWeight: 800, textTransform: 'uppercase', letterSpacing: '1px', color: 'var(--text-subtle)', padding: '0 8px 6px 8px' }}>
                    {group.group}
                  </div>
                  <div style={{ display: 'flex', flexDirection: 'column', gap: '4px' }}>
                    {group.items.map(item => {
                      const Icon = item.icon;
                      const active = currentView === item.id;
                      return (
                        <button
                          key={item.id}
                          onClick={() => handleNavigate(item.id, item.moduleCode)}
                          className="ar-nav-btn"
                          style={{
                            display: 'flex',
                            alignItems: 'center',
                            gap: '10px',
                            minHeight: '42px',
                            padding: '10px 12px',
                            borderRadius: '10px',
                            border: active ? `1px solid ${item.accent}` : '1px solid transparent',
                            backgroundColor: active ? 'rgba(0, 245, 255, 0.08)' : 'transparent',
                            color: active ? item.accent : 'var(--text-muted)',
                            fontSize: '13px',
                            fontWeight: active ? 700 : 600,
                            cursor: 'pointer',
                            textAlign: 'left'
                          }}
                        >
                          <Icon size={17} color={active ? item.accent : 'var(--text-muted)'} />
                          <span>{item.label}</span>
                        </button>
                      );
                    })}
                  </div>
                </div>
              ))}
            </div>
          </div>
        )}

        {/* Active View Content + In-Flow Official Pill Footer */}
        <div style={{ flex: 1, minWidth: 0, display: 'flex', flexDirection: 'column' }}>
          <main style={{ flex: 1, minWidth: 0, overflowX: 'hidden', paddingBottom: '12px' }}>
            {currentView === 'dashboard' && (
              <Dashboard
                user={currentUser}
                onNavigate={handleNavigate}
                currentProject={currentProject}
                projectsList={projects}
                onProjectChange={setCurrentProject}
                companySettings={companySettings}
              />
            )}

            {['map', 'mapa', 'lots', 'reserve'].includes(currentView) && (
              <LotMap
                user={currentUser}
                onNavigate={handleNavigate}
                currentProject={currentProject}
                viewMode={currentView === 'lots' ? 'table' : (companySettings.defaultLotsView || 'map')}
                onToast={showToast}
              />
            )}

            {['crm', 'clients'].includes(currentView) && (
              <CRM user={currentUser} onNavigate={handleNavigate} />
            )}

            {currentView === 'marketing' && (
              <Marketing
                currentProject={currentProject}
                projects={projects.map(p => p.name)}
                onProjectChange={setCurrentProject}
              />
            )}

            {currentView === 'audit' && (
              <AuditLog user={currentUser} companySettings={companySettings} onToast={showToast} />
            )}

            {currentView === 'usage' && (
              <UsageAnalytics user={currentUser} onNavigate={handleNavigate} onToast={showToast} />
            )}

            {currentView === 'chat' && (
              <TeamChat user={currentUser} />
            )}

            {['settings', 'users_permissions'].includes(currentView) && (
              <SettingsView
                companySettings={companySettings}
                isDarkMode={isDarkMode}
                onToggleDarkMode={(nextDark) => setIsDarkMode(Boolean(nextDark))}
                onSaveSettings={(newCfg) => {
                  setCompanySettings(newCfg);
                  showToast('Configuración institucional y preferencias guardadas.', 'success');
                }}
                currentUser={currentUser}
                initialTab={currentView === 'users_permissions' ? 'permissions' : 'company'}
                onToast={showToast}
              />
            )}

            {!['dashboard', 'map', 'mapa', 'lots', 'reserve', 'crm', 'clients', 'marketing', 'audit', 'usage', 'chat', 'settings', 'users_permissions'].includes(currentView) && (
              <OperationalModuleView
                viewId={currentView}
                user={currentUser}
                lots={lots}
                clients={clients}
                projects={projects}
                currentProject={currentProject}
                companySettings={companySettings}
                onNavigate={handleNavigate}
                onOpenReceipt={(receiptPayload) => {
                  setActiveReceiptData(receiptPayload || null);
                  setShowReceiptModal(true);
                }}
                onToast={showToast}
              />
            )}
          </main>

          <FloatingMenu
            currentView={currentView}
            onNavigate={handleNavigate}
            currentUser={currentUser}
            projects={projects}
            currentProject={currentProject}
            onProjectChange={setCurrentProject}
          />

          <Footer
            companySettings={companySettings}
            connectionStatus={connectionStatus}
            userRole={userRole}
          />
        </div>
      </div>

      <GlobalSearchModal
        isOpen={isSearchOpen}
        onClose={() => setIsSearchOpen(false)}
        lots={lots}
        clients={clients}
        onNavigate={(view) => {
          handleNavigate(view);
          setIsSearchOpen(false);
        }}
      />

      <ReceiptModal
        isOpen={showReceiptModal}
        paymentData={activeReceiptData}
        companySettings={companySettings}
        user={currentUser}
        onToast={showToast}
        onClose={() => setShowReceiptModal(false)}
      />
    </div>
  );
}
