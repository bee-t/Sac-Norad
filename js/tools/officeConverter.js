// 100% Browser-Local Office & Format Converter for Sac-Norad PDF Studio
// Supports:
//  1. Excel (.xlsx / .xls / .csv) -> Vector PDF (+ .csv / .json)
//  2. Word (.docx) -> Vector PDF (+ Markdown .md / Text .txt)
//  3. PDF -> Editable Word (.docx) & Excel (.xlsx)
//  4. HTML -> Vector PDF (+ Rich Print PDF)
// Zero backend, zero eager CDN scripts on landing, direct RAM chaining to Compress/Sign/Redact/Vault.

import {
  downloadBlob,
  ensureJsZip,
  ensurePdfLib,
  ensureSheetJs,
  formatBytes,
  loadPdfJs,
  sanitizeFilename,
  showToast,
  stripExtension,
  trackEvent,
} from '../utils.js';
import { handoffFile } from '../handoff.js';
import {
  buildExtraOfficeButtonsHtml,
  buildExtraOfficePanesHtml,
  initExtraConverters,
} from './moreConverters.js';

function escHtml(s) {
  return String(s ?? '')
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;');
}

function escXml(s) {
  return String(s ?? '')
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&apos;');
}

function pdfSafe(str) {
  const s = String(str ?? '')
    .replace(/[\u2018\u2019]/g, "'")
    .replace(/[\u201C\u201D]/g, '"')
    .replace(/[\u2013\u2014]/g, '-')
    .replace(/\u2026/g, '...')
    .replace(/\u2022/g, '*')
    .replace(/\u00A0/g, ' ')
    .replace(/\u20AC/g, 'EUR');
  return s.replace(/[^\x20-\xFF]/g, '?');
}

function hasNonWinAnsi(str) {
  return /[^\x09\x0A\x0D\x20-\xFF\u2013\u2014\u2018\u2019\u201C\u201D\u2022\u2026\u20AC]/.test(String(str || ''));
}

function colLetter(n) {
  let s = '';
  let k = n;
  while (k > 0) {
    const r = (k - 1) % 26;
    s = String.fromCharCode(65 + r) + s;
    k = Math.floor((k - 1) / 26);
  }
  return s;
}

// =========================================================================
// 1. Spreadsheet (.xlsx / .xls / .csv) Parsing + Vector PDF Export
// =========================================================================
function parseDelimitedText(text) {
  const lines = text.replace(/^\uFEFF/, '').split(/\r?\n/);
  const sample = lines.slice(0, 10).join('\n');
  const sep = [
    ['\t', (sample.match(/\t/g) || []).length],
    [';', (sample.match(/;/g) || []).length],
    [',', (sample.match(/,/g) || []).length],
  ].sort((a, b) => b[1] - a[1])[0][0];

  const rows = [];
  for (const line of lines) {
    if (!line.trim()) continue;
    if (sep === ',') {
      const cols = [];
      let cur = '';
      let inQ = false;
      for (let i = 0; i < line.length; i++) {
        const ch = line[i];
        if (ch === '"') {
          if (inQ && line[i + 1] === '"') {
            cur += '"';
            i++;
          } else inQ = !inQ;
        } else if (ch === ',' && !inQ) {
          cols.push(cur.trim());
          cur = '';
        } else cur += ch;
      }
      cols.push(cur.trim());
      rows.push(cols);
    } else {
      rows.push(line.split(sep).map((c) => c.trim().replace(/^"|"$/g, '')));
    }
  }
  return rows;
}

async function readXlsxOfflineFallback(arrayBuffer) {
  const JSZip = await ensureJsZip();
  const zip = await JSZip.loadAsync(new Uint8Array(arrayBuffer));
  const parser = new DOMParser();
  const shared = [];
  const ssFile = zip.file('xl/sharedStrings.xml');
  if (ssFile) {
    const ssXml = parser.parseFromString(await ssFile.async('string'), 'application/xml');
    const sis = ssXml.getElementsByTagName('si');
    for (let i = 0; i < sis.length; i++) {
      let txt = '';
      const ts = sis[i].getElementsByTagName('t');
      for (let j = 0; j < ts.length; j++) txt += ts[j].textContent || '';
      shared.push(txt);
    }
  }

  const sheetFiles = Object.keys(zip.files)
    .filter((k) => /^xl\/worksheets\/sheet\d+\.xml$/i.test(k))
    .sort((a, b) => a.localeCompare(b, undefined, { numeric: true }));

  const sheets = [];
  const colToIdx = (ref) => {
    const m = /^([A-Z]+)/i.exec(ref || '');
    if (!m) return -1;
    let idx = 0;
    for (let i = 0; i < m[1].length; i++) idx = idx * 26 + (m[1].toUpperCase().charCodeAt(i) - 64);
    return idx - 1;
  };

  for (let s = 0; s < sheetFiles.length; s++) {
    const xml = parser.parseFromString(await zip.file(sheetFiles[s]).async('string'), 'application/xml');
    const rowEls = xml.getElementsByTagName('row');
    const rows = [];
    for (let r = 0; r < rowEls.length; r++) {
      const cells = rowEls[r].getElementsByTagName('c');
      const arr = [];
      for (let c = 0; c < cells.length; c++) {
        const cell = cells[c];
        const idx = colToIdx(cell.getAttribute('r'));
        const type = cell.getAttribute('t');
        let val = '';
        if (type === 's') {
          const v = cell.getElementsByTagName('v')[0];
          val = v ? shared[Number(v.textContent)] ?? '' : '';
        } else if (type === 'inlineStr') {
          val = cell.textContent || '';
        } else {
          const v = cell.getElementsByTagName('v')[0];
          val = v ? v.textContent || '' : '';
        }
        if (idx >= 0) arr[idx] = val;
        else arr.push(val);
      }
      if (arr.some((x) => String(x ?? '').trim() !== '')) rows.push(arr.map((x) => String(x ?? '')));
    }
    sheets.push({ name: `Sheet ${s + 1}`, rows });
  }
  return sheets;
}

export async function parseSpreadsheetFile(file) {
  const name = file.name || 'spreadsheet.xlsx';
  const lower = name.toLowerCase();
  const buf = await file.arrayBuffer();

  if (lower.endsWith('.csv') || lower.endsWith('.tsv') || lower.endsWith('.txt')) {
    const text = new TextDecoder('utf-8').decode(buf);
    return [{ name: stripExtension(name) || 'Sheet 1', rows: parseDelimitedText(text) }];
  }

  try {
    const XLSX = await ensureSheetJs();
    const wb = XLSX.read(new Uint8Array(buf), { type: 'array' });
    return wb.SheetNames.map((sName) => {
      const raw = XLSX.utils.sheet_to_json(wb.Sheets[sName], { header: 1, raw: false, defval: '' });
      const trimmed = raw
        .map((r) => (Array.isArray(r) ? r.map((v) => String(v ?? '').trim()) : []))
        .filter((r) => r.some((c) => c !== ''));
      return { name: sName, rows: trimmed };
    }).filter((s) => s.rows.length > 0);
  } catch (err) {
    if (lower.endsWith('.xlsx')) {
      return await readXlsxOfflineFallback(buf);
    }
    throw err;
  }
}

function wrapCellLines(text, font, size, maxW) {
  const clean = pdfSafe(text).replace(/\r?\n/g, ' ').trim();
  if (!clean) return [''];
  const words = clean.split(/\s+/);
  const lines = [];
  let cur = '';
  for (const w of words) {
    const test = cur ? `${cur} ${w}` : w;
    if (font.widthOfTextAtSize(test, size) <= maxW) {
      cur = test;
    } else {
      if (cur) lines.push(cur);
      if (font.widthOfTextAtSize(w, size) <= maxW) {
        cur = w;
      } else {
        // Hard-break long token
        let chunk = '';
        for (const ch of w) {
          if (font.widthOfTextAtSize(chunk + ch, size) > maxW && chunk) {
            lines.push(chunk);
            chunk = ch;
          } else chunk += ch;
        }
        cur = chunk;
      }
    }
  }
  if (cur) lines.push(cur);
  return lines.slice(0, 6);
}

