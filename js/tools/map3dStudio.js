// 3D Map Print Studio (#map-3d) — Interactive Map Picker + WebGL 3D Orbit Viewer + Watertight STL Exporter
// Zero external JS libraries (pure Canvas Slippy Map + WebGL 1.0 Phong Renderer + local Binary STL builder)

import { downloadBlob, ensureJsZip, formatBytes, showToast, trackEvent } from '../utils.js';
import { loadCity3dEngine, mountCity3dDiorama } from './city3dStudio.js?v=163';
import {
  MAP_PRESETS,
  boundsFromCenter,
  buildDemoMapData,
  buildMap3dMesh,
  clamp,
  exportBinaryGlb,
  exportBinaryStl,
  exportHeightmapPng,
  exportMultiColorZip,
  exportWavefrontObj,
  fetchOsmFeatures,
  fetchTerrainGrid,
  heightmapFromImageFile,
  latLonToTileFloat,
  tileFloatToLatLon,
} from './map3dEngine.js?v=163';

const STUDIO_LOOKS = [
  {
    id: 'sunset',
    label: 'Sunset',
    dot: '#d98c64',
    bgCss: 'radial-gradient(circle at 38% 32%, #fcead8 0%, #f3d6bc 62%, #e8c4a6 100%)',
    clear: [0.95, 0.85, 0.75],
    keyDir: [0.80, 0.36, 0.64],
    keyCol: [1.18, 0.98, 0.80],
    ambCol: [0.54, 0.45, 0.56],
    rimCol: [0.34, 0.28, 0.38],
    mode: 0,
    textCol: '#2e1d36',
    subCol: 'rgba(46, 29, 54, 0.68)',
    shadowCol: [0.24, 0.14, 0.24],
  },
  {
    id: 'day',
    label: 'Day',
    dot: '#60a5fa',
    bgCss: 'radial-gradient(circle at 42% 30%, #ffffff 0%, #eef2f7 68%, #e2e8f0 100%)',
    clear: [0.93, 0.95, 0.97],
    keyDir: [0.58, 0.65, 0.85],
    keyCol: [1.02, 1.01, 0.98],
    ambCol: [0.44, 0.50, 0.58],
    rimCol: [0.22, 0.25, 0.30],
    mode: 0,
    textCol: '#1d1d1f',
    subCol: 'rgba(29, 29, 31, 0.62)',
    shadowCol: [0.15, 0.19, 0.28],
  },
  {
    id: 'snow',
    label: 'Snow',
    dot: '#cbd5e1',
    bgCss: 'radial-gradient(circle at 40% 30%, #f8fafc 0%, #e7eef6 65%, #d6e2ee 100%)',
    clear: [0.91, 0.94, 0.97],
    keyDir: [0.62, 0.52, 0.82],
    keyCol: [1.04, 1.06, 1.10],
    ambCol: [0.50, 0.58, 0.70],
    rimCol: [0.28, 0.34, 0.44],
    mode: 1,
    textCol: '#1e293b',
    subCol: 'rgba(30, 41, 59, 0.62)',
    shadowCol: [0.22, 0.30, 0.44],
  },
  {
    id: 'night',
    label: 'Night',
    dot: '#1e293b',
    bgCss: 'radial-gradient(circle at 45% 32%, #1a243d 0%, #0e1424 68%, #070b14 100%)',
    clear: [0.06, 0.08, 0.14],
    keyDir: [0.52, 0.62, 0.75],
    keyCol: [0.62, 0.74, 1.02],
    ambCol: [0.20, 0.24, 0.38],
    rimCol: [0.78, 0.52, 0.22],
    mode: 2,
    textCol: '#f5f5f7',
    subCol: 'rgba(245, 245, 247, 0.68)',
    shadowCol: [0.02, 0.03, 0.07],
  },
  {
    id: 'blueprint',
    label: 'Blueprint',
    dot: '#1d4ed8',
    bgCss: 'radial-gradient(circle at 42% 32%, #174ea6 0%, #0d3677 68%, #082352 100%)',
    clear: [0.05, 0.21, 0.47],
    keyDir: [0.65, 0.55, 0.80],
    keyCol: [0.96, 1.02, 1.12],
    ambCol: [0.24, 0.46, 0.78],
    rimCol: [0.35, 0.68, 0.98],
    mode: 3,
    textCol: '#eff6ff',
    subCol: 'rgba(239, 246, 255, 0.72)',
    shadowCol: [0.02, 0.09, 0.24],
  },
];

const MATERIALS = [
  { id: 'topo', label: 'Full Color Diorama', swatch: 'linear-gradient(135deg,#d97757,#6da34d,#38bdf8)', rgb: null },
  { id: 'pla-white', label: 'Matte White PLA', swatch: '#eef0f4', rgb: [0.92, 0.93, 0.95] },
  { id: 'terracotta', label: 'Terracotta PLA', swatch: '#d97757', rgb: [0.85, 0.47, 0.35] },
  { id: 'slate', label: 'Space Gray PLA', swatch: '#64748b', rgb: [0.44, 0.49, 0.56] },
  { id: 'mint', label: 'Mint Resin', swatch: '#34d399', rgb: [0.34, 0.78, 0.64] },
];

function isDarkTheme() {
  return document.documentElement.getAttribute('data-theme') === 'dark';
}

const MICO = {
  cube: `<svg class="m3d-ico" viewBox="0 0 16 16" fill="none" stroke="currentColor" stroke-width="1.65" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M8 1.8 13.8 5v6L8 14.2 2.2 11V5L8 1.8Z"/><path d="M2.2 5 8 8.2 13.8 5M8 8.2v6"/></svg>`,
  map: `<svg class="m3d-ico" viewBox="0 0 16 16" fill="none" stroke="currentColor" stroke-width="1.6" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M1.5 3.8 5.8 2l4.4 1.8L14.5 2v10.2L10.2 14l-4.4-1.8L1.5 14V3.8Z"/><path d="M5.8 2v10.2M10.2 3.8V14"/></svg>`,
  reset: `<svg class="m3d-ico" viewBox="0 0 16 16" fill="none" stroke="currentColor" stroke-width="1.7" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M2.8 7.6A5.2 5.2 0 1 1 4.4 12"/><path d="M2.5 4.2v3.5h3.5"/></svg>`,
  expand: `<svg class="m3d-ico" viewBox="0 0 16 16" fill="none" stroke="currentColor" stroke-width="1.7" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M9.8 2.5h3.7v3.7M6.2 13.5H2.5V9.8M13.5 2.5 9.2 6.8M2.5 13.5l4.3-4.3"/></svg>`,
  close: `<svg class="m3d-ico" viewBox="0 0 16 16" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" aria-hidden="true"><path d="M3.8 3.8 12.2 12.2M12.2 3.8 3.8 12.2"/></svg>`,
  square: `<svg class="m3d-ico" viewBox="0 0 16 16" fill="none" stroke="currentColor" stroke-width="1.7" aria-hidden="true"><rect x="2.8" y="2.8" width="10.4" height="10.4" rx="2.2"/></svg>`,
  circle: `<svg class="m3d-ico" viewBox="0 0 16 16" fill="none" stroke="currentColor" stroke-width="1.7" aria-hidden="true"><circle cx="8" cy="8" r="5.3"/></svg>`,
  hex: `<svg class="m3d-ico" viewBox="0 0 16 16" fill="none" stroke="currentColor" stroke-width="1.7" stroke-linejoin="round" aria-hidden="true"><path d="M8 2.2 13 5.1v5.8L8 13.8 3 10.9V5.1L8 2.2Z"/></svg>`,
  spark: `<svg class="m3d-ico" viewBox="0 0 16 16" fill="none" stroke="currentColor" stroke-width="1.6" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M8 1.8 9.5 6l4.7 1.5-4.7 1.5L8 13.7 6.5 9 1.8 7.5 6.5 6 8 1.8Z"/></svg>`,
  chev: `<svg class="m3d-chev" viewBox="0 0 16 16" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M6 3.8 10.2 8 6 12.2"/></svg>`,
  pin: `<svg class="m3d-ico" viewBox="0 0 16 16" fill="none" stroke="currentColor" stroke-width="1.65" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M8 14s4.5-3.9 4.5-7.5a4.5 4.5 0 1 0-9 0C3.5 10.1 8 14 8 14Z"/><circle cx="8" cy="6.5" r="1.5"/></svg>`,
  heart: `<svg class="m3d-ico" viewBox="0 0 16 16" fill="none" stroke="currentColor" stroke-width="1.65" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M8 13.4s-5.2-3.2-5.2-6.8A3 3 0 0 1 8 4.4a3 3 0 0 1 5.2 2.2c0 3.6-5.2 6.8-5.2 6.8Z"/></svg>`,
  star: `<svg class="m3d-ico" viewBox="0 0 16 16" fill="none" stroke="currentColor" stroke-width="1.6" stroke-linejoin="round" aria-hidden="true"><path d="m8 2.2 1.8 3.6 4 .6-2.9 2.8.7 4L8 11.3 4.4 13.2l.7-4-2.9-2.8 4-.6L8 2.2Z"/></svg>`,
  target: `<svg class="m3d-ico" viewBox="0 0 16 16" fill="none" stroke="currentColor" stroke-width="1.65" stroke-linecap="round" aria-hidden="true"><circle cx="8" cy="8" r="4.6"/><circle cx="8" cy="8" r="1.3" fill="currentColor" stroke="none"/><path d="M8 1.6v1.6M8 12.8v1.6M1.6 8h1.6M12.8 8h1.6"/></svg>`,
  keychain: `<svg class="m3d-ico" viewBox="0 0 16 16" fill="none" stroke="currentColor" stroke-width="1.65" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><circle cx="5.6" cy="8" r="3.2"/><path d="M8.8 8h5.2M12 8v2.2M14 8v1.5"/></svg>`,
  wall: `<svg class="m3d-ico" viewBox="0 0 16 16" fill="none" stroke="currentColor" stroke-width="1.65" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><rect x="2.5" y="4.5" width="11" height="9" rx="1.6"/><path d="M5.6 4.5 8 2.2l2.4 2.3"/></svg>`,
  magnet: `<svg class="m3d-ico" viewBox="0 0 16 16" fill="none" stroke="currentColor" stroke-width="1.65" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M4 3v4.8a4 4 0 0 0 8 0V3M4 5.5h2.2M9.8 5.5H12"/></svg>`,
  dl: `<svg class="m3d-ico" viewBox="0 0 16 16" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M8 2.5v7.8M5 7.6 8 10.6l3-3M2.8 13.2h10.4"/></svg>`,
  layers: `<svg class="m3d-ico" viewBox="0 0 16 16" fill="none" stroke="currentColor" stroke-width="1.65" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M8 2.2 14 5.5 8 8.8 2 5.5 8 2.2Z"/><path d="M2 8.8 8 12.1 14 8.8"/><path d="M2 11.6 8 14.8 14 11.6"/></svg>`,
  spin: `<svg class="m3d-ico" viewBox="0 0 16 16" fill="none" stroke="currentColor" stroke-width="1.65" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M13.5 8a5.5 5.5 0 1 1-1.6-3.9"/><path d="M13.8 2.6v2.8H11"/><path d="m6.8 6.2 3 1.8-3 1.8V6.2Z" fill="currentColor" stroke="none"/></svg>`,
  camera: `<svg class="m3d-ico" viewBox="0 0 16 16" fill="none" stroke="currentColor" stroke-width="1.6" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><rect x="2.2" y="4.2" width="11.6" height="8.6" rx="1.8"/><circle cx="8" cy="8.5" r="2.2"/><path d="M5.6 4.2 6.5 2.8h3l.9 1.4"/></svg>`,
};

