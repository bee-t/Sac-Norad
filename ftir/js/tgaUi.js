// Sac-Norad TGA / DTG / d²TG Analysis Workspace Controller (inside /ftir/ protected lab)
// 1-to-1 browser-local port of my-app/new/tga_tool.py (Lothenbach, Durdziński & De Weerdt §5.4)
// Extended with multi-file batch workspace (10+ files), sample selector dropdown, and
// single-file OR combined multi-sample Excel / CSV / ZIP export.

import {
  TGA_VERSION,
  defaultTgaParams,
  readTgaFileAll,
  generateDemoTgaData,
  processTga,
  detectTgaRegions,
  regionsFromBoundaries,
  quantifyTga,
  computeAnhydrousRescale,
  computeLoiRows,
} from './tgaEngine.js?v=6';
import {
  renderTgaOverviewPlot,
  renderTgaTangentsPlot,
  exportTgaOverviewPng,
  exportTgaTangentsPng,
} from './tgaCharts.js';
import {
  buildTgaWorkbookBlob,
  buildTgaCombinedWorkbookBlob,
  buildTgaResultsCsv,
  buildTgaCombinedCsv,
  buildTgaCombinedLoiCsv,
  buildTgaBundleZip,
  buildTgaCombinedBundleZip,
} from './tgaWorkbook.js?v=6';

const MAX_TGA_FILES = 50;

