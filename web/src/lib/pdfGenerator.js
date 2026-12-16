import { formatMXN, round2 } from './financialEngine.js';

// ============================================================================
// GENERADOR NATIVO DE PDF 1.4 (MULTI-PÁGINA + TICKET 58/80MM + FIRMA EMBEBIDA)
// Cero dependencias externas: produce PDF reales descargables y compartibles.
// ============================================================================

const WINANSI_MAP = new Map([
  ['€', 0x80], ['‚', 0x82], ['ƒ', 0x83], ['„', 0x84], ['…', 0x85], ['†', 0x86], ['‡', 0x87],
  ['ˆ', 0x88], ['‰', 0x89], ['Š', 0x8a], ['‹', 0x8b], ['Œ', 0x8c], ['Ž', 0x8e], ['‘', 0x91],
  ['’', 0x92], ['“', 0x93], ['”', 0x94], ['•', 0x95], ['–', 0x96], ['—', 0x97], ['˜', 0x98],
  ['™', 0x99], ['š', 0x9a], ['›', 0x9b], ['œ', 0x9c], ['ž', 0x9e], ['Ÿ', 0x9f],
  ['¡', 0xa1], ['¢', 0xa2], ['£', 0xa3], ['¤', 0xa4], ['¥', 0xa5], ['¦', 0xa6], ['§', 0xa7],
  ['¨', 0xa8], ['©', 0xa9], ['ª', 0xaa], ['«', 0xab], ['¬', 0xac], ['®', 0xae], ['¯', 0xaf],
  ['°', 0xb0], ['±', 0xb1], ['²', 0xb2], ['³', 0xb3], ['´', 0xb4], ['µ', 0xb5], ['¶', 0xb6],
  ['·', 0xb7], ['¸', 0xb8], ['¹', 0xb9], ['º', 0xba], ['»', 0xbb], ['¼', 0xbc], ['½', 0xbd],
  ['¾', 0xbe], ['¿', 0xbf], ['À', 0xc0], ['Á', 0xc1], ['Â', 0xc2], ['Ã', 0xc3], ['Ä', 0xc4],
  ['Å', 0xc5], ['Æ', 0xc6], ['Ç', 0xc7], ['È', 0xc8], ['É', 0xc9], ['Ê', 0xca], ['Ë', 0xcb],
  ['Ì', 0xcc], ['Í', 0xcd], ['Î', 0xce], ['Ï', 0xcf], ['Ð', 0xd0], ['Ñ', 0xd1], ['Ò', 0xd2],
  ['Ó', 0xd3], ['Ô', 0xd4], ['Õ', 0xd5], ['Ö', 0xd6], ['×', 0xd7], ['Ø', 0xd8], ['Ù', 0xd9],
  ['Ú', 0xda], ['Û', 0xdb], ['Ü', 0xdc], ['Ý', 0xdd], ['Þ', 0xde], ['ß', 0xdf], ['à', 0xe0],
  ['á', 0xe1], ['â', 0xe2], ['ã', 0xe3], ['ä', 0xe4], ['å', 0xe5], ['æ', 0xe6], ['ç', 0xe7],
  ['è', 0xe8], ['é', 0xe9], ['ê', 0xea], ['ë', 0xeb], ['ì', 0xec], ['í', 0xed], ['î', 0xee],
  ['ï', 0xef], ['ð', 0xf0], ['ñ', 0xf1], ['ò', 0xf2], ['ó', 0xf3], ['ô', 0xf4], ['õ', 0xf5],
  ['ö', 0xf6], ['÷', 0xf7], ['ø', 0xf8], ['ù', 0xf9], ['ú', 0xfa], ['û', 0xfb], ['ü', 0xfc],
  ['ý', 0xfd], ['þ', 0xfe], ['ÿ', 0xff]
]);

function encodePdfTextLiteral(input) {
  const s = String(input ?? '').replace(/\r?\n/g, ' ');
  let out = '(';
  for (const ch of s) {
    const code = ch.codePointAt(0);
    if (ch === '\\' || ch === '(' || ch === ')') {
      out += `\\${ch}`;
    } else if (code >= 0x20 && code <= 0x7e) {
      out += ch;
    } else if (WINANSI_MAP.has(ch)) {
      const b = WINANSI_MAP.get(ch);
      out += `\\${b.toString(8).padStart(3, '0')}`;
    } else {
      out += ' ';
    }
  }
  out += ')';
  return out;
}

function wrapTextLines(text, maxChars) {
  const words = String(text ?? '').split(/\s+/).filter(Boolean);
  if (words.length === 0) return [''];
  const lines = [];
  let current = '';
  for (const w of words) {
    if (!current) {
      current = w;
    } else if (current.length + 1 + w.length <= maxChars) {
      current += ` ${w}`;
    } else {
      lines.push(current);
      current = w;
    }
  }
  if (current) lines.push(current);
  return lines;
}

function decodeBase64Bytes(base64) {
  if (typeof atob === 'function') {
    const bin = atob(base64);
    const bytes = new Uint8Array(bin.length);
    for (let i = 0; i < bin.length; i++) bytes[i] = bin.charCodeAt(i);
    return bytes;
  }
  return Uint8Array.from(Buffer.from(base64, 'base64'));
}

function parseJpegDimensions(bytes) {
  if (!bytes || bytes.length < 4 || bytes[0] !== 0xff || bytes[1] !== 0xd8) return null;
  let i = 2;
  while (i < bytes.length - 8) {
    if (bytes[i] !== 0xff) {
      i++;
      continue;
    }
    const marker = bytes[i + 1];
    if (marker === 0xc0 || marker === 0xc1 || marker === 0xc2) {
      const height = (bytes[i + 5] << 8) | bytes[i + 6];
      const width = (bytes[i + 7] << 8) | bytes[i + 8];
      return { width, height };
    }
    if (marker === 0xd8 || marker === 0xd9 || marker === 0x01) {
      i += 2;
      continue;
    }
    const segLen = (bytes[i + 2] << 8) | bytes[i + 3];
    if (segLen < 2) break;
    i += 2 + segLen;
  }
  return { width: 480, height: 180 };
}

class PdfDocumentBuilder {
  constructor({ widthPt = 612, heightPt = 792, margin = 36, footerBrandText = '' } = {}) {
    this.widthPt = widthPt;
    this.heightPt = heightPt;
    this.margin = margin;
    this.footerBrandText = footerBrandText;
    this.pages = [[]];
    this.y = heightPt - margin;
    this.images = [];
  }

  currentOps() {
    return this.pages[this.pages.length - 1];
  }

  addPage() {
    this.pages.push([]);
    this.y = this.heightPt - this.margin;
  }

  ensureSpace(neededHeight) {
    if (this.y - neededHeight < this.margin + 24) {
      this.addPage();
    }
  }

  drawRect(x, y, w, h, fillRgb = null, strokeRgb = null, lineWidth = 0.75) {
    const ops = this.currentOps();
    if (fillRgb) ops.push(`${fillRgb[0]} ${fillRgb[1]} ${fillRgb[2]} rg`);
    if (strokeRgb) ops.push(`${strokeRgb[0]} ${strokeRgb[1]} ${strokeRgb[2]} RG ${lineWidth} w`);
    ops.push(`${x.toFixed(2)} ${y.toFixed(2)} ${w.toFixed(2)} ${h.toFixed(2)} re ${fillRgb && strokeRgb ? 'B' : fillRgb ? 'f' : 'S'}`);
  }

