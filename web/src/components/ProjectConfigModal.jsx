import React, { useState, useEffect } from 'react';
import { BuildingIcon, XIcon, CheckIcon, UsersIcon, FileTextIcon, MapPinIcon } from './Icons';
import { ErpService } from '../lib/erpService';
import { DataService } from '../lib/supabaseClient';
import { canEditInterestRate } from '../lib/permissions';
import { ActionSpinner } from './UIPrimitives';

const MODULE_OPTIONS = [
  { id: 'dashboard', label: 'Dashboard' },
  { id: 'map', label: 'Mapa 2D/3D' },
  { id: 'lots', label: 'Inventario' },
  { id: 'crm', label: 'CRM / Clientes' },
  { id: 'quotations', label: 'Cotizaciones' },
  { id: 'reservations', label: 'Apartados' },
  { id: 'sales', label: 'Ventas' },
  { id: 'cash_register', label: 'Caja' },
  { id: 'finance', label: 'Cobranza' },
  { id: 'urbanization', label: 'Urbanización' }
];

export function ProjectConfigModal({ isOpen, onClose, project = null, user, onToast, onSaved }) {
  const isEditing = Boolean(project?.id);
  const allowInterestEdit = canEditInterestRate(user);
  const [step, setStep] = useState(1);
  const [teamUsers, setTeamUsers] = useState([]);
  const [gpsLoading, setGpsLoading] = useState(false);
  const [saving, setSaving] = useState(false);
  const [codeError, setCodeError] = useState('');

  const [formData, setFormData] = useState({
    name: '',
    code: '',
    location_text: '',
    gps_lat: '',
    gps_lng: '',
    total_area_m2: '',
    status: 'ACTIVO',
    stages_text: 'Etapa 1',
    default_price_m2: '',
    default_interest_rate: '1.5',
    contract_template_promise: '',
    contract_template_deed: '',
    assigned_advisors: '',
    assigned_cashiers: '',
    active_modules: MODULE_OPTIONS.map(m => m.id).join(', ')
  });

  useEffect(() => {
    if (!isOpen) return;
    setStep(1);
    setCodeError('');
    setFormData({
      name: project?.name || '',
      code: project?.code || '',
      location_text: project?.location_text || '',
      gps_lat: project?.gps_lat || '',
      gps_lng: project?.gps_lng || '',
      total_area_m2: project?.total_area_m2 || '',
      status: project?.status || 'ACTIVO',
      stages_text: project?.stages_text || 'Etapa 1',
      default_price_m2: project?.default_price_m2 || '',
      default_interest_rate: project?.default_interest_rate ?? '1.5',
      contract_template_promise: project?.contract_template_promise || '',
      contract_template_deed: project?.contract_template_deed || '',
      assigned_advisors: project?.assigned_advisors || '',
      assigned_cashiers: project?.assigned_cashiers || '',
      active_modules: project?.active_modules || MODULE_OPTIONS.map(m => m.id).join(', ')
    });
    DataService.getUsers().then(u => setTeamUsers(u || [])).catch(() => {});
  }, [isOpen, project]);

  if (!isOpen) return null;

  const handleCaptureGps = () => {
    if (!navigator?.geolocation) {
      if (onToast) onToast('Geolocalización no disponible en este navegador.', 'error');
      return;
    }
    setGpsLoading(true);
    navigator.geolocation.getCurrentPosition(
      (pos) => {
        setFormData(prev => ({
          ...prev,
          gps_lat: pos.coords.latitude.toFixed(6),
          gps_lng: pos.coords.longitude.toFixed(6)
        }));
        setGpsLoading(false);
        if (onToast) onToast('📍 Coordenadas GPS capturadas del dispositivo.', 'success');
      },
      () => {
        setGpsLoading(false);
        if (onToast) onToast('No se obtuvo permiso GPS; puedes capturar latitud y longitud manualmente.', 'error');
      },
      { enableHighAccuracy: true, timeout: 8000 }
    );
  };

  const handleImportContractFile = (fieldKey, e) => {
    const file = e.target.files?.[0];
    if (!file) return;
    const reader = new FileReader();
    reader.onload = () => {
      setFormData(prev => ({ ...prev, [fieldKey]: String(reader.result || '') }));
      if (onToast) onToast(`Plantilla "${file.name}" cargada al proyecto.`, 'success');
    };
    reader.readAsText(file);
    e.target.value = '';
  };

  const toggleModule = (modId) => {
    const current = String(formData.active_modules || '').split(',').map(s => s.trim()).filter(Boolean);
    const exists = current.includes(modId);
    const next = exists ? current.filter(m => m !== modId) : [...current, modId];
    setFormData(prev => ({ ...prev, active_modules: next.join(', ') }));
  };

  const handleSave = async (e) => {
    e.preventDefault();
    if (saving) return;
    if (!formData.name.trim() || !formData.code.trim()) {
      setStep(1);
      setCodeError('Nombre y clave del proyecto son obligatorios.');
      return;
    }

    const unique = await DataService.isProjectCodeUnique(formData.code, project?.id);
    if (!unique) {
      setStep(1);
      setCodeError(`La clave "${formData.code.trim().toUpperCase()}" ya existe en otro desarrollo.`);
      return;
    }

    setSaving(true);
    setCodeError('');
    try {
      const payload = {
        ...formData,
        id: project?.id,
        name: formData.name.trim(),
        code: formData.code.trim().toUpperCase(),
        total_area_m2: Number(formData.total_area_m2) || 0,
        default_price_m2: Number(formData.default_price_m2) || 0,
        default_interest_rate: Number(formData.default_interest_rate) || 0,
        updated_at: new Date().toISOString()
      };

      const updatedList = isEditing
        ? await DataService.updateProject(project.id, payload)
        : await DataService.addProject(payload);

      await ErpService.logAuditAction({
        user,
        action: isEditing ? 'EDICION_PROYECTO_INMOBILIARIO' : 'CREACION_PROYECTO_INMOBILIARIO',
        module: 'Desarrollos y Proyectos',
        after_data: payload,
        details: `Proyecto "${payload.name}" (${payload.code}) ${isEditing ? 'actualizado' : 'registrado'} con tasa ${payload.default_interest_rate}%.`
      });

      if (onToast) onToast(`✅ Proyecto ${payload.name} guardado correctamente.`, 'success');
      if (onSaved) onSaved(updatedList, payload);
      onClose();
    } finally {
      setSaving(false);
    }
  };

  const advisorsList = teamUsers.filter(u => ['ASESOR', 'GERENTE', 'ADMINISTRADOR', 'SUPERADMIN'].includes(String(u.role || '').toUpperCase()));
  const cashiersList = teamUsers.filter(u => ['CAJA', 'ADMINISTRADOR', 'SUPERADMIN'].includes(String(u.role || '').toUpperCase()));
  const activeModulesSet = new Set(String(formData.active_modules || '').split(',').map(s => s.trim()).filter(Boolean));

  return (
    <div onClick={onClose} className="no-print ar-modal-backdrop" style={{ zIndex: 10150 }}>
      <div
        onClick={e => e.stopPropagation()}
        className="ar-card ar-modal-panel"
        style={{
          maxWidth: '780px',
          padding: '24px',
          display: 'flex',
          flexDirection: 'column',
          gap: '16px'
        }}
      >
        <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', borderBottom: '1px solid var(--border-subtle)', paddingBottom: '12px' }}>
          <div style={{ display: 'flex', alignItems: 'center', gap: '10px' }}>
            <BuildingIcon size={22} color="var(--accent-cyan)" />
            <div>
              <h2 style={{ fontSize: '18px', fontWeight: 800, margin: 0 }}>
                {isEditing ? `Editar Proyecto: ${project.name}` : 'Registrar Nuevo Proyecto Inmobiliario'}
              </h2>
              <div style={{ fontSize: '11px', color: 'var(--text-muted)' }}>
                Paso {step} de 4 · Configuración multi-proyecto real
              </div>
            </div>
          </div>
          <button type="button" onClick={onClose} aria-label="Cerrar" className="ar-btn ar-btn-sm ar-btn-secondary" style={{ width: '36px', padding: 0 }}>
            <XIcon size={18} />
          </button>
        </div>

        {/* Stepper Tabs */}
        <div style={{ display: 'flex', gap: '8px', flexWrap: 'wrap' }}>
          {[
            { id: 1, label: '1. Datos y GPS' },
            { id: 2, label: '2. Etapas y Finanzas' },
            { id: 3, label: '3. Contratos' },
            { id: 4, label: '4. Equipo y Módulos' }
          ].map(tab => (
            <button
              key={tab.id}
              type="button"
              onClick={() => setStep(tab.id)}
              className={`ar-btn ar-btn-sm ${step === tab.id ? 'ar-btn-primary ar-btn-validated' : 'ar-btn-secondary'}`}
              style={{ flex: '1 1 auto' }}
            >
              {tab.label}
            </button>
          ))}
        </div>

        <form onSubmit={handleSave} style={{ display: 'flex', flexDirection: 'column', gap: '16px' }}>
          {codeError && (
            <div style={{ padding: '10px 12px', borderRadius: '12px', backgroundColor: 'rgba(255,51,102,0.12)', border: '1px solid var(--accent-rose)', color: 'var(--accent-rose)', fontSize: '12px', fontWeight: 700 }}>
              {codeError}
            </div>
          )}

          {step === 1 && (
            <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(220px, 1fr))', gap: '12px' }}>
              <div>
                <label style={{ fontSize: '11px', fontWeight: 700, color: 'var(--text-muted)' }}>Nombre del Desarrollo *</label>
                <input className="ar-input" style={{ width: '100%' }} required value={formData.name} onChange={e => setFormData({ ...formData, name: e.target.value })} placeholder="Nombre oficial del desarrollo" />
              </div>
              <div>
                <label style={{ fontSize: '11px', fontWeight: 700, color: 'var(--text-muted)' }}>Clave Única / Código *</label>
                <input className="ar-input" style={{ width: '100%', textTransform: 'uppercase' }} required value={formData.code} onChange={e => setFormData({ ...formData, code: e.target.value })} placeholder="Ej. PROY-01" />
              </div>
              <div>
                <label style={{ fontSize: '11px', fontWeight: 700, color: 'var(--text-muted)' }}>Ubicación / Dirección</label>
                <input className="ar-input" style={{ width: '100%' }} value={formData.location_text} onChange={e => setFormData({ ...formData, location_text: e.target.value })} placeholder="Municipio, Estado y Dirección" />
              </div>
              <div>
                <label style={{ fontSize: '11px', fontWeight: 700, color: 'var(--text-muted)' }}>Superficie Total (m²)</label>
                <input type="number" min="0" step="0.01" className="ar-input" style={{ width: '100%' }} value={formData.total_area_m2} onChange={e => setFormData({ ...formData, total_area_m2: e.target.value })} placeholder="0" />
              </div>
              <div>
                <label style={{ fontSize: '11px', fontWeight: 700, color: 'var(--text-muted)' }}>Latitud GPS (GIS)</label>
                <input className="ar-input" style={{ width: '100%' }} value={formData.gps_lat} onChange={e => setFormData({ ...formData, gps_lat: e.target.value })} placeholder="Ej. 25.686614" />
              </div>
              <div>
                <label style={{ fontSize: '11px', fontWeight: 700, color: 'var(--text-muted)' }}>Longitud GPS (GIS)</label>
                <input className="ar-input" style={{ width: '100%' }} value={formData.gps_lng} onChange={e => setFormData({ ...formData, gps_lng: e.target.value })} placeholder="Ej. -100.316113" />
              </div>
              <div>
                <label style={{ fontSize: '11px', fontWeight: 700, color: 'var(--text-muted)' }}>Estatus Operativo</label>
                <select className="ar-input" style={{ width: '100%' }} value={formData.status} onChange={e => setFormData({ ...formData, status: e.target.value })}>
                  <option value="ACTIVO">ACTIVO</option>
                  <option value="PREVENTA">PREVENTA</option>
                  <option value="ARCHIVADO">ARCHIVADO</option>
                </select>
              </div>
              <div style={{ display: 'flex', alignItems: 'flex-end' }}>
                <button type="button" onClick={handleCaptureGps} disabled={gpsLoading} className="ar-btn ar-btn-outline-cyan" style={{ width: '100%' }}>
                  {gpsLoading ? <ActionSpinner /> : <MapPinIcon size={16} />}
                  {gpsLoading ? 'Ubicando...' : 'Capturar GPS Actual'}
                </button>
              </div>
            </div>
          )}

          {step === 2 && (
            <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(220px, 1fr))', gap: '12px' }}>
              <div style={{ gridColumn: '1 / -1' }}>
                <label style={{ fontSize: '11px', fontWeight: 700, color: 'var(--text-muted)' }}>Etapas / Manzanas iniciales (separadas por coma)</label>
                <input className="ar-input" style={{ width: '100%' }} value={formData.stages_text} onChange={e => setFormData({ ...formData, stages_text: e.target.value })} placeholder="Etapa 1, Etapa 2" />
              </div>
              <div>
                <label style={{ fontSize: '11px', fontWeight: 700, color: 'var(--text-muted)' }}>Precio Base por m² (MXN)</label>
                <input type="number" min="0" step="0.01" className="ar-input" style={{ width: '100%' }} value={formData.default_price_m2} onChange={e => setFormData({ ...formData, default_price_m2: e.target.value })} placeholder="0.00" />
              </div>
              <div>
                <label style={{ fontSize: '11px', fontWeight: 700, color: 'var(--text-muted)' }}>
                  Tasa de Interés Mensual (%) {!allowInterestEdit && '· Solo Admin'}
                </label>
                <input
                  type="number"
                  min="0"
                  max="20"
                  step="0.05"
                  disabled={!allowInterestEdit}
                  className="ar-input"
                  style={{ width: '100%' }}
                  value={formData.default_interest_rate}
                  onChange={e => setFormData({ ...formData, default_interest_rate: e.target.value })}
                />
              </div>
            </div>
          )}

          {step === 3 && (
            <div style={{ display: 'flex', flexDirection: 'column', gap: '12px' }}>
              <div className="ar-section-panel" style={{ padding: '14px' }}>
                <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '8px', flexWrap: 'wrap', gap: '8px' }}>
                  <h4 style={{ fontSize: '13px', fontWeight: 800, margin: 0, display: 'flex', alignItems: 'center', gap: '6px' }}>
                    <FileTextIcon size={16} color="var(--accent-cyan)" /> Formato Promesa de Compraventa
                  </h4>
                  <label className="ar-btn ar-btn-sm ar-btn-outline-cyan" style={{ cursor: 'pointer' }}>
                    Importar archivo (.txt/.md/.html/.json)
                    <input type="file" accept=".txt,.md,.html,.json" style={{ display: 'none' }} onChange={(e) => handleImportContractFile('contract_template_promise', e)} />
                  </label>
                </div>
                <textarea rows={4} className="ar-input" style={{ width: '100%', fontSize: '12px' }} value={formData.contract_template_promise} onChange={e => setFormData({ ...formData, contract_template_promise: e.target.value })} placeholder="Redacta o importa las cláusulas oficiales del desarrollo..." />
              </div>

              <div className="ar-section-panel" style={{ padding: '14px' }}>
                <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '8px', flexWrap: 'wrap', gap: '8px' }}>
                  <h4 style={{ fontSize: '13px', fontWeight: 800, margin: 0, display: 'flex', alignItems: 'center', gap: '6px' }}>
                    <FileTextIcon size={16} color="var(--accent-purple)" /> Acta de Entrega-Recepción / Escrituración
                  </h4>
                  <label className="ar-btn ar-btn-sm ar-btn-outline-purple" style={{ cursor: 'pointer' }}>
                    Importar archivo
                    <input type="file" accept=".txt,.md,.html,.json" style={{ display: 'none' }} onChange={(e) => handleImportContractFile('contract_template_deed', e)} />
                  </label>
                </div>
                <textarea rows={3} className="ar-input" style={{ width: '100%', fontSize: '12px' }} value={formData.contract_template_deed} onChange={e => setFormData({ ...formData, contract_template_deed: e.target.value })} placeholder="Formato de entrega física y escrituración..." />
              </div>
            </div>
          )}

          {step === 4 && (
            <div style={{ display: 'flex', flexDirection: 'column', gap: '12px' }}>
              <div className="ar-section-panel" style={{ padding: '14px', display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(240px, 1fr))', gap: '12px' }}>
                <div>
                  <label style={{ fontSize: '11px', fontWeight: 700, color: 'var(--text-muted)', display: 'flex', alignItems: 'center', gap: '6px', marginBottom: '4px' }}>
                    <UsersIcon size={14} color="var(--accent-purple)" /> Asesores Asignados
                  </label>
                  <input className="ar-input" style={{ width: '100%', fontSize: '12px' }} value={formData.assigned_advisors} onChange={e => setFormData({ ...formData, assigned_advisors: e.target.value })} placeholder="Nombres o correos separados por coma" />
                  {advisorsList.length > 0 && (
                    <div style={{ display: 'flex', flexWrap: 'wrap', gap: '4px', marginTop: '6px' }}>
                      {advisorsList.map(u => (
                        <button
                          key={u.id}
                          type="button"
                          onClick={() => {
                            const curr = formData.assigned_advisors.split(',').map(x => x.trim()).filter(Boolean);
                            if (!curr.includes(u.name)) setFormData(prev => ({ ...prev, assigned_advisors: [...curr, u.name].join(', ') }));
                          }}
                          className="ar-btn ar-btn-sm ar-btn-secondary"
                          style={{ fontSize: '10px', minHeight: '28px', padding: '2px 8px' }}
                        >
                          + {u.name}
                        </button>
                      ))}
                    </div>
                  )}
                </div>

                <div>
                  <label style={{ fontSize: '11px', fontWeight: 700, color: 'var(--text-muted)', display: 'block', marginBottom: '4px' }}>
                    Personal de Caja Asignado
                  </label>
                  <input className="ar-input" style={{ width: '100%', fontSize: '12px' }} value={formData.assigned_cashiers} onChange={e => setFormData({ ...formData, assigned_cashiers: e.target.value })} placeholder="Cajeros autorizados para este proyecto" />
                  {cashiersList.length > 0 && (
                    <div style={{ display: 'flex', flexWrap: 'wrap', gap: '4px', marginTop: '6px' }}>
                      {cashiersList.map(u => (
                        <button
                          key={u.id}
                          type="button"
                          onClick={() => {
                            const curr = formData.assigned_cashiers.split(',').map(x => x.trim()).filter(Boolean);
                            if (!curr.includes(u.name)) setFormData(prev => ({ ...prev, assigned_cashiers: [...curr, u.name].join(', ') }));
                          }}
                          className="ar-btn ar-btn-sm ar-btn-secondary"
                          style={{ fontSize: '10px', minHeight: '28px', padding: '2px 8px' }}
                        >
                          + {u.name}
                        </button>
                      ))}
                    </div>
                  )}
                </div>
              </div>

              <div className="ar-section-panel" style={{ padding: '14px' }}>
                <div style={{ fontSize: '11px', fontWeight: 800, color: 'var(--accent-cyan)', marginBottom: '8px', textTransform: 'uppercase' }}>
                  Funciones / Módulos Activos en el Proyecto
                </div>
                <div style={{ display: 'flex', flexWrap: 'wrap', gap: '8px' }}>
                  {MODULE_OPTIONS.map(mod => {
                    const checked = activeModulesSet.has(mod.id);
                    return (
                      <button
                        key={mod.id}
                        type="button"
                        onClick={() => toggleModule(mod.id)}
                        className={`ar-btn ar-btn-sm ${checked ? 'ar-btn-outline-green' : 'ar-btn-secondary'}`}
                      >
                        {checked ? '✓ ' : ''}{mod.label}
                      </button>
                    );
                  })}
                </div>
              </div>
            </div>
          )}

          <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: '12px', flexWrap: 'wrap', paddingTop: '10px', borderTop: '1px solid var(--border-subtle)' }}>
            <div style={{ display: 'flex', gap: '8px' }}>
              {step > 1 && (
                <button type="button" onClick={() => setStep(s => s - 1)} className="ar-btn ar-btn-secondary">
                  Anterior
                </button>
              )}
              {step < 4 && (
                <button type="button" onClick={() => setStep(s => s + 1)} className="ar-btn ar-btn-outline-cyan">
                  Siguiente Paso
                </button>
              )}
            </div>

            <div style={{ display: 'flex', gap: '10px' }}>
              <button type="button" onClick={onClose} className="ar-btn ar-btn-secondary">
                Cancelar
              </button>
              <button type="submit" disabled={saving} className="ar-btn ar-btn-primary">
                {saving ? <ActionSpinner /> : <CheckIcon size={16} />}
                {saving ? 'Guardando...' : 'Guardar Proyecto'}
              </button>
            </div>
          </div>
        </form>
      </div>
    </div>
  );
}
