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
  getOsPermissionHelp,
  hasPromptedOsPermissions,
  markOsPermissionsPrompted
} from '../lib/pwaInstall';

const PERM_STORAGE_KEY = 'ar_web_permissions_state_v2';

export default function Login({
  onLoginSuccess,
  companySettings,
  onSaveCompanySettings,
  connectionStatus
}) {
  const [email, setEmail] = useState(() => {
    try { return localStorage.getItem('ar_last_login_email') || ''; } catch { return ''; }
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

  // First-run Setup Wizard modal (Inmobiliaria + SuperAdmin)
  const [showSetupModal, setShowSetupModal] = useState(() => Boolean(companySettings && companySettings.setupCompleted === false));
  const [setupAgency, setSetupAgency] = useState({
    name: companySettings?.name || '',
    rfc: companySettings?.rfc || '',
    fiscalAddress: companySettings?.fiscalAddress || '',
    phone: companySettings?.phone || '',
    email: companySettings?.email || '',
    institutionalEmail: companySettings?.institutionalEmail || '',
    website: companySettings?.website || '',
    slogan: companySettings?.slogan || '',
    logoUrl: companySettings?.logoUrl || '/app_logo_action.png',
    useOfficialLogo: companySettings?.useOfficialLogo ?? true
  });
  const [setupAdmin, setSetupAdmin] = useState({
    fullName: '',
    email: '',
    username: '',
    phone: '',
    password: ''
  });
  const [setupError, setSetupError] = useState('');
  const [setupSaving, setSetupSaving] = useState(false);
  const cameraInputRef = useRef(null);

  const { canNativeInstall, isStandalone, osInfo, promptInstall } = usePwaInstall();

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

  const handleAgencyLogoUpload = (file) => {
    if (!file || typeof FileReader === 'undefined') return;
    const reader = new FileReader();
    reader.onload = () => {
      if (typeof reader.result === 'string') {
        setSetupAgency(prev => ({ ...prev, logoUrl: reader.result, useOfficialLogo: false }));
      }
    };
    reader.readAsDataURL(file);
  };

  const handleCompleteWizard = async (e) => {
    e.preventDefault();
    setSetupError('');
    if (!setupAgency.name.trim()) {
      setSetupError('Ingresa el nombre oficial de la inmobiliaria.');
      return;
    }
    if (!setupAdmin.fullName.trim() || !setupAdmin.email.trim() || setupAdmin.password.length < 6) {
      setSetupError('Completa los datos del Administrador Principal (nombre, correo y contraseña mínima de 6 caracteres).');
      return;
    }
    setSetupSaving(true);
    try {
      await DataService.registerUserByGovernance({
        actorUser: { role: 'SUPERADMIN' },
        fullName: setupAdmin.fullName,
        email: setupAdmin.email,
        username: setupAdmin.username || setupAdmin.email.split('@')[0],
        phone: setupAdmin.phone,
        roleCode: 'ADMINISTRADOR',
        password: setupAdmin.password
      });
      if (onSaveCompanySettings) {
        onSaveCompanySettings({
          ...(companySettings || {}),
          ...setupAgency,
          setupCompleted: true
        });
      }
      setEmail(setupAdmin.email.trim());
      setShowSetupModal(false);
      setNotice('Configuración inicial de Inmobiliaria y Administrador Principal completada con éxito.');
    } catch (err) {
      setSetupError(err.message || 'Error al registrar el Administrador Principal.');
    } finally {
      setSetupSaving(false);
    }
  };

  const isOnline = connectionStatus?.online !== false;
  const devLogoSrc = '/app_logo_action.png';
  const agencyLogoSrc = companySettings?.useOfficialLogo === false && companySettings?.logoUrl
    ? companySettings.logoUrl
    : '/app_logo_action.png';
  const agencyName = companySettings?.name || 'AR CONTROL INTELIGENTE';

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
              src={devLogoSrc}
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
            <div style={{ fontSize: '10px', color: 'var(--accent-cyan)', fontWeight: 700 }}>ERP INMOBILIARIO</div>
          </div>
        </div>

        <div style={{ display: 'flex', alignItems: 'center', gap: '8px', flexWrap: 'wrap' }}>
          <button
            type="button"
            onClick={() => setShowSetupModal(true)}
            className="ar-btn ar-btn-sm ar-btn-outline-purple"
          >
            <BuildingIcon size={14} /> Configurar Inmobiliaria
          </button>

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
            {isOnline ? 'Nube Activa' : 'Modo Local'}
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

            {/* Right Column: Registered Inmobiliaria Identity */}
            <div style={{
              backgroundColor: 'var(--bg-surface)',
              borderRadius: '18px',
              border: '1px solid var(--border-subtle)',
              padding: '22px',
              display: 'flex',
              flexDirection: 'column',
              justifyContent: 'space-between',
              gap: '14px'
            }}>
              <div>
                <div style={{ fontSize: '10.5px', fontWeight: 800, color: 'var(--accent-purple)', textTransform: 'uppercase', letterSpacing: '1.2px', marginBottom: '10px' }}>
                  Inmobiliaria Registrada · Acceso Autorizado
                </div>

                <div style={{ display: 'flex', alignItems: 'center', gap: '14px', marginBottom: '14px' }}>
                  <div style={{
                    width: '68px',
                    height: '68px',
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
                      src={agencyLogoSrc}
                      alt={agencyName}
                      style={{ maxWidth: '100%', maxHeight: '100%', objectFit: 'contain' }}
                      onError={(e) => {
                        if (e.currentTarget.dataset.fallbackDone) return;
                        e.currentTarget.dataset.fallbackDone = '1';
                        e.currentTarget.src = '/ar_control_lotes_logo.png';
                      }}
                    />
                  </div>
                  <div style={{ minWidth: 0 }}>
                    <h2 style={{ fontSize: '17px', fontWeight: 800, color: 'var(--text-main)', margin: 0 }}>
                      {agencyName}
                    </h2>
                    {companySettings?.slogan && (
                      <div style={{ fontSize: '11.5px', color: 'var(--accent-cyan)', fontWeight: 600, marginTop: '3px' }}>
                        {companySettings.slogan}
                      </div>
                    )}
                  </div>
                </div>

                <div style={{ display: 'flex', flexDirection: 'column', gap: '6px', fontSize: '12px', color: 'var(--text-muted)' }}>
                  <div><strong style={{ color: 'var(--text-main)' }}>RFC:</strong> {companySettings?.rfc || 'Sin especificar'}</div>
                  <div><strong style={{ color: 'var(--text-main)' }}>Dirección:</strong> {companySettings?.fiscalAddress || 'Sin dirección configurada'}</div>
                  {companySettings?.phone && (
                    <div><strong style={{ color: 'var(--text-main)' }}>Teléfono:</strong> {companySettings.phone}</div>
                  )}
                  {(companySettings?.email || companySettings?.institutionalEmail) && (
                    <div><strong style={{ color: 'var(--text-main)' }}>Correo:</strong> {companySettings.email || companySettings.institutionalEmail}</div>
                  )}
                  {companySettings?.website && (
                    <div><strong style={{ color: 'var(--text-main)' }}>Sitio Web:</strong> {companySettings.website}</div>
                  )}
                </div>
              </div>

              <div style={{
                padding: '10px 12px',
                borderRadius: '12px',
                backgroundColor: 'rgba(0, 245, 255, 0.07)',
                border: '1px solid rgba(0, 245, 255, 0.25)',
                fontSize: '11.5px',
                color: 'var(--text-main)',
                display: 'flex',
                alignItems: 'center',
                gap: '8px'
              }}>
                <ShieldLockIcon size={16} color="var(--accent-cyan)" />
                <span>
                  Inicio de sesión exclusivo para colaboradores de <strong>{agencyName}</strong>.
                </span>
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

      {/* Modal: Setup Inicial Inmobiliaria + Super Usuario */}
      {showSetupModal && (
        <div className="ar-modal-backdrop" style={{ zIndex: 10200 }}>
          <div className="ar-card ar-modal-panel" style={{ maxWidth: '640px', padding: '24px', border: '1px solid var(--accent-cyan)' }}>
            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '12px' }}>
              <div>
                <div style={{ fontSize: '10.5px', fontWeight: 800, color: 'var(--accent-cyan)', textTransform: 'uppercase' }}>
                  Asistente de Arranque Inicial
                </div>
                <h3 style={{ margin: 0, fontSize: '18px', fontWeight: 800 }}>Registrar Inmobiliaria y Super Usuario</h3>
              </div>
              <button type="button" onClick={() => setShowSetupModal(false)} className="ar-btn ar-btn-sm ar-btn-secondary" style={{ width: '34px', padding: 0 }}>
                <XIcon size={17} />
              </button>
            </div>

            {setupError && (
              <div style={{ padding: '10px', borderRadius: '10px', backgroundColor: 'rgba(255,51,102,0.12)', border: '1px solid var(--accent-rose)', color: 'var(--accent-rose)', fontSize: '12px', marginBottom: '12px' }}>
                {setupError}
              </div>
            )}

            <form onSubmit={handleCompleteWizard} style={{ display: 'flex', flexDirection: 'column', gap: '12px' }}>
              <div style={{ fontSize: '12px', fontWeight: 800, color: 'var(--accent-purple)' }}>1. Datos de la Inmobiliaria</div>
              <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(220px, 1fr))', gap: '10px' }}>
                <input type="text" required className="ar-input" placeholder="Nombre o Razón Social *" value={setupAgency.name} onChange={e => setSetupAgency(p => ({ ...p, name: e.target.value }))} />
                <input type="text" className="ar-input" placeholder="RFC (opcional)" value={setupAgency.rfc} onChange={e => setSetupAgency(p => ({ ...p, rfc: e.target.value.toUpperCase() }))} />
                <input type="text" className="ar-input" placeholder="Teléfono (opcional)" value={setupAgency.phone} onChange={e => setSetupAgency(p => ({ ...p, phone: e.target.value }))} />
                <input type="email" className="ar-input" placeholder="Correo comercial (opcional)" value={setupAgency.email} onChange={e => setSetupAgency(p => ({ ...p, email: e.target.value }))} />
                <input type="email" className="ar-input" placeholder="Correo institucional de respaldo (opcional)" value={setupAgency.institutionalEmail} onChange={e => setSetupAgency(p => ({ ...p, institutionalEmail: e.target.value }))} />
                <input type="text" className="ar-input" placeholder="Sitio web (opcional)" value={setupAgency.website} onChange={e => setSetupAgency(p => ({ ...p, website: e.target.value }))} />
              </div>
              <input type="text" className="ar-input" placeholder="Salida a Acaponeta, Boulevard Tecuala, Nayarit (opcional)" value={setupAgency.fiscalAddress} onChange={e => setSetupAgency(p => ({ ...p, fiscalAddress: e.target.value }))} />
              <input type="text" className="ar-input" placeholder="Slogan institucional (opcional)" value={setupAgency.slogan} onChange={e => setSetupAgency(p => ({ ...p, slogan: e.target.value }))} />

              <div className="ar-toolbar">
                <label className="ar-btn ar-btn-sm ar-btn-outline-cyan" style={{ cursor: 'pointer' }}>
                  Subir Logo (Archivo)
                  <input type="file" accept="image/*" style={{ display: 'none' }} onChange={e => handleAgencyLogoUpload(e.target.files?.[0])} />
                </label>
                <button type="button" onClick={() => cameraInputRef.current?.click()} className="ar-btn ar-btn-sm ar-btn-outline-purple">
                  <CameraIcon size={14} /> Capturar Logo con Cámara
                </button>
                <input
                  ref={cameraInputRef}
                  type="file"
                  accept="image/*"
                  capture="environment"
                  style={{ display: 'none' }}
                  onChange={e => handleAgencyLogoUpload(e.target.files?.[0])}
                />
              </div>

              <div style={{ fontSize: '12px', fontWeight: 800, color: 'var(--accent-cyan)', marginTop: '6px' }}>2. Administrador Principal de la Inmobiliaria</div>
              <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(200px, 1fr))', gap: '10px' }}>
                <input type="text" required className="ar-input" placeholder="Nombre completo *" value={setupAdmin.fullName} onChange={e => setSetupAdmin(p => ({ ...p, fullName: e.target.value }))} />
                <input type="email" required className="ar-input" placeholder="Correo de acceso *" value={setupAdmin.email} onChange={e => setSetupAdmin(p => ({ ...p, email: e.target.value }))} />
                <input type="text" className="ar-input" placeholder="Usuario / Alias (opcional)" value={setupAdmin.username} onChange={e => setSetupAdmin(p => ({ ...p, username: e.target.value }))} />
                <input type="text" className="ar-input" placeholder="Teléfono (opcional)" value={setupAdmin.phone} onChange={e => setSetupAdmin(p => ({ ...p, phone: e.target.value }))} />
                <input type="password" required minLength={6} className="ar-input" placeholder="Contraseña (mín. 6 caracteres) *" value={setupAdmin.password} onChange={e => setSetupAdmin(p => ({ ...p, password: e.target.value }))} />
              </div>

              <div className="ar-toolbar" style={{ justifyContent: 'flex-end', marginTop: '8px' }}>
                <button type="submit" disabled={setupSaving} className="ar-btn ar-btn-sm ar-btn-primary">
                  {setupSaving && <ActionSpinner size={12} />}
                  Guardar Configuración Inicial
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
