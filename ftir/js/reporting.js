// 1-to-1 JavaScript port of my-app/reporting.py
// Generates styled 6-sheet OpenXML .xlsx (matching openpyxl #1F4E78 header, freeze A2, autofilter, col widths),
// landscape A4 PDF report (matching reportlab layout), and ZIP bundle via JSZip + PDFLib.

import { ensureJsZip, ensurePdfLib } from '../../js/utils.js';

function xmlEsc(str) {
  return String(str ?? '')
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&apos;');
}

function colLetter(colIdx1Based) {
  let n = colIdx1Based;
  let s = '';
  while (n > 0) {
    const rem = (n - 1) % 26;
    s = String.fromCharCode(65 + rem) + s;
    n = Math.floor((n - 1) / 26);
  }
  return s;
}

function buildWorksheetXml(headers, rows) {
  const maxCols = headers.length;
  const maxRows = rows.length + 1;

  // Compute column widths matching openpyxl logic: min(32, max(12, maxLen + 2)) over first 200 rows
  const colWidths = headers.map((h, cIdx) => {
    let best = String(h ?? '').length;
    const lim = Math.min(rows.length, 199);
    for (let r = 0; r < lim; r++) {
      const v = rows[r][cIdx];
      const str = typeof v === 'number' ? (Number.isFinite(v) ? String(Number(v.toFixed(6))) : '') : String(v ?? '');
      if (str.length > best) best = str.length;
    }
    return Math.min(32, Math.max(12, best + 2));
  });

  const colsXml = colWidths
    .map((w, i) => `<col min="${i + 1}" max="${i + 1}" width="${w}" customWidth="1"/>`)
    .join('');

  const lastRef = `${colLetter(maxCols)}${maxRows}`;
  const parts = [];
  parts.push('<?xml version="1.0" encoding="UTF-8" standalone="yes"?>');
  parts.push(
    '<worksheet xmlns="http://schemas.openxmlformats.org/spreadsheetml/2006/main">' +
      `<dimension ref="A1:${lastRef}"/>` +
      '<sheetViews><sheetView workbookViewId="0"><pane ySplit="1" topLeftCell="A2" activePane="bottomLeft" state="frozen"/></sheetView></sheetViews>' +
      `<cols>${colsXml}</cols><sheetData>`
  );

  // Header row (style s="1": bold white font on #1F4E78 navy fill)
  parts.push('<row r="1">');
  for (let c = 0; c < maxCols; c++) {
    const ref = `${colLetter(c + 1)}1`;
    parts.push(`<c r="${ref}" t="inlineStr" s="1"><is><t>${xmlEsc(headers[c])}</t></is></c>`);
  }
  parts.push('</row>');

  // Data rows
  for (let r = 0; r < rows.length; r++) {
    const rNum = r + 2;
    const row = rows[r];
    let rowXml = `<row r="${rNum}">`;
    for (let c = 0; c < maxCols; c++) {
      const v = row[c];
      if (v === null || v === undefined || (typeof v === 'number' && !Number.isFinite(v))) continue;
      const ref = `${colLetter(c + 1)}${rNum}`;
      if (typeof v === 'number') {
        rowXml += `<c r="${ref}"><v>${v}</v></c>`;
      } else {
        rowXml += `<c r="${ref}" t="inlineStr"><is><t>${xmlEsc(v)}</t></is></c>`;
      }
    }
    rowXml += '</row>';
    parts.push(rowXml);
  }

  parts.push(`</sheetData><autoFilter ref="A1:${lastRef}"/></worksheet>`);
  return parts.join('');
}

