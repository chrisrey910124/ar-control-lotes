import React, { useState, useEffect, useRef } from 'react';
import { MenuIcon, XIcon, BuildingIcon, MapIcon, UsersIcon, DollarIcon, BarChartIcon, ReceiptIcon, HardHatIcon, FileTextIcon, SparklesIcon, ShieldLockIcon, SettingsIcon, MessageCircleIcon } from './Icons';

const POS_STORAGE_KEY = 'ar_floating_menu_pos_v2';
const STATE_STORAGE_KEY = 'ar_floating_menu_state_v2';

export function FloatingMenu({ currentView, onNavigate, currentUser, projects = [], currentProject, onProjectChange }) {
  const [position, setPosition] = useState(() => {
    try {
      const saved = localStorage.getItem(POS_STORAGE_KEY);
      return saved ? JSON.parse(saved) : { x: 24, y: 88 };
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
      return saved ? parseFloat(saved) : 0.92;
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

  const handlePointerDown = (e) => {
    if (e.target.closest('button') || e.target.closest('input') || e.target.closest('select')) return;
    setIsDragging(true);
    dragRef.current = {
      startX: e.clientX,
      startY: e.clientY,
      initialX: position.x,
      initialY: position.y
    };
    e.target.setPointerCapture?.(e.pointerId);
  };

  const handlePointerMove = (e) => {
    if (!isDragging) return;
    const dx = e.clientX - dragRef.current.startX;
    const dy = e.clientY - dragRef.current.startY;
    const maxX = (typeof window !== 'undefined' ? window.innerWidth : 1200) - 80;
    const maxY = (typeof window !== 'undefined' ? window.innerHeight : 800) - 80;
    setPosition({
      x: Math.max(12, Math.min(maxX, dragRef.current.initialX + dx)),
      y: Math.max(12, Math.min(maxY, dragRef.current.initialY + dy))
    });
  };

  const handlePointerUp = (e) => {
    setIsDragging(false);
    e.target.releasePointerCapture?.(e.pointerId);
  };

  const menuItems = [
    { id: 'dashboard', label: 'Dashboard', icon: BarChartIcon },
    { id: 'projects', label: 'Desarrollos', icon: BuildingIcon },
    { id: 'map', label: 'Lotificación', icon: MapIcon },
    { id: 'lots', label: 'Inventario', icon: LayersIcon },
    { id: 'crm', label: 'CRM Embudo', icon: UsersIcon },
    { id: 'clients', label: 'Clientes', icon: UsersIcon },
    { id: 'quotations', label: 'Cotizaciones', icon: FileTextIcon },
    { id: 'reservations', label: 'Apartados', icon: ShieldLockIcon },
    { id: 'sales', label: 'Ventas', icon: DollarIcon },
    { id: 'cash_register', label: 'Caja y Recibos', icon: ReceiptIcon },
    { id: 'finance', label: 'Cobranza', icon: DollarIcon },
    { id: 'expenses', label: 'Gastos y Proveedores', icon: FileTextIcon },
    { id: 'urbanization', label: 'Urbanización', icon: HardHatIcon },
    { id: 'reports', label: 'Reportes y IA', icon: SparklesIcon },
    { id: 'usage', label: 'Uso y Funciones', icon: BarChartIcon },
    { id: 'settings', label: 'Configuración', icon: SettingsIcon }
  ];

  if (isMinimized) {
    return (
      <button
        type="button"
        onClick={() => setIsMinimized(false)}
        className="no-print"
        title="Restaurar Menú Flotante"
        style={{
          position: 'fixed',
          left: `${position.x}px`,
          top: `${position.y}px`,
          zIndex: 2000,
          width: '42px',
          height: '42px',
          borderRadius: '50%',
          backgroundColor: '#0F172A',
          border: '1px solid var(--accent-cyan)',
          color: 'var(--accent-cyan)',
          display: 'flex',
          alignItems: 'center',
          justifyContent: 'center',
          boxShadow: '0 4px 16px rgba(0,245,255,0.25)',
          cursor: 'pointer',
          opacity
        }}
      >
        <MenuIcon size={20} />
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
        width: isOpen ? '310px' : '210px',
        backgroundColor: 'rgba(15, 23, 42, 0.96)',
        backdropFilter: 'blur(12px)',
        border: '1px solid var(--border-subtle)',
        borderRadius: '16px',
        boxShadow: '0 8px 32px rgba(3, 7, 18, 0.55)',
        padding: '12px',
        color: '#F8FAFC',
        opacity,
        userSelect: 'none',
        transition: 'width 0.2s ease, opacity 0.2s ease'
      }}
    >
      {/* Header bar */}
      <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', paddingBottom: '8px', borderBottom: '1px solid rgba(255,255,255,0.1)', cursor: 'grab' }}>
        <div style={{ display: 'flex', alignItems: 'center', gap: '8px' }}>
          <button
            type="button"
            onClick={() => setIsOpen(!isOpen)}
            className="ar-btn ar-btn-sm"
            style={{ backgroundColor: 'var(--accent-cyan)', color: '#030712', fontWeight: 800, padding: '4px 10px', borderRadius: '8px' }}
          >
            <MenuIcon size={16} /> {isOpen ? 'Cerrar' : 'Menú Ágil'}
          </button>
        </div>
        <div style={{ display: 'flex', alignItems: 'center', gap: '6px' }}>
          <select
            value={opacity}
            onChange={e => setOpacity(parseFloat(e.target.value))}
            title="Opacidad del menú"
            style={{ background: '#030712', color: '#00F5FF', border: '1px solid rgba(255,255,255,0.2)', borderRadius: '6px', fontSize: '10px', padding: '2px 4px', fontWeight: 700 }}
          >
            <option value={0.5}>50%</option>
            <option value={0.75}>75%</option>
            <option value={0.92}>92%</option>
            <option value={1.0}>100%</option>
          </select>
          <button
            type="button"
            onClick={() => setIsMinimized(true)}
            className="ar-btn ar-btn-sm ar-btn-secondary"
            style={{ padding: '2px 6px', fontSize: '10px' }}
            title="Minimizar"
          >
            —
          </button>
        </div>
      </div>

      {/* Expanded Menu Drawer */}
      {isOpen && (
        <div style={{ display: 'flex', flexDirection: 'column', gap: '6px', maxHeight: '380px', overflowY: 'auto', marginTop: '10px', paddingRight: '2px' }}>
          <div style={{ fontSize: '10px', fontWeight: 800, textTransform: 'uppercase', color: 'var(--accent-cyan)', letterSpacing: '0.5px' }}>
            Navegación Rápida • {currentUser?.name || 'Usuario'}
          </div>
          {menuItems.map(item => {
            const Icon = item.icon;
            const active = currentView === item.id;
            return (
              <button
                key={item.id}
                type="button"
                onClick={() => {
                  onNavigate(item.id);
                  setIsOpen(false);
                }}
                style={{
                  display: 'flex',
                  alignItems: 'center',
                  gap: '10px',
                  width: '100%',
                  padding: '8px 10px',
                  borderRadius: '8px',
                  border: active ? '1px solid var(--accent-cyan)' : '1px solid transparent',
                  backgroundColor: active ? 'rgba(0, 245, 255, 0.12)' : 'rgba(255, 255, 255, 0.03)',
                  color: active ? 'var(--accent-cyan)' : '#E2E8F0',
                  fontSize: '12px',
                  fontWeight: active ? 700 : 500,
                  cursor: 'pointer',
                  textAlign: 'left'
                }}
              >
                <Icon size={16} color={active ? 'var(--accent-cyan)' : '#94A3B8'} />
                <span>{item.label}</span>
              </button>
            );
          })}
        </div>
      )}
    </div>
  );
}