function buildStudioHtml() {
  const presetHtml = MAP_PRESETS.map((p) => (
    `<button type="button" class="m3d-preset-chip" data-m3d-preset="${p.id}" title="${p.hint}">${p.name}</button>`
  )).join('');

  const matHtml = MATERIALS.map((m, idx) => (
    `<button type="button" class="m3d-mat-swatch${idx === 0 ? ' active' : ''}" data-m3d-mat="${m.id}" title="${m.label}" style="background:${m.swatch};"></button>`
  )).join('');

  const lookHtml = STUDIO_LOOKS.map((l, idx) => (
    `<button type="button" class="m3d-look-btn${idx === 0 ? ' active' : ''}" data-m3d-look="${l.id}" title="${l.label} studio lighting"><span class="m3d-look-dot" style="background:${l.dot};"></span>${l.label}</button>`
  )).join('');

  return `
<div class="m3d-mode-bar" role="tablist" aria-label="3D Map Studio Mode">
  <button type="button" id="m3d-mode-diorama" class="m3d-mode-btn active" role="tab" aria-selected="true">${MICO.cube}<span>City 3D Diorama</span></button>
  <button type="button" id="m3d-mode-slicer" class="m3d-mode-btn" role="tab" aria-selected="false">${MICO.map}<span>Map &amp; Heightmap Slicer</span></button>
</div>
<div id="m3d-diorama-pane" class="m3d-diorama-pane"></div>
<div id="m3d-slicer-pane" class="m3d-shell hidden">
  <!-- Left Column: Interactive Map Selection + Search + Presets -->
  <div class="panel-elevated m3d-map-col">
    <div class="m3d-search-row">
      <div class="m3d-search-box">
        <input id="m3d-search-input" class="input" type="text" placeholder="Search city, peak, or landmark (e.g. Munich, Matterhorn, Tokyo)…" autocomplete="off" />
        <button type="button" id="m3d-search-btn" class="btn btn-secondary btn-sm">Search</button>
        <button type="button" id="m3d-locate-btn" class="btn btn-ghost btn-sm" title="Center map near my current location">◎</button>
      </div>
      <label class="btn btn-ghost btn-sm m3d-offline-btn" title="Offline Mode: drop or select any grayscale heightmap image to generate a 3D STL without internet">
        <span>⬆ Heightmap</span>
        <input id="m3d-heightmap-file" type="file" accept="image/*" class="hidden" />
      </label>
    </div>

    <div class="m3d-presets-row" aria-label="Quick map locations">
      ${presetHtml}
    </div>

    <div id="m3d-map-stage" class="m3d-map-stage">
      <canvas id="m3d-map-canvas" class="m3d-map-canvas"></canvas>
      <div class="m3d-map-layers" role="group" aria-label="Map style">
        <button type="button" class="m3d-layer-btn active" data-m3d-layer="street">Street</button>
        <button type="button" class="m3d-layer-btn" data-m3d-layer="topo">Topo</button>
        <button type="button" class="m3d-layer-btn" data-m3d-layer="sat">Satellite</button>
      </div>
      <div class="m3d-map-zoom">
        <button type="button" id="m3d-zoom-in" class="m3d-map-zbtn" title="Zoom in">+</button>
        <button type="button" id="m3d-zoom-out" class="m3d-map-zbtn" title="Zoom out">−</button>
      </div>
      <div id="m3d-coords-pill" class="m3d-coords-pill tabular">48.1372° N, 11.5756° E</div>
      <div id="m3d-scale-pill" class="m3d-scale-pill">900 m × 900 m · Terrain + Buildings + Roads + Water</div>
      <div class="m3d-attrib">© OpenStreetMap · Esri · Mapterhorn · EUBUCCO · AWS Terrain</div>
    </div>

    <div class="m3d-span-bar">
      <div class="m3d-slider-head">
        <label for="m3d-span-slider">Selected Map Area</label>
        <div class="m3d-span-chips" aria-label="Quick map area sizes">
          <button type="button" class="m3d-span-chip" data-m3d-span="400">400 m</button>
          <button type="button" class="m3d-span-chip" data-m3d-span="1000">1 km</button>
          <button type="button" class="m3d-span-chip" data-m3d-span="4000">4 km</button>
          <button type="button" class="m3d-span-chip" data-m3d-span="10000">10 km</button>
        </div>
        <strong id="m3d-span-val" class="tabular">600 m × 600 m</strong>
      </div>
      <input id="m3d-span-slider" class="range" type="range" min="200" max="16000" step="50" value="600" />
      <div class="m3d-span-foot">
        <span id="m3d-layer-hint" class="m3d-hint">Full Three.js City 3D buildings, streets, parks, water &amp; terrain relief across the entire 200 m – 16 km range.</span>
        <div style="display:flex;gap:6px;flex-wrap:wrap;">
          <button type="button" id="m3d-open-diorama-btn" class="btn btn-secondary btn-sm" title="Render this exact map spot in the Three.js City 3D Diorama engine">✦ Open in City 3D</button>
          <button type="button" id="m3d-generate-btn" class="btn btn-primary btn-sm">Generate 3D Model</button>
        </div>
      </div>
    </div>
  </div>

  <!-- Right Column: Hardware-Accelerated 3D Orbit Preview & Print Controls -->
  <div id="m3d-preview-col" class="panel-elevated m3d-preview-col">
    <div id="m3d-gl-stage" class="m3d-gl-stage">
      <canvas id="m3d-gl-canvas" class="m3d-gl-canvas"></canvas>
      <canvas id="m3d-c3d-canvas" class="m3d-gl-canvas m3d-c3d-canvas hidden"></canvas>
      <canvas id="m3d-c3d-veil" class="m3d-c3d-veil hidden" aria-hidden="true"></canvas>
      <div id="m3d-empty" class="m3d-empty">
        <div class="m3d-empty-icon" aria-hidden="true">
          <svg width="36" height="36" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.6" stroke-linecap="round" stroke-linejoin="round">
            <path d="M12 2.5L3.5 7.2v9.6L12 21.5l8.5-4.7V7.2L12 2.5z"/>
            <path d="M3.5 7.2L12 12l8.5-4.8"/>
            <path d="M12 12v9.5"/>
          </svg>
        </div>
        <h3 class="m3d-empty-title">Ready to Sculpt Your 3D Map</h3>
        <p class="m3d-empty-sub">Frame any city block or mountain on the map, then click <strong>Generate 3D Model</strong> to preview and download a print-ready <code>.STL</code>.</p>
        <div class="m3d-empty-actions">
          <button type="button" id="m3d-empty-gen" class="btn btn-primary btn-sm">Generate 3D Model</button>
          <button type="button" id="m3d-demo-btn" class="btn btn-ghost btn-sm">Try Sample</button>
        </div>
      </div>
      <div id="m3d-loader" class="m3d-loader hidden" role="status" aria-live="polite">
        <div class="m3d-sn-badge">
          <div class="m3d-sn-ring" aria-hidden="true"></div>
          <svg class="m3d-sn-svg" viewBox="0 0 112 64" fill="none" aria-hidden="true">
            <path class="m3d-sn-stroke m3d-sn-s" d="M44 16.5C44 12.2 39.2 9.5 32.5 9.5C25.2 9.5 20 13.2 20 18.6C20 24.4 25.4 26.8 33.4 29C41.8 31.3 46.5 34.4 46.5 41.2C46.5 48.2 40.3 53.5 31.5 53.5C23.4 53.5 18.2 49.4 17.5 43.8" stroke="currentColor" stroke-width="5.2" stroke-linecap="round" stroke-linejoin="round"/>
            <path class="m3d-sn-stroke m3d-sn-n" d="M62 53.5V10.5L93 53.5V10.5" stroke="currentColor" stroke-width="5.2" stroke-linecap="round" stroke-linejoin="round"/>
          </svg>
        </div>
        <div class="m3d-loader-title">Building 3D Model</div>
        <div id="m3d-loader-msg" class="m3d-loader-msg">Fetching elevation &amp; map geometry…</div>
      </div>
      <div id="m3d-gl-top" class="m3d-gl-top hidden">
        <span id="m3d-status-badge" class="badge badge-neutral">Select area &amp; click Generate</span>
        <div class="m3d-gl-tools">
          <div class="m3d-mat-row" title="Preview filament material">${matHtml}</div>
          <button type="button" id="m3d-reset-cam" class="m3d-mini-btn" title="Reset 3D camera" aria-label="Reset 3D camera">${MICO.reset}</button>
          <button type="button" id="m3d-fs-btn" class="m3d-mini-btn" aria-pressed="false" title="Fullscreen Fine-Tune Mode (Esc to exit)" aria-label="Fullscreen Fine-Tune Mode">${MICO.expand}</button>
        </div>
      </div>
      <div id="m3d-pin-banner" class="c3d-pin-banner hidden" role="status">
        ${MICO.target}<span>Click anywhere on the 3D model to place your pin</span><button type="button" id="m3d-pin-cancel">Done</button>
      </div>
      <div id="m3d-diorama-caption" class="m3d-diorama-caption hidden">
        <strong id="m3d-caption-title">Munich Old Town</strong>
        <span id="m3d-caption-coords" class="tabular">48.1372° N, 11.5756° E</span>
      </div>
      <div id="m3d-look-bar" class="m3d-look-bar hidden" role="group" aria-label="Studio lighting look">${lookHtml}</div>
      <div id="m3d-gl-hint" class="m3d-gl-hint hidden">Drag to orbit · Scroll to zoom</div>
    </div>

    <div class="m3d-preview-inspector">
      <div class="m3d-fs-head">
        <div>
          <strong>Fine-Tune 3D Model</strong>
          <span>Size, relief, layers, plaque, pin &amp; export · Esc to exit</span>
        </div>
        <button type="button" id="m3d-fs-exit" class="icon-btn" title="Exit Fullscreen (Esc)" aria-label="Exit Fullscreen">${MICO.close}</button>
      </div>

    <div class="m3d-inspector-scroll">
    <div id="m3d-stats-strip" class="m3d-stats-grid tabular">
      <div class="m3d-stat-card"><span class="m3d-stat-lbl">Dimensions</span><strong id="m3d-stat-size">—</strong></div>
      <div class="m3d-stat-card"><span class="m3d-stat-lbl">Mesh / STL</span><strong id="m3d-stat-tris">—</strong></div>
      <div class="m3d-stat-card"><span class="m3d-stat-lbl">Est. PLA / Time</span><strong id="m3d-stat-pla">—</strong></div>
      <div class="m3d-stat-card"><span class="m3d-stat-lbl">Features</span><strong id="m3d-stat-feat">—</strong></div>
    </div>

    <div class="m3d-controls-card">
      <div class="m3d-shape-bar">
        <div class="m3d-seg" role="group" aria-label="Tile shape">
          <button type="button" class="m3d-seg-btn active" data-m3d-shape="square">${MICO.square}<span>Square</span></button>
          <button type="button" class="m3d-seg-btn" data-m3d-shape="circle">${MICO.circle}<span>Circle</span></button>
          <button type="button" class="m3d-seg-btn" data-m3d-shape="hexagon">${MICO.hex}<span>Hexagon</span></button>
        </div>
        <div class="m3d-size-chips" aria-label="Quick print bed sizes">
          <button type="button" class="m3d-size-chip" data-m3d-mm="95" title="Coaster size (95 mm)">95</button>
          <button type="button" class="m3d-size-chip active" data-m3d-mm="120" title="Desk tile (120 mm)">120</button>
          <button type="button" class="m3d-size-chip" data-m3d-mm="160" title="Bambu A1 Mini (160 mm)">160</button>
          <button type="button" class="m3d-size-chip" data-m3d-mm="200" title="Standard bed (200 mm)">200 mm</button>
        </div>
      </div>

      <div class="m3d-divider"></div>

      <div class="m3d-controls-grid">
        <div class="m3d-ctrl">
          <div class="m3d-slider-head">
            <label for="m3d-print-size">Print Width</label>
            <strong id="m3d-print-size-val" class="tabular">120 mm</strong>
          </div>
          <input id="m3d-print-size" class="range" type="range" min="60" max="200" step="10" value="120" />
        </div>

        <div class="m3d-ctrl">
          <div class="m3d-slider-head">
            <label for="m3d-base-thick">Base Thickness</label>
            <strong id="m3d-base-thick-val" class="tabular">3.5 mm</strong>
          </div>
          <input id="m3d-base-thick" class="range" type="range" min="2" max="10" step="0.5" value="3.5" />
        </div>

        <div class="m3d-ctrl">
          <div class="m3d-slider-head">
            <label for="m3d-terrain-exag">Terrain Scale</label>
            <strong id="m3d-terrain-exag-val" class="tabular">1.6×</strong>
          </div>
          <input id="m3d-terrain-exag" class="range" type="range" min="0.5" max="5" step="0.1" value="1.6" />
        </div>

        <div class="m3d-ctrl">
          <div class="m3d-slider-head">
            <label for="m3d-bldg-scale">Building Height</label>
            <strong id="m3d-bldg-scale-val" class="tabular">1.3×</strong>
          </div>
          <input id="m3d-bldg-scale" class="range" type="range" min="0.5" max="3" step="0.1" value="1.3" />
        </div>
      </div>

      <div class="m3d-divider"></div>

      <div class="m3d-options-bar">
        <div class="m3d-chip-toggles">
          <label class="m3d-pill-toggle"><input id="m3d-opt-buildings" type="checkbox" checked /><span>3D Buildings</span></label>
          <label class="m3d-pill-toggle" title="Fill unmapped towns &amp; villages using Google + Microsoft AI satellite building footprints &amp; Overture rural roads"><input id="m3d-opt-ai" type="checkbox" checked /><span>AI Buildings</span></label>
          <label class="m3d-pill-toggle"><input id="m3d-opt-trees" type="checkbox" checked /><span>Trees</span></label>
          <label class="m3d-pill-toggle"><input id="m3d-opt-water" type="checkbox" checked /><span>Carve Water</span></label>
          <label id="m3d-opt-props-wrap" class="m3d-pill-toggle hidden"><input id="m3d-opt-props" type="checkbox" checked /><span>Bridges &amp; Cars</span></label>
          <label class="m3d-pill-toggle"><input id="m3d-opt-frame" type="checkbox" /><span>Museum Border</span></label>
        </div>
        <div id="m3d-legacy-selects" class="m3d-inline-selects">
          <div class="m3d-select-wrap">
            <label for="m3d-road-mode">Roads</label>
            <select id="m3d-road-mode" class="select m3d-compact-sel">
              <option value="raised" selected>Raised</option>
              <option value="engraved">Engraved</option>
              <option value="off">Off</option>
            </select>
          </div>
          <div class="m3d-select-wrap">
            <label for="m3d-grid-res">Detail</label>
            <select id="m3d-grid-res" class="select m3d-compact-sel">
              <option value="110">Standard</option>
              <option value="150" selected>High</option>
              <option value="200">Ultra</option>
            </select>
          </div>
        </div>
      </div>

      <details id="m3d-maker-drawer" class="m3d-maker-drawer hidden">
        <summary class="m3d-maker-summary">
          <span class="m3d-maker-title">${MICO.spark}<span>Personalize</span></span>
          <span class="m3d-maker-right">
            <span id="m3d-maker-badge" class="m3d-maker-badge">Plaque · Pin · Hardware</span>
            ${MICO.chev}
          </span>
        </summary>
        <div class="m3d-maker-body">
          <div class="m3d-maker-block">
            <label class="m3d-pill-toggle"><input id="m3d-opt-plaque" type="checkbox" /><span>3D Embossed Plaque</span></label>
            <div id="m3d-plaque-inputs" class="m3d-maker-inputs hidden">
              <input id="m3d-plaque-title" class="input m3d-mini-input" type="text" maxlength="34" placeholder="Custom title (defaults to city)" />
              <input id="m3d-plaque-sub" class="input m3d-mini-input" type="text" maxlength="34" placeholder="Subtitle / coords (Square)" />
            </div>
          </div>

          <div class="m3d-maker-block">
            <div class="m3d-maker-block-head">
              <span class="m3d-maker-lbl">3D Location Pin</span>
              <div id="m3d-pin-actions" class="m3d-pin-actions hidden">
                <button type="button" id="m3d-pin-place" class="btn btn-secondary btn-sm m3d-xs-btn" title="Click anywhere on the 3D model to move your pin">${MICO.target}<span>Place on 3D</span></button>
                <button type="button" id="m3d-pin-center" class="btn btn-ghost btn-sm m3d-xs-btn" title="Reset pin to center">Center</button>
              </div>
            </div>
            <div class="m3d-seg m3d-seg-4" role="group" aria-label="3D pin marker style">
              <button type="button" class="m3d-seg-btn active" data-m3d-pin="none">Off</button>
              <button type="button" class="m3d-seg-btn" data-m3d-pin="pin">${MICO.pin}<span>Pin</span></button>
              <button type="button" class="m3d-seg-btn" data-m3d-pin="heart">${MICO.heart}<span>Heart</span></button>
              <button type="button" class="m3d-seg-btn" data-m3d-pin="star">${MICO.star}<span>Star</span></button>
            </div>
          </div>

          <div class="m3d-maker-block">
            <span class="m3d-maker-lbl">Print Hardware</span>
            <div class="m3d-seg m3d-seg-4" role="group" aria-label="Functional print hardware">
              <button type="button" class="m3d-seg-btn active" data-m3d-hw="none">None</button>
              <button type="button" class="m3d-seg-btn" data-m3d-hw="keychain">${MICO.keychain}<span>Keychain</span></button>
              <button type="button" class="m3d-seg-btn" data-m3d-hw="wall">${MICO.wall}<span>Wall Tab</span></button>
              <button type="button" class="m3d-seg-btn" data-m3d-hw="magnets">${MICO.magnet}<span>Magnets</span></button>
            </div>
            <span id="m3d-hw-hint" class="m3d-hw-hint"></span>
          </div>
        </div>
      </details>
    </div>
    </div>

    <div class="m3d-export-dock">
      <div class="m3d-export-bar">
        <div class="m3d-export-primary">
          <button type="button" id="m3d-dl-stl" class="btn btn-primary" disabled>${MICO.dl}<span>Download .STL</span></button>
          <button type="button" id="m3d-dl-ams" class="btn btn-secondary btn-sm" disabled title="Aligned per-layer STLs (Base, Buildings, Water, Roads/Trees, Plaque Text &amp; Pin) for Bambu AMS / Prusa MMU">${MICO.layers}<span>Multi-Color .ZIP</span></button>
          <button type="button" id="m3d-dl-glb" class="btn btn-secondary btn-sm" disabled title="Full-color glTF 2.0 Binary .GLB">.GLB</button>
        </div>
        <div class="m3d-export-secondary">
          <button type="button" id="m3d-dl-spin" class="btn btn-ghost btn-sm hidden" disabled title="Record a smooth 6-second 360° turntable video ready for X &amp; Instagram">${MICO.spin}<span>360° Video</span></button>
          <button type="button" id="m3d-dl-render" class="btn btn-ghost btn-sm" disabled title="Save high-resolution studio render card">${MICO.camera}<span>Render .PNG</span></button>
          <button type="button" id="m3d-dl-obj" class="btn btn-ghost btn-sm" disabled>.OBJ</button>
          <button type="button" id="m3d-dl-png" class="btn btn-ghost btn-sm" disabled>Heightmap</button>
        </div>
      </div>

      <div class="m3d-foot-row">
        <span id="m3d-print-tip" class="m3d-print-tip">✓ 0.4 mm nozzle ready · Prints flat, zero supports</span>
        <p class="m3d-footnote">Watertight manifold solid · Z-up mm · 100% browser-local</p>
      </div>
    </div>
    </div>
  </div>
</div>`;
}

