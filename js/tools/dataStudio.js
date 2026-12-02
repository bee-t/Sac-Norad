import { downloadBlob, showToast, trackEvent } from '../utils.js';
import { registerToolLoader } from '../handoff.js';

function sortKeysDeep(val) {
  if (Array.isArray(val)) return val.map(sortKeysDeep);
  if (val && typeof val === 'object') {
    const out = {};
    Object.keys(val)
      .sort()
      .forEach((k) => {
        out[k] = sortKeysDeep(val[k]);
      });
    return out;
  }
  return val;
}

export function parseCsv(text) {
  const rows = [];
  let row = [];
  let field = '';
  let inQuotes = false;

  for (let i = 0; i < text.length; i++) {
    const ch = text[i];
    const next = text[i + 1];

    if (inQuotes) {
      if (ch === '"' && next === '"') {
        field += '"';
        i++;
      } else if (ch === '"') {
        inQuotes = false;
      } else {
        field += ch;
      }
    } else if (ch === '"') {
      inQuotes = true;
    } else if (ch === ',') {
      row.push(field);
      field = '';
    } else if (ch === '\r' && next === '\n') {
      row.push(field);
      rows.push(row);
      row = [];
      field = '';
      i++;
    } else if (ch === '\n' || ch === '\r') {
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
  return rows.filter((r) => !(r.length === 1 && r[0] === ''));
}

export function csvToJson(csvText) {
  const rows = parseCsv(csvText.trim());
  if (!rows.length) return [];
  const headers = rows[0].map((h, i) => h.trim() || `column_${i + 1}`);
  return rows.slice(1).map((r) => {
    const obj = {};
    headers.forEach((h, i) => {
      obj[h] = r[i] ?? '';
    });
    return obj;
  });
}

function escapeCsvCell(val) {
  const str = val === null || val === undefined ? '' : typeof val === 'object' ? JSON.stringify(val) : String(val);
  if (/[",\n\r]/.test(str)) {
    return `"${str.replace(/"/g, '""')}"`;
  }
  return str;
}

export function jsonToCsv(jsonInput) {
  const arr = Array.isArray(jsonInput) ? jsonInput : [jsonInput];
  if (!arr.length) return '';
  const keySet = new Set();
  arr.forEach((item) => {
    if (item && typeof item === 'object' && !Array.isArray(item)) {
      Object.keys(item).forEach((k) => keySet.add(k));
    }
  });
  const headers = Array.from(keySet);
  if (!headers.length) return arr.map((v) => escapeCsvCell(v)).join('\n');
  const lines = [headers.map(escapeCsvCell).join(',')];
  for (const item of arr) {
    lines.push(headers.map((h) => escapeCsvCell(item?.[h])).join(','));
  }
  return lines.join('\n');
}

// Myers-style LCS line diff
export function computeLineDiff(leftText, rightText) {
  const a = leftText.split(/\r?\n/);
  const b = rightText.split(/\r?\n/);
  const m = a.length;
  const n = b.length;

  // Guard huge inputs smoothly
  if (m * n > 250000) {
    const out = [];
    const maxLen = Math.max(m, n);
    for (let i = 0; i < maxLen; i++) {
      if (a[i] === b[i]) out.push({ type: 'eq', text: a[i] });
      else {
        if (i < m) out.push({ type: 'del', text: a[i] });
        if (i < n) out.push({ type: 'add', text: b[i] });
      }
    }
    return out;
  }

  const dp = Array.from({ length: m + 1 }, () => new Uint16Array(n + 1));
  for (let i = m - 1; i >= 0; i--) {
    for (let j = n - 1; j >= 0; j--) {
      dp[i][j] = a[i] === b[j] ? dp[i + 1][j + 1] + 1 : Math.max(dp[i + 1][j], dp[i][j + 1]);
    }
  }

  const ops = [];
  let i = 0;
  let j = 0;
  while (i < m && j < n) {
    if (a[i] === b[j]) {
      ops.push({ type: 'eq', text: a[i] });
      i++;
      j++;
    } else if (dp[i + 1][j] >= dp[i][j + 1]) {
      ops.push({ type: 'del', text: a[i] });
      i++;
    } else {
      ops.push({ type: 'add', text: b[j] });
      j++;
    }
  }
  while (i < m) ops.push({ type: 'del', text: a[i++] });
  while (j < n) ops.push({ type: 'add', text: b[j++] });
  return ops;
}

export function initDataStudio() {
  const tabJson = document.getElementById('data-tab-json');
  const tabCsv = document.getElementById('data-tab-csv');
  const tabDiff = document.getElementById('data-tab-diff');
  const paneJson = document.getElementById('data-pane-json');
  const paneCsv = document.getElementById('data-pane-csv');
  const paneDiff = document.getElementById('data-pane-diff');

  function setTab(name) {
    tabJson.classList.toggle('active', name === 'json');
    tabCsv.classList.toggle('active', name === 'csv');
    tabDiff.classList.toggle('active', name === 'diff');
    paneJson.classList.toggle('hidden', name !== 'json');
    paneCsv.classList.toggle('hidden', name !== 'csv');
    paneDiff.classList.toggle('hidden', name !== 'diff');
  }

  tabJson.addEventListener('click', () => setTab('json'));
  tabCsv.addEventListener('click', () => setTab('csv'));
  tabDiff.addEventListener('click', () => setTab('diff'));

  // =========================================================================
  // TAB 1: JSON Formatter & Validator
  // =========================================================================
  const jsonInput = document.getElementById('data-json-input');
  const jsonStatus = document.getElementById('data-json-status');
  const jsonFormatBtn = document.getElementById('data-json-format');
  const jsonMinifyBtn = document.getElementById('data-json-minify');
  const jsonSortBtn = document.getElementById('data-json-sort');
  const jsonCopyBtn = document.getElementById('data-json-copy');
  const jsonDownloadBtn = document.getElementById('data-json-download');

  function validateJson(silent = false) {
    const raw = jsonInput.value.trim();
    if (!raw) {
      jsonStatus.textContent = 'Paste or drop JSON to validate';
      jsonStatus.className = 'badge badge-neutral';
      return null;
    }
    try {
      const parsed = JSON.parse(raw);
      const summary = Array.isArray(parsed)
        ? `Valid JSON · Array (${parsed.length} items)`
        : parsed && typeof parsed === 'object'
          ? `Valid JSON · Object (${Object.keys(parsed).length} keys)`
          : `Valid JSON · ${typeof parsed}`;
      jsonStatus.textContent = `✓ ${summary}`;
      jsonStatus.className = 'badge badge-success';
      return parsed;
    } catch (err) {
      jsonStatus.textContent = `✕ ${err.message}`;
      jsonStatus.className = 'badge badge-danger';
      if (!silent) showToast('Invalid JSON — check highlighted error');
      return null;
    }
  }

  jsonInput.addEventListener('input', () => validateJson(true));

  jsonFormatBtn.addEventListener('click', () => {
    const parsed = validateJson(false);
    if (parsed === null && jsonInput.value.trim() !== 'null') return;
    jsonInput.value = JSON.stringify(parsed, null, 2);
    trackEvent('data_json_format');
  });

  jsonMinifyBtn.addEventListener('click', () => {
    const parsed = validateJson(false);
    if (parsed === null && jsonInput.value.trim() !== 'null') return;
    jsonInput.value = JSON.stringify(parsed);
    trackEvent('data_json_minify');
  });

  jsonSortBtn.addEventListener('click', () => {
    const parsed = validateJson(false);
    if (parsed === null && jsonInput.value.trim() !== 'null') return;
    jsonInput.value = JSON.stringify(sortKeysDeep(parsed), null, 2);
    showToast('Sorted all JSON keys alphabetically');
  });

  jsonCopyBtn.addEventListener('click', async () => {
    if (!jsonInput.value) return;
    try {
      await navigator.clipboard.writeText(jsonInput.value);
      showToast('Copied JSON to clipboard');
    } catch {
      showToast('Select and copy manually');
    }
  });

  jsonDownloadBtn.addEventListener('click', () => {
    if (!jsonInput.value.trim()) return;
    downloadBlob(new Blob([jsonInput.value], { type: 'application/json;charset=utf-8' }), 'sac-norad-data.json');
  });

  // =========================================================================
  // TAB 2: CSV <-> JSON Converter & Live Table Preview
  // =========================================================================
  const csvInput = document.getElementById('data-csv-input');
  const csvOutput = document.getElementById('data-csv-output');
  const csvToJsonBtn = document.getElementById('data-csv-to-json');
  const jsonToCsvBtn = document.getElementById('data-json-to-csv');
  const csvCopyBtn = document.getElementById('data-csv-copy');
  const csvDownloadBtn = document.getElementById('data-csv-download');
  const csvMetaEl = document.getElementById('data-csv-meta');
  const csvTableWrap = document.getElementById('data-csv-table-wrap');

  let lastCsvOutType = 'json';

  function renderCsvTable(rows) {
    if (!rows.length) {
      csvTableWrap.innerHTML = '';
      csvTableWrap.classList.add('hidden');
      return;
    }
    const headers = rows[0];
    const bodyRows = rows.slice(1, 51);
    const esc = (s) =>
      String(s ?? '')
        .replace(/&/g, '&amp;')
        .replace(/</g, '&lt;')
        .replace(/>/g, '&gt;');

    const headHtml = `<tr>${headers.map((h) => `<th>${esc(h)}</th>`).join('')}</tr>`;
    const bodyHtml = bodyRows
      .map((r) => `<tr>${headers.map((_, idx) => `<td>${esc(r[idx] ?? '')}</td>`).join('')}</tr>`)
      .join('');

    csvTableWrap.innerHTML = `<table class="data-table"><thead>${headHtml}</thead><tbody>${bodyHtml}</tbody></table>`;
    csvTableWrap.classList.remove('hidden');
    csvMetaEl.textContent = `${rows.length - 1} rows × ${headers.length} columns${rows.length > 51 ? ' (showing first 50)' : ''}`;
  }

  csvToJsonBtn.addEventListener('click', () => {
    const raw = csvInput.value.trim();
    if (!raw) return;
    const rows = parseCsv(raw);
    const data = csvToJson(raw);
    csvOutput.value = JSON.stringify(data, null, 2);
    lastCsvOutType = 'json';
    renderCsvTable(rows);
    trackEvent('data_csv_to_json');
  });

  jsonToCsvBtn.addEventListener('click', () => {
    const raw = csvInput.value.trim();
    if (!raw) return;
    try {
      const parsed = JSON.parse(raw);
      const outCsv = jsonToCsv(parsed);
      csvOutput.value = outCsv;
      lastCsvOutType = 'csv';
      renderCsvTable(parseCsv(outCsv));
      trackEvent('data_json_to_csv');
    } catch (err) {
      showToast(`Invalid JSON input: ${err.message}`);
    }
  });

  csvCopyBtn.addEventListener('click', async () => {
    if (!csvOutput.value) return;
    try {
      await navigator.clipboard.writeText(csvOutput.value);
      showToast('Copied output to clipboard');
    } catch {
      showToast('Select and copy manually');
    }
  });

  csvDownloadBtn.addEventListener('click', () => {
    if (!csvOutput.value.trim()) return;
    const isJson = lastCsvOutType === 'json';
    downloadBlob(
      new Blob([csvOutput.value], { type: isJson ? 'application/json;charset=utf-8' : 'text/csv;charset=utf-8' }),
      isJson ? 'sac-norad-converted.json' : 'sac-norad-converted.csv'
    );
  });

  // =========================================================================
  // TAB 3: Line-by-Line Diff Checker
  // =========================================================================
  const diffLeft = document.getElementById('data-diff-left');
  const diffRight = document.getElementById('data-diff-right');
  const diffRunBtn = document.getElementById('data-diff-run');
  const diffStatsEl = document.getElementById('data-diff-stats');
  const diffOutEl = document.getElementById('data-diff-output');

  function runDiff() {
    const ops = computeLineDiff(diffLeft.value, diffRight.value);
    let added = 0;
    let removed = 0;
    diffOutEl.innerHTML = '';

    ops.forEach((op) => {
      if (op.type === 'add') added++;
      else if (op.type === 'del') removed++;
      const line = document.createElement('div');
      line.className = `diff-line diff-${op.type}`;
      const prefix = op.type === 'add' ? '+ ' : op.type === 'del' ? '− ' : '  ';
      line.textContent = prefix + op.text;
      diffOutEl.appendChild(line);
    });

    diffStatsEl.textContent =
      added === 0 && removed === 0
        ? 'Identical — 0 differences'
        : `+${added} added · −${removed} removed`;
    diffOutEl.classList.remove('hidden');
  }

  diffRunBtn.addEventListener('click', runDiff);

  // Support dropping .json or .csv straight into Data Studio via Universal Drop
  registerToolLoader('data-studio', async (files) => {
    const f = files[0];
    if (!f) return;
    const text = await f.text();
    if (f.name.toLowerCase().endsWith('.csv')) {
      setTab('csv');
      csvInput.value = text;
      csvToJsonBtn.click();
    } else {
      setTab('json');
      jsonInput.value = text;
      validateJson(true);
    }
  });

  validateJson(true);
}
