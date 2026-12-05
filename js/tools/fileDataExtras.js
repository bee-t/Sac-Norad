// CSV Vector Charts, CSV Cleaner, Batch File Renamer, SHA-256 Duplicate Finder & Font Inspector
// 100% browser-local zero-dependency extras mounted cleanly into Data Studio & Compress Studio.

import { downloadBlob, ensureJsZip, formatBytes, showToast, trackEvent } from '../utils.js';

const CHART_PALETTE = ['#0071e3', '#34c759', '#ff9500', '#af52de', '#ff3b30', '#32ade6', '#5856d6', '#ff2d55'];

function escXml(s) {
  return String(s ?? '').replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;');
}

function buildChartSvg(rows, kind) {
  if (!rows || rows.length < 2) return '';
  const headers = rows[0];
  let valIdx = headers.length - 1;
  for (let c = 1; c < headers.length; c++) {
    const n = Number(String(rows[1][c] || '').replace(/[$,%\s,]/g, ''));
    if (Number.isFinite(n)) { valIdx = c; break; }
  }
  const items = rows.slice(1, 13).map((r, i) => ({
    label: String(r[0] || `Row ${i + 1}`).slice(0, 14),
    val: Math.max(0, Number(String(r[valIdx] || '0').replace(/[$,%\s,]/g, '')) || 0),
  }));
  const maxVal = Math.max(1, ...items.map((it) => it.val));
  const W = 600, H = 260;

  if (kind === 'donut') {
    const total = items.reduce((s, it) => s + it.val, 0) || 1;
    const cx = 165, cy = 130, r = 84;
    let angle = -Math.PI / 2;
    const slices = items.map((it, i) => {
      const sweep = (it.val / total) * Math.PI * 2;
      const x1 = cx + r * Math.cos(angle), y1 = cy + r * Math.sin(angle);
      angle += sweep;
      const x2 = cx + r * Math.cos(angle), y2 = cy + r * Math.sin(angle);
      const large = sweep > Math.PI ? 1 : 0;
      const col = CHART_PALETTE[i % CHART_PALETTE.length];
      return `<path d="M${cx},${cy} L${x1.toFixed(1)},${y1.toFixed(1)} A${r},${r} 0 ${large},1 ${x2.toFixed(1)},${y2.toFixed(1)} Z" fill="${col}"/>`;
    });
    const legend = items.slice(0, 8).map((it, i) => {
      const col = CHART_PALETTE[i % CHART_PALETTE.length];
      const pct = ((it.val / total) * 100).toFixed(1);
      return `<rect x="295" y="${26 + i * 26}" width="12" height="12" rx="3" fill="${col}"/>
        <text x="315" y="${36 + i * 26}" font-family="-apple-system,Inter,sans-serif" font-size="12" fill="#1d1d1f">${escXml(it.label)} (${pct}%)</text>`;
    });
    return `<svg xmlns="http://www.w3.org/2000/svg" width="${W}" height="${H}" viewBox="0 0 ${W} ${H}" style="max-width:100%;height:auto;">
      <rect width="100%" height="100%" rx="12" fill="#ffffff"/>
      ${slices.join('')}
      <circle cx="${cx}" cy="${cy}" r="42" fill="#ffffff"/>
      <text x="${cx}" y="${cy + 5}" text-anchor="middle" font-family="-apple-system,Inter,sans-serif" font-size="13" font-weight="700" fill="#1d1d1f">${escXml(headers[valIdx] || 'Total')}</text>
      ${legend.join('')}
    </svg>`;
  }

  const padL = 50, padR = 20, padT = 26, padB = 42;
  const cw = W - padL - padR, ch = H - padT - padB;
  const grid = [0, 0.25, 0.5, 0.75, 1].map((t) => {
    const y = padT + ch * (1 - t);
    const v = Math.round(maxVal * t);
    return `<line x1="${padL}" y1="${y}" x2="${W - padR}" y2="${y}" stroke="#e5e5ea" stroke-width="1"/>
      <text x="${padL - 8}" y="${y + 4}" text-anchor="end" font-family="ui-monospace,Consolas,monospace" font-size="10.5" fill="#6e6e73">${v}</text>`;
  });

  if (kind === 'line') {
    const pts = items.map((it, i) => {
      const x = padL + (items.length === 1 ? cw / 2 : (i / (items.length - 1)) * cw);
      const y = padT + ch * (1 - it.val / maxVal);
      return { x, y, ...it };
    });
    const d = pts.map((p, i) => `${i === 0 ? 'M' : 'L'}${p.x.toFixed(1)},${p.y.toFixed(1)}`).join(' ');
    const dots = pts.map((p) => `<circle cx="${p.x.toFixed(1)}" cy="${p.y.toFixed(1)}" r="4.5" fill="#0071e3" stroke="#ffffff" stroke-width="2"/>
      <text x="${p.x.toFixed(1)}" y="${H - 16}" text-anchor="middle" font-family="-apple-system,Inter,sans-serif" font-size="10.5" fill="#6e6e73">${escXml(p.label)}</text>`).join('');
    return `<svg xmlns="http://www.w3.org/2000/svg" width="${W}" height="${H}" viewBox="0 0 ${W} ${H}" style="max-width:100%;height:auto;">
      <rect width="100%" height="100%" rx="12" fill="#ffffff"/>
      ${grid.join('')}
      <path d="${d}" fill="none" stroke="#0071e3" stroke-width="2.6" stroke-linecap="round" stroke-linejoin="round"/>
      ${dots}
    </svg>`;
  }

  const slot = cw / items.length;
  const bw = Math.min(44, slot * 0.64);
  const bars = items.map((it, i) => {
    const bh = (it.val / maxVal) * ch;
    const x = padL + i * slot + (slot - bw) / 2;
    const y = padT + ch - bh;
    const col = CHART_PALETTE[i % CHART_PALETTE.length];
    return `<rect x="${x.toFixed(1)}" y="${y.toFixed(1)}" width="${bw.toFixed(1)}" height="${Math.max(2, bh).toFixed(1)}" rx="5" fill="${col}"/>
      <text x="${(x + bw / 2).toFixed(1)}" y="${H - 16}" text-anchor="middle" font-family="-apple-system,Inter,sans-serif" font-size="10.5" fill="#6e6e73">${escXml(it.label)}</text>`;
  });
  return `<svg xmlns="http://www.w3.org/2000/svg" width="${W}" height="${H}" viewBox="0 0 ${W} ${H}" style="max-width:100%;height:auto;">
    <rect width="100%" height="100%" rx="12" fill="#ffffff"/>
    ${grid.join('')}
    ${bars.join('')}
  </svg>`;
}