export async function buildExcel(records) {
  const JSZip = await ensureJsZip();

  // 1. Sample information
  const sampleHeaders = [
    'Sample',
    'Source file',
    'Nominal Mg/Si',
    'Additive',
    'Additive concentration',
    'Method',
    'Input data',
  ];
  const sampleRows = records.map((r) => [
    r.name,
    r.file,
    r.mgsi,
    r.additive,
    r.additive_conc,
    r.method,
    r.data_mode,
  ]);

  // Flatten metrics
  const flatMetrics = [];
  for (const r of records) {
    for (const q of r.analysis) {
      flatMetrics.push({ Sample: r.name, ...q });
    }
  }

  // 2. Peak positions
  const peakHeaders = [
    'Sample',
    'Region',
    'Main_peak_cm-1',
    'Maximum_intensity',
    'Peak_count',
    'Detected_peaks_cm-1',
    'Warning',
  ];
  const peakRows = flatMetrics.map((m) => peakHeaders.map((h) => m[h]));

  // 3. Integrated areas
  const areaHeaders = ['Sample', 'Region', 'Area', 'Warning'];
  const areaRows = flatMetrics.map((m) => areaHeaders.map((h) => m[h]));

  // 4. FWHM values
  const fwhmHeaders = ['Sample', 'Region', 'FWHM_cm-1', 'Warning'];
  const fwhmRows = flatMetrics.map((m) => fwhmHeaders.map((h) => m[h]));

  // 5. Spectral area ratios
  const ratioHeaders = ['Sample', 'Nominal Mg/Si', 'High_low_area_ratio'];
  const ratioRows = records.map((r) => [r.name, r.mgsi, r.ratio]);

  // 6. Processed spectra (outer join on Wavenumber_cm-1, sorted descending)
  const wnSet = new Set();
  const sampleMaps = records.map((r) => {
    const map = new Map();
    const xs = r.proc.x;
    const ys = r.proc.processed;
    for (let i = 0; i < xs.length; i++) {
      wnSet.add(xs[i]);
      map.set(xs[i], ys[i]);
    }
    return map;
  });
  const sortedWn = Array.from(wnSet).sort((a, b) => b - a);
  const specHeaders = ['Wavenumber_cm-1', ...records.map((r) => r.name)];
  const specRows = sortedWn.map((wn) => [wn, ...sampleMaps.map((m) => (m.has(wn) ? m.get(wn) : null))]);

  const sheets = [
    { name: 'Sample information', headers: sampleHeaders, rows: sampleRows },
    { name: 'Peak positions', headers: peakHeaders, rows: peakRows },
    { name: 'Integrated areas', headers: areaHeaders, rows: areaRows },
    { name: 'FWHM values', headers: fwhmHeaders, rows: fwhmRows },
    { name: 'Spectral area ratios', headers: ratioHeaders, rows: ratioRows },
    { name: 'Processed spectra', headers: specHeaders, rows: specRows },
  ];

  const zip = new JSZip();

  // [Content_Types].xml
  const sheetOverrides = sheets
    .map(
      (_, i) =>
        `<Override PartName="/xl/worksheets/sheet${i + 1}.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.worksheet+xml"/>`
    )
    .join('');
  zip.file(
    '[Content_Types].xml',
    '<?xml version="1.0" encoding="UTF-8" standalone="yes"?>' +
      '<Types xmlns="http://schemas.openxmlformats.org/package/2006/content-types">' +
      '<Default Extension="rels" ContentType="application/vnd.openxmlformats-package.relationships+xml"/>' +
      '<Default Extension="xml" ContentType="application/xml"/>' +
      '<Override PartName="/xl/workbook.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.sheet.main+xml"/>' +
      '<Override PartName="/xl/styles.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.styles+xml"/>' +
      sheetOverrides +
      '</Types>'
  );

  // _rels/.rels
  zip.file(
    '_rels/.rels',
    '<?xml version="1.0" encoding="UTF-8" standalone="yes"?>' +
      '<Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships">' +
      '<Relationship Id="rId1" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/officeDocument" Target="xl/workbook.xml"/>' +
      '</Relationships>'
  );

  // xl/workbook.xml
  const sheetsXml = sheets
    .map((s, i) => `<sheet name="${xmlEsc(s.name)}" sheetId="${i + 1}" r:id="rId${i + 1}"/>`)
    .join('');
  zip.file(
    'xl/workbook.xml',
    '<?xml version="1.0" encoding="UTF-8" standalone="yes"?>' +
      '<workbook xmlns="http://schemas.openxmlformats.org/spreadsheetml/2006/main" xmlns:r="http://schemas.openxmlformats.org/officeDocument/2006/relationships">' +
      `<sheets>${sheetsXml}</sheets></workbook>`
  );

  // xl/_rels/workbook.xml.rels
  const wbRels = sheets
    .map(
      (_, i) =>
        `<Relationship Id="rId${i + 1}" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/worksheet" Target="worksheets/sheet${i + 1}.xml"/>`
    )
    .join('');
  zip.file(
    'xl/_rels/workbook.xml.rels',
    '<?xml version="1.0" encoding="UTF-8" standalone="yes"?>' +
      '<Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships">' +
      wbRels +
      `<Relationship Id="rId${sheets.length + 1}" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/styles" Target="styles.xml"/>` +
      '</Relationships>'
  );

  // xl/styles.xml — Style 0 default, Style 1 bold white text on #1F4E78 navy background
  zip.file(
    'xl/styles.xml',
    '<?xml version="1.0" encoding="UTF-8" standalone="yes"?>' +
      '<styleSheet xmlns="http://schemas.openxmlformats.org/spreadsheetml/2006/main">' +
      '<fonts count="2">' +
      '<font><sz val="11"/><name val="Calibri"/></font>' +
      '<font><b/><sz val="11"/><color rgb="FFFFFFFF"/><name val="Calibri"/></font>' +
      '</fonts>' +
      '<fills count="3">' +
      '<fill><patternFill patternType="none"/></fill>' +
      '<fill><patternFill patternType="gray125"/></fill>' +
      '<fill><patternFill patternType="solid"><fgColor rgb="FF1F4E78"/><bgColor indexed="64"/></patternFill></fill>' +
      '</fills>' +
      '<borders count="1"><border><left/><right/><top/><bottom/><diagonal/></border></borders>' +
      '<cellStyleXfs count="1"><xf numFmtId="0" fontId="0" fillId="0" borderId="0"/></cellStyleXfs>' +
      '<cellXfs count="2">' +
      '<xf numFmtId="0" fontId="0" fillId="0" borderId="0" xfId="0"/>' +
      '<xf numFmtId="0" fontId="1" fillId="2" borderId="0" xfId="0" applyFont="1" applyFill="1"/>' +
      '</cellXfs>' +
      '</styleSheet>'
  );

  // Worksheets
  sheets.forEach((s, i) => {
    zip.file(`xl/worksheets/sheet${i + 1}.xml`, buildWorksheetXml(s.headers, s.rows));
  });

  return zip.generateAsync({ type: 'uint8array', compression: 'DEFLATE', compressionOptions: { level: 6 } });
}

