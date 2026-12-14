import React, { useState, useMemo } from 'react';
import * as XLSX from 'xlsx';
import { XIcon, DownloadIcon, CheckCircleIcon, AlertCircleIcon } from './Icons';
import { ActionSpinner } from './UIPrimitives';
import { ErpService } from '../lib/erpService';
import { round2, formatMXN } from '../lib/financialEngine';

const TARGET_FIELDS = [
  { key: 'proyecto', label: 'Proyecto', aliases: ['proyecto', 'project', 'desarrollo', 'fraccionamiento'] },
  { key: 'etapa', label: 'Etapa', aliases: ['etapa', 'stage', 'fase'] },
  { key: 'manzana', label: 'Manzana', aliases: ['manzana', 'mza', 'block', 'bloque'] },
  { key: 'lote', label: 'Lote', aliases: ['lote', 'lot', 'numero', 'lot_number'] },
  { key: 'superficie_m2', label: 'Superficie_m2', aliases: ['superficie_m2', 'superficie', 'area', 'm2', 'area_m2'] },
  { key: 'frente', label: 'Frente', aliases: ['frente', 'frontage', 'frente_m'] },
  { key: 'fondo', label: 'Fondo', aliases: ['fondo', 'depth', 'fondo_m'] },
  { key: 'precio_m2', label: 'Precio_m2', aliases: ['precio_m2', 'precio_por_m2', 'price_per_m2', 'pm2'] },
  { key: 'precio_total', label: 'Precio_Total', aliases: ['precio_total', 'precio', 'total_price', 'precio_lista'] },
  { key: 'colindancias', label: 'Colindancias', aliases: ['colindancias', 'boundaries', 'medidas'] },
  { key: 'estatus', label: 'Estatus', aliases: ['estatus', 'status', 'estado'] }
];

