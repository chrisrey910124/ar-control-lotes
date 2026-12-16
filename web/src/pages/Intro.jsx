import React, { useRef, useEffect, useState } from 'react';
import { Footer } from '../components/Footer';

/**
 * Intro.jsx
 * Pantalla de apertura obligatoria sin botón de omisión ('Saltar').
 * Reinicia limpiamente desde el segundo 0 tanto en arranque en frío como al reabrir desde segundo plano,
 * evitando bloqueos de caché o congelamientos en PWA.
 */
export default function Intro({ onFinished, companySettings, connectionStatus }) {
  const videoRef = useRef(null);
  const finishedRef = useRef(false);
  const [audioMuted, setAudioMuted] = useState(true);

  const handleVideoComplete = () => {
    if (finishedRef.current) return;
    finishedRef.current = true;
    try {
      sessionStorage.setItem('ar_intro_shown', 'true');
      sessionStorage.setItem('ar_intro_seen', 'true');
    } catch { /* ignore */ }
    if (onFinished) {
      onFinished();
    }
  };

  useEffect(() => {
    finishedRef.current = false;
    const video = videoRef.current;

    const tryStartPlayback = () => {
      if (!video) return;
      try {
        video.currentTime = 0;
        const p = video.play();
        if (p && typeof p.catch === 'function') {
          p.catch(() => {
            // Fallback safe playback if autoplay was blocked
            video.muted = true;
            video.play().catch(() => {});
          });
        }
      } catch {
        // Fallback handled by safety timers below
      }
    };

    tryStartPlayback();

    // Safety timer: prevents permanent freeze on suspended offline decoders or corrupted video frames
    const hardSafetyTimer = setTimeout(() => {
      handleVideoComplete();
    }, 11500);

    // Quick stall guard if playback hasn't progressed at all after 2.6s (e.g. broken cache / offline stream lock)
    const stallCheckTimer = setTimeout(() => {
      if (video && (video.paused || video.readyState < 2 || video.currentTime === 0)) {
        tryStartPlayback();
      }
    }, 1800);

    return () => {
      clearTimeout(hardSafetyTimer);
      clearTimeout(stallCheckTimer);
    };
  }, []);

  const handleEnableAudio = () => {
    const video = videoRef.current;
    if (!video) return;
    const nextMuted = !audioMuted;
    video.muted = nextMuted;
    setAudioMuted(nextMuted);
    if (video.paused) {
      video.play().catch(() => {});
    }
  };

  return (
    <div style={{
      position: 'fixed',
      inset: 0,
      width: '100%',
      height: '100dvh',
      backgroundColor: '#030712',
      display: 'flex',
      flexDirection: 'column',
      alignItems: 'center',
      justifyContent: 'center',
      overflow: 'hidden',
      zIndex: 9000,
      paddingTop: 'env(safe-area-inset-top, 0px)',
      paddingLeft: 'env(safe-area-inset-left, 0px)',
      paddingRight: 'env(safe-area-inset-right, 0px)',
      paddingBottom: 'calc(84px + env(safe-area-inset-bottom, 0px))'
    }}>
      <div style={{
        flex: 1,
        minHeight: 0,
        width: '100%',
        height: '100%',
        display: 'flex',
        alignItems: 'center',
        justifyContent: 'center',
        padding: '8px'
      }}>
        <video
          ref={videoRef}
          src="/app_intro_animation.mp4"
          autoPlay
          muted={audioMuted}
          playsInline
          preload="auto"
          onEnded={handleVideoComplete}
          onError={handleVideoComplete}
          style={{
            width: '100%',
            height: '100%',
            maxWidth: '100%',
            maxHeight: '100%',
            objectFit: 'contain',
            backgroundColor: '#030712'
          }}
        />
      </div>

      {/* Audio toggle ONLY (never skips animation) */}
      <button
        type="button"
        onClick={handleEnableAudio}
        style={{
          position: 'absolute',
          top: 'max(12px, env(safe-area-inset-top))',
          right: 'max(14px, env(safe-area-inset-right))',
          minHeight: '36px',
          padding: '6px 14px',
          borderRadius: '999px',
          border: '1px solid rgba(0, 245, 255, 0.45)',
          backgroundColor: 'rgba(11, 15, 25, 0.82)',
          color: '#00F5FF',
          fontSize: '11.5px',
          fontWeight: 700,
          cursor: 'pointer',
          backdropFilter: 'blur(8px)',
          zIndex: 9010
        }}
      >
        {audioMuted ? '🔊 Activar Audio' : '🔊 Audio Activo'}
      </button>

      <Footer companySettings={companySettings} connectionStatus={connectionStatus} />
    </div>
  );
}
