import { CDN_LIBS, downloadBlob, ensureKatex, showToast, trackEvent } from '../utils.js';
import { registerToolLoader } from '../handoff.js';
import { initCsvChartsAndCleaner } from './fileDataExtras.js';
import { initBankCsvAnalyzer } from './accountantTools.js';
import { initCitationGenerator } from './studentTools.js';
import { initLatexIde } from './latexIde.js';
import { initLatexImporter } from './latexImporter.js';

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

// Lightweight zero-dependency YAML serializer & parser for common config objects/arrays
export function jsonToYaml(val, indent = 0) {
  const pad = '  '.repeat(indent);
  if (val === null || val === undefined) return 'null';
  if (typeof val === 'boolean' || typeof val === 'number') return String(val);
  if (typeof val === 'string') {
    if (val === '' || /[:#\n\r\t]|^\s|\s$|^(true|false|null|~|-|\d+(\.\d+)?)$/i.test(val)) {
      return JSON.stringify(val);
    }
    return val;
  }
  if (Array.isArray(val)) {
    if (!val.length) return '[]';
    return val
      .map((item) => {
        if (item && typeof item === 'object') {
          const nested = jsonToYaml(item, indent + 1);
          return `${pad}-\n${nested}`;
        }
        return `${pad}- ${jsonToYaml(item, indent + 1)}`;
      })
      .join('\n');
  }
  const keys = Object.keys(val);
  if (!keys.length) return '{}';
  return keys
    .map((k) => {
      const v = val[k];
      const safeKey = /^[a-zA-Z0-9_-]+$/.test(k) ? k : JSON.stringify(k);
      if (v && typeof v === 'object' && (!Array.isArray(v) ? Object.keys(v).length : v.length)) {
        return `${pad}${safeKey}:\n${jsonToYaml(v, indent + 1)}`;
      }
      return `${pad}${safeKey}: ${jsonToYaml(v, indent + 1)}`;
    })
    .join('\n');
}

function parseYamlScalar(raw) {
  const s = raw.trim();
  if (s === '' || s === 'null' || s === '~') return null;
  if (s === 'true') return true;
  if (s === 'false') return false;
  if (/^-?\d+(\.\d+)?$/.test(s)) return Number(s);
  if ((s.startsWith('"') && s.endsWith('"')) || (s.startsWith("'") && s.endsWith("'"))) {
    try {
      return s.startsWith('"') ? JSON.parse(s) : s.slice(1, -1).replace(/''/g, "'");
    } catch {
      return s.slice(1, -1);
    }
  }
  if (s === '[]') return [];
  if (s === '{}') return {};
  return s;
}

export function yamlToJson(yamlText) {
  const lines = yamlText
    .split(/\r?\n/)
    .map((l) => l.replace(/\s+#.*$/, ''))
    .filter((l) => l.trim() && !l.trim().startsWith('#'));

  let idx = 0;
  function parseBlock(minIndent) {
    if (idx >= lines.length) return null;
    const isSeq = lines[idx].trim().startsWith('-');
    if (isSeq) {
      const arr = [];
      while (idx < lines.length) {
        const line = lines[idx];
        const ind = line.search(/\S/);
        if (ind < minIndent || !line.trim().startsWith('-')) break;
        const rest = line.trim().slice(1).trim();
        idx++;
        if (!rest) {
          arr.push(parseBlock(ind + 1));
        } else if (rest.includes(': ') || rest.endsWith(':')) {
          // Inline object start inside sequence item
          const colon = rest.indexOf(':');
          const k = rest.slice(0, colon).trim().replace(/^["']|["']$/g, '');
          const vRaw = rest.slice(colon + 1).trim();
          const obj = {};
          obj[k] = vRaw ? parseYamlScalar(vRaw) : parseBlock(ind + 2);
          while (idx < lines.length) {
            const sub = lines[idx];
            const subInd = sub.search(/\S/);
            if (subInd <= ind || sub.trim().startsWith('-')) break;
            const c = sub.indexOf(':');
            if (c < 0) break;
            const sk = sub.slice(0, c).trim().replace(/^["']|["']$/g, '');
            const sv = sub.slice(c + 1).trim();
            idx++;
            obj[sk] = sv ? parseYamlScalar(sv) : parseBlock(subInd + 1);
          }
          arr.push(obj);
        } else {
          arr.push(parseYamlScalar(rest));
        }
      }
      return arr;
    }

    const obj = {};
    while (idx < lines.length) {
      const line = lines[idx];
      const ind = line.search(/\S/);
      if (ind < minIndent) break;
      const colon = line.indexOf(':');
      if (colon < 0) {
        idx++;
        continue;
      }
      const key = line.slice(0, colon).trim().replace(/^["']|["']$/g, '');
      const valStr = line.slice(colon + 1).trim();
      idx++;
      if (!valStr) {
        obj[key] = idx < lines.length && lines[idx].search(/\S/) > ind ? parseBlock(ind + 1) : null;
      } else {
        obj[key] = parseYamlScalar(valStr);
      }
    }
    return obj;
  }

  return parseBlock(0);
}

export function rowsToMarkdownTable(rows) {
  if (!rows.length) return '';
  const headers = rows[0];
  const esc = (c) => String(c ?? '').replace(/\|/g, '\\|').replace(/\r?\n/g, ' ');
  const head = `| ${headers.map(esc).join(' | ')} |`;
  const sep = `| ${headers.map(() => '---').join(' | ')} |`;
  const body = rows.slice(1).map((r) => `| ${headers.map((_, i) => esc(r[i] ?? '')).join(' | ')} |`);
  return [head, sep, ...body].join('\n');
}

export function renderMarkdownHtml(md) {
  const esc = (s) =>
    String(s)
      .replace(/&/g, '&amp;')
      .replace(/</g, '&lt;')
      .replace(/>/g, '&gt;');

  const inline = (s) =>
    esc(s)
      .replace(/`([^`]+)`/g, '<code>$1</code>')
      .replace(/\*\*([^*]+)\*\*/g, '<strong>$1</strong>')
      .replace(/\*([^*]+)\*/g, '<em>$1</em>')
      .replace(/\[([^\]]+)\]\((https?:\/\/[^\s)]+)\)/g, '<a href="$2" target="_blank" rel="noopener noreferrer">$1</a>');

  const lines = String(md || '').split(/\r?\n/);
  const out = [];
  let inCode = false;
  let codeBuf = [];
  let inList = false;

  const flushList = () => {
    if (inList) {
      out.push('</ul>');
      inList = false;
    }
  };

  for (let i = 0; i < lines.length; i++) {
    const line = lines[i];
    if (line.trim().startsWith('```')) {
      flushList();
      if (inCode) {
        out.push(`<pre><code>${esc(codeBuf.join('\n'))}</code></pre>`);
        codeBuf = [];
        inCode = false;
      } else {
        inCode = true;
      }
      continue;
    }
    if (inCode) {
      codeBuf.push(line);
      continue;
    }

    const trim = line.trim();
    if (!trim) {
      flushList();
      continue;
    }
    if (/^---+$/.test(trim)) {
      flushList();
      out.push('<hr />');
      continue;
    }
    const hMatch = trim.match(/^(#{1,4})\s+(.*)$/);
    if (hMatch) {
      flushList();
      const lvl = hMatch[1].length;
      out.push(`<h${lvl}>${inline(hMatch[2])}</h${lvl}>`);
      continue;
    }
    if (trim.startsWith('> ')) {
      flushList();
      out.push(`<blockquote>${inline(trim.slice(2))}</blockquote>`);
      continue;
    }
    if (/^[-*]\s+/.test(trim)) {
      if (!inList) {
        out.push('<ul>');
        inList = true;
      }
      out.push(`<li>${inline(trim.replace(/^[-*]\s+/, ''))}</li>`);
      continue;
    }
    // Markdown table detection
    if (trim.startsWith('|') && i + 1 < lines.length && /^\|[\s:-]+\|/.test(lines[i + 1].trim())) {
      flushList();
      const splitRow = (r) =>
        r
          .trim()
          .replace(/^\||\|$/g, '')
          .split('|')
          .map((c) => inline(c.trim()));
      const headers = splitRow(trim);
      i += 2;
      const bodyRows = [];
      while (i < lines.length && lines[i].trim().startsWith('|')) {
        bodyRows.push(splitRow(lines[i]));
        i++;
      }
      i--;
      out.push(
        `<table><thead><tr>${headers.map((h) => `<th>${h}</th>`).join('')}</tr></thead><tbody>${bodyRows
          .map((r) => `<tr>${headers.map((_, ci) => `<td>${r[ci] || ''}</td>`).join('')}</tr>`)
          .join('')}</tbody></table>`
      );
      continue;
    }

    flushList();
    out.push(`<p>${inline(trim)}</p>`);
  }
  flushList();
  if (inCode) out.push(`<pre><code>${esc(codeBuf.join('\n'))}</code></pre>`);
  return out.join('\n');
}

export function initDataStudio() {
  const tabJson = document.getElementById('data-tab-json');
  const tabCsv = document.getElementById('data-tab-csv');
  const tabDiff = document.getElementById('data-tab-diff');
  const tabMd = document.getElementById('data-tab-md');
  const tabLatex = document.getElementById('data-tab-latex');
  const paneJson = document.getElementById('data-pane-json');
  const paneCsv = document.getElementById('data-pane-csv');
  const paneDiff = document.getElementById('data-pane-diff');
  const paneMd = document.getElementById('data-pane-md');
  const paneLatex = document.getElementById('data-pane-latex');

  function setTab(name) {
    tabJson.classList.toggle('active', name === 'json');
    tabCsv.classList.toggle('active', name === 'csv');
    tabDiff.classList.toggle('active', name === 'diff');
    if (tabMd) tabMd.classList.toggle('active', name === 'md');
    if (tabLatex) tabLatex.classList.toggle('active', name === 'latex');
    paneJson.classList.toggle('hidden', name !== 'json');
    paneCsv.classList.toggle('hidden', name !== 'csv');
    paneDiff.classList.toggle('hidden', name !== 'diff');
    if (paneMd) paneMd.classList.toggle('hidden', name !== 'md');
    if (paneLatex) paneLatex.classList.toggle('hidden', name !== 'latex');
    if (name === 'latex') syncLatex();
  }

  tabJson.addEventListener('click', () => setTab('json'));
  tabCsv.addEventListener('click', () => setTab('csv'));
  tabDiff.addEventListener('click', () => setTab('diff'));
  if (tabMd) tabMd.addEventListener('click', () => setTab('md'));
  if (tabLatex) tabLatex.addEventListener('click', () => setTab('latex'));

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

  const jsonToYamlBtn = document.getElementById('data-json-to-yaml');
  const yamlToJsonBtn = document.getElementById('data-yaml-to-json');
  if (jsonToYamlBtn) {
    jsonToYamlBtn.addEventListener('click', () => {
      const parsed = validateJson(false);
      if (parsed === null && jsonInput.value.trim() !== 'null') return;
      jsonInput.value = jsonToYaml(parsed);
      jsonStatus.textContent = '✓ Converted JSON → YAML';
      jsonStatus.className = 'badge badge-success';
      trackEvent('data_json_to_yaml');
    });
  }
  if (yamlToJsonBtn) {
    yamlToJsonBtn.addEventListener('click', () => {
      try {
        const parsed = yamlToJson(jsonInput.value);
        jsonInput.value = JSON.stringify(parsed, null, 2);
        validateJson(true);
        trackEvent('data_yaml_to_json');
      } catch (err) {
        showToast(`Could not parse YAML: ${err.message}`);
      }
    });
  }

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

  const csvToMdBtn = document.getElementById('data-csv-to-md');
  if (csvToMdBtn) {
    csvToMdBtn.addEventListener('click', () => {
      const raw = csvInput.value.trim();
      if (!raw) return;
      let rows;
      if (raw.startsWith('[') || raw.startsWith('{')) {
        try {
          rows = parseCsv(jsonToCsv(JSON.parse(raw)));
        } catch {
          showToast('Invalid JSON input');
          return;
        }
      } else {
        rows = parseCsv(raw);
      }
      csvOutput.value = rowsToMarkdownTable(rows);
      renderCsvTable(rows);
      showToast('Generated Markdown table');
    });
  }

  initCsvChartsAndCleaner(csvInput, csvOutput, parseCsv);
  initBankCsvAnalyzer(parseCsv);
  initCitationGenerator();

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

  // =========================================================================
  // TAB 4: Live Markdown Studio -> HTML / Print PDF
  // =========================================================================
  const mdInput = document.getElementById('data-md-input');
  const mdPreview = document.getElementById('data-md-preview');
  const mdStats = document.getElementById('data-md-stats');
  const mdCopyHtml = document.getElementById('data-md-copy-html');
  const mdDlHtml = document.getElementById('data-md-dl-html');
  const mdPrintPdf = document.getElementById('data-md-print-pdf');
  const mdTocBtn = document.getElementById('data-md-toc');
  const mdFromHtmlBtn = document.getElementById('data-md-from-html');

  function syncMarkdown() {
    if (!mdInput || !mdPreview) return;
    const text = mdInput.value;
    mdPreview.innerHTML = renderMarkdownHtml(text);
    const words = text.trim() ? text.trim().split(/\s+/).length : 0;
    const mins = Math.max(1, Math.round(words / 200));
    if (mdStats) mdStats.textContent = `${words} word${words === 1 ? '' : 's'} · ~${mins} min read`;
  }

  function buildStandaloneHtml(innerHtml) {
    return `<!DOCTYPE html><html lang="en"><head><meta charset="UTF-8"><meta name="viewport" content="width=device-width,initial-scale=1"><title>Document — Sac-Norad</title><style>body{font-family:-apple-system,BlinkMacSystemFont,"SF Pro Text","Inter",sans-serif;max-width:740px;margin:48px auto;padding:0 24px;color:#1d1d1f;line-height:1.65;}h1,h2,h3{letter-spacing:-0.025em;}pre{background:#f5f5f7;padding:14px;border-radius:10px;overflow:auto;}code{font-family:ui-monospace,Consolas,monospace;background:#f5f5f7;padding:2px 5px;border-radius:4px;}pre code{background:none;padding:0;}blockquote{border-left:3px solid #0071e3;margin:16px 0;padding:4px 16px;color:#6e6e73;}table{border-collapse:collapse;width:100%;margin:16px 0;}th,td{border:1px solid #e5e5ea;padding:8px 10px;text-align:left;}th{background:#f5f5f7;}</style></head><body>${innerHtml}</body></html>`;
  }

  if (mdInput) {
    mdInput.addEventListener('input', syncMarkdown);
    syncMarkdown();
  }
  if (mdTocBtn && mdInput) {
    mdTocBtn.addEventListener('click', () => {
      const headings = [];
      for (const line of mdInput.value.split(/\r?\n/)) {
        const m = line.match(/^(#{1,3})\s+(.+)$/);
        if (m) {
          const slug = m[2].toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '');
          headings.push(`${'  '.repeat(m[1].length - 1)}- [${m[2].trim()}](#${slug})`);
        }
      }
      if (!headings.length) {
        showToast('No # headings found to build TOC');
        return;
      }
      mdInput.value = `## Table of Contents\n\n${headings.join('\n')}\n\n${mdInput.value}`;
      syncMarkdown();
      showToast(`Inserted TOC (${headings.length} headings)`);
    });
  }
  if (mdFromHtmlBtn && mdInput) {
    mdFromHtmlBtn.addEventListener('click', () => {
      const md = mdInput.value
        .replace(/<h1[^>]*>([\s\S]*?)<\/h1>/gi, '# $1\n\n')
        .replace(/<h2[^>]*>([\s\S]*?)<\/h2>/gi, '## $1\n\n')
        .replace(/<h3[^>]*>([\s\S]*?)<\/h3>/gi, '### $1\n\n')
        .replace(/<(strong|b)[^>]*>([\s\S]*?)<\/\1>/gi, '**$2**')
        .replace(/<(em|i)[^>]*>([\s\S]*?)<\/\1>/gi, '*$2*')
        .replace(/<code[^>]*>([\s\S]*?)<\/code>/gi, '`$1`')
        .replace(/<a[^>]*href="([^"]+)"[^>]*>([\s\S]*?)<\/a>/gi, '[$2]($1)')
        .replace(/<li[^>]*>([\s\S]*?)<\/li>/gi, '- $1\n')
        .replace(/<br\s*\/?>/gi, '\n')
        .replace(/<\/p>/gi, '\n\n')
        .replace(/<[^>]+>/g, '')
        .replace(/\n{3,}/g, '\n\n')
        .trim();
      mdInput.value = md;
      syncMarkdown();
      showToast('Converted HTML → Markdown');
    });
  }
  if (mdCopyHtml) {
    mdCopyHtml.addEventListener('click', async () => {
      try {
        await navigator.clipboard.writeText(mdPreview.innerHTML);
        showToast('Copied rendered HTML');
      } catch {
        showToast('Select and copy manually');
      }
    });
  }
  if (mdDlHtml) {
    mdDlHtml.addEventListener('click', () => {
      const full = buildStandaloneHtml(mdPreview.innerHTML);
      downloadBlob(new Blob([full], { type: 'text/html;charset=utf-8' }), 'sac-norad-document.html');
      trackEvent('data_md_export_html');
    });
  }
  if (mdPrintPdf) {
    mdPrintPdf.addEventListener('click', () => {
      const w = window.open('', '_blank', 'width=860,height=740');
      if (!w) {
        showToast('Allow pop-ups to print/save Markdown as PDF');
        return;
      }
      w.document.write(buildStandaloneHtml(mdPreview.innerHTML));
      w.document.close();
      w.focus();
      setTimeout(() => w.print(), 250);
    });
  }

  // =========================================================================
  // TAB 5: Live LaTeX Math & Document Studio (KaTeX)
  // =========================================================================
  const latexInput = document.getElementById('data-latex-input');
  const latexPreview = document.getElementById('data-latex-preview');
  const latexStatus = document.getElementById('data-latex-status');
  const latexChips = document.getElementById('data-latex-chips');
  const latexCopyBtn = document.getElementById('data-latex-copy');
  const latexDlTexBtn = document.getElementById('data-latex-dl-tex');
  const latexDlHtmlBtn = document.getElementById('data-latex-dl-html');
  const latexPrintBtn = document.getElementById('data-latex-print-pdf');

  function renderLatexDocument(src, katex) {
    const esc = (s) => String(s).replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;');
    let body = String(src || '');
    // Strip optional full-document preamble cleanly if pasted from Overleaf
    const docMatch = body.match(/\\begin\{document\}([\s\S]*?)\\end\{document\}/);
    if (docMatch) body = docMatch[1];
    body = body.replace(/^%.*$/gm, '');

    let mathCount = 0;
    let errCount = 0;
    const placeholders = [];

    const stashMath = (expr, displayMode) => {
      mathCount++;
      let html;
      try {
        html = katex.renderToString(expr.trim(), { displayMode, throwOnError: true, strict: false });
        if (displayMode) html = `<div class="latex-block">${html}</div>`;
      } catch (e) {
        errCount++;
        html = `<span class="latex-err">${esc(e.message || 'LaTeX syntax error')}</span>`;
      }
      const id = `@@LATEX_TOKEN_${placeholders.length}@@`;
      placeholders.push(html);
      return displayMode ? `\n\n${id}\n\n` : id;
    };

    // 1. Display environments: $$...$$, \[...\], \begin{equation|align|gather}...\end{...}
    body = body.replace(/\$\$([\s\S]+?)\$\$/g, (_, m) => stashMath(m, true));
    body = body.replace(/\\\[([\s\S]+?)\\\]/g, (_, m) => stashMath(m, true));
    body = body.replace(
      /\\begin\{(equation\*?|align\*?|gather\*?)\}([\s\S]+?)\\end\{\1\}/g,
      (_, env, inner) => stashMath(env.startsWith('align') ? `\\begin{aligned}${inner}\\end{aligned}` : inner, true)
    );

    // 2. Inline math: \(...\) and $...$
    body = body.replace(/\\\(([\s\S]+?)\\\)/g, (_, m) => stashMath(m, false));
    body = body.replace(/(?<!\\)\$([^$\n]+?)(?<!\\)\$/g, (_, m) => stashMath(m, false));

    // 3. Escape remaining prose and convert rich academic LaTeX document commands
    let html = esc(body)
      .replace(/\\title\{([^}]+)\}/g, '<h1 class="lx-doc-title">$1</h1>')
      .replace(/\\author\{([^}]+)\}/g, '<div class="lx-doc-meta">$1</div>')
      .replace(/\\date\{([^}]+)\}/g, '<div class="lx-doc-date">$1</div>')
      .replace(/\\section\*?\{([^}]+)\}/g, '<h2>$1</h2>')
      .replace(/\\subsection\*?\{([^}]+)\}/g, '<h3>$1</h3>')
      .replace(/\\subsubsection\*?\{([^}]+)\}/g, '<h4>$1</h4>')
      .replace(/\\textbf\{([^}]+)\}/g, '<strong>$1</strong>')
      .replace(/\\textit\{([^}]+)\}/g, '<em>$1</em>')
      .replace(/\\emph\{([^}]+)\}/g, '<em>$1</em>')
      .replace(/\\texttt\{([^}]+)\}/g, '<code>$1</code>')
      .replace(/\\underline\{([^}]+)\}/g, '<u>$1</u>')
      .replace(/\\cite\{([^}]+)\}/g, '<span class="lx-cite">[$1]</span>')
      .replace(/\\footnote\{([^}]+)\}/g, '<span class="lx-fn" title="$1">[*]</span>')
      .replace(/\\begin\{abstract\}([\s\S]*?)\\end\{abstract\}/g, '<div class="lx-abstract"><div class="lx-box-lbl">Abstract</div>$1</div>')
      .replace(/\\begin\{theorem\}([\s\S]*?)\\end\{theorem\}/g, '<div class="lx-theorem"><div class="lx-box-lbl">Theorem</div>$1</div>')
      .replace(/\\begin\{proof\}([\s\S]*?)\\end\{proof\}/g, '<div class="lx-proof"><div class="lx-box-lbl">Proof</div>$1<span class="lx-qed">∎</span></div>')
      .replace(/\\begin\{tabular\}\{[^}]*\}([\s\S]*?)\\end\{tabular\}/g, (_, inner) => {
        const cleanRows = inner
          .replace(/\\hline/g, '')
          .split(/\\\\/)
          .map((r) => r.trim())
          .filter(Boolean);
        if (!cleanRows.length) return '';
        const toCells = (r, tag) =>
          r
            .split('&amp;')
            .map((c) => `<${tag}>${c.trim()}</${tag}>`)
            .join('');
        const head = `<thead><tr>${toCells(cleanRows[0], 'th')}</tr></thead>`;
        const rowsHtml = cleanRows
          .slice(1)
          .map((r) => `<tr>${toCells(r, 'td')}</tr>`)
          .join('');
        return `<div class="data-table-wrap"><table class="data-table">${head}<tbody>${rowsHtml}</tbody></table></div>`;
      })
      .replace(/\\begin\{enumerate\}([\s\S]*?)\\end\{enumerate\}/g, (_, inner) => {
        const items = inner
          .split(/\\item\b/)
          .map((s) => s.trim())
          .filter(Boolean)
          .map((s) => `<li>${s}</li>`)
          .join('');
        return `<ol>${items}</ol>`;
      })
      .replace(/\\begin\{itemize\}([\s\S]*?)\\end\{itemize\}/g, (_, inner) => {
        const items = inner
          .split(/\\item\b/)
          .map((s) => s.trim())
          .filter(Boolean)
          .map((s) => `<li>${s}</li>`)
          .join('');
        return `<ul>${items}</ul>`;
      });

    html = html
      .split(/\n{2,}/)
      .map((blk) => blk.trim())
      .filter(Boolean)
      .map((blk) => (/^<(h[1-4]|ul|ol|div)\b|^@@LATEX_TOKEN_\d+@@$/.test(blk) ? blk : `<p>${blk.replace(/\n/g, ' ')}</p>`))
      .join('\n');

    html = html.replace(/@@LATEX_TOKEN_(\d+)@@/g, (_, idx) => placeholders[Number(idx)] || '');
    return { html, mathCount, errCount };
  }

  async function syncLatex() {
    if (!latexInput || !latexPreview) return;
    try {
      const katex = await ensureKatex();
      const { html, mathCount, errCount } = renderLatexDocument(latexInput.value, katex);
      latexPreview.innerHTML = html || '<p style="color:var(--text-tertiary);">Type LaTeX on the left to preview…</p>';
      if (latexStatus) {
        if (errCount > 0) {
          latexStatus.textContent = `✕ ${errCount} syntax issue${errCount === 1 ? '' : 's'} · ${mathCount} eq`;
          latexStatus.className = 'badge badge-danger';
        } else {
          latexStatus.textContent = `✓ Rendered ${mathCount} equation${mathCount === 1 ? '' : 's'} locally`;
          latexStatus.className = 'badge badge-success';
        }
      }
    } catch {
      if (latexStatus) {
        latexStatus.textContent = 'KaTeX unavailable offline until first load';
        latexStatus.className = 'badge badge-neutral';
      }
    }
  }

  function buildLatexStandaloneHtml(innerHtml) {
    return `<!DOCTYPE html><html lang="en"><head><meta charset="UTF-8"><meta name="viewport" content="width=device-width,initial-scale=1"><title>LaTeX Document — Sac-Norad</title><link rel="stylesheet" href="${CDN_LIBS.katexCss.url}" integrity="${CDN_LIBS.katexCss.integrity}" crossorigin="anonymous"><style>body{font-family:-apple-system,BlinkMacSystemFont,"SF Pro Text","Inter",sans-serif;max-width:760px;margin:48px auto;padding:0 24px;color:#1d1d1f;line-height:1.7;}h1,h2,h3,h4{letter-spacing:-0.02em;}.lx-doc-title{text-align:center;font-size:26px;margin-bottom:4px;}.lx-doc-meta,.lx-doc-date{text-align:center;color:#6e6e73;font-size:13.5px;margin-bottom:4px;}.lx-doc-date{margin-bottom:22px;}.latex-block{margin:16px 0;text-align:center;}.lx-abstract,.lx-theorem,.lx-proof{padding:12px 16px;border-radius:10px;margin:14px 0;background:#f5f5f7;}.lx-theorem{background:#eef6ff;border-left:3px solid #0071e3;}.lx-proof{border-left:3px solid #6e6e73;}.lx-box-lbl{font-size:11px;font-weight:700;text-transform:uppercase;letter-spacing:0.05em;color:#0071e3;margin-bottom:4px;}.lx-qed{float:right;font-weight:700;}.lx-cite{font-family:ui-monospace,Consolas,monospace;font-size:12px;color:#0071e3;}table{width:100%;border-collapse:collapse;margin:14px 0;font-size:13.5px;}th,td{border:1px solid #d2d2d7;padding:8px 10px;text-align:left;}th{background:#f5f5f7;}@media print{body{margin:20px auto;}}</style></head><body>${innerHtml}</body></html>`;
  }

  if (latexInput) {
    latexInput.addEventListener('input', syncLatex);
  }
  if (latexChips && latexInput) {
    latexChips.addEventListener('click', (e) => {
      const chip = e.target.closest('.dev-mini-chip');
      if (!chip) return;
      const snip = chip.dataset.snip || '';
      const start = latexInput.selectionStart ?? latexInput.value.length;
      const end = latexInput.selectionEnd ?? latexInput.value.length;
      const insert = `\n$$\n${snip}\n$$\n`;
      latexInput.value = latexInput.value.slice(0, start) + insert + latexInput.value.slice(end);
      latexInput.focus();
      latexInput.setSelectionRange(start + insert.length, start + insert.length);
      latexInput._refreshLatexIde?.();
      syncLatex();
    });
  }
  initLatexIde(latexInput, latexPreview, syncLatex);
  initLatexImporter(
    (tex) => {
      if (!latexInput) return;
      latexInput.value = tex;
      latexInput._refreshLatexIde?.();
      syncLatex();
      document.getElementById('data-pane-latex')?.scrollIntoView({ behavior: 'smooth', block: 'start' });
    },
    (snippet) => {
      if (!latexInput) return;
      const start = latexInput.selectionStart ?? latexInput.value.length;
      const end = latexInput.selectionEnd ?? latexInput.value.length;
      latexInput.value = latexInput.value.slice(0, start) + snippet + latexInput.value.slice(end);
      latexInput.focus();
      latexInput.setSelectionRange(start + snippet.length, start + snippet.length);
      latexInput._refreshLatexIde?.();
      syncLatex();
    }
  );
  if (latexCopyBtn && latexInput) {
    latexCopyBtn.addEventListener('click', async () => {
      try {
        await navigator.clipboard.writeText(latexInput.value);
        showToast('Copied LaTeX source');
      } catch {
        showToast('Select and copy manually');
      }
    });
  }
  if (latexDlTexBtn && latexInput) {
    latexDlTexBtn.addEventListener('click', () => {
      downloadBlob(new Blob([latexInput.value], { type: 'application/x-tex;charset=utf-8' }), 'sac-norad-document.tex');
      trackEvent('data_latex_dl_tex');
    });
  }
  if (latexDlHtmlBtn && latexPreview) {
    latexDlHtmlBtn.addEventListener('click', () => {
      downloadBlob(
        new Blob([buildLatexStandaloneHtml(latexPreview.innerHTML)], { type: 'text/html;charset=utf-8' }),
        'sac-norad-latex.html'
      );
      trackEvent('data_latex_dl_html');
    });
  }
  if (latexPrintBtn && latexPreview) {
    latexPrintBtn.addEventListener('click', () => {
      const w = window.open('', '_blank', 'width=880,height=740');
      if (!w) {
        showToast('Allow pop-ups to print/save LaTeX as PDF');
        return;
      }
      w.document.write(buildLatexStandaloneHtml(latexPreview.innerHTML));
      w.document.close();
      w.focus();
      setTimeout(() => w.print(), 400);
    });
  }

  // Support dropping .json, .csv, .yaml, .md, or .tex straight into Data Studio via Universal Drop
  registerToolLoader('data-studio', async (files) => {
    const f = files[0];
    if (!f) return;
    const text = await f.text();
    const lower = f.name.toLowerCase();
    if (lower.endsWith('.csv')) {
      setTab('csv');
      csvInput.value = text;
      csvToJsonBtn.click();
    } else if (lower.endsWith('.md') || lower.endsWith('.markdown')) {
      setTab('md');
      if (mdInput) {
        mdInput.value = text;
        syncMarkdown();
      }
    } else if (lower.endsWith('.docx')) {
      setTab('latex');
      const impHost = document.getElementById('data-latex-import-host');
      if (impHost && typeof impHost._importDocxFile === 'function') {
        await impHost._importDocxFile(f);
      }
    } else if (lower.endsWith('.tex') || lower.endsWith('.latex')) {
      setTab('latex');
      if (latexInput) {
        latexInput.value = text;
        latexInput._refreshLatexIde?.();
        syncLatex();
      }
    } else {
      setTab('json');
      jsonInput.value = text;
      validateJson(true);
    }
  });

  validateJson(true);
}
