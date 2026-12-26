// City 3D Diorama Mode — powered by danimarindev/city-3d (MIT License, Copyright (c) 2026 Dani Marín)
// Enhanced with Sac-Norad's 3D Print Studio controls: live print bed sizing, base thickness,
// height/relief scale, layer visibility toggles, Museum Border, filament preview swatches,
// millimeter Binary .STL, aligned Multi-Color AMS/MMU .ZIP, .GLB, .OBJ, and high-res .PNG renders.

import { downloadBlob, ensureJsZip, formatBytes, showToast, trackEvent } from '../utils.js';

const DIORAMA_PRESETS = [
  { name: 'Paderborn', lat: 51.70541, lon: 8.78455, size: 250, look: 'sunset' },
  { name: 'Eiffel Tower', lat: 48.85837, lon: 2.29448, size: 600, look: 'snow' },
  { name: 'New York', lat: 40.7061, lon: -74.0092, size: 1000, look: 'night' },
  { name: 'Colosseum', lat: 41.89021, lon: 12.49223, size: 400, look: 'sunset' },
  { name: 'Machu Picchu', lat: -13.16314, lon: -72.54496, size: 600, look: 'day' },
  { name: 'Taj Mahal', lat: 27.17502, lon: 78.04215, size: 600, look: 'sunset' },
  { name: 'Sydney', lat: -33.85678, lon: 151.2153, size: 1000, look: 'day' },
  { name: 'Munich', lat: 48.1372, lon: 11.5756, size: 600, look: 'day' },
];

const DIORAMA_LOOKS = [
  { id: 'snow', label: 'Snow', dot: '#d8e3ee' },
  { id: 'day', label: 'Day', dot: '#e7c19f' },
  { id: 'sunset', label: 'Sunset', dot: '#d98c64' },
  { id: 'night', label: 'Night', dot: '#1e2b45' },
  { id: 'blueprint', label: 'Blueprint', dot: '#2563eb' },
];

const DIORAMA_SIZES = [
  { value: 250, label: '250 m' },
  { value: 400, label: '400 m' },
  { value: 600, label: '600 m' },
  { value: 1000, label: '1 km' },
  { value: 1600, label: '1.6 km' },
];

const FILAMENT_SWATCHES = [
  { id: 'color', label: 'Full Color Diorama', swatch: 'linear-gradient(135deg,#d97757,#6da34d,#38bdf8)', hex: null },
  { id: 'pla-white', label: 'Matte White PLA', swatch: '#eef0f4', hex: '#eef0f4' },
  { id: 'terracotta', label: 'Terracotta PLA', swatch: '#d97757', hex: '#d97757' },
  { id: 'slate', label: 'Space Gray PLA', swatch: '#64748b', hex: '#64748b' },
  { id: 'mint', label: 'Mint Resin', swatch: '#34d399', hex: '#34d399' },
];

let bundlePromise = null;
export function loadCity3dEngine() {
  if (!bundlePromise) {
    bundlePromise = import('./city3dBundle.js?v=136').catch((err) => {
      bundlePromise = null;
      throw err;
    });
  }
  return bundlePromise;
}