  drawLine(x1, y1, x2, y2, rgb = [0.8, 0.85, 0.9], width = 0.75) {
    this.currentOps().push(`${rgb[0]} ${rgb[1]} ${rgb[2]} RG ${width} w ${x1.toFixed(2)} ${y1.toFixed(2)} m ${x2.toFixed(2)} ${y2.toFixed(2)} l S`);
  }

  drawText(text, x, y, { size = 10, bold = false, rgb = [0.06, 0.09, 0.16], align = 'left' } = {}) {
    const str = String(text ?? '');
    const estWidth = str.length * size * 0.50;
    const tx = align === 'right' ? x - estWidth : align === 'center' ? x - estWidth / 2 : x;
    const fontKey = bold ? '/F2' : '/F1';
    this.currentOps().push(
      `BT ${fontKey} ${size} Tf ${rgb[0]} ${rgb[1]} ${rgb[2]} rg 1 0 0 1 ${Math.max(this.margin / 2, tx).toFixed(2)} ${y.toFixed(2)} Tm ${encodePdfTextLiteral(str)} Tj ET`
    );
  }

  drawBrandMark(x, y, size = 28) {
    // Geometric official AR CONTROL emblem + cyan/purple frame (works in Node & Browser PDFs)
    this.drawRect(x, y, size, size, [0.96, 0.99, 1.0], [0, 0.85, 0.96], 1.1);
    this.drawRect(x + 3, y + 3, size - 6, size - 6, [0.04, 0.08, 0.16], [0.69, 0.15, 1.0], 0.7);
    this.drawText('AR', x + size / 2, y + size * 0.36, { size: Math.max(8, size * 0.34), bold: true, rgb: [0, 0.96, 1], align: 'center' });
  }

  addBanner(title, subtitle, rightTop, rightBottom, logoJpegDataUrl = null) {
    const boxH = 58;
    this.ensureSpace(boxH + 12);
    const topY = this.y;
    this.drawRect(this.margin, topY - boxH, this.widthPt - this.margin * 2, boxH, [0.04, 0.07, 0.13], [0, 0.72, 0.85], 1.2);

    let textOffsetX = 12;
    let logoAdded = false;
    const match = String(logoJpegDataUrl || '').match(/^data:image\/jpe?g;base64,(.+)$/i);
    if (match) {
      try {
        const bytes = decodeBase64Bytes(match[1]);
        const dims = parseJpegDimensions(bytes);
        if (dims) {
          const imgName = `/Im${this.images.length + 1}`;
          this.images.push({ name: imgName, bytes, width: dims.width, height: dims.height });
          const drawH = 38;
          const drawW = Math.min(44, (drawH * dims.width) / Math.max(1, dims.height));
          const ix = this.margin + 10;
          const iy = topY - boxH + 10;
          this.drawRect(ix - 2, iy - 2, drawW + 4, drawH + 4, [1, 1, 1], [0, 0.85, 0.96], 0.8);
          this.currentOps().push(`q ${drawW.toFixed(2)} 0 0 ${drawH.toFixed(2)} ${ix.toFixed(2)} ${iy.toFixed(2)} cm ${imgName} Do Q`);
          textOffsetX = drawW + 22;
          logoAdded = true;
        }
      } catch { /* fallback to vector emblem */ }
    }
    if (!logoAdded) {
      this.drawBrandMark(this.margin + 10, topY - boxH + 13, 32);
      textOffsetX = 50;
    }

    this.drawText(title, this.margin + textOffsetX, topY - 21, { size: 12.5, bold: true, rgb: [0, 0.96, 1] });
    if (subtitle) {
      this.drawText(subtitle, this.margin + textOffsetX, topY - 36, { size: 8.2, rgb: [0.82, 0.86, 0.92] });
    }
    this.drawText('Ecosistema AR CONTROL INTELIGENTE · Dev: ChrisRey91', this.margin + textOffsetX, topY - 48, { size: 7.2, rgb: [0.58, 0.72, 0.85] });

    if (rightTop) {
      this.drawText(rightTop, this.widthPt - this.margin - 12, topY - 21, { size: 10, bold: true, rgb: [0, 1, 0.5], align: 'right' });
    }
    if (rightBottom) {
      this.drawText(rightBottom, this.widthPt - this.margin - 12, topY - 36, { size: 8.2, rgb: [0.75, 0.8, 0.88], align: 'right' });
    }
    this.y = topY - boxH - 14;
  }

  addHeading(text, color = [0.01, 0.52, 0.78]) {
    this.ensureSpace(24);
    this.drawText(text, this.margin, this.y - 10, { size: 11, bold: true, rgb: color });
    this.drawLine(this.margin, this.y - 15, this.widthPt - this.margin, this.y - 15, color, 1);
    this.y -= 24;
  }

  addParagraph(text, { size = 9.5, bold = false, rgb = [0.12, 0.16, 0.23], lineH = 13 } = {}) {
    const usableWidth = this.widthPt - this.margin * 2;
    const maxChars = Math.max(22, Math.floor(usableWidth / (size * 0.53)));
    const paragraphs = String(text ?? '').split('\n');
    for (const p of paragraphs) {
      const lines = wrapTextLines(p, maxChars);
      for (const line of lines) {
        this.ensureSpace(lineH + 2);
        this.drawText(line, this.margin, this.y - lineH + 3, { size, bold, rgb });
        this.y -= lineH;
      }
    }
    this.y -= 4;
  }

  addKeyValues(pairs, columns = 2) {
    const colW = (this.widthPt - this.margin * 2) / columns;
    const rows = Math.ceil(pairs.length / columns);
    const rowH = 16;
    for (let r = 0; r < rows; r++) {
      this.ensureSpace(rowH + 4);
      for (let c = 0; c < columns; c++) {
        const item = pairs[r * columns + c];
        if (!item) continue;
        const x = this.margin + c * colW;
        this.drawText(`${item.label}: `, x, this.y - 10, { size: 8.5, bold: true, rgb: [0.35, 0.42, 0.52] });
        const labelOffset = Math.min(colW * 0.48, (item.label.length + 2) * 4.5);
        this.drawText(String(item.value ?? '—').slice(0, 44), x + labelOffset, this.y - 10, { size: 8.8, bold: Boolean(item.bold), rgb: item.rgb || [0.06, 0.09, 0.16] });
      }
      this.y -= rowH;
    }
    this.y -= 6;
  }