export function initCsvChartsAndCleaner(csvInput, csvOutput, parseCsv) {
  const host = document.getElementById('data-csv-pro-host');
  if (!host || !csvInput) return;
  host.innerHTML = `
  <div class="divider" style="margin:18px 0;"></div>
  <div class="toolbar-row">
    <h3 class="panel-title" style="margin:0;">CSV Vector Chart Maker &amp; Data Cleaner</h3>
    <div style="display:flex;gap:6px;flex-wrap:wrap;align-items:center;">
      <select id="csv-chart-kind" class="select" style="width:auto;padding:4px 8px;font-size:12px;">
        <option value="bar" selected>Bar Chart</option>
        <option value="line">Line Chart</option>
        <option value="donut">Donut Chart</option>
      </select>
      <button type="button" id="csv-chart-run" class="btn btn-primary btn-sm">Plot Chart</button>
      <button type="button" id="csv-chart-svg" class="btn btn-secondary btn-sm" disabled>Export SVG</button>
      <button type="button" id="csv-dedupe-btn" class="btn btn-secondary btn-sm">Dedupe Rows</button>
      <button type="button" id="csv-tsv-btn" class="btn btn-ghost btn-sm">→ TSV</button>
    </div>
  </div>
  <div id="csv-chart-preview" class="img-pro-stage" style="min-height:150px;background:#ffffff;">
    <span style="color:#6e6e73;font-size:13px;">Paste numeric CSV (e.g. Month,Revenue) and click Plot Chart</span>
  </div>`;

  const kindSel = document.getElementById('csv-chart-kind');
  const prevEl = document.getElementById('csv-chart-preview');
  const svgBtn = document.getElementById('csv-chart-svg');
  let lastSvg = '';

  function plot() {
    const raw = csvInput.value.trim() || 'Month,Revenue\nJan,1200\nFeb,1950\nMar,1680\nApr,2450\nMay,2890';
    if (!csvInput.value.trim()) csvInput.value = raw;
    const rows = parseCsv(raw);
    const svg = buildChartSvg(rows, kindSel.value);
    if (!svg) return showToast('Need at least a header row and one data row');
    lastSvg = svg;
    prevEl.innerHTML = svg;
    svgBtn.disabled = false;
    trackEvent('data_csv_chart', { kind: kindSel.value });
  }

  document.getElementById('csv-chart-run').addEventListener('click', plot);
  kindSel.addEventListener('change', () => { if (lastSvg) plot(); });
  svgBtn.addEventListener('click', () => {
    if (!lastSvg) return;
    downloadBlob(new Blob([lastSvg], { type: 'image/svg+xml' }), `sac-norad-chart-${kindSel.value}.svg`);
  });

  document.getElementById('csv-dedupe-btn').addEventListener('click', () => {
    const lines = csvInput.value.split(/\r?\n/).filter((l) => l.trim().length > 0);
    if (lines.length < 2) return;
    const seen = new Set();
    const out = [lines[0]];
    for (let i = 1; i < lines.length; i++) {
      if (!seen.has(lines[i])) { seen.add(lines[i]); out.push(lines[i]); }
    }
    const removed = lines.length - out.length;
    csvOutput.value = out.join('\n');
    showToast(`Removed ${removed} duplicate row${removed === 1 ? '' : 's'}`);
  });

  document.getElementById('csv-tsv-btn').addEventListener('click', () => {
    const rows = parseCsv(csvInput.value.trim());
    if (!rows.length) return;
    csvOutput.value = rows.map((r) => r.join('\t')).join('\n');
    showToast('Converted CSV → TSV');
  });
}

