// 3D Map Print Studio (#map-3d) — Interactive Map Picker + WebGL 3D Orbit Viewer + Watertight STL Exporter
// Zero external JS libraries (pure Canvas Slippy Map + WebGL 1.0 Phong Renderer + local Binary STL builder)

import { downloadBlob, ensureJsZip, formatBytes, showToast, trackEvent } from '../utils.js';
import {
  MAP_PRESETS,
  boundsFromCenter,
  buildDemoMapData,
  buildMap3dMesh,
  clamp,
  exportBinaryStl,
  exportHeightmapPng,
  exportMultiColorZip,
  exportWavefrontObj,
  fetchOsmFeatures,
  fetchTerrainGrid,
  heightmapFromImageFile,
  latLonToTileFloat,
  tileFloatToLatLon,
} from './map3dEngine.js';

const MATERIALS = [
  { id: 'topo', label: 'Topo & City', swatch: 'linear-gradient(135deg,#38bdf8,#22c55e,#e2e8f0)', rgb: null },
  { id: 'pla-white', label: 'Matte White PLA', swatch: '#eef0f4', rgb: [0.92, 0.93, 0.95] },
  { id: 'terracotta', label: 'Terracotta', swatch: '#d97757', rgb: [0.85, 0.47, 0.35] },
  { id: 'slate', label: 'Space Gray', swatch: '#64748b', rgb: [0.44, 0.49, 0.56] },
  { id: 'mint', label: 'Mint Resin', swatch: '#34d399', rgb: [0.34, 0.78, 0.64] },
];

function isDarkTheme() {
  return document.documentElement.getAttribute('data-theme') === 'dark';
}

function buildStudioHtml() {
  const presetHtml = MAP_PRESETS.map((p) => (
    `<button type="button" class="m3d-preset-chip" data-m3d-preset="${p.id}" title="${p.hint}">${p.name}</button>`
  )).join('');

  const matHtml = MATERIALS.map((m, idx) => (
    `<button type="button" class="m3d-mat-swatch${idx === 0 ? ' active' : ''}" data-m3d-mat="${m.id}" title="${m.label}" style="background:${m.swatch};"></button>`
  )).join('');

  return `
<div class="m3d-shell">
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
      <div class="m3d-attrib">© OpenStreetMap · Esri · AWS Terrain</div>
    </div>

    <div class="m3d-span-bar">
      <div class="m3d-slider-head">
        <label for="m3d-span-slider">Selected Map Area</label>
        <strong id="m3d-span-val" class="tabular">900 m × 900 m</strong>
      </div>
      <input id="m3d-span-slider" class="range" type="range" min="300" max="16000" step="100" value="900" />
      <div class="m3d-span-foot">
        <span id="m3d-layer-hint" class="m3d-hint">≤ 3.6 km includes exact 3D buildings + full streets + water. Wider areas focus on terrain + water + highways.</span>
        <button type="button" id="m3d-generate-btn" class="btn btn-primary btn-sm">Generate 3D Model</button>
      </div>
    </div>
  </div>

  <!-- Right Column: Hardware-Accelerated 3D Orbit Preview & Print Controls -->
  <div class="panel-elevated m3d-preview-col">
    <div id="m3d-gl-stage" class="m3d-gl-stage">
      <canvas id="m3d-gl-canvas" class="m3d-gl-canvas"></canvas>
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
          <button type="button" id="m3d-reset-cam" class="m3d-mini-btn" title="Reset 3D camera">↺</button>
        </div>
      </div>
      <div id="m3d-gl-hint" class="m3d-gl-hint hidden">Drag to orbit · Scroll to zoom</div>
    </div>

    <div id="m3d-stats-strip" class="m3d-stats-grid tabular">
      <div class="m3d-stat-card"><span class="m3d-stat-lbl">Dimensions</span><strong id="m3d-stat-size">—</strong></div>
      <div class="m3d-stat-card"><span class="m3d-stat-lbl">Mesh / STL</span><strong id="m3d-stat-tris">—</strong></div>
      <div class="m3d-stat-card"><span class="m3d-stat-lbl">Est. PLA</span><strong id="m3d-stat-pla">—</strong></div>
      <div class="m3d-stat-card"><span class="m3d-stat-lbl">Features</span><strong id="m3d-stat-feat">—</strong></div>
    </div>

    <div class="m3d-controls-card">
      <div class="m3d-shape-bar">
        <div class="m3d-seg" role="group" aria-label="Tile shape">
          <button type="button" class="m3d-seg-btn active" data-m3d-shape="square">▢ Square</button>
          <button type="button" class="m3d-seg-btn" data-m3d-shape="circle">◯ Circle</button>
          <button type="button" class="m3d-seg-btn" data-m3d-shape="hexagon">⬡ Hexagon</button>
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
          <label class="m3d-pill-toggle"><input id="m3d-opt-water" type="checkbox" checked /><span>Carve Water</span></label>
          <label class="m3d-pill-toggle"><input id="m3d-opt-frame" type="checkbox" /><span>Museum Border</span></label>
        </div>
        <div class="m3d-inline-selects">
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
    </div>

    <div class="m3d-export-bar">
      <div class="m3d-export-primary">
        <button type="button" id="m3d-dl-stl" class="btn btn-primary" disabled>Download .STL</button>
        <button type="button" id="m3d-dl-ams" class="btn btn-secondary btn-sm" disabled title="Download aligned per-layer STLs (Terrain, Buildings, Water, Roads) in one ZIP for Bambu AMS / Prusa MMU multi-color printing">🎨 Multi-Color .ZIP</button>
      </div>
      <div class="m3d-export-secondary">
        <button type="button" id="m3d-dl-obj" class="btn btn-ghost btn-sm" disabled>.OBJ</button>
        <button type="button" id="m3d-dl-png" class="btn btn-ghost btn-sm" disabled>Heightmap .PNG</button>
      </div>
    </div>

    <p class="m3d-footnote">
      Watertight manifold solid ready for Bambu Studio, PrusaSlicer, Cura &amp; OrcaSlicer. Map tiles &amp; elevation load from OpenStreetMap / AWS Open Data; all 3D geometry &amp; STL encoding run 100% locally in your browser.
    </p>
  </div>
</div>`;
}

