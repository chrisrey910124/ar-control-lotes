import React, { useState, useEffect } from 'react';
import { BuildingIcon, UsersIcon, ShieldLockIcon, DownloadIcon, PlusIcon, ReceiptIcon, SparklesIcon, CheckIcon, MailIcon, CloudCheckIcon, CameraIcon, PaperclipIcon, PenToolIcon } from '../components/Icons';
import { ActionSpinner } from '../components/UIPrimitives';
import { VoiceMicButton } from '../components/VoiceMicButton';
import { SignaturePadModal } from '../components/SignaturePadModal';
import { CameraCaptureModal } from '../components/CameraCaptureModal';
import {
  ROLES,
  MODULE_LIST,
  ACTION_KEYS,
  GERENTE_SCOPES,
  DEFAULT_ROLE_PERMISSIONS,
  normalizeRoleCode
} from '../lib/permissions';
import { DataService } from '../lib/supabaseClient';
import { ErpService, getDeviceContext, getSavedDeviceName, saveDeviceTerminalMetadata } from '../lib/erpService';

const TAB_STORAGE_KEY = 'ar_settings_tab';
const OFFICIAL_LOGO = '/app_logo_action.png';

export default function SettingsView({
  companySettings,
  isDarkMode = true,
  onToggleDarkMode,
  onSaveSettings,
  currentUser,
  onUserUpdated,
  initialTab = 'company',
  onOpenDeveloperReport,
  onToast
}) {
  const [activeTab, setActiveTab] = useState(() => {
    try { return sessionStorage.getItem(TAB_STORAGE_KEY) || initialTab; } catch { return initialTab; }
  });

  const [formData, setFormData] = useState({
    name: companySettings?.name || 'AR CONTROL INTELIGENTE',
    rfc: companySettings?.rfc || '',
    fiscalRegime: companySettings?.fiscalRegime || '601 - General de Ley Personas Morales',
    fiscalAddress: companySettings?.fiscalAddress || '',
    phone: companySettings?.phone || '',
    email: companySettings?.email || '',
    institutionalEmail: companySettings?.institutionalEmail || '',
    website: companySettings?.website || 'https://www.arcontrolinteligente.com',
    slogan: companySettings?.slogan || 'Control Inmobiliario Inteligente y Trazabilidad Financiera',
    useOfficialLogo: companySettings?.useOfficialLogo !== false,
    logoUrl: companySettings?.logoUrl || OFFICIAL_LOGO,
    ambientBackgroundEnabled: companySettings?.ambientBackgroundEnabled !== false,
    ambientBackgroundLogo: companySettings?.ambientBackgroundLogo || '',
    ambientBackgroundIntensity: companySettings?.ambientBackgroundIntensity ?? 0.06,
    bankAccounts: companySettings?.bankAccounts || '',
    receiptDefaultFormat: companySettings?.receiptDefaultFormat || 'a4',
    folioPrefix: companySettings?.folioPrefix || 'REC-',
    nextFolioNumber: companySettings?.nextFolioNumber ?? 1,
    paymentLegend: companySettings?.paymentLegend || 'Este comprobante acredita el abono aplicado a su estado de cuenta inmobiliario.',
    cancellationLegend: companySettings?.cancellationLegend || 'Cancelación sujeta a autorización administrativa y conservación de historial.',
    showLogoOnReceipts: companySettings?.showLogoOnReceipts !== false,
    uiDensity: companySettings?.uiDensity || 'comfortable',
    defaultLotsView: companySettings?.defaultLotsView || 'map',
    setupCompleted: companySettings?.setupCompleted ?? true
  });

  const [users, setUsers] = useState([]);
  const [projects, setProjects] = useState([]);
  const [selectedUserId, setSelectedUserId] = useState('');
  const [newUser, setNewUser] = useState({ name: '', email: '', password: '', role: ROLES.ASESOR, assignedProject: '', avatarUrl: '', signatureDataUrl: '', signaturePdfUrl: '' });
  const [sigPadTarget, setSigPadTarget] = useState(null); // null | 'newUser' | { userId, name }
  const [cameraTarget, setCameraTarget] = useState(null); // null | 'newUser' | { userId }
  const [roleGerenteScopes, setRoleGerenteScopes] = useState(() => DataService.getGerenteScopes(null));
  const [userGerenteScopes, setUserGerenteScopes] = useState(() => DataService.getGerenteScopes(null));
  const [resetRequests, setResetRequests] = useState([]);
  const [resetPassDrafts, setResetPassDrafts] = useState({});
  const [cloudDrives, setCloudDrives] = useState(() => ErpService.getCloudDriveConfig());

  // AI APIs & Terminal state
  const [aiCfg, setAiCfg] = useState(() => ErpService.getAiConfig());
  const [testingAi, setTestingAi] = useState(false);
  const [aiTestResult, setAiTestResult] = useState(null);
  const [mailCfg, setMailCfg] = useState(() => ErpService.getInstitutionalEmailConfig());
  const [mailOutbox, setMailOutbox] = useState(() => ErpService.getInstitutionalEmailOutbox());
  const [testRecipient, setTestRecipient] = useState(() => currentUser?.email || '');
  const [testingMail, setTestingMail] = useState(false);
  const [mailTestResult, setMailTestResult] = useState(null);
  const [terminalName, setTerminalName] = useState(() => getSavedDeviceName());
  const deviceCtx = getDeviceContext();

  const [savingCompany, setSavingCompany] = useState(false);
  const [addingUser, setAddingUser] = useState(false);
  const [backingUp, setBackingUp] = useState(false);
  const [restoringBackup, setRestoringBackup] = useState(false);

  const notify = (msg, type = 'success') => onToast && onToast(msg, type);

  useEffect(() => {
    if (initialTab === 'permissions') {
      setActiveTab('permissions');
    }
  }, [initialTab]);

  useEffect(() => {
    try { sessionStorage.setItem(TAB_STORAGE_KEY, activeTab); } catch { /* ignore */ }
  }, [activeTab]);

  useEffect(() => {
    Promise.all([
      DataService.getUsersWithPermissions(),
      DataService.getProjects(),
      ErpService.getPasswordResetRequests()
    ]).then(([list, projList, resets]) => {
      setUsers(list);
      setProjects(Array.isArray(projList) ? projList : []);
      setResetRequests(Array.isArray(resets) ? resets : []);
      if (list[0]) setSelectedUserId(list[0].id);
    });
  }, []);

  const roleCode = normalizeRoleCode(currentUser?.role);
  const isSuperAdmin = roleCode === ROLES.SUPERADMIN;
  const isAdminOrSuper = isSuperAdmin || roleCode === ROLES.ADMINISTRADOR;
  const selectedUser = users.find(u => u.id === selectedUserId) || users[0];

  useEffect(() => {
    if (selectedUser && normalizeRoleCode(selectedUser.role) === ROLES.GERENTE) {
      setUserGerenteScopes(DataService.getGerenteScopes(selectedUser.id));
    }
  }, [selectedUserId, users.length]);

  const handleSaveAll = async (e, auditAction = 'MODIFICACION_CONFIGURACION', detailsOverride = null) => {
    if (e && e.preventDefault) e.preventDefault();
    if (savingCompany) return;
    setSavingCompany(true);
    try {
      const normalized = {
        ...formData,
        ambientBackgroundIntensity: Math.min(0.08, Math.max(0.04, Number(formData.ambientBackgroundIntensity) || 0.06))
      };
      if (onSaveSettings) onSaveSettings(normalized);
      await ErpService.logAuditAction({
        user: currentUser,
        action: auditAction,
        module: 'Configuración y Personalización',
        details: detailsOverride || `Configuración actualizada: "${normalized.name}" | Fondo ambiental: ${normalized.ambientBackgroundEnabled ? `${Math.round(normalized.ambientBackgroundIntensity * 100)}%` : 'Inactivo'} | Comprobante: ${normalized.receiptDefaultFormat.toUpperCase()} (${normalized.folioPrefix}${normalized.nextFolioNumber}).`
      });
    } finally {
      setSavingCompany(false);
    }
  };

  const handleLogoFileUpload = (e, targetField = 'logoUrl') => {
    const file = e.target.files?.[0];
    if (!file) return;
    if (file.size > 1500000) {
      notify('El archivo excede 1.5 MB. Selecciona un logotipo optimizado (PNG/JPG/SVG).', 'error');
      return;
    }
    const reader = new FileReader();
    reader.onload = () => {
      if (typeof reader.result === 'string') {
        if (targetField === 'ambientBackgroundLogo') {
          setFormData(prev => ({ ...prev, ambientBackgroundLogo: reader.result, ambientBackgroundEnabled: true }));
          notify('Imagen de fondo ambiental cargada. Presiona Guardar para aplicar en toda la interfaz.', 'info');
        } else {
          setFormData(prev => ({ ...prev, useOfficialLogo: false, logoUrl: reader.result }));
          notify('Logotipo personalizado cargado en vista previa. Presiona Guardar para aplicar.', 'info');
        }
      }
    };
    reader.readAsDataURL(file);
  };

  const handleAddUser = async (e) => {
    e.preventDefault();
    if (!isAdminOrSuper || !newUser.name || !newUser.email || addingUser) return;
    setAddingUser(true);
    try {
      const res = await DataService.registerUserByGovernance({
        actorUser: currentUser,
        fullName: newUser.name,
        email: newUser.email,
        password: newUser.password,
        roleCode: newUser.role,
        assignedProject: newUser.assignedProject,
        avatarUrl: newUser.avatarUrl,
        signatureDataUrl: newUser.signatureDataUrl,
        signaturePdfUrl: newUser.signaturePdfUrl
      });
      if (!res.success) {
        notify(res.error || 'No se pudo registrar el usuario.', 'error');
        return;
      }
      setUsers(res.users);
      setSelectedUserId(res.user.id);
      await ErpService.logAuditAction({
        user: currentUser,
        action: 'ALTA_USUARIO_RBAC',
        module: 'Usuarios y Permisos',
        details: `Usuario "${res.user.email}" registrado con rol ${res.user.role}${res.user.assignedProject ? ` en proyecto ${res.user.assignedProject}` : ''}.`
      });
      setNewUser({ name: '', email: '', password: '', role: ROLES.ASESOR, assignedProject: '', avatarUrl: '', signatureDataUrl: '', signaturePdfUrl: '' });
      notify(`✅ Usuario ${res.user.name} (${res.user.role}) registrado.`);
    } finally {
      setAddingUser(false);
    }
  };

  const handleStaffMediaFile = (e, targetUserId, kind) => {
    const file = e.target.files?.[0];
    if (!file) return;
    if (file.size > 1500000) {
      notify('La imagen excede 1.5 MB.', 'error');
      return;
    }
    const reader = new FileReader();
    reader.onload = async () => {
      if (typeof reader.result !== 'string') return;
      if (targetUserId === 'newUser') {
        if (kind === 'avatar') {
          setNewUser(prev => ({ ...prev, avatarUrl: reader.result }));
        } else {
          setNewUser(prev => ({ ...prev, signatureDataUrl: reader.result, signaturePdfUrl: reader.result }));
        }
        return;
      }
      const patch = kind === 'avatar'
        ? { avatarUrl: reader.result }
        : { signatureDataUrl: reader.result, signaturePdfUrl: reader.result };
      const res = await DataService.updateUserRecord({ userId: targetUserId, patch, actorUser: currentUser });
      if (res.success) {
        setUsers(res.users);
        if (currentUser && res.user?.id === currentUser.id && onUserUpdated) {
          onUserUpdated({ ...currentUser, ...res.user });
        }
        notify(`✅ ${kind === 'avatar' ? 'Foto de perfil' : 'Firma autógrafa'} actualizada.`);
      }
    };
    reader.readAsDataURL(file);
  };

  const handleProjectAssignmentChange = async (userId, projectName) => {
    if (!isAdminOrSuper) return;
    const updated = await DataService.updateUserProjectAssignment(userId, projectName, currentUser);
    setUsers(updated);
    await ErpService.logAuditAction({
      user: currentUser,
      action: 'ASIGNACION_PROYECTO_USUARIO',
      module: 'Usuarios y Permisos',
      details: `Proyecto asignado al usuario ${userId}: "${projectName || 'Todos / Sin restricción'}".`
    });
    notify(`✅ Proyecto asignado actualizado (${projectName || 'Sin asignar'}).`);
  };

  const handleRoleChange = async (userId, nextRole) => {
    if (!isAdminOrSuper) return;
    try {
      const updated = await DataService.updateUserRole(userId, nextRole, currentUser);
      setUsers(updated);
      await ErpService.logAuditAction({
        user: currentUser,
        action: 'CAMBIO_ROL_USUARIO',
        module: 'Usuarios y Permisos',
        details: `Rol de usuario ${userId} cambiado a ${nextRole}.`
      });
      notify(`✅ Rol actualizado a ${nextRole}.`);
    } catch (err) {
      notify(err.message || 'Gobernanza: no puedes asignar ese rol.', 'error');
    }
  };

  const handleTogglePermission = async (userId, moduleCode, actionKey, nextVal) => {
    if (!isAdminOrSuper) return;
    const updated = await DataService.saveUserPermissionOverride(userId, moduleCode, actionKey, nextVal);
    setUsers(updated);
    await ErpService.logAuditAction({
      user: currentUser,
      action: 'CAMBIO_PERMISO_INDIVIDUAL',
      module: 'Usuarios y Permisos',
      details: `Usuario ${userId}: ${moduleCode}.${actionKey} = ${nextVal}.`
    });
  };

  const handleToggleRoleGerenteScope = async (scopeKey, nextVal) => {
    if (!isAdminOrSuper) return;
    const nextScopes = { ...roleGerenteScopes, [scopeKey]: nextVal };
    setRoleGerenteScopes(nextScopes);
    await DataService.saveGerenteScopes(nextScopes, null);
    await ErpService.logAuditAction({
      user: currentUser,
      action: 'CAMBIO_ALCANCE_ROL_GERENTE',
      module: 'Usuarios y Permisos',
      details: `Alcance global de GERENTE "${scopeKey}" = ${nextVal}.`
    });
  };

  const handleToggleUserGerenteScope = async (userId, scopeKey, nextVal) => {
    if (!isAdminOrSuper) return;
    const nextScopes = { ...userGerenteScopes, [scopeKey]: nextVal };
    setUserGerenteScopes(nextScopes);
    const updated = await DataService.saveGerenteScopes(nextScopes, userId);
    setUsers(updated);
    await ErpService.logAuditAction({
      user: currentUser,
      action: 'CAMBIO_ALCANCE_GERENTE_USUARIO',
      module: 'Usuarios y Permisos',
      details: `Alcance GERENTE usuario ${userId}: "${scopeKey}" = ${nextVal}.`
    });
  };

  const getEffectiveValue = (targetUser, moduleCode, actionKey) => {
    const rCode = normalizeRoleCode(targetUser?.role);
    if (rCode === ROLES.SUPERADMIN || rCode === ROLES.ADMINISTRADOR) return true;
    const ov = targetUser?.permissionsOverrides?.[moduleCode]?.[actionKey];
    if (ov !== undefined && ov !== null) return Boolean(ov);
    const mat = DEFAULT_ROLE_PERMISSIONS[rCode] || DEFAULT_ROLE_PERMISSIONS.ASESOR;
    return Boolean((mat[moduleCode] || mat.default)?.[actionKey]);
  };

  const handleBackupJson = async () => {
    if (backingUp) return;
    setBackingUp(true);
    try {
      const payload = await ErpService.exportFullSystemBackup();
      const dataStr = 'data:text/json;charset=utf-8,' + encodeURIComponent(JSON.stringify(payload, null, 2));
      const a = document.createElement('a');
      a.setAttribute('href', dataStr);
      a.setAttribute('download', `AR_CONTROL_LOTES_RESPALDO_COMPLETO_${new Date().toISOString().slice(0, 10)}.json`);
      document.body.appendChild(a);
      a.click();
      a.remove();
      await ErpService.logAuditAction({
        user: currentUser,
        action: 'EXPORTACION_RESPALDO_JSON',
        module: 'Configuración y Respaldo',
        details: 'Generación y descarga de respaldo completo JSON del ERP.'
      });
      notify('✅ Respaldo JSON completo descargado.');
    } finally {
      setBackingUp(false);
    }
  };

  const handleImportBackupJson = async (e) => {
    const file = e.target.files?.[0];
    if (!file || restoringBackup) return;
    setRestoringBackup(true);
    try {
      const text = await file.text();
      const parsed = JSON.parse(text);
      const res = await ErpService.importFullSystemBackup(parsed, currentUser);
      if (!res.success) {
        notify(res.error || 'Archivo de respaldo inválido.', 'error');
        return;
      }
      if (res.companySettings && onSaveSettings) {
        onSaveSettings(res.companySettings);
        setFormData(prev => ({ ...prev, ...res.companySettings }));
      }
      const refreshedUsers = await DataService.getUsersWithPermissions();
      setUsers(refreshedUsers);
      notify(`✅ Base de datos restaurada correctamente (${res.restoredSections} módulos).`);
    } catch {
      notify('No se pudo leer el archivo JSON de respaldo.', 'error');
    } finally {
      setRestoringBackup(false);
      e.target.value = '';
    }
  };

  const handleResolvePasswordReset = async (reqId, action) => {
    const draft = String(resetPassDrafts[reqId] || '').trim();
    if (action === 'RESOLVE' && draft.length < 6) {
      notify('Ingresa una nueva contraseña (mínimo 6 caracteres) para restablecer el acceso.', 'error');
      return;
    }
    const res = await ErpService.resolvePasswordReset({
      requestId: reqId,
      newPassword: draft,
      action,
      actorUser: currentUser
    });
    if (!res.success) {
      notify(res.error || 'No se pudo procesar la solicitud.', 'error');
      return;
    }
    setResetRequests(res.list);
    setUsers(await DataService.getUsersWithPermissions());
    notify(action === 'RESOLVE' ? '✅ Contraseña restablecida y usuario actualizado.' : 'Solicitud marcada como rechazada.');
  };

  const handleCloudDriveBackup = async (provider) => {
    const res = await ErpService.triggerCloudDriveBackup({ provider, user: currentUser });
    setCloudDrives(res.config);
    if (res.mode === 'api_uploaded') {
      notify(`✅ Respaldo subido directamente a ${provider.replace('_', ' ').toUpperCase()}.`);
    } else if (res.backup) {
      const dataStr = 'data:text/json;charset=utf-8,' + encodeURIComponent(JSON.stringify(res.backup, null, 2));
      const a = document.createElement('a');
      a.setAttribute('href', dataStr);
      a.setAttribute('download', `AR_CONTROL_${provider.toUpperCase()}_${new Date().toISOString().slice(0, 10)}.json`);
      document.body.appendChild(a);
      a.click();
      a.remove();
      notify(`✅ Paquete de respaldo listo para sincronización en ${provider.replace('_', ' ').toUpperCase()}.`);
    }
  };

  const handleSaveAiAndTerminal = async (e) => {
    e.preventDefault();
    const saved = await ErpService.saveAiConfig(aiCfg, currentUser);
    setAiCfg(saved);
    saveDeviceTerminalMetadata({ deviceName: terminalName });
    await ErpService.logAuditAction({
      user: currentUser,
      action: 'CONFIGURAR_TERMINAL_DISPOSITIVO',
      module: 'Configuración IA y Terminal',
      details: `Nombre de terminal actualizado a "${terminalName || deviceCtx.device_name}" (${deviceCtx.device_mac_or_id}).`
    });
    notify('✅ Configuración de IA y nombre de terminal guardados.');
  };

  const handleTestAiConnection = async () => {
    setTestingAi(true);
    setAiTestResult(null);
    try {
      const res = await ErpService.testAiConnection(aiCfg);
      setAiTestResult(res);
      notify(res.message, res.ok ? 'success' : 'error');
    } finally {
      setTestingAi(false);
    }
  };

  const handleSaveMailConfig = async (e) => {
    e.preventDefault();
    const res = await ErpService.saveInstitutionalEmailConfig(mailCfg, currentUser);
    if (!res.success) return notify(res.error || 'Acceso restringido.', 'error');
    setMailCfg(res.config);
    notify('✅ Configuración de Correo Institucional guardada.');
  };

  const handleTestMailConnection = async () => {
    setTestingMail(true);
    setMailTestResult(null);
    try {
      const res = await ErpService.testInstitutionalEmailConnection(mailCfg, currentUser, testRecipient);
      if (res.config) setMailCfg(res.config);
      setMailTestResult(res);
      setMailOutbox(ErpService.getInstitutionalEmailOutbox());
      notify(res.message, res.ok ? 'success' : 'error');
    } finally {
      setTestingMail(false);
    }
  };

  const activeLogoPreview = formData.useOfficialLogo ? OFFICIAL_LOGO : (formData.logoUrl || OFFICIAL_LOGO);
  const ambientPreviewSrc = formData.ambientBackgroundLogo || activeLogoPreview;
  const assignableRoles = isSuperAdmin
    ? Object.values(ROLES)
    : Object.values(ROLES).filter(r => r !== ROLES.SUPERADMIN && r !== ROLES.ADMINISTRADOR);

  return (
    <div style={{ maxWidth: '1440px', margin: '0 auto', padding: '24px 20px', color: 'var(--text-main)', minWidth: 0 }}>
      <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', flexWrap: 'wrap', gap: '12px', marginBottom: '20px' }}>
        <div>
          <h1 style={{ fontSize: '24px', fontWeight: 800, margin: 0, display: 'flex', alignItems: 'center', gap: '10px' }}>
            <ShieldLockIcon size={24} color="var(--accent-cyan)" /> Configuración, Comprobantes, IA y Gobernanza RBAC
          </h1>
          <p style={{ fontSize: '13px', color: 'var(--text-muted)', margin: '4px 0 0 0' }}>
            Logotipo y fondo ambiental sutil, formatos de comprobante, APIs de IA, alcances de Gerencia y matriz de usuarios/roles.
          </p>
        </div>
        <div className="ar-toolbar">
          <button type="button" onClick={() => setActiveTab('company')} className={`ar-btn ${activeTab === 'company' ? 'ar-btn-primary' : 'ar-btn-secondary'}`}>
            Marca y Fondo
          </button>
          <button type="button" onClick={() => setActiveTab('receipts')} className={`ar-btn ${activeTab === 'receipts' ? 'ar-btn-primary' : 'ar-btn-secondary'}`}>
            Comprobantes
          </button>
          <button type="button" onClick={() => setActiveTab('views')} className={`ar-btn ${activeTab === 'views' ? 'ar-btn-primary' : 'ar-btn-secondary'}`}>
            Tema y Vista
          </button>
          <button type="button" onClick={() => setActiveTab('permissions')} className={`ar-btn ${activeTab === 'permissions' ? 'ar-btn-purple' : 'ar-btn-secondary'}`}>
            Usuarios y RBAC
          </button>
          <button type="button" onClick={() => setActiveTab('ai')} className={`ar-btn ${activeTab === 'ai' ? 'ar-btn-primary' : 'ar-btn-secondary'}`}>
            APIs IA y Terminal
          </button>
          {isAdminOrSuper && (
            <button type="button" onClick={() => { setActiveTab('email'); setMailOutbox(ErpService.getInstitutionalEmailOutbox()); }} className={`ar-btn ${activeTab === 'email' ? 'ar-btn-primary' : 'ar-btn-secondary'}`}>
              Correo Institucional
            </button>
          )}
          {onOpenDeveloperReport && (
            <button type="button" onClick={onOpenDeveloperReport} className="ar-btn ar-btn-outline-amber">
              <MailIcon size={15} /> Reportar al Desarrollador
            </button>
          )}
        </div>
      </div>

      {activeTab === 'permissions' && (
        <div style={{ display: 'flex', flexDirection: 'column', gap: '20px' }}>
          <div className="ar-card" style={{ padding: '14px 18px', borderColor: 'rgba(0,245,255,0.3)', backgroundColor: 'rgba(0,245,255,0.06)', fontSize: '12.5px' }}>
            <strong style={{ color: 'var(--accent-cyan)' }}>Regla de Gobernanza Inicial:</strong>{' '}
            Únicamente el <strong>SUPERADMIN</strong> puede registrar o promover al <strong>ADMINISTRADOR</strong>. El <strong>ADMINISTRADOR</strong> configura proyectos, equipo operativo (Gerente, Caja, Asesores) y alcances granulares.
          </div>

          {isAdminOrSuper && (
            <form onSubmit={handleAddUser} className="ar-card" style={{ padding: '18px', display: 'flex', flexDirection: 'column', gap: '10px' }}>
              <div className="ar-toolbar">
                <input className="ar-input" placeholder="Nombre completo" required value={newUser.name} onChange={e => setNewUser({ ...newUser, name: e.target.value })} style={{ flex: '1 1 170px' }} />
                <input className="ar-input" type="email" placeholder="correo@empresa.com" required value={newUser.email} onChange={e => setNewUser({ ...newUser, email: e.target.value })} style={{ flex: '1 1 190px' }} />
                <input className="ar-input" type="password" placeholder="Contraseña inicial (>= 6)" value={newUser.password} onChange={e => setNewUser({ ...newUser, password: e.target.value })} style={{ flex: '1 1 150px' }} />
                <select className="ar-input" value={newUser.role} onChange={e => setNewUser({ ...newUser, role: e.target.value })}>
                  {assignableRoles.map(r => <option key={r} value={r}>{r}</option>)}
                </select>
                <select className="ar-input" value={newUser.assignedProject} onChange={e => setNewUser({ ...newUser, assignedProject: e.target.value })}>
                  <option value="">Proyecto asignado (Opcional)</option>
                  {projects.map(p => <option key={p.code || p.name} value={p.name}>{p.name}</option>)}
                </select>
              </div>
              <div className="ar-toolbar" style={{ justifyContent: 'space-between', flexWrap: 'wrap' }}>
                <div className="ar-toolbar" style={{ gap: '8px' }}>
                  <label className="ar-btn ar-btn-sm ar-btn-outline-cyan" style={{ cursor: 'pointer' }}>
                    <PaperclipIcon size={13} /> {newUser.avatarUrl ? 'Foto Cargada' : 'Foto Perfil'}
                    <input type="file" accept="image/*" onChange={e => handleStaffMediaFile(e, 'newUser', 'avatar')} style={{ display: 'none' }} />
                  </label>
                  <button type="button" onClick={() => setCameraTarget('newUser')} className="ar-btn ar-btn-sm ar-btn-secondary">
                    <CameraIcon size={13} /> Cámara
                  </button>
                  <button type="button" onClick={() => setSigPadTarget('newUser')} className="ar-btn ar-btn-sm ar-btn-outline-purple">
                    <PenToolIcon size={13} /> {newUser.signatureDataUrl ? 'Firma Registrada ✓' : 'Registrar Firma'}
                  </button>
                </div>
                <button type="submit" disabled={addingUser} className="ar-btn ar-btn-purple">
                  {addingUser ? <ActionSpinner /> : <PlusIcon size={16} />}
                  {addingUser ? 'Registrando...' : 'Registrar Usuario'}
                </button>
              </div>
            </form>
          )}

          {isAdminOrSuper && resetRequests.filter(r => r.status === 'PENDIENTE').length > 0 && (
            <div className="ar-card" style={{ padding: '18px', border: '1px solid var(--accent-amber)', backgroundColor: 'rgba(255,184,0,0.06)' }}>
              <h3 style={{ fontSize: '15px', fontWeight: 800, color: 'var(--accent-amber)', margin: '0 0 10px 0' }}>
                Solicitudes de Restablecimiento de Contraseña Pendientes ({resetRequests.filter(r => r.status === 'PENDIENTE').length})
              </h3>
              <div style={{ display: 'flex', flexDirection: 'column', gap: '10px' }}>
                {resetRequests.filter(r => r.status === 'PENDIENTE').map(req => (
                  <div key={req.id} style={{ display: 'flex', flexWrap: 'wrap', alignItems: 'center', justifyContent: 'space-between', gap: '10px', padding: '10px 12px', borderRadius: '10px', backgroundColor: 'var(--bg-card)', border: '1px solid var(--border-subtle)' }}>
                    <div style={{ minWidth: '180px' }}>
                      <div style={{ fontWeight: 800, fontSize: '13px' }}>{req.full_name} · <span style={{ color: 'var(--accent-cyan)' }}>{req.email}</span></div>
                      <div style={{ fontSize: '11px', color: 'var(--text-muted)' }}>Folio {req.id} · {req.notes || 'Sin nota adicional'}</div>
                    </div>
                    <div className="ar-toolbar">
                      <input
                        type="password"
                        className="ar-input"
                        placeholder="Nueva contraseña (mín. 6)"
                        value={resetPassDrafts[req.id] || ''}
                        onChange={e => setResetPassDrafts(p => ({ ...p, [req.id]: e.target.value }))}
                        style={{ minWidth: '190px' }}
                      />
                      <button type="button" onClick={() => handleResolvePasswordReset(req.id, 'RESOLVE')} className="ar-btn ar-btn-sm ar-btn-success">
                        Asignar Contraseña
                      </button>
                      <button type="button" onClick={() => handleResolvePasswordReset(req.id, 'REJECT')} className="ar-btn ar-btn-sm ar-btn-danger">
                        Rechazar
                      </button>
                    </div>
                  </div>
                ))}
              </div>
            </div>
          )}

          {/* Alcances Granulares del Rol GERENTE (Global) */}
          <div className="ar-card" style={{ padding: '20px', borderColor: 'rgba(176,38,255,0.32)' }}>
            <h3 style={{ fontSize: '16px', fontWeight: 800, margin: '0 0 6px 0', color: 'var(--accent-purple)' }}>
              Alcances Granulares del Rol GERENTE (Plantilla Base)
            </h3>
            <p style={{ fontSize: '12px', color: 'var(--text-muted)', margin: '0 0 12px 0' }}>
              Controla qué autorizaciones críticas tiene habilitadas el rol GERENTE por defecto en toda la organización.
            </p>
            <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(260px, 1fr))', gap: '10px' }}>
              {GERENTE_SCOPES.map(sc => (
                <label key={sc.key} style={{ display: 'flex', alignItems: 'center', gap: '10px', padding: '10px 12px', borderRadius: '10px', backgroundColor: 'var(--bg-input)', border: '1px solid var(--border-subtle)', fontSize: '12.5px', cursor: isAdminOrSuper ? 'pointer' : 'not-allowed' }}>
                  <input
                    type="checkbox"
                    disabled={!isAdminOrSuper}
                    checked={Boolean(roleGerenteScopes[sc.key])}
                    onChange={e => handleToggleRoleGerenteScope(sc.key, e.target.checked)}
                    style={{ accentColor: 'var(--accent-purple)', width: '16px', height: '16px' }}
                  />
                  <span>{sc.label}</span>
                </label>
              ))}
            </div>
          </div>

          <div className="ar-card" style={{ padding: '20px' }}>
            <h3 style={{ fontSize: '16px', fontWeight: 800, marginBottom: '12px', display: 'flex', alignItems: 'center', gap: '8px' }}>
              <UsersIcon size={18} color="var(--accent-cyan)" /> Usuarios del Sistema ({users.length})
            </h3>
            <div className="ar-table-scroll">
              <table style={{ width: '100%', borderCollapse: 'collapse', fontSize: '13px', minWidth: '680px' }}>
                <thead>
                  <tr style={{ textAlign: 'left', color: 'var(--text-muted)', borderBottom: '1px solid var(--border-subtle)' }}>
                    <th style={{ padding: '8px' }}>Usuario</th>
                    <th style={{ padding: '8px' }}>Correo</th>
                    <th style={{ padding: '8px' }}>Rol</th>
                    <th style={{ padding: '8px' }}>Proyecto Asignado</th>
                    <th style={{ padding: '8px' }}>Matriz Individual</th>
                  </tr>
                </thead>
                <tbody>
                  {users.map(u => {
                    const uRole = normalizeRoleCode(u.role);
                    const lockAdminRow = !isSuperAdmin && (uRole === ROLES.SUPERADMIN || uRole === ROLES.ADMINISTRADOR);
                    const isTopAdmin = uRole === ROLES.SUPERADMIN || uRole === ROLES.ADMINISTRADOR;
                    return (
                      <tr key={u.id} style={{ borderBottom: '1px solid var(--border-subtle)', backgroundColor: selectedUser?.id === u.id ? 'rgba(0,245,255,0.06)' : 'transparent' }}>
                        <td style={{ padding: '10px 8px', fontWeight: 700 }}>{u.name}</td>
                        <td style={{ padding: '10px 8px', color: 'var(--text-muted)' }}>{u.email}</td>
                        <td style={{ padding: '10px 8px' }}>
                          <select
                            disabled={!isAdminOrSuper || lockAdminRow}
                            className="ar-input"
                            value={uRole}
                            onChange={e => handleRoleChange(u.id, e.target.value)}
                          >
                            {(lockAdminRow ? Object.values(ROLES) : assignableRoles).map(r => <option key={r} value={r}>{r}</option>)}
                          </select>
                        </td>
                        <td style={{ padding: '10px 8px' }}>
                          {isTopAdmin ? (
                            <span style={{ fontSize: '11px', fontWeight: 700, color: 'var(--accent-cyan)' }}>Acceso Multi-Proyecto</span>
                          ) : (
                            <select
                              disabled={!isAdminOrSuper}
                              className="ar-input"
                              value={u.assignedProject || ''}
                              onChange={e => handleProjectAssignmentChange(u.id, e.target.value)}
                            >
                              <option value="">Sin proyecto asignado</option>
                              {projects.map(p => <option key={p.code || p.name} value={p.name}>{p.name}</option>)}
                            </select>
                          )}
                        </td>
                        <td style={{ padding: '10px 8px' }}>
                          <button
                            type="button"
                            onClick={() => setSelectedUserId(u.id)}
                            className="ar-btn ar-btn-sm ar-btn-outline-cyan"
                          >
                            Configurar Permisos
                          </button>
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
          </div>

          {selectedUser && (
            <div className="ar-card" style={{ padding: '20px' }}>
              <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '12px', flexWrap: 'wrap', gap: '8px' }}>
                <div style={{ display: 'flex', alignItems: 'center', gap: '10px', flexWrap: 'wrap' }}>
                  <div style={{ width: '40px', height: '40px', borderRadius: '50%', overflow: 'hidden', backgroundColor: 'var(--accent-purple)', color: '#FFF', display: 'flex', alignItems: 'center', justifyContent: 'center', fontWeight: 800, fontSize: '13px' }}>
                    {selectedUser.avatarUrl ? <img src={selectedUser.avatarUrl} alt={selectedUser.name} style={{ width: '100%', height: '100%', objectFit: 'cover' }} /> : (selectedUser.avatar || 'AR')}
                  </div>
                  <h3 style={{ fontSize: '16px', fontWeight: 800, margin: 0 }}>
                    Perfil y Permisos: <span style={{ color: 'var(--accent-cyan)' }}>{selectedUser.name}</span> ({normalizeRoleCode(selectedUser.role)})
                  </h3>
                </div>
                <div className="ar-toolbar" style={{ gap: '6px' }}>
                  {isAdminOrSuper && (
                    <>
                      <label className="ar-btn ar-btn-sm ar-btn-outline-cyan" style={{ cursor: 'pointer' }}>
                        <PaperclipIcon size={13} /> Foto
                        <input type="file" accept="image/*" onChange={e => handleStaffMediaFile(e, selectedUser.id, 'avatar')} style={{ display: 'none' }} />
                      </label>
                      <button type="button" onClick={() => setCameraTarget({ userId: selectedUser.id })} className="ar-btn ar-btn-sm ar-btn-secondary">
                        <CameraIcon size={13} /> Cámara
                      </button>
                      <button type="button" onClick={() => setSigPadTarget({ userId: selectedUser.id, name: selectedUser.name })} className="ar-btn ar-btn-sm ar-btn-outline-purple">
                        <PenToolIcon size={13} /> {selectedUser.signatureDataUrl ? 'Actualizar Firma' : 'Registrar Firma'}
                      </button>
                    </>
                  )}
                  {['SUPERADMIN', 'ADMINISTRADOR'].includes(normalizeRoleCode(selectedUser.role)) && (
                    <span style={{ fontSize: '12px', color: 'var(--accent-green)', fontWeight: 700 }}>
                      Acceso Total
                    </span>
                  )}
                </div>
              </div>
              {selectedUser.signatureDataUrl && (
                <div style={{ marginBottom: '12px', padding: '10px 12px', borderRadius: '10px', backgroundColor: 'var(--bg-surface)', border: '1px solid var(--border-subtle)', display: 'flex', alignItems: 'center', justifyContent: 'space-between', flexWrap: 'wrap', gap: '10px' }}>
                  <span style={{ fontSize: '12px', fontWeight: 700, color: 'var(--accent-green)' }}>✓ Firma autógrafa registrada para contratos de este colaborador</span>
                  <img src={selectedUser.signatureDataUrl} alt={`Firma de ${selectedUser.name}`} style={{ height: '42px', backgroundColor: '#FFF', padding: '3px 8px', borderRadius: '6px', border: '1px solid #CBD5E1' }} />
                </div>
              )}

              {normalizeRoleCode(selectedUser.role) === ROLES.GERENTE && (
                <div style={{ marginBottom: '16px', padding: '14px', borderRadius: '12px', backgroundColor: 'rgba(176,38,255,0.06)', border: '1px solid rgba(176,38,255,0.28)' }}>
                  <div style={{ fontSize: '12px', fontWeight: 800, color: 'var(--accent-purple)', marginBottom: '8px' }}>
                    Alcances Gerenciales Específicos para {selectedUser.name}
                  </div>
                  <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(250px, 1fr))', gap: '8px' }}>
                    {GERENTE_SCOPES.map(sc => (
                      <label key={sc.key} style={{ display: 'flex', alignItems: 'center', gap: '8px', fontSize: '12px', cursor: isAdminOrSuper ? 'pointer' : 'not-allowed' }}>
                        <input
                          type="checkbox"
                          disabled={!isAdminOrSuper}
                          checked={Boolean(userGerenteScopes[sc.key])}
                          onChange={e => handleToggleUserGerenteScope(selectedUser.id, sc.key, e.target.checked)}
                          style={{ accentColor: 'var(--accent-purple)', width: '15px', height: '15px' }}
                        />
                        <span>{sc.label}</span>
                      </label>
                    ))}
                  </div>
                </div>
              )}

              <div className="ar-table-scroll">
                <table style={{ width: '100%', borderCollapse: 'collapse', fontSize: '12px', minWidth: '640px' }}>
                  <thead>
                    <tr style={{ textAlign: 'left', color: 'var(--text-muted)', borderBottom: '1px solid var(--border-subtle)' }}>
                      <th style={{ padding: '8px' }}>Módulo</th>
                      {ACTION_KEYS.map(ak => (
                        <th key={ak.key} style={{ padding: '8px', textAlign: 'center' }}>{ak.label}</th>
                      ))}
                    </tr>
                  </thead>
                  <tbody>
                    {MODULE_LIST.map(mod => {
                      const isFull = ['SUPERADMIN', 'ADMINISTRADOR'].includes(normalizeRoleCode(selectedUser.role));
                      return (
                        <tr key={mod.code} style={{ borderBottom: '1px solid var(--border-subtle)' }}>
                          <td style={{ padding: '8px', fontWeight: 700 }}>{mod.name} <span style={{ color: 'var(--text-subtle)', fontWeight: 400 }}>({mod.category})</span></td>
                          {ACTION_KEYS.map(ak => {
                            const checked = getEffectiveValue(selectedUser, mod.code, ak.key);
                            return (
                              <td key={ak.key} style={{ padding: '8px', textAlign: 'center' }}>
                                <input
                                  type="checkbox"
                                  checked={checked}
                                  disabled={!isAdminOrSuper || isFull}
                                  onChange={e => handleTogglePermission(selectedUser.id, mod.code, ak.key, e.target.checked)}
                                  style={{ width: '16px', height: '16px', cursor: isAdminOrSuper && !isFull ? 'pointer' : 'not-allowed' }}
                                />
                              </td>
                            );
                          })}
                        </tr>
                      );
                    })}
                  </tbody>
                </table>
              </div>
            </div>
          )}
        </div>
      )}

      {activeTab === 'company' && (
        <div style={{ display: 'flex', flexDirection: 'column', gap: '20px' }}>
          <form onSubmit={(e) => handleSaveAll(e, 'MODIFICACION_IDENTIDAD_MARCA')} className="ar-card" style={{ padding: '22px', display: 'flex', flexDirection: 'column', gap: '16px' }}>
            <h3 style={{ fontSize: '17px', fontWeight: 800, margin: 0, display: 'flex', alignItems: 'center', gap: '8px' }}>
              <BuildingIcon size={20} color="var(--accent-cyan)" /> Integración de Logotipo, Eslogan e Identidad Corporativa
            </h3>

            {/* Live Brand Preview Banner */}
            <div style={{
              display: 'flex',
              flexWrap: 'wrap',
              alignItems: 'center',
              gap: '16px',
              padding: '16px',
              borderRadius: '14px',
              backgroundColor: 'var(--bg-input)',
              border: '1px solid var(--border-glow)'
            }}>
              <div style={{
                padding: '6px 12px',
                borderRadius: '12px',
                backgroundColor: '#FFFFFF',
                border: '1px solid var(--border-subtle)',
                display: 'inline-flex',
                alignItems: 'center',
                justifyContent: 'center'
              }}>
                <img
                  src={activeLogoPreview}
                  alt="Vista previa logotipo"
                  style={{ height: '54px', width: 'auto', maxWidth: '140px', objectFit: 'contain', display: 'block' }}
                />
              </div>
              <div style={{ flex: '1 1 220px', minWidth: 0 }}>
                <div style={{ fontSize: '11px', fontWeight: 800, color: 'var(--accent-cyan)', textTransform: 'uppercase' }}>
                  Vista Previa en Encabezados y Comprobantes
                </div>
                <div style={{ fontSize: '18px', fontWeight: 800, marginTop: '2px' }}>{formData.name}</div>
                <div style={{ fontSize: '12px', color: 'var(--text-muted)', marginTop: '2px' }}>{formData.slogan}</div>
              </div>
              <div className="ar-toolbar">
                <button
                  type="button"
                  onClick={() => setFormData(prev => ({ ...prev, useOfficialLogo: true, logoUrl: OFFICIAL_LOGO }))}
                  className={`ar-btn ar-btn-sm ${formData.useOfficialLogo ? 'ar-btn-outline-cyan' : 'ar-btn-secondary'}`}
                >
                  Usar Logotipo Oficial AR
                </button>
                <label className="ar-btn ar-btn-sm ar-btn-outline-purple" style={{ cursor: 'pointer' }}>
                  Subir Logotipo Propio
                  <input type="file" accept="image/*" onChange={e => handleLogoFileUpload(e, 'logoUrl')} style={{ display: 'none' }} />
                </label>
              </div>
            </div>

            {/* Ambient Background Configuration */}
            <div style={{ padding: '14px', borderRadius: '14px', backgroundColor: 'var(--bg-surface)', border: '1px solid var(--border-subtle)', display: 'flex', flexDirection: 'column', gap: '10px' }}>
              <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', flexWrap: 'wrap', gap: '8px' }}>
                <div>
                  <strong style={{ fontSize: '13px', color: 'var(--accent-purple)' }}>Fondo Ambiental Sutil en Interfaz (Oscuro y Claro)</strong>
                  <div style={{ fontSize: '11px', color: 'var(--text-muted)' }}>
                    Integra el logotipo o imagen corporativa como marca de agua sutil (4%–8% opacidad) sin interferir con tablas ni formularios.
                  </div>
                </div>
                <label style={{ display: 'flex', alignItems: 'center', gap: '8px', fontSize: '12.5px', fontWeight: 700, cursor: 'pointer' }}>
                  <input
                    type="checkbox"
                    checked={Boolean(formData.ambientBackgroundEnabled)}
                    onChange={e => setFormData({ ...formData, ambientBackgroundEnabled: e.target.checked })}
                    style={{ accentColor: 'var(--accent-purple)', width: '16px', height: '16px' }}
                  />
                  Habilitar Fondo Ambiental
                </label>
              </div>
              {formData.ambientBackgroundEnabled && (
                <div style={{ display: 'flex', flexWrap: 'wrap', alignItems: 'center', gap: '14px' }}>
                  <img src={ambientPreviewSrc} alt="Fondo ambiental" style={{ width: '42px', height: '42px', objectFit: 'contain', borderRadius: '8px', border: '1px solid var(--border-subtle)', padding: '2px' }} />
                  <div style={{ flex: '1 1 200px' }}>
                    <label style={{ fontSize: '11px', color: 'var(--text-muted)' }}>
                      Intensidad sutil: <strong>{Math.round((Number(formData.ambientBackgroundIntensity) || 0.06) * 100)}%</strong> (Rango seguro 4% - 8%)
                    </label>
                    <input
                      type="range"
                      min="0.04"
                      max="0.08"
                      step="0.005"
                      value={formData.ambientBackgroundIntensity}
                      onChange={e => setFormData({ ...formData, ambientBackgroundIntensity: Number(e.target.value) })}
                      style={{ width: '100%' }}
                    />
                  </div>
                  <div className="ar-toolbar">
                    <label className="ar-btn ar-btn-sm ar-btn-outline-cyan" style={{ cursor: 'pointer' }}>
                      Imagen Ambiental Distinta
                      <input type="file" accept="image/*" onChange={e => handleLogoFileUpload(e, 'ambientBackgroundLogo')} style={{ display: 'none' }} />
                    </label>
                    {formData.ambientBackgroundLogo && (
                      <button
                        type="button"
                        onClick={() => setFormData(prev => ({ ...prev, ambientBackgroundLogo: '' }))}
                        className="ar-btn ar-btn-sm ar-btn-secondary"
                      >
                        Usar Logo Principal
                      </button>
                    )}
                  </div>
                </div>
              )}
            </div>

            <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(240px, 1fr))', gap: '12px' }}>
              <div>
                <label style={{ fontSize: '11px', color: 'var(--text-muted)' }}>Razón Social / Inmobiliaria</label>
                <input className="ar-input" style={{ width: '100%' }} value={formData.name} onChange={e => setFormData({ ...formData, name: e.target.value })} />
              </div>
              <div>
                <label style={{ fontSize: '11px', color: 'var(--text-muted)' }}>Eslogan Institucional</label>
                <div className="ar-input-mic-row">
                  <input className="ar-input" value={formData.slogan} onChange={e => setFormData({ ...formData, slogan: e.target.value })} />
                  <VoiceMicButton onTranscript={(t) => setFormData({ ...formData, slogan: t })} />
                </div>
              </div>
              <div>
                <label style={{ fontSize: '11px', color: 'var(--text-muted)' }}>Teléfono de Contacto</label>
                <input className="ar-input" style={{ width: '100%' }} placeholder="+52 ..." value={formData.phone || ''} onChange={e => setFormData({ ...formData, phone: e.target.value })} />
              </div>
              <div>
                <label style={{ fontSize: '11px', color: 'var(--text-muted)' }}>Correo Comercial</label>
                <input type="email" className="ar-input" style={{ width: '100%' }} placeholder="ventas@inmobiliaria.com" value={formData.email || ''} onChange={e => setFormData({ ...formData, email: e.target.value })} />
              </div>
              <div>
                <label style={{ fontSize: '11px', color: 'var(--text-muted)' }}>Sitio Web Oficial</label>
                <input className="ar-input" style={{ width: '100%' }} placeholder="https://..." value={formData.website || ''} onChange={e => setFormData({ ...formData, website: e.target.value })} />
              </div>
              <div>
                <label style={{ fontSize: '11px', color: 'var(--text-muted)' }}>RFC Fiscal (opcional)</label>
                <input className="ar-input" style={{ width: '100%' }} placeholder="Opcional" value={formData.rfc} onChange={e => setFormData({ ...formData, rfc: e.target.value })} />
              </div>
              <div>
                <label style={{ fontSize: '11px', color: 'var(--text-muted)' }}>URL de Logotipo Personalizado</label>
                <input
                  className="ar-input"
                  style={{ width: '100%' }}
                  value={formData.useOfficialLogo ? OFFICIAL_LOGO : formData.logoUrl}
                  onChange={e => setFormData({ ...formData, useOfficialLogo: false, logoUrl: e.target.value })}
                />
              </div>
            </div>

            <div>
              <label style={{ fontSize: '11px', color: 'var(--text-muted)' }}>Cuentas Bancarias Autorizadas (para comprobantes y cotizaciones)</label>
              <textarea
                rows={2}
                className="ar-input"
                placeholder="Ej. BBVA: 0123456789 | CLABE: 01218000..."
                style={{ width: '100%' }}
                value={formData.bankAccounts}
                onChange={e => setFormData({ ...formData, bankAccounts: e.target.value })}
              />
            </div>

            {isAdminOrSuper && (
              <button type="submit" disabled={savingCompany} className="ar-btn ar-btn-primary" style={{ alignSelf: 'flex-start' }}>
                {savingCompany && <ActionSpinner />}
                {savingCompany ? 'Guardando...' : 'Guardar Marca y Logotipo'}
              </button>
            )}
          </form>

          {/* Respaldo Completo JSON Export + Import */}
          <div className="ar-card" style={{ padding: '20px', display: 'flex', flexDirection: 'column', gap: '16px' }}>
            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', flexWrap: 'wrap', gap: '14px' }}>
              <div>
                <h3 style={{ fontSize: '16px', fontWeight: 800, color: 'var(--accent-green)', margin: '0 0 4px 0' }}>
                  Respaldo y Restauración Completa de Base de Datos (.json)
                </h3>
                <p style={{ fontSize: '13px', color: 'var(--text-muted)', margin: 0 }}>
                  Exporta o importa el snapshot estructurado completo (proyectos, lotes, clientes, ventas, cobranza, usuarios y configuración).
                </p>
              </div>
              <div className="ar-toolbar">
                <button type="button" disabled={backingUp} onClick={handleBackupJson} className="ar-btn ar-btn-outline-green">
                  {backingUp ? <ActionSpinner /> : <DownloadIcon size={16} />}
                  {backingUp ? 'Generando...' : 'Exportar Base (.json)'}
                </button>
                {isAdminOrSuper && (
                  <label className="ar-btn ar-btn-outline-purple" style={{ cursor: restoringBackup ? 'not-allowed' : 'pointer' }}>
                    {restoringBackup && <ActionSpinner />}
                    {restoringBackup ? 'Restaurando...' : 'Importar Respaldo (.json)'}
                    <input type="file" accept=".json,application/json" disabled={restoringBackup} onChange={handleImportBackupJson} style={{ display: 'none' }} />
                  </label>
                )}
              </div>
            </div>

            {/* Sincronización con Google Drive / Dropbox / OneDrive */}
            <div style={{ borderTop: '1px solid var(--border-subtle)', paddingTop: '14px' }}>
              <div style={{ fontSize: '12px', fontWeight: 800, color: 'var(--accent-cyan)', marginBottom: '10px', display: 'flex', alignItems: 'center', gap: '6px' }}>
                <CloudCheckIcon size={16} color="var(--accent-cyan)" /> Respaldos en Nube Externa (Google Drive · Dropbox · OneDrive)
              </div>
              <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(250px, 1fr))', gap: '12px' }}>
                {[
                  { key: 'google_drive', title: 'Google Drive', color: 'var(--accent-cyan)' },
                  { key: 'dropbox', title: 'Dropbox', color: 'var(--accent-blue)' },
                  { key: 'onedrive', title: 'OneDrive', color: 'var(--accent-purple)' }
                ].map(prov => {
                  const cfg = cloudDrives[prov.key] || {};
                  return (
                    <div key={prov.key} style={{ padding: '12px', borderRadius: '12px', backgroundColor: 'var(--bg-surface)', border: '1px solid var(--border-subtle)', display: 'flex', flexDirection: 'column', gap: '8px' }}>
                      <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
                        <strong style={{ fontSize: '13px', color: prov.color }}>{prov.title}</strong>
                        <span style={{ fontSize: '10px', fontWeight: 700, color: cfg.lastSyncAt ? 'var(--accent-green)' : 'var(--text-muted)' }}>
                          {cfg.lastSyncAt ? `Último: ${cfg.lastSyncAt.slice(0, 10)}` : 'Sin respaldo'}
                        </span>
                      </div>
                      <input
                        className="ar-input"
                        placeholder="Cuenta / Correo vinculado"
                        value={cfg.accountEmail || ''}
                        onChange={e => setCloudDrives(p => ({ ...p, [prov.key]: { ...cfg, accountEmail: e.target.value } }))}
                        style={{ minHeight: '36px', fontSize: '12px' }}
                      />
                      <input
                        className="ar-input"
                        placeholder="Carpeta destino"
                        value={cfg.folderName || ''}
                        onChange={e => setCloudDrives(p => ({ ...p, [prov.key]: { ...cfg, folderName: e.target.value } }))}
                        style={{ minHeight: '36px', fontSize: '12px' }}
                      />
                      <div className="ar-toolbar" style={{ gap: '6px' }}>
                        <button
                          type="button"
                          onClick={async () => {
                            const updated = await ErpService.saveCloudDriveConfig(prov.key, { ...cfg, connected: Boolean(cfg.accountEmail) }, currentUser);
                            setCloudDrives(updated);
                            notify(`Configuración de ${prov.title} guardada.`);
                          }}
                          className="ar-btn ar-btn-sm ar-btn-secondary"
                        >
                          Vincular
                        </button>
                        <button
                          type="button"
                          onClick={() => handleCloudDriveBackup(prov.key)}
                          className="ar-btn ar-btn-sm ar-btn-outline-cyan"
                        >
                          Respaldar Ahora
                        </button>
                      </div>
                    </div>
                  );
                })}
              </div>
            </div>
          </div>
        </div>
      )}

      {activeTab === 'receipts' && (
        <form onSubmit={(e) => handleSaveAll(e, 'MODIFICACION_TIPO_COMPROBANTE')} className="ar-card" style={{ padding: '22px', display: 'flex', flexDirection: 'column', gap: '16px' }}>
          <h3 style={{ fontSize: '17px', fontWeight: 800, margin: 0, display: 'flex', alignItems: 'center', gap: '8px' }}>
            <ReceiptIcon size={20} color="var(--accent-cyan)" /> Configurador de Tipo de Comprobante (Carta, Oficio, 80mm, 58mm)
          </h3>

          <div className="ar-toolbar">
            <button
              type="button"
              onClick={() => setFormData({ ...formData, receiptDefaultFormat: 'a4' })}
              className={`ar-btn ${formData.receiptDefaultFormat === 'a4' ? 'ar-btn-primary' : 'ar-btn-secondary'}`}
            >
              Carta / A4
            </button>
            <button
              type="button"
              onClick={() => setFormData({ ...formData, receiptDefaultFormat: 'oficio' })}
              className={`ar-btn ${formData.receiptDefaultFormat === 'oficio' ? 'ar-btn-primary' : 'ar-btn-secondary'}`}
            >
              Oficio (216×356mm)
            </button>
            <button
              type="button"
              onClick={() => setFormData({ ...formData, receiptDefaultFormat: 'pos80' })}
              className={`ar-btn ${formData.receiptDefaultFormat === 'pos80' || formData.receiptDefaultFormat === 'pos' ? 'ar-btn-primary' : 'ar-btn-secondary'}`}
            >
              Térmico 80mm
            </button>
            <button
              type="button"
              onClick={() => setFormData({ ...formData, receiptDefaultFormat: 'pos58' })}
              className={`ar-btn ${formData.receiptDefaultFormat === 'pos58' ? 'ar-btn-primary' : 'ar-btn-secondary'}`}
            >
              Térmico 58mm
            </button>
          </div>

          <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(220px, 1fr))', gap: '12px' }}>
            <div>
              <label style={{ fontSize: '11px', color: 'var(--text-muted)' }}>Prefijo de Folio</label>
              <input className="ar-input" style={{ width: '100%' }} value={formData.folioPrefix} onChange={e => setFormData({ ...formData, folioPrefix: e.target.value })} />
            </div>
            <div>
              <label style={{ fontSize: '11px', color: 'var(--text-muted)' }}>Folio Consecutivo Inicial</label>
              <input type="number" className="ar-input tabular-nums" style={{ width: '100%' }} value={formData.nextFolioNumber} onChange={e => setFormData({ ...formData, nextFolioNumber: Number(e.target.value) || 1 })} />
            </div>
            <div>
              <label style={{ fontSize: '11px', color: 'var(--text-muted)' }}>Régimen Fiscal</label>
              <input className="ar-input" style={{ width: '100%' }} value={formData.fiscalRegime} onChange={e => setFormData({ ...formData, fiscalRegime: e.target.value })} />
            </div>
            <div>
              <label style={{ fontSize: '11px', color: 'var(--text-muted)' }}>Domicilio Fiscal / Comercial</label>
              <input className="ar-input" placeholder="Salida a Acaponeta, Boulevard Tecuala, Nayarit" style={{ width: '100%' }} value={formData.fiscalAddress} onChange={e => setFormData({ ...formData, fiscalAddress: e.target.value })} />
            </div>
          </div>

          <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(260px, 1fr))', gap: '12px' }}>
            <div>
              <label style={{ fontSize: '11px', color: 'var(--text-muted)' }}>Leyenda de Cobro / Comprobante</label>
              <textarea rows={2} className="ar-input" style={{ width: '100%' }} value={formData.paymentLegend} onChange={e => setFormData({ ...formData, paymentLegend: e.target.value })} />
            </div>
            <div>
              <label style={{ fontSize: '11px', color: 'var(--text-muted)' }}>Leyenda de Cancelación / Política</label>
              <textarea rows={2} className="ar-input" style={{ width: '100%' }} value={formData.cancellationLegend} onChange={e => setFormData({ ...formData, cancellationLegend: e.target.value })} />
            </div>
          </div>

          <label style={{ display: 'flex', alignItems: 'center', gap: '8px', fontSize: '13px', cursor: 'pointer' }}>
            <input
              type="checkbox"
              checked={formData.showLogoOnReceipts}
              onChange={e => setFormData({ ...formData, showLogoOnReceipts: e.target.checked })}
              style={{ accentColor: 'var(--accent-cyan)', width: '16px', height: '16px' }}
            />
            Incluir logotipo y eslogan corporativo en encabezados de recibos impresos y PDF
          </label>

          <button type="submit" disabled={savingCompany} className="ar-btn ar-btn-primary" style={{ alignSelf: 'flex-start' }}>
            {savingCompany && <ActionSpinner />}
            {savingCompany ? 'Guardando...' : 'Guardar Configuración de Comprobante'}
          </button>
        </form>
      )}

      {activeTab === 'views' && (
        <form onSubmit={(e) => handleSaveAll(e, 'MODIFICACION_CONFIGURACION_VISTA')} className="ar-card" style={{ padding: '22px', display: 'flex', flexDirection: 'column', gap: '18px' }}>
          <h3 style={{ fontSize: '17px', fontWeight: 800, margin: 0, display: 'flex', alignItems: 'center', gap: '8px' }}>
            <SparklesIcon size={20} color="var(--accent-cyan)" /> Tipo de Cambio de Vista y Persistencia Visual
          </h3>

          <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(260px, 1fr))', gap: '16px' }}>
            <div style={{ padding: '16px', borderRadius: '12px', backgroundColor: 'var(--bg-input)', border: '1px solid var(--border-subtle)' }}>
              <div style={{ fontSize: '12px', fontWeight: 800, marginBottom: '10px', color: 'var(--accent-cyan)' }}>Tema Visual (Oscuro / Claro)</div>
              <div className="ar-toolbar">
                <button
                  type="button"
                  onClick={() => onToggleDarkMode && onToggleDarkMode(true)}
                  className={`ar-btn ar-btn-sm ${isDarkMode ? 'ar-btn-primary' : 'ar-btn-secondary'}`}
                >
                  Modo Oscuro (#030712)
                </button>
                <button
                  type="button"
                  onClick={() => onToggleDarkMode && onToggleDarkMode(false)}
                  className={`ar-btn ar-btn-sm ${!isDarkMode ? 'ar-btn-primary' : 'ar-btn-secondary'}`}
                >
                  Modo Claro Limpio
                </button>
              </div>
            </div>

            <div style={{ padding: '16px', borderRadius: '12px', backgroundColor: 'var(--bg-input)', border: '1px solid var(--border-subtle)' }}>
              <div style={{ fontSize: '12px', fontWeight: 800, marginBottom: '10px', color: 'var(--accent-purple)' }}>Densidad de Interfaz</div>
              <div className="ar-toolbar">
                <button
                  type="button"
                  onClick={() => setFormData({ ...formData, uiDensity: 'comfortable' })}
                  className={`ar-btn ar-btn-sm ${formData.uiDensity === 'comfortable' ? 'ar-btn-purple' : 'ar-btn-secondary'}`}
                >
                  Cómoda (Estándar)
                </button>
                <button
                  type="button"
                  onClick={() => setFormData({ ...formData, uiDensity: 'compact' })}
                  className={`ar-btn ar-btn-sm ${formData.uiDensity === 'compact' ? 'ar-btn-purple' : 'ar-btn-secondary'}`}
                >
                  Compacta (Alta Densidad)
                </button>
              </div>
            </div>

            <div style={{ padding: '16px', borderRadius: '12px', backgroundColor: 'var(--bg-input)', border: '1px solid var(--border-subtle)' }}>
              <div style={{ fontSize: '12px', fontWeight: 800, marginBottom: '10px', color: 'var(--accent-green)' }}>Vista Predeterminada de Lotificación</div>
              <div className="ar-toolbar">
                <button
                  type="button"
                  onClick={() => setFormData({ ...formData, defaultLotsView: 'map' })}
                  className={`ar-btn ar-btn-sm ${formData.defaultLotsView === 'map' ? 'ar-btn-success' : 'ar-btn-secondary'}`}
                >
                  Plano Visual / Mapa
                </button>
                <button
                  type="button"
                  onClick={() => setFormData({ ...formData, defaultLotsView: 'table' })}
                  className={`ar-btn ar-btn-sm ${formData.defaultLotsView === 'table' ? 'ar-btn-success' : 'ar-btn-secondary'}`}
                >
                  Tabla de Inventario
                </button>
              </div>
            </div>
          </div>

          <button type="submit" disabled={savingCompany} className="ar-btn ar-btn-primary" style={{ alignSelf: 'flex-start' }}>
            {savingCompany && <ActionSpinner />}
            {savingCompany ? 'Guardando...' : 'Aplicar y Guardar Preferencias de Vista'}
          </button>
        </form>
      )}

      {activeTab === 'ai' && (
        <form onSubmit={handleSaveAiAndTerminal} className="ar-card" style={{ padding: '22px', display: 'flex', flexDirection: 'column', gap: '16px' }}>
          <h3 style={{ fontSize: '17px', fontWeight: 800, margin: 0, display: 'flex', alignItems: 'center', gap: '8px' }}>
            <SparklesIcon size={20} color="var(--accent-purple)" /> Configuración de Asistente IA AR Control Lotes y Terminal
          </h3>

          <div style={{ padding: '14px', borderRadius: '12px', backgroundColor: 'var(--bg-input)', border: '1px solid var(--border-subtle)', display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(220px, 1fr))', gap: '12px' }}>
            <div>
              <label style={{ fontSize: '11px', color: 'var(--text-muted)' }}>Nombre Personalizado de esta Terminal / Dispositivo</label>
              <input
                className="ar-input"
                style={{ width: '100%' }}
                placeholder={deviceCtx.device_name}
                value={terminalName}
                onChange={e => setTerminalName(e.target.value)}
              />
            </div>
            <div>
              <label style={{ fontSize: '11px', color: 'var(--text-muted)' }}>Identificador de Terminal / Hardware en Auditoría</label>
              <input className="ar-input" style={{ width: '100%', fontFamily: 'var(--font-mono)' }} readOnly value={deviceCtx.device_mac_or_id} />
            </div>
          </div>

          <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(220px, 1fr))', gap: '12px' }}>
            <div>
              <label style={{ fontSize: '11px', color: 'var(--text-muted)' }}>Motor de Análisis</label>
              <select className="ar-input" style={{ width: '100%' }} value={aiCfg.provider} onChange={e => setAiCfg({ ...aiCfg, provider: e.target.value })}>
                <option value="local_verified">Motor Analítico Real AR Control Lotes (Verificado)</option>
                <option value="private_connector">Conector Privado HTTPS Empresarial</option>
              </select>
            </div>
            <div>
              <label style={{ fontSize: '11px', color: 'var(--text-muted)' }}>Identificador de Motor</label>
              <input className="ar-input" style={{ width: '100%' }} value={aiCfg.model || ''} onChange={e => setAiCfg({ ...aiCfg, model: e.target.value })} placeholder="motor-erp-v1" />
            </div>
            <div>
              <label style={{ fontSize: '11px', color: 'var(--text-muted)' }}>Endpoint Personalizado (Opcional)</label>
              <input className="ar-input" style={{ width: '100%' }} value={aiCfg.endpoint || ''} onChange={e => setAiCfg({ ...aiCfg, endpoint: e.target.value })} placeholder="https://..." />
            </div>
            <div>
              <label style={{ fontSize: '11px', color: 'var(--text-muted)' }}>
                Clave API {aiCfg.apiKeyMasked ? `(Actual: ${aiCfg.apiKeyMasked})` : ''}
              </label>
              <input
                type="password"
                className="ar-input"
                style={{ width: '100%' }}
                placeholder="Pega tu clave API (no se imprime en auditoría)"
                value={aiCfg.apiKeyValue || ''}
                onChange={e => setAiCfg({ ...aiCfg, apiKeyValue: e.target.value })}
              />
            </div>
          </div>

          <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(220px, 1fr))', gap: '12px' }}>
            <div style={{ padding: '12px', borderRadius: '10px', backgroundColor: 'var(--bg-surface)', border: '1px solid var(--border-subtle)' }}>
              <div style={{ fontSize: '11px', fontWeight: 800, color: 'var(--accent-cyan)', marginBottom: '6px' }}>Roles con Acceso al Asistente IA</div>
              {Object.values(ROLES).map(r => (
                <label key={r} style={{ display: 'flex', alignItems: 'center', gap: '8px', fontSize: '12px', marginBottom: '4px', cursor: 'pointer' }}>
                  <input
                    type="checkbox"
                    checked={aiCfg.allowedRoles?.[r] !== false}
                    onChange={e => setAiCfg({ ...aiCfg, allowedRoles: { ...(aiCfg.allowedRoles || {}), [r]: e.target.checked } })}
                  />
                  <span>{r}</span>
                </label>
              ))}
            </div>
            <div style={{ padding: '12px', borderRadius: '10px', backgroundColor: 'var(--bg-surface)', border: '1px solid var(--border-subtle)' }}>
              <div style={{ fontSize: '11px', fontWeight: 800, color: 'var(--accent-purple)', marginBottom: '6px' }}>Funciones de IA Habilitadas</div>
              {[
                { key: 'executiveChat', label: 'Consultas ejecutivas sobre inventario/caja' },
                { key: 'paymentAnalysis', label: 'Análisis de cobranza y cartera vencida' },
                { key: 'contractClauses', label: 'Borrador de cláusulas contractuales' },
                { key: 'collectionSummary', label: 'Resúmenes de seguimiento CRM' }
              ].map(f => (
                <label key={f.key} style={{ display: 'flex', alignItems: 'center', gap: '8px', fontSize: '12px', marginBottom: '4px', cursor: 'pointer' }}>
                  <input
                    type="checkbox"
                    checked={aiCfg.enabledFeatures?.[f.key] !== false}
                    onChange={e => setAiCfg({ ...aiCfg, enabledFeatures: { ...(aiCfg.enabledFeatures || {}), [f.key]: e.target.checked } })}
                  />
                  <span>{f.label}</span>
                </label>
              ))}
            </div>
          </div>

          {aiTestResult && (
            <div style={{
              padding: '10px 14px',
              borderRadius: '10px',
              backgroundColor: aiTestResult.ok ? 'rgba(0,255,127,0.1)' : 'rgba(244,63,94,0.12)',
              border: `1px solid ${aiTestResult.ok ? 'var(--accent-green)' : 'var(--accent-rose)'}`,
              fontSize: '12px',
              fontWeight: 700
            }}>
              {aiTestResult.message}
            </div>
          )}

          <div className="ar-toolbar">
            <button type="submit" className="ar-btn ar-btn-primary">
              <CheckIcon size={15} /> Guardar Configuración IA y Terminal
            </button>
            <button type="button" disabled={testingAi} onClick={handleTestAiConnection} className="ar-btn ar-btn-outline-cyan">
              {testingAi && <ActionSpinner size={14} />}
              {testingAi ? 'Probando conexión...' : 'Probar Conexión API'}
            </button>
          </div>
        </form>
      )}

      {activeTab === 'email' && isAdminOrSuper && (
        <div style={{ display: 'flex', flexDirection: 'column', gap: '18px' }}>
          <form onSubmit={handleSaveMailConfig} className="ar-card" style={{ padding: '22px', display: 'flex', flexDirection: 'column', gap: '14px' }}>
            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', flexWrap: 'wrap', gap: '10px' }}>
              <div>
                <h3 style={{ fontSize: '17px', fontWeight: 800, margin: 0, display: 'flex', alignItems: 'center', gap: '8px' }}>
                  <MailIcon size={20} color="var(--accent-cyan)" /> Correo Institucional (Exclusivo SUPERADMIN y ADMINISTRADOR)
                </h3>
                <p style={{ fontSize: '12px', color: 'var(--text-muted)', margin: '4px 0 0 0' }}>
                  Vincula tu correo corporativo SMTP para enviar recibos de Caja, cotizaciones PDF, contratos, estados de cuenta y alertas de vencimiento.
                </p>
              </div>
              <span style={{
                padding: '5px 12px',
                borderRadius: '999px',
                fontSize: '11px',
                fontWeight: 900,
                backgroundColor: mailCfg.status === 'ACTIVO' ? 'rgba(0,255,127,0.14)' : mailCfg.status === 'ERROR' ? 'rgba(244,63,94,0.16)' : 'rgba(245,158,11,0.16)',
                color: mailCfg.status === 'ACTIVO' ? 'var(--accent-green)' : mailCfg.status === 'ERROR' ? 'var(--accent-rose)' : 'var(--accent-amber)',
                border: `1px solid ${mailCfg.status === 'ACTIVO' ? 'var(--accent-green)' : mailCfg.status === 'ERROR' ? 'var(--accent-rose)' : 'var(--accent-amber)'}`
              }}>
                ESTATUS: {mailCfg.status || 'SIN_CONFIGURAR'}
              </span>
            </div>

            <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(220px, 1fr))', gap: '12px' }}>
              <div>
                <label style={{ fontSize: '11px', color: 'var(--text-muted)' }}>Correo Institucional Remitente</label>
                <input type="email" required className="ar-input" style={{ width: '100%' }} placeholder="cobranza@tudominio.com" value={mailCfg.fromEmail} onChange={e => setMailCfg({ ...mailCfg, fromEmail: e.target.value })} />
              </div>
              <div>
                <label style={{ fontSize: '11px', color: 'var(--text-muted)' }}>Nombre Visible del Remitente</label>
                <input className="ar-input" style={{ width: '100%' }} placeholder="AR CONTROL LOTES" value={mailCfg.fromName} onChange={e => setMailCfg({ ...mailCfg, fromName: e.target.value })} />
              </div>
              <div>
                <label style={{ fontSize: '11px', color: 'var(--text-muted)' }}>Reply-To (Responder a)</label>
                <input type="email" className="ar-input" style={{ width: '100%' }} placeholder="atencion@tudominio.com" value={mailCfg.replyTo} onChange={e => setMailCfg({ ...mailCfg, replyTo: e.target.value })} />
              </div>
              <div>
                <label style={{ fontSize: '11px', color: 'var(--text-muted)' }}>Servidor SMTP</label>
                <input required className="ar-input" style={{ width: '100%' }} placeholder="smtp.tudominio.com" value={mailCfg.smtpHost} onChange={e => setMailCfg({ ...mailCfg, smtpHost: e.target.value })} />
              </div>
              <div>
                <label style={{ fontSize: '11px', color: 'var(--text-muted)' }}>Puerto SMTP y Cifrado</label>
                <div style={{ display: 'flex', gap: '8px' }}>
                  <input className="ar-input tabular-nums" style={{ width: '45%' }} value={mailCfg.smtpPort} onChange={e => setMailCfg({ ...mailCfg, smtpPort: e.target.value })} placeholder="587" />
                  <select className="ar-input" style={{ width: '55%' }} value={mailCfg.encryption} onChange={e => setMailCfg({ ...mailCfg, encryption: e.target.value })}>
                    <option value="TLS">TLS</option>
                    <option value="SSL">SSL</option>
                    <option value="STARTTLS">STARTTLS</option>
                  </select>
                </div>
              </div>
              <div>
                <label style={{ fontSize: '11px', color: 'var(--text-muted)' }}>Usuario de Autenticación SMTP</label>
                <input required className="ar-input" style={{ width: '100%' }} placeholder="usuario@tudominio.com" value={mailCfg.username} onChange={e => setMailCfg({ ...mailCfg, username: e.target.value })} />
              </div>
              <div>
                <label style={{ fontSize: '11px', color: 'var(--text-muted)' }}>
                  Contraseña / Token de Aplicación {mailCfg.passwordMasked ? `(${mailCfg.passwordMasked})` : ''}
                </label>
                <input type="password" className="ar-input" style={{ width: '100%' }} placeholder="Contraseña SMTP o App Token" value={mailCfg.passwordValue || ''} onChange={e => setMailCfg({ ...mailCfg, passwordValue: e.target.value })} />
              </div>
              <div>
                <label style={{ fontSize: '11px', color: 'var(--text-muted)' }}>Servidor IMAP (Opcional) + Puerto</label>
                <div style={{ display: 'flex', gap: '8px' }}>
                  <input className="ar-input" style={{ width: '65%' }} placeholder="imap.tudominio.com" value={mailCfg.imapHost} onChange={e => setMailCfg({ ...mailCfg, imapHost: e.target.value })} />
                  <input className="ar-input tabular-nums" style={{ width: '35%' }} placeholder="993" value={mailCfg.imapPort} onChange={e => setMailCfg({ ...mailCfg, imapPort: e.target.value })} />
                </div>
              </div>
            </div>

            <div>
              <label style={{ fontSize: '11px', color: 'var(--text-muted)' }}>Endpoint Seguro de Envío SMTP/API (Opcional)</label>
              <input className="ar-input" style={{ width: '100%' }} placeholder="https://.../send-email (usa servicio de correo en nube si está disponible)" value={mailCfg.relayEndpoint || ''} onChange={e => setMailCfg({ ...mailCfg, relayEndpoint: e.target.value })} />
            </div>

            <div>
              <label style={{ fontSize: '11px', color: 'var(--text-muted)' }}>Firma Corporativa HTML (con logotipo empresarial)</label>
              <textarea rows={3} className="ar-input" style={{ width: '100%', fontFamily: 'var(--font-mono)', fontSize: '12px' }} value={mailCfg.signatureHtml || ''} onChange={e => setMailCfg({ ...mailCfg, signatureHtml: e.target.value })} />
              <label style={{ display: 'inline-flex', alignItems: 'center', gap: '8px', fontSize: '12px', marginTop: '6px', cursor: 'pointer' }}>
                <input type="checkbox" checked={mailCfg.includeLogoInSignature !== false} onChange={e => setMailCfg({ ...mailCfg, includeLogoInSignature: e.target.checked })} />
                Incluir logotipo oficial de AR CONTROL LOTES en la firma de correos salientes
              </label>
            </div>

            <div style={{ display: 'flex', flexWrap: 'wrap', gap: '10px', alignItems: 'center' }}>
              <input type="email" className="ar-input" placeholder="Correo destinatario de prueba" value={testRecipient} onChange={e => setTestRecipient(e.target.value)} style={{ flex: '1 1 220px' }} />
              <button type="submit" className="ar-btn ar-btn-primary">
                <CheckIcon size={15} /> Guardar Configuración
              </button>
              <button type="button" disabled={testingMail} onClick={handleTestMailConnection} className="ar-btn ar-btn-outline-green">
                {testingMail && <ActionSpinner size={14} />}
                {testingMail ? 'Probando...' : 'Probar conexión y enviar correo de prueba'}
              </button>
            </div>

            {mailTestResult && (
              <div style={{
                padding: '10px 14px',
                borderRadius: '10px',
                backgroundColor: mailTestResult.ok ? 'rgba(0,255,127,0.1)' : 'rgba(244,63,94,0.12)',
                border: `1px solid ${mailTestResult.ok ? 'var(--accent-green)' : 'var(--accent-rose)'}`,
                fontSize: '12px',
                fontWeight: 700
              }}>
                {mailTestResult.message}
              </div>
            )}
          </form>

          <div className="ar-card" style={{ padding: '18px' }}>
            <h4 style={{ fontSize: '14px', fontWeight: 800, margin: '0 0 10px 0' }}>Bitácora de Correos Enviados / Preparados ({mailOutbox.length})</h4>
            {mailOutbox.length === 0 ? (
              <div style={{ fontSize: '12.5px', color: 'var(--text-muted)' }}>Aún no se han despachado correos desde Caja, Cotizaciones o Contratos.</div>
            ) : (
              <div className="ar-table-scroll">
                <table style={{ width: '100%', borderCollapse: 'collapse', fontSize: '12px' }}>
                  <thead>
                    <tr style={{ textAlign: 'left', color: 'var(--text-muted)', borderBottom: '1px solid var(--border-subtle)' }}>
                      <th style={{ padding: '6px' }}>Fecha</th>
                      <th style={{ padding: '6px' }}>Para</th>
                      <th style={{ padding: '6px' }}>Asunto</th>
                      <th style={{ padding: '6px' }}>Documento</th>
                      <th style={{ padding: '6px' }}>Estatus</th>
                    </tr>
                  </thead>
                  <tbody>
                    {mailOutbox.slice(0, 15).map(m => (
                      <tr key={m.id} style={{ borderBottom: '1px solid var(--border-subtle)' }}>
                        <td style={{ padding: '6px' }}>{(m.created_at || '').replace('T', ' ').slice(0, 16)}</td>
                        <td style={{ padding: '6px', fontWeight: 700 }}>{m.to}</td>
                        <td style={{ padding: '6px' }}>{m.subject}</td>
                        <td style={{ padding: '6px' }}>{m.docType} {m.folio}</td>
                        <td style={{ padding: '6px', color: m.status === 'ENVIADO_SMTP' ? 'var(--accent-green)' : 'var(--accent-cyan)', fontWeight: 700 }}>{m.status}</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            )}
          </div>
        </div>
      )}
      <SignaturePadModal
        isOpen={Boolean(sigPadTarget)}
        onClose={() => setSigPadTarget(null)}
        mode="profile"
        defaultSignerName={sigPadTarget === 'newUser' ? newUser.name : (sigPadTarget?.name || '')}
        user={currentUser}
        onToast={notify}
        onConfirm={async (res) => {
          if (sigPadTarget === 'newUser') {
            setNewUser(prev => ({ ...prev, signatureDataUrl: res.dataUrl, signaturePdfUrl: res.pdfImageDataUrl || res.dataUrl }));
          } else if (sigPadTarget?.userId) {
            const upd = await DataService.updateUserRecord({
              userId: sigPadTarget.userId,
              patch: { signatureDataUrl: res.dataUrl, signaturePdfUrl: res.pdfImageDataUrl || res.dataUrl },
              actorUser: currentUser
            });
            if (upd.success) {
              setUsers(upd.users);
              if (currentUser && upd.user?.id === currentUser.id && onUserUpdated) {
                onUserUpdated({ ...currentUser, ...upd.user });
              }
            }
          }
        }}
      />

      <CameraCaptureModal
        isOpen={Boolean(cameraTarget)}
        title="Tomar Fotografía de Perfil"
        onClose={() => setCameraTarget(null)}
        onCapture={async (dataUrl) => {
          if (cameraTarget === 'newUser') {
            setNewUser(prev => ({ ...prev, avatarUrl: dataUrl }));
          } else if (cameraTarget?.userId) {
            const upd = await DataService.updateUserRecord({
              userId: cameraTarget.userId,
              patch: { avatarUrl: dataUrl },
              actorUser: currentUser
            });
            if (upd.success) {
              setUsers(upd.users);
              if (currentUser && upd.user?.id === currentUser.id && onUserUpdated) {
                onUserUpdated({ ...currentUser, ...upd.user });
              }
              notify('✅ Foto de perfil guardada.');
            }
          }
        }}
      />
    </div>
  );
}
