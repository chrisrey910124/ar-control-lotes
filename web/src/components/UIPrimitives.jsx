import React, { useState, useEffect, useRef } from 'react';
import { MapIcon, MoreVerticalIcon } from './Icons';

export const LOT_STATUS_META = {
  disponible: { label: 'Disponible', color: '#00FF7F', bg: 'rgba(0, 255, 127, 0.14)', border: 'rgba(0, 255, 127, 0.4)' },
  apartado: { label: 'Apartado', color: '#FFB800', bg: 'rgba(255, 184, 0, 0.14)', border: 'rgba(255, 184, 0, 0.45)' },
  reservado: { label: 'Reservado', color: '#3B82F6', bg: 'rgba(59, 130, 246, 0.14)', border: 'rgba(59, 130, 246, 0.45)' },
  vendido: { label: 'Vendido', color: '#FF3366', bg: 'rgba(255, 51, 102, 0.14)', border: 'rgba(255, 51, 102, 0.45)' },
  bloqueado: { label: 'Bloqueado', color: '#6B7280', bg: 'rgba(107, 114, 128, 0.16)', border: 'rgba(107, 114, 128, 0.45)' },
  en_proceso: { label: 'En proceso', color: '#F97316', bg: 'rgba(249, 115, 22, 0.14)', border: 'rgba(249, 115, 22, 0.45)' }
};

export function normalizeLotStatus(status) {
  if (!status) return 'disponible';
  const s = status.toLowerCase();
  if (s === 'available' || s === 'disponible') return 'disponible';
  if (s === 'apartado') return 'apartado';
  if (s === 'reserved' || s === 'reservado') return 'reservado';
  if (s === 'sold' || s === 'vendido') return 'vendido';
  if (s === 'blocked' || s === 'bloqueado') return 'bloqueado';
  if (s === 'in_process' || s === 'en_proceso') return 'en_proceso';
  return 'disponible';
}

export function LotStatusBadge({ status }) {
  const key = normalizeLotStatus(status);
  const meta = LOT_STATUS_META[key] || LOT_STATUS_META.disponible;
  return (
    <span style={{
      display: 'inline-flex',
      alignItems: 'center',
      gap: '6px',
      backgroundColor: meta.bg,
      color: meta.color,
      border: `1px solid ${meta.border}`,
      borderRadius: '999px',
      padding: '3px 10px',
      fontSize: '11px',
      fontWeight: 700,
      whiteSpace: 'nowrap'
    }}>
      <span style={{
        width: '7px',
        height: '7px',
        borderRadius: '50%',
        backgroundColor: meta.color,
        boxShadow: `0 0 6px ${meta.color}`
      }} />
      {meta.label}
    </span>
  );
}

export function SkeletonCards({ count = 4 }) {
  return (
    <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(240px, 1fr))', gap: '16px', marginBottom: '24px' }}>
      {Array.from({ length: count }).map((_, idx) => (
        <div key={idx} className="ar-card" style={{ padding: '20px' }}>
          <div className="skeleton-box" style={{ height: '14px', width: '45%', marginBottom: '14px' }} />
          <div className="skeleton-box" style={{ height: '32px', width: '70%', marginBottom: '10px' }} />
          <div className="skeleton-box" style={{ height: '12px', width: '55%' }} />
        </div>
      ))}
    </div>
  );
}

export function SkeletonTable({ rows = 5 }) {
  return (
    <div className="ar-card" style={{ padding: '24px' }}>
      <div className="skeleton-box" style={{ height: '20px', width: '240px', marginBottom: '20px' }} />
      {Array.from({ length: rows }).map((_, idx) => (
        <div key={idx} style={{ display: 'flex', gap: '12px', marginBottom: '12px' }}>
          <div className="skeleton-box" style={{ height: '16px', flex: 1 }} />
          <div className="skeleton-box" style={{ height: '16px', flex: 2 }} />
          <div className="skeleton-box" style={{ height: '16px', flex: 1 }} />
          <div className="skeleton-box" style={{ height: '16px', flex: 1 }} />
        </div>
      ))}
    </div>
  );
}

