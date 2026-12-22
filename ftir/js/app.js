// Sac-Norad FTIR Talc Analysis Lab — 1-to-1 Browser Controller for my-app/app.py
import { median, processSpectrum } from './preprocessing.js';
import { DEFAULT_REGIONS, analyzeSpectrum, silicateRatio } from './peakAnalysis.js';
import { fitPeaks } from './deconvolution.js';
import { readTable, inferRatio, identifyLayout } from './tableParser.js';
import {
  buildSpectraTraces,
  buildDeconvolutionTraces,
  mountInteractiveLinePlot,
  mountBarChart,
  exportOverlayPngBytes,
} from './charts.js';
import { buildExcel, buildPdf, buildZipReport } from './reporting.js';
import { createTranslator } from './i18n.js';
import { decryptDataset } from './cryptoGate.js';
import { initTgaWorkspace } from './tgaUi.js?v=6';

const STORAGE_LANG_KEY = 'sac-norad-lang';
const STORAGE_THEME_KEY = 'sac-norad-theme';
const SESSION_PASS_KEY = 'sac-norad-ftir-pass';

const state = {
  lang: 'en',
  labMode: 'ftir', // 'ftir' | 'tga'
  tga: null,
  unlocked: false,
  encDemoBuffer: null,
  useDemo: true,
  demoBuffer: null,
  uploads: [], // { name, buffer }
  sources: [], // { filename, table, xcol, autoYs, selectedYs: Set, meta: Map<ycol, {...}> }
  regions: DEFAULT_REGIONS.map((r) => ({ ...r })),
  records: [],
  activeTab: 'spectra',
  spectraView: 'processed', // 'raw' | 'corrected' | 'processed'
  highlightRegions: false,
  compareSelected: new Set(),
  lastDeconv: null,
  plots: {
    spectra: null,
    comparison: null,
    deconvFit: null,
    deconvRes: null,
  },
};

const t = createTranslator(() => state.lang);

function esc(str) {
  return String(str ?? '').replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
}

function fmtNum(v, digits = 4) {
  if (typeof v !== 'number' || !Number.isFinite(v)) return '—';
  return v.toFixed(digits);
}

function downloadBlob(blob, filename) {
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = filename;
  document.body.appendChild(a);
  a.click();
  a.remove();
  setTimeout(() => URL.revokeObjectURL(url), 10000);
}

function getPreprocessingOpts() {
  const baseline = document.getElementById('opt-baseline').checked;
  const lamRaw = parseFloat(String(document.getElementById('opt-lam').value).replace(',', '.'));
  const lam = Number.isFinite(lamRaw) ? Math.min(1e10, Math.max(1e2, lamRaw)) : 1e6;
  const asym = parseFloat(document.getElementById('opt-asym').value) || 0.01;
  const smoothing = document.getElementById('opt-smoothing').checked;
  const windowSize = parseInt(document.getElementById('opt-window').value, 10) || 11;
  const poly = parseInt(document.getElementById('opt-poly').value, 10) || 3;
  const normalization = document.getElementById('opt-norm').value || 'None';
  const atrCorr = document.getElementById('opt-atr').checked;
  const prominence = parseFloat(document.getElementById('opt-prom').value) || 0.03;
  return { baseline, lam, asym, smoothing, windowSize, poly, normalization, atrCorr, prominence };
}

function syncDisabledControls() {
  const baseOn = document.getElementById('opt-baseline').checked;
  document.getElementById('wrap-lam').classList.toggle('disabled', !baseOn);
  document.getElementById('wrap-asym').classList.toggle('disabled', !baseOn);
  const sgOn = document.getElementById('opt-smoothing').checked;
  document.getElementById('wrap-window').classList.toggle('disabled', !sgOn);
  document.getElementById('wrap-poly').classList.toggle('disabled', !sgOn);
}

function applyLang(lang, persist = true) {
  state.lang = lang === 'fi' ? 'fi' : 'en';
  document.documentElement.lang = state.lang;
  document.title = t('page_title');

  if (persist) {
    try {
      localStorage.setItem(STORAGE_LANG_KEY, state.lang);
    } catch {}
  }

  document.querySelectorAll('.ftir-lang-btn[data-lang]').forEach((btn) => {
    btn.classList.toggle('active', btn.dataset.lang === state.lang);
  });

  document.querySelectorAll('[data-fi]').forEach((el) => {
    const key = el.dataset.fi;
    const val = t(key);
    el.textContent = val;
  });

  document.getElementById('scientific-info-banner').innerHTML = t('scientific_info');
  const lockInp = document.getElementById('lock-pass-input');
  if (lockInp) lockInp.placeholder = t('lock_placeholder');

  renderSourcesSection();
  renderRegionsTable();
  if (state.records.length) {
    renderResults();
  }
  state.tga?.applyLang();
}

function setLabMode(mode) {
  state.labMode = mode === 'tga' ? 'tga' : 'ftir';
  document.querySelectorAll('[data-lab-mode]').forEach((b) => {
    const active = b.dataset.labMode === state.labMode;
    b.classList.toggle('active', active);
    b.setAttribute('aria-selected', String(active));
  });
  if (!state.unlocked) return;
  document.getElementById('ftir-shell').classList.toggle('hidden', state.labMode !== 'ftir');
  document.getElementById('tga-shell').classList.toggle('hidden', state.labMode !== 'tga');
  if (state.labMode === 'tga') {
    state.tga?.ensureDemoLoaded();
  } else {
    Object.values(state.plots).forEach((p) => p?.rerender?.());
  }
}

function showGlobalAlert(msg, kind = 'warn') {
  const el = document.getElementById('global-alert');
  if (!msg) {
    el.classList.add('hidden');
    return;
  }
  el.className = `ftir-callout ${kind}`;
  el.textContent = msg;
}