  addTable(headers, rows, colRatios = null) {
    const totalW = this.widthPt - this.margin * 2;
    const ratios = colRatios || headers.map(() => 1 / headers.length);
    const colWidths = ratios.map(r => r * totalW);
    const rowH = 17;

    const drawHeader = () => {
      this.ensureSpace(rowH * 2);
      this.drawRect(this.margin, this.y - rowH, totalW, rowH, [0.92, 0.95, 0.98], [0.8, 0.85, 0.9]);
      let cx = this.margin + 4;
      headers.forEach((h, i) => {
        this.drawText(String(h).slice(0, 24), cx, this.y - 12, { size: 8, bold: true, rgb: [0.2, 0.25, 0.35] });
        cx += colWidths[i];
      });
      this.y -= rowH;
    };

    drawHeader();
    rows.forEach((row, idx) => {
      if (this.y - rowH < this.margin + 26) {
        this.addPage();
        drawHeader();
      }
      if (idx % 2 === 1) {
        this.drawRect(this.margin, this.y - rowH, totalW, rowH, [0.97, 0.98, 1.0]);
      }
      this.drawLine(this.margin, this.y - rowH, this.margin + totalW, this.y - rowH, [0.89, 0.91, 0.95], 0.4);
      let cx = this.margin + 4;
      row.forEach((cell, i) => {
        const maxChars = Math.max(8, Math.floor((colWidths[i] - 6) / 4.3));
        this.drawText(String(cell ?? '').slice(0, maxChars), cx, this.y - 12, { size: 7.8, rgb: [0.09, 0.12, 0.18] });
        cx += colWidths[i];
      });
      this.y -= rowH;
    });
    this.y -= 10;
  }

  addNotesBox(notes) {
    if (!notes || !String(notes).trim()) return;
    this.addHeading('OBSERVACIONES Y NOTAS AUDITADAS', [0.49, 0.23, 0.93]);
    this.addParagraph(notes, { size: 9, rgb: [0.15, 0.2, 0.29] });
  }

  addSignatureStamp(signature) {
    if (!signature) return;
    const isDualContainer = Boolean(signature.clientSignature || signature.advisorSignature);
    if (isDualContainer) {
      const pairs = [
        { roleLabel: 'FIRMA DEL CLIENTE / TITULAR', sig: signature.clientSignature },
        { roleLabel: 'FIRMA DEL ASESOR / INMOBILIARIA', sig: signature.advisorSignature }
      ].filter(p => p.sig);
      if (pairs.length === 0) return;
      if (pairs.length === 1) {
        this.addSignatureStamp(pairs[0].sig);
        return;
      }
      const boxH = 114;
      this.ensureSpace(boxH + 16);
      const topY = this.y;
      const totalW = this.widthPt - this.margin * 2;
      const colGap = 12;
      const colW = (totalW - colGap) / 2;
      const verCode = signature.verificationCode || signature.clientSignature?.verificationCode || signature.advisorSignature?.verificationCode || '';
      pairs.forEach((entry, idx) => {
        const bx = this.margin + idx * (colW + colGap);
        const s = entry.sig;
        this.drawRect(bx, topY - boxH, colW, boxH, [0.97, 0.99, 1.0], [0.01, 0.52, 0.78], 0.85);
        this.drawText(entry.roleLabel, bx + 8, topY - 12, { size: 7.2, bold: true, rgb: [0.01, 0.52, 0.78] });

        const jpegDataUrl = s.pdfImageDataUrl || s.dataUrl || '';
        const match = jpegDataUrl.match(/^data:image\/jpe?g;base64,(.+)$/i);
        const sigLineY = topY - 72;
        if (match) {
          try {
            const bytes = decodeBase64Bytes(match[1]);
            const dims = parseJpegDimensions(bytes);
            if (dims) {
              const imgName = `/Im${this.images.length + 1}`;
              this.images.push({ name: imgName, bytes, width: dims.width, height: dims.height });
              const maxDrawW = Math.min(colW - 28, 136);
              const maxDrawH = 44;
              const ratio = Math.min(maxDrawW / Math.max(1, dims.width), maxDrawH / Math.max(1, dims.height));
              const drawW = Math.max(40, dims.width * ratio);
              const drawH = Math.max(18, dims.height * ratio);
              const ix = bx + (colW - drawW) / 2;
              const iy = sigLineY + 3 + (maxDrawH - drawH) / 2;
              this.currentOps().push(`q ${drawW.toFixed(2)} 0 0 ${drawH.toFixed(2)} ${ix.toFixed(2)} ${iy.toFixed(2)} cm ${imgName} Do Q`);
            }
          } catch { /* ignore broken image bytes */ }
        }
        this.drawLine(bx + 16, sigLineY, bx + colW - 16, sigLineY, [0.25, 0.33, 0.44], 0.8);
        this.drawText((s.signerName || 'Firmante').slice(0, 36), bx + 16, sigLineY - 11, { size: 8, bold: true });
        this.drawText(`${(s.stampedAt || '').replace('T', ' ').slice(0, 19)}${verCode ? ` · Folio: ${verCode}` : ''}`, bx + 16, sigLineY - 22, { size: 6.5, rgb: [0.35, 0.42, 0.52] });
        this.drawText(`${s.pointerType || 'Firma Digital'}`, bx + 16, sigLineY - 32, { size: 6.4, rgb: [0.45, 0.52, 0.62] });
      });
      this.y = topY - boxH - 12;
      return;
    }

    const boxH = 96;
    this.ensureSpace(boxH + 14);
    const topY = this.y;
    const totalW = this.widthPt - this.margin * 2;
    this.drawRect(this.margin, topY - boxH, totalW, boxH, [0.97, 0.99, 1.0], [0.01, 0.52, 0.78], 0.9);
    this.drawText('SELLO Y FIRMA DIGITAL CERTIFICADA', this.margin + 10, topY - 14, { size: 8.5, bold: true, rgb: [0.01, 0.52, 0.78] });
    this.drawText(`Firmante: ${signature.signerName || 'Titular'}`, this.margin + 10, topY - 28, { size: 8.5, bold: true });
    this.drawText(`Entrada: ${signature.pointerType || 'Digital'} • Fecha: ${(signature.stampedAt || '').replace('T', ' ').slice(0, 19)}`, this.margin + 10, topY - 41, { size: 7.5, rgb: [0.35, 0.42, 0.52] });
    if (signature.verificationCode) {
      this.drawText(`Folio Verificación: ${signature.verificationCode}`, this.margin + 10, topY - 53, { size: 7.5, bold: true, rgb: [0.01, 0.52, 0.78] });
    } else if (signature.deviceSummary) {
      this.drawText(`Dispositivo: ${signature.deviceSummary}`, this.margin + 10, topY - 53, { size: 7.5, rgb: [0.35, 0.42, 0.52] });
    }

    const jpegDataUrl = signature.pdfImageDataUrl || signature.dataUrl || '';
    const match = jpegDataUrl.match(/^data:image\/jpe?g;base64,(.+)$/i);
    if (match) {
      try {
        const bytes = decodeBase64Bytes(match[1]);
        const dims = parseJpegDimensions(bytes);
        if (dims) {
          const imgName = `/Im${this.images.length + 1}`;
          this.images.push({ name: imgName, bytes, width: dims.width, height: dims.height });
          const maxDrawW = Math.min(150, totalW * 0.38);
          const maxDrawH = 54;
          const ratio = Math.min(maxDrawW / Math.max(1, dims.width), maxDrawH / Math.max(1, dims.height));
          const drawW = Math.max(48, dims.width * ratio);
          const drawH = Math.max(20, dims.height * ratio);
          const ix = this.widthPt - this.margin - drawW - 14;
          const sigLineY = topY - boxH + 18;
          const iy = sigLineY + 4 + (maxDrawH - drawH) / 2;
          this.currentOps().push(`q ${drawW.toFixed(2)} 0 0 ${drawH.toFixed(2)} ${ix.toFixed(2)} ${iy.toFixed(2)} cm ${imgName} Do Q`);
          this.drawLine(ix - 8, sigLineY, ix + drawW + 8, sigLineY, [0.25, 0.33, 0.44], 0.7);
        }
      } catch { /* ignore broken image bytes */ }
    }
    this.y = topY - boxH - 12;
  }