// =========================================================================
// Pure WebGL 1.0 Shaded 3D Orbit Viewer (with Canvas2D fallback for software/CI)
// =========================================================================
function createOrbitViewer(canvas, stageEl) {
  let gl = null;
  try {
    gl = canvas.getContext('webgl', { antialias: true, alpha: true, preserveDrawingBuffer: true })
      || canvas.getContext('experimental-webgl', { antialias: true, alpha: true, preserveDrawingBuffer: true });
  } catch {
    gl = null;
  }

  let yaw = -0.68;
  let pitch = 0.68;
  let distScale = 1.62;
  let materialId = 'topo';
  let lookId = 'sunset';
  let currentMesh = null;

  // WebGL resources
  let prog = null;
  let shadowProg = null;
  let posBuf = null;
  let normBuf = null;
  let colBuf = null;
  let shadowBuf = null;
  let vertCount = 0;
  let locs = {};
  let sLocs = {};

  if (gl) {
    const vsSrc = `
      attribute vec3 aPos;
      attribute vec3 aNorm;
      attribute vec3 aCol;
      uniform mat4 uMvp;
      uniform mat3 uNormMat;
      varying vec3 vNorm;
      varying vec3 vCol;
      varying vec3 vWorldPos;
      void main() {
        vNorm = normalize(uNormMat * aNorm);
        vCol = aCol;
        vWorldPos = aPos;
        gl_Position = uMvp * vec4(aPos, 1.0);
      }
    `;
    const fsSrc = `
      precision mediump float;
      varying vec3 vNorm;
      varying vec3 vCol;
      varying vec3 vWorldPos;
      uniform vec3 uFlatColor;
      uniform float uUseVertexColor;
      uniform vec3 uKeyDir;
      uniform vec3 uKeyCol;
      uniform vec3 uAmbCol;
      uniform vec3 uRimCol;
      uniform float uLookMode;
      uniform float uMaxH;
      void main() {
        vec3 n = normalize(vNorm);
        vec3 base = mix(uFlatColor, vCol, uUseVertexColor);
        float hFrac = clamp(vWorldPos.z / max(uMaxH, 1.0), 0.0, 1.0);

        if (uLookMode > 0.5 && uLookMode < 1.5) {
          float snowAmt = smoothstep(0.45, 0.88, n.z) * 0.72;
          base = mix(base, vec3(0.95, 0.97, 1.0), snowAmt);
        } else if (uLookMode > 2.5) {
          float lum = dot(base, vec3(0.299, 0.587, 0.114));
          base = mix(vec3(0.14, 0.42, 0.82), vec3(0.86, 0.95, 1.0), clamp(lum * 0.65 + hFrac * 0.42, 0.0, 1.0));
        }

        vec3 kDir = normalize(uKeyDir);
        vec3 rDir = normalize(vec3(-kDir.x, -kDir.y, 0.55));
        float diff = max(dot(n, kDir), 0.0);
        float rim = max(dot(n, rDir), 0.0) * 0.30;
        float ao = 0.78 + 0.22 * smoothstep(0.0, 0.35, hFrac);
        float hemi = 0.55 + 0.45 * clamp(n.z * 0.5 + 0.5, 0.0, 1.0);

        vec3 lit = base * (uAmbCol * hemi * ao + uKeyCol * diff * 0.84 + uRimCol * rim);
        if (uLookMode > 1.5 && uLookMode < 2.5) {
          float isWall = (1.0 - abs(n.z)) * smoothstep(0.14, 0.65, hFrac);
          lit += vec3(0.28, 0.17, 0.06) * isWall;
        }
        gl_FragColor = vec4(clamp(lit, 0.0, 1.0), 1.0);
      }
    `;
    const sVsSrc = `
      attribute vec3 aPos;
      attribute vec2 aUv;
      uniform mat4 uMvp;
      varying vec2 vUv;
      void main() {
        vUv = aUv;
        gl_Position = uMvp * vec4(aPos, 1.0);
      }
    `;
    const sFsSrc = `
      precision mediump float;
      varying vec2 vUv;
      uniform vec3 uShadowCol;
      void main() {
        vec2 p = abs(vUv * 2.0 - 1.0);
        float edge = max(p.x, p.y);
        float rad = length(p);
        float d = mix(edge, rad, 0.35);
        float alpha = (1.0 - smoothstep(0.54, 1.0, d)) * 0.30;
        gl_FragColor = vec4(uShadowCol, alpha);
      }
    `;
    const compile = (type, src) => {
      const sh = gl.createShader(type);
      gl.shaderSource(sh, src);
      gl.compileShader(sh);
      return gl.getShaderParameter(sh, gl.COMPILE_STATUS) ? sh : null;
    };
    const vs = compile(gl.VERTEX_SHADER, vsSrc);
    const fs = compile(gl.FRAGMENT_SHADER, fsSrc);
    const svs = compile(gl.VERTEX_SHADER, sVsSrc);
    const sfs = compile(gl.FRAGMENT_SHADER, sFsSrc);
    if (vs && fs) {
      prog = gl.createProgram();
      gl.attachShader(prog, vs);
      gl.attachShader(prog, fs);
      gl.linkProgram(prog);
      if (gl.getProgramParameter(prog, gl.LINK_STATUS)) {
        posBuf = gl.createBuffer();
        normBuf = gl.createBuffer();
        colBuf = gl.createBuffer();
        locs = {
          aPos: gl.getAttribLocation(prog, 'aPos'),
          aNorm: gl.getAttribLocation(prog, 'aNorm'),
          aCol: gl.getAttribLocation(prog, 'aCol'),
          uMvp: gl.getUniformLocation(prog, 'uMvp'),
          uNormMat: gl.getUniformLocation(prog, 'uNormMat'),
          uFlatColor: gl.getUniformLocation(prog, 'uFlatColor'),
          uUseVertexColor: gl.getUniformLocation(prog, 'uUseVertexColor'),
          uKeyDir: gl.getUniformLocation(prog, 'uKeyDir'),
          uKeyCol: gl.getUniformLocation(prog, 'uKeyCol'),
          uAmbCol: gl.getUniformLocation(prog, 'uAmbCol'),
          uRimCol: gl.getUniformLocation(prog, 'uRimCol'),
          uLookMode: gl.getUniformLocation(prog, 'uLookMode'),
          uMaxH: gl.getUniformLocation(prog, 'uMaxH'),
        };
      } else {
        gl = null;
      }
    } else {
      gl = null;
    }
    if (gl && svs && sfs) {
      shadowProg = gl.createProgram();
      gl.attachShader(shadowProg, svs);
      gl.attachShader(shadowProg, sfs);
      gl.linkProgram(shadowProg);
      if (gl.getProgramParameter(shadowProg, gl.LINK_STATUS)) {
        shadowBuf = gl.createBuffer();
        sLocs = {
          aPos: gl.getAttribLocation(shadowProg, 'aPos'),
          aUv: gl.getAttribLocation(shadowProg, 'aUv'),
          uMvp: gl.getUniformLocation(shadowProg, 'uMvp'),
          uShadowCol: gl.getUniformLocation(shadowProg, 'uShadowCol'),
        };
      } else {
        shadowProg = null;
      }
    }
  }

  // Minimal 4x4 matrix math (column-major for WebGL)
  function mul4(a, b) {
    const out = new Float32Array(16);
    for (let c = 0; c < 4; c++) {
      for (let r = 0; r < 4; r++) {
        out[c * 4 + r] =
          a[r] * b[c * 4] +
          a[4 + r] * b[c * 4 + 1] +
          a[8 + r] * b[c * 4 + 2] +
          a[12 + r] * b[c * 4 + 3];
      }
    }
    return out;
  }

  function perspective(fovRad, aspect, near, far) {
    const f = 1 / Math.tan(fovRad / 2);
    const nf = 1 / (near - far);
    return new Float32Array([
      f / aspect, 0, 0, 0,
      0, f, 0, 0,
      0, 0, (far + near) * nf, -1,
      0, 0, 2 * far * near * nf, 0,
    ]);
  }

  function lookAt(eye, target, up) {
    let zx = eye[0] - target[0], zy = eye[1] - target[1], zz = eye[2] - target[2];
    let len = Math.hypot(zx, zy, zz) || 1;
    zx /= len; zy /= len; zz /= len;
    let xx = up[1] * zz - up[2] * zy;
    let xy = up[2] * zx - up[0] * zz;
    let xz = up[0] * zy - up[1] * zx;
    len = Math.hypot(xx, xy, xz) || 1;
    xx /= len; xy /= len; xz /= len;
    const yx = zy * xz - zz * xy;
    const yy = zz * xx - zx * xz;
    const yz = zx * xy - zy * xx;
    return new Float32Array([
      xx, yx, zx, 0,
      xy, yy, zy, 0,
      xz, yz, zz, 0,
      -(xx * eye[0] + xy * eye[1] + xz * eye[2]),
      -(yx * eye[0] + yy * eye[1] + yz * eye[2]),
      -(zx * eye[0] + zy * eye[1] + zz * eye[2]),
      1,
    ]);
  }

  function setMesh(mesh) {
    currentMesh = mesh;
    if (gl && prog && mesh) {
      vertCount = mesh.positions.length / 3;
      gl.bindBuffer(gl.ARRAY_BUFFER, posBuf);
      gl.bufferData(gl.ARRAY_BUFFER, mesh.positions, gl.STATIC_DRAW);
      gl.bindBuffer(gl.ARRAY_BUFFER, normBuf);
      gl.bufferData(gl.ARRAY_BUFFER, mesh.normals, gl.STATIC_DRAW);
      gl.bindBuffer(gl.ARRAY_BUFFER, colBuf);
      gl.bufferData(gl.ARRAY_BUFFER, mesh.colors, gl.STATIC_DRAW);
    }
    render();
  }

  function resize() {
    const rect = canvas.parentElement.getBoundingClientRect();
    if (rect.width < 10 || rect.height < 10) return;
    const dpr = Math.min(2, window.devicePixelRatio || 1);
    canvas.width = Math.round(rect.width * dpr);
    canvas.height = Math.round(rect.height * dpr);
    render();
  }

  function renderFallback2d() {
    const g = canvas.getContext('2d');
    if (!g || !currentMesh) return;
    const W = canvas.width;
    const H = canvas.height;
    const dark = isDarkTheme();
    g.fillStyle = dark ? '#0d0f15' : '#edf1f7';
    g.fillRect(0, 0, W, H);
    const N = currentMesh.gridSize;
    const zGrid = currentMesh.zGrid;
    const step = Math.max(1, Math.floor(N / 36));
    const scale = Math.min(W, H) * 0.42 / currentMesh.stats.widthMm;
    const cx = W / 2;
    const cy = H * 0.62;
    const cosY = Math.cos(yaw);
    const sinY = Math.sin(yaw);
    const sinP = Math.sin(pitch);
    const cosP = Math.cos(pitch);
    const half = currentMesh.stats.widthMm / 2;
    const proj = (x, y, z) => {
      const rx = (x - half) * cosY - (y - half) * sinY;
      const ry = (x - half) * sinY + (y - half) * cosY;
      return [cx + rx * scale, cy + (ry * cosP - z * sinP) * scale];
    };
    g.strokeStyle = dark ? 'rgba(41,151,255,0.65)' : 'rgba(0,113,227,0.65)';
    g.lineWidth = 1.2;
    const cellMm = currentMesh.stats.widthMm / (N - 1);
    for (let r = 0; r < N; r += step) {
      g.beginPath();
      for (let c = 0; c < N; c += step) {
        const [px, py] = proj(c * cellMm, (N - 1 - r) * cellMm, zGrid[r * N + c]);
        if (c === 0) g.moveTo(px, py);
        else g.lineTo(px, py);
      }
      g.stroke();
    }
  }

  function getLook() {
    return STUDIO_LOOKS.find((l) => l.id === lookId) || STUDIO_LOOKS[0];
  }

  function applyStageBackdrop() {
    if (!stageEl) return;
    const look = getLook();
    if (currentMesh) {
      stageEl.style.background = look.bgCss;
      stageEl.style.setProperty('--m3d-cap-fg', look.textCol);
      stageEl.style.setProperty('--m3d-cap-sub', look.subCol);
    } else {
      stageEl.style.background = '';
    }
  }

  function render() {
    if (!currentMesh) return;
    applyStageBackdrop();
    if (!gl || !prog) {
      renderFallback2d();
      return;
    }
    const W = canvas.width;
    const H = canvas.height;
    if (W < 4 || H < 4) return;

    const look = getLook();
    gl.viewport(0, 0, W, H);
    gl.enable(gl.DEPTH_TEST);
    gl.clearColor(0, 0, 0, 0);
    gl.clear(gl.COLOR_BUFFER_BIT | gl.DEPTH_BUFFER_BIT);

    const s = currentMesh.stats.widthMm;
    const h = currentMesh.stats.heightMm;
    const target = [s * 0.5, s * 0.5, h * 0.32];
    const radius = s * distScale;
    const eye = [
      target[0] + radius * Math.cos(pitch) * Math.sin(yaw),
      target[1] - radius * Math.cos(pitch) * Math.cos(yaw),
      target[2] + radius * Math.sin(pitch),
    ];

    const proj = perspective(36 * Math.PI / 180, W / H, s * 0.05, s * 14);
    const view = lookAt(eye, target, [0, 0, 1]);
    const mvp = mul4(proj, view);

    // 1. Soft directional tabletop shadow plane beneath the plinth (z = -0.15)
    if (shadowProg && shadowBuf) {
      gl.enable(gl.BLEND);
      gl.blendFunc(gl.SRC_ALPHA, gl.ONE_MINUS_SRC_ALPHA);
      gl.disable(gl.CULL_FACE);
      gl.depthMask(false);
      const pad = s * 0.34;
      const sxOff = -look.keyDir[0] * s * 0.14;
      const syOff = -look.keyDir[1] * s * 0.14;
      const x0 = -pad + sxOff, x1 = s + pad + sxOff;
      const y0 = -pad + syOff, y1 = s + pad + syOff;
      const sz = -0.15;
      const quad = new Float32Array([
        x0, y0, sz, 0, 0,
        x1, y0, sz, 1, 0,
        x1, y1, sz, 1, 1,
        x0, y0, sz, 0, 0,
        x1, y1, sz, 1, 1,
        x0, y1, sz, 0, 1,
      ]);
      gl.useProgram(shadowProg);
      gl.uniformMatrix4fv(sLocs.uMvp, false, mvp);
      gl.uniform3fv(sLocs.uShadowCol, new Float32Array(look.shadowCol));
      gl.bindBuffer(gl.ARRAY_BUFFER, shadowBuf);
      gl.bufferData(gl.ARRAY_BUFFER, quad, gl.DYNAMIC_DRAW);
      gl.enableVertexAttribArray(sLocs.aPos);
      gl.vertexAttribPointer(sLocs.aPos, 3, gl.FLOAT, false, 20, 0);
      gl.enableVertexAttribArray(sLocs.aUv);
      gl.vertexAttribPointer(sLocs.aUv, 2, gl.FLOAT, false, 20, 12);
      gl.drawArrays(gl.TRIANGLES, 0, 6);
      gl.disableVertexAttribArray(sLocs.aUv);
      gl.depthMask(true);
      gl.disable(gl.BLEND);
    }

    // 2. Main watertight diorama mesh
    gl.enable(gl.CULL_FACE);
    gl.cullFace(gl.BACK);
    gl.useProgram(prog);
    gl.uniformMatrix4fv(locs.uMvp, false, mvp);
    gl.uniformMatrix3fv(locs.uNormMat, false, new Float32Array([1, 0, 0, 0, 1, 0, 0, 0, 1]));
    gl.uniform3fv(locs.uKeyDir, new Float32Array(look.keyDir));
    gl.uniform3fv(locs.uKeyCol, new Float32Array(look.keyCol));
    gl.uniform3fv(locs.uAmbCol, new Float32Array(look.ambCol));
    gl.uniform3fv(locs.uRimCol, new Float32Array(look.rimCol));
    gl.uniform1f(locs.uLookMode, look.mode);
    gl.uniform1f(locs.uMaxH, Math.max(h, 4));

    const mat = MATERIALS.find((m) => m.id === materialId) || MATERIALS[0];
    if (mat.rgb) {
      gl.uniform3fv(locs.uFlatColor, new Float32Array(mat.rgb));
      gl.uniform1f(locs.uUseVertexColor, 0.0);
    } else {
      gl.uniform3fv(locs.uFlatColor, new Float32Array([0.9, 0.9, 0.92]));
      gl.uniform1f(locs.uUseVertexColor, 1.0);
    }

    gl.bindBuffer(gl.ARRAY_BUFFER, posBuf);
    gl.enableVertexAttribArray(locs.aPos);
    gl.vertexAttribPointer(locs.aPos, 3, gl.FLOAT, false, 0, 0);

    gl.bindBuffer(gl.ARRAY_BUFFER, normBuf);
    gl.enableVertexAttribArray(locs.aNorm);
    gl.vertexAttribPointer(locs.aNorm, 3, gl.FLOAT, false, 0, 0);

    gl.bindBuffer(gl.ARRAY_BUFFER, colBuf);
    gl.enableVertexAttribArray(locs.aCol);
    gl.vertexAttribPointer(locs.aCol, 3, gl.FLOAT, false, 0, 0);

    gl.drawArrays(gl.TRIANGLES, 0, vertCount);
  }

  // Smooth drag-to-orbit & scroll-to-zoom
  let dragging = false;
  let lx = 0;
  let ly = 0;
  canvas.addEventListener('pointerdown', (e) => {
    dragging = true;
    lx = e.clientX;
    ly = e.clientY;
    canvas.setPointerCapture(e.pointerId);
  });
  canvas.addEventListener('pointermove', (e) => {
    if (!dragging) return;
    const dx = e.clientX - lx;
    const dy = e.clientY - ly;
    lx = e.clientX;
    ly = e.clientY;
    yaw -= dx * 0.0085;
    pitch = clamp(pitch + dy * 0.007, 0.14, 1.48);
    render();
  });
  canvas.addEventListener('pointerup', () => { dragging = false; });
  canvas.addEventListener('pointercancel', () => { dragging = false; });
  canvas.addEventListener('wheel', (e) => {
    e.preventDefault();
    distScale = clamp(distScale * (e.deltaY > 0 ? 1.08 : 0.92), 0.78, 3.4);
    render();
  }, { passive: false });

  function exportPosterPng(title, coords) {
    render();
    const outW = Math.max(1400, canvas.width);
    const outH = Math.round(outW * (canvas.height / Math.max(1, canvas.width)));
    const out = document.createElement('canvas');
    out.width = outW;
    out.height = outH;
    const g = out.getContext('2d');
    const look = getLook();

    const bg = g.createRadialGradient(outW * 0.4, outH * 0.34, outW * 0.05, outW * 0.5, outH * 0.5, outW * 0.72);
    const c = look.clear;
    const rgb = (mul) => `rgb(${Math.round(clamp(c[0] * mul, 0, 1) * 255)},${Math.round(clamp(c[1] * mul, 0, 1) * 255)},${Math.round(clamp(c[2] * mul, 0, 1) * 255)})`;
    bg.addColorStop(0, rgb(1.06));
    bg.addColorStop(0.65, rgb(0.98));
    bg.addColorStop(1, rgb(0.90));
    g.fillStyle = bg;
    g.fillRect(0, 0, outW, outH);

    g.drawImage(canvas, 0, 0, outW, outH);

    const padX = Math.round(outW * 0.045);
    const padY = Math.round(outH * 0.055);
    g.fillStyle = look.textCol;
    g.font = `800 ${Math.round(outW * 0.042)}px -apple-system, BlinkMacSystemFont, "Inter", sans-serif`;
    g.textBaseline = 'bottom';
    g.fillText(title || 'City in 3D', padX, outH - padY - Math.round(outW * 0.024));

    g.fillStyle = look.subCol;
    g.font = `500 ${Math.round(outW * 0.015)}px ui-monospace, "SF Mono", Consolas, monospace`;
    g.fillText(`${coords}  ·  sac-norad.net`, padX, outH - padY);

    return new Promise((resolve) => out.toBlob(resolve, 'image/png'));
  }

  return {
    setMesh,
    resize,
    render,
    exportPosterPng,
    setMaterial(id) { materialId = id; render(); },
    setLook(id) { lookId = id; render(); },
    resetCamera() { yaw = -0.68; pitch = 0.68; distScale = 1.62; render(); },
  };
}

