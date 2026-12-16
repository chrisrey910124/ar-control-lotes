import React, { useRef, useState, useEffect, useCallback } from 'react';
import { XIcon, PenToolIcon, CheckCircleIcon } from './Icons';
import { ActionSpinner } from './UIPrimitives';
import { ErpService } from '../lib/erpService';

function drawFountainPenStrokes(ctx, width, height, strokes, inkColor = '#0F172A', clearBg = null) {
  ctx.clearRect(0, 0, width, height);
  if (clearBg) {
    ctx.fillStyle = clearBg;
    ctx.fillRect(0, 0, width, height);
  }
  ctx.lineCap = 'round';
  ctx.lineJoin = 'round';
  ctx.strokeStyle = inkColor;
  ctx.fillStyle = inkColor;

  const baseWidth = Math.max(1.8, Math.min(3.4, width * 0.0046));

  for (const stroke of strokes) {
    if (!stroke || stroke.length === 0) continue;
    if (stroke.length === 1) {
      const p = stroke[0];
      const r = baseWidth * (0.65 + (p.pressure ?? 0.5) * 0.7);
      ctx.beginPath();
      ctx.arc(p.nx * width, p.ny * height, r / 2, 0, Math.PI * 2);
      ctx.fill();
      continue;
    }

    for (let i = 1; i < stroke.length; i++) {
      const prev = stroke[i - 1];
      const curr = stroke[i];
      const x1 = prev.nx * width;
      const y1 = prev.ny * height;
      const x2 = curr.nx * width;
      const y2 = curr.ny * height;
      const dist = Math.hypot(x2 - x1, y2 - y1);
      const dt = Math.max(1, (curr.t || 0) - (prev.t || 0));
      const velocity = dist / dt;
      const speedFactor = Math.min(0.65, velocity * 0.28);
      const pressure = curr.pointerType === 'mouse'
        ? Math.max(0.25, 0.78 - speedFactor * 0.55)
        : Math.max(0.25, Math.min(1, curr.pressure || 0.55));
      const w = Math.max(0.9, baseWidth * (0.55 + pressure * 0.95 - speedFactor * 0.35));

      const midX = (x1 + x2) / 2;
      const midY = (y1 + y2) / 2;
      ctx.lineWidth = w;
      ctx.beginPath();
      ctx.moveTo(x1, y1);
      ctx.quadraticCurveTo(x1, y1, midX, midY);
      ctx.lineTo(x2, y2);
      ctx.stroke();
    }
  }
}