export async function sheetsToPdfBytes(sheets, opts = {}) {
  const {
    pageSize = 'a4',
    orientation = 'auto',
    fontSize = 8.5,
    repeatHeader = true,
    zebra = true,
    pageNumbers = true,
    docTitle = 'Spreadsheet Export',
  } = opts;

  const { PDFDocument, StandardFonts, rgb } = await ensurePdfLib();
  const pdfDoc = await PDFDocument.create();
  pdfDoc.setTitle(pdfSafe(docTitle));
  pdfDoc.setProducer('Sac-Norad Local Office Converter');
  const font = await pdfDoc.embedFont(StandardFonts.Helvetica);
  const bold = await pdfDoc.embedFont(StandardFonts.HelveticaBold);

  const dims = pageSize === 'letter' ? [612, 792] : [595.28, 841.89];
  const margin = 34;
  const lineH = fontSize * 1.32;
  const cellPadX = 5;
  const cellPadY = 4;

  const navy = rgb(0.12, 0.22, 0.39);
  const zebraFill = rgb(0.96, 0.97, 0.985);
  const borderCol = rgb(0.84, 0.86, 0.9);
  const textCol = rgb(0.11, 0.11, 0.13);
  const mutedCol = rgb(0.42, 0.44, 0.48);

  for (const sheet of sheets) {
    if (!sheet.rows || !sheet.rows.length) continue;
    const colCount = Math.max(1, Math.min(24, Math.max(...sheet.rows.map((r) => r.length))));
    const landscape = orientation === 'landscape' || (orientation === 'auto' && colCount >= 6);
    const pw = landscape ? dims[1] : dims[0];
    const ph = landscape ? dims[0] : dims[1];
    const usableW = pw - margin * 2;

    // Proportional column widths sampled from first 80 rows
    const sampleN = Math.min(sheet.rows.length, 80);
    const rawWeights = new Array(colCount).fill(4);
    for (let r = 0; r < sampleN; r++) {
      for (let c = 0; c < colCount; c++) {
        const len = Math.min(36, String(sheet.rows[r]?.[c] ?? '').length);
        if (len > rawWeights[c]) rawWeights[c] = len;
      }
    }
    const sumW = rawWeights.reduce((a, b) => a + b, 0) || colCount;
    const minColW = Math.min(48, usableW / colCount);
    const colW = rawWeights.map((w) => Math.max(minColW, (w / sumW) * usableW));
    const scale = usableW / colW.reduce((a, b) => a + b, 0);
    for (let c = 0; c < colCount; c++) colW[c] *= scale;

    const headerRow = sheet.rows[0] || [];
    const dataRows = sheet.rows.slice(1);

    const drawRow = (page, yTop, rowArr, isHeader, rowIdx) => {
      const f = isHeader ? bold : font;
      const wrapped = [];
      let maxLines = 1;
      for (let c = 0; c < colCount; c++) {
        const lines = wrapCellLines(rowArr[c] ?? '', f, fontSize, Math.max(12, colW[c] - cellPadX * 2));
        wrapped.push(lines);
        if (lines.length > maxLines) maxLines = lines.length;
      }
      const rowH = maxLines * lineH + cellPadY * 2;
      const yBot = yTop - rowH;

      if (isHeader) {
        page.drawRectangle({ x: margin, y: yBot, width: usableW, height: rowH, color: navy });
      } else if (zebra && rowIdx % 2 === 1) {
        page.drawRectangle({ x: margin, y: yBot, width: usableW, height: rowH, color: zebraFill });
      }

      let x = margin;
      for (let c = 0; c < colCount; c++) {
        page.drawRectangle({
          x,
          y: yBot,
          width: colW[c],
          height: rowH,
          borderColor: isHeader ? navy : borderCol,
          borderWidth: 0.45,
        });
        const lines = wrapped[c];
        lines.forEach((ln, li) => {
          page.drawText(ln, {
            x: x + cellPadX,
            y: yTop - cellPadY - fontSize - li * lineH + 1,
            size: fontSize,
            font: f,
            color: isHeader ? rgb(1, 1, 1) : textCol,
          });
        });
        x += colW[c];
      }
      return rowH;
    };

    const startSheetPage = (continued = false) => {
      const page = pdfDoc.addPage([pw, ph]);
      const titleTxt = pdfSafe(`${sheet.name}${continued ? ' (cont.)' : ''}`);
      page.drawText(titleTxt, { x: margin, y: ph - margin + 2, size: 11.5, font: bold, color: navy });
      page.drawText(pdfSafe(`${sheet.rows.length} rows · ${colCount} cols`), {
        x: pw - margin - font.widthOfTextAtSize(`${sheet.rows.length} rows · ${colCount} cols`, 8),
        y: ph - margin + 4,
        size: 8,
        font,
        color: mutedCol,
      });
      let y = ph - margin - 14;
      if (headerRow.length) {
        y -= drawRow(page, y, headerRow, true, 0);
      }
      return { page, y };
    };

    let { page, y } = startSheetPage(false);
    const minY = margin + 16;

    for (let i = 0; i < dataRows.length; i++) {
      const row = dataRows[i];
      // Estimate height before drawing
      let maxLines = 1;
      for (let c = 0; c < colCount; c++) {
        const lines = wrapCellLines(row[c] ?? '', font, fontSize, Math.max(12, colW[c] - cellPadX * 2));
        if (lines.length > maxLines) maxLines = lines.length;
      }
      const needed = maxLines * lineH + cellPadY * 2;
      if (y - needed < minY) {
        if (repeatHeader) {
          ({ page, y } = startSheetPage(true));
        } else {
          page = pdfDoc.addPage([pw, ph]);
          y = ph - margin;
        }
      }
      y -= drawRow(page, y, row, false, i);
    }
  }

  if (pdfDoc.getPageCount() === 0) {
    const p = pdfDoc.addPage(dims);
    p.drawText('Empty spreadsheet', { x: 40, y: dims[1] - 60, size: 12, font });
  }

  if (pageNumbers) {
    const total = pdfDoc.getPageCount();
    for (let i = 0; i < total; i++) {
      const pg = pdfDoc.getPage(i);
      const { width } = pg.getSize();
      const label = `Page ${i + 1} of ${total}`;
      pg.drawText(label, {
        x: width - margin - font.widthOfTextAtSize(label, 8),
        y: 16,
        size: 8,
        font,
        color: mutedCol,
      });
    }
  }

  return await pdfDoc.save();
}

// =========================================================================
// 2. Word (.docx) Parser -> Structured Blocks + Vector PDF / Markdown / Text
// =========================================================================
export async function parseDocxToBlocks(file) {
  const JSZip = await ensureJsZip();
  const zip = await JSZip.loadAsync(new Uint8Array(await file.arrayBuffer()));
  const docFile = zip.file('word/document.xml');
  if (!docFile) throw new Error('Invalid .docx file (missing word/document.xml)');

  const parser = new DOMParser();
  const xml = parser.parseFromString(await docFile.async('string'), 'application/xml');

  // Load relationships for embedded images
  const relMap = new Map();
  const relFile = zip.file('word/_rels/document.xml.rels');
  if (relFile) {
    const relXml = parser.parseFromString(await relFile.async('string'), 'application/xml');
    const rels = relXml.getElementsByTagName('Relationship');
    for (let i = 0; i < rels.length; i++) {
      relMap.set(rels[i].getAttribute('Id'), rels[i].getAttribute('Target'));
    }
  }

  const mediaCache = new Map();
  async function loadImageTarget(rId) {
    const target = relMap.get(rId);
    if (!target) return null;
    const norm = target.startsWith('word/') ? target : `word/${target.replace(/^\/+/, '')}`;
    if (mediaCache.has(norm)) return mediaCache.get(norm);
    const entry = zip.file(norm);
    if (!entry) return null;
    const bytes = new Uint8Array(await entry.async('uint8array'));
    const lower = norm.toLowerCase();
    const mime = lower.endsWith('.png') ? 'image/png' : lower.endsWith('.jpg') || lower.endsWith('.jpeg') ? 'image/jpeg' : null;
    if (!mime) return null;
    const out = { mime, bytes, name: norm.split('/').pop() };
    mediaCache.set(norm, out);
    return out;
  }

  const body = xml.getElementsByTagNameNS('*', 'body')[0] || xml.documentElement;
  const blocks = [];

  async function extractParagraph(pEl) {
    const pPr = pEl.getElementsByTagNameNS('*', 'pPr')[0];
    const pStyleEl = pPr?.getElementsByTagNameNS('*', 'pStyle')[0];
    const styleVal = (pStyleEl?.getAttribute('w:val') || pStyleEl?.getAttribute('val') || '').toLowerCase();
    const isList = Boolean(pPr?.getElementsByTagNameNS('*', 'numPr')[0]);

    let level = 0;
    if (styleVal === 'title' || styleVal === 'heading1' || styleVal === 'heading 1') level = 1;
    else if (styleVal === 'subtitle' || styleVal === 'heading2' || styleVal === 'heading 2') level = 2;
    else if (styleVal === 'heading3' || styleVal === 'heading 3') level = 3;
    else if (styleVal === 'heading4' || styleVal === 'heading 4') level = 4;

    // Embedded images inside paragraph
    const blips = pEl.getElementsByTagNameNS('*', 'blip');
    for (let i = 0; i < blips.length; i++) {
      const rId =
        blips[i].getAttribute('r:embed') ||
        blips[i].getAttributeNS('http://schemas.openxmlformats.org/officeDocument/2006/relationships', 'embed');
      if (rId) {
        const img = await loadImageTarget(rId);
        if (img) blocks.push({ type: 'image', ...img });
      }
    }

    const runs = pEl.getElementsByTagNameNS('*', 'r');
    let text = '';
    let md = '';
    for (let i = 0; i < runs.length; i++) {
      const r = runs[i];
      const rPr = r.getElementsByTagNameNS('*', 'rPr')[0];
      const isB = Boolean(rPr?.getElementsByTagNameNS('*', 'b')[0]);
      const isI = Boolean(rPr?.getElementsByTagNameNS('*', 'i')[0]);
      let chunk = '';
      for (const ch of Array.from(r.childNodes)) {
        const ln = ch.localName;
        if (ln === 't') chunk += ch.textContent || '';
        else if (ln === 'tab') chunk += '    ';
        else if (ln === 'br') chunk += '\n';
      }
      if (!chunk) continue;
      text += chunk;
      if (isB && isI) md += `***${chunk}***`;
      else if (isB) md += `**${chunk}**`;
      else if (isI) md += `*${chunk}*`;
      else md += chunk;
    }

    const clean = text.trim();
    if (!clean) return;
    if (level > 0) {
      blocks.push({ type: 'heading', level, text: clean, md: `${'#'.repeat(level)} ${clean}` });
    } else if (isList) {
      blocks.push({ type: 'list', text: clean, md: `- ${md.trim()}` });
    } else {
      blocks.push({ type: 'paragraph', text: clean, md: md.trim() });
    }
  }

  for (const child of Array.from(body.childNodes)) {
    const ln = child.localName;
    if (ln === 'p') {
      await extractParagraph(child);
    } else if (ln === 'tbl') {
      const trs = Array.from(child.childNodes).filter((n) => n.localName === 'tr');
      const rows = trs.map((tr) => {
        const tcs = Array.from(tr.childNodes).filter((n) => n.localName === 'tc');
        return tcs.map((tc) => {
          const ts = tc.getElementsByTagNameNS('*', 't');
          let txt = '';
          for (let i = 0; i < ts.length; i++) txt += ts[i].textContent || '';
          return txt.trim();
        });
      });
      if (rows.length) blocks.push({ type: 'table', rows });
    }
  }

  return blocks;
}