async function fetchEncryptedDemo() {
  if (state.encDemoBuffer) return state.encDemoBuffer;
  const res = await fetch('./demo_talc_ftir.enc');
  if (!res.ok) throw new Error('ENC_MISSING');
  state.encDemoBuffer = await res.arrayBuffer();
  return state.encDemoBuffer;
}

async function loadDemoBuffer() {
  if (state.demoBuffer) return state.demoBuffer;
  throw new Error(t('lock_missing'));
}

async function unlockWithPassphrase(passphrase, silent = false) {
  const errEl = document.getElementById('lock-error');
  const submitBtn = document.getElementById('lock-submit-btn');
  if (!silent) {
    errEl.classList.add('hidden');
    submitBtn.disabled = true;
    submitBtn.textContent = t('lock_unlocking');
  }

  try {
    const encBuf = await fetchEncryptedDemo();
    const plainBuf = await decryptDataset(encBuf, passphrase);
    state.demoBuffer = plainBuf;
    state.unlocked = true;
    try {
      sessionStorage.setItem(SESSION_PASS_KEY, passphrase);
    } catch {}

    document.getElementById('ftir-lock-gate').classList.add('hidden');
    document.getElementById('lab-mode-switch').classList.remove('hidden');
    document.getElementById('ftir-lock-btn').classList.remove('hidden');
    document.getElementById('lock-pass-input').value = '';
    setLabMode(state.labMode);
    await rebuildSources(true);
    return true;
  } catch (err) {
    if (!silent) {
      errEl.textContent = err?.message === 'ENC_MISSING' ? t('lock_missing') : t('lock_wrong');
      errEl.classList.remove('hidden');
    } else {
      try {
        sessionStorage.removeItem(SESSION_PASS_KEY);
      } catch {}
    }
    return false;
  } finally {
    if (!silent) {
      submitBtn.disabled = false;
      submitBtn.textContent = t('lock_btn');
    }
  }
}

function lockWorkspace() {
  state.unlocked = false;
  state.demoBuffer = null;
  state.sources = [];
  state.records = [];
  state.lastDeconv = null;
  try {
    sessionStorage.removeItem(SESSION_PASS_KEY);
  } catch {}
  document.getElementById('ftir-shell').classList.add('hidden');
  document.getElementById('tga-shell').classList.add('hidden');
  document.getElementById('lab-mode-switch').classList.add('hidden');
  document.getElementById('ftir-lock-btn').classList.add('hidden');
  document.getElementById('ftir-lock-gate').classList.remove('hidden');
  document.getElementById('lock-error').classList.add('hidden');
  const inp = document.getElementById('lock-pass-input');
  if (inp) {
    inp.value = '';
    inp.focus();
  }
}

function createDefaultMeta(table, ycol) {
  const unitHint = String(table.firstRowStrings[ycol] || '').toLowerCase();
  const med = median(table.numericCols[ycol]);
  let defaultMode = 'Absorbance';
  if (unitHint.includes('transmittance') && Number.isFinite(med) && med < 2) {
    defaultMode = 'Transmittance (fraction)';
  } else if (unitHint.includes('transmittance')) {
    defaultMode = 'Transmittance (%)';
  }
  return {
    name: ycol,
    mgsi: inferRatio(ycol),
    additive: 'None',
    additive_conc: '',
    method: 'ATR diamond',
    data_mode: defaultMode,
  };
}

async function rebuildSources(autoAnalyze = false) {
  const rawSources = [];
  if (state.useDemo) {
    try {
      const buf = await loadDemoBuffer();
      rawSources.push({ filename: 'demo_talc_ftir.csv', buffer: buf });
    } catch (err) {
      showGlobalAlert(`demo_talc_ftir.csv: ${err.message}`, 'error');
    }
  }
  for (const up of state.uploads) {
    rawSources.push({ filename: up.name, buffer: up.buffer });
  }

  if (!rawSources.length) {
    state.sources = [];
    state.records = [];
    renderSourcesSection();
    document.getElementById('results-section').classList.add('hidden');
    document.getElementById('mixed-method-warn').classList.add('hidden');
    showGlobalAlert(t('empty_sources'), 'warn');
    return;
  }

  showGlobalAlert('');

  // Preserve existing metadata edits if same file is still loaded
  const prevByName = new Map(state.sources.map((s) => [s.filename, s]));
  const nextSources = [];

  for (const src of rawSources) {
    const existing = prevByName.get(src.filename);
    if (existing) {
      nextSources.push(existing);
      continue;
    }
    try {
      const table = await readTable(src.buffer, src.filename);
      const { xcol, spectra } = identifyLayout(table);
      const meta = new Map();
      for (const col of table.columns) {
        meta.set(col, createDefaultMeta(table, col));
      }
      nextSources.push({
        filename: src.filename,
        table,
        xcol,
        autoYs: spectra,
        selectedYs: new Set(spectra),
        meta,
      });
    } catch (err) {
      showGlobalAlert(`${src.filename}: ${err.message}`, 'error');
    }
  }

  state.sources = nextSources;
  renderSourcesSection();

  if (autoAnalyze) {
    runAnalysis();
  }
}

function renderUploadList() {
  const host = document.getElementById('upload-file-list');
  const clearBtn = document.getElementById('clear-uploads-btn');
  host.innerHTML = '';
  clearBtn.classList.toggle('hidden', state.uploads.length === 0);

  state.uploads.forEach((up, idx) => {
    const chip = document.createElement('div');
    chip.className = 'upload-chip';
    chip.innerHTML = `<span title="${esc(up.name)}">${esc(up.name)}</span><button type="button" aria-label="Remove">×</button>`;
    chip.querySelector('button').addEventListener('click', () => {
      state.uploads.splice(idx, 1);
      renderUploadList();
      rebuildSources(true);
    });
    host.appendChild(chip);
  });
}

