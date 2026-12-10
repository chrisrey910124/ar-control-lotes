import React, { useState, useEffect } from 'react';
import { BuildingIcon, UsersIcon, ShieldLockIcon, DownloadIcon, PlusIcon, ReceiptIcon, SparklesIcon } from '../components/Icons';
import { ActionSpinner } from '../components/UIPrimitives';
import { ROLES, MODULE_LIST, ACTION_KEYS, DEFAULT_ROLE_PERMISSIONS, normalizeRoleCode } from '../lib/permissions';
import { DataService } from '../lib/supabaseClient';
import { ErpService } from '../lib/erpService';

const TAB_STORAGE_KEY = 'ar_settings_tab';
const OFFICIAL_LOGO = '/assets/aistudio/app_logo_action_3fb2cecf.png';

export default function SettingsView({
  companySettings,
  isDarkMode = true,
  onToggleDarkMode,
  onSaveSettings,
  currentUser,
  initialTab = 'company',
  onToast
}) {
  const [activeTab, setActiveTab] = useState(() => {
    try { return sessionStorage.getItem(TAB_STORAGE_KEY) || initialTab; } catch { return initialTab; }
  });

  const [formData, setFormData] = useState({
    name: companySettings?.name || 'AR CONTROL INTELIGENTE',
    rfc: companySettings?.rfc || 'ACI261019HDR',
    fiscalRegime: companySettings?.fiscalRegime || '601 - General de Ley Personas Morales',
    fiscalAddress: companySettings?.fiscalAddress || 'Carretera Nacional Km 42, Monterrey, Nuevo León',
    slogan: companySettings?.slogan || 'Control Inmobiliario Inteligente y Trazabilidad Financiera',
    useOfficialLogo: companySettings?.useOfficialLogo !== false,
    logoUrl: companySettings?.logoUrl || OFFICIAL_LOGO,
    bankAccounts: companySettings?.bankAccounts || 'BBVA Bancomer: 0123456789 | CLABE: 012180001234567890',
    receiptDefaultFormat: companySettings?.receiptDefaultFormat || 'a4',
    folioPrefix: companySettings?.folioPrefix || 'REC-',
    nextFolioNumber: companySettings?.nextFolioNumber ?? 1025,
    paymentLegend: companySettings?.paymentLegend || 'Este comprobante acredita el abono aplicado a su estado de cuenta inmobiliario.',
    cancellationLegend: companySettings?.cancellationLegend || 'Cancelación sujeta a autorización administrativa y conservación de historial.',
    showLogoOnReceipts: companySettings?.showLogoOnReceipts !== false,
    uiDensity: companySettings?.uiDensity || 'comfortable',
    defaultLotsView: companySettings?.defaultLotsView || 'map'
  });

  const [users, setUsers] = useState([]);
  const [selectedUserId, setSelectedUserId] = useState('');
  const [newUser, setNewUser] = useState({ name: '', email: '', role: ROLES.ASESOR });
  const [savingCompany, setSavingCompany] = useState(false);
  const [addingUser, setAddingUser] = useState(false);
  const [backingUp, setBackingUp] = useState(false);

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
    DataService.getUsersWithPermissions().then(list => {
      setUsers(list);
      if (list[0]) setSelectedUserId(list[0].id);
    });
  }, []);

  const roleCode = normalizeRoleCode(currentUser?.role);
  const isAdminOrSuper = roleCode === ROLES.SUPERADMIN || roleCode === ROLES.ADMINISTRADOR;
  const selectedUser = users.find(u => u.id === selectedUserId) || users[0];

  const handleSaveAll = async (e, auditAction = 'MODIFICACION_CONFIGURACION', detailsOverride = null) => {
    if (e && e.preventDefault) e.preventDefault();
    if (savingCompany) return;
    setSavingCompany(true);
    try {
      if (onSaveSettings) onSaveSettings(formData);
      await ErpService.logAuditAction({
        user: currentUser,
        action: auditAction,
        module: 'Configuración y Personalización',
        details: detailsOverride || `Configuración actualizada: "${formData.name}" | Comprobante: ${formData.receiptDefaultFormat.toUpperCase()} (${formData.folioPrefix}${formData.nextFolioNumber}) | Vista: ${formData.defaultLotsView}/${formData.uiDensity}.`
      });
    } finally {
      setSavingCompany(false);
    }
  };

  const handleLogoFileUpload = (e) => {
    const file = e.target.files?.[0];
    if (!file) return;
    if (file.size > 1500000) {
      notify('El archivo excede 1.5 MB. Selecciona un logotipo optimizado (PNG/JPG/SVG).', 'error');
      return;
    }
    const reader = new FileReader();
    reader.onload = () => {
      if (typeof reader.result === 'string') {
        setFormData(prev => ({ ...prev, useOfficialLogo: false, logoUrl: reader.result }));
        notify('Logotipo personalizado cargado en vista previa. Presiona Guardar para aplicar.', 'info');
      }
    };
    reader.readAsDataURL(file);
  };

  const handleAddUser = async (e) => {
    e.preventDefault();
    if (!isAdminOrSuper || !newUser.name || !newUser.email || addingUser) return;
    setAddingUser(true);
    try {
      const record = {
        id: `u-${Date.now()}`,
        name: newUser.name.trim(),
        full_name: newUser.name.trim(),
        email: newUser.email.trim(),
        role: newUser.role,
        status: 'Activo',
        is_active: true,
        permissionsOverrides: {}
      };
      const updated = [...users, record];
      setUsers(updated);
      await DataService.saveUsersList(updated);
      await ErpService.logAuditAction({
        user: currentUser,
        action: 'ALTA_USUARIO_RBAC',
        module: 'Usuarios y Permisos',
        details: `Usuario "${record.email}" registrado con rol ${record.role}.`
      });
      setNewUser({ name: '', email: '', role: ROLES.ASESOR });
      notify(`✅ Usuario ${record.name} agregado.`);
    } finally {
      setAddingUser(false);
    }
  };

  const handleRoleChange = async (userId, nextRole) => {
    if (!isAdminOrSuper) return;
    const updated = await DataService.updateUserRole(userId, nextRole);
    setUsers(updated);
    await ErpService.logAuditAction({
      user: currentUser,
      action: 'CAMBIO_ROL_USUARIO',
      module: 'Usuarios y Permisos',
      details: `Rol de usuario ${userId} cambiado a ${nextRole}.`
    });
    notify(`✅ Rol actualizado a ${nextRole}.`);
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
      const [projects, lots, clients] = await Promise.all([
        DataService.getProjects(),
        DataService.getLots(),
        DataService.getClients()
      ]);
      const payload = {
        timestamp: new Date().toISOString(),
        version: 'v3.0.0-ERP-PRODUCCION',
        company: formData,
        projects,
        lots,
        clients,
        users
      };
      const dataStr = 'data:text/json;charset=utf-8,' + encodeURIComponent(JSON.stringify(payload, null, 2));
      const a = document.createElement('a');
      a.setAttribute('href', dataStr);
      a.setAttribute('download', `AR_CONTROL_LOTES_RESPALDO_${new Date().toISOString().slice(0, 10)}.json`);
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

  const activeLogoPreview = formData.useOfficialLogo ? OFFICIAL_LOGO : (formData.logoUrl || OFFICIAL_LOGO);

  return (
    <div style={{ maxWidth: '1440px', margin: '0 auto', padding: '24px 20px', color: 'var(--text-main)', minWidth: 0 }}>
      <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', flexWrap: 'wrap', gap: '12px', marginBottom: '20px' }}>
        <div>
          <h1 style={{ fontSize: '24px', fontWeight: 800, margin: 0, display: 'flex', alignItems: 'center', gap: '10px' }}>
            <ShieldLockIcon size={24} color="var(--accent-cyan)" /> Configuración Personalizada, Comprobantes y RBAC
          </h1>
          <p style={{ fontSize: '13px', color: 'var(--text-muted)', margin: '4px 0 0 0' }}>
            Personalización integral de logotipo, eslogan, formatos de comprobante, preferencias de vista y matriz de usuarios/roles.
          </p>
        </div>
        <div className="ar-toolbar">
          <button
            type="button"
            onClick={() => setActiveTab('company')}
            className={`ar-btn ${activeTab === 'company' ? 'ar-btn-primary' : 'ar-btn-secondary'}`}
          >
            Marca, Logo y Eslogan
          </button>
          <button
            type="button"
            onClick={() => setActiveTab('receipts')}
            className={`ar-btn ${activeTab === 'receipts' ? 'ar-btn-primary' : 'ar-btn-secondary'}`}
          >
            Tipo de Comprobante
          </button>
          <button
            type="button"
            onClick={() => setActiveTab('views')}
            className={`ar-btn ${activeTab === 'views' ? 'ar-btn-primary' : 'ar-btn-secondary'}`}
          >
            Cambio de Vista
          </button>
          <button
            type="button"
            onClick={() => setActiveTab('permissions')}
            className={`ar-btn ${activeTab === 'permissions' ? 'ar-btn-purple' : 'ar-btn-secondary'}`}
          >
            Usuarios y Roles RBAC
          </button>
        </div>
      </div>

      {activeTab === 'permissions' && (
        <div style={{ display: 'flex', flexDirection: 'column', gap: '20px' }}>
          {isAdminOrSuper && (
            <form onSubmit={handleAddUser} className="ar-card ar-toolbar" style={{ padding: '18px' }}>
              <input className="ar-input" placeholder="Nombre completo" required value={newUser.name} onChange={e => setNewUser({ ...newUser, name: e.target.value })} style={{ flex: '1 1 200px' }} />
              <input className="ar-input" type="email" placeholder="correo@arcontrolinteligente.com" required value={newUser.email} onChange={e => setNewUser({ ...newUser, email: e.target.value })} style={{ flex: '1 1 220px' }} />
              <select className="ar-input" value={newUser.role} onChange={e => setNewUser({ ...newUser, role: e.target.value })}>
                {Object.values(ROLES).map(r => <option key={r} value={r}>{r}</option>)}
              </select>
              <button type="submit" disabled={addingUser} className="ar-btn ar-btn-purple">
                {addingUser ? <ActionSpinner /> : <PlusIcon size={16} />}
                {addingUser ? 'Registrando...' : 'Registrar Usuario'}
              </button>
            </form>
          )}

          <div className="ar-card" style={{ padding: '20px' }}>
            <h3 style={{ fontSize: '16px', fontWeight: 800, marginBottom: '12px', display: 'flex', alignItems: 'center', gap: '8px' }}>
              <UsersIcon size={18} color="var(--accent-cyan)" /> Usuarios del Sistema
            </h3>
            <div className="ar-table-scroll">
              <table style={{ width: '100%', borderCollapse: 'collapse', fontSize: '13px', minWidth: '580px' }}>
                <thead>
                  <tr style={{ textAlign: 'left', color: 'var(--text-muted)', borderBottom: '1px solid var(--border-subtle)' }}>
                    <th style={{ padding: '8px' }}>Usuario</th>
                    <th style={{ padding: '8px' }}>Correo</th>
                    <th style={{ padding: '8px' }}>Rol</th>
                    <th style={{ padding: '8px' }}>Matriz Individual</th>
                  </tr>
                </thead>
                <tbody>
                  {users.map(u => (
                    <tr key={u.id} style={{ borderBottom: '1px solid var(--border-subtle)', backgroundColor: selectedUser?.id === u.id ? 'rgba(0,245,255,0.06)' : 'transparent' }}>
                      <td style={{ padding: '10px 8px', fontWeight: 700 }}>{u.name}</td>
                      <td style={{ padding: '10px 8px', color: 'var(--text-muted)' }}>{u.email}</td>
                      <td style={{ padding: '10px 8px' }}>
                        <select
                          disabled={!isAdminOrSuper}
                          className="ar-input"
                          value={normalizeRoleCode(u.role)}
                          onChange={e => handleRoleChange(u.id, e.target.value)}
                        >
                          {Object.values(ROLES).map(r => <option key={r} value={r}>{r}</option>)}
                        </select>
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
                  ))}
                </tbody>
              </table>
            </div>
          </div>

          {selectedUser && (
            <div className="ar-card" style={{ padding: '20px' }}>
              <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '12px', flexWrap: 'wrap', gap: '8px' }}>
                <h3 style={{ fontSize: '16px', fontWeight: 800, margin: 0 }}>
                  Matriz Granular de Permisos: <span style={{ color: 'var(--accent-cyan)' }}>{selectedUser.name}</span> ({normalizeRoleCode(selectedUser.role)})
                </h3>
                {['SUPERADMIN', 'ADMINISTRADOR'].includes(normalizeRoleCode(selectedUser.role)) && (
                  <span style={{ fontSize: '12px', color: 'var(--accent-green)', fontWeight: 700 }}>
                    Acceso Total Garantizado por Rol Administrativo
                  </span>
                )}
              </div>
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
                  <input type="file" accept="image/*" onChange={handleLogoFileUpload} style={{ display: 'none' }} />
                </label>
              </div>
            </div>

            <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(240px, 1fr))', gap: '12px' }}>
              <div>
                <label style={{ fontSize: '11px', color: 'var(--text-muted)' }}>Razón Social / Marca</label>
                <input className="ar-input" style={{ width: '100%' }} value={formData.name} onChange={e => setFormData({ ...formData, name: e.target.value })} />
              </div>
              <div>
                <label style={{ fontSize: '11px', color: 'var(--text-muted)' }}>Eslogan Institucional</label>
                <input className="ar-input" style={{ width: '100%' }} value={formData.slogan} onChange={e => setFormData({ ...formData, slogan: e.target.value })} />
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
              <div>
                <label style={{ fontSize: '11px', color: 'var(--text-muted)' }}>RFC Fiscal</label>
                <input className="ar-input" style={{ width: '100%' }} value={formData.rfc} onChange={e => setFormData({ ...formData, rfc: e.target.value })} />
              </div>
            </div>

            <div>
              <label style={{ fontSize: '11px', color: 'var(--text-muted)' }}>Cuentas Bancarias</label>
              <textarea rows={2} className="ar-input" style={{ width: '100%' }} value={formData.bankAccounts} onChange={e => setFormData({ ...formData, bankAccounts: e.target.value })} />
            </div>

            <button type="submit" disabled={savingCompany} className="ar-btn ar-btn-primary" style={{ alignSelf: 'flex-start' }}>
              {savingCompany && <ActionSpinner />}
              {savingCompany ? 'Guardando...' : 'Guardar Marca y Logotipo'}
            </button>
          </form>

          <div className="ar-card" style={{ padding: '20px', display: 'flex', justifyContent: 'space-between', alignItems: 'center', flexWrap: 'wrap', gap: '14px' }}>
            <div>
              <h3 style={{ fontSize: '16px', fontWeight: 800, color: 'var(--accent-green)', margin: '0 0 4px 0' }}>Respaldo Completo del Sistema (.json)</h3>
              <p style={{ fontSize: '13px', color: 'var(--text-muted)', margin: 0 }}>Descarga un snapshot estructurado con proyectos, lotes, clientes, usuarios y configuración.</p>
            </div>
            <button type="button" disabled={backingUp} onClick={handleBackupJson} className="ar-btn ar-btn-outline-green">
              {backingUp ? <ActionSpinner /> : <DownloadIcon size={16} />}
              {backingUp ? 'Generando...' : 'Generar Respaldo (.json)'}
            </button>
          </div>
        </div>
      )}

      {activeTab === 'receipts' && (
        <form onSubmit={(e) => handleSaveAll(e, 'MODIFICACION_TIPO_COMPROBANTE')} className="ar-card" style={{ padding: '22px', display: 'flex', flexDirection: 'column', gap: '16px' }}>
          <h3 style={{ fontSize: '17px', fontWeight: 800, margin: 0, display: 'flex', alignItems: 'center', gap: '8px' }}>
            <ReceiptIcon size={20} color="var(--accent-cyan)" /> Configurador de Tipo de Comprobante (Recibo / Ticket)
          </h3>

          <div className="ar-toolbar">
            <button
              type="button"
              onClick={() => setFormData({ ...formData, receiptDefaultFormat: 'a4' })}
              className={`ar-btn ${formData.receiptDefaultFormat === 'a4' ? 'ar-btn-primary' : 'ar-btn-secondary'}`}
            >
              Formato Carta / A4 (Oficial)
            </button>
            <button
              type="button"
              onClick={() => setFormData({ ...formData, receiptDefaultFormat: 'pos' })}
              className={`ar-btn ${formData.receiptDefaultFormat === 'pos' ? 'ar-btn-primary' : 'ar-btn-secondary'}`}
            >
              Ticket Térmico 80mm (POS)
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
              <input className="ar-input" style={{ width: '100%' }} value={formData.fiscalAddress} onChange={e => setFormData({ ...formData, fiscalAddress: e.target.value })} />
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
    </div>
  );
}
