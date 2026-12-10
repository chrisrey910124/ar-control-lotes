import React, { useState, useEffect } from 'react';
import { DataService } from '../lib/supabaseClient';
import { ErpService } from '../lib/erpService';
import { canPerformAction, MODULES } from '../lib/permissions';
import { ActionSpinner, SkeletonTable } from '../components/UIPrimitives';
import { DocumentPreviewModal } from '../components/DocumentPreviewModal';
import {
  UsersIcon,
  SearchIcon,
  PlusIcon,
  RefreshIcon,
  CheckCircleIcon,
  PhoneIcon,
  EyeIcon,
  XIcon
} from '../components/Icons';

export default function CRM({ user, onNavigate }) {
  const savedCrm = (() => {
    try { return JSON.parse(sessionStorage.getItem('ar_crm_state') || '{}'); } catch { return {}; }
  })();

  const [clients, setClients] = useState([]);
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);
  const [savingClient, setSavingClient] = useState(false);
  const [uploadingDoc, setUploadingDoc] = useState(false);
  const [searchTerm, setSearchTerm] = useState(savedCrm.searchTerm || '');
  const [filterStatus, setFilterStatus] = useState(savedCrm.filterStatus || 'ALL');
  const [filterAdvisor, setFilterAdvisor] = useState(savedCrm.filterAdvisor || 'ALL');
  const [toastMessage, setToastMessage] = useState(null);

  const [showAddModal, setShowAddModal] = useState(false);
  const [selectedClientForView, setSelectedClientForView] = useState(null);
  const [clientDocs, setClientDocs] = useState([]);
  const [docType, setDocType] = useState('INE / Identificación');
  const [previewDoc, setPreviewDoc] = useState(null);

  const canCreateClient = canPerformAction(user, MODULES.CLIENTS, 'create');
  const canEditClient = canPerformAction(user, MODULES.CLIENTS, 'edit');

  const [formData, setFormData] = useState(savedCrm.formData || {
    full_name: '',
    phone: '',
    email: '',
    advisor_name: user?.name || 'ChrisRey91',
    status: 'Prospecto',
    interested_lot: 'LOT-A01 (MZA-A)',
    budget: '$250,000 MXN',
    source: 'Portal Web',
    notes: ''
  });

  useEffect(() => {
    try {
      sessionStorage.setItem('ar_crm_state', JSON.stringify({
        searchTerm,
        filterStatus,
        filterAdvisor,
        formData
      }));
    } catch { /* ignore */ }
  }, [searchTerm, filterStatus, filterAdvisor, formData]);

  useEffect(() => {
    if (selectedClientForView) {
      ErpService.getRecordDocuments({ entityType: 'cliente', entityId: selectedClientForView.id }).then(setClientDocs);
    } else {
      setClientDocs([]);
    }
  }, [selectedClientForView]);

  const handleAttachClientDoc = async (e) => {
    const file = e.target.files?.[0];
    if (!file || !selectedClientForView || uploadingDoc) return;
    setUploadingDoc(true);
    try {
      await ErpService.uploadRecordDocument({
        entityType: 'cliente',
        entityId: selectedClientForView.id,
        entityLabel: selectedClientForView.full_name,
        category: docType,
        file,
        user
      });
      const docs = await ErpService.getRecordDocuments({ entityType: 'cliente', entityId: selectedClientForView.id });
      setClientDocs(docs);
      showNotification(`Documento "${file.name}" adjuntado al expediente de ${selectedClientForView.full_name}.`);
    } finally {
      setUploadingDoc(false);
    }
  };

  useEffect(() => {
    loadClients();
  }, []);

  const loadClients = async (isManual = false) => {
    if (isManual) setRefreshing(true);
    else setLoading(true);
    try {
      const data = await DataService.getClients();
      setClients(data);
    } finally {
      setLoading(false);
      setRefreshing(false);
    }
  };

  const showNotification = (msg) => {
    setToastMessage(msg);
    setTimeout(() => setToastMessage(null), 3500);
  };

  const handleCreateClient = async (e) => {
    e.preventDefault();
    if (!canCreateClient) {
      showNotification('Sin permiso para dar de alta clientes o prospectos.');
      return;
    }
    if (!formData.full_name.trim() || savingClient) return;

    setSavingClient(true);
    try {
      const updatedList = await DataService.addClient({
        ...formData,
        advisor_name: formData.advisor_name || user?.name || 'ChrisRey91'
      });

      setClients(updatedList);
      await ErpService.logAuditAction({
        user,
        action: 'ALTA_CLIENTE_CRM',
        module: 'CRM y Clientes',
        details: `Nuevo prospecto/cliente "${formData.full_name}" (${formData.status}) registrado.`
      });
      setShowAddModal(false);
      const savedName = formData.full_name;
      setFormData({
        full_name: '',
        phone: '',
        email: '',
        advisor_name: user?.name || 'ChrisRey91',
        status: 'Prospecto',
        interested_lot: 'LOT-A01 (MZA-A)',
        budget: '$250,000 MXN',
        source: 'Portal Web',
        notes: ''
      });
      showNotification(`Prospecto "${savedName}" registrado exitosamente en CRM.`);
    } finally {
      setSavingClient(false);
    }
  };

  const handleUpdateStatus = async (clientId, newStatus) => {
    if (!canEditClient) {
      showNotification('Sin permiso para modificar el estatus del cliente.');
      return;
    }
    const target = clients.find(c => c.id === clientId);
    const updatedList = await DataService.updateClient(clientId, { status: newStatus });
    setClients(updatedList);
    await ErpService.logAuditAction({
      user,
      action: 'CAMBIO_ESTATUS_CLIENTE',
      module: 'CRM y Clientes',
      details: `Cliente "${target?.full_name || clientId}" cambió de "${target?.status || 'N/A'}" a "${newStatus}".`
    });
    showNotification(`Estatus del cliente actualizado a "${newStatus}".`);
  };

  const totalCount = clients.length;
  const prospectsCount = clients.filter(c => c.status === 'Prospecto' || c.status === 'Interesado').length;
  const visitsCount = clients.filter(c => c.status === 'Visita Agendada' || c.status === 'En Negociación').length;
  const reservedCount = clients.filter(c => c.status === 'Apartado').length;
  const closedCount = clients.filter(c => c.status === 'Cerrado').length;

  const filteredClients = clients.filter(client => {
    const matchesSearch =
      !searchTerm.trim() ||
      (client.full_name || '').toLowerCase().includes(searchTerm.toLowerCase()) ||
      (client.phone || '').includes(searchTerm) ||
      (client.email || '').toLowerCase().includes(searchTerm.toLowerCase()) ||
      (client.interested_lot && client.interested_lot.toLowerCase().includes(searchTerm.toLowerCase()));

    const matchesStatus = filterStatus === 'ALL' || client.status === filterStatus;
    const matchesAdvisor = filterAdvisor === 'ALL' || client.advisor_name === filterAdvisor;

    return matchesSearch && matchesStatus && matchesAdvisor;
  });

  const getStatusBadgeStyle = (status) => {
    switch (status) {
      case 'Cerrado':
        return { bg: 'rgba(0, 255, 127, 0.15)', text: 'var(--accent-green)', border: 'rgba(0, 255, 127, 0.4)' };
      case 'Apartado':
        return { bg: 'rgba(255, 184, 0, 0.15)', text: 'var(--accent-amber)', border: 'rgba(255, 184, 0, 0.4)' };
      case 'En Negociación':
        return { bg: 'rgba(176, 38, 255, 0.15)', text: 'var(--accent-purple)', border: 'rgba(176, 38, 255, 0.4)' };
      case 'Visita Agendada':
        return { bg: 'rgba(0, 245, 255, 0.15)', text: 'var(--accent-cyan)', border: 'rgba(0, 245, 255, 0.4)' };
      case 'Interesado':
        return { bg: 'rgba(59, 130, 246, 0.15)', text: 'var(--accent-blue)', border: 'rgba(59, 130, 246, 0.4)' };
      default:
        return { bg: 'rgba(156, 163, 175, 0.15)', text: 'var(--text-muted)', border: 'var(--border-subtle)' };
    }
  };

  if (loading) {
    return (
      <div style={{ maxWidth: '1600px', margin: '0 auto', padding: '24px 20px' }}>
        <SkeletonTable rows={6} />
      </div>
    );
  }

  return (
    <div style={{ maxWidth: '1600px', margin: '0 auto', padding: '24px 20px', color: 'var(--text-main)' }}>
      {toastMessage && (
        <div style={{
          position: 'fixed',
          top: '76px',
          right: '20px',
          zIndex: 10000,
          backgroundColor: 'var(--bg-card)',
          border: '1px solid var(--accent-cyan)',
          boxShadow: '0 0 25px rgba(0, 245, 255, 0.35)',
          borderRadius: '12px',
          padding: '12px 18px',
          color: 'var(--accent-cyan)',
          fontSize: '13px',
          fontWeight: 700,
          display: 'flex',
          alignItems: 'center',
          gap: '10px',
          maxWidth: 'min(420px, calc(100vw - 32px))'
        }}>
          <CheckCircleIcon size={18} color="var(--accent-green)" />
          <span>{toastMessage}</span>
        </div>
      )}

      {/* Header */}
      <div style={{
        display: 'flex',
        flexWrap: 'wrap',
        justifyContent: 'space-between',
        alignItems: 'center',
        gap: '16px',
        marginBottom: '20px'
      }}>
        <div style={{ minWidth: 0 }}>
          <div style={{ display: 'flex', alignItems: 'center', gap: '10px', marginBottom: '4px', flexWrap: 'wrap' }}>
            <span style={{
              display: 'inline-flex',
              padding: '6px',
              backgroundColor: 'rgba(176, 38, 255, 0.15)',
              borderRadius: '8px',
              color: 'var(--accent-purple)'
            }}>
              <UsersIcon size={22} />
            </span>
            <h1 style={{ fontSize: '24px', fontWeight: 800, color: 'var(--text-main)', margin: 0, letterSpacing: '-0.5px' }}>
              CRM Comercial & Expedientes
            </h1>
            <span style={{
              backgroundColor: 'rgba(176, 38, 255, 0.15)',
              color: 'var(--accent-purple)',
              border: '1px solid rgba(176, 38, 255, 0.4)',
              padding: '2px 8px',
              borderRadius: '6px',
              fontSize: '11px',
              fontWeight: 800
            }}>
              MOD-05 LEAD MANAGER
            </span>
          </div>
          <p style={{ margin: 0, fontSize: '13px', color: 'var(--text-muted)' }}>
            Gestión comercial y asignación a asesores • <strong style={{ color: 'var(--accent-cyan)' }}>ChrisRey91 (Asesor Líder)</strong>
          </p>
        </div>

        <div className="ar-toolbar">
          <button
            onClick={() => loadClients(true)}
            disabled={refreshing}
            className="ar-btn ar-btn-sm ar-btn-secondary"
          >
            {refreshing ? <ActionSpinner size={13} /> : <RefreshIcon size={15} />}
            {refreshing ? 'Actualizando...' : 'Actualizar'}
          </button>

          <button
            onClick={() => onNavigate('map')}
            className="ar-btn ar-btn-sm ar-btn-outline-cyan"
          >
            Ir al Plano Comercial →
          </button>

          {canCreateClient && (
            <button
              onClick={() => setShowAddModal(true)}
              className="ar-btn ar-btn-primary"
            >
              <PlusIcon size={16} color="#030712" />
              Nuevo Prospecto
            </button>
          )}
        </div>
      </div>

      {/* KPI Cards */}
      <div className="tabular-nums" style={{
        display: 'grid',
        gridTemplateColumns: 'repeat(auto-fit, minmax(190px, 1fr))',
        gap: '14px',
        marginBottom: '20px'
      }}>
        <div className="ar-card" style={{ padding: '14px 18px' }}>
          <div style={{ fontSize: '11px', color: 'var(--text-muted)', textTransform: 'uppercase', fontWeight: 700 }}>Total Cartera</div>
          <div style={{ fontSize: '24px', fontWeight: 800, color: 'var(--text-main)', marginTop: '2px' }}>
            {totalCount} <span style={{ fontSize: '12px', color: 'var(--text-subtle)', fontWeight: 500 }}>contactos</span>
          </div>
        </div>
        <div className="ar-card" style={{ padding: '14px 18px' }}>
          <div style={{ fontSize: '11px', color: 'var(--accent-blue)', textTransform: 'uppercase', fontWeight: 700 }}>Prospectos Activos</div>
          <div style={{ fontSize: '24px', fontWeight: 800, color: 'var(--accent-blue)', marginTop: '2px' }}>{prospectsCount}</div>
        </div>
        <div className="ar-card" style={{ padding: '14px 18px' }}>
          <div style={{ fontSize: '11px', color: 'var(--accent-cyan)', textTransform: 'uppercase', fontWeight: 700 }}>Visitas / Negociación</div>
          <div style={{ fontSize: '24px', fontWeight: 800, color: 'var(--accent-cyan)', marginTop: '2px' }}>{visitsCount}</div>
        </div>
        <div className="ar-card" style={{ padding: '14px 18px' }}>
          <div style={{ fontSize: '11px', color: 'var(--accent-amber)', textTransform: 'uppercase', fontWeight: 700 }}>Apartados Vigentes</div>
          <div style={{ fontSize: '24px', fontWeight: 800, color: 'var(--accent-amber)', marginTop: '2px' }}>{reservedCount}</div>
        </div>
        <div className="ar-card" style={{ padding: '14px 18px' }}>
          <div style={{ fontSize: '11px', color: 'var(--accent-green)', textTransform: 'uppercase', fontWeight: 700 }}>Ventas Cerradas</div>
          <div style={{ fontSize: '24px', fontWeight: 800, color: 'var(--accent-green)', marginTop: '2px' }}>{closedCount}</div>
        </div>
      </div>

      {/* Filters & Search */}
      <div className="ar-card" style={{
        padding: '14px 18px',
        marginBottom: '20px',
        display: 'flex',
        flexWrap: 'wrap',
        alignItems: 'center',
        justifyContent: 'space-between',
        gap: '12px'
      }}>
        <div style={{ position: 'relative', minWidth: '240px', flex: '1 1 280px' }}>
          <span style={{ position: 'absolute', left: '12px', top: '12px', color: 'var(--text-subtle)' }}>
            <SearchIcon size={16} />
          </span>
          <input
            type="text"
            value={searchTerm}
            onChange={(e) => setSearchTerm(e.target.value)}
            placeholder="Buscar por nombre, teléfono, correo o lote..."
            className="ar-input"
            style={{ width: '100%', paddingLeft: '36px' }}
          />
        </div>

        <div className="ar-toolbar">
          <span style={{ fontSize: '12px', color: 'var(--text-muted)', fontWeight: 700 }}>Estatus:</span>
          {['ALL', 'Prospecto', 'Visita Agendada', 'Apartado', 'Cerrado'].map(st => (
            <button
              key={st}
              onClick={() => setFilterStatus(st)}
              className={`ar-btn ar-btn-sm ${filterStatus === st ? 'ar-btn-outline-cyan' : 'ar-btn-secondary'}`}
            >
              {st === 'ALL' ? 'Todos' : st}
            </button>
          ))}
        </div>

        <div style={{ display: 'flex', alignItems: 'center', gap: '8px' }}>
          <span style={{ fontSize: '12px', color: 'var(--text-muted)', fontWeight: 700 }}>Asesor:</span>
          <select
            value={filterAdvisor}
            onChange={(e) => setFilterAdvisor(e.target.value)}
            className="ar-input"
          >
            <option value="ALL">Todos los asesores</option>
            <option value="ChrisRey91">ChrisRey91 (Master)</option>
            <option value="Laura Gómez">Laura Gómez</option>
          </select>
        </div>
      </div>

      {/* Clients Table */}
      <div className="ar-card" style={{ overflow: 'hidden' }}>
        <div className="ar-table-scroll">
          <table style={{ width: '100%', borderCollapse: 'collapse', textAlign: 'left', fontSize: '13px' }}>
            <thead>
              <tr style={{ backgroundColor: 'var(--bg-surface)', borderBottom: '1px solid var(--border-subtle)' }}>
                <th style={{ padding: '14px 18px', color: 'var(--text-muted)', fontWeight: 700, fontSize: '11px', textTransform: 'uppercase' }}>Cliente / Prospecto</th>
                <th style={{ padding: '14px 18px', color: 'var(--text-muted)', fontWeight: 700, fontSize: '11px', textTransform: 'uppercase' }}>Contacto Directo</th>
                <th style={{ padding: '14px 18px', color: 'var(--text-muted)', fontWeight: 700, fontSize: '11px', textTransform: 'uppercase' }}>Asesor Asignado</th>
                <th style={{ padding: '14px 18px', color: 'var(--text-muted)', fontWeight: 700, fontSize: '11px', textTransform: 'uppercase' }}>Lote de Interés</th>
                <th style={{ padding: '14px 18px', color: 'var(--text-muted)', fontWeight: 700, fontSize: '11px', textTransform: 'uppercase' }}>Presupuesto</th>
                <th style={{ padding: '14px 18px', color: 'var(--text-muted)', fontWeight: 700, fontSize: '11px', textTransform: 'uppercase' }}>Estatus del Embudo</th>
                <th style={{ padding: '14px 18px', color: 'var(--text-muted)', fontWeight: 700, fontSize: '11px', textTransform: 'uppercase', textAlign: 'right' }}>Acciones</th>
              </tr>
            </thead>
            <tbody>
              {filteredClients.map((client, idx) => {
                const badgeStyle = getStatusBadgeStyle(client.status);
                const isEven = idx % 2 === 0;

                return (
                  <tr
                    key={client.id}
                    style={{
                      backgroundColor: isEven ? 'var(--bg-card)' : 'var(--bg-surface)',
                      borderBottom: '1px solid var(--border-subtle)',
                      transition: 'background-color 150ms ease-out'
                    }}
                  >
                    <td style={{ padding: '14px 18px' }}>
                      <div style={{ display: 'flex', alignItems: 'center', gap: '10px' }}>
                        <div style={{
                          width: '34px',
                          height: '34px',
                          borderRadius: '8px',
                          flexShrink: 0,
                          backgroundColor: client.advisor_name === 'ChrisRey91' ? 'rgba(0, 245, 255, 0.14)' : 'rgba(176, 38, 255, 0.14)',
                          border: `1px solid ${client.advisor_name === 'ChrisRey91' ? 'var(--accent-cyan)' : 'var(--accent-purple)'}`,
                          color: client.advisor_name === 'ChrisRey91' ? 'var(--accent-cyan)' : 'var(--accent-purple)',
                          display: 'flex',
                          alignItems: 'center',
                          justifyContent: 'center',
                          fontWeight: 800,
                          fontSize: '13px'
                        }}>
                          {(client.full_name || 'C').charAt(0)}
                        </div>
                        <div>
                          <div style={{ fontWeight: 700, color: 'var(--text-main)' }}>{client.full_name}</div>
                          <div style={{ fontSize: '11px', color: 'var(--text-subtle)' }}>{client.id} • {client.source || 'Directo'}</div>
                        </div>
                      </div>
                    </td>

                    <td style={{ padding: '14px 18px' }}>
                      <div style={{ color: 'var(--text-main)', fontWeight: 600 }}>{client.phone}</div>
                      <div style={{ fontSize: '11px', color: 'var(--text-muted)' }}>{client.email}</div>
                    </td>

                    <td style={{ padding: '14px 18px' }}>
                      <span style={{
                        display: 'inline-flex',
                        alignItems: 'center',
                        padding: '3px 8px',
                        borderRadius: '6px',
                        backgroundColor: client.advisor_name === 'ChrisRey91' ? 'rgba(0, 245, 255, 0.1)' : 'rgba(176, 38, 255, 0.1)',
                        color: client.advisor_name === 'ChrisRey91' ? 'var(--accent-cyan)' : 'var(--accent-purple)',
                        border: `1px solid ${client.advisor_name === 'ChrisRey91' ? 'rgba(0, 245, 255, 0.35)' : 'rgba(176, 38, 255, 0.35)'}`,
                        fontSize: '11px',
                        fontWeight: 700,
                        whiteSpace: 'nowrap'
                      }}>
                        {client.advisor_name}
                      </span>
                    </td>

                    <td style={{ padding: '14px 18px' }}>
                      <div style={{ color: 'var(--accent-cyan)', fontWeight: 700 }}>
                        {client.interested_lot || 'Por definir'}
                      </div>
                    </td>

                    <td className="tabular-nums" style={{ padding: '14px 18px', color: 'var(--text-main)' }}>
                      {client.budget || '$250,000 MXN'}
                    </td>

                    <td style={{ padding: '14px 18px' }}>
                      <select
                        value={client.status}
                        onChange={(e) => handleUpdateStatus(client.id, e.target.value)}
                        style={{
                          backgroundColor: badgeStyle.bg,
                          color: badgeStyle.text,
                          border: `1px solid ${badgeStyle.border}`,
                          borderRadius: '8px',
                          padding: '6px 10px',
                          fontSize: '11px',
                          fontWeight: 800,
                          outline: 'none',
                          cursor: 'pointer'
                        }}
                      >
                        <option value="Prospecto">Prospecto</option>
                        <option value="Interesado">Interesado</option>
                        <option value="Visita Agendada">Visita Agendada</option>
                        <option value="En Negociación">En Negociación</option>
                        <option value="Apartado">Apartado</option>
                        <option value="Cerrado">Cerrado</option>
                      </select>
                    </td>

                    <td style={{ padding: '14px 18px', textAlign: 'right' }}>
                      <div className="ar-toolbar" style={{ justifyContent: 'flex-end', flexWrap: 'nowrap' }}>
                        <button
                          onClick={() => setSelectedClientForView(client)}
                          title="Ver Expediente Completo"
                          className="ar-btn ar-btn-sm ar-btn-outline-cyan"
                        >
                          Expediente
                        </button>

                        <a
                          href={`https://wa.me/${(client.phone || '').replace(/[^0-9]/g, '')}?text=Hola%20${encodeURIComponent(client.full_name)},%20te%20contacto%20de%20AR%20Control%20Lotes`}
                          target="_blank"
                          rel="noopener noreferrer"
                          title="Enviar WhatsApp"
                          className="ar-btn ar-btn-sm ar-btn-outline-green"
                        >
                          <PhoneIcon size={12} />
                          WhatsApp
                        </a>
                      </div>
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>

        {filteredClients.length === 0 && (
          <div style={{ textAlign: 'center', padding: '40px', color: 'var(--text-muted)' }}>
            <UsersIcon size={40} color="var(--text-subtle)" />
            <div style={{ fontSize: '15px', color: 'var(--text-main)', marginTop: '10px', fontWeight: 700 }}>
              No se encontraron clientes con los filtros aplicados.
            </div>
          </div>
        )}
      </div>

      {/* Modal Add Client */}
      {showAddModal && (
        <div className="ar-modal-backdrop">
          <div className="ar-card ar-modal-panel" style={{
            border: '1px solid var(--accent-cyan)',
            maxWidth: '560px',
            padding: '24px'
          }}>
            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '18px' }}>
              <div>
                <span style={{ fontSize: '11px', color: 'var(--accent-cyan)', fontWeight: 800, textTransform: 'uppercase' }}>
                  MOD-05 CRM ASESORES
                </span>
                <h3 style={{ fontSize: '20px', fontWeight: 800, color: 'var(--text-main)', margin: '2px 0 0 0' }}>
                  Alta de Prospecto / Cliente
                </h3>
              </div>
              <button
                onClick={() => setShowAddModal(false)}
                className="ar-btn ar-btn-sm ar-btn-secondary"
                style={{ width: '34px', padding: 0 }}
                aria-label="Cerrar"
              >
                <XIcon size={18} />
              </button>
            </div>

            <form onSubmit={handleCreateClient}>
              <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(210px, 1fr))', gap: '12px', marginBottom: '16px' }}>
                <div style={{ gridColumn: '1 / -1' }}>
                  <label style={{ display: 'block', fontSize: '12px', fontWeight: 600, color: 'var(--text-muted)', marginBottom: '6px' }}>
                    Nombre Completo *
                  </label>
                  <input
                    type="text"
                    required
                    placeholder="Ej. Ing. Martín Santos"
                    value={formData.full_name}
                    onChange={(e) => setFormData({ ...formData, full_name: e.target.value })}
                    className="ar-input"
                    style={{ width: '100%' }}
                  />
                </div>

                <div>
                  <label style={{ display: 'block', fontSize: '12px', fontWeight: 600, color: 'var(--text-muted)', marginBottom: '6px' }}>
                    Teléfono Móvil *
                  </label>
                  <input
                    type="tel"
                    required
                    placeholder="+52 55 1234 5678"
                    value={formData.phone}
                    onChange={(e) => setFormData({ ...formData, phone: e.target.value })}
                    className="ar-input"
                    style={{ width: '100%' }}
                  />
                </div>

                <div>
                  <label style={{ display: 'block', fontSize: '12px', fontWeight: 600, color: 'var(--text-muted)', marginBottom: '6px' }}>
                    Correo Electrónico
                  </label>
                  <input
                    type="email"
                    placeholder="cliente@correo.com"
                    value={formData.email}
                    onChange={(e) => setFormData({ ...formData, email: e.target.value })}
                    className="ar-input"
                    style={{ width: '100%' }}
                  />
                </div>

                <div>
                  <label style={{ display: 'block', fontSize: '12px', fontWeight: 600, color: 'var(--text-muted)', marginBottom: '6px' }}>
                    Asesor Asignado
                  </label>
                  <select
                    value={formData.advisor_name}
                    onChange={(e) => setFormData({ ...formData, advisor_name: e.target.value })}
                    className="ar-input"
                    style={{ width: '100%' }}
                  >
                    <option value="ChrisRey91">ChrisRey91 (Asesor Master)</option>
                    <option value="Laura Gómez">Laura Gómez</option>
                  </select>
                </div>

                <div>
                  <label style={{ display: 'block', fontSize: '12px', fontWeight: 600, color: 'var(--text-muted)', marginBottom: '6px' }}>
                    Lote de Interés
                  </label>
                  <input
                    type="text"
                    placeholder="Ej. LOT-A01 (MZA-A)"
                    value={formData.interested_lot}
                    onChange={(e) => setFormData({ ...formData, interested_lot: e.target.value })}
                    className="ar-input"
                    style={{ width: '100%' }}
                  />
                </div>

                <div>
                  <label style={{ display: 'block', fontSize: '12px', fontWeight: 600, color: 'var(--text-muted)', marginBottom: '6px' }}>
                    Estatus Inicial
                  </label>
                  <select
                    value={formData.status}
                    onChange={(e) => setFormData({ ...formData, status: e.target.value })}
                    className="ar-input"
                    style={{ width: '100%' }}
                  >
                    <option value="Prospecto">Prospecto</option>
                    <option value="Interesado">Interesado</option>
                    <option value="Visita Agendada">Visita Agendada</option>
                    <option value="En Negociación">En Negociación</option>
                    <option value="Apartado">Apartado</option>
                  </select>
                </div>

                <div>
                  <label style={{ display: 'block', fontSize: '12px', fontWeight: 600, color: 'var(--text-muted)', marginBottom: '6px' }}>
                    Origen del Prospecto
                  </label>
                  <input
                    type="text"
                    placeholder="Ej. Facebook, Stand, Llamada"
                    value={formData.source}
                    onChange={(e) => setFormData({ ...formData, source: e.target.value })}
                    className="ar-input"
                    style={{ width: '100%' }}
                  />
                </div>

                <div style={{ gridColumn: '1 / -1' }}>
                  <label style={{ display: 'block', fontSize: '12px', fontWeight: 600, color: 'var(--text-muted)', marginBottom: '6px' }}>
                    Notas Iniciales y Bitácora
                  </label>
                  <textarea
                    rows={3}
                    placeholder="Detalles de la conversación, preferencias de enganche, horario preferido de visita..."
                    value={formData.notes}
                    onChange={(e) => setFormData({ ...formData, notes: e.target.value })}
                    className="ar-input"
                    style={{ width: '100%', resize: 'vertical' }}
                  />
                </div>
              </div>

              <div className="ar-toolbar" style={{ justifyContent: 'flex-end' }}>
                <button
                  type="button"
                  onClick={() => setShowAddModal(false)}
                  className="ar-btn ar-btn-secondary"
                >
                  Cancelar
                </button>
                <button
                  type="submit"
                  disabled={savingClient}
                  className="ar-btn ar-btn-primary"
                >
                  {savingClient && <ActionSpinner />}
                  {savingClient ? 'Guardando...' : 'Registrar en CRM'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* Modal Client Detail & Documents */}
      {selectedClientForView && (
        <div className="ar-modal-backdrop">
          <div className="ar-card ar-modal-panel" style={{
            border: '1px solid var(--accent-purple)',
            maxWidth: '540px',
            padding: '24px'
          }}>
            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '18px' }}>
              <div>
                <span style={{ fontSize: '11px', color: 'var(--accent-purple)', fontWeight: 800, textTransform: 'uppercase' }}>
                  Expediente Comercial Oficial
                </span>
                <h3 style={{ fontSize: '20px', fontWeight: 800, color: 'var(--text-main)', margin: '2px 0 0 0' }}>
                  {selectedClientForView.full_name}
                </h3>
              </div>
              <button
                onClick={() => setSelectedClientForView(null)}
                className="ar-btn ar-btn-sm ar-btn-secondary"
                style={{ width: '34px', padding: 0 }}
                aria-label="Cerrar"
              >
                <XIcon size={18} />
              </button>
            </div>

            <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(190px, 1fr))', gap: '12px', marginBottom: '16px' }}>
              <div style={{ backgroundColor: 'var(--bg-surface)', padding: '10px 14px', borderRadius: '10px', border: '1px solid var(--border-subtle)' }}>
                <div style={{ fontSize: '11px', color: 'var(--text-muted)' }}>Teléfono</div>
                <div style={{ fontSize: '13px', fontWeight: 700, color: 'var(--text-main)' }}>{selectedClientForView.phone}</div>
              </div>
              <div style={{ backgroundColor: 'var(--bg-surface)', padding: '10px 14px', borderRadius: '10px', border: '1px solid var(--border-subtle)' }}>
                <div style={{ fontSize: '11px', color: 'var(--text-muted)' }}>Correo</div>
                <div style={{ fontSize: '13px', fontWeight: 700, color: 'var(--text-main)', overflow: 'hidden', textOverflow: 'ellipsis' }}>{selectedClientForView.email}</div>
              </div>
              <div style={{ backgroundColor: 'var(--bg-surface)', padding: '10px 14px', borderRadius: '10px', border: '1px solid var(--border-subtle)' }}>
                <div style={{ fontSize: '11px', color: 'var(--text-muted)' }}>Lote Asignado</div>
                <div style={{ fontSize: '13px', fontWeight: 700, color: 'var(--accent-cyan)' }}>{selectedClientForView.interested_lot}</div>
              </div>
              <div style={{ backgroundColor: 'var(--bg-surface)', padding: '10px 14px', borderRadius: '10px', border: '1px solid var(--border-subtle)' }}>
                <div style={{ fontSize: '11px', color: 'var(--text-muted)' }}>Asesor Comercial</div>
                <div style={{ fontSize: '13px', fontWeight: 700, color: 'var(--accent-purple)' }}>{selectedClientForView.advisor_name}</div>
              </div>
            </div>

            <div style={{
              backgroundColor: 'var(--bg-surface)',
              border: '1px solid var(--border-subtle)',
              borderRadius: '12px',
              padding: '14px',
              marginBottom: '16px'
            }}>
              <div style={{ fontSize: '11px', color: 'var(--text-muted)', textTransform: 'uppercase', marginBottom: '6px', fontWeight: 700 }}>
                Bitácora de Seguimiento
              </div>
              <p style={{ margin: 0, fontSize: '13px', color: 'var(--text-main)', lineHeight: 1.5 }}>
                {selectedClientForView.notes || 'Sin notas registradas aún.'}
              </p>
            </div>

            <div style={{
              backgroundColor: 'var(--bg-surface)',
              border: '1px solid var(--border-subtle)',
              borderRadius: '12px',
              padding: '14px',
              marginBottom: '20px'
            }}>
              <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: '8px', marginBottom: '10px', flexWrap: 'wrap' }}>
                <span style={{ fontSize: '11px', color: 'var(--accent-cyan)', fontWeight: 800, textTransform: 'uppercase' }}>
                  Documentos del Expediente ({clientDocs.length})
                </span>
                <div className="ar-toolbar" style={{ gap: '6px' }}>
                  <select
                    value={docType}
                    onChange={(e) => setDocType(e.target.value)}
                    className="ar-input"
                    style={{ padding: '4px 8px', minHeight: '32px', fontSize: '11px' }}
                  >
                    <option value="INE / Identificación">INE / Identificación</option>
                    <option value="Comprobante de Domicilio">Comprobante de Domicilio</option>
                    <option value="Constancia Fiscal RFC">Constancia Fiscal RFC</option>
                    <option value="Comprobante de Pago">Comprobante de Pago</option>
                  </select>
                  <label className="ar-btn ar-btn-sm ar-btn-outline-cyan" style={{ pointerEvents: uploadingDoc ? 'none' : 'auto', opacity: uploadingDoc ? 0.6 : 1 }}>
                    {uploadingDoc && <ActionSpinner size={12} />}
                    {uploadingDoc ? 'Subiendo...' : '+ Adjuntar'}
                    <input type="file" onChange={handleAttachClientDoc} disabled={uploadingDoc} style={{ display: 'none' }} />
                  </label>
                </div>
              </div>
              {clientDocs.length === 0 ? (
                <div style={{ fontSize: '12px', color: 'var(--text-muted)' }}>
                  Sin archivos adjuntos. Puedes subir INE, comprobante de domicilio o RFC.
                </div>
              ) : (
                <div style={{ display: 'flex', flexDirection: 'column', gap: '6px', maxHeight: '160px', overflowY: 'auto' }}>
                  {clientDocs.map(doc => (
                    <div key={doc.id} style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: '8px', fontSize: '12px', padding: '7px 10px', backgroundColor: 'var(--bg-card)', borderRadius: '8px', border: '1px solid var(--border-subtle)', flexWrap: 'wrap' }}>
                      <div style={{ minWidth: 0 }}>
                        <span style={{ color: 'var(--text-main)', fontWeight: 700 }}>{doc.file_name}</span>
                        <div style={{ fontSize: '10px', color: 'var(--text-muted)' }}>
                          {doc.category || doc.file_type} • <strong style={{ color: 'var(--accent-cyan)' }}>{doc.version_label || `v${doc.version || 1}`}</strong> • {doc.uploaded_by || 'Sistema'}
                        </div>
                      </div>
                      <button
                        type="button"
                        onClick={() => setPreviewDoc(doc)}
                        className="ar-btn ar-btn-sm ar-btn-outline-purple"
                      >
                        <EyeIcon size={13} /> Ver
                      </button>
                    </div>
                  ))}
                </div>
              )}
            </div>

            <div className="ar-toolbar" style={{ justifyContent: 'flex-end' }}>
              <button
                onClick={() => setSelectedClientForView(null)}
                className="ar-btn ar-btn-purple"
              >
                Cerrar Expediente
              </button>
            </div>
          </div>
        </div>
      )}

      <DocumentPreviewModal
        isOpen={Boolean(previewDoc)}
        onClose={() => setPreviewDoc(null)}
        doc={previewDoc}
        allVersions={previewDoc ? clientDocs.filter(d => (d.doc_group || d.title || d.category) === (previewDoc.doc_group || previewDoc.title || previewDoc.category)) : []}
        onSelectVersion={(v) => setPreviewDoc(v)}
      />
    </div>
  );
}