  toUint8Array() {
    // Add institutional footer + agency metadata + ChrisRey91 developer branding to each page
    const totalPages = this.pages.length;
    const baseFooter = this.footerBrandText
      ? `${this.footerBrandText} · Pág. `
      : 'AR CONTROL LOTES · AR CONTROL INTELIGENTE · Dev: ChrisRey91 · www.arcontrolinteligente.com · Pág. ';
    this.pages.forEach((ops, idx) => {
      const fy = Math.max(12, this.margin - 18);
      ops.push(
        `BT /F1 7.2 Tf 0.42 0.48 0.56 rg 1 0 0 1 ${this.margin.toFixed(2)} ${fy.toFixed(2)} Tm ${encodePdfTextLiteral(`${baseFooter}${idx + 1}/${totalPages}`)} Tj ET`
      );
    });

    const parts = [];
    const encoder = new TextEncoder();
    const pushStr = (s) => parts.push(encoder.encode(s));
    const pushBytes = (b) => parts.push(b);

    pushStr('%PDF-1.4\n%\xE2\xE3\xCF\xD3\n');

    const offsets = [0];
    let byteOffset = parts.reduce((s, p) => s + p.length, 0);

    const addObject = (id, bodyChunks) => {
      offsets[id] = byteOffset;
      const head = encoder.encode(`${id} 0 obj\n`);
      const tail = encoder.encode('\nendobj\n');
      parts.push(head);
      byteOffset += head.length;
      for (const ch of bodyChunks) {
        const b = typeof ch === 'string' ? encoder.encode(ch) : ch;
        parts.push(b);
        byteOffset += b.length;
      }
      parts.push(tail);
      byteOffset += tail.length;
    };

    const catalogId = 1;
    const pagesId = 2;
    const fontRegId = 3;
    const fontBoldId = 4;

    let nextId = 5;
    const imageIds = this.images.map(img => ({ ...img, id: nextId++ }));
    const pageIds = this.pages.map(() => ({ pageId: nextId++, contentId: nextId++ }));

    addObject(catalogId, [`<< /Type /Catalog /Pages ${pagesId} 0 R >>`]);
    addObject(pagesId, [`<< /Type /Pages /Kids [${pageIds.map(p => `${p.pageId} 0 R`).join(' ')}] /Count ${pageIds.length} >>`]);
    addObject(fontRegId, [`<< /Type /Font /Subtype /Type1 /BaseFont /Helvetica /Encoding /WinAnsiEncoding >>`]);
    addObject(fontBoldId, [`<< /Type /Font /Subtype /Type1 /BaseFont /Helvetica-Bold /Encoding /WinAnsiEncoding >>`]);

    for (const img of imageIds) {
      addObject(img.id, [
        `<< /Type /XObject /Subtype /Image /Width ${img.width} /Height ${img.height} /ColorSpace /DeviceRGB /BitsPerComponent 8 /Filter /DCTDecode /Length ${img.bytes.length} >>\nstream\n`,
        img.bytes,
        `\nendstream`
      ]);
    }

    const xObjectDict = imageIds.length > 0
      ? `/XObject << ${imageIds.map(i => `${i.name} ${i.id} 0 R`).join(' ')} >>`
      : '';

    this.pages.forEach((ops, idx) => {
      const { pageId, contentId } = pageIds[idx];
      const streamBytes = encoder.encode(ops.join('\n'));
      addObject(pageId, [
        `<< /Type /Page /Parent ${pagesId} 0 R /MediaBox [0 0 ${this.widthPt} ${this.heightPt}] /Resources << /Font << /F1 ${fontRegId} 0 R /F2 ${fontBoldId} 0 R >> ${xObjectDict} >> /Contents ${contentId} 0 R >>`
      ]);
      addObject(contentId, [
        `<< /Length ${streamBytes.length} >>\nstream\n`,
        streamBytes,
        `\nendstream`
      ]);
    });

    const xrefOffset = byteOffset;
    const maxId = nextId - 1;
    let xref = `xref\n0 ${maxId + 1}\n0000000000 65535 f \n`;
    for (let i = 1; i <= maxId; i++) {
      xref += `${String(offsets[i]).padStart(10, '0')} 00000 n \n`;
    }
    xref += `trailer\n<< /Size ${maxId + 1} /Root ${catalogId} 0 R >>\nstartxref\n${xrefOffset}\n%%EOF`;
    pushStr(xref);

    const totalLen = parts.reduce((s, p) => s + p.length, 0);
    const finalBytes = new Uint8Array(totalLen);
    let pos = 0;
    for (const p of parts) {
      finalBytes.set(p, pos);
      pos += p.length;
    }
    return finalBytes;
  }

  toBlob() {
    return new Blob([this.toUint8Array()], { type: 'application/pdf' });
  }
}

function formatAgencyContactMeta(companySettings = {}) {
  const brandName = companySettings?.name || 'AR CONTROL INTELIGENTE';
  const brandSlogan = companySettings?.slogan || 'Control Inmobiliario Inteligente';
  const rfc = String(companySettings?.rfc || '').trim();
  const brandPhone = String(companySettings?.phone || '').trim();
  const brandEmail = String(companySettings?.email || '').trim();
  const instEmail = String(companySettings?.institutionalEmail || '').trim();
  const brandWebsite = String(companySettings?.website || '').trim();
  const brandAddress = String(companySettings?.fiscalAddress || '').trim();
  const logoJpeg = companySettings?.showLogoOnReceipts !== false && companySettings?.useOfficialLogo === false
    ? companySettings?.logoUrl
    : null;
  const emails = [brandEmail, instEmail].filter((v, i, a) => v && a.indexOf(v) === i).join(' / ');
  const contactParts = [
    rfc ? `RFC: ${rfc}` : '',
    brandPhone ? `Tel: ${brandPhone}` : '',
    emails,
    brandWebsite
  ].filter(Boolean);
  const footerParts = [brandName, brandPhone ? `Tel: ${brandPhone}` : '', emails || brandWebsite || 'www.arcontrolinteligente.com'].filter(Boolean);
  return {
    brandName,
    brandSlogan,
    rfc,
    brandPhone,
    emails,
    brandWebsite,
    brandAddress,
    logoJpeg,
    contactLine: contactParts.join(' · '),
    footerBrandText: footerParts.join(' · ')
  };
}