// =========================================================================
// Main Studio Initializer
// =========================================================================
export function initMap3dStudio() {
  const host = document.getElementById('map3d-host');
  if (!host || host.dataset.ready) return null;
  host.dataset.ready = '1';
  host.innerHTML = buildStudioHtml();

  const modeDioramaBtn = document.getElementById('m3d-mode-diorama');
  const modeSlicerBtn = document.getElementById('m3d-mode-slicer');
  const dioramaPane = document.getElementById('m3d-diorama-pane');
  const slicerPane = document.getElementById('m3d-slicer-pane');
  let activeStudioMode = window.location.search.includes('testRun=') ? 'slicer' : 'diorama';
  let dioramaCtl = null;

  const mapStage = document.getElementById('m3d-map-stage');
  const mapCanvas = document.getElementById('m3d-map-canvas');
  const mctx = mapCanvas.getContext('2d');
  const previewCol = document.getElementById('m3d-preview-col');
  const slicerFsBtn = document.getElementById('m3d-fs-btn');
  const slicerFsExitBtn = document.getElementById('m3d-fs-exit');
  const glStage = document.getElementById('m3d-gl-stage');

  function setSlicerFullscreen(on) {
    if (!previewCol) return;
    const next = typeof on === 'boolean' ? on : !previewCol.classList.contains('m3d-fullscreen');
    previewCol.classList.toggle('m3d-fullscreen', next);
    document.body.classList.toggle('play-fs-lock', next);
    if (slicerFsBtn) {
      slicerFsBtn.setAttribute('aria-pressed', next ? 'true' : 'false');
      slicerFsBtn.innerHTML = next ? MICO.close : MICO.expand;
      slicerFsBtn.title = next ? 'Exit Fullscreen (Esc)' : 'Fullscreen Fine-Tune Mode (Esc to exit)';
    }
    requestAnimationFrame(() => {
      viewer.resize();
    });
  }
  slicerFsBtn?.addEventListener('click', () => setSlicerFullscreen());
  slicerFsExitBtn?.addEventListener('click', () => setSlicerFullscreen(false));
  document.addEventListener('keydown', (e) => {
    if (e.key === 'Escape' && previewCol?.classList.contains('m3d-fullscreen')) {
      setSlicerFullscreen(false);
    }
  });
  const glCanvas = document.getElementById('m3d-gl-canvas');
  const c3dCanvas = document.getElementById('m3d-c3d-canvas');
  const c3dVeil = document.getElementById('m3d-c3d-veil');
  const viewer = createOrbitViewer(glCanvas, glStage);

  const slicerC3d = {
    eng: null,
    scene: null,
    abort: null,
    model: null,
    area: null,
    look: 'sunset',
    filamentHex: null,
    pinStyle: 'none',
    pinPos: [0, 0],
    hardware: 'none',
    placingPin: false,
    plaqueTimer: null,
  };

  function formatPrintTime(mins) {
    if (!mins || !Number.isFinite(mins)) return '';
    const h = Math.floor(mins / 60);
    const m = Math.round(mins % 60);
    return h > 0 ? `~${h}h ${String(m).padStart(2, '0')}m` : `~${m}m`;
  }

  function syncSlicerMakerBadge() {
    const plaqueOn = Boolean(slicerOptPlaque?.checked);
    const pinOn = slicerC3d.pinStyle !== 'none';
    slicerPlaqueInputs?.classList.toggle('hidden', !plaqueOn);
    slicerPinActions?.classList.toggle('hidden', !pinOn);
    if (slicerPlaqueSub) slicerPlaqueSub.classList.toggle('hidden', state.shape !== 'square');

    const tags = [];
    if (plaqueOn) tags.push('Plaque');
    if (pinOn) tags.push(slicerC3d.pinStyle === 'heart' ? 'Heart' : slicerC3d.pinStyle === 'star' ? 'Star' : 'Pin');
    if (slicerC3d.hardware === 'keychain') tags.push('Keychain');
    else if (slicerC3d.hardware === 'wall') tags.push('Wall Tab');
    else if (slicerC3d.hardware === 'magnets') tags.push('4× Magnets');
    if (slicerMakerBadge) {
      slicerMakerBadge.textContent = tags.length ? tags.join(' · ') : 'Plaque · Pin · Hardware';
      slicerMakerBadge.classList.toggle('active', tags.length > 0);
    }
    if (slicerHwHint) {
      slicerHwHint.textContent =
        slicerC3d.hardware === 'magnets' ? '4 recessed 8.4×2.4 mm underside pockets (for 8×2 mm magnets)' :
        slicerC3d.hardware === 'keychain' ? 'Reinforced 3.5 mm ring eyelet fused to back edge' :
        slicerC3d.hardware === 'wall' ? 'Low-profile 3.8 mm nail hanger tab on back edge' : '';
    }
  }

  function setSlicerPlacingPin(on) {
    slicerC3d.placingPin = Boolean(on);
    glStage.classList.toggle('c3d-placing-pin', slicerC3d.placingPin);
    slicerPinBanner?.classList.toggle('hidden', !slicerC3d.placingPin);
    slicerPinPlaceBtn?.classList.toggle('active', slicerC3d.placingPin);
  }

  function setSlicerRendererMode(useCity3d) {
    state.useCity3d = Boolean(useCity3d);
    glCanvas?.classList.toggle('hidden', state.useCity3d);
    c3dCanvas?.classList.toggle('hidden', !state.useCity3d);
    c3dVeil?.classList.toggle('hidden', !state.useCity3d);
    // Adaptive controls: swap Roads/Detail dropdowns for Bridges & Cars + Maker Drawer + 360° Spin when City 3D is active
    legacySelectsEl?.classList.toggle('hidden', state.useCity3d);
    optPropsWrap?.classList.toggle('hidden', !state.useCity3d);
    slicerMakerDrawer?.classList.toggle('hidden', !state.useCity3d);
    dlSpinBtn?.classList.toggle('hidden', !state.useCity3d);
    if (!state.useCity3d) {
      setSlicerPlacingPin(false);
      slicerC3d.scene?.setPaused?.(true);
      glStage.classList.remove('m3d-c3d-dark');
    } else {
      slicerC3d.scene?.setPaused?.(false);
    }
  }

  function applySlicerCity3dTheme(lookId) {
    const lk = slicerC3d.eng?.LOOK?.[lookId];
    if (!lk) return;
    glStage.style.background = lk.sky;
    const isDarkLook = lookId === 'snow' || lookId === 'night' || lookId === 'blueprint';
    glStage.classList.toggle('m3d-c3d-dark', isDarkLook);
    if (captionEl) {
      captionEl.style.setProperty('--m3d-cap-fg', lk.ink);
      captionEl.style.setProperty('--m3d-cap-sub', isDarkLook ? 'rgba(245,245,247,0.72)' : 'rgba(46,29,54,0.7)');
    }
  }

  function slicerCity3dPrintOpts() {
    const tEx = Number(terrainExagIn.value) || 1.6;
    const bSc = Number(bldgScaleIn.value) || 1.3;
    const hasBuildings = (slicerC3d.model?.city?.blocks?.length ?? 1) > 0;
    const heightScale = hasBuildings
      ? clamp(0.4 * (tEx / 1.6) + 0.6 * (bSc / 1.3), 0.45, 2.8)
      : clamp(tEx / 1.6, 0.45, 3.0);
    return {
      shape: state.shape || 'square',
      printWidthMm: Number(printSizeIn.value) || 120,
      baseThickMm: Number(baseThickIn.value) || 3.5,
      heightScale,
      showBuildings: optBuildings.checked,
      showTrees: Boolean(optTrees?.checked),
      showWater: optWater.checked,
      showProps: optProps ? optProps.checked : roadModeSel.value !== 'off',
      museumBorder: optFrame.checked,
      filamentHex: slicerC3d.filamentHex,
      plaqueEnabled: Boolean(slicerOptPlaque?.checked),
      plaqueTitle: slicerPlaqueTitle?.value || '',
      plaqueSubtitle: slicerPlaqueSub?.value || '',
      pinStyle: slicerC3d.pinStyle,
      pinPos: slicerC3d.pinPos,
      hardware: slicerC3d.hardware,
    };
  }

  function renderSlicerCity3dStats(st) {
    if (!st) return;
    statSize.textContent = `${st.widthMm} × ${st.depthMm} × ${st.heightMm} mm`;
    statTris.textContent = `${st.triangles.toLocaleString()} (${formatBytes(st.stlBytes)})`;
    statPla.textContent = st.estMinutes ? `~${st.estGramsPla} g · ${formatPrintTime(st.estMinutes)}` : `~${st.estGramsPla} g`;
    const showAiTag = st.aiBuildingCount >= 10 && st.aiBuildingCount >= st.buildingCount * 0.15;
    const parts = [`${st.buildingCount.toLocaleString()} bldgs${showAiTag ? ' (AI)' : ''}`];
    if (st.landmarkCount) parts.push(`${st.landmarkCount} landmark${st.landmarkCount > 1 ? 's' : ''}`);
    else if (st.treeCount) parts.push(`${st.treeCount} trees`);
    statFeat.textContent = parts.join(' · ');
    if (st.aiBuildingCount > 0 || st.aiRoadCount > 0) {
      const osmB = Math.max(0, st.buildingCount - st.aiBuildingCount);
      statFeat.title = `${osmB.toLocaleString()} OSM + ${st.aiBuildingCount.toLocaleString()} AI satellite buildings${st.aiRoadCount > 0 ? ` · +${st.aiRoadCount} Overture rural roads` : ''}`;
    } else {
      statFeat.title = '';
    }
    if (slicerPrintTip && st.nozzleTip) {
      slicerPrintTip.textContent = `${st.nozzleTip.ok ? '✓' : '💡'} ${st.nozzleTip.text}`;
      slicerPrintTip.classList.toggle('warn', !st.nozzleTip.ok);
    }
  }

  function pushSlicerCity3dOpts() {
    syncSlicerMakerBadge();
    if (!state.useCity3d || !slicerC3d.scene) return;
    const st = slicerC3d.scene.setPrintOptions(slicerCity3dPrintOpts());
    renderSlicerCity3dStats(st);
  }

  async function ensureSlicerCity3dScene() {
    if (slicerC3d.scene && slicerC3d.eng) return slicerC3d;
    slicerC3d.eng = await loadCity3dEngine();
    if (!slicerC3d.scene && c3dCanvas && c3dVeil) {
      slicerC3d.scene = slicerC3d.eng.createCityScene(
        c3dCanvas,
        c3dVeil,
        () => {
          const h = glStage.clientHeight || 380;
          return { top: Math.min(54, h * 0.14), bottom: Math.min(72, h * 0.19) };
        },
        () => {}
      );
      slicerC3d.scene.setPrintOptions(slicerCity3dPrintOpts());
    }
    return slicerC3d;
  }

  const searchInput = document.getElementById('m3d-search-input');
  const searchBtn = document.getElementById('m3d-search-btn');
  const heightmapInput = document.getElementById('m3d-heightmap-file');
  const coordsPill = document.getElementById('m3d-coords-pill');
  const scalePill = document.getElementById('m3d-scale-pill');
  const spanSlider = document.getElementById('m3d-span-slider');
  const spanVal = document.getElementById('m3d-span-val');
  const generateBtn = document.getElementById('m3d-generate-btn');
  const statusBadge = document.getElementById('m3d-status-badge');
  const emptyEl = document.getElementById('m3d-empty');
  const glTopEl = document.getElementById('m3d-gl-top');
  const glHintEl = document.getElementById('m3d-gl-hint');
  const lookBarEl = document.getElementById('m3d-look-bar');
  const captionEl = document.getElementById('m3d-diorama-caption');
  const captionTitle = document.getElementById('m3d-caption-title');
  const captionCoords = document.getElementById('m3d-caption-coords');
  const loaderEl = document.getElementById('m3d-loader');
  const loaderMsg = document.getElementById('m3d-loader-msg');

  function setLoading(active, msg = '') {
    if (loaderEl) loaderEl.classList.toggle('hidden', !active);
    if (loaderMsg && msg) loaderMsg.textContent = msg;
    if (active && emptyEl) emptyEl.classList.add('hidden');
  }

  function syncHasModelUi() {
    const ready = Boolean(state.mesh || (state.useCity3d && slicerC3d.model));
    if (emptyEl) emptyEl.classList.toggle('hidden', ready || state.busy);
    if (glTopEl) glTopEl.classList.toggle('hidden', !ready);
    if (glHintEl) glHintEl.classList.toggle('hidden', !ready);
    if (lookBarEl) lookBarEl.classList.toggle('hidden', !ready);
    if (captionEl) captionEl.classList.toggle('hidden', !ready);
    if (ready && captionTitle) captionTitle.textContent = state.placeLabel || 'City in 3D';
    if (ready && captionCoords) captionCoords.textContent = coordsPill?.textContent || '';
    dlStlBtn.disabled = !ready;
    dlAmsBtn.disabled = !ready;
    dlGlbBtn.disabled = !ready;
    if (dlSpinBtn) dlSpinBtn.disabled = !ready || !state.useCity3d;
    dlRenderBtn.disabled = !ready;
    dlObjBtn.disabled = !ready;
    dlPngBtn.disabled = !ready;
  }

  const printSizeIn = document.getElementById('m3d-print-size');
  const printSizeVal = document.getElementById('m3d-print-size-val');
  const baseThickIn = document.getElementById('m3d-base-thick');
  const baseThickVal = document.getElementById('m3d-base-thick-val');
  const terrainExagIn = document.getElementById('m3d-terrain-exag');
  const terrainExagVal = document.getElementById('m3d-terrain-exag-val');
  const bldgScaleIn = document.getElementById('m3d-bldg-scale');
  const bldgScaleVal = document.getElementById('m3d-bldg-scale-val');

  const optBuildings = document.getElementById('m3d-opt-buildings');
  const optAi = document.getElementById('m3d-opt-ai');
  const optTrees = document.getElementById('m3d-opt-trees');
  const optWater = document.getElementById('m3d-opt-water');
  const optPropsWrap = document.getElementById('m3d-opt-props-wrap');
  const optProps = document.getElementById('m3d-opt-props');
  const optFrame = document.getElementById('m3d-opt-frame');
  const legacySelectsEl = document.getElementById('m3d-legacy-selects');
  const roadModeSel = document.getElementById('m3d-road-mode');
  const gridResSel = document.getElementById('m3d-grid-res');

  const slicerMakerDrawer = document.getElementById('m3d-maker-drawer');
  const slicerMakerBadge = document.getElementById('m3d-maker-badge');
  const slicerOptPlaque = document.getElementById('m3d-opt-plaque');
  const slicerPlaqueInputs = document.getElementById('m3d-plaque-inputs');
  const slicerPlaqueTitle = document.getElementById('m3d-plaque-title');
  const slicerPlaqueSub = document.getElementById('m3d-plaque-sub');
  const slicerPinActions = document.getElementById('m3d-pin-actions');
  const slicerPinPlaceBtn = document.getElementById('m3d-pin-place');
  const slicerPinCenterBtn = document.getElementById('m3d-pin-center');
  const slicerPinBanner = document.getElementById('m3d-pin-banner');
  const slicerPinCancelBtn = document.getElementById('m3d-pin-cancel');
  const slicerHwHint = document.getElementById('m3d-hw-hint');
  const slicerPrintTip = document.getElementById('m3d-print-tip');

  const statSize = document.getElementById('m3d-stat-size');
  const statTris = document.getElementById('m3d-stat-tris');
  const statPla = document.getElementById('m3d-stat-pla');
  const statFeat = document.getElementById('m3d-stat-feat');

  const dlStlBtn = document.getElementById('m3d-dl-stl');
  const dlAmsBtn = document.getElementById('m3d-dl-ams');
  const dlGlbBtn = document.getElementById('m3d-dl-glb');
  const dlSpinBtn = document.getElementById('m3d-dl-spin');
  const dlRenderBtn = document.getElementById('m3d-dl-render');
  const dlObjBtn = document.getElementById('m3d-dl-obj');
  const dlPngBtn = document.getElementById('m3d-dl-png');

  const state = {
    lat: MAP_PRESETS[0].lat,
    lon: MAP_PRESETS[0].lon,
    zoom: MAP_PRESETS[0].zoom,
    spanMeters: MAP_PRESETS[0].spanM,
    placeLabel: MAP_PRESETS[0].name,
    mapLayer: 'street', // 'street' | 'topo' | 'sat'
    shape: 'square', // 'square' | 'circle' | 'hexagon'
    rawData: null,
    mesh: null,
    useCity3d: false,
    busy: false,
  };

  // Slippy map tile cache
  const tileCache = new Map();
  let mapCssW = 480;
  let mapCssH = 380;

  function formatSpan(m) {
    return m >= 1000 ? `${(m / 1000).toFixed(1)} km` : `${Math.round(m)} m`;
  }

  function updateSelectionReadout() {
    const ns = state.lat >= 0 ? 'N' : 'S';
    const ew = state.lon >= 0 ? 'E' : 'W';
    coordsPill.textContent = `${Math.abs(state.lat).toFixed(4)}° ${ns}, ${Math.abs(state.lon).toFixed(4)}° ${ew}`;
    const spanTxt = `${formatSpan(state.spanMeters)} × ${formatSpan(state.spanMeters)}`;
    spanVal.textContent = spanTxt;
    const layers = 'Terrain + 3D Buildings + Streets + Water';
    scalePill.textContent = `${spanTxt} · ${layers}`;
    syncSpanChips();
  }

  function getTileUrl(z, x, y) {
    if (state.mapLayer === 'sat') {
      return `https://server.arcgisonline.com/ArcGIS/rest/services/World_Imagery/MapServer/tile/${z}/${y}/${x}`;
    }
    if (state.mapLayer === 'topo') {
      return `https://server.arcgisonline.com/ArcGIS/rest/services/World_Topo_Map/MapServer/tile/${z}/${y}/${x}`;
    }
    return `https://tile.openstreetmap.org/${z}/${x}/${y}.png`;
  }

  function drawSlippyMap() {
    const dpr = Math.min(2, window.devicePixelRatio || 1);
    const W = mapCssW;
    const H = mapCssH;
    if (W < 20 || H < 20) return;

    mctx.save();
    mctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    const dark = isDarkTheme();
    mctx.fillStyle = dark ? '#0f1117' : '#e8edf3';
    mctx.fillRect(0, 0, W, H);

    const z = Math.round(state.zoom);
    const centerTile = latLonToTileFloat(state.lat, state.lon, z);
    const maxT = 1 << z;
    const tilesX = Math.ceil(W / 256) + 2;
    const tilesY = Math.ceil(H / 256) + 2;
    const startX = Math.floor(centerTile.x - tilesX / 2);
    const startY = Math.floor(centerTile.y - tilesY / 2);

    const isTest = window.location.search.includes('testRun=');
    mctx.save();
    if (dark && state.mapLayer !== 'sat') {
      mctx.filter = 'invert(94%) hue-rotate(180deg) brightness(92%) contrast(90%) saturate(85%)';
    }
    for (let ty = startY; ty <= startY + tilesY; ty++) {
      if (ty < 0 || ty >= maxT) continue;
      for (let tx = startX; tx <= startX + tilesX; tx++) {
        const wrapX = ((tx % maxT) + maxT) % maxT;
        const px = Math.round(W / 2 + (tx - centerTile.x) * 256);
        const py = Math.round(H / 2 + (ty - centerTile.y) * 256);
        const key = `${state.mapLayer}:${z}/${wrapX}/${ty}`;
        const cached = tileCache.get(key);
        if (cached && cached.complete && cached.naturalWidth > 0) {
          mctx.drawImage(cached, px, py, 256, 256);
        } else {
          mctx.strokeStyle = dark ? 'rgba(255,255,255,0.05)' : 'rgba(15,23,42,0.06)';
          mctx.strokeRect(px, py, 256, 256);
          if (!cached && !isTest) {
            const img = new Image();
            img.referrerPolicy = 'strict-origin-when-cross-origin';
            img.onload = () => drawSlippyMap();
            img.onerror = () => {
              if (!img.dataset.fallback && state.mapLayer === 'street') {
                img.dataset.fallback = '1';
                img.src = `https://a.basemaps.cartocdn.com/rastertiles/voyager/${z}/${wrapX}/${ty}.png`;
              }
            };
            img.src = getTileUrl(z, wrapX, ty);
            if (tileCache.size > 180) tileCache.clear();
            tileCache.set(key, img);
          }
        }
      }
    }
    mctx.restore();

    // Draw exact selection box matching boundsFromCenter(lat, lon, spanMeters)
    const bounds = boundsFromCenter(state.lat, state.lon, state.spanMeters);
    const nw = latLonToTileFloat(bounds.north, bounds.west, z);
    const se = latLonToTileFloat(bounds.south, bounds.east, z);
    const x1 = W / 2 + (nw.x - centerTile.x) * 256;
    const y1 = H / 2 + (nw.y - centerTile.y) * 256;
    const x2 = W / 2 + (se.x - centerTile.x) * 256;
    const y2 = H / 2 + (se.y - centerTile.y) * 256;
    const bw = Math.max(18, x2 - x1);
    const bh = Math.max(18, y2 - y1);
    const bx = W / 2 - bw / 2;
    const by = H / 2 - bh / 2;

    // Dim outside the exact print crop shape (Square, Circle Coaster, or Hexagon Wall Tile!)
    const cx = W / 2;
    const cy = H / 2;
    const rad = Math.min(bw, bh) / 2;
    const traceCropShape = () => {
      if (state.shape === 'circle') {
        mctx.moveTo(cx + rad, cy);
        mctx.arc(cx, cy, rad, 0, Math.PI * 2);
      } else if (state.shape === 'hexagon') {
        for (let i = 0; i < 6; i++) {
          const a = (i / 6) * Math.PI * 2;
          const hx = cx + rad * Math.cos(a);
          const hy = cy - rad * Math.sin(a);
          if (i === 0) mctx.moveTo(hx, hy);
          else mctx.lineTo(hx, hy);
        }
        mctx.closePath();
      } else {
        mctx.rect(bx, by, bw, bh);
      }
    };

    mctx.fillStyle = dark ? 'rgba(0,0,0,0.44)' : 'rgba(15,23,42,0.24)';
    mctx.beginPath();
    mctx.rect(0, 0, W, H);
    traceCropShape();
    mctx.fill('evenodd');

    // Crisp Apple-blue print area frame
    const accent = dark ? '#2997ff' : '#0071e3';
    mctx.strokeStyle = accent;
    mctx.lineWidth = 2.2;
    mctx.beginPath();
    traceCropShape();
    mctx.stroke();

    // Subtle rule-of-thirds / center crosshair
    mctx.strokeStyle = dark ? 'rgba(41,151,255,0.45)' : 'rgba(0,113,227,0.40)';
    mctx.lineWidth = 1;
    mctx.beginPath();
    mctx.moveTo(W / 2 - 8, H / 2);
    mctx.lineTo(W / 2 + 8, H / 2);
    mctx.moveTo(W / 2, H / 2 - 8);
    mctx.lineTo(W / 2, H / 2 + 8);
    mctx.stroke();

    mctx.restore();
  }

  function resizeMapCanvas() {
    const w = Math.round(mapStage.clientWidth);
    const h = Math.round(mapStage.clientHeight);
    if (w < 20 || h < 20) return;
    const dpr = Math.min(2, window.devicePixelRatio || 1);
    const targetW = Math.round(w * dpr);
    const targetH = Math.round(h * dpr);
    if (w === mapCssW && h === mapCssH && mapCanvas.width === targetW && mapCanvas.height === targetH) {
      return;
    }
    mapCssW = w;
    mapCssH = h;
    mapCanvas.width = targetW;
    mapCanvas.height = targetH;
    drawSlippyMap();
  }

  // Map drag-to-pan & wheel-to-zoom
  let mapDrag = null;
  mapCanvas.addEventListener('pointerdown', (e) => {
    const z = Math.round(state.zoom);
    const ct = latLonToTileFloat(state.lat, state.lon, z);
    mapDrag = { sx: e.clientX, sy: e.clientY, tx0: ct.x, ty0: ct.y, z };
    mapCanvas.setPointerCapture(e.pointerId);
    mapCanvas.style.cursor = 'grabbing';
  });
  mapCanvas.addEventListener('pointermove', (e) => {
    if (!mapDrag) return;
    const dx = (e.clientX - mapDrag.sx) / 256;
    const dy = (e.clientY - mapDrag.sy) / 256;
    const next = tileFloatToLatLon(mapDrag.tx0 - dx, mapDrag.ty0 - dy, mapDrag.z);
    state.lat = clamp(next.lat, -82, 82);
    state.lon = ((next.lon + 180) % 360 + 360) % 360 - 180;
    // Keep searched/preset city name when panning nearby; only replace if panned far away (> 12 km)
    if (!state.anchorLat || Math.hypot(state.lat - state.anchorLat, state.lon - state.anchorLon) > 0.12) {
      state.placeLabel = `${Math.abs(state.lat).toFixed(3)}° ${state.lat >= 0 ? 'N' : 'S'}, ${Math.abs(state.lon).toFixed(3)}° ${state.lon >= 0 ? 'E' : 'W'}`;
    }
    updateSelectionReadout();
    drawSlippyMap();
  });
  const endMapDrag = () => {
    mapDrag = null;
    mapCanvas.style.cursor = 'grab';
  };
  mapCanvas.addEventListener('pointerup', endMapDrag);
  mapCanvas.addEventListener('pointercancel', endMapDrag);

  const adjustZoom = (delta) => {
    state.zoom = clamp(Math.round(state.zoom) + delta, 5, 17);
    drawSlippyMap();
  };
  mapCanvas.addEventListener('wheel', (e) => {
    e.preventDefault();
    adjustZoom(e.deltaY > 0 ? -1 : 1);
  }, { passive: false });
  document.getElementById('m3d-zoom-in').addEventListener('click', () => adjustZoom(1));
  document.getElementById('m3d-zoom-out').addEventListener('click', () => adjustZoom(-1));

  host.querySelectorAll('[data-m3d-layer]').forEach((btn) => {
    btn.addEventListener('click', () => {
      state.mapLayer = btn.dataset.m3dLayer || 'street';
      host.querySelectorAll('[data-m3d-layer]').forEach((b) => b.classList.toggle('active', b === btn));
      drawSlippyMap();
    });
  });

  // Auto-fit map zoom nicely to match spanMeters when user drags Area Size slider
  function idealZoomForSpan(spanM) {
    if (spanM <= 650) return 16;
    if (spanM <= 1400) return 15;
    if (spanM <= 3000) return 14;
    if (spanM <= 6500) return 13;
    if (spanM <= 13000) return 12;
    return 11;
  }

  spanSlider.addEventListener('input', () => {
    state.spanMeters = Number(spanSlider.value) || 900;
    state.zoom = idealZoomForSpan(state.spanMeters);
    updateSelectionReadout();
    drawSlippyMap();
  });

  // Nominatim place search
  async function runPlaceSearch() {
    const q = searchInput.value.trim();
    if (!q) return;
    searchBtn.disabled = true;
    searchBtn.textContent = '…';
    try {
      const resp = await fetch(`https://nominatim.openstreetmap.org/search?format=json&limit=1&q=${encodeURIComponent(q)}`);
      if (!resp.ok) throw new Error(`HTTP ${resp.status}`);
      const list = await resp.json();
      if (!Array.isArray(list) || !list.length) {
        showToast('Place not found — try a city, peak, or landmark name');
        return;
      }
      const hit = list[0];
      state.lat = clamp(parseFloat(hit.lat), -82, 82);
      state.lon = parseFloat(hit.lon);
      state.anchorLat = state.lat;
      state.anchorLon = state.lon;
      state.placeLabel = (hit.display_name || q).split(',')[0].trim();
      state.zoom = idealZoomForSpan(state.spanMeters);
      updateSelectionReadout();
      drawSlippyMap();
      showToast(`Centered on ${state.placeLabel} — click Generate 3D Model`);
    } catch {
      showToast('Search unavailable offline — pan map or upload a local heightmap');
    } finally {
      searchBtn.disabled = false;
      searchBtn.textContent = 'Search';
    }
  }
  searchBtn.addEventListener('click', runPlaceSearch);
  searchInput.addEventListener('keydown', (e) => {
    if (e.key === 'Enter') { e.preventDefault(); runPlaceSearch(); }
  });

  // ◎ Near Me browser geolocation shortcut
  document.getElementById('m3d-locate-btn')?.addEventListener('click', () => {
    if (!navigator.geolocation) {
      showToast('Geolocation not available in this browser');
      return;
    }
    showToast('Finding your neighborhood…');
    navigator.geolocation.getCurrentPosition(
      (pos) => {
        state.lat = clamp(pos.coords.latitude, -82, 82);
        state.lon = pos.coords.longitude;
        state.spanMeters = 800;
        state.zoom = 15;
        state.placeLabel = 'my-neighborhood';
        spanSlider.value = '800';
        updateSelectionReadout();
        drawSlippyMap();
        showToast('Centered on your location — click Generate 3D Model');
      },
      () => showToast('Location permission denied — search or pan the map instead'),
      { timeout: 8000 }
    );
  });

  // Tile Shape (Square / Circle / Hexagon) & Quick Print Size Chips
  host.querySelectorAll('[data-m3d-shape]').forEach((btn) => {
    btn.addEventListener('click', () => {
      state.shape = btn.dataset.m3dShape || 'square';
      host.querySelectorAll('[data-m3d-shape]').forEach((b) => b.classList.toggle('active', b === btn));
      drawSlippyMap();
      if (state.useCity3d) {
        pushSlicerCity3dOpts();
      } else if (state.rawData) {
        rebuildMeshFromCurrentData();
      }
    });
  });

  host.querySelectorAll('[data-m3d-mm]').forEach((btn) => {
    btn.addEventListener('click', () => {
      const mm = Number(btn.dataset.m3dMm) || 120;
      printSizeIn.value = String(mm);
      printSizeVal.textContent = `${mm} mm`;
      host.querySelectorAll('[data-m3d-mm]').forEach((b) => b.classList.toggle('active', b === btn));
      if (state.useCity3d) pushSlicerCity3dOpts();
      else if (state.rawData) rebuildMeshFromCurrentData();
    });
  });

  // Quick city-block area buttons (250 m -> 1.6 km)
  host.querySelectorAll('[data-m3d-span]').forEach((btn) => {
    btn.addEventListener('click', () => {
      const m = Number(btn.dataset.m3dSpan) || 600;
      spanSlider.value = String(m);
      state.spanMeters = m;
      host.querySelectorAll('[data-m3d-span]').forEach((b) => b.classList.toggle('active', b === btn));
      updateSelectionReadout();
      drawSlippyMap();
    });
  });

  // Rebuild 3D mesh instantaneously from current rawData + sliders (zero network calls!)
  function rebuildMeshFromCurrentData() {
    if (state.useCity3d) {
      pushSlicerCity3dOpts();
      return;
    }
    if (!state.rawData) return;
    const opts = {
      shape: state.shape,
      printSizeMm: Number(printSizeIn.value) || 120,
      baseThickMm: Number(baseThickIn.value) || 3.5,
      terrainExag: Number(terrainExagIn.value) || 1.6,
      buildingScale: Number(bldgScaleIn.value) || 1.3,
      includeBuildings: optBuildings.checked,
      includeTrees: Boolean(optTrees?.checked),
      roadMode: roadModeSel.value,
      includeWater: optWater.checked,
      museumFrame: optFrame.checked,
    };
    state.mesh = buildMap3dMesh({
      terrain: state.rawData.terrain,
      osm: state.rawData.osm,
      bounds: state.rawData.bounds,
      options: opts,
    });
    viewer.setMesh(state.mesh);

    const st = state.mesh.stats;
    statSize.textContent = `${st.widthMm} × ${st.depthMm} × ${st.heightMm} mm`;
    statTris.textContent = `${st.triangles.toLocaleString()} (${formatBytes(st.stlBytes)})`;
    statPla.textContent = `~${st.estGramsPla} g`;
    statFeat.textContent = st.treeCount
      ? `${st.buildingCount} bldgs · ${st.treeCount} trees`
      : `${st.buildingCount} bldgs · ${st.roadCount} roads`;
    syncHasModelUi();
  }

  // Live map data fetch -> uses Dani Marín's Three.js City 3D engine for Square city blocks (<= 1.6 km)
  // so both modes generate the exact same City 3D output; automatically uses watertight polar/terrain engine
  // for Circle/Hexagon coasters, > 1.6 km mountain ranges, or offline heightmaps.
  async function generateWatertightMesh() {
    if (state.busy) return;
    state.busy = true;
    setSlicerRendererMode(false);
    generateBtn.disabled = true;
    generateBtn.textContent = 'Generating…';
    statusBadge.className = 'badge badge-neutral';
    statusBadge.textContent = 'Fetching elevation tiles…';
    setLoading(true, 'Fetching real-world elevation tiles…');

    try {
      const bounds = boundsFromCenter(state.lat, state.lon, state.spanMeters);
      const gridSize = Number(gridResSel.value) || 150;
      const terrain = await fetchTerrainGrid(bounds, gridSize, (msg) => {
        statusBadge.textContent = msg;
        setLoading(true, msg);
      });
      statusBadge.textContent = 'Fetching OSM buildings, roads & water…';
      setLoading(true, 'Fetching 3D buildings, streets & water…');
      const osm = await fetchOsmFeatures(bounds, {
        includeBuildings: optBuildings.checked,
        includeRoads: roadModeSel.value !== 'off',
        includeWater: optWater.checked,
        includeAiBuildings: optAi ? Boolean(optAi.checked) : true,
      });

      setLoading(true, 'Sculpting watertight 3D mesh…');
      await new Promise((r) => requestAnimationFrame(r));
      state.rawData = { bounds, terrain, osm };
      rebuildMeshFromCurrentData();

      const st = state.mesh.stats;
      const elevRange = `${st.minElevM}m–${st.maxElevM}m`;
      if (osm.warning) {
        statusBadge.className = 'badge badge-neutral';
        statusBadge.textContent = `Terrain ready (${elevRange}) · ${osm.warning}`;
      } else if (osm.skippedBuildingsForScale) {
        statusBadge.className = 'badge badge-success';
        statusBadge.textContent = `Ready (${elevRange}) · Zoom ≤ 3.6 km for buildings`;
      } else {
        statusBadge.className = 'badge badge-success';
        statusBadge.textContent = `Watertight STL ready · ${elevRange} · ${st.buildingCount} buildings`;
      }
      trackEvent('map3d_generate', {
        spanKm: Number((state.spanMeters / 1000).toFixed(1)),
        buildings: st.buildingCount > 0,
      });
    } catch (err) {
      console.error('3D Map generation failed:', err);
      statusBadge.className = 'badge badge-neutral';
      statusBadge.textContent = 'Offline or map server busy — try local Heightmap upload';
      showToast('Could not fetch live map data — check internet or upload a local heightmap');
    } finally {
      state.busy = false;
      setLoading(false);
      syncHasModelUi();
      generateBtn.disabled = false;
      generateBtn.textContent = 'Generate 3D Model';
    }
  }

  async function generateFromLiveMap() {
    if (state.busy) return;
    const preferCity3d = !window.location.search.includes('testRun=');

    if (!preferCity3d) {
      await generateWatertightMesh();
      return;
    }

    state.busy = true;
    slicerC3d.abort?.abort();
    const ctrl = new AbortController();
    slicerC3d.abort = ctrl;
    generateBtn.disabled = true;
    generateBtn.textContent = 'Generating…';
    statusBadge.className = 'badge badge-neutral';
    statusBadge.textContent = 'Building City 3D model…';
    setLoading(true, 'Building Three.js City 3D model…');

    try {
      setSlicerRendererMode(true);
      await ensureSlicerCity3dScene();
      if (ctrl.signal.aborted) return;

      const rawLabel = (state.placeLabel || '').trim();
      const looksLikeCoords = !rawLabel || /^[\d.\-_\s,°NSEW]+$/.test(rawLabel);
      let resolvedName = looksLikeCoords ? 'Selected Area' : rawLabel;
      const area = {
        name: resolvedName,
        lat: state.lat,
        lon: state.lon,
        size: Math.max(200, Math.min(16000, Math.round(state.spanMeters))),
        look: slicerC3d.look || 'sunset',
        aiFill: optAi ? Boolean(optAi.checked) : true,
      };
      applySlicerCity3dTheme(area.look);
      slicerC3d.scene.clear(area);
      await slicerC3d.scene.ready;
      if (ctrl.signal.aborted) return;

      const model = await slicerC3d.eng.modelFor(area, ctrl.signal, (msg) => {
        if (!ctrl.signal.aborted) {
          setLoading(true, msg);
          statusBadge.textContent = msg;
        }
      });
      if (ctrl.signal.aborted) return;

      slicerC3d.model = model;
      slicerC3d.area = area;
      if (looksLikeCoords && model.city?.town) {
        area.name = model.city.town;
        state.placeLabel = model.city.town;
        if (captionTitle) captionTitle.textContent = model.city.town;
      }
      state.rawData = null; // ensure Circle/Hex toggle fetches matching spot cleanly
      slicerC3d.scene.show(model, area);
      const st = slicerC3d.scene.setPrintOptions(slicerCity3dPrintOpts());
      renderSlicerCity3dStats(st);
      setTimeout(() => {
        if (!ctrl.signal.aborted && state.useCity3d && slicerC3d.scene) {
          renderSlicerCity3dStats(slicerC3d.scene.getStats());
        }
      }, 650);

      if (looksLikeCoords && slicerC3d.eng?.nameAt) {
        slicerC3d.eng.nameAt(area.lat, area.lon, ctrl.signal).then((found) => {
          if (found && !ctrl.signal.aborted && slicerC3d.area === area) {
            area.name = found;
            state.placeLabel = found;
            if (captionTitle) captionTitle.textContent = found;
            slicerC3d.scene.setLook(area);
          }
        }).catch(() => {});
      }

      statusBadge.className = 'badge badge-success';
      const reliefM = Math.round(model.city?.terrain?.relief || 0);
      const areaTxt = formatSpan(area.size);
      statusBadge.textContent = st
        ? (st.buildingCount > 0
          ? `City 3D ready · ${areaTxt} · ${st.buildingCount.toLocaleString()} buildings${st.aiBuildingCount > 0 ? ` (${st.aiBuildingCount.toLocaleString()} AI)` : ''}${st.landmarkCount ? ` · ${st.landmarkCount} landmark${st.landmarkCount > 1 ? 's' : ''}` : ''}`
          : `City 3D ready · ${areaTxt}${reliefM > 2 ? ` · ${reliefM.toLocaleString()} m relief` : ''}`)
        : 'City 3D model ready';
      trackEvent('map3d_generate_city3d', { size: area.size, look: area.look });
    } catch (err) {
      if (ctrl.signal.aborted || err?.name === 'AbortError') return;
      console.warn('City 3D generation fallback to watertight slicer:', err);
      state.busy = false;
      setLoading(false);
      generateBtn.disabled = false;
      generateBtn.textContent = 'Generate 3D Model';
      await generateWatertightMesh();
      return;
    } finally {
      state.busy = false;
      setLoading(false);
      syncHasModelUi();
      generateBtn.disabled = false;
      generateBtn.textContent = 'Generate 3D Model';
    }
  }

  generateBtn.addEventListener('click', generateFromLiveMap);
  document.getElementById('m3d-empty-gen')?.addEventListener('click', generateFromLiveMap);
  document.getElementById('m3d-demo-btn')?.addEventListener('click', () => {
    setSlicerRendererMode(false);
    state.rawData = buildDemoMapData(96);
    state.placeLabel = 'sample-city';
    rebuildMeshFromCurrentData();
    statusBadge.className = 'badge badge-success';
    statusBadge.textContent = 'Sample City Ready — or click Generate for live map';
  });

  // Preset quick chips
  host.querySelectorAll('[data-m3d-preset]').forEach((btn) => {
    btn.addEventListener('click', () => {
      const p = MAP_PRESETS.find((x) => x.id === btn.dataset.m3dPreset);
      if (!p) return;
      state.lat = p.lat;
      state.lon = p.lon;
      state.anchorLat = p.lat;
      state.anchorLon = p.lon;
      state.spanMeters = p.spanM;
      state.zoom = p.zoom;
      state.placeLabel = p.name;
      spanSlider.value = String(p.spanM);
      updateSelectionReadout();
      drawSlippyMap();
      if (!window.location.search.includes('testRun=')) {
        generateFromLiveMap();
      }
    });
  });

  // Offline Heightmap image upload (works 100% offline!)
  heightmapInput.addEventListener('change', async () => {
    const file = heightmapInput.files?.[0];
    heightmapInput.value = '';
    if (!file) return;
    try {
      setSlicerRendererMode(false);
      setLoading(true, `Extruding ${file.name} locally…`);
      await new Promise((r) => requestAnimationFrame(r));
      const gridSize = Number(gridResSel.value) || 150;
      const terrain = await heightmapFromImageFile(file, gridSize);
      state.placeLabel = file.name.replace(/\.[^.]+$/, '');
      state.rawData = {
        bounds: boundsFromCenter(0, 0, 1000),
        terrain,
        osm: { buildings: [], roads: [], waterPolys: [], waterLines: [] },
      };
      rebuildMeshFromCurrentData();
      statusBadge.className = 'badge badge-success';
      statusBadge.textContent = `Offline heightmap STL ready (${file.name})`;
      showToast(`Generated 3D relief from ${file.name} locally`);
      trackEvent('map3d_offline_heightmap');
    } catch {
      showToast('Could not read heightmap image');
    } finally {
      setLoading(false);
    }
  });

  // Instant re-meshing parameter sliders & toggles
  const bindSlider = (el, valEl, fmt) => {
    el.addEventListener('input', () => {
      valEl.textContent = fmt(el.value);
      rebuildMeshFromCurrentData();
    });
  };
  bindSlider(printSizeIn, printSizeVal, (v) => `${v} mm`);
  bindSlider(baseThickIn, baseThickVal, (v) => `${v} mm`);
  bindSlider(terrainExagIn, terrainExagVal, (v) => `${Number(v).toFixed(1)}×`);
  bindSlider(bldgScaleIn, bldgScaleVal, (v) => `${Number(v).toFixed(1)}×`);

  [optBuildings, optTrees, optWater, optProps, optFrame, roadModeSel, slicerOptPlaque].forEach((el) => {
    el?.addEventListener('change', rebuildMeshFromCurrentData);
  });
  optAi?.addEventListener('change', () => {
    if (state.useCity3d && slicerC3d.model && !state.busy) {
      generateFromLiveMap();
    } else if (!state.useCity3d && state.rawData && !state.busy) {
      generateWatertightMesh();
    }
  });

  // Slicer Mode Maker Add-ons (Plaque, Drop Pin, Click-to-Place, Hardware)
  const onSlicerPlaqueInput = () => {
    if (slicerOptPlaque && !slicerOptPlaque.checked && (slicerPlaqueTitle?.value.trim() || slicerPlaqueSub?.value.trim())) {
      slicerOptPlaque.checked = true;
    }
    clearTimeout(slicerC3d.plaqueTimer);
    slicerC3d.plaqueTimer = setTimeout(pushSlicerCity3dOpts, 140);
  };
  slicerPlaqueTitle?.addEventListener('input', onSlicerPlaqueInput);
  slicerPlaqueSub?.addEventListener('input', onSlicerPlaqueInput);

  host.querySelectorAll('[data-m3d-pin]').forEach((btn) => {
    btn.addEventListener('click', () => {
      slicerC3d.pinStyle = btn.dataset.m3dPin || 'none';
      host.querySelectorAll('[data-m3d-pin]').forEach((b) => b.classList.toggle('active', b === btn));
      if (slicerC3d.pinStyle === 'none') setSlicerPlacingPin(false);
      pushSlicerCity3dOpts();
    });
  });
  slicerPinPlaceBtn?.addEventListener('click', () => {
    if (slicerC3d.pinStyle === 'none') {
      slicerC3d.pinStyle = 'pin';
      host.querySelectorAll('[data-m3d-pin]').forEach((b) => b.classList.toggle('active', b.dataset.m3dPin === 'pin'));
      pushSlicerCity3dOpts();
    }
    setSlicerPlacingPin(!slicerC3d.placingPin);
  });
  slicerPinCancelBtn?.addEventListener('click', () => setSlicerPlacingPin(false));
  slicerPinCenterBtn?.addEventListener('click', () => {
    slicerC3d.pinPos = [0, 0];
    setSlicerPlacingPin(false);
    pushSlicerCity3dOpts();
  });
  c3dCanvas?.addEventListener('pointerup', (ev) => {
    if (!slicerC3d.placingPin || !state.useCity3d || !slicerC3d.scene) return;
    const hit = slicerC3d.scene.pickPinAt?.(ev.clientX, ev.clientY);
    if (hit) {
      slicerC3d.pinPos = hit;
      setSlicerPlacingPin(false);
      renderSlicerCity3dStats(slicerC3d.scene.getStats());
      showToast('Placed 3D pin on model!');
    }
  });

  host.querySelectorAll('[data-m3d-hw]').forEach((btn) => {
    btn.addEventListener('click', () => {
      slicerC3d.hardware = btn.dataset.m3dHw || 'none';
      host.querySelectorAll('[data-m3d-hw]').forEach((b) => b.classList.toggle('active', b === btn));
      pushSlicerCity3dOpts();
    });
  });
  slicerMakerDrawer?.addEventListener('toggle', () => {
    if (slicerMakerDrawer.open) {
      requestAnimationFrame(() => slicerMakerDrawer.scrollIntoView({ behavior: 'smooth', block: 'nearest' }));
    }
  });
  syncSlicerMakerBadge();

  dlSpinBtn?.addEventListener('click', async () => {
    if (!state.useCity3d || !slicerC3d.scene || !slicerC3d.model) return;
    const prev = dlSpinBtn.innerHTML;
    dlSpinBtn.disabled = true;
    dlSpinBtn.textContent = 'Spin 0%…';
    try {
      const { blob, ext } = await slicerC3d.scene.recordTurntable(6, (pct) => {
        dlSpinBtn.textContent = `Spin ${pct}%`;
      });
      downloadBlob(blob, `sac-norad-city3d-${slugName()}-360.${ext}`);
      showToast(`Saved 360° turntable video (${formatBytes(blob.size)})`);
      trackEvent('map3d_export_spin_video', { ext });
    } catch (err) {
      console.error('Slicer 360° turntable failed:', err);
      showToast('Could not record 360° video in this browser');
    } finally {
      dlSpinBtn.disabled = !state.useCity3d || !slicerC3d.model;
      dlSpinBtn.innerHTML = prev;
    }
  });

  // Studio Lighting Looks (Sunset, Day, Snow, Night, Blueprint)
  host.querySelectorAll('[data-m3d-look]').forEach((btn) => {
    btn.addEventListener('click', () => {
      const lookId = btn.dataset.m3dLook;
      host.querySelectorAll('[data-m3d-look]').forEach((b) => b.classList.toggle('active', b === btn));
      slicerC3d.look = lookId;
      if (state.useCity3d && slicerC3d.scene && slicerC3d.area) {
        slicerC3d.area = { ...slicerC3d.area, look: lookId };
        slicerC3d.scene.setLook(slicerC3d.area, () => applySlicerCity3dTheme(lookId));
      } else {
        viewer.setLook(lookId);
      }
    });
  });

  // Preview filament swatches & camera reset
  const SLICER_MAT_HEX = { topo: null, 'pla-white': '#eef0f4', terracotta: '#d97757', slate: '#64748b', mint: '#34d399' };
  host.querySelectorAll('[data-m3d-mat]').forEach((btn) => {
    btn.addEventListener('click', () => {
      const matId = btn.dataset.m3dMat;
      host.querySelectorAll('[data-m3d-mat]').forEach((b) => b.classList.toggle('active', b === btn));
      slicerC3d.filamentHex = SLICER_MAT_HEX[matId] ?? null;
      if (state.useCity3d) pushSlicerCity3dOpts();
      else viewer.setMaterial(matId);
    });
  });
  document.getElementById('m3d-reset-cam').addEventListener('click', () => {
    if (state.useCity3d) slicerC3d.scene?.resetView?.();
    else viewer.resetCamera();
  });

  // Export Downloads (.STL, Multi-Color .ZIP, .GLB, Studio Render .PNG, .OBJ, Heightmap .PNG)
  const slugName = () => (state.placeLabel || 'map').toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '') || 'map';

  dlStlBtn.addEventListener('click', async () => {
    if (state.useCity3d && slicerC3d.scene && slicerC3d.model) {
      const prev = dlStlBtn.innerHTML;
      dlStlBtn.disabled = true;
      dlStlBtn.textContent = 'Exporting STL…';
      try {
        const mm = Number(printSizeIn.value) || 120;
        const blob = await slicerC3d.scene.stl(mm);
        const shapeTag = state.shape === 'square' ? '' : `-${state.shape}`;
        downloadBlob(blob, `sac-norad-city3d-${slugName()}-${mm}mm${shapeTag}.stl`);
        showToast(`Downloaded ${mm} mm City 3D .STL (${formatBytes(blob.size)})`);
        trackEvent('map3d_export_stl', { engine: 'city3d', mm });
      } catch (err) {
        console.error('City 3D STL export failed:', err);
        showToast('Could not export STL — try again');
      } finally {
        dlStlBtn.disabled = false;
        dlStlBtn.innerHTML = prev;
      }
      return;
    }
    if (!state.mesh) return;
    const blob = exportBinaryStl(state.mesh, `Sac-Norad 3D Map: ${state.placeLabel}`);
    downloadBlob(blob, `sac-norad-3d-${slugName()}-${state.shape}.stl`);
    showToast(`Downloaded watertight .STL (${formatBytes(blob.size)})`);
    trackEvent('map3d_export_stl', { shape: state.shape, tris: state.mesh.stats.triangles });
  });

  dlGlbBtn.addEventListener('click', async () => {
    if (state.useCity3d && slicerC3d.scene && slicerC3d.model) {
      const prev = dlGlbBtn.textContent;
      dlGlbBtn.disabled = true;
      dlGlbBtn.textContent = 'Packing GLB…';
      try {
        const blob = await slicerC3d.scene.glb();
        downloadBlob(blob, `sac-norad-city3d-${slugName()}-${slicerC3d.look}.glb`);
        showToast(`Downloaded full-color .GLB (${formatBytes(blob.size)})`);
        trackEvent('map3d_export_glb', { engine: 'city3d' });
      } catch (err) {
        console.error('City 3D GLB export failed:', err);
        showToast('GLB export failed — try again');
      } finally {
        dlGlbBtn.disabled = false;
        dlGlbBtn.textContent = prev;
      }
      return;
    }
    if (!state.mesh) return;
    const blob = exportBinaryGlb(state.mesh, `sac_norad_${slugName()}`);
    downloadBlob(blob, `sac-norad-3d-${slugName()}-${state.shape}.glb`);
    showToast(`Downloaded full-color .GLB (${formatBytes(blob.size)})`);
    trackEvent('map3d_export_glb', { shape: state.shape });
  });

  dlRenderBtn.addEventListener('click', async () => {
    if (state.useCity3d && slicerC3d.scene && slicerC3d.model) {
      const prev = dlRenderBtn.innerHTML;
      dlRenderBtn.disabled = true;
      dlRenderBtn.textContent = 'Rendering…';
      try {
        const blob = await slicerC3d.scene.picture();
        downloadBlob(blob, `sac-norad-city3d-${slugName()}-${slicerC3d.look}.png`);
        showToast('Saved high-res studio diorama render .PNG');
        trackEvent('map3d_export_render', { engine: 'city3d' });
      } catch {
        showToast('Could not render PNG image');
      } finally {
        dlRenderBtn.disabled = false;
        dlRenderBtn.innerHTML = prev;
      }
      return;
    }
    if (!state.mesh) return;
    const blob = await viewer.exportPosterPng(state.placeLabel, coordsPill?.textContent || '');
    if (blob) {
      downloadBlob(blob, `sac-norad-3d-render-${slugName()}.png`);
      showToast('Saved high-res studio diorama render .PNG');
      trackEvent('map3d_export_render');
    }
  });

  dlAmsBtn.addEventListener('click', async () => {
    if (state.useCity3d && slicerC3d.scene && slicerC3d.model) {
      dlAmsBtn.disabled = true;
      const prevHtml = dlAmsBtn.innerHTML;
      dlAmsBtn.textContent = 'Packing ZIP…';
      try {
        const [JSZipCtor, layers] = await Promise.all([ensureJsZip(), slicerC3d.scene.amsLayers()]);
        const zip = new JSZipCtor();
        const s = slugName();
        const mm = Number(printSizeIn.value) || 120;
        layers.forEach((l) => zip.file(`${s}_${l.suffix}`, l.blob));
        zip.file('README_MULTICOLOR_PRINT.txt', [
          `Sac-Norad City 3D — Multi-Color AMS / MMU Pack`,
          `Place: ${state.placeLabel} (${coordsPill?.textContent || ''}) · ${mm} mm width`,
          `Engine: City 3D by Dani Marín (MIT) + Sac-Norad Print Pipeline`,
          ``,
          `Aligned parts included:`,
          ...layers.map((l) => `- ${s}_${l.suffix} (${l.desc})`),
        ].join('\n'));
        const blob = await zip.generateAsync({ type: 'blob', compression: 'DEFLATE', compressionOptions: { level: 6 } });
        downloadBlob(blob, `sac-norad-city3d-multicolor-${s}-${mm}mm.zip`);
        showToast(`Downloaded ${layers.length}-layer Multi-Color STL Pack (${formatBytes(blob.size)})`);
        trackEvent('map3d_export_multicolor_zip', { engine: 'city3d', layers: layers.length });
      } catch (err) {
        console.error('City 3D AMS ZIP failed:', err);
        showToast('Could not pack multi-color ZIP — try single .STL');
      } finally {
        dlAmsBtn.disabled = false;
        dlAmsBtn.innerHTML = prevHtml;
      }
      return;
    }
    if (!state.mesh) return;
    dlAmsBtn.disabled = true;
    const prevHtml = dlAmsBtn.innerHTML;
    dlAmsBtn.textContent = 'Packing ZIP…';
    try {
      const JSZipCtor = await ensureJsZip();
      const { blob, layerCount } = await exportMultiColorZip(state.mesh, `${slugName()}_${state.shape}`, JSZipCtor);
      downloadBlob(blob, `sac-norad-multicolor-${slugName()}-${state.shape}.zip`);
      showToast(`Downloaded ${layerCount}-layer Multi-Color STL Pack (${formatBytes(blob.size)})`);
      trackEvent('map3d_export_multicolor_zip', { shape: state.shape, layers: layerCount });
    } catch (err) {
      console.error('Multi-color ZIP failed:', err);
      showToast('Could not pack multi-color ZIP — try single .STL');
    } finally {
      dlAmsBtn.disabled = !state.mesh;
      dlAmsBtn.innerHTML = prevHtml;
    }
  });

  dlObjBtn.addEventListener('click', async () => {
    if (state.useCity3d && slicerC3d.scene && slicerC3d.model) {
      const prev = dlObjBtn.textContent;
      dlObjBtn.disabled = true;
      dlObjBtn.textContent = 'Exporting…';
      try {
        const blob = await slicerC3d.scene.obj();
        downloadBlob(blob, `sac-norad-city3d-${slugName()}.obj`);
        showToast(`Downloaded .OBJ (${formatBytes(blob.size)})`);
        trackEvent('map3d_export_obj', { engine: 'city3d' });
      } catch {
        showToast('OBJ export failed — try again');
      } finally {
        dlObjBtn.disabled = false;
        dlObjBtn.textContent = prev;
      }
      return;
    }
    if (!state.mesh) return;
    const blob = exportWavefrontObj(state.mesh, `sac_norad_${slugName()}`);
    downloadBlob(blob, `sac-norad-3d-${slugName()}.obj`);
    showToast(`Downloaded .OBJ (${formatBytes(blob.size)})`);
    trackEvent('map3d_export_obj');
  });

  dlPngBtn.addEventListener('click', async () => {
    if (state.useCity3d && slicerC3d.model) {
      const terr = slicerC3d.model.city?.terrain;
      const seg = terr?.segments || 64;
      const side = seg + 1;
      const heights = terr?.heights;
      const c = document.createElement('canvas');
      c.width = side;
      c.height = side;
      const g = c.getContext('2d');
      const imgData = g.createImageData(side, side);
      let lo = Infinity;
      let hi = -Infinity;
      if (heights) {
        for (let i = 0; i < heights.length; i++) {
          if (heights[i] < lo) lo = heights[i];
          if (heights[i] > hi) hi = heights[i];
        }
      }
      const span = hi > lo ? hi - lo : 1;
      for (let i = 0; i < side * side; i++) {
        const v = heights ? Math.round(((heights[i] - lo) / span) * 255) : 128;
        const p = i * 4;
        imgData.data[p] = v;
        imgData.data[p + 1] = v;
        imgData.data[p + 2] = v;
        imgData.data[p + 3] = 255;
      }
      g.putImageData(imgData, 0, 0);
      const blob = await new Promise((r) => c.toBlob(r, 'image/png'));
      if (blob) {
        downloadBlob(blob, `sac-norad-heightmap-${slugName()}.png`);
        showToast('Downloaded grayscale heightmap .PNG');
      }
      return;
    }
    if (!state.mesh) return;
    const blob = await exportHeightmapPng(state.mesh);
    if (blob) {
      downloadBlob(blob, `sac-norad-heightmap-${slugName()}.png`);
      showToast('Downloaded grayscale heightmap .PNG');
    }
  });

  // Mode Switcher: City 3D Diorama (danimarindev/city-3d MIT) <-> 3D Print Slicer Mode
  function syncSpanChips() {
    host.querySelectorAll('[data-m3d-span]').forEach((b) => {
      b.classList.toggle('active', Number(b.dataset.m3dSpan) === Math.round(state.spanMeters));
    });
  }

  function setStudioMode(mode, coordsOverride = null) {
    activeStudioMode = mode === 'slicer' ? 'slicer' : 'diorama';
    const isDiorama = activeStudioMode === 'diorama';
    // Always release fullscreen scroll lock before swapping views
    setSlicerFullscreen(false);
    document.body.classList.remove('play-fs-lock');
    document.activeElement?.blur?.();
    modeDioramaBtn?.classList.toggle('active', isDiorama);
    modeDioramaBtn?.setAttribute('aria-selected', String(isDiorama));
    modeSlicerBtn?.classList.toggle('active', !isDiorama);
    modeSlicerBtn?.setAttribute('aria-selected', String(!isDiorama));
    dioramaPane?.classList.toggle('hidden', !isDiorama);
    slicerPane?.classList.toggle('hidden', isDiorama);

    if (isDiorama) {
      slicerC3d.scene?.setPaused?.(true);
      if (!dioramaCtl) {
        dioramaCtl = mountCity3dDiorama(dioramaPane, {
          onPickOnMap: (a) => {
            state.lat = a.lat;
            state.lon = a.lon;
            state.anchorLat = a.lat;
            state.anchorLon = a.lon;
            state.placeLabel = a.name || state.placeLabel;
            state.spanMeters = a.size || 400;
            state.zoom = idealZoomForSpan(state.spanMeters);
            spanSlider.value = String(state.spanMeters);
            syncSpanChips();
            updateSelectionReadout();
            setStudioMode('slicer');
            showToast('Frame any spot on the map, then click "Generate 3D Model" or "✦ Open in City 3D"');
          },
          onSyncCoords: (a) => {
            state.lat = a.lat;
            state.lon = a.lon;
            state.anchorLat = a.lat;
            state.anchorLon = a.lon;
            state.placeLabel = a.name || state.placeLabel;
          },
          onSwitchSlicer: (a) => {
            state.lat = a.lat;
            state.lon = a.lon;
            state.anchorLat = a.lat;
            state.anchorLon = a.lon;
            state.placeLabel = a.name || state.placeLabel;
            state.spanMeters = a.size || 600;
            state.zoom = idealZoomForSpan(state.spanMeters);
            spanSlider.value = String(state.spanMeters);
            syncSpanChips();
            updateSelectionReadout();
            setStudioMode('slicer');
          },
        });
      }
      if (!window.location.search.includes('testRun=')) {
        requestAnimationFrame(() => dioramaCtl?.activate(coordsOverride));
      }
    } else {
      dioramaCtl?.setPaused?.(true);
      if (state.useCity3d) slicerC3d.scene?.setPaused?.(false);
      requestAnimationFrame(() => {
        resizeMapCanvas();
        viewer.resize();
      });
    }
  }

  modeDioramaBtn?.addEventListener('click', () => setStudioMode('diorama'));
  modeSlicerBtn?.addEventListener('click', () => setStudioMode('slicer'));
  document.getElementById('m3d-open-diorama-btn')?.addEventListener('click', () => {
    setStudioMode('diorama', {
      name: state.placeLabel,
      lat: state.lat,
      lon: state.lon,
      size: state.spanMeters,
    });
  });

  // Start cleanly in selected studio mode (Diorama for users; Slicer in CI testRun)
  updateSelectionReadout();
  syncHasModelUi();
  if (activeStudioMode === 'slicer') {
    dioramaPane?.classList.add('hidden');
    slicerPane?.classList.remove('hidden');
    modeDioramaBtn?.classList.remove('active');
    modeSlicerBtn?.classList.add('active');
  }

  const onShow = () => {
    if (activeStudioMode === 'diorama') {
      setStudioMode('diorama');
    } else {
      requestAnimationFrame(() => {
        resizeMapCanvas();
        viewer.resize();
      });
    }
  };

  new MutationObserver(() => {
    drawSlippyMap();
    viewer.render();
  }).observe(document.documentElement, { attributes: true, attributeFilter: ['data-theme'] });

  if (typeof ResizeObserver === 'function') {
    let resizeRaf = 0;
    new ResizeObserver(() => {
      if (resizeRaf) return;
      resizeRaf = requestAnimationFrame(() => {
        resizeRaf = 0;
        resizeMapCanvas();
        viewer.resize();
      });
    }).observe(host);
  }
  window.addEventListener('sac-norad:route', (e) => {
    if (e.detail?.route === 'map-3d') {
      onShow();
    } else {
      setSlicerFullscreen(false);
      dioramaCtl?.setPaused?.(true);
      slicerC3d.scene?.setPaused?.(true);
    }
  });

  return { onShow, getState: () => ({ mesh: state.mesh, dioramaPaused: dioramaCtl?.isPaused?.() ?? false }) };
}
