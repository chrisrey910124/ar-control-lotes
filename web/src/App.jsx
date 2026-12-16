import React, { useState, useEffect, useMemo } from 'react';
import Intro from './pages/Intro';
import { PermissionsStep } from './pages/PermissionsStep';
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
import { DeveloperReportModal } from './components/DeveloperReportModal';
import { NotificationCenterPopover } from './components/NotificationCenterPopover';
import { SyncConflictModal } from './components/SyncConflictModal';
import { UsageAnalytics } from './pages/UsageAnalytics';
import PwaInstallModal from './components/PwaInstallModal';
import { InitialSetupModal } from './components/InitialSetupModal';
import { ProfileSignatureModal } from './components/ProfileSignatureModal';
import { usePwaInstall, useFullscreen } from './lib/pwaInstall';
import { DataService } from './lib/supabaseClient';
import { ErpService } from './lib/erpService';
import { NotificationsService } from './lib/notificationsService';
import {
  canPerformAction,
  canPreviewRoles,
  canSelectProjects,
  filterRecordsByProjectScope,
  hasGerenteScope,
  isAdminOrSuper,
  MODULES,
  normalizeRoleCode,
  resolveEffectiveProjectScope,
  ROLES
} from './lib/permissions';
import {
  BuildingIcon, MapIcon, UsersIcon, DollarIcon, LogOutIcon, SparklesIcon,
  ShieldLockIcon, SearchIcon, SunIcon, MoonIcon, MenuIcon, ChevronLeftIcon,
  ChevronRightIcon, FileTextIcon, LayersIcon, SettingsIcon, ReceiptIcon,
  BarChartIcon, MessageCircleIcon, HardHatIcon, XIcon, EyeIcon,
  CloudIcon, CloudCheckIcon, DownloadAppIcon, CompassIcon, AlertCircleIcon
} from './components/Icons';

const DEFAULT_COMPANY_SETTINGS = {
  name: 'AR CONTROL INTELIGENTE',
  rfc: '',
  fiscalRegime: '601 - General de Ley Personas Morales',
  fiscalAddress: '',
  phone: '',
  email: '',
  institutionalEmail: '',
  website: 'https://www.arcontrolinteligente.com',
  slogan: 'Control Inmobiliario Inteligente y Trazabilidad Financiera',
  useOfficialLogo: true,
  logoUrl: '/app_logo_action.png',
  bankAccounts: '',
  receiptDefaultFormat: 'a4',
  folioPrefix: 'REC-',
  nextFolioNumber: 1,
  paymentLegend: 'Este comprobante acredita el abono aplicado a su estado de cuenta inmobiliario.',
  cancellationLegend: 'Cancelación sujeta a autorización administrativa y conservación de historial.',
  showLogoOnReceipts: true,
  uiDensity: 'comfortable',
  defaultLotsView: 'map',
  ambientBackgroundEnabled: true,
  ambientBackgroundLogo: '/app_logo_action.png',
  ambientBackgroundIntensity: 0.055,
  setupCompleted: false
};

const NAV_GROUPS = [
  {
    group: '1. Inicio / Dashboard',
    items: [
      { id: 'dashboard', label: 'Dashboard General', moduleCode: MODULES.DASHBOARD, icon: BarChartIcon, accent: 'var(--accent-cyan)' }
    ]
  },
  {
    group: '2. Comercial y CRM',
    items: [
      { id: 'crm', label: 'Pipeline Comercial / Prospectos', moduleCode: MODULES.CRM_PROSPECTS, icon: UsersIcon, accent: 'var(--accent-purple)' },
      { id: 'clients', label: 'Clientes', moduleCode: MODULES.CLIENTS, icon: UsersIcon, accent: 'var(--accent-purple)' },
      { id: 'quotations', label: 'Cotizaciones', moduleCode: MODULES.QUOTATIONS, icon: FileTextIcon, accent: 'var(--accent-cyan)' },
      { id: 'reservations', label: 'Apartados', moduleCode: MODULES.RESERVATIONS, icon: ShieldLockIcon, accent: 'var(--accent-amber)' },
      { id: 'sales', label: 'Ventas', moduleCode: MODULES.SALES, icon: DollarIcon, accent: 'var(--accent-green)' }
    ]
  },
  {
    group: '3. Desarrollos e Inventario',
    items: [
      { id: 'projects', label: 'Proyectos y Desarrollos', moduleCode: MODULES.COMPANY_PROJECTS, icon: BuildingIcon, accent: 'var(--accent-cyan)' },
      { id: 'blueprints', label: 'Planos CAD / PDF', moduleCode: MODULES.BLUEPRINTS || MODULES.COMPANY_PROJECTS, icon: CompassIcon, accent: 'var(--accent-purple)' },
      { id: 'map', label: 'Lotificación Visual', moduleCode: MODULES.STAGES_BLOCKS_MAP, icon: MapIcon, accent: 'var(--accent-cyan)' },
      { id: 'lots', label: 'Inventario de Lotes', moduleCode: MODULES.LOTS_INVENTORY, icon: LayersIcon, accent: 'var(--accent-green)' }
    ]
  },
  {
    group: '4. Finanzas y Caja',
    items: [
      { id: 'financing', label: 'Financiamiento y Amortización', moduleCode: MODULES.FINANCING, icon: BarChartIcon, accent: 'var(--accent-cyan)' },
      { id: 'cash_register', label: 'Caja y Recibos', moduleCode: MODULES.CASH_REGISTER, icon: ReceiptIcon, accent: 'var(--accent-green)' },
      { id: 'finance', label: 'Cobranza', moduleCode: MODULES.ACCOUNTS_RECEIVABLE, icon: DollarIcon, accent: 'var(--accent-green)' },
      { id: 'expenses', label: 'Gastos y Proveedores', moduleCode: MODULES.EXPENSES_VENDORS, icon: FileTextIcon, accent: 'var(--accent-amber)' },
      { id: 'commissions', label: 'Comisiones', moduleCode: MODULES.COMMISSIONS, icon: DollarIcon, accent: 'var(--accent-purple)' }
    ]
  },
  {
    group: '5. Documentos, Marketing e IA',
    items: [
      { id: 'reports', label: 'Reportes', moduleCode: MODULES.REPORTS, icon: BarChartIcon, accent: 'var(--accent-purple)' },
      { id: 'documents', label: 'Documentación y Contratos', moduleCode: MODULES.DOCUMENTS, icon: FileTextIcon, accent: 'var(--accent-cyan)' },
      { id: 'marketing', label: 'Biblioteca de Marketing', moduleCode: MODULES.CATALOGS, icon: SparklesIcon, accent: 'var(--accent-purple)' },
      { id: 'chat', label: 'Espacio de Trabajo y Chat', moduleCode: MODULES.AGENDA_ALERTS, icon: MessageCircleIcon, accent: 'var(--accent-green)' },
      { id: 'ai', label: 'Asistente IA', moduleCode: MODULES.AI_ASSISTANT, icon: SparklesIcon, accent: 'var(--accent-purple)' }
    ]
  },
  {
    group: '6. Administración y Sistema',
    items: [
      { id: 'users_permissions', label: 'Usuarios, Roles y Permisos', moduleCode: MODULES.USERS_ROLES_SECURITY, adminOnly: true, icon: ShieldLockIcon, accent: 'var(--accent-purple)' },
      { id: 'settings', label: 'Configuración Inmobiliaria y Logos', moduleCode: MODULES.SYSTEM_SETTINGS, adminOnly: true, icon: SettingsIcon, accent: 'var(--accent-cyan)' },
      { id: 'audit', label: 'Bitácora / Log de Auditoría', moduleCode: MODULES.USERS_ROLES_SECURITY, adminOnly: true, icon: ShieldLockIcon, accent: 'var(--accent-cyan)' },
      { id: 'usage', label: 'Uso de Funciones', moduleCode: MODULES.USAGE_ANALYTICS || MODULES.DASHBOARD, adminOnly: true, icon: BarChartIcon, accent: 'var(--accent-cyan)' }
    ]
  }
];

