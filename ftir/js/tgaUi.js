// Sac-Norad TGA / DTG / d²TG Analysis Workspace Controller (inside /ftir/ protected lab)
// 1-to-1 browser-local port of my-app/new/tga_tool.py (Lothenbach, Durdziński & De Weerdt §5.4).

import {
  TGA_VERSION,
  defaultTgaParams,
  readTgaFile,
  generateDemoTgaData,
  processTga,
  detectTgaRegions,
  regionsFromBoundaries,
  quantifyTga,
  computeAnhydrousRescale,
  computeLoiRows,
} from './tgaEngine.js';
import {
  renderTgaOverviewPlot,
  renderTgaTangentsPlot,
  exportTgaOverviewPng,
  exportTgaTangentsPng,
} from './tgaCharts.js';
import {
  buildTgaWorkbookBlob,
  buildTgaResultsCsv,
  buildTgaBundleZip,
} from './tgaWorkbook.js';

const TGA_STRINGS = {
  en: {
    title: 'TGA / DTG / d²TG Analysis',
    caption: 'Stepwise & tangential thermogravimetric quantification for cementitious materials (Lothenbach, Durdziński & De Weerdt, §5.4).',
    info: '<strong>Exploratory phase estimates:</strong> Compound assignments are derived from temperature ranges only — confirm with FTIR, XRD, or evolved-gas analysis. All calculations & Excel exports run 100% locally in browser RAM.',
    sec_data: '1 · TGA Data',
    upload_btn: 'Choose TGA file (.xls / .xlsx / .csv)',
    upload_help: 'TA Instruments (TRIOS) .xls/.xlsx (with optional Details sheet) or CSV with Temperature & Weight columns.',
    demo_btn: 'Load Cement Paste Demo',
    sample_meta: 'Sample & Run Info',
    heating_rate: 'Heating rate (°C/min)',
    atmosphere: 'Atmosphere',
    sec_params: '2 · Signal & Detection',
    start_t: 'Start temperature (°C)',
    sg_win: 'Savitzky–Golay window (°C)',
    diff_hw: 'DTG / d²TG half-width (°C)',
    prominence: 'DTG peak prominence (%/°C)',
    tan_hw: 'Tangent half-width (°C)',
    anhyd_t: 'Anhydrous basis T (°C)',
    loi_temps: 'LOI temperatures (°C)',
    sec_bounds: '3 · Region Boundaries (°C)',
    bounds_help: 'Auto-detected from d²TG zero crossings (+→−). Type comma-separated °C values to override interactively.',
    apply_bounds: 'Apply boundaries',
    reset_bounds: 'Reset to Auto d²TG',
    tab_overview: 'Overview (TG / DTG / d²TG)',
    tab_tangents: 'Tangential Method',
    tab_compare: 'Method Comparison',
    tab_final: 'Final Results & LOI',
    tab_export: 'Export',
    dl_xlsx: 'Download 6-Sheet Excel (.xlsx)',
    dl_zip: 'Download Full Bundle (.zip)',
    dl_overview: 'Download overview.png',
    dl_tangents: 'Download tangents.png',
    dl_csv: 'Download Summary (.csv)',
    export_note: 'The 6-sheet Excel workbook contains live formulas (AVERAGEIFS, INDEX/MATCH, SLOPE, INTERCEPT, SMALL/COUNTIF, SUM, IF) matching tga_tool.py. Open in Excel to recalculate or override boundaries & LOI cells live.',
    empty_hint: 'Drop a TA Instruments TRIOS (.xls / .xlsx) or CSV export on the left, or click "Load Cement Paste Demo" to explore the full TGA/DTG/d²TG workflow.',
  },
  fi: {
    title: 'TGA / DTG / d²TG -analyysi',
    caption: 'Porras- ja tangenttimenetelmien termogravimetrinen kvantifiointi sementtimateriaaleille (Lothenbach, Durdziński & De Weerdt, §5.4).',
    info: '<strong>Suuntaa-antavat faasiarviot:</strong> Yhdistetulkinnat perustuvat vain lämpötila-alueisiin — varmista FTIR:llä, XRD:llä tai kaasukromatografialla. Kaikki laskenta ja Excel-vienti tapahtuvat 100 % paikallisesti selaimen RAM-muistissa.',
    sec_data: '1 · TGA-aineisto',
    upload_btn: 'Valitse TGA-tiedosto (.xls / .xlsx / .csv)',
    upload_help: 'TA Instruments (TRIOS) .xls/.xlsx (valinnainen Details-välilehti) tai CSV (Temperature & Weight).',
    demo_btn: 'Lataa sementtipastademo',
    sample_meta: 'Näyte- ja ajotiedot',
    heating_rate: 'Lämmitysnopeus (°C/min)',
    atmosphere: 'Kaasukehä',
    sec_params: '2 · Signaali ja tunnistus',
    start_t: 'Alkulämpötila (°C)',
    sg_win: 'Savitzky–Golay-ikkuna (°C)',
    diff_hw: 'DTG / d²TG -puolileveys (°C)',
    prominence: 'DTG-piikin prominenssi (%/°C)',
    tan_hw: 'Tangentin puolileveys (°C)',
    anhyd_t: 'Vedetön vertailu-T (°C)',
    loi_temps: 'Hehkutushäviö-T (LOI, °C)',
    sec_bounds: '3 · Alueiden rajat (°C)',
    bounds_help: 'Tunnistettu automaattisesti d²TG-nollakohdista (+→−). Voit yliajaa rajat pilkulla erotettuina °C-arvoina.',
    apply_bounds: 'Käytä rajoja',
    reset_bounds: 'Palauta automaattiset',
    tab_overview: 'Yleiskuva (TG / DTG / d²TG)',
    tab_tangents: 'Tangenttimenetelmä',
    tab_compare: 'Menetelmävertailu',
    tab_final: 'Lopputulokset & LOI',
    tab_export: 'Vienti',
    dl_xlsx: 'Lataa 6-välilehtinen Excel (.xlsx)',
    dl_zip: 'Lataa koko paketti (.zip)',
    dl_overview: 'Lataa overview.png',
    dl_tangents: 'Lataa tangents.png',
    dl_csv: 'Lataa yhteenveto (.csv)',
    export_note: '6-välilehtinen Excel-työkirja sisältää live-kaavat (AVERAGEIFS, INDEX/MATCH, SLOPE, INTERCEPT, SMALL/COUNTIF, SUM, IF) kuten tga_tool.py. Avaa Excelissä kaavojen laskentaa varten.',
    empty_hint: 'Pudota TRIOS (.xls / .xlsx) tai CSV-tiedosto vasemmalle tai napsauta "Lataa sementtipastademo".',
  },
};

