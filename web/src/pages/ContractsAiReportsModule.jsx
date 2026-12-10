import React, { useState, useEffect } from 'react';
import * as XLSX from 'xlsx';
import { ErpService } from '../lib/erpService';
import { canPerformAction, MODULES } from '../lib/permissions';
import { formatMXN } from '../lib/financialEngine';
import { buildContractPdf, buildExecutiveReportPdf } from '../lib/pdfGenerator';
import { ActionSpinner, SkeletonTable, ResponsiveActionGroup } from '../components/UIPrimitives';
import { DocumentOutputCenterModal } from '../components/DocumentOutputCenterModal';
import { DocumentPreviewModal } from '../components/DocumentPreviewModal';
import { FileTextIcon, SparklesIcon, DownloadIcon, BarChartIcon, EyeIcon, PrinterIcon, PenToolIcon } from '../components/Icons';

const STATE_KEY = 'ar_contracts_state';

function loadSavedState() {
  try {
    const raw = sessionStorage.getItem(STATE_KEY);
    return raw ? JSON.parse(raw) : {};
  } catch {
    return {};
  }
}

export default function ContractsAiReportsModule({ viewId, user, lots = [], clients = [], companySettings, onToast }) {
  const initialSaved = loadSavedState();
  const [loading, setLoading] = useState(true);
  const [templates, setTemplates] = useState([]);
  const [deedingList, setDeedingList] = useState([]);
  const [sales, setSales] = useState([]);
  const [docs, setDocs] = useState([]);
  const [analytics, setAnalytics] = useState(null);
  const [execReport, setExecReport] = useState(null);

  // Editor de plantillas y generador de contrato
  const [selectedTemplateId, setSelectedTemplateId] = useState(initialSaved.selectedTemplateId || 'TPL-PROMESA');
  const [selectedSaleId, setSelectedSaleId] = useState(initialSaved.selectedSaleId || '');
  const [editingBody, setEditingBody] = useState('');
  const [docEntityType, setDocEntityType] = useState(initialSaved.docEntityType || 'lote');
  const [docEntityId, setDocEntityId] = useState('');
  const [docTitle, setDocTitle] = useState('');
  const [savingTemplate, setSavingTemplate] = useState(false);
  const [exportingExcel, setExportingExcel] = useState(false);
  const [uploadingDoc, setUploadingDoc] = useState(false);
  const [showExecReportModal, setShowExecReportModal] = useState(false);
  const [showContractModal, setShowContractModal] = useState(false);
  const [previewDoc, setPreviewDoc] = useState(null);

  // Asistente IA empresarial
  const [aiInput, setAiInput] = useState('');
  const [aiMessages, setAiMessages] = useState([
    {
      role: 'assistant',
      text: 'Asistente IA AR CONTROL LOTES listo. Consulto datos reales de inventario, cobranza, cartera vencida, CRM y utilidad de Supabase (sujeto a tus permisos RBAC).'
    }
  ]);
  const [pendingConfirmationQuestion, setPendingConfirmationQuestion] = useState(null);
  const [aiLoading, setAiLoading] = useState(false);

  const notify = (msg, type = 'success') => onToast && onToast(msg, type);

  useEffect(() => {
    try {
      sessionStorage.setItem(STATE_KEY, JSON.stringify({
        selectedTemplateId,
        selectedSaleId,
        docEntityType
      }));
    } catch { /* ignore */ }
  }, [selectedTemplateId, selectedSaleId, docEntityType]);

  const loadData = async () => {
    setLoading(true);
    const [tpls, deeds, sls, docList, rep] = await Promise.all([
      ErpService.getContractTemplates(),
      ErpService.getDeedingDeliveries(),
      ErpService.getSales(),
      ErpService.getRecordDocuments(),
      ErpService.computeConsolidatedExecutiveReport()
    ]);
    setTemplates(tpls);
    setDeedingList(deeds);
    setSales(sls);
    setDocs(docList);
    setExecReport(rep);
    setAnalytics(rep?.analytics || null);
    const chosenTpl = tpls.find(t => t.id === selectedTemplateId) || tpls[0];
    if (chosenTpl) {
      setSelectedTemplateId(chosenTpl.id);
      setEditingBody(chosenTpl.body);
    }
    if (sls[0] && !selectedSaleId) setSelectedSaleId(sls[0].id);
    if (lots[0] && !docEntityId) setDocEntityId(lots[0].id);
    setLoading(false);
  };

  useEffect(() => {
    loadData();
  }, [viewId]);

  if (loading) return <SkeletonTable rows={5} />;

  const canExport = canPerformAction(user, MODULES.REPORTS, 'export');
  const isAdmin = ['SUPERADMIN', 'ADMINISTRADOR'].includes((user?.role || '').toUpperCase());

  // -------------------- VISTA: ASISTENTE IA EMPRESARIAL --------------------
  if (viewId === 'ai') {
    const sendAiQuery = async (question, confirmed = false) => {
      if (!question.trim() || aiLoading) return;
      setAiLoading(true);
      if (!confirmed) {
        setAiMessages(prev => [...prev, { role: 'user', text: question }]);
        setAiInput('');
      }
      try {
        const res = await ErpService.queryEnterpriseAi({ question, user, confirmedAction: confirmed });
        setAiMessages(prev => [...prev, { role: 'assistant', text: res.reply }]);
        setPendingConfirmationQuestion(res.requiresConfirmation ? res.pendingQuestion : null);
      } finally {
        setAiLoading(false);
      }
    };

    return (
      <div style={{ display: 'flex', flexDirection: 'column', gap: '16px', minWidth: 0 }}>
        <div className="ar-card" style={{ padding: '20px' }}>
          <h1 style={{ fontSize: '20px', fontWeight: 800, display: 'flex', alignItems: 'center', gap: '8px', marginBottom: '4px' }}>
            <SparklesIcon size={22} color="var(--accent-purple)" /> Asistente IA Empresarial (Datos Reales + RBAC)
          </h1>
          <p style={{ fontSize: '13px', color: 'var(--text-muted)', marginBottom: '12px' }}>
            Consulta en tiempo real sobre Supabase y caché transaccional. Nunca inventa cifras y exige confirmación humana ante mutaciones.
          </p>
          <div className="ar-toolbar">
            {[
              '¿Cuántos lotes disponibles tenemos?',
              '¿Cuánto se cobró este mes y utilidad real?',
              'Muéstrame la cartera vencida actual',
              '¿Qué prospectos están sin seguimiento?',
              'Comparativa de desarrollos'
            ].map(prompt => (
              <button
                key={prompt}
                type="button"
                disabled={aiLoading}
                onClick={() => sendAiQuery(prompt)}
                className="ar-btn ar-btn-sm ar-btn-outline-cyan"
                style={{ borderRadius: '999px' }}
              >
                {prompt}
              </button>
            ))}
          </div>
        </div>

        <div className="ar-card" style={{ padding: '18px', minHeight: '300px', maxHeight: '440px', overflowY: 'auto', display: 'flex', flexDirection: 'column', gap: '12px' }}>
          {aiMessages.map((m, idx) => (
            <div key={idx} style={{
              alignSelf: m.role === 'user' ? 'flex-end' : 'flex-start',
              maxWidth: '82%',
              backgroundColor: m.role === 'user' ? 'rgba(0, 245, 255, 0.14)' : 'var(--bg-surface)',
              border: `1px solid ${m.role === 'user' ? 'var(--accent-cyan)' : 'var(--border-subtle)'}`,
              borderRadius: '14px',
              padding: '12px 16px',
              fontSize: '13px',
              whiteSpace: 'pre-wrap',
              lineHeight: 1.55
            }}>
              {m.text}
            </div>
          ))}
        </div>

        {pendingConfirmationQuestion && (
          <div className="ar-card" style={{ padding: '14px', borderColor: 'var(--accent-amber)', display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: '12px', flexWrap: 'wrap' }}>
            <span style={{ fontSize: '13px', fontWeight: 700, color: 'var(--accent-amber)' }}>
              Confirmación humana requerida para: "{pendingConfirmationQuestion}"
            </span>
            <div className="ar-toolbar">
              <button type="button" disabled={aiLoading} onClick={() => setPendingConfirmationQuestion(null)} className="ar-btn ar-btn-sm ar-btn-secondary">
                Cancelar
              </button>
              <button type="button" disabled={aiLoading} onClick={() => sendAiQuery(pendingConfirmationQuestion, true)} className="ar-btn ar-btn-sm ar-btn-amber">
                {aiLoading && <ActionSpinner size={12} />}
                {aiLoading ? 'Procesando...' : 'Confirmar Ejecución'}
              </button>
            </div>
          </div>
        )}

        <form onSubmit={(e) => { e.preventDefault(); sendAiQuery(aiInput); }} style={{ display: 'flex', gap: '10px', flexWrap: 'wrap' }}>
          <input
            type="text"
            className="ar-input"
            placeholder="Pregunta sobre lotes disponibles, ingresos del mes, cartera vencida..."
            value={aiInput}
            onChange={e => setAiInput(e.target.value)}
            style={{ flex: '1 1 240px' }}
          />
          <button type="submit" disabled={aiLoading} className="ar-btn ar-btn-purple">
            {aiLoading && <ActionSpinner />}
            {aiLoading ? 'Consultando...' : 'Consultar IA'}
          </button>
        </form>
      </div>
    );
  }

  // -------------------- VISTA: REPORTES PDF / EXCEL --------------------
  if (viewId === 'reports' && analytics && execReport) {
    const sum = execReport.summary || {};
    const handleExportExcel = async () => {
      if (exportingExcel) return;
      setExportingExcel(true);
      try {
        const wb = XLSX.utils.book_new();
        XLSX.utils.book_append_sheet(wb, XLSX.utils.json_to_sheet([
          { Concepto: 'Ingresos Totales Cobrados', Valor_MXN: sum.totalCollected, Detalle: `Mes actual: $${formatMXN(sum.collectedMonth)}` },
          { Concepto: 'Cartera Vencida (Capital)', Valor_MXN: sum.overdueCapital, Detalle: `${sum.overdueCount} cuotas vencidas` },
          { Concepto: 'Moratorios Devengados', Valor_MXN: sum.overdueMoratory, Detalle: `Exigible total: $${formatMXN(sum.overdueTotalWithMoratory)}` },
          { Concepto: 'Lotes Disponibles (m²)', Valor_MXN: sum.availableAreaM2, Detalle: `${sum.availableLotsCount} lotes` },
          { Concepto: 'Valor Comercial Disponible', Valor_MXN: sum.availableCommercialValue, Detalle: 'Inventario vendible actual' },
          { Concepto: 'Egresos Totales de Obra', Valor_MXN: sum.totalExpenses, Detalle: 'Costos acumulados' },
          { Concepto: 'Utilidad Neta Real', Valor_MXN: sum.realProfit, Detalle: 'Ingresos - Egresos' }
        ]), 'Resumen_Ejecutivo');
        XLSX.utils.book_append_sheet(wb, XLSX.utils.json_to_sheet(execReport.collectedIncomeRows.length ? execReport.collectedIncomeRows : [{ Mensaje: 'Sin cobros registrados' }]), 'Ingresos_Cobrados');
        XLSX.utils.book_append_sheet(wb, XLSX.utils.json_to_sheet(execReport.overduePortfolioRows.length ? execReport.overduePortfolioRows : [{ Mensaje: 'Sin cartera vencida' }]), 'Cartera_Vencida');
        XLSX.utils.book_append_sheet(wb, XLSX.utils.json_to_sheet(execReport.availableLotsRows.length ? execReport.availableLotsRows : [{ Mensaje: 'Sin lotes disponibles' }]), 'Lotes_Disponibles');
        XLSX.writeFile(wb, `Reporte_Ejecutivo_Consolidado_AR_Control_${new Date().toISOString().slice(0, 10)}.xlsx`);
        await ErpService.logAuditAction({
          user,
          action: 'EXPORTAR_REPORTE_EJECUTIVO_EXCEL',
          module: 'Reportes Ejecutivos',
          details: `Exportación multi-hoja Excel: Cobrado $${formatMXN(sum.totalCollected)}, Vencido $${formatMXN(sum.overdueTotalWithMoratory)}, Disponible ${sum.availableLotsCount} lotes.`
        });
        notify('✅ Reporte consolidado multi-hoja .xlsx generado y auditado.');
      } finally {
        setExportingExcel(false);
      }
    };

    const reportActions = canExport ? [
      {
        key: 'excel',
        label: exportingExcel ? 'Exportando...' : 'Excel Consolidado (.xlsx)',
        variant: 'ar-btn-success',
        disabled: exportingExcel,
        icon: exportingExcel ? <ActionSpinner size={14} /> : <DownloadIcon size={15} />,
        onClick: handleExportExcel
      },
      {
        key: 'pdf_center',
        label: 'Vista Previa / PDF / Firmar',
        variant: 'ar-btn-primary',
        icon: <PrinterIcon size={15} />,
        onClick: () => setShowExecReportModal(true)
      }
    ] : [];

    return (
      <div style={{ display: 'flex', flexDirection: 'column', gap: '20px', minWidth: 0 }}>
        <div className="ar-card" style={{ padding: '20px', display: 'flex', justifyContent: 'space-between', alignItems: 'center', flexWrap: 'wrap', gap: '12px' }}>
          <div>
            <h1 style={{ fontSize: '20px', fontWeight: 800, display: 'flex', alignItems: 'center', gap: '8px' }}>
              <BarChartIcon size={22} color="var(--accent-purple)" /> Reporte Financiero Ejecutivo Consolidado
            </h1>
            <p style={{ fontSize: '13px', color: 'var(--text-muted)' }}>Ingresos cobrados, cartera vencida + mora y lotes disponibles (m² y valor comercial) en PDF real y Excel multi-hoja.</p>
          </div>
          {canExport && (
            <div className="no-print">
              <ResponsiveActionGroup actions={reportActions} maxVisibleMobile={2} />
            </div>
          )}
        </div>

        <div className="tabular-nums" style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(210px, 1fr))', gap: '14px' }}>
          <div className="ar-card" style={{ padding: '16px' }}><div style={{ fontSize: '12px', color: 'var(--text-muted)' }}>Ingresos Cobrados (Total / Mes)</div><div style={{ fontSize: '20px', fontWeight: 800, color: 'var(--accent-green)' }}>${formatMXN(sum.totalCollected)}</div><div style={{ fontSize: '11px', color: 'var(--text-muted)' }}>Mes: ${formatMXN(sum.collectedMonth)} MXN</div></div>
          <div className="ar-card" style={{ padding: '16px' }}><div style={{ fontSize: '12px', color: 'var(--text-muted)' }}>Cartera Vencida + Mora</div><div style={{ fontSize: '20px', fontWeight: 800, color: 'var(--accent-rose)' }}>${formatMXN(sum.overdueTotalWithMoratory)}</div><div style={{ fontSize: '11px', color: 'var(--text-muted)' }}>{sum.overdueCount} cuotas vencidas</div></div>
          <div className="ar-card" style={{ padding: '16px' }}><div style={{ fontSize: '12px', color: 'var(--text-muted)' }}>Lotes Disponibles</div><div style={{ fontSize: '20px', fontWeight: 800, color: 'var(--accent-cyan)' }}>{sum.availableLotsCount} lotes · {formatMXN(sum.availableAreaM2)} m²</div><div style={{ fontSize: '11px', color: 'var(--accent-green)' }}>Valor comercial: ${formatMXN(sum.availableCommercialValue)}</div></div>
          <div className="ar-card" style={{ padding: '16px' }}><div style={{ fontSize: '12px', color: 'var(--text-muted)' }}>Utilidad Neta Real</div><div style={{ fontSize: '20px', fontWeight: 800, color: 'var(--accent-purple)' }}>${formatMXN(sum.realProfit)}</div><div style={{ fontSize: '11px', color: 'var(--text-muted)' }}>Egresos: ${formatMXN(sum.totalExpenses)} MXN</div></div>
        </div>

        <div className="ar-card" style={{ padding: '20px' }}>
          <h3 style={{ fontSize: '16px', fontWeight: 800, marginBottom: '10px' }}>Rendimiento por Asesor Comercial</h3>
          <div className="ar-table-scroll">
            <table className="tabular-nums" style={{ width: '100%', borderCollapse: 'collapse', fontSize: '13px', minWidth: '520px' }}>
              <thead>
                <tr style={{ textAlign: 'left', color: 'var(--text-muted)', borderBottom: '1px solid var(--border-subtle)' }}>
                  <th style={{ padding: '8px' }}>Asesor</th>
                  <th style={{ padding: '8px' }}>Ventas Cerradas</th>
                  <th style={{ padding: '8px' }}>Monto Colocado</th>
                  <th style={{ padding: '8px' }}>Comisiones Pendientes</th>
                </tr>
              </thead>
              <tbody>
                {analytics.advisorPerformance.map(a => (
                  <tr key={a.advisor} style={{ borderBottom: '1px solid var(--border-subtle)' }}>
                    <td style={{ padding: '8px', fontWeight: 700 }}>{a.advisor}</td>
                    <td style={{ padding: '8px' }}>{a.salesCount}</td>
                    <td style={{ padding: '8px', color: 'var(--accent-green)', fontWeight: 700 }}>${formatMXN(a.salesAmount)}</td>
                    <td style={{ padding: '8px', color: 'var(--accent-amber)' }}>${formatMXN(a.pendingCommissions)}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>

        <DocumentOutputCenterModal
          isOpen={showExecReportModal}
          onClose={() => setShowExecReportModal(false)}
          title="Reporte Financiero Ejecutivo Consolidado"
          docType="REPORTE_EJECUTIVO"
          folio={`REP-EJEC-${new Date().toISOString().slice(0, 10)}`}
          pdfFileName={`AR_Control_Reporte_Ejecutivo_${new Date().toISOString().slice(0, 10)}.pdf`}
          user={user}
          onToast={notify}
          buildPdfBlob={({ notes, signature }) =>
            buildExecutiveReportPdf({ report: execReport, companySettings, notes, signature })
          }
          renderPreview={() => (
            <div style={{ fontSize: '12px', color: '#0F172A' }}>
              <div style={{ borderBottom: '2px solid #0284C7', paddingBottom: '8px', marginBottom: '12px', display: 'flex', justifyContent: 'space-between', flexWrap: 'wrap', gap: '8px' }}>
                <div>
                  <strong style={{ fontSize: '15px', color: '#0284C7' }}>{companySettings?.name || 'AR CONTROL INTELIGENTE'}</strong>
                  <div style={{ fontSize: '11px', color: '#475569' }}>Reporte Financiero Ejecutivo Consolidado · {execReport.deviceContext?.summary}</div>
                </div>
                <div style={{ textAlign: 'right', fontSize: '11px' }}>
                  <strong>CORTE: {new Date().toLocaleDateString('es-MX')}</strong>
                  <div>RFC: {companySettings?.rfc || 'ACI261019HDR'}</div>
                </div>
              </div>
              <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(160px, 1fr))', gap: '8px', marginBottom: '12px' }}>
                <div style={{ backgroundColor: '#F8FAFC', padding: '8px', borderRadius: '6px', border: '1px solid #E2E8F0' }}>
                  <div style={{ fontSize: '10px', color: '#64748B' }}>INGRESOS COBRADOS</div>
                  <strong style={{ color: '#059669' }}>${formatMXN(sum.totalCollected)} MXN</strong>
                </div>
                <div style={{ backgroundColor: '#F8FAFC', padding: '8px', borderRadius: '6px', border: '1px solid #E2E8F0' }}>
                  <div style={{ fontSize: '10px', color: '#64748B' }}>CARTERA VENCIDA + MORA</div>
                  <strong style={{ color: '#DC2626' }}>${formatMXN(sum.overdueTotalWithMoratory)} MXN</strong>
                </div>
                <div style={{ backgroundColor: '#F8FAFC', padding: '8px', borderRadius: '6px', border: '1px solid #E2E8F0' }}>
                  <div style={{ fontSize: '10px', color: '#64748B' }}>LOTES DISPONIBLES</div>
                  <strong>{sum.availableLotsCount} ({formatMXN(sum.availableAreaM2)} m²)</strong>
                </div>
                <div style={{ backgroundColor: '#F8FAFC', padding: '8px', borderRadius: '6px', border: '1px solid #E2E8F0' }}>
                  <div style={{ fontSize: '10px', color: '#64748B' }}>VALOR DISPONIBLE</div>
                  <strong style={{ color: '#0284C7' }}>${formatMXN(sum.availableCommercialValue)} MXN</strong>
                </div>
              </div>
              <p style={{ fontSize: '11px', color: '#475569' }}>
                El PDF generado incluye el desglose tabular de {execReport.collectedIncomeRows.length} cobros, {execReport.overduePortfolioRows.length} cuotas vencidas y {execReport.availableLotsRows.length} lotes disponibles.
              </p>
            </div>
          )}
        />
      </div>
    );
  }

  // -------------------- VISTA: CONTRATOS, ESCRITURACIÓN, ENTREGAS Y DOCUMENTOS --------------------
  const activeTemplate = templates.find(t => t.id === selectedTemplateId) || templates[0];
  const activeSale = sales.find(s => s.id === selectedSaleId) || sales[0];
  const matchedLot = lots.find(l => l.id === activeSale?.lot_id) || lots[0];

  const renderContractText = (rawText) => {
    const vars = {
      '{{empresa_nombre}}': 'AR CONTROL INTELIGENTE S.A. de C.V.',
      '{{empresa_rfc}}': 'ACI261019HDR',
      '{{cliente_nombre}}': activeSale?.client_name || 'Comprador',
      '{{proyecto_nombre}}': activeSale?.project_name || 'Residencial Campestre Los Encinos',
      '{{lote_clave}}': activeSale?.lot_label || `${matchedLot?.block || 'MZA-A'} Lote ${matchedLot?.lot_number || '01'}`,
      '{{manzana}}': matchedLot?.block || 'MZA-A',
      '{{lote_numero}}': matchedLot?.lot_number || '01',
      '{{etapa}}': matchedLot?.stage || 'Etapa 1',
      '{{superficie_m2}}': String(matchedLot?.area || 200),
      '{{colindancias}}': matchedLot?.boundaries || 'Norte 10m Calle Principal; Sur 10m Colindante',
      '{{precio_total}}': formatMXN(activeSale?.sale_price || matchedLot?.total_price || 250000),
      '{{enganche}}': formatMXN(activeSale?.down_payment || 50000),
      '{{saldo_financiar}}': formatMXN(activeSale?.financed_balance || 200000),
      '{{plazo}}': String(activeSale?.term_months || 36),
      '{{fecha_actual}}': new Date().toLocaleDateString('es-MX'),
      '{{asesor_nombre}}': activeSale?.advisor_name || user?.name || 'ChrisRey91'
    };
    let text = rawText || '';
    Object.entries(vars).forEach(([k, v]) => {
      text = text.split(k).join(v);
    });
    return text;
  };

  const handleUploadDocFile = (e) => {
    const file = e.target.files?.[0];
    if (!file || uploadingDoc) return;
    setUploadingDoc(true);
    const reader = new FileReader();
    reader.onload = async () => {
      try {
        await ErpService.uploadRecordDocument({
          entityType: docEntityType,
          entityId: docEntityId || 'GENERAL',
          title: docTitle || file.name,
          fileName: file.name,
          fileType: file.type.includes('pdf') ? 'PDF' : 'IMAGEN',
          dataUrl: reader.result,
          fileBlob: file,
          user
        });
        setDocTitle('');
        notify(`✅ Documento "${file.name}" vinculado a ${docEntityType} (${docEntityId}).`);
        await loadData();
      } finally {
        setUploadingDoc(false);
      }
    };
    reader.readAsDataURL(file);
  };

  const handleSaveTemplate = async () => {
    if (savingTemplate || !activeTemplate) return;
    setSavingTemplate(true);
    try {
      await ErpService.saveContractTemplate({ ...activeTemplate, body: editingBody }, user);
      notify('✅ Plantilla legal guardada.');
      await loadData();
    } finally {
      setSavingTemplate(false);
    }
  };

  return (
    <div style={{ display: 'flex', flexDirection: 'column', gap: '20px', minWidth: 0 }}>
      {/* Plantillas Legales y Generación PDF */}
      <div className="ar-card" style={{ padding: '20px' }}>
        <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', flexWrap: 'wrap', gap: '12px', marginBottom: '14px' }}>
          <div>
            <h1 style={{ fontSize: '20px', fontWeight: 800, display: 'flex', alignItems: 'center', gap: '8px' }}>
              <FileTextIcon size={22} color="var(--accent-cyan)" /> Contratos Legales, Escrituración y Entregas
            </h1>
            <p style={{ fontSize: '13px', color: 'var(--text-muted)' }}>Plantillas dinámicas (`contract_templates`) vinculadas a ventas y expediente digital (`deeding_deliveries`).</p>
          </div>
          <div className="ar-toolbar no-print">
            <select className="ar-input" value={selectedTemplateId} onChange={e => { setSelectedTemplateId(e.target.value); const t = templates.find(x => x.id === e.target.value); if (t) setEditingBody(t.body); }}>
              {templates.map(t => <option key={t.id} value={t.id}>{t.title}</option>)}
            </select>
            <select className="ar-input" value={selectedSaleId} onChange={e => setSelectedSaleId(e.target.value)}>
              {sales.map(s => <option key={s.id} value={s.id}>{s.folio} — {s.client_name}</option>)}
            </select>
            <button type="button" onClick={() => setShowContractModal(true)} className="ar-btn ar-btn-primary">
              <PenToolIcon size={15} /> Vista Previa / Firmar / PDF
            </button>
          </div>
        </div>

        <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(280px, 1fr))', gap: '16px' }}>
          {isAdmin && activeTemplate && (
            <div className="no-print" style={{ display: 'flex', flexDirection: 'column', gap: '8px' }}>
              <label style={{ fontSize: '12px', fontWeight: 700, color: 'var(--accent-purple)' }}>Editor de Cláusulas y Variables (Administrador)</label>
              <textarea
                rows={12}
                className="ar-input"
                value={editingBody}
                onChange={e => setEditingBody(e.target.value)}
                style={{ width: '100%', padding: '12px', fontSize: '12px', fontFamily: 'var(--font-mono)' }}
              />
              <button
                type="button"
                disabled={savingTemplate}
                onClick={handleSaveTemplate}
                className="ar-btn ar-btn-purple"
                style={{ alignSelf: 'flex-start' }}
              >
                {savingTemplate && <ActionSpinner />}
                {savingTemplate ? 'Guardando...' : 'Guardar Plantilla en Supabase'}
              </button>
            </div>
          )}

          <div style={{ backgroundColor: '#FFFFFF', color: '#0F172A', padding: '22px', borderRadius: '12px', border: '1px solid #CBD5E1', whiteSpace: 'pre-wrap', fontSize: '12px', lineHeight: 1.65 }}>
            {renderContractText(editingBody)}
          </div>
        </div>
      </div>

      {/* Control de Escrituración y Entrega Física */}
      <div className="ar-card" style={{ padding: '20px' }}>
        <h3 style={{ fontSize: '16px', fontWeight: 800, marginBottom: '12px' }}>Seguimiento de Escrituración y Entrega Física (`deeding_deliveries`)</h3>
        <div className="ar-table-scroll">
          <table style={{ width: '100%', borderCollapse: 'collapse', fontSize: '12px', minWidth: '680px' }}>
            <thead>
              <tr style={{ textAlign: 'left', color: 'var(--text-muted)', borderBottom: '1px solid var(--border-subtle)' }}>
                <th style={{ padding: '8px' }}>Venta / Lote</th>
                <th style={{ padding: '8px' }}>Cliente</th>
                <th style={{ padding: '8px' }}>Estatus Escritura</th>
                <th style={{ padding: '8px' }}>Notaría</th>
                <th style={{ padding: '8px' }}>Entrega Física</th>
                <th style={{ padding: '8px' }}>Notas</th>
              </tr>
            </thead>
            <tbody>
              {deedingList.map(d => (
                <tr key={d.id} style={{ borderBottom: '1px solid var(--border-subtle)' }}>
                  <td style={{ padding: '8px', fontWeight: 700, color: 'var(--accent-cyan)' }}>{d.sale_id} • {d.lot_label}</td>
                  <td style={{ padding: '8px' }}>{d.client_name}</td>
                  <td style={{ padding: '8px' }}>
                    <select
                      className="ar-input"
                      value={d.deed_status}
                      onChange={async (e) => {
                        const updated = await ErpService.saveDeedingDelivery({ ...d, deed_status: e.target.value }, user);
                        setDeedingList(updated);
                        notify('✅ Estatus de escrituración actualizado.');
                      }}
                      style={{ padding: '5px 8px', minHeight: '34px' }}
                    >
                      <option value="PENDIENTE_LIQUIDACION">PENDIENTE_LIQUIDACION</option>
                      <option value="EN_INTEGRACION">EN_INTEGRACION</option>
                      <option value="EN_NOTARIA">EN_NOTARIA</option>
                      <option value="ESCRITURADO">ESCRITURADO</option>
                    </select>
                  </td>
                  <td style={{ padding: '8px' }}>{d.notary_name}</td>
                  <td style={{ padding: '8px' }}>
                    <select
                      className="ar-input"
                      value={d.delivery_status}
                      onChange={async (e) => {
                        const updated = await ErpService.saveDeedingDelivery({ ...d, delivery_status: e.target.value }, user);
                        setDeedingList(updated);
                        notify('✅ Estatus de entrega física actualizado.');
                      }}
                      style={{ padding: '5px 8px', minHeight: '34px' }}
                    >
                      <option value="PENDIENTE">PENDIENTE</option>
                      <option value="PROGRAMADA">PROGRAMADA</option>
                      <option value="ENTREGADO">ENTREGADO</option>
                    </select>
                  </td>
                  <td style={{ padding: '8px', color: 'var(--text-muted)' }}>{d.notes}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </div>

      {/* Carga de Documentos y Formatos Propios de Contrato con Control de Versiones */}
      <div className="ar-card no-print" style={{ padding: '20px' }}>
        <h3 style={{ fontSize: '16px', fontWeight: 800, marginBottom: '4px' }}>Expediente Digital, Formatos Propios de Contrato y Versiones</h3>
        <p style={{ fontSize: '12px', color: 'var(--text-muted)', marginBottom: '12px' }}>
          Adjunta PDFs, identificaciones, comprobantes de pago, planos o tus propios formatos de contrato (.pdf, .docx, .txt, imágenes). Si repites el título, se guarda automáticamente como v2, v3...
        </p>
        <div className="ar-toolbar" style={{ marginBottom: '14px' }}>
          <select className="ar-input" value={docEntityType} onChange={e => { setDocEntityType(e.target.value); setDocEntityId(''); }}>
            <option value="lote">Lote</option>
            <option value="cliente">Cliente</option>
            <option value="venta">Venta / Contrato</option>
            <option value="proyecto">Proyecto</option>
          </select>
          <select className="ar-input" value={docEntityId} onChange={e => setDocEntityId(e.target.value)}>
            {docEntityType === 'lote' && lots.map(l => <option key={l.id} value={l.id}>{l.block} Lote {l.lot_number}</option>)}
            {docEntityType === 'cliente' && clients.map(c => <option key={c.id} value={c.id}>{c.full_name}</option>)}
            {docEntityType === 'venta' && sales.map(s => <option key={s.id} value={s.id}>{s.folio} ({s.client_name})</option>)}
            {docEntityType === 'proyecto' && <option value="ENC-01">Residencial Campestre Los Encinos</option>}
          </select>
          <input className="ar-input" placeholder="Título del documento (ej. Contrato Propio, INE, Plano)" value={docTitle} onChange={e => setDocTitle(e.target.value)} style={{ flex: '1 1 210px' }} />
          <label className="ar-btn ar-btn-outline-cyan" style={{ cursor: uploadingDoc ? 'not-allowed' : 'pointer' }}>
            {uploadingDoc && <ActionSpinner />}
            {uploadingDoc ? 'Subiendo...' : 'Adjuntar Archivo / Contrato'}
            <input type="file" disabled={uploadingDoc} accept=".pdf,.doc,.docx,.txt,image/*" onChange={handleUploadDocFile} style={{ display: 'none' }} />
          </label>
        </div>
        {docs.length > 0 && (
          <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(250px, 1fr))', gap: '10px' }}>
            {docs.map(d => (
              <div key={d.id} style={{ padding: '12px', borderRadius: '10px', backgroundColor: 'var(--bg-surface)', border: '1px solid var(--border-subtle)', fontSize: '12px', display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: '8px' }}>
                <div style={{ minWidth: 0 }}>
                  <div style={{ display: 'flex', alignItems: 'center', gap: '6px', flexWrap: 'wrap' }}>
                    <span style={{ fontWeight: 700, color: 'var(--accent-cyan)' }}>{d.title || d.file_name}</span>
                    <span style={{ fontSize: '10px', fontWeight: 800, padding: '1px 6px', borderRadius: '999px', backgroundColor: 'rgba(176,38,255,0.16)', color: 'var(--accent-purple)' }}>
                      {d.version_label || `v${d.version || 1}`}
                    </span>
                  </div>
                  <div style={{ color: 'var(--text-muted)', fontSize: '11px', marginTop: '2px' }}>
                    {d.entity_type?.toUpperCase()}: {d.entity_label || d.entity_id} • {d.file_type}
                  </div>
                  <div style={{ color: 'var(--text-subtle)', fontSize: '10px' }}>
                    {d.uploaded_by || 'Sistema'} · {(d.created_at || '').slice(0, 10)}
                  </div>
                </div>
                <button
                  type="button"
                  onClick={() => setPreviewDoc(d)}
                  className="ar-btn ar-btn-sm ar-btn-outline-purple"
                >
                  <EyeIcon size={14} /> Ver
                </button>
              </div>
            ))}
          </div>
        )}
      </div>

      <DocumentOutputCenterModal
        isOpen={showContractModal}
        onClose={() => setShowContractModal(false)}
        title={activeTemplate?.title || 'Contrato Legal Inmobiliario'}
        docType="CONTRATO"
        folio={`CTR-${activeSale?.folio || matchedLot?.id || '001'}`}
        pdfFileName={`Contrato_${activeSale?.folio || matchedLot?.id || 'AR_Control'}.pdf`}
        user={user}
        onToast={notify}
        buildPdfBlob={({ notes, signature }) =>
          buildContractPdf({
            title: activeTemplate?.title || 'Contrato Inmobiliario',
            bodyText: renderContractText(editingBody),
            folio: `CTR-${activeSale?.folio || matchedLot?.id || '001'}`,
            companySettings,
            notes,
            signature
          })
        }
        renderPreview={() => (
          <div style={{ whiteSpace: 'pre-wrap', fontSize: '12px', lineHeight: 1.65, color: '#0F172A' }}>
            {renderContractText(editingBody)}
          </div>
        )}
      />

      <DocumentPreviewModal
        isOpen={Boolean(previewDoc)}
        onClose={() => setPreviewDoc(null)}
        doc={previewDoc}
        allVersions={previewDoc ? docs.filter(x =>
          x.entity_type === previewDoc.entity_type &&
          x.entity_id === previewDoc.entity_id &&
          (x.doc_group || x.title || x.file_name) === (previewDoc.doc_group || previewDoc.title || previewDoc.file_name)
        ) : []}
        onSelectVersion={(v) => setPreviewDoc(v)}
      />
    </div>
  );
}
