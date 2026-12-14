import React, { useState, useEffect } from 'react';
import { ErpService } from '../lib/erpService';
import { DataService } from '../lib/supabaseClient';
import { canPerformAction, isAdminOrSuper, MODULES } from '../lib/permissions';
import { formatMXN, round2 } from '../lib/financialEngine';
import { ProjectImporterModal } from '../components/ProjectImporterModal';
import { MapBuilderModal } from '../components/MapBuilderModal';
import { ProjectConfigModal } from '../components/ProjectConfigModal';
import { SkeletonTable, ActionSpinner } from '../components/UIPrimitives';
import { BuildingIcon, HardHatIcon } from '../components/Icons';

export default function ProjectsUrbanizationModule({
  viewId,
  user,
  lots = [],
  projects = [],
  currentProject,
  onNavigate,
  onProjectChange,
  onProjectsUpdated,
  onToast
}) {
  const [loading, setLoading] = useState(true);
  const [savingExpense, setSavingExpense] = useState(false);
  const [savingVendor, setSavingVendor] = useState(false);
  const [stages, setStages] = useState([]);
  const [vendors, setVendors] = useState([]);
  const [expenses, setExpenses] = useState([]);
  const [urbanization, setUrbanization] = useState([]);
  const [payments, setPayments] = useState([]);
  const [localProjects, setLocalProjects] = useState(projects);

  const [showImporter, setShowImporter] = useState(false);
  const [showMapBuilder, setShowMapBuilder] = useState(false);
  const [showProjectModal, setShowProjectModal] = useState(false);
  const [editingProject, setEditingProject] = useState(null);

  const [vendorForm, setVendorForm] = useState({ name: '', rfc: '', category: '', phone: '', contact: '' });
  const [expenseForm, setExpenseForm] = useState({
    project_name: currentProject || '',
    stage: '',
    vendor_name: '',
    category: 'Obra e Infraestructura',
    concept: '',
    budgeted_amount: 0,
    actual_amount: 0
  });

  useEffect(() => {
    setLocalProjects(projects);
  }, [projects]);

  const notify = (msg, type = 'success') => onToast && onToast(msg, type);

  const loadData = async () => {
    setLoading(true);
    const [projList, st, v, ex, urb, pay] = await Promise.all([
      DataService.getProjects(),
      DataService.getStagesAndBlocks(),
      ErpService.getVendors(),
      ErpService.getExpenses(),
      ErpService.getUrbanizationWorks(),
      ErpService.getPayments()
    ]);
    setLocalProjects(projList);
    if (onProjectsUpdated) onProjectsUpdated(projList);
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
  const canManageProjects = isAdminOrSuper(user);

  const totalIncome = round2(payments.reduce((s, p) => s + (Number(p.amount) || 0), 0));
  const totalBudgeted = round2(expenses.reduce((s, e) => s + (Number(e.budgeted_amount) || 0), 0));
  const totalActualExp = round2(expenses.reduce((s, e) => s + (Number(e.actual_amount) || 0), 0));
  const realProfit = round2(totalIncome - totalActualExp);

  // -------------------- VISTA: DESARROLLOS Y PROYECTOS --------------------
  if (viewId === 'projects') {
    return (
      <div style={{ maxWidth: '1500px', margin: '0 auto', padding: '24px 20px', display: 'flex', flexDirection: 'column', gap: '20px' }}>
        <div className="ar-card" style={{ padding: '20px', display: 'flex', justifyContent: 'space-between', alignItems: 'center', flexWrap: 'wrap', gap: '12px' }}>
          <div>
            <h1 style={{ fontSize: '20px', fontWeight: 800, display: 'flex', alignItems: 'center', gap: '8px', margin: 0 }}>
              <BuildingIcon size={22} color="var(--accent-cyan)" /> Desarrollos, Etapas y Manzanas
            </h1>
            <p style={{ fontSize: '13px', color: 'var(--text-muted)', margin: '4px 0 0 0' }}>
              Operación multi-proyecto simultánea, plantillas de contrato y asignación de equipo.
            </p>
          </div>
          {canManageProjects && (
            <div className="ar-toolbar">
              <button type="button" onClick={() => { setEditingProject(null); setShowProjectModal(true); }} className="ar-btn ar-btn-primary">
                + Registrar Proyecto
              </button>
              <button type="button" onClick={() => setShowImporter(true)} className="ar-btn ar-btn-outline-cyan">
                Importar Excel / CSV
              </button>
              <button type="button" onClick={() => setShowMapBuilder(true)} className="ar-btn ar-btn-outline-purple">
                Plano Maestro y Polígonos
              </button>
            </div>
          )}
        </div>

        {localProjects.length === 0 ? (
          <div className="ar-card" style={{ padding: '48px 24px', textAlign: 'center', display: 'flex', flexDirection: 'column', alignItems: 'center', gap: '12px' }}>
            <BuildingIcon size={42} color="var(--accent-cyan)" />
            <h3 style={{ margin: 0, fontSize: '18px', fontWeight: 800 }}>Sin desarrollos registrados</h3>
            <p style={{ margin: 0, fontSize: '13px', color: 'var(--text-muted)', maxWidth: '480px' }}>
              Crea tu primer desarrollo inmobiliario o importa tu inventario desde Excel/CSV para habilitar el mapa interactivo, cotizador, caja y contratos.
            </p>
            {canManageProjects && (
              <div className="ar-toolbar" style={{ marginTop: '8px' }}>
                <button type="button" onClick={() => { setEditingProject(null); setShowProjectModal(true); }} className="ar-btn ar-btn-primary">
                  + Crear primer proyecto
                </button>
                <button type="button" onClick={() => setShowImporter(true)} className="ar-btn ar-btn-outline-cyan">
                  Importar Excel / CSV
                </button>
              </div>
            )}
          </div>
        ) : (
          <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(290px, 1fr))', gap: '16px' }}>
            {localProjects.map(p => {
              const pLots = lots.filter(l => l.project_code === p.code || l.project_name === p.name);
              const disp = pLots.filter(l => (l.status || '').toLowerCase() === 'disponible').length;
              const sold = pLots.filter(l => (l.status || '').toLowerCase() === 'vendido').length;
              const val = round2(pLots.reduce((s, l) => s + (Number(l.total_price) || 0), 0));
              const isSelected = currentProject === p.name;
              return (
                <div key={p.id || p.code} className="ar-card tabular-nums" style={{ padding: '20px', borderColor: isSelected ? 'var(--accent-cyan)' : 'var(--border-subtle)' }}>
                  <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '8px' }}>
                    <span style={{ fontSize: '11px', fontWeight: 800, color: 'var(--accent-cyan)', backgroundColor: 'rgba(0,245,255,0.1)', padding: '3px 8px', borderRadius: '8px' }}>
                      {p.code}
                    </span>
                    <span style={{ fontSize: '11px', fontWeight: 700, color: p.status === 'ARCHIVADO' ? 'var(--text-muted)' : 'var(--accent-green)' }}>
                      {p.status || 'ACTIVO'}
                    </span>
                  </div>
                  <h3 style={{ fontSize: '16px', fontWeight: 800, marginBottom: '4px' }}>{p.name}</h3>
                  <p style={{ fontSize: '12px', color: 'var(--text-muted)', marginBottom: '12px', display: 'flex', flexWrap: 'wrap', gap: '8px', alignItems: 'center' }}>
                    <span>{p.location_text || 'Ubicación pendiente'}</span>
                    {p.gps_lat && p.gps_lng && (
                      <a
                        href={`https://www.google.com/maps?q=${p.gps_lat},${p.gps_lng}`}
                        target="_blank"
                        rel="noopener noreferrer"
                        style={{ color: 'var(--accent-cyan)', fontWeight: 700, textDecoration: 'none' }}
                      >
                        📍 Google Maps ({p.gps_lat}, {p.gps_lng})
                      </a>
                    )}
                  </p>
                  <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: '8px', fontSize: '12px', backgroundColor: 'var(--bg-surface)', padding: '10px', borderRadius: '12px' }}>
                    <div>Lotes: <strong>{pLots.length}</strong></div>
                    <div>Disponibles: <strong style={{ color: 'var(--accent-green)' }}>{disp}</strong></div>
                    <div>Vendidos: <strong style={{ color: 'var(--accent-rose)' }}>{sold}</strong></div>
                    <div>Valor: <strong>${formatMXN(val)}</strong></div>
                  </div>
                  <div className="ar-toolbar" style={{ marginTop: '12px' }}>
                    <button
                      type="button"
                      onClick={() => {
                        if (onProjectChange) onProjectChange(p.name);
                        onNavigate('map');
                      }}
                      className="ar-btn ar-btn-sm ar-btn-outline-cyan"
                      style={{ flex: 1 }}
                    >
                      Abrir Mapa
                    </button>
                    {canManageProjects && (
                      <>
                        <button
                          type="button"
                          onClick={() => { setEditingProject(p); setShowProjectModal(true); }}
                          className="ar-btn ar-btn-sm ar-btn-secondary"
                        >
                          Editar
                        </button>
                        {p.status !== 'ARCHIVADO' && (
                          <button
                            type="button"
                            onClick={async () => {
                              const next = await DataService.archiveProject(p.id);
                              setLocalProjects(next);
                              if (onProjectsUpdated) onProjectsUpdated(next);
                              notify(`Proyecto "${p.name}" archivado.`, 'info');
                            }}
                            className="ar-btn ar-btn-sm ar-btn-danger"
                          >
                            Archivar
                          </button>
                        )}
                      </>
                    )}
                  </div>
                </div>
              );
            })}
          </div>
        )}

        <div className="ar-card" style={{ padding: '20px' }}>
          <h3 style={{ fontSize: '15px', fontWeight: 800, marginBottom: '12px' }}>Estructura de Etapas y Manzanas</h3>
          {stages.length === 0 ? (
            <p style={{ margin: 0, fontSize: '12.5px', color: 'var(--text-muted)' }}>
              Sin etapas o manzanas registradas aún. Al importar lotes o crear un proyecto aparecerán aquí.
            </p>
          ) : (
            <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(220px, 1fr))', gap: '12px' }}>
              {stages.map(st => (
                <div key={st.id} style={{ padding: '12px', borderRadius: '12px', backgroundColor: 'var(--bg-surface)', border: '1px solid var(--border-subtle)' }}>
                  <div style={{ fontWeight: 800, color: 'var(--accent-cyan)' }}>{st.name}</div>
                  <div style={{ fontSize: '12px', color: 'var(--text-muted)', marginTop: '6px' }}>
                    Manzanas: {(st.stage_blocks || []).map(b => b.block_code).join(', ') || 'Por definir'}
                  </div>
                </div>
              ))}
            </div>
          )}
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

        <ProjectConfigModal
          isOpen={showProjectModal}
          onClose={() => setShowProjectModal(false)}
          project={editingProject}
          user={user}
          onToast={onToast}
          onSaved={(updatedList, savedProj) => {
            if (Array.isArray(updatedList)) {
              setLocalProjects(updatedList);
              if (onProjectsUpdated) onProjectsUpdated(updatedList);
            }
            if (savedProj?.name && onProjectChange) onProjectChange(savedProj.name);
            loadData();
          }}
        />
      </div>
    );
  }

  // -------------------- VISTA: GASTOS Y PROVEEDORES --------------------
  if (viewId === 'expenses') {
    return (
      <div style={{ maxWidth: '1500px', margin: '0 auto', padding: '24px 20px', display: 'flex', flexDirection: 'column', gap: '20px' }}>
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
                  await ErpService.saveExpense({ ...expenseForm, project_name: currentProject || 'Sin proyecto' }, user);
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
              <h3 style={{ fontSize: '15px', fontWeight: 800, margin: 0 }}>Registrar Egreso / Costo Real</h3>
              <select className="ar-input" value={expenseForm.vendor_name} onChange={e => setExpenseForm({ ...expenseForm, vendor_name: e.target.value })}>
                <option value="">Selecciona o registra un proveedor</option>
                {vendors.map(v => <option key={v.id} value={v.name}>{v.name} ({v.category || 'General'})</option>)}
              </select>
              <input className="ar-input" placeholder="Concepto (ej. Excavación red hidráulica)" required value={expenseForm.concept} onChange={e => setExpenseForm({ ...expenseForm, concept: e.target.value })} />
              <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: '8px' }}>
                <input className="ar-input tabular-nums" type="number" min="0" step="0.01" placeholder="Presupuestado $" value={expenseForm.budgeted_amount} onChange={e => setExpenseForm({ ...expenseForm, budgeted_amount: Number(e.target.value) })} />
                <input className="ar-input tabular-nums" type="number" min="0" step="0.01" placeholder="Costo Real $" required value={expenseForm.actual_amount} onChange={e => setExpenseForm({ ...expenseForm, actual_amount: Number(e.target.value) })} />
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
                  setVendorForm({ name: '', rfc: '', category: '', phone: '', contact: '' });
                  notify('✅ Proveedor dado de alta.');
                  loadData();
                } finally {
                  setSavingVendor(false);
                }
              }}
              className="ar-card"
              style={{ padding: '18px', display: 'flex', flexDirection: 'column', gap: '10px' }}
            >
              <h3 style={{ fontSize: '15px', fontWeight: 800, margin: 0 }}>Alta de Proveedor</h3>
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
          <h3 style={{ fontSize: '15px', fontWeight: 800, marginBottom: '10px' }}>Comparativo Presupuestado vs. Costo Real</h3>
          {expenses.length === 0 ? (
            <p style={{ margin: 0, fontSize: '12.5px', color: 'var(--text-muted)' }}>Sin egresos registrados aún.</p>
          ) : (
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
                      <td style={{ padding: '8px' }}>{ex.vendor_name || 'Directo'}</td>
                      <td style={{ padding: '8px' }}>{ex.concept} {ex.stage ? `(${ex.stage})` : ''}</td>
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
          )}
        </div>
      </div>
    );
  }

  // -------------------- VISTA: URBANIZACIÓN Y OBRA --------------------
  const avgPct = urbanization.length ? Math.round(urbanization.reduce((s, u) => s + (Number(u.progress_pct) || 0), 0) / urbanization.length) : 0;

  return (
    <div style={{ maxWidth: '1500px', margin: '0 auto', padding: '24px 20px', display: 'flex', flexDirection: 'column', gap: '20px' }}>
      <div className="ar-card tabular-nums" style={{ padding: '20px', display: 'flex', justifyContent: 'space-between', alignItems: 'center', flexWrap: 'wrap', gap: '14px' }}>
        <div>
          <h1 style={{ fontSize: '20px', fontWeight: 800, display: 'flex', alignItems: 'center', gap: '8px', margin: 0 }}>
            <HardHatIcon size={22} color="var(--accent-orange)" /> Control de Urbanización y Utilidad Real
          </h1>
          <p style={{ fontSize: '13px', color: 'var(--text-muted)', margin: '4px 0 0 0' }}>
            Avance físico de calles, agua, luz, drenaje y áreas verdes.
          </p>
        </div>
        <div style={{ textAlign: 'right' }}>
          <div style={{ fontSize: '11px', color: 'var(--text-muted)' }}>Utilidad Real (Ingresos − Egresos)</div>
          <div style={{ fontSize: '22px', fontWeight: 800, color: realProfit >= 0 ? 'var(--accent-green)' : 'var(--accent-rose)' }}>${formatMXN(realProfit)} MXN</div>
          <div style={{ fontSize: '12px', color: 'var(--accent-cyan)', fontWeight: 700 }}>Avance Global Obra: {avgPct}%</div>
        </div>
      </div>

      {urbanization.length === 0 ? (
        <div className="ar-card" style={{ padding: '36px', textAlign: 'center', color: 'var(--text-muted)' }}>
          No hay partidas de urbanización registradas aún para este proyecto.
        </div>
      ) : (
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
      )}
    </div>
  );
}
