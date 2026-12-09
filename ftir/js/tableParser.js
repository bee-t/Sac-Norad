// 1-to-1 JavaScript port of read_table, infer_ratio, and identify_layout from my-app/app.py
// Handles CSV/TSV/semicolon text files, OPUS wide exports with unit rows, and .xlsx/.xls spreadsheets.

import { ensureJsZip } from '../../js/utils.js';

const XLSX_CDN = {
  url: 'https://cdn.jsdelivr.net/npm/xlsx@0.18.5/dist/xlsx.full.min.js',
  integrity: 'sha384-vtjasyidUo0kW94K5MXDXntzOJpQgBKXmE7e2Ga4LG0skTTLeBi97eFAXsqewJjw',
};

let xlsxPromise = null;

export async function ensureSheetJs() {
  if (window.XLSX?.read) return window.XLSX;
  if (xlsxPromise) return xlsxPromise;
  xlsxPromise = new Promise((resolve, reject) => {
    const s = document.createElement('script');
    s.src = XLSX_CDN.url;
    s.integrity = XLSX_CDN.integrity;
    s.crossOrigin = 'anonymous';
    s.async = true;
    s.onload = () => resolve(window.XLSX);
    s.onerror = () => {
      xlsxPromise = null;
      reject(new Error('SheetJS CDN unavailable'));
    };
    document.head.appendChild(s);
  });
  return xlsxPromise;
}

// Offline fallback reader for modern .xlsx via JSZip + DOMParser
async function readXlsxOfflineFallback(arrayBuffer) {
  const JSZip = await ensureJsZip();
  const zip = await JSZip.loadAsync(arrayBuffer);
  const parser = new DOMParser();

  // Read shared strings
  const sharedStrings = [];
  const ssFile = zip.file('xl/sharedStrings.xml');
  if (ssFile) {
    const ssXml = parser.parseFromString(await ssFile.async('string'), 'application/xml');
    const sis = ssXml.getElementsByTagName('si');
    for (let i = 0; i < sis.length; i++) {
      const ts = sis[i].getElementsByTagName('t');
      let txt = '';
      for (let j = 0; j < ts.length; j++) txt += ts[j].textContent || '';
      sharedStrings.push(txt);
    }
  }

  // Locate first worksheet
  const sheetFile =
    zip.file('xl/worksheets/sheet1.xml') ||
    Object.values(zip.files).find((f) => /^xl\/worksheets\/sheet\d+\.xml$/i.test(f.name));
  if (!sheetFile) throw new Error('No worksheet found inside .xlsx');

  const sheetXml = parser.parseFromString(await sheetFile.async('string'), 'application/xml');
  const rowEls = sheetXml.getElementsByTagName('row');
  const rows = [];
  let maxCols = 0;

  function colLettersToIdx(ref) {
    const m = /^([A-Z]+)/i.exec(ref || '');
    if (!m) return -1;
    let idx = 0;
    const letters = m[1].toUpperCase();
    for (let i = 0; i < letters.length; i++) {
      idx = idx * 26 + (letters.charCodeAt(i) - 64);
    }
    return idx - 1;
  }

  for (let r = 0; r < rowEls.length; r++) {
    const cells = rowEls[r].getElementsByTagName('c');
    const rowArr = [];
    for (let c = 0; c < cells.length; c++) {
      const cell = cells[c];
      const colIdx = colLettersToIdx(cell.getAttribute('r'));
      const type = cell.getAttribute('t');
      let val = '';
      if (type === 's') {
        const vEl = cell.getElementsByTagName('v')[0];
        val = vEl ? sharedStrings[Number(vEl.textContent)] ?? '' : '';
      } else if (type === 'inlineStr') {
        val = cell.textContent || '';
      } else {
        const vEl = cell.getElementsByTagName('v')[0];
        val = vEl ? vEl.textContent : '';
      }
      if (colIdx >= 0) {
        rowArr[colIdx] = val;
        if (colIdx + 1 > maxCols) maxCols = colIdx + 1;
      } else {
        rowArr.push(val);
        if (rowArr.length > maxCols) maxCols = rowArr.length;
      }
    }
    rows.push(rowArr);
  }

  return rows.map((row) => {
    const out = new Array(maxCols).fill('');
    for (let i = 0; i < row.length; i++) out[i] = row[i] ?? '';
    return out;
  });
}

// Replicate pandas read_csv header naming: empty -> "Unnamed: i", duplicates -> "name.1", "name.2"
function normalizeHeaders(rawHeader) {
  const seen = new Map();
  return rawHeader.map((cell, idx) => {
    let base = String(cell ?? '').trim();
    if (!base) base = `Unnamed: ${idx}`;
    if (!seen.has(base)) {
      seen.set(base, 1);
      return base;
    }
    let count = seen.get(base);
    let candidate = `${base}.${count}`;
    while (seen.has(candidate)) {
      count++;
      candidate = `${base}.${count}`;
    }
    seen.set(base, count + 1);
    seen.set(candidate, 1);
    return candidate;
  });
}

