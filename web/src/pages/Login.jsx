import React, { useState, useEffect } from 'react';
import {
  ShieldLockIcon, AlertCircleIcon, CameraIcon, MapPinIcon, MicIcon,
  FolderIcon, BellIcon, CheckIcon, DownloadAppIcon
} from '../components/Icons';
import { ActionSpinner } from '../components/UIPrimitives';
import { Footer } from '../components/Footer';
import PwaInstallModal from '../components/PwaInstallModal';
import { DataService } from '../lib/supabaseClient';
import { ROLES } from '../lib/permissions';
import { usePwaInstall, getOsPermissionHelp } from '../lib/pwaInstall';

const PERM_STORAGE_KEY = 'ar_web_permissions_state_v2';

export default function Login({ onLoginSuccess, companySettings, connectionStatus }) {
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [showPassword, setShowPassword] = useState(false);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState('');
  const [rememberMe, setRememberMe] = useState(true);
  const [isBootstrapOnly, setIsBootstrapOnly] = useState(false);
  const [showPwaModal, setShowPwaModal] = useState(false);
  const [deniedHelp, setDeniedHelp] = useState('');

  const { canNativeInstall, isStandalone, osInfo, promptInstall } = usePwaInstall();

  const [permState, setPermState] = useState(() => {
    const initialNotif = typeof Notification !== 'undefined'
      ? (Notification.permission === 'granted' ? 'granted' : Notification.permission === 'denied' ? 'denied' : 'pending')
      : 'unavailable';
    try {
      const saved = localStorage.getItem(PERM_STORAGE_KEY);
      if (saved) {
        return { notifications: initialNotif, ...JSON.parse(saved), notifications: initialNotif };
      }
    } catch { /* ignore */ }
    return {
      camera: 'pending',
      location: 'pending',
      microphone: 'pending',
      notifications: initialNotif,
      storage: 'ready',
      wizardCollapsed: false
    };
  });

  useEffect(() => {
    try { localStorage.setItem(PERM_STORAGE_KEY, JSON.stringify(permState)); } catch { /* ignore */ }
  }, [permState]);

  useEffect(() => {
    let active = true;
    DataService.getUsers().then((list) => {
      if (!active) return;
      const nonSuperUsers = (list || []).filter(u => String(u.role || '').toUpperCase() !== ROLES.SUPERADMIN);
      setIsBootstrapOnly(nonSuperUsers.length === 0);
    }).catch(() => {});
    return () => { active = false; };
  }, []);

  const requestCameraPermission = async () => {
    setDeniedHelp('');
    try {
      if (!navigator?.mediaDevices?.getUserMedia) {
        setPermState(prev => ({ ...prev, camera: 'unavailable' }));
        return;
      }
      const stream = await navigator.mediaDevices.getUserMedia({ video: { facingMode: 'environment' } });
      stream.getTracks().forEach(t => t.stop());
      setPermState(prev => ({ ...prev, camera: 'granted' }));
    } catch {
      setPermState(prev => ({ ...prev, camera: 'denied' }));
      setDeniedHelp(getOsPermissionHelp(osInfo.os, 'camera'));
    }
  };

  const requestMicPermission = async () => {
    setDeniedHelp('');
    try {
      if (!navigator?.mediaDevices?.getUserMedia) {
        setPermState(prev => ({ ...prev, microphone: 'unavailable' }));
        return;
      }
      const stream = await navigator.mediaDevices.getUserMedia({ audio: true });
      stream.getTracks().forEach(t => t.stop());
      setPermState(prev => ({ ...prev, microphone: 'granted' }));
    } catch {
      setPermState(prev => ({ ...prev, microphone: 'denied' }));
      setDeniedHelp(getOsPermissionHelp(osInfo.os, 'microphone'));
    }
  };

  const requestLocationPermission = () => {
    setDeniedHelp('');
    if (!navigator?.geolocation) {
      setPermState(prev => ({ ...prev, location: 'unavailable' }));
      return;
    }
    navigator.geolocation.getCurrentPosition(
      () => setPermState(prev => ({ ...prev, location: 'granted' })),
      () => {
        setPermState(prev => ({ ...prev, location: 'denied' }));
        setDeniedHelp(getOsPermissionHelp(osInfo.os, 'gps'));
      },
      { enableHighAccuracy: true, timeout: 7000 }
    );
  };

  const requestNotificationPermission = async () => {
    setDeniedHelp('');
    if (typeof Notification === 'undefined') {
      setPermState(prev => ({ ...prev, notifications: 'unavailable' }));
      return;
    }
    try {
      const res = await Notification.requestPermission();
      setPermState(prev => ({ ...prev, notifications: res === 'granted' ? 'granted' : res === 'denied' ? 'denied' : 'pending' }));
      if (res === 'denied') {
        setDeniedHelp(getOsPermissionHelp(osInfo.os, 'notifications'));
      }
    } catch {
      setPermState(prev => ({ ...prev, notifications: 'unavailable' }));
    }
  };

  const handleInstallClick = async () => {
    if (canNativeInstall) {
      const res = await promptInstall();
      if (res?.outcome === 'manual' || res?.outcome === 'dismissed') {
        setShowPwaModal(true);
      }
    } else {
      setShowPwaModal(true);
    }
  };

  const handleSubmit = async (e) => {
    e.preventDefault();
    setError('');

    if (!email.trim() || !password) {
      setError('Correo o contraseña incorrectos. Verifica tus datos.');
      return;
    }

    setLoading(true);
    try {
      const result = await DataService.signInWithSupabase(email, password);
      setLoading(false);
      if (result.success && onLoginSuccess) {
        onLoginSuccess(result.user, result.source, rememberMe);
      } else {
        setError(result.error || 'Correo o contraseña incorrectos. Verifica tus datos.');
      }
    } catch (err) {
      setLoading(false);
      setError(err.message || 'Error de conexión al iniciar sesión.');
    }
  };

  const isOnline = connectionStatus?.online !== false;
  const logoSrc = companySettings?.useOfficialLogo === false && companySettings?.logoUrl
    ? companySettings.logoUrl
    : '/app_logo_action.png';

  const badgeForPerm = (status) => {
    if (status === 'granted' || status === 'ready') return { label: 'Activo', color: 'var(--accent-green)' };
    if (status === 'denied') return { label: 'Bloqueado', color: 'var(--accent-orange)' };
    if (status === 'unavailable') return { label: 'Sin soporte', color: 'var(--text-muted)' };
    return { label: 'Solicitar', color: 'var(--accent-cyan)' };
  };

  return (
    <div style={{
      minHeight: '100dvh',
      display: 'flex',
      flexDirection: 'column',
      backgroundColor: 'var(--bg-pitch)',
      backgroundImage: 'radial-gradient(ellipse at 50% 15%, rgba(0, 245, 255, 0.09) 0%, transparent 60%), radial-gradient(ellipse at 85% 85%, rgba(176, 38, 255, 0.07) 0%, transparent 50%)',
      position: 'relative',
      overflowY: 'auto'
    }}>
      {/* Top Bar limpio desde Login */}
      <header style={{
        display: 'flex',
        alignItems: 'center',
        justifyContent: 'space-between',
        flexWrap: 'wrap',
        gap: '10px',
        padding: '12px 20px',
        borderBottom: '1px solid var(--border-subtle)',
        backgroundColor: 'var(--topbar-bg)',
        backdropFilter: 'blur(12px)'
      }}>
        <div style={{ display: 'flex', alignItems: 'center', gap: '10px' }}>
          <div style={{ padding: '3px 6px', borderRadius: '10px', backgroundColor: 'rgba(255,255,255,0.95)', border: '1px solid var(--border-subtle)' }}>
            <img
              src={logoSrc}
              alt="AR Control Lotes"
              style={{ height: '28px', width: 'auto', display: 'block', objectFit: 'contain' }}
              onError={(e) => {
                if (e.currentTarget.dataset.fallbackDone) return;
                e.currentTarget.dataset.fallbackDone = '1';
                e.currentTarget.src = '/ar_control_lotes_logo.png';
              }}
            />
          </div>
          <div>
            <div style={{ fontSize: '14px', fontWeight: 800, color: 'var(--text-main)' }}>AR CONTROL LOTES</div>
            <div style={{ fontSize: '10px', color: 'var(--accent-cyan)', fontWeight: 700 }}>ERP Inmobiliario</div>
          </div>
        </div>

        <div style={{ display: 'flex', alignItems: 'center', gap: '8px', flexWrap: 'wrap' }}>
          {!isStandalone ? (
            <button
              type="button"
              onClick={handleInstallClick}
              className="ar-btn ar-btn-sm ar-btn-outline-cyan"
            >
              <DownloadAppIcon size={15} /> Instalar App
            </button>
          ) : (
            <span style={{
              padding: '5px 10px',
              borderRadius: '999px',
              fontSize: '11px',
              fontWeight: 700,
              backgroundColor: 'rgba(0, 255, 127, 0.1)',
              border: '1px solid rgba(0, 255, 127, 0.35)',
              color: 'var(--accent-green)'
            }}>
              App instalada
            </span>
          )}

          <div style={{
            display: 'inline-flex',
            alignItems: 'center',
            gap: '6px',
            padding: '5px 12px',
            borderRadius: '999px',
            fontSize: '11px',
            fontWeight: 700,
            backgroundColor: isOnline ? 'rgba(0, 255, 127, 0.1)' : 'rgba(249, 115, 22, 0.14)',
            border: `1px solid ${isOnline ? 'rgba(0, 255, 127, 0.35)' : 'var(--accent-orange)'}`,
            color: isOnline ? 'var(--accent-green)' : 'var(--accent-orange)'
          }}>
            <span style={{ width: '7px', height: '7px', borderRadius: '50%', backgroundColor: isOnline ? 'var(--accent-green)' : 'var(--accent-orange)' }} />
            {isOnline ? 'En Línea' : 'Modo Local'}
          </div>
        </div>
      </header>

      <div style={{
        flex: 1,
        display: 'flex',
        alignItems: 'center',
        justifyContent: 'center',
        padding: '24px 16px calc(88px + env(safe-area-inset-bottom, 0px)) 16px'
      }}>
        <div style={{ width: '100%', maxWidth: '520px', display: 'flex', flexDirection: 'column', gap: '16px' }}>
          {/* Asistente Real de Permisos del Dispositivo adaptado por OS */}
          <div className="ar-card" style={{ padding: '14px 16px', border: '1px solid var(--border-subtle)' }}>
            <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: '8px' }}>
              <div>
                <div style={{ fontSize: '11px', fontWeight: 800, color: 'var(--accent-cyan)', textTransform: 'uppercase' }}>
                  Recursos del Dispositivo ({osInfo.label})
                </div>
                <div style={{ fontSize: '11.5px', color: 'var(--text-muted)' }}>
                  Habilita Cámara, GPS, Micrófono o Notificaciones (opcional, no bloquea el ingreso).
                </div>
              </div>
              <button
                type="button"
                onClick={() => setPermState(prev => ({ ...prev, wizardCollapsed: !prev.wizardCollapsed }))}
                className="ar-btn ar-btn-sm ar-btn-secondary"
              >
                {permState.wizardCollapsed ? 'Mostrar' : 'Ocultar'}
              </button>
            </div>

            {!permState.wizardCollapsed && (
              <>
                <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(92px, 1fr))', gap: '8px', marginTop: '12px' }}>
                  {[
                    { id: 'camera', label: 'Cámara', icon: CameraIcon, status: permState.camera, onClick: requestCameraPermission },
                    { id: 'location', label: 'GPS / Mapa', icon: MapPinIcon, status: permState.location, onClick: requestLocationPermission },
                    { id: 'microphone', label: 'Micrófono', icon: MicIcon, status: permState.microphone, onClick: requestMicPermission },
                    { id: 'notifications', label: 'Alertas', icon: BellIcon, status: permState.notifications, onClick: requestNotificationPermission },
                    { id: 'storage', label: 'Archivos', icon: FolderIcon, status: permState.storage, onClick: () => setPermState(prev => ({ ...prev, storage: 'ready' })) }
                  ].map(item => {
                    const Icon = item.icon;
                    const meta = badgeForPerm(item.status);
                    return (
                      <button
                        key={item.id}
                        type="button"
                        onClick={item.onClick}
                        className="ar-btn ar-btn-sm ar-btn-secondary"
                        style={{
                          flexDirection: 'column',
                          alignItems: 'flex-start',
                          padding: '8px 10px',
                          minHeight: '54px',
                          borderColor: item.status === 'granted' ? 'rgba(0, 255, 127, 0.4)' : 'var(--border-subtle)'
                        }}
                      >
                        <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', width: '100%' }}>
                          <Icon size={15} color={meta.color} />
                          {item.status === 'granted' && <CheckIcon size={13} color="var(--accent-green)" />}
                        </div>
                        <span style={{ fontSize: '11.5px', fontWeight: 700 }}>{item.label}</span>
                        <span style={{ fontSize: '10px', color: meta.color, fontWeight: 800 }}>{meta.label}</span>
                      </button>
                    );
                  })}
                </div>

                {deniedHelp && (
                  <div style={{
                    marginTop: '10px',
                    padding: '8px 10px',
                    borderRadius: '10px',
                    backgroundColor: 'rgba(249, 115, 22, 0.1)',
                    border: '1px solid rgba(249, 115, 22, 0.35)',
                    fontSize: '11px',
                    color: 'var(--accent-orange)',
                    lineHeight: 1.45
                  }}>
                    {deniedHelp}
                  </div>
                )}
              </>
            )}
          </div>

          {/* Card Principal de Acceso Limpio */}
          <div className="ar-card" style={{
            padding: '28px 24px',
            boxShadow: '0 25px 60px -15px rgba(0, 0, 0, 0.55), 0 0 35px var(--border-glow)'
          }}>
            <div style={{ textAlign: 'center', marginBottom: '20px' }}>
              <div style={{ fontSize: '11px', textTransform: 'uppercase', letterSpacing: '2px', fontWeight: 800, color: 'var(--accent-cyan)', marginBottom: '4px' }}>
                AR CONTROL INTELIGENTE
              </div>
              <h1 style={{ fontSize: '24px', fontWeight: 800, letterSpacing: '-0.5px', color: 'var(--text-main)', margin: '0 0 6px 0' }}>
                Iniciar Sesión
              </h1>
              <p style={{ fontSize: '12.5px', color: 'var(--text-muted)', margin: 0 }}>
                ERP Inmobiliario · Control Operativo, Lotificación y Cobranza
              </p>
            </div>

            {isBootstrapOnly && (
              <div style={{
                marginBottom: '16px',
                padding: '10px 12px',
                borderRadius: '14px',
                backgroundColor: 'rgba(176, 38, 255, 0.1)',
                border: '1px solid rgba(176, 38, 255, 0.38)',
                display: 'flex',
                alignItems: 'center',
                justifyContent: 'space-between',
                gap: '10px',
                flexWrap: 'wrap'
              }}>
                <span style={{ fontSize: '11.5px', color: 'var(--text-main)' }}>
                  Arranque inicial: ingresa como <strong>SUPERADMIN</strong> para dar de alta al equipo y desarrollos.
                </span>
                <button
                  type="button"
                  onClick={() => {
                    setEmail('chrisrey91@arcontrolinteligente.com');
                    setPassword('arcontrol2026');
                    setError('');
                  }}
                  className="ar-btn ar-btn-sm ar-btn-outline-purple"
                >
                  Cargar Acceso Inicial SUPERADMIN
                </button>
              </div>
            )}

            {error && (
              <div style={{
                display: 'flex',
                alignItems: 'center',
                gap: '10px',
                backgroundColor: 'rgba(255, 51, 102, 0.1)',
                border: '1px solid var(--accent-rose)',
                color: 'var(--accent-rose)',
                fontSize: '12px',
                padding: '10px 14px',
                borderRadius: '12px',
                marginBottom: '16px'
              }}>
                <AlertCircleIcon size={16} color="var(--accent-rose)" />
                <span>{error}</span>
              </div>
            )}

            <form onSubmit={handleSubmit}>
              <div style={{ marginBottom: '14px' }}>
                <label style={{ display: 'block', fontSize: '12px', fontWeight: 600, color: 'var(--text-muted)', marginBottom: '6px' }}>
                  Correo Electrónico Corporativo
                </label>
                <input
                  type="email"
                  value={email}
                  onChange={(e) => setEmail(e.target.value)}
                  placeholder="usuario@arcontrolinteligente.com"
                  className="ar-input"
                  style={{ width: '100%' }}
                  required
                />
              </div>

              <div style={{ marginBottom: '14px' }}>
                <div style={{ display: 'flex', justifyContent: 'space-between', marginBottom: '6px' }}>
                  <label style={{ fontSize: '12px', fontWeight: 600, color: 'var(--text-muted)' }}>
                    Contraseña de Seguridad
                  </label>
                  <button
                    type="button"
                    onClick={() => setShowPassword(!showPassword)}
                    style={{ background: 'none', border: 'none', color: 'var(--accent-cyan)', fontSize: '11px', cursor: 'pointer', fontWeight: 600 }}
                  >
                    {showPassword ? 'Ocultar' : 'Ver'}
                  </button>
                </div>
                <input
                  type={showPassword ? 'text' : 'password'}
                  value={password}
                  onChange={(e) => setPassword(e.target.value)}
                  placeholder="••••••••••••"
                  className="ar-input"
                  style={{ width: '100%' }}
                  required
                />
              </div>

              <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', marginBottom: '18px' }}>
                <label style={{ display: 'flex', alignItems: 'center', gap: '8px', fontSize: '12px', color: 'var(--text-muted)', cursor: 'pointer' }}>
                  <input
                    type="checkbox"
                    checked={rememberMe}
                    onChange={(e) => setRememberMe(e.target.checked)}
                    style={{ accentColor: 'var(--accent-cyan)' }}
                  />
                  Recordar sesión
                </label>
                <span style={{ display: 'inline-flex', alignItems: 'center', gap: '4px', fontSize: '11px', color: 'var(--accent-green)' }}>
                  <ShieldLockIcon size={12} color="var(--accent-green)" />
                  Acceso Verificado
                </span>
              </div>

              <button
                type="submit"
                disabled={loading}
                className="ar-btn ar-btn-primary"
                style={{ width: '100%', padding: '13px', minHeight: '48px', letterSpacing: '0.4px' }}
              >
                {loading && <ActionSpinner />}
                {loading ? 'VERIFICANDO CREDENCIALES...' : 'INICIAR SESIÓN'}
              </button>
            </form>

            <div style={{ marginTop: '18px', textAlign: 'center', fontSize: '11px', color: 'var(--text-subtle)' }}>
              <span>Desarrollado por </span>
              <strong style={{ color: 'var(--accent-cyan)' }}>ChrisRey91</strong>
              <span> • </span>
              <a
                href="https://www.arcontrolinteligente.com"
                target="_blank"
                rel="noopener noreferrer"
                style={{ color: 'var(--text-muted)', textDecoration: 'none' }}
              >
                www.arcontrolinteligente.com
              </a>
            </div>
          </div>
        </div>
      </div>

      <PwaInstallModal
        isOpen={showPwaModal}
        onClose={() => setShowPwaModal(false)}
        osInfo={osInfo}
        canNativeInstall={canNativeInstall}
        onTriggerNative={promptInstall}
      />

      <Footer companySettings={companySettings} connectionStatus={connectionStatus} />
    </div>
  );
}
