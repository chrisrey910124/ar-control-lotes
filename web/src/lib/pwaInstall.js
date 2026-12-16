import { useEffect, useState, useCallback } from 'react';

let deferredPromptEvent = null;
const listeners = new Set();

function notifyListeners() {
  listeners.forEach((fn) => {
    try {
      fn();
    } catch (_) {}
  });
}

export function initPwaListeners() {
  if (typeof window === 'undefined' || window.__arPwaInit) return;
  window.__arPwaInit = true;

  window.addEventListener('beforeinstallprompt', (e) => {
    e.preventDefault();
    deferredPromptEvent = e;
    notifyListeners();
  });

  window.addEventListener('appinstalled', () => {
    deferredPromptEvent = null;
    try {
      localStorage.setItem('ar_pwa_installed', 'true');
    } catch (_) {}
    notifyListeners();
  });

  if ('serviceWorker' in navigator) {
    window.addEventListener('load', () => {
      navigator.serviceWorker
        .register('/sw.js', { updateViaCache: 'none' })
        .then((reg) => {
          // Check for service worker updates periodically
          setInterval(() => {
            reg.update().catch(() => {});
          }, 60 * 1000);

          document.addEventListener('visibilitychange', () => {
            if (document.visibilityState === 'visible') {
              reg.update().catch(() => {});
            }
          });

          reg.addEventListener('updatefound', () => {
            const newWorker = reg.installing;
            if (newWorker) {
              newWorker.addEventListener('statechange', () => {
                if (newWorker.state === 'installed' && navigator.serviceWorker.controller) {
                  newWorker.postMessage({ action: 'skipWaiting' });
                }
              });
            }
          });
        })
        .catch(() => {});
    });

    let refreshing = false;
    navigator.serviceWorker.addEventListener('controllerchange', () => {
      if (!refreshing) {
        refreshing = true;
        window.location.reload();
      }
    });
  }
}

export function getClientOsInfo() {
  if (typeof navigator === 'undefined') {
    return { os: 'web', label: 'Navegador Web', isMobile: false, isSafari: false };
  }
  const ua = navigator.userAgent || '';
  const platform = navigator.platform || '';
  const isSafari = /Safari/i.test(ua) && !/Chrome|Chromium|CriOS|FxiOS|Edg/i.test(ua);

  if (/Android/i.test(ua)) {
    return { os: 'android', label: 'Android', isMobile: true, isSafari: false };
  }
  if (/iPad|iPhone|iPod/i.test(ua) || (platform === 'MacIntel' && navigator.maxTouchPoints > 1)) {
    return { os: 'ios', label: 'iOS / iPadOS', isMobile: true, isSafari };
  }
  if (/CrOS/i.test(ua)) {
    return { os: 'chromeos', label: 'ChromeOS', isMobile: false, isSafari: false };
  }
  if (/Win/i.test(ua) || /Win/i.test(platform)) {
    return { os: 'windows', label: 'Windows', isMobile: false, isSafari: false };
  }
  if (/Mac/i.test(ua) || /Mac/i.test(platform)) {
    return { os: 'macos', label: 'macOS', isMobile: false, isSafari };
  }
  return { os: 'linux', label: 'Linux', isMobile: false, isSafari: false };
}

export const OS_ONBOARDING_KEY = 'ar_device_perms_prompted_v1';

export function hasPromptedOsPermissions() {
  try {
    return localStorage.getItem(OS_ONBOARDING_KEY) === 'true';
  } catch {
    return false;
  }
}

export function markOsPermissionsPrompted() {
  try {
    localStorage.setItem(OS_ONBOARDING_KEY, 'true');
  } catch {
    // ignore storage restrictions
  }
}

export function getManualInstallSteps(os) {
  switch (os) {
    case 'ios':
      return [
        'Abre AR CONTROL LOTES en Safari.',
        'Toca el botón Compartir (cuadro con flecha hacia arriba) en la barra inferior o superior.',
        'Desplázate y selecciona "Agregar a pantalla de inicio".',
        'Confirma en "Agregar" para abrirla en pantalla completa sin barras del navegador.'
      ];
    case 'android':
      return [
        'Abre el menú de opciones (⋮) en Chrome, Edge o Samsung Internet.',
        'Selecciona "Instalar aplicación" o "Agregar a la pantalla principal".',
        'Confirma en "Instalar" para crear el acceso directo nativo.'
      ];
    case 'macos':
      return [
        'En Chrome o Edge: haz clic en el ícono de Instalar en la barra de direcciones.',
        'En Safari (macOS Sonoma+): ve al menú Archivo → "Agregar al Dock".',
        'La aplicación aparecerá como app independiente en tu Dock y Launchpad.'
      ];
    case 'windows':
      return [
        'En Microsoft Edge o Google Chrome, haz clic en el ícono de computadora/instalación (+) en el extremo derecho de la barra de direcciones.',
        'También puedes abrir el menú (⋯ o ⋮) → Aplicaciones → "Instalar AR CONTROL LOTES".',
        'Opcionalmente fíjala a la Barra de Tareas o Menú Inicio.'
      ];
    default:
      return [
        'Abre el menú del navegador (⋮) en Chrome, Chromium o Brave.',
        'Elige "Instalar AR CONTROL LOTES" o "Crear acceso directo como ventana".',
        'Confirma para ejecutar el sistema en ventana independiente.'
      ];
  }
}