function renderSourcesSection() {
  const host = document.getElementById('sources-container');
  host.innerHTML = '';

  state.sources.forEach((src, sIdx) => {
    const details = document.createElement('details');
    details.className = 'file-expander';
    details.open = true;

    const summary = document.createElement('summary');
    summary.innerHTML = `<span>${esc(src.filename)} · ${esc(t('spectra_detected', { N: src.selectedYs.size }))}</span><span style="font-size:11.5px;color:var(--ftir-text-3);">▾</span>`;
    details.appendChild(summary);

    const body = document.createElement('div');
    body.className = 'file-expander-body';

    // Column pickers
    const picker = document.createElement('div');
    picker.className = 'col-picker-grid';

    // Wavenumber select
    const xWrap = document.createElement('div');
    xWrap.innerHTML = `<div class="sb-label-row"><label>${esc(t('wn_col'))}</label></div>`;
    const xSel = document.createElement('select');
    xSel.className = 'ftir-select';
    src.table.columns.forEach((col) => {
      const opt = document.createElement('option');
      opt.value = col;
      opt.textContent = col;
      if (col === src.xcol) opt.selected = true;
      xSel.appendChild(opt);
    });
    xSel.addEventListener('change', () => {
      src.xcol = xSel.value;
    });
    xWrap.appendChild(xSel);
    picker.appendChild(xWrap);

    // Intensity columns chips
    const yWrap = document.createElement('div');
    const yHead = document.createElement('div');
    yHead.className = 'chip-toolbar';
    yHead.innerHTML = `<span style="font-size:12.5px;font-weight:500;color:var(--ftir-text-2);">${esc(t('int_cols'))}</span>`;
    const yBtns = document.createElement('div');
    yBtns.style.display = 'flex';
    yBtns.style.gap = '6px';

    const btnAll = document.createElement('button');
    btnAll.type = 'button';
    btnAll.className = 'ftir-btn sm';
    btnAll.textContent = t('select_all');
    btnAll.addEventListener('click', () => {
      src.selectedYs = new Set(src.autoYs);
      renderSourcesSection();
    });

    const btnNone = document.createElement('button');
    btnNone.type = 'button';
    btnNone.className = 'ftir-btn sm';
    btnNone.textContent = t('select_none');
    btnNone.addEventListener('click', () => {
      src.selectedYs.clear();
      renderSourcesSection();
    });

    yBtns.append(btnAll, btnNone);
    yHead.appendChild(yBtns);
    yWrap.appendChild(yHead);

    const chips = document.createElement('div');
    chips.className = 'col-chips';
    src.table.columns.forEach((col) => {
      if (col === src.xcol) return;
      const chip = document.createElement('button');
      chip.type = 'button';
      chip.className = `col-chip${src.selectedYs.has(col) ? ' selected' : ''}`;
      chip.textContent = col;
      chip.addEventListener('click', () => {
        if (src.selectedYs.has(col)) src.selectedYs.delete(col);
        else src.selectedYs.add(col);
        renderSourcesSection();
      });
      chips.appendChild(chip);
    });
    yWrap.appendChild(chips);
    picker.appendChild(yWrap);
    body.appendChild(picker);

    const autoNote = document.createElement('div');
    autoNote.className = 'sb-help';
    autoNote.textContent = t('auto_note');
    body.appendChild(autoNote);

    // Editable sample metadata table
    const selectedCols = src.table.columns.filter((c) => src.selectedYs.has(c));
    if (selectedCols.length) {
      const wrap = document.createElement('div');
      wrap.className = 'meta-table-wrap';
      const tbl = document.createElement('table');
      tbl.className = 'meta-table';
      tbl.innerHTML = `<thead><tr>
        <th>${esc(t('sample_name'))}</th>
        <th style="width:110px;">${esc(t('nominal_mgsi'))}</th>
        <th style="width:130px;">${esc(t('additive'))}</th>
        <th style="width:120px;">${esc(t('additive_conc'))}</th>
        <th style="width:138px;">${esc(t('method'))}</th>
        <th style="width:195px;">${esc(t('input_signal'))}</th>
      </tr></thead>`;
      const tbody = document.createElement('tbody');

      selectedCols.forEach((ycol) => {
        const m = src.meta.get(ycol) || createDefaultMeta(src.table, ycol);
        src.meta.set(ycol, m);
        const tr = document.createElement('tr');
        tr.innerHTML = `
          <td><input class="ftir-input" data-k="name" value="${esc(m.name)}" /></td>
          <td><input class="ftir-input" data-k="mgsi" type="number" min="0" max="5" step="0.01" value="${esc(m.mgsi)}" /></td>
          <td><input class="ftir-input" data-k="additive" value="${esc(m.additive)}" /></td>
          <td><input class="ftir-input" data-k="additive_conc" value="${esc(m.additive_conc)}" /></td>
          <td>
            <select class="ftir-select" data-k="method">
              <option value="ATR diamond"${m.method === 'ATR diamond' ? ' selected' : ''}>${esc(t('method_atr'))}</option>
              <option value="KBr pellet"${m.method === 'KBr pellet' ? ' selected' : ''}>${esc(t('method_kbr'))}</option>
            </select>
          </td>
          <td>
            <select class="ftir-select" data-k="data_mode">
              <option value="Absorbance"${m.data_mode === 'Absorbance' ? ' selected' : ''}>${esc(t('mode_abs'))}</option>
              <option value="Transmittance (fraction)"${m.data_mode === 'Transmittance (fraction)' ? ' selected' : ''}>${esc(t('mode_tfrac'))}</option>
              <option value="Transmittance (%)"${m.data_mode === 'Transmittance (%)' ? ' selected' : ''}>${esc(t('mode_tpct'))}</option>
            </select>
          </td>`;

        tr.querySelectorAll('input, select').forEach((inp) => {
          inp.addEventListener('change', () => {
            const k = inp.dataset.k;
            m[k] = k === 'mgsi' ? parseFloat(inp.value) || 0 : inp.value;
          });
        });

        tbody.appendChild(tr);
      });

      tbl.appendChild(tbody);
      wrap.appendChild(tbl);
      body.appendChild(wrap);
    }

    details.appendChild(body);
    host.appendChild(details);
  });
}