export function blocksToMarkdown(blocks) {
  const out = [];
  for (const b of blocks) {
    if (b.type === 'heading' || b.type === 'paragraph' || b.type === 'list') {
      out.push(b.md || b.text);
    } else if (b.type === 'table' && b.rows.length) {
      const cols = Math.max(...b.rows.map((r) => r.length));
      const pad = (r) => Array.from({ length: cols }, (_, i) => String(r[i] ?? '').replace(/\|/g, '\\|'));
      out.push(`| ${pad(b.rows[0]).join(' | ')} |`);
      out.push(`| ${Array(cols).fill('---').join(' | ')} |`);
      for (let i = 1; i < b.rows.length; i++) out.push(`| ${pad(b.rows[i]).join(' | ')} |`);
    } else if (b.type === 'hr') {
      out.push('---');
    }
  }
  return out.join('\n\n');
}

export function blocksToPlainText(blocks) {
  return blocks
    .map((b) => {
      if (b.type === 'table') return b.rows.map((r) => r.join('\t')).join('\n');
      if (b.type === 'list') return `• ${b.text}`;
      if (b.type === 'hr') return '----------------------------------------';
      return b.text || '';
    })
    .filter(Boolean)
    .join('\n\n');
}

export function blocksToHtmlPreview(blocks) {
  return blocks
    .map((b) => {
      if (b.type === 'heading') return `<h${Math.min(4, b.level)}>${escHtml(b.text)}</h${Math.min(4, b.level)}>`;
      if (b.type === 'list') return `<ul><li>${escHtml(b.text)}</li></ul>`;
      if (b.type === 'paragraph') return `<p>${escHtml(b.text)}</p>`;
      if (b.type === 'hr') return '<hr/>';
      if (b.type === 'image') {
        const b64 = btoa(Array.from(b.bytes, (c) => String.fromCharCode(c)).join(''));
        return `<figure><img src="data:${b.mime};base64,${b64}" style="max-width:100%;border-radius:6px;"/></figure>`;
      }
      if (b.type === 'table' && b.rows.length) {
        const hdr = b.rows[0].map((c) => `<th>${escHtml(c)}</th>`).join('');
        const body = b.rows
          .slice(1)
          .map((r) => `<tr>${r.map((c) => `<td>${escHtml(c)}</td>`).join('')}</tr>`)
          .join('');
        return `<table><thead><tr>${hdr}</tr></thead><tbody>${body}</tbody></table>`;
      }
      return '';
    })
    .join('\n');
}

export async function blocksToPdfBytes(blocks, opts = {}) {
  const { pageSize = 'a4', docTitle = 'Document Export' } = opts;
  const { PDFDocument, StandardFonts, rgb } = await ensurePdfLib();
  const pdfDoc = await PDFDocument.create();
  pdfDoc.setTitle(pdfSafe(docTitle));
  pdfDoc.setProducer('Sac-Norad Local Office Converter');

  const font = await pdfDoc.embedFont(StandardFonts.Helvetica);
  const bold = await pdfDoc.embedFont(StandardFonts.HelveticaBold);
  const [pw, ph] = pageSize === 'letter' ? [612, 792] : [595.28, 841.89];
  const margin = 48;
  const usableW = pw - margin * 2;
  const minY = margin + 16;

  let page = pdfDoc.addPage([pw, ph]);
  let y = ph - margin;

  const ensureSpace = (needed) => {
    if (y - needed < minY) {
      page = pdfDoc.addPage([pw, ph]);
      y = ph - margin;
    }
  };

  const textCol = rgb(0.11, 0.11, 0.13);
  const navy = rgb(0.12, 0.22, 0.39);
  const borderCol = rgb(0.84, 0.86, 0.9);

  for (const b of blocks) {
    if (b.type === 'heading') {
      const sz = b.level === 1 ? 17 : b.level === 2 ? 14 : b.level === 3 ? 12 : 11;
      const lh = sz * 1.38;
      y -= 6;
      const lines = wrapCellLines(b.text, bold, sz, usableW);
      ensureSpace(lines.length * lh + 8);
      for (const ln of lines) {
        page.drawText(ln, { x: margin, y: y - sz, size: sz, font: bold, color: navy });
        y -= lh;
      }
      y -= 4;
    } else if (b.type === 'paragraph' || b.type === 'list') {
      const sz = 10.5;
      const lh = 14.5;
      const indent = b.type === 'list' ? 14 : 0;
      const prefix = b.type === 'list' ? '* ' : '';
      const lines = wrapCellLines(prefix + b.text, font, sz, usableW - indent);
      for (const ln of lines) {
        ensureSpace(lh);
        page.drawText(ln, { x: margin + indent, y: y - sz, size: sz, font, color: textCol });
        y -= lh;
      }
      y -= b.type === 'list' ? 3 : 7;
    } else if (b.type === 'hr') {
      ensureSpace(14);
      page.drawLine({
        start: { x: margin, y: y - 6 },
        end: { x: pw - margin, y: y - 6 },
        thickness: 0.7,
        color: borderCol,
      });
      y -= 14;
    } else if (b.type === 'image') {
      try {
        const embedded = b.mime === 'image/png' ? await pdfDoc.embedPng(b.bytes) : await pdfDoc.embedJpg(b.bytes);
        const scale = Math.min(1, usableW / embedded.width, 320 / embedded.height);
        const w = embedded.width * scale;
        const h = embedded.height * scale;
        ensureSpace(h + 12);
        page.drawImage(embedded, { x: margin, y: y - h, width: w, height: h });
        y -= h + 10;
      } catch {
        // skip unsupported embedded image
      }
    } else if (b.type === 'table' && b.rows.length) {
      const cols = Math.max(1, Math.min(12, Math.max(...b.rows.map((r) => r.length))));
      const cw = usableW / cols;
      const sz = 9;
      const lh = 12;
      for (let rIdx = 0; rIdx < b.rows.length; rIdx++) {
        const row = b.rows[rIdx];
        const f = rIdx === 0 ? bold : font;
        const wrapped = Array.from({ length: cols }, (_, c) => wrapCellLines(row[c] ?? '', f, sz, Math.max(16, cw - 8)));
        const maxL = Math.max(1, ...wrapped.map((l) => l.length));
        const rh = maxL * lh + 8;
        ensureSpace(rh);
        const yBot = y - rh;
        if (rIdx === 0) page.drawRectangle({ x: margin, y: yBot, width: usableW, height: rh, color: navy });
        else if (rIdx % 2 === 1) page.drawRectangle({ x: margin, y: yBot, width: usableW, height: rh, color: rgb(0.96, 0.97, 0.99) });
        for (let c = 0; c < cols; c++) {
          page.drawRectangle({ x: margin + c * cw, y: yBot, width: cw, height: rh, borderColor: borderCol, borderWidth: 0.45 });
          wrapped[c].forEach((ln, li) => {
            page.drawText(ln, {
              x: margin + c * cw + 4,
              y: y - 4 - sz - li * lh + 1,
              size: sz,
              font: f,
              color: rIdx === 0 ? rgb(1, 1, 1) : textCol,
            });
          });
        }
        y -= rh;
      }
      y -= 10;
    }
  }

  const total = pdfDoc.getPageCount();
  for (let i = 0; i < total; i++) {
    const pg = pdfDoc.getPage(i);
    const label = `Page ${i + 1} of ${total}`;
    pg.drawText(label, {
      x: pw - margin - font.widthOfTextAtSize(label, 8),
      y: 18,
      size: 8,
      font,
      color: rgb(0.45, 0.47, 0.5),
    });
  }

  return await pdfDoc.save();
}

