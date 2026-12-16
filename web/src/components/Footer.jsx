import React, { useState, useEffect, memo } from 'react';
import { ShieldLockIcon, SparklesIcon } from './Icons';
import { useFullscreen } from '../lib/pwaInstall';

const BRAND_TEXT = 'By ChrisRey91 / www.arcontrolinteligente.com';
const OFFICIAL_LOGO_PATH = '/app_logo_action.png';

/**
 * Animated developer/brand typewriter:
 * - Types letter by letter
 * - Holds highlighted with glow for 50 seconds (50,000 ms) alongside animated logo
 * - Erases letter by letter
 * - Pauses 7 seconds (7,000 ms) before restarting
 */
const TypewriterBrand = memo(function TypewriterBrand({ onHighlightChange }) {
  const [reducedMotion, setReducedMotion] = useState(() => {
    try {
      return typeof window !== 'undefined' && window.matchMedia('(prefers-reduced-motion: reduce)').matches;
    } catch {
      return false;
    }
  });
  const [displayed, setDisplayed] = useState(reducedMotion ? BRAND_TEXT : '');
  const [highlighted, setHighlighted] = useState(reducedMotion);

  useEffect(() => {
    if (typeof window === 'undefined' || !window.matchMedia) return undefined;
    const mq = window.matchMedia('(prefers-reduced-motion: reduce)');
    const onChange = () => setReducedMotion(mq.matches);
    mq.addEventListener?.('change', onChange);
    return () => mq.removeEventListener?.('change', onChange);
  }, []);

  useEffect(() => {
    if (typeof onHighlightChange === 'function') {
      onHighlightChange(highlighted);
    }
  }, [highlighted, onHighlightChange]);

  useEffect(() => {
    if (reducedMotion) {
      setDisplayed(BRAND_TEXT);
      setHighlighted(true);
      return undefined;
    }

    let index = 0;
    let deleting = false;
    let timerId = null;

    const tick = () => {
      if (!deleting) {
        index += 1;
        setDisplayed(BRAND_TEXT.slice(0, index));
        if (index >= BRAND_TEXT.length) {
          deleting = true;
          setHighlighted(true);
          timerId = setTimeout(tick, 50000);
        } else {
          setHighlighted(false);
          timerId = setTimeout(tick, 110);
        }
      } else {
        setHighlighted(false);
        index -= 1;
        setDisplayed(BRAND_TEXT.slice(0, Math.max(0, index)));
        if (index <= 0) {
          deleting = false;
          timerId = setTimeout(tick, 7000);
        } else {
          timerId = setTimeout(tick, 55);
        }
      }
    };

    timerId = setTimeout(tick, 250);
    return () => {
      if (timerId) clearTimeout(timerId);
    };
  }, [reducedMotion]);

  return (
    <a
      href="https://www.arcontrolinteligente.com"
      target="_blank"
      rel="noopener noreferrer"
      className={`ar-pill-typewriter ${highlighted ? 'ar-brand-highlight' : ''}`}
      style={{ textDecoration: 'none', fontSize: '10.5px' }}
      aria-label={BRAND_TEXT}
      title={BRAND_TEXT}
    >
      <span>{displayed}</span>
      {!reducedMotion && <span className="ar-pill-cursor" aria-hidden="true" />}
    </a>
  );
});

function formatDeviceClock(date) {
  const pad = (n) => String(n).padStart(2, '0');
  const dd = pad(date.getDate());
  const mm = pad(date.getMonth() + 1);
  const yyyy = date.getFullYear();
  const hh = pad(date.getHours());
  const min = pad(date.getMinutes());
  const ss = pad(date.getSeconds());
  return `${dd}/${mm}/${yyyy} ${hh}:${min}:${ss}`;
}

const LiveClock = memo(function LiveClock() {
  const [clockText, setClockText] = useState(() => formatDeviceClock(new Date()));

  useEffect(() => {
    const id = setInterval(() => {
      setClockText(formatDeviceClock(new Date()));
    }, 1000);
    return () => clearInterval(id);
  }, []);

  return (
    <span
      className="tabular-nums"
      title="Fecha y hora real del dispositivo (24h)"
      style={{
        fontFamily: 'var(--font-mono)',
        fontSize: '10.5px',
        fontWeight: 600,
        color: '#CBD5E1',
        whiteSpace: 'nowrap'
      }}
    >
      {clockText}
    </span>
  );
});