export function buildReceiptPdf({ receipt, format = 'a4', companySettings = {}, notes = '', signature = null }) {
  const is58 = format === 'pos58';
  const is80 = format === 'pos80' || format === 'pos';
  const isOficio = format === 'oficio';
  const widthPt = is58 ? 165 : is80 ? 227 : 612;
  const heightPt = isOficio ? 1008 : (is58 || is80) ? 520 : 792;
  const margin = (is58 || is80) ? 12 : 36;
  const agency = formatAgencyContactMeta(companySettings);

  const doc = new PdfDocumentBuilder({ widthPt, heightPt, margin, footerBrandText: agency.footerBrandText });
  const brandName = agency.brandName;
  const rfc = agency.rfc;
  const brandAddress = agency.brandAddress;
  const contactLine = agency.contactLine;

  if (is58 || is80) {
    doc.addParagraph(brandName, { size: is58 ? 9.5 : 11, bold: true, rgb: [0.01, 0.52, 0.78] });
    doc.addParagraph(
      `${rfc ? `RFC: ${rfc}\n` : ''}${brandAddress ? `${brandAddress}\n` : ''}${contactLine ? `${contactLine}\n` : ''}${receipt.projectName || 'Desarrollo Inmobiliario'}\nFOLIO: ${receipt.folio} · ${receipt.date}`,
      { size: is58 ? 7.0 : 7.8 }
    );
    doc.drawLine(margin, doc.y, widthPt - margin, doc.y, [0.4, 0.45, 0.52], 0.6);
    doc.y -= 8;
    doc.addParagraph(
      `Cliente: ${receipt.clientName}\nLote: ${receipt.lotNumber}\nConcepto: ${receipt.concept}\nMétodo: ${receipt.method}\nRef: ${receipt.reference || 'N/A'}\nCajero: ${receipt.cashierName || 'Caja Central'}`,
      { size: is58 ? 7.4 : 8.1 }
    );
    doc.drawLine(margin, doc.y, widthPt - margin, doc.y, [0.4, 0.45, 0.52], 0.6);
    doc.y -= 10;
    doc.addParagraph(
      `Saldo Anterior: $${formatMXN(receipt.previousBalance ?? (Number(receipt.balanceRemaining) + Number(receipt.amount)))}\nTOTAL PAGADO: $${formatMXN(receipt.amount)} MXN\nSALDO NUEVO: $${formatMXN(receipt.balanceRemaining)} MXN`,
      { size: is58 ? 8 : 9, bold: true }
    );
  } else {
    doc.addBanner(
      brandName,
      `${agency.brandSlogan}${contactLine ? ` · ${contactLine}` : ''}`,
      `RECIBO ${receipt.folio} (${isOficio ? 'OFICIO' : 'CARTA'})`,
      receipt.date,
      agency.logoJpeg
    );
    if (brandAddress) {
      doc.addParagraph(`Dirección: ${brandAddress}`, { size: 8.2, rgb: [0.35, 0.42, 0.52] });
    }
    doc.addHeading('DATOS DEL COMPROBANTE');
    doc.addKeyValues([
      { label: 'Cliente', value: receipt.clientName, bold: true },
      { label: 'Proyecto', value: receipt.projectName },
      { label: 'Lote / Manzana', value: receipt.lotNumber, bold: true },
      { label: 'Método de Pago', value: receipt.method },
      { label: 'Referencia Bancaria', value: receipt.reference || 'N/A' },
      { label: 'Cajero', value: receipt.cashierName || 'Caja Central' }
    ], 2);

    doc.addHeading('DESGLOSE FINANCIERO');
    doc.addTable(
      ['Concepto', 'Importe MXN'],
      [
        [`${receipt.concept} (${receipt.lotNumber})`, `$${formatMXN(receipt.amount)} MXN`],
        ...(receipt.moratoryPaid > 0 ? [['Interés Moratorio Incluido', `$${formatMXN(receipt.moratoryPaid)} MXN`]] : []),
        ['Saldo Anterior', `$${formatMXN(receipt.previousBalance ?? (Number(receipt.balanceRemaining) + Number(receipt.amount)))} MXN`],
        ['Saldo Nuevo Insoluto', `$${formatMXN(receipt.balanceRemaining)} MXN`]
      ],
      [0.68, 0.32]
    );
    if (companySettings?.paymentLegend) {
      doc.addParagraph(companySettings.paymentLegend, { size: 8.2, rgb: [0.35, 0.42, 0.52] });
    }
  }

  doc.addNotesBox(notes);
  doc.addSignatureStamp(signature);
  return doc.toBlob();
}

export function buildQuotePdf({ lot, calc, clientName, folio = 'COT-PRELIMINAR', format = 'a4', companySettings = {}, notes = '', signature = null }) {
  const isOficio = format === 'oficio';
  const agency = formatAgencyContactMeta(companySettings);
  const doc = new PdfDocumentBuilder({ widthPt: 612, heightPt: isOficio ? 1008 : 792, margin: 36, footerBrandText: agency.footerBrandText });
  doc.addBanner(
    agency.brandName,
    `${agency.brandSlogan}${agency.contactLine ? ` · ${agency.contactLine}` : ''} · Cotización Oficial`,
    `${folio} (${isOficio ? 'OFICIO' : 'CARTA'})`,
    new Date().toLocaleDateString('es-MX'),
    agency.logoJpeg
  );
  if (agency.brandAddress) {
    doc.addParagraph(`Domicilio: ${agency.brandAddress}`, { size: 8.2, rgb: [0.35, 0.42, 0.52] });
  }
  doc.addHeading('FICHA TÉCNICA Y CONDICIONES COMERCIALES');
  doc.addKeyValues([
    { label: 'Cliente / Prospecto', value: clientName || 'Prospecto General', bold: true },
    { label: 'Desarrollo', value: lot?.project_name || agency.brandName },
    { label: 'Ubicación', value: `${lot?.block || 'MZA'} · Lote ${lot?.lot_number || ''}`, bold: true },
    { label: 'Superficie', value: `${lot?.area || lot?.area_m2 || 0} m²` },
    { label: 'Precio Final', value: `$${formatMXN(calc.finalPrice)} MXN`, bold: true },
    { label: `Enganche (${calc.downPaymentPercent}%)`, value: `$${formatMXN(calc.downPaymentAmount)} MXN` },
    { label: 'Saldo a Financiar', value: `$${formatMXN(calc.financedBalance)} MXN` },
    { label: `Cuota ${calc.frequencyLabel}`, value: `$${formatMXN(calc.installmentPayment)} MXN (${calc.termCount} pagos)`, bold: true }
  ], 2);

  doc.addHeading('TABLA DE AMORTIZACIÓN');
  doc.addTable(
    ['#', 'Vencimiento', 'Saldo Inicial', 'Cuota', 'Capital', 'Interés', 'Saldo Final'],
    calc.schedule.map(r => [
      String(r.installment_number),
      r.due_date,
      `$${formatMXN(r.initial_balance)}`,
      `$${formatMXN(r.payment_amount)}`,
      `$${formatMXN(r.principal_amount)}`,
      `$${formatMXN(r.interest_amount)}`,
      `$${formatMXN(r.final_balance)}`
    ]),
    [0.06, 0.15, 0.16, 0.16, 0.16, 0.14, 0.17]
  );

  doc.addNotesBox(notes);
  doc.addSignatureStamp(signature);
  return doc.toBlob();
}