export default function App() {
  const [showIntro, setShowIntro] = useState(true);
  const [showPermissions, setShowPermissions] = useState(() => {
    try { return sessionStorage.getItem('ar_permissions_completed') !== 'true'; } catch { return true; }
  });
  // Strict startup flow: Intro -> Permissions -> Login -> App (never auto-bypass Login on cold open)
  const [currentUser, setCurrentUser] = useState(null);

  const [previewRole, setPreviewRole] = useState(null);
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
  const [isDesktopViewport, setIsDesktopViewport] = useState(() => (typeof window !== 'undefined' ? window.innerWidth >= 1024 : true));
  const [mobileMenuOpen, setMobileMenuOpen] = useState(false);
  const [isSearchOpen, setIsSearchOpen] = useState(false);
  const [showReceiptModal, setShowReceiptModal] = useState(false);
  const [activeReceiptData, setActiveReceiptData] = useState(null);
  const [showDevReportModal, setShowDevReportModal] = useState(false);

  const [projects, setProjects] = useState([]);
  const [currentProject, setCurrentProject] = useState(() => {
    try { return localStorage.getItem('ar_active_project') || ''; } catch { return ''; }
  });
  const [lots, setLots] = useState([]);
  const [clients, setClients] = useState([]);
  const [connectionStatus, setConnectionStatus] = useState({ online: navigator.onLine && !ErpService.getManualOfflineMode(), mode: ErpService.getManualOfflineMode() ? 'offline' : 'synced' });
  const [manualOffline, setManualOffline] = useState(() => ErpService.getManualOfflineMode());
  const [pendingSyncCount, setPendingSyncCount] = useState(() => ErpService.getPendingSyncCount());
  const [saveSyncStatus, setSaveSyncStatus] = useState(() => ErpService.getLastSaveSyncStatus());
  const [syncingCloud, setSyncingCloud] = useState(false);
  const [showInstallModal, setShowInstallModal] = useState(false);
  const [advisorMode, setAdvisorMode] = useState(false);
  const [syncConflicts, setSyncConflicts] = useState(() => ErpService.getSyncConflicts());
  const [showConflictModal, setShowConflictModal] = useState(false);
  const [showSetupWizard, setShowSetupWizard] = useState(false);
  const [showProfileModal, setShowProfileModal] = useState(false);
  const pwa = usePwaInstall();
  const { isFullscreen, toggleFullscreen } = useFullscreen();

  const [companySettings, setCompanySettings] = useState(() => {
    try {
      const saved = localStorage.getItem('ar_company_settings');
      if (!saved) return DEFAULT_COMPANY_SETTINGS;
      const parsed = JSON.parse(saved);
      const fixLogo = (u) => (!u || String(u).includes('app_logo_action_3fb2cecf')) ? '/app_logo_action.png' : u;
      return {
        ...DEFAULT_COMPANY_SETTINGS,
        ...parsed,
        logoUrl: fixLogo(parsed.logoUrl),
        ambientBackgroundLogo: fixLogo(parsed.ambientBackgroundLogo),
        setupCompleted: Boolean(parsed.setupCompleted ?? (parsed.name && parsed.name !== 'AR CONTROL INTELIGENTE'))
      };
    } catch {
      return DEFAULT_COMPANY_SETTINGS;
    }
  });

  const [cloudSetupConfigured, setCloudSetupConfigured] = useState(() => {
    try {
      const saved = localStorage.getItem('ar_company_settings');
      if (!saved) return false;
      const parsed = JSON.parse(saved);
      return Boolean(parsed?.setupCompleted && parsed?.name && parsed.name !== 'AR CONTROL INTELIGENTE');
    } catch {
      return false;
    }
  });

  const effectiveUser = useMemo(() => {
    if (!currentUser) return null;
    const realR = normalizeRoleCode(currentUser.role);
    if (previewRole && canPreviewRoles(currentUser)) {
      return {
        ...currentUser,
        role: previewRole,
        _isPreview: true,
        _realRole: realR
      };
    }
    return currentUser;
  }, [currentUser, previewRole]);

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
    try { localStorage.setItem('ar_active_project', currentProject || ''); } catch { /* ignore */ }
  }, [currentProject]);

  useEffect(() => {
    try { localStorage.setItem('ar_sidebar_collapsed', String(sidebarCollapsed)); } catch { /* ignore */ }
  }, [sidebarCollapsed]);

  useEffect(() => {
    const handleResize = () => {
      const desktop = window.innerWidth >= 1024;
      setIsDesktopViewport(desktop);
      if (desktop) {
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
      if (ErpService.getManualOfflineMode()) {
        setConnectionStatus({ online: false, mode: 'offline' });
        setPendingSyncCount(ErpService.getPendingSyncCount());
        return;
      }
      const [status, cloudSetup] = await Promise.all([
        DataService.checkSupabaseHealth(),
        DataService.fetchCloudSetupState(companySettings)
      ]);
      setConnectionStatus(status);
      setPendingSyncCount(ErpService.getPendingSyncCount());
      if (cloudSetup?.companySettings && cloudSetup.companySettings.name && cloudSetup.companySettings.name !== 'AR CONTROL INTELIGENTE') {
        setCompanySettings((prev) => ({ ...prev, ...cloudSetup.companySettings }));
      }
      if (typeof cloudSetup?.isConfigured === 'boolean') {
        setCloudSetupConfigured(cloudSetup.isConfigured);
      }
    };
    verifyConnection();

    const handleOnline = async () => {
      if (!ErpService.getManualOfflineMode()) {
        await ErpService.syncPendingOperations();
        await ErpService.runAutomatedCollectionAndExpirationSweep({
          user: currentUser,
          graceDays: Number(companySettings?.graceDays ?? 5)
        });
        verifyConnection();
        setSyncConflicts(ErpService.getSyncConflicts());
        showToast('Conexión restablecida. Sincronizando con la Nube.', 'success');
      }
    };
    const handleOffline = () => {
      setConnectionStatus({ online: false, mode: 'offline' });
      showToast('Sin conexión a internet. Operando en modo respaldo local.', 'error');
    };
    const handleQueueUpdate = () => {
      setPendingSyncCount(ErpService.getPendingSyncCount());
    };
    const handleSaveSync = (ev) => {
      if (ev?.detail) setSaveSyncStatus(ev.detail);
    };
    const handleConflictDetected = (ev) => {
      setSyncConflicts(Array.isArray(ev?.detail) ? ev.detail : ErpService.getSyncConflicts());
    };

    window.addEventListener('online', handleOnline);
    window.addEventListener('offline', handleOffline);
    window.addEventListener('ar_sync_queue_updated', handleQueueUpdate);
    window.addEventListener('ar_save_sync_status', handleSaveSync);
    window.addEventListener('ar_sync_conflict_detected', handleConflictDetected);
    const interval = setInterval(verifyConnection, 30000);
    return () => {
      window.removeEventListener('online', handleOnline);
      window.removeEventListener('offline', handleOffline);
      window.removeEventListener('ar_sync_queue_updated', handleQueueUpdate);
      window.removeEventListener('ar_save_sync_status', handleSaveSync);
      window.removeEventListener('ar_sync_conflict_detected', handleConflictDetected);
      clearInterval(interval);
    };
  }, []);

  useEffect(() => {
    if (!currentUser) return undefined;
    return ErpService.subscribeToLotsAndSalesRealtime(async () => {
      const lotsData = await DataService.getLots();
      setLots(Array.isArray(lotsData) ? lotsData : []);
    });
  }, [currentUser?.email, connectionStatus.online, manualOffline]);

  useEffect(() => {
    const loadShared = async () => {
      const [projData, lotsData, clientsData] = await Promise.all([
        DataService.getProjects(),
        DataService.getLots(),
        DataService.getClients()
      ]);
      const validProjects = Array.isArray(projData) ? projData : [];
      setProjects(validProjects);
      const resolvedScope = resolveEffectiveProjectScope(effectiveUser, currentProject || '__ALL__');
      if (resolvedScope !== currentProject && resolvedScope !== '__NONE__') {
        setCurrentProject(resolvedScope);
      }
      setLots(Array.isArray(lotsData) ? lotsData : []);
      setClients(Array.isArray(clientsData) ? clientsData : []);
    };
    loadShared();
  }, [currentView, currentUser, previewRole]);

  const showToast = (message, type = 'info') => {
    setNotification({ message, type });
    setTimeout(() => setNotification(null), 3800);
  };

  const handleToggleOfflineMode = async () => {
    const nextOffline = !manualOffline;
    ErpService.setManualOfflineMode(nextOffline);
    setManualOffline(nextOffline);
    if (!nextOffline) {
      if (!navigator.onLine) {
        setConnectionStatus({ online: false, mode: 'offline' });
        showToast('Tu dispositivo no tiene red física en este momento. Se sincronizará al detectar señal.', 'info');
        return;
      }
      setSyncingCloud(true);
      try {
        await ErpService.syncPendingOperations();
        const status = await DataService.checkSupabaseHealth();
        setConnectionStatus(status);
        setPendingSyncCount(ErpService.getPendingSyncCount());
        showToast('Modo En Línea activado. Nube sincronizada.', 'success');
      } finally {
        setSyncingCloud(false);
      }
    } else {
      setConnectionStatus({ online: false, mode: 'offline' });
      showToast('Modo Offline activado. Los cambios se respaldarán localmente.', 'info');
    }
  };

  const handleCloudBackupSync = async () => {
    if (manualOffline || !navigator.onLine) {
      showToast('Activa el modo Online y verifica tu internet para sincronizar con la Nube.', 'error');
      return;
    }
    setSyncingCloud(true);
    try {
      await ErpService.syncPendingOperations();
      await ErpService.createCloudBackupSnapshot(effectiveUser);
      const status = await DataService.checkSupabaseHealth();
      setConnectionStatus(status);
      setPendingSyncCount(ErpService.getPendingSyncCount());
      showToast('Respaldo en la Nube verificado y sincronizado correctamente.', 'success');
    } finally {
      setSyncingCloud(false);
    }
  };

  const handleTriggerPwaInstall = async () => {
    if (pwa.canNativeInstall) {
      const res = await pwa.promptInstall();
      if (res?.outcome === 'accepted') {
        showToast('AR CONTROL LOTES instalada como aplicación.', 'success');
        return;
      }
    }
    setShowInstallModal(true);
  };

  const handleIntroFinished = () => {
    setShowIntro(false);
    try { sessionStorage.setItem('ar_intro_seen', 'true'); } catch { /* ignore */ }
  };

  const handleLoginSuccess = async (user, source) => {
    setCurrentUser(user);
    setPreviewRole(null);
    setAdvisorMode(false);
    setCurrentView('dashboard');
    try { localStorage.setItem('ar_control_user', JSON.stringify(user)); } catch { /* ignore */ }
    ErpService.logAuditAction({
      user,
      action: 'INICIO_SESION',
      module: 'Seguridad y Sesión',
      details: `Inicio de sesión de ${user.email} (${user.role}) vía ${source === 'supabase' ? 'Autenticación en la Nube' : 'Respaldo Local'}.`
    });
    try {
      const sweep = await ErpService.runAutomatedCollectionAndExpirationSweep({
        user,
        graceDays: Number(companySettings?.graceDays ?? 5)
      });
      const [insts, resv, rems] = await Promise.all([
        ErpService.getSaleInstallments(),
        ErpService.getReservations(),
        ErpService.getUserReminders(user)
      ]);
      NotificationsService.evaluateOperationalAlerts({
        installments: insts,
        reservations: resv,
        reminders: rems
      });
      setSyncConflicts(ErpService.getSyncConflicts());
      if (sweep?.releasedReservationsCount > 0) {
        showToast(`Aviso: ${sweep.releasedReservationsCount} apartado(s) vencido(s) se liberaron automáticamente a Disponible.`, 'info');
        return;
      }
    } catch { /* ignore sweep background errors */ }

    const isSuper = user?.email === 'soporte@arcontrolinteligente.com' || normalizeRoleCode(user?.role) === ROLES.SUPERADMIN;
    if (isSuper) {
      const cloudState = await DataService.fetchCloudSetupState(companySettings);
      if (cloudState.companySettings && cloudState.companySettings.name !== companySettings.name) {
        setCompanySettings(cloudState.companySettings);
      }
      setCloudSetupConfigured(Boolean(cloudState.isConfigured));
      if (!cloudState.isConfigured) {
        setShowSetupWizard(true);
      }
    }

    const isCloudActive = connectionStatus?.online !== false && !manualOffline;
    showToast(`Bienvenido ${user.name} (${user.role})${!isCloudActive ? ' — Sin Conexión' : ' — Online'}`, 'success');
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
    setPreviewRole(null);
    setCurrentUser(null);
    try { localStorage.removeItem('ar_control_user'); } catch { /* ignore */ }
  };

  const handleNavigate = (viewId, moduleCodeOverride) => {
    const allItems = NAV_GROUPS.flatMap(g => g.items);
    const targetItem = allItems.find(i => i.id === viewId);
    const modCode = moduleCodeOverride || targetItem?.moduleCode;
    const roleCode = normalizeRoleCode(effectiveUser?.role);

    if (targetItem?.adminOnly && roleCode !== ROLES.SUPERADMIN && roleCode !== ROLES.ADMINISTRADOR) {
      showToast('Acceso restringido: solo SUPERADMIN y ADMINISTRADOR pueden consultar el Visor de Auditoría.', 'error');
      return;
    }

    if (modCode && effectiveUser && !canPerformAction(effectiveUser, modCode, 'view')) {
      showToast(`Acceso restringido: el rol (${roleCode}) no tiene permiso para ver este módulo.`, 'error');
      return;
    }

    setCurrentView(viewId);
    setMobileMenuOpen(false);
  };

  const visibleGroups = useMemo(() => {
    const roleCode = normalizeRoleCode(effectiveUser?.role);
    const adminScope = roleCode === ROLES.SUPERADMIN || roleCode === ROLES.ADMINISTRADOR;
    const hiddenInAdvisorMode = new Set(['expenses', 'commissions', 'audit', 'usage', 'users_permissions', 'settings']);
    return NAV_GROUPS.map(group => ({
      ...group,
      items: group.items.filter(item => {
        if (advisorMode && hiddenInAdvisorMode.has(item.id)) return false;
        if (item.adminOnly && !adminScope) return false;
        return canPerformAction(effectiveUser, item.moduleCode, 'view');
      })
    })).filter(group => group.items.length > 0);
  }, [effectiveUser, advisorMode]);

  if (showIntro) {
    return (
      <Intro
        onFinished={handleIntroFinished}
        companySettings={companySettings}
        connectionStatus={connectionStatus}
      />
    );
  }

  if (showPermissions) {
    return (
      <PermissionsStep
        onComplete={() => {
          setShowPermissions(false);
          try { sessionStorage.setItem('ar_permissions_completed', 'true'); } catch { /* ignore */ }
        }}
      />
    );
  }

  if (!currentUser) {
    return (
      <Login
        onLoginSuccess={handleLoginSuccess}
        companySettings={companySettings}
        onSaveCompanySettings={(nextCfg) => {
          setCompanySettings(nextCfg);
          if (nextCfg?.setupCompleted) setCloudSetupConfigured(true);
        }}
        connectionStatus={connectionStatus}
        isInitialSetupPending={!cloudSetupConfigured}
      />
    );
  }

  const realRole = normalizeRoleCode(currentUser.role);
  const userRole = normalizeRoleCode(effectiveUser?.role);
  const canSwitchProjects = canSelectProjects(effectiveUser);
  const canSeeAllProjects = canSwitchProjects;
  const visibleProjects = canSwitchProjects
    ? projects
    : projects.filter(p => p.name === currentProject || p.code === currentProject);
  const scopedLots = filterRecordsByProjectScope(lots, effectiveUser, currentProject);
  const scopedClients = filterRecordsByProjectScope(clients, effectiveUser, currentProject);

  const brandLogoSrc = companySettings.useOfficialLogo
    ? '/app_logo_action.png'
    : (companySettings.logoUrl || '/app_logo_action.png');

  const ambientLogo = companySettings.ambientBackgroundLogo || brandLogoSrc;
  const rawIntensity = Number(companySettings.ambientBackgroundIntensity);
  const ambientOpacity = isDarkMode
    ? Math.max(0.04, Math.min(0.08, Number.isFinite(rawIntensity) ? rawIntensity : 0.055))
    : Math.max(0.04, Math.min(0.07, Number.isFinite(rawIntensity) ? rawIntensity : 0.05));

  return (
    <div style={{
      minHeight: '100dvh',
      backgroundColor: 'var(--bg-pitch)',
      color: 'var(--text-main)',
      display: 'flex',
      flexDirection: 'column',
      minWidth: 0,
      position: 'relative'
    }}>
      {/* Fondo ambiental sutil con el logotipo configurado */}
      {companySettings.ambientBackgroundEnabled !== false && ambientLogo && (
        <div className="ar-ambient-bg no-print" aria-hidden="true">
          <img
            src={ambientLogo}
            alt=""
            style={{
              width: 'min(48vw, 420px)',
              height: 'auto',
              objectFit: 'contain',
              opacity: ambientOpacity,
              filter: isDarkMode ? 'saturate(0.85) brightness(1.1)' : 'saturate(0.75) contrast(0.95)',
              userSelect: 'none'
            }}
          />
        </div>
      )}

      {notification && (
        <div
          role="status"
          className="ar-toast-enter"
          style={{
            position: 'fixed',
            top: '72px',
            right: '16px',
            left: 'auto',
            zIndex: 9999,
            backgroundColor: 'var(--bg-card)',
            border: `1px solid ${notification.type === 'error' ? 'var(--accent-rose)' : notification.type === 'success' ? 'var(--accent-green)' : 'var(--accent-cyan)'}`,
            boxShadow: '0 12px 32px rgba(0, 0, 0, 0.45)',
            borderRadius: '14px',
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
          textAlign: 'center',
          position: 'relative',
          zIndex: 110
        }}>
          ⚠️ Sin conexión a internet — Trabajando con respaldo local seguro. Los cambios se sincronizarán al reconectar.
        </div>
      )}

      {previewRole && (
        <div className="no-print" style={{
          backgroundColor: 'rgba(176, 38, 255, 0.16)',
          borderBottom: '1px solid var(--accent-purple)',
          color: 'var(--text-main)',
          padding: '8px 18px',
          fontSize: '12px',
          fontWeight: 700,
          display: 'flex',
          alignItems: 'center',
          justifyContent: 'center',
          gap: '12px',
          flexWrap: 'wrap',
          position: 'relative',
          zIndex: 110
        }}>
          <span style={{ display: 'inline-flex', alignItems: 'center', gap: '6px' }}>
            <EyeIcon size={15} color="var(--accent-purple)" />
            Previsualizando interfaz como <strong style={{ color: 'var(--accent-purple)' }}>{previewRole}</strong> (solo vista · sesión real: {realRole})
          </span>
          <button
            type="button"
            onClick={() => setPreviewRole(null)}
            className="ar-btn ar-btn-sm ar-btn-purple"
          >
            Salir de previsualización
          </button>
        </div>
      )}

      {advisorMode && (
        <div className="no-print ar-banner-advisor" style={{ position: 'relative', zIndex: 109 }}>
          <span style={{ display: 'inline-flex', alignItems: 'center', gap: '6px' }}>
            <EyeIcon size={15} color="var(--accent-cyan)" />
            <strong>Modo Presentación (Asesor)</strong> — Costos internos, utilidades netas, comisiones y auditoría ocultos para el cliente.
          </span>
          <button
            type="button"
            onClick={() => setAdvisorMode(false)}
            className="ar-btn ar-btn-sm ar-btn-outline-cyan"
          >
            Salir de Modo Asesor
          </button>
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
                  onError={(e) => {
                    e.currentTarget.onerror = null;
                    e.currentTarget.src = '/ar_control_lotes_logo.png';
                  }}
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
              borderRadius: '14px'
            }}
          >
            <BuildingIcon size={15} color="var(--accent-cyan)" />
            <span style={{ fontSize: '11px', fontWeight: 700, color: 'var(--text-muted)' }}>Proyecto:</span>
            {!canSwitchProjects ? (
              <span
                title="Proyecto asignado a tu perfil (solo SUPERADMIN/ADMINISTRADOR pueden cambiar de proyecto)"
                style={{ fontSize: '12px', fontWeight: 800, color: 'var(--accent-cyan)' }}
              >
                {currentProject || 'Sin proyecto asignado'}
              </span>
            ) : projects.length === 0 ? (
              <button
                type="button"
                onClick={() => handleNavigate('projects')}
                style={{ background: 'none', border: 'none', color: 'var(--accent-amber)', fontWeight: 800, fontSize: '12px', cursor: 'pointer', padding: 0 }}
              >
                Sin desarrollos (+ Crear)
              </button>
            ) : (
              <select
                value={currentProject}
                onChange={(e) => {
                  setCurrentProject(e.target.value);
                  showToast(
                    e.target.value === '__ALL__' ? 'Vista consolidada de todos los proyectos.' : `Proyecto activo: ${e.target.value}`,
                    'info'
                  );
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
                {canSeeAllProjects && (
                  <option value="__ALL__" style={{ backgroundColor: 'var(--bg-card)', color: 'var(--text-main)' }}>
                    Todos los proyectos
                  </option>
                )}
                {visibleProjects.map(proj => (
                  <option key={proj.code || proj.name} value={proj.name} style={{ backgroundColor: 'var(--bg-card)', color: 'var(--text-main)' }}>
                    {proj.name}
                  </option>
                ))}
              </select>
            )}
          </div>

          <div style={{ display: 'flex', alignItems: 'center', gap: '6px', flexWrap: 'wrap' }}>
            {canPreviewRoles(currentUser) && (
              <select
                className="ar-desktop-sidebar ar-input"
                title="Previsualizar interfaz como otro rol (solo vista)"
                value={previewRole || ''}
                onChange={(e) => {
                  const val = e.target.value || null;
                  setPreviewRole(val);
                  if (val) showToast(`Previsualización UI activa como ${val}.`, 'info');
                }}
                style={{
                  minHeight: '36px',
                  padding: '4px 10px',
                  fontSize: '11px',
                  fontWeight: 700,
                  color: previewRole ? 'var(--accent-purple)' : 'var(--text-muted)',
                  borderRadius: '12px'
                }}
              >
                <option value="">Vista Real ({realRole})</option>
                {Object.values(ROLES).filter(r => r !== realRole).map(r => (
                  <option key={r} value={r}>Ver como {r}</option>
                ))}
              </select>
            )}

            {!pwa.isStandalone && (
              <button
                type="button"
                onClick={handleTriggerPwaInstall}
                title="Instalar AR CONTROL LOTES como aplicación en este dispositivo"
                className="ar-btn ar-btn-sm ar-btn-outline-purple"
                style={{ minHeight: '36px', gap: '5px', padding: '0 10px' }}
              >
                <DownloadAppIcon size={15} />
                <span>Instalar App</span>
              </button>
            )}

            {!pwa.isStandalone && (
              <button
                type="button"
                onClick={async () => {
                  const res = await toggleFullscreen();
                  if (res?.mode === 'ios-guide' && res.active) {
                    showToast('En Safari iOS, toca Compartir (□↑) → Agregar a pantalla de inicio para pantalla completa real.', 'info');
                  }
                }}
                title={isFullscreen ? 'Salir de pantalla completa' : 'Pantalla completa'}
                className="ar-btn ar-btn-sm ar-btn-secondary"
                style={{ minHeight: '36px', gap: '5px', padding: '0 10px' }}
              >
                <span>{isFullscreen ? '✕ Salir Completa' : '⛶ Pantalla Completa'}</span>
              </button>
            )}

            <div style={{ display: 'inline-flex', alignItems: 'center', gap: '4px' }}>
              <button
                type="button"
                onClick={handleToggleOfflineMode}
                title={manualOffline || !connectionStatus.online ? 'Modo Offline activo — Clic para reconectar' : 'En Línea — Clic para operar en Modo Offline'}
                className="ar-btn ar-btn-sm"
                style={{
                  minHeight: '36px',
                  padding: '0 10px',
                  borderRadius: '999px',
                  fontSize: '11px',
                  fontWeight: 800,
                  backgroundColor: !manualOffline && connectionStatus.online ? 'rgba(0, 255, 127, 0.12)' : 'rgba(249, 115, 22, 0.15)',
                  border: `1px solid ${!manualOffline && connectionStatus.online ? 'rgba(0, 255, 127, 0.4)' : 'var(--accent-orange)'}`,
                  color: !manualOffline && connectionStatus.online ? 'var(--accent-green)' : 'var(--accent-orange)',
                  gap: '6px'
                }}
              >
                <span style={{
                  width: '7px',
                  height: '7px',
                  borderRadius: '50%',
                  backgroundColor: !manualOffline && connectionStatus.online ? 'var(--accent-green)' : 'var(--accent-orange)',
                  boxShadow: !manualOffline && connectionStatus.online ? '0 0 8px var(--accent-green)' : 'none'
                }} />
                <span>{!manualOffline && connectionStatus.online ? 'Online' : 'Sin Conexión'}</span>
              </button>

              <button
                type="button"
                onClick={handleCloudBackupSync}
                disabled={syncingCloud}
                title={saveSyncStatus?.label ? `${saveSyncStatus.label}${saveSyncStatus.detail ? ` — ${saveSyncStatus.detail}` : ''}` : 'Respaldo y sincronización con la Nube'}
                className="ar-btn ar-btn-sm ar-btn-secondary"
                style={{
                  minHeight: '36px',
                  padding: '0 10px',
                  borderRadius: '999px',
                  fontSize: '11px',
                  fontWeight: 800,
                  borderColor: pendingSyncCount > 0 || saveSyncStatus?.status === 'pending' ? 'var(--accent-amber)' : 'rgba(0, 255, 127, 0.45)',
                  color: pendingSyncCount > 0 || saveSyncStatus?.status === 'pending' ? 'var(--accent-amber)' : 'var(--accent-green)',
                  gap: '5px'
                }}
              >
                {pendingSyncCount === 0 && !syncingCloud && saveSyncStatus?.status !== 'pending' ? (
                  <CloudCheckIcon size={16} color="var(--accent-green)" />
                ) : (
                  <CloudIcon size={16} color="var(--accent-amber)" />
                )}
                <span className="ar-desktop-sidebar">
                  {syncingCloud
                    ? 'Sincronizando...'
                    : pendingSyncCount > 0
                      ? `Pendiente de nube (${pendingSyncCount})`
                      : (saveSyncStatus?.label || 'Guardado y sincronizado')}
                </span>
              </button>
            </div>

            <button
              type="button"
              onClick={() => {
                const next = !advisorMode;
                setAdvisorMode(next);
                if (next && ['expenses', 'commissions', 'audit', 'usage', 'users_permissions', 'settings'].includes(currentView)) {
                  setCurrentView('map');
                }
                showToast(next ? 'Modo Presentación (Asesor) activado: cifras sensibles ocultas.' : 'Modo Asesor desactivado.', 'info');
              }}
              title="Ocultar costos, comisiones y bitácora para presentar frente al cliente"
              className={`ar-btn ar-btn-sm ${advisorMode ? 'ar-btn-primary' : 'ar-btn-secondary'}`}
              style={{ minHeight: '38px', gap: '5px' }}
            >
              <EyeIcon size={15} />
              <span className="ar-desktop-sidebar">{advisorMode ? 'Presentación ON' : 'Modo Asesor'}</span>
            </button>

            {syncConflicts.filter(c => c.status !== 'RESUELTO').length > 0 && (userRole === ROLES.SUPERADMIN || userRole === ROLES.ADMINISTRADOR) && (
              <button
                type="button"
                onClick={() => setShowConflictModal(true)}
                title="Resolver conflictos de sincronización offline/nube"
                className="ar-btn ar-btn-sm ar-btn-amber"
                style={{ minHeight: '38px', gap: '5px' }}
              >
                <AlertCircleIcon size={15} color="#030712" />
                <span>Conflictos ({syncConflicts.filter(c => c.status !== 'RESUELTO').length})</span>
              </button>
            )}

            <NotificationCenterPopover
              onNavigate={handleNavigate}
              onToast={showToast}
            />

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

            <button
              type="button"
              onClick={() => setShowProfileModal(true)}
              title="Mi Perfil, Foto y Firma Autógrafa Registrada"
              style={{
                display: 'flex',
                alignItems: 'center',
                gap: '8px',
                padding: '4px 10px',
                backgroundColor: 'var(--bg-input)',
                border: '1px solid var(--border-subtle)',
                borderRadius: '14px',
                cursor: 'pointer'
              }}
            >
              <div style={{
                width: '30px',
                height: '30px',
                borderRadius: '50%',
                overflow: 'hidden',
                backgroundColor: userRole === 'SUPERADMIN' || userRole === 'ADMINISTRADOR' ? 'var(--accent-purple)' : 'var(--accent-cyan)',
                color: userRole === 'SUPERADMIN' || userRole === 'ADMINISTRADOR' ? '#FFF' : '#030712',
                fontWeight: 800,
                fontSize: '11px',
                display: 'flex',
                alignItems: 'center',
                justifyContent: 'center'
              }}>
                {currentUser.avatarUrl ? (
                  <img src={currentUser.avatarUrl} alt={currentUser.name} style={{ width: '100%', height: '100%', objectFit: 'cover' }} />
                ) : (
                  currentUser.avatar || 'AR'
                )}
              </div>
              <div className="ar-desktop-sidebar" style={{ flexDirection: 'column', alignItems: 'flex-start' }}>
                <span style={{ fontSize: '12px', fontWeight: 700, color: 'var(--text-main)', lineHeight: 1.2 }}>
                  {currentUser.name}
                </span>
                <span style={{ fontSize: '10px', fontWeight: 800, color: 'var(--accent-cyan)', letterSpacing: '0.4px' }}>
                  {userRole} {currentUser.signatureDataUrl ? '· Firma ✓' : ''}
                </span>
              </div>
            </button>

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

      <div style={{ display: 'flex', flex: 1, minWidth: 0, position: 'relative', zIndex: 1 }}>
        <aside
          className="ar-desktop-sidebar no-print"
          style={{
            width: sidebarCollapsed ? '74px' : '256px',
            flexShrink: 0,
            backgroundColor: 'var(--sidebar-bg)',
            borderRight: '1px solid var(--border-subtle)',
            flexDirection: 'column',
            padding: '16px 10px 76px 10px',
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
                        borderRadius: '14px',
                        border: active ? `1px solid ${item.accent}` : '1px solid transparent',
                        backgroundColor: active ? 'rgba(0, 245, 255, 0.09)' : 'transparent',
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
                padding: '18px 14px 80px 14px',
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

              <div style={{ display: 'flex', flexDirection: 'column', gap: '6px', padding: '10px', borderRadius: '14px', backgroundColor: 'var(--bg-input)', border: '1px solid var(--border-subtle)' }}>
                <span style={{ fontSize: '10px', fontWeight: 800, textTransform: 'uppercase', color: 'var(--text-muted)' }}>Proyecto Activo</span>
                {!canSwitchProjects ? (
                  <div style={{ fontWeight: 800, fontSize: '13px', color: 'var(--accent-cyan)' }}>
                    {currentProject || 'Sin proyecto asignado'}
                  </div>
                ) : projects.length === 0 ? (
                  <button
                    type="button"
                    onClick={() => handleNavigate('projects')}
                    className="ar-btn ar-btn-sm ar-btn-outline-amber"
                  >
                    + Crear primer desarrollo
                  </button>
                ) : (
                  <select
                    className="ar-input"
                    value={currentProject}
                    onChange={(e) => {
                      setCurrentProject(e.target.value);
                      showToast(e.target.value === '__ALL__' ? 'Todos los proyectos.' : `Proyecto activo: ${e.target.value}`, 'info');
                    }}
                    style={{ width: '100%', padding: '6px 10px', minHeight: '36px', fontWeight: 700, color: 'var(--accent-cyan)' }}
                  >
                    {canSeeAllProjects && <option value="__ALL__">Todos los proyectos</option>}
                    {visibleProjects.map(proj => (
                      <option key={proj.code || proj.name} value={proj.name}>
                        {proj.name}
                      </option>
                    ))}
                  </select>
                )}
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
                            borderRadius: '14px',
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

        {/* Active View Content + Always-Visible Pill Footer */}
        <div style={{ flex: 1, minWidth: 0, display: 'flex', flexDirection: 'column' }}>
          <main className="ar-app-main" style={{ flex: 1, minWidth: 0, overflowX: 'hidden' }}>
            <div key={currentView} className="ar-module-stage">
            {currentView === 'dashboard' && (
              <Dashboard
                user={effectiveUser}
                onNavigate={handleNavigate}
                currentProject={currentProject}
                projectsList={visibleProjects}
                onProjectChange={canSwitchProjects ? setCurrentProject : undefined}
                companySettings={companySettings}
                advisorMode={advisorMode}
              />
            )}

            {['map', 'mapa', 'lots', 'reserve'].includes(currentView) && (
              <LotMap
                user={effectiveUser}
                onNavigate={handleNavigate}
                currentProject={currentProject}
                viewMode={currentView === 'lots' ? 'table' : (companySettings.defaultLotsView || 'map')}
                advisorMode={advisorMode}
                onToast={showToast}
              />
            )}

            {['crm', 'clients'].includes(currentView) && (
              <CRM
                user={effectiveUser}
                viewId={currentView}
                currentProject={currentProject}
                lots={scopedLots}
                projects={visibleProjects}
                companySettings={companySettings}
                onOpenReceipt={(receiptPayload) => {
                  setActiveReceiptData(receiptPayload || null);
                  setShowReceiptModal(true);
                }}
                onNavigate={handleNavigate}
                onToast={showToast}
              />
            )}

            {currentView === 'marketing' && (
              <Marketing
                currentProject={currentProject}
                projects={visibleProjects.map(p => p.name)}
                onProjectChange={canSwitchProjects ? setCurrentProject : undefined}
              />
            )}

            {currentView === 'audit' && (
              <AuditLog user={effectiveUser} companySettings={companySettings} onToast={showToast} />
            )}

            {currentView === 'usage' && (
              <UsageAnalytics user={effectiveUser} onNavigate={handleNavigate} onToast={showToast} companySettings={companySettings} />
            )}

            {currentView === 'chat' && (
              <TeamChat user={effectiveUser} currentProject={currentProject} onToast={showToast} />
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
                onUserUpdated={(updUser) => {
                  setCurrentUser(updUser);
                  try { localStorage.setItem('ar_control_user', JSON.stringify(updUser)); } catch { /* ignore */ }
                }}
                initialTab={currentView === 'users_permissions' ? 'permissions' : 'company'}
                onOpenDeveloperReport={() => setShowDevReportModal(true)}
                onToast={showToast}
              />
            )}

            {!['dashboard', 'map', 'mapa', 'lots', 'reserve', 'crm', 'clients', 'marketing', 'audit', 'usage', 'chat', 'settings', 'users_permissions'].includes(currentView) && (
              <OperationalModuleView
                viewId={currentView}
                user={effectiveUser}
                lots={scopedLots}
                clients={scopedClients}
                projects={visibleProjects}
                currentProject={currentProject}
                companySettings={companySettings}
                advisorMode={advisorMode}
                onNavigate={handleNavigate}
                onProjectChange={canSwitchProjects ? setCurrentProject : undefined}
                onProjectsUpdated={(nextList) => setProjects(nextList || [])}
                onOpenReceipt={(receiptPayload) => {
                  setActiveReceiptData(receiptPayload || null);
                  setShowReceiptModal(true);
                }}
                onToast={showToast}
              />
            )}
            </div>
          </main>

          {!isDesktopViewport && (
            <FloatingMenu
              currentView={currentView}
              onNavigate={handleNavigate}
              currentUser={effectiveUser}
              projects={visibleProjects}
              currentProject={currentProject}
              onProjectChange={canSwitchProjects ? setCurrentProject : undefined}
              onOpenDeveloperReport={() => setShowDevReportModal(true)}
              advisorMode={advisorMode}
            />
          )}

          <Footer
            companySettings={companySettings}
            connectionStatus={connectionStatus}
            userRole={userRole}
            userName={effectiveUser?.name}
            onOpenDeveloperReport={() => setShowDevReportModal(true)}
          />
        </div>
      </div>

      <GlobalSearchModal
        isOpen={isSearchOpen}
        onClose={() => setIsSearchOpen(false)}
        lots={scopedLots}
        clients={scopedClients}
        projects={visibleProjects}
        user={effectiveUser}
        onNavigate={(view) => {
          handleNavigate(view);
          setIsSearchOpen(false);
        }}
      />

      <ReceiptModal
        isOpen={showReceiptModal}
        paymentData={activeReceiptData}
        companySettings={companySettings}
        user={effectiveUser}
        onToast={showToast}
        onClose={() => setShowReceiptModal(false)}
      />

      <DeveloperReportModal
        isOpen={showDevReportModal}
        onClose={() => setShowDevReportModal(false)}
        user={currentUser}
        connectionStatus={connectionStatus}
        companySettings={companySettings}
        onToast={showToast}
      />

      <PwaInstallModal
        isOpen={showInstallModal}
        onClose={() => setShowInstallModal(false)}
        osInfo={pwa.osInfo}
        canNativeInstall={pwa.canNativeInstall}
        onTriggerNative={pwa.promptInstall}
        pwa={pwa}
      />

      <SyncConflictModal
        isOpen={showConflictModal}
        onClose={() => setShowConflictModal(false)}
        conflicts={syncConflicts}
        user={effectiveUser}
        onResolved={(nextList) => setSyncConflicts(nextList)}
        onToast={showToast}
      />

      {showSetupWizard && (
        <InitialSetupModal
          isOpen={showSetupWizard}
          superUser={currentUser}
          companySettings={companySettings}
          onComplete={({ companySettings: updatedCompany, adminUser }) => {
            setCompanySettings(updatedCompany);
            setCloudSetupConfigured(true);
            setShowSetupWizard(false);
            showToast(`✅ Configuración Inicial completada: Inmobiliaria "${updatedCompany.name}" y Administrador "${adminUser?.name || 'Principal'}" registrados.`, 'success');
          }}
        />
      )}

      <ProfileSignatureModal
        isOpen={showProfileModal}
        onClose={() => setShowProfileModal(false)}
        user={currentUser}
        onUserUpdated={(updUser) => {
          setCurrentUser(updUser);
          try { localStorage.setItem('ar_control_user', JSON.stringify(updUser)); } catch { /* ignore */ }
        }}
        onToast={showToast}
      />
    </div>
  );
}