export function EmptyState({ title, description, actionLabel, onAction, icon }) {
  return (
    <div className="ar-card" style={{
      padding: '48px 24px',
      textAlign: 'center',
      display: 'flex',
      flexDirection: 'column',
      alignItems: 'center',
      gap: '12px'
    }}>
      <div style={{
        width: '64px',
        height: '64px',
        borderRadius: '18px',
        backgroundColor: 'rgba(0, 245, 255, 0.08)',
        border: '1px solid var(--border-glow)',
        display: 'flex',
        alignItems: 'center',
        justifyContent: 'center',
        color: 'var(--accent-cyan)',
        marginBottom: '4px'
      }}>
        {icon || <MapIcon size={28} />}
      </div>
      <h3 style={{ fontSize: '17px', fontWeight: 700, color: 'var(--text-main)' }}>
        {title || 'Sin registros disponibles'}
      </h3>
      <p style={{ fontSize: '13px', color: 'var(--text-muted)', maxWidth: '420px', lineHeight: 1.5 }}>
        {description || 'No se encontraron elementos con los filtros actuales.'}
      </p>
      {actionLabel && onAction && (
        <button
          onClick={onAction}
          className="ar-btn ar-btn-primary"
          style={{ marginTop: '8px' }}
        >
          {actionLabel}
        </button>
      )}
    </div>
  );
}

export function ActionSpinner({ size = 14 }) {
  return (
    <span
      className="ar-spinner"
      aria-hidden="true"
      style={{ width: `${size}px`, height: `${size}px` }}
    />
  );
}

/**
 * Muestra hasta `maxVisibleMobile` botones directos en pantallas estrechas (<640px)
 * y colapsa las acciones secundarias en un menú desplegable para evitar encimamientos.
 */
export function ResponsiveActionGroup({ actions = [], maxVisibleMobile = 3, compact = false }) {
  const [menuOpen, setMenuOpen] = useState(false);
  const [isNarrow, setIsNarrow] = useState(
    typeof window !== 'undefined' ? window.innerWidth < 640 : false
  );
  const wrapRef = useRef(null);

  useEffect(() => {
    const onResize = () => setIsNarrow(window.innerWidth < 640);
    window.addEventListener('resize', onResize);
    window.addEventListener('orientationchange', onResize);
    return () => {
      window.removeEventListener('resize', onResize);
      window.removeEventListener('orientationchange', onResize);
    };
  }, []);

  useEffect(() => {
    if (!menuOpen) return;
    const handleOutside = (e) => {
      if (wrapRef.current && !wrapRef.current.contains(e.target)) {
        setMenuOpen(false);
      }
    };
    document.addEventListener('mousedown', handleOutside);
    return () => document.removeEventListener('mousedown', handleOutside);
  }, [menuOpen]);

  const valid = actions.filter(Boolean);
  if (valid.length === 0) return null;

  const shouldCollapse = isNarrow && valid.length > maxVisibleMobile;
  const visible = shouldCollapse ? valid.slice(0, maxVisibleMobile - 1) : valid;
  const overflow = shouldCollapse ? valid.slice(maxVisibleMobile - 1) : [];

  return (
    <div className="ar-toolbar" style={{ gap: '8px' }}>
      {visible.map((act) => (
        <button
          key={act.key || act.label}
          type="button"
          disabled={act.disabled}
          onClick={act.onClick}
          className={`ar-btn ${compact ? 'ar-btn-sm' : ''} ${act.variant || 'ar-btn-secondary'}`}
        >
          {act.icon}
          {act.label}
        </button>
      ))}
      {overflow.length > 0 && (
        <div className="ar-action-menu-wrap" ref={wrapRef}>
          <button
            type="button"
            onClick={() => setMenuOpen(prev => !prev)}
            className={`ar-btn ${compact ? 'ar-btn-sm' : ''} ar-btn-outline-cyan`}
            aria-expanded={menuOpen}
            aria-label="Más acciones"
          >
            <MoreVerticalIcon size={15} />
            Más ({overflow.length})
          </button>
          {menuOpen && (
            <div className="ar-action-dropdown" role="menu">
              {overflow.map((act) => (
                <button
                  key={act.key || act.label}
                  type="button"
                  role="menuitem"
                  disabled={act.disabled}
                  onClick={() => {
                    setMenuOpen(false);
                    act.onClick && act.onClick();
                  }}
                  className="ar-btn ar-btn-sm ar-btn-secondary"
                  style={{ width: '100%', justifyContent: 'flex-start' }}
                >
                  {act.icon}
                  {act.label}
                </button>
              ))}
            </div>
          )}
        </div>
      )}
    </div>
  );
}