export function SignaturePadModal({
  isOpen,
  onClose,
  onConfirm,
  docType = 'DOCUMENTO',
  folio = 'DOC-001',
  defaultSignerName = '',
  mode = 'document',
  user,
  onToast
}) {
  const containerRef = useRef(null);
  const canvasRef = useRef(null);
  const activePointerIdRef = useRef(null);

  const [strokes, setStrokes] = useState([]);
  const [signerName, setSignerName] = useState(defaultSignerName || user?.name || '');
  const [detectedInput, setDetectedInput] = useState('Listo para firmar (Dedo / Stylus / S-Pen / Mouse)');
  const [saving, setSaving] = useState(false);

  useEffect(() => {
    if (isOpen) {
      setSignerName(defaultSignerName || user?.name || '');
    }
  }, [isOpen, defaultSignerName, user?.name]);

  const redrawCanvas = useCallback((currentStrokes) => {
    const canvas = canvasRef.current;
    const container = containerRef.current;
    if (!canvas || !container) return;

    const rect = container.getBoundingClientRect();
    const cssWidth = Math.max(260, Math.floor(rect.width));
    const cssHeight = Math.max(170, Math.min(270, Math.floor(cssWidth * 0.42)));
    const dpr = Math.min(window.devicePixelRatio || 1, 2.5);

    if (canvas.width !== Math.floor(cssWidth * dpr) || canvas.height !== Math.floor(cssHeight * dpr)) {
      canvas.width = Math.floor(cssWidth * dpr);
      canvas.height = Math.floor(cssHeight * dpr);
      canvas.style.width = `${cssWidth}px`;
      canvas.style.height = `${cssHeight}px`;
    }

    const ctx = canvas.getContext('2d');
    if (!ctx) return;
    ctx.save();
    ctx.scale(dpr, dpr);
    drawFountainPenStrokes(ctx, cssWidth, cssHeight, currentStrokes, '#0F172A', '#FFFFFF');
    ctx.restore();
  }, []);

  useEffect(() => {
    if (!isOpen) return undefined;
    const prevOverflow = typeof document !== 'undefined' ? document.body.style.overflow : '';
    const prevTouch = typeof document !== 'undefined' ? document.body.style.touchAction : '';
    if (typeof document !== 'undefined') {
      document.body.style.overflow = 'hidden';
      document.body.style.touchAction = 'none';
    }
    redrawCanvas(strokes);
    const handleResize = () => redrawCanvas(strokes);
    window.addEventListener('resize', handleResize);
    window.addEventListener('orientationchange', handleResize);
    let ro;
    if (typeof ResizeObserver !== 'undefined' && containerRef.current) {
      ro = new ResizeObserver(() => redrawCanvas(strokes));
      ro.observe(containerRef.current);
    }
    return () => {
      if (typeof document !== 'undefined') {
        document.body.style.overflow = prevOverflow;
        document.body.style.touchAction = prevTouch;
      }
      window.removeEventListener('resize', handleResize);
      window.removeEventListener('orientationchange', handleResize);
      ro?.disconnect();
    };
  }, [isOpen, strokes, redrawCanvas]);

  if (!isOpen) return null;

  const toNormPoint = (e) => {
    const canvas = canvasRef.current;
    const rect = canvas.getBoundingClientRect();
    const nx = Math.min(1, Math.max(0, (e.clientX - rect.left) / Math.max(1, rect.width)));
    const ny = Math.min(1, Math.max(0, (e.clientY - rect.top) / Math.max(1, rect.height)));
    const pType = e.pointerType || 'touch';
    const rawPressure = typeof e.pressure === 'number' && e.pressure > 0 ? e.pressure : 0.55;
    return { nx, ny, pressure: rawPressure, t: Date.now(), pointerType: pType };
  };

  const describeTool = (pt) => {
    if (pt === 'pen') return 'Stylus / S-Pen / Pencil (Alta precisión)';
    if (pt === 'mouse') return 'Mouse / Trackpad';
    return 'Dedo / Pantalla Táctil';
  };

  const handlePointerDown = (e) => {
    if (e.isPrimary === false) return;
    e.preventDefault();
    if (activePointerIdRef.current !== null && activePointerIdRef.current !== e.pointerId) return;
    activePointerIdRef.current = e.pointerId;
    try { canvasRef.current?.setPointerCapture(e.pointerId); } catch { /* ignore */ }
    const pt = toNormPoint(e);
    setDetectedInput(describeTool(pt.pointerType));
    setStrokes(prev => [...prev, [pt]]);
  };

  const handlePointerMove = (e) => {
    if (activePointerIdRef.current !== e.pointerId) return;
    e.preventDefault();
    const pt = toNormPoint(e);
    setStrokes(prev => {
      if (prev.length === 0) return [[pt]];
      const next = [...prev];
      next[next.length - 1] = [...next[next.length - 1], pt];
      return next;
    });
  };

  const handlePointerUp = (e) => {
    if (activePointerIdRef.current === e.pointerId) {
      activePointerIdRef.current = null;
      try { canvasRef.current?.releasePointerCapture(e.pointerId); } catch { /* ignore */ }
    }
  };

  const handleClear = () => setStrokes([]);
  const handleUndo = () => setStrokes(prev => prev.slice(0, -1));

  const handleConfirm = async () => {
    if (strokes.length === 0) {
      onToast && onToast('Traza tu firma antes de confirmar.', 'error');
      return;
    }
    if (!signerName.trim()) {
      onToast && onToast('Indica el nombre del firmante.', 'error');
      return;
    }
    setSaving(true);
    try {
      const exportW = 640;
      const exportH = 260;

      // PNG transparente para vista previa web
      const pngCanvas = document.createElement('canvas');
      pngCanvas.width = exportW;
      pngCanvas.height = exportH;
      drawFountainPenStrokes(pngCanvas.getContext('2d'), exportW, exportH, strokes, '#0F172A', null);
      const dataUrl = pngCanvas.toDataURL('image/png');

      // JPEG fondo blanco para incrustado directo DCTDecode en PDF
      const jpgCanvas = document.createElement('canvas');
      jpgCanvas.width = exportW;
      jpgCanvas.height = exportH;
      drawFountainPenStrokes(jpgCanvas.getContext('2d'), exportW, exportH, strokes, '#0F172A', '#FFFFFF');
      const pdfImageDataUrl = jpgCanvas.toDataURL('image/jpeg', 0.92);

      if (mode === 'profile') {
        const profilePayload = {
          signerName: signerName.trim(),
          pointerType: detectedInput,
          dataUrl,
          pdfImageDataUrl,
          strokesCount: strokes.length,
          stampedAt: new Date().toISOString()
        };
        onToast && onToast('✅ Firma autógrafa habitual guardada en el perfil.', 'success');
        onConfirm && onConfirm(profilePayload);
        onClose && onClose();
        return;
      }

      const stamp = await ErpService.saveDigitalSignatureStamp({
        docType,
        folio,
        signerName: signerName.trim(),
        pointerType: detectedInput,
        dataUrl,
        pdfImageDataUrl,
        strokesCount: strokes.length,
        user
      });

      onToast && onToast(`✅ Firma digital certificada y estampada en ${folio}.`, 'success');
      onConfirm && onConfirm(stamp);
      onClose && onClose();
    } finally {
      setSaving(false);
    }
  };

  return (
    <div className="ar-modal-backdrop" style={{ zIndex: 10200 }} onClick={onClose}>
      <div
        className="ar-card ar-modal-panel"
        onClick={e => e.stopPropagation()}
        style={{ maxWidth: '640px', padding: '22px', border: '1px solid var(--accent-cyan)' }}
      >
        <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: '10px', marginBottom: '12px' }}>
          <div>
            <span style={{ fontSize: '11px', fontWeight: 800, color: 'var(--accent-cyan)' }}>
              FIRMA DIGITAL PLUMA ESTILOGRÁFICA • {folio}
            </span>
            <h3 style={{ margin: '2px 0 0 0', fontSize: '18px', fontWeight: 800, display: 'flex', alignItems: 'center', gap: '8px' }}>
              <PenToolIcon size={18} color="var(--accent-cyan)" /> Estampar Firma Autógrafa Digital
            </h3>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Cerrar firma"
            className="ar-btn ar-btn-sm ar-btn-secondary"
            style={{ width: '36px', padding: 0 }}
          >
            <XIcon size={17} />
          </button>
        </div>

        <div style={{ marginBottom: '12px', display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(210px, 1fr))', gap: '10px' }}>
          <div>
            <label style={{ fontSize: '11px', color: 'var(--text-muted)', display: 'block', marginBottom: '4px' }}>
              Nombre del Firmante *
            </label>
            <input
              className="ar-input"
              style={{ width: '100%' }}
              value={signerName}
              onChange={e => setSignerName(e.target.value)}
              placeholder="Ej. Lic. Fernando Garza"
            />
          </div>
          <div>
            <label style={{ fontSize: '11px', color: 'var(--text-muted)', display: 'block', marginBottom: '4px' }}>
              Dispositivo de Trazo Detectado
            </label>
            <div className="ar-input" style={{ display: 'flex', alignItems: 'center', fontSize: '12px', color: 'var(--accent-green)', fontWeight: 700 }}>
              {detectedInput}
            </div>
          </div>
        </div>

        <div
          ref={containerRef}
          style={{
            position: 'relative',
            width: '100%',
            borderRadius: '14px',
            overflow: 'hidden',
            border: '2px dashed var(--accent-cyan)',
            backgroundColor: '#FFFFFF',
            touchAction: 'none',
            userSelect: 'none'
          }}
        >
          <canvas
            ref={canvasRef}
            onPointerDown={handlePointerDown}
            onPointerMove={handlePointerMove}
            onPointerUp={handlePointerUp}
            onPointerCancel={handlePointerUp}
            style={{ display: 'block', cursor: 'crosshair', touchAction: 'none' }}
          />
          <div style={{
            position: 'absolute',
            left: '24px',
            right: '24px',
            bottom: '28px',
            borderBottom: '1px solid #CBD5E1',
            pointerEvents: 'none'
          }} />
          <div style={{
            position: 'absolute',
            bottom: '8px',
            left: '24px',
            right: '24px',
            display: 'flex',
            justifyContent: 'space-between',
            fontSize: '10px',
            color: '#64748B',
            pointerEvents: 'none'
          }}>
            <span>Firme sobre la línea (soporta dedo, S-Pen, Apple Pencil o mouse)</span>
            <span>{strokes.length} trazos</span>
          </div>
        </div>

        <div className="ar-toolbar" style={{ marginTop: '14px', justifyContent: 'space-between' }}>
          <div className="ar-toolbar">
            <button type="button" onClick={handleClear} disabled={strokes.length === 0} className="ar-btn ar-btn-sm ar-btn-danger">
              Limpiar
            </button>
            <button type="button" onClick={handleUndo} disabled={strokes.length === 0} className="ar-btn ar-btn-sm ar-btn-secondary">
              Deshacer trazo
            </button>
          </div>
          <button type="button" onClick={handleConfirm} disabled={saving || strokes.length === 0} className="ar-btn ar-btn-success">
            {saving ? <ActionSpinner /> : <CheckCircleIcon size={16} />}
            {saving ? 'Estampando...' : 'Confirmar y Estampar Firma'}
          </button>
        </div>
      </div>
    </div>
  );
}
