// QR Art & Doodle Studio — Interactive Creative QR Code Painter + Real-Time jsQR Scanner Verifier
// Powered by Sac-Norad's ISO/IEC 18004 GF(2) Gauss-Jordan Reed-Solomon (qart) engine.
// 100% browser-local: paint organic splatters, draw characters, upload logos/photos, and verify live scannability.

import { downloadBlob, ensureJsQr, showToast, trackEvent } from '../utils.js';
import { ROLE, inspectRenderedQr, solveQartMatrix } from './qrArtEngine.js?v=154';
import {
  buildNoteTextMask,
  drawGhostLightboxStencil,
  drawRebaneTargetOverlay,
  paintHandwrittenNoteBase,
  renderDoodleAnimFrame,
  renderDoodleNoteQr,
  renderTraceDoodleQr,
} from './qrDoodleRenderer.js?v=154';

const DEFAULT_DOODLE_NOTE = 'Hi!\nsac-norad.net';

const DOODLE_NOTE_PRESETS = [
  { id: 'website', label: 'Website', text: 'Hi!\nsac-norad.net', vibe: 'mascot' },
  { id: 'epic', label: 'Full Note', text: 'Hi!\ncheck out my\nsac-norad.net', vibe: 'clean' },
  { id: 'wifi', label: 'Wi-Fi', text: 'Welcome!\nGuest Wi-Fi', vibe: 'stickers' },
  { id: 'gift', label: 'Surprise', text: 'Happy Day!\nOpen me!', vibe: 'mascot' },
];

const CANVAS_RES = 1024;
const QUIET = 4;

const PALETTES = {
  rgb: {
    label: 'RGB Paint',
    tl: '#c62828', // crimson
    tr: '#1d4ed8', // cobalt
    bl: '#1b7a43', // forest green
    br: '#1b7a43', // alignment cyclops green
    ink: '#141416',
    bg: '#ffffff',
  },
  mono: {
    label: 'Carbon Ink',
    tl: '#141416',
    tr: '#141416',
    bl: '#141416',
    br: '#141416',
    ink: '#141416',
    bg: '#ffffff',
  },
  sunset: {
    label: 'Sunset Pop',
    tl: '#b91c1c',
    tr: '#3730a3',
    bl: '#0f766e',
    br: '#9d174d',
    ink: '#1c1917',
    bg: '#fffdf9',
  },
  berry: {
    label: 'Neon Berry',
    tl: '#be185d',
    tr: '#1d4ed8',
    bl: '#047857',
    br: '#6d28d9',
    ink: '#18181b',
    bg: '#ffffff',
  },
  ocean: {
    label: 'Deep Ocean',
    tl: '#0f172a',
    tr: '#0369a1',
    bl: '#0f766e',
    br: '#1e3a8a',
    ink: '#0f172a',
    bg: '#ffffff',
  },
};

const BRUSH_COLORS = [
  { id: 'black', label: 'Ink Black', hex: '#141416' },
  { id: 'red', label: 'Crimson', hex: '#c62828' },
  { id: 'blue', label: 'Cobalt', hex: '#1d4ed8' },
  { id: 'green', label: 'Emerald', hex: '#1b7a43' },
  { id: 'purple', label: 'Violet', hex: '#6d28d9' },
  { id: 'white', label: 'White Paint', hex: '#ffffff' },
];

// Deterministic fast hash for repeatable organic splatter & wobble per (r, c, seed)
function hash2(r, c, salt = 0) {
  let n = Math.imul(r * 374761393 + c * 668265263 + salt * 2147483647, 1274126177);
  n = (n ^ (n >>> 13)) >>> 0;
  return (n & 0xffff) / 65535;
}

function zoneColor(r, c, size, pal) {
  const half = size / 2;
  if (r < 8 && c < 8) return pal.tl;
  if (r < 8 && c >= size - 8) return pal.tr;
  if (r >= size - 8 && c < 8) return pal.bl;
  if (r >= size - 9 && c >= size - 9) return pal.br;
  // Soft organic quadrant bias for paint splatters
  const jitterR = (hash2(r, c, 11) - 0.5) * 4.5;
  const jitterC = (hash2(r, c, 19) - 0.5) * 4.5;
  const rr = r + jitterR;
  const cc = c + jitterC;
  if (rr < half && cc < half) return pal.tl;
  if (rr < half && cc >= half) return pal.tr;
  if (rr >= half && cc < half) return pal.bl;
  return pal.br;
}