export function buildAccountStatementPdf({ sale, installments = [], payments = [], format = 'a4', companySettings = {}, notes = '', signature = null }) {
  const isOficio = format === 'oficio';
  const agency = formatAgencyContactMeta(companySettings);
  const doc = new PdfDocumentBuilder({ widthPt: 612, heightPt: isOficio ? 1008 : 792, margin: 36, footerBrandText: agency.footerBrandText });
  doc.addBanner(
    agency.brandName,
    `Estado de Cuenta Inmobiliario${agency.contactLine ? ` · ${agency.contactLine}` : ''}`,
    `${sale.folio || sale.id} (${isOficio ? 'OFICIO' : 'CARTA'})`,
    new Date().toLocaleDateString('es-MX'),
    agency.logoJpeg
  );
  if (agency.brandAddress) {
    doc.addParagraph(`Domicilio: ${agency.brandAddress}`, { size: 8.2, rgb: [0.35, 0.42, 0.52] });
  }

  doc.addHeading('RESUMEN DEL CONTRATO');
  const totalPaid = round2(payments.reduce((s, p) => s + (Number(p.amount) || 0), 0));
  doc.addKeyValues([
    { label: 'Cliente Titular', value: sale.client_name, bold: true },
    { label: 'Lote', value: sale.lot_label || sale.lot_id, bold: true },
    { label: 'Precio Pactado', value: `$${formatMXN(sale.sale_price)} MXN` },
    { label: 'Enganche Inicial', value: `$${formatMXN(sale.down_payment)} MXN` },
    { label: 'Total Abonado en Pagos', value: `$${formatMXN(totalPaid)} MXN` },
    { label: 'Saldo Insoluto Actual', value: `$${formatMXN(sale.current_balance)} MXN`, bold: true }
  ], 2);

  doc.addHeading('CORRIDA DE CUOTAS Y PAGARÉS');
  doc.addTable(
    ['Cuota', 'Vencimiento', 'Importe', 'Pagado', 'Saldo', 'Estatus'],
    installments.map(i => [
      `#${i.installment_number}`,
      i.due_date,
      `$${formatMXN(i.amount_due)}`,
      `$${formatMXN(i.amount_paid)}`,
      `$${formatMXN(i.balance)}`,
      i.status
    ]),
    [0.10, 0.18, 0.18, 0.18, 0.18, 0.18]
  );

  if (payments.length > 0) {
    doc.addHeading('HISTORIAL DE RECIBOS APLICADOS');
    doc.addTable(
      ['Folio', 'Fecha', 'Concepto', 'Método', 'Importe'],
      payments.map(p => [
        p.folio,
        (p.payment_date || '').slice(0, 10),
        p.concept,
        p.payment_method,
        `$${formatMXN(p.amount)}`
      ]),
      [0.16, 0.15, 0.30, 0.22, 0.17]
    );
  }

  doc.addNotesBox(notes);
  doc.addSignatureStamp(signature);
  return doc.toBlob();
}

export function buildContractPdf({ title, bodyText, folio = 'CONTRATO', format = 'a4', companySettings = {}, notes = '', signature = null }) {
  const isOficio = format === 'oficio';
  const widthPt = 612;
  const heightPt = isOficio ? 1008 : 792;
  const agency = formatAgencyContactMeta(companySettings);
  const doc = new PdfDocumentBuilder({ widthPt, heightPt, margin: 38, footerBrandText: agency.footerBrandText });

  doc.addBanner(
    agency.brandName,
    `${agency.brandSlogan}${agency.contactLine ? ` · ${agency.contactLine}` : ''}`,
    `${folio} (${isOficio ? 'OFICIO' : 'CARTA'})`,
    new Date().toLocaleDateString('es-MX'),
    agency.logoJpeg
  );
  if (agency.brandAddress) {
    doc.addParagraph(`Domicilio de la Inmobiliaria: ${agency.brandAddress}`, { size: 8.2, rgb: [0.35, 0.42, 0.52] });
  }
  doc.addHeading(title || 'DOCUMENTO CONTRACTUAL');
  doc.addParagraph(bodyText, { size: 9.5, lineH: 14 });
  doc.addNotesBox(notes);
  doc.addSignatureStamp(signature);
  return doc.toBlob();
}

export function buildExecutiveReportPdf({ report, format = 'a4', companySettings = {}, notes = '', signature = null }) {
  const isOficio = format === 'oficio';
  const agency = formatAgencyContactMeta(companySettings);
  const doc = new PdfDocumentBuilder({ widthPt: 612, heightPt: isOficio ? 1008 : 792, margin: 36, footerBrandText: agency.footerBrandText });
  const sum = report.summary || {};
  doc.addBanner(
    agency.brandName,
    `${agency.brandSlogan} · Reporte Financiero Ejecutivo Consolidado${agency.contactLine ? ` · ${agency.contactLine}` : ''}`,
    `CORTE ${new Date().toISOString().slice(0, 10)} (${isOficio ? 'OFICIO' : 'CARTA'})`,
    `AUDITORÍA · ${report.deviceContext?.summary || 'Web'}`,
    agency.logoJpeg
  );
  if (agency.brandAddress) {
    doc.addParagraph(`Domicilio de la Inmobiliaria: ${agency.brandAddress}`, { size: 8.2, rgb: [0.35, 0.42, 0.52] });
  }

  doc.addHeading('1. RESUMEN EJECUTIVO CONSOLIDADO');
  doc.addKeyValues([
    { label: 'Ingresos Totales Cobrados', value: `$${formatMXN(sum.totalCollected)} MXN`, bold: true },
    { label: 'Cobrado en el Mes', value: `$${formatMXN(sum.collectedMonth)} MXN` },
    { label: 'Cartera Vencida (Capital)', value: `$${formatMXN(sum.overdueCapital)} MXN` },
    { label: 'Moratorios Devengados', value: `$${formatMXN(sum.overdueMoratory)} MXN` },
    { label: 'Lotes Disponibles', value: `${sum.availableLotsCount} lotes (${formatMXN(sum.availableAreaM2)} m²)`, bold: true },
    { label: 'Valor Comercial Disponible', value: `$${formatMXN(sum.availableCommercialValue)} MXN`, bold: true },
    { label: 'Egresos Totales de Obra', value: `$${formatMXN(sum.totalExpenses)} MXN` },
    { label: 'Utilidad Neta Real', value: `$${formatMXN(sum.realProfit)} MXN`, bold: true }
  ], 2);

  doc.addHeading('2. INGRESOS COBRADOS');
  if (report.collectedIncomeRows?.length > 0) {
    doc.addTable(
      ['Folio', 'Fecha', 'Cliente', 'Lote', 'Importe', 'Saldo'],
      report.collectedIncomeRows.map(r => [r.Folio, r.Fecha, r.Cliente, r.Lote, `$${formatMXN(r.Importe_MXN)}`, `$${formatMXN(r.Saldo_Nuevo_MXN)}`]),
      [0.14, 0.13, 0.25, 0.16, 0.16, 0.16]
    );
  } else {
    doc.addParagraph('Sin ingresos registrados en este corte.', { size: 9 });
  }

  doc.addHeading('3. CARTERA VENCIDA Y MORATORIOS');
  if (report.overduePortfolioRows?.length > 0) {
    doc.addTable(
      ['Venta', 'Cliente', 'Cuota', 'Días', 'Saldo', 'Moratorio', 'Exigible'],
      report.overduePortfolioRows.map(r => [r.Venta, r.Cliente, `#${r.Cuota}`, `${r.Dias_Atraso}d`, `$${formatMXN(r.Saldo_Cuota_MXN)}`, `$${formatMXN(r.Interes_Moratorio_MXN)}`, `$${formatMXN(r.Total_Exigible_MXN)}`]),
      [0.15, 0.23, 0.08, 0.09, 0.15, 0.15, 0.15]
    );
  } else {
    doc.addParagraph('Sin cuotas vencidas al corte actual.', { size: 9 });
  }

  doc.addHeading('4. INVENTARIO DE LOTES DISPONIBLES');
  if (report.availableLotsRows?.length > 0) {
    doc.addTable(
      ['Clave', 'Etapa', 'Lote', 'm²', '$/m²', 'Valor Comercial'],
      report.availableLotsRows.slice(0, 60).map(r => [r.ID, r.Etapa, `${r.Manzana}-${r.Lote}`, formatMXN(r.Superficie_m2), `$${formatMXN(r.Precio_m2_MXN)}`, `$${formatMXN(r.Valor_Comercial_MXN)}`]),
      [0.16, 0.14, 0.18, 0.13, 0.17, 0.22]
    );
  } else {
    doc.addParagraph('No hay lotes disponibles en este momento.', { size: 9 });
  }

  doc.addNotesBox(notes);
  doc.addSignatureStamp(signature);
  return doc.toBlob();
}