async function sha256File(file) {
  const buf = await file.arrayBuffer();
  const digest = await crypto.subtle.digest('SHA-256', buf);
  return Array.from(new Uint8Array(digest)).map((b) => b.toString(16).padStart(2, '0')).join('');
}

export function initFileUtilitiesPack() {
  const host = document.getElementById('comp-file-pro-host');
  if (!host) return;
  host.innerHTML = `
  <div class="two-col-io" style="margin-top:22px;">
    <div class="panel-elevated">
      <div class="toolbar-row">
        <h2 class="panel-title" style="margin:0;">Batch Rename (ZIP) &amp; Duplicate Finder</h2>
        <button type="button" id="futil-zip-btn" class="btn btn-primary btn-sm" disabled>Download Renamed ZIP</button>
      </div>
      <div class="field">
        <label class="field-label" for="futil-files">Select Multiple Files to Inspect, Deduplicate or Rename</label>
        <input id="futil-files" class="input" type="file" multiple />
      </div>
      <div class="inv-grid-3" style="margin-bottom:10px;">
        <input id="futil-prefix" class="input" type="text" placeholder="Prefix (e.g. 2026_)" />
        <input id="futil-find" class="input" type="text" placeholder="Find text" />
        <input id="futil-repl" class="input" type="text" placeholder="Replace with" />
      </div>
      <pre id="futil-out" class="code-pre" style="min-height:110px;">Select 2+ files to detect exact SHA-256 duplicates, analyze sizes &amp; batch-rename into a ZIP…</pre>
    </div>

    <div class="panel-elevated">
      <div class="toolbar-row">
        <h2 class="panel-title" style="margin:0;">Local Font Inspector (.ttf / .otf / .woff2)</h2>
        <span id="font-meta" class="badge badge-neutral">Ready</span>
      </div>
      <div class="field">
        <label class="field-label" for="font-file">Choose Font File</label>
        <input id="font-file" class="input" type="file" accept=".ttf,.otf,.woff,.woff2" />
      </div>
      <div id="font-preview" class="img-pro-stage" style="min-height:116px;flex-direction:column;gap:6px;text-align:center;">
        <div style="font-size:24px;font-weight:600;">The quick brown fox jumps over 0123456789</div>
        <div class="grid-meta">Drop any font file to preview glyphs &amp; inspect file size locally.</div>
      </div>
    </div>
  </div>`;

  const filesIn = document.getElementById('futil-files');
  const prefIn = document.getElementById('futil-prefix');
  const findIn = document.getElementById('futil-find');
  const replIn = document.getElementById('futil-repl');
  const outEl = document.getElementById('futil-out');
  const zipBtn = document.getElementById('futil-zip-btn');
  let selectedFiles = [];
  let cachedHashes = [];

  function renamedName(orig, idx) {
    let n = orig;
    if (findIn.value) n = n.split(findIn.value).join(replIn.value);
    return `${prefIn.value}${n}`;
  }

  function renderFileReport() {
    if (!selectedFiles.length) return;
    const byHash = new Map();
    cachedHashes.forEach((h, i) => {
      if (!byHash.has(h)) byHash.set(h, []);
      byHash.get(h).push(selectedFiles[i].name);
    });
    const dupGroups = [...byHash.values()].filter((g) => g.length > 1);
    const total = selectedFiles.reduce((s, f) => s + f.size, 0);
    const lines = [
      `Files: ${selectedFiles.length} · Total: ${formatBytes(total)} · Exact SHA-256 Duplicates: ${dupGroups.length} group(s)`,
      ...dupGroups.map((g) => `  ⚠ Duplicate: ${g.join(' == ')}`),
      '',
      ...selectedFiles.slice(0, 15).map((f, i) => `${f.name} (${formatBytes(f.size)}) → ${renamedName(f.name, i)}`),
    ];
    outEl.textContent = lines.join('\n');
  }

  filesIn.addEventListener('change', async () => {
    selectedFiles = Array.from(filesIn.files || []);
    zipBtn.disabled = !selectedFiles.length;
    if (!selectedFiles.length) return;
    outEl.textContent = 'Computing SHA-256 hashes locally…';
    cachedHashes = await Promise.all(selectedFiles.map(sha256File));
    renderFileReport();
    trackEvent('file_util_inspect', { count: selectedFiles.length });
  });
  [prefIn, findIn, replIn].forEach((el) => el.addEventListener('input', renderFileReport));

  zipBtn.addEventListener('click', async () => {
    if (!selectedFiles.length) return;
    const JSZip = await ensureJsZip();
    const zip = new JSZip();
    for (let i = 0; i < selectedFiles.length; i++) {
      zip.file(renamedName(selectedFiles[i].name, i), selectedFiles[i]);
    }
    const blob = await zip.generateAsync({ type: 'blob' });
    downloadBlob(blob, 'sac-norad-renamed.zip');
    showToast(`Exported ${selectedFiles.length} renamed file(s) as ZIP`);
    trackEvent('file_util_batch_rename', { count: selectedFiles.length });
  });

  // Local Font Inspector
  const fontIn = document.getElementById('font-file');
  const fontMeta = document.getElementById('font-meta');
  const fontPrev = document.getElementById('font-preview');
  fontIn.addEventListener('change', async () => {
    const f = fontIn.files?.[0];
    if (!f) return;
    try {
      const fam = `SacNoradPreview_${Date.now()}`;
      const face = new FontFace(fam, await f.arrayBuffer());
      await face.load();
      document.fonts.add(face);
      const ext = (f.name.split('.').pop() || '').toUpperCase();
      fontMeta.textContent = `${ext} · ${formatBytes(f.size)}`;
      fontMeta.className = 'badge badge-success';
      fontPrev.innerHTML = `<div style="font-family:'${fam}',sans-serif;font-size:28px;line-height:1.3;">Aa Bb Cc — The quick brown fox 0123456789</div>
        <div style="font-family:'${fam}',sans-serif;font-size:15px;opacity:0.8;">${escXml(f.name)} · Weight ${face.weight} · Style ${face.style}</div>`;
      trackEvent('font_inspector_load');
    } catch (err) {
      fontMeta.textContent = 'Invalid Font';
      fontMeta.className = 'badge badge-danger';
      showToast(`Could not load font: ${err.message}`);
    }
  });
}