function renderRegionsTable() {
  const tbody = document.getElementById('regions-tbody');
  tbody.innerHTML = '';

  state.regions.forEach((reg, idx) => {
    const tr = document.createElement('tr');
    tr.innerHTML = `
      <td><input class="ftir-input" data-k="name" value="${esc(reg.name)}" /></td>
      <td><input class="ftir-input" data-k="lo" type="number" step="0.1" value="${reg.lo.toFixed(1)}" /></td>
      <td><input class="ftir-input" data-k="hi" type="number" step="0.1" value="${reg.hi.toFixed(1)}" /></td>
      <td style="text-align:center;"><button type="button" class="del-row-btn" aria-label="Remove">×</button></td>`;

    tr.querySelectorAll('input').forEach((inp) => {
      inp.addEventListener('change', () => {
        const k = inp.dataset.k;
        if (k === 'name') reg.name = inp.value;
        else reg[k] = parseFloat(inp.value) || 0;
      });
    });

    tr.querySelector('.del-row-btn').addEventListener('click', () => {
      state.regions.splice(idx, 1);
      renderRegionsTable();
    });

    tbody.appendChild(tr);
  });
}

function buildInterpretationSentences(records, langOverride = null) {
  if (!records.length) return [];
  const prevLang = state.lang;
  if (langOverride) state.lang = langOverride;

  const lines = [];
  const posVals = [];
  const ratioVals = [];

  for (const r of records) {
    const row = r.analysis.find((q) => q.Region === 'Si-O stretching');
    if (row && Number.isFinite(row['Main_peak_cm-1'])) {
      posVals.push(row['Main_peak_cm-1']);
    }
    if (Number.isFinite(r.ratio)) {
      ratioVals.push(r.ratio);
    }
  }

  if (posVals.length) {
    lines.push(
      t('interp_obs_pos', {
        MIN: Math.min(...posVals).toFixed(1),
        MAX: Math.max(...posVals).toFixed(1),
      })
    );
  }
  if (ratioVals.length) {
    lines.push(
      t('interp_obs_ratio', {
        MIN: Math.min(...ratioVals).toFixed(3),
        MAX: Math.max(...ratioVals).toFixed(3),
      })
    );
  }
  lines.push(t('interp_possible'));
  lines.push(t('interp_hypothesis'));

  state.lang = prevLang;
  return lines;
}

function runAnalysis() {
  const btn = document.getElementById('analyze-btn');
  btn.disabled = true;
  btn.textContent = t('analyzing');

  requestAnimationFrame(() => {
    try {
      const opts = getPreprocessingOpts();
      const validRegions = state.regions.filter(
        (r) => r.name.trim().length > 0 && Number.isFinite(r.lo) && Number.isFinite(r.hi)
      );

      const records = [];
      for (const src of state.sources) {
        const xArr = src.table.numericCols[src.xcol];
        if (!xArr) continue;
        const selectedCols = src.table.columns.filter((c) => src.selectedYs.has(c));
        for (const ycol of selectedCols) {
          const yArr = src.table.numericCols[ycol];
          const meta = src.meta.get(ycol) || createDefaultMeta(src.table, ycol);
          const proc = processSpectrum(xArr, yArr, {
            dataMode: meta.data_mode,
            als: opts.baseline,
            lam: opts.lam,
            p: opts.asym,
            smoothing: opts.smoothing,
            window: opts.windowSize,
            polyorder: opts.poly,
            atr: opts.atrCorr && String(meta.method).startsWith('ATR'),
            normalization: opts.normalization,
          });
          if (proc.x.length < 20) continue;
          const analysis = analyzeSpectrum(proc.x, proc.processed, validRegions, opts.prominence);
          records.push({
            file: src.filename,
            name: meta.name,
            mgsi: meta.mgsi,
            additive: meta.additive,
            additive_conc: meta.additive_conc,
            method: meta.method,
            data_mode: meta.data_mode,
            proc,
            analysis,
            ratio: silicateRatio(analysis),
          });
        }
      }

      state.records = records;
      state.lastDeconv = null;
      state.compareSelected = new Set(records.map((r) => r.name));

      if (!records.length) {
        document.getElementById('results-section').classList.add('hidden');
        document.getElementById('mixed-method-warn').classList.add('hidden');
        showGlobalAlert(t('no_valid_spectra'), 'error');
      } else {
        showGlobalAlert('');
        const methods = new Set(records.map((r) => r.method));
        document.getElementById('mixed-method-warn').classList.toggle('hidden', methods.size <= 1);
        document.getElementById('results-section').classList.remove('hidden');
        renderResults();
      }
    } finally {
      btn.disabled = false;
      btn.textContent = t('analyze_btn');
    }
  });
}

function renderResults() {
  renderKpis();
  renderSpectraTab();
  renderMetricsTab();
  renderComparisonControls();
  renderComparisonTab();
  renderDeconvControls();
  renderInterpretationTab();
}

