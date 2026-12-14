import React, { useState, useEffect } from 'react';
import { SearchIcon, XIcon, UsersIcon, BuildingIcon, FileTextIcon, ReceiptIcon, SparklesIcon } from './Icons';
import { LotStatusBadge } from './UIPrimitives';
import { VoiceMicButton } from './VoiceMicButton';
import { ErpService } from '../lib/erpService';
import { formatMXN } from '../lib/financialEngine';

export const GlobalSearchModal = ({ isOpen, onClose, onNavigate, lots = [], clients = [], projects = [], user = null }) => {
  const [query, setQuery] = useState('');
  const [extraIndex, setExtraIndex] = useState({
    payments: [],
    quotations: [],
    contracts: [],
    staff: [],
    workspace: [],
    marketing: []
  });

  useEffect(() => {
    if (!isOpen) return;
    let cancelled = false;
    Promise.all([
      ErpService.getPayments(),
      ErpService.getQuotations(),
      ErpService.getContractTemplates(),
      ErpService.getStaffMembers(),
      ErpService.getWorkspaceItems({ user }),
      ErpService.getMarketingMedia()
    ]).then(([payments, quotations, contracts, staff, workspace, marketing]) => {
      if (cancelled) return;
      setExtraIndex({
        payments: Array.isArray(payments) ? payments : [],
        quotations: Array.isArray(quotations) ? quotations : [],
        contracts: Array.isArray(contracts) ? contracts : [],
        staff: Array.isArray(staff) ? staff : [],
        workspace: Array.isArray(workspace) ? workspace : [],
        marketing: Array.isArray(marketing) ? marketing : []
      });
    }).catch(() => { /* fallback safe */ });
    return () => { cancelled = true; };
  }, [isOpen, user?.email]);

  if (!isOpen) return null;

  const q = query.trim().toLowerCase();

  const filteredLots = q
    ? lots.filter(l =>
        [l.id, l.block, l.lot_number, l.client_name, l.project_name]
          .some(v => String(v || '').toLowerCase().includes(q))
      )
    : [];

  const filteredClients = q
    ? clients.filter(c =>
        [c.full_name, c.name, c.email, c.phone, c.interested_lot]
          .some(v => String(v || '').toLowerCase().includes(q))
      )
    : [];

  const filteredProjects = q
    ? projects.filter(p =>
        [p.name, p.code, p.municipality, p.location]
          .some(v => String(v || '').toLowerCase().includes(q))
      )
    : [];

  const filteredPayments = q
    ? extraIndex.payments.filter(p =>
        [p.folio, p.client_name, p.lot_label, p.concept, p.bank_reference]
          .some(v => String(v || '').toLowerCase().includes(q))
      )
    : [];

  const filteredQuotations = q
    ? extraIndex.quotations.filter(qt =>
        [qt.folio, qt.client_name, qt.lot_label, qt.lot_id]
          .some(v => String(v || '').toLowerCase().includes(q))
      )
    : [];

  const filteredContracts = q
    ? extraIndex.contracts.filter(ct =>
        [ct.title, ct.code, ct.doc_type]
          .some(v => String(v || '').toLowerCase().includes(q))
      )
    : [];

  const filteredStaff = q
    ? extraIndex.staff.filter(st =>
        [st.full_name, st.role_title, st.department, st.email]
          .some(v => String(v || '').toLowerCase().includes(q))
      )
    : [];

  const filteredWorkspace = q
    ? extraIndex.workspace.filter(w =>
        [w.title, w.content, w.related_client, w.type]
          .some(v => String(v || '').toLowerCase().includes(q))
      )
    : [];

  const filteredMarketing = q
    ? extraIndex.marketing.filter(m =>
        [m.title, m.category, m.project_name, m.format]
          .some(v => String(v || '').toLowerCase().includes(q))
      )
    : [];

  const jumpTo = (view) => {
    onNavigate(view);
    onClose();
  };

  const renderSection = (title, color, count, items, renderItem) => {
    if (count === 0) return null;
    return (
      <div style={{ marginBottom: '18px' }}>
        <div style={{ fontSize: '11px', fontWeight: 800, color, textTransform: 'uppercase', letterSpacing: '0.8px', marginBottom: '8px' }}>
          {title} ({count})
        </div>
        {items.slice(0, 5).map(renderItem)}
      </div>
    );
  };

  const totalMatches =
    filteredLots.length +
    filteredClients.length +
    filteredProjects.length +
    filteredPayments.length +
    filteredQuotations.length +
    filteredContracts.length +
    filteredStaff.length +
    filteredWorkspace.length +
    filteredMarketing.length;

  return (
    <div
      className="ar-modal-backdrop"
      onClick={onClose}
      style={{ alignItems: 'flex-start', paddingTop: 'min(80px, 10dvh)', zIndex: 2000 }}
    >
      <div
        className="ar-modal-panel"
        onClick={(e) => e.stopPropagation()}
        style={{
          maxWidth: '720px',
          backgroundColor: 'var(--bg-card)',
          borderRadius: '18px',
          border: '1px solid var(--accent-cyan)',
          boxShadow: '0 24px 60px rgba(0, 0, 0, 0.55), 0 0 30px var(--border-glow)',
          overflow: 'hidden',
          color: 'var(--text-main)'
        }}
      >
        {/* Search Header */}
        <div className="ar-input-mic-row" style={{
          padding: '16px 20px',
          borderBottom: '1px solid var(--border-subtle)',
          gap: '10px'
        }}>
          <SearchIcon size={20} color="var(--accent-cyan)" style={{ flexShrink: 0 }} />
          <input
            type="text"
            placeholder="Buscar lote, cliente, proyecto, recibo, cotización, contrato, personal o nota..."
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            autoFocus
            style={{
              flex: 1,
              minWidth: 0,
              backgroundColor: 'transparent',
              border: 'none',
              color: 'var(--text-main)',
              fontSize: '14.5px',
              outline: 'none'
            }}
          />
          <VoiceMicButton
            onTranscript={(transcript) => setQuery(prev => (prev ? prev + ' ' + transcript : transcript))}
          />
          <button
            type="button"
            onClick={onClose}
            aria-label="Cerrar búsqueda"
            className="ar-btn ar-btn-sm ar-btn-secondary"
            style={{ width: '34px', minHeight: '34px', padding: 0, flexShrink: 0 }}
          >
            <XIcon size={18} />
          </button>
        </div>

        {/* Results Area */}
        <div style={{ maxHeight: '62dvh', overflowY: 'auto', padding: '16px 20px' }}>
          {!q ? (
            <div style={{ textAlign: 'center', color: 'var(--text-muted)', padding: '30px 16px', fontSize: '13px' }}>
              Busca en todo el ERP: inventario de lotes, CRM, proyectos, cobros/recibos, cotizaciones, contratos, personal, notas y marketing.
            </div>
          ) : (
            <div>
              {renderSection('Lotes Encontrados', 'var(--accent-cyan)', filteredLots.length, filteredLots, (lot) => (
                <div
                  key={lot.id}
                  onClick={() => jumpTo('map')}
                  style={{
                    display: 'flex', justifyContent: 'space-between', alignItems: 'center',
                    padding: '10px 12px', borderRadius: '10px', cursor: 'pointer',
                    border: '1px solid var(--border-subtle)', marginBottom: '8px', backgroundColor: 'var(--bg-surface)'
                  }}
                >
                  <div style={{ display: 'flex', alignItems: 'center', gap: '10px' }}>
                    <BuildingIcon size={16} color="var(--accent-cyan)" />
                    <div>
                      <div style={{ fontWeight: 700, fontSize: '13px' }}>{lot.id} • {lot.block} Lote {lot.lot_number}</div>
                      <div className="tabular-nums" style={{ fontSize: '11px', color: 'var(--text-muted)' }}>
                        {lot.area} m² • ${Number(lot.total_price || 0).toLocaleString('es-MX')} MXN{lot.client_name ? ` • ${lot.client_name}` : ''}
                      </div>
                    </div>
                  </div>
                  <LotStatusBadge status={lot.status} />
                </div>
              ))}

              {renderSection('Clientes / Prospectos CRM', 'var(--accent-purple)', filteredClients.length, filteredClients, (client) => (
                <div
                  key={client.id}
                  onClick={() => jumpTo('clients')}
                  style={{
                    display: 'flex', justifyContent: 'space-between', alignItems: 'center',
                    padding: '10px 12px', borderRadius: '10px', cursor: 'pointer',
                    border: '1px solid var(--border-subtle)', marginBottom: '8px', backgroundColor: 'var(--bg-surface)'
                  }}
                >
                  <div style={{ display: 'flex', alignItems: 'center', gap: '10px' }}>
                    <UsersIcon size={16} color="var(--accent-purple)" />
                    <div>
                      <div style={{ fontWeight: 700, fontSize: '13px' }}>{client.full_name || client.name}</div>
                      <div className="tabular-nums" style={{ fontSize: '11px', color: 'var(--text-muted)' }}>
                        {client.phone} • {client.email}
                      </div>
                    </div>
                  </div>
                  <span style={{ fontSize: '11px', fontWeight: 700, color: 'var(--accent-purple)' }}>{client.status}</span>
                </div>
              ))}

              {renderSection('Proyectos y Desarrollos', 'var(--accent-green)', filteredProjects.length, filteredProjects, (p) => (
                <div
                  key={p.id || p.code}
                  onClick={() => jumpTo('projects')}
                  style={{
                    display: 'flex', justifyContent: 'space-between', alignItems: 'center',
                    padding: '10px 12px', borderRadius: '10px', cursor: 'pointer',
                    border: '1px solid var(--border-subtle)', marginBottom: '8px', backgroundColor: 'var(--bg-surface)'
                  }}
                >
                  <div>
                    <div style={{ fontWeight: 700, fontSize: '13px' }}>{p.name} ({p.code})</div>
                    <div style={{ fontSize: '11px', color: 'var(--text-muted)' }}>{p.municipality || p.location || 'Desarrollo registrado'}</div>
                  </div>
                  <span style={{ fontSize: '11px', fontWeight: 700, color: 'var(--accent-green)' }}>Proyecto</span>
                </div>
              ))}

              {renderSection('Cobros y Recibos', 'var(--accent-green)', filteredPayments.length, filteredPayments, (pay) => (
                <div
                  key={pay.id}
                  onClick={() => jumpTo('cash')}
                  style={{
                    display: 'flex', justifyContent: 'space-between', alignItems: 'center',
                    padding: '10px 12px', borderRadius: '10px', cursor: 'pointer',
                    border: '1px solid var(--border-subtle)', marginBottom: '8px', backgroundColor: 'var(--bg-surface)'
                  }}
                >
                  <div style={{ display: 'flex', alignItems: 'center', gap: '10px' }}>
                    <ReceiptIcon size={16} color="var(--accent-green)" />
                    <div>
                      <div style={{ fontWeight: 700, fontSize: '13px' }}>{pay.folio} • {pay.client_name}</div>
                      <div style={{ fontSize: '11px', color: 'var(--text-muted)' }}>{pay.lot_label} · {pay.concept}</div>
                    </div>
                  </div>
                  <strong className="tabular-nums" style={{ color: 'var(--accent-green)', fontSize: '12px' }}>${formatMXN(pay.amount)}</strong>
                </div>
              ))}

              {renderSection('Cotizaciones Guardadas', 'var(--accent-amber)', filteredQuotations.length, filteredQuotations, (qt) => (
                <div
                  key={qt.id}
                  onClick={() => jumpTo('quotations')}
                  style={{
                    display: 'flex', justifyContent: 'space-between', alignItems: 'center',
                    padding: '10px 12px', borderRadius: '10px', cursor: 'pointer',
                    border: '1px solid var(--border-subtle)', marginBottom: '8px', backgroundColor: 'var(--bg-surface)'
                  }}
                >
                  <div>
                    <div style={{ fontWeight: 700, fontSize: '13px' }}>{qt.folio} • {qt.client_name}</div>
                    <div style={{ fontSize: '11px', color: 'var(--text-muted)' }}>{qt.lot_label || qt.lot_id}</div>
                  </div>
                  <strong className="tabular-nums" style={{ color: 'var(--accent-amber)', fontSize: '12px' }}>${formatMXN(qt.final_price)}</strong>
                </div>
              ))}

              {renderSection('Contratos y Plantillas', 'var(--accent-cyan)', filteredContracts.length, filteredContracts, (ct) => (
                <div
                  key={ct.id}
                  onClick={() => jumpTo('contracts')}
                  style={{
                    display: 'flex', justifyContent: 'space-between', alignItems: 'center',
                    padding: '10px 12px', borderRadius: '10px', cursor: 'pointer',
                    border: '1px solid var(--border-subtle)', marginBottom: '8px', backgroundColor: 'var(--bg-surface)'
                  }}
                >
                  <div style={{ display: 'flex', alignItems: 'center', gap: '8px' }}>
                    <FileTextIcon size={15} color="var(--accent-cyan)" />
                    <span style={{ fontWeight: 700, fontSize: '13px' }}>{ct.title}</span>
                  </div>
                  <span style={{ fontSize: '11px', color: 'var(--text-muted)' }}>{ct.code}</span>
                </div>
              ))}

              {renderSection('Personal y Nómina CRM', 'var(--accent-purple)', filteredStaff.length, filteredStaff, (st) => (
                <div
                  key={st.id}
                  onClick={() => jumpTo('crm')}
                  style={{
                    display: 'flex', justifyContent: 'space-between', alignItems: 'center',
                    padding: '10px 12px', borderRadius: '10px', cursor: 'pointer',
                    border: '1px solid var(--border-subtle)', marginBottom: '8px', backgroundColor: 'var(--bg-surface)'
                  }}
                >
                  <div>
                    <div style={{ fontWeight: 700, fontSize: '13px' }}>{st.full_name}</div>
                    <div style={{ fontSize: '11px', color: 'var(--text-muted)' }}>{st.role_title} · Área {st.department}</div>
                  </div>
                  <span style={{ fontSize: '11px', color: 'var(--accent-purple)' }}>{st.status}</span>
                </div>
              ))}

              {renderSection('Espacio de Trabajo (Notas / Recordatorios)', 'var(--accent-cyan)', filteredWorkspace.length, filteredWorkspace, (w) => (
                <div
                  key={w.id}
                  onClick={() => jumpTo('chat')}
                  style={{
                    display: 'flex', justifyContent: 'space-between', alignItems: 'center',
                    padding: '10px 12px', borderRadius: '10px', cursor: 'pointer',
                    border: '1px solid var(--border-subtle)', marginBottom: '8px', backgroundColor: 'var(--bg-surface)'
                  }}
                >
                  <div>
                    <div style={{ fontWeight: 700, fontSize: '13px' }}>{w.title}</div>
                    <div style={{ fontSize: '11px', color: 'var(--text-muted)' }}>{w.type} {w.related_client ? `· ${w.related_client}` : ''}</div>
                  </div>
                  <span style={{ fontSize: '11px', color: 'var(--accent-cyan)' }}>{w.visibility || 'PRIVADO'}</span>
                </div>
              ))}

              {renderSection('Marketing Digital', 'var(--accent-purple)', filteredMarketing.length, filteredMarketing, (m) => (
                <div
                  key={m.id}
                  onClick={() => jumpTo('marketing')}
                  style={{
                    display: 'flex', justifyContent: 'space-between', alignItems: 'center',
                    padding: '10px 12px', borderRadius: '10px', cursor: 'pointer',
                    border: '1px solid var(--border-subtle)', marginBottom: '8px', backgroundColor: 'var(--bg-surface)'
                  }}
                >
                  <div>
                    <div style={{ fontWeight: 700, fontSize: '13px' }}>{m.title}</div>
                    <div style={{ fontSize: '11px', color: 'var(--text-muted)' }}>{m.category} · {m.project_name}</div>
                  </div>
                  <span style={{ fontSize: '11px', color: 'var(--accent-purple)' }}>{m.format}</span>
                </div>
              ))}

              {totalMatches === 0 && (
                <div style={{ textAlign: 'center', padding: '18px 12px', color: 'var(--text-muted)', fontSize: '13px' }}>
                  Sin coincidencias directas para "{query}".
                </div>
              )}

              {/* Asistente IA quick jump */}
              <div
                onClick={() => jumpTo('ai')}
                style={{
                  marginTop: '10px',
                  padding: '12px 14px',
                  borderRadius: '12px',
                  backgroundColor: 'rgba(176, 38, 255, 0.12)',
                  border: '1px solid rgba(176, 38, 255, 0.4)',
                  display: 'flex',
                  alignItems: 'center',
                  justifyContent: 'space-between',
                  gap: '10px',
                  cursor: 'pointer'
                }}
              >
                <div style={{ display: 'flex', alignItems: 'center', gap: '10px' }}>
                  <SparklesIcon size={17} color="var(--accent-purple)" />
                  <span style={{ fontSize: '12.5px', fontWeight: 700 }}>
                    Consultar "{query}" en el Asistente IA ERP →
                  </span>
                </div>
                <span style={{ fontSize: '11px', color: 'var(--accent-cyan)', fontWeight: 800 }}>IA</span>
              </div>
            </div>
          )}
        </div>
      </div>
    </div>
  );
};

