import React, { useState, useRef } from 'react';
import {
  BuildingIcon,
  ShieldLockIcon,
  CameraIcon,
  CheckIcon,
  AlertCircleIcon,
  XIcon
} from './Icons';
import { ActionSpinner } from './UIPrimitives';
import { DataService } from '../lib/supabaseClient';

export function InitialSetupModal({
  isOpen,
  superUser,
  companySettings,
  onComplete
}) {
  const [currentStep, setCurrentStep] = useState(1);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState('');

  // Step 1: Inmobiliaria
  const [agency, setAgency] = useState({
    name: (companySettings?.name && companySettings.name !== 'AR CONTROL INTELIGENTE') ? companySettings.name : '',
    slogan: companySettings?.slogan || '',
    rfc: companySettings?.rfc || '',
    fiscalAddress: companySettings?.fiscalAddress || '',
    phone: companySettings?.phone || '',
    email: companySettings?.email || '',
    institutionalEmail: companySettings?.institutionalEmail || '',
    website: companySettings?.website || '',
    logoUrl: companySettings?.logoUrl || '/app_logo_action.png',
    useOfficialLogo: false
  });

  // Step 2: Administrador Principal
  const [admin, setAdmin] = useState({
    fullName: '',
    email: '',
    username: '',
    phone: '',
    address: '',
    password: '',
    avatarUrl: ''
  });

  // Camera states for logo / avatar capture
  const [cameraActive, setCameraActive] = useState(null); // 'logo' | 'avatar' | null
  const [cameraError, setCameraError] = useState('');
  const videoRef = useRef(null);
  const streamRef = useRef(null);

  if (!isOpen) return null;

  const startCamera = async (target) => {
    setCameraError('');
    if (!navigator.mediaDevices?.getUserMedia) {
      setCameraError('Tu navegador o dispositivo no expone acceso a cámara. Puedes subir una foto o archivo desde tu galería.');
      return;
    }
    try {
      const stream = await navigator.mediaDevices.getUserMedia({
        video: { facingMode: target === 'logo' ? 'environment' : 'user', width: { ideal: 640 }, height: { ideal: 640 } },
        audio: false
      });
      streamRef.current = stream;
      setCameraActive(target);
      setTimeout(() => {
        if (videoRef.current) {
          videoRef.current.srcObject = stream;
          videoRef.current.play().catch(() => {});
        }
      }, 100);
    } catch (err) {
      setCameraError('No se pudo acceder a la cámara (permiso denegado o dispositivo ocupado). Puedes seleccionar una imagen desde archivos.');
    }
  };

  const stopCamera = () => {
    if (streamRef.current) {
      streamRef.current.getTracks().forEach(t => t.stop());
      streamRef.current = null;
    }
    setCameraActive(null);
  };

  const capturePhoto = (target) => {
    if (!videoRef.current) return;
    try {
      const video = videoRef.current;
      const canvas = document.createElement('canvas');
      const size = Math.min(video.videoWidth || 480, video.videoHeight || 480);
      canvas.width = size;
      canvas.height = size;
      const ctx = canvas.getContext('2d');
      const startX = (video.videoWidth - size) / 2;
      const startY = (video.videoHeight - size) / 2;
      ctx.drawImage(video, startX, startY, size, size, 0, 0, size, size);
      const dataUrl = canvas.toDataURL('image/jpeg', 0.88);
      if (target === 'logo') {
        setAgency(prev => ({ ...prev, logoUrl: dataUrl, useOfficialLogo: false }));
      } else {
        setAdmin(prev => ({ ...prev, avatarUrl: dataUrl }));
      }
    } finally {
      stopCamera();
    }
  };

  const handleFileUpload = (e, target) => {
    const file = e.target.files?.[0];
    if (!file || typeof FileReader === 'undefined') return;
    const reader = new FileReader();
    reader.onload = () => {
      if (typeof reader.result === 'string') {
        if (target === 'logo') {
          setAgency(prev => ({ ...prev, logoUrl: reader.result, useOfficialLogo: false }));
        } else {
          setAdmin(prev => ({ ...prev, avatarUrl: reader.result }));
        }
      }
    };
    reader.readAsDataURL(file);
  };

  const handleNextToStep2 = (e) => {
    e.preventDefault();
    setError('');
    if (!agency.name.trim()) {
      setError('Por favor ingresa el Nombre Comercial o Razón Social de la inmobiliaria.');
      return;
    }
    setCurrentStep(2);
  };

  const handleSaveInitialSetup = async (e) => {
    e.preventDefault();
    setError('');
    if (!admin.fullName.trim() || !admin.email.trim() || admin.password.length < 6) {
      setError('Completa los datos del Administrador Principal: nombre completo, correo y contraseña mínima de 6 caracteres.');
      return;
    }

    setSaving(true);
    try {
      const res = await DataService.completeInitialSetupWizard({
        agencySettings: {
          ...agency,
          name: agency.name.trim(),
          slogan: agency.slogan.trim(),
          rfc: agency.rfc.trim().toUpperCase(),
          fiscalAddress: agency.fiscalAddress.trim(),
          phone: agency.phone.trim(),
          email: agency.email.trim(),
          institutionalEmail: agency.institutionalEmail.trim(),
          website: agency.website.trim(),
          logoUrl: agency.logoUrl || '/app_logo_action.png',
          setupCompleted: true
        },
        adminData: {
          fullName: admin.fullName.trim(),
          email: admin.email.trim().toLowerCase(),
          username: admin.username.trim() || admin.email.trim().toLowerCase().split('@')[0],
          phone: admin.phone.trim(),
          address: admin.address.trim(),
          password: admin.password,
          avatarUrl: admin.avatarUrl
        },
        superUser
      });

      if (!res.success) {
        setError(res.error || 'Error al guardar la configuración inicial.');
        return;
      }

      onComplete({
        companySettings: res.companySettings,
        adminUser: res.adminUser
      });
    } catch (err) {
      setError(err.message || 'Error inesperado al conectar con el servidor.');
    } finally {
      setSaving(false);
    }
  };

  return (
    <div
      style={{
        position: 'fixed',
        inset: 0,
        zIndex: 99999,
        backgroundColor: 'rgba(3, 7, 18, 0.94)',
        backdropFilter: 'blur(10px)',
        display: 'flex',
        alignItems: 'center',
        justifyContent: 'center',
        padding: '16px',
        overflowY: 'auto'
      }}
    >
      <div
        className="ar-card"
        style={{
          width: '100%',
          maxWidth: '680px',
          padding: '28px',
          borderRadius: '24px',
          border: '1px solid var(--accent-cyan)',
          boxShadow: '0 25px 65px rgba(0, 0, 0, 0.85), 0 0 35px rgba(0, 245, 255, 0.25)',
          backgroundColor: '#0B0F19'
        }}
      >
        {/* Header institucional */}
        <div style={{ display: 'flex', alignItems: 'center', gap: '14px', marginBottom: '20px' }}>
          <div
            style={{
              width: '50px',
              height: '50px',
              borderRadius: '16px',
              backgroundColor: 'rgba(0, 245, 255, 0.12)',
              border: '1px solid var(--accent-cyan)',
              display: 'flex',
              alignItems: 'center',
              justifyContent: 'center',
              flexShrink: 0
            }}
          >
            {currentStep === 1 ? (
              <BuildingIcon size={26} color="var(--accent-cyan)" />
            ) : (
              <ShieldLockIcon size={26} color="var(--accent-purple)" />
            )}
          </div>
          <div style={{ minWidth: 0, flex: 1 }}>
            <div style={{ fontSize: '10.5px', fontWeight: 800, color: 'var(--accent-cyan)', textTransform: 'uppercase', letterSpacing: '1.4px' }}>
              Configuración Inicial Requerida · Acceso Super Usuario
            </div>
            <h2 style={{ fontSize: '20px', fontWeight: 800, margin: '2px 0 0 0', color: '#F9FAFB' }}>
              {currentStep === 1 ? 'Paso 1: Datos Oficiales de la Inmobiliaria' : 'Paso 2: Registro del Administrador Principal'}
            </h2>
          </div>
        </div>

        {/* Step Tabs indicator */}
        <div style={{ display: 'flex', gap: '8px', marginBottom: '18px' }}>
          <div
            style={{
              flex: 1,
              height: '5px',
              borderRadius: '999px',
              backgroundColor: 'var(--accent-cyan)',
              transition: 'all 0.3s'
            }}
          />
          <div
            style={{
              flex: 1,
              height: '5px',
              borderRadius: '999px',
              backgroundColor: currentStep === 2 ? 'var(--accent-purple)' : 'rgba(255, 255, 255, 0.12)',
              transition: 'all 0.3s'
            }}
          />
        </div>

        {error && (
          <div
            style={{
              display: 'flex',
              alignItems: 'center',
              gap: '10px',
              padding: '12px 14px',
              borderRadius: '12px',
              backgroundColor: 'rgba(255, 51, 102, 0.12)',
              border: '1px solid var(--accent-rose)',
              color: 'var(--accent-rose)',
              fontSize: '12px',
              marginBottom: '16px'
            }}
          >
            <AlertCircleIcon size={16} color="var(--accent-rose)" />
            <span>{error}</span>
          </div>
        )}

        {cameraError && (
          <div
            style={{
              padding: '10px 12px',
              borderRadius: '10px',
              backgroundColor: 'rgba(249, 115, 22, 0.12)',
              border: '1px solid var(--accent-orange)',
              color: 'var(--accent-orange)',
              fontSize: '12px',
              marginBottom: '14px'
            }}
          >
            {cameraError}
          </div>
        )}

        {/* Modal de Cámara en vivo con encuadre */}
        {cameraActive && (
          <div
            style={{
              marginBottom: '18px',
              padding: '16px',
              borderRadius: '16px',
              backgroundColor: '#030712',
              border: '1px solid var(--accent-cyan)',
              display: 'flex',
              flexDirection: 'column',
              alignItems: 'center',
              gap: '12px'
            }}
          >
            <div style={{ fontSize: '12px', fontWeight: 700, color: 'var(--accent-cyan)' }}>
              Encuadre de {cameraActive === 'logo' ? 'Logotipo de Inmobiliaria' : 'Avatar del Administrador'}
            </div>
            <div
              style={{
                width: '260px',
                height: '260px',
                borderRadius: cameraActive === 'avatar' ? '50%' : '16px',
                overflow: 'hidden',
                border: '2px dashed var(--accent-cyan)',
                position: 'relative',
                backgroundColor: '#000'
              }}
            >
              <video
                ref={videoRef}
                autoPlay
                playsInline
                muted
                style={{ width: '100%', height: '100%', objectFit: 'cover' }}
              />
            </div>
            <div style={{ display: 'flex', gap: '10px' }}>
              <button
                type="button"
                onClick={() => capturePhoto(cameraActive)}
                className="ar-btn ar-btn-sm ar-btn-primary"
              >
                <CameraIcon size={14} /> Capturar Foto
              </button>
              <button
                type="button"
                onClick={stopCamera}
                className="ar-btn ar-btn-sm ar-btn-secondary"
              >
                Cancelar
              </button>
            </div>
          </div>
        )}

        {/* STEP 1: Inmobiliaria */}
        {currentStep === 1 && (
          <form onSubmit={handleNextToStep2} style={{ display: 'flex', flexDirection: 'column', gap: '12px' }}>
            <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(240px, 1fr))', gap: '12px' }}>
              <div>
                <label style={{ fontSize: '11px', fontWeight: 700, color: 'var(--text-muted)', display: 'block', marginBottom: '4px' }}>
                  Nombre Comercial o Razón Social *
                </label>
                <input
                  type="text"
                  required
                  className="ar-input"
                  placeholder="Ej. Inmobiliaria Costa Dorada"
                  value={agency.name}
                  onChange={e => setAgency(p => ({ ...p, name: e.target.value }))}
                />
              </div>

              <div>
                <label style={{ fontSize: '11px', fontWeight: 700, color: 'var(--text-muted)', display: 'block', marginBottom: '4px' }}>
                  RFC (opcional)
                </label>
                <input
                  type="text"
                  className="ar-input"
                  placeholder="Ej. ICD240101XYZ"
                  value={agency.rfc}
                  onChange={e => setAgency(p => ({ ...p, rfc: e.target.value.toUpperCase() }))}
                />
              </div>
            </div>

            <div>
              <label style={{ fontSize: '11px', fontWeight: 700, color: 'var(--text-muted)', display: 'block', marginBottom: '4px' }}>
                Dirección Oficial de la Inmobiliaria
              </label>
              <input
                type="text"
                className="ar-input"
                placeholder="Salida a Acaponeta, Boulevard Tecuala, Nayarit"
                value={agency.fiscalAddress}
                onChange={e => setAgency(p => ({ ...p, fiscalAddress: e.target.value }))}
              />
            </div>

            <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(180px, 1fr))', gap: '12px' }}>
              <div>
                <label style={{ fontSize: '11px', fontWeight: 700, color: 'var(--text-muted)', display: 'block', marginBottom: '4px' }}>
                  Teléfono Comercial
                </label>
                <input
                  type="text"
                  className="ar-input"
                  placeholder="389 123 4567"
                  value={agency.phone}
                  onChange={e => setAgency(p => ({ ...p, phone: e.target.value }))}
                />
              </div>

              <div>
                <label style={{ fontSize: '11px', fontWeight: 700, color: 'var(--text-muted)', display: 'block', marginBottom: '4px' }}>
                  Correo Comercial
                </label>
                <input
                  type="email"
                  className="ar-input"
                  placeholder="ventas@inmobiliaria.com"
                  value={agency.email}
                  onChange={e => setAgency(p => ({ ...p, email: e.target.value }))}
                />
              </div>

              <div>
                <label style={{ fontSize: '11px', fontWeight: 700, color: 'var(--text-muted)', display: 'block', marginBottom: '4px' }}>
                  Correo Institucional (Respaldo)
                </label>
                <input
                  type="email"
                  className="ar-input"
                  placeholder="direccion@inmobiliaria.com"
                  value={agency.institutionalEmail}
                  onChange={e => setAgency(p => ({ ...p, institutionalEmail: e.target.value }))}
                />
              </div>

              <div>
                <label style={{ fontSize: '11px', fontWeight: 700, color: 'var(--text-muted)', display: 'block', marginBottom: '4px' }}>
                  Sitio Web Oficial
                </label>
                <input
                  type="text"
                  className="ar-input"
                  placeholder="https://www.inmobiliaria.com"
                  value={agency.website}
                  onChange={e => setAgency(p => ({ ...p, website: e.target.value }))}
                />
              </div>
            </div>

            <div>
              <label style={{ fontSize: '11px', fontWeight: 700, color: 'var(--text-muted)', display: 'block', marginBottom: '4px' }}>
                Eslogan Institucional
              </label>
              <input
                type="text"
                className="ar-input"
                placeholder="Tu patrimonio en las mejores manos"
                value={agency.slogan}
                onChange={e => setAgency(p => ({ ...p, slogan: e.target.value }))}
              />
            </div>

            {/* Logotipo */}
            <div style={{ marginTop: '6px' }}>
              <label style={{ fontSize: '11px', fontWeight: 700, color: 'var(--accent-cyan)', display: 'block', marginBottom: '6px' }}>
                Logotipo de la Inmobiliaria (Login, Recibos y Contratos)
              </label>
              <div style={{ display: 'flex', alignItems: 'center', gap: '14px', flexWrap: 'wrap' }}>
                <div
                  style={{
                    width: '64px',
                    height: '64px',
                    borderRadius: '14px',
                    backgroundColor: '#FFFFFF',
                    border: '1px solid var(--accent-cyan)',
                    display: 'flex',
                    alignItems: 'center',
                    justifyContent: 'center',
                    overflow: 'hidden',
                    flexShrink: 0
                  }}
                >
                  <img
                    src={agency.logoUrl || '/app_logo_action.png'}
                    alt="Logo preview"
                    style={{ maxWidth: '100%', maxHeight: '100%', objectFit: 'contain' }}
                    onError={(e) => { e.currentTarget.src = '/app_logo_action.png'; }}
                  />
                </div>
                <div style={{ display: 'flex', gap: '8px', flexWrap: 'wrap' }}>
                  <label className="ar-btn ar-btn-sm ar-btn-outline-cyan" style={{ cursor: 'pointer' }}>
                    Subir Archivo / Foto
                    <input
                      type="file"
                      accept="image/*"
                      style={{ display: 'none' }}
                      onChange={e => handleFileUpload(e, 'logo')}
                    />
                  </label>
                  <button
                    type="button"
                    onClick={() => startCamera('logo')}
                    className="ar-btn ar-btn-sm ar-btn-outline-purple"
                  >
                    <CameraIcon size={14} /> Tomar Foto con Cámara
                  </button>
                </div>
              </div>
            </div>

            <div style={{ display: 'flex', justifyContent: 'flex-end', marginTop: '16px' }}>
              <button type="submit" className="ar-btn ar-btn-primary" style={{ padding: '12px 24px' }}>
                Siguiente: Registrar Administrador Principal &rarr;
              </button>
            </div>
          </form>
        )}

        {/* STEP 2: Administrador Principal */}
        {currentStep === 2 && (
          <form onSubmit={handleSaveInitialSetup} style={{ display: 'flex', flexDirection: 'column', gap: '12px' }}>
            <div style={{ padding: '10px 12px', borderRadius: '12px', backgroundColor: 'rgba(176, 38, 255, 0.08)', border: '1px solid rgba(176, 38, 255, 0.3)', fontSize: '11.5px', color: '#E2E8F0' }}>
              El <strong>Administrador Principal</strong> tendrá control total del sistema (gestión de personal, roles, planos, finanzas y respaldos). La cuenta del <strong>Super Usuario</strong> mantendrá su soporte invisible en bitácora.
            </div>

            <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(240px, 1fr))', gap: '12px' }}>
              <div>
                <label style={{ fontSize: '11px', fontWeight: 700, color: 'var(--text-muted)', display: 'block', marginBottom: '4px' }}>
                  Nombre Completo del Administrador *
                </label>
                <input
                  type="text"
                  required
                  className="ar-input"
                  placeholder="Ej. Ing. Roberto Mendoza"
                  value={admin.fullName}
                  onChange={e => setAdmin(p => ({ ...p, fullName: e.target.value }))}
                />
              </div>

              <div>
                <label style={{ fontSize: '11px', fontWeight: 700, color: 'var(--text-muted)', display: 'block', marginBottom: '4px' }}>
                  Correo Electrónico de Acceso *
                </label>
                <input
                  type="email"
                  required
                  className="ar-input"
                  placeholder="admin@inmobiliaria.com"
                  value={admin.email}
                  onChange={e => setAdmin(p => ({ ...p, email: e.target.value }))}
                />
              </div>
            </div>

            <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(180px, 1fr))', gap: '12px' }}>
              <div>
                <label style={{ fontSize: '11px', fontWeight: 700, color: 'var(--text-muted)', display: 'block', marginBottom: '4px' }}>
                  Usuario / Alias (opcional)
                </label>
                <input
                  type="text"
                  className="ar-input"
                  placeholder="admin.roberto"
                  value={admin.username}
                  onChange={e => setAdmin(p => ({ ...p, username: e.target.value }))}
                />
              </div>

              <div>
                <label style={{ fontSize: '11px', fontWeight: 700, color: 'var(--text-muted)', display: 'block', marginBottom: '4px' }}>
                  Teléfono de Contacto
                </label>
                <input
                  type="text"
                  className="ar-input"
                  placeholder="389 987 6543"
                  value={admin.phone}
                  onChange={e => setAdmin(p => ({ ...p, phone: e.target.value }))}
                />
              </div>

              <div>
                <label style={{ fontSize: '11px', fontWeight: 700, color: 'var(--text-muted)', display: 'block', marginBottom: '4px' }}>
                  Contraseña de Acceso * (mín. 6)
                </label>
                <input
                  type="password"
                  required
                  minLength={6}
                  className="ar-input"
                  placeholder="••••••••••••"
                  value={admin.password}
                  onChange={e => setAdmin(p => ({ ...p, password: e.target.value }))}
                />
              </div>
            </div>

            <div>
              <label style={{ fontSize: '11px', fontWeight: 700, color: 'var(--text-muted)', display: 'block', marginBottom: '4px' }}>
                Dirección Personal / Comercial
              </label>
              <input
                type="text"
                className="ar-input"
                placeholder="Salida a Acaponeta, Boulevard Tecuala, Nayarit"
                value={admin.address}
                onChange={e => setAdmin(p => ({ ...p, address: e.target.value }))}
              />
            </div>

            {/* Avatar */}
            <div style={{ marginTop: '6px' }}>
              <label style={{ fontSize: '11px', fontWeight: 700, color: 'var(--accent-purple)', display: 'block', marginBottom: '6px' }}>
                Avatar o Fotografía de Perfil (opcional)
              </label>
              <div style={{ display: 'flex', alignItems: 'center', gap: '14px', flexWrap: 'wrap' }}>
                <div
                  style={{
                    width: '56px',
                    height: '56px',
                    borderRadius: '50%',
                    backgroundColor: 'rgba(176, 38, 255, 0.15)',
                    border: '1.5px solid var(--accent-purple)',
                    display: 'flex',
                    alignItems: 'center',
                    justifyContent: 'center',
                    overflow: 'hidden',
                    flexShrink: 0
                  }}
                >
                  {admin.avatarUrl ? (
                    <img
                      src={admin.avatarUrl}
                      alt="Avatar"
                      style={{ width: '100%', height: '100%', objectFit: 'cover' }}
                    />
                  ) : (
                    <span style={{ fontSize: '16px', fontWeight: 800, color: 'var(--accent-purple)' }}>
                      {(admin.fullName || 'AD').slice(0, 2).toUpperCase()}
                    </span>
                  )}
                </div>
                <div style={{ display: 'flex', gap: '8px', flexWrap: 'wrap' }}>
                  <label className="ar-btn ar-btn-sm ar-btn-outline-purple" style={{ cursor: 'pointer' }}>
                    Subir Foto
                    <input
                      type="file"
                      accept="image/*"
                      style={{ display: 'none' }}
                      onChange={e => handleFileUpload(e, 'avatar')}
                    />
                  </label>
                  <button
                    type="button"
                    onClick={() => startCamera('avatar')}
                    className="ar-btn ar-btn-sm ar-btn-outline-cyan"
                  >
                    <CameraIcon size={14} /> Tomar con Cámara
                  </button>
                </div>
              </div>
            </div>

            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginTop: '16px' }}>
              <button
                type="button"
                onClick={() => { setError(''); setCurrentStep(1); }}
                className="ar-btn ar-btn-secondary"
              >
                &larr; Volver al Paso 1
              </button>
              <button
                type="submit"
                disabled={saving}
                className="ar-btn ar-btn-primary"
                style={{ padding: '12px 24px' }}
              >
                {saving && <ActionSpinner size={14} />}
                Guardar Configuración y Continuar
              </button>
            </div>
          </form>
        )}
      </div>
    </div>
  );
}