function renderKpis() {
  const recs = state.records;
  let warnCount = 0;
  const ratios = [];
  for (const r of recs) {
    if (Number.isFinite(r.ratio)) ratios.push(r.ratio);
    for (const q of r.analysis) {
      if (q.Warning) warnCount++;
    }
  }
  const ratioStr = ratios.length
    ? `${Math.min(...ratios).toFixed(2)} – ${Math.max(...ratios).toFixed(2)}`
    : '—';

  document.getElementById('kpi-grid').innerHTML = `
    <div class="kpi-card"><div class="kpi-label">${esc(t('summary_samples'))}</div><div class="kpi-val">${recs.length}</div></div>
    <div class="kpi-card"><div class="kpi-label">${esc(t('summary_regions'))}</div><div class="kpi-val">${state.regions.length}</div></div>
    <div class="kpi-card"><div class="kpi-label">${esc(t('summary_ratio'))}</div><div class="kpi-val">${esc(ratioStr)}</div></div>
    <div class="kpi-card"><div class="kpi-label">${esc(t('summary_warnings'))}</div><div class="kpi-val">${warnCount}</div></div>`;
}

function renderSpectraTab() {
  const host = document.getElementById('spectra-plot');
  state.plots.spectra?.destroy();

  const titleKey =
    state.spectraView === 'raw'
      ? 'title_raw'
      : state.spectraView === 'corrected'
      ? 'title_corr'
      : 'title_proc';

  state.plots.spectra = mountInteractiveLinePlot(host, {
    traces: buildSpectraTraces(state.records, state.spectraView),
    title: t(titleKey),
    xTitle: t('axis_wn'),
    yTitle: t('axis_int'),
    legendTitle: t('legend_sample'),
    zoomHint: t('zoom_hint'),
    reverseX: true,
    highlightRegions: state.highlightRegions ? state.regions : null,
    height: 490,
  });
}

function renderMetricsTab() {
  const tbl = document.getElementById('metrics-table');
  const cols = [
    'Sample',
    'Nominal Mg/Si',
    'Additive',
    'Region',
    'Lower_cm-1',
    'Upper_cm-1',
    'Main_peak_cm-1',
    'Maximum_intensity',
    'Area',
    'FWHM_cm-1',
    'Peak_count',
    'Detected_peaks_cm-1',
    'Warning',
  ];

  const rows = [];
  let warnCount = 0;
  for (const r of state.records) {
    for (const q of r.analysis) {
      if (q.Warning) warnCount++;
      rows.push({
        Sample: r.name,
        'Nominal Mg/Si': r.mgsi,
        Additive: r.additive,
        ...q,
      });
    }
  }

  const warnBanner = document.getElementById('metrics-warn-banner');
  if (warnCount > 0) {
    warnBanner.textContent = t('baseline_warn_count', { N: warnCount });
    warnBanner.classList.remove('hidden');
  } else {
    warnBanner.classList.add('hidden');
  }

  const thead = `<thead><tr>${cols.map((c) => `<th>${esc(c)}</th>`).join('')}</tr></thead>`;
  const tbody = rows
    .map((row) => {
      const tds = cols
        .map((c) => {
          const v = row[c];
          if (c === 'Warning') return `<td class="warn-cell">${esc(v)}</td>`;
          if (typeof v === 'number') {
            const digits = c === 'Peak_count' ? 0 : c === 'Nominal Mg/Si' ? 2 : c.includes('Lower') || c.includes('Upper') ? 1 : 4;
            return `<td class="num">${fmtNum(v, digits)}</td>`;
          }
          return `<td>${esc(v)}</td>`;
        })
        .join('');
      return `<tr>${tds}</tr>`;
    })
    .join('');

  tbl.innerHTML = `${thead}<tbody>${tbody}</tbody>`;
}

function renderComparisonControls() {
  const chips = document.getElementById('compare-sample-chips');
  chips.innerHTML = '';
  state.records.forEach((r) => {
    const btn = document.createElement('button');
    btn.type = 'button';
    btn.className = `col-chip${state.compareSelected.has(r.name) ? ' selected' : ''}`;
    btn.textContent = r.name;
    btn.addEventListener('click', () => {
      if (state.compareSelected.has(r.name)) state.compareSelected.delete(r.name);
      else state.compareSelected.add(r.name);
      renderComparisonControls();
      renderComparisonTab();
    });
    chips.appendChild(btn);
  });

  const regSel = document.getElementById('cmp-region');
  const prev = regSel.value;
  regSel.innerHTML = '';
  state.regions.forEach((r) => {
    const opt = document.createElement('option');
    opt.value = r.name;
    opt.textContent = r.name;
    regSel.appendChild(opt);
  });
  if (prev && state.regions.some((r) => r.name === prev)) regSel.value = prev;
}

function renderComparisonTab() {
  const chosen = state.records.filter((r) => state.compareSelected.has(r.name));
  const metric = document.getElementById('cmp-metric').value || 'Area';
  const region = document.getElementById('cmp-region').value || state.regions[0]?.name || '';

  const labels = [];
  const values = [];
  for (const r of chosen) {
    const q = r.analysis.find((a) => a.Region === region);
    labels.push(r.name);
    values.push(q ? q[metric] : NaN);
  }

  state.plots.comparison?.destroy();
  state.plots.comparison = mountBarChart(document.getElementById('comparison-chart'), {
    labels,
    values,
    title: `${metric} · ${region}`,
    xTitle: t('legend_sample'),
    yTitle: metric,
  });

  const ratioTbl = document.getElementById('ratio-table');
  const rHead = `<thead><tr>
    <th>${esc(t('legend_sample'))}</th>
    <th>${esc(t('nominal_mgsi'))}</th>
    <th>${esc(t('ratio_col'))}</th>
    <th>${esc(t('additive'))}</th>
  </tr></thead>`;
  const rBody = chosen
    .map(
      (r) => `<tr>
        <td>${esc(r.name)}</td>
        <td class="num">${fmtNum(r.mgsi, 2)}</td>
        <td class="num">${fmtNum(r.ratio, 4)}</td>
        <td>${esc(r.additive)}</td>
      </tr>`
    )
    .join('');
  ratioTbl.innerHTML = `${rHead}<tbody>${rBody}</tbody>`;
}

