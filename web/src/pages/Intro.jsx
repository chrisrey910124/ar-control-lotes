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

  const handleSkip = () => {
    if (finishedRef.current) return;
    finishedRef.current = true;
    if (onFinished) {
      onFinished();
    }
  };

  useEffect(() => {
    const fallbackTimer = setTimeout(() => {
      handleSkip();
    }, 4000);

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
        onEnded={handleSkip}
        onError={handleSkip}
        style={{
          width: '100%',
          height: '100%',
          objectFit: 'contain',
          backgroundColor: '#030712'
        }}
      />

      <button
        onClick={handleSkip}
        type="button"
        className="ar-btn ar-btn-outline-cyan"
        style={{
          position: 'absolute',
          top: '20px',
          right: '24px',
          backgroundColor: 'rgba(11, 15, 25, 0.85)',
          backdropFilter: 'blur(10px)',
          WebkitBackdropFilter: 'blur(10px)',
          zIndex: 10
        }}
      >
        <span>Continuar / Omitir</span>
        <span>▶</span>
      </button>

      <Footer companySettings={companySettings} connectionStatus={connectionStatus} />
    </div>
  );
}