// Sanitize characters outside WinAnsi so PDFLib StandardFonts (Helvetica) never throws
function pdfSafe(text) {
  return String(text ?? '')
    .replace(/cm⁻¹/g, 'cm^-1')
    .replace(/–|—/g, '-')
    .replace(/·/g, ' - ')
    .replace(/λ/g, 'lambda')
    .replace(/²/g, '^2')
    .replace(/[^\x20-\x7E\xA0-\xFF]/g, '?');
}

function wrapText(text, font, fontSize, maxWidth) {
  const words = pdfSafe(text).split(/\s+/);
  const lines = [];
  let line = '';
  for (const w of words) {
    const trial = line ? `${line} ${w}` : w;
    if (font.widthOfTextAtSize(trial, fontSize) <= maxWidth) {
      line = trial;
    } else {
      if (line) lines.push(line);
      line = w;
    }
  }
  if (line) lines.push(line);
  return lines.length ? lines : [''];
}

export async function buildPdf(records, overlayPngBytes = null, interpretation = '') {
  const { PDFDocument, StandardFonts, rgb } = await ensurePdfLib();
  const doc = await PDFDocument.create();
  const fontReg = await doc.embedFont(StandardFonts.Helvetica);
  const fontBold = await doc.embedFont(StandardFonts.HelveticaBold);

  // Landscape A4 matching reportlab landscape(A4)
  const PAGE_W = 841.89;
  const PAGE_H = 595.28;
  const MARGIN = 28;
  const CONTENT_W = PAGE_W - 2 * MARGIN;

  const NAVY = rgb(0x1f / 255, 0x4e / 255, 0x78 / 255);
  const ZEBRA = rgb(0xf3 / 255, 0xf6 / 255, 0xf8 / 255);
  const WHITE = rgb(1, 1, 1);
  const DARK = rgb(0.12, 0.13, 0.16);
  const BORDER = rgb(0.82, 0.84, 0.87);

  let page = doc.addPage([PAGE_W, PAGE_H]);
  let y = PAGE_H - MARGIN;

  function newPage() {
    page = doc.addPage([PAGE_W, PAGE_H]);
    y = PAGE_H - MARGIN;
  }

  function ensureSpace(need) {
    if (y - need < MARGIN) newPage();
  }

  function drawParagraph(text, { font = fontReg, size = 9.5, color = DARK, spaceAfter = 8 } = {}) {
    const lines = wrapText(text, font, size, CONTENT_W);
    const lh = size * 1.38;
    for (const ln of lines) {
      ensureSpace(lh);
      page.drawText(ln, { x: MARGIN, y: y - size, size, font, color });
      y -= lh;
    }
    y -= spaceAfter;
  }

  function drawTable(headers, rows, colRatios) {
    const colW = colRatios.map((r) => r * CONTENT_W);
    const fontSize = 7.2;
    const rowH = 15;

    function drawHeaderRow() {
      ensureSpace(rowH + 4);
      let x = MARGIN;
      page.drawRectangle({ x: MARGIN, y: y - rowH, width: CONTENT_W, height: rowH, color: NAVY });
      headers.forEach((h, i) => {
        const txt = pdfSafe(h).slice(0, 32);
        page.drawText(txt, { x: x + 4, y: y - rowH + 4.5, size: fontSize, font: fontBold, color: WHITE });
        x += colW[i];
      });
      y -= rowH;
    }

    drawHeaderRow();

    rows.forEach((row, rIdx) => {
      if (y - rowH < MARGIN) {
        newPage();
        drawHeaderRow();
      }
      const bg = rIdx % 2 === 1 ? ZEBRA : WHITE;
      page.drawRectangle({
        x: MARGIN,
        y: y - rowH,
        width: CONTENT_W,
        height: rowH,
        color: bg,
        borderColor: BORDER,
        borderWidth: 0.35,
      });

      let x = MARGIN;
      row.forEach((cell, i) => {
        let s = pdfSafe(cell).slice(0, 50);
        const maxChars = Math.max(4, Math.floor((colW[i] - 8) / 4.0));
        if (s.length > maxChars) s = s.slice(0, maxChars - 1) + '…';
        page.drawText(s, { x: x + 4, y: y - rowH + 4.5, size: fontSize, font: fontReg, color: DARK });
        // Vertical grid line
        if (i > 0) {
          page.drawLine({
            start: { x, y },
            end: { x, y: y - rowH },
            thickness: 0.35,
            color: BORDER,
          });
        }
        x += colW[i];
      });
      y -= rowH;
    });

    y -= 12;
  }

  // Title & disclaimer
  drawParagraph('FTIR Analysis Report: Synthetic Talc', { font: fontBold, size: 17, spaceAfter: 6 });
  drawParagraph(
    'FTIR results are spectral indicators of bonding and silicate structure. They are not a direct measurement of elemental Mg/Si composition.',
    { size: 9.5, spaceAfter: 12 }
  );

  // Sample information table
  drawParagraph('Sample information', { font: fontBold, size: 12, spaceAfter: 6 });
  const sampleHeaders = ['Sample', 'Nominal Mg/Si', 'Additive', 'Concentration', 'Method', 'Input'];
  const sampleRows = records.map((r) => [
    r.name,
    String(r.mgsi ?? ''),
    r.additive ?? '',
    r.additive_conc ?? '',
    r.method ?? '',
    r.data_mode ?? '',
  ]);
  drawTable(sampleHeaders, sampleRows, [0.22, 0.12, 0.14, 0.14, 0.16, 0.22]);

  // FTIR Overlay PNG
  if (overlayPngBytes) {
    ensureSpace(390);
    drawParagraph('FTIR overlay', { font: fontBold, size: 12, spaceAfter: 6 });
    const img = await doc.embedPng(overlayPngBytes);
    const drawW = Math.min(690, CONTENT_W);
    const drawH = Math.min(360, (img.height / img.width) * drawW);
    page.drawImage(img, { x: MARGIN, y: y - drawH, width: drawW, height: drawH });
    newPage();
  }

  // Per-sample metrics tables
  const metricHeaders = [
    'Region',
    'Main_peak_cm-1',
    'Maximum_intensity',
    'Area',
    'FWHM_cm-1',
    'Peak_count',
    'Warning',
  ];
  const fmt4 = (v) => (typeof v === 'number' ? (Number.isFinite(v) ? v.toFixed(4) : 'NaN') : String(v ?? ''));

  for (const r of records) {
    ensureSpace(120);
    drawParagraph(r.name, { font: fontBold, size: 11.5, spaceAfter: 5 });
    const rows = r.analysis.map((q) => [
      q.Region,
      fmt4(q['Main_peak_cm-1']),
      fmt4(q.Maximum_intensity),
      fmt4(q.Area),
      fmt4(q['FWHM_cm-1']),
      String(q.Peak_count ?? 0),
      q.Warning || '',
    ]);
    drawTable(metricHeaders, rows, [0.22, 0.11, 0.12, 0.11, 0.1, 0.08, 0.26]);
  }

  // Final Interpretation page
  newPage();
  drawParagraph('Spectral interpretation', { font: fontBold, size: 13, spaceAfter: 8 });
  drawParagraph(interpretation || 'No interpretation generated.', { size: 9.8, spaceAfter: 10 });
  drawParagraph(
    'Tentative interpretations require validation using complementary characterization such as XRD, XRF/ICP-OES, thermal analysis, or electron microscopy.',
    { size: 9.5, spaceAfter: 6 }
  );

  return doc.save();
}

export async function buildZipReport(records, overlayPngBytes, interpretation) {
  const JSZip = await ensureJsZip();
  const [xlsxBytes, pdfBytes] = await Promise.all([
    buildExcel(records),
    buildPdf(records, overlayPngBytes, interpretation),
  ]);

  const zip = new JSZip();
  zip.file('Talc_FTIR_Analysis.xlsx', xlsxBytes);
  zip.file('Talc_FTIR_Report.pdf', pdfBytes);
  if (overlayPngBytes) {
    zip.file('Talc_FTIR_Overlay.png', overlayPngBytes);
  }
  return zip.generateAsync({ type: 'blob', compression: 'DEFLATE', compressionOptions: { level: 6 } });
}
