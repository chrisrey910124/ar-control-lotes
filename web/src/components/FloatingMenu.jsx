import React, { useState, useEffect, useRef, useMemo } from 'react';
import {
  MenuIcon, BuildingIcon, MapIcon, UsersIcon, DollarIcon, BarChartIcon,
  ReceiptIcon, HardHatIcon, FileTextIcon, SparklesIcon, ShieldLockIcon,
  SettingsIcon, LayersIcon, CompassIcon
} from './Icons';
import { canPerformAction, canSelectProjects, MODULES, normalizeRoleCode, ROLES } from '../lib/permissions';

const POS_STORAGE_KEY = 'ar_floating_menu_pos_v2';
const STATE_STORAGE_KEY = 'ar_floating_menu_state_v2';

function clampPosition(pos, width = 220) {
  if (typeof window === 'undefined') return pos;
  const maxX = Math.max(12, window.innerWidth - Math.min(width, window.innerWidth - 24));
  const maxY = Math.max(12, window.innerHeight - 136);
  return {
    x: Math.max(12, Math.min(maxX, Number(pos?.x) || 24)),
    y: Math.max(12, Math.min(maxY, Number(pos?.y) || 88))
  };
}

export function FloatingMenu({
  currentView,
  onNavigate,
  currentUser,
  projects = [],
  currentProject,
  onProjectChange,
  onOpenDeveloperReport,
  advisorMode = false
}) {
  const [position, setPosition] = useState(() => {
    try {
      const saved = localStorage.getItem(POS_STORAGE_KEY);
      return clampPosition(saved ? JSON.parse(saved) : { x: 24, y: 88 });
    } catch {
      return { x: 24, y: 88 };
    }
  });

  const [isOpen, setIsOpen] = useState(() => {
    try {
      return localStorage.getItem(`${STATE_STORAGE_KEY}_open`) === 'true';
    } catch {
      return false;
    }
  });

  const [isMinimized, setIsMinimized] = useState(() => {
    try {
      return localStorage.getItem(`${STATE_STORAGE_KEY}_min`) === 'true';
    } catch {
      return false;
    }
  });

  const [opacity, setOpacity] = useState(() => {
    try {
      const saved = localStorage.getItem(`${STATE_STORAGE_KEY}_opacity`);
      const parsed = saved ? parseFloat(saved) : 0.92;
      return Number.isFinite(parsed) ? Math.max(0.5, Math.min(1, parsed)) : 0.92;
    } catch {
      return 0.92;
    }
  });

  const [isDragging, setIsDragging] = useState(false);
  const dragRef = useRef({ startX: 0, startY: 0, initialX: 24, initialY: 88 });

  useEffect(() => {
    try {
      localStorage.setItem(POS_STORAGE_KEY, JSON.stringify(position));
    } catch { /* ignore */ }
  }, [position]);

  useEffect(() => {
    try {
      localStorage.setItem(`${STATE_STORAGE_KEY}_open`, String(isOpen));
      localStorage.setItem(`${STATE_STORAGE_KEY}_min`, String(isMinimized));
      localStorage.setItem(`${STATE_STORAGE_KEY}_opacity`, String(opacity));
    } catch { /* ignore */ }
  }, [isOpen, isMinimized, opacity]);

  useEffect(() => {
    const handleViewportChange = () => {
      setPosition(prev => clampPosition(prev, isOpen ? 310 : 215));
    };
    window.addEventListener('resize', handleViewportChange);
    window.addEventListener('orientationchange', handleViewportChange);
    handleViewportChange();
    return () => {
      window.removeEventListener('resize', handleViewportChange);
      window.removeEventListener('orientationchange', handleViewportChange);
    };
  }, [isOpen]);

  const handlePointerDown = (e) => {
    if (e.target.closest('button') || e.target.closest('input') || e.target.closest('select')) return;
    setIsDragging(true);
    dragRef.current = {
      startX: e.clientX,
      startY: e.clientY,
      initialX: position.x,
      initialY: position.y
    };
    e.currentTarget.setPointerCapture?.(e.pointerId);
  };

  const handlePointerMove = (e) => {
    if (!isDragging) return;
    const dx = e.clientX - dragRef.current.startX;
    const dy = e.clientY - dragRef.current.startY;
    setPosition(clampPosition({
      x: dragRef.current.initialX + dx,
      y: dragRef.current.initialY + dy
    }, isOpen ? 310 : 215));
  };

  const handlePointerUp = (e) => {
    if (!isDragging) return;
    setIsDragging(false);
    e.currentTarget.releasePointerCapture?.(e.pointerId);
  };

  const roleCode = normalizeRoleCode(currentUser?.role);
  const isAdminOrSuper = roleCode === ROLES.SUPERADMIN || roleCode === ROLES.ADMINISTRADOR;
  const allowProjectSwitch = canSelectProjects(currentUser);

  const menuItems = useMemo(() => {
    const all = [
      { id: 'dashboard', label: 'Dashboard', moduleCode: MODULES.DASHBOARD, icon: BarChartIcon },
      { id: 'projects', label: 'Desarrollos', moduleCode: MODULES.COMPANY_PROJECTS, icon: BuildingIcon },
      { id: 'blueprints', label: 'Planos CAD / PDF', moduleCode: MODULES.BLUEPRINTS, adminOnly: true, icon: CompassIcon },
      { id: 'map', label: 'Lotificación 2D/3D', moduleCode: MODULES.STAGES_BLOCKS_MAP, icon: MapIcon },
      { id: 'lots', label: 'Inventario', moduleCode: MODULES.LOTS_INVENTORY, icon: LayersIcon },
      { id: 'crm', label: 'CRM Embudo', moduleCode: MODULES.CRM_PROSPECTS, icon: UsersIcon },
      { id: 'clients', label: 'Clientes', moduleCode: MODULES.CLIENTS, icon: UsersIcon },
      { id: 'quotations', label: 'Cotizaciones', moduleCode: MODULES.QUOTATIONS, icon: FileTextIcon },
      { id: 'reservations', label: 'Apartados', moduleCode: MODULES.RESERVATIONS, icon: ShieldLockIcon },
      { id: 'sales', label: 'Ventas', moduleCode: MODULES.SALES, icon: DollarIcon },
      { id: 'cash_register', label: 'Caja y Recibos', moduleCode: MODULES.CASH_REGISTER, icon: ReceiptIcon },
      { id: 'finance', label: 'Cobranza', moduleCode: MODULES.ACCOUNTS_RECEIVABLE, icon: DollarIcon },
      { id: 'expenses', label: 'Gastos y Proveedores', moduleCode: MODULES.EXPENSES_VENDORS, icon: FileTextIcon },
      { id: 'urbanization', label: 'Urbanización', moduleCode: MODULES.URBANIZATION, icon: HardHatIcon },
      { id: 'documents', label: 'Contratos y Docs', moduleCode: MODULES.DOCUMENTS, icon: FileTextIcon },
      { id: 'chat', label: 'Espacio y Chat', moduleCode: MODULES.AGENDA_ALERTS, icon: SparklesIcon },
      { id: 'ai', label: 'Asistente IA', moduleCode: MODULES.AI_ASSISTANT, icon: SparklesIcon },
      { id: 'usage', label: 'Uso de Funciones', moduleCode: MODULES.USAGE_ANALYTICS || MODULES.DASHBOARD, icon: BarChartIcon },
      { id: 'audit', label: 'Log / Auditoría', moduleCode: MODULES.USERS_ROLES_SECURITY, adminOnly: true, icon: ShieldLockIcon },
      { id: 'settings', label: 'Configuración', moduleCode: MODULES.SYSTEM_SETTINGS, icon: SettingsIcon }
    ];
    const sensitiveAdvisorHidden = new Set(['expenses', 'commissions', 'audit', 'usage', 'users_permissions', 'settings']);
    return all.filter(item => {
      if (advisorMode && sensitiveAdvisorHidden.has(item.id)) return false;
      if (item.adminOnly && !isAdminOrSuper) return false;
      if (!currentUser) return false;
      return canPerformAction(currentUser, item.moduleCode, 'view');
    });
  }, [currentUser, isAdminOrSuper, advisorMode]);

  const panelBackground = `color-mix(in srgb, var(--bg-card) ${Math.round(opacity * 100)}%, transparent)`;

  if (isMinimized) {
    return (
      <button
        type="button"
        onClick={() => setIsMinimized(false)}
        className="no-print ar-btn"
        title="Restaurar Menú Flotante"
        aria-label="Restaurar Menú Flotante"
        style={{
          position: 'fixed',
          left: `${position.x}px`,
          top: `${position.y}px`,
          zIndex: 2000,
          width: '46px',
          height: '46px',
          minHeight: '46px',
          padding: 0,
          borderRadius: '50%',
          backgroundColor: panelBackground,
          backdropFilter: 'blur(10px)',
          border: '1.5px solid var(--accent-cyan)',
          color: 'var(--accent-cyan)',
          display: 'flex',
          alignItems: 'center',
          justifyContent: 'center',
          boxShadow: '0 6px 20px rgba(0,245,255,0.28)'
        }}
      >
        <MenuIcon size={20} color="var(--accent-cyan)" />
      </button>
    );
  }

  return (
    <div
      className="no-print"
      onPointerDown={handlePointerDown}
      onPointerMove={handlePointerMove}
      onPointerUp={handlePointerUp}
      style={{
        position: 'fixed',
        left: `${position.x}px`,
        top: `${position.y}px`,
        zIndex: 2000,
        width: isOpen ? 'min(310px, calc(100vw - 24px))' : '220px',
        backgroundColor: panelBackground,
        backdropFilter: 'blur(14px)',
        WebkitBackdropFilter: 'blur(14px)',
        border: '1px solid var(--border-subtle)',
        borderRadius: '20px',
        boxShadow: '0 12px 34px rgba(3, 7, 18, 0.35)',
        padding: '10px',
        color: 'var(--text-main)',
        userSelect: 'none',
        touchAction: 'none',
        transition: isDragging ? 'none' : 'width 0.2s ease, background-color 0.2s ease'
      }}
    >
      {/* Header bar */}
      <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: '6px', paddingBottom: isOpen ? '8px' : '0', borderBottom: isOpen ? '1px solid var(--border-subtle)' : 'none', cursor: isDragging ? 'grabbing' : 'grab' }}>
        <button
          type="button"
          onClick={() => setIsOpen(!isOpen)}
          className="ar-btn ar-btn-sm ar-btn-primary"
          style={{ padding: '4px 10px', minHeight: '34px', borderRadius: '12px' }}
        >
          <MenuIcon size={15} color="#030712" /> {isOpen ? 'Cerrar' : 'Menú Ágil'}
        </button>

        <div style={{ display: 'flex', alignItems: 'center', gap: '4px' }}>
          <select
            aria-label="Opacidad del menú flotante"
            value={opacity}
            onChange={e => setOpacity(parseFloat(e.target.value))}
            title="Opacidad del menú"
            style={{
              backgroundColor: 'var(--bg-input)',
              color: 'var(--accent-cyan)',
              border: '1px solid var(--border-subtle)',
              borderRadius: '8px',
              fontSize: '10.5px',
              padding: '3px 5px',
              fontWeight: 700,
              minHeight: '30px'
            }}
          >
            <option value={0.5}>50%</option>
            <option value={0.75}>75%</option>
            <option value={0.92}>92%</option>
            <option value={1}>100%</option>
          </select>
          <button
            type="button"
            onClick={() => setIsMinimized(true)}
            className="ar-btn ar-btn-sm ar-btn-secondary"
            style={{ minHeight: '30px', width: '30px', padding: 0, borderRadius: '8px', fontSize: '12px' }}
            title="Minimizar menú flotante"
            aria-label="Minimizar menú flotante"
          >
            —
          </button>
        </div>
      </div>

      {/* Expanded Menu Drawer */}
      {isOpen && (
        <div style={{ display: 'flex', flexDirection: 'column', gap: '6px', maxHeight: 'min(380px, 60dvh)', overflowY: 'auto', marginTop: '10px', paddingRight: '2px' }}>
          <div style={{ fontSize: '10px', fontWeight: 800, textTransform: 'uppercase', color: 'var(--accent-cyan)', letterSpacing: '0.5px', padding: '0 4px' }}>
            {currentUser?.name || 'Usuario'} • {roleCode}
          </div>

          {projects.length > 0 && onProjectChange && allowProjectSwitch ? (
            <select
              aria-label="Cambio rápido de proyecto"
              value={currentProject || ''}
              onChange={(e) => onProjectChange(e.target.value)}
              className="ar-input"
              style={{ fontSize: '11px', padding: '6px 8px', minHeight: '34px', fontWeight: 700 }}
            >
              <option value="__ALL__">Todos los proyectos</option>
              {projects.map(p => (
                <option key={p.code || p.name} value={p.name}>{p.name}</option>
              ))}
            </select>
          ) : (
            <div style={{ fontSize: '11px', fontWeight: 700, color: 'var(--accent-cyan)', padding: '6px 8px', borderRadius: '10px', backgroundColor: 'var(--bg-input)' }}>
              Proyecto: {currentProject && currentProject !== '__ALL__' ? currentProject : (currentUser?.assignedProject || 'Asignado')}
            </div>
          )}

          {menuItems.map(item => {
            const Icon = item.icon;
            const active = currentView === item.id;
            return (
              <button
                key={item.id}
                type="button"
                onClick={() => {
                  onNavigate(item.id, item.moduleCode);
                  setIsOpen(false);
                }}
                className="ar-nav-btn"
                style={{
                  display: 'flex',
                  alignItems: 'center',
                  gap: '10px',
                  width: '100%',
                  minHeight: '38px',
                  padding: '8px 10px',
                  borderRadius: '12px',
                  border: active ? '1px solid var(--accent-cyan)' : '1px solid transparent',
                  backgroundColor: active ? 'rgba(0, 245, 255, 0.14)' : 'var(--bg-input)',
                  color: active ? 'var(--accent-cyan)' : 'var(--text-main)',
                  fontSize: '12px',
                  fontWeight: active ? 800 : 600,
                  cursor: 'pointer',
                  textAlign: 'left'
                }}
              >
                <Icon size={16} color={active ? 'var(--accent-cyan)' : 'var(--text-muted)'} />
                <span>{item.label}</span>
              </button>
            );
          })}

          {isAdminOrSuper && onOpenDeveloperReport && (
            <button
              type="button"
              onClick={() => {
                onOpenDeveloperReport();
                setIsOpen(false);
              }}
              className="ar-btn ar-btn-sm ar-btn-outline-purple"
              style={{ width: '100%', justifyContent: 'flex-start', marginTop: '4px' }}
            >
              <SparklesIcon size={15} /> Reporte Desarrollador
            </button>
          )}
        </div>
      )}
    </div>
  );
}