export const Footer = memo(function Footer({ companySettings, connectionStatus, userRole, userName, onOpenDeveloperReport, onFullscreenIosHint }) {
  const [brandHighlighted, setBrandHighlighted] = useState(false);
  const { isFullscreen, toggleFullscreen } = useFullscreen();
  const [showIosFsHint, setShowIosFsHint] = useState(false);

  const isOnline = connectionStatus?.online !== false;
  const agencyName = companySettings?.companyName || companySettings?.name || '';
  const logoSrc = companySettings?.useOfficialLogo === false && companySettings?.logoUrl
    ? companySettings.logoUrl
    : OFFICIAL_LOGO_PATH;
  const canSupport = userRole === 'SUPERADMIN' || userRole === 'ADMINISTRADOR';

  return (
    <footer className="ar-pill-footer-wrap no-print" aria-label="Pie institucional AR CONTROL INTELIGENTE">
      {showIosFsHint && (
        <div
          style={{
            position: 'fixed',
            bottom: '64px',
            left: '50%',
            transform: 'translateX(-50%)',
            zIndex: 9600,
            maxWidth: 'min(420px, calc(100vw - 24px))',
            padding: '10px 14px',
            borderRadius: '14px',
            backgroundColor: 'rgba(11, 15, 25, 0.96)',
            border: '1px solid rgba(0, 245, 255, 0.45)',
            color: '#F8FAFC',
            fontSize: '11.5px',
            lineHeight: 1.4,
            boxShadow: '0 12px 32px rgba(0,0,0,0.6)',
            pointerEvents: 'auto',
            display: 'flex',
            alignItems: 'center',
            gap: '10px'
          }}
        >
          <span>
            En iPhone/iPad, para pantalla completa real toca <strong>Compartir (□↑)</strong> → <strong>Agregar a pantalla de inicio</strong>.
          </span>
          <button
            type="button"
            onClick={() => setShowIosFsHint(false)}
            style={{
              background: 'rgba(0, 245, 255, 0.16)',
              border: '1px solid rgba(0, 245, 255, 0.4)',
              color: '#00F5FF',
              borderRadius: '8px',
              padding: '4px 8px',
              fontSize: '11px',
              fontWeight: 800,
              cursor: 'pointer',
              flexShrink: 0
            }}
          >
            OK
          </button>
        </div>
      )}
      <div className="ar-pill-footer">
        {/* Left: Animated Logo + Slow Typewriter (50s hold / 7s pause) */}
        <div style={{ display: 'flex', alignItems: 'center', gap: '8px', minWidth: 0, flexWrap: 'wrap', position: 'relative', zIndex: 1 }}>
          <span
            className="ar-pill-logo-frame"
            style={brandHighlighted ? { boxShadow: '0 0 14px rgba(0, 245, 255, 0.85)' } : undefined}
          >
            <img
              src={logoSrc}
              alt="AR CONTROL INTELIGENTE"
              className="ar-pill-logo-img"
              onError={(e) => {
                if (e.currentTarget.dataset.fallbackDone) return;
                e.currentTarget.dataset.fallbackDone = '1';
                e.currentTarget.src = '/ar_control_lotes_logo.png';
              }}
            />
          </span>
          <TypewriterBrand onHighlightChange={setBrandHighlighted} />
          <span
            className="ar-hide-sm"
            title="Sistema validado con auditoría inmutable y trazabilidad RBAC"
            style={{
              display: 'inline-flex',
              alignItems: 'center',
              gap: '4px',
              padding: '1px 7px',
              borderRadius: '999px',
              backgroundColor: 'rgba(0, 245, 255, 0.12)',
              border: '1px solid rgba(0, 245, 255, 0.35)',
              color: '#00F5FF',
              fontSize: '9.5px',
              fontWeight: 800,
              whiteSpace: 'nowrap'
            }}
          >
            <ShieldLockIcon size={10} color="#00F5FF" />
            Validado
          </span>
          {agencyName && (
            <span
              className="ar-hide-sm"
              style={{
                fontSize: '10px',
                color: '#94A3B8',
                maxWidth: '170px',
                overflow: 'hidden',
                textOverflow: 'ellipsis',
                whiteSpace: 'nowrap'
              }}
              title={agencyName}
            >
              · {agencyName}
            </span>
          )}
        </div>

        {/* Right: Device 24h Live Clock + Cloud/Local Status + Active User & Role + Support */}
        <div style={{ display: 'flex', alignItems: 'center', gap: '8px', flexWrap: 'wrap', position: 'relative', zIndex: 1 }}>
          <LiveClock />
          <span
            style={{
              display: 'inline-flex',
              alignItems: 'center',
              gap: '4px',
              padding: '1px 7px',
              borderRadius: '999px',
              backgroundColor: isOnline ? 'rgba(0, 255, 127, 0.12)' : 'rgba(249, 115, 22, 0.15)',
              border: `1px solid ${isOnline ? 'rgba(0, 255, 127, 0.35)' : 'rgba(249, 115, 22, 0.45)'}`,
              color: isOnline ? '#00FF7F' : '#F97316',
              fontSize: '9.5px',
              fontWeight: 700,
              whiteSpace: 'nowrap'
            }}
          >
            <span
              style={{
                width: '5px',
                height: '5px',
                borderRadius: '50%',
                backgroundColor: isOnline ? '#00FF7F' : '#F97316'
              }}
            />
            {isOnline ? 'Online' : 'Sin Conexión'}
          </span>
          {(userName || userRole) && (
            <span
              title="Usuario activo en sesión"
              style={{
                fontFamily: 'var(--font-mono)',
                fontSize: '9.5px',
                fontWeight: 700,
                color: '#CBD5E1',
                maxWidth: '180px',
                overflow: 'hidden',
                textOverflow: 'ellipsis',
                whiteSpace: 'nowrap'
              }}
            >
              {userName ? `${userName} (${userRole || 'SESIÓN'})` : userRole}
            </span>
          )}
          <button
            type="button"
            onClick={async () => {
              const res = await toggleFullscreen();
              if (res?.mode === 'ios-guide' && res.active) {
                if (onFullscreenIosHint) onFullscreenIosHint();
                else setShowIosFsHint(true);
              } else {
                setShowIosFsHint(false);
              }
            }}
            title={isFullscreen ? 'Salir de pantalla completa' : 'Entrar en pantalla completa'}
            style={{
              display: 'inline-flex',
              alignItems: 'center',
              gap: '4px',
              minHeight: '28px',
              padding: '3px 10px',
              borderRadius: '999px',
              border: '1px solid rgba(0, 245, 255, 0.45)',
              backgroundColor: isFullscreen ? 'rgba(0, 245, 255, 0.24)' : 'rgba(0, 245, 255, 0.12)',
              color: '#00F5FF',
              fontSize: '10px',
              fontWeight: 800,
              cursor: 'pointer',
              whiteSpace: 'nowrap'
            }}
          >
            {isFullscreen ? '✕ Salir Completa' : '⛶ Pantalla Completa'}
          </button>
          {canSupport && onOpenDeveloperReport && (
            <button
              type="button"
              onClick={onOpenDeveloperReport}
              title="Enviar reporte técnico directo a ChrisRey91"
              style={{
                display: 'inline-flex',
                alignItems: 'center',
                gap: '4px',
                padding: '2px 8px',
                borderRadius: '999px',
                border: '1px solid rgba(176, 38, 255, 0.5)',
                backgroundColor: 'rgba(176, 38, 255, 0.18)',
                color: '#E9D5FF',
                fontSize: '9.5px',
                fontWeight: 800,
                cursor: 'pointer',
                whiteSpace: 'nowrap'
              }}
            >
              <SparklesIcon size={10} color="#E9D5FF" />
              Soporte
            </button>
          )}
        </div>
      </div>
    </footer>
  );
});