function esc(s) {
  return String(s ?? '').replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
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

function parseNumList(str) {
  return String(str || '')
    .split(/[,\s;]+/)
    .map((s) => parseFloat(s.replace(',', '.')))
    .filter((v) => Number.isFinite(v));
}

function stemOf(filename) {
  return String(filename || 'tga_sample')
    .replace(/\.[^/.]+$/, '')
    .replace(/[<>:"/\\|?*\x00-\x1F]+/g, '_')
    .trim() || 'tga_sample';
}

export function initTgaWorkspace(getLang) {
  const shell = document.getElementById('tga-shell');
  if (!shell) return null;

  const st = {
    raw: null,
    meta: null,
    params: defaultTgaParams(),
    manualBounds: null,
    customLoiOverrides: {},
    pr: null,
    regs: [],
    res: [],
    activeTab: 'overview',
    plots: { overview: null, tangents: null },
  };

  const tr = (k) => (TGA_STRINGS[getLang() === 'fi' ? 'fi' : 'en'] || TGA_STRINGS.en)[k] || k;
  const isDark = () => document.documentElement.getAttribute('data-theme') === 'dark';

  shell.innerHTML = `
    <aside id="tga-sidebar" class="ftir-sidebar">
      <section class="sb-section">
        <h2 class="sb-heading" data-tg="sec_data">1 · TGA Data</h2>
        <div class="sb-field">
          <div id="tga-dropzone" class="upload-box">
            <input id="tga-file-input" type="file" accept=".xls,.xlsx,.csv,.txt,.tsv" class="hidden" />
            <button type="button" id="tga-upload-btn" class="ftir-btn sm primary" data-tg="upload_btn">Choose TGA file (.xls / .xlsx / .csv)</button>
            <div class="sb-help" data-tg="upload_help">TA Instruments (TRIOS) .xls/.xlsx or CSV with Temperature &amp; Weight columns.</div>
          </div>
          <button type="button" id="tga-demo-btn" class="ftir-btn sm" style="margin-top:8px;width:100%;" data-tg="demo_btn">Load Cement Paste Demo</button>
          <div id="tga-file-pill" class="sb-help" style="margin-top:6px;font-weight:600;"></div>
        </div>

        <div class="sb-field">
          <div class="sb-label-row"><label for="tga-rate" data-tg="heating_rate">Heating rate (°C/min)</label></div>
          <input id="tga-rate" class="ftir-input" type="text" placeholder="e.g. 10" inputmode="decimal" />
        </div>
        <div class="sb-field">
          <div class="sb-label-row"><label for="tga-atm" data-tg="atmosphere">Atmosphere</label></div>
          <input id="tga-atm" class="ftir-input" type="text" placeholder="Nitrogen / Air / Argon" />
        </div>
      </section>

      <section class="sb-section">
        <h2 class="sb-heading" data-tg="sec_params">2 · Signal &amp; Detection</h2>
        <div class="tga-param-grid">
          <div class="sb-field">
            <div class="sb-label-row"><label for="tga-start" data-tg="start_t">Start T (°C)</label></div>
            <input id="tga-start" class="ftir-input" type="number" step="5" value="40" />
          </div>
          <div class="sb-field">
            <div class="sb-label-row"><label for="tga-sg" data-tg="sg_win">SG window (°C)</label></div>
            <input id="tga-sg" class="ftir-input" type="number" step="5" min="5" max="120" value="40" />
          </div>
          <div class="sb-field">
            <div class="sb-label-row"><label for="tga-diff" data-tg="diff_hw">Diff ± (°C)</label></div>
            <input id="tga-diff" class="ftir-input" type="number" step="1" min="2" max="40" value="15" />
          </div>
          <div class="sb-field">
            <div class="sb-label-row"><label for="tga-tanhw" data-tg="tan_hw">Tangent ± (°C)</label></div>
            <input id="tga-tanhw" class="ftir-input" type="number" step="1" min="2" max="40" value="10" />
          </div>
        </div>
        <div class="sb-field">
          <div class="sb-label-row"><label for="tga-prom" data-tg="prominence">DTG peak prominence (%/°C)</label></div>
          <input id="tga-prom" class="ftir-input" type="number" step="0.0001" min="0.0001" max="0.05" value="0.0008" />
        </div>
        <div class="sb-field">
          <div class="sb-label-row"><label for="tga-anhyd" data-tg="anhyd_t">Anhydrous basis T (°C)</label></div>
          <input id="tga-anhyd" class="ftir-input" type="number" step="10" min="100" max="1000" value="550" />
        </div>
        <div class="sb-field">
          <div class="sb-label-row"><label for="tga-loi" data-tg="loi_temps">LOI temperatures (°C)</label></div>
          <input id="tga-loi" class="ftir-input" type="text" value="105, 550, 950" />
        </div>
      </section>

      <section class="sb-section">
        <h2 class="sb-heading" data-tg="sec_bounds">3 · Region Boundaries (°C)</h2>
        <div class="sb-field">
          <input id="tga-bounds-in" class="ftir-input" type="text" placeholder="e.g. 40, 196, 285, 685, 920" />
          <div class="sb-help" data-tg="bounds_help">Auto-detected from d²TG zero crossings (+→−). Type comma-separated °C values to override.</div>
          <div style="display:flex;gap:6px;margin-top:8px;">
            <button type="button" id="tga-bounds-apply" class="ftir-btn sm primary" style="flex:1;" data-tg="apply_bounds">Apply boundaries</button>
            <button type="button" id="tga-bounds-reset" class="ftir-btn sm" data-tg="reset_bounds">Reset Auto</button>
          </div>
        </div>
      </section>
    </aside>

    <main class="ftir-main">
      <div class="ftir-hero">
        <h1 data-tg="title">TGA / DTG / d²TG Analysis</h1>
        <p class="ftir-caption" data-tg="caption">Stepwise &amp; tangential thermogravimetric quantification for cementitious materials (Lothenbach, Durdziński &amp; De Weerdt, §5.4).</p>
        <div class="ftir-callout info" id="tga-info-banner"></div>
      </div>

      <div id="tga-alert" class="ftir-callout warn hidden"></div>
      <div id="tga-empty" class="ftir-callout info" data-tg="empty_hint"></div>

      <section id="tga-results" class="ftir-section hidden">
        <div id="tga-kpi-grid" class="kpi-grid"></div>

        <div class="ftir-tabs" id="tga-tabs" role="tablist">
          <button type="button" class="ftir-tab active" data-tga-tab="overview" role="tab" data-tg="tab_overview">Overview (TG / DTG / d²TG)</button>
          <button type="button" class="ftir-tab" data-tga-tab="tangents" role="tab" data-tg="tab_tangents">Tangential Method</button>
          <button type="button" class="ftir-tab" data-tga-tab="compare" role="tab" data-tg="tab_compare">Method Comparison</button>
          <button type="button" class="ftir-tab" data-tga-tab="final" role="tab" data-tg="tab_final">Final Results &amp; LOI</button>
          <button type="button" class="ftir-tab" data-tga-tab="export" role="tab" data-tg="tab_export">Export</button>
        </div>

        <div class="tab-pane active" data-tga-pane="overview">
          <div class="plot-toolbar">
            <span id="tga-meta-line" class="sb-help" style="margin:0;font-weight:500;"></span>
            <button type="button" id="tga-dl-overview-top" class="ftir-btn sm" data-tg="dl_overview">Download overview.png</button>
          </div>
          <div id="tga-overview-plot"></div>
          <div class="data-table-wrap" style="margin-top:14px;">
            <table class="data-table" id="tga-stepwise-table"></table>
          </div>
        </div>

        <div class="tab-pane" data-tga-pane="tangents">
          <div class="plot-toolbar">
            <span class="sb-help" style="margin:0;">Dashed: before-tangent · Dotted: after-tangent · Vertical bar: tangential Δ at region median</span>
            <button type="button" id="tga-dl-tangents-top" class="ftir-btn sm" data-tg="dl_tangents">Download tangents.png</button>
          </div>
          <div id="tga-tangents-plot"></div>
          <div class="data-table-wrap" style="margin-top:14px;">
            <table class="data-table" id="tga-tangents-table"></table>
          </div>
        </div>

        <div class="tab-pane" data-tga-pane="compare">
          <div class="data-table-wrap">
            <table class="data-table" id="tga-compare-table"></table>
          </div>
          <div class="sb-help" style="margin-top:10px;">
            Flagged <strong>SIGNIFICANT</strong> when |Tangential − Stepwise| ≥ 0.30 % or relative difference ≥ 25 %. Tangential values are not additive across adjacent regions.
          </div>
        </div>

        <div class="tab-pane" data-tga-pane="final">
          <h3 class="tga-subhead">1. Mass-loss regions &amp; per 100 g anhydrous basis</h3>
          <div class="data-table-wrap" style="margin-bottom:16px;">
            <table class="data-table" id="tga-final-table"></table>
          </div>

          <h3 class="tga-subhead">2. Phase equivalents (assumptions, not confirmed identifications)</h3>
          <div class="data-table-wrap" style="margin-bottom:16px;">
            <table class="data-table" id="tga-equiv-table"></table>
          </div>

          <h3 class="tga-subhead">3. Loss on Ignition (LOI) — editable custom temperatures &amp; overrides</h3>
          <div class="data-table-wrap">
            <table class="data-table" id="tga-loi-table"></table>
          </div>
        </div>

        <div class="tab-pane" data-tga-pane="export">
          <div class="export-actions">
            <button type="button" id="tga-dl-xlsx" class="ftir-btn primary" data-tg="dl_xlsx">Download 6-Sheet Excel (.xlsx)</button>
            <button type="button" id="tga-dl-zip" class="ftir-btn" data-tg="dl_zip">Download Full Bundle (.zip)</button>
            <button type="button" id="tga-dl-overview" class="ftir-btn" data-tg="dl_overview">Download overview.png</button>
            <button type="button" id="tga-dl-tangents" class="ftir-btn" data-tg="dl_tangents">Download tangents.png</button>
            <button type="button" id="tga-dl-csv" class="ftir-btn" data-tg="dl_csv">Download Summary (.csv)</button>
          </div>
          <div class="sb-help" id="tga-export-status" data-tg="export_note"></div>
        </div>
      </section>
    </main>
  `;

  function applyLang() {
    shell.querySelectorAll('[data-tg]').forEach((el) => {
      el.textContent = tr(el.dataset.tg);
    });
    const infoEl = document.getElementById('tga-info-banner');
    if (infoEl) infoEl.innerHTML = tr('info');
  }

  function showAlert(msg, kind = 'warn') {
    const el = document.getElementById('tga-alert');
    if (!msg) {
      el.classList.add('hidden');
      return;
    }
    el.className = `ftir-callout ${kind}`;
    el.textContent = msg;
  }

  function readParamsFromUi() {
    const num = (id, fallback) => {
      const v = parseFloat(document.getElementById(id)?.value);
      return Number.isFinite(v) ? v : fallback;
    };
    const loiParsed = parseNumList(document.getElementById('tga-loi')?.value || '105,550,950');
    st.params = defaultTgaParams({
      grid_start: Math.max(0, num('tga-start', 40)),
      sg_window_c: Math.max(5, Math.min(120, num('tga-sg', 40))),
      diff_half_c: Math.max(2, Math.min(40, num('tga-diff', 15))),
      prominence: Math.max(0.00005, num('tga-prom', 0.0008)),
      tangent_hw: Math.max(2, Math.min(40, num('tga-tanhw', 10))),
      anhydrous_T: Math.max(100, num('tga-anhyd', 550)),
      loi: loiParsed.length ? loiParsed : [105, 550, 950],
      custom_loi: st.params.custom_loi || [],
    });
  }

  function getUserMeta() {
    const rateVal = parseFloat(String(document.getElementById('tga-rate')?.value || '').replace(',', '.'));
    const atmVal = String(document.getElementById('tga-atm')?.value || '').trim();
    return {
      rate: Number.isFinite(rateVal) ? rateVal : st.meta?.rate || null,
      atmosphere: atmVal || st.meta?.gas || null,
    };
  }

  function runAnalysis() {
    if (!st.raw) return;
    showAlert('');
    try {
      readParamsFromUi();
      st.pr = processTga(st.raw, st.params);
      st.regs = st.manualBounds
        ? regionsFromBoundaries(st.pr, st.params, st.manualBounds)
        : detectTgaRegions(st.pr, st.params);

      if (!st.regs.length) {
        showAlert('No mass-loss regions detected — try lowering DTG peak prominence (e.g. 0.0004) or enter custom boundaries.', 'warn');
        st.res = [];
      } else {
        st.res = quantifyTga(st.pr, st.params, st.regs);
        if (!st.manualBounds) {
          const bnds = Array.from(
            new Set(st.regs.flatMap((r) => [Number(r.start.toFixed(1)), Number(r.end.toFixed(1))]))
          ).sort((a, b) => a - b);
          document.getElementById('tga-bounds-in').value = bnds.join(', ');
        }
      }

      const warns = [];
      if (st.meta?.mass_mg && st.meta.mass_mg < 50) {
        warns.push(`Sample mass ${st.meta.mass_mg.toFixed(2)} mg is below the ~50 mg recommended in Lothenbach et al. — expect larger scatter.`);
      }
      if (st.pr.emptyCount > 0) {
        warns.push(`${st.pr.emptyCount} empty 0.5 °C bins were linearly interpolated.`);
      }
      if (warns.length) showAlert(warns.join(' '), 'warn');

      document.getElementById('tga-empty').classList.add('hidden');
      document.getElementById('tga-results').classList.remove('hidden');
      renderAll();
    } catch (err) {
      showAlert(err?.message || String(err), 'error');
    }
  }

  function renderPlots() {
    if (!st.pr) return;
    const titleBase = st.meta?.sample || st.meta?.file || 'TGA Sample';
    const dark = isDark();

    st.plots.overview?.destroy();
    st.plots.tangents?.destroy();

    if (st.activeTab === 'overview') {
      st.plots.overview = renderTgaOverviewPlot(
        document.getElementById('tga-overview-plot'),
        st.pr,
        st.res,
        `${titleBase} – TG, DTG, d²TG`,
        dark
      );
    } else if (st.activeTab === 'tangents') {
      st.plots.tangents = renderTgaTangentsPlot(
        document.getElementById('tga-tangents-plot'),
        st.pr,
        st.res,
        `${titleBase} – Tangential Method`,
        dark
      );
    }
  }

  function renderLoiTable() {
    const tbl = document.getElementById('tga-loi-table');
    if (!tbl || !st.pr) return;
    const rows = computeLoiRows(st.pr, st.params, st.customLoiOverrides);
    tbl.innerHTML =
      `<thead><tr>
        <th>Label</th><th>Temperature (°C)</th><th>Mass from TG (%)</th>
        <th>Manual override (%)</th><th>Mass used (%)</th><th>LOI (100 − m) (%)</th><th>Δ from first LOI (%)</th>
      </tr></thead><tbody>` +
      rows
        .map((r, idx) => {
          const isCustom = r.key.startsWith('cust_');
          const cIdx = isCustom ? Number(r.key.split('_')[1]) : -1;
          const tCell = isCustom
            ? `<input type="number" step="5" class="ftir-input tga-mini-in" data-loi-t="${cIdx}" value="${r.T ?? ''}" placeholder="°C" />`
            : `${r.T}`;
          const ovCell = `<input type="number" step="0.01" class="ftir-input tga-mini-in" data-loi-ov="${r.key}" value="${r.override ?? ''}" placeholder="auto" />`;
          return `<tr>
            <td><strong>${esc(r.label)}</strong></td>
            <td>${tCell}</td>
            <td>${r.outOfRange ? 'out of range' : r.massTg !== null ? r.massTg.toFixed(3) : '—'}</td>
            <td>${ovCell}</td>
            <td>${r.massUsed !== null ? r.massUsed.toFixed(3) : '—'}</td>
            <td><strong>${r.loiPct !== null ? r.loiPct.toFixed(3) : '—'}</strong></td>
            <td>${idx === 0 ? '0.000' : r.lossFromFirst !== null ? r.lossFromFirst.toFixed(3) : '—'}</td>
          </tr>`;
        })
        .join('') +
      '</tbody>';

    tbl.querySelectorAll('[data-loi-t]').forEach((inp) => {
      inp.addEventListener('change', () => {
        const i = Number(inp.dataset.loiT);
        const v = parseFloat(inp.value);
        if (!st.params.custom_loi) st.params.custom_loi = [];
        st.params.custom_loi[i] = Number.isFinite(v) ? v : NaN;
        renderLoiTable();
      });
    });
    tbl.querySelectorAll('[data-loi-ov]').forEach((inp) => {
      inp.addEventListener('change', () => {
        const key = inp.dataset.loiOv;
        const v = parseFloat(inp.value);
        if (Number.isFinite(v)) st.customLoiOverrides[key] = v;
        else delete st.customLoiOverrides[key];
        renderLoiTable();
      });
    });
  }

  function renderAll() {
    const anh = computeAnhydrousRescale(st.pr, st.params);
    const totalStep = st.res.reduce((s, d) => s + d.step, 0);
    const user = getUserMeta();

    // Meta summary line
    const bits = [
      st.meta?.sample || st.meta?.file,
      st.meta?.mass_mg ? `${st.meta.mass_mg.toFixed(2)} mg` : null,
      user.atmosphere,
      user.rate ? `${user.rate} °C/min` : null,
      `${st.pr.grid[0].toFixed(0)}–${st.pr.grid[st.pr.grid.length - 1].toFixed(0)} °C (${st.pr.grid.length} bins)`,
    ].filter(Boolean);
    document.getElementById('tga-meta-line').textContent = bits.join(' · ');

    // KPI cards
    const chEq = st.res.find((d) => d.equivalent?.ratioStr === '74/18');
    const ccEq = st.res.find((d) => d.equivalent?.ratioStr === '100/44');
    const kpis = [
      { label: 'Detected Regions', val: `${st.res.length}`, sub: st.manualBounds ? 'Manual boundaries' : 'Auto d²TG crossings' },
      { label: 'Total Stepwise Loss', val: `${totalStep.toFixed(2)} %`, sub: `Anhydrous factor ×${Number.isFinite(anh.factor) ? anh.factor.toFixed(3) : '—'}` },
      {
        label: 'Ca(OH)₂ / CaCO₃ eq.',
        val: `${chEq ? (chEq.tan * 74 / 18).toFixed(1) + '%' : '—'} / ${ccEq ? (ccEq.tan * 100 / 44).toFixed(1) + '%' : '—'}`,
        sub: 'Tangential estimate (unconfirmed)',
      },
      {
        label: 'd²TG Noise Floor',
        val: Number.isFinite(st.pr.d2Noise) ? st.pr.d2Noise.toExponential(1) : '—',
        sub: `Max |d²TG| ${st.pr.maxAbsD2.toExponential(1)} %/°C²`,
      },
    ];
    document.getElementById('tga-kpi-grid').innerHTML = kpis
      .map(
        (k) =>
          `<div class="kpi-card"><div class="kpi-label">${esc(k.label)}</div><div class="kpi-val">${esc(k.val)}</div><div class="kpi-sub">${esc(k.sub)}</div></div>`
      )
      .join('');

    // Stepwise table
    document.getElementById('tga-stepwise-table').innerHTML =
      `<thead><tr>
        <th>Region</th><th>Type</th><th>Onset (°C)</th><th>End (°C)</th><th>DTG Peak (°C)</th>
        <th>Mi (%)</th><th>Mf (%)</th><th>Stepwise (%)</th><th>Tangential (%)</th>
      </tr></thead><tbody>` +
      st.res
        .map((d) => {
          const r = d.region;
          return `<tr>
            <td><strong>${esc(r.label)}</strong></td>
            <td>${r.kind === 'event' ? 'DTG event' : 'Broad loss'}</td>
            <td>${r.start.toFixed(1)}</td><td>${r.end.toFixed(1)}</td><td>${r.peak.toFixed(1)}</td>
            <td>${d.Mi.toFixed(3)}</td><td>${d.Mf.toFixed(3)}</td>
            <td><strong>${d.step.toFixed(3)}</strong></td>
            <td><strong>${d.tan.toFixed(3)}</strong></td>
          </tr>`;
        })
        .join('') +
      `<tr><td colspan="7"><strong>Total stepwise (tangential is non-additive)</strong></td><td><strong>${totalStep.toFixed(3)}</strong></td><td>—</td></tr></tbody>`;

    // Tangents table
    document.getElementById('tga-tangents-table').innerHTML =
      `<thead><tr>
        <th>Region</th><th>Median T (°C)</th><th>Before window (°C)</th><th>Slope before</th>
        <th>After window (°C)</th><th>Slope after</th><th>T_before @ med (%)</th><th>T_after @ med (%)</th><th>Tangential Δ (%)</th>
      </tr></thead><tbody>` +
      st.res
        .map(
          (d) => `<tr>
            <td><strong>${esc(d.region.label)}</strong></td>
            <td>${d.median.toFixed(1)}</td>
            <td>${d.bw[0].toFixed(1)}–${d.bw[1].toFixed(1)}</td>
            <td>${d.p1[0].toFixed(5)}</td>
            <td>${d.aw[0].toFixed(1)}–${d.aw[1].toFixed(1)}</td>
            <td>${d.p2[0].toFixed(5)}</td>
            <td>${d.tb.toFixed(3)}</td>
            <td>${d.ta.toFixed(3)}</td>
            <td><strong>${d.tan.toFixed(3)}</strong></td>
          </tr>`
        )
        .join('') +
      '</tbody>';

    // Method comparison table
    document.getElementById('tga-compare-table').innerHTML =
      `<thead><tr>
        <th>Region</th><th>Range (°C)</th><th>Stepwise (%)</th><th>Tangential (%)</th>
        <th>Diff (Tan − Step)</th><th>Rel. Diff</th><th>Flag</th><th>Estimated Phase Assignment</th>
      </tr></thead><tbody>` +
      st.res
        .map(
          (d) => `<tr>
            <td><strong>${esc(d.region.label)}</strong></td>
            <td>${d.region.start.toFixed(0)}–${d.region.end.toFixed(0)}</td>
            <td>${d.step.toFixed(3)}</td>
            <td>${d.tan.toFixed(3)}</td>
            <td>${d.diff.toFixed(3)}</td>
            <td>${Number.isFinite(d.rel) ? (d.rel * 100).toFixed(0) + '%' : '—'}</td>
            <td><span class="tga-flag ${d.significant ? 'sig' : 'ok'}">${d.significant ? 'SIGNIFICANT' : 'within limits'}</span></td>
            <td>${esc(d.assignment)}</td>
          </tr>`
        )
        .join('') +
      '</tbody>';

    // Final results table (per 100 g anhydrous)
    let cumStep = 0;
    document.getElementById('tga-final-table').innerHTML =
      `<thead><tr>
        <th>Region</th><th>Range (°C)</th><th>Peak (°C)</th><th>Stepwise (%)</th><th>Tangential (%)</th>
        <th>Cumul. Step (%)</th><th>Step / 100 g anhyd.</th><th>Tan / 100 g anhyd.</th><th>Assignment (estimated)</th>
      </tr></thead><tbody>` +
      st.res
        .map((d) => {
          cumStep += d.step;
          return `<tr>
            <td><strong>${esc(d.region.label)}</strong></td>
            <td>${d.region.start.toFixed(0)}–${d.region.end.toFixed(0)}</td>
            <td>${d.region.peak.toFixed(1)}</td>
            <td>${d.step.toFixed(3)}</td>
            <td>${d.tan.toFixed(3)}</td>
            <td>${cumStep.toFixed(3)}</td>
            <td>${Number.isFinite(anh.factor) ? (d.step * anh.factor).toFixed(3) : '—'}</td>
            <td>${Number.isFinite(anh.factor) ? (d.tan * anh.factor).toFixed(3) : '—'}</td>
            <td>${esc(d.assignment)}</td>
          </tr>`;
        })
        .join('') +
      '</tbody>';

    // Phase equivalents table
    const eqRows = st.res.filter((d) => d.equivalent);
    document.getElementById('tga-equiv-table').innerHTML = eqRows.length
      ? `<thead><tr><th>Quantity</th><th>Stepwise (%)</th><th>Tangential (%)</th><th>Step / 100 g anhyd.</th><th>Tan / 100 g anhyd.</th></tr></thead><tbody>` +
        eqRows
          .map((d) => {
            const f = d.equivalent.factor;
            return `<tr>
              <td><strong>${esc(d.region.label)}: ${esc(d.equivalent.label)}</strong></td>
              <td>${(d.step * f).toFixed(3)}</td>
              <td>${(d.tan * f).toFixed(3)}</td>
              <td>${Number.isFinite(anh.factor) ? (d.step * f * anh.factor).toFixed(3) : '—'}</td>
              <td>${Number.isFinite(anh.factor) ? (d.tan * f * anh.factor).toFixed(3) : '—'}</td>
            </tr>`;
          })
          .join('') +
        '</tbody>'
      : `<tbody><tr><td>No region has a DTG peak in 400–520 °C (portlandite) or 650–900 °C (CaCO₃).</td></tr></tbody>`;

    renderLoiTable();
    renderPlots();
  }

  async function loadBuffer(buffer, filename) {
    showAlert('');
    try {
      const { raw, meta } = await readTgaFile(buffer, filename);
      st.raw = raw;
      st.meta = meta;
      st.manualBounds = null;
      st.customLoiOverrides = {};
      document.getElementById('tga-file-pill').textContent = `✓ ${meta.sample || meta.file} (${raw.length} pts)`;
      document.getElementById('tga-rate').value = meta.rate ?? '';
      document.getElementById('tga-atm').value = meta.gas ?? '';
      runAnalysis();
    } catch (err) {
      showAlert(err?.message || `Could not parse ${filename}`, 'error');
    }
  }

  function loadDemo() {
    const { raw, meta } = generateDemoTgaData();
    st.raw = raw;
    st.meta = meta;
    st.manualBounds = null;
    st.customLoiOverrides = {};
    document.getElementById('tga-file-pill').textContent = `✓ ${meta.sample} (${raw.length} pts)`;
    document.getElementById('tga-rate').value = meta.rate ?? '';
    document.getElementById('tga-atm').value = meta.gas ?? '';
    runAnalysis();
  }

  // Bind events
  const fileIn = document.getElementById('tga-file-input');
  const dz = document.getElementById('tga-dropzone');
  document.getElementById('tga-upload-btn').addEventListener('click', () => fileIn.click());
  fileIn.addEventListener('change', async () => {
    const f = fileIn.files?.[0];
    fileIn.value = '';
    if (f) await loadBuffer(await f.arrayBuffer(), f.name);
  });
  dz.addEventListener('dragover', (e) => {
    e.preventDefault();
    dz.classList.add('drag-over');
  });
  dz.addEventListener('dragleave', () => dz.classList.remove('drag-over'));
  dz.addEventListener('drop', async (e) => {
    e.preventDefault();
    dz.classList.remove('drag-over');
    const f = e.dataTransfer?.files?.[0];
    if (f) await loadBuffer(await f.arrayBuffer(), f.name);
  });

  document.getElementById('tga-demo-btn').addEventListener('click', loadDemo);

  ['tga-start', 'tga-sg', 'tga-diff', 'tga-tanhw', 'tga-prom', 'tga-anhyd', 'tga-loi', 'tga-rate', 'tga-atm'].forEach((id) => {
    document.getElementById(id)?.addEventListener('change', () => {
      if (st.raw) runAnalysis();
    });
  });

  document.getElementById('tga-bounds-apply').addEventListener('click', () => {
    const vals = parseNumList(document.getElementById('tga-bounds-in').value);
    if (vals.length < 2) {
      showAlert('Enter at least 2 boundary temperatures (°C), e.g. 40, 196, 285, 685, 920.', 'warn');
      return;
    }
    st.manualBounds = vals;
    runAnalysis();
  });
  document.getElementById('tga-bounds-reset').addEventListener('click', () => {
    st.manualBounds = null;
    runAnalysis();
  });

  // Tab switching
  shell.querySelectorAll('[data-tga-tab]').forEach((btn) => {
    btn.addEventListener('click', () => {
      st.activeTab = btn.dataset.tgaTab;
      shell.querySelectorAll('[data-tga-tab]').forEach((b) => b.classList.toggle('active', b === btn));
      shell.querySelectorAll('[data-tga-pane]').forEach((p) => p.classList.toggle('active', p.dataset.tgaPane === st.activeTab));
      renderPlots();
    });
  });

  // Exports
  async function doOverviewPng() {
    if (!st.pr) return;
    const title = `${st.meta?.sample || st.meta?.file} – TG, DTG, d²TG`;
    const blob = await exportTgaOverviewPng(st.pr, st.res, title);
    if (blob) downloadBlob(blob, `${stemOf(st.meta?.file)}_overview.png`);
  }
  async function doTangentsPng() {
    if (!st.pr) return;
    const title = 'Tangential method – dashed: before-tangent, dotted: after-tangent, bar: gap at region median';
    const blob = await exportTgaTangentsPng(st.pr, st.res, title);
    if (blob) downloadBlob(blob, `${stemOf(st.meta?.file)}_tangents.png`);
  }
  async function doXlsx() {
    if (!st.pr || !st.regs.length) return;
    const status = document.getElementById('tga-export-status');
    status.textContent = 'Building 6-sheet live-formula Excel workbook locally…';
    try {
      const blob = await buildTgaWorkbookBlob(st.pr, st.params, st.regs, st.res, st.meta, getUserMeta());
      downloadBlob(blob, `${stemOf(st.meta?.file)}_TGA_analysis.xlsx`);
      status.textContent = `✓ Exported ${stemOf(st.meta?.file)}_TGA_analysis.xlsx (6 sheets, live Excel formulas, tga_tool v${TGA_VERSION}).`;
    } catch (err) {
      status.textContent = `Export failed: ${err?.message || err}`;
    }
  }
  async function doZip() {
    if (!st.pr || !st.regs.length) return;
    const status = document.getElementById('tga-export-status');
    status.textContent = 'Packaging Excel workbook + PNG plots + CSV locally…';
    try {
      const stem = stemOf(st.meta?.file);
      const xlsxBlob = await buildTgaWorkbookBlob(st.pr, st.params, st.regs, st.res, st.meta, getUserMeta());
      const overviewPng = await exportTgaOverviewPng(st.pr, st.res, `${st.meta?.sample || st.meta?.file} – TG, DTG, d²TG`);
      const tangentsPng = await exportTgaTangentsPng(st.pr, st.res, 'Tangential method – annotated');
      const csvBlob = buildTgaResultsCsv(st.res, computeAnhydrousRescale(st.pr, st.params));
      const zipBlob = await buildTgaBundleZip({ stem, xlsxBlob, overviewPng, tangentsPng, csvBlob });
      downloadBlob(zipBlob, `${stem}_TGA_bundle.zip`);
      status.textContent = `✓ Exported ${stem}_TGA_bundle.zip (Excel + 2 PNG plots + CSV).`;
    } catch (err) {
      status.textContent = `Bundle export failed: ${err?.message || err}`;
    }
  }
  function doCsv() {
    if (!st.pr || !st.regs.length) return;
    const blob = buildTgaResultsCsv(st.res, computeAnhydrousRescale(st.pr, st.params));
    downloadBlob(blob, `${stemOf(st.meta?.file)}_TGA_summary.csv`);
  }

  document.getElementById('tga-dl-overview-top').addEventListener('click', doOverviewPng);
  document.getElementById('tga-dl-overview').addEventListener('click', doOverviewPng);
  document.getElementById('tga-dl-tangents-top').addEventListener('click', doTangentsPng);
  document.getElementById('tga-dl-tangents').addEventListener('click', doTangentsPng);
  document.getElementById('tga-dl-xlsx').addEventListener('click', doXlsx);
  document.getElementById('tga-dl-zip').addEventListener('click', doZip);
  document.getElementById('tga-dl-csv').addEventListener('click', doCsv);

  applyLang();

  return {
    applyLang,
    renderPlots,
    loadDemo,
    ensureDemoLoaded() {
      if (!st.raw) loadDemo();
      else renderPlots();
    },
    getState: () => ({
      loaded: Boolean(st.raw),
      regionCount: st.res.length,
      regions: st.res,
      pr: st.pr,
      params: st.params,
      meta: st.meta,
    }),
    buildXlsxForTest: () => buildTgaWorkbookBlob(st.pr, st.params, st.regs, st.res, st.meta, getUserMeta()),
  };
}