export function buildCommissionReceiptPdf({ commission, format = 'a4', companySettings = {}, notes = '', signature = null }) {
  const isOficio = format === 'oficio';
  const agency = formatAgencyContactMeta(companySettings);
  const doc = new PdfDocumentBuilder({ widthPt: 612, heightPt: isOficio ? 1008 : 792, margin: 36, footerBrandText: agency.footerBrandText });
  doc.addBanner(
    agency.brandName,
    `${agency.brandSlogan} · Comprobante de Comisión${agency.contactLine ? ` · ${agency.contactLine}` : ''}`,
    `${commission.folio || `COM-${commission.id}`} (${isOficio ? 'OFICIO' : 'CARTA'})`,
    new Date().toLocaleDateString('es-MX'),
    agency.logoJpeg
  );
  if (agency.brandAddress) {
    doc.addParagraph(`Domicilio de la Inmobiliaria: ${agency.brandAddress}`, { size: 8.2, rgb: [0.35, 0.42, 0.52] });
  }
  doc.addHeading('RECIBO DE COMISIÓN COMERCIAL');
  doc.addKeyValues([
    { label: 'Asesor Beneficiario', value: commission.advisor_name, bold: true },
    { label: 'Folio de Venta', value: commission.sale_id, bold: true },
    { label: 'Lote / Manzana', value: commission.lot_label },
    { label: 'Desarrollo', value: commission.project_name || agency.brandName },
    { label: 'Estatus', value: commission.status, bold: true },
    { label: 'Tasa Aplicada', value: `${commission.rate_pct}%` }
  ], 2);

  doc.addHeading('CÁLCULO Y LIQUIDACIÓN');
  doc.addTable(
    ['Concepto', 'Base Venta MXN', 'Tasa %', 'Comisión MXN'],
    [[
      `Comisión por Venta ${commission.sale_id}`,
      `$${formatMXN(commission.base_amount)}`,
      `${commission.rate_pct}%`,
      `$${formatMXN(commission.commission_amount)}`
    ]],
    [0.38, 0.24, 0.14, 0.24]
  );
  doc.addNotesBox(notes);
  doc.addSignatureStamp(signature);
  return doc.toBlob();
}

export function buildClientExpedientePdf({ client, docs = [], quotes = [], sales = [], format = 'a4', companySettings = {}, notes = '', signature = null }) {
  const isOficio = format === 'oficio';
  const agency = formatAgencyContactMeta(companySettings);
  const doc = new PdfDocumentBuilder({ widthPt: 612, heightPt: isOficio ? 1008 : 792, margin: 36, footerBrandText: agency.footerBrandText });
  doc.addBanner(
    agency.brandName,
    `Expediente Integral de Cliente${agency.contactLine ? ` · ${agency.contactLine}` : ''}`,
    `EXP-${client?.id || 'CLI'} (${isOficio ? 'OFICIO' : 'CARTA'})`,
    new Date().toLocaleDateString('es-MX'),
    agency.logoJpeg
  );
  if (agency.brandAddress) {
    doc.addParagraph(`Domicilio de la Inmobiliaria: ${agency.brandAddress}`, { size: 8.2, rgb: [0.35, 0.42, 0.52] });
  }

  doc.addHeading('1. FICHA DEL TITULAR / PROSPECTO');
  doc.addKeyValues([
    { label: 'Nombre Completo', value: client?.full_name || 'Sin nombre', bold: true },
    { label: 'Estatus Embudo', value: client?.status || 'Prospecto', bold: true },
    { label: 'Teléfono', value: client?.phone || 'No registrado' },
    { label: 'Correo', value: client?.email || 'No registrado' },
    { label: 'Asesor Asignado', value: client?.advisor_name || 'Sin asesor' },
    { label: 'Lote de Interés', value: client?.interested_lot || 'Por definir' },
    { label: 'Coordenadas GPS', value: client?.gps_lat != null ? `${client.gps_lat}, ${client.gps_lng}` : 'Sin captura GPS' },
    { label: 'Origen / Canal', value: client?.source || 'Directo' }
  ], 2);

  if (client?.notes) {
    doc.addHeading('2. BITÁCORA DE SEGUIMIENTO');
    doc.addParagraph(client.notes, { size: 9, lineH: 13 });
  }

  doc.addHeading('3. OPERACIONES Y VENTAS VINCULADAS');
  if (sales.length > 0) {
    doc.addTable(
      ['Folio', 'Lote', 'Total MXN', 'Saldo Insoluto', 'Estatus'],
      sales.map(s => [s.folio, s.lot_label || s.lot_id, `$${formatMXN(s.sale_price)}`, `$${formatMXN(s.current_balance)}`, s.status || 'ACTIVA']),
      [0.20, 0.24, 0.18, 0.20, 0.18]
    );
  } else {
    doc.addParagraph('Sin ventas formalizadas vinculadas a este expediente aún.', { size: 9 });
  }

  if (quotes.length > 0) {
    doc.addHeading('4. COTIZACIONES EMITIDAS');
    doc.addTable(
      ['Folio', 'Lote', 'Precio Final', 'Plazo', 'Cuota'],
      quotes.slice(0, 12).map(q => [q.folio, q.lot_label || q.lot_id, `$${formatMXN(q.final_price)}`, `${q.term_count || 36} cuotas`, `$${formatMXN(q.installment_payment)}`]),
      [0.20, 0.24, 0.20, 0.16, 0.20]
    );
  }

  doc.addHeading('5. INVENTARIO DOCUMENTAL ADJUNTO');
  if (docs.length > 0) {
    doc.addTable(
      ['Documento', 'Categoría', 'Versión', 'Cargado por'],
      docs.map(d => [d.title || d.file_name, d.category || d.file_type || 'Archivo', d.version_label || `v${d.version || 1}`, d.uploaded_by || 'Sistema']),
      [0.36, 0.24, 0.16, 0.24]
    );
  } else {
    doc.addParagraph('Sin documentos digitalizados adjuntos al expediente.', { size: 9 });
  }

  doc.addNotesBox(notes);
  doc.addSignatureStamp(signature);
  return doc.toBlob();
}

