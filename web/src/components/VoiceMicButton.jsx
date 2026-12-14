import React, { useState, useEffect } from 'react';
import { createSpeechRecognition } from '../lib/voice';

export function VoiceMicButton({ onTranscript, style = {}, className = '' }) {
  const [isListening, setIsListening] = useState(false);
  const [speechObj, setSpeechObj] = useState(null);

  useEffect(() => {
    const sr = createSpeechRecognition(
      (text, isFinal) => {
        if (onTranscript) onTranscript(text, isFinal);
        if (isFinal) setIsListening(false);
      },
      (err) => {
        setIsListening(false);
      }
    );
    setSpeechObj(sr);
  }, [onTranscript]);

  const toggleListen = () => {
    if (!speechObj || !speechObj.supported) {
      alert('Dictado por voz no disponible en este navegador o requiere permisos de micrófono.');
      return;
    }
    if (isListening) {
      speechObj.stop();
      setIsListening(false);
    } else {
      setIsListening(true);
      speechObj.start();
    }
  };

  return (
    <button
      type="button"
      onClick={toggleListen}
      title={isListening ? 'Escuchando dictado... Clic para detener' : 'Dictar por voz (es-MX)'}
      className={`ar-btn ar-btn-sm ${className}`}
      style={{
        minWidth: '36px',
        minHeight: '36px',
        padding: '0 8px',
        borderRadius: '10px',
        flexShrink: 0,
        backgroundColor: isListening ? 'rgba(0, 255, 127, 0.2)' : 'var(--bg-input)',
        border: `1px solid ${isListening ? 'var(--accent-green)' : 'var(--border-subtle)'}`,
        color: isListening ? 'var(--accent-green)' : 'var(--accent-cyan)',
        display: 'inline-flex',
        alignItems: 'center',
        justifyContent: 'center',
        gap: '4px',
        cursor: 'pointer',
        ...style
      }}
    >
      <span style={{
        width: '8px',
        height: '8px',
        borderRadius: '50%',
        backgroundColor: isListening ? 'var(--accent-green)' : 'var(--accent-cyan)',
        boxShadow: isListening ? '0 0 8px var(--accent-green)' : 'none',
        animation: isListening ? 'pulse 1.2s infinite' : 'none'
      }} />
      <span style={{ fontSize: '13px' }}>🎙️</span>
    </button>
  );
}