export function getOsPermissionHelp(os, permKey) {
  const permNames = {
    camera: 'Cámara',
    gps: 'Ubicación (GPS)',
    microphone: 'Micrófono',
    notifications: 'Notificaciones',
    files: 'Archivos y Almacenamiento'
  };
  const label = permNames[permKey] || permKey;
  if (os === 'ios') {
    return `${label}: en iOS ve a Ajustes → Safari (o app instalada) → ${label} y selecciona "Permitir".`;
  }
  if (os === 'android') {
    return `${label}: en Android toca el ícono de candado/ajustes junto a la URL → Permisos → activa ${label} y recarga.`;
  }
  return `${label}: haz clic en el ícono de candado/configuración en la barra de direcciones del navegador y cambia ${label} a "Permitir".`;
}

export function usePwaInstall() {
  const [, setTick] = useState(0);
  const [isStandalone, setIsStandalone] = useState(false);

  useEffect(() => {
    initPwaListeners();
    const checkStandalone = () => {
      const standaloneMatch = window.matchMedia && window.matchMedia('(display-mode: standalone)').matches;
      const iosStandalone = Boolean(window.navigator?.standalone);
      setIsStandalone(Boolean(standaloneMatch || iosStandalone));
    };
    checkStandalone();

    const onUpdate = () => {
      checkStandalone();
      setTick((t) => t + 1);
    };
    listeners.add(onUpdate);

    const media = window.matchMedia ? window.matchMedia('(display-mode: standalone)') : null;
    if (media && media.addEventListener) {
      media.addEventListener('change', onUpdate);
    }

    return () => {
      listeners.delete(onUpdate);
      if (media && media.removeEventListener) {
        media.removeEventListener('change', onUpdate);
      }
    };
  }, []);

  const promptInstall = useCallback(async () => {
    if (!deferredPromptEvent) {
      return { outcome: 'manual', osInfo: getClientOsInfo() };
    }
    try {
      deferredPromptEvent.prompt();
      const choice = await deferredPromptEvent.userChoice;
      if (choice?.outcome === 'accepted') {
        deferredPromptEvent = null;
        notifyListeners();
      }
      return { outcome: choice?.outcome || 'dismissed', osInfo: getClientOsInfo() };
    } catch (_) {
      return { outcome: 'manual', osInfo: getClientOsInfo() };
    }
  }, []);

  return {
    canNativeInstall: Boolean(deferredPromptEvent),
    isStandalone,
    osInfo: getClientOsInfo(),
    promptInstall
  };
}

export function useFullscreen() {
  const getNativeElement = () => {
    if (typeof document === 'undefined') return null;
    return document.fullscreenElement || document.webkitFullscreenElement || null;
  };

  const isNativeSupported = () => {
    if (typeof document === 'undefined') return false;
    const el = document.documentElement;
    return Boolean(el && (el.requestFullscreen || el.webkitRequestFullscreen));
  };

  const [isFullscreen, setIsFullscreen] = useState(() => {
    try {
      return Boolean(getNativeElement()) || (typeof document !== 'undefined' && document.documentElement.getAttribute('data-expanded-fs') === 'true');
    } catch {
      return false;
    }
  });

  useEffect(() => {
    if (typeof document === 'undefined') return undefined;
    const syncState = () => {
      const active = Boolean(getNativeElement()) || document.documentElement.getAttribute('data-expanded-fs') === 'true';
      setIsFullscreen(active);
    };
    document.addEventListener('fullscreenchange', syncState);
    document.addEventListener('webkitfullscreenchange', syncState);
    return () => {
      document.removeEventListener('fullscreenchange', syncState);
      document.removeEventListener('webkitfullscreenchange', syncState);
    };
  }, []);

  const toggleFullscreen = useCallback(async () => {
    if (typeof document === 'undefined') return { mode: 'unsupported', active: false };
    const os = getClientOsInfo();
    const el = document.documentElement;
    const activeNative = getNativeElement();

    if (activeNative) {
      try {
        if (document.exitFullscreen) await document.exitFullscreen();
        else if (document.webkitExitFullscreen) await document.webkitExitFullscreen();
      } catch (_) {}
      el.removeAttribute('data-expanded-fs');
      setIsFullscreen(false);
      return { mode: 'native', active: false };
    }

    if (isNativeSupported() && os.os !== 'ios') {
      try {
        if (el.requestFullscreen) {
          await el.requestFullscreen({ navigationUI: 'hide' }).catch(() => el.requestFullscreen());
        } else if (el.webkitRequestFullscreen) {
          await el.webkitRequestFullscreen();
        }
        setIsFullscreen(true);
        return { mode: 'native', active: true };
      } catch (_) {
        // Fall through to expanded mode if browser blocked native fullscreen
      }
    }

    const nextExpanded = el.getAttribute('data-expanded-fs') !== 'true';
    if (nextExpanded) {
      el.setAttribute('data-expanded-fs', 'true');
      try { window.scrollTo(0, 1); } catch (_) {}
    } else {
      el.removeAttribute('data-expanded-fs');
    }
    setIsFullscreen(nextExpanded);
    return { mode: os.os === 'ios' ? 'ios-guide' : 'expanded', active: nextExpanded };
  }, []);

  return {
    isFullscreen,
    nativeSupported: isNativeSupported(),
    toggleFullscreen
  };
}