// =========================================================================
// 3. HTML -> Structured Blocks (Safe DOMParser, Zero Script Execution)
// =========================================================================
export function parseHtmlToBlocks(htmlStr) {
  const parser = new DOMParser();
  const doc = parser.parseFromString(String(htmlStr || ''), 'text/html');
  doc.querySelectorAll('script, style, noscript, iframe, object, embed').forEach((n) => n.remove());
  const blocks = [];

  function walk(node) {
    for (const child of Array.from(node.childNodes)) {
      if (child.nodeType === 3) {
        const txt = (child.textContent || '').trim();
        if (txt) blocks.push({ type: 'paragraph', text: txt, md: txt });
        continue;
      }
      if (child.nodeType !== 1) continue;
      const tag = child.tagName.toLowerCase();
      if (/^h[1-6]$/.test(tag)) {
        const txt = (child.textContent || '').trim();
        if (txt) blocks.push({ type: 'heading', level: Math.min(4, Number(tag[1])), text: txt, md: `${'#'.repeat(Number(tag[1]))} ${txt}` });
      } else if (tag === 'p' || tag === 'pre' || tag === 'blockquote') {
        const txt = (child.textContent || '').trim();
        if (txt) blocks.push({ type: 'paragraph', text: txt, md: txt });
      } else if (tag === 'li') {
        const txt = (child.textContent || '').trim();
        if (txt) blocks.push({ type: 'list', text: txt, md: `- ${txt}` });
      } else if (tag === 'hr') {
        blocks.push({ type: 'hr' });
      } else if (tag === 'table') {
        const rows = Array.from(child.querySelectorAll('tr')).map((tr) =>
          Array.from(tr.querySelectorAll('th, td')).map((td) => (td.textContent || '').trim())
        );
        if (rows.length) blocks.push({ type: 'table', rows });
      } else {
        walk(child);
      }
    }
  }
  walk(doc.body || doc.documentElement);
  return blocks;
}

// =========================================================================
// 4. PDF -> Editable Word (.docx) & Multi-Sheet Excel (.xlsx)
// =========================================================================
export async function extractPdfLayout(pdfBytes) {
  const pdfjsLib = await loadPdfJs();
  const doc = await pdfjsLib.getDocument({ data: pdfBytes.slice() }).promise;
  const pages = [];

  for (let p = 1; p <= doc.numPages; p++) {
    const page = await doc.getPage(p);
    const tc = await page.getTextContent();
    const items = tc.items
      .filter((it) => it.str && it.str.trim().length > 0)
      .map((it) => ({
        str: it.str,
        x: it.transform?.[4] ?? 0,
        y: it.transform?.[5] ?? 0,
        w: it.width || it.str.length * 5,
        h: Math.abs(it.height || it.transform?.[0] || 10),
      }));

    // Group items into visual lines by Y descending (within ~4pt tolerance)
    items.sort((a, b) => b.y - a.y || a.x - b.x);
    const lines = [];
    for (const it of items) {
      const tol = Math.max(3.5, it.h * 0.45);
      const existing = lines.find((ln) => Math.abs(ln.y - it.y) <= tol);
      if (existing) existing.items.push(it);
      else lines.push({ y: it.y, h: it.h, items: [it] });
    }
    lines.sort((a, b) => b.y - a.y);

    const parsedLines = lines.map((ln) => {
      ln.items.sort((a, b) => a.x - b.x);
      const cells = [];
      let curCell = '';
      let prevEnd = null;
      const avgChar = Math.max(4, ln.h * 0.5);

      for (const it of ln.items) {
        if (prevEnd !== null && it.x - prevEnd > avgChar * 2.4) {
          cells.push(curCell.trim());
          curCell = it.str;
        } else {
          const needSpace = prevEnd !== null && it.x - prevEnd > avgChar * 0.35 && !curCell.endsWith(' ') && !it.str.startsWith(' ');
          curCell += (needSpace ? ' ' : '') + it.str;
        }
        prevEnd = it.x + it.w;
      }
      if (curCell.trim()) cells.push(curCell.trim());
      return {
        y: ln.y,
        h: ln.h,
        text: cells.join(' '),
        cells,
      };
    });

    pages.push({ pageNum: p, lines: parsedLines });
  }

  return pages;
}

export async function pdfPagesToDocxBlob(pages) {
  const JSZip = await ensureJsZip();
  const zip = new JSZip();

  // Compute median font height to detect headings
  const allHeights = pages.flatMap((p) => p.lines.map((l) => l.h)).sort((a, b) => a - b);
  const medH = allHeights.length ? allHeights[Math.floor(allHeights.length / 2)] : 10.5;

  const pXml = [];
  pages.forEach((pg, pIdx) => {
    if (pIdx > 0) {
      pXml.push('<w:p><w:r><w:br w:type="page"/></w:r></w:p>');
    }
    for (const ln of pg.lines) {
      const isHeading = ln.h >= medH * 1.25 && ln.text.length < 140;
      if (isHeading) {
        pXml.push(
          `<w:p><w:pPr><w:pStyle w:val="Heading2"/></w:pPr><w:r><w:rPr><w:b/></w:rPr><w:t xml:space="preserve">${escXml(ln.text)}</w:t></w:r></w:p>`
        );
      } else {
        pXml.push(`<w:p><w:r><w:t xml:space="preserve">${escXml(ln.text)}</w:t></w:r></w:p>`);
      }
    }
  });

  if (!pXml.length) {
    pXml.push('<w:p><w:r><w:t>(No extractable text found — run OCR Studio first for scanned PDFs.)</w:t></w:r></w:p>');
  }

  zip.file(
    '[Content_Types].xml',
    '<?xml version="1.0" encoding="UTF-8" standalone="yes"?>' +
      '<Types xmlns="http://schemas.openxmlformats.org/package/2006/content-types">' +
      '<Default Extension="rels" ContentType="application/vnd.openxmlformats-package.relationships+xml"/>' +
      '<Default Extension="xml" ContentType="application/xml"/>' +
      '<Override PartName="/word/document.xml" ContentType="application/vnd.openxmlformats-officedocument.wordprocessingml.document.main+xml"/>' +
      '<Override PartName="/word/styles.xml" ContentType="application/vnd.openxmlformats-officedocument.wordprocessingml.styles+xml"/>' +
      '</Types>'
  );

  zip.file(
    '_rels/.rels',
    '<?xml version="1.0" encoding="UTF-8" standalone="yes"?>' +
      '<Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships">' +
      '<Relationship Id="rId1" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/officeDocument" Target="word/document.xml"/>' +
      '</Relationships>'
  );

  zip.file(
    'word/_rels/document.xml.rels',
    '<?xml version="1.0" encoding="UTF-8" standalone="yes"?>' +
      '<Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships">' +
      '<Relationship Id="rId1" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/styles" Target="styles.xml"/>' +
      '</Relationships>'
  );

  zip.file(
    'word/styles.xml',
    '<?xml version="1.0" encoding="UTF-8" standalone="yes"?>' +
      '<w:styles xmlns:w="http://schemas.openxmlformats.org/wordprocessingml/2006/main">' +
      '<w:style w:type="paragraph" w:default="1" w:styleId="Normal"><w:name w:val="Normal"/><w:rPr><w:rFonts w:ascii="Calibri" w:hAnsi="Calibri"/><w:sz w:val="22"/></w:rPr></w:style>' +
      '<w:style w:type="paragraph" w:styleId="Heading2"><w:name w:val="heading 2"/><w:basedOn w:val="Normal"/><w:rPr><w:b/><w:color w:val="1F3864"/><w:sz w:val="28"/></w:rPr></w:style>' +
      '</w:styles>'
  );

  zip.file(
    'word/document.xml',
    '<?xml version="1.0" encoding="UTF-8" standalone="yes"?>' +
      '<w:document xmlns:w="http://schemas.openxmlformats.org/wordprocessingml/2006/main">' +
      `<w:body>${pXml.join('')}<w:sectPr/></w:body></w:document>`
  );

  return await zip.generateAsync({
    type: 'blob',
    mimeType: 'application/vnd.openxmlformats-officedocument.wordprocessingml.document',
  });
}

