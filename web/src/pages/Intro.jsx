import React, { useRef } from 'react';

/**
 * Intro.jsx
 * Pantalla inicial de presentación con video en pantalla completa.
 * Reproduce "/app_intro_animation.mp4" automáticamente y sin controles.
 * Al finalizar (evento onEnded) o al hacer clic en Saltar, redirige automáticamente al Login.
 */
export default function Intro({ onFinished }) {
  const videoRef = useRef(null);

  const handleSkip = () => {
    if (onFinished) {
      onFinished();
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
      alignItems: 'center',
      justifyContent: 'center',
      overflow: 'hidden',
      zIndex: 99999
    }}>
      {/* Video de Introducción Oficial */}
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

      {/* Botón Flotante para Saltar Intro */}
      <button
        onClick={handleSkip}
        type="button"
        style={{
          position: 'absolute',
          top: '24px',
          right: '28px',
          backgroundColor: 'rgba(11, 15, 25, 0.75)',
          backdropFilter: 'blur(10px)',
          WebkitBackdropFilter: 'blur(10px)',
          border: '1px solid rgba(0, 245, 255, 0.4)',
          borderRadius: '999px',
          padding: '10px 22px',
          color: '#00F5FF',
          fontSize: '13px',
          fontWeight: 700,
          cursor: 'pointer',
          letterSpacing: '0.5px',
          display: 'flex',
          alignItems: 'center',
          gap: '8px',
          boxShadow: '0 0 20px rgba(0, 245, 255, 0.25)',
          transition: 'all 0.2s',
          zIndex: 10
        }}
        onMouseEnter={(e) => {
          e.currentTarget.style.backgroundColor = '#00F5FF';
          e.currentTarget.style.color = '#030712';
          e.currentTarget.style.boxShadow = '0 0 30px rgba(0, 245, 255, 0.6)';
        }}
        onMouseLeave={(e) => {
          e.currentTarget.style.backgroundColor = 'rgba(11, 15, 25, 0.75)';
          e.currentTarget.style.color = '#00F5FF';
          e.currentTarget.style.boxShadow = '0 0 20px rgba(0, 245, 255, 0.25)';
        }}
      >
        <span>Saltar Intro</span>
        <span>▶</span>
      </button>

      {/* Marca de agua sutil inferior */}
      <div style={{
        position: 'absolute',
        bottom: '20px',
        left: '50%',
        transform: 'translateX(-50%)',
        fontSize: '11px',
        letterSpacing: '2px',
        textTransform: 'uppercase',
        color: 'rgba(255, 255, 255, 0.4)',
        fontWeight: 600,
        pointerEvents: 'none'
      }}>
        AR CONTROL INTELIGENTE • AR CONTROL LOTES
      </div>
    </div>
  );
}
