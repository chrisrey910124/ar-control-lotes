import React, { useState, useEffect, useRef } from 'react';
import * as XLSX from 'xlsx';
import { ErpService } from '../lib/erpService';
import { DataService } from '../lib/supabaseClient';
import { canPerformAction, canManageContractTemplates, MODULES } from '../lib/permissions';
import { formatMXN } from '../lib/financialEngine';
import { buildContractPdf, buildExecutiveReportPdf } from '../lib/pdfGenerator';
import { ActionSpinner, SkeletonTable, ResponsiveActionGroup } from '../components/UIPrimitives';
import { DocumentOutputCenterModal } from '../components/DocumentOutputCenterModal';
import { DocumentPreviewModal } from '../components/DocumentPreviewModal';
import { VoiceMicButton } from '../components/VoiceMicButton';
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

export default function ContractsAiReportsModule({
  viewId,
  user,
  lots = [],
  clients = [],
  projects = [],
  companySettings,
  onToast
}) {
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
  const [generatingClause, setGeneratingClause] = useState(false);
  const [exportingExcel, setExportingExcel] = useState(false);
  const [uploadingDoc, setUploadingDoc] = useState(false);
  const [showExecReportModal, setShowExecReportModal] = useState(false);
  const [showContractModal, setShowContractModal] = useState(false);
  const [contractFormat, setContractFormat] = useState(() => (companySettings?.receiptDefaultFormat === 'oficio' ? 'oficio' : 'a4'));
  const [previewDoc, setPreviewDoc] = useState(null);
  const [driveCfg, setDriveCfg] = useState(() => ErpService.getCloudDriveConfig());
  const [backingUpDrive, setBackingUpDrive] = useState(false);
  const [assignments, setAssignments] = useState(() => ErpService.getContractAssignments());
  const [teamUsers, setTeamUsers] = useState([]);
  const [assignProject, setAssignProject] = useState('Todos');
  const [assignUserEmail, setAssignUserEmail] = useState('');
  const [assignPinned, setAssignPinned] = useState(true);
  const templateTextareaRef = useRef(null);

  // Asistente IA AR Control Lotes
  const [aiInput, setAiInput] = useState('');
  const [aiMessages, setAiMessages] = useState([
    {
      role: 'assistant',
      text: 'Asistente IA AR Control Lotes listo. Consulto únicamente registros reales de inventario, cobranza, cartera vencida, CRM y utilidad del sistema (sujeto a tus permisos RBAC).'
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
    const [tpls, deeds, sls, docList, rep, usrList] = await Promise.all([
      ErpService.getContractTemplates(),
      ErpService.getDeedingDeliveries(),
      ErpService.getSales(),
      ErpService.getRecordDocuments(),
      ErpService.computeConsolidatedExecutiveReport(),
      DataService.getUsersWithPermissions()
    ]);
    setTemplates(tpls);
    setDeedingList(deeds);
    setSales(sls);
    setDocs(docList);
    setExecReport(rep);
    setAnalytics(rep?.analytics || null);
    setTeamUsers(Array.isArray(usrList) ? usrList : []);
    setDriveCfg(ErpService.getCloudDriveConfig());
    setAssignments(ErpService.getContractAssignments());
    const chosenTpl = tpls.find(t => t.id === selectedTemplateId) || tpls[0];
    if (chosenTpl) {
      setSelectedTemplateId(chosenTpl.id);
      setEditingBody(chosenTpl.body);
    }
    if (sls[0] && !selectedSaleId) setSelectedSaleId(sls[0].id);
    if (!docEntityId) {
      if (docEntityType === 'lote' && lots[0]) setDocEntityId(lots[0].id);
      else if (docEntityType === 'cliente' && clients[0]) setDocEntityId(clients[0].id);
      else if (docEntityType === 'venta' && sls[0]) setDocEntityId(sls[0].id);
      else if (docEntityType === 'proyecto' && projects[0]) setDocEntityId(projects[0].id);
    }
    setLoading(false);
  };

  useEffect(() => {
    loadData();
  }, [viewId]);

  if (loading) return <SkeletonTable rows={5} />;

  const canExport = canPerformAction(user, MODULES.REPORTS, 'export');
  const canEditTemplates = canManageContractTemplates(user);

  // -------------------- VISTA: ASISTENTE IA AR CONTROL LOTES --------------------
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
            <SparklesIcon size={22} color="var(--accent-purple)" /> Asistente IA AR Control Lotes (Datos Reales + RBAC)
          </h1>
          <p style={{ fontSize: '13px', color: 'var(--text-muted)', marginBottom: '12px' }}>
            Consulta en tiempo real sobre tus registros y caché transaccional. Nunca inventa cifras y exige confirmación humana ante mutaciones.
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

        <form onSubmit={(e) => { e.preventDefault(); sendAiQuery(aiInput); }} className="ar-input-mic-row" style={{ flexWrap: 'wrap' }}>
          <input
            type="text"
            className="ar-input"
            placeholder="Pregunta sobre lotes disponibles, ingresos del mes, cartera vencida..."
            value={aiInput}
            onChange={e => setAiInput(e.target.value)}
            style={{ flex: '1 1 240px', minWidth: 0 }}
          />
          <VoiceMicButton onTranscript={(t) => setAiInput(prev => (prev ? `${prev} ${t}` : t))} />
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
          {analytics.advisorPerformance.length === 0 ? (
            <p style={{ fontSize: '13px', color: 'var(--text-muted)', margin: 0 }}>
              Sin ventas ni comisiones registradas todavía para calcular el rendimiento real por asesor.
            </p>
          ) : (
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
          )}
        </div>

        <DocumentOutputCenterModal
          isOpen={showExecReportModal}
          onClose={() => setShowExecReportModal(false)}
          title="Reporte Financiero Ejecutivo Consolidado"
          docType="REPORTE_EJECUTIVO"
          folio={`REP-EJEC-${new Date().toISOString().slice(0, 10)}`}
          allowPaperFormats={true}
          pdfFileName={`AR_Control_Reporte_Ejecutivo_${new Date().toISOString().slice(0, 10)}.pdf`}
          user={user}
          onToast={notify}
          buildPdfBlob={({ format, notes, signature }) =>
            buildExecutiveReportPdf({ report: execReport, format, companySettings, notes, signature })
          }
          renderPreview={({ format }) => {
            const logoSrc = companySettings?.useOfficialLogo !== false
              ? '/app_logo_action.png'
              : (companySettings?.logoUrl || '/app_logo_action.png');
            return (
              <div style={{ fontSize: '12px', color: '#0F172A' }}>
                <div style={{ borderBottom: '2px solid #0284C7', paddingBottom: '8px', marginBottom: '12px', display: 'flex', justifyContent: 'space-between', alignItems: 'center', flexWrap: 'wrap', gap: '8px' }}>
                  <div style={{ display: 'flex', alignItems: 'center', gap: '10px' }}>
                    {companySettings?.showLogoOnReceipts !== false && (
                      <img src={logoSrc} alt={companySettings?.name || 'AR Control Lotes'} style={{ width: '42px', height: '42px', objectFit: 'contain', borderRadius: '8px', border: '1px solid #CBD5E1', padding: '2px', backgroundColor: '#FFF' }} />
                    )}
                    <div>
                      <strong style={{ fontSize: '15px', color: '#0284C7' }}>{companySettings?.name || 'AR CONTROL INTELIGENTE'}</strong>
                      <div style={{ fontSize: '11px', color: '#475569' }}>
                        {companySettings?.slogan || 'Control Inmobiliario Inteligente'} · Reporte Financiero Ejecutivo ({format === 'oficio' ? 'Oficio' : 'Carta'}) · {execReport.deviceContext?.summary}
                      </div>
                      {companySettings?.fiscalAddress && (
                        <div style={{ fontSize: '10px', color: '#475569' }}>{companySettings.fiscalAddress}</div>
                      )}
                    </div>
                  </div>
                  <div style={{ textAlign: 'right', fontSize: '11px', color: '#475569' }}>
                    <strong style={{ color: '#0F172A' }}>CORTE: {new Date().toLocaleDateString('es-MX')}</strong>
                    {companySettings?.rfc && <div>RFC: {companySettings.rfc}</div>}
                    {(companySettings?.phone || companySettings?.email) && (
                      <div>{[companySettings.phone, companySettings.email].filter(Boolean).join(' · ')}</div>
                    )}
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
            );
          }}
        />
      </div>
    );
  }

  // -------------------- VISTA: CONTRATOS, ESCRITURACIÓN, ENTREGAS Y DOCUMENTOS --------------------
  const activeTemplate = templates.find(t => t.id === selectedTemplateId) || templates[0];
  const activeSale = sales.find(s => s.id === selectedSaleId) || sales[0] || null;
  const matchedLot = (activeSale ? lots.find(l => l.id === activeSale.lot_id) : null) || lots[0] || null;

  const renderContractText = (rawText) => {
    const lotLabel = activeSale?.lot_label || (matchedLot ? `${matchedLot.block} Lote ${matchedLot.lot_number}` : '— (Sin lote seleccionado)');
    const vars = {
      '{{empresa_nombre}}': companySettings?.name || 'AR CONTROL INTELIGENTE',
      '{{empresa_rfc}}': companySettings?.rfc || 'N/D',
      '{{empresa_domicilio}}': companySettings?.fiscalAddress || 'Domicilio por configurar',
      '{{empresa_telefono}}': companySettings?.phone || '—',
      '{{empresa_correo}}': companySettings?.email || '—',
      '{{empresa_slogan}}': companySettings?.slogan || 'Control Inmobiliario Inteligente',
      '{{cliente_nombre}}': activeSale?.client_name || '— (Sin venta formalizada seleccionada)',
      '{{proyecto_nombre}}': activeSale?.project_name || matchedLot?.project_name || projects[0]?.name || '—',
      '{{lote_clave}}': lotLabel,
      '{{manzana}}': matchedLot?.block || '—',
      '{{lote_numero}}': matchedLot?.lot_number || '—',
      '{{etapa}}': matchedLot?.stage || '—',
      '{{superficie_m2}}': String(matchedLot?.area ?? 0),
      '{{colindancias}}': matchedLot?.boundaries || 'Sin colindancias capturadas en el lote',
      '{{precio_total}}': formatMXN(activeSale?.sale_price ?? matchedLot?.total_price ?? 0),
      '{{enganche}}': formatMXN(activeSale?.down_payment ?? 0),
      '{{saldo_financiar}}': formatMXN(activeSale?.financed_balance ?? 0),
      '{{plazo}}': String(activeSale?.term_months ?? 0),
      '{{fecha_actual}}': new Date().toLocaleDateString('es-MX'),
      '{{asesor_nombre}}': activeSale?.advisor_name || user?.name || '—'
    };
    let text = rawText || '';
    Object.entries(vars).forEach(([k, v]) => {
      text = text.split(k).join(v);
    });
    return text;
  };

  const handleEditorClipboard = async (action) => {
    const el = templateTextareaRef.current;
    if (action === 'selectAll' && el) {
      el.focus();
      el.select();
      return;
    }
    if (action === 'copy') {
      const sel = el && el.selectionStart !== el.selectionEnd
        ? editingBody.slice(el.selectionStart, el.selectionEnd)
        : editingBody;
      try { await navigator.clipboard.writeText(sel); notify('Texto copiado al portapapeles.'); } catch { /* ignore */ }
      return;
    }
    if (action === 'cut' && el) {
      const start = el.selectionStart;
      const end = el.selectionEnd;
      if (start !== end) {
        const sel = editingBody.slice(start, end);
        try { await navigator.clipboard.writeText(sel); } catch { /* ignore */ }
        setEditingBody(editingBody.slice(0, start) + editingBody.slice(end));
        notify('Texto cortado.');
      }
      return;
    }
    if (action === 'paste') {
      try {
        const clip = await navigator.clipboard.readText();
        if (clip) {
          setEditingBody(prev => `${prev || ''}${clip}`);
          notify('Texto pegado desde portapapeles.');
        }
      } catch {
        notify('Usa Ctrl+V / Pegar del dispositivo para insertar desde el portapapeles.', 'info');
      }
    }
  };

  const handleImportCustomTemplate = (e) => {
    const file = e.target.files?.[0];
    if (!file || !canEditTemplates) return;
    const reader = new FileReader();
    reader.onload = async () => {
      const content = typeof reader.result === 'string' ? reader.result : '';
      if (!content.trim()) {
        notify('El archivo seleccionado está vacío o no contiene texto legible (.txt, .md, .html, .json).', 'error');
        return;
      }
      const title = file.name.replace(/\.[^.]+$/, '');
      const updated = await ErpService.saveContractTemplate({
        id: `TPL-CUSTOM-${Date.now().toString().slice(-6)}`,
        code: `CUSTOM_${Date.now().toString().slice(-4)}`,
        title,
        doc_type: 'CONTRATO',
        body: content
      }, user);
      setTemplates(updated);
      const created = updated[0];
      if (created) {
        setSelectedTemplateId(created.id);
        setEditingBody(created.body);
      }
      notify(`✅ Plantilla personalizada "${title}" importada al catálogo contractual.`);
    };
    reader.readAsText(file);
  };

  const handleGenerateAiClause = async () => {
    if (!canEditTemplates || generatingClause) return;
    setGeneratingClause(true);
    try {
      const projName = activeSale?.project_name || matchedLot?.project_name || projects[0]?.name || 'Desarrollo Inmobiliario';
      const clauseBlock = `\n\nCLÁUSULA ADICIONAL (SUGERENCIA ASISTIDA - REVISAR CON ASESORÍA JURÍDICA):\nLas partes convienen que el cumplimiento puntual de las amortizaciones en "${projName}" conservará vigentes los beneficios pactados y la trazabilidad digital de recibos emitidos bajo el folio de venta correspondiente.`;
      setEditingBody(prev => `${prev || ''}${clauseBlock}`);
      await ErpService.logAuditAction({
        user,
        action: 'SUGERENCIA_CLAUSULA_IA_CONTRATO',
        module: 'Documentos y Contratos',
        details: `Cláusula sugerida insertada en borrador de plantilla "${activeTemplate?.title || 'Personalizada'}".`
      });
      notify('Cláusula borrador insertada. Revisa con asesoría jurídica antes de guardar.', 'info');
    } finally {
      setGeneratingClause(false);
    }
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
        notify(`✅ Documento "${file.name}" vinculado a ${docEntityType} (${docEntityId || 'GENERAL'}).`);
        await loadData();
      } finally {
        setUploadingDoc(false);
      }
    };
    reader.readAsDataURL(file);
  };

  const handleSaveTemplate = async () => {
    if (savingTemplate || !activeTemplate || !canEditTemplates) return;
    setSavingTemplate(true);
    try {
      await ErpService.saveContractTemplate({ ...activeTemplate, body: editingBody }, user);
      notify('✅ Plantilla legal guardada.');
      await loadData();
    } finally {
      setSavingTemplate(false);
    }
  };

  const handleDownloadContractPdfDirect = async () => {
    const folio = `CTR-${activeSale?.folio || matchedLot?.id || '001'}`;
    const blob = buildContractPdf({
      title: activeTemplate?.title || 'Contrato Inmobiliario',
      bodyText: renderContractText(editingBody),
      folio,
      format: contractFormat,
      companySettings,
      notes: '',
      signature: null
    });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `Contrato_${activeSale?.folio || matchedLot?.id || 'AR_Control'}_${contractFormat.toUpperCase()}.pdf`;
    document.body.appendChild(a);
    a.click();
    a.remove();
    setTimeout(() => URL.revokeObjectURL(url), 1500);
    await ErpService.logAuditAction({
      user,
      action: 'DESCARGA_CONTRATO_PDF',
      module: 'Documentos y Contratos',
      details: `Descarga directa PDF del contrato "${activeTemplate?.title || 'Contrato'}" (${folio}).`
    });
    notify(`✅ Contrato ${folio} descargado y registrado en auditoría.`);
  };

  const currentContractFolio = `CTR-${activeSale?.folio || matchedLot?.id || '001'}`;
  const currentContractLock = ErpService.getSignedContractRecord(currentContractFolio);

  return (
    <div style={{ display: 'flex', flexDirection: 'column', gap: '20px', minWidth: 0 }}>
      {/* Plantillas Legales y Generación PDF */}
      <div className="ar-card" style={{ padding: '20px' }}>
        <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', flexWrap: 'wrap', gap: '12px', marginBottom: '14px' }}>
          <div>
            <h1 style={{ fontSize: '20px', fontWeight: 800, display: 'flex', alignItems: 'center', gap: '8px' }}>
              <FileTextIcon size={22} color="var(--accent-cyan)" /> Contratos Legales, Escrituración y Entregas
            </h1>
            <p style={{ fontSize: '13px', color: 'var(--text-muted)' }}>
              {canEditTemplates
                ? 'Carga, edita y asigna formatos de contrato vinculados a ventas, lotes y proyectos reales.'
                : 'Visualiza y firma en pantalla los contratos asignados (auditoría y folio de verificación automáticos).'}
            </p>
          </div>
          <div className="ar-toolbar no-print">
            <select className="ar-input" value={selectedTemplateId} onChange={e => { setSelectedTemplateId(e.target.value); const t = templates.find(x => x.id === e.target.value); if (t) setEditingBody(t.body); }}>
              {templates.map(t => <option key={t.id} value={t.id}>{t.title}</option>)}
            </select>
            <select className="ar-input" value={selectedSaleId} onChange={e => setSelectedSaleId(e.target.value)}>
              {sales.length === 0 ? (
                <option value="">Sin ventas formalizadas aún</option>
              ) : (
                sales.map(s => <option key={s.id} value={s.id}>{s.folio} — {s.client_name}</option>)
              )}
            </select>
            <select className="ar-input" value={contractFormat} onChange={e => setContractFormat(e.target.value)} aria-label="Formato de papel del contrato">
              <option value="a4">Formato Carta</option>
              <option value="oficio">Formato Oficio</option>
            </select>
            <button type="button" onClick={handleDownloadContractPdfDirect} className="ar-btn ar-btn-outline-green">
              <DownloadIcon size={15} /> PDF Limpio ({contractFormat === 'oficio' ? 'Oficio' : 'Carta'})
            </button>
            <button type="button" onClick={() => setShowContractModal(true)} className="ar-btn ar-btn-primary">
              <PenToolIcon size={15} /> {currentContractLock?.locked ? 'Ver Contrato Firmado' : 'Firmar Contrato en Pantalla'}
            </button>
          </div>
        </div>
        {currentContractLock?.locked && (
          <div className="no-print" style={{ marginBottom: '12px', padding: '10px 14px', borderRadius: '10px', backgroundColor: 'rgba(0, 255, 127, 0.1)', border: '1px solid var(--accent-green)', color: 'var(--accent-green)', fontSize: '12px' }}>
            🔒 <strong>Contrato {currentContractFolio} sellado tras firma autógrafa</strong> · Verificación: <code>{currentContractLock.verificationCode}</code> · Protegido contra alteraciones (para cambios financieros posteriores usa <strong>Convenio Modificatorio</strong> en Cobranza).
          </div>
        )}

        <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(280px, 1fr))', gap: '16px' }}>
          {canEditTemplates ? (
            activeTemplate && (
              <div className="no-print" style={{ display: 'flex', flexDirection: 'column', gap: '8px' }}>
                <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', flexWrap: 'wrap', gap: '8px' }}>
                  <label style={{ fontSize: '12px', fontWeight: 700, color: 'var(--accent-purple)' }}>
                    Editor de Cláusulas y Variables (Solo Administrador / Superadmin)
                  </label>
                  <label className="ar-btn ar-btn-sm ar-btn-outline-cyan" style={{ cursor: 'pointer' }}>
                    Importar Formato (.txt/.md)
                    <input type="file" accept=".txt,.md,.html,.json" onChange={handleImportCustomTemplate} style={{ display: 'none' }} />
                  </label>
                </div>
                <div className="ar-toolbar" style={{ gap: '6px' }}>
                  <button type="button" onClick={() => handleEditorClipboard('selectAll')} className="ar-btn ar-btn-sm ar-btn-secondary">Selec. todo</button>
                  <button type="button" onClick={() => handleEditorClipboard('copy')} className="ar-btn ar-btn-sm ar-btn-secondary">Copiar</button>
                  <button type="button" onClick={() => handleEditorClipboard('cut')} className="ar-btn ar-btn-sm ar-btn-secondary">Cortar</button>
                  <button type="button" onClick={() => handleEditorClipboard('paste')} className="ar-btn ar-btn-sm ar-btn-secondary">Pegar</button>
                  <button type="button" onClick={() => window.print()} className="ar-btn ar-btn-sm ar-btn-outline-cyan">
                    <PrinterIcon size={13} /> Imprimir
                  </button>
                  <VoiceMicButton onTranscript={(t) => setEditingBody(prev => (prev ? `${prev} ${t}` : t))} />
                </div>
                <textarea
                  ref={templateTextareaRef}
                  rows={12}
                  className="ar-input"
                  value={editingBody}
                  onChange={e => setEditingBody(e.target.value)}
                  style={{ width: '100%', padding: '12px', fontSize: '12px', fontFamily: 'var(--font-mono)' }}
                />
                <div className="ar-toolbar">
                  <button
                    type="button"
                    disabled={savingTemplate}
                    onClick={handleSaveTemplate}
                    className="ar-btn ar-btn-purple"
                  >
                    {savingTemplate && <ActionSpinner />}
                    {savingTemplate ? 'Guardando...' : 'Guardar Plantilla'}
                  </button>
                  <button
                    type="button"
                    disabled={generatingClause}
                    onClick={handleGenerateAiClause}
                    className="ar-btn ar-btn-outline-amber"
                  >
                    <SparklesIcon size={14} /> {generatingClause ? 'Insertando...' : 'Sugerir Cláusula Borrador'}
                  </button>
                </div>
              </div>
            )
          ) : (
            <div className="no-print" style={{ padding: '16px', borderRadius: '12px', backgroundColor: 'var(--bg-surface)', border: '1px dashed var(--border-subtle)', fontSize: '12px', color: 'var(--text-muted)', alignSelf: 'start' }}>
              <strong style={{ color: 'var(--accent-amber)', display: 'block', marginBottom: '4px' }}>
                Edición de Plantillas Bloqueada
              </strong>
              Solo los roles <strong>SUPERADMIN</strong> y <strong>ADMINISTRADOR</strong> pueden subir o modificar el texto maestro de las plantillas de contrato. Puedes seleccionar la venta real y generar o firmar el PDF con los valores reales del expediente.
            </div>
          )}

          <div style={{ backgroundColor: '#FFFFFF', color: '#0F172A', padding: '24px', borderRadius: '12px', border: '1px solid #CBD5E1', fontSize: '12px', lineHeight: 1.65 }}>
            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: '12px', flexWrap: 'wrap', borderBottom: '2px solid #0284C7', paddingBottom: '12px', marginBottom: '16px' }}>
              <div style={{ display: 'flex', alignItems: 'center', gap: '10px' }}>
                {companySettings?.showLogoOnReceipts !== false && (
                  <img
                    src={companySettings?.useOfficialLogo !== false ? '/app_logo_action.png' : (companySettings?.logoUrl || '/app_logo_action.png')}
                    alt={companySettings?.name || 'AR CONTROL'}
                    style={{ height: '42px', width: 'auto', maxWidth: '96px', objectFit: 'contain' }}
                  />
                )}
                <div>
                  <div style={{ fontSize: '15px', fontWeight: 800, color: '#0F172A' }}>{companySettings?.name || 'AR CONTROL INTELIGENTE'}</div>
                  <div style={{ fontSize: '10.5px', fontWeight: 700, color: '#0284C7' }}>{companySettings?.slogan || 'Control Inmobiliario Inteligente'}</div>
                  <div style={{ fontSize: '10px', color: '#475569' }}>
                    {[companySettings?.rfc ? `RFC: ${companySettings.rfc}` : '', companySettings?.phone ? `Tel: ${companySettings.phone}` : '', companySettings?.email, companySettings?.institutionalEmail, companySettings?.website].filter(Boolean).join(' · ')}
                  </div>
                  {companySettings?.fiscalAddress && <div style={{ fontSize: '9.5px', color: '#64748B' }}>{companySettings.fiscalAddress}</div>}
                </div>
              </div>
              <div style={{ textAlign: 'right', fontSize: '10.5px', color: '#475569' }}>
                <div style={{ fontWeight: 800, color: '#0284C7' }}>{activeTemplate?.title || 'CONTRATO'}</div>
                <div>Formato {contractFormat === 'oficio' ? 'Oficio' : 'Carta'}</div>
              </div>
            </div>
            <div style={{ whiteSpace: 'pre-wrap' }}>{renderContractText(editingBody)}</div>
            <div style={{ marginTop: '18px', paddingTop: '10px', borderTop: '1px solid #CBD5E1', textAlign: 'center', fontSize: '9.5px', color: '#64748B' }}>
              {[companySettings?.name || 'AR CONTROL INTELIGENTE', companySettings?.phone ? `Tel: ${companySettings.phone}` : '', companySettings?.email || companySettings?.website || 'www.arcontrolinteligente.com'].filter(Boolean).join(' · ')}
            </div>
          </div>
        </div>

        {/* Asignación y Fijado por Proyecto / Usuario */}
        {canEditTemplates && (
          <div className="no-print" style={{ marginTop: '14px', padding: '14px', borderRadius: '12px', backgroundColor: 'var(--bg-surface)', border: '1px solid var(--border-subtle)', display: 'flex', flexDirection: 'column', gap: '10px' }}>
            <div style={{ fontSize: '12px', fontWeight: 800, color: 'var(--accent-cyan)' }}>
              Asignación y Fijado de Plantilla por Proyecto o Usuario
            </div>
            <div style={{ display: 'flex', flexWrap: 'wrap', gap: '8px', alignItems: 'center' }}>
              <select className="ar-input" value={assignProject} onChange={e => setAssignProject(e.target.value)}>
                <option value="Todos">Todos los proyectos</option>
                {projects.map(p => <option key={p.id || p.code} value={p.name}>{p.name}</option>)}
              </select>
              <select className="ar-input" value={assignUserEmail} onChange={e => setAssignUserEmail(e.target.value)}>
                <option value="">Todos los usuarios</option>
                {teamUsers.map(u => <option key={u.id || u.email} value={u.email}>{u.name} ({u.role})</option>)}
              </select>
              <label style={{ fontSize: '12px', display: 'flex', alignItems: 'center', gap: '6px' }}>
                <input type="checkbox" checked={assignPinned} onChange={e => setAssignPinned(e.target.checked)} />
                Fijar plantilla
              </label>
              <button
                type="button"
                onClick={async () => {
                  const targetUsr = teamUsers.find(u => u.email === assignUserEmail);
                  const res = await ErpService.assignContractToTarget({
                    templateId: activeTemplate?.id,
                    templateTitle: activeTemplate?.title,
                    projectName: assignProject,
                    saleId: activeSale?.id || null,
                    assignedUserEmail: assignUserEmail,
                    assignedUserName: targetUsr?.name || '',
                    pinned: assignPinned,
                    user
                  });
                  if (!res.success) return notify(res.error, 'error');
                  setAssignments(res.list || []);
                  notify(`✅ Plantilla asignada y fijada para ${assignProject}${targetUsr ? ` / ${targetUsr.name}` : ''}.`);
                }}
                className="ar-btn ar-btn-sm ar-btn-outline-purple"
              >
                Asignar / Fijar Contrato
              </button>
            </div>
            {assignments.length > 0 && (
              <div style={{ display: 'flex', flexWrap: 'wrap', gap: '8px' }}>
                {assignments.slice(0, 6).map(a => (
                  <span key={a.id} style={{ fontSize: '11px', padding: '4px 10px', borderRadius: '8px', backgroundColor: 'var(--bg-card)', border: '1px solid var(--border-subtle)' }}>
                    {a.pinned ? '📌 ' : ''}{a.template_title} → <strong>{a.project_name}</strong>{a.assigned_user_name ? ` · ${a.assigned_user_name}` : ''}
                  </span>
                ))}
              </div>
            )}
          </div>
        )}
      </div>

      {/* Estado de Respaldo Google Drive / Nube */}
      <div className="ar-card no-print" style={{ padding: '16px 20px', display: 'flex', justifyContent: 'space-between', alignItems: 'center', flexWrap: 'wrap', gap: '10px' }}>
        <div>
          <div style={{ fontSize: '13px', fontWeight: 800, color: 'var(--accent-green)' }}>
            Respaldo Documental & Google Drive ({driveCfg?.google_drive?.connected ? 'Conectado' : 'Sin vincular — Respaldo en Navegador'})
          </div>
          <div style={{ fontSize: '11.5px', color: 'var(--text-muted)' }}>
            Carpeta destino: {driveCfg?.google_drive?.folderName || 'AR_CONTROL_LOTES_BACKUPS'}
            {driveCfg?.google_drive?.lastSyncAt ? ` · Último respaldo: ${driveCfg.google_drive.lastSyncAt.slice(0, 16).replace('T', ' ')}` : ''}
          </div>
        </div>
        <button
          type="button"
          disabled={backingUpDrive}
          onClick={async () => {
            setBackingUpDrive(true);
            try {
              const res = await ErpService.triggerCloudDriveBackup({ provider: 'google_drive', user });
              setDriveCfg(res.config);
              notify(res.mode === 'api_uploaded' ? '✅ Respaldo subido a Google Drive.' : '✅ Respaldo local consolidado generado.');
            } finally {
              setBackingUpDrive(false);
            }
          }}
          className="ar-btn ar-btn-sm ar-btn-outline-cyan"
        >
          {backingUpDrive ? <ActionSpinner size={12} /> : null}
          {backingUpDrive ? 'Respaldando...' : 'Respaldar Ahora'}
        </button>
      </div>

      {/* Control de Escrituración y Entrega Física */}
      <div className="ar-card" style={{ padding: '20px' }}>
        <h3 style={{ fontSize: '16px', fontWeight: 800, marginBottom: '12px' }}>Seguimiento de Escrituración y Entrega Física (`deeding_deliveries`)</h3>
        {deedingList.length === 0 ? (
          <p style={{ fontSize: '13px', color: 'var(--text-muted)', margin: 0 }}>
            Sin trámites de escrituración registrados aún. Se generan automáticamente al formalizar una venta real.
          </p>
        ) : (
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
        )}
      </div>

      {/* Carga de Documentos y Formatos Propios de Contrato con Control de Versiones */}
      <div className="ar-card no-print" style={{ padding: '20px' }}>
        <h3 style={{ fontSize: '16px', fontWeight: 800, marginBottom: '4px' }}>Expediente Digital, Formatos Propios de Contrato y Versiones</h3>
        <p style={{ fontSize: '12px', color: 'var(--text-muted)', marginBottom: '12px' }}>
          {canEditTemplates
            ? 'Sube formatos oficiales de contrato, PDFs, identificaciones y anexos por proyecto, venta, lote o cliente. Todos los usuarios autorizados pueden consultar y descargar.'
            : 'Consulta y descarga los contratos y documentos oficiales vinculados a tu operación.'}
        </p>
        {canEditTemplates && (
          <div className="ar-toolbar" style={{ marginBottom: '14px' }}>
            <select className="ar-input" value={docEntityType} onChange={e => { setDocEntityType(e.target.value); setDocEntityId(''); }}>
              <option value="proyecto">Proyecto</option>
              <option value="venta">Venta / Contrato</option>
              <option value="lote">Lote</option>
              <option value="cliente">Cliente</option>
            </select>
            <select className="ar-input" value={docEntityId} onChange={e => setDocEntityId(e.target.value)}>
              <option value="">Selecciona destino...</option>
              {docEntityType === 'lote' && lots.map(l => <option key={l.id} value={l.id}>{l.block} Lote {l.lot_number}</option>)}
              {docEntityType === 'cliente' && clients.map(c => <option key={c.id} value={c.id}>{c.full_name}</option>)}
              {docEntityType === 'venta' && sales.map(s => <option key={s.id} value={s.id}>{s.folio} ({s.client_name})</option>)}
              {docEntityType === 'proyecto' && projects.map(p => <option key={p.id} value={p.id}>{p.name} ({p.code})</option>)}
            </select>
            <input className="ar-input" placeholder="Título del documento o contrato" value={docTitle} onChange={e => setDocTitle(e.target.value)} style={{ flex: '1 1 210px' }} />
            <label className="ar-btn ar-btn-outline-cyan" style={{ cursor: uploadingDoc ? 'not-allowed' : 'pointer' }}>
              {uploadingDoc && <ActionSpinner />}
              {uploadingDoc ? 'Subiendo...' : 'Subir Contrato / Documento'}
              <input type="file" disabled={uploadingDoc} accept=".pdf,.doc,.docx,.txt,image/*" onChange={handleUploadDocFile} style={{ display: 'none' }} />
            </label>
          </div>
        )}
        {docs.length === 0 ? (
          <p style={{ fontSize: '12px', color: 'var(--text-muted)', margin: 0 }}>Sin documentos cargados todavía en el expediente.</p>
        ) : (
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
        folio={currentContractFolio}
        saleId={activeSale?.id || null}
        defaultClientName={activeSale?.client_name || 'Cliente Titular'}
        allowPaperFormats={true}
        defaultFormat={contractFormat}
        pdfFileName={`Contrato_${activeSale?.folio || matchedLot?.id || 'AR_Control'}_${contractFormat.toUpperCase()}.pdf`}
        user={user}
        onToast={notify}
        onContractLocked={() => loadData()}
        buildPdfBlob={({ format, notes, signature }) =>
          buildContractPdf({
            title: activeTemplate?.title || 'Contrato Inmobiliario',
            bodyText: renderContractText(editingBody),
            folio: `CTR-${activeSale?.folio || matchedLot?.id || '001'}`,
            format: format || contractFormat,
            companySettings,
            notes,
            signature
          })
        }
        renderPreview={({ format }) => (
          <div style={{ color: '#0F172A' }}>
            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: '12px', flexWrap: 'wrap', borderBottom: '2px solid #0284C7', paddingBottom: '12px', marginBottom: '16px' }}>
              <div style={{ display: 'flex', alignItems: 'center', gap: '10px' }}>
                {companySettings?.showLogoOnReceipts !== false && (
                  <img
                    src={companySettings?.useOfficialLogo !== false ? '/app_logo_action.png' : (companySettings?.logoUrl || '/app_logo_action.png')}
                    alt={companySettings?.name || 'AR CONTROL'}
                    style={{ height: '44px', width: 'auto', maxWidth: '100px', objectFit: 'contain' }}
                  />
                )}
                <div>
                  <div style={{ fontSize: '16px', fontWeight: 800 }}>{companySettings?.name || 'AR CONTROL INTELIGENTE'}</div>
                  <div style={{ fontSize: '10.5px', fontWeight: 700, color: '#0284C7' }}>{companySettings?.slogan || 'Control Inmobiliario Inteligente'}</div>
                  <div style={{ fontSize: '10px', color: '#475569' }}>
                    {[companySettings?.rfc ? `RFC: ${companySettings.rfc}` : '', companySettings?.phone ? `Tel: ${companySettings.phone}` : '', companySettings?.email, companySettings?.institutionalEmail, companySettings?.website].filter(Boolean).join(' · ')}
                  </div>
                  {companySettings?.fiscalAddress && <div style={{ fontSize: '9.5px', color: '#64748B' }}>{companySettings.fiscalAddress}</div>}
                </div>
              </div>
              <div style={{ textAlign: 'right', fontSize: '10.5px', color: '#475569' }}>
                <div style={{ fontWeight: 800, color: '#0284C7' }}>CTR-{activeSale?.folio || matchedLot?.id || '001'}</div>
                <div>Papel {format === 'oficio' ? 'Oficio (Legal MX)' : 'Carta / A4'}</div>
              </div>
            </div>
            <div style={{ whiteSpace: 'pre-wrap', fontSize: '12px', lineHeight: 1.65 }}>
              {renderContractText(editingBody)}
            </div>
            <div style={{ marginTop: '18px', paddingTop: '10px', borderTop: '1px solid #CBD5E1', textAlign: 'center', fontSize: '9.5px', color: '#64748B' }}>
              {[companySettings?.name || 'AR CONTROL INTELIGENTE', companySettings?.phone ? `Tel: ${companySettings.phone}` : '', companySettings?.email || companySettings?.website || 'www.arcontrolinteligente.com'].filter(Boolean).join(' · ')}
            </div>
          </div>
        )}
      />

      <DocumentPreviewModal
        isOpen={Boolean(previewDoc)}
        onClose={() => setPreviewDoc(null)}
        doc={previewDoc}
        user={user}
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
