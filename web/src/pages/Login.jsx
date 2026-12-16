import React, { useState, useEffect, useRef } from 'react';
import {
  ShieldLockIcon, AlertCircleIcon, CameraIcon, MapPinIcon, MicIcon,
  FolderIcon, BellIcon, CheckIcon, DownloadAppIcon, BuildingIcon, XIcon
} from '../components/Icons';
import { ActionSpinner } from '../components/UIPrimitives';
import { Footer } from '../components/Footer';
import { VoiceMicButton } from '../components/VoiceMicButton';
import PwaInstallModal from '../components/PwaInstallModal';
import { DataService } from '../lib/supabaseClient';
import { ErpService } from '../lib/erpService';
import {
  usePwaInstall,
  useFullscreen,
  getOsPermissionHelp,
  hasPromptedOsPermissions,
  markOsPermissionsPrompted
} from '../lib/pwaInstall';

const PERM_STORAGE_KEY = 'ar_web_permissions_state_v2';

export default function Login({
  onLoginSuccess,
  companySettings,
  onSaveCompanySettings,
  connectionStatus,
  isInitialSetupPending = false
}) {
  const [email, setEmail] = useState(() => {
    try {
      const saved = localStorage.getItem('ar_last_login_email') || '';
      return saved.includes('prueba') ? '' : saved;
    } catch { return ''; }
  });
  const [password, setPassword] = useState('');
  const [showPassword, setShowPassword] = useState(false);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState('');
  const [notice, setNotice] = useState('');
  const [rememberMe, setRememberMe] = useState(true);
  const [showPwaModal, setShowPwaModal] = useState(false);
  const [deniedHelp, setDeniedHelp] = useState('');

  // Forgot password modal
  const [showForgotModal, setShowForgotModal] = useState(false);
  const [forgotEmail, setForgotEmail] = useState('');
  const [forgotName, setForgotName] = useState('');
  const [forgotNotes, setForgotNotes] = useState('');
  const [forgotSaving, setForgotSaving] = useState(false);
  const [forgotResult, setForgotResult] = useState('');

  const { canNativeInstall, isStandalone, osInfo, promptInstall } = usePwaInstall();
  const { isFullscreen, toggleFullscreen } = useFullscreen();

  // Show OS permissions onboarding prompt ONCE per device
  const [showOsOnboarding, setShowOsOnboarding] = useState(() => !hasPromptedOsPermissions());

  const [permState, setPermState] = useState(() => {
    const initialNotif = typeof Notification !== 'undefined'
      ? (Notification.permission === 'granted' ? 'granted' : Notification.permission === 'denied' ? 'denied' : 'pending')
      : 'unavailable';
    try {
      const saved = localStorage.getItem(PERM_STORAGE_KEY);
      if (saved) {
        return { ...JSON.parse(saved), notifications: initialNotif };
      }
    } catch { /* ignore */ }
    return {
      camera: 'pending',
      location: 'pending',
      microphone: 'pending',
      notifications: initialNotif,
      storage: 'ready'
    };
  });

  useEffect(() => {
    try { localStorage.setItem(PERM_STORAGE_KEY, JSON.stringify(permState)); } catch { /* ignore */ }
  }, [permState]);

  const dismissOsOnboardingOnce = () => {
    markOsPermissionsPrompted();
    setShowOsOnboarding(false);
  };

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
    setNotice('');

    if (!email.trim() || !password) {
      setError('Correo o contraseña incorrectos. Verifica tus datos.');
      return;
    }

    setLoading(true);
    try {
      const result = await DataService.signInWithSupabase(email, password);
      setLoading(false);
      if (result.success && onLoginSuccess) {
        try {
          if (rememberMe) localStorage.setItem('ar_last_login_email', email.trim());
          else localStorage.removeItem('ar_last_login_email');
        } catch { /* ignore */ }
        dismissOsOnboardingOnce();
        onLoginSuccess(result.user, result.source, rememberMe);
      } else {
        setError(result.error || 'Correo o contraseña incorrectos. Verifica tus datos.');
      }
    } catch (err) {
      setLoading(false);
      setError(err.message || 'Error de conexión al iniciar sesión.');
    }
  };

  const handleSubmitForgot = async (e) => {
    e.preventDefault();
    setForgotSaving(true);
    setForgotResult('');
    const res = await ErpService.requestPasswordReset({
      email: forgotEmail,
      fullName: forgotName,
      notes: forgotNotes
    });
    setForgotSaving(false);
    if (!res.success) {
      setForgotResult(res.error || 'No se pudo enviar la solicitud.');
      return;
    }
    setForgotResult(
      `Solicitud ${res.request.id} enviada al Administrador y Super Usuario. Si tienes correo institucional configurado (${companySettings?.institutionalEmail || companySettings?.email || 'chrisrey910124@gmail.com'}), también queda disponible para respaldo.`
    );
    setNotice(`Solicitud de recuperación ${res.request.id} enviada a Administración.`);
  };
  const isOnline = connectionStatus?.online !== false;
  const devLogoSrc = '/app_logo_action.png';
  const hasAgencySetup = !isInitialSetupPending && Boolean(companySettings?.name && companySettings.name !== 'AR CONTROL INTELIGENTE');
  const agencyLogoSrc = hasAgencySetup && companySettings?.useOfficialLogo === false && companySettings?.logoUrl
    ? companySettings.logoUrl
    : '/app_logo_action.png';
  const agencyName = hasAgencySetup ? companySettings.name : 'AR CONTROL LOTES';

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
      backgroundImage: 'radial-gradient(ellipse at 25% 15%, rgba(0, 245, 255, 0.09) 0%, transparent 55%), radial-gradient(ellipse at 85% 85%, rgba(176, 38, 255, 0.08) 0%, transparent 50%)',
      position: 'relative',
      overflowY: 'auto'
    }}>
      {/* Top Bar: AR CONTROL LOTES + Developer Logo */}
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
              src={hasAgencySetup ? agencyLogoSrc : devLogoSrc}
              alt={agencyName}
              style={{ height: '28px', width: 'auto', maxWidth: '72px', display: 'block', objectFit: 'contain' }}
              onError={(e) => {
                if (e.currentTarget.dataset.fallbackDone) return;
                e.currentTarget.dataset.fallbackDone = '1';
                e.currentTarget.src = '/ar_control_lotes_logo.png';
              }}
            />
          </div>
          <div>
            <div style={{ fontSize: '14px', fontWeight: 800, color: 'var(--text-main)' }}>
              {hasAgencySetup ? companySettings.name : 'AR CONTROL LOTES'}
            </div>
            <div style={{ fontSize: '10px', color: 'var(--accent-cyan)', fontWeight: 700 }}>
              {hasAgencySetup ? 'AR CONTROL LOTES · ERP INMOBILIARIO' : 'ERP INMOBILIARIO'}
            </div>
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

          {!isStandalone && (
            <button
              type="button"
              onClick={async () => {
                const res = await toggleFullscreen();
                if (res?.mode === 'ios-guide' && res.active) {
                  setNotice('En Safari iOS, toca Compartir (□↑) → Agregar a pantalla de inicio para pantalla completa nativa.');
                }
              }}
              className="ar-btn ar-btn-sm ar-btn-secondary"
              style={{ minHeight: '36px' }}
              title={isFullscreen ? 'Salir de pantalla completa' : 'Pantalla completa'}
            >
              {isFullscreen ? '✕ Salir Completa' : '⛶ Pantalla Completa'}
            </button>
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
            {isOnline ? 'Online' : 'Sin Conexión'}
          </div>
        </div>
      </header>

      <div style={{
        flex: 1,
        display: 'flex',
        alignItems: 'center',
        justifyContent: 'center',
        padding: '22px 16px calc(88px + env(safe-area-inset-bottom, 0px)) 16px'
      }}>
        <div style={{ width: '100%', maxWidth: '940px', display: 'flex', flexDirection: 'column', gap: '16px' }}>
          {/* Aviso de Configuración Inicial cuando no existe inmobiliaria ni Administrador en nube */}
          {isInitialSetupPending && (
            <div
              className="ar-card"
              style={{
                padding: '14px 18px',
                border: '1px solid var(--accent-amber)',
                backgroundColor: 'rgba(255, 184, 0, 0.08)',
                display: 'flex',
                flexDirection: 'column',
                gap: '4px'
              }}
            >
              <div style={{ fontSize: '11.5px', fontWeight: 900, color: 'var(--accent-amber)', textTransform: 'uppercase', letterSpacing: '0.8px' }}>
                Configuración Inicial · Inicio de Sesión Inicial
              </div>
              <div style={{ fontSize: '12.5px', color: 'var(--text-main)', lineHeight: 1.45 }}>
                El sistema aún no cuenta con una inmobiliaria ni Administrador Principal registrados en la nube. Inicia sesión con el{' '}
                <strong>Super Usuario</strong> (<code>soporte@arcontrolinteligente.com</code>) para completar la configuración inicial única.
              </div>
            </div>
          )}
          {/* Asistente OS Único en Primer Inicio */}
          {showOsOnboarding && (
            <div className="ar-card" style={{ padding: '14px 16px', border: '1px solid var(--border-glow)' }}>
              <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', flexWrap: 'wrap', gap: '8px' }}>
                <div>
                  <div style={{ fontSize: '11px', fontWeight: 800, color: 'var(--accent-cyan)', textTransform: 'uppercase' }}>
                    Asistente Inicial de Permisos · Sistema detectado: {osInfo.label}
                  </div>
                  <div style={{ fontSize: '11.5px', color: 'var(--text-muted)' }}>
                    Habilita Cámara, GPS, Micrófono o Notificaciones según tu dispositivo (solo se muestra una vez).
                  </div>
                </div>
                <button
                  type="button"
                  onClick={dismissOsOnboardingOnce}
                  className="ar-btn ar-btn-sm ar-btn-secondary"
                >
                  Entendido, no volver a mostrar
                </button>
              </div>

              <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(110px, 1fr))', gap: '8px', marginTop: '12px' }}>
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
            </div>
          )}

          {/* Split Login Card: Left = AR CONTROL LOTES Login | Right = Inmobiliaria Registrada */}
          <div
            className="ar-card"
            style={{
              display: 'grid',
              gridTemplateColumns: 'repeat(auto-fit, minmax(290px, 1fr))',
              gap: '24px',
              padding: '26px',
              boxShadow: '0 25px 60px -15px rgba(0, 0, 0, 0.55), 0 0 35px var(--border-glow)'
            }}
          >
            {/* Left Column: Developer Identity + Credentials Form */}
            <div style={{ display: 'flex', flexDirection: 'column', justifyContent: 'center' }}>
              <div style={{ display: 'flex', alignItems: 'center', gap: '12px', marginBottom: '18px' }}>
                <div style={{ padding: '6px 10px', borderRadius: '14px', backgroundColor: '#FFFFFF', border: '1px solid var(--border-subtle)' }}>
                  <img
                    src={devLogoSrc}
                    alt="AR Control Lotes"
                    style={{ height: '38px', width: 'auto', display: 'block', objectFit: 'contain' }}
                  />
                </div>
                <div>
                  <div style={{ fontSize: '11px', textTransform: 'uppercase', letterSpacing: '1.6px', fontWeight: 800, color: 'var(--accent-cyan)' }}>
                    AR CONTROL LOTES · ERP INMOBILIARIO
                  </div>
                  <h1 style={{ fontSize: '22px', fontWeight: 800, letterSpacing: '-0.4px', color: 'var(--text-main)', margin: '2px 0 0 0' }}>
                    Iniciar Sesión
                  </h1>
                </div>
              </div>

              {notice && (
                <div style={{
                  backgroundColor: 'rgba(0, 255, 127, 0.1)',
                  border: '1px solid var(--accent-green)',
                  color: 'var(--accent-green)',
                  fontSize: '12px',
                  padding: '10px 12px',
                  borderRadius: '12px',
                  marginBottom: '14px'
                }}>
                  {notice}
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

              <form onSubmit={handleSubmit} autoComplete="off">
                <div style={{ marginBottom: '14px' }}>
                  <label style={{ display: 'block', fontSize: '12px', fontWeight: 600, color: 'var(--text-muted)', marginBottom: '6px' }}>
                    Correo Electrónico Corporativo
                  </label>
                  <div className="ar-input-mic-row">
                    <input
                      type="email"
                      value={email}
                      onChange={(e) => setEmail(e.target.value)}
                      placeholder="usuario@inmobiliaria.com"
                      className="ar-input"
                      autoComplete="off"
                      required
                    />
                    <VoiceMicButton
                      onTranscript={(txt) => setEmail(txt.replace(/\s+/g, '').toLowerCase())}
                      title="Dictar correo por voz"
                    />
                  </div>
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
                    autoComplete="new-password"
                    required
                  />
                </div>

                <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', flexWrap: 'wrap', gap: '8px', marginBottom: '18px' }}>
                  <label style={{ display: 'flex', alignItems: 'center', gap: '8px', fontSize: '12px', color: 'var(--text-muted)', cursor: 'pointer' }}>
                    <input
                      type="checkbox"
                      checked={rememberMe}
                      onChange={(e) => setRememberMe(e.target.checked)}
                      style={{ accentColor: 'var(--accent-cyan)' }}
                    />
                    Recordar correo
                  </label>
                  <button
                    type="button"
                    onClick={() => {
                      setForgotEmail(email);
                      setForgotResult('');
                      setShowForgotModal(true);
                    }}
                    style={{
                      background: 'none',
                      border: 'none',
                      color: 'var(--accent-purple)',
                      fontSize: '12px',
                      fontWeight: 700,
                      cursor: 'pointer',
                      textDecoration: 'underline'
                    }}
                  >
                    ¿Olvidaste tu contraseña?
                  </button>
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
            </div>

            {/* Right Column: Registered Agency (if configured) + Developer Reference */}
            <div style={{
              backgroundColor: 'var(--bg-surface)',
              borderRadius: '18px',
              border: '1px solid var(--border-subtle)',
              padding: '24px',
              display: 'flex',
              flexDirection: 'column',
              justifyContent: 'space-between',
              gap: '16px'
            }}>
              <div>
                <div style={{ fontSize: '10.5px', fontWeight: 800, color: 'var(--accent-cyan)', textTransform: 'uppercase', letterSpacing: '1.4px', marginBottom: '12px' }}>
                  {hasAgencySetup ? 'Inmobiliaria Registrada' : 'Plataforma Inmobiliaria Integral'}
                </div>

                <div style={{ display: 'flex', alignItems: 'center', gap: '14px', marginBottom: '16px' }}>
                  <div style={{
                    width: '64px',
                    height: '64px',
                    borderRadius: '16px',
                    backgroundColor: '#FFFFFF',
                    border: '2px solid var(--accent-cyan)',
                    padding: '6px',
                    display: 'flex',
                    alignItems: 'center',
                    justifyContent: 'center',
                    flexShrink: 0,
                    overflow: 'hidden'
                  }}>
                    <img
                      src={hasAgencySetup ? agencyLogoSrc : devLogoSrc}
                      alt={agencyName}
                      style={{ maxWidth: '100%', maxHeight: '100%', objectFit: 'contain' }}
                      onError={(e) => {
                        e.currentTarget.src = '/ar_control_lotes_logo.png';
                      }}
                    />
                  </div>
                  <div style={{ minWidth: 0 }}>
                    <h2 style={{ fontSize: '18px', fontWeight: 800, color: 'var(--text-main)', margin: 0 }}>
                      {agencyName}
                    </h2>
                    <div style={{ fontSize: '11.5px', color: 'var(--accent-cyan)', fontWeight: 600, marginTop: '3px' }}>
                      {companySettings?.slogan || 'Control Inmobiliario Inteligente y Trazabilidad Financiera'}
                    </div>
                  </div>
                </div>

                {hasAgencySetup ? (
                  <div style={{
                    display: 'flex',
                    flexDirection: 'column',
                    gap: '7px',
                    fontSize: '12px',
                    color: 'var(--text-muted)',
                    padding: '12px',
                    borderRadius: '12px',
                    backgroundColor: 'var(--bg-input)',
                    border: '1px solid var(--border-subtle)'
                  }}>
                    {companySettings?.city && (
                      <div><strong style={{ color: 'var(--text-main)' }}>Plaza / Ciudad:</strong> {companySettings.city}</div>
                    )}
                    {companySettings?.fiscalAddress && (
                      <div><strong style={{ color: 'var(--text-main)' }}>Domicilio:</strong> {companySettings.fiscalAddress}</div>
                    )}
                    {companySettings?.rfc && (
                      <div><strong style={{ color: 'var(--text-main)' }}>RFC:</strong> {companySettings.rfc}</div>
                    )}
                    {(companySettings?.phone || companySettings?.email) && (
                      <div>
                        <strong style={{ color: 'var(--text-main)' }}>Contacto:</strong>{' '}
                        {[companySettings.phone, companySettings.email].filter(Boolean).join(' · ')}
                      </div>
                    )}
                  </div>
                ) : (
                  <div style={{ display: 'flex', flexDirection: 'column', gap: '10px', fontSize: '12px', color: 'var(--text-muted)' }}>
                    <div style={{ display: 'flex', alignItems: 'center', gap: '8px' }}>
                      <CheckIcon size={14} color="var(--accent-green)" />
                      <span>Control de fraccionamientos, etapas y lotificación visual.</span>
                    </div>
                    <div style={{ display: 'flex', alignItems: 'center', gap: '8px' }}>
                      <CheckIcon size={14} color="var(--accent-green)" />
                      <span>Motor financiero con recálculo moratorio y reestructuración.</span>
                    </div>
                    <div style={{ display: 'flex', alignItems: 'center', gap: '8px' }}>
                      <CheckIcon size={14} color="var(--accent-green)" />
                      <span>Recibos, contratos y convenios Carta/Oficio con firma autógrafa.</span>
                    </div>
                    <div style={{ display: 'flex', alignItems: 'center', gap: '8px' }}>
                      <CheckIcon size={14} color="var(--accent-green)" />
                      <span>Arquitectura Offline-First con sincronización en la Nube.</span>
                    </div>
                  </div>
                )}
              </div>

              {/* Developer & Technical Support Reference */}
              <div style={{
                padding: '12px 14px',
                borderRadius: '14px',
                backgroundColor: 'rgba(0, 245, 255, 0.05)',
                border: '1px solid rgba(0, 245, 255, 0.22)',
                display: 'flex',
                flexDirection: 'column',
                gap: '6px',
                fontSize: '11px',
                color: 'var(--text-main)'
              }}>
                <div style={{ display: 'flex', alignItems: 'center', gap: '7px', fontWeight: 800, color: 'var(--accent-cyan)' }}>
                  <ShieldLockIcon size={14} color="var(--accent-cyan)" />
                  <span>ChrisRey91 / AR CONTROL INTELIGENTE</span>
                </div>
                <div style={{ color: 'var(--text-muted)' }}>
                  Portal Web Oficial:{' '}
                  <a
                    href="https://www.arcontrolinteligente.com"
                    target="_blank"
                    rel="noreferrer"
                    style={{ color: 'var(--accent-cyan)', fontWeight: 700, textDecoration: 'none' }}
                  >
                    www.arcontrolinteligente.com
                  </a>
                </div>
                <div style={{ color: 'var(--text-muted)' }}>
                  Soporte Técnico:{' '}
                  <span style={{ color: 'var(--accent-purple)', fontWeight: 700 }}>
                    soporte@arcontrolinteligente.com
                  </span>
                </div>
              </div>
            </div>
          </div>
        </div>
      </div>

      {/* Modal: Olvidé mi contraseña */}
      {showForgotModal && (
        <div className="ar-modal-backdrop" style={{ zIndex: 10100 }}>
          <div className="ar-card ar-modal-panel" style={{ maxWidth: '460px', padding: '24px', border: '1px solid var(--accent-purple)' }}>
            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '12px' }}>
              <h3 style={{ margin: 0, fontSize: '17px', fontWeight: 800 }}>Recuperación de Contraseña</h3>
              <button type="button" onClick={() => setShowForgotModal(false)} className="ar-btn ar-btn-sm ar-btn-secondary" style={{ width: '34px', padding: 0 }}>
                <XIcon size={17} />
              </button>
            </div>
            <p style={{ fontSize: '12px', color: 'var(--text-muted)', marginBottom: '14px' }}>
              Ingresa tus datos para notificar al Administrador / Super Usuario y autorizar el restablecimiento de tu contraseña.
            </p>
            <form onSubmit={handleSubmitForgot} style={{ display: 'flex', flexDirection: 'column', gap: '10px' }}>
              <input
                type="email"
                required
                className="ar-input"
                placeholder="Tu correo registrado *"
                value={forgotEmail}
                onChange={e => setForgotEmail(e.target.value)}
              />
              <div className="ar-input-mic-row">
                <input
                  type="text"
                  className="ar-input"
                  placeholder="Nombre completo o puesto"
                  value={forgotName}
                  onChange={e => setForgotName(e.target.value)}
                />
                <VoiceMicButton onTranscript={(t) => setForgotName(t)} />
              </div>
              <div className="ar-input-mic-row">
                <input
                  type="text"
                  className="ar-input"
                  placeholder="Motivo o teléfono de contacto (opcional)"
                  value={forgotNotes}
                  onChange={e => setForgotNotes(e.target.value)}
                />
                <VoiceMicButton onTranscript={(t) => setForgotNotes(t)} />
              </div>

              {forgotResult && (
                <div style={{ padding: '10px', borderRadius: '10px', backgroundColor: 'rgba(0, 245, 255, 0.1)', border: '1px solid var(--accent-cyan)', fontSize: '11.5px', color: 'var(--text-main)' }}>
                  {forgotResult}
                </div>
              )}

              <div className="ar-toolbar" style={{ justifyContent: 'flex-end', marginTop: '6px' }}>
                <button type="button" onClick={() => setShowForgotModal(false)} className="ar-btn ar-btn-sm ar-btn-secondary">
                  Cerrar
                </button>
                <button type="submit" disabled={forgotSaving} className="ar-btn ar-btn-sm ar-btn-purple">
                  {forgotSaving && <ActionSpinner size={12} />}
                  Notificar a Administración
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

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
