/**
 * voice.js
 * Utilidad de Dictado por Voz Universal (Speech-to-Text en es-MX) para AR CONTROL LOTES Web/PWA.
 */
export function createSpeechRecognition(onResult, onError) {
  const SpeechRecognitionAPI = window.SpeechRecognition || window.webkitSpeechRecognition;
  if (!SpeechRecognitionAPI) {
    return {
      supported: false,
      start: () => { if (onError) onError('Reconocimiento de voz no soportado en este navegador.'); },
      stop: () => {}
    };
  }

  const recognition = new SpeechRecognitionAPI();
  recognition.lang = 'es-MX';
  recognition.continuous = false;
  recognition.interimResults = true;

  recognition.onresult = (event) => {
    let transcript = '';
    for (let i = event.resultIndex; i < event.results.length; ++i) {
      transcript += event.results[i][0].transcript;
    }
    if (onResult) {
      onResult(transcript, event.results[event.results.length - 1].isFinal);
    }
  };

  recognition.onerror = (event) => {
    if (onError) onError(event.error || 'Error en dictado por voz');
  };

  return {
    supported: true,
    start: () => {
      try {
        recognition.start();
      } catch (e) {
        // Already started or blocked
      }
    },
    stop: () => {
      try {
        recognition.stop();
      } catch (e) {
        // ignore
      }
    }
  };
}