export async function pdfPagesToXlsxBlob(pages) {
  const JSZip = await ensureJsZip();
  const zip = new JSZip();

  const sheetList = pages.map((pg) => {
    const rows = pg.lines.map((ln) => ln.cells);
    const maxCols = Math.max(1, ...rows.map((r) => r.length));
    const maxRows = Math.max(1, rows.length);
    const colWidths = Array.from({ length: maxCols }, (_, c) => {
      let best = 10;
      for (let r = 0; r < Math.min(rows.length, 150); r++) {
        const len = String(rows[r]?.[c] ?? '').length;
        if (len > best) best = len;
      }
      return Math.min(44, best + 3);
    });
    const colsXml = colWidths.map((w, i) => `<col min="${i + 1}" max="${i + 1}" width="${w}" customWidth="1"/>`).join('');
    const rowXml = rows
      .map((row, rIdx) => {
        const rNum = rIdx + 1;
        const cells = row
          .map((val, cIdx) => {
            const ref = `${colLetter(cIdx + 1)}${rNum}`;
            const trimmed = String(val ?? '').trim();
            if (!trimmed) return '';
            const num = Number(trimmed.replace(/,/g, ''));
            if (/^-?\d+(\.\d+)?$/.test(trimmed.replace(/,/g, '')) && Number.isFinite(num) && trimmed.length < 15) {
              return `<c r="${ref}"${rIdx === 0 ? ' s="1"' : ''}><v>${num}</v></c>`;
            }
            return `<c r="${ref}" t="inlineStr"${rIdx === 0 ? ' s="1"' : ''}><is><t xml:space="preserve">${escXml(trimmed)}</t></is></c>`;
          })
          .join('');
        return `<row r="${rNum}">${cells}</row>`;
      })
      .join('');

    const xml =
      '<?xml version="1.0" encoding="UTF-8" standalone="yes"?>' +
      '<worksheet xmlns="http://schemas.openxmlformats.org/spreadsheetml/2006/main">' +
      `<dimension ref="A1:${colLetter(maxCols)}${maxRows}"/>` +
      `<cols>${colsXml}</cols><sheetData>${rowXml}</sheetData></worksheet>`;

    return { name: `Page ${pg.pageNum}`, xml };
  });

  if (!sheetList.length) {
    sheetList.push({
      name: 'Page 1',
      xml: '<?xml version="1.0" encoding="UTF-8" standalone="yes"?><worksheet xmlns="http://schemas.openxmlformats.org/spreadsheetml/2006/main"><sheetData><row r="1"><c r="A1" t="inlineStr"><is><t>No text extracted</t></is></c></row></sheetData></worksheet>',
    });
  }

  zip.file(
    '[Content_Types].xml',
    '<?xml version="1.0" encoding="UTF-8" standalone="yes"?>' +
      '<Types xmlns="http://schemas.openxmlformats.org/package/2006/content-types">' +
      '<Default Extension="rels" ContentType="application/vnd.openxmlformats-package.relationships+xml"/>' +
      '<Default Extension="xml" ContentType="application/xml"/>' +
      '<Override PartName="/xl/workbook.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.sheet.main+xml"/>' +
      '<Override PartName="/xl/styles.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.styles+xml"/>' +
      sheetList
        .map(
          (_, i) =>
            `<Override PartName="/xl/worksheets/sheet${i + 1}.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.worksheet+xml"/>`
        )
        .join('') +
      '</Types>'
  );
  zip.file(
    '_rels/.rels',
    '<?xml version="1.0" encoding="UTF-8" standalone="yes"?>' +
      '<Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships">' +
      '<Relationship Id="rId1" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/officeDocument" Target="xl/workbook.xml"/>' +
      '</Relationships>'
  );
  zip.file(
    'xl/workbook.xml',
    '<?xml version="1.0" encoding="UTF-8" standalone="yes"?>' +
      '<workbook xmlns="http://schemas.openxmlformats.org/spreadsheetml/2006/main" xmlns:r="http://schemas.openxmlformats.org/officeDocument/2006/relationships">' +
      '<sheets>' +
      sheetList.map((s, i) => `<sheet name="${escXml(s.name)}" sheetId="${i + 1}" r:id="rId${i + 1}"/>`).join('') +
      '</sheets></workbook>'
  );
  zip.file(
    'xl/_rels/workbook.xml.rels',
    '<?xml version="1.0" encoding="UTF-8" standalone="yes"?>' +
      '<Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships">' +
      sheetList
        .map(
          (_, i) =>
            `<Relationship Id="rId${i + 1}" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/worksheet" Target="worksheets/sheet${i + 1}.xml"/>`
        )
        .join('') +
      `<Relationship Id="rId${sheetList.length + 1}" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/styles" Target="styles.xml"/>` +
      '</Relationships>'
  );
  zip.file(
    'xl/styles.xml',
    '<?xml version="1.0" encoding="UTF-8" standalone="yes"?>' +
      '<styleSheet xmlns="http://schemas.openxmlformats.org/spreadsheetml/2006/main">' +
      '<fonts count="2"><font><sz val="10"/><name val="Arial"/></font><font><b/><sz val="10"/><color rgb="FFFFFFFF"/><name val="Arial"/></font></fonts>' +
      '<fills count="3"><fill><patternFill patternType="none"/></fill><fill><patternFill patternType="gray125"/></fill><fill><patternFill patternType="solid"><fgColor rgb="FF1F3864"/><bgColor indexed="64"/></patternFill></fill></fills>' +
      '<borders count="1"><border><left/><right/><top/><bottom/><diagonal/></border></borders>' +
      '<cellStyleXfs count="1"><xf numFmtId="0" fontId="0" fillId="0" borderId="0"/></cellStyleXfs>' +
      '<cellXfs count="2"><xf numFmtId="0" fontId="0" fillId="0" borderId="0" xfId="0"/><xf numFmtId="0" fontId="1" fillId="2" borderId="0" xfId="0" applyFont="1" applyFill="1"/></cellXfs>' +
      '</styleSheet>'
  );
  sheetList.forEach((s, i) => zip.file(`xl/worksheets/sheet${i + 1}.xml`, s.xml));

  return await zip.generateAsync({
    type: 'blob',
    mimeType: 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet',
  });
}

// Clean Unicode Print-to-PDF popup helper
function openPrintView(title, bodyHtml, landscape = false) {
  const win = window.open('', '_blank', 'width=960,height=720');
  if (!win) {
    showToast('Allow popups to use Print / Save Unicode PDF');
    return;
  }
  win.document.open();
  win.document.write(`<!DOCTYPE html><html><head><meta charset="utf-8"/><title>${escHtml(title)}</title>
  <style>
    @page { size: ${landscape ? 'A4 landscape' : 'A4 portrait'}; margin: 14mm; }
    body { font-family: -apple-system, BlinkMacSystemFont, Inter, "Segoe UI", sans-serif; color: #1d1d1f; font-size: 11pt; line-height: 1.5; margin: 0; }
    h1, h2, h3 { color: #1f3864; page-break-after: avoid; }
    table { width: 100%; border-collapse: collapse; margin: 10px 0 18px; font-size: 9pt; }
    th { background: #1f3864; color: #fff; text-align: left; padding: 6px 8px; border: 1px solid #1f3864; }
    td { padding: 5px 8px; border: 1px solid #d4d8e1; vertical-align: top; }
    tr:nth-child(even) td { background: #f6f8fb; }
    .sheet-title { font-size: 13pt; font-weight: 700; color: #1f3864; margin: 14px 0 6px; page-break-before: auto; }
  </style></head><body>${bodyHtml}</body></html>`);
  win.document.close();
  setTimeout(() => win.print(), 250);
}

