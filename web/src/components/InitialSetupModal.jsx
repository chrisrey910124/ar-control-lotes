import React, { useState } from 'react';
import { BuildingIcon, ShieldLockIcon, CheckCircleIcon, CameraIcon, PaperclipIcon } from './Icons';
import { ActionSpinner } from './UIPrimitives';
import { CameraCaptureModal } from './CameraCaptureModal';
import { DataService } from '../lib/supabaseClient';

const OFFICIAL_LOGO = '/app_logo_action.png';
const ADDRESS_PLACEHOLDER = 'Salida a Acaponeta, Boulevard Tecuala, Nayarit';

export function InitialSetupModal({
  isOpen,
  superUser,
  companySettings,
  onComplete
}) {
  const [step, setStep] = useState(1);
  const [saving, setSaving] = useState(false);
  const [errorMsg, setErrorMsg] = useState('');
  const [cameraTarget, setCameraTarget] = useState(null); // 'logo' | 'avatar' | null

  const [agency, setAgency] = useState({
    name: companySettings?.name && companySettings.name !== 'AR CONTROL INTELIGENTE' ? companySettings.name : '',
    city: companySettings?.city || '',
    fiscalAddress: companySettings?.fiscalAddress || '',
    rfc: companySettings?.rfc || '',
    phone: companySettings?.phone || '',
    email: companySettings?.email || '',
    slogan: companySettings?.slogan || 'Control Inmobiliario Inteligente y Trazabilidad Financiera',
    useOfficialLogo: companySettings?.useOfficialLogo !== false,
    logoUrl: companySettings?.logoUrl || OFFICIAL_LOGO
  });

  const [adminData, setAdminData] = useState({
    fullName: '',
    email: '',
    password: '',
    username: '',
    personalEmail: '',
    businessPhone: '',
    personalPhone: '',
    address: '',
    importantDates: '',
    avatarUrl: ''
  });

  if (!isOpen) return null;

  const handleImageFile = (e, target) => {
    const file = e.target.files?.[0];
    if (!file) return;
    if (file.size > 1500000) {
      setErrorMsg('La imagen excede 1.5 MB. Selecciona un archivo optimizado.');
      return;
    }
    const reader = new FileReader();
    reader.onload = () => {
      if (typeof reader.result === 'string') {
        if (target === 'logo') {
          setAgency(prev => ({ ...prev, useOfficialLogo: false, logoUrl: reader.result }));
        } else {
          setAdminData(prev => ({ ...prev, avatarUrl: reader.result }));
        }
        setErrorMsg('');
      }
    };
    reader.readAsDataURL(file);
  };

  const handleNextStep = (e) => {
    e.preventDefault();
    setErrorMsg('');
    if (!agency.name.trim()) {
      setErrorMsg('Captura el nombre oficial de la inmobiliaria para continuar.');
      return;
    }
    setStep(2);
  };

  const handleFinishSetup = async (e) => {
    e.preventDefault();
    if (saving) return;
    setErrorMsg('');
    if (!adminData.fullName.trim() || !adminData.email.trim() || adminData.password.trim().length < 6) {
      setErrorMsg('Completa el nombre completo, correo y contraseña (mínimo 6 caracteres) del Administrador Principal.');
      return;
    }

    setSaving(true);
    try {
      const mergedCompany = {
        ...companySettings,
        ...agency,
        name: agency.name.trim(),
        city: agency.city.trim(),
        fiscalAddress: agency.fiscalAddress.trim(),
        rfc: agency.rfc.trim().toUpperCase(),
        phone: agency.phone.trim(),
        email: agency.email.trim(),
        slogan: agency.slogan.trim() || 'Control Inmobiliario Inteligente y Trazabilidad Financiera',
        setupCompleted: true
      };

      const res = await DataService.completeInitialSetupWizard({
        agencySettings: mergedCompany,
        adminData,
        superUser
      });

      if (!res.success) {
        setErrorMsg(res.error || 'No se pudo guardar la configuración inicial.');
        return;
      }

      onComplete && onComplete(res);
    } finally {
      setSaving(false);
    }
  };

  return (
    <div className="ar-modal-backdrop" style={{ zIndex: 10100 }}>
      <div
        className="ar-card ar-modal-panel"
        style={{
          maxWidth: '720px',
          padding: '24px',
          border: '1px solid var(--accent-cyan)',
          display: 'flex',
          flexDirection: 'column',
          gap: '16px'
        }}
      >
        <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', flexWrap: 'wrap', gap: '8px' }}>
          <div>
            <span style={{ fontSize: '11px', fontWeight: 800, color: 'var(--accent-cyan)', letterSpacing: '0.6px' }}>
              CONFIGURACIÓN INICIAL ÚNICA EN LA NUBE · PASO {step} DE 2
            </span>
            <h2 style={{ margin: '2px 0 0 0', fontSize: '19px', fontWeight: 800, display: 'flex', alignItems: 'center', gap: '8px' }}>
              {step === 1 ? <BuildingIcon size={20} color="var(--accent-cyan)" /> : <ShieldLockIcon size={20} color="var(--accent-purple)" />}
              {step === 1 ? 'Datos Oficiales de la Inmobiliaria' : 'Alta del Administrador Principal'}
            </h2>
          </div>
          <div style={{ display: 'flex', gap: '6px' }}>
            <span style={{ padding: '4px 10px', borderRadius: '999px', fontSize: '11px', fontWeight: 800, backgroundColor: step === 1 ? 'var(--accent-cyan)' : 'rgba(0,255,127,0.16)', color: step === 1 ? '#030712' : 'var(--accent-green)' }}>
              1. Inmobiliaria
            </span>
            <span style={{ padding: '4px 10px', borderRadius: '999px', fontSize: '11px', fontWeight: 800, backgroundColor: step === 2 ? 'var(--accent-purple)' : 'var(--bg-input)', color: step === 2 ? '#FFF' : 'var(--text-muted)' }}>
              2. Administrador
            </span>
          </div>
        </div>

        <div style={{ fontSize: '12px', color: 'var(--text-muted)', padding: '10px 12px', borderRadius: '10px', backgroundColor: 'rgba(0, 245, 255, 0.06)', border: '1px solid rgba(0, 245, 255, 0.25)' }}>
          Esta configuración se realiza <strong>una sola vez</strong> desde el acceso Super Usuario (<code>{superUser?.email}</code>) y se sincroniza en la nube para toda la organización.
        </div>

        {errorMsg && (
          <div style={{ padding: '10px 12px', borderRadius: '10px', backgroundColor: 'rgba(244,63,94,0.12)', border: '1px solid var(--accent-rose)', color: 'var(--accent-rose)', fontSize: '12.5px', fontWeight: 700 }}>
            {errorMsg}
          </div>
        )}

        {step === 1 ? (
          <form onSubmit={handleNextStep} style={{ display: 'flex', flexDirection: 'column', gap: '14px' }}>
            <div style={{ display: 'flex', flexWrap: 'wrap', alignItems: 'center', gap: '14px', padding: '12px', borderRadius: '12px', backgroundColor: 'var(--bg-input)', border: '1px solid var(--border-subtle)' }}>
              <div style={{ padding: '6px 10px', borderRadius: '10px', backgroundColor: '#FFF', border: '1px solid var(--border-subtle)' }}>
                <img
                  src={agency.useOfficialLogo ? OFFICIAL_LOGO : (agency.logoUrl || OFFICIAL_LOGO)}
                  alt="Logotipo inmobiliaria"
                  style={{ height: '48px', width: 'auto', maxWidth: '120px', objectFit: 'contain', display: 'block' }}
                />
              </div>
              <div className="ar-toolbar" style={{ flex: 1 }}>
                <button
                  type="button"
                  onClick={() => setAgency(prev => ({ ...prev, useOfficialLogo: true, logoUrl: OFFICIAL_LOGO }))}
                  className={`ar-btn ar-btn-sm ${agency.useOfficialLogo ? 'ar-btn-outline-cyan' : 'ar-btn-secondary'}`}
                >
                  Logo Oficial AR
                </button>
                <label className="ar-btn ar-btn-sm ar-btn-outline-purple" style={{ cursor: 'pointer' }}>
                  <PaperclipIcon size={14} /> Subir Logo
                  <input type="file" accept="image/*" onChange={e => handleImageFile(e, 'logo')} style={{ display: 'none' }} />
                </label>
                <button
                  type="button"
                  onClick={() => setCameraTarget('logo')}
                  className="ar-btn ar-btn-sm ar-btn-secondary"
                >
                  <CameraIcon size={14} /> Cámara
                </button>
              </div>
            </div>

            <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(220px, 1fr))', gap: '10px' }}>
              <div>
                <label style={{ fontSize: '11px', color: 'var(--text-muted)', display: 'block', marginBottom: '4px' }}>Nombre / Razón Social *</label>
                <input className="ar-input" required style={{ width: '100%' }} placeholder="Nombre de la inmobiliaria" value={agency.name} onChange={e => setAgency({ ...agency, name: e.target.value })} />
              </div>
              <div>
                <label style={{ fontSize: '11px', color: 'var(--text-muted)', display: 'block', marginBottom: '4px' }}>Ciudad / Estado</label>
                <input className="ar-input" style={{ width: '100%' }} placeholder="Ej. Tecuala, Nayarit" value={agency.city} onChange={e => setAgency({ ...agency, city: e.target.value })} />
              </div>
              <div style={{ gridColumn: '1 / -1' }}>
                <label style={{ fontSize: '11px', color: 'var(--text-muted)', display: 'block', marginBottom: '4px' }}>Domicilio Comercial / Fiscal</label>
                <input className="ar-input" style={{ width: '100%' }} placeholder={ADDRESS_PLACEHOLDER} value={agency.fiscalAddress} onChange={e => setAgency({ ...agency, fiscalAddress: e.target.value })} />
              </div>
              <div>
                <label style={{ fontSize: '11px', color: 'var(--text-muted)', display: 'block', marginBottom: '4px' }}>RFC (opcional)</label>
                <input className="ar-input" style={{ width: '100%' }} placeholder="Opcional" value={agency.rfc} onChange={e => setAgency({ ...agency, rfc: e.target.value })} />
              </div>
              <div>
                <label style={{ fontSize: '11px', color: 'var(--text-muted)', display: 'block', marginBottom: '4px' }}>Teléfono Comercial</label>
                <input className="ar-input" style={{ width: '100%' }} placeholder="Teléfono de oficina" value={agency.phone} onChange={e => setAgency({ ...agency, phone: e.target.value })} />
              </div>
              <div>
                <label style={{ fontSize: '11px', color: 'var(--text-muted)', display: 'block', marginBottom: '4px' }}>Correo Comercial</label>
                <input type="email" className="ar-input" style={{ width: '100%' }} placeholder="contacto@inmobiliaria.com" value={agency.email} onChange={e => setAgency({ ...agency, email: e.target.value })} />
              </div>
              <div>
                <label style={{ fontSize: '11px', color: 'var(--text-muted)', display: 'block', marginBottom: '4px' }}>Eslogan</label>
                <input className="ar-input" style={{ width: '100%' }} value={agency.slogan} onChange={e => setAgency({ ...agency, slogan: e.target.value })} />
              </div>
            </div>

            <div style={{ display: 'flex', justifyContent: 'flex-end' }}>
              <button type="submit" className="ar-btn ar-btn-primary">
                Continuar al Paso 2 (Administrador Principal)
              </button>
            </div>
          </form>
        ) : (
          <form onSubmit={handleFinishSetup} style={{ display: 'flex', flexDirection: 'column', gap: '14px' }}>
            <div style={{ display: 'flex', flexWrap: 'wrap', alignItems: 'center', gap: '14px', padding: '12px', borderRadius: '12px', backgroundColor: 'var(--bg-input)', border: '1px solid var(--border-subtle)' }}>
              <div style={{ width: '56px', height: '56px', borderRadius: '50%', overflow: 'hidden', backgroundColor: 'var(--accent-purple)', color: '#FFF', display: 'flex', alignItems: 'center', justifyContent: 'center', fontWeight: 800, fontSize: '16px', flexShrink: 0 }}>
                {adminData.avatarUrl ? (
                  <img src={adminData.avatarUrl} alt="Avatar Administrador" style={{ width: '100%', height: '100%', objectFit: 'cover' }} />
                ) : (
                  (adminData.fullName || 'AD').split(' ').slice(0, 2).map(w => w[0]).join('').toUpperCase() || 'AD'
                )}
              </div>
              <div className="ar-toolbar" style={{ flex: 1 }}>
                <label className="ar-btn ar-btn-sm ar-btn-outline-purple" style={{ cursor: 'pointer' }}>
                  <PaperclipIcon size={14} /> Subir Foto Perfil
                  <input type="file" accept="image/*" onChange={e => handleImageFile(e, 'avatar')} style={{ display: 'none' }} />
                </label>
                <button type="button" onClick={() => setCameraTarget('avatar')} className="ar-btn ar-btn-sm ar-btn-outline-cyan">
                  <CameraIcon size={14} /> Tomar Foto
                </button>
                {adminData.avatarUrl && (
                  <button type="button" onClick={() => setAdminData(prev => ({ ...prev, avatarUrl: '' }))} className="ar-btn ar-btn-sm ar-btn-secondary">
                    Quitar
                  </button>
                )}
              </div>
            </div>

            <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(220px, 1fr))', gap: '10px' }}>
              <div>
                <label style={{ fontSize: '11px', color: 'var(--text-muted)', display: 'block', marginBottom: '4px' }}>Nombre Completo del Administrador *</label>
                <input className="ar-input" required style={{ width: '100%' }} placeholder="Nombre completo" value={adminData.fullName} onChange={e => setAdminData({ ...adminData, fullName: e.target.value })} />
              </div>
              <div>
                <label style={{ fontSize: '11px', color: 'var(--text-muted)', display: 'block', marginBottom: '4px' }}>Correo Empresarial (Acceso) *</label>
                <input type="email" className="ar-input" required style={{ width: '100%' }} placeholder="admin@inmobiliaria.com" value={adminData.email} onChange={e => setAdminData({ ...adminData, email: e.target.value })} />
              </div>
              <div>
                <label style={{ fontSize: '11px', color: 'var(--text-muted)', display: 'block', marginBottom: '4px' }}>Contraseña (mín. 6 caracteres) *</label>
                <input type="password" className="ar-input" required minLength={6} style={{ width: '100%' }} placeholder="Contraseña segura" value={adminData.password} onChange={e => setAdminData({ ...adminData, password: e.target.value })} />
              </div>
              <div>
                <label style={{ fontSize: '11px', color: 'var(--text-muted)', display: 'block', marginBottom: '4px' }}>Usuario / Apodo</label>
                <input className="ar-input" style={{ width: '100%' }} placeholder="Ej. direccion" value={adminData.username} onChange={e => setAdminData({ ...adminData, username: e.target.value })} />
              </div>
              <div>
                <label style={{ fontSize: '11px', color: 'var(--text-muted)', display: 'block', marginBottom: '4px' }}>Teléfono Empresarial</label>
                <input className="ar-input" style={{ width: '100%' }} placeholder="Teléfono directo" value={adminData.businessPhone} onChange={e => setAdminData({ ...adminData, businessPhone: e.target.value })} />
              </div>
              <div>
                <label style={{ fontSize: '11px', color: 'var(--text-muted)', display: 'block', marginBottom: '4px' }}>Correo Personal</label>
                <input type="email" className="ar-input" style={{ width: '100%' }} placeholder="Opcional" value={adminData.personalEmail} onChange={e => setAdminData({ ...adminData, personalEmail: e.target.value })} />
              </div>
              <div style={{ gridColumn: '1 / -1' }}>
                <label style={{ fontSize: '11px', color: 'var(--text-muted)', display: 'block', marginBottom: '4px' }}>Dirección</label>
                <input className="ar-input" style={{ width: '100%' }} placeholder={ADDRESS_PLACEHOLDER} value={adminData.address} onChange={e => setAdminData({ ...adminData, address: e.target.value })} />
              </div>
            </div>

            <div className="ar-toolbar" style={{ justifyContent: 'space-between' }}>
              <button type="button" onClick={() => setStep(1)} className="ar-btn ar-btn-secondary">
                Regresar al Paso 1
              </button>
              <button type="submit" disabled={saving} className="ar-btn ar-btn-success">
                {saving ? <ActionSpinner /> : <CheckCircleIcon size={16} />}
                {saving ? 'Guardando en la Nube...' : 'Finalizar y Guardar Configuración'}
              </button>
            </div>
          </form>
        )}
      </div>

      <CameraCaptureModal
        isOpen={Boolean(cameraTarget)}
        title={cameraTarget === 'logo' ? 'Capturar Logotipo con Cámara' : 'Tomar Foto de Perfil'}
        onClose={() => setCameraTarget(null)}
        onCapture={(dataUrl) => {
          if (cameraTarget === 'logo') {
            setAgency(prev => ({ ...prev, useOfficialLogo: false, logoUrl: dataUrl }));
          } else if (cameraTarget === 'avatar') {
            setAdminData(prev => ({ ...prev, avatarUrl: dataUrl }));
          }
        }}
      />
    </div>
  );
}