export function buildUsageAnalyticsPdf({ user, logs = [], moduleBreakdown = [], format = 'a4', companySettings = {}, filters = {} }) {
  const isOficio = format === 'oficio';
  const agency = formatAgencyContactMeta(companySettings);
  const doc = new PdfDocumentBuilder({ widthPt: 612, heightPt: isOficio ? 1008 : 792, margin: 36, footerBrandText: agency.footerBrandText });
  doc.addBanner(
    agency.brandName,
    `${agency.brandSlogan} · Uso del Sistema (${user?.name || 'Sistema'})${agency.contactLine ? ` · ${agency.contactLine}` : ''}`,
    `${logs.length} EVENTOS (${isOficio ? 'OFICIO' : 'CARTA'})`,
    new Date().toLocaleDateString('es-MX'),
    agency.logoJpeg
  );
  if (agency.brandAddress) {
    doc.addParagraph(`Domicilio de la Inmobiliaria: ${agency.brandAddress}`, { size: 8.2, rgb: [0.35, 0.42, 0.52] });
  }
  doc.addHeading('RESUMEN POR MÓDULO Y FUNCIÓN');
  if (moduleBreakdown.length > 0) {
    doc.addTable(
      ['Módulo', 'Eventos', 'Último Movimiento'],
      moduleBreakdown.map(m => [m.module, String(m.count), m.lastAt || '—']),
      [0.48, 0.16, 0.36]
    );
  } else {
    doc.addParagraph('Sin eventos de actividad registrados con los filtros seleccionados.', { size: 9 });
  }

  doc.addHeading('BITÁCORA AUDITADA DETALLADA');
  if (logs.length > 0) {
    doc.addTable(
      ['Fecha/Hora', 'Usuario', 'Módulo', 'Acción', 'Dispositivo'],
      logs.slice(0, 80).map(l => [
        l.timestamp || '—',
        l.user || '—',
        l.module || '—',
        l.action || '—',
        `${l.device_name || l.ip || 'Web'} [${l.device_mac_or_id || 'ID'}]`
      ]),
      [0.18, 0.22, 0.18, 0.20, 0.22]
    );
  }
  return doc.toBlob();
}

export function buildModificationAgreementPdf({
  sale,
  restructuring,
  format = 'a4',
  companySettings = {},
  notes = '',
  signature = null
}) {
  const isOficio = format === 'oficio';
  const agency = formatAgencyContactMeta(companySettings);
  const doc = new PdfDocumentBuilder({ widthPt: 612, heightPt: isOficio ? 1008 : 792, margin: 36, footerBrandText: agency.footerBrandText });
  const folio = `CONV-${sale?.folio || sale?.id || '001'}`;
  doc.addBanner(
    agency.brandName,
    `${agency.brandSlogan}${agency.contactLine ? ` · ${agency.contactLine}` : ''} · Convenio Modificatorio`,
    `${folio} (${isOficio ? 'OFICIO' : 'CARTA'})`,
    new Date().toLocaleDateString('es-MX'),
    agency.logoJpeg
  );
  if (agency.brandAddress) {
    doc.addParagraph(`Domicilio de la Inmobiliaria: ${agency.brandAddress}`, { size: 8.2, rgb: [0.35, 0.42, 0.52] });
  }

  doc.addHeading('CONVENIO MODIFICATORIO DE REESTRUCTURA DE DEUDA');
  doc.addParagraph(
    `En la fecha ${new Date().toLocaleDateString('es-MX')}, "${agency.brandName}" y el titular "${sale?.client_name || 'Cliente'}" acuerdan modificar el plan de pagos del contrato ${sale?.folio || sale?.id} correspondiente al inmueble ${sale?.lot_label || sale?.lot_id}, bajo la modalidad: ${restructuring?.mode === 'REDUCE_TERM' ? 'REDUCCIÓN DE PLAZO' : 'REDUCCIÓN DE MENSUALIDAD'}.`,
    { size: 9.2, lineH: 13 }
  );

  doc.addKeyValues([
    { label: 'Adeudo Total Previo', value: `$${formatMXN(restructuring?.previousDebt || sale?.current_balance || 0)} MXN` },
    { label: 'Abono a Capital Aplicado', value: `$${formatMXN(restructuring?.capitalPrepayment || 0)} MXN`, bold: true },
    { label: 'Nuevo Saldo Financiado', value: `$${formatMXN(restructuring?.newFinancedBalance || 0)} MXN`, bold: true },
    { label: 'Nueva Cuota Periódica', value: `$${formatMXN(restructuring?.newInstallment || 0)} MXN (${restructuring?.newTermCount || 0} pagos)`, bold: true },
    { label: 'Plazo Anterior / Nuevo', value: `${restructuring?.previousTermCount || 0} -> ${restructuring?.newTermCount || 0} cuotas` },
    { label: 'Tasa Anual / Frecuencia', value: `${restructuring?.annualRate ?? 12}% · ${restructuring?.frequencyLabel || 'Mensual'}` }
  ], 2);

  if (Array.isArray(restructuring?.schedule) && restructuring.schedule.length > 0) {
    doc.addHeading('NUEVA TABLA DE AMORTIZACIÓN CONVENIDA');
    doc.addTable(
      ['#', 'Vencimiento', 'Saldo Inicial', 'Cuota', 'Capital', 'Interés', 'Saldo Final'],
      restructuring.schedule.slice(0, 60).map(r => [
        String(r.installment_number),
        r.due_date,
        `$${formatMXN(r.initial_balance)}`,
        `$${formatMXN(r.payment_amount)}`,
        `$${formatMXN(r.principal_amount)}`,
        `$${formatMXN(r.interest_amount)}`,
        `$${formatMXN(r.final_balance)}`
      ]),
      [0.06, 0.15, 0.16, 0.16, 0.16, 0.14, 0.17]
    );
  }

  doc.addNotesBox(notes);
  doc.addSignatureStamp(signature);
  return doc.toBlob();
}

export function downloadBlobFile(blob, fileName) {
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = fileName;
  document.body.appendChild(a);
  a.click();
  a.remove();
  setTimeout(() => URL.revokeObjectURL(url), 1200);
}

export async function shareOrDownloadPdf({ blob, fileName, title = 'AR CONTROL LOTES', text = 'Documento emitido por AR CONTROL INTELIGENTE', onToast }) {
  try {
    const file = new File([blob], fileName, { type: 'application/pdf' });
    if (typeof navigator !== 'undefined' && navigator.share && navigator.canShare && navigator.canShare({ files: [file] })) {
      await navigator.share({ title, text, files: [file] });
      onToast && onToast(`✅ PDF "${fileName}" compartido correctamente.`, 'success');
      return 'shared';
    }
  } catch (err) {
    if (err?.name === 'AbortError') return 'cancelled';
  }
  downloadBlobFile(blob, fileName);
  onToast && onToast(`✅ PDF "${fileName}" descargado para compartir.`, 'success');
  return 'downloaded';
}