// =========================================================================
// UI Mount inside #pdf-pane-office
// =========================================================================
function buildOfficeHtml() {
  return `
<div id="pdf-pane-office" class="dev-stack hidden">
  <div class="panel-elevated">
    <div class="toolbar-row" style="margin-bottom:12px;">
      <div>
        <h2 class="panel-title" style="margin:0;">Local Office &amp; Format Converter</h2>
        <div class="grid-meta">100% browser-local conversion — Excel, Word, HTML &amp; PDF stay in RAM with zero uploads.</div>
      </div>
      <div class="segmented" id="off-mode-bar" style="width:100%;flex-wrap:wrap;gap:4px;margin-top:8px;">
        <button type="button" class="active" data-off-mode="excel">Excel → PDF</button>
        <button type="button" data-off-mode="word">Word (.docx) → PDF</button>
        <button type="button" data-off-mode="pdf2off">PDF → Word / Excel</button>
        <button type="button" data-off-mode="html">HTML → PDF</button>
        ${buildExtraOfficeButtonsHtml()}
      </div>
    </div>

    <!-- MODE 1: Excel / CSV -> PDF -->
    <div id="off-pane-excel">
      <div class="inv-grid-3" style="margin-bottom:12px;">
        <div>
          <label class="field-label" for="off-xl-file">Spreadsheet (.xlsx, .xls, .csv)</label>
          <input id="off-xl-file" class="input" type="file" accept=".xlsx,.xls,.csv,.tsv,application/vnd.openxmlformats-officedocument.spreadsheetml.sheet,application/vnd.ms-excel" />
        </div>
        <div>
          <label class="field-label" for="off-xl-orient">Page Orientation &amp; Size</label>
          <div style="display:flex;gap:6px;">
            <select id="off-xl-size" class="select">
              <option value="a4" selected>A4</option>
              <option value="letter">US Letter</option>
            </select>
            <select id="off-xl-orient" class="select">
              <option value="auto" selected>Auto</option>
              <option value="landscape">Landscape</option>
              <option value="portrait">Portrait</option>
            </select>
          </div>
        </div>
        <div>
          <label class="field-label" for="off-xl-font">Table Density</label>
          <select id="off-xl-font" class="select">
            <option value="7.5">Compact (7.5 pt)</option>
            <option value="8.5" selected>Balanced (8.5 pt)</option>
            <option value="10">Large (10 pt)</option>
          </select>
        </div>
      </div>

      <div style="display:flex;gap:14px;flex-wrap:wrap;align-items:center;margin-bottom:12px;font-size:13px;">
        <label style="display:inline-flex;align-items:center;gap:6px;cursor:pointer;"><input id="off-xl-hdr" type="checkbox" checked /> Repeat header row</label>
        <label style="display:inline-flex;align-items:center;gap:6px;cursor:pointer;"><input id="off-xl-zebra" type="checkbox" checked /> Zebra rows</label>
        <label style="display:inline-flex;align-items:center;gap:6px;cursor:pointer;"><input id="off-xl-pgnum" type="checkbox" checked /> Page numbers</label>
        <button type="button" id="off-xl-demo" class="btn btn-ghost btn-sm">Load Sample Budget</button>
      </div>

      <div id="off-xl-sheets" style="display:flex;gap:8px;flex-wrap:wrap;margin-bottom:12px;"></div>

      <div style="display:flex;gap:8px;flex-wrap:wrap;margin-bottom:12px;">
        <button type="button" id="off-xl-pdf" class="btn btn-primary btn-sm" disabled>Download Vector PDF</button>
        <button type="button" id="off-xl-print" class="btn btn-secondary btn-sm" disabled>Print / Unicode PDF</button>
        <button type="button" id="off-xl-csv" class="btn btn-ghost btn-sm" disabled>Export .csv</button>
        <button type="button" id="off-xl-json" class="btn btn-ghost btn-sm" disabled>Export .json</button>
      </div>

      <div id="off-xl-preview" class="code-pre" style="min-height:140px;max-height:320px;overflow:auto;font-family:inherit;white-space:normal;">Drop or choose an .xlsx, .xls, or .csv spreadsheet to preview sheets and convert to PDF locally…</div>
    </div>

    <!-- MODE 2: Word (.docx) -> PDF / Markdown -->
    <div id="off-pane-word" class="hidden">
      <div class="inv-grid-2" style="margin-bottom:12px;">
        <div>
          <label class="field-label" for="off-doc-file">Word Document (.docx)</label>
          <input id="off-doc-file" class="input" type="file" accept=".docx,application/vnd.openxmlformats-officedocument.wordprocessingml.document" />
        </div>
        <div>
          <label class="field-label" for="off-doc-size">Page Size</label>
          <select id="off-doc-size" class="select">
            <option value="a4" selected>A4 (210 × 297 mm)</option>
            <option value="letter">US Letter (8.5 × 11 in)</option>
          </select>
        </div>
      </div>
      <div style="display:flex;gap:8px;flex-wrap:wrap;margin-bottom:12px;">
        <button type="button" id="off-doc-pdf" class="btn btn-primary btn-sm" disabled>Download Vector PDF</button>
        <button type="button" id="off-doc-print" class="btn btn-secondary btn-sm" disabled>Print / Unicode PDF</button>
        <button type="button" id="off-doc-md" class="btn btn-ghost btn-sm" disabled>Export Markdown (.md)</button>
        <button type="button" id="off-doc-txt" class="btn btn-ghost btn-sm" disabled>Export Text (.txt)</button>
      </div>
      <div id="off-doc-preview" class="code-pre" style="min-height:140px;max-height:320px;overflow:auto;font-family:inherit;white-space:normal;">Choose a Word .docx file to extract headings, lists, tables &amp; embedded images into a clean PDF locally…</div>
    </div>

    <!-- MODE 3: PDF -> Word (.docx) / Excel (.xlsx) -->
    <div id="off-pane-pdf2off" class="hidden">
      <div class="field">
        <label class="field-label" for="off-p2o-file">Choose PDF (or automatically uses PDF from Organize tab)</label>
        <input id="off-p2o-file" class="input" type="file" accept="application/pdf,.pdf" />
      </div>
      <div style="display:flex;gap:8px;flex-wrap:wrap;margin-bottom:12px;">
        <button type="button" id="off-p2o-docx" class="btn btn-primary btn-sm" disabled>Export Editable Word (.docx)</button>
        <button type="button" id="off-p2o-xlsx" class="btn btn-secondary btn-sm" disabled>Export Excel Table (.xlsx)</button>
      </div>
      <div id="off-p2o-status" class="hash-box">Reconstructs editable paragraphs (.docx) and X/Y-aligned table columns (.xlsx) directly from PDF text layers in RAM. (For scanned image PDFs, run OCR Studio first.)</div>
    </div>

    <!-- MODE 4: HTML -> PDF -->
    <div id="off-pane-html" class="hidden">
      <div class="inv-grid-2" style="margin-bottom:10px;">
        <div>
          <label class="field-label" for="off-html-file">Load .html File (optional)</label>
          <input id="off-html-file" class="input" type="file" accept=".html,.htm,text/html" />
        </div>
        <div>
          <label class="field-label" for="off-html-size">Page Size</label>
          <select id="off-html-size" class="select">
            <option value="a4" selected>A4</option>
            <option value="letter">US Letter</option>
          </select>
        </div>
      </div>
      <div style="display:flex;gap:8px;flex-wrap:wrap;margin-bottom:10px;">
        <button type="button" id="off-html-pdf" class="btn btn-primary btn-sm">Download Vector PDF</button>
        <button type="button" id="off-html-print" class="btn btn-secondary btn-sm">Print / Save Rich Styled PDF</button>
      </div>
      <div class="two-col-io">
        <div>
          <label class="field-label" for="off-html-in">HTML Markup</label>
          <textarea id="off-html-in" class="code-area" style="min-height:220px;" spellcheck="false"><h1>Quarterly Summary Report</h1>
<p>Generated 100% locally inside Sac-Norad with zero uploads.</p>
<table>
  <tr><th>Department</th><th>Budget (EUR)</th><th>Status</th></tr>
  <tr><td>Research &amp; Lab</td><td>24,500</td><td>Approved</td></tr>
  <tr><td>Infrastructure</td><td>12,800</td><td>On Track</td></tr>
</table></textarea>
        </div>
        <div>
          <span class="field-label">Sandboxed Live Preview (Scripts Blocked)</span>
          <iframe id="off-html-frame" sandbox="" style="width:100%;height:220px;border:1px solid var(--border);border-radius:12px;background:#fff;"></iframe>
        </div>
      </div>
    </div>

    ${buildExtraOfficePanesHtml()}

    <!-- Shared RAM Chaining Strip after any PDF conversion -->
    <div id="off-chain-bar" class="hidden" style="margin-top:14px;padding-top:12px;border-top:1px solid var(--border);display:flex;gap:8px;flex-wrap:wrap;align-items:center;">
      <span id="off-chain-label" class="badge badge-success">✓ PDF Ready in RAM</span>
      <button type="button" id="off-chain-compress" class="btn btn-secondary btn-sm">Compress (&lt;2 MB) →</button>
      <button type="button" id="off-chain-sign" class="btn btn-secondary btn-sm">Sign &amp; Fill →</button>
      <button type="button" id="off-chain-redact" class="btn btn-secondary btn-sm">Redact →</button>
      <button type="button" id="off-chain-vault" class="btn btn-secondary btn-sm">Encrypt in Vault →</button>
    </div>
  </div>
</div>`;
}

