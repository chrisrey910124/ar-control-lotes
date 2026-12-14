import React, { useEffect, useRef, useState } from 'react';
import { MicIcon } from './Icons';

export function VoiceMicButton({
  onTranscript,
  title = 'Dictar por voz (es-MX)',
  disabled = false,
  compact = true,
  className = '',
  style = {}
}) {
  const [listening, setListening] = useState(false);
  const [supported, setSupported] = useState(true);
  const recognitionRef = useRef(null);
  const onTranscriptRef = useRef(onTranscript);
  onTranscriptRef.current = onTranscript;

  useEffect(() => {
    const SpeechRec = typeof window !== 'undefined' && (window.SpeechRecognition || window.webkitSpeechRecognition);
    const hasNativeBridge = typeof window !== 'undefined' && typeof window.AndroidVoice?.startDictation === 'function';

    if (!SpeechRec && !hasNativeBridge) {
      setSupported(false);
      return undefined;
    }

    if (SpeechRec) {
      const rec = new SpeechRec();
      rec.lang = 'es-MX';
      rec.continuous = false;
      rec.interimResults = false;
      rec.maxAlternatives = 1;

      rec.onresult = (event) => {
        const transcript = Array.from(event.results || [])
          .map((r) => r?.[0]?.transcript || '')
          .join(' ')
          .trim();
        if (transcript && typeof onTranscriptRef.current === 'function') {
          onTranscriptRef.current(transcript);
        }
        setListening(false);
      };

      rec.onerror = () => setListening(false);
      rec.onend = () => setListening(false);
      recognitionRef.current = rec;
    }

    return () => {
      try {
        recognitionRef.current?.stop();
      } catch {
        // ignore stop errors on unmount
      }
      recognitionRef.current = null;
    };
  }, []);

  const handleToggle = () => {
    if (disabled || !supported) return;

    if (typeof window !== 'undefined' && typeof window.AndroidVoice?.startDictation === 'function') {
      setListening(true);
      try {
        window.__arVoiceCallback = (text) => {
          if (text && typeof onTranscriptRef.current === 'function') {
            onTranscriptRef.current(String(text).trim());
          }
          setListening(false);
        };
        window.AndroidVoice.startDictation('es-MX');
      } catch {
        setListening(false);
      }
      return;
    }

    const rec = recognitionRef.current;
    if (!rec) return;
    if (listening) {
      try { rec.stop(); } catch { /* ignore */ }
      setListening(false);
      return;
    }
    try {
      setListening(true);
      rec.start();
    } catch {
      setListening(false);
    }
  };

  if (!supported) return null;

  return (
    <button
      type="button"
      onClick={handleToggle}
      disabled={disabled}
      title={listening ? 'Detener dictado de voz' : title}
      aria-label={listening ? 'Detener dictado de voz' : title}
      className={`ar-btn ar-btn-sm ${listening ? 'ar-btn-danger' : 'ar-btn-outline-cyan'} ${className}`}
      style={{
        minWidth: compact ? '38px' : '42px',
        width: compact ? '38px' : 'auto',
        height: '38px',
        minHeight: '38px',
        padding: compact ? '0' : '0 12px',
        flexShrink: 0,
        borderRadius: '10px',
        boxShadow: listening ? '0 0 14px rgba(255, 42, 95, 0.45)' : undefined,
        ...style
      }}
    >
      <MicIcon size={15} />
    </button>
  );
}
