import React from 'react';
import { formatMXN } from '../lib/financialEngine';
import { buildAccountStatementPdf, downloadBlobFile } from '../lib/pdfGenerator';
import { DownloadIcon, PrinterIcon, CheckCircleIcon, AlertCircleIcon } from './Icons';

export function ClientPortalView({ snapshot, onClosePortal }) {
  if (!snapshot || !snapshot.sale) {
    return (
      <div style={{ minHeight: '100dvh', backgroundColor: '#030712', color: '#F8FAFC', display: 'flex', alignItems: 'center', justifyContent: 'center', padding: '24px' }}>
        <div className="ar-card" style={{ maxWidth: '460px', padding: '28px', textAlign: 'center', borderColor: 'var(--accent-amber)' }}>
          <AlertCircleIcon size={40} color="var(--accent-amber)" />
          <h1 style={{ fontSize: '20px', fontWeight: 800, margin: '12px 0 8px 0' }}>Enlace de Portal No Disponible</h1>
          <p style={{ fontSize: '13px', color: 'var(--text-muted)', marginBottom: '18px' }}>
            El token de consulta no existe en esta terminal o ha expirado. Solicita un nuevo enlace actualizado a tu asesor.
          </p>
          <button type="button" onClick={onClosePortal} className="ar-btn ar-btn-primary">
            Ir al Sistema Principal
          </button>
        </div>
      </div>
    );
  }

  const { sale, installments = [], payments = [], company = {}, generated_at } = snapshot;

  const handleDownloadPdf = () => {
    const blob = buildAccountStatementPdf({
      sale,
      installments,
      payments,
      companySettings: company
    });
    downloadBlobFile(blob, `Estado_Cuenta_${sale.folio || sale.id}.pdf`);
  };

  return (
    <div style={{ minHeight: '100dvh', backgroundColor: '#030712', color: '#F8FAFC', padding: '24px 16px 64px 16px' }}>
      <div style={{ maxWidth: '920px', margin: '0 auto', display: 'flex', flexDirection: 'column', gap: '18px' }}>
        <div className="ar-card" style={{ padding: '22px', display: 'flex', flexWrap: 'wrap', justifyContent: 'space-between', alignItems: 'center', gap: '14px', borderColor: 'var(--accent-cyan)' }}>
          <div style={{ display: 'flex', alignItems: 'center', gap: '12px' }}>
            <div style={{ padding: '6px 10px', borderRadius: '10px', backgroundColor: '#FFF' }}>
              <img
                src={company.logoUrl || '/app_logo_action.png'}
                onError={(e) => { e.currentTarget.src = '/ar_control_lotes_logo.png'; }}
                alt={company.name || 'AR CONTROL LOTES'}
                style={{ height: '40px', width: 'auto', objectFit: 'contain', display: 'block' }}
              />
            </div>
            <div>
              <div style={{ fontSize: '11px', fontWeight: 800, color: 'var(--accent-cyan)', textTransform: 'uppercase' }}>
                Portal de Estado de Cuenta del Cliente
              </div>
              <h1 style={{ fontSize: '20px', fontWeight: 800, margin: '2px 0 0 0' }}>{company.name || 'AR CONTROL INTELIGENTE'}</h1>
              <div style={{ fontSize: '12px', color: 'var(--text-muted)' }}>
                Contrato: <strong>{sale.folio}</strong> · Emitido: {new Date(generated_at || Date.now()).toLocaleDateString('es-MX')}
              </div>
            </div>
          </div>

          <div className="ar-toolbar no-print">
            <button type="button" onClick={() => window.print()} className="ar-btn ar-btn-sm ar-btn-secondary">
              <PrinterIcon size={15} /> Imprimir
            </button>
            <button type="button" onClick={handleDownloadPdf} className="ar-btn ar-btn-sm ar-btn-primary">
              <DownloadIcon size={15} /> Descargar PDF
            </button>
            {onClosePortal && (
              <button type="button" onClick={onClosePortal} className="ar-btn ar-btn-sm ar-btn-outline-cyan">
                Acceso ERP
              </button>
            )}
          </div>
        </div>

        <div className="tabular-nums" style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(190px, 1fr))', gap: '12px' }}>
          <div className="ar-card" style={{ padding: '16px' }}>
            <div style={{ fontSize: '11px', color: 'var(--text-muted)' }}>Titular / Cliente</div>
            <div style={{ fontSize: '15px', fontWeight: 800, marginTop: '4px' }}>{sale.client_name}</div>
            <div style={{ fontSize: '12px', color: 'var(--accent-cyan)' }}>{sale.lot_label || sale.lot_id}</div>
          </div>
          <div className="ar-card" style={{ padding: '16px' }}>
            <div style={{ fontSize: '11px', color: 'var(--text-muted)' }}>Precio Pactado</div>
            <div style={{ fontSize: '19px', fontWeight: 800, marginTop: '4px' }}>${formatMXN(sale.sale_price)} MXN</div>
            <div style={{ fontSize: '11px', color: 'var(--text-muted)' }}>Enganche: ${formatMXN(sale.down_payment)} MXN</div>
          </div>
          <div className="ar-card" style={{ padding: '16px' }}>
            <div style={{ fontSize: '11px', color: 'var(--text-muted)' }}>Saldo Insoluto Vigente</div>
            <div style={{ fontSize: '19px', fontWeight: 800, marginTop: '4px', color: Number(sale.current_balance) <= 0 ? 'var(--accent-green)' : 'var(--accent-amber)' }}>
              ${formatMXN(sale.current_balance)} MXN
            </div>
            <div style={{ fontSize: '11px', color: 'var(--accent-green)', display: 'flex', alignItems: 'center', gap: '4px' }}>
              <CheckCircleIcon size={12} /> Estatus: {sale.status}
            </div>
          </div>
        </div>

        <div className="ar-card ar-table-scroll" style={{ padding: '18px' }}>
          <h2 style={{ fontSize: '15px', fontWeight: 800, margin: '0 0 10px 0' }}>Calendario de Cuotas ({installments.length})</h2>
          <table className="tabular-nums" style={{ width: '100%', borderCollapse: 'collapse', fontSize: '12px' }}>
            <thead>
              <tr style={{ textAlign: 'left', color: 'var(--text-muted)', borderBottom: '1px solid var(--border-subtle)' }}>
                <th style={{ padding: '8px' }}>#</th>
                <th style={{ padding: '8px' }}>Vencimiento</th>
                <th style={{ padding: '8px' }}>Cuota</th>
                <th style={{ padding: '8px' }}>Pagado</th>
                <th style={{ padding: '8px' }}>Saldo</th>
                <th style={{ padding: '8px' }}>Estatus</th>
              </tr>
            </thead>
            <tbody>
              {installments.map(i => (
                <tr key={i.id} style={{ borderBottom: '1px solid var(--border-subtle)' }}>
                  <td style={{ padding: '8px', fontWeight: 700 }}>#{i.installment_number}</td>
                  <td style={{ padding: '8px' }}>{i.due_date}</td>
                  <td style={{ padding: '8px' }}>${formatMXN(i.amount_due)}</td>
                  <td style={{ padding: '8px', color: 'var(--accent-green)' }}>${formatMXN(i.amount_paid)}</td>
                  <td style={{ padding: '8px', fontWeight: 700 }}>${formatMXN(i.balance)}</td>
                  <td style={{ padding: '8px' }}>{i.status}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>

        <div className="ar-card ar-table-scroll" style={{ padding: '18px' }}>
          <h2 style={{ fontSize: '15px', fontWeight: 800, margin: '0 0 10px 0' }}>Recibos Confirmados en Caja ({payments.length})</h2>
          {payments.length === 0 ? (
            <div style={{ fontSize: '12.5px', color: 'var(--text-muted)' }}>Aún no hay abonos posteriores al enganche registrados.</div>
          ) : (
            <table className="tabular-nums" style={{ width: '100%', borderCollapse: 'collapse', fontSize: '12px' }}>
              <thead>
                <tr style={{ textAlign: 'left', color: 'var(--text-muted)', borderBottom: '1px solid var(--border-subtle)' }}>
                  <th style={{ padding: '8px' }}>Folio</th>
                  <th style={{ padding: '8px' }}>Fecha</th>
                  <th style={{ padding: '8px' }}>Concepto</th>
                  <th style={{ padding: '8px' }}>Método</th>
                  <th style={{ padding: '8px' }}>Importe</th>
                  <th style={{ padding: '8px' }}>Saldo Resultante</th>
                </tr>
              </thead>
              <tbody>
                {payments.map(p => (
                  <tr key={p.id} style={{ borderBottom: '1px solid var(--border-subtle)' }}>
                    <td style={{ padding: '8px', fontWeight: 800, color: 'var(--accent-cyan)' }}>{p.folio}</td>
                    <td style={{ padding: '8px' }}>{(p.payment_date || '').slice(0, 10)}</td>
                    <td style={{ padding: '8px' }}>{p.concept}</td>
                    <td style={{ padding: '8px' }}>{p.payment_method}</td>
                    <td style={{ padding: '8px', fontWeight: 800, color: 'var(--accent-green)' }}>${formatMXN(p.amount)}</td>
                    <td style={{ padding: '8px' }}>${formatMXN(p.new_balance)}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          )}
        </div>

        <div style={{ textAlign: 'center', fontSize: '11px', color: 'var(--text-muted)' }}>
          AR CONTROL LOTES · Portal de Consulta del Cliente · www.arcontrolinteligente.com
        </div>
      </div>
    </div>
  );
}