function renderDeconvControls() {
  const sampSel = document.getElementById('dec-sample');
  const prevS = sampSel.value;
  sampSel.innerHTML = '';
  state.records.forEach((r) => {
    const opt = document.createElement('option');
    opt.value = r.name;
    opt.textContent = r.name;
    sampSel.appendChild(opt);
  });
  if (prevS && state.records.some((r) => r.name === prevS)) sampSel.value = prevS;

  const regSel = document.getElementById('dec-region');
  const prevR = regSel.value;
  regSel.innerHTML = '';
  state.regions.forEach((r) => {
    const opt = document.createElement('option');
    opt.value = r.name;
    opt.textContent = r.name;
    regSel.appendChild(opt);
  });
  if (prevR && state.regions.some((r) => r.name === prevR)) regSel.value = prevR;
  else if (state.regions.some((r) => r.name === 'Si-O stretching')) regSel.value = 'Si-O stretching';

  document.getElementById('deconv-placeholder').classList.toggle('hidden', Boolean(state.lastDeconv));
  document.getElementById('deconv-results').classList.toggle('hidden', !state.lastDeconv);
  if (state.lastDeconv) renderDeconvPlots();
}

function runDeconvolution() {
  const sampleName = document.getElementById('dec-sample').value;
  const regName = document.getElementById('dec-region').value;
  const kind = document.getElementById('dec-kind').value;
  const nComp = parseInt(document.getElementById('dec-n').value, 10) || 3;

  const rec = state.records.find((r) => r.name === sampleName);
  const reg = state.regions.find((r) => r.name === regName);
  if (!rec || !reg) return;

  const btn = document.getElementById('fit-peaks-btn');
  btn.disabled = true;
  btn.textContent = t('fitting');

  requestAnimationFrame(() => {
    try {
      const lo = Math.min(reg.lo, reg.hi);
      const hi = Math.max(reg.lo, reg.hi);
      const xs = [];
      const ys = [];
      for (let i = 0; i < rec.proc.x.length; i++) {
        const xv = rec.proc.x[i];
        if (xv >= lo && xv <= hi) {
          xs.push(xv);
          ys.push(rec.proc.processed[i]);
        }
      }
      if (xs.length < 5) {
        showGlobalAlert(t('no_valid_spectra'), 'error');
        return;
      }

      const fit = fitPeaks(xs, ys, nComp, kind);
      state.lastDeconv = { fit, kind, sampleName, regName };
      document.getElementById('deconv-placeholder').classList.add('hidden');
      document.getElementById('deconv-results').classList.remove('hidden');
      renderDeconvPlots();
    } finally {
      btn.disabled = false;
      btn.textContent = t('fit_btn');
    }
  });
}

function renderDeconvPlots() {
  if (!state.lastDeconv) return;
  const { fit, kind } = state.lastDeconv;

  state.plots.deconvFit?.destroy();
  state.plots.deconvFit = mountInteractiveLinePlot(document.getElementById('deconv-fit-plot'), {
    traces: buildDeconvolutionTraces(fit, {
      observed: t('observed'),
      component: t('component'),
      combined: t('combined_fit'),
    }),
    title: `${kind} · R² = ${Number.isFinite(fit.r_squared) ? fit.r_squared.toFixed(4) : 'NaN'}`,
    xTitle: t('axis_wn'),
    yTitle: t('axis_int'),
    legendTitle: t('component'),
    zoomHint: t('zoom_hint'),
    reverseX: true,
    height: 410,
  });

  // Parameters table
  const pTbl = document.getElementById('deconv-params-table');
  const cols = ['Component', 'Position_cm-1', 'Height', 'FWHM_cm-1', 'Area'];
  pTbl.innerHTML =
    `<thead><tr>${cols.map((c) => `<th>${esc(c)}</th>`).join('')}</tr></thead><tbody>` +
    fit.parameters
      .map(
        (p) =>
          `<tr><td class="num">${p.Component}</td><td class="num">${fmtNum(p['Position_cm-1'], 2)}</td><td class="num">${fmtNum(p.Height, 4)}</td><td class="num">${fmtNum(p['FWHM_cm-1'], 2)}</td><td class="num">${fmtNum(p.Area, 4)}</td></tr>`
      )
      .join('') +
    '</tbody>';

  // Residuals plot
  state.plots.deconvRes?.destroy();
  state.plots.deconvRes = mountInteractiveLinePlot(document.getElementById('deconv-res-plot'), {
    traces: [
      {
        name: t('residuals_title'),
        x: fit.x,
        y: fit.residual,
        color: '#2563eb',
        width: 1.5,
      },
    ],
    title: t('residuals_title'),
    xTitle: t('axis_wn'),
    yTitle: t('residuals_title'),
    zoomHint: t('zoom_hint'),
    reverseX: true,
    hlineZero: true,
    showLegend: false,
    height: 250,
  });
}

function renderInterpretationTab() {
  const sentences = buildInterpretationSentences(state.records);
  document.getElementById('interp-list').innerHTML = sentences.map((s) => `<li>${esc(s)}</li>`).join('');
}