export function ProjectImporterModal({ isOpen, onClose, projectName, currentProject, user, onImported, onToast }) {
  const activeProjectName = (projectName && projectName !== '__ALL__' ? projectName : (currentProject && currentProject !== '__ALL__' ? currentProject : '')) || '';
  const [sheetNames, setSheetNames] = useState([]);
  const [selectedSheet, setSelectedSheet] = useState('');
  const [workbookRef, setWorkbookRef] = useState(null);
  const [rawHeaders, setRawHeaders] = useState([]);
  const [rawRows, setRawRows] = useState([]);
  const [columnMapping, setColumnMapping] = useState({});
  const [previewRows, setPreviewRows] = useState([]);
  const [importing, setImporting] = useState(false);

  const buildPreview = (rows, mapping) => {
    const mapped = rows.map((row, index) => {
      const getVal = (fieldKey) => {
        const header = mapping[fieldKey];
        return header ? row[header] : '';
      };

      const proyecto = String(getVal('proyecto') || activeProjectName).trim();
      const etapa = String(getVal('etapa') || 'Etapa 1').trim();
      const manzana = String(getVal('manzana') || 'MZA-A').trim();
      const lote = String(getVal('lote') || '').trim();
      const sup = Number(String(getVal('superficie_m2') || '0').replace(/[^0-9.-]/g, '')) || 0;
      const frente = Number(String(getVal('frente') || '10').replace(/[^0-9.-]/g, '')) || 10;
      const fondo = Number(String(getVal('fondo') || '20').replace(/[^0-9.-]/g, '')) || 20;
      const pm2 = Number(String(getVal('precio_m2') || '0').replace(/[^0-9.-]/g, '')) || 0;
      const rawTotal = Number(String(getVal('precio_total') || '0').replace(/[^0-9.-]/g, '')) || 0;
      const precioTotal = rawTotal > 0 ? round2(rawTotal) : round2(sup * pm2);
      const colindancias = String(getVal('colindancias') || '').trim();
      const estatus = String(getVal('estatus') || 'disponible').trim().toLowerCase();

      return {
        _idx: index,
        proyecto,
        etapa,
        manzana,
        lote,
        superficie_m2: sup,
        frente,
        fondo,
        precio_m2: pm2,
        precio_total: precioTotal,
        colindancias,
        estatus
      };
    });
    setPreviewRows(mapped);
  };

  const loadSheetData = (wb, sheetName) => {
    const sheet = wb.Sheets[sheetName];
    const jsonRows = XLSX.utils.sheet_to_json(sheet, { defval: '' });
    if (jsonRows.length === 0) {
      setRawHeaders([]);
      setRawRows([]);
      setPreviewRows([]);
      return;
    }
    const headers = Object.keys(jsonRows[0]);
    const autoMap = {};
    TARGET_FIELDS.forEach(tf => {
      const found = headers.find(h => {
        const norm = h.toLowerCase().replace(/\s+/g, '_').trim();
        return tf.aliases.some(al => norm === al || norm.includes(al));
      });
      autoMap[tf.key] = found || '';
    });

    setRawHeaders(headers);
    setRawRows(jsonRows);
    setColumnMapping(autoMap);
    buildPreview(jsonRows, autoMap);
  };

  const handleFileSelect = async (e) => {
    const file = e.target.files?.[0];
    if (!file) return;
    try {
      const buffer = await file.arrayBuffer();
      const wb = XLSX.read(buffer, { type: 'array' });
      setWorkbookRef(wb);
      setSheetNames(wb.SheetNames);
      const firstSheet = wb.SheetNames[0];
      setSelectedSheet(firstSheet);
      loadSheetData(wb, firstSheet);
    } catch (err) {
      onToast && onToast(`Error leyendo archivo: ${err.message}`, 'error');
    }
  };

  const handleDownloadOfficialTemplate = () => {
    const sampleData = [
      {
        Proyecto: activeProjectName || 'Mi Desarrollo Inmobiliario',
        Etapa: 'Etapa 1',
        Manzana: 'MZA-A',
        Lote: '01',
        Superficie_m2: 200,
        Frente: 10,
        Fondo: 20,
        Precio_m2: 1350,
        Precio_Total: 270000,
        Colindancias: 'Norte 10m Calle Roble; Sur 10m Área Verde',
        Estatus: 'disponible'
      },
      {
        Proyecto: activeProjectName,
        Etapa: 'Etapa 1',
        Manzana: 'MZA-D',
        Lote: '02',
        Superficie_m2: 220,
        Frente: 11,
        Fondo: 20,
        Precio_m2: 1350,
        Precio_Total: '',
        Colindancias: 'Norte 11m Calle Roble',
        Estatus: 'disponible'
      }
    ];
    const ws = XLSX.utils.json_to_sheet(sampleData);
    const wb = XLSX.utils.book_new();
    XLSX.utils.book_append_sheet(wb, ws, 'Lotificacion');
    XLSX.writeFile(wb, 'Plantilla_Oficial_AR_Control_Lotes.xlsx');
    onToast && onToast('Plantilla Excel Oficial descargada.', 'success');
  };

  const handleCellEdit = (rowIdx, field, value) => {
    setPreviewRows(prev => prev.map((r, i) => {
      if (i !== rowIdx) return r;
      const updated = { ...r, [field]: value };
      if (field === 'superficie_m2' || field === 'precio_m2') {
        const s = Number(field === 'superficie_m2' ? value : updated.superficie_m2) || 0;
        const p = Number(field === 'precio_m2' ? value : updated.precio_m2) || 0;
        updated.precio_total = round2(s * p);
      }
      return updated;
    }));
  };

  const validation = useMemo(() => {
    const seen = new Set();
    const rowErrors = previewRows.map(r => {
      const errs = [];
      if (!r.lote) errs.push('Falta número de lote');
      if (!r.superficie_m2 || r.superficie_m2 <= 0) errs.push('Superficie inválida');
      if (!r.precio_total || r.precio_total <= 0) errs.push('Precio inválido');
      const key = `${r.etapa}::${r.manzana}::${r.lote}`.toUpperCase();
      if (r.lote && seen.has(key)) errs.push('Duplicado en archivo');
      seen.add(key);
      return errs;
    });
    const errorCount = rowErrors.filter(e => e.length > 0).length;
    return { rowErrors, errorCount };
  }, [previewRows]);

  const handleImport = async () => {
    if (importing || previewRows.length === 0 || validation.errorCount > 0) return;
    setImporting(true);
    try {
      const result = await ErpService.bulkImportProjectInventory({
        projectName: activeProjectName,
        rows: previewRows,
        user
      });
      if (result.success) {
        onToast && onToast(`✅ ${result.importedCount} lotes importados correctamente a "${activeProjectName}".`, 'success');
        onImported && onImported(result.lots);
        onClose();
      } else {
        onToast && onToast(result.error || 'Error durante la importación masiva.', 'error');
      }
    } finally {
      setImporting(false);
    }
  };

  if (!isOpen) return null;

  return (
    <div className="ar-modal-backdrop" onClick={onClose}>
      <div
        className="ar-card ar-modal-panel"
        onClick={(e) => e.stopPropagation()}
        style={{
          maxWidth: '1150px',
          display: 'flex', flexDirection: 'column', overflow: 'hidden',
          border: '1px solid var(--accent-cyan)'
        }}
      >
        {/* Header */}
        <div style={{
          padding: '18px 24px', borderBottom: '1px solid var(--border-subtle)',
          display: 'flex', justifyContent: 'space-between', alignItems: 'center', flexWrap: 'wrap', gap: '12px'
        }}>
          <div style={{ minWidth: 0 }}>
            <div style={{ fontSize: '11px', fontWeight: 800, color: 'var(--accent-cyan)', textTransform: 'uppercase' }}>
              IMPORTADOR MASIVO EXCEL / CSV • SHEETJS
            </div>
            <h2 style={{ fontSize: '20px', fontWeight: 800, color: 'var(--text-main)', margin: 0 }}>
              Importación de Proyectos y Lotificación {activeProjectName ? `— ${activeProjectName}` : ''}
            </h2>
          </div>

          <div className="ar-toolbar">
            <button
              type="button"
              onClick={handleDownloadOfficialTemplate}
              className="ar-btn ar-btn-sm ar-btn-outline-green"
            >
              <DownloadIcon size={15} />
              Descargar Plantilla Excel Oficial
            </button>
            <button type="button" onClick={onClose} aria-label="Cerrar importador" className="ar-btn ar-btn-sm ar-btn-secondary" style={{ width: '36px', padding: 0 }}>
              <XIcon size={20} />
            </button>
          </div>
        </div>

        {/* Upload & Sheet / Column Mapper */}
        <div style={{ padding: '16px 24px', overflowY: 'auto', flex: 1 }}>
          <div style={{
            display: 'flex', flexWrap: 'wrap', gap: '16px', alignItems: 'center',
            padding: '14px', borderRadius: '12px', backgroundColor: 'var(--bg-surface)',
            border: '1px dashed var(--accent-cyan)', marginBottom: '16px'
          }}>
            <input
              type="file"
              accept=".xlsx,.xls,.csv"
              onChange={handleFileSelect}
              style={{ fontSize: '13px', color: 'var(--text-main)' }}
            />

            {sheetNames.length > 0 && (
              <div style={{ display: 'flex', alignItems: 'center', gap: '8px' }}>
                <span style={{ fontSize: '12px', fontWeight: 700, color: 'var(--text-muted)' }}>Hoja:</span>
                <select
                  className="ar-input"
                  value={selectedSheet}
                  onChange={(e) => {
                    setSelectedSheet(e.target.value);
                    loadSheetData(workbookRef, e.target.value);
                  }}
                >
                  {sheetNames.map(sn => <option key={sn} value={sn}>{sn}</option>)}
                </select>
              </div>
            )}
          </div>

          {rawHeaders.length > 0 && (
            <div style={{ marginBottom: '16px' }}>
              <div style={{ fontSize: '12px', fontWeight: 800, color: 'var(--accent-purple)', marginBottom: '8px' }}>
                Mapeo Automático de Columnas (editable)
              </div>
              <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fill, minmax(180px, 1fr))', gap: '8px' }}>
                {TARGET_FIELDS.map(tf => (
                  <div key={tf.key} style={{ backgroundColor: 'var(--bg-surface)', padding: '8px', borderRadius: '8px', border: '1px solid var(--border-subtle)' }}>
                    <div style={{ fontSize: '11px', fontWeight: 700, color: 'var(--text-muted)', marginBottom: '4px' }}>{tf.label}</div>
                    <select
                      className="ar-input"
                      style={{ width: '100%', padding: '5px 8px', fontSize: '12px', minHeight: '34px' }}
                      value={columnMapping[tf.key] || ''}
                      onChange={(e) => {
                        const nextMap = { ...columnMapping, [tf.key]: e.target.value };
                        setColumnMapping(nextMap);
                        buildPreview(rawRows, nextMap);
                      }}
                    >
                      <option value="">-- Ignorar / Auto --</option>
                      {rawHeaders.map(h => <option key={h} value={h}>{h}</option>)}
                    </select>
                  </div>
                ))}
              </div>
            </div>
          )}

          {/* Validation Banner */}
          {previewRows.length > 0 && (
            <div style={{
              display: 'flex', justifyContent: 'space-between', alignItems: 'center',
              padding: '10px 14px', borderRadius: '10px', marginBottom: '12px',
              backgroundColor: validation.errorCount > 0 ? 'rgba(255,51,102,0.12)' : 'rgba(0,255,127,0.1)',
              border: `1px solid ${validation.errorCount > 0 ? 'var(--accent-rose)' : 'var(--accent-green)'}`,
              fontSize: '12px', fontWeight: 700
            }}>
              <div style={{ display: 'flex', alignItems: 'center', gap: '8px', color: validation.errorCount > 0 ? 'var(--accent-rose)' : 'var(--accent-green)' }}>
                {validation.errorCount > 0 ? <AlertCircleIcon size={16} /> : <CheckCircleIcon size={16} />}
                {validation.errorCount > 0
                  ? `${validation.errorCount} filas con errores o duplicados detectados. Corrígelos en la tabla antes de guardar.`
                  : `${previewRows.length} lotes listos para inserción masiva en la Nube (Precio Total auto-calculado donde faltaba).`}
              </div>
            </div>
          )}

          {/* Editable Preview Table */}
          {previewRows.length > 0 && (
            <div className="ar-table-scroll" style={{ border: '1px solid var(--border-subtle)', borderRadius: '12px' }}>
              <table style={{ width: '100%', borderCollapse: 'collapse', fontSize: '12px', minWidth: '820px' }}>
                <thead>
                  <tr style={{ backgroundColor: 'var(--bg-surface)', borderBottom: '1px solid var(--border-subtle)', color: 'var(--text-muted)', textAlign: 'left' }}>
                    <th style={{ padding: '10px' }}>Estado</th>
                    <th style={{ padding: '10px' }}>Etapa</th>
                    <th style={{ padding: '10px' }}>Manzana</th>
                    <th style={{ padding: '10px' }}>Lote</th>
                    <th style={{ padding: '10px' }}>Superficie (m²)</th>
                    <th style={{ padding: '10px' }}>Precio / m²</th>
                    <th style={{ padding: '10px' }}>Precio Total</th>
                    <th style={{ padding: '10px' }}>Estatus</th>
                    <th style={{ padding: '10px' }}>Colindancias</th>
                  </tr>
                </thead>
                <tbody>
                  {previewRows.map((row, idx) => {
                    const errs = validation.rowErrors[idx] || [];
                    return (
                      <tr key={idx} style={{ borderBottom: '1px solid var(--border-subtle)', backgroundColor: errs.length ? 'rgba(255,51,102,0.06)' : 'transparent' }}>
                        <td style={{ padding: '6px 10px' }}>
                          {errs.length > 0 ? (
                            <span style={{ color: 'var(--accent-rose)', fontWeight: 700, fontSize: '11px' }}>{errs.join(', ')}</span>
                          ) : (
                            <span style={{ color: 'var(--accent-green)', fontWeight: 700, fontSize: '11px' }}>OK</span>
                          )}
                        </td>
                        <td style={{ padding: '6px' }}>
                          <input className="ar-input" style={{ width: '95px', padding: '4px 6px', minHeight: '32px' }} value={row.etapa} onChange={(e) => handleCellEdit(idx, 'etapa', e.target.value)} />
                        </td>
                        <td style={{ padding: '6px' }}>
                          <input className="ar-input" style={{ width: '80px', padding: '4px 6px', minHeight: '32px' }} value={row.manzana} onChange={(e) => handleCellEdit(idx, 'manzana', e.target.value)} />
                        </td>
                        <td style={{ padding: '6px' }}>
                          <input className="ar-input" style={{ width: '60px', padding: '4px 6px', minHeight: '32px' }} value={row.lote} onChange={(e) => handleCellEdit(idx, 'lote', e.target.value)} />
                        </td>
                        <td style={{ padding: '6px' }}>
                          <input type="number" className="ar-input tabular-nums" style={{ width: '80px', padding: '4px 6px', minHeight: '32px' }} value={row.superficie_m2} onChange={(e) => handleCellEdit(idx, 'superficie_m2', Number(e.target.value))} />
                        </td>
                        <td style={{ padding: '6px' }}>
                          <input type="number" className="ar-input tabular-nums" style={{ width: '85px', padding: '4px 6px', minHeight: '32px' }} value={row.precio_m2} onChange={(e) => handleCellEdit(idx, 'precio_m2', Number(e.target.value))} />
                        </td>
                        <td className="tabular-nums" style={{ padding: '6px 10px', fontWeight: 700, color: 'var(--accent-cyan)' }}>
                          ${formatMXN(row.precio_total)}
                        </td>
                        <td style={{ padding: '6px' }}>
                          <select className="ar-input" style={{ padding: '4px 6px', minHeight: '32px' }} value={row.estatus} onChange={(e) => handleCellEdit(idx, 'estatus', e.target.value)}>
                            <option value="disponible">disponible</option>
                            <option value="apartado">apartado</option>
                            <option value="reservado">reservado</option>
                            <option value="vendido">vendido</option>
                            <option value="bloqueado">bloqueado</option>
                            <option value="en_proceso">en_proceso</option>
                          </select>
                        </td>
                        <td style={{ padding: '6px' }}>
                          <input className="ar-input" style={{ width: '160px', padding: '4px 6px', minHeight: '32px' }} value={row.colindancias} onChange={(e) => handleCellEdit(idx, 'colindancias', e.target.value)} />
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
          )}
        </div>

        {/* Footer */}
        <div className="ar-toolbar" style={{ padding: '14px 24px', borderTop: '1px solid var(--border-subtle)', justifyContent: 'flex-end' }}>
          <button
            type="button"
            onClick={onClose}
            className="ar-btn ar-btn-secondary"
          >
            Cancelar
          </button>
          <button
            type="button"
            disabled={importing || previewRows.length === 0 || validation.errorCount > 0}
            onClick={handleImport}
            className="ar-btn ar-btn-primary"
          >
            {importing && <ActionSpinner />}
            {importing ? 'Importando a la Nube...' : `Confirmar e Insertar (${previewRows.length} Lotes)`}
          </button>
        </div>
      </div>
    </div>
  );
}