export function initOfficeConverter(getSharedDoc, onOpenOfficeTab) {
  const host = document.getElementById('pdf-pro-host');
  if (!host) return null;
  host.insertAdjacentHTML('beforeend', buildOfficeHtml());

  const panes = {
    excel: document.getElementById('off-pane-excel'),
    word: document.getElementById('off-pane-word'),
    pdf2off: document.getElementById('off-pane-pdf2off'),
    html: document.getElementById('off-pane-html'),
  };
  let extraApi = null;

  let xlSheets = [];
  let xlSelected = new Set();
  let xlName = 'spreadsheet';
  let docBlocks = [];
  let docName = 'document';
  let p2oDoc = null; // { name, bytes }
  let lastPdf = null; // { blob, filename }

  const chainBar = document.getElementById('off-chain-bar');
  const chainLabel = document.getElementById('off-chain-label');

  function setLastPdf(bytes, filename) {
    const blob = new Blob([bytes], { type: 'application/pdf' });
    lastPdf = { blob, filename };
    chainLabel.textContent = `✓ ${filename} (${formatBytes(blob.size)})`;
    chainBar.classList.remove('hidden');
  }

  function setMode(mode) {
    document.querySelectorAll('#off-mode-bar [data-off-mode]').forEach((b) => {
      b.classList.toggle('active', b.dataset.offMode === mode);
    });
    Object.entries(panes).forEach(([k, el]) => el?.classList.toggle('hidden', k !== mode));
    if (mode === 'pdf2off' && !p2oDoc && typeof getSharedDoc === 'function') {
      const shared = getSharedDoc();
      if (shared) {
        p2oDoc = shared;
        document.getElementById('off-p2o-docx').disabled = false;
        document.getElementById('off-p2o-xlsx').disabled = false;
        document.getElementById('off-p2o-status').textContent = `Ready: ${shared.name} (${formatBytes(shared.bytes.byteLength)})`;
      }
    }
  }

  document.querySelectorAll('#off-mode-bar [data-off-mode]').forEach((btn) => {
    btn.addEventListener('click', () => setMode(btn.dataset.offMode));
  });

  // ---- Chain buttons ----
  const bindChain = (id, targetRoute, extraOpts = {}) => {
    document.getElementById(id)?.addEventListener('click', () => {
      if (!lastPdf) return;
      const pdfFile = new File([lastPdf.blob], lastPdf.filename, { type: 'application/pdf' });
      handoffFile(targetRoute, pdfFile, 'office-converter', extraOpts);
    });
  };
  bindChain('off-chain-compress', 'compress-studio', { tab: 'pdf' });
  bindChain('off-chain-sign', 'pdf-sign');
  bindChain('off-chain-redact', 'redact-studio');
  bindChain('off-chain-vault', 'file-vault', { tab: 'lock' });

  // ---- MODE 1: Excel / CSV -> PDF ----
  const xlFile = document.getElementById('off-xl-file');
  const xlSheetsEl = document.getElementById('off-xl-sheets');
  const xlPreview = document.getElementById('off-xl-preview');
  const xlPdfBtn = document.getElementById('off-xl-pdf');
  const xlPrintBtn = document.getElementById('off-xl-print');
  const xlCsvBtn = document.getElementById('off-xl-csv');
  const xlJsonBtn = document.getElementById('off-xl-json');

  function renderXlPreview() {
    xlSheetsEl.innerHTML = '';
    xlSheets.forEach((s, i) => {
      const lbl = document.createElement('label');
      lbl.className = 'badge badge-neutral';
      lbl.style.cssText = 'cursor:pointer;display:inline-flex;align-items:center;gap:5px;padding:5px 10px;';
      lbl.innerHTML = `<input type="checkbox" ${xlSelected.has(i) ? 'checked' : ''} /> ${escHtml(s.name)} (${s.rows.length}×${Math.max(1, ...(s.rows.map((r) => r.length)))})`;
      lbl.querySelector('input').addEventListener('change', (e) => {
        if (e.target.checked) xlSelected.add(i);
        else xlSelected.delete(i);
        xlPdfBtn.disabled = xlSelected.size === 0;
        xlPrintBtn.disabled = xlSelected.size === 0;
      });
      xlSheetsEl.appendChild(lbl);
    });

    const first = xlSheets.find((_, i) => xlSelected.has(i)) || xlSheets[0];
    if (!first) {
      xlPreview.textContent = 'No rows found in spreadsheet.';
      return;
    }
    const maxR = Math.min(first.rows.length, 40);
    const maxC = Math.min(14, Math.max(1, ...first.rows.slice(0, maxR).map((r) => r.length)));
    const head = first.rows[0] || [];
    const body = first.rows.slice(1, maxR);
    xlPreview.innerHTML =
      `<table style="width:100%;border-collapse:collapse;font-size:12px;"><thead><tr>` +
      Array.from({ length: maxC }, (_, c) => `<th style="text-align:left;padding:5px 7px;background:var(--bg-subtle);border-bottom:1px solid var(--border);">${escHtml(head[c] ?? '')}</th>`).join('') +
      `</tr></thead><tbody>` +
      body
        .map(
          (r) =>
            `<tr>` +
            Array.from({ length: maxC }, (_, c) => `<td style="padding:4px 7px;border-bottom:1px solid var(--border);">${escHtml(r[c] ?? '')}</td>`).join('') +
            `</tr>`
        )
        .join('') +
      `</tbody></table>` +
      (first.rows.length > maxR ? `<div class="grid-meta" style="margin-top:8px;">Showing first ${maxR} of ${first.rows.length} rows — all rows included in export.</div>` : '');
  }

  async function loadSpreadsheet(file) {
    try {
      showToast(`Reading ${file.name} locally…`);
      xlSheets = await parseSpreadsheetFile(file);
      xlName = sanitizeFilename(stripExtension(file.name), 'spreadsheet');
      xlSelected = new Set(xlSheets.map((_, i) => i));
      const ok = xlSheets.length > 0;
      xlPdfBtn.disabled = xlPrintBtn.disabled = xlCsvBtn.disabled = xlJsonBtn.disabled = !ok;
      renderXlPreview();
      showToast(`Loaded ${xlSheets.length} sheet${xlSheets.length === 1 ? '' : 's'} locally`);
    } catch (err) {
      showToast(`Could not read spreadsheet: ${err?.message || err}`);
    }
  }

  xlFile.addEventListener('change', async () => {
    const f = xlFile.files?.[0];
    if (f) await loadSpreadsheet(f);
  });

  document.getElementById('off-xl-demo').addEventListener('click', () => {
    xlSheets = [
      {
        name: 'Q4 Budget',
        rows: [
          ['Category', 'Department', 'Q3 Actual (EUR)', 'Q4 Plan (EUR)', 'Variance', 'Owner'],
          ['Cloud Hosting', 'Engineering', '0', '0', '0%', 'Local-First'],
          ['Lab Instruments', 'R&D Materials', '14,200', '16,500', '+16.2%', 'A. Lindholm'],
          ['Open-Source Grants', 'Community', '4,500', '6,000', '+33.3%', 'S. Norad'],
          ['Travel & Conferences', 'Academic', '3,100', '2,800', '-9.7%', 'M. Korhonen'],
          ['Total', 'All Units', '21,800', '25,300', '+16.1%', 'Approved'],
        ],
      },
    ];
    xlName = 'sample-budget';
    xlSelected = new Set([0]);
    xlPdfBtn.disabled = xlPrintBtn.disabled = xlCsvBtn.disabled = xlJsonBtn.disabled = false;
    renderXlPreview();
    showToast('Loaded sample budget spreadsheet');
  });

  xlPdfBtn.addEventListener('click', async () => {
    const chosen = xlSheets.filter((_, i) => xlSelected.has(i));
    if (!chosen.length) return;
    xlPdfBtn.disabled = true;
    try {
      const allTxt = chosen.flatMap((s) => s.rows.flat()).join(' ');
      const bytes = await sheetsToPdfBytes(chosen, {
        pageSize: document.getElementById('off-xl-size').value,
        orientation: document.getElementById('off-xl-orient').value,
        fontSize: Number(document.getElementById('off-xl-font').value) || 8.5,
        repeatHeader: document.getElementById('off-xl-hdr').checked,
        zebra: document.getElementById('off-xl-zebra').checked,
        pageNumbers: document.getElementById('off-xl-pgnum').checked,
        docTitle: xlName,
      });
      const outName = `${xlName}.pdf`;
      setLastPdf(bytes, outName);
      downloadBlob(lastPdf.blob, outName);
      trackEvent('office_excel_to_pdf', { sheets: chosen.length });
      showToast(
        hasNonWinAnsi(allTxt)
          ? 'Exported PDF (tip: use Print / Unicode PDF for non-Latin scripts)'
          : `Exported ${outName} locally`
      );
    } catch (err) {
      showToast(`Excel → PDF failed: ${err?.message || err}`);
    } finally {
      xlPdfBtn.disabled = false;
    }
  });

  xlPrintBtn.addEventListener('click', () => {
    const chosen = xlSheets.filter((_, i) => xlSelected.has(i));
    if (!chosen.length) return;
    const html = chosen
      .map((s) => {
        const hdr = (s.rows[0] || []).map((c) => `<th>${escHtml(c)}</th>`).join('');
        const body = s.rows
          .slice(1)
          .map((r) => `<tr>${r.map((c) => `<td>${escHtml(c)}</td>`).join('')}</tr>`)
          .join('');
        return `<div class="sheet-title">${escHtml(s.name)}</div><table><thead><tr>${hdr}</tr></thead><tbody>${body}</tbody></table>`;
      })
      .join('');
    const maxCols = Math.max(...chosen.flatMap((s) => s.rows.map((r) => r.length)), 1);
    const orient = document.getElementById('off-xl-orient').value;
    openPrintView(xlName, html, orient === 'landscape' || (orient === 'auto' && maxCols >= 6));
  });

  xlCsvBtn.addEventListener('click', () => {
    const s = xlSheets.find((_, i) => xlSelected.has(i)) || xlSheets[0];
    if (!s) return;
    const csv = s.rows.map((r) => r.map((c) => `"${String(c ?? '').replace(/"/g, '""')}"`).join(',')).join('\n');
    downloadBlob(new Blob([csv], { type: 'text/csv;charset=utf-8' }), `${xlName}.csv`);
  });

  xlJsonBtn.addEventListener('click', () => {
    if (!xlSheets.length) return;
    const obj = {};
    for (const s of xlSheets) {
      const hdr = s.rows[0] || [];
      obj[s.name] = s.rows.slice(1).map((r) => {
        const rec = {};
        hdr.forEach((h, i) => {
          rec[h || `col_${i + 1}`] = r[i] ?? '';
        });
        return rec;
      });
    }
    downloadBlob(new Blob([JSON.stringify(obj, null, 2)], { type: 'application/json' }), `${xlName}.json`);
  });

  // ---- MODE 2: Word (.docx) -> PDF / Markdown / Text ----
  const docFile = document.getElementById('off-doc-file');
  const docPreview = document.getElementById('off-doc-preview');
  const docPdfBtn = document.getElementById('off-doc-pdf');
  const docPrintBtn = document.getElementById('off-doc-print');
  const docMdBtn = document.getElementById('off-doc-md');
  const docTxtBtn = document.getElementById('off-doc-txt');

  async function loadDocx(file) {
    try {
      docBlocks = await parseDocxToBlocks(file);
      docName = sanitizeFilename(stripExtension(file.name), 'document');
      const ok = docBlocks.length > 0;
      docPdfBtn.disabled = docPrintBtn.disabled = docMdBtn.disabled = docTxtBtn.disabled = !ok;
      docPreview.innerHTML = ok ? blocksToHtmlPreview(docBlocks) : 'No text or tables detected in .docx.';
      showToast(`Parsed ${docBlocks.length} blocks from ${file.name}`);
    } catch (err) {
      showToast(`Could not read .docx: ${err?.message || err}`);
    }
  }

  docFile.addEventListener('change', async () => {
    const f = docFile.files?.[0];
    if (f) await loadDocx(f);
  });

  docPdfBtn.addEventListener('click', async () => {
    if (!docBlocks.length) return;
    docPdfBtn.disabled = true;
    try {
      const bytes = await blocksToPdfBytes(docBlocks, {
        pageSize: document.getElementById('off-doc-size').value,
        docTitle: docName,
      });
      const outName = `${docName}.pdf`;
      setLastPdf(bytes, outName);
      downloadBlob(lastPdf.blob, outName);
      trackEvent('office_docx_to_pdf');
      showToast(`Exported ${outName} locally`);
    } catch (err) {
      showToast(`Word → PDF failed: ${err?.message || err}`);
    } finally {
      docPdfBtn.disabled = false;
    }
  });

  docPrintBtn.addEventListener('click', () => {
    if (docBlocks.length) openPrintView(docName, blocksToHtmlPreview(docBlocks), false);
  });
  docMdBtn.addEventListener('click', () => {
    if (docBlocks.length) downloadBlob(new Blob([blocksToMarkdown(docBlocks)], { type: 'text/markdown' }), `${docName}.md`);
  });
  docTxtBtn.addEventListener('click', () => {
    if (docBlocks.length) downloadBlob(new Blob([blocksToPlainText(docBlocks)], { type: 'text/plain' }), `${docName}.txt`);
  });

  // ---- MODE 3: PDF -> Word (.docx) / Excel (.xlsx) ----
  const p2oFile = document.getElementById('off-p2o-file');
  const p2oDocxBtn = document.getElementById('off-p2o-docx');
  const p2oXlsxBtn = document.getElementById('off-p2o-xlsx');
  const p2oStatus = document.getElementById('off-p2o-status');

  async function loadPdfForExtract(file) {
    p2oDoc = { name: file.name, bytes: new Uint8Array(await file.arrayBuffer()) };
    p2oDocxBtn.disabled = p2oXlsxBtn.disabled = false;
    p2oStatus.textContent = `Ready: ${file.name} (${formatBytes(file.size)}) — choose Word (.docx) or Excel (.xlsx).`;
  }

  p2oFile.addEventListener('change', async () => {
    const f = p2oFile.files?.[0];
    if (f) await loadPdfForExtract(f);
  });

  p2oDocxBtn.addEventListener('click', async () => {
    if (!p2oDoc) return;
    p2oDocxBtn.disabled = true;
    p2oStatus.textContent = 'Extracting layout & building .docx locally…';
    try {
      const pages = await extractPdfLayout(p2oDoc.bytes);
      const blob = await pdfPagesToDocxBlob(pages);
      const outName = `${sanitizeFilename(stripExtension(p2oDoc.name), 'document')}.docx`;
      downloadBlob(blob, outName);
      p2oStatus.textContent = `✓ Exported ${outName} (${pages.length} page${pages.length === 1 ? '' : 's'}, ${formatBytes(blob.size)})`;
      trackEvent('office_pdf_to_docx');
    } catch (err) {
      p2oStatus.textContent = `✕ Failed: ${err?.message || err}`;
    } finally {
      p2oDocxBtn.disabled = false;
    }
  });

  p2oXlsxBtn.addEventListener('click', async () => {
    if (!p2oDoc) return;
    p2oXlsxBtn.disabled = true;
    p2oStatus.textContent = 'Detecting table rows/columns & building .xlsx locally…';
    try {
      const pages = await extractPdfLayout(p2oDoc.bytes);
      const blob = await pdfPagesToXlsxBlob(pages);
      const outName = `${sanitizeFilename(stripExtension(p2oDoc.name), 'tables')}.xlsx`;
      downloadBlob(blob, outName);
      p2oStatus.textContent = `✓ Exported ${outName} (${pages.length} sheet${pages.length === 1 ? '' : 's'}, ${formatBytes(blob.size)})`;
      trackEvent('office_pdf_to_xlsx');
    } catch (err) {
      p2oStatus.textContent = `✕ Failed: ${err?.message || err}`;
    } finally {
      p2oXlsxBtn.disabled = false;
    }
  });

  // ---- MODE 4: HTML -> PDF ----
  const htmlFile = document.getElementById('off-html-file');
  const htmlIn = document.getElementById('off-html-in');
  const htmlFrame = document.getElementById('off-html-frame');
  const htmlPdfBtn = document.getElementById('off-html-pdf');
  const htmlPrintBtn = document.getElementById('off-html-print');
  let htmlName = 'webpage';

  function syncHtmlPreview() {
    htmlFrame.srcdoc = `<!DOCTYPE html><html><head><style>body{font-family:-apple-system,Inter,sans-serif;font-size:13px;padding:12px;color:#1d1d1f;}table{width:100%;border-collapse:collapse;}th,td{border:1px solid #d4d8e1;padding:5px 7px;text-align:left;}th{background:#1f3864;color:#fff;}</style></head><body>${htmlIn.value}</body></html>`;
  }
  htmlIn.addEventListener('input', syncHtmlPreview);
  syncHtmlPreview();

  htmlFile.addEventListener('change', async () => {
    const f = htmlFile.files?.[0];
    if (!f) return;
    htmlName = sanitizeFilename(stripExtension(f.name), 'webpage');
    htmlIn.value = await f.text();
    syncHtmlPreview();
    showToast(`Loaded ${f.name}`);
  });

  htmlPdfBtn.addEventListener('click', async () => {
    const blocks = parseHtmlToBlocks(htmlIn.value);
    if (!blocks.length) {
      showToast('Enter or load HTML content first');
      return;
    }
    htmlPdfBtn.disabled = true;
    try {
      const bytes = await blocksToPdfBytes(blocks, {
        pageSize: document.getElementById('off-html-size').value,
        docTitle: htmlName,
      });
      const outName = `${htmlName}.pdf`;
      setLastPdf(bytes, outName);
      downloadBlob(lastPdf.blob, outName);
      trackEvent('office_html_to_pdf');
      showToast(`Exported ${outName} locally`);
    } catch (err) {
      showToast(`HTML → PDF failed: ${err?.message || err}`);
    } finally {
      htmlPdfBtn.disabled = false;
    }
  });

  htmlPrintBtn.addEventListener('click', () => {
    openPrintView(htmlName, htmlIn.value, false);
  });

  extraApi = initExtraConverters({ setLastPdf, sheetsToPdfBytes });
  Object.assign(panes, extraApi.extraPanes);

  async function handleHandoff(files, opts = {}) {
    onOpenOfficeTab?.();
    const f = files?.[0];
    if (!f) {
      if (opts.mode) setMode(opts.mode);
      return;
    }
    if (await extraApi.handleExtraHandoff(files, setMode)) return;
    const lower = (f.name || '').toLowerCase();
    if (lower.endsWith('.xlsx') || lower.endsWith('.xls') || lower.endsWith('.csv') || lower.endsWith('.tsv')) {
      setMode('excel');
      await loadSpreadsheet(f);
    } else if (lower.endsWith('.docx')) {
      setMode('word');
      await loadDocx(f);
    } else if (lower.endsWith('.html') || lower.endsWith('.htm')) {
      setMode('html');
      htmlName = sanitizeFilename(stripExtension(f.name), 'webpage');
      htmlIn.value = await f.text();
      syncHtmlPreview();
    } else if (lower.endsWith('.pdf') || f.type === 'application/pdf') {
      setMode('pdf2off');
      await loadPdfForExtract(f);
    }
  }

  return { setMode, handleHandoff };
}