// =========================================================================
// Pure WebGL 1.0 Shaded 3D Orbit Viewer (with Canvas2D fallback for software/CI)
// =========================================================================
function createOrbitViewer(canvas) {
  let gl = null;
  try {
    gl = canvas.getContext('webgl', { antialias: true, preserveDrawingBuffer: false })
      || canvas.getContext('experimental-webgl', { antialias: true });
  } catch {
    gl = null;
  }

  let yaw = -0.62;
  let pitch = 0.72;
  let distScale = 1.65;
  let materialId = 'topo';
  let currentMesh = null;

  // WebGL resources
  let prog = null;
  let posBuf = null;
  let normBuf = null;
  let colBuf = null;
  let vertCount = 0;
  let locs = {};

  if (gl) {
    const vsSrc = `
      attribute vec3 aPos;
      attribute vec3 aNorm;
      attribute vec3 aCol;
      uniform mat4 uMvp;
      uniform mat3 uNormMat;
      varying vec3 vNorm;
      varying vec3 vCol;
      void main() {
        vNorm = normalize(uNormMat * aNorm);
        vCol = aCol;
        gl_Position = uMvp * vec4(aPos, 1.0);
      }
    `;
    const fsSrc = `
      precision mediump float;
      varying vec3 vNorm;
      varying vec3 vCol;
      uniform vec3 uFlatColor;
      uniform float uUseVertexColor;
      void main() {
        vec3 n = normalize(vNorm);
        vec3 base = mix(uFlatColor, vCol, uUseVertexColor);
        vec3 keyDir = normalize(vec3(0.55, 0.72, 0.85));
        vec3 rimDir = normalize(vec3(-0.65, -0.40, 0.55));
        float diff = max(dot(n, keyDir), 0.0);
        float rim = max(dot(n, rimDir), 0.0) * 0.28;
        float hemi = 0.24 + 0.16 * clamp(n.z * 0.5 + 0.5, 0.0, 1.0);
        vec3 lit = base * (hemi + diff * 0.74 + rim);
        gl_FragColor = vec4(clamp(lit, 0.0, 1.0), 1.0);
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
        };
      } else {
        gl = null;
      }
    } else {
      gl = null;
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

  function render() {
    if (!currentMesh) return;
    if (!gl || !prog) {
      renderFallback2d();
      return;
    }
    const W = canvas.width;
    const H = canvas.height;
    if (W < 4 || H < 4) return;

    const dark = isDarkTheme();
    gl.viewport(0, 0, W, H);
    gl.enable(gl.DEPTH_TEST);
    gl.enable(gl.CULL_FACE);
    gl.cullFace(gl.BACK);
    if (dark) gl.clearColor(0.055, 0.062, 0.088, 1);
    else gl.clearColor(0.925, 0.942, 0.968, 1);
    gl.clear(gl.COLOR_BUFFER_BIT | gl.DEPTH_BUFFER_BIT);

    const s = currentMesh.stats.widthMm;
    const h = currentMesh.stats.heightMm;
    const target = [s * 0.5, s * 0.5, h * 0.35];
    const radius = s * distScale;
    const eye = [
      target[0] + radius * Math.cos(pitch) * Math.sin(yaw),
      target[1] - radius * Math.cos(pitch) * Math.cos(yaw),
      target[2] + radius * Math.sin(pitch),
    ];

    const proj = perspective(38 * Math.PI / 180, W / H, s * 0.05, s * 14);
    const view = lookAt(eye, target, [0, 0, 1]);
    const mvp = mul4(proj, view);

    gl.useProgram(prog);
    gl.uniformMatrix4fv(locs.uMvp, false, mvp);
    gl.uniformMatrix3fv(locs.uNormMat, false, new Float32Array([1, 0, 0, 0, 1, 0, 0, 0, 1]));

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

  return {
    setMesh,
    resize,
    render,
    setMaterial(id) { materialId = id; render(); },
    resetCamera() { yaw = -0.62; pitch = 0.72; distScale = 1.65; render(); },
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

  const mapStage = document.getElementById('m3d-map-stage');
  const mapCanvas = document.getElementById('m3d-map-canvas');
  const mctx = mapCanvas.getContext('2d');
  const glCanvas = document.getElementById('m3d-gl-canvas');
  const viewer = createOrbitViewer(glCanvas);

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
  const loaderEl = document.getElementById('m3d-loader');
  const loaderMsg = document.getElementById('m3d-loader-msg');

  function setLoading(active, msg = '') {
    if (loaderEl) loaderEl.classList.toggle('hidden', !active);
    if (loaderMsg && msg) loaderMsg.textContent = msg;
    if (active && emptyEl) emptyEl.classList.add('hidden');
  }

  function syncHasModelUi() {
    const ready = Boolean(state.mesh);
    if (emptyEl) emptyEl.classList.toggle('hidden', ready || state.busy);
    if (glTopEl) glTopEl.classList.toggle('hidden', !ready);
    if (glHintEl) glHintEl.classList.toggle('hidden', !ready);
    dlStlBtn.disabled = !ready;
    dlAmsBtn.disabled = !ready;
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
  const optWater = document.getElementById('m3d-opt-water');
  const optFrame = document.getElementById('m3d-opt-frame');
  const roadModeSel = document.getElementById('m3d-road-mode');
  const gridResSel = document.getElementById('m3d-grid-res');

  const statSize = document.getElementById('m3d-stat-size');
  const statTris = document.getElementById('m3d-stat-tris');
  const statPla = document.getElementById('m3d-stat-pla');
  const statFeat = document.getElementById('m3d-stat-feat');

  const dlStlBtn = document.getElementById('m3d-dl-stl');
  const dlAmsBtn = document.getElementById('m3d-dl-ams');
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
    const layers = state.spanMeters <= 3600
      ? 'Terrain + 3D Buildings + Streets + Water'
      : 'Terrain + Water + Major Highways';
    scalePill.textContent = `${spanTxt} · ${layers}`;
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
    state.placeLabel = `${state.lat.toFixed(3)}_${state.lon.toFixed(3)}`;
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
      if (state.rawData) rebuildMeshFromCurrentData();
    });
  });

  host.querySelectorAll('[data-m3d-mm]').forEach((btn) => {
    btn.addEventListener('click', () => {
      const mm = Number(btn.dataset.m3dMm) || 120;
      printSizeIn.value = String(mm);
      printSizeVal.textContent = `${mm} mm`;
      host.querySelectorAll('[data-m3d-mm]').forEach((b) => b.classList.toggle('active', b === btn));
      if (state.rawData) rebuildMeshFromCurrentData();
    });
  });

  // Rebuild 3D mesh instantaneously from current rawData + sliders (zero network calls!)
  function rebuildMeshFromCurrentData() {
    if (!state.rawData) return;
    const opts = {
      shape: state.shape,
      printSizeMm: Number(printSizeIn.value) || 120,
      baseThickMm: Number(baseThickIn.value) || 3.5,
      terrainExag: Number(terrainExagIn.value) || 1.6,
      buildingScale: Number(bldgScaleIn.value) || 1.3,
      includeBuildings: optBuildings.checked,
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
    statFeat.textContent = `${st.buildingCount} bldgs · ${st.roadCount} roads`;
    syncHasModelUi();
  }

  // Live map data fetch -> watertight 3D mesh
  async function generateFromLiveMap() {
    if (state.busy) return;
    state.busy = true;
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

  generateBtn.addEventListener('click', generateFromLiveMap);
  document.getElementById('m3d-empty-gen')?.addEventListener('click', generateFromLiveMap);
  document.getElementById('m3d-demo-btn')?.addEventListener('click', () => {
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

  [optBuildings, optWater, optFrame, roadModeSel].forEach((el) => {
    el.addEventListener('change', rebuildMeshFromCurrentData);
  });

  // Preview filament swatches & camera reset
  host.querySelectorAll('[data-m3d-mat]').forEach((btn) => {
    btn.addEventListener('click', () => {
      host.querySelectorAll('[data-m3d-mat]').forEach((b) => b.classList.toggle('active', b === btn));
      viewer.setMaterial(btn.dataset.m3dMat);
    });
  });
  document.getElementById('m3d-reset-cam').addEventListener('click', () => viewer.resetCamera());

  // Export Downloads (.STL, .OBJ, Heightmap .PNG)
  const slugName = () => (state.placeLabel || 'map').toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '') || 'map';

  dlStlBtn.addEventListener('click', () => {
    if (!state.mesh) return;
    const blob = exportBinaryStl(state.mesh, `Sac-Norad 3D Map: ${state.placeLabel}`);
    downloadBlob(blob, `sac-norad-3d-${slugName()}-${state.shape}.stl`);
    showToast(`Downloaded watertight .STL (${formatBytes(blob.size)})`);
    trackEvent('map3d_export_stl', { shape: state.shape, tris: state.mesh.stats.triangles });
  });

  dlAmsBtn.addEventListener('click', async () => {
    if (!state.mesh) return;
    dlAmsBtn.disabled = true;
    const prevTxt = dlAmsBtn.textContent;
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
      dlAmsBtn.textContent = prevTxt;
    }
  });

  dlObjBtn.addEventListener('click', () => {
    if (!state.mesh) return;
    const blob = exportWavefrontObj(state.mesh, `sac_norad_${slugName()}`);
    downloadBlob(blob, `sac-norad-3d-${slugName()}.obj`);
    showToast(`Downloaded .OBJ (${formatBytes(blob.size)})`);
    trackEvent('map3d_export_obj');
  });

  dlPngBtn.addEventListener('click', async () => {
    if (!state.mesh) return;
    const blob = await exportHeightmapPng(state.mesh);
    if (blob) {
      downloadBlob(blob, `sac-norad-heightmap-${slugName()}.png`);
      showToast('Downloaded grayscale heightmap .PNG');
    }
  });

  // Start cleanly in calm empty state prompting user to frame a map area & click Generate
  updateSelectionReadout();
  syncHasModelUi();

  const onShow = () => {
    requestAnimationFrame(() => {
      resizeMapCanvas();
      viewer.resize();
    });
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
    if (e.detail?.route === 'map-3d') onShow();
  });

  return { onShow, getState: () => ({ mesh: state.mesh }) };
}
