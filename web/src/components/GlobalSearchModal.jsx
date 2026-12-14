import React, { useState } from 'react';
import { SearchIcon, XIcon, UsersIcon, BuildingIcon } from './Icons';
import { LotStatusBadge } from './UIPrimitives';
import { VoiceMicButton } from './VoiceMicButton';

export const GlobalSearchModal = ({ isOpen, onClose, onNavigate, lots = [], clients = [] }) => {
  const [query, setQuery] = useState('');

  if (!isOpen) return null;

  const q = query.trim().toLowerCase();

  const filteredLots = q
    ? lots.filter(l =>
        (l.id || '').toLowerCase().includes(q) ||
        (l.block || '').toLowerCase().includes(q) ||
        (l.lot_number || '').toLowerCase().includes(q) ||
        (l.client_name && l.client_name.toLowerCase().includes(q))
      )
    : [];

  const filteredClients = q
    ? clients.filter(c =>
        (c.full_name || c.name || '').toLowerCase().includes(q) ||
        (c.email || '').toLowerCase().includes(q) ||
        (c.phone || '').toLowerCase().includes(q) ||
        (c.interested_lot || '').toLowerCase().includes(q)
      )
    : [];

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
          maxWidth: '660px',
          backgroundColor: 'var(--bg-card)',
          borderRadius: '18px',
          border: '1px solid var(--accent-cyan)',
          boxShadow: '0 24px 60px rgba(0, 0, 0, 0.55), 0 0 30px var(--border-glow)',
          overflow: 'hidden',
          color: 'var(--text-main)'
        }}
      >
        {/* Search Header */}
        <div style={{
          display: 'flex',
          alignItems: 'center',
          padding: '16px 20px',
          borderBottom: '1px solid var(--border-subtle)',
          gap: '10px',
          minWidth: 0
        }}>
          <SearchIcon size={20} color="var(--accent-cyan)" style={{ flexShrink: 0 }} />
          <input
            type="text"
            placeholder="Buscar lote (ej. LOT-A01, MZA-B), cliente, folio o teléfono..."
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            autoFocus
            style={{
              flex: 1,
              minWidth: 0,
              backgroundColor: 'transparent',
              border: 'none',
              color: 'var(--text-main)',
              fontSize: '15px',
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
        <div style={{ maxHeight: '60dvh', overflowY: 'auto', padding: '16px 20px' }}>
          {!q ? (
            <div style={{ textAlign: 'center', color: 'var(--text-muted)', padding: '32px 16px', fontSize: '13px' }}>
              Escribe un identificador de lote, manzana, nombre de cliente o teléfono para buscar en todo el inventario y CRM...
            </div>
          ) : (
            <div>
              {/* Lots Results */}
              <div style={{ marginBottom: '20px' }}>
                <div style={{ fontSize: '11px', fontWeight: 700, color: 'var(--accent-cyan)', textTransform: 'uppercase', letterSpacing: '0.8px', marginBottom: '10px' }}>
                  Lotes Encontrados ({filteredLots.length})
                </div>
                {filteredLots.length === 0 ? (
                  <div style={{ color: 'var(--text-subtle)', fontSize: '13px' }}>No hay lotes coincidentes.</div>
                ) : (
                  filteredLots.slice(0, 6).map(lot => (
                    <div
                      key={lot.id}
                      onClick={() => {
                        onNavigate('map');
                        onClose();
                      }}
                      style={{
                        display: 'flex',
                        justifyContent: 'space-between',
                        alignItems: 'center',
                        padding: '10px 12px',
                        borderRadius: '10px',
                        cursor: 'pointer',
                        border: '1px solid var(--border-subtle)',
                        marginBottom: '8px',
                        backgroundColor: 'var(--bg-surface)'
                      }}
                    >
                      <div style={{ display: 'flex', alignItems: 'center', gap: '10px' }}>
                        <BuildingIcon size={16} color="var(--accent-cyan)" />
                        <div>
                          <div style={{ fontWeight: 700, fontSize: '13px' }}>
                            {lot.id} • {lot.block} Lote {lot.lot_number}
                          </div>
                          <div className="tabular-nums" style={{ fontSize: '11px', color: 'var(--text-muted)' }}>
                            {lot.area} m² • ${Number(lot.total_price || 0).toLocaleString('es-MX')} MXN
                            {lot.client_name ? ` • ${lot.client_name}` : ''}
                          </div>
                        </div>
                      </div>
                      <LotStatusBadge status={lot.status} />
                    </div>
                  ))
                )}
              </div>

              {/* Clients Results */}
              <div>
                <div style={{ fontSize: '11px', fontWeight: 700, color: 'var(--accent-purple)', textTransform: 'uppercase', letterSpacing: '0.8px', marginBottom: '10px' }}>
                  Clientes / Prospectos CRM ({filteredClients.length})
                </div>
                {filteredClients.length === 0 ? (
                  <div style={{ color: 'var(--text-subtle)', fontSize: '13px' }}>No hay clientes coincidentes.</div>
                ) : (
                  filteredClients.slice(0, 6).map(client => (
                    <div
                      key={client.id}
                      onClick={() => {
                        onNavigate('crm');
                        onClose();
                      }}
                      style={{
                        display: 'flex',
                        justifyContent: 'space-between',
                        alignItems: 'center',
                        padding: '10px 12px',
                        borderRadius: '10px',
                        cursor: 'pointer',
                        border: '1px solid var(--border-subtle)',
                        marginBottom: '8px',
                        backgroundColor: 'var(--bg-surface)'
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
                      <span style={{ fontSize: '11px', fontWeight: 700, color: 'var(--accent-purple)' }}>
                        {client.status}
                      </span>
                    </div>
                  ))
                )}
              </div>
            </div>
          )}
        </div>
      </div>
    </div>
  );
};