function detectDelimiter(text) {
  const sampleLines = text.split(/\r?\n/).filter((l) => l.trim().length > 0).slice(0, 6);
  const candidates = [',', '\t', ';'];
  let bestDelim = ',';
  let bestScore = -1;

  for (const d of candidates) {
    const counts = sampleLines.map((l) => l.split(d).length - 1);
    const minC = Math.min(...counts);
    const maxC = Math.max(...counts);
    if (minC > 0 && maxC - minC <= 1) {
      const score = minC * 100 - (maxC - minC);
      if (score > bestScore) {
        bestScore = score;
        bestDelim = d;
      }
    }
  }
  return bestDelim;
}

function parseDelimitedText(text, delim) {
  const rows = [];
  let row = [];
  let field = '';
  let inQuotes = false;
  const len = text.length;

  for (let i = 0; i < len; i++) {
    const ch = text[i];
    if (inQuotes) {
      if (ch === '"') {
        if (i + 1 < len && text[i + 1] === '"') {
          field += '"';
          i++;
        } else {
          inQuotes = false;
        }
      } else {
        field += ch;
      }
    } else if (ch === '"') {
      inQuotes = true;
    } else if (ch === delim) {
      row.push(field);
      field = '';
    } else if (ch === '\r') {
      if (i + 1 < len && text[i + 1] === '\n') i++;
      row.push(field);
      rows.push(row);
      row = [];
      field = '';
    } else if (ch === '\n') {
      row.push(field);
      rows.push(row);
      row = [];
      field = '';
    } else {
      field += ch;
    }
  }

  if (field.length > 0 || row.length > 0) {
    row.push(field);
    rows.push(row);
  }

  return rows.filter((r) => r.some((cell) => String(cell).trim().length > 0));
}

function toNumber(v) {
  if (typeof v === 'number') return Number.isFinite(v) ? v : NaN;
  if (v === null || v === undefined) return NaN;
  const s = String(v).trim();
  if (!s) return NaN;
  const n = Number(s);
  return Number.isFinite(n) ? n : NaN;
}

export async function readTable(arrayBuffer, filename) {
  const ext = (filename.split('.').pop() || '').toLowerCase();
  let grid;

  if (ext === 'xlsx' || ext === 'xls') {
    try {
      const XLSX = await ensureSheetJs();
      const wb = XLSX.read(new Uint8Array(arrayBuffer), { type: 'array' });
      const firstSheet = wb.Sheets[wb.SheetNames[0]];
      grid = XLSX.utils.sheet_to_json(firstSheet, { header: 1, defval: '', raw: true });
    } catch (err) {
      if (ext === 'xlsx') {
        grid = await readXlsxOfflineFallback(arrayBuffer);
      } else {
        throw err;
      }
    }
  } else {
    let text = new TextDecoder('utf-8').decode(arrayBuffer);
    if (text.charCodeAt(0) === 0xfeff) text = text.slice(1);
    const delim = detectDelimiter(text);
    grid = parseDelimitedText(text, delim);
  }

  if (!grid || grid.length < 2) {
    throw new Error('Table has fewer than 2 rows.');
  }

  const headerRow = grid[0];
  const dataRows = grid.slice(1);
  const maxCols = Math.max(headerRow.length, ...dataRows.slice(0, 10).map((r) => r.length));
  const paddedHeader = Array.from({ length: maxCols }, (_, i) => headerRow[i] ?? '');
  const columns = normalizeHeaders(paddedHeader);

  const rowCount = dataRows.length;
  const firstRowStrings = {};
  const numericCols = {};

  for (let c = 0; c < columns.length; c++) {
    const colName = columns[c];
    firstRowStrings[colName] = String(dataRows[0]?.[c] ?? '');
    const arr = new Float64Array(rowCount);
    for (let r = 0; r < rowCount; r++) {
      arr[r] = toNumber(dataRows[r]?.[c]);
    }
    numericCols[colName] = arr;
  }

  return { columns, rowCount, firstRowStrings, numericCols };
}

export function inferRatio(name) {
  const s = String(name || '').replace(/:/g, '.').replace(/_/g, '-');
  const m = s.match(/(?<!\d)(0\.65|0\.75|1\.00|1\.0)(?!\d)/);
  return m ? parseFloat(m[1]) : 0.75;
}

export function identifyLayout(table) {
  const { columns, rowCount, firstRowStrings, numericCols } = table;
  let bestCol = columns[0];
  let bestScore = -1;

  for (const col of columns) {
    const arr = numericCols[col];
    let inRange = 0;
    for (let i = 0; i < rowCount; i++) {
      const v = arr[i];
      if (v >= 350 && v <= 5000) inRange++;
    }
    const score = rowCount > 0 ? inRange / rowCount : 0;
    if (score > bestScore) {
      bestScore = score;
      bestCol = col;
    }
  }

  const xArr = numericCols[bestCol];
  const spectra = [];
  for (const col of columns) {
    if (col === bestCol) continue;
    const unit = (firstRowStrings[col] || '').toLowerCase();
    if (unit.includes('/wavenumber') || unit.includes('derivative')) continue;
    const yArr = numericCols[col];
    let valid = 0;
    for (let i = 0; i < rowCount; i++) {
      if (Number.isFinite(xArr[i]) && Number.isFinite(yArr[i])) valid++;
    }
    if (valid >= 20) spectra.push(col);
  }

  return { xcol: bestCol, spectra };
}
