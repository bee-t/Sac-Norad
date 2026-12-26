// City 3D Diorama Mode — powered by danimarindev/city-3d (MIT License, Copyright (c) 2026 Dani Marín)
// Lazy-loads Three.js + OpenFreeMap vector tiles + AWS Terrarium terrain + jsDelivr landmarks 100% locally.
// Adds print-ready millimeter Binary .STL export alongside full-color .GLB and high-res .PNG renders.

import { downloadBlob, formatBytes, showToast, trackEvent } from '../utils.js';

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

let bundlePromise = null;
function loadCity3dEngine() {
  if (!bundlePromise) {
    bundlePromise = import('./city3dBundle.js?v=129').catch((err) => {
      bundlePromise = null;
      throw err;
    });
  }
  return bundlePromise;
}

export function mountCity3dDiorama(container, { onPickOnMap, onSyncCoords } = {}) {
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

  container.innerHTML = `
<div id="c3d-stage" class="c3d-stage" data-look="sunset">
  <canvas id="c3d-canvas" class="c3d-canvas"></canvas>
  <canvas id="c3d-veil" class="c3d-veil" aria-hidden="true"></canvas>

  <div class="c3d-top-bar">
    <div class="c3d-search-wrap">
      <input id="c3d-search" class="c3d-search-input" type="text" placeholder="Search any city or landmark (e.g. Paderborn, Eiffel Tower)…" autocomplete="off" />
      <div id="c3d-suggest" class="c3d-suggest hidden" role="listbox"></div>
    </div>
    <button type="button" id="c3d-pick-map" class="c3d-pill-btn" title="Pick exact coordinates on the interactive map">🗺 Pick on map</button>
    <div class="c3d-presets" aria-label="Featured cities and landmarks">${presetBtns}</div>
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
      <div class="c3d-row c3d-actions-row">
        <label class="c3d-mm-wrap" title="Physical width of the exported 3D-printable STL in millimeters">
          <span>STL</span>
          <select id="c3d-stl-mm" class="c3d-mm-select">
            <option value="100">100 mm</option>
            <option value="120" selected>120 mm</option>
            <option value="160">160 mm</option>
            <option value="200">200 mm</option>
          </select>
        </label>
        <button type="button" id="c3d-dl-stl" class="c3d-act-btn c3d-act-primary" disabled>Download .STL</button>
        <button type="button" id="c3d-dl-glb" class="c3d-act-btn" disabled>Download .GLB</button>
        <button type="button" id="c3d-dl-png" class="c3d-act-btn" disabled>Save Image</button>
        <button type="button" id="c3d-reset-view" class="c3d-act-btn" title="Reset 3D camera">↺</button>
        <button type="button" id="c3d-fs-btn" class="c3d-act-btn" aria-pressed="false" title="Toggle Fullscreen Diorama (Esc to exit)">⛶</button>
      </div>
    </div>
  </div>

  <div class="c3d-attrib">
    Engine by <a href="https://github.com/danimarindev/city-3d" target="_blank" rel="noopener">Dani Marín (MIT)</a> · Data © OpenStreetMap contributors, Overture Maps Foundation, OpenMapTiles, OpenFreeMap, AWS Terrain · 100% browser-local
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
  const stlMmSel = container.querySelector('#c3d-stl-mm');
  const dlStlBtn = container.querySelector('#c3d-dl-stl');
  const dlGlbBtn = container.querySelector('#c3d-dl-glb');
  const dlPngBtn = container.querySelector('#c3d-dl-png');
  const resetBtn = container.querySelector('#c3d-reset-view');
  const fsBtn = container.querySelector('#c3d-fs-btn');

  let eng = null;
  let scene = null;
  let abortCtrl = null;
  let searchAbort = null;
  let searchTimer = null;
  let modelReady = false;
  let area = { ...DIORAMA_PRESETS[0] };

  function applyLookTheme(lookId) {
    if (!eng?.LOOK?.[lookId]) return;
    const lk = eng.LOOK[lookId];
    stageEl.dataset.look = lookId;
    stageEl.style.backgroundColor = lk.sky;
    stageEl.style.setProperty('--c3d-sky', lk.sky);
    stageEl.style.setProperty('--c3d-ink', lk.ink);
    const isDark = lookId === 'night' || lookId === 'blueprint';
    stageEl.classList.toggle('c3d-dark', isDark);
  }

  function setBusy(on, msg = '') {
    statusEl.classList.toggle('hidden', !on);
    if (msg) statusTxt.textContent = msg;
  }

  function syncExportButtons() {
    dlStlBtn.disabled = !modelReady;
    dlGlbBtn.disabled = !modelReady;
    dlPngBtn.disabled = !modelReady;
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
          const h = stageEl.clientHeight || 620;
          return { top: Math.min(84, h * 0.14), bottom: Math.min(130, h * 0.22) };
        },
        (lost) => {
          if (lost) showToast('WebGL context paused — will resume automatically');
        }
      );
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
      setBusy(false);
      trackEvent('city3d_diorama_load', { size: area.size, look: area.look });
    } catch (err) {
      if (ctrl.signal.aborted || err?.name === 'AbortError') return;
      console.error('City 3D diorama load failed:', err);
      setBusy(false);
      showToast('Could not load map tiles right now — try again or switch to Slicer Mode');
    }
  }

  // Presets
  container.querySelectorAll('[data-c3d-preset]').forEach((btn) => {
    btn.addEventListener('click', () => {
      const p = DIORAMA_PRESETS[Number(btn.dataset.c3dPreset)];
      if (p) loadArea({ ...p });
    });
  });

  // Looks (instant smooth veil crossfade!)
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

  // Sizes (250 m .. 1.6 km)
  container.querySelectorAll('[data-c3d-size]').forEach((btn) => {
    btn.addEventListener('click', () => {
      const size = Number(btn.dataset.c3dSize);
      if (!size || size === area.size) return;
      loadArea({ ...area, size });
    });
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
          item.innerHTML = `<strong>${h.name}</strong><span>${h.detail || ''}</span>`;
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

  pickMapBtn.addEventListener('click', () => onPickOnMap?.(area));
  resetBtn.addEventListener('click', () => scene?.resetView?.());

  // Fullscreen toggle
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

  // Exports (.STL for 3D printing, .GLB full-color, .PNG high-res render)
  const slug = () => (area.name || 'city').toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '') || 'city';

  dlStlBtn.addEventListener('click', async () => {
    if (!scene || !modelReady) return;
    const prev = dlStlBtn.textContent;
    dlStlBtn.disabled = true;
    dlStlBtn.textContent = 'Exporting STL…';
    try {
      const mm = Number(stlMmSel.value) || 120;
      const blob = await scene.stl(mm);
      downloadBlob(blob, `sac-norad-city3d-${slug()}-${mm}mm.stl`);
      showToast(`Downloaded ${mm} mm .STL (${formatBytes(blob.size)})`);
      trackEvent('city3d_export_stl', { mm });
    } catch (err) {
      console.error('City 3D STL export failed:', err);
      showToast('Could not export STL — try Slicer Mode for watertight STL');
    } finally {
      dlStlBtn.disabled = !modelReady;
      dlStlBtn.textContent = prev;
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
      if (coordsOverride) {
        const snapSize = DIORAMA_SIZES.reduce(
          (best, s) => (Math.abs(s.value - (coordsOverride.size || 400)) < Math.abs(best - (coordsOverride.size || 400)) ? s.value : best),
          400
        );
        hasStarted = true;
        loadArea({
          name: coordsOverride.name || area.name,
          lat: coordsOverride.lat,
          lon: coordsOverride.lon,
          size: snapSize,
        }, { notifySync: false });
        return;
      }
      if (!hasStarted) {
        hasStarted = true;
        loadArea(area, { notifySync: false });
      }
    },
    getArea: () => ({ ...area }),
  };
}