/** Paint a cute painter cyclops character onto the doodle canvas in normalized grid coords. */
function drawCyclopsCharacter(ctx, cx, cy, unit, { bodyColor = '#141416', brushColor = '#c62828', brushSide = -1, hasPalette = false, wink = false } = {}) {
  ctx.save();
  ctx.translate(cx, cy);

  // Thin white sticker outline halo so character pops cleanly against splatters
  const drawBodyPath = (pad = 0) => {
    // 3 crown tufts
    const tufts = [
      { ang: -0.34, len: 2.35 * unit, rx: 0.42 * unit },
      { ang: -0.02, len: 2.65 * unit, rx: 0.45 * unit },
      { ang: 0.30, len: 2.25 * unit, rx: 0.40 * unit },
    ];
    for (const t of tufts) {
      ctx.save();
      ctx.rotate(t.ang);
      ctx.beginPath();
      ctx.ellipse(0, -1.55 * unit - t.len * 0.42, t.rx + pad, t.len * 0.56 + pad, 0, 0, Math.PI * 2);
      ctx.fill();
      ctx.restore();
    }
    // Round torso
    ctx.beginPath();
    ctx.arc(0, 0, 1.95 * unit + pad, 0, Math.PI * 2);
    ctx.fill();
  };

  // White halo
  ctx.fillStyle = '#ffffff';
  drawBodyPath(0.32 * unit);

  // Arms & legs
  ctx.strokeStyle = bodyColor;
  ctx.lineWidth = 0.34 * unit;
  ctx.lineCap = 'round';
  ctx.lineJoin = 'round';

  // Legs
  ctx.beginPath();
  ctx.moveTo(-0.72 * unit, 1.75 * unit);
  ctx.lineTo(-0.78 * unit, 2.65 * unit);
  ctx.lineTo(-1.25 * unit, 2.65 * unit);
  ctx.moveTo(0.72 * unit, 1.75 * unit);
  ctx.lineTo(0.78 * unit, 2.65 * unit);
  ctx.lineTo(1.25 * unit, 2.65 * unit);
  ctx.stroke();

  // Paintbrush arm
  const handX = brushSide * 2.55 * unit;
  const handY = -0.35 * unit;
  ctx.beginPath();
  ctx.moveTo(brushSide * 1.6 * unit, 0.25 * unit);
  ctx.quadraticCurveTo(brushSide * 2.2 * unit, 0.25 * unit, handX, handY);
  ctx.stroke();

  // Opposite arm (waving or holding mini painter palette)
  const opp = -brushSide;
  ctx.beginPath();
  ctx.moveTo(opp * 1.65 * unit, 0.25 * unit);
  ctx.quadraticCurveTo(opp * 2.15 * unit, 0.45 * unit, opp * 2.45 * unit, hasPalette ? 0.65 * unit : -0.15 * unit);
  ctx.stroke();

  if (hasPalette) {
    ctx.fillStyle = bodyColor;
    ctx.beginPath();
    ctx.ellipse(opp * 2.6 * unit, 0.85 * unit, 0.72 * unit, 0.55 * unit, 0.25, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = '#ffffff';
    ctx.beginPath();
    ctx.arc(opp * 2.45 * unit, 0.88 * unit, 0.16 * unit, 0, Math.PI * 2);
    ctx.arc(opp * 2.82 * unit, 0.72 * unit, 0.13 * unit, 0, Math.PI * 2);
    ctx.fill();
  }

  // Paintbrush handle + colored bristle tip
  const tipX = handX + brushSide * 0.45 * unit;
  const tipY = handY - 1.55 * unit;
  ctx.strokeStyle = '#7c4a2d';
  ctx.lineWidth = 0.24 * unit;
  ctx.beginPath();
  ctx.moveTo(handX - brushSide * 0.15 * unit, handY + 0.5 * unit);
  ctx.lineTo(tipX, tipY);
  ctx.stroke();
  ctx.fillStyle = brushColor;
  ctx.beginPath();
  ctx.ellipse(tipX, tipY - 0.38 * unit, 0.44 * unit, 0.56 * unit, brushSide * 0.2, 0, Math.PI * 2);
  ctx.fill();

  // Dark body & tufts
  ctx.fillStyle = bodyColor;
  drawBodyPath(0);

  // Giant expressive white cyclops eye + dark pupil
  ctx.fillStyle = '#ffffff';
  ctx.beginPath();
  ctx.arc(0, 0.12 * unit, 1.28 * unit, 0, Math.PI * 2);
  ctx.fill();

  if (wink) {
    // Half-closed sleepy/cool eyelid
    ctx.fillStyle = bodyColor;
    ctx.beginPath();
    ctx.arc(0, 0.12 * unit, 1.32 * unit, Math.PI * 1.05, Math.PI * 1.95);
    ctx.closePath();
    ctx.fill();
  }
  ctx.fillStyle = bodyColor;
  ctx.beginPath();
  ctx.arc(brushSide * 0.22 * unit, 0.22 * unit, 0.62 * unit, 0, Math.PI * 2);
  ctx.fill();

  ctx.restore();
}

/** Paint a small green alignment-eye cyclops right on top of the bottom-right 5x5 alignment pattern! */
function drawAlignmentCyclops(ctx, cx, cy, cell, color) {
  ctx.save();
  ctx.translate(cx, cy);
  ctx.fillStyle = color;
  // 3 cute mini tufts above alignment pattern (outside critical top edge, soft organic)
  for (const [dx, dy, ang] of [[-0.95, -2.55, -0.32], [0, -2.85, 0], [0.95, -2.55, 0.32]]) {
    ctx.save();
    ctx.translate(dx * cell, dy * cell);
    ctx.rotate(ang);
    ctx.beginPath();
    ctx.ellipse(0, 0, 0.42 * cell, 0.95 * cell, 0, 0, Math.PI * 2);
    ctx.fill();
    ctx.restore();
  }
  // Tiny arms & feet sticking out cleanly from the 5x5 alignment ring
  ctx.strokeStyle = color;
  ctx.lineWidth = 0.45 * cell;
  ctx.lineCap = 'round';
  ctx.beginPath();
  ctx.moveTo(-2.15 * cell, 0.3 * cell);
  ctx.lineTo(-2.9 * cell, -0.35 * cell);
  ctx.moveTo(2.15 * cell, 0.3 * cell);
  ctx.lineTo(2.9 * cell, -0.35 * cell);
  ctx.moveTo(-0.9 * cell, 2.15 * cell);
  ctx.lineTo(-0.95 * cell, 2.9 * cell);
  ctx.moveTo(0.9 * cell, 2.15 * cell);
  ctx.lineTo(0.95 * cell, 2.9 * cell);
  ctx.stroke();

  // Exact 5x5 alignment pattern disguised as a cyclops body + white sclera + dark pupil!
  ctx.beginPath();
  ctx.arc(0, 0, 2.48 * cell, 0, Math.PI * 2);
  ctx.fill();
  ctx.fillStyle = '#ffffff';
  ctx.beginPath();
  ctx.arc(0, 0, 1.56 * cell, 0, Math.PI * 2);
  ctx.fill();
  ctx.fillStyle = color;
  ctx.beginPath();
  ctx.arc(0, 0, 0.68 * cell, 0, Math.PI * 2);
  ctx.fill();
  ctx.restore();
}

export function mountQrArtStudio(stageHost, controlsHost, { getExternalPayload } = {}) {
  if (!stageHost || !controlsHost) return null;

  // --- Stage HTML (Left column: interactive doodle canvas + live scan badge + toolbar) ---
  stageHost.innerHTML = `
<div class="qra-stage-wrap">
  <div class="qra-canvas-frame">
    <canvas id="qra-canvas" class="qra-canvas" width="${CANVAS_RES}" height="${CANVAS_RES}" aria-label="Interactive QR Art drawing canvas"></canvas>
  </div>

  <div class="qra-scan-row">
    <div id="qra-scan-badge" class="qra-scan-badge is-checking" role="status" aria-live="polite">
      <span class="qra-scan-dot" aria-hidden="true"></span>
      <span id="qra-scan-text">Verifying scannability…</span>
    </div>
    <button type="button" id="qra-heal-btn" class="btn btn-secondary btn-sm qra-heal-btn" title="Gently re-pin minimal sample dots so every phone camera scans cleanly">✦ Auto-Heal</button>
  </div>

  <div class="qra-quick-bar">
    <div class="qra-tool-group" role="group" aria-label="Drawing tool">
      <button type="button" class="qra-tool-btn active" data-qra-tool="brush" title="Paint dark or colored art directly on the QR code">Brush</button>
      <button type="button" class="qra-tool-btn" data-qra-tool="white" title="Paint white eyes, text, or openings">White</button>
      <button type="button" class="qra-tool-btn" data-qra-tool="erase" title="Erase doodle strokes back to pure QR modules">Eraser</button>
    </div>

    <div class="qra-brush-colors" aria-label="Brush ink color">
      ${BRUSH_COLORS.map((c, i) => `<button type="button" class="qra-color-dot${i === 0 ? ' active' : ''}${c.hex === '#ffffff' ? ' is-white' : ''}" data-qra-ink="${c.hex}" style="background:${c.hex};" title="${c.label}" aria-label="${c.label}"></button>`).join('')}
    </div>

    <div class="qra-mini-acts">
      <button type="button" id="qra-undo" class="btn btn-ghost btn-sm" title="Undo stroke (Ctrl+Z)" disabled>Undo</button>
      <button type="button" id="qra-redo" class="btn btn-ghost btn-sm" title="Redo stroke (Ctrl+Y)" disabled>Redo</button>
      <button type="button" id="qra-clear" class="btn btn-ghost btn-sm" title="Clear all doodle strokes & uploaded image">Clear</button>
    </div>
  </div>

  <div class="qra-meta-line tabular">
    <span id="qra-meta-info">V4 · 33×33 · Mask 0 · 0% errors</span>
    <label class="qra-guide-toggle"><input id="qra-show-guides" type="checkbox" /><span>Show sample dots</span></label>
  </div>
</div>`;

  // --- Controls HTML (Right column: Apple HIG inspector) ---
  controlsHost.innerHTML = `
<div class="qra-controls">
  <div class="field">
    <label class="field-label" for="qra-url">URL or Text</label>
    <input id="qra-url" class="input" type="text" value="https://sac-norad.net" placeholder="https://example.com" />
  </div>

  <div class="field">
    <span class="field-label">Art Style</span>
    <div class="qra-chip-grid" role="group" aria-label="QR visual style">
      <button type="button" class="qra-chip" data-qra-style="trace">✏ Trace &amp; Doodle</button>
      <button type="button" class="qra-chip" data-qra-style="doodle">✍ Text Doodle</button>
      <button type="button" class="qra-chip active" data-qra-style="splatter">Paint Splatter</button>
      <button type="button" class="qra-chip" data-qra-style="ink">Hand Ink</button>
      <button type="button" class="qra-chip" data-qra-style="liquid">Liquid Goo</button>
      <button type="button" class="qra-chip" data-qra-style="dots">Playful Dots</button>
      <button type="button" class="qra-chip" data-qra-style="pixel">Pixel qart</button>
    </div>
  </div>

  <div id="qra-trace-box" class="field qra-note-box hidden">
    <div class="qra-slider-head">
      <span class="field-label" style="margin:0;">Connect-the-Dots Canvas</span>
      <span id="qra-trace-progress" class="qra-trace-pill tabular">0 / 0 dots</span>
    </div>
    <div class="qra-trace-legend">
      <span><i class="qra-leg-dark"></i>Draw ink over</span>
      <span><i class="qra-leg-light"></i>Keep white</span>
      <span><i class="qra-leg-done"></i>Hit!</span>
    </div>
    <div class="qra-trace-mask-row">
      <span class="qra-trace-sub">Dot Pattern</span>
      <div class="qra-mask-pills" role="group" aria-label="QR mask pattern">
        <button type="button" class="qra-chip qra-chip-xs active" data-qra-mask="-1">Auto</button>
        ${[0, 1, 2, 3, 4, 5, 6, 7].map((m) => `<button type="button" class="qra-chip qra-chip-xs" data-qra-mask="${m}">${m}</button>`).join('')}
      </div>
    </div>
    <div class="field" style="margin:0;">
      <label class="qra-trace-sub" for="qra-ghost-text">Optional Tracing Lightbox (never exports)</label>
      <textarea id="qra-ghost-text" class="input qra-note-textarea qra-ghost-ta" rows="2" placeholder="Faint text to trace over (e.g. Hi!&#10;sac-norad.net)"></textarea>
      <div class="qra-ghost-row">
        <label class="btn btn-secondary btn-sm qra-ghost-img-btn">
          <span>⬆ Trace Reference Image</span>
          <input id="qra-ghost-img" type="file" accept="image/*" class="hidden" />
        </label>
        <button type="button" id="qra-ghost-clear" class="btn btn-ghost btn-sm hidden" title="Remove reference image">Clear Ref</button>
      </div>
    </div>
    <button type="button" id="qra-trace-autofill" class="btn btn-primary btn-sm" style="width:100%;">✨ Auto-Doodle Remaining Dots</button>
    <div class="toggle-row" style="margin-top:2px;">
      <span style="font-size:12px;">Rounded Sticker Finders</span>
      <label class="switch">
        <input id="qra-trace-rounded" type="checkbox" />
        <span class="switch-slider"></span>
      </label>
    </div>
    <span class="qra-note-hint">Draw by hand across the dark boxes — or hit <strong>Auto-Doodle Remaining Dots</strong> to watch it randomly sketch playful strokes through every remaining dot!</span>
  </div>

  <div id="qra-doodle-note-box" class="field qra-note-box hidden">
    <div class="qra-slider-head">
      <label class="field-label" for="qra-note-text" style="margin:0;">Type Note → Auto-Doodles Itself</label>
      <button type="button" id="qra-replay-doodle" class="btn btn-ghost btn-sm qra-shuffle-btn" title="Watch the pen doodle your QR code again">▶ Replay</button>
    </div>
    <div class="qra-chip-grid" role="group" aria-label="Doodle look">
      <button type="button" class="qra-chip qra-chip-xs active" data-qra-vibe="mascot">🐾 Mascot Art</button>
      <button type="button" class="qra-chip qra-chip-xs" data-qra-vibe="stickers">✨ Cute Stickers</button>
      <button type="button" class="qra-chip qra-chip-xs" data-qra-vibe="clean">✍ Clean Note</button>
    </div>
    <textarea id="qra-note-text" class="input qra-note-textarea" rows="3" placeholder="Hi!&#10;sac-norad.net">${DEFAULT_DOODLE_NOTE}</textarea>
    <div class="qra-doodle-cta-row">
      <button type="button" id="qra-shuffle-doodle" class="btn btn-primary btn-sm" style="flex:1;" title="Randomly sketch a brand-new set of doodles through all the QR dots">🎲 Auto-Doodle (New Random)</button>
    </div>
    <div class="qra-note-presets" role="group" aria-label="Quick note presets">
      ${DOODLE_NOTE_PRESETS.map((p) => `<button type="button" class="qra-chip qra-chip-xs" data-qra-note-preset="${p.id}">${p.label}</button>`).join('')}
    </div>
    <span class="qra-note-hint">Just type your message — Sac-Norad writes it in hand-drawn marker and randomly doodles wavy arrows, hearts, stars &amp; sparkles through all remaining dots!</span>
  </div>

  <div class="field">
    <span class="field-label">Color Palette</span>
    <div class="qra-palette-row" role="group" aria-label="Color palette">
      ${Object.entries(PALETTES).map(([id, p], i) => `
        <button type="button" class="qra-pal-btn${i === 0 ? ' active' : ''}" data-qra-pal="${id}" title="${p.label}">
          <span class="qra-pal-tri" style="background:linear-gradient(135deg,${p.tl} 0%,${p.tr} 50%,${p.bl} 100%);"></span>
          <span>${p.label}</span>
        </button>`).join('')}
    </div>
  </div>

  <div id="qra-starter-field" class="field">
    <span class="field-label">Starter Artwork &amp; Photo</span>
    <div class="qra-chip-grid" role="group" aria-label="Starter doodle artwork">
      <button type="button" class="qra-chip active" data-qra-tpl="cyclops">Paint Cyclops</button>
      <button type="button" class="qra-chip" data-qra-tpl="heart">Heart</button>
      <button type="button" class="qra-chip" data-qra-tpl="smiley">Smiley</button>
      <button type="button" class="qra-chip" data-qra-tpl="hi">“HI!” Bubble</button>
      <button type="button" class="qra-chip" data-qra-tpl="none">Clean Canvas</button>
    </div>
    <label class="btn btn-secondary btn-sm qra-upload-btn">
      <span>⬆ Embed Photo or Logo (qart)</span>
      <input id="qra-img-file" type="file" accept="image/*" class="hidden" />
    </label>
  </div>

  <div class="divider"></div>

  <div class="field">
    <div class="qra-slider-head">
      <label class="field-label" for="qra-brush-size" style="margin:0;">Brush Size</label>
      <strong id="qra-brush-val" class="tabular">3.5</strong>
    </div>
    <input id="qra-brush-size" class="range" type="range" min="0.5" max="10" step="0.1" value="3.5" />
  </div>

  <div class="field">
    <div class="qra-slider-head">
      <label class="field-label" for="qra-version" style="margin:0;">Grid Density (Art Freedom)</label>
      <strong id="qra-version-val" class="tabular">Auto (V4)</strong>
    </div>
    <input id="qra-version" class="range" type="range" min="1" max="7" step="1" value="4" />
  </div>

  <div class="field">
    <div class="toggle-row">
      <span>Morph QR to Art (GF(2) qart)</span>
      <label class="switch">
        <input id="qra-morph" type="checkbox" checked />
        <span class="switch-slider"></span>
      </label>
    </div>
  </div>

  <div class="field">
    <div class="toggle-row">
      <span>Auto-Guard Scannability</span>
      <label class="switch">
        <input id="qra-guard" type="checkbox" checked />
        <span class="switch-slider"></span>
      </label>
    </div>
  </div>

  <div class="divider"></div>

  <div class="qra-exports">
    <button type="button" id="qra-dl-png" class="btn btn-primary" style="width:100%;">Download Art PNG (1024px)</button>
    <div class="qra-export-row2">
      <button type="button" id="qra-copy-img" class="btn btn-secondary btn-sm" style="flex:1;">Copy Image</button>
      <button type="button" id="qra-dl-svg" class="btn btn-secondary btn-sm" style="flex:1;">Download SVG</button>
    </div>
  </div>
</div>`;

  // DOM refs
  const canvas = stageHost.querySelector('#qra-canvas');
  const ctx = canvas.getContext('2d', { willReadFrequently: true });
  const scanBadge = stageHost.querySelector('#qra-scan-badge');
  const scanText = stageHost.querySelector('#qra-scan-text');
  const healBtn = stageHost.querySelector('#qra-heal-btn');
  const undoBtn = stageHost.querySelector('#qra-undo');
  const redoBtn = stageHost.querySelector('#qra-redo');
  const clearBtn = stageHost.querySelector('#qra-clear');
  const metaInfoEl = stageHost.querySelector('#qra-meta-info');
  const showGuidesCb = stageHost.querySelector('#qra-show-guides');

  const urlInput = controlsHost.querySelector('#qra-url');
  const traceBox = controlsHost.querySelector('#qra-trace-box');
  const traceProgressEl = controlsHost.querySelector('#qra-trace-progress');
  const ghostTextarea = controlsHost.querySelector('#qra-ghost-text');
  const ghostImgIn = controlsHost.querySelector('#qra-ghost-img');
  const ghostClearBtn = controlsHost.querySelector('#qra-ghost-clear');
  const traceAutoFillBtn = controlsHost.querySelector('#qra-trace-autofill');
  const traceRoundedCb = controlsHost.querySelector('#qra-trace-rounded');
  const doodleNoteBox = controlsHost.querySelector('#qra-doodle-note-box');
  const noteTextarea = controlsHost.querySelector('#qra-note-text');
  const shuffleDoodleBtn = controlsHost.querySelector('#qra-shuffle-doodle');
  const replayDoodleBtn = controlsHost.querySelector('#qra-replay-doodle');
  const starterField = controlsHost.querySelector('#qra-starter-field');
  const brushSizeIn = controlsHost.querySelector('#qra-brush-size');
  const brushSizeVal = controlsHost.querySelector('#qra-brush-val');
  const versionIn = controlsHost.querySelector('#qra-version');
  const versionVal = controlsHost.querySelector('#qra-version-val');
  const morphCb = controlsHost.querySelector('#qra-morph');
  const guardCb = controlsHost.querySelector('#qra-guard');
  const imgFileIn = controlsHost.querySelector('#qra-img-file');
  const dlPngBtn = controlsHost.querySelector('#qra-dl-png');
  const copyImgBtn = controlsHost.querySelector('#qra-copy-img');
  const dlSvgBtn = controlsHost.querySelector('#qra-dl-svg');

  // Offscreen freehand doodle layer (alpha-transparent RGBA at CANVAS_RES x CANVAS_RES)
  const doodleCanvas = document.createElement('canvas');
  doodleCanvas.width = CANVAS_RES;
  doodleCanvas.height = CANVAS_RES;
  const dctx = doodleCanvas.getContext('2d', { willReadFrequently: true });

  // Offscreen handwritten marker note layer (for 'doodle' Text Doodle style)
  const noteCanvas = document.createElement('canvas');
  noteCanvas.width = CANVAS_RES;
  noteCanvas.height = CANVAS_RES;
  const nctx = noteCanvas.getContext('2d', { willReadFrequently: true });

  // Offscreen clean composite (without guide overlay) for scanner + PNG export
  const exportCanvas = document.createElement('canvas');
  exportCanvas.width = CANVAS_RES;
  exportCanvas.height = CANVAS_RES;
  const ectx = exportCanvas.getContext('2d', { willReadFrequently: true });

  // Downscaled camera-simulation canvas for strict jsQR scan test
  const camCanvas = document.createElement('canvas');
  camCanvas.width = 360;
  camCanvas.height = 360;
  const camCtx = camCanvas.getContext('2d', { willReadFrequently: true });

  // State
  const state = {
    style: 'splatter',
    palette: 'rgb',
    template: 'cyclops',
    doodleNote: DEFAULT_DOODLE_NOTE,
    doodleVibe: 'mascot', // 'mascot' | 'stickers' | 'clean'
    doodleSeed: 1,
    doodleInitDone: false,
    traceInitDone: false,
    traceVersion: 1,
    doodleVersion: 3,
    traceMask: -1, // -1 = Auto best, 0..7 = user-selected pattern
    traceGhostText: '',
    traceGhostImg: null,
    traceRounded: false,
    traceAutoFilled: false,
    lastAnimPlan: null,
    tool: 'brush', // 'brush' | 'white' | 'erase'
    inkHex: '#141416',
    brushSize: 3.5,
    minVersion: 4,
    morphQart: true,
    autoGuard: true,
    showGuides: false,
    uploadedImg: null,
    qrInfo: null,
    lastInspection: null,
    lastScanOk: false,
    lastDecoded: '',
    healLevel: 0, // 0 = autoGuard only, 1 = full explicit Auto-Heal pass
  };

  // Undo / redo history of doodleCanvas ImageData (capped at 20 snapshots)
  const undoStack = [];
  const redoStack = [];
  function pushUndo() {
    undoStack.push(dctx.getImageData(0, 0, CANVAS_RES, CANVAS_RES));
    if (undoStack.length > 20) undoStack.shift();
    redoStack.length = 0;
    syncHistoryButtons();
  }
  function syncHistoryButtons() {
    undoBtn.disabled = undoStack.length === 0;
    redoBtn.disabled = redoStack.length === 0;
  }

  /** Sample the current doodle canvas + handwritten note + uploaded photo into a (target, priority) art map for GF(2) qart solving. */
  function sampleArtTargets(size, { includeNote = false, noteLayout = null } = {}) {
    if (!state.morphQart) return { target: null, priority: null };
    const total = size + QUIET * 2;
    const cell = CANVAS_RES / total;
    const dData = dctx.getImageData(0, 0, CANVAS_RES, CANVAS_RES).data;
    const noteMask = includeNote ? buildNoteTextMask(noteCanvas, size, CANVAS_RES, QUIET, noteLayout) : null;

    // If user uploaded a photo/logo, rasterize it into a temporary canvas at grid-module resolution
    let imgData = null;
    if (state.uploadedImg && !includeNote) {
      const tmp = document.createElement('canvas');
      tmp.width = size;
      tmp.height = size;
      const g = tmp.getContext('2d', { willReadFrequently: true });
      g.fillStyle = '#ffffff';
      g.fillRect(0, 0, size, size);
      const im = state.uploadedImg;
      const scale = Math.min(size / im.width, size / im.height);
      const dw = im.width * scale;
      const dh = im.height * scale;
      g.drawImage(im, (size - dw) / 2, (size - dh) / 2, dw, dh);
      imgData = g.getImageData(0, 0, size, size).data;
    }

    const target = Array.from({ length: size }, () => new Int8Array(size).fill(-1));
    const priority = Array.from({ length: size }, () => new Float32Array(size));
    let any = false;

    for (let r = 0; r < size; r++) {
      for (let c = 0; c < size; c++) {
        const cx = Math.round((c + QUIET + 0.5) * cell);
        const cy = Math.round((r + QUIET + 0.5) * cell);
        const idx = (cy * CANVAS_RES + cx) * 4;
        const alpha = dData[idx + 3] / 255;

        if (alpha > 0.35) {
          const lum = 0.299 * dData[idx] + 0.587 * dData[idx + 1] + 0.114 * dData[idx + 2];
          target[r][c] = lum < 148 ? 1 : 0;
          const distCenter = Math.hypot((r - size / 2) / size, (c - size / 2) / size);
          priority[r][c] = 12.0 + (1 - distCenter) * 3.0;
          any = true;
        } else if (noteMask) {
          // Handwritten Text Doodle mode:
          // 1. Letter & mascot ink strokes get TOP priority (120) -> GF(2) matches dark strokes so zero white holes punch through!
          // 2. Sacred text & mascot breathing zone gets ULTRA-HIGH white priority (90) -> ZERO dots merging onto letters!
          // 3. Outer margins get SPARSITY priority (15) -> forces open paper pure white!
          if (noteMask.onStroke[r][c]) {
            target[r][c] = 1;
            priority[r][c] = 120.0;
          } else if (noteMask.textZone[r][c]) {
            target[r][c] = 0;
            priority[r][c] = 90.0;
          } else {
            target[r][c] = 0;
            priority[r][c] = 15.0;
          }
          any = true;
        } else if (imgData) {
          const pi = (r * size + c) * 4;
          const lum = 0.299 * imgData[pi] + 0.587 * imgData[pi + 1] + 0.114 * imgData[pi + 2];
          target[r][c] = lum < 145 ? 1 : 0;
          const contrast = Math.abs(lum - 145) / 145;
          const distCenter = Math.hypot((r - size / 2) / size, (c - size / 2) / size);
          priority[r][c] = 1.0 + contrast * 4.0 + (1 - distCenter) * 1.5;
          any = true;
        }
      }
    }

    return any ? { target, priority } : { target: null, priority: null };
  }

  /** Stamp one of the built-in starter artworks onto doodleCanvas. */
  function applyTemplate(tplName) {
    state.template = tplName;
    state.uploadedImg = null;
    state.healLevel = 0;
    dctx.clearRect(0, 0, CANVAS_RES, CANVAS_RES);

    const payload = urlInput.value.trim() || 'https://sac-norad.net';
    const previewInfo = solveQartMatrix({ text: payload, ecLevel: 'H', minVersion: state.minVersion });
    const size = previewInfo.size;
    const total = size + QUIET * 2;
    const cell = CANVAS_RES / total;
    const pal = PALETTES[state.palette] || PALETTES.rgb;
    const gx = (col) => (col + QUIET) * cell;
    const gy = (row) => (row + QUIET) * cell;

    if (tplName === 'cyclops') {
      // 3 expressive painter cyclops characters inspired by the viral QR art post!
      // Positioned cleanly across interior zones, leaving all 3 corner finders 100% crisp!
      const u = cell * (size / 27) * 0.92;
      drawCyclopsCharacter(dctx, gx(size * 0.36), gy(size * 0.40), u, {
        bodyColor: pal.ink,
        brushColor: pal.tl,
        brushSide: -1,
        wink: true,
      });
      drawCyclopsCharacter(dctx, gx(size * 0.67), gy(size * 0.39), u, {
        bodyColor: pal.ink,
        brushColor: pal.tr,
        brushSide: 1,
        wink: false,
      });
      drawCyclopsCharacter(dctx, gx(size * 0.49), gy(size * 0.68), u * 1.04, {
        bodyColor: pal.ink,
        brushColor: pal.bl,
        brushSide: 1,
        hasPalette: true,
        wink: false,
      });
    } else if (tplName === 'heart') {
      const cx = CANVAS_RES / 2;
      const cy = CANVAS_RES / 2;
      const s = cell * size * 0.118;
      dctx.save();
      dctx.translate(cx, cy + s * 0.15);
      const heartPath = (scale) => {
        dctx.beginPath();
        dctx.moveTo(0, 1.05 * scale);
        dctx.bezierCurveTo(-1.85 * scale, -0.05 * scale, -1.75 * scale, -1.55 * scale, -0.78 * scale, -1.55 * scale);
        dctx.bezierCurveTo(-0.22 * scale, -1.55 * scale, 0, -1.05 * scale, 0, -0.82 * scale);
        dctx.bezierCurveTo(0, -1.05 * scale, 0.22 * scale, -1.55 * scale, 0.78 * scale, -1.55 * scale);
        dctx.bezierCurveTo(1.75 * scale, -1.55 * scale, 1.85 * scale, -0.05 * scale, 0, 1.05 * scale);
        dctx.closePath();
      };
      dctx.fillStyle = '#ffffff';
      heartPath(s * 1.24);
      dctx.fill();
      dctx.fillStyle = pal.tl === '#141416' ? '#c62828' : pal.tl;
      heartPath(s);
      dctx.fill();
      dctx.restore();
    } else if (tplName === 'smiley') {
      const cx = CANVAS_RES / 2;
      const cy = CANVAS_RES / 2;
      const r = cell * size * 0.15;
      dctx.save();
      dctx.fillStyle = '#ffffff';
      dctx.beginPath();
      dctx.arc(cx, cy, r * 1.22, 0, Math.PI * 2);
      dctx.fill();
      dctx.strokeStyle = pal.ink;
      dctx.lineWidth = r * 0.22;
      dctx.beginPath();
      dctx.arc(cx, cy, r, 0, Math.PI * 2);
      dctx.stroke();
      dctx.fillStyle = pal.ink;
      dctx.beginPath();
      dctx.arc(cx - r * 0.34, cy - r * 0.2, r * 0.14, 0, Math.PI * 2);
      dctx.arc(cx + r * 0.34, cy - r * 0.2, r * 0.14, 0, Math.PI * 2);
      dctx.fill();
      dctx.lineCap = 'round';
      dctx.beginPath();
      dctx.arc(cx, cy + r * 0.05, r * 0.52, 0.22 * Math.PI, 0.78 * Math.PI);
      dctx.stroke();
      dctx.restore();
    } else if (tplName === 'hi') {
      const cx = CANVAS_RES / 2;
      const cy = CANVAS_RES / 2;
      const bw = cell * size * 0.36;
      const bh = cell * size * 0.22;
      dctx.save();
      dctx.fillStyle = '#ffffff';
      dctx.strokeStyle = pal.ink;
      dctx.lineWidth = cell * 0.42;
      dctx.beginPath();
      if (dctx.roundRect) dctx.roundRect(cx - bw / 2, cy - bh / 2, bw, bh, bh * 0.42);
      else dctx.rect(cx - bw / 2, cy - bh / 2, bw, bh);
      dctx.fill();
      dctx.stroke();
      dctx.fillStyle = pal.ink;
      dctx.textAlign = 'center';
      dctx.textBaseline = 'middle';
      dctx.font = `900 ${Math.round(bh * 0.64)}px -apple-system, BlinkMacSystemFont, "Inter", sans-serif`;
      dctx.fillText('HI!', cx, cy + bh * 0.04);
      dctx.restore();
    }

    undoStack.length = 0;
    redoStack.length = 0;
    syncHistoryButtons();
  }

  /** Draw a wobbly hand-painted or crisp finder pattern at grid (r0, c0). */
  function drawFinder(g, r0, c0, cell, color, bg, style, salt) {
    const x0 = (c0 + QUIET) * cell;
    const y0 = (r0 + QUIET) * cell;
    const w7 = 7 * cell;
    const w5 = 5 * cell;
    const w3 = 3 * cell;

    if (style === 'pixel') {
      g.fillStyle = color;
      g.fillRect(x0, y0, w7, w7);
      g.fillStyle = bg;
      g.fillRect(x0 + cell, y0 + cell, w5, w5);
      g.fillStyle = color;
      g.fillRect(x0 + 2 * cell, y0 + 2 * cell, w3, w3);
      return;
    }

    const wobble = style === 'splatter' ? 0.14 * cell : style === 'ink' ? 0.11 * cell : 0.04 * cell;
    const drawWobblyBox = (x, y, w, h, rad, fill) => {
      g.fillStyle = fill;
      if (wobble <= 0.05 * cell) {
        g.beginPath();
        if (g.roundRect) g.roundRect(x, y, w, h, rad);
        else g.rect(x, y, w, h);
        g.fill();
        return;
      }
      // Multi-point gently organic hand-brushed perimeter (keeps centers 100% crisp for scanners!)
      const pts = [];
      const segs = 10;
      const addEdge = (ax, ay, bx, by, eId) => {
        for (let i = 0; i < segs; i++) {
          const t = i / segs;
          const jx = (hash2(salt * 31 + eId, i, 3) - 0.5) * wobble * 2;
          const jy = (hash2(salt * 31 + eId, i, 7) - 0.5) * wobble * 2;
          pts.push([ax + (bx - ax) * t + jx, ay + (by - ay) * t + jy]);
        }
      };
      addEdge(x, y, x + w, y, 0);
      addEdge(x + w, y, x + w, y + h, 1);
      addEdge(x + w, y + h, x, y + h, 2);
      addEdge(x, y + h, x, y, 3);

      g.beginPath();
      for (let i = 0; i < pts.length; i++) {
        const p = pts[i];
        const q = pts[(i + 1) % pts.length];
        const mx = (p[0] + q[0]) / 2;
        const my = (p[1] + q[1]) / 2;
        if (i === 0) g.moveTo(mx, my);
        else g.quadraticCurveTo(p[0], p[1], mx, my);
      }
      g.closePath();
      g.fill();
    };

    drawWobblyBox(x0 - wobble * 0.3, y0 - wobble * 0.3, w7 + wobble * 0.6, w7 + wobble * 0.6, cell * 0.65, color);
    drawWobblyBox(x0 + cell, y0 + cell, w5, w5, cell * 0.45, bg);
    drawWobblyBox(x0 + 2 * cell, y0 + 2 * cell, w3, w3, cell * 0.35, color);
  }

  let animRaf = 0;
  let typingAnimTimer = 0;

  function stopSelfDoodleAnim() {
    if (animRaf) {
      cancelAnimationFrame(animRaf);
      animRaf = 0;
    }
  }

  function blitFinalDisplay(qrInfo, insp) {
    const isTrace = state.style === 'trace';
    const { size } = qrInfo;
    const cell = CANVAS_RES / (size + QUIET * 2);
    ctx.clearRect(0, 0, CANVAS_RES, CANVAS_RES);
    ctx.drawImage(exportCanvas, 0, 0);

    if (isTrace && state.traceGhostImg) {
      const im = state.traceGhostImg;
      const drawW = size * cell;
      const scale = Math.min(drawW / im.width, drawW / im.height);
      const iw = im.width * scale;
      const ih = im.height * scale;
      ctx.save();
      ctx.globalAlpha = 0.24;
      ctx.drawImage(im, (CANVAS_RES - iw) / 2, (CANVAS_RES - ih) / 2, iw, ih);
      ctx.restore();
    }

    if (isTrace && state.traceGhostText.trim()) {
      drawGhostLightboxStencil(ctx, state.traceGhostText, size, CANVAS_RES, QUIET);
    }

    if (state.showGuides) {
      drawRebaneTargetOverlay(ctx, qrInfo, insp, {
        canvasRes: CANVAS_RES,
        quiet: QUIET,
        highlightMode: isTrace ? 'trace' : 'inspect',
      });
    }
  }

  /** Play a buttery 60fps stroke-by-stroke "doodles itself" animation on the visible canvas! */
  function playSelfDoodleAnim(durationMs = 1350) {
    stopSelfDoodleAnim();
    const plan = state.lastAnimPlan;
    const qrInfo = state.qrInfo;
    const insp = state.lastInspection;
    if (!plan || !qrInfo || !insp) return;

    const startTs = performance.now();
    const step = (now) => {
      const rawT = Math.min(1, (now - startTs) / durationMs);
      // Smooth ease-out-cubic so lettering & playful random doodles feel natural and lively
      const eased = 1 - Math.pow(1 - rawT, 2.2);
      renderDoodleAnimFrame(ctx, plan, eased);
      if (state.showGuides) {
        drawRebaneTargetOverlay(ctx, qrInfo, insp, {
          canvasRes: CANVAS_RES,
          quiet: QUIET,
          highlightMode: state.style === 'trace' ? 'trace' : 'inspect',
        });
      }
      if (rawT < 1) {
        animRaf = requestAnimationFrame(step);
      } else {
        animRaf = 0;
        blitFinalDisplay(qrInfo, insp);
      }
    };
    animRaf = requestAnimationFrame(step);
  }

  /** Render the complete QR Art artwork onto exportCanvas (and display with optional guides or live self-doodling animation). */
  function renderQrArt({ skipScan = false, animate = false } = {}) {
    stopSelfDoodleAnim();
    const payload = urlInput.value.trim() || 'https://sac-norad.net';
    const pal = PALETTES[state.palette] || PALETTES.rgb;
    const isTrace = state.style === 'trace';
    const isDoodleNote = state.style === 'doodle';
    // Alphanumeric + Level L in Trace & Text Doodle unlocks compact V1 (21x21, ZERO alignment box!) & 304-bit V3-L!
    const ecLevel = isTrace || isDoodleNote ? 'L' : 'H';
    const preferAlnum = isTrace || isDoodleNote;
    const forcedMask = isTrace ? state.traceMask : -1;

    // First determine size so we can paint handwritten note & sample artwork at exact module coordinates
    const probe = solveQartMatrix({ text: payload, ecLevel, minVersion: state.minVersion, preferAlnum, forcedMask });

    let noteLayout = null;
    if (isDoodleNote) {
      nctx.clearRect(0, 0, CANVAS_RES, CANVAS_RES);
      const baseInk = state.doodleVibe === 'clean' ? pal.ink : pal.ink === '#141416' ? '#1e182e' : pal.ink;
      noteLayout = paintHandwrittenNoteBase(nctx, state.doodleNote, probe.size, CANVAS_RES, QUIET, {
        ink: baseInk,
        seed: state.doodleSeed,
        alignCenters: probe.alignCenters,
        vibe: state.doodleVibe,
      });
    }

    const { target, priority } = sampleArtTargets(probe.size, { includeNote: isDoodleNote, noteLayout });
    const qrInfo = solveQartMatrix({
      text: payload,
      ecLevel,
      minVersion: state.minVersion,
      forcedMask,
      target,
      priority,
      preferAlnum,
    });
    state.qrInfo = qrInfo;

    const { size, matrix, roles, alignCenters } = qrInfo;
    const total = size + QUIET * 2;
    const cell = CANVAS_RES / total;

    let insp = null;

    if (isTrace) {
      insp = renderTraceDoodleQr(ectx, qrInfo, doodleCanvas, {
        canvasRes: CANVAS_RES,
        quiet: QUIET,
        pal,
        roundedFinders: state.traceRounded,
        healLevel: state.healLevel,
        seed: state.doodleSeed,
        randomAutoFill: state.traceAutoFilled,
      });
    } else if (isDoodleNote) {
      insp = renderDoodleNoteQr(ectx, qrInfo, noteCanvas, doodleCanvas, {
        canvasRes: CANVAS_RES,
        quiet: QUIET,
        pal,
        seed: state.doodleSeed,
        healLevel: state.healLevel,
        autoGuard: state.autoGuard,
        vibe: state.doodleVibe,
        noteLayout,
      });
    } else {
      // 1. Background
      ectx.fillStyle = pal.bg;
      ectx.fillRect(0, 0, CANVAS_RES, CANVAS_RES);

      // 2. Optional faint photo backdrop for uploaded image (subtle so modules read cleanly!)
      if (state.uploadedImg) {
        const im = state.uploadedImg;
        const drawW = size * cell;
        const scale = Math.min(drawW / im.width, drawW / im.height);
        const iw = im.width * scale;
        const ih = im.height * scale;
        ectx.save();
        ectx.globalAlpha = 0.22;
        ectx.drawImage(im, (CANVAS_RES - iw) / 2, (CANVAS_RES - ih) / 2, iw, ih);
        ectx.restore();
      }

      // 3. Draw QR modules in the chosen organic artistic style!
      const style = state.style;
      const isBottomRightAlign = (r, c) => {
        if (state.template !== 'cyclops' || alignCenters.length < 2) return false;
        const last = alignCenters[alignCenters.length - 1];
        return Math.abs(r - last) <= 2 && Math.abs(c - last) <= 2;
      };

      for (let r = 0; r < size; r++) {
        for (let c = 0; c < size; c++) {
          if (!matrix[r][c]) continue;
          if (roles[r][c] === ROLE.FINDER) continue; // Drawn specially below
          if (isBottomRightAlign(r, c)) continue; // Drawn as the cute green alignment cyclops!

          const x = (c + QUIET) * cell;
          const y = (r + QUIET) * cell;
          const cx = x + cell / 2;
          const cy = y + cell / 2;
          const col = zoneColor(r, c, size, pal);
          ectx.fillStyle = col;

          if (style === 'pixel') {
            ectx.fillRect(x - 0.3, y - 0.3, cell + 0.6, cell + 0.6);
          } else if (roles[r][c] === ROLE.ALIGN && (style === 'dots' || style === 'liquid')) {
            // Keep 5x5 alignment pattern solid & connected so phone & jsQR locators lock on instantaneously
            ectx.beginPath();
            if (ectx.roundRect) ectx.roundRect(x - 0.25, y - 0.25, cell + 0.5, cell + 0.5, cell * 0.22);
            else ectx.fillRect(x - 0.25, y - 0.25, cell + 0.5, cell + 0.5);
            ectx.fill();
          } else if (style === 'dots') {
            ectx.beginPath();
            ectx.arc(cx, cy, cell * 0.47, 0, Math.PI * 2);
            ectx.fill();
          } else if (style === 'liquid') {
            const rad = cell * 0.47;
            ectx.beginPath();
            ectx.arc(cx, cy, rad, 0, Math.PI * 2);
            ectx.fill();
            // Smooth organic bridges to right & down dark neighbors
            if (c + 1 < size && matrix[r][c + 1] && roles[r][c + 1] !== ROLE.FINDER) {
              ectx.fillRect(cx, cy - rad * 0.88, cell, rad * 1.76);
            }
            if (r + 1 < size && matrix[r + 1][c] && roles[r + 1][c] !== ROLE.FINDER) {
              ectx.fillRect(cx - rad * 0.88, cy, rad * 1.76, cell);
            }
          } else if (style === 'ink') {
            const jx = (hash2(r, c, 1) - 0.5) * cell * 0.16;
            const jy = (hash2(r, c, 2) - 0.5) * cell * 0.16;
            const rad = cell * (0.44 + hash2(r, c, 3) * 0.11);
            ectx.beginPath();
            ectx.ellipse(cx + jx, cy + jy, rad, rad * (0.88 + hash2(r, c, 4) * 0.24), hash2(r, c, 5) * Math.PI, 0, Math.PI * 2);
            ectx.fill();
            if (c + 1 < size && matrix[r][c + 1] && roles[r][c + 1] !== ROLE.FINDER) {
              ectx.strokeStyle = col;
              ectx.lineWidth = cell * (0.58 + hash2(r, c, 6) * 0.16);
              ectx.lineCap = 'round';
              ectx.beginPath();
              ectx.moveTo(cx + jx, cy + jy);
              ectx.lineTo(cx + cell, cy);
              ectx.stroke();
            }
            if (r + 1 < size && matrix[r + 1][c] && roles[r + 1][c] !== ROLE.FINDER) {
              ectx.strokeStyle = col;
              ectx.lineWidth = cell * (0.58 + hash2(r, c, 7) * 0.16);
              ectx.lineCap = 'round';
              ectx.beginPath();
              ectx.moveTo(cx + jx, cy + jy);
              ectx.lineTo(cx, cy + cell);
              ectx.stroke();
            }
          } else {
            // 'splatter' — organic paint blobs + connected drips + tiny satellite paint drops!
            const jx = (hash2(r, c, 1) - 0.5) * cell * 0.16;
            const jy = (hash2(r, c, 2) - 0.5) * cell * 0.16;
            const rad = cell * (0.46 + hash2(r, c, 3) * 0.14);
            ectx.beginPath();
            ectx.ellipse(cx + jx, cy + jy, rad, rad * (0.85 + hash2(r, c, 4) * 0.28), hash2(r, c, 5) * Math.PI, 0, Math.PI * 2);
            ectx.fill();

            // Organic paint bridge to dark cardinal & diagonal neighbors
            const hasRight = c + 1 < size && matrix[r][c + 1] && roles[r][c + 1] !== ROLE.FINDER;
            const hasDown = r + 1 < size && matrix[r + 1][c] && roles[r + 1][c] !== ROLE.FINDER;
            if (hasRight) {
              ectx.beginPath();
              ectx.ellipse(cx + cell * 0.5, cy + jy * 0.5, cell * 0.52, cell * (0.32 + hash2(r, c, 8) * 0.14), 0, 0, Math.PI * 2);
              ectx.fill();
            }
            if (hasDown) {
              ectx.beginPath();
              ectx.ellipse(cx + jx * 0.5, cy + cell * 0.5, cell * (0.32 + hash2(r, c, 9) * 0.14), cell * 0.52, 0, 0, Math.PI * 2);
              ectx.fill();
            }
            // Tiny safe micro-droplet near edges of isolated modules (never enters neighbor center!)
            if (!hasRight && !hasDown && hash2(r, c, 13) > 0.55) {
              const ang = hash2(r, c, 14) * Math.PI * 2;
              const d = cell * 0.52;
              ectx.beginPath();
              ectx.arc(cx + Math.cos(ang) * d, cy + Math.sin(ang) * d, cell * (0.10 + hash2(r, c, 15) * 0.08), 0, Math.PI * 2);
              ectx.fill();
            }
          }
        }
      }

      // 4. Draw the 3 expressive corner Finder Patterns
      drawFinder(ectx, 0, 0, cell, pal.tl, pal.bg, style, 1);
      drawFinder(ectx, 0, size - 7, cell, pal.tr, pal.bg, style, 2);
      drawFinder(ectx, size - 7, 0, cell, pal.bl, pal.bg, style, 3);

      // 5. Composite user's freehand doodle / template layer ON TOP
      ectx.drawImage(doodleCanvas, 0, 0);

      // 6. If Cyclops template is active, draw the green alignment-eye cyclops cleanly on bottom-right alignment pattern
      if (state.template === 'cyclops' && alignCenters.length >= 2) {
        const last = alignCenters[alignCenters.length - 1];
        drawAlignmentCyclops(ectx, (last + QUIET + 0.5) * cell, (last + QUIET + 0.5) * cell, cell, pal.br);
      }

      // 7. Inspect exact module centers & optionally apply Auto-Guard / Auto-Heal minimal center pins
      let rawImg = ectx.getImageData(0, 0, CANVAS_RES, CANVAS_RES);
      insp = inspectRenderedQr(qrInfo, rawImg, QUIET);

      if (state.autoGuard || state.healLevel > 0) {
        const maxAllowedRatio = state.healLevel >= 2 ? 0.0 : state.healLevel === 1 ? 0.25 : 0.45;
        const needPin = [];

        // Always protect structural patterns (finders, alignment, timing, format)
        for (const cl of insp.clashes) {
          if (cl.role <= ROLE.VERSION) needPin.push(cl);
        }

        // If any RS block exceeds our safe ECC threshold, pin just enough codewords to bring it safely under budget
        const badByBlock = qrInfo.blocks.map(() => new Map());
        for (const cl of insp.clashes) {
          if (cl.role > ROLE.VERSION && cl.meta) {
            const bm = badByBlock[cl.meta.b];
            if (!bm.has(cl.meta.byteIdx)) bm.set(cl.meta.byteIdx, []);
            bm.get(cl.meta.byteIdx).push(cl);
          }
        }

        const maxOkPerBlock = Math.floor(insp.maxCorrectable * maxAllowedRatio);
        for (let b = 0; b < badByBlock.length; b++) {
          const bm = badByBlock[b];
          if (bm.size <= maxOkPerBlock) continue;
          // Sort corrupted bytes by FEWEST clashing bits first -> fewest visual dots needed to recover each full codeword!
          const sortedBytes = Array.from(bm.values()).sort((a, b2) => a.length - b2.length);
          const toFix = bm.size - maxOkPerBlock;
          for (let i = 0; i < toFix; i++) {
            for (const cl of sortedBytes[i]) needPin.push(cl);
          }
        }

        if (needPin.length > 0) {
          for (const cl of needPin) {
            const cx = (cl.c + QUIET + 0.5) * cell;
            const cy = (cl.r + QUIET + 0.5) * cell;
            const pinR = cl.role <= ROLE.VERSION ? cell * 0.47 : state.healLevel >= 2 ? cell * 0.46 : state.healLevel === 1 ? cell * 0.44 : cell * 0.41;
            ectx.fillStyle = cl.expected ? zoneColor(cl.r, cl.c, size, pal) : pal.bg;
            ectx.beginPath();
            ectx.arc(cx, cy, pinR, 0, Math.PI * 2);
            ectx.fill();
          }
          rawImg = ectx.getImageData(0, 0, CANVAS_RES, CANVAS_RES);
          insp = inspectRenderedQr(qrInfo, rawImg, QUIET);
        }
      }
    }

    state.lastInspection = insp;
    state.lastAnimPlan = insp?.animPlan || null;

    // 8. Blit clean export image (or play smooth live self-doodling animation!)
    if (animate && state.lastAnimPlan) {
      playSelfDoodleAnim();
    } else {
      blitFinalDisplay(qrInfo, insp);
    }

    // Update Trace & Doodle live dot counter HUD
    if (isTrace && traceProgressEl) {
      let darkNeed = 0;
      let darkHit = 0;
      let lightClashes = 0;
      for (let r = 0; r < size; r++) {
        for (let c = 0; c < size; c++) {
          if (roles[r][c] === ROLE.FINDER || roles[r][c] === ROLE.ALIGN) continue;
          if (matrix[r][c] === 1) {
            darkNeed++;
            if (insp.sampled[r][c] === 1) darkHit++;
          } else if (insp.sampled[r][c] === 1) {
            lightClashes++;
          }
        }
      }
      const left = Math.max(0, darkNeed - darkHit);
      traceProgressEl.textContent =
        left === 0 && lightClashes === 0
          ? `✓ ${darkHit}/${darkNeed} · 0 clash`
          : `${darkHit}/${darkNeed} hit · ${left} left`;
      traceProgressEl.classList.toggle('is-complete', left === 0 && lightClashes === 0);
    }

    // Update technical readout
    const freeInfo = state.morphQart ? ` · ${qrInfo.controlledBits} qart bits` : '';
    metaInfoEl.textContent = `V${qrInfo.version} (${size}×${size}) · Mask ${qrInfo.maskId}${freeInfo} · ECC ${insp.eccHealthPct}%`;
    versionVal.textContent = `V${qrInfo.version} (${size}×${size})`;

    if (!skipScan) scheduleScanCheck(payload);
  }

  let scanTimer = 0;
  function scheduleScanCheck(expectedPayload) {
    clearTimeout(scanTimer);
    scanTimer = setTimeout(() => verifyScannability(expectedPayload), 90);
  }

  async function verifyScannability(expectedPayload) {
    const insp = state.lastInspection;
    if (!insp) return;

    try {
      const jsQR = await ensureJsQr();
      // Test at full resolution AND camera-like 360px resolution!
      const fullData = ectx.getImageData(0, 0, CANVAS_RES, CANVAS_RES);
      const resFull = jsQR(fullData.data, CANVAS_RES, CANVAS_RES, { inversionAttempts: 'dontInvert' });

      camCtx.fillStyle = '#ffffff';
      camCtx.fillRect(0, 0, 360, 360);
      camCtx.drawImage(exportCanvas, 0, 0, 360, 360);
      const camData = camCtx.getImageData(0, 0, 360, 360);
      const resCam = jsQR(camData.data, 360, 360, { inversionAttempts: 'dontInvert' });

      const decoded = resCam?.data || resFull?.data || '';
      const targetPayload = state.qrInfo?.encodedText || expectedPayload;
      const exactMatch = decoded === targetPayload || decoded === expectedPayload;

      // Closed-loop real-decoder guard: never auto-stamp dots over a blank Trace & Doodle canvas unless user clicked Auto-Heal!
      const allowClosedLoopHeal = state.style !== 'trace' ? state.autoGuard || state.healLevel > 0 : state.healLevel > 0;
      if ((!exactMatch || !resCam?.data) && allowClosedLoopHeal && state.healLevel < 2) {
        state.healLevel++;
        renderQrArt({ skipScan: true });
        return verifyScannability(expectedPayload);
      }

      state.lastDecoded = decoded;
      state.lastScanOk = exactMatch;

      scanBadge.classList.remove('is-checking', 'is-ok', 'is-warn', 'is-fail');
      if (exactMatch && resCam?.data && insp.eccHealthPct >= 30) {
        scanBadge.classList.add('is-ok');
        scanText.textContent =
          state.style === 'trace'
            ? `Verified Scannable! · Uncheck sample dots to preview`
            : `Verified Scannable · ${insp.eccHealthPct}% ECC margin`;
      } else if (exactMatch) {
        scanBadge.classList.add('is-warn');
        scanText.textContent = `Scannable (tight margin) · Click Auto-Heal for stronger scan`;
      } else if (state.style === 'trace') {
        scanBadge.classList.add('is-warn');
        scanText.textContent = `Draw over the dark red boxes (uncheck sample dots to preview)`;
      } else {
        scanBadge.classList.add('is-fail');
        scanText.textContent = `Not scannable yet · Click Auto-Heal or Undo`;
      }
    } catch {
      // Offline fallback to mathematical RS block verification
      scanBadge.classList.remove('is-checking', 'is-ok', 'is-warn', 'is-fail');
      if (insp.theoreticalOk && insp.eccHealthPct >= 30) {
        scanBadge.classList.add('is-ok');
        scanText.textContent = `Math Verified · ${insp.eccHealthPct}% ECC margin`;
      } else {
        scanBadge.classList.add('is-warn');
        scanText.textContent = `Tight margin · Click Auto-Heal`;
      }
    }
  }

  // --- Interactive Pointer Drawing on Canvas ---
  let drawing = false;
  let lastPt = null;

  function canvasCoords(ev) {
    const rect = canvas.getBoundingClientRect();
    return [
      ((ev.clientX - rect.left) / rect.width) * CANVAS_RES,
      ((ev.clientY - rect.top) / rect.height) * CANVAS_RES,
    ];
  }

  function strokeDoodle(from, to) {
    const size = state.qrInfo?.size || 33;
    const cell = CANVAS_RES / (size + QUIET * 2);
    const pxWidth = Math.max(4, state.brushSize * cell * 0.42);
    dctx.save();
    dctx.lineCap = 'round';
    dctx.lineJoin = 'round';
    dctx.lineWidth = pxWidth;
    if (state.tool === 'erase') {
      dctx.globalCompositeOperation = 'destination-out';
      dctx.strokeStyle = 'rgba(0,0,0,1)';
    } else {
      dctx.globalCompositeOperation = 'source-over';
      dctx.strokeStyle = state.tool === 'white' ? '#ffffff' : state.inkHex;
    }
    dctx.beginPath();
    dctx.moveTo(from[0], from[1]);
    dctx.lineTo(to[0], to[1]);
    dctx.stroke();
    dctx.restore();
  }

  canvas.addEventListener('pointerdown', (ev) => {
    ev.preventDefault();
    canvas.setPointerCapture(ev.pointerId);
    pushUndo();
    state.healLevel = 0;
    state.traceAutoFilled = false;
    drawing = true;
    lastPt = canvasCoords(ev);
    strokeDoodle(lastPt, [lastPt[0] + 0.1, lastPt[1] + 0.1]);
    renderQrArt({ skipScan: true });
  });

  canvas.addEventListener('pointermove', (ev) => {
    if (!drawing || !lastPt) return;
    ev.preventDefault();
    const nextPt = canvasCoords(ev);
    strokeDoodle(lastPt, nextPt);
    lastPt = nextPt;
    renderQrArt({ skipScan: true });
  });

  const finishStroke = () => {
    if (!drawing) return;
    drawing = false;
    lastPt = null;
    renderQrArt({ skipScan: false });
  };
  canvas.addEventListener('pointerup', finishStroke);
  canvas.addEventListener('pointercancel', finishStroke);

  // --- UI Control Wiring ---
  stageHost.querySelectorAll('[data-qra-tool]').forEach((btn) => {
    btn.addEventListener('click', () => {
      state.tool = btn.dataset.qraTool || 'brush';
      stageHost.querySelectorAll('[data-qra-tool]').forEach((b) => b.classList.toggle('active', b === btn));
    });
  });

  stageHost.querySelectorAll('[data-qra-ink]').forEach((btn) => {
    btn.addEventListener('click', () => {
      const hex = btn.dataset.qraInk || '#141416';
      state.inkHex = hex;
      state.tool = hex === '#ffffff' ? 'white' : 'brush';
      stageHost.querySelectorAll('[data-qra-ink]').forEach((b) => b.classList.toggle('active', b === btn));
      stageHost.querySelectorAll('[data-qra-tool]').forEach((b) => b.classList.toggle('active', b.dataset.qraTool === state.tool));
    });
  });

  function syncStylePanels() {
    const isTrace = state.style === 'trace';
    const isDoodle = state.style === 'doodle';
    traceBox?.classList.toggle('hidden', !isTrace);
    doodleNoteBox?.classList.toggle('hidden', !isDoodle);
    starterField?.classList.toggle('hidden', isTrace || isDoodle);
  }

  controlsHost.querySelectorAll('[data-qra-style]').forEach((btn) => {
    btn.addEventListener('click', () => {
      const next = btn.dataset.qraStyle || 'splatter';
      const prev = state.style;
      state.style = next;
      state.healLevel = 0;
      controlsHost.querySelectorAll('[data-qra-style]').forEach((b) => b.classList.toggle('active', b === btn));
      syncStylePanels();

      if (next === 'trace' && prev !== 'trace') {
        // Rebane's exact connect-the-dots setup: pure white canvas + V1 (21x21, ZERO alignment box!) + target dots ON!
        if (state.template !== 'none' && undoStack.length === 0) {
          applyTemplate('none');
          controlsHost.querySelectorAll('[data-qra-tpl]').forEach((b) => b.classList.toggle('active', b.dataset.qraTpl === 'none'));
        }
        state.showGuides = true;
        showGuidesCb.checked = true;
        // Always restore compact Trace grid density (default V1 = 21x21, ~115 dots, ZERO alignment box!)
        state.minVersion = state.traceVersion;
        versionIn.value = String(state.traceVersion);
        if (!state.traceInitDone) {
          state.traceInitDone = true;
          state.palette = 'mono';
          controlsHost.querySelectorAll('[data-qra-pal]').forEach((b) => b.classList.toggle('active', b.dataset.qraPal === 'mono'));
          // Sleek marker brush (~0.36*cell) glides effortlessly between hollow white dots like Rebane's pen!
          state.brushSize = 0.9;
          brushSizeIn.value = '0.9';
          brushSizeVal.textContent = '0.9';
        }
      } else if (next === 'doodle' && prev !== 'doodle') {
        // Clean paper look when entering Text Doodle: clear starter cyclops overlay & use V3-L (304 GF(2) bits!)
        if (state.template !== 'none' && undoStack.length === 0) {
          applyTemplate('none');
          controlsHost.querySelectorAll('[data-qra-tpl]').forEach((b) => b.classList.toggle('active', b.dataset.qraTpl === 'none'));
        }
        if (prev === 'trace') {
          state.showGuides = false;
          showGuidesCb.checked = false;
        }
        state.minVersion = state.doodleVersion;
        versionIn.value = String(state.doodleVersion);
        if (!state.doodleInitDone) {
          state.doodleInitDone = true;
          state.palette = 'mono';
          controlsHost.querySelectorAll('[data-qra-pal]').forEach((b) => b.classList.toggle('active', b.dataset.qraPal === 'mono'));
        }
      } else if (prev === 'trace' && next !== 'trace') {
        state.showGuides = false;
        showGuidesCb.checked = false;
        if (state.minVersion < 4) {
          state.minVersion = 4;
          versionIn.value = '4';
        }
      }
      renderQrArt({ animate: next === 'doodle' && prev !== 'doodle' });
    });
  });

  controlsHost.querySelectorAll('[data-qra-mask]').forEach((btn) => {
    btn.addEventListener('click', () => {
      state.traceMask = Number(btn.dataset.qraMask);
      state.healLevel = 0;
      state.traceAutoFilled = false;
      controlsHost.querySelectorAll('[data-qra-mask]').forEach((b) => b.classList.toggle('active', b === btn));
      renderQrArt();
    });
  });

  traceAutoFillBtn?.addEventListener('click', () => {
    state.doodleSeed++;
    state.traceAutoFilled = true;
    state.healLevel = 1;
    state.showGuides = false;
    showGuidesCb.checked = false;
    renderQrArt({ animate: true });
    showToast('Auto-doodling all remaining dots — ready to scan!');
  });

  ghostTextarea?.addEventListener('input', () => {
    state.traceGhostText = ghostTextarea.value;
    renderQrArt({ skipScan: true });
  });

  ghostImgIn?.addEventListener('change', () => {
    const file = ghostImgIn.files?.[0];
    if (!file) return;
    const reader = new FileReader();
    reader.onload = () => {
      const im = new Image();
      im.onload = () => {
        state.traceGhostImg = im;
        ghostClearBtn?.classList.remove('hidden');
        renderQrArt({ skipScan: true });
        showToast('Reference image placed on tracing lightbox (never exports)!');
      };
      im.src = reader.result;
    };
    reader.readAsDataURL(file);
    ghostImgIn.value = '';
  });

  ghostClearBtn?.addEventListener('click', () => {
    state.traceGhostImg = null;
    ghostClearBtn.classList.add('hidden');
    renderQrArt({ skipScan: true });
  });

  traceRoundedCb?.addEventListener('change', () => {
    state.traceRounded = traceRoundedCb.checked;
    renderQrArt();
  });

  controlsHost.querySelectorAll('[data-qra-vibe]').forEach((btn) => {
    btn.addEventListener('click', () => {
      state.doodleVibe = btn.dataset.qraVibe || 'mascot';
      state.healLevel = 0;
      controlsHost.querySelectorAll('[data-qra-vibe]').forEach((b) => b.classList.toggle('active', b === btn));
      renderQrArt({ animate: true });
    });
  });

  noteTextarea?.addEventListener('input', () => {
    state.doodleNote = noteTextarea.value;
    state.healLevel = 0;
    renderQrArt();
    // Gently auto-doodle itself ~550ms after user pauses typing!
    clearTimeout(typingAnimTimer);
    typingAnimTimer = setTimeout(() => {
      if (state.style === 'doodle' && state.lastAnimPlan) playSelfDoodleAnim(1150);
    }, 550);
  });

  shuffleDoodleBtn?.addEventListener('click', () => {
    state.doodleSeed++;
    state.healLevel = 0;
    renderQrArt({ animate: true });
  });

  replayDoodleBtn?.addEventListener('click', () => {
    if (state.lastAnimPlan) playSelfDoodleAnim(1500);
    else renderQrArt({ animate: true });
  });

  controlsHost.querySelectorAll('[data-qra-note-preset]').forEach((btn) => {
    btn.addEventListener('click', () => {
      const preset = DOODLE_NOTE_PRESETS.find((p) => p.id === btn.dataset.qraNotePreset);
      if (!preset) return;
      state.doodleNote = preset.text;
      if (noteTextarea) noteTextarea.value = preset.text;
      if (preset.vibe) {
        state.doodleVibe = preset.vibe;
        controlsHost.querySelectorAll('[data-qra-vibe]').forEach((b) => b.classList.toggle('active', b.dataset.qraVibe === preset.vibe));
      }
      state.healLevel = 0;
      renderQrArt({ animate: true });
    });
  });

  controlsHost.querySelectorAll('[data-qra-pal]').forEach((btn) => {
    btn.addEventListener('click', () => {
      state.palette = btn.dataset.qraPal || 'rgb';
      controlsHost.querySelectorAll('[data-qra-pal]').forEach((b) => b.classList.toggle('active', b === btn));
      if (state.style !== 'doodle' && state.template !== 'none') applyTemplate(state.template);
      renderQrArt();
    });
  });

  controlsHost.querySelectorAll('[data-qra-tpl]').forEach((btn) => {
    btn.addEventListener('click', () => {
      const tpl = btn.dataset.qraTpl || 'none';
      controlsHost.querySelectorAll('[data-qra-tpl]').forEach((b) => b.classList.toggle('active', b === btn));
      applyTemplate(tpl);
      renderQrArt();
    });
  });

  urlInput.addEventListener('input', () => {
    state.healLevel = 0;
    renderQrArt();
  });

  brushSizeIn.addEventListener('input', () => {
    state.brushSize = Number(brushSizeIn.value) || 3.5;
    brushSizeVal.textContent = state.brushSize.toFixed(1);
  });

  versionIn.addEventListener('input', () => {
    state.minVersion = Number(versionIn.value) || 4;
    if (state.style === 'trace') state.traceVersion = state.minVersion;
    else if (state.style === 'doodle') state.doodleVersion = state.minVersion;
    state.healLevel = 0;
    if (state.template !== 'none' && undoStack.length === 0) applyTemplate(state.template);
    renderQrArt();
  });

  morphCb.addEventListener('change', () => {
    state.morphQart = morphCb.checked;
    renderQrArt();
  });

  guardCb.addEventListener('change', () => {
    state.autoGuard = guardCb.checked;
    if (!state.autoGuard) state.healLevel = 0;
    renderQrArt();
  });

  showGuidesCb.addEventListener('change', () => {
    state.showGuides = showGuidesCb.checked;
    renderQrArt({ skipScan: true });
  });

  healBtn.addEventListener('click', () => {
    state.healLevel = 1;
    state.autoGuard = true;
    guardCb.checked = true;
    if (state.style === 'trace') {
      // Hide red target boxes automatically after Auto-Heal so phone cameras can scan straight off the screen!
      state.showGuides = false;
      showGuidesCb.checked = false;
    }
    renderQrArt();
    showToast('Auto-Healed & ready to scan with your phone camera!');
  });

  undoBtn.addEventListener('click', () => {
    if (!undoStack.length) return;
    redoStack.push(dctx.getImageData(0, 0, CANVAS_RES, CANVAS_RES));
    dctx.putImageData(undoStack.pop(), 0, 0);
    syncHistoryButtons();
    renderQrArt();
  });

  redoBtn.addEventListener('click', () => {
    if (!redoStack.length) return;
    undoStack.push(dctx.getImageData(0, 0, CANVAS_RES, CANVAS_RES));
    dctx.putImageData(redoStack.pop(), 0, 0);
    syncHistoryButtons();
    renderQrArt();
  });

  clearBtn.addEventListener('click', () => {
    pushUndo();
    state.template = 'none';
    state.uploadedImg = null;
    state.healLevel = 0;
    state.traceAutoFilled = false;
    dctx.clearRect(0, 0, CANVAS_RES, CANVAS_RES);
    controlsHost.querySelectorAll('[data-qra-tpl]').forEach((b) => b.classList.toggle('active', b.dataset.qraTpl === 'none'));
    renderQrArt();
  });

  imgFileIn.addEventListener('change', () => {
    const file = imgFileIn.files?.[0];
    if (!file) return;
    const reader = new FileReader();
    reader.onload = () => {
      const im = new Image();
      im.onload = () => {
        pushUndo();
        state.template = 'none';
        state.uploadedImg = im;
        state.morphQart = true;
        morphCb.checked = true;
        if (state.minVersion < 5) {
          state.minVersion = 5;
          versionIn.value = '5';
        }
        dctx.clearRect(0, 0, CANVAS_RES, CANVAS_RES);
        controlsHost.querySelectorAll('[data-qra-tpl]').forEach((b) => b.classList.toggle('active', false));
        renderQrArt();
        showToast('Embedded image with GF(2) qart morphing!');
      };
      im.src = reader.result;
    };
    reader.readAsDataURL(file);
    imgFileIn.value = '';
  });

  // Exports
  dlPngBtn.addEventListener('click', () => {
    exportCanvas.toBlob((blob) => {
      if (!blob) return;
      downloadBlob(blob, 'sac-norad-qr-art.png');
      trackEvent('export_qr_art', { format: 'png', style: state.style, template: state.template });
      showToast('Downloaded sac-norad-qr-art.png');
    }, 'image/png');
  });

  copyImgBtn.addEventListener('click', async () => {
    try {
      const blob = await new Promise((r) => exportCanvas.toBlob(r, 'image/png'));
      if (!blob) throw new Error('No image');
      await navigator.clipboard.write([new ClipboardItem({ 'image/png': blob })]);
      showToast('Copied QR Art image to clipboard!');
      trackEvent('export_qr_art', { format: 'clipboard', style: state.style });
    } catch {
      showToast('Clipboard copy unavailable — use Download PNG');
    }
  });

  dlSvgBtn.addEventListener('click', () => {
    const dataUrl = exportCanvas.toDataURL('image/png');
    const svg = `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${CANVAS_RES} ${CANVAS_RES}" width="${CANVAS_RES}" height="${CANVAS_RES}"><image href="${dataUrl}" width="${CANVAS_RES}" height="${CANVAS_RES}"/></svg>`;
    downloadBlob(new Blob([svg], { type: 'image/svg+xml;charset=utf-8' }), 'sac-norad-qr-art.svg');
    trackEvent('export_qr_art', { format: 'svg', style: state.style });
    showToast('Downloaded sac-norad-qr-art.svg');
  });

  // Keyboard shortcuts (Ctrl+Z / Ctrl+Y) when Art Studio is visible
  document.addEventListener('keydown', (e) => {
    if (stageHost.classList.contains('hidden')) return;
    const tag = document.activeElement?.tagName;
    if (tag === 'INPUT' || tag === 'TEXTAREA') return;
    if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 'z' && !e.shiftKey) {
      e.preventDefault();
      undoBtn.click();
    } else if ((e.ctrlKey || e.metaKey) && (e.key.toLowerCase() === 'y' || (e.key.toLowerCase() === 'z' && e.shiftKey))) {
      e.preventDefault();
      redoBtn.click();
    }
  });

  let initialized = false;
  return {
    activate() {
      const ext = getExternalPayload?.();
      if (!initialized) {
        initialized = true;
        if (ext && ext.trim()) urlInput.value = ext.trim();
        applyTemplate('cyclops');
      }
      renderQrArt();
      ensureJsQr().catch(() => {});
    },
    getScanStatus: () => ({
      ok: state.lastScanOk,
      decoded: state.lastDecoded,
      eccHealthPct: state.lastInspection?.eccHealthPct ?? 0,
      version: state.qrInfo?.version ?? 0,
      controlledBits: state.qrInfo?.controlledBits ?? 0,
    }),
  };
}