const TGA_STRINGS = {
  en: {
    title: 'TGA / DTG / d²TG Analysis',
    caption: 'Stepwise & tangential thermogravimetric quantification for cementitious materials (Lothenbach, Durdziński & De Weerdt, §5.4).',
    info: '<strong>Exploratory phase estimates:</strong> Compound assignments are derived from temperature ranges only — confirm with FTIR, XRD, or evolved-gas analysis. All calculations & Excel exports run 100% locally in browser RAM.',
    sec_data: '1 · TGA Data (Multi-File)',
    upload_btn: 'Add TGA files (1–10+ · .xls / .xlsx / .csv)',
    upload_help: 'Upload or drop up to 10+ TA Instruments (TRIOS) .xls/.xlsx or CSV files — multi-sheet .xlsx workbooks automatically load every sample tab.',
    demo_btn: 'Load Cement Paste Demo',
    viewing_label: 'Active file',
    remove_file: 'Remove',
    clear_all: 'Clear all',
    sample_meta: 'Sample & Run Info',
    heating_rate: 'Heating rate (°C/min)',
    atmosphere: 'Atmosphere',
    sec_params: '2 · Signal & Detection',
    apply_all_params: 'Apply signal settings to all files',
    start_t: 'Start temperature (°C)',
    sg_win: 'Savitzky–Golay window (°C)',
    diff_hw: 'DTG / d²TG half-width (°C)',
    prominence: 'DTG peak prominence (%/°C)',
    tan_hw: 'Tangent half-width (°C)',
    anhyd_t: 'Anhydrous basis T (°C)',
    loi_temps: 'LOI temperatures (°C)',
    sec_bounds: '3 · Region Boundaries (°C)',
    bounds_help: 'Auto-detected from d²TG zero crossings (+→−) for the active file. Type comma-separated °C values to override interactively.',
    apply_bounds: 'Apply boundaries',
    reset_bounds: 'Reset to Auto d²TG',
    tab_overview: 'Overview (TG / DTG / d²TG)',
    tab_tangents: 'Tangential Method',
    tab_compare: 'Method Comparison',
    tab_final: 'Final Results & LOI',
    tab_export: 'Export',
    export_scope_lbl: 'Export scope',
    scope_current: 'Current file only',
    scope_all: 'All files combined',
    dl_xlsx: 'Download 6-Sheet Excel (.xlsx)',
    dl_zip: 'Download Full Bundle (.zip)',
    dl_overview: 'Download overview.png',
    dl_tangents: 'Download tangents.png',
    dl_csv: 'Download Summary (.csv)',
    dl_loi_csv: 'Download Combined LOI (.csv)',
    export_note_single: 'The 6-sheet Excel workbook contains live formulas (AVERAGEIFS, INDEX/MATCH, SLOPE, INTERCEPT, SMALL/COUNTIF, SUM, IF) matching tga_tool.py. Open in Excel to recalculate or override boundaries & LOI cells live.',
    export_note_all: 'Combined Excel merges all loaded samples into 6 master sheets (Samples Overview, All Regions, LOI Comparison, Phase Equivalents, Aligned TG Curves & Aligned DTG Curves). Combined ZIP also includes every individual 6-sheet live-formula workbook and both PNG plots per sample.',
    empty_hint: 'Drop one or up to 10+ TA Instruments TRIOS (.xls / .xlsx) or CSV files on the left, or click "Load Cement Paste Demo" to explore the full TGA/DTG/d²TG workflow.',
  },
  fi: {
    title: 'TGA / DTG / d²TG -analyysi',
    caption: 'Porras- ja tangenttimenetelmien termogravimetrinen kvantifiointi sementtimateriaaleille (Lothenbach, Durdziński & De Weerdt, §5.4).',
    info: '<strong>Suuntaa-antavat faasiarviot:</strong> Yhdistetulkinnat perustuvat vain lämpötila-alueisiin — varmista FTIR:llä, XRD:llä tai kaasukromatografialla. Kaikki laskenta ja Excel-vienti tapahtuvat 100 % paikallisesti selaimen RAM-muistissa.',
    sec_data: '1 · TGA-aineisto (Monitiedosto)',
    upload_btn: 'Lisää TGA-tiedostoja (1–10+ · .xls / .xlsx / .csv)',
    upload_help: 'Lataa tai pudota jopa 10+ TA Instruments (TRIOS) .xls/.xlsx- tai CSV-tiedostoa — monivälilehtiset .xlsx-työkirjat tuovat automaattisesti kaikki näytevälilehdet.',
    demo_btn: 'Lataa sementtipastademo',
    viewing_label: 'Valittu tiedosto',
    remove_file: 'Poista',
    clear_all: 'Tyhjennä',
    sample_meta: 'Näyte- ja ajotiedot',
    heating_rate: 'Lämmitysnopeus (°C/min)',
    atmosphere: 'Kaasukehä',
    sec_params: '2 · Signaali ja tunnistus',
    apply_all_params: 'Käytä asetuksia kaikkiin tiedostoihin',
    start_t: 'Alkulämpötila (°C)',
    sg_win: 'Savitzky–Golay-ikkuna (°C)',
    diff_hw: 'DTG / d²TG -puolileveys (°C)',
    prominence: 'DTG-piikin prominenssi (%/°C)',
    tan_hw: 'Tangentin puolileveys (°C)',
    anhyd_t: 'Vedetön vertailu-T (°C)',
    loi_temps: 'Hehkutushäviö-T (LOI, °C)',
    sec_bounds: '3 · Alueiden rajat (°C)',
    bounds_help: 'Tunnistettu automaattisesti d²TG-nollakohdista (+→−) valitulle tiedostolle. Voit yliajaa rajat pilkulla erotettuina °C-arvoina.',
    apply_bounds: 'Käytä rajoja',
    reset_bounds: 'Palauta automaattiset',
    tab_overview: 'Yleiskuva (TG / DTG / d²TG)',
    tab_tangents: 'Tangenttimenetelmä',
    tab_compare: 'Menetelmävertailu',
    tab_final: 'Lopputulokset & LOI',
    tab_export: 'Vienti',
    export_scope_lbl: 'Viennin laajuus',
    scope_current: 'Vain nykyinen tiedosto',
    scope_all: 'Kaikki tiedostot yhdistettynä',
    dl_xlsx: 'Lataa 6-välilehtinen Excel (.xlsx)',
    dl_zip: 'Lataa koko paketti (.zip)',
    dl_overview: 'Lataa overview.png',
    dl_tangents: 'Lataa tangents.png',
    dl_csv: 'Lataa yhteenveto (.csv)',
    dl_loi_csv: 'Lataa yhdistetty LOI (.csv)',
    export_note_single: '6-välilehtinen Excel-työkirja sisältää live-kaavat (AVERAGEIFS, INDEX/MATCH, SLOPE, INTERCEPT, SMALL/COUNTIF, SUM, IF) kuten tga_tool.py. Avaa Excelissä kaavojen laskentaa varten.',
    export_note_all: 'Yhdistetty Excel kokoaa kaikki ladatut näytteet 6 välilehdelle (Yhteenveto, Kaikki alueet, LOI-vertailu, Faasiekvivalentit sekä kohdistetut TG- ja DTG-käyrät). Yhdistetty ZIP sisältää lisäksi jokaisen näytteen oman 6-välilehtisen työkirjan ja PNG-kuvaajat.',
    empty_hint: 'Pudota yksi tai jopa 10+ TRIOS (.xls / .xlsx) tai CSV-tiedostoa vasemmalle tai napsauta "Lataa sementtipastademo".',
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

function sampleStemOf(sample) {
  if (sample?.meta?.sheet) {
    return String(sample.meta.sample || sample.meta.sheet)
      .replace(/[<>:"/\\|?*\x00-\x1F]+/g, '_')
      .trim() || 'tga_sample';
  }
  return stemOf(sample?.meta?.file || sample?.meta?.sample);
}

export function initTgaWorkspace(getLang) {
  const shell = document.getElementById('tga-shell');
  if (!shell) return null;

  let nextId = 1;
  const st = {
    samples: [],
    activeId: null,
    activeTab: 'overview',
    exportScope: 'current', // 'current' | 'all'
    plots: { overview: null, tangents: null },
  };

  const tr = (k) => (TGA_STRINGS[getLang() === 'fi' ? 'fi' : 'en'] || TGA_STRINGS.en)[k] || k;
  const isDark = () => document.documentElement.getAttribute('data-theme') === 'dark';
  const getActive = () => st.samples.find((s) => s.id === st.activeId) || st.samples[0] || null;
  const getActiveIndex = () => {
    const a = getActive();
    return a ? st.samples.indexOf(a) : -1;
  };

  shell.innerHTML = `
    <aside id="tga-sidebar" class="ftir-sidebar">
      <section class="sb-section">
        <h2 class="sb-heading" data-tg="sec_data">1 · TGA Data (Multi-File)</h2>
        <div class="sb-field">
          <div id="tga-dropzone" class="upload-box">
            <input id="tga-file-input" type="file" multiple accept=".xls,.xlsx,.csv,.txt,.tsv" class="hidden" />
            <button type="button" id="tga-upload-btn" class="ftir-btn sm primary" data-tg="upload_btn">Add TGA files (1–10+ · .xls / .xlsx / .csv)</button>
            <div class="sb-help" data-tg="upload_help">Upload or drop up to 10+ TA Instruments (TRIOS) .xls/.xlsx or CSV files.</div>
          </div>
          <button type="button" id="tga-demo-btn" class="ftir-btn sm" style="margin-top:8px;width:100%;" data-tg="demo_btn">Load Cement Paste Demo</button>
          <div id="tga-file-pill" class="sb-help" style="margin-top:6px;font-weight:600;"></div>
        </div>

        <div id="tga-sb-file-wrap" class="sb-field hidden">
          <div class="sb-label-row">
            <label for="tga-sb-select" data-tg="viewing_label">Active file</label>
            <span id="tga-sb-count" class="sb-val">0</span>
          </div>
          <select id="tga-sb-select" class="ftir-select"></select>
          <div style="display:flex;gap:6px;margin-top:6px;">
            <button type="button" id="tga-sb-remove" class="ftir-btn sm" style="flex:1;" data-tg="remove_file">Remove</button>
            <button type="button" id="tga-sb-clear" class="ftir-btn sm" style="flex:1;" data-tg="clear_all">Clear all</button>
          </div>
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
        <button type="button" id="tga-apply-all-params" class="ftir-btn sm hidden" style="width:100%;margin-top:4px;" data-tg="apply_all_params">Apply signal settings to all files</button>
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
        <!-- Active Sample Switcher Bar (for instant browsing across 1-10+ uploaded files) -->
        <div id="tga-sample-bar" class="tga-sample-bar">
          <div class="tga-sample-bar-left">
            <label for="tga-sample-select" class="tga-sample-lbl" data-tg="viewing_label">Active file</label>
            <select id="tga-sample-select" class="ftir-select tga-sample-select" aria-label="Select TGA file"></select>
            <span id="tga-sample-count" class="tga-count-pill">1 file</span>
          </div>
          <div class="tga-sample-bar-actions">
            <button type="button" id="tga-prev-sample" class="ftir-btn sm" title="Previous file" aria-label="Previous file">◀</button>
            <button type="button" id="tga-next-sample" class="ftir-btn sm" title="Next file" aria-label="Next file">▶</button>
            <button type="button" id="tga-add-more-btn" class="ftir-btn sm">+ Add files</button>
            <button type="button" id="tga-remove-sample" class="ftir-btn sm" title="Remove active file" aria-label="Remove active file">✕</button>
          </div>
        </div>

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
          <div class="tga-export-scope-bar">
            <span class="tga-sample-lbl" data-tg="export_scope_lbl">Export scope</span>
            <div class="radio-group" id="tga-export-scope" role="radiogroup" aria-label="Export scope">
              <button type="button" class="radio-pill active" data-tga-scope="current" aria-pressed="true" data-tg="scope_current">Current file only</button>
              <button type="button" class="radio-pill" data-tga-scope="all" aria-pressed="false" data-tg="scope_all">All files combined</button>
            </div>
          </div>

          <div class="export-actions">
            <button type="button" id="tga-dl-xlsx" class="ftir-btn primary" data-tg="dl_xlsx">Download 6-Sheet Excel (.xlsx)</button>
            <button type="button" id="tga-dl-zip" class="ftir-btn" data-tg="dl_zip">Download Full Bundle (.zip)</button>
            <button type="button" id="tga-dl-csv" class="ftir-btn" data-tg="dl_csv">Download Summary (.csv)</button>
            <button type="button" id="tga-dl-loi-csv" class="ftir-btn hidden" data-tg="dl_loi_csv">Download Combined LOI (.csv)</button>
            <button type="button" id="tga-dl-overview" class="ftir-btn" data-tg="dl_overview">Download overview.png</button>
            <button type="button" id="tga-dl-tangents" class="ftir-btn" data-tg="dl_tangents">Download tangents.png</button>
          </div>
          <div class="sb-help" id="tga-export-status"></div>
        </div>
      </section>
    </main>
  `;

  function showAlert(msg, kind = 'warn') {
    const el = document.getElementById('tga-alert');
    if (!msg) {
      el.classList.add('hidden');
      return;
    }
    el.className = `ftir-callout ${kind}`;
    el.textContent = msg;
  }

  function readParamsFromUi(existingCustomLoi = []) {
    const num = (id, fallback) => {
      const v = parseFloat(document.getElementById(id)?.value);
      return Number.isFinite(v) ? v : fallback;
    };
    const loiParsed = parseNumList(document.getElementById('tga-loi')?.value || '105,550,950');
    return defaultTgaParams({
      grid_start: Math.max(0, num('tga-start', 40)),
      sg_window_c: Math.max(5, Math.min(120, num('tga-sg', 40))),
      diff_half_c: Math.max(2, Math.min(40, num('tga-diff', 15))),
      prominence: Math.max(0.00005, num('tga-prom', 0.0008)),
      tangent_hw: Math.max(2, Math.min(40, num('tga-tanhw', 10))),
      anhydrous_T: Math.max(100, num('tga-anhyd', 550)),
      loi: loiParsed.length ? loiParsed : [105, 550, 950],
      custom_loi: Array.isArray(existingCustomLoi) ? [...existingCustomLoi] : [],
    });
  }

  function syncSidebarFromSample(sample) {
    if (!sample) return;
    document.getElementById('tga-rate').value = sample.user.rate ?? '';
    document.getElementById('tga-atm').value = sample.user.atmosphere ?? '';
    document.getElementById('tga-start').value = sample.params.grid_start;
    document.getElementById('tga-sg').value = sample.params.sg_window_c;
    document.getElementById('tga-diff').value = sample.params.diff_half_c;
    document.getElementById('tga-tanhw').value = sample.params.tangent_hw;
    document.getElementById('tga-prom').value = sample.params.prominence;
    document.getElementById('tga-anhyd').value = sample.params.anhydrous_T;
    document.getElementById('tga-loi').value = (sample.params.loi || [105, 550, 950]).join(', ');

    if (sample.manualBounds) {
      document.getElementById('tga-bounds-in').value = sample.manualBounds.join(', ');
    } else if (sample.regs?.length) {
      const bnds = Array.from(
        new Set(sample.regs.flatMap((r) => [Number(r.start.toFixed(1)), Number(r.end.toFixed(1))]))
      ).sort((a, b) => a - b);
      document.getElementById('tga-bounds-in').value = bnds.join(', ');
    } else {
      document.getElementById('tga-bounds-in').value = '';
    }
  }

  function analyzeSample(sample) {
    sample.pr = processTga(sample.raw, sample.params);
    sample.regs = sample.manualBounds
      ? regionsFromBoundaries(sample.pr, sample.params, sample.manualBounds)
      : detectTgaRegions(sample.pr, sample.params);
    sample.res = sample.regs.length ? quantifyTga(sample.pr, sample.params, sample.regs) : [];

    const warns = [];
    if (!sample.regs.length) {
      warns.push('No mass-loss regions detected — try lowering DTG peak prominence (e.g. 0.0004) or enter custom boundaries.');
    }
    if (sample.meta?.mass_mg && sample.meta.mass_mg < 50) {
      warns.push(`Sample mass ${sample.meta.mass_mg.toFixed(2)} mg is below the ~50 mg recommended in Lothenbach et al. — expect larger scatter.`);
    }
    if (sample.pr.emptyCount > 0) {
      warns.push(`${sample.pr.emptyCount} empty 0.5 °C bins were linearly interpolated.`);
    }
    sample.warnings = warns;
  }

  function syncExportScopeUi() {
    const n = st.samples.length;
    const isFi = getLang() === 'fi';
    const isAll = st.exportScope === 'all';
    const active = getActive();
    const activeName = active ? active.meta?.sample || active.meta?.file || 'Current' : '';

    shell.querySelectorAll('[data-tga-scope]').forEach((b) => {
      const match = b.dataset.tgaScope === st.exportScope;
      b.classList.toggle('active', match);
      b.setAttribute('aria-pressed', match ? 'true' : 'false');
    });

    const curBtn = shell.querySelector('[data-tga-scope="current"]');
    const allBtn = shell.querySelector('[data-tga-scope="all"]');
    if (curBtn) {
      curBtn.textContent = activeName
        ? `${tr('scope_current')} (${activeName.length > 22 ? activeName.slice(0, 20) + '…' : activeName})`
        : tr('scope_current');
    }
    if (allBtn) {
      allBtn.textContent = isFi
        ? `Kaikki ${n} tiedostoa yhdistettynä`
        : `All ${n} ${n === 1 ? 'file' : 'files'} combined`;
    }

    const xlsxBtn = document.getElementById('tga-dl-xlsx');
    const zipBtn = document.getElementById('tga-dl-zip');
    const csvBtn = document.getElementById('tga-dl-csv');
    const loiCsvBtn = document.getElementById('tga-dl-loi-csv');
    const ovBtn = document.getElementById('tga-dl-overview');
    const tanBtn = document.getElementById('tga-dl-tangents');
    const statusEl = document.getElementById('tga-export-status');

    if (isAll) {
      xlsxBtn.textContent = isFi
        ? `Lataa yhdistetty Excel (${n} tiedostoa · .xlsx)`
        : `Download Combined Excel (${n} files · .xlsx)`;
      zipBtn.textContent = isFi
        ? `Lataa yhdistetty paketti (${n} tiedostoa · .zip)`
        : `Download Combined Bundle (${n} files · .zip)`;
      csvBtn.textContent = isFi
        ? `Lataa yhdistetyt alueet (${n} tiedostoa · .csv)`
        : `Download Combined Regions (${n} files · .csv)`;
      loiCsvBtn.classList.remove('hidden');
      ovBtn.classList.add('hidden');
      tanBtn.classList.add('hidden');
      statusEl.textContent = tr('export_note_all');
    } else {
      xlsxBtn.textContent = tr('dl_xlsx');
      zipBtn.textContent = tr('dl_zip');
      csvBtn.textContent = tr('dl_csv');
      loiCsvBtn.classList.add('hidden');
      ovBtn.classList.remove('hidden');
      tanBtn.classList.remove('hidden');
      statusEl.textContent = tr('export_note_single');
    }
  }

  function syncSampleSelectors() {
    const n = st.samples.length;
    const isFi = getLang() === 'fi';
    const topSel = document.getElementById('tga-sample-select');
    const sbSel = document.getElementById('tga-sb-select');
    const sbWrap = document.getElementById('tga-sb-file-wrap');
    const applyAllBtn = document.getElementById('tga-apply-all-params');
    const countPill = document.getElementById('tga-sample-count');
    const sbCount = document.getElementById('tga-sb-count');
    const filePill = document.getElementById('tga-file-pill');

    if (!n) {
      sbWrap.classList.add('hidden');
      applyAllBtn.classList.add('hidden');
      filePill.textContent = '';
      document.getElementById('tga-empty').classList.remove('hidden');
      document.getElementById('tga-results').classList.add('hidden');
      showAlert('');
      return;
    }

    sbWrap.classList.remove('hidden');
    applyAllBtn.classList.toggle('hidden', n < 2);
    applyAllBtn.textContent = isFi
      ? `Käytä signaaliasetuksia kaikkiin (${n})`
      : `Apply signal settings to all ${n} files`;

    const optsHtml = st.samples
      .map((s, i) => {
        const label = s.meta?.sample || s.meta?.file || `Sample ${i + 1}`;
        const rCount = s.res?.length || 0;
        return `<option value="${s.id}">${i + 1}. ${esc(label)} (${s.raw.length} pts · ${rCount} reg)</option>`;
      })
      .join('');

    topSel.innerHTML = optsHtml;
    sbSel.innerHTML = optsHtml;
    topSel.value = String(st.activeId);
    sbSel.value = String(st.activeId);

    const idx = getActiveIndex();
    const fileWord = isFi ? (n === 1 ? 'tiedosto' : 'tiedostoa') : (n === 1 ? 'file' : 'files');
    countPill.textContent = `${idx + 1} / ${n} ${fileWord}`;
    sbCount.textContent = `${n} / ${MAX_TGA_FILES}`;
    const active = getActive();
    filePill.textContent =
      n === 1
        ? `✓ ${active.meta?.sample || active.meta?.file} (${active.raw.length} pts)`
        : `✓ ${n} ${fileWord} loaded · viewing #${idx + 1}`;

    document.getElementById('tga-prev-sample').disabled = n < 2;
    document.getElementById('tga-next-sample').disabled = n < 2;
    syncExportScopeUi();
  }

  function applyLang() {
    shell.querySelectorAll('[data-tg]').forEach((el) => {
      el.textContent = tr(el.dataset.tg);
    });
    const infoEl = document.getElementById('tga-info-banner');
    if (infoEl) infoEl.innerHTML = tr('info');
    syncSampleSelectors();
  }

  function renderPlots() {
    const sample = getActive();
    if (!sample?.pr) return;
    const titleBase = sample.meta?.sample || sample.meta?.file || 'TGA Sample';
    const dark = isDark();

    st.plots.overview?.destroy();
    st.plots.tangents?.destroy();

    if (st.activeTab === 'overview') {
      st.plots.overview = renderTgaOverviewPlot(
        document.getElementById('tga-overview-plot'),
        sample.pr,
        sample.res,
        `${titleBase} – TG, DTG, d²TG`,
        dark
      );
    } else if (st.activeTab === 'tangents') {
      st.plots.tangents = renderTgaTangentsPlot(
        document.getElementById('tga-tangents-plot'),
        sample.pr,
        sample.res,
        `${titleBase} – Tangential Method`,
        dark
      );
    }
  }

  function renderLoiTable() {
    const sample = getActive();
    const tbl = document.getElementById('tga-loi-table');
    if (!tbl || !sample?.pr) return;
    const rows = computeLoiRows(sample.pr, sample.params, sample.customLoiOverrides);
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
        if (!sample.params.custom_loi) sample.params.custom_loi = [];
        sample.params.custom_loi[i] = Number.isFinite(v) ? v : NaN;
        renderLoiTable();
      });
    });
    tbl.querySelectorAll('[data-loi-ov]').forEach((inp) => {
      inp.addEventListener('change', () => {
        const key = inp.dataset.loiOv;
        const v = parseFloat(inp.value);
        if (Number.isFinite(v)) sample.customLoiOverrides[key] = v;
        else delete sample.customLoiOverrides[key];
        renderLoiTable();
      });
    });
  }

  function renderAll() {
    const sample = getActive();
    if (!sample?.pr) {
      syncSampleSelectors();
      return;
    }

    document.getElementById('tga-empty').classList.add('hidden');
    document.getElementById('tga-results').classList.remove('hidden');
    syncSampleSelectors();
    showAlert(sample.warnings.length ? sample.warnings.join(' ') : '', 'warn');

    const anh = computeAnhydrousRescale(sample.pr, sample.params);
    const totalStep = sample.res.reduce((s, d) => s + d.step, 0);
    const user = sample.user;

    const bits = [
      sample.meta?.sample || sample.meta?.file,
      sample.meta?.mass_mg ? `${sample.meta.mass_mg.toFixed(2)} mg` : null,
      user.atmosphere,
      user.rate ? `${user.rate} °C/min` : null,
      `${sample.pr.grid[0].toFixed(0)}–${sample.pr.grid[sample.pr.grid.length - 1].toFixed(0)} °C (${sample.pr.grid.length} bins)`,
    ].filter(Boolean);
    document.getElementById('tga-meta-line').textContent = bits.join(' · ');

    const chEq = sample.res.find((d) => d.equivalent?.ratioStr === '74/18');
    const ccEq = sample.res.find((d) => d.equivalent?.ratioStr === '100/44');
    const kpis = [
      { label: 'Detected Regions', val: `${sample.res.length}`, sub: sample.manualBounds ? 'Manual boundaries' : 'Auto d²TG crossings' },
      { label: 'Total Stepwise Loss', val: `${totalStep.toFixed(2)} %`, sub: `Anhydrous factor ×${Number.isFinite(anh.factor) ? anh.factor.toFixed(3) : '—'}` },
      {
        label: 'Ca(OH)₂ / CaCO₃ eq.',
        val: `${chEq ? (chEq.tan * 74 / 18).toFixed(1) + '%' : '—'} / ${ccEq ? (ccEq.tan * 100 / 44).toFixed(1) + '%' : '—'}`,
        sub: 'Tangential estimate (unconfirmed)',
      },
      {
        label: 'd²TG Noise Floor',
        val: Number.isFinite(sample.pr.d2Noise) ? sample.pr.d2Noise.toExponential(1) : '—',
        sub: `Max |d²TG| ${sample.pr.maxAbsD2.toExponential(1)} %/°C²`,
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
      sample.res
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
      sample.res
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
      sample.res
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

    // Final results table
    let cumStep = 0;
    document.getElementById('tga-final-table').innerHTML =
      `<thead><tr>
        <th>Region</th><th>Range (°C)</th><th>Peak (°C)</th><th>Stepwise (%)</th><th>Tangential (%)</th>
        <th>Cumul. Step (%)</th><th>Step / 100 g anhyd.</th><th>Tan / 100 g anhyd.</th><th>Assignment (estimated)</th>
      </tr></thead><tbody>` +
      sample.res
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
    const eqRows = sample.res.filter((d) => d.equivalent);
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

  function runActiveAnalysis() {
    const sample = getActive();
    if (!sample) return;
    try {
      const rateVal = parseFloat(String(document.getElementById('tga-rate')?.value || '').replace(',', '.'));
      const atmVal = String(document.getElementById('tga-atm')?.value || '').trim();
      sample.user = {
        rate: Number.isFinite(rateVal) ? rateVal : null,
        atmosphere: atmVal || null,
      };
      sample.params = readParamsFromUi(sample.params.custom_loi);
      analyzeSample(sample);
      if (!sample.manualBounds) syncSidebarFromSample(sample);
      renderAll();
    } catch (err) {
      showAlert(err?.message || String(err), 'error');
    }
  }

  function selectSample(id) {
    const target = st.samples.find((s) => s.id === Number(id));
    if (!target) return;
    st.activeId = target.id;
    syncSidebarFromSample(target);
    renderAll();
  }

  function removeActiveSample() {
    const idx = getActiveIndex();
    if (idx < 0) return;
    st.samples.splice(idx, 1);
    if (!st.samples.length) {
      st.activeId = null;
      st.exportScope = 'current';
      st.plots.overview?.destroy();
      st.plots.tangents?.destroy();
      syncSampleSelectors();
      return;
    }
    const next = st.samples[Math.min(idx, st.samples.length - 1)];
    st.activeId = next.id;
    syncSidebarFromSample(next);
    renderAll();
  }

  function clearAllSamples() {
    st.samples = [];
    st.activeId = null;
    st.exportScope = 'current';
    st.plots.overview?.destroy();
    st.plots.tangents?.destroy();
    syncSampleSelectors();
  }

  async function addBuffers(entries) {
    if (!entries?.length) return;
    showAlert('');
    // Replace built-in Demo sample automatically when user uploads real files
    if (st.samples.length === 1 && st.samples[0].isDemo) {
      st.samples = [];
      st.activeId = null;
    }

    let skipped = 0;
    const errors = [];
    const multiSheetNotes = [];
    let firstAdded = null;

    const baseParams = readParamsFromUi([]);
    for (const { buffer, filename } of entries) {
      if (st.samples.length >= MAX_TGA_FILES) {
        skipped++;
        continue;
      }
      try {
        const parsedList = await readTgaFileAll(buffer, filename);
        const addedNames = [];
        for (const { raw, meta } of parsedList) {
          if (st.samples.length >= MAX_TGA_FILES) {
            skipped++;
            continue;
          }
          try {
            const rec = {
              id: nextId++,
              isDemo: false,
              raw,
              meta,
              user: { rate: meta.rate ?? null, atmosphere: meta.gas ?? null },
              params: defaultTgaParams({ ...baseParams, custom_loi: [] }),
              manualBounds: null,
              customLoiOverrides: {},
              pr: null,
              regs: [],
              res: [],
              warnings: [],
            };
            analyzeSample(rec);
            st.samples.push(rec);
            addedNames.push(meta.sample || meta.file);
            if (!firstAdded) firstAdded = rec;
          } catch (sheetErr) {
            const label = meta.sheet ? `${filename} [${meta.sheet}]` : filename;
            errors.push(`${label}: ${sheetErr?.message || 'analysis failed'}`);
          }
        }
        if (parsedList.length > 1 && addedNames.length > 1) {
          multiSheetNotes.push(`Loaded ${addedNames.length} sheets from ${filename} (${addedNames.join(', ')}).`);
        }
      } catch (err) {
        errors.push(`${filename}: ${err?.message || 'parse failed'}`);
      }
    }

    if (firstAdded) {
      st.activeId = firstAdded.id;
      syncSidebarFromSample(firstAdded);
      renderAll();
    }

    const notices = [];
    if (multiSheetNotes.length) notices.push(...multiSheetNotes);
    if (skipped > 0) {
      notices.push(`Loaded up to ${MAX_TGA_FILES} samples (${skipped} extra ${skipped === 1 ? 'item' : 'items'} skipped).`);
    }
    if (errors.length) {
      notices.push(`Could not parse ${errors.length} item(s): ${errors.join(' · ')}`);
    }
    if (notices.length) {
      const existingWarn = firstAdded?.warnings?.length ? ` ${firstAdded.warnings.join(' ')}` : '';
      showAlert(
        notices.join(' ') + existingWarn,
        errors.length ? 'error' : skipped > 0 || existingWarn ? 'warn' : 'info'
      );
    }
  }

  async function addFileList(fileList) {
    const files = Array.from(fileList || []);
    if (!files.length) return;
    const entries = await Promise.all(
      files.map(async (f) => ({ buffer: await f.arrayBuffer(), filename: f.name }))
    );
    await addBuffers(entries);
  }

  function loadDemo() {
    const existingDemo = st.samples.find((s) => s.isDemo);
    if (existingDemo) {
      selectSample(existingDemo.id);
      return;
    }
    const { raw, meta } = generateDemoTgaData();
    const rec = {
      id: nextId++,
      isDemo: true,
      raw,
      meta,
      user: { rate: meta.rate ?? null, atmosphere: meta.gas ?? null },
      params: defaultTgaParams(),
      manualBounds: null,
      customLoiOverrides: {},
      pr: null,
      regs: [],
      res: [],
      warnings: [],
    };
    analyzeSample(rec);
    st.samples.push(rec);
    st.activeId = rec.id;
    syncSidebarFromSample(rec);
    renderAll();
  }

  // Bind upload & multi-file events
  const fileIn = document.getElementById('tga-file-input');
  const dz = document.getElementById('tga-dropzone');
  document.getElementById('tga-upload-btn').addEventListener('click', () => fileIn.click());
  document.getElementById('tga-add-more-btn').addEventListener('click', () => fileIn.click());
  fileIn.addEventListener('change', async () => {
    const files = Array.from(fileIn.files || []);
    fileIn.value = '';
    if (files.length) await addFileList(files);
  });
  dz.addEventListener('dragover', (e) => {
    e.preventDefault();
    dz.classList.add('drag-over');
  });
  dz.addEventListener('dragleave', () => dz.classList.remove('drag-over'));
  dz.addEventListener('drop', async (e) => {
    e.preventDefault();
    dz.classList.remove('drag-over');
    const files = Array.from(e.dataTransfer?.files || []);
    if (files.length) await addFileList(files);
  });

  document.getElementById('tga-demo-btn').addEventListener('click', loadDemo);

  // Sample switcher controls (top bar + sidebar synced)
  document.getElementById('tga-sample-select').addEventListener('change', (e) => selectSample(e.target.value));
  document.getElementById('tga-sb-select').addEventListener('change', (e) => selectSample(e.target.value));
  document.getElementById('tga-prev-sample').addEventListener('click', () => {
    if (st.samples.length < 2) return;
    const idx = getActiveIndex();
    const prev = (idx - 1 + st.samples.length) % st.samples.length;
    selectSample(st.samples[prev].id);
  });
  document.getElementById('tga-next-sample').addEventListener('click', () => {
    if (st.samples.length < 2) return;
    const idx = getActiveIndex();
    const next = (idx + 1) % st.samples.length;
    selectSample(st.samples[next].id);
  });
  document.getElementById('tga-remove-sample').addEventListener('click', removeActiveSample);
  document.getElementById('tga-sb-remove').addEventListener('click', removeActiveSample);
  document.getElementById('tga-sb-clear').addEventListener('click', clearAllSamples);

  // Parameter edits (update active sample live)
  ['tga-start', 'tga-sg', 'tga-diff', 'tga-tanhw', 'tga-prom', 'tga-anhyd', 'tga-loi', 'tga-rate', 'tga-atm'].forEach((id) => {
    document.getElementById(id)?.addEventListener('change', () => {
      if (getActive()) runActiveAnalysis();
    });
  });

  // Apply Signal & Detection settings across all loaded files
  document.getElementById('tga-apply-all-params').addEventListener('click', () => {
    if (!st.samples.length) return;
    const shared = readParamsFromUi([]);
    for (const s of st.samples) {
      s.params = defaultTgaParams({ ...shared, custom_loi: s.params.custom_loi || [] });
      analyzeSample(s);
    }
    const active = getActive();
    if (active) syncSidebarFromSample(active);
    renderAll();
    showAlert(`Applied signal & detection parameters to all ${st.samples.length} loaded TGA files.`, 'info');
  });

  document.getElementById('tga-bounds-apply').addEventListener('click', () => {
    const sample = getActive();
    if (!sample) return;
    const vals = parseNumList(document.getElementById('tga-bounds-in').value);
    if (vals.length < 2) {
      showAlert('Enter at least 2 boundary temperatures (°C), e.g. 40, 196, 285, 685, 920.', 'warn');
      return;
    }
    sample.manualBounds = vals;
    runActiveAnalysis();
  });
  document.getElementById('tga-bounds-reset').addEventListener('click', () => {
    const sample = getActive();
    if (!sample) return;
    sample.manualBounds = null;
    runActiveAnalysis();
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

  // Export Scope switching (Current file vs All files combined)
  shell.querySelectorAll('[data-tga-scope]').forEach((btn) => {
    btn.addEventListener('click', () => {
      st.exportScope = btn.dataset.tgaScope === 'all' ? 'all' : 'current';
      syncExportScopeUi();
    });
  });

  // Exports
  async function doOverviewPng() {
    const sample = getActive();
    if (!sample?.pr) return;
    const title = `${sample.meta?.sample || sample.meta?.file} – TG, DTG, d²TG`;
    const blob = await exportTgaOverviewPng(sample.pr, sample.res, title);
    if (blob) downloadBlob(blob, `${sampleStemOf(sample)}_overview.png`);
  }
  async function doTangentsPng() {
    const sample = getActive();
    if (!sample?.pr) return;
    const title = 'Tangential method – dashed: before-tangent, dotted: after-tangent, bar: gap at region median';
    const blob = await exportTgaTangentsPng(sample.pr, sample.res, title);
    if (blob) downloadBlob(blob, `${sampleStemOf(sample)}_tangents.png`);
  }
  async function doXlsx() {
    const status = document.getElementById('tga-export-status');
    if (st.exportScope === 'all') {
      if (!st.samples.length) return;
      status.textContent = `Building combined 6-sheet Excel workbook across ${st.samples.length} files…`;
      try {
        const blob = await buildTgaCombinedWorkbookBlob(st.samples);
        const fname = `TGA_Combined_${st.samples.length}_samples.xlsx`;
        downloadBlob(blob, fname);
        status.textContent = `✓ Exported ${fname} (6 sheets: Overview, All Regions, LOI, Phase Equivalents & Aligned TG/DTG Curves).`;
      } catch (err) {
        status.textContent = `Combined Excel export failed: ${err?.message || err}`;
      }
      return;
    }
    const sample = getActive();
    if (!sample?.pr || !sample.regs.length) return;
    status.textContent = 'Building 6-sheet live-formula Excel workbook locally…';
    try {
      const stem = sampleStemOf(sample);
      const blob = await buildTgaWorkbookBlob(sample.pr, sample.params, sample.regs, sample.res, sample.meta, sample.user);
      downloadBlob(blob, `${stem}_TGA_analysis.xlsx`);
      status.textContent = `✓ Exported ${stem}_TGA_analysis.xlsx (6 sheets, live Excel formulas, tga_tool v${TGA_VERSION}).`;
    } catch (err) {
      status.textContent = `Export failed: ${err?.message || err}`;
    }
  }
  async function doZip() {
    const status = document.getElementById('tga-export-status');
    if (st.exportScope === 'all') {
      if (!st.samples.length) return;
      try {
        const zipBlob = await buildTgaCombinedBundleZip(st.samples, {
          exportOverviewPng: exportTgaOverviewPng,
          exportTangentsPng: exportTgaTangentsPng,
          onProgress: (msg) => { status.textContent = msg; },
        });
        const fname = `TGA_Combined_${st.samples.length}_samples_bundle.zip`;
        downloadBlob(zipBlob, fname);
        status.textContent = `✓ Exported ${fname} (Combined Excel + CSVs + all ${st.samples.length} individual workbooks & PNG plots).`;
      } catch (err) {
        status.textContent = `Combined bundle export failed: ${err?.message || err}`;
      }
      return;
    }
    const sample = getActive();
    if (!sample?.pr || !sample.regs.length) return;
    status.textContent = 'Packaging Excel workbook + PNG plots + CSV locally…';
    try {
      const stem = sampleStemOf(sample);
      const xlsxBlob = await buildTgaWorkbookBlob(sample.pr, sample.params, sample.regs, sample.res, sample.meta, sample.user);
      const overviewPng = await exportTgaOverviewPng(sample.pr, sample.res, `${sample.meta?.sample || sample.meta?.file} – TG, DTG, d²TG`);
      const tangentsPng = await exportTgaTangentsPng(sample.pr, sample.res, 'Tangential method – annotated');
      const csvBlob = buildTgaResultsCsv(sample.res, computeAnhydrousRescale(sample.pr, sample.params));
      const zipBlob = await buildTgaBundleZip({ stem, xlsxBlob, overviewPng, tangentsPng, csvBlob });
      downloadBlob(zipBlob, `${stem}_TGA_bundle.zip`);
      status.textContent = `✓ Exported ${stem}_TGA_bundle.zip (Excel + 2 PNG plots + CSV).`;
    } catch (err) {
      status.textContent = `Bundle export failed: ${err?.message || err}`;
    }
  }
  function doCsv() {
    if (st.exportScope === 'all') {
      if (!st.samples.length) return;
      const blob = buildTgaCombinedCsv(st.samples);
      downloadBlob(blob, `TGA_Combined_${st.samples.length}_samples_regions.csv`);
      return;
    }
    const sample = getActive();
    if (!sample?.pr || !sample.regs.length) return;
    const blob = buildTgaResultsCsv(sample.res, computeAnhydrousRescale(sample.pr, sample.params));
    downloadBlob(blob, `${sampleStemOf(sample)}_TGA_summary.csv`);
  }
  function doLoiCsv() {
    if (!st.samples.length) return;
    const blob = buildTgaCombinedLoiCsv(st.samples);
    downloadBlob(blob, `TGA_Combined_${st.samples.length}_samples_LOI.csv`);
  }

  document.getElementById('tga-dl-overview-top').addEventListener('click', doOverviewPng);
  document.getElementById('tga-dl-overview').addEventListener('click', doOverviewPng);
  document.getElementById('tga-dl-tangents-top').addEventListener('click', doTangentsPng);
  document.getElementById('tga-dl-tangents').addEventListener('click', doTangentsPng);
  document.getElementById('tga-dl-xlsx').addEventListener('click', doXlsx);
  document.getElementById('tga-dl-zip').addEventListener('click', doZip);
  document.getElementById('tga-dl-csv').addEventListener('click', doCsv);
  document.getElementById('tga-dl-loi-csv').addEventListener('click', doLoiCsv);

  applyLang();

  return {
    applyLang,
    renderPlots,
    loadDemo,
    ensureDemoLoaded() {
      if (!st.samples.length) loadDemo();
      else renderPlots();
    },
    addBuffersForTest: addBuffers,
    selectSampleForTest: selectSample,
    getState: () => {
      const active = getActive();
      return {
        loaded: Boolean(active?.raw),
        sampleCount: st.samples.length,
        activeIndex: getActiveIndex(),
        exportScope: st.exportScope,
        regionCount: active?.res?.length || 0,
        regions: active?.res || [],
        pr: active?.pr || null,
        params: active?.params || null,
        meta: active?.meta || null,
      };
    },
    buildXlsxForTest: () => {
      const s = getActive();
      return buildTgaWorkbookBlob(s.pr, s.params, s.regs, s.res, s.meta, s.user);
    },
    buildCombinedXlsxForTest: () => buildTgaCombinedWorkbookBlob(st.samples),
    buildCombinedZipForTest: () =>
      buildTgaCombinedBundleZip(st.samples, {
        exportOverviewPng: exportTgaOverviewPng,
        exportTangentsPng: exportTgaTangentsPng,
      }),
  };
}
