import React, { useRef, useEffect } from 'react';
import { Footer } from '../components/Footer';

/**
 * Intro.jsx
 * Pantalla inicial de presentación con video en pantalla completa.
 * Reproduce "/app_intro_animation.mp4" automáticamente y con temporizador de respaldo (4,000ms).
 * Al finalizar o al hacer clic en Continuar / Omitir, redirige automáticamente al Login.
 */
export default function Intro({ onFinished, companySettings, connectionStatus }) {
  const videoRef = useRef(null);
  const finishedRef = useRef(false);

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
    const fallbackTimer = setTimeout(() => {
      handleVideoComplete();
    }, 6000);

    if (videoRef.current) {
      videoRef.current.play().catch(() => {
        // Respaldo garantizado por el temporizador
      });
    }

    return () => clearTimeout(fallbackTimer);
  }, []);

  return (
    <div style={{
      position: 'fixed',
      inset: 0,
      width: '100%',
      height: '100dvh',
      backgroundColor: '#030712',
      display: 'flex',
      alignItems: 'center',
      justifyContent: 'center',
      overflow: 'hidden',
      zIndex: 9000,
      paddingBottom: 'calc(64px + env(safe-area-inset-bottom, 0px))'
    }}>
      <video
        ref={videoRef}
        src="/app_intro_animation.mp4"
        autoPlay
        muted
        playsInline
        onEnded={handleVideoComplete}
        onError={handleVideoComplete}
        style={{
          width: '100%',
          height: '100%',
          objectFit: 'contain',
          backgroundColor: '#030712'
        }}
      />

      <Footer companySettings={companySettings} connectionStatus={connectionStatus} />
    </div>
  );
}
