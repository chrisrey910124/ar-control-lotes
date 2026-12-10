import React, { useState } from 'react';
import { BuildingIcon, XIcon, CheckIcon, ShieldLockIcon, UsersIcon, FileTextIcon, MapIcon } from './Icons';
import { ErpService } from '../lib/erpService';
import { ActionSpinner } from './UIPrimitives';

export function ProjectConfigModal({ isOpen, onClose, project = null, user, onToast, onSaved }) {
  const isEditing = Boolean(project);
  const [formData, setFormData] = useState({
    name: project?.name || '',
    code: project?.code || `PROJ-${Date.now().toString().slice(-4)}`,
    location_text: project?.location_text || '',
    gps_lat: project?.gps_lat || '25.6866',
    gps_lng: project?.gps_lng || '-100.3161',
    total_area_m2: project?.total_area_m2 || 20000,
    status: project?.status || 'ACTIVO',
    contract_template_promise: project?.contract_template_promise || 'CONTRATO DE PROMESA DE COMPRAVENTA PARA EL DESARROLLO...',
    contract_template_deed: project?.contract_template_deed || 'ACTA DE ENTREGA-RECEPCIÓN DE LOTE...',
    assigned_advisors: project?.assigned_advisors || 'ChrisRey91, Laura Gómez, Carlos Venegas',
    assigned_cashiers: project?.assigned_cashiers || 'Ana Sofía Caja',
    active_modules: project?.active_modules || 'dashboard, map, lots, crm, sales, cash_register, finance'
  });

  const [saving, setSaving] = useState(false);

  if (!isOpen) return null;

  const handleSave = async (e) => {
    e.preventDefault();
    if (saving) return;
    setSaving(true);
    try {
      const payload = {
        id: project?.id || `PROJ-${Date.now()}`,
        ...formData,
        total_area_m2: Number(formData.total_area_m2) || 0,
        updated_at: new Date().toISOString()
      };

      await ErpService.logAuditAction({
        user,
        action: isEditing ? 'EDICION_PROYECTO_INMOBILIARIO' : 'CREACION_PROYECTO_INMOBILIARIO',
        module: 'Desarrollos y Proyectos',
        details: `Proyecto "${payload.name}" (${payload.code}) ${isEditing ? 'actualizado' : 'registrado'} con asesores: ${payload.assigned_advisors}.`
      });

      if (onToast) onToast(`✅ Proyecto ${payload.name} guardado correctamente.`);
      if (onSaved) onSaved(payload);
      onClose();
    } finally {
      setSaving(false);
    }
  };

  return (
    <div
      onClick={onClose}
      className="no-print"
      style={{
        position: 'fixed',
        inset: 0,
        backgroundColor: 'rgba(3, 7, 18, 0.78)',
        backdropFilter: 'blur(8px)',
        zIndex: 2500,
        display: 'flex',
        alignItems: 'center',
        justifyContent: 'center',
        padding: '16px'
      }}
    >
      <div
        onClick={e => e.stopPropagation()}
        className="ar-card"
        style={{
          width: '740px',
          maxWidth: '96vw',
          maxHeight: '90vh',
          overflowY: 'auto',
          padding: '24px',
          display: 'flex',
          flexDirection: 'column',
          gap: '16px'
        }}
      >
        <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', borderBottom: '1px solid var(--border-subtle)', paddingBottom: '12px' }}>
          <div style={{ display: 'flex', alignItems: 'center', gap: '10px' }}>
            <BuildingIcon size={22} color="var(--accent-cyan)" />
            <h2 style={{ fontSize: '18px', fontWeight: 800, margin: 0 }}>
              {isEditing ? `Editar Proyecto: ${project.name}` : 'Registrar Nuevo Proyecto Inmobiliario'}
            </h2>
          </div>
          <button onClick={onClose} className="ar-btn ar-btn-sm ar-btn-secondary" style={{ width: '36px', padding: 0 }}>
            <XIcon size={18} />
          </button>
        </div>

        <form onSubmit={handleSave} style={{ display: 'flex', flexDirection: 'column', gap: '16px' }}>
          <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(220px, 1fr))', gap: '12px' }}>
            <div>
              <label style={{ fontSize: '11px', fontWeight: 700, color: 'var(--text-muted)' }}>Nombre del Desarrollo</label>
              <input className="ar-input" style={{ width: '100%' }} required value={formData.name} onChange={e => setFormData({ ...formData, name: e.target.value })} placeholder="Ej. Residencial Los Encinos" />
            </div>
            <div>
              <label style={{ fontSize: '11px', fontWeight: 700, color: 'var(--text-muted)' }}>Clave / Código</label>
              <input className="ar-input" style={{ width: '100%' }} required value={formData.code} onChange={e => setFormData({ ...formData, code: e.target.value })} placeholder="Ej. ENC-01" />
            </div>
            <div>
              <label style={{ fontSize: '11px', fontWeight: 700, color: 'var(--text-muted)' }}>Ubicación / Dirección</label>
              <input className="ar-input" style={{ width: '100%' }} value={formData.location_text} onChange={e => setFormData({ ...formData, location_text: e.target.value })} placeholder="Carretera Nacional Km 42" />
            </div>
            <div>
              <label style={{ fontSize: '11px', fontWeight: 700, color: 'var(--text-muted)' }}>Superficie Total (m²)</label>
              <input type="number" className="ar-input" style={{ width: '100%' }} value={formData.total_area_m2} onChange={e => setFormData({ ...formData, total_area_m2: e.target.value })} />
            </div>
            <div>
              <label style={{ fontSize: '11px', fontWeight: 700, color: 'var(--text-muted)' }}>Latitud GPS (GIS)</label>
              <input className="ar-input" style={{ width: '100%' }} value={formData.gps_lat} onChange={e => setFormData({ ...formData, gps_lat: e.target.value })} />
            </div>
            <div>
              <label style={{ fontSize: '11px', fontWeight: 700, color: 'var(--text-muted)' }}>Longitud GPS (GIS)</label>
              <input className="ar-input" style={{ width: '100%' }} value={formData.gps_lng} onChange={e => setFormData({ ...formData, gps_lng: e.target.value })} />
            </div>
          </div>

          <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(280px, 1fr))', gap: '14px' }}>
            <div className="ar-card" style={{ padding: '14px' }}>
              <h4 style={{ fontSize: '13px', fontWeight: 800, marginBottom: '8px', display: 'flex', alignItems: 'center', gap: '6px' }}>
                <UsersIcon size={16} color="var(--accent-purple)" /> Asignación de Personal y Caja
              </h4>
              <div style={{ display: 'flex', flexDirection: 'column', gap: '8px' }}>
                <div>
                  <label style={{ fontSize: '10px', color: 'var(--text-muted)' }}>Asesores / Vendedores Asignados</label>
                  <input className="ar-input" style={{ width: '100%', fontSize: '12px' }} value={formData.assigned_advisors} onChange={e => setFormData({ ...formData, assigned_advisors: e.target.value })} />
                </div>
                <div>
                  <label style={{ fontSize: '10px', color: 'var(--text-muted)' }}>Personal de Caja Asignado</label>
                  <input className="ar-input" style={{ width: '100%', fontSize: '12px' }} value={formData.assigned_cashiers} onChange={e => setFormData({ ...formData, assigned_cashiers: e.target.value })} />
                </div>
              </div>
            </div>

            <div className="ar-card" style={{ padding: '14px' }}>
              <h4 style={{ fontSize: '13px', fontWeight: 800, marginBottom: '8px', display: 'flex', alignItems: 'center', gap: '6px' }}>
                <FileTextIcon size={16} color="var(--accent-cyan)" /> Plantillas de Contrato por Proyecto
              </h4>
              <div style={{ display: 'flex', flexDirection: 'column', gap: '8px' }}>
                <div>
                  <label style={{ fontSize: '10px', color: 'var(--text-muted)' }}>Formato Promesa de Compraventa</label>
                  <textarea rows={2} className="ar-input" style={{ width: '100%', fontSize: '11px' }} value={formData.contract_template_promise} onChange={e => setFormData({ ...formData, contract_template_promise: e.target.value })} />
                </div>
              </div>
            </div>
          </div>

          <div style={{ display: 'flex', justifyContent: 'flex-end', gap: '10px', paddingTop: '10px', borderTop: '1px solid var(--border-subtle)' }}>
            <button type="button" onClick={onClose} className="ar-btn ar-btn-secondary">
              Cancelar
            </button>
            <button type="submit" disabled={saving} className="ar-btn ar-btn-primary">
              {saving ? <ActionSpinner /> : <CheckIcon size={16} />}
              {saving ? 'Guardando...' : 'Guardar Proyecto'}
            </button>
          </div>
        </form>
      </div>
    </div>
  );
}
