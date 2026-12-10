import React, { useState, useEffect } from 'react';
import { ErpService } from '../lib/erpService';
import { DataService } from '../lib/supabaseClient';
import { canPerformAction, MODULES } from '../lib/permissions';
import { formatMXN, round2 } from '../lib/financialEngine';
import { ProjectImporterModal } from '../components/ProjectImporterModal';
import { MapBuilderModal } from '../components/MapBuilderModal';
import { ProjectConfigModal } from '../components/ProjectConfigModal';
import { SkeletonTable, ActionSpinner } from '../components/UIPrimitives';
import { BuildingIcon, HardHatIcon, SparklesIcon, MapIcon } from '../components/Icons';

export default function ProjectsUrbanizationModule({ viewId, user, lots = [], projects = [], currentProject, onNavigate, onToast }) {
  const [loading, setLoading] = useState(true);
  const [savingExpense, setSavingExpense] = useState(false);
  const [savingVendor, setSavingVendor] = useState(false);
  const [stages, setStages] = useState([]);
  const [vendors, setVendors] = useState([]);
  const [expenses, setExpenses] = useState([]);
  const [urbanization, setUrbanization] = useState([]);
  const [payments, setPayments] = useState([]);

  const [showImporter, setShowImporter] = useState(false);
  const [showMapBuilder, setShowMapBuilder] = useState(false);
  const [showProjectModal, setShowProjectModal] = useState(false);
  const [editingProject, setEditingProject] = useState(null);

  // Alta proveedor / gasto
  const [vendorForm, setVendorForm] = useState({ name: '', rfc: '', category: 'Pavimentación y Calles', phone: '', contact: '' });
  const [expenseForm, setExpenseForm] = useState({
    project_name: currentProject || 'Residencial Campestre Los Encinos',
    stage: 'Etapa 1',
    vendor_name: '',
    category: 'Calles y Guarniciones',
    concept: '',
    budgeted_amount: 0,
    actual_amount: 0
  });

  const notify = (msg, type = 'success') => onToast && onToast(msg, type);

  const loadData = async () => {
    setLoading(true);
    const [st, v, ex, urb, pay] = await Promise.all([
      DataService.getStagesAndBlocks(),
      ErpService.getVendors(),
      ErpService.getExpenses(),
      ErpService.getUrbanizationWorks(),
      ErpService.getPayments()
    ]);
    setStages(st);
    setVendors(v);
    setExpenses(ex);
    setUrbanization(urb);
    setPayments(pay);
    if (v[0] && !expenseForm.vendor_name) {
      setExpenseForm(prev => ({ ...prev, vendor_name: v[0].name }));
    }
    setLoading(false);
  };

  useEffect(() => {
    loadData();
  }, [viewId]);

  if (loading) return <SkeletonTable rows={5} />;

  const canCreateExp = canPerformAction(user, MODULES.EXPENSES_VENDORS, 'create');
  const canEditUrb = canPerformAction(user, MODULES.URBANIZATION, 'edit');
  const canImport = canPerformAction(user, MODULES.LOTS_INVENTORY, 'create');

  const totalIncome = round2(payments.reduce((s, p) => s + (Number(p.amount) || 0), 0));
  const totalBudgeted = round2(expenses.reduce((s, e) => s + (Number(e.budgeted_amount) || 0), 0));
  const totalActualExp = round2(expenses.reduce((s, e) => s + (Number(e.actual_amount) || 0), 0));
  const realProfit = round2(totalIncome - totalActualExp);

  // -------------------- VISTA: DESARROLLOS Y PROYECTOS --------------------
  if (viewId === 'projects') {
    return (
      <div style={{ display: 'flex', flexDirection: 'column', gap: '20px' }}>
        <div className="ar-card" style={{ padding: '20px', display: 'flex', justifyContent: 'space-between', alignItems: 'center', flexWrap: 'wrap', gap: '12px' }}>
          <div>
            <h1 style={{ fontSize: '20px', fontWeight: 800, display: 'flex', alignItems: 'center', gap: '8px' }}>
              <BuildingIcon size={22} color="var(--accent-cyan)" /> Desarrollos, Etapas y Manzanas
            </h1>
            <p style={{ fontSize: '13px', color: 'var(--text-muted)' }}>Gestión multi-proyecto simultánea, importación de formatos de contrato y asignación de personal.</p>
          </div>
          {canImport && (
            <div className="ar-toolbar">
              <button onClick={() => { setEditingProject(null); setShowProjectModal(true); }} className="ar-btn ar-btn-primary">
                + Registrar Proyecto
              </button>
              <button onClick={() => setShowImporter(true)} className="ar-btn ar-btn-outline-cyan">
                📥 Importar Excel / CSV
              </button>
              <button onClick={() => setShowMapBuilder(true)} className="ar-btn ar-btn-outline-purple">
                🗺️ Plano Maestro y Polígonos
              </button>
            </div>
          )}
        </div>

        <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(280px, 1fr))', gap: '16px' }}>
          {projects.map(p => {
            const pLots = lots.filter(l => !l.project_code || l.project_code === p.code || l.project_name === p.name);
            const disp = pLots.filter(l => (l.status || '').toLowerCase() === 'disponible').length;
            const sold = pLots.filter(l => (l.status || '').toLowerCase() === 'vendido').length;
            const val = round2(pLots.reduce((s, l) => s + (Number(l.total_price) || 0), 0));
            return (
              <div key={p.id} className="ar-card tabular-nums" style={{ padding: '20px' }}>
                <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '8px' }}>
                  <span style={{ fontSize: '11px', fontWeight: 800, color: 'var(--accent-cyan)', backgroundColor: 'rgba(0,245,255,0.1)', padding: '3px 8px', borderRadius: '6px' }}>{p.code}</span>
                  <span style={{ fontSize: '11px', fontWeight: 700, color: 'var(--accent-green)' }}>{p.status}</span>
                </div>
                <h3 style={{ fontSize: '16px', fontWeight: 800, marginBottom: '4px' }}>{p.name}</h3>
                <p style={{ fontSize: '12px', color: 'var(--text-muted)', marginBottom: '12px' }}>{p.location_text || 'México'}</p>
                <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: '8px', fontSize: '12px', backgroundColor: 'var(--bg-surface)', padding: '10px', borderRadius: '10px' }}>
                  <div>Lotes: <strong>{pLots.length}</strong></div>
                  <div>Disponibles: <strong style={{ color: 'var(--accent-green)' }}>{disp}</strong></div>
                  <div>Vendidos: <strong style={{ color: 'var(--accent-rose)' }}>{sold}</strong></div>
                  <div>Valor: <strong>${formatMXN(val)}</strong></div>
                </div>
                <button onClick={() => onNavigate('map')} className="ar-btn ar-btn-sm ar-btn-outline-cyan" style={{ marginTop: '12px', width: '100%' }}>
                  Abrir Mapa de Lotificación
                </button>
              </div>
            );
          })}
        </div>

        <div className="ar-card" style={{ padding: '20px' }}>
          <h3 style={{ fontSize: '15px', fontWeight: 800, marginBottom: '12px' }}>Estructura de Etapas y Manzanas (`project_stages` / `stage_blocks`)</h3>
          <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(220px, 1fr))', gap: '12px' }}>
            {stages.map(st => (
              <div key={st.id} style={{ padding: '12px', borderRadius: '10px', backgroundColor: 'var(--bg-surface)', border: '1px solid var(--border-subtle)' }}>
                <div style={{ fontWeight: 800, color: 'var(--accent-cyan)' }}>{st.name}</div>
                <div style={{ fontSize: '12px', color: 'var(--text-muted)', marginTop: '6px' }}>
                  Manzanas: {(st.stage_blocks || []).map(b => b.block_code).join(', ') || 'Por definir'}
                </div>
              </div>
            ))}
          </div>
        </div>

        <ProjectImporterModal
          isOpen={showImporter}
          onClose={() => setShowImporter(false)}
          projectName={currentProject}
          currentProject={currentProject}
          user={user}
          onToast={onToast}
          onImported={(res) => {
            const count = Array.isArray(res) ? res.length : (res?.importedCount ?? 0);
            notify(`✅ Importados ${count} lotes.`);
            loadData();
          }}
        />

        <MapBuilderModal
          isOpen={showMapBuilder}
          onClose={() => setShowMapBuilder(false)}
          lots={lots}
          projectName={currentProject}
          currentProject={currentProject}
          user={user}
          onToast={onToast}
          onSaved={() => { notify('✅ Polígono vinculado al lote.'); loadData(); }}
        />
      </div>
    );
  }

  // -------------------- VISTA: GASTOS Y PROVEEDORES --------------------
  if (viewId === 'expenses') {
    return (
      <div style={{ display: 'flex', flexDirection: 'column', gap: '20px' }}>
        <div className="tabular-nums" style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(200px, 1fr))', gap: '14px' }}>
          <div className="ar-card" style={{ padding: '16px' }}><div style={{ fontSize: '12px', color: 'var(--text-muted)' }}>Ingresos Cobrados</div><div style={{ fontSize: '20px', fontWeight: 800, color: 'var(--accent-green)' }}>${formatMXN(totalIncome)}</div></div>
          <div className="ar-card" style={{ padding: '16px' }}><div style={{ fontSize: '12px', color: 'var(--text-muted)' }}>Presupuestado Obra</div><div style={{ fontSize: '20px', fontWeight: 800, color: 'var(--accent-cyan)' }}>${formatMXN(totalBudgeted)}</div></div>
          <div className="ar-card" style={{ padding: '16px' }}><div style={{ fontSize: '12px', color: 'var(--text-muted)' }}>Egresos Reales</div><div style={{ fontSize: '20px', fontWeight: 800, color: 'var(--accent-amber)' }}>${formatMXN(totalActualExp)}</div></div>
          <div className="ar-card" style={{ padding: '16px' }}><div style={{ fontSize: '12px', color: 'var(--text-muted)' }}>Utilidad Real Proyecto</div><div style={{ fontSize: '20px', fontWeight: 800, color: realProfit >= 0 ? 'var(--accent-green)' : 'var(--accent-rose)' }}>${formatMXN(realProfit)}</div></div>
        </div>

        {canCreateExp && (
          <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(300px, 1fr))', gap: '16px' }}>
            <form
              onSubmit={async (e) => {
                e.preventDefault();
                if (!expenseForm.concept || savingExpense) return;
                setSavingExpense(true);
                try {
                  await ErpService.saveExpense(expenseForm, user);
                  setExpenseForm(prev => ({ ...prev, concept: '', budgeted_amount: 0, actual_amount: 0 }));
                  notify('✅ Egreso registrado en costos reales.');
                  loadData();
                } finally {
                  setSavingExpense(false);
                }
              }}
              className="ar-card"
              style={{ padding: '18px', display: 'flex', flexDirection: 'column', gap: '10px' }}
            >
              <h3 style={{ fontSize: '15px', fontWeight: 800 }}>Registrar Egreso / Costo Real (`expenses`)</h3>
              <select className="ar-input" value={expenseForm.vendor_name} onChange={e => setExpenseForm({ ...expenseForm, vendor_name: e.target.value })}>
                {vendors.map(v => <option key={v.id} value={v.name}>{v.name} ({v.category})</option>)}
              </select>
              <input className="ar-input" placeholder="Concepto (ej. Excavación red hidráulica)" required value={expenseForm.concept} onChange={e => setExpenseForm({ ...expenseForm, concept: e.target.value })} />
              <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: '8px' }}>
                <input className="ar-input tabular-nums" type="number" placeholder="Presupuestado $" value={expenseForm.budgeted_amount} onChange={e => setExpenseForm({ ...expenseForm, budgeted_amount: Number(e.target.value) })} />
                <input className="ar-input tabular-nums" type="number" placeholder="Costo Real $" required value={expenseForm.actual_amount} onChange={e => setExpenseForm({ ...expenseForm, actual_amount: Number(e.target.value) })} />
              </div>
              <button type="submit" disabled={savingExpense} className="ar-btn ar-btn-amber" style={{ width: '100%' }}>
                {savingExpense && <ActionSpinner />}
                {savingExpense ? 'Guardando...' : 'Guardar Gasto'}
              </button>
            </form>

            <form
              onSubmit={async (e) => {
                e.preventDefault();
                if (!vendorForm.name || savingVendor) return;
                setSavingVendor(true);
                try {
                  await ErpService.saveVendor(vendorForm, user);
                  setVendorForm({ name: '', rfc: '', category: 'Pavimentación y Calles', phone: '', contact: '' });
                  notify('✅ Proveedor dado de alta.');
                  loadData();
                } finally {
                  setSavingVendor(false);
                }
              }}
              className="ar-card"
              style={{ padding: '18px', display: 'flex', flexDirection: 'column', gap: '10px' }}
            >
              <h3 style={{ fontSize: '15px', fontWeight: 800 }}>Alta de Proveedor (`vendors`)</h3>
              <input className="ar-input" placeholder="Razón Social" required value={vendorForm.name} onChange={e => setVendorForm({ ...vendorForm, name: e.target.value })} />
              <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: '8px' }}>
                <input className="ar-input" placeholder="RFC" value={vendorForm.rfc} onChange={e => setVendorForm({ ...vendorForm, rfc: e.target.value })} />
                <input className="ar-input" placeholder="Teléfono" value={vendorForm.phone} onChange={e => setVendorForm({ ...vendorForm, phone: e.target.value })} />
              </div>
              <input className="ar-input" placeholder="Especialidad (ej. Red Eléctrica)" value={vendorForm.category} onChange={e => setVendorForm({ ...vendorForm, category: e.target.value })} />
              <button type="submit" disabled={savingVendor} className="ar-btn ar-btn-primary" style={{ width: '100%' }}>
                {savingVendor && <ActionSpinner />}
                {savingVendor ? 'Agregando...' : 'Agregar Proveedor'}
              </button>
            </form>
          </div>
        )}

        <div className="ar-card ar-table-scroll" style={{ padding: '20px' }}>
          <h3 style={{ fontSize: '15px', fontWeight: 800, marginBottom: '10px' }}>Comparativo Presupuestado vs. Costo Real por Etapa</h3>
          <table className="tabular-nums" style={{ width: '100%', borderCollapse: 'collapse', fontSize: '12px' }}>
            <thead>
              <tr style={{ textAlign: 'left', color: 'var(--text-muted)', borderBottom: '1px solid var(--border-subtle)' }}>
                <th style={{ padding: '8px' }}>Fecha</th>
                <th style={{ padding: '8px' }}>Proveedor</th>
                <th style={{ padding: '8px' }}>Concepto</th>
                <th style={{ padding: '8px' }}>Presupuesto</th>
                <th style={{ padding: '8px' }}>Real</th>
                <th style={{ padding: '8px' }}>Variación</th>
              </tr>
            </thead>
            <tbody>
              {expenses.map(ex => {
                const diff = round2((ex.budgeted_amount || 0) - (ex.actual_amount || 0));
                return (
                  <tr key={ex.id} style={{ borderBottom: '1px solid var(--border-subtle)' }}>
                    <td style={{ padding: '8px' }}>{ex.expense_date}</td>
                    <td style={{ padding: '8px' }}>{ex.vendor_name}</td>
                    <td style={{ padding: '8px' }}>{ex.concept} ({ex.stage})</td>
                    <td style={{ padding: '8px' }}>${formatMXN(ex.budgeted_amount)}</td>
                    <td style={{ padding: '8px', fontWeight: 700 }}>${formatMXN(ex.actual_amount)}</td>
                    <td style={{ padding: '8px', fontWeight: 700, color: diff >= 0 ? 'var(--accent-green)' : 'var(--accent-rose)' }}>
                      {diff >= 0 ? `+Ahorro $${formatMXN(diff)}` : `Excedido $${formatMXN(Math.abs(diff))}`}
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      </div>
    );
  }

  // -------------------- VISTA: URBANIZACIÓN Y OBRA --------------------
  const avgPct = urbanization.length ? Math.round(urbanization.reduce((s, u) => s + (Number(u.progress_pct) || 0), 0) / urbanization.length) : 0;

  return (
    <div style={{ display: 'flex', flexDirection: 'column', gap: '20px' }}>
      <div className="ar-card tabular-nums" style={{ padding: '20px', display: 'flex', justifyContent: 'space-between', alignItems: 'center', flexWrap: 'wrap', gap: '14px' }}>
        <div>
          <h1 style={{ fontSize: '20px', fontWeight: 800, display: 'flex', alignItems: 'center', gap: '8px' }}>
            <HardHatIcon size={22} color="var(--accent-orange)" /> Control de Urbanización y Utilidad Real
          </h1>
          <p style={{ fontSize: '13px', color: 'var(--text-muted)' }}>Avance físico de calles, agua, luz, drenaje y áreas verdes (`urbanization_works`).</p>
        </div>
        <div style={{ textAlign: 'right' }}>
          <div style={{ fontSize: '11px', color: 'var(--text-muted)' }}>Utilidad Real (Ingresos − Egresos)</div>
          <div style={{ fontSize: '22px', fontWeight: 800, color: realProfit >= 0 ? 'var(--accent-green)' : 'var(--accent-rose)' }}>${formatMXN(realProfit)} MXN</div>
          <div style={{ fontSize: '12px', color: 'var(--accent-cyan)', fontWeight: 700 }}>Avance Global Obra: {avgPct}%</div>
        </div>
      </div>

      <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(280px, 1fr))', gap: '16px' }}>
        {urbanization.map(u => (
          <div key={u.id} className="ar-card tabular-nums" style={{ padding: '18px' }}>
            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '6px' }}>
              <span style={{ fontWeight: 800, fontSize: '15px' }}>{u.work_area}</span>
              <span style={{ fontWeight: 800, color: 'var(--accent-cyan)', fontSize: '15px' }}>{u.progress_pct}%</span>
            </div>
            <div style={{ fontSize: '11px', color: 'var(--text-muted)', marginBottom: '10px' }}>{u.stage} • Sup: {u.supervisor}</div>
            <div style={{ height: '10px', borderRadius: '999px', backgroundColor: 'var(--bg-surface)', overflow: 'hidden', marginBottom: '10px' }}>
              <div style={{ width: `${u.progress_pct}%`, height: '100%', backgroundColor: u.progress_pct >= 85 ? 'var(--accent-green)' : 'var(--accent-orange)', transition: 'width 0.3s' }} />
            </div>
            <div style={{ display: 'flex', justifyContent: 'space-between', fontSize: '12px', color: 'var(--text-muted)', marginBottom: '10px' }}>
              <span>Presupuesto: ${formatMXN(u.budgeted_cost)}</span>
              <span>Ejercido: ${formatMXN(u.spent_cost)}</span>
            </div>
            {canEditUrb && (
              <div style={{ display: 'flex', alignItems: 'center', gap: '8px' }}>
                <input
                  type="range"
                  min="0"
                  max="100"
                  value={u.progress_pct}
                  onChange={async (e) => {
                    const updated = await ErpService.saveUrbanizationWork({ ...u, progress_pct: Number(e.target.value) }, user);
                    setUrbanization(updated);
                  }}
                  style={{ flex: 1 }}
                />
              </div>
            )}
          </div>
        ))}
      </div>

      <ProjectConfigModal
        isOpen={showProjectModal}
        onClose={() => setShowProjectModal(false)}
        project={editingProject}
        user={user}
        onToast={onToast}
        onSaved={() => loadData()}
      />
    </div>
  );
}