export function mountCity3dDiorama(container, { onPickOnMap, onSyncCoords, onSwitchSlicer } = {}) {
  if (!container) return null;

  const presetBtns = DIORAMA_PRESETS.map(
    (p, i) => `<button type="button" class="c3d-preset-btn" data-c3d-preset="${i}">${p.name}</button>`
  ).join('');
  const lookBtns = DIORAMA_LOOKS.map(
    (l) =>
      `<button type="button" class="c3d-look-btn${l.id === 'sunset' ? ' active' : ''}" data-c3d-look="${l.id}"><span class="c3d-dot" style="background:${l.dot};"></span>${l.label}</button>`
  ).join('');
  const sizeBtns = DIORAMA_SIZES.map(
    (s) => `<button type="button" class="c3d-size-btn${s.value === 250 ? ' active' : ''}" data-c3d-size="${s.value}">${s.label}</button>`
  ).join('');
  const matBtns = FILAMENT_SWATCHES.map(
    (m, i) =>
      `<button type="button" class="m3d-mat-swatch${i === 0 ? ' active' : ''}" data-c3d-mat="${m.id}" title="${m.label}" style="background:${m.swatch};"></button>`
  ).join('');

  container.innerHTML = `
<div class="c3d-wrap">
  <div id="c3d-stage" class="c3d-stage" data-look="sunset">
    <canvas id="c3d-canvas" class="c3d-canvas"></canvas>
    <canvas id="c3d-veil" class="c3d-veil" aria-hidden="true"></canvas>

    <div class="c3d-top-bar">
      <div class="c3d-top-left">
        <div class="c3d-search-wrap">
          <input id="c3d-search" class="c3d-search-input" type="text" placeholder="Search city or landmark (e.g. Paderborn, Eiffel Tower)…" autocomplete="off" />
          <div id="c3d-suggest" class="c3d-suggest hidden" role="listbox"></div>
        </div>
        <button type="button" id="c3d-pick-map" class="c3d-pill-btn" title="Pick exact coordinates on the interactive map">🗺 Pick on map</button>
        <div class="c3d-presets" aria-label="Featured cities and landmarks">${presetBtns}</div>
      </div>
      <div class="c3d-top-right">
        <div class="c3d-mat-pill" title="Preview filament PLA material">${matBtns}</div>
        <button type="button" id="c3d-reset-view" class="c3d-act-btn" title="Reset 3D camera">↺</button>
        <button type="button" id="c3d-fs-btn" class="c3d-act-btn" aria-pressed="false" title="Toggle Fullscreen Diorama (Esc to exit)">⛶</button>
      </div>
    </div>

    <div id="c3d-status" class="c3d-status hidden" role="status" aria-live="polite">
      <span class="c3d-spinner" aria-hidden="true"></span>
      <span id="c3d-status-text">Building 3D city model…</span>
    </div>

    <div class="c3d-bottom-bar">
      <div class="c3d-title-block">
        <h2 id="c3d-place-name" class="c3d-place-name">Paderborn</h2>
        <div id="c3d-place-coords" class="c3d-place-coords tabular">51.7054° N, 8.7846° E</div>
      </div>

      <div class="c3d-controls-col">
        <div class="c3d-row">
          <div class="c3d-seg" role="group" aria-label="Studio lighting look">${lookBtns}</div>
          <div class="c3d-seg" role="group" aria-label="Area size">${sizeBtns}</div>
        </div>
      </div>
    </div>

    <div class="c3d-attrib">
      Engine by <a href="https://github.com/danimarindev/city-3d" target="_blank" rel="noopener">Dani Marín (MIT)</a> · Data © OpenStreetMap contributors, Overture Maps Foundation, OpenMapTiles, OpenFreeMap, AWS Terrain · 100% browser-local
    </div>
  </div>

  <!-- Sac-Norad 3D Print Studio Controls & Stats layered cleanly beneath the live diorama -->
  <div class="panel-elevated c3d-print-panel">
    <div class="m3d-stats-grid tabular">
      <div class="m3d-stat-card"><span class="m3d-stat-lbl">Dimensions</span><strong id="c3d-stat-size">—</strong></div>
      <div class="m3d-stat-card"><span class="m3d-stat-lbl">Mesh / STL</span><strong id="c3d-stat-tris">—</strong></div>
      <div class="m3d-stat-card"><span class="m3d-stat-lbl">Est. PLA</span><strong id="c3d-stat-pla">—</strong></div>
      <div class="m3d-stat-card"><span class="m3d-stat-lbl">Features</span><strong id="c3d-stat-feat">—</strong></div>
    </div>

    <div class="m3d-controls-card">
      <div class="m3d-shape-bar">
        <div class="m3d-seg" role="group" aria-label="Tile shape">
          <button type="button" class="m3d-seg-btn active" data-c3d-shape="square">▢ Square</button>
          <button type="button" class="m3d-seg-btn" data-c3d-shape="circle">◯ Circle</button>
          <button type="button" class="m3d-seg-btn" data-c3d-shape="hexagon">⬡ Hexagon</button>
        </div>
        <div class="m3d-size-chips" aria-label="Quick print bed sizes">
          <button type="button" class="m3d-size-chip" data-c3d-mm="95" title="Coaster size (95 mm)">95</button>
          <button type="button" class="m3d-size-chip active" data-c3d-mm="120" title="Desk tile (120 mm)">120</button>
          <button type="button" class="m3d-size-chip" data-c3d-mm="160" title="Bambu A1 Mini (160 mm)">160</button>
          <button type="button" class="m3d-size-chip" data-c3d-mm="200" title="Standard bed (200 mm)">200 mm</button>
        </div>
      </div>

      <div class="m3d-divider"></div>

      <div class="c3d-sliders-3">
        <div class="m3d-ctrl">
          <div class="m3d-slider-head">
            <label for="c3d-print-width">Print Width</label>
            <strong id="c3d-print-width-val" class="tabular">120 mm</strong>
          </div>
          <input id="c3d-print-width" class="range" type="range" min="60" max="220" step="10" value="120" />
        </div>

        <div class="m3d-ctrl">
          <div class="m3d-slider-head">
            <label for="c3d-base-thick">Base Thickness</label>
            <strong id="c3d-base-thick-val" class="tabular">4.0 mm</strong>
          </div>
          <input id="c3d-base-thick" class="range" type="range" min="2" max="10" step="0.5" value="4" />
        </div>

        <div class="m3d-ctrl">
          <div class="m3d-slider-head">
            <label for="c3d-height-scale">Height / Relief Scale</label>
            <strong id="c3d-height-scale-val" class="tabular">1.0×</strong>
          </div>
          <input id="c3d-height-scale" class="range" type="range" min="0.5" max="2.5" step="0.1" value="1" />
        </div>
      </div>

      <div class="m3d-divider"></div>

      <div class="m3d-options-bar">
        <div class="m3d-chip-toggles">
          <label class="m3d-pill-toggle"><input id="c3d-opt-buildings" type="checkbox" checked /><span>3D Buildings</span></label>
          <label class="m3d-pill-toggle"><input id="c3d-opt-trees" type="checkbox" checked /><span>Trees</span></label>
          <label class="m3d-pill-toggle"><input id="c3d-opt-water" type="checkbox" checked /><span>Water</span></label>
          <label class="m3d-pill-toggle"><input id="c3d-opt-props" type="checkbox" checked /><span>Bridges &amp; Cars</span></label>
          <label class="m3d-pill-toggle"><input id="c3d-opt-border" type="checkbox" /><span>Museum Border</span></label>
        </div>
        <button type="button" id="c3d-goto-slicer" class="btn btn-ghost btn-sm" title="Need interactive map framing, 16 km mountains, or Offline Heightmap? Switch to Slicer Mode">Need 16 km / Heightmap? → Slicer Mode</button>
      </div>
    </div>

    <div class="m3d-export-bar">
      <div class="m3d-export-primary">
        <button type="button" id="c3d-dl-stl" class="btn btn-primary" disabled>Download .STL</button>
        <button type="button" id="c3d-dl-ams" class="btn btn-secondary btn-sm" disabled title="Download aligned per-layer STLs (Base, Buildings, Water, Trees, Bridges) in one ZIP for Bambu AMS / Prusa MMU multi-color printing">🎨 Multi-Color .ZIP</button>
        <button type="button" id="c3d-dl-glb" class="btn btn-secondary btn-sm" disabled title="Download full-color PBR glTF 2.0 .GLB">Download .GLB</button>
      </div>
      <div class="m3d-export-secondary">
        <button type="button" id="c3d-dl-png" class="btn btn-ghost btn-sm" disabled title="Save high-resolution studio render PNG">🖼 Save Render .PNG</button>
        <button type="button" id="c3d-dl-obj" class="btn btn-ghost btn-sm" disabled>.OBJ</button>
      </div>
    </div>

    <p class="m3d-footnote">
      Ready for Bambu Studio, OrcaSlicer, PrusaSlicer &amp; Cura (exported in millimetres, Z-up, base flush at Z = 0). Toggle off Trees or Bridges for cleaner small-nozzle prints, or export Multi-Color .ZIP for aligned AMS filament parts.
    </p>
  </div>
</div>`;

  const stageEl = container.querySelector('#c3d-stage');
  const canvasEl = container.querySelector('#c3d-canvas');
  const veilEl = container.querySelector('#c3d-veil');
  const searchIn = container.querySelector('#c3d-search');
  const suggestEl = container.querySelector('#c3d-suggest');
  const pickMapBtn = container.querySelector('#c3d-pick-map');
  const statusEl = container.querySelector('#c3d-status');
  const statusTxt = container.querySelector('#c3d-status-text');
  const nameEl = container.querySelector('#c3d-place-name');
  const coordsEl = container.querySelector('#c3d-place-coords');
  const resetBtn = container.querySelector('#c3d-reset-view');
  const fsBtn = container.querySelector('#c3d-fs-btn');

  // Print controls & stats
  const statSize = container.querySelector('#c3d-stat-size');
  const statTris = container.querySelector('#c3d-stat-tris');
  const statPla = container.querySelector('#c3d-stat-pla');
  const statFeat = container.querySelector('#c3d-stat-feat');

  const printWidthIn = container.querySelector('#c3d-print-width');
  const printWidthVal = container.querySelector('#c3d-print-width-val');
  const baseThickIn = container.querySelector('#c3d-base-thick');
  const baseThickVal = container.querySelector('#c3d-base-thick-val');
  const heightScaleIn = container.querySelector('#c3d-height-scale');
  const heightScaleVal = container.querySelector('#c3d-height-scale-val');

  const optBuildings = container.querySelector('#c3d-opt-buildings');
  const optTrees = container.querySelector('#c3d-opt-trees');
  const optWater = container.querySelector('#c3d-opt-water');
  const optProps = container.querySelector('#c3d-opt-props');
  const optBorder = container.querySelector('#c3d-opt-border');

  const dlStlBtn = container.querySelector('#c3d-dl-stl');
  const dlAmsBtn = container.querySelector('#c3d-dl-ams');
  const dlGlbBtn = container.querySelector('#c3d-dl-glb');
  const dlPngBtn = container.querySelector('#c3d-dl-png');
  const dlObjBtn = container.querySelector('#c3d-dl-obj');
  const gotoSlicerBtn = container.querySelector('#c3d-goto-slicer');

  let eng = null;
  let scene = null;
  let abortCtrl = null;
  let searchAbort = null;
  let searchTimer = null;
  let modelReady = false;
  let activeShape = 'square';
  let activeFilamentHex = null;
  let area = { ...DIORAMA_PRESETS[0] };

  function currentPrintOpts() {
    return {
      shape: activeShape,
      printWidthMm: Number(printWidthIn.value) || 120,
      baseThickMm: Number(baseThickIn.value) || 4.0,
      heightScale: Number(heightScaleIn.value) || 1.0,
      showBuildings: optBuildings.checked,
      showTrees: optTrees.checked,
      showWater: optWater.checked,
      showProps: optProps.checked,
      museumBorder: optBorder.checked,
      filamentHex: activeFilamentHex,
    };
  }

  function renderStats(st) {
    if (!st) return;
    statSize.textContent = `${st.widthMm} × ${st.depthMm} × ${st.heightMm} mm`;
    statTris.textContent = `${st.triangles.toLocaleString()} (${formatBytes(st.stlBytes)})`;
    statPla.textContent = `~${st.estGramsPla} g`;
    const parts = [`${st.buildingCount} bldgs`];
    if (st.landmarkCount) parts.push(`${st.landmarkCount} landmark${st.landmarkCount > 1 ? 's' : ''}`);
    else if (st.treeCount) parts.push(`${st.treeCount} trees`);
    statFeat.textContent = parts.join(' · ');
  }

  function pushPrintOptions() {
    if (!scene) return;
    const st = scene.setPrintOptions(currentPrintOpts());
    renderStats(st);
  }

  function applyLookTheme(lookId) {
    if (!eng?.LOOK?.[lookId]) return;
    const lk = eng.LOOK[lookId];
    stageEl.dataset.look = lookId;
    stageEl.style.backgroundColor = lk.sky;
    stageEl.style.setProperty('--c3d-sky', lk.sky);
    stageEl.style.setProperty('--c3d-ink', lk.ink);
    stageEl.classList.toggle('c3d-dark', lookId === 'snow' || lookId === 'night' || lookId === 'blueprint');
  }

  function setBusy(on, msg = '') {
    statusEl.classList.toggle('hidden', !on);
    if (msg) statusTxt.textContent = msg;
  }

  function syncExportButtons() {
    dlStlBtn.disabled = !modelReady;
    dlAmsBtn.disabled = !modelReady;
    dlGlbBtn.disabled = !modelReady;
    dlPngBtn.disabled = !modelReady;
    dlObjBtn.disabled = !modelReady;
  }

  function syncActivePills() {
    container.querySelectorAll('[data-c3d-look]').forEach((b) => {
      b.classList.toggle('active', b.dataset.c3dLook === area.look);
    });
    container.querySelectorAll('[data-c3d-size]').forEach((b) => {
      b.classList.toggle('active', Number(b.dataset.c3dSize) === area.size);
    });
    nameEl.textContent = area.name;
    if (eng?.coordinates) {
      coordsEl.textContent = eng.coordinates(area);
    } else {
      const ns = area.lat >= 0 ? 'N' : 'S';
      const ew = area.lon >= 0 ? 'E' : 'W';
      coordsEl.textContent = `${Math.abs(area.lat).toFixed(4)}° ${ns}, ${Math.abs(area.lon).toFixed(4)}° ${ew}`;
    }
  }

  async function ensureInitialized() {
    if (scene && eng) return true;
    setBusy(true, 'Loading Three.js & City 3D engine…');
    eng = await loadCity3dEngine();
    if (!scene) {
      scene = eng.createCityScene(
        canvasEl,
        veilEl,
        () => {
          const h = stageEl.clientHeight || 580;
          return { top: Math.min(82, h * 0.14), bottom: Math.min(108, h * 0.19) };
        },
        (lost) => {
          if (lost) showToast('WebGL context paused — will resume automatically');
        }
      );
      scene.setPrintOptions(currentPrintOpts());
    }
    applyLookTheme(area.look);
    return true;
  }

  async function loadArea(nextArea, { notifySync = true } = {}) {
    area = { ...area, ...nextArea };
    syncActivePills();
    if (notifySync) onSyncCoords?.(area);

    abortCtrl?.abort();
    const ctrl = new AbortController();
    abortCtrl = ctrl;
    modelReady = false;
    syncExportButtons();

    try {
      await ensureInitialized();
      if (ctrl.signal.aborted) return;
      applyLookTheme(area.look);
      setBusy(true, `Building ${area.name} (${area.size >= 1000 ? `${area.size / 1000} km` : `${area.size} m`})…`);
      scene.clear(area);
      await scene.ready;
      if (ctrl.signal.aborted) return;

      const model = await eng.modelFor(area, ctrl.signal);
      if (ctrl.signal.aborted) return;

      scene.show(model, area);
      modelReady = true;
      syncExportButtons();
      pushPrintOptions();
      setBusy(false);
      // Re-sample stats once entrance transition finishes
      setTimeout(() => {
        if (!ctrl.signal.aborted && scene) renderStats(scene.getStats());
      }, 600);
      trackEvent('city3d_diorama_load', { size: area.size, look: area.look });
    } catch (err) {
      if (ctrl.signal.aborted || err?.name === 'AbortError') return;
      console.error('City 3D diorama load failed:', err);
      setBusy(false);
      showToast('Could not load map tiles right now — try again or switch to Slicer Mode');
    }
  }

  // Presets, Looks, Sizes
  container.querySelectorAll('[data-c3d-preset]').forEach((btn) => {
    btn.addEventListener('click', () => {
      const p = DIORAMA_PRESETS[Number(btn.dataset.c3dPreset)];
      if (p) loadArea({ ...p });
    });
  });

  container.querySelectorAll('[data-c3d-look]').forEach((btn) => {
    btn.addEventListener('click', () => {
      const look = btn.dataset.c3dLook;
      if (!look || look === area.look) return;
      area = { ...area, look };
      syncActivePills();
      if (scene && eng) {
        scene.setLook(area, () => applyLookTheme(look));
      } else {
        applyLookTheme(look);
      }
    });
  });

  container.querySelectorAll('[data-c3d-size]').forEach((btn) => {
    btn.addEventListener('click', () => {
      const size = Number(btn.dataset.c3dSize);
      if (!size || size === area.size) return;
      loadArea({ ...area, size });
    });
  });

  // Filament PLA Preview Swatches
  container.querySelectorAll('[data-c3d-mat]').forEach((btn) => {
    btn.addEventListener('click', () => {
      const sw = FILAMENT_SWATCHES.find((m) => m.id === btn.dataset.c3dMat);
      if (!sw) return;
      activeFilamentHex = sw.hex;
      container.querySelectorAll('[data-c3d-mat]').forEach((b) => b.classList.toggle('active', b === btn));
      pushPrintOptions();
    });
  });

  // Tile Shape (Square / Circle / Hexagon)
  container.querySelectorAll('[data-c3d-shape]').forEach((btn) => {
    btn.addEventListener('click', () => {
      activeShape = btn.dataset.c3dShape || 'square';
      container.querySelectorAll('[data-c3d-shape]').forEach((b) => b.classList.toggle('active', b === btn));
      pushPrintOptions();
    });
  });

  // Quick Print Bed Size Chips (95 / 120 / 160 / 200 mm)
  container.querySelectorAll('[data-c3d-mm]').forEach((btn) => {
    btn.addEventListener('click', () => {
      const mm = Number(btn.dataset.c3dMm) || 120;
      printWidthIn.value = String(mm);
      printWidthVal.textContent = `${mm} mm`;
      container.querySelectorAll('[data-c3d-mm]').forEach((b) => b.classList.toggle('active', b === btn));
      pushPrintOptions();
    });
  });

  // Live Sliders & Layer Toggles
  printWidthIn.addEventListener('input', () => {
    const mm = Number(printWidthIn.value) || 120;
    printWidthVal.textContent = `${mm} mm`;
    container.querySelectorAll('[data-c3d-mm]').forEach((b) => b.classList.toggle('active', Number(b.dataset.c3dMm) === mm));
    pushPrintOptions();
  });
  baseThickIn.addEventListener('input', () => {
    baseThickVal.textContent = `${Number(baseThickIn.value).toFixed(1)} mm`;
    pushPrintOptions();
  });
  heightScaleIn.addEventListener('input', () => {
    heightScaleVal.textContent = `${Number(heightScaleIn.value).toFixed(1)}×`;
    pushPrintOptions();
  });

  [optBuildings, optTrees, optWater, optProps, optBorder].forEach((el) => {
    el.addEventListener('change', pushPrintOptions);
  });

  // Live Photon + Landmark Search
  searchIn.addEventListener('input', () => {
    clearTimeout(searchTimer);
    const q = searchIn.value.trim();
    if (q.length < 2) {
      suggestEl.classList.add('hidden');
      suggestEl.innerHTML = '';
      return;
    }
    searchTimer = setTimeout(async () => {
      searchAbort?.abort();
      searchAbort = new AbortController();
      try {
        await ensureInitialized();
        const hits = await eng.searchPlaces(q, searchAbort.signal);
        if (!hits.length) {
          suggestEl.classList.add('hidden');
          return;
        }
        suggestEl.innerHTML = '';
        hits.forEach((h) => {
          const item = document.createElement('button');
          item.type = 'button';
          item.className = 'c3d-suggest-item';
          const titleEl = document.createElement('strong');
          titleEl.textContent = h.name || '';
          const detailEl = document.createElement('span');
          detailEl.textContent = h.detail || '';
          item.append(titleEl, detailEl);
          item.addEventListener('click', () => {
            searchIn.value = h.name;
            suggestEl.classList.add('hidden');
            const chosenSize = h.size && DIORAMA_SIZES.some((s) => s.value === h.size) ? h.size : area.size;
            loadArea({ name: h.name, lat: h.lat, lon: h.lon, size: chosenSize });
          });
          suggestEl.appendChild(item);
        });
        suggestEl.classList.remove('hidden');
      } catch {
        // aborted or offline
      }
    }, 240);
  });

  searchIn.addEventListener('keydown', (e) => {
    if (e.key === 'Enter') {
      const first = suggestEl.querySelector('.c3d-suggest-item');
      if (first) {
        e.preventDefault();
        first.click();
      }
    } else if (e.key === 'Escape') {
      suggestEl.classList.add('hidden');
    }
  });

  document.addEventListener('click', (e) => {
    if (!e.target.closest('.c3d-search-wrap')) suggestEl.classList.add('hidden');
  });

  pickMapBtn.addEventListener('click', () => {
    setFullscreen(false);
    onPickOnMap?.(area);
  });
  gotoSlicerBtn?.addEventListener('click', () => {
    setFullscreen(false);
    onSwitchSlicer?.(area);
  });
  resetBtn.addEventListener('click', () => scene?.resetView?.());

  function setFullscreen(on) {
    const next = typeof on === 'boolean' ? on : !stageEl.classList.contains('c3d-fullscreen');
    stageEl.classList.toggle('c3d-fullscreen', next);
    document.body.classList.toggle('play-fs-lock', next);
    fsBtn.setAttribute('aria-pressed', next ? 'true' : 'false');
    fsBtn.textContent = next ? '✕' : '⛶';
  }
  fsBtn.addEventListener('click', () => setFullscreen());
  document.addEventListener('keydown', (e) => {
    if (e.key === 'Escape' && stageEl.classList.contains('c3d-fullscreen')) setFullscreen(false);
  });

  // Exports (.STL, Multi-Color AMS .ZIP, .GLB, .OBJ, Studio Render .PNG)
  const slug = () => (area.name || 'city').toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '') || 'city';

  dlStlBtn.addEventListener('click', async () => {
    if (!scene || !modelReady) return;
    const prev = dlStlBtn.textContent;
    dlStlBtn.disabled = true;
    dlStlBtn.textContent = 'Exporting STL…';
    try {
      const mm = Number(printWidthIn.value) || 120;
      const blob = await scene.stl(mm);
      const shapeTag = activeShape === 'square' ? '' : `-${activeShape}`;
      downloadBlob(blob, `sac-norad-city3d-${slug()}-${mm}mm${shapeTag}.stl`);
      showToast(`Downloaded ${mm} mm .STL (${formatBytes(blob.size)})`);
      trackEvent('city3d_export_stl', { mm });
    } catch (err) {
      console.error('City 3D STL export failed:', err);
      showToast('Could not export STL — try Slicer Mode');
    } finally {
      dlStlBtn.disabled = !modelReady;
      dlStlBtn.textContent = prev;
    }
  });

  dlAmsBtn.addEventListener('click', async () => {
    if (!scene || !modelReady) return;
    const prev = dlAmsBtn.textContent;
    dlAmsBtn.disabled = true;
    dlAmsBtn.textContent = 'Packing ZIP…';
    try {
      const [JSZipCtor, layers] = await Promise.all([ensureJsZip(), scene.amsLayers()]);
      const zip = new JSZipCtor();
      const s = slug();
      const mm = Number(printWidthIn.value) || 120;
      layers.forEach((l) => zip.file(`${s}_${l.suffix}`, l.blob));
      const readme = [
        `Sac-Norad City 3D — Multi-Color AMS / MMU Pack`,
        `Place: ${area.name} (${coordsEl.textContent}) · ${mm} mm width`,
        `Engine: City 3D by Dani Marín (MIT) + Sac-Norad Print Pipeline`,
        ``,
        `Aligned parts included (exact same millimeter origin):`,
        ...layers.map((l) => `- ${s}_${l.suffix} (${l.desc})`),
        ``,
        `Bambu Studio / OrcaSlicer / PrusaSlicer instructions:`,
        `1. Select all .stl files together and drag onto the build plate at once.`,
        `2. Choose YES to load as a single object with multiple parts.`,
        `3. Assign your filament colors to each part and slice!`,
      ].join('\n');
      zip.file('README_MULTICOLOR_PRINT.txt', readme);
      const blob = await zip.generateAsync({ type: 'blob', compression: 'DEFLATE', compressionOptions: { level: 6 } });
      downloadBlob(blob, `sac-norad-city3d-multicolor-${s}-${mm}mm.zip`);
      showToast(`Downloaded ${layers.length}-layer Multi-Color STL Pack (${formatBytes(blob.size)})`);
      trackEvent('city3d_export_ams_zip', { layers: layers.length, mm });
    } catch (err) {
      console.error('City 3D AMS ZIP failed:', err);
      showToast('Could not pack Multi-Color ZIP — try single .STL');
    } finally {
      dlAmsBtn.disabled = !modelReady;
      dlAmsBtn.textContent = prev;
    }
  });

  dlGlbBtn.addEventListener('click', async () => {
    if (!scene || !modelReady) return;
    const prev = dlGlbBtn.textContent;
    dlGlbBtn.disabled = true;
    dlGlbBtn.textContent = 'Packing GLB…';
    try {
      const blob = await scene.glb();
      downloadBlob(blob, `sac-norad-city3d-${slug()}-${area.look}.glb`);
      showToast(`Downloaded full-color .GLB (${formatBytes(blob.size)})`);
      trackEvent('city3d_export_glb', { look: area.look });
    } catch (err) {
      console.error('City 3D GLB export failed:', err);
      showToast('GLB export failed — try again');
    } finally {
      dlGlbBtn.disabled = !modelReady;
      dlGlbBtn.textContent = prev;
    }
  });

  dlObjBtn.addEventListener('click', async () => {
    if (!scene || !modelReady) return;
    const prev = dlObjBtn.textContent;
    dlObjBtn.disabled = true;
    dlObjBtn.textContent = 'Exporting…';
    try {
      const blob = await scene.obj();
      downloadBlob(blob, `sac-norad-city3d-${slug()}.obj`);
      showToast(`Downloaded .OBJ (${formatBytes(blob.size)})`);
      trackEvent('city3d_export_obj');
    } catch (err) {
      console.error('City 3D OBJ export failed:', err);
      showToast('OBJ export failed — try again');
    } finally {
      dlObjBtn.disabled = !modelReady;
      dlObjBtn.textContent = prev;
    }
  });

  dlPngBtn.addEventListener('click', async () => {
    if (!scene || !modelReady) return;
    const prev = dlPngBtn.textContent;
    dlPngBtn.disabled = true;
    dlPngBtn.textContent = 'Rendering…';
    try {
      const blob = await scene.picture();
      downloadBlob(blob, `sac-norad-city3d-${slug()}-${area.look}.png`);
      showToast('Saved high-resolution 3D diorama PNG');
      trackEvent('city3d_export_png', { look: area.look });
    } catch (err) {
      console.error('City 3D PNG export failed:', err);
      showToast('Could not render PNG image');
    } finally {
      dlPngBtn.disabled = !modelReady;
      dlPngBtn.textContent = prev;
    }
  });

  let hasStarted = false;
  return {
    activate(coordsOverride = null) {
      scene?.setPaused?.(false);
      if (coordsOverride) {
        const snapSize = DIORAMA_SIZES.reduce(
          (best, s) => (Math.abs(s.value - (coordsOverride.size || 400)) < Math.abs(best - (coordsOverride.size || 400)) ? s.value : best),
          400
        );
        hasStarted = true;
        const rawName = (coordsOverride.name || '').trim();
        const looksLikeCoords = !rawName || /^[\d.\-_\s,°NSEW]+$/.test(rawName);
        const initialName = looksLikeCoords ? 'Selected Area' : rawName;
        loadArea({
          name: initialName,
          lat: coordsOverride.lat,
          lon: coordsOverride.lon,
          size: snapSize,
        }, { notifySync: false }).then(async () => {
          if (looksLikeCoords && eng?.nameAt && scene) {
            try {
              const resolved = await eng.nameAt(coordsOverride.lat, coordsOverride.lon);
              if (resolved && Math.abs(area.lat - coordsOverride.lat) < 1e-4 && Math.abs(area.lon - coordsOverride.lon) < 1e-4) {
                area = { ...area, name: resolved };
                syncActivePills();
                scene.setLook(area);
              }
            } catch {}
          }
        });
        return;
      }
      if (!hasStarted) {
        hasStarted = true;
        loadArea(area, { notifySync: false });
      }
    },
    setPaused(paused) {
      if (paused) setFullscreen(false);
      scene?.setPaused?.(Boolean(paused));
    },
    isPaused: () => Boolean(scene?.isPaused?.()),
    getArea: () => ({ ...area }),
  };
}
