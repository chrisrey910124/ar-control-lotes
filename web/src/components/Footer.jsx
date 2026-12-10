import React, { useState, useEffect, memo } from 'react';

const BRAND_TEXT = 'AR CONTROL';
const OFFICIAL_LOGO_PATH = '/assets/aistudio/app_logo_action_3fb2cecf.png';

/**
 * Isolated progressive Typewriter for "AR CONTROL" (~1,800ms write, ~2,000ms pause,
 * controlled erase/restart), completely decoupled from the 1-second system clock.
 */
const TypewriterBrand = memo(function TypewriterBrand() {
  const [reducedMotion, setReducedMotion] = useState(() => {
    try {
      return typeof window !== 'undefined' && window.matchMedia('(prefers-reduced-motion: reduce)').matches;
    } catch {
      return false;
    }
  });
  const [displayed, setDisplayed] = useState(reducedMotion ? BRAND_TEXT : '');

  useEffect(() => {
    if (typeof window === 'undefined' || !window.matchMedia) return undefined;
    const mq = window.matchMedia('(prefers-reduced-motion: reduce)');
    const onChange = () => setReducedMotion(mq.matches);
    mq.addEventListener?.('change', onChange);
    return () => mq.removeEventListener?.('change', onChange);
  }, []);

  useEffect(() => {
    if (reducedMotion) {
      setDisplayed(BRAND_TEXT);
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
          timerId = setTimeout(tick, 2000); // ~2,000 ms pause at full word
        } else {
          timerId = setTimeout(tick, 180); // 10 chars * 180ms = 1,800 ms
        }
      } else {
        index -= 1;
        setDisplayed(BRAND_TEXT.slice(0, Math.max(0, index)));
        if (index <= 0) {
          deleting = false;
          timerId = setTimeout(tick, 400);
        } else {
          timerId = setTimeout(tick, 75);
        }
      }
    };

    timerId = setTimeout(tick, 250);
    return () => {
      if (timerId) clearTimeout(timerId);
    };
  }, [reducedMotion]);

  return (
    <span className="ar-pill-typewriter" aria-label={BRAND_TEXT}>
      <span>{displayed}</span>
      {!reducedMotion && <span className="ar-pill-cursor" aria-hidden="true" />}
    </span>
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

/**
 * Isolated 1-second device clock so ticking never restarts animations or Typewriter.
 */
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

export const Footer = memo(function Footer({ companySettings, connectionStatus, userRole }) {
  const isOnline = connectionStatus?.online !== false;
  const slogan = companySettings?.slogan;

  return (
    <footer className="ar-pill-footer-wrap no-print" aria-label="Pie institucional AR CONTROL INTELIGENTE">
      <div className="ar-pill-footer">
        {/* Left: Official Logo (aspect-preserved, 2000ms pulse + 3000ms cyan glow) + Typewriter */}
        <div style={{ display: 'flex', alignItems: 'center', gap: '8px', minWidth: 0, position: 'relative', zIndex: 1 }}>
          <span className="ar-pill-logo-frame">
            <img
              src={OFFICIAL_LOGO_PATH}
              alt="AR CONTROL INTELIGENTE"
              className="ar-pill-logo-img"
            />
          </span>
          <TypewriterBrand />
          {slogan && (
            <span
              className="ar-hide-sm"
              style={{
                fontSize: '10px',
                color: '#94A3B8',
                maxWidth: '210px',
                overflow: 'hidden',
                textOverflow: 'ellipsis',
                whiteSpace: 'nowrap'
              }}
              title={slogan}
            >
              · {slogan}
            </span>
          )}
        </div>

        {/* Center: Official Website in compact cyan */}
        <div style={{ display: 'flex', alignItems: 'center', gap: '8px', position: 'relative', zIndex: 1 }}>
          <a
            href="https://www.arcontrolinteligente.com"
            target="_blank"
            rel="noopener noreferrer"
            style={{
              color: '#00F5FF',
              textDecoration: 'none',
              fontWeight: 700,
              fontSize: '10.5px',
              letterSpacing: '0.15px',
              whiteSpace: 'nowrap'
            }}
          >
            www.arcontrolinteligente.com
          </a>
        </div>

        {/* Right: Device 24h Live Clock + Compact Sync & Role */}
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
            {isOnline ? 'Supabase' : 'Local'}
          </span>
          {userRole && (
            <span
              style={{
                fontFamily: 'var(--font-mono)',
                fontSize: '9.5px',
                fontWeight: 700,
                color: '#94A3B8',
                whiteSpace: 'nowrap'
              }}
            >
              {userRole}
            </span>
          )}
        </div>
      </div>
    </footer>
  );
});