async function handleExport(mode) {
  if (!state.records.length) return;
  const zipBtn = document.getElementById('download-zip-btn');
  const xlsxBtn = document.getElementById('download-xlsx-btn');
  const pdfBtn = document.getElementById('download-pdf-btn');
  const status = document.getElementById('export-status');

  zipBtn.disabled = xlsxBtn.disabled = pdfBtn.disabled = true;
  status.textContent = t('building_zip');

  try {
    // Keep exported PDF/Excel report text in standard WinAnsi English (exact match to reporting.py)
    const interpText = buildInterpretationSentences(state.records, 'en').join(' ');

    if (mode === 'xlsx') {
      const bytes = await buildExcel(state.records);
      downloadBlob(
        new Blob([bytes], { type: 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet' }),
        'Talc_FTIR_Analysis.xlsx'
      );
    } else if (mode === 'pdf') {
      const png = await exportOverlayPngBytes(state.records, 'processed', 'Processed spectra');
      const pdfBytes = await buildPdf(state.records, png, interpText);
      downloadBlob(new Blob([pdfBytes], { type: 'application/pdf' }), 'Talc_FTIR_Report.pdf');
    } else {
      const png = await exportOverlayPngBytes(state.records, 'processed', 'Processed spectra');
      const zipBlob = await buildZipReport(state.records, png, interpText);
      downloadBlob(zipBlob, 'Talc_FTIR_Analysis_Report.zip');
    }
  } catch (err) {
    showGlobalAlert(`Export error: ${err.message}`, 'error');
  } finally {
    zipBtn.disabled = xlsxBtn.disabled = pdfBtn.disabled = false;
    status.textContent = t('export_caption');
  }
}

function bindEvents() {
  // Language switcher
  document.querySelectorAll('.ftir-lang-btn[data-lang]').forEach((btn) => {
    btn.addEventListener('click', () => applyLang(btn.dataset.lang, true));
  });

  // Theme toggle
  document.getElementById('ftir-theme-btn').addEventListener('click', () => {
    const next = document.documentElement.getAttribute('data-theme') === 'dark' ? 'light' : 'dark';
    document.documentElement.setAttribute('data-theme', next);
    try {
      localStorage.setItem(STORAGE_THEME_KEY, next);
    } catch {}
    Object.values(state.plots).forEach((p) => p?.rerender?.());
    state.tga?.renderPlots();
  });

  // Lab mode switcher (FTIR | TGA / DTG)
  document.querySelectorAll('[data-lab-mode]').forEach((btn) => {
    btn.addEventListener('click', () => setLabMode(btn.dataset.labMode));
  });

  // Mobile sidebar toggle
  const getActiveSidebar = () =>
    document.getElementById(state.labMode === 'tga' ? 'tga-sidebar' : 'ftir-sidebar');
  document.getElementById('ftir-sidebar-toggle').addEventListener('click', () => {
    getActiveSidebar()?.classList.toggle('open');
  });
  document.addEventListener('click', (e) => {
    const sb = getActiveSidebar();
    if (
      sb?.classList.contains('open') &&
      !e.target.closest('.ftir-sidebar') &&
      !e.target.closest('#ftir-sidebar-toggle')
    ) {
      sb.classList.remove('open');
    }
  });

  // Demo toggle
  document.getElementById('use-demo-toggle').addEventListener('change', (e) => {
    state.useDemo = e.target.checked;
    rebuildSources(true);
  });

  // File upload + drag & drop
  const fileInput = document.getElementById('file-upload-input');
  const dropzone = document.getElementById('upload-dropzone');
  document.getElementById('file-upload-btn').addEventListener('click', () => fileInput.click());

  async function ingestFiles(fileList) {
    const files = Array.from(fileList || []);
    if (!files.length) return;
    for (const f of files) {
      const buffer = await f.arrayBuffer();
      const existingIdx = state.uploads.findIndex((u) => u.name === f.name);
      if (existingIdx >= 0) state.uploads[existingIdx] = { name: f.name, buffer };
      else state.uploads.push({ name: f.name, buffer });
    }
    renderUploadList();
    await rebuildSources(true);
  }

  fileInput.addEventListener('change', () => {
    ingestFiles(fileInput.files);
    fileInput.value = '';
  });

  dropzone.addEventListener('dragover', (e) => {
    e.preventDefault();
    dropzone.classList.add('drag-over');
  });
  dropzone.addEventListener('dragleave', () => dropzone.classList.remove('drag-over'));
  dropzone.addEventListener('drop', (e) => {
    e.preventDefault();
    dropzone.classList.remove('drag-over');
    ingestFiles(e.dataTransfer?.files);
  });

  document.getElementById('clear-uploads-btn').addEventListener('click', () => {
    state.uploads = [];
    renderUploadList();
    rebuildSources(true);
  });

  // Preprocessing sliders & checkboxes
  document.getElementById('opt-baseline').addEventListener('change', syncDisabledControls);
  document.getElementById('opt-smoothing').addEventListener('change', syncDisabledControls);
  document.getElementById('opt-asym').addEventListener('input', (e) => {
    document.getElementById('val-asym').textContent = parseFloat(e.target.value).toFixed(3);
  });
  document.getElementById('opt-window').addEventListener('input', (e) => {
    document.getElementById('val-window').textContent = e.target.value;
  });
  document.getElementById('opt-poly').addEventListener('input', (e) => {
    document.getElementById('val-poly').textContent = e.target.value;
  });
  document.getElementById('opt-prom').addEventListener('input', (e) => {
    document.getElementById('val-prom').textContent = parseFloat(e.target.value).toFixed(3);
  });

  // Regions buttons
  document.getElementById('add-region-btn').addEventListener('click', () => {
    state.regions.push({ name: 'Custom region', lo: 800.0, hi: 900.0 });
    renderRegionsTable();
  });
  document.getElementById('reset-regions-btn').addEventListener('click', () => {
    state.regions = DEFAULT_REGIONS.map((r) => ({ ...r }));
    renderRegionsTable();
  });

  // Analyze button
  document.getElementById('analyze-btn').addEventListener('click', runAnalysis);

  // Result tabs (scoped strictly to FTIR tabs so TGA tabs stay independent)
  document.querySelectorAll('#ftir-shell .ftir-tab[data-tab]').forEach((tabBtn) => {
    tabBtn.addEventListener('click', () => {
      const target = tabBtn.dataset.tab;
      state.activeTab = target;
      document.querySelectorAll('#ftir-shell .ftir-tab[data-tab]').forEach((b) => b.classList.toggle('active', b.dataset.tab === target));
      document.querySelectorAll('#ftir-shell .tab-pane[data-pane]').forEach((p) => p.classList.toggle('active', p.dataset.pane === target));
      // Rerender canvas charts when becoming visible so dimensions are exact
      requestAnimationFrame(() => {
        if (target === 'spectra') state.plots.spectra?.rerender();
        if (target === 'comparison') state.plots.comparison?.rerender();
        if (target === 'deconv') {
          state.plots.deconvFit?.rerender();
          state.plots.deconvRes?.rerender();
        }
      });
    });
  });

  // Spectra view radio & highlight toggle
  document.querySelectorAll('#spectra-view-group .radio-pill').forEach((pill) => {
    pill.addEventListener('click', () => {
      state.spectraView = pill.dataset.view;
      document.querySelectorAll('#spectra-view-group .radio-pill').forEach((b) =>
        b.classList.toggle('active', b.dataset.view === state.spectraView)
      );
      if (state.records.length) renderSpectraTab();
    });
  });

  document.getElementById('highlight-regions-toggle').addEventListener('change', (e) => {
    state.highlightRegions = e.target.checked;
    if (state.records.length) renderSpectraTab();
  });

  document.getElementById('reset-zoom-btn').addEventListener('click', () => {
    state.plots.spectra?.resetZoom();
  });

  document.getElementById('download-png-btn').addEventListener('click', async () => {
    if (!state.records.length) return;
    const titleKey =
      state.spectraView === 'raw'
        ? 'title_raw'
        : state.spectraView === 'corrected'
        ? 'title_corr'
        : 'title_proc';
    const png = await exportOverlayPngBytes(
      state.records,
      state.spectraView,
      t(titleKey),
      state.highlightRegions ? state.regions : null,
      { xTitle: t('axis_wn'), yTitle: t('axis_int'), legendTitle: t('legend_sample') }
    );
    if (png) downloadBlob(new Blob([png], { type: 'image/png' }), 'ftir_overlay.png');
  });

  // Comparison selectors
  document.getElementById('cmp-metric').addEventListener('change', renderComparisonTab);
  document.getElementById('cmp-region').addEventListener('change', renderComparisonTab);

  // Deconvolution slider & button
  document.getElementById('dec-n').addEventListener('input', (e) => {
    document.getElementById('val-dec-n').textContent = e.target.value;
  });
  document.getElementById('fit-peaks-btn').addEventListener('click', runDeconvolution);

  // Export buttons
  document.getElementById('download-zip-btn').addEventListener('click', () => handleExport('zip'));
  document.getElementById('download-xlsx-btn').addEventListener('click', () => handleExport('xlsx'));
  document.getElementById('download-pdf-btn').addEventListener('click', () => handleExport('pdf'));

  // Lock screen form & lock button
  const lockForm = document.getElementById('lock-form');
  const lockInput = document.getElementById('lock-pass-input');
  const lockEye = document.getElementById('lock-eye-btn');
  lockForm.addEventListener('submit', (e) => {
    e.preventDefault();
    if (lockInput.value) unlockWithPassphrase(lockInput.value, false);
  });
  lockInput.addEventListener('input', () => {
    document.getElementById('lock-error').classList.add('hidden');
  });
  lockEye.addEventListener('click', () => {
    lockInput.type = lockInput.type === 'password' ? 'text' : 'password';
  });
  document.getElementById('ftir-lock-btn').addEventListener('click', lockWorkspace);
}

async function init() {
  state.tga = initTgaWorkspace(() => state.lang);
  bindEvents();
  syncDisabledControls();

  // Support direct jump to TGA via ?tool=tga or #tga
  const urlTool = new URLSearchParams(window.location.search).get('tool')?.toLowerCase();
  if (urlTool === 'tga' || window.location.hash.toLowerCase() === '#tga') {
    state.labMode = 'tga';
  }

  // Detect ?lang=fi or saved Sac-Norad language preference
  const urlLang = new URLSearchParams(window.location.search).get('lang')?.toLowerCase();
  let savedLang = null;
  try {
    savedLang = localStorage.getItem(STORAGE_LANG_KEY);
  } catch {}
  const initialLang = urlLang === 'fi' ? 'fi' : urlLang === 'en' ? 'en' : savedLang === 'fi' ? 'fi' : 'en';
  applyLang(initialLang, false);

  // Auto-unlock only if passphrase already verified in this browser tab session
  let sessionPass = null;
  try {
    sessionPass = sessionStorage.getItem(SESSION_PASS_KEY);
  } catch {}
  if (sessionPass) {
    const ok = await unlockWithPassphrase(sessionPass, true);
    if (ok) return;
  }
  document.getElementById('lock-pass-input')?.focus();
}

// Expose read-only hook for automated verification tests
window.__FTIR_LAB__ = {
  getState: () => ({
    lang: state.lang,
    labMode: state.labMode,
    unlocked: state.unlocked,
    sourceCount: state.sources.length,
    recordCount: state.records.length,
    records: state.records,
    lastDeconv: state.lastDeconv,
    tga: state.tga?.getState() || null,
  }),
  setLabMode,
  runDeconvolution,
  tga: () => state.tga,
};

init();
