// AI-Powered Artistic QR Code Studio — Full 3-Pane Creative Workspace (100% Browser-Local)
// Powered by Sac-Norad's ISO/IEC 18004 GF(2) Gauss-Jordan (qart) engine, 12 algorithmic artistic styles,
// layered pressure-sensitive interactive canvas, real 4-pass ZXing + jsQR validator, pluggable AI connector,
// multi-format high-res export (PNG/2048px/Transparent/JPEG/Pure Vector SVG), and local Project Manager.

import { downloadBlob, ensureJsQr, showToast, trackEvent } from '../utils.js';
import { ROLE, inspectRenderedQr, solveQartMatrix } from './qrArtEngine.js?v=161';
import {
  drawGhostLightboxStencil,
  drawRebaneTargetOverlay,
  renderDoodleAnimFrame,
  renderTraceDoodleQr,
  solveAndRenderDoodleQr,
} from './qrDoodleRenderer.js?v=161';
import {
  DOODLE_FIRST_MS,
  DOODLE_INKS,
  DOODLE_NEXT_MS,
  DOODLE_RUSH_MS,
  QUIET as DOODLE_QUIET,
  cancelDoodleSearch,
  describeDoodleFit,
  doodleSupportsPayload,
  exportDoodleVideo,
  hurryDoodleSearch,
  playDoodleReveal,
  rasterizeDoodleSvg,
  renderDoodleArtSvg,
  searchDoodlePages,
} from './doodleQrEngine.js?v=161';
import { AI_PROMPT_PRESETS, ART_STYLE_META, renderArtisticStyle, renderPromptArt } from './qrArtStyles.js?v=161';
import {
  EXAMPLE_PROJECTS,
  buildStructuralQrCanvas,
  deleteProjectRecord,
  duplicateProjectRecord,
  ensureZxing,
  listSavedProjects,
  renameProjectRecord,
  requestExternalAiArtwork,
  runMultiPassValidation,
  saveProjectRecord,
} from './qrValidatorAi.js?v=161';

const DEFAULT_DOODLE_NOTE = 'hi! visit sac-norad.net';

const DOODLE_NOTE_PRESETS = [
  { id: 'website', label: 'Website', text: 'hi! visit sac-norad.net' },
  { id: 'greeting', label: 'Hi!', text: 'Hi!' },
  { id: 'wifi', label: 'Wi-Fi', text: 'welcome! free wifi' },
  { id: 'blank', label: 'Art Only', text: '' },
];

const CANVAS_RES = 1024;

const PALETTES = {
  mono: { label: 'Carbon Ink', tl: '#141416', tr: '#141416', bl: '#141416', br: '#141416', ink: '#141416', bg: '#ffffff' },
  botanical: { label: 'Forest Ink', tl: '#1a3a2a', tr: '#1b6b45', bl: '#1a3a2a', br: '#1b6b45', ink: '#1a3a2a', bg: '#ffffff' },
  rgb: { label: 'RGB Paint', tl: '#c62828', tr: '#1d4ed8', bl: '#1b7a43', br: '#1b7a43', ink: '#141416', bg: '#ffffff' },
  sunset: { label: 'Sunset Pop', tl: '#b91c1c', tr: '#3730a3', bl: '#0f766e', br: '#9d174d', ink: '#1c1917', bg: '#fffdf9' },
  ocean: { label: 'Deep Ocean', tl: '#0f172a', tr: '#0369a1', bl: '#0f766e', br: '#1e3a8a', ink: '#0f172a', bg: '#ffffff' },
};

const BRUSH_COLORS = [
  { id: 'black', label: 'Ink Black', hex: '#141416' },
  { id: 'forest', label: 'Forest', hex: '#1a5a3a' },
  { id: 'red', label: 'Crimson', hex: '#c62828' },
  { id: 'blue', label: 'Cobalt', hex: '#1d4ed8' },
  { id: 'purple', label: 'Violet', hex: '#6d28d9' },
  { id: 'white', label: 'White Paint', hex: '#ffffff' },
];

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
  const rr = r + (hash2(r, c, 11) - 0.5) * 4.5;
  const cc = c + (hash2(r, c, 19) - 0.5) * 4.5;
  if (rr < half && cc < half) return pal.tl;
  if (rr < half && cc >= half) return pal.tr;
  if (rr >= half && cc < half) return pal.bl;
  return pal.br;
}

function drawCyclopsCharacter(ctx, cx, cy, unit, { bodyColor = '#141416', brushColor = '#c62828', brushSide = -1, hasPalette = false, wink = false } = {}) {
  ctx.save();
  ctx.translate(cx, cy);
  const drawBodyPath = (pad = 0) => {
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
    ctx.beginPath();
    ctx.arc(0, 0, 1.95 * unit + pad, 0, Math.PI * 2);
    ctx.fill();
  };
  ctx.fillStyle = '#ffffff';
  drawBodyPath(0.32 * unit);
  ctx.strokeStyle = bodyColor;
  ctx.lineWidth = 0.34 * unit;
  ctx.lineCap = 'round';
  ctx.lineJoin = 'round';
  ctx.beginPath();
  ctx.moveTo(-0.72 * unit, 1.75 * unit);
  ctx.lineTo(-0.78 * unit, 2.65 * unit);
  ctx.lineTo(-1.25 * unit, 2.65 * unit);
  ctx.moveTo(0.72 * unit, 1.75 * unit);
  ctx.lineTo(0.78 * unit, 2.65 * unit);
  ctx.lineTo(1.25 * unit, 2.65 * unit);
  ctx.stroke();
  const handX = brushSide * 2.55 * unit;
  const handY = -0.35 * unit;
  ctx.beginPath();
  ctx.moveTo(brushSide * 1.6 * unit, 0.25 * unit);
  ctx.quadraticCurveTo(brushSide * 2.2 * unit, 0.25 * unit, handX, handY);
  ctx.stroke();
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
  ctx.fillStyle = bodyColor;
  drawBodyPath(0);
  ctx.fillStyle = '#ffffff';
  ctx.beginPath();
  ctx.arc(0, 0.12 * unit, 1.28 * unit, 0, Math.PI * 2);
  ctx.fill();
  if (wink) {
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

function drawAlignmentCyclops(ctx, cx, cy, cell, color) {
  ctx.save();
  ctx.translate(cx, cy);
  ctx.fillStyle = color;
  for (const [dx, dy, ang] of [[-0.95, -2.55, -0.32], [0, -2.85, 0], [0.95, -2.55, 0.32]]) {
    ctx.save();
    ctx.translate(dx * cell, dy * cell);
    ctx.rotate(ang);
    ctx.beginPath();
    ctx.ellipse(0, 0, 0.42 * cell, 0.95 * cell, 0, 0, Math.PI * 2);
    ctx.fill();
    ctx.restore();
  }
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

function escapeWifi(v) {
  return String(v || '').replace(/([\\;,:"])/g, '\\$1');
}

export function mountQrArtStudio(workspaceHost, _legacyControlsHost, { getExternalPayload, onSwitchMode } = {}) {
  if (!workspaceHost) return null;

  const extraStyles = ART_STYLE_META.filter((s) => s.id !== 'doodle' && s.id !== 'icons');

  workspaceHost.innerHTML = `
<div class="qra-studio-shell" id="qra-studio-shell">
  <!-- Calm Apple HIG Studio Top Bar -->
  <header class="qra-topbar">
    <div class="qra-topbar-left">
      <div class="segmented qra-mode-seg" role="tablist" aria-label="QR Studio Mode">
        <button type="button" data-qra-exit-mode="standard">QR Code</button>
        <button type="button" data-qra-exit-mode="wifi">Wi-Fi</button>
        <button type="button" class="active">✦ QR Art</button>
      </div>
      <input id="qra-proj-name" class="qra-proj-input" type="text" value="Untitled QR Art" aria-label="Project name" title="Rename current project" />
    </div>

    <div class="qra-topbar-center">
      <button type="button" id="qra-scan-badge" class="qra-scan-badge is-checking" role="status" aria-live="polite" title="Click to inspect 4-pass ZXing + jsQR scan details">
        <span class="qra-scan-dot" aria-hidden="true"></span>
        <span id="qra-scan-text">Checking scan…</span>
      </button>
      <button type="button" id="qra-heal-btn" class="btn btn-secondary btn-sm qra-heal-btn hidden" title="Auto-adjust contrast anchors so every camera scans cleanly">✦ Auto-Heal</button>
    </div>

    <div class="qra-topbar-right">
      <button type="button" id="qra-draw-toggle-btn" class="btn btn-ghost btn-sm" aria-pressed="false" title="Toggle freehand drawing & shape tools on canvas">✏ Draw</button>
      <button type="button" id="qra-compare-btn" class="btn btn-ghost btn-sm" aria-pressed="false" title="Compare Original QR vs Artistic QR">⇄ Compare</button>
      <button type="button" id="qra-quick-save" class="btn btn-secondary btn-sm" title="Save project locally">Save</button>
      <button type="button" id="qra-fullscreen-btn" class="btn btn-ghost btn-sm" aria-pressed="false" title="Toggle Fullscreen Studio (Esc to exit)">⛶ Fullscreen</button>
    </div>
  </header>

  <!-- 3-Pane Calm Creative Workspace -->
  <div class="qra-grid-3pane">
    <!-- LEFT PANE: Guided 1-2-3 Setup -->
    <aside class="qra-pane qra-pane-left" aria-label="QR Setup">
      <!-- STEP 1: Content -->
      <div class="qra-sec">
        <div class="qra-sec-head">
          <span class="qra-step-title"><i class="qra-step-num">1</i>Content</span>
          <div class="qra-ctype-pills" role="group" aria-label="Content type">
            <button type="button" class="qra-chip qra-chip-xs active" data-qra-ctype="url">URL</button>
            <button type="button" class="qra-chip qra-chip-xs" data-qra-ctype="text">Text</button>
            <button type="button" class="qra-chip qra-chip-xs" data-qra-ctype="email">Email</button>
            <button type="button" class="qra-chip qra-chip-xs" data-qra-ctype="wifi">Wi-Fi</button>
          </div>
        </div>

        <div id="qra-cf-url">
          <input id="qra-url" class="input" type="text" value="https://sac-norad.net" placeholder="https://example.com" />
        </div>
        <div id="qra-cf-text" class="hidden">
          <textarea id="qra-text-val" class="input qra-ta-sm" rows="2" placeholder="Enter any plain text or note..."></textarea>
        </div>
        <div id="qra-cf-email" class="hidden qra-mini-stack">
          <input id="qra-email-to" class="input" type="email" placeholder="hello@example.com" />
          <input id="qra-email-sub" class="input" type="text" placeholder="Subject (optional)" />
        </div>
        <div id="qra-cf-wifi" class="hidden qra-mini-stack">
          <input id="qra-wifi-ssid" class="input" type="text" placeholder="Wi-Fi Network Name (SSID)" value="Home-WiFi" />
          <div style="display:flex;gap:6px;">
            <input id="qra-wifi-pass" class="input" type="text" placeholder="Password" style="flex:1;" />
            <select id="qra-wifi-sec" class="select" style="width:92px;">
              <option value="WPA" selected>WPA</option>
              <option value="WEP">WEP</option>
              <option value="nopass">Open</option>
            </select>
          </div>
        </div>
      </div>

      <!-- STEP 2: Style (2 Hero Choices + Collapsible More Styles) -->
      <div class="qra-sec">
        <div class="qra-sec-head">
          <span class="qra-step-title"><i class="qra-step-num">2</i>Style</span>
        </div>

        <div class="qra-hero-styles" role="group" aria-label="Featured Doodle styles">
          <button type="button" class="qra-hero-style active" data-qra-style="doodle" title="Hand-drawn marker words &amp; illustrations (Arman Khan, MIT)">
            <span class="qra-hero-ico">✍</span>
            <span class="qra-hero-txt"><b>Text Doodle</b><small>Hand-drawn</small></span>
          </button>
          <button type="button" class="qra-hero-style" data-qra-style="icons" title="Risograph pastel icon grid with hidden QR anchors (MIT)">
            <span class="qra-hero-ico">🧩</span>
            <span class="qra-hero-txt"><b>Doodle Icons</b><small>Icon grid</small></span>
          </button>
        </div>

        <details class="qra-details qra-more-styles" id="qra-more-styles">
          <summary><span id="qra-more-styles-lbl">More Artistic Styles (10)</span></summary>
          <div class="qra-details-body" style="gap:8px;padding-top:6px;">
            <div class="qra-style-grid" role="group" aria-label="More artistic styles">
              ${extraStyles
                .map(
                  (s) =>
                    `<button type="button" class="qra-style-card" data-qra-style="${s.id}" title="${s.desc}"><span class="qra-st-ico">${s.badge}</span><span class="qra-st-lbl">${s.label}</span></button>`,
                )
                .join('')}
            </div>
            <button type="button" id="qra-var-shuffle" class="btn btn-secondary btn-sm" style="width:100%;">🎲 New Style Variation</button>
          </div>
        </details>
      </div>

      <!-- STEP 3: Message & Ink (Doodle QR & Doodle Icons) -->
      <div id="qra-doodle-note-box" class="qra-sec qra-note-box">
        <div class="qra-sec-head">
          <label class="qra-step-title" for="qra-note-text"><i class="qra-step-num">3</i>Message &amp; Ink</label>
        </div>
        <input id="qra-note-text" class="input" type="text" value="${DEFAULT_DOODLE_NOTE}" placeholder="Write a message on your QR (or leave blank)" />
        <div id="qra-doodle-fit-note" class="qra-fit-note hidden" role="status"></div>
        <div class="qra-note-presets">
          ${DOODLE_NOTE_PRESETS.map((p) => `<button type="button" class="qra-chip qra-chip-xs" data-qra-note-preset="${p.id}">${p.label}</button>`).join('')}
        </div>
        <div class="qra-doodle-ink-row" role="group" aria-label="Doodle ink colorway">
          ${DOODLE_INKS.map(
            (ink, i) =>
              `<button type="button" class="qra-ink-swatch${i === 0 ? ' active' : ''}" data-qra-dink="${ink.hex}" title="${ink.label}" aria-label="${ink.label}"><span class="qra-ink-ring" style="background:${ink.hex};box-shadow:inset 0 0 0 3px ${ink.fill};"></span></button>`,
          ).join('')}
        </div>
        <div class="qra-credit-line">Engine: <a href="https://github.com/iarmankhan/doodle-qr" target="_blank" rel="noopener noreferrer">Doodle QR by Arman Khan (MIT)</a></div>
      </div>

      <!-- Contextual Panel: Trace & Doodle -->
      <div id="qra-trace-box" class="qra-sec qra-note-box hidden">
        <div class="qra-slider-head">
          <span class="qra-step-title"><i class="qra-step-num">3</i>Connect-the-Dots</span>
          <span id="qra-trace-progress" class="qra-trace-pill tabular">0 / 0</span>
        </div>
        <div class="qra-trace-legend">
          <span><i class="qra-leg-dark"></i>Ink</span>
          <span><i class="qra-leg-light"></i>White</span>
          <span><i class="qra-leg-done"></i>Hit</span>
        </div>
        <div class="qra-mask-pills" role="group" aria-label="QR mask pattern">
          <button type="button" class="qra-chip qra-chip-xs active" data-qra-mask="-1">Auto</button>
          ${[0, 1, 2, 3, 4, 5, 6, 7].map((m) => `<button type="button" class="qra-chip qra-chip-xs" data-qra-mask="${m}">${m}</button>`).join('')}
        </div>
        <textarea id="qra-ghost-text" class="input qra-ta-sm" rows="2" placeholder="Tracing lightbox text (never exports)"></textarea>
        <div class="qra-ghost-row">
          <label class="btn btn-secondary btn-sm qra-ghost-img-btn">
            <span>⬆ Trace Ref Image</span>
            <input id="qra-ghost-img" type="file" accept="image/*" class="hidden" />
          </label>
          <button type="button" id="qra-ghost-clear" class="btn btn-ghost btn-sm hidden">Clear</button>
        </div>
        <button type="button" id="qra-trace-autofill" class="btn btn-primary btn-sm" style="width:100%;">✨ Auto-Doodle Remaining Dots</button>
        <div class="toggle-row" style="margin-top:2px;">
          <span style="font-size:12px;">Rounded Sticker Finders</span>
          <label class="switch"><input id="qra-trace-rounded" type="checkbox" /><span class="switch-slider"></span></label>
        </div>
      </div>

      <!-- Contextual Panel: Organic Ink / Photo qart -->
      <div id="qra-starter-field" class="qra-sec qra-note-box hidden">
        <span class="qra-step-title"><i class="qra-step-num">3</i>Starter Art &amp; Photo</span>
        <div class="qra-chip-grid" role="group">
          <button type="button" class="qra-chip qra-chip-xs active" data-qra-tpl="none">Clean</button>
          <button type="button" class="qra-chip qra-chip-xs" data-qra-tpl="cyclops">Cyclops</button>
          <button type="button" class="qra-chip qra-chip-xs" data-qra-tpl="heart">Heart</button>
          <button type="button" class="qra-chip qra-chip-xs" data-qra-tpl="smiley">Smiley</button>
          <button type="button" class="qra-chip qra-chip-xs" data-qra-tpl="hi">HI!</button>
        </div>
        <label class="btn btn-secondary btn-sm qra-upload-btn">
          <span>⬆ Embed Photo / Logo (qart)</span>
          <input id="qra-img-file" type="file" accept="image/*" class="hidden" />
        </label>
      </div>

      <!-- Advanced Options (Collapsed by default for visual calm!) -->
      <details class="qra-details">
        <summary>Logo, Colors &amp; Advanced QR</summary>
        <div class="qra-details-body">
          <div class="qra-logo-row">
            <label class="btn btn-secondary btn-sm" style="flex:1;justify-content:center;cursor:pointer;">
              <span>⬆ Optional Center Logo</span>
              <input id="qra-logo-file" type="file" accept="image/*" class="hidden" />
            </label>
            <button type="button" id="qra-logo-clear" class="btn btn-ghost btn-sm hidden" title="Remove logo">✕</button>
          </div>

          <div class="qra-row-2">
            <div>
              <label class="field-label" for="qra-ec-sel">Error Correction</label>
              <select id="qra-ec-sel" class="select">
                <option value="AUTO" selected>Auto (Smart)</option>
                <option value="L">L (7% · Max Art)</option>
                <option value="M">M (15%)</option>
                <option value="Q">Q (25%)</option>
                <option value="H">H (30% · Logos)</option>
              </select>
            </div>
            <div>
              <label class="field-label" for="qra-margin">Quiet Margin: <strong id="qra-margin-val">4</strong></label>
              <input id="qra-margin" class="range" type="range" min="2" max="6" step="1" value="4" />
            </div>
          </div>

          <div>
            <div class="qra-slider-head">
              <label class="field-label" for="qra-version" style="margin:0;">Module Density</label>
              <strong id="qra-version-val" class="tabular">V3 (29×29)</strong>
            </div>
            <input id="qra-version" class="range" type="range" min="1" max="7" step="1" value="3" />
          </div>

          <div class="qra-row-2">
            <div>
              <label class="field-label" for="qra-fg-col">Foreground</label>
              <input id="qra-fg-col" class="color-input" type="color" value="#141416" />
            </div>
            <div>
              <label class="field-label" for="qra-bg-col">Background</label>
              <input id="qra-bg-col" class="color-input" type="color" value="#ffffff" />
            </div>
          </div>

          <div class="qra-palette-row" role="group" aria-label="Color palette">
            ${Object.entries(PALETTES)
              .map(
                ([id, p], i) =>
                  `<button type="button" class="qra-pal-btn${i === 0 ? ' active' : ''}" data-qra-pal="${id}" title="${p.label}"><span class="qra-pal-tri" style="background:linear-gradient(135deg,${p.tl} 0%,${p.tr} 50%,${p.bl} 100%);"></span><span>${p.label}</span></button>`,
              )
              .join('')}
          </div>

          <div class="toggle-row">
            <span style="font-size:12px;">Morph QR to Art (GF(2) qart)</span>
            <label class="switch"><input id="qra-morph" type="checkbox" checked /><span class="switch-slider"></span></label>
          </div>
          <div class="toggle-row">
            <span style="font-size:12px;">Auto-Guard Scannability</span>
            <label class="switch"><input id="qra-guard" type="checkbox" checked /><span class="switch-slider"></span></label>
          </div>
        </div>
      </details>
    </aside>

    <!-- CENTER PANE: Hero Canvas, Quick Action Dock & On-Demand Drawing Bar -->
    <section class="qra-pane-center" aria-label="Interactive QR Art Canvas">
      <div class="qra-canvas-topbar">
        <div class="qra-zoom-group" role="group" aria-label="Canvas Zoom">
          <button type="button" id="qra-zoom-out" class="qra-mini-btn" title="Zoom out">−</button>
          <span id="qra-zoom-label" class="qra-zoom-val tabular">100%</span>
          <button type="button" id="qra-zoom-in" class="qra-mini-btn" title="Zoom in">+</button>
          <button type="button" id="qra-zoom-fit" class="qra-mini-btn" title="Reset zoom &amp; pan">Fit</button>
        </div>

        <div class="qra-canvas-top-right">
          <div id="qra-layer-pills" class="qra-layer-pills hidden" role="group" aria-label="Canvas Layers">
            <label class="qra-layer-chip"><input id="qra-layer-art" type="checkbox" checked /><span>Art</span></label>
            <label class="qra-layer-chip"><input id="qra-layer-draw" type="checkbox" checked /><span>Draw</span></label>
            <label class="qra-layer-chip"><input id="qra-show-guides" type="checkbox" /><span>Dots</span></label>
          </div>
          <button type="button" id="qra-orig-overlay-btn" class="qra-layer-chip" aria-pressed="false" title="Toggle translucent original QR overlay">⊞ QR Overlay</button>
        </div>
      </div>

      <div class="qra-viewport" id="qra-viewport">
        <div class="qra-canvas-stage" id="qra-canvas-stage">
          <canvas id="qra-canvas" class="qra-canvas" width="${CANVAS_RES}" height="${CANVAS_RES}" aria-label="Interactive Artistic QR Canvas"></canvas>
          <div id="qra-sketch-overlay" class="qra-sketch-overlay hidden" aria-live="polite">
            <span class="qra-sketch-dot" aria-hidden="true"></span>
            <span id="qra-sketch-label">Sketching hand-drawn QR…</span>
          </div>
          <div id="qra-compare-bar" class="qra-compare-bar hidden">
            <span class="qra-cmp-tag qra-cmp-left">Original QR</span>
            <span class="qra-cmp-tag qra-cmp-right">Artistic QR</span>
            <input id="qra-compare-slider" class="qra-compare-range" type="range" min="0" max="100" value="50" aria-label="Before and after split slider" />
            <div id="qra-compare-line" class="qra-compare-line" style="left:50%;"><span>⇄</span></div>
          </div>
        </div>
      </div>

      <!-- Effortless Quick Action Dock (Create -> Shuffle -> Replay -> 1-Click Save) -->
      <div class="qra-action-dock" id="qra-action-dock">
        <div class="qra-dock-group">
          <button type="button" id="qra-doodle-back" class="btn btn-secondary btn-sm qra-dock-btn" title="Previous generated layout" disabled>←</button>
          <button type="button" id="qra-shuffle-doodle" class="btn btn-primary btn-sm qra-dock-btn qra-dock-primary" title="Generate a fresh scannable layout">🎲 Shuffle</button>
          <button type="button" id="qra-replay-doodle" class="btn btn-secondary btn-sm qra-dock-btn" title="Watch the pen draw your QR code">▶ Replay</button>
        </div>
        <span class="qra-dock-sep" aria-hidden="true"></span>
        <div class="qra-dock-group">
          <button type="button" id="qra-dock-png" class="btn btn-secondary btn-sm qra-dock-btn" title="Download high-res PNG">⬇ PNG</button>
          <button type="button" id="qra-dock-svg" class="btn btn-secondary btn-sm qra-dock-btn" title="Download crisp vector SVG">⬇ SVG</button>
          <button type="button" id="qra-doodle-mp4" class="btn btn-secondary btn-sm qra-dock-btn" title="Export 1200×1200 MP4 pen-draw video">🎬 MP4</button>
        </div>
      </div>

      <!-- On-Demand Drawing Toolbar (Hidden until user clicks ✏ Draw or Trace & Doodle) -->
      <div class="qra-draw-toolbar hidden" id="qra-draw-toolbar">
        <div class="qra-tool-group" role="group" aria-label="Drawing Tools">
          <button type="button" class="qra-tool-btn active" data-qra-tool="pen" title="Freehand pressure-sensitive pen">Pen</button>
          <button type="button" class="qra-tool-btn" data-qra-tool="brush" title="Soft organic brush">Brush</button>
          <button type="button" class="qra-tool-btn" data-qra-tool="white" title="Paint white highlights">White</button>
          <button type="button" class="qra-tool-btn" data-qra-tool="erase" title="Erase drawing strokes">Eraser</button>
          <button type="button" class="qra-tool-btn" data-qra-tool="line" title="Straight line tool">Line</button>
          <button type="button" class="qra-tool-btn" data-qra-tool="circle" title="Circle shape tool">Circle</button>
          <button type="button" class="qra-tool-btn" data-qra-tool="rect" title="Rectangle shape tool">Rect</button>
          <button type="button" class="qra-tool-btn" data-qra-tool="pan" title="Pan canvas when zoomed">Pan</button>
        </div>

        <div class="qra-draw-subrow">
          <div class="qra-brush-colors" aria-label="Stroke color">
            ${BRUSH_COLORS.map((c, i) => `<button type="button" class="qra-color-dot${i === 0 ? ' active' : ''}${c.hex === '#ffffff' ? ' is-white' : ''}" data-qra-ink="${c.hex}" style="background:${c.hex};" title="${c.label}" aria-label="${c.label}"></button>`).join('')}
            <input id="qra-ink-custom" class="qra-ink-picker" type="color" value="#141416" title="Custom stroke color" aria-label="Custom stroke color" />
          </div>

          <label class="qra-inline-slider" title="Stroke size">
            <span>Size</span>
            <input id="qra-brush-size" class="range" type="range" min="0.5" max="10" step="0.1" value="2.8" />
            <strong id="qra-brush-val" class="tabular">2.8</strong>
          </label>

          <label class="qra-inline-slider" title="Stroke opacity">
            <span>Opacity</span>
            <input id="qra-brush-opacity" class="range" type="range" min="15" max="100" step="5" value="100" />
            <strong id="qra-opacity-val" class="tabular">100%</strong>
          </label>

          <label class="qra-layer-chip" title="Stroke smoothing">
            <input id="qra-brush-smooth" type="checkbox" checked />
            <span>Smooth</span>
          </label>

          <div class="qra-mini-acts">
            <button type="button" id="qra-undo" class="btn btn-ghost btn-sm" title="Undo (Ctrl+Z)" disabled>Undo</button>
            <button type="button" id="qra-redo" class="btn btn-ghost btn-sm" title="Redo (Ctrl+Y)" disabled>Redo</button>
            <button type="button" id="qra-clear" class="btn btn-ghost btn-sm" title="Clear freehand drawing layer">Clear</button>
          </div>
        </div>
      </div>

      <div class="qra-meta-line tabular">
        <span id="qra-decoded-preview" class="qra-decoded-tag" title="Live decoded QR content"></span>
        <span id="qra-meta-info">Doodle QR · V4</span>
      </div>
    </section>

    <!-- RIGHT PANE: Defaults to Export & Live Scan Check (AI Art & Projects 1 click away) -->
    <aside class="qra-pane qra-pane-right" aria-label="Export, AI Studio & Projects">
      <div class="segmented qra-rtabs" role="tablist">
        <button type="button" class="active" data-qra-rtab="export">⬇ Export</button>
        <button type="button" data-qra-rtab="ai">✦ AI Art</button>
        <button type="button" data-qra-rtab="projects">📁 Projects</button>
      </div>

      <!-- TAB 1 (DEFAULT): High-Res Export & Multi-Pass Scan Verification -->
      <div id="qra-rtab-export" class="qra-rtab-pane">
        <div class="qra-sec">
          <span class="field-label">Download Artwork</span>
          <div class="qra-row-2">
            <div>
              <label class="field-label" for="qra-exp-fmt">Format</label>
              <select id="qra-exp-fmt" class="select">
                <option value="png" selected>PNG</option>
                <option value="png-trans">Clear PNG</option>
                <option value="jpeg">JPEG</option>
                <option value="svg">Vector SVG</option>
              </select>
            </div>
            <div>
              <label class="field-label" for="qra-exp-res">Resolution</label>
              <select id="qra-exp-res" class="select">
                <option value="1024" selected>1024 px</option>
                <option value="2048">2048 px HD</option>
                <option value="3000">3000 px Print</option>
                <option value="512">512 px</option>
              </select>
            </div>
          </div>

          <button type="button" id="qra-dl-primary" class="btn btn-primary" style="width:100%;margin-top:6px;">⬇ Download Artwork</button>
          <button type="button" id="qra-dl-video" class="btn btn-secondary btn-sm" style="width:100%;margin-top:4px;">🎬 Export Pen-Draw Video (MP4)</button>
          <div class="qra-export-row2" style="margin-top:4px;">
            <button type="button" id="qra-dl-png" class="btn btn-secondary btn-sm" style="flex:1;">PNG</button>
            <button type="button" id="qra-dl-svg" class="btn btn-secondary btn-sm" style="flex:1;">SVG</button>
            <button type="button" id="qra-copy-img" class="btn btn-secondary btn-sm" style="flex:1;">Copy</button>
          </div>
        </div>

        <div class="qra-sec qra-val-card">
          <div class="qra-sec-head">
            <span class="field-label" style="margin:0;">Phone Scan Check</span>
            <button type="button" id="qra-run-val" class="btn btn-ghost btn-sm qra-shuffle-btn">↻ Re-test</button>
          </div>
          <div id="qra-val-summary" class="qra-val-summary is-checking">Checking with ZXing &amp; jsQR…</div>
          <button type="button" id="qra-val-heal-btn" class="btn btn-primary btn-sm qra-val-heal-btn hidden">✦ Auto-Heal QR (Keep Drawing)</button>
          <div class="qra-val-list" id="qra-val-list">
            <div class="qra-val-row" data-val-k="full"><span>Full Resolution (1024px)</span><b class="qra-val-pill">…</b></div>
            <div class="qra-val-row" data-val-k="reduced"><span>Small Print (320px)</span><b class="qra-val-pill">…</b></div>
            <div class="qra-val-row" data-val-k="jpeg"><span>Compressed Photo (JPEG)</span><b class="qra-val-pill">…</b></div>
            <div class="qra-val-row" data-val-k="camera"><span>Blurry / Tilted Camera</span><b class="qra-val-pill">…</b></div>
          </div>
          <div class="qra-val-dec"><span>Opens:</span> <code id="qra-val-decoded">—</code></div>
        </div>
      </div>

      <!-- TAB 2: AI & Prompt Art Studio -->
      <div id="qra-rtab-ai" class="qra-rtab-pane hidden">
        <div class="qra-sec">
          <span class="field-label">Curated Prompt Presets</span>
          <div class="qra-chip-grid">
            ${AI_PROMPT_PRESETS.map((p, i) => `<button type="button" class="qra-chip qra-chip-xs${i === 0 ? ' active' : ''}" data-qra-ai-preset="${p.id}">${p.icon} ${p.label}</button>`).join('')}
          </div>
        </div>

        <div class="qra-sec">
          <label class="field-label" for="qra-ai-prompt">Artistic Prompt</label>
          <textarea id="qra-ai-prompt" class="input qra-ai-textarea" rows="4">${AI_PROMPT_PRESETS[0].prompt}</textarea>
        </div>

        <div class="qra-sec">
          <div class="qra-slider-head">
            <label class="field-label" for="qra-ai-creativity" style="margin:0;">Creativity</label>
            <strong id="qra-ai-creativity-val" class="tabular">65%</strong>
          </div>
          <input id="qra-ai-creativity" class="range" type="range" min="10" max="100" step="5" value="65" />

          <div class="qra-slider-head" style="margin-top:6px;">
            <label class="field-label" for="qra-ai-detail" style="margin:0;">Detail</label>
            <strong id="qra-ai-detail-val" class="tabular">75%</strong>
          </div>
          <input id="qra-ai-detail" class="range" type="range" min="10" max="100" step="5" value="75" />
        </div>

        <div class="qra-ai-cta-row">
          <button type="button" id="qra-ai-gen" class="btn btn-primary btn-sm" style="flex:1;">✦ Generate 4 Variations</button>
          <button type="button" id="qra-ai-regen" class="btn btn-secondary btn-sm" title="Regenerate with new seeds">↻</button>
        </div>

        <div id="qra-ai-progress" class="qra-ai-progress hidden">
          <div class="qra-ai-bar"><i id="qra-ai-bar-fill"></i></div>
          <span id="qra-ai-status">Generating scannable variations…</span>
        </div>

        <div class="qra-sec">
          <div class="qra-sec-head">
            <span class="field-label" style="margin:0;">Generated Variations</span>
            <button type="button" id="qra-ai-apply" class="btn btn-secondary btn-sm qra-shuffle-btn" disabled>Apply to Canvas</button>
          </div>
          <div id="qra-ai-grid" class="qra-ai-grid">
            <div class="qra-ai-empty">Click <strong>Generate 4 Variations</strong> to render scannable prompt-driven QR art options here.</div>
          </div>
        </div>

        <details class="qra-details">
          <summary>External AI Connector (Optional)</summary>
          <div class="qra-details-body">
            <label class="field-label" for="qra-ai-provider">Engine Provider</label>
            <select id="qra-ai-provider" class="select">
              <option value="local" selected>Built-in Procedural Engine (Offline)</option>
              <option value="a1111">Stable Diffusion WebUI + ControlNet</option>
              <option value="comfyui">ComfyUI API Endpoint</option>
              <option value="custom">Custom HTTP Image API</option>
            </select>
            <div id="qra-ai-ext-fields" class="hidden qra-mini-stack">
              <input id="qra-ai-endpoint" class="input" type="url" placeholder="http://127.0.0.1:7860 or https://your-api/qr" />
              <input id="qra-ai-key" class="input" type="password" placeholder="Optional API Bearer token (session only)" autocomplete="off" />
              <span class="qra-note-hint">Sends a black-and-white structural reference QR to your endpoint, preserves finder/alignment anchors, and automatically validates &amp; retries with ZXing. Falls back cleanly to local rendering if unreachable.</span>
            </div>
          </div>
        </details>
      </div>

      <!-- TAB 3: Local Project Manager -->
      <div id="qra-rtab-projects" class="qra-rtab-pane hidden">
        <div class="qra-sec">
          <div class="qra-ai-cta-row">
            <button type="button" id="qra-proj-save" class="btn btn-primary btn-sm" style="flex:1;">Save Current Project</button>
            <button type="button" id="qra-proj-export-json" class="btn btn-secondary btn-sm" title="Export configuration JSON">JSON ⬇</button>
            <label class="btn btn-secondary btn-sm" style="cursor:pointer;" title="Import project JSON">
              <span>⬆</span>
              <input id="qra-proj-import-json" type="file" accept=".json,application/json" class="hidden" />
            </label>
          </div>
        </div>

        <div class="qra-sec">
          <span class="field-label">Saved Local Projects</span>
          <div id="qra-proj-list" class="qra-proj-list"></div>
        </div>

        <div class="qra-sec">
          <span class="field-label">Example Starter Projects</span>
          <div id="qra-example-list" class="qra-proj-list"></div>
        </div>
      </div>
    </aside>
  </div>
</div>`;

  // DOM helpers
  const $ = (sel) => workspaceHost.querySelector(sel);
  const $$ = (sel) => Array.from(workspaceHost.querySelectorAll(sel));

  const shell = $('#qra-studio-shell');
  const canvas = $('#qra-canvas');
  const ctx = canvas.getContext('2d', { willReadFrequently: true });
  const viewport = $('#qra-viewport');
  const canvasStage = $('#qra-canvas-stage');
  const sketchOverlay = $('#qra-sketch-overlay');
  const sketchLabel = $('#qra-sketch-label');
  const scanBadge = $('#qra-scan-badge');
  const scanText = $('#qra-scan-text');
  const healBtn = $('#qra-heal-btn');
  const drawToggleBtn = $('#qra-draw-toggle-btn');
  const drawToolbarEl = $('#qra-draw-toolbar');
  const layerPillsEl = $('#qra-layer-pills');
  const compareBtn = $('#qra-compare-btn');
  const compareBar = $('#qra-compare-bar');
  const compareSlider = $('#qra-compare-slider');
  const compareLine = $('#qra-compare-line');
  const origOverlayBtn = $('#qra-orig-overlay-btn');
  const fullscreenBtn = $('#qra-fullscreen-btn');
  const projNameInput = $('#qra-proj-name');
  const quickSaveBtn = $('#qra-quick-save');

  const urlInput = $('#qra-url');
  const textValInput = $('#qra-text-val');
  const emailToInput = $('#qra-email-to');
  const emailSubInput = $('#qra-email-sub');
  const wifiSsidInput = $('#qra-wifi-ssid');
  const wifiPassInput = $('#qra-wifi-pass');
  const wifiSecSel = $('#qra-wifi-sec');
  const logoFileIn = $('#qra-logo-file');
  const logoClearBtn = $('#qra-logo-clear');

  const moreStylesDetails = $('#qra-more-styles');
  const moreStylesLbl = $('#qra-more-styles-lbl');
  const varShuffleBtn = $('#qra-var-shuffle');
  const doodleNoteBox = $('#qra-doodle-note-box');
  const noteTextarea = $('#qra-note-text');
  const doodleFitNoteEl = $('#qra-doodle-fit-note');
  const shuffleDoodleBtn = $('#qra-shuffle-doodle');
  const doodleBackBtn = $('#qra-doodle-back');
  const doodleMp4Btn = $('#qra-doodle-mp4');
  const replayDoodleBtn = $('#qra-replay-doodle');
  const dockPngBtn = $('#qra-dock-png');
  const dockSvgBtn = $('#qra-dock-svg');
  const traceBox = $('#qra-trace-box');
  const traceProgressEl = $('#qra-trace-progress');
  const ghostTextarea = $('#qra-ghost-text');
  const ghostImgIn = $('#qra-ghost-img');
  const ghostClearBtn = $('#qra-ghost-clear');
  const traceAutoFillBtn = $('#qra-trace-autofill');
  const traceRoundedCb = $('#qra-trace-rounded');
  const starterField = $('#qra-starter-field');
  const imgFileIn = $('#qra-img-file');

  const ecSel = $('#qra-ec-sel');
  const marginIn = $('#qra-margin');
  const marginVal = $('#qra-margin-val');
  const versionIn = $('#qra-version');
  const versionVal = $('#qra-version-val');
  const fgColIn = $('#qra-fg-col');
  const bgColIn = $('#qra-bg-col');
  const morphCb = $('#qra-morph');
  const guardCb = $('#qra-guard');

  const zoomOutBtn = $('#qra-zoom-out');
  const zoomInBtn = $('#qra-zoom-in');
  const zoomFitBtn = $('#qra-zoom-fit');
  const zoomLabel = $('#qra-zoom-label');
  const layerArtCb = $('#qra-layer-art');
  const layerDrawCb = $('#qra-layer-draw');
  const showGuidesCb = $('#qra-show-guides');

  const brushSizeIn = $('#qra-brush-size');
  const brushSizeVal = $('#qra-brush-val');
  const brushOpIn = $('#qra-brush-opacity');
  const brushOpVal = $('#qra-opacity-val');
  const brushSmoothCb = $('#qra-brush-smooth');
  const inkCustomIn = $('#qra-ink-custom');
  const undoBtn = $('#qra-undo');
  const redoBtn = $('#qra-redo');
  const clearBtn = $('#qra-clear');
  const metaInfoEl = $('#qra-meta-info');
  const decodedPreviewEl = $('#qra-decoded-preview');

  const aiPromptEl = $('#qra-ai-prompt');
  const aiCreatIn = $('#qra-ai-creativity');
  const aiCreatVal = $('#qra-ai-creativity-val');
  const aiDetailIn = $('#qra-ai-detail');
  const aiDetailVal = $('#qra-ai-detail-val');
  const aiGenBtn = $('#qra-ai-gen');
  const aiRegenBtn = $('#qra-ai-regen');
  const aiProgressEl = $('#qra-ai-progress');
  const aiBarFill = $('#qra-ai-bar-fill');
  const aiStatusEl = $('#qra-ai-status');
  const aiGridEl = $('#qra-ai-grid');
  const aiApplyBtn = $('#qra-ai-apply');
  const aiProviderSel = $('#qra-ai-provider');
  const aiExtFields = $('#qra-ai-ext-fields');
  const aiEndpointIn = $('#qra-ai-endpoint');
  const aiKeyIn = $('#qra-ai-key');

  const runValBtn = $('#qra-run-val');
  const valSummaryEl = $('#qra-val-summary');
  const valHealBtn = $('#qra-val-heal-btn');
  const valListEl = $('#qra-val-list');
  const valDecodedEl = $('#qra-val-decoded');
  const expFmtSel = $('#qra-exp-fmt');
  const expResSel = $('#qra-exp-res');
  const dlPrimaryBtn = $('#qra-dl-primary');
  const dlVideoBtn = $('#qra-dl-video');
  const dlPngBtn = $('#qra-dl-png');
  const dlSvgBtn = $('#qra-dl-svg');
  const copyImgBtn = $('#qra-copy-img');

  const projSaveBtn = $('#qra-proj-save');
  const projExportJsonBtn = $('#qra-proj-export-json');
  const projImportJsonIn = $('#qra-proj-import-json');
  const projListEl = $('#qra-proj-list');
  const exampleListEl = $('#qra-example-list');

  // Layered offscreen canvases
  const doodleCanvas = document.createElement('canvas');
  doodleCanvas.width = CANVAS_RES;
  doodleCanvas.height = CANVAS_RES;
  const dctx = doodleCanvas.getContext('2d', { willReadFrequently: true });

  const exportCanvas = document.createElement('canvas');
  exportCanvas.width = CANVAS_RES;
  exportCanvas.height = CANVAS_RES;
  const ectx = exportCanvas.getContext('2d', { willReadFrequently: true });

  // Preview shape overlay canvas (live Line/Circle/Rect preview while dragging)
  const previewShapeCanvas = document.createElement('canvas');
  previewShapeCanvas.width = CANVAS_RES;
  previewShapeCanvas.height = CANVAS_RES;
  const sctx = previewShapeCanvas.getContext('2d');

  // State
  const state = {
    projectId: null,
    projectName: 'Untitled QR Art',
    contentType: 'url', // 'url' | 'text' | 'email' | 'wifi'
    style: 'doodle',
    palette: 'mono',
    fg: '#141416',
    bg: '#ffffff',
    ecMode: 'AUTO',
    quiet: 4,
    minVersion: 3,
    traceVersion: 1,
    doodleVersion: 3,
    template: 'none',
    doodleNote: DEFAULT_DOODLE_NOTE,
    doodleVibe: 'stickers',
    doodleInk: '#000000',
    doodleSeed: 1,
    doodleArt: null, // Active Arman Khan MIT doodle-qr art object
    doodleHistory: [], // Back history stack of generated doodle/icons pages
    doodleSearching: false,
    traceMask: -1,
    traceGhostText: '',
    traceGhostImg: null,
    traceRounded: false,
    traceAutoFilled: false,
    logoImg: null,
    uploadedImg: null,
    externalAiImg: null,
    aiPrompt: AI_PROMPT_PRESETS[0].prompt,
    aiCreativity: 0.65,
    aiDetail: 0.75,
    aiVariations: [],
    aiSelectedIdx: -1,
    tool: 'pen', // 'pen' | 'brush' | 'white' | 'erase' | 'line' | 'circle' | 'rect' | 'pan'
    inkHex: '#141416',
    brushSize: 2.8,
    brushOpacity: 1.0,
    brushSmooth: true,
    zoom: 1,
    panX: 0,
    panY: 0,
    showArtLayer: true,
    showDrawLayer: true,
    showGuides: false,
    showOrigOverlay: false,
    drawMode: false,
    compareMode: false,
    compareSplit: 50,
    morphQart: true,
    autoGuard: true,
    healLevel: 0,
    qrInfo: null,
    lastInspection: null,
    lastAnimPlan: null,
    lastVectorSvg: null,
    lastValidation: null,
    lastScanOk: false,
    lastDecoded: '',
  };

  // Undo / Redo stack for drawing layer
  const undoStack = [];
  const redoStack = [];
  function pushUndo() {
    undoStack.push(dctx.getImageData(0, 0, CANVAS_RES, CANVAS_RES));
    if (undoStack.length > 25) undoStack.shift();
    redoStack.length = 0;
    syncHistoryButtons();
  }
  function syncHistoryButtons() {
    undoBtn.disabled = undoStack.length === 0;
    redoBtn.disabled = redoStack.length === 0;
  }

  function getActivePayload() {
    if (state.contentType === 'text') {
      return textValInput.value.trim() || 'Hello from Sac-Norad!';
    }
    if (state.contentType === 'email') {
      const to = emailToInput.value.trim() || 'hello@sac-norad.net';
      const sub = emailSubInput.value.trim();
      return sub ? `mailto:${to}?subject=${encodeURIComponent(sub)}` : `mailto:${to}`;
    }
    if (state.contentType === 'wifi') {
      const sec = wifiSecSel.value || 'WPA';
      const ssid = escapeWifi(wifiSsidInput.value.trim() || 'Home-WiFi');
      const pass = sec === 'nopass' ? '' : escapeWifi(wifiPassInput.value);
      return `WIFI:T:${sec};S:${ssid};P:${pass};H:false;;`;
    }
    return urlInput.value.trim() || 'https://sac-norad.net';
  }

  function getActivePalette() {
    const base = PALETTES[state.palette] || PALETTES.mono;
    if (state.palette === 'mono') {
      return { ...base, tl: state.fg, tr: state.fg, bl: state.fg, br: state.fg, ink: state.fg, bg: state.bg };
    }
    return { ...base, ink: state.fg, bg: state.bg };
  }

  function getEffectiveEcLevel() {
    if (state.ecMode !== 'AUTO') return state.ecMode;
    if (state.logoImg) return 'H';
    if (state.style === 'doodle' || state.style === 'trace') return 'L';
    if (state.style === 'topo' || state.style === 'lineart') return 'M';
    return 'H';
  }

  function sampleArtTargets(size) {
    if (!state.morphQart) return { target: null, priority: null };
    const quiet = state.quiet;
    const total = size + quiet * 2;
    const cell = CANVAS_RES / total;
    const dData = dctx.getImageData(0, 0, CANVAS_RES, CANVAS_RES).data;

    let imgData = null;
    if (state.uploadedImg) {
      const tmp = document.createElement('canvas');
      tmp.width = size;
      tmp.height = size;
      const g = tmp.getContext('2d', { willReadFrequently: true });
      g.fillStyle = '#ffffff';
      g.fillRect(0, 0, size, size);
      const im = state.uploadedImg;
      const sc = Math.min(size / im.width, size / im.height);
      const dw = im.width * sc;
      const dh = im.height * sc;
      g.drawImage(im, (size - dw) / 2, (size - dh) / 2, dw, dh);
      imgData = g.getImageData(0, 0, size, size).data;
    }

    const target = Array.from({ length: size }, () => new Int8Array(size).fill(-1));
    const priority = Array.from({ length: size }, () => new Float32Array(size));
    let any = false;

    for (let r = 0; r < size; r++) {
      for (let c = 0; c < size; c++) {
        const cx = Math.round((c + quiet + 0.5) * cell);
        const cy = Math.round((r + quiet + 0.5) * cell);
        const idx = (cy * CANVAS_RES + cx) * 4;
        const alpha = dData[idx + 3] / 255;
        if (alpha > 0.35) {
          const lum = 0.299 * dData[idx] + 0.587 * dData[idx + 1] + 0.114 * dData[idx + 2];
          target[r][c] = lum < 148 ? 1 : 0;
          priority[r][c] = 14.0;
          any = true;
        } else if (imgData) {
          const pi = (r * size + c) * 4;
          const lum = 0.299 * imgData[pi] + 0.587 * imgData[pi + 1] + 0.114 * imgData[pi + 2];
          target[r][c] = lum < 145 ? 1 : 0;
          priority[r][c] = 2.0 + (Math.abs(lum - 145) / 145) * 4.0;
          any = true;
        }
      }
    }
    return any ? { target, priority } : { target: null, priority: null };
  }

  function applyTemplate(tplName) {
    state.template = tplName;
    state.uploadedImg = null;
    state.healLevel = 0;
    dctx.clearRect(0, 0, CANVAS_RES, CANVAS_RES);

    const payload = getActivePayload();
    const previewInfo = solveQartMatrix({ text: payload, ecLevel: 'H', minVersion: Math.max(3, state.minVersion) });
    const size = previewInfo.size;
    const quiet = state.quiet;
    const cell = CANVAS_RES / (size + quiet * 2);
    const pal = getActivePalette();
    const gx = (col) => (col + quiet) * cell;
    const gy = (row) => (row + quiet) * cell;

    if (tplName === 'cyclops') {
      const u = cell * (size / 27) * 0.92;
      drawCyclopsCharacter(dctx, gx(size * 0.36), gy(size * 0.40), u, { bodyColor: pal.ink, brushColor: pal.tl, brushSide: -1, wink: true });
      drawCyclopsCharacter(dctx, gx(size * 0.67), gy(size * 0.39), u, { bodyColor: pal.ink, brushColor: pal.tr, brushSide: 1, wink: false });
      drawCyclopsCharacter(dctx, gx(size * 0.49), gy(size * 0.68), u * 1.04, { bodyColor: pal.ink, brushColor: pal.bl, brushSide: 1, hasPalette: true });
    } else if (tplName === 'heart') {
      const s = cell * size * 0.118;
      dctx.save();
      dctx.translate(CANVAS_RES / 2, CANVAS_RES / 2 + s * 0.15);
      const hp = (sc) => {
        dctx.beginPath();
        dctx.moveTo(0, 1.05 * sc);
        dctx.bezierCurveTo(-1.85 * sc, -0.05 * sc, -1.75 * sc, -1.55 * sc, -0.78 * sc, -1.55 * sc);
        dctx.bezierCurveTo(-0.22 * sc, -1.55 * sc, 0, -1.05 * sc, 0, -0.82 * sc);
        dctx.bezierCurveTo(0, -1.05 * sc, 0.22 * sc, -1.55 * sc, 0.78 * sc, -1.55 * sc);
        dctx.bezierCurveTo(1.75 * sc, -1.55 * sc, 1.85 * sc, -0.05 * sc, 0, 1.05 * sc);
        dctx.closePath();
      };
      dctx.fillStyle = '#ffffff';
      hp(s * 1.24);
      dctx.fill();
      dctx.fillStyle = '#c62828';
      hp(s);
      dctx.fill();
      dctx.restore();
    } else if (tplName === 'smiley') {
      const r = cell * size * 0.15;
      dctx.save();
      dctx.fillStyle = '#ffffff';
      dctx.beginPath();
      dctx.arc(CANVAS_RES / 2, CANVAS_RES / 2, r * 1.22, 0, Math.PI * 2);
      dctx.fill();
      dctx.strokeStyle = pal.ink;
      dctx.lineWidth = r * 0.22;
      dctx.beginPath();
      dctx.arc(CANVAS_RES / 2, CANVAS_RES / 2, r, 0, Math.PI * 2);
      dctx.stroke();
      dctx.fillStyle = pal.ink;
      dctx.beginPath();
      dctx.arc(CANVAS_RES / 2 - r * 0.34, CANVAS_RES / 2 - r * 0.2, r * 0.14, 0, Math.PI * 2);
      dctx.arc(CANVAS_RES / 2 + r * 0.34, CANVAS_RES / 2 - r * 0.2, r * 0.14, 0, Math.PI * 2);
      dctx.fill();
      dctx.lineCap = 'round';
      dctx.beginPath();
      dctx.arc(CANVAS_RES / 2, CANVAS_RES / 2 + r * 0.05, r * 0.52, 0.22 * Math.PI, 0.78 * Math.PI);
      dctx.stroke();
      dctx.restore();
    } else if (tplName === 'hi') {
      const bw = cell * size * 0.36;
      const bh = cell * size * 0.22;
      dctx.save();
      dctx.fillStyle = '#ffffff';
      dctx.strokeStyle = pal.ink;
      dctx.lineWidth = cell * 0.42;
      dctx.beginPath();
      if (dctx.roundRect) dctx.roundRect(CANVAS_RES / 2 - bw / 2, CANVAS_RES / 2 - bh / 2, bw, bh, bh * 0.42);
      else dctx.rect(CANVAS_RES / 2 - bw / 2, CANVAS_RES / 2 - bh / 2, bw, bh);
      dctx.fill();
      dctx.stroke();
      dctx.fillStyle = pal.ink;
      dctx.textAlign = 'center';
      dctx.textBaseline = 'middle';
      dctx.font = `900 ${Math.round(bh * 0.64)}px -apple-system, BlinkMacSystemFont, "Inter", sans-serif`;
      dctx.fillText('HI!', CANVAS_RES / 2, CANVAS_RES / 2 + bh * 0.04);
      dctx.restore();
    }
    undoStack.length = 0;
    redoStack.length = 0;
    syncHistoryButtons();
  }

  function drawSplatterStyle(targetCtx, qrInfo, pal, quiet, transparentBg) {
    const { size, matrix, roles, alignCenters } = qrInfo;
    const cell = CANVAS_RES / (size + quiet * 2);
    if (!transparentBg) {
      targetCtx.fillStyle = pal.bg;
      targetCtx.fillRect(0, 0, CANVAS_RES, CANVAS_RES);
    }
    if (state.uploadedImg) {
      const im = state.uploadedImg;
      const drawW = size * cell;
      const sc = Math.min(drawW / im.width, drawW / im.height);
      const iw = im.width * sc;
      const ih = im.height * sc;
      targetCtx.save();
      targetCtx.globalAlpha = 0.22;
      targetCtx.drawImage(im, (CANVAS_RES - iw) / 2, (CANVAS_RES - ih) / 2, iw, ih);
      targetCtx.restore();
    }

    const isBottomRightAlign = (r, c) => {
      if (state.template !== 'cyclops' || alignCenters.length < 2) return false;
      const last = alignCenters[alignCenters.length - 1];
      return Math.abs(r - last) <= 2 && Math.abs(c - last) <= 2;
    };

    for (let r = 0; r < size; r++) {
      for (let c = 0; c < size; c++) {
        if (!matrix[r][c] || roles[r][c] === ROLE.FINDER || isBottomRightAlign(r, c)) continue;
        const cx = (c + quiet + 0.5) * cell;
        const cy = (r + quiet + 0.5) * cell;
        const col = zoneColor(r, c, size, pal);
        targetCtx.fillStyle = col;
        const jx = (hash2(r, c, state.doodleSeed + 1) - 0.5) * cell * 0.16;
        const jy = (hash2(r, c, state.doodleSeed + 2) - 0.5) * cell * 0.16;
        const rad = cell * (0.46 + hash2(r, c, state.doodleSeed + 3) * 0.13);
        targetCtx.beginPath();
        targetCtx.ellipse(cx + jx, cy + jy, rad, rad * (0.86 + hash2(r, c, 4) * 0.26), hash2(r, c, 5) * Math.PI, 0, Math.PI * 2);
        targetCtx.fill();
        if (c + 1 < size && matrix[r][c + 1] && roles[r][c + 1] !== ROLE.FINDER) {
          targetCtx.beginPath();
          targetCtx.ellipse(cx + cell * 0.5, cy + jy * 0.5, cell * 0.52, cell * 0.36, 0, 0, Math.PI * 2);
          targetCtx.fill();
        }
        if (r + 1 < size && matrix[r + 1][c] && roles[r + 1][c] !== ROLE.FINDER) {
          targetCtx.beginPath();
          targetCtx.ellipse(cx + jx * 0.5, cy + cell * 0.5, cell * 0.36, cell * 0.52, 0, 0, Math.PI * 2);
          targetCtx.fill();
        }
      }
    }

    const drawF = (r0, c0, col) => {
      const x0 = (c0 + quiet) * cell;
      const y0 = (r0 + quiet) * cell;
      const b = (x, y, w, h, rad, fill) => {
        targetCtx.fillStyle = fill;
        targetCtx.beginPath();
        if (targetCtx.roundRect) targetCtx.roundRect(x, y, w, h, rad);
        else targetCtx.rect(x, y, w, h);
        targetCtx.fill();
      };
      b(x0, y0, 7 * cell, 7 * cell, cell * 0.72, col);
      b(x0 + cell, y0 + cell, 5 * cell, 5 * cell, cell * 0.48, pal.bg);
      b(x0 + 2 * cell, y0 + 2 * cell, 3 * cell, 3 * cell, cell * 0.38, col);
    };
    drawF(0, 0, pal.tl);
    drawF(0, size - 7, pal.tr);
    drawF(size - 7, 0, pal.bl);
  }

  function drawCenterLogo(targetCtx, qrInfo, quiet, bg) {
    if (!state.logoImg) return;
    const { size } = qrInfo;
    const cell = CANVAS_RES / (size + quiet * 2);
    const logoDim = size * cell * 0.21;
    const pad = cell * 0.55;
    const cx = CANVAS_RES / 2;
    const cy = CANVAS_RES / 2;
    targetCtx.save();
    targetCtx.fillStyle = bg;
    targetCtx.beginPath();
    if (targetCtx.roundRect) targetCtx.roundRect(cx - logoDim / 2 - pad, cy - logoDim / 2 - pad, logoDim + pad * 2, logoDim + pad * 2, pad * 1.4);
    else targetCtx.rect(cx - logoDim / 2 - pad, cy - logoDim / 2 - pad, logoDim + pad * 2, logoDim + pad * 2);
    targetCtx.fill();
    const im = state.logoImg;
    const sc = Math.min(logoDim / im.width, logoDim / im.height);
    const dw = im.width * sc;
    const dh = im.height * sc;
    targetCtx.drawImage(im, cx - dw / 2, cy - dh / 2, dw, dh);
    targetCtx.restore();
  }

  function applyAutoGuardOverlay(targetCtx, qrInfo, pal, quiet) {
    let rawImg = targetCtx.getImageData(0, 0, CANVAS_RES, CANVAS_RES);
    let insp = inspectRenderedQr(qrInfo, rawImg, quiet);
    if (!state.autoGuard && state.healLevel === 0) return insp;

    const { size } = qrInfo;
    const cell = CANVAS_RES / (size + quiet * 2);
    const maxAllowedRatio = state.healLevel >= 2 ? 0.0 : state.healLevel === 1 ? 0.2 : 0.42;
    const needPin = [];

    for (const cl of insp.clashes) {
      if (cl.role <= ROLE.VERSION) needPin.push(cl);
    }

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
      const sorted = Array.from(bm.values()).sort((a, b2) => a.length - b2.length);
      for (let i = 0; i < bm.size - maxOkPerBlock; i++) {
        for (const cl of sorted[i]) needPin.push(cl);
      }
    }

    if (needPin.length > 0) {
      for (const cl of needPin) {
        const cx = (cl.c + quiet + 0.5) * cell;
        const cy = (cl.r + quiet + 0.5) * cell;
        const pinR = cl.role <= ROLE.VERSION ? cell * 0.46 : state.healLevel >= 1 ? cell * 0.44 : cell * 0.39;
        targetCtx.fillStyle = cl.expected ? pal.ink : pal.bg;
        targetCtx.beginPath();
        targetCtx.arc(cx, cy, pinR, 0, Math.PI * 2);
        targetCtx.fill();
      }
      rawImg = targetCtx.getImageData(0, 0, CANVAS_RES, CANVAS_RES);
      insp = inspectRenderedQr(qrInfo, rawImg, quiet);
    }
    return insp;
  }

  let animRaf = 0;
  let typingAnimTimer = 0;
  let doodleSearchSeq = 0;
  let doodleAnimRun = 0;
  let doodleDebounceTimer = 0;
  let videoExportBusy = false;
  let prebakedNext = null; // { key, live, promise } — silently pre-bakes next Shuffle like Arman's qr.arman.wtf!

  const isArmanDoodleStyle = () => state.style === 'doodle' || state.style === 'icons';

  function cancelPrebake() {
    if (prebakedNext) {
      prebakedNext.live = false;
      prebakedNext = null;
    }
  }

  function setSketchOverlay(active, label = '') {
    if (!sketchOverlay) return;
    sketchOverlay.classList.toggle('hidden', !active);
    if (label && sketchLabel) sketchLabel.textContent = label;
  }

  function buildArmanQrInfo(art, payload) {
    const size = art.size;
    const version = Math.max(1, Math.round((size - 17) / 4));
    return {
      version,
      size,
      matrix: art.matrix,
      ecLevel: art.style === 'icons' ? 'M' : 'L',
      maskId: 'Auto',
      encodedText: payload,
      controlledBits: 'qart',
      quiet: art.quiet ?? DOODLE_QUIET,
      mode: art.style === 'icons' ? 'icons' : 'doodle',
    };
  }

  function stopSelfDoodleAnim() {
    doodleAnimRun++;
    if (animRaf) {
      cancelAnimationFrame(animRaf);
      animRaf = 0;
    }
  }

  function applyViewportTransform() {
    canvasStage.style.transform = `translate(${state.panX}px, ${state.panY}px) scale(${state.zoom})`;
    zoomLabel.textContent = `${Math.round(state.zoom * 100)}%`;
    if (!state.drawMode) {
      canvas.style.cursor = state.zoom > 1 ? 'grab' : 'default';
    }
  }

  function blitFinalDisplay(qrInfo, insp) {
    if (!qrInfo) return;
    const isTrace = state.style === 'trace';
    const { size } = qrInfo;
    const quiet = qrInfo.quiet ?? state.quiet;
    const cell = CANVAS_RES / (size + quiet * 2);
    const pal = getActivePalette();

    ctx.clearRect(0, 0, CANVAS_RES, CANVAS_RES);
    if (state.showArtLayer) {
      ctx.drawImage(exportCanvas, 0, 0);
    } else {
      ctx.fillStyle = pal.bg;
      ctx.fillRect(0, 0, CANVAS_RES, CANVAS_RES);
      if (state.showDrawLayer) ctx.drawImage(doodleCanvas, 0, 0);
    }

    // Live in-progress shape preview (Line / Circle / Rect)
    ctx.drawImage(previewShapeCanvas, 0, 0);

    // Optional Original QR translucent overlay
    if (state.showOrigOverlay) {
      const refCnv = buildStructuralQrCanvas(qrInfo, { sizePx: CANVAS_RES, quiet, fg: '#0071e3', bg: 'rgba(255,255,255,0)' });
      ctx.save();
      ctx.globalAlpha = 0.34;
      ctx.drawImage(refCnv, 0, 0);
      ctx.restore();
    }

    // Interactive Before / After split comparison (Left = Original QR, Right = Artistic QR)
    if (state.compareMode) {
      const splitPx = Math.round((state.compareSplit / 100) * CANVAS_RES);
      const refCnv = buildStructuralQrCanvas(qrInfo, { sizePx: CANVAS_RES, quiet, fg: '#141416', bg: '#ffffff' });
      ctx.save();
      ctx.beginPath();
      ctx.rect(0, 0, splitPx, CANVAS_RES);
      ctx.clip();
      ctx.drawImage(refCnv, 0, 0);
      ctx.restore();
    }

    if (isTrace && state.traceGhostImg) {
      const im = state.traceGhostImg;
      const drawW = size * cell;
      const sc = Math.min(drawW / im.width, drawW / im.height);
      const iw = im.width * sc;
      const ih = im.height * sc;
      ctx.save();
      ctx.globalAlpha = 0.24;
      ctx.drawImage(im, (CANVAS_RES - iw) / 2, (CANVAS_RES - ih) / 2, iw, ih);
      ctx.restore();
    }

    if (isTrace && state.traceGhostText.trim()) {
      drawGhostLightboxStencil(ctx, state.traceGhostText, size, CANVAS_RES, quiet);
    }

    if (state.showGuides && qrInfo.roles && insp?.sampled) {
      drawRebaneTargetOverlay(ctx, qrInfo, insp, {
        canvasRes: CANVAS_RES,
        quiet,
        highlightMode: isTrace ? 'trace' : 'inspect',
      });
    }
  }

  function playSelfDoodleAnim(durationMs = 1350) {
    stopSelfDoodleAnim();
    const plan = state.lastAnimPlan;
    const qrInfo = state.qrInfo;
    const insp = state.lastInspection;
    if (!plan || !qrInfo || !insp) return;
    const startTs = performance.now();
    const step = (now) => {
      const rawT = Math.min(1, (now - startTs) / durationMs);
      const eased = 1 - Math.pow(1 - rawT, 2.2);
      renderDoodleAnimFrame(ctx, plan, eased);
      if (state.showGuides) {
        drawRebaneTargetOverlay(ctx, qrInfo, insp, { canvasRes: CANVAS_RES, quiet: state.quiet, highlightMode: state.style === 'trace' ? 'trace' : 'inspect' });
      }
      if (rawT < 1) animRaf = requestAnimationFrame(step);
      else {
        animRaf = 0;
        blitFinalDisplay(qrInfo, insp);
      }
    };
    animRaf = requestAnimationFrame(step);
  }

  /** Render artwork onto `targetCtx` (used both for live canvas AND transparent/high-res export!). */
  function renderToTarget(targetCtx, { transparentBg = false } = {}) {
    const payload = getActivePayload();
    const pal = getActivePalette();
    const ecLevel = getEffectiveEcLevel();
    const quiet = state.quiet;
    const isTrace = state.style === 'trace';
    const isDoodle = state.style === 'doodle';
    const preferAlnum = isTrace || isDoodle;
    const forcedMask = isTrace ? state.traceMask : -1;
    const drawLayerInput = state.showDrawLayer ? doodleCanvas : null;

    let qrInfo = null;
    let insp = null;
    let vectorSvg = null;

    if (isDoodle) {
      insp = solveAndRenderDoodleQr(targetCtx, {
        text: payload,
        ecLevel,
        minVersion: state.minVersion,
        preferAlnum,
        noteText: state.doodleNote,
        doodleCanvas: drawLayerInput,
        canvasRes: CANVAS_RES,
        quiet,
        pal,
        seed: state.doodleSeed,
        healLevel: state.healLevel,
        autoGuard: state.autoGuard,
        vibe: state.doodleVibe,
      });
      qrInfo = insp.qrInfo;
      vectorSvg = !state.logoImg ? insp.vectorSvg || null : null;
      if (state.logoImg) {
        drawCenterLogo(targetCtx, qrInfo, quiet, pal.bg);
        insp = inspectRenderedQr(qrInfo, targetCtx.getImageData(0, 0, CANVAS_RES, CANVAS_RES), quiet);
      }
    } else {
      const probe = solveQartMatrix({ text: payload, ecLevel, minVersion: state.minVersion, preferAlnum, forcedMask });
      const { target, priority } = sampleArtTargets(probe.size);
      qrInfo = solveQartMatrix({
        text: payload,
        ecLevel,
        minVersion: state.minVersion,
        forcedMask,
        target,
        priority,
        preferAlnum,
      });

      if (isTrace) {
        insp = renderTraceDoodleQr(targetCtx, qrInfo, drawLayerInput || doodleCanvas, {
          canvasRes: CANVAS_RES,
          quiet,
          pal,
          roundedFinders: state.traceRounded,
          healLevel: state.healLevel,
          seed: state.doodleSeed,
          randomAutoFill: state.traceAutoFilled,
        });
      } else {
        targetCtx.clearRect(0, 0, CANVAS_RES, CANVAS_RES);
        if (state.style === 'splatter') {
          drawSplatterStyle(targetCtx, qrInfo, pal, quiet, transparentBg);
        } else {
          vectorSvg = renderArtisticStyle(targetCtx, state.style, qrInfo, {
            canvasRes: CANVAS_RES,
            quiet,
            fg: state.fg,
            bg: state.bg,
            accent: pal.tr !== pal.tl ? pal.tr : null,
            pal,
            seed: state.doodleSeed,
            prompt: state.aiPrompt,
            creativity: state.aiCreativity,
            detail: state.aiDetail,
            transparentBg,
            externalImage: state.style === 'ai_art' ? state.externalAiImg : null,
          });
        }

        const hasUserDraw =
          drawLayerInput &&
          dctx.getImageData(0, 0, CANVAS_RES, CANVAS_RES).data.some((v, idx) => idx % 4 === 3 && v > 20);
        if (hasUserDraw) {
          targetCtx.drawImage(drawLayerInput, 0, 0);
          vectorSvg = null;
        }
        if (state.style === 'splatter' && state.template === 'cyclops' && qrInfo.alignCenters.length >= 2) {
          const last = qrInfo.alignCenters[qrInfo.alignCenters.length - 1];
          const cell = CANVAS_RES / (qrInfo.size + quiet * 2);
          drawAlignmentCyclops(targetCtx, (last + quiet + 0.5) * cell, (last + quiet + 0.5) * cell, cell, pal.br);
        }
        if (state.logoImg) {
          drawCenterLogo(targetCtx, qrInfo, quiet, pal.bg);
          vectorSvg = null;
        }
        if (!transparentBg) {
          insp = applyAutoGuardOverlay(targetCtx, qrInfo, pal, quiet);
        } else {
          insp = inspectRenderedQr(qrInfo, targetCtx.getImageData(0, 0, CANVAS_RES, CANVAS_RES), quiet);
        }
      }
    }

    return { qrInfo, insp, vectorSvg };
  }

  function renderSyncFallback({ skipScan = false, animate = false, fullValidation = false } = {}) {
    stopSelfDoodleAnim();
    const { qrInfo, insp, vectorSvg } = renderToTarget(ectx, { transparentBg: false });
    state.qrInfo = qrInfo;
    state.lastInspection = insp;
    state.lastAnimPlan = insp?.animPlan || null;
    state.lastVectorSvg = vectorSvg;

    if (animate && state.lastAnimPlan) {
      playSelfDoodleAnim();
    } else {
      blitFinalDisplay(qrInfo, insp);
    }

    // Update Trace dot counter HUD
    if (state.style === 'trace' && traceProgressEl) {
      const { size, roles, matrix } = qrInfo;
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
      traceProgressEl.textContent = left === 0 && lightClashes === 0 ? `✓ ${darkHit}/${darkNeed}` : `${darkHit}/${darkNeed} · ${left} left`;
      traceProgressEl.classList.toggle('is-complete', left === 0 && lightClashes === 0);
    }

    const styleMeta = ART_STYLE_META.find((m) => m.id === state.style);
    const stName = styleMeta ? styleMeta.label : state.style;
    metaInfoEl.textContent = `${stName} · V${qrInfo.version} (${qrInfo.size}×${qrInfo.size}) · EC ${qrInfo.ecLevel}`;
    versionVal.textContent = `V${qrInfo.version} (${qrInfo.size}×${qrInfo.size})`;

    if (!skipScan) scheduleValidation(fullValidation);
  }

  /** Non-destructively heal user drawings over Arman's Doodle QR / Doodle Icons by punching minimal contrast pins only on conflicting drawn modules. */
  function applyArmanDrawHeal(targetCtx, art, ink, bg, healLevel) {
    if (!art || healLevel <= 0) return;
    const size = art.size;
    const quiet = art.quiet ?? DOODLE_QUIET;
    const cell = CANVAS_RES / (size + quiet * 2);
    const drawData = dctx.getImageData(0, 0, CANVAS_RES, CANVAS_RES).data;
    const compData = targetCtx.getImageData(0, 0, CANVAS_RES, CANVAS_RES).data;
    const offsets = [
      [0, 0],
      [-0.28, 0],
      [0.28, 0],
      [0, -0.28],
      [0, 0.28],
    ];
    const inBox = (r, c, r0, c0, w) => r >= r0 && c >= c0 && r < r0 + w && c < c0 + w;
    const isStructural = (r, c) =>
      inBox(r, c, 0, 0, 8) ||
      inBox(r, c, 0, size - 8, 8) ||
      inBox(r, c, size - 8, 0, 8) ||
      r === 6 ||
      c === 6 ||
      (size > 21 && inBox(r, c, size - 9, size - 9, 5));

    const dataPinR = healLevel >= 2 ? cell * 0.45 : cell * 0.37;
    const structPinR = cell * 0.47;

    for (let r = 0; r < size; r++) {
      for (let c = 0; c < size; c++) {
        const cx = (c + quiet + 0.5) * cell;
        const cy = (r + quiet + 0.5) * cell;
        // Check if user's drawing layer actually touched this module
        let touched = false;
        for (const [ox, oy] of offsets) {
          const px = Math.max(0, Math.min(CANVAS_RES - 1, Math.round(cx + ox * cell)));
          const py = Math.max(0, Math.min(CANVAS_RES - 1, Math.round(cy + oy * cell)));
          if (drawData[(py * CANVAS_RES + px) * 4 + 3] > 24) {
            touched = true;
            break;
          }
        }
        if (!touched) continue;

        const px0 = Math.max(0, Math.min(CANVAS_RES - 1, Math.round(cx)));
        const py0 = Math.max(0, Math.min(CANVAS_RES - 1, Math.round(cy)));
        const ci = (py0 * CANVAS_RES + px0) * 4;
        const lum = 0.299 * compData[ci] + 0.587 * compData[ci + 1] + 0.114 * compData[ci + 2];
        const isDarkNow = lum < 142;
        const expectedDark = Boolean(art.matrix[r][c]);
        if (isDarkNow === expectedDark) continue;

        targetCtx.fillStyle = expectedDark ? ink : bg;
        targetCtx.beginPath();
        targetCtx.arc(cx, cy, isStructural(r, c) ? structPinR : dataPinR, 0, Math.PI * 2);
        targetCtx.fill();
      }
    }
  }

  /** Render Arman Khan's MIT Doodle QR / Doodle Icons art object onto canvas (instant re-ink & compositing). */
  async function renderCurrentDoodleArt({ animate = false, fullValidation = true, skipScan = false } = {}) {
    const art = state.doodleArt;
    if (!art) return;
    const seq = doodleSearchSeq;
    stopSelfDoodleAnim();

    const payload = getActivePayload();
    const svg = renderDoodleArtSvg(art, state.doodleInk, state.bg);
    const raster = await rasterizeDoodleSvg(svg, CANVAS_RES);
    if (seq !== doodleSearchSeq || !isArmanDoodleStyle()) return;

    ectx.clearRect(0, 0, CANVAS_RES, CANVAS_RES);
    ectx.drawImage(raster, 0, 0, CANVAS_RES, CANVAS_RES);

    const hasUserDraw =
      state.showDrawLayer &&
      dctx.getImageData(0, 0, CANVAS_RES, CANVAS_RES).data.some((v, idx) => idx % 4 === 3 && v > 20);
    if (hasUserDraw) {
      ectx.drawImage(doodleCanvas, 0, 0);
      if (state.healLevel > 0) {
        applyArmanDrawHeal(ectx, art, state.doodleInk, state.bg, state.healLevel);
      }
    }

    const qrInfo = buildArmanQrInfo(art, payload);
    if (state.logoImg) {
      drawCenterLogo(ectx, qrInfo, qrInfo.quiet, state.bg);
    }

    state.qrInfo = qrInfo;
    state.lastInspection = { eccHealthPct: 100, clashes: [], sampled: art.matrix };
    state.lastAnimPlan = null;
    state.lastVectorSvg = !hasUserDraw && !state.logoImg ? svg : null;

    const styleLbl = art.style === 'icons' ? 'Doodle Icons' : 'Text Doodle';
    metaInfoEl.textContent = `${styleLbl} · V${qrInfo.version} (${qrInfo.size}×${qrInfo.size})`;
    versionVal.textContent = `V${qrInfo.version} (${qrInfo.size}×${qrInfo.size})`;
    if (doodleBackBtn) doodleBackBtn.disabled = state.doodleHistory.length === 0;

    if (!skipScan) scheduleValidation(fullValidation);

    if (animate && !state.compareMode && !state.showOrigOverlay) {
      const myAnim = ++doodleAnimRun;
      await playDoodleReveal(art, exportCanvas, canvas, 2.2, () => doodleAnimRun === myAnim, state.bg);
      if (doodleAnimRun === myAnim && isArmanDoodleStyle()) blitFinalDisplay(qrInfo, state.lastInspection);
    } else {
      blitFinalDisplay(qrInfo, state.lastInspection);
    }
  }

  async function pickVerifiedDoodlePage(pages, payload, isCurrent) {
    if (!pages || !pages.length) return null;
    let chosen = pages[0];
    for (const cand of pages.slice(0, 6)) {
      if (!isCurrent()) return null;
      const candSvg = renderDoodleArtSvg(cand, state.doodleInk, state.bg);
      const candCanvas = await rasterizeDoodleSvg(candSvg, 512);
      const check = await runMultiPassValidation(candCanvas, payload, buildArmanQrInfo(cand, payload), { fullSuite: false });
      if (check.checks.full.ok && check.checks.reduced.ok) {
        chosen = cand;
        break;
      }
    }
    return isCurrent() ? chosen : null;
  }

  /** Silently pre-bake the next Shuffle in background workers (8.5s annealing) so Shuffle is instant AND cleaner! */
  function startPrebakeNext(key, payload, effectiveNote, look) {
    cancelPrebake();
    const ticket = { key, live: true, promise: null };
    prebakedNext = ticket;
    ticket.promise = (async () => {
      try {
        const pages = await searchDoodlePages({
          text: payload,
          message: effectiveNote,
          look,
          ms: DOODLE_NEXT_MS[look] || 8500,
          rush: DOODLE_RUSH_MS[look] || 2600,
        });
        if (!ticket.live || !pages?.length) return null;
        return await pickVerifiedDoodlePage(pages, payload, () => ticket.live);
      } catch {
        return null;
      }
    })();
  }

  /** Search for the cleanest scannable Arman Khan Doodle QR or Doodle Icons layout across 6 parallel Web Workers. */
  async function runDoodleSearch({ pushHistory = true, animate = false } = {}) {
    const look = state.style === 'icons' ? 'icons' : 'doodle';
    const payload = getActivePayload();
    const note = state.doodleNote || '';

    // Graceful fallback if payload exceeds V5 (doodle) or V11 (icons)
    if (!doodleSupportsPayload(payload, note, look)) {
      if (note && doodleSupportsPayload(payload, '', look)) {
        // Message too long for remaining QR room — fall back to art-only search
      } else {
        cancelPrebake();
        doodleSearchSeq++;
        state.doodleArt = null;
        state.doodleSearching = false;
        setSketchOverlay(false);
        renderSyncFallback({ animate, fullValidation: true });
        return;
      }
    }

    const effectiveNote = doodleSupportsPayload(payload, note, look) ? note : '';
    const key = JSON.stringify([payload, effectiveNote, look]);
    const seq = ++doodleSearchSeq;

    // Check if our background pre-bake already has a polished layout ready for this exact (payload, message, look)!
    const readyPrebake = prebakedNext && prebakedNext.key === key && prebakedNext.live ? prebakedNext : null;
    if (readyPrebake) {
      prebakedNext = null;
      hurryDoodleSearch();
    } else {
      cancelPrebake();
    }

    state.doodleSearching = true;
    if (shuffleDoodleBtn) shuffleDoodleBtn.disabled = true;
    scanBadge.classList.remove('is-ok', 'is-warn', 'is-fail');
    scanBadge.classList.add('is-checking');
    const busyText = look === 'icons' ? 'Arranging Doodle Icons layout…' : 'Sketching hand-drawn QR…';
    scanText.textContent = busyText;
    setSketchOverlay(true, busyText);

    try {
      let chosen = null;
      if (readyPrebake) {
        chosen = await readyPrebake.promise;
      }
      if (!chosen && seq === doodleSearchSeq && isArmanDoodleStyle()) {
        const pages = await searchDoodlePages({
          text: payload,
          message: effectiveNote,
          look,
          ms: DOODLE_FIRST_MS[look] || 4200,
          rush: DOODLE_RUSH_MS[look] || 2600,
        });
        if (!pages || !pages.length || seq !== doodleSearchSeq || !isArmanDoodleStyle()) {
          if (seq === doodleSearchSeq && (!pages || !pages.length)) {
            state.doodleSearching = false;
            setSketchOverlay(false);
            if (shuffleDoodleBtn) shuffleDoodleBtn.disabled = false;
            renderSyncFallback({ animate, fullValidation: true });
          }
          return;
        }
        chosen = await pickVerifiedDoodlePage(pages, payload, () => seq === doodleSearchSeq && isArmanDoodleStyle());
      }
      if (!chosen || seq !== doodleSearchSeq || !isArmanDoodleStyle()) return;

      if (pushHistory && state.doodleArt) {
        state.doodleHistory.push({
          art: state.doodleArt,
          style: state.doodleArt.style === 'icons' ? 'icons' : 'doodle',
        });
        if (state.doodleHistory.length > 15) state.doodleHistory.shift();
      }

      state.doodleArt = chosen;
      state.doodleSearching = false;
      setSketchOverlay(false);
      if (shuffleDoodleBtn) shuffleDoodleBtn.disabled = false;
      await renderCurrentDoodleArt({ animate, fullValidation: true });

      // Immediately pre-bake the NEXT ultra-polished Shuffle in the background while the user views this one!
      if (seq === doodleSearchSeq && isArmanDoodleStyle()) {
        startPrebakeNext(key, payload, effectiveNote, look);
      }
    } catch {
      if (seq === doodleSearchSeq) {
        state.doodleSearching = false;
        setSketchOverlay(false);
        if (shuffleDoodleBtn) shuffleDoodleBtn.disabled = false;
        renderSyncFallback({ animate, fullValidation: true });
      }
    }
  }

  function renderQrArt({ skipScan = false, animate = false, fullValidation = false, recolorOnly = false, debounceMs = 0, pushHistory = false } = {}) {
    clearTimeout(doodleDebounceTimer);
    if (isArmanDoodleStyle()) {
      if (recolorOnly && state.doodleArt && (state.doodleArt.style === 'icons') === (state.style === 'icons')) {
        renderCurrentDoodleArt({ animate, fullValidation, skipScan });
        return;
      }
      if (debounceMs > 0) {
        cancelPrebake();
        hurryDoodleSearch();
        doodleDebounceTimer = setTimeout(() => runDoodleSearch({ pushHistory, animate }), debounceMs);
      } else {
        runDoodleSearch({ pushHistory, animate });
      }
      return;
    }

    // Leaving Arman style cancels any in-flight worker search & prebake
    cancelPrebake();
    cancelDoodleSearch();
    doodleSearchSeq++;
    state.doodleSearching = false;
    setSketchOverlay(false);
    if (shuffleDoodleBtn) shuffleDoodleBtn.disabled = false;
    renderSyncFallback({ skipScan, animate, fullValidation });
  }

  let valTimer = 0;
  let valSeq = 0;
  function scheduleValidation(fullSuite = false) {
    clearTimeout(valTimer);
    valTimer = setTimeout(() => executeValidation(fullSuite), fullSuite ? 30 : 120);
  }

  function paintValidationUi(res) {
    if (!res) return;
    const insp = state.lastInspection;
    state.lastValidation = res;
    state.lastScanOk = res.status === 'valid';
    state.lastDecoded = res.decoded;

    scanBadge.classList.remove('is-checking', 'is-ok', 'is-warn', 'is-fail');
    valSummaryEl.classList.remove('is-checking', 'is-ok', 'is-warn', 'is-fail');

    if (res.status === 'valid') {
      scanBadge.classList.add('is-ok');
      valSummaryEl.classList.add('is-ok');
      scanText.textContent = `✓ Ready to scan`;
      healBtn.classList.add('hidden');
      valHealBtn?.classList.add('hidden');
      valSummaryEl.textContent = `✓ Ready to scan — passed ${res.passedCount}/${res.totalChecks} decoder tests (${res.hasZxing ? 'ZXing + jsQR' : 'jsQR'})`;
    } else if (res.status === 'needs_adjustment') {
      scanBadge.classList.add('is-warn');
      valSummaryEl.classList.add('is-warn');
      scanText.textContent = `⚠ Needs adjustment`;
      healBtn.classList.remove('hidden');
      valHealBtn?.classList.remove('hidden');
      valSummaryEl.textContent = `⚠ Needs adjustment — click Auto-Heal for stronger phone scanning`;
    } else if (state.style === 'trace') {
      scanBadge.classList.add('is-warn');
      valSummaryEl.classList.add('is-warn');
      scanText.textContent = `Draw over dark red boxes`;
      healBtn.classList.remove('hidden');
      valHealBtn?.classList.remove('hidden');
      valSummaryEl.textContent = `Draw ink across the dark red boxes, or click Auto-Doodle.`;
    } else {
      scanBadge.classList.add('is-fail');
      valSummaryEl.classList.add('is-fail');
      scanText.textContent = `✕ Won't scan yet`;
      healBtn.classList.remove('hidden');
      valHealBtn?.classList.remove('hidden');
      valSummaryEl.textContent = `✕ Won't scan yet — click Auto-Heal to repair scan anchors`;
    }

    for (const key of ['full', 'reduced', 'jpeg', 'camera']) {
      const row = valListEl.querySelector(`[data-val-k="${key}"] .qra-val-pill`);
      const c = res.checks[key];
      if (!row || !c) continue;
      row.classList.remove('is-pass', 'is-fail');
      if (c.ok) {
        row.classList.add('is-pass');
        row.textContent = c.zxing && c.jsqr ? 'ZXing + jsQR ✓' : c.zxing ? 'ZXing ✓' : 'jsQR ✓';
      } else {
        row.classList.add('is-fail');
        row.textContent = 'Failed ✕';
      }
    }
    valDecodedEl.textContent = res.decoded || '—';
    decodedPreviewEl.textContent = res.decoded ? `Scans → ${res.decoded.slice(0, 36)}${res.decoded.length > 36 ? '…' : ''}` : '';
  }

  async function executeValidation(fullSuite = true) {
    const seq = ++valSeq;
    const payload = getActivePayload();
    const res = await runMultiPassValidation(exportCanvas, payload, state.qrInfo, { fullSuite });
    if (seq !== valSeq) return;

    // Closed-loop auto-adjust if render failed scan (including Arman doodle drawing heal escalation!)
    const allowHeal = isArmanDoodleStyle()
      ? state.healLevel > 0 && state.healLevel < 2
      : state.style !== 'trace'
        ? state.autoGuard || state.healLevel > 0
        : state.healLevel > 0;
    if (res.status !== 'valid' && allowHeal && state.healLevel < 2) {
      state.healLevel++;
      if (isArmanDoodleStyle()) {
        await renderCurrentDoodleArt({ animate: false, fullValidation: false, skipScan: true });
      } else {
        renderQrArt({ skipScan: true });
      }
      return executeValidation(fullSuite);
    }
    paintValidationUi(res);
  }

  // --- Interactive Pressure-Sensitive Drawing, Shape Tools & Zoom/Pan ---
  let drawing = false;
  let panning = false;
  let panOrigin = null;
  let startPt = null;
  let lastPt = null;
  let midPt = null;

  function canvasCoords(ev) {
    const rect = canvas.getBoundingClientRect();
    return [((ev.clientX - rect.left) / rect.width) * CANVAS_RES, ((ev.clientY - rect.top) / rect.height) * CANVAS_RES];
  }

  function strokeWidthPx(pressure = 0.5) {
    const size = state.qrInfo?.size || 29;
    const cell = CANVAS_RES / (size + state.quiet * 2);
    const pFactor = pressure > 0 && pressure !== 0.5 ? 0.55 + pressure * 0.9 : 1;
    const base = state.tool === 'brush' ? state.brushSize * 1.45 : state.brushSize;
    return Math.max(3, base * cell * 0.4 * pFactor);
  }

  function drawFreehandSegment(from, ctrl, to, pressure) {
    dctx.save();
    dctx.lineCap = 'round';
    dctx.lineJoin = 'round';
    dctx.lineWidth = strokeWidthPx(pressure);
    dctx.globalAlpha = state.tool === 'erase' ? 1 : state.brushOpacity;
    if (state.tool === 'erase') {
      dctx.globalCompositeOperation = 'destination-out';
      dctx.strokeStyle = 'rgba(0,0,0,1)';
    } else {
      dctx.globalCompositeOperation = 'source-over';
      dctx.strokeStyle = state.tool === 'white' ? '#ffffff' : state.inkHex;
    }
    dctx.beginPath();
    dctx.moveTo(from[0], from[1]);
    if (state.brushSmooth && ctrl) dctx.quadraticCurveTo(ctrl[0], ctrl[1], to[0], to[1]);
    else dctx.lineTo(to[0], to[1]);
    dctx.stroke();
    dctx.restore();
  }

  function drawShapeOn(targetCtx, a, b) {
    targetCtx.save();
    targetCtx.lineCap = 'round';
    targetCtx.lineJoin = 'round';
    targetCtx.lineWidth = strokeWidthPx(0.5);
    targetCtx.globalAlpha = state.brushOpacity;
    targetCtx.strokeStyle = state.inkHex;
    targetCtx.beginPath();
    if (state.tool === 'line') {
      targetCtx.moveTo(a[0], a[1]);
      targetCtx.lineTo(b[0], b[1]);
    } else if (state.tool === 'rect') {
      targetCtx.rect(Math.min(a[0], b[0]), Math.min(a[1], b[1]), Math.abs(b[0] - a[0]), Math.abs(b[1] - a[1]));
    } else if (state.tool === 'circle') {
      const rx = Math.abs(b[0] - a[0]) / 2;
      const ry = Math.abs(b[1] - a[1]) / 2;
      targetCtx.ellipse((a[0] + b[0]) / 2, (a[1] + b[1]) / 2, Math.max(1, rx), Math.max(1, ry), 0, 0, Math.PI * 2);
    }
    targetCtx.stroke();
    targetCtx.restore();
  }

  canvas.addEventListener('pointerdown', (ev) => {
    if (!state.drawMode && state.tool !== 'pan' && ev.button !== 1) {
      // When Draw mode is OFF, allow dragging to pan if zoomed in — never accidentally scribble on the QR!
      if (state.zoom > 1) {
        ev.preventDefault();
        canvas.setPointerCapture(ev.pointerId);
        panning = true;
        panOrigin = { x: ev.clientX - state.panX, y: ev.clientY - state.panY };
        canvas.style.cursor = 'grabbing';
      }
      return;
    }
    ev.preventDefault();
    clearTimeout(typingAnimTimer);
    stopSelfDoodleAnim();
    canvas.setPointerCapture(ev.pointerId);

    if (state.tool === 'pan' || ev.button === 1) {
      panning = true;
      panOrigin = { x: ev.clientX - state.panX, y: ev.clientY - state.panY };
      canvas.style.cursor = 'grabbing';
      return;
    }

    pushUndo();
    state.healLevel = 0;
    state.traceAutoFilled = false;
    drawing = true;
    startPt = canvasCoords(ev);
    lastPt = startPt;
    midPt = startPt;

    if (['pen', 'brush', 'white', 'erase'].includes(state.tool)) {
      drawFreehandSegment(startPt, null, [startPt[0] + 0.1, startPt[1] + 0.1], ev.pressure);
      renderQrArt({ skipScan: true, recolorOnly: true });
    }
  });

  canvas.addEventListener('pointermove', (ev) => {
    if (panning && panOrigin) {
      state.panX = ev.clientX - panOrigin.x;
      state.panY = ev.clientY - panOrigin.y;
      applyViewportTransform();
      return;
    }
    if (!drawing || !lastPt) return;
    ev.preventDefault();
    const nextPt = canvasCoords(ev);

    if (['line', 'circle', 'rect'].includes(state.tool)) {
      sctx.clearRect(0, 0, CANVAS_RES, CANVAS_RES);
      drawShapeOn(sctx, startPt, nextPt);
      blitFinalDisplay(state.qrInfo, state.lastInspection);
    } else {
      const nextMid = [(lastPt[0] + nextPt[0]) / 2, (lastPt[1] + nextPt[1]) / 2];
      drawFreehandSegment(midPt, lastPt, nextMid, ev.pressure);
      lastPt = nextPt;
      midPt = nextMid;
      renderQrArt({ skipScan: true, recolorOnly: true });
    }
  });

  const finishPointer = (ev) => {
    if (panning) {
      panning = false;
      panOrigin = null;
      canvas.style.cursor = state.drawMode ? (state.tool === 'pan' ? 'grab' : 'crosshair') : state.zoom > 1 ? 'grab' : 'default';
      return;
    }
    if (!drawing) return;
    drawing = false;
    if (['line', 'circle', 'rect'].includes(state.tool) && startPt) {
      const endPt = ev ? canvasCoords(ev) : lastPt;
      sctx.clearRect(0, 0, CANVAS_RES, CANVAS_RES);
      drawShapeOn(dctx, startPt, endPt);
    }
    startPt = null;
    lastPt = null;
    midPt = null;
    renderQrArt({ skipScan: false, fullValidation: true, recolorOnly: true });
  };
  canvas.addEventListener('pointerup', finishPointer);
  canvas.addEventListener('pointercancel', finishPointer);

  viewport.addEventListener(
    'wheel',
    (ev) => {
      if (!ev.ctrlKey && !ev.metaKey) return;
      ev.preventDefault();
      const delta = ev.deltaY < 0 ? 0.15 : -0.15;
      state.zoom = Math.max(0.5, Math.min(3.0, Number((state.zoom + delta).toFixed(2))));
      applyViewportTransform();
    },
    { passive: false },
  );

  // --- AI & Prompt Variation Generator ---
  async function generateVariations() {
    aiGenBtn.disabled = true;
    aiRegenBtn.disabled = true;
    aiProgressEl.classList.remove('hidden');
    aiBarFill.style.width = '12%';
    aiStatusEl.textContent = 'Building structural QR reference…';

    const payload = getActivePayload();
    const ecLevel = getEffectiveEcLevel();
    const qrInfo = solveQartMatrix({ text: payload, ecLevel, minVersion: state.minVersion, preferAlnum: false });
    const pal = getActivePalette();
    const provider = aiProviderSel.value || 'local';
    const endpoint = aiEndpointIn.value.trim();
    const apiKey = aiKeyIn.value.trim();
    const refCanvas = buildStructuralQrCanvas(qrInfo, { sizePx: 512, quiet: state.quiet });

    const variations = [];
    const baseSeed = Math.floor(Math.random() * 9000) + 10;

    for (let i = 0; i < 4; i++) {
      const vSeed = baseSeed + i * 37;
      aiBarFill.style.width = `${22 + i * 19}%`;
      aiStatusEl.textContent = provider !== 'local' && endpoint ? `Requesting external AI (${i + 1}/4)…` : `Generating scannable variation ${i + 1}/4…`;

      let extImg = null;
      if (provider !== 'local' && endpoint) {
        try {
          const out = await requestExternalAiArtwork({
            provider,
            endpoint,
            apiKey,
            prompt: state.aiPrompt,
            creativity: state.aiCreativity,
            detail: state.aiDetail,
            seed: vSeed,
            structuralCanvas: refCanvas,
          });
          extImg = out.image;
        } catch (err) {
          if (i === 0) showToast(`External AI unreachable (${err.message}) — using built-in procedural art engine.`);
          extImg = null;
        }
      }

      const vc = document.createElement('canvas');
      vc.width = 512;
      vc.height = 512;
      const vg = vc.getContext('2d', { willReadFrequently: true });
      let creativityTry = state.aiCreativity;
      let validOk = false;

      // Render + validate-and-retry loop (preserves scannability automatically!)
      for (let attempt = 0; attempt < 3; attempt++) {
        renderPromptArt(vg, qrInfo, {
          canvasRes: 512,
          quiet: state.quiet,
          fg: state.fg,
          bg: state.bg,
          pal,
          prompt: state.aiPrompt,
          creativity: creativityTry,
          detail: state.aiDetail,
          seed: vSeed,
          externalImage: extImg,
        });
        const check = await runMultiPassValidation(vc, payload, qrInfo, { fullSuite: false });
        if (check.status === 'valid' || check.checks.full.ok) {
          validOk = true;
          break;
        }
        creativityTry = Math.max(0.15, creativityTry - 0.22);
      }

      variations.push({
        seed: vSeed,
        creativity: creativityTry,
        externalImage: extImg,
        valid: validOk,
        thumbUrl: vc.toDataURL('image/png'),
      });
      await new Promise((r) => setTimeout(r, 15));
    }

    state.aiVariations = variations;
    state.aiSelectedIdx = 0;
    aiBarFill.style.width = '100%';
    aiStatusEl.textContent = '4 scannable variations ready!';
    setTimeout(() => aiProgressEl.classList.add('hidden'), 650);

    aiGridEl.innerHTML = variations
      .map(
        (v, idx) => `
      <button type="button" class="qra-ai-thumb${idx === 0 ? ' active' : ''}" data-ai-var="${idx}" title="Preview variation #${idx + 1}">
        <img src="${v.thumbUrl}" alt="AI Variation ${idx + 1}" />
        <span class="qra-ai-vbadge${v.valid ? ' is-ok' : ''}">${v.valid ? '✓ Scans' : 'Adjust'}</span>
      </button>`,
      )
      .join('');
    aiApplyBtn.disabled = false;
    aiGenBtn.disabled = false;
    aiRegenBtn.disabled = false;

    aiGridEl.querySelectorAll('[data-ai-var]').forEach((btn) => {
      btn.addEventListener('click', () => {
        state.aiSelectedIdx = Number(btn.dataset.aiVar);
        aiGridEl.querySelectorAll('[data-ai-var]').forEach((b) => b.classList.toggle('active', b === btn));
        applySelectedAiVariation();
      });
    });

    // Immediately apply Variation #1 to the live canvas!
    applySelectedAiVariation();
  }

  function applySelectedAiVariation() {
    const v = state.aiVariations[state.aiSelectedIdx];
    if (!v) return;
    state.style = 'ai_art';
    state.doodleSeed = v.seed;
    state.aiCreativity = v.creativity;
    state.externalAiImg = v.externalImage || null;
    state.healLevel = 0;
    syncStyleSelectionUi();
    renderQrArt({ fullValidation: true });
    showToast(`Applied variation #${state.aiSelectedIdx + 1} to canvas!`);
  }

  // --- Project Manager UI ---
  function serializeConfig() {
    return {
      contentType: state.contentType,
      payload: urlInput.value,
      textVal: textValInput.value,
      emailTo: emailToInput.value,
      emailSub: emailSubInput.value,
      wifiSsid: wifiSsidInput.value,
      wifiPass: wifiPassInput.value,
      wifiSec: wifiSecSel.value,
      style: state.style,
      palette: state.palette,
      fg: state.fg,
      bg: state.bg,
      ecMode: state.ecMode,
      quiet: state.quiet,
      minVersion: state.minVersion,
      doodleNote: state.doodleNote,
      doodleInk: state.doodleInk,
      doodleVibe: state.doodleVibe,
      doodleSeed: state.doodleSeed,
      aiPrompt: state.aiPrompt,
      aiCreativity: state.aiCreativity,
      aiDetail: state.aiDetail,
      morphQart: state.morphQart,
      autoGuard: state.autoGuard,
    };
  }

  function applyConfig(cfg, drawingDataUrl = '') {
    if (!cfg) return;
    state.contentType = cfg.contentType || 'url';
    if (cfg.payload !== undefined) urlInput.value = cfg.payload;
    if (cfg.textVal !== undefined) textValInput.value = cfg.textVal;
    if (cfg.emailTo !== undefined) emailToInput.value = cfg.emailTo;
    if (cfg.emailSub !== undefined) emailSubInput.value = cfg.emailSub;
    if (cfg.wifiSsid !== undefined) wifiSsidInput.value = cfg.wifiSsid;
    if (cfg.wifiPass !== undefined) wifiPassInput.value = cfg.wifiPass;
    if (cfg.wifiSec !== undefined) wifiSecSel.value = cfg.wifiSec;
    state.style = cfg.style || 'doodle';
    state.palette = cfg.palette || 'mono';
    state.fg = cfg.fg || '#141416';
    state.bg = cfg.bg || '#ffffff';
    state.ecMode = cfg.ecMode || cfg.ecLevel || 'AUTO';
    state.quiet = Number(cfg.quiet) || 4;
    state.minVersion = Number(cfg.minVersion) || 3;
    if (cfg.doodleNote !== undefined) {
      state.doodleNote = cfg.doodleNote;
      noteTextarea.value = cfg.doodleNote;
    }
    if (cfg.doodleInk) state.doodleInk = cfg.doodleInk;
    else if (cfg.fg) state.doodleInk = cfg.fg;
    if (cfg.doodleVibe) state.doodleVibe = cfg.doodleVibe;
    state.doodleArt = null;
    state.doodleSeed = Number(cfg.doodleSeed) || 1;
    if (cfg.aiPrompt) {
      state.aiPrompt = cfg.aiPrompt;
      aiPromptEl.value = cfg.aiPrompt;
    }
    if (cfg.aiCreativity !== undefined) state.aiCreativity = Number(cfg.aiCreativity);
    if (cfg.aiDetail !== undefined) state.aiDetail = Number(cfg.aiDetail);
    state.morphQart = cfg.morphQart !== false;
    state.autoGuard = cfg.autoGuard !== false;
    state.healLevel = 0;

    // Sync controls
    fgColIn.value = state.fg;
    bgColIn.value = state.bg;
    ecSel.value = ['AUTO', 'L', 'M', 'Q', 'H'].includes(state.ecMode) ? state.ecMode : 'AUTO';
    marginIn.value = String(state.quiet);
    marginVal.textContent = String(state.quiet);
    versionIn.value = String(state.minVersion);
    morphCb.checked = state.morphQart;
    guardCb.checked = state.autoGuard;
    aiCreatIn.value = String(Math.round(state.aiCreativity * 100));
    aiCreatVal.textContent = `${aiCreatIn.value}%`;
    aiDetailIn.value = String(Math.round(state.aiDetail * 100));
    aiDetailVal.textContent = `${aiDetailIn.value}%`;
    syncContentTypeUi();
    syncStyleSelectionUi();
    $$('[data-qra-pal]').forEach((b) => b.classList.toggle('active', b.dataset.qraPal === state.palette));
    $$('[data-qra-dink]').forEach((b) => b.classList.toggle('active', b.dataset.qraDink.toLowerCase() === state.doodleInk.toLowerCase()));

    dctx.clearRect(0, 0, CANVAS_RES, CANVAS_RES);
    if (drawingDataUrl) {
      const im = new Image();
      im.onload = () => {
        dctx.drawImage(im, 0, 0, CANVAS_RES, CANVAS_RES);
        renderQrArt({ fullValidation: true });
      };
      im.src = drawingDataUrl;
    } else {
      renderQrArt({ fullValidation: true });
    }
  }

  function renderProjectsList() {
    const saved = listSavedProjects();
    if (!saved.length) {
      projListEl.innerHTML = `<div class="qra-ai-empty">No saved projects yet. Click <strong>Save Current Project</strong> to store your work locally.</div>`;
    } else {
      projListEl.innerHTML = saved
        .map(
          (p) => `
        <div class="qra-proj-card" data-pid="${p.id}">
          ${p.thumbDataUrl ? `<img class="qra-proj-thumb" src="${p.thumbDataUrl}" alt="" />` : `<div class="qra-proj-thumb qra-proj-thumb-empty">QR</div>`}
          <div class="qra-proj-meta">
            <div class="qra-proj-title">${p.name.replace(/</g, '&lt;')}</div>
            <div class="qra-proj-sub">${p.config?.style || 'doodle'} · ${new Date(p.updatedAt).toLocaleDateString()}</div>
            <div class="qra-proj-acts">
              <button type="button" class="btn btn-secondary btn-sm qra-xs-btn" data-p-act="load">Load</button>
              <button type="button" class="btn btn-ghost btn-sm qra-xs-btn" data-p-act="dup" title="Duplicate">Dup</button>
              <button type="button" class="btn btn-ghost btn-sm qra-xs-btn" data-p-act="ren" title="Rename">Ren</button>
              <button type="button" class="btn btn-ghost btn-sm qra-xs-btn" data-p-act="del" title="Delete">✕</button>
            </div>
          </div>
        </div>`,
        )
        .join('');

      projListEl.querySelectorAll('.qra-proj-card').forEach((card) => {
        const pid = card.dataset.pid;
        card.querySelectorAll('[data-p-act]').forEach((btn) => {
          btn.addEventListener('click', () => {
            const act = btn.dataset.pAct;
            const list = listSavedProjects();
            const item = list.find((x) => x.id === pid);
            if (act === 'load' && item) {
              state.projectId = item.id;
              state.projectName = item.name;
              projNameInput.value = item.name;
              applyConfig(item.config, item.drawingDataUrl);
              showToast(`Loaded "${item.name}"`);
            } else if (act === 'dup') {
              duplicateProjectRecord(pid);
              renderProjectsList();
              showToast('Duplicated project');
            } else if (act === 'ren' && item) {
              const next = window.prompt('Rename project:', item.name);
              if (next && next.trim()) {
                renameProjectRecord(pid, next);
                if (state.projectId === pid) {
                  state.projectName = next.trim();
                  projNameInput.value = state.projectName;
                }
                renderProjectsList();
              }
            } else if (act === 'del') {
              deleteProjectRecord(pid);
              if (state.projectId === pid) state.projectId = null;
              renderProjectsList();
              showToast('Deleted project');
            }
          });
        });
      });
    }

    exampleListEl.innerHTML = EXAMPLE_PROJECTS.map(
      (ex) => `
      <div class="qra-proj-card">
        <div class="qra-proj-meta" style="width:100%;">
          <div class="qra-proj-title">${ex.name}</div>
          <div class="qra-proj-sub">${ex.config.style} · ${ex.config.payload}</div>
        </div>
        <button type="button" class="btn btn-secondary btn-sm qra-xs-btn" data-load-ex="${ex.id}">Open</button>
      </div>`,
    ).join('');

    exampleListEl.querySelectorAll('[data-load-ex]').forEach((btn) => {
      btn.addEventListener('click', () => {
        const ex = EXAMPLE_PROJECTS.find((x) => x.id === btn.dataset.loadEx);
        if (!ex) return;
        state.projectId = null;
        state.projectName = ex.name;
        projNameInput.value = ex.name;
        applyConfig(ex.config, '');
        showToast(`Loaded example "${ex.name}"`);
      });
    });
  }

  function handleSaveProject() {
    const thumbC = document.createElement('canvas');
    thumbC.width = 128;
    thumbC.height = 128;
    thumbC.getContext('2d').drawImage(exportCanvas, 0, 0, 128, 128);
    const hasDraw = dctx.getImageData(0, 0, CANVAS_RES, CANVAS_RES).data.some((v, idx) => idx % 4 === 3 && v > 20);
    const rec = saveProjectRecord({
      id: state.projectId,
      name: projNameInput.value.trim() || 'Untitled QR Art',
      config: serializeConfig(),
      thumbDataUrl: thumbC.toDataURL('image/png'),
      drawingDataUrl: hasDraw ? doodleCanvas.toDataURL('image/png') : '',
    });
    state.projectId = rec.id;
    state.projectName = rec.name;
    renderProjectsList();
    showToast(`Saved "${rec.name}" locally!`);
  }

  // --- High-Res / Multi-Format Export ---
  async function exportArtwork(fmt, resPx) {
    const safeName = (state.projectName || 'sac-norad-qr-art').toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '') || 'sac-norad-qr-art';
    if (fmt === 'svg') {
      if (state.lastVectorSvg) {
        downloadBlob(new Blob([state.lastVectorSvg], { type: 'image/svg+xml;charset=utf-8' }), `${safeName}.svg`);
        showToast(`Downloaded pure-vector ${safeName}.svg!`);
      } else {
        const dataUrl = exportCanvas.toDataURL('image/png');
        const svg = `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${CANVAS_RES} ${CANVAS_RES}" width="${resPx}" height="${resPx}"><image href="${dataUrl}" width="${CANVAS_RES}" height="${CANVAS_RES}"/></svg>`;
        downloadBlob(new Blob([svg], { type: 'image/svg+xml;charset=utf-8' }), `${safeName}.svg`);
        showToast(`Downloaded ${safeName}.svg`);
      }
      trackEvent('export_qr_art', { format: 'svg', style: state.style });
      return;
    }

    const out = document.createElement('canvas');
    out.width = resPx;
    out.height = resPx;
    const og = out.getContext('2d');
    if (fmt === 'jpeg') {
      og.fillStyle = state.bg || '#ffffff';
      og.fillRect(0, 0, resPx, resPx);
    }
    og.imageSmoothingEnabled = true;
    og.imageSmoothingQuality = 'high';

    const hasUserDraw =
      state.showDrawLayer &&
      dctx.getImageData(0, 0, CANVAS_RES, CANVAS_RES).data.some((v, idx) => idx % 4 === 3 && v > 20);

    if (isArmanDoodleStyle() && state.doodleArt) {
      if (hasUserDraw && state.healLevel > 0 && fmt !== 'png-trans') {
        og.drawImage(exportCanvas, 0, 0, resPx, resPx);
      } else {
        const svg = renderDoodleArtSvg(state.doodleArt, state.doodleInk, fmt === 'png-trans' ? 'transparent' : state.bg);
        const crisp = await rasterizeDoodleSvg(svg, resPx);
        og.drawImage(crisp, 0, 0, resPx, resPx);
        if (hasUserDraw) {
          if (state.healLevel > 0) {
            const tmpH = document.createElement('canvas');
            tmpH.width = CANVAS_RES;
            tmpH.height = CANVAS_RES;
            const thg = tmpH.getContext('2d', { willReadFrequently: true });
            thg.drawImage(crisp, 0, 0, CANVAS_RES, CANVAS_RES);
            thg.drawImage(doodleCanvas, 0, 0);
            applyArmanDrawHeal(thg, state.doodleArt, state.doodleInk, state.bg, state.healLevel);
            og.clearRect(0, 0, resPx, resPx);
            og.drawImage(tmpH, 0, 0, resPx, resPx);
          } else {
            og.drawImage(doodleCanvas, 0, 0, resPx, resPx);
          }
        }
        if (state.logoImg && state.qrInfo) {
          const tmp = document.createElement('canvas');
          tmp.width = CANVAS_RES;
          tmp.height = CANVAS_RES;
          drawCenterLogo(tmp.getContext('2d'), state.qrInfo, state.qrInfo.quiet ?? DOODLE_QUIET, state.bg);
          og.drawImage(tmp, 0, 0, resPx, resPx);
        }
      }
    } else if (fmt === 'png-trans') {
      const src = document.createElement('canvas');
      src.width = CANVAS_RES;
      src.height = CANVAS_RES;
      renderToTarget(src.getContext('2d', { willReadFrequently: true }), { transparentBg: true });
      og.drawImage(src, 0, 0, resPx, resPx);
    } else {
      og.drawImage(exportCanvas, 0, 0, resPx, resPx);
    }

    const mime = fmt === 'jpeg' ? 'image/jpeg' : 'image/png';
    const ext = fmt === 'jpeg' ? 'jpg' : 'png';
    out.toBlob(
      (blob) => {
        if (!blob) return;
        downloadBlob(blob, `${safeName}-${resPx}px.${ext}`);
        trackEvent('export_qr_art', { format: fmt, style: state.style, res: resPx });
        showToast(`Downloaded ${safeName}-${resPx}px.${ext}`);
      },
      mime,
      fmt === 'jpeg' ? 0.92 : undefined,
    );
  }

  async function handleExportDoodleVideo(triggerBtn) {
    if (!isArmanDoodleStyle() || !state.doodleArt) {
      showToast('Switch to Text Doodle or Doodle Icons to export a pen-draw video');
      return;
    }
    if (videoExportBusy) return;
    videoExportBusy = true;
    const origText = triggerBtn?.textContent || '';
    if (doodleMp4Btn) doodleMp4Btn.disabled = true;
    if (dlVideoBtn) dlVideoBtn.disabled = true;
    try {
      const safeName = (state.projectName || 'sac-norad-doodle-qr').toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '') || 'sac-norad-doodle-qr';
      const res = await exportDoodleVideo(state.doodleArt, exportCanvas, {
        bg: state.bg,
        onProgress: (p) => {
          if (triggerBtn) triggerBtn.textContent = `Rendering ${Math.min(99, Math.round(p * 100))}%`;
        },
      });
      if (res?.blob) {
        downloadBlob(res.blob, `${safeName}.${res.ext}`);
        trackEvent('export_qr_art', { format: res.ext, style: state.style });
        showToast(`Saved 1200×1200 pen-draw video (${safeName}.${res.ext})!`);
      }
    } catch (err) {
      showToast(`Video export unavailable: ${err?.message || 'Unsupported browser'}`);
    } finally {
      videoExportBusy = false;
      if (triggerBtn) triggerBtn.textContent = origText;
      if (doodleMp4Btn) doodleMp4Btn.disabled = false;
      if (dlVideoBtn) dlVideoBtn.disabled = false;
    }
  }

  // --- UI Sync Helpers ---
  function setDrawMode(on) {
    state.drawMode = Boolean(on);
    drawToolbarEl?.classList.toggle('hidden', !state.drawMode);
    layerPillsEl?.classList.toggle('hidden', !state.drawMode && state.style !== 'trace');
    shell?.classList.toggle('has-draw-open', state.drawMode);
    if (drawToggleBtn) {
      drawToggleBtn.classList.toggle('active', state.drawMode);
      drawToggleBtn.setAttribute('aria-pressed', String(state.drawMode));
    }
    canvas.style.cursor = state.drawMode ? (state.tool === 'pan' ? 'grab' : 'crosshair') : state.zoom > 1 ? 'grab' : 'default';
  }

  function switchRightTab(k) {
    $$('[data-qra-rtab]').forEach((b) => b.classList.toggle('active', b.dataset.qraRtab === k));
    $('#qra-rtab-ai').classList.toggle('hidden', k !== 'ai');
    $('#qra-rtab-export').classList.toggle('hidden', k !== 'export');
    $('#qra-rtab-projects').classList.toggle('hidden', k !== 'projects');
    if (k === 'projects') renderProjectsList();
    if (k === 'export') executeValidation(true);
  }

  function updateDoodleFitNotice() {
    if (!doodleFitNoteEl) return;
    if (!isArmanDoodleStyle()) {
      doodleFitNoteEl.classList.add('hidden');
      return;
    }
    const fit = describeDoodleFit(getActivePayload(), state.doodleNote, state.style);
    if (fit.trimmed && fit.hint) {
      doodleFitNoteEl.textContent = fit.hint;
      doodleFitNoteEl.classList.remove('hidden');
    } else {
      doodleFitNoteEl.classList.add('hidden');
    }
  }

  function syncContentTypeUi() {
    $$('[data-qra-ctype]').forEach((b) => b.classList.toggle('active', b.dataset.qraCtype === state.contentType));
    $('#qra-cf-url').classList.toggle('hidden', state.contentType !== 'url');
    $('#qra-cf-text').classList.toggle('hidden', state.contentType !== 'text');
    $('#qra-cf-email').classList.toggle('hidden', state.contentType !== 'email');
    $('#qra-cf-wifi').classList.toggle('hidden', state.contentType !== 'wifi');
  }

  function syncStyleSelectionUi() {
    $$('[data-qra-style]').forEach((b) => b.classList.toggle('active', b.dataset.qraStyle === state.style));
    const arman = isArmanDoodleStyle();
    doodleNoteBox.classList.toggle('hidden', !arman);
    if (doodleBackBtn) doodleBackBtn.classList.toggle('hidden', !arman);
    if (replayDoodleBtn) replayDoodleBtn.classList.toggle('hidden', !arman);
    if (doodleMp4Btn) doodleMp4Btn.classList.toggle('hidden', !arman);
    if (dlVideoBtn) dlVideoBtn.classList.toggle('hidden', !arman);
    traceBox.classList.toggle('hidden', state.style !== 'trace');
    starterField.classList.toggle('hidden', state.style !== 'splatter' && state.style !== 'pixel');

    // Keep More Styles collapsed for calm UX when Doodle/Icons active, or show chosen style label when expanded
    if (moreStylesLbl) {
      if (arman) {
        moreStylesLbl.textContent = `More Artistic Styles (${extraStyles.length})`;
      } else {
        const meta = ART_STYLE_META.find((m) => m.id === state.style);
        moreStylesLbl.textContent = meta ? `More Styles · ${meta.badge} ${meta.label}` : `More Artistic Styles (${extraStyles.length})`;
        if (moreStylesDetails) moreStylesDetails.open = true;
      }
    }
    if (layerPillsEl) {
      layerPillsEl.classList.toggle('hidden', !state.drawMode && state.style !== 'trace');
    }
    updateDoodleFitNotice();
  }

  // --- Event Listeners ---
  $$('[data-qra-exit-mode]').forEach((btn) => {
    btn.addEventListener('click', () => {
      shell.classList.remove('is-fullscreen');
      onSwitchMode?.(btn.dataset.qraExitMode);
    });
  });

  $$('[data-qra-ctype]').forEach((btn) => {
    btn.addEventListener('click', () => {
      state.contentType = btn.dataset.qraCtype;
      syncContentTypeUi();
      renderQrArt();
    });
  });

  [urlInput, textValInput, emailToInput, emailSubInput, wifiSsidInput, wifiPassInput, wifiSecSel].forEach((el) => {
    el.addEventListener('input', () => {
      state.healLevel = 0;
      updateDoodleFitNotice();
      renderQrArt({ debounceMs: isArmanDoodleStyle() ? 340 : 0 });
    });
    el.addEventListener('change', () => {
      state.healLevel = 0;
      updateDoodleFitNotice();
      renderQrArt({ debounceMs: isArmanDoodleStyle() ? 180 : 0 });
    });
  });

  logoFileIn.addEventListener('change', () => {
    const file = logoFileIn.files?.[0];
    if (!file) return;
    const reader = new FileReader();
    reader.onload = () => {
      const im = new Image();
      im.onload = () => {
        state.logoImg = im;
        logoClearBtn.classList.remove('hidden');
        renderQrArt({ fullValidation: true, recolorOnly: true });
        showToast('Added center logo with safe quiet backing (EC-H)');
      };
      im.src = reader.result;
    };
    reader.readAsDataURL(file);
    logoFileIn.value = '';
  });

  logoClearBtn.addEventListener('click', () => {
    state.logoImg = null;
    logoClearBtn.classList.add('hidden');
    renderQrArt({ fullValidation: true, recolorOnly: true });
  });

  $$('[data-qra-style]').forEach((btn) => {
    btn.addEventListener('click', () => {
      const next = btn.dataset.qraStyle;
      const prev = state.style;
      state.style = next;
      state.healLevel = 0;
      if (next !== prev && (next === 'doodle' || next === 'icons')) {
        state.doodleArt = null;
      }
      syncStyleSelectionUi();

      if (next === 'trace' && prev !== 'trace') {
        setDrawMode(true);
        state.showGuides = true;
        showGuidesCb.checked = true;
        state.minVersion = state.traceVersion;
        versionIn.value = String(state.traceVersion);
        state.brushSize = 0.9;
        brushSizeIn.value = '0.9';
        brushSizeVal.textContent = '0.9';
      } else if ((next === 'doodle' || next === 'icons') && prev !== next) {
        if (prev === 'trace') {
          state.showGuides = false;
          showGuidesCb.checked = false;
        }
        state.minVersion = state.doodleVersion;
        versionIn.value = String(state.doodleVersion);
      } else if (prev === 'trace' && next !== 'trace') {
        state.showGuides = false;
        showGuidesCb.checked = false;
        if (state.minVersion < 3) {
          state.minVersion = 3;
          versionIn.value = '3';
        }
      }

      if (next === 'ai_art') {
        switchRightTab('ai');
      }

      if (next === 'botanical' && (state.fg === '#141416' || state.fg === '#000000')) {
        state.fg = '#1a3a2a';
        fgColIn.value = state.fg;
      } else if ((next === 'doodle' || next === 'icons') && state.fg === '#1a3a2a') {
        state.fg = state.doodleInk || '#000000';
        fgColIn.value = state.fg;
      }

      renderQrArt({ animate: (next === 'doodle' || next === 'icons') && prev !== next, fullValidation: true });
    });
  });

  varShuffleBtn.addEventListener('click', () => {
    state.doodleSeed++;
    state.healLevel = 0;
    renderQrArt({ animate: isArmanDoodleStyle(), fullValidation: true, pushHistory: true });
  });

  $$('[data-qra-dink]').forEach((btn) => {
    btn.addEventListener('click', () => {
      const hex = btn.dataset.qraDink;
      state.doodleInk = hex;
      state.fg = hex;
      state.palette = 'mono';
      fgColIn.value = hex;
      $$('[data-qra-dink]').forEach((b) => b.classList.toggle('active', b === btn));
      $$('[data-qra-pal]').forEach((b) => b.classList.toggle('active', b.dataset.qraPal === 'mono'));
      renderQrArt({ recolorOnly: true, fullValidation: true });
    });
  });

  noteTextarea.addEventListener('input', () => {
    state.doodleNote = noteTextarea.value;
    state.healLevel = 0;
    updateDoodleFitNotice();
    renderQrArt({ debounceMs: 320, pushHistory: true });
  });

  shuffleDoodleBtn.addEventListener('click', () => {
    state.doodleSeed++;
    state.healLevel = 0;
    renderQrArt({ animate: isArmanDoodleStyle(), fullValidation: true, pushHistory: true });
  });

  if (dockPngBtn) dockPngBtn.addEventListener('click', () => exportArtwork('png', Number(expResSel.value) || 1024));
  if (dockSvgBtn) dockSvgBtn.addEventListener('click', () => exportArtwork('svg', 1024));
  if (drawToggleBtn) drawToggleBtn.addEventListener('click', () => setDrawMode(!state.drawMode));
  if (scanBadge) scanBadge.addEventListener('click', () => switchRightTab('export'));

  if (doodleBackBtn) {
    doodleBackBtn.addEventListener('click', () => {
      if (!state.doodleHistory.length) return;
      const prev = state.doodleHistory.pop();
      if (!prev?.art) return;
      if (prev.style && prev.style !== state.style) {
        state.style = prev.style;
        syncStyleSelectionUi();
      }
      state.doodleArt = prev.art;
      doodleBackBtn.disabled = state.doodleHistory.length === 0;
      renderCurrentDoodleArt({ animate: true, fullValidation: true });
    });
  }

  if (doodleMp4Btn) {
    doodleMp4Btn.addEventListener('click', () => handleExportDoodleVideo(doodleMp4Btn));
  }
  if (dlVideoBtn) {
    dlVideoBtn.addEventListener('click', () => handleExportDoodleVideo(dlVideoBtn));
  }

  replayDoodleBtn.addEventListener('click', () => {
    if (isArmanDoodleStyle() && state.doodleArt) {
      renderCurrentDoodleArt({ animate: true, fullValidation: false, skipScan: true });
    } else if (state.lastAnimPlan) {
      playSelfDoodleAnim(1450);
    } else {
      renderQrArt({ animate: true });
    }
  });

  $$('[data-qra-note-preset]').forEach((btn) => {
    btn.addEventListener('click', () => {
      const p = DOODLE_NOTE_PRESETS.find((x) => x.id === btn.dataset.qraNotePreset);
      if (!p) return;
      state.doodleNote = p.text;
      noteTextarea.value = p.text;
      state.healLevel = 0;
      updateDoodleFitNotice();
      renderQrArt({ animate: true, fullValidation: true, pushHistory: true });
    });
  });

  $$('[data-qra-mask]').forEach((btn) => {
    btn.addEventListener('click', () => {
      state.traceMask = Number(btn.dataset.qraMask);
      state.healLevel = 0;
      state.traceAutoFilled = false;
      $$('[data-qra-mask]').forEach((b) => b.classList.toggle('active', b === btn));
      renderQrArt();
    });
  });

  traceAutoFillBtn.addEventListener('click', () => {
    state.doodleSeed++;
    state.traceAutoFilled = true;
    state.healLevel = 1;
    state.showGuides = false;
    showGuidesCb.checked = false;
    renderQrArt({ animate: true, fullValidation: true });
    showToast('Auto-doodled remaining dots — verified scannable!');
  });

  ghostTextarea.addEventListener('input', () => {
    state.traceGhostText = ghostTextarea.value;
    renderQrArt({ skipScan: true });
  });

  ghostImgIn.addEventListener('change', () => {
    const f = ghostImgIn.files?.[0];
    if (!f) return;
    const reader = new FileReader();
    reader.onload = () => {
      const im = new Image();
      im.onload = () => {
        state.traceGhostImg = im;
        ghostClearBtn.classList.remove('hidden');
        renderQrArt({ skipScan: true });
      };
      im.src = reader.result;
    };
    reader.readAsDataURL(f);
    ghostImgIn.value = '';
  });

  ghostClearBtn.addEventListener('click', () => {
    state.traceGhostImg = null;
    ghostClearBtn.classList.add('hidden');
    renderQrArt({ skipScan: true });
  });

  traceRoundedCb.addEventListener('change', () => {
    state.traceRounded = traceRoundedCb.checked;
    renderQrArt();
  });

  $$('[data-qra-tpl]').forEach((btn) => {
    btn.addEventListener('click', () => {
      $$('[data-qra-tpl]').forEach((b) => b.classList.toggle('active', b === btn));
      applyTemplate(btn.dataset.qraTpl);
      renderQrArt({ fullValidation: true });
    });
  });

  imgFileIn.addEventListener('change', () => {
    const f = imgFileIn.files?.[0];
    if (!f) return;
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
        renderQrArt({ fullValidation: true });
        showToast('Embedded photo with GF(2) qart!');
      };
      im.src = reader.result;
    };
    reader.readAsDataURL(f);
    imgFileIn.value = '';
  });

  ecSel.addEventListener('change', () => {
    state.ecMode = ecSel.value;
    state.healLevel = 0;
    renderQrArt({ fullValidation: true });
  });

  marginIn.addEventListener('input', () => {
    state.quiet = Number(marginIn.value) || 4;
    marginVal.textContent = String(state.quiet);
    renderQrArt();
  });

  versionIn.addEventListener('input', () => {
    state.minVersion = Number(versionIn.value) || 3;
    if (state.style === 'trace') state.traceVersion = state.minVersion;
    else if (state.style === 'doodle') state.doodleVersion = state.minVersion;
    state.healLevel = 0;
    renderQrArt();
  });

  fgColIn.addEventListener('input', () => {
    state.fg = fgColIn.value;
    state.doodleInk = fgColIn.value;
    state.palette = 'mono';
    $$('[data-qra-pal]').forEach((b) => b.classList.toggle('active', b.dataset.qraPal === 'mono'));
    $$('[data-qra-dink]').forEach((b) => b.classList.toggle('active', b.dataset.qraDink.toLowerCase() === state.doodleInk.toLowerCase()));
    renderQrArt({ recolorOnly: true });
  });

  bgColIn.addEventListener('input', () => {
    state.bg = bgColIn.value;
    renderQrArt({ recolorOnly: true });
  });

  $$('[data-qra-pal]').forEach((btn) => {
    btn.addEventListener('click', () => {
      state.palette = btn.dataset.qraPal;
      const p = PALETTES[state.palette];
      if (p) {
        state.fg = p.ink;
        state.doodleInk = p.ink;
        state.bg = p.bg;
        fgColIn.value = p.ink;
        bgColIn.value = p.bg;
      }
      $$('[data-qra-pal]').forEach((b) => b.classList.toggle('active', b === btn));
      $$('[data-qra-dink]').forEach((b) => b.classList.toggle('active', b.dataset.qraDink.toLowerCase() === state.doodleInk.toLowerCase()));
      renderQrArt({ recolorOnly: true });
    });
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

  // Canvas top bar + drawing tools
  zoomOutBtn.addEventListener('click', () => {
    state.zoom = Math.max(0.5, Number((state.zoom - 0.25).toFixed(2)));
    applyViewportTransform();
  });
  zoomInBtn.addEventListener('click', () => {
    state.zoom = Math.min(3.0, Number((state.zoom + 0.25).toFixed(2)));
    applyViewportTransform();
  });
  zoomFitBtn.addEventListener('click', () => {
    state.zoom = 1;
    state.panX = 0;
    state.panY = 0;
    applyViewportTransform();
  });

  layerArtCb.addEventListener('change', () => {
    state.showArtLayer = layerArtCb.checked;
    blitFinalDisplay(state.qrInfo, state.lastInspection);
  });
  layerDrawCb.addEventListener('change', () => {
    state.showDrawLayer = layerDrawCb.checked;
    renderQrArt({ recolorOnly: true });
  });
  showGuidesCb.addEventListener('change', () => {
    state.showGuides = showGuidesCb.checked;
    blitFinalDisplay(state.qrInfo, state.lastInspection);
  });

  compareBtn.addEventListener('click', () => {
    state.compareMode = !state.compareMode;
    compareBtn.setAttribute('aria-pressed', String(state.compareMode));
    compareBtn.classList.toggle('active', state.compareMode);
    compareBar.classList.toggle('hidden', !state.compareMode);
    blitFinalDisplay(state.qrInfo, state.lastInspection);
  });

  compareSlider.addEventListener('input', () => {
    state.compareSplit = Number(compareSlider.value);
    compareLine.style.left = `${state.compareSplit}%`;
    blitFinalDisplay(state.qrInfo, state.lastInspection);
  });

  origOverlayBtn.addEventListener('click', () => {
    state.showOrigOverlay = !state.showOrigOverlay;
    origOverlayBtn.setAttribute('aria-pressed', String(state.showOrigOverlay));
    origOverlayBtn.classList.toggle('active', state.showOrigOverlay);
    blitFinalDisplay(state.qrInfo, state.lastInspection);
  });

  fullscreenBtn.addEventListener('click', () => {
    const isFs = shell.classList.toggle('is-fullscreen');
    fullscreenBtn.setAttribute('aria-pressed', String(isFs));
    fullscreenBtn.textContent = isFs ? '✕ Exit Fullscreen' : '⛶ Fullscreen';
  });

  $$('[data-qra-tool]').forEach((btn) => {
    btn.addEventListener('click', () => {
      state.tool = btn.dataset.qraTool;
      $$('[data-qra-tool]').forEach((b) => b.classList.toggle('active', b === btn));
      canvas.style.cursor = state.tool === 'pan' ? 'grab' : 'crosshair';
    });
  });

  $$('[data-qra-ink]').forEach((btn) => {
    btn.addEventListener('click', () => {
      const hex = btn.dataset.qraInk;
      state.inkHex = hex;
      inkCustomIn.value = hex;
      if (state.tool === 'erase' || state.tool === 'pan') state.tool = 'pen';
      if (hex === '#ffffff') state.tool = 'white';
      else if (state.tool === 'white') state.tool = 'pen';
      $$('[data-qra-ink]').forEach((b) => b.classList.toggle('active', b === btn));
      $$('[data-qra-tool]').forEach((b) => b.classList.toggle('active', b.dataset.qraTool === state.tool));
    });
  });

  inkCustomIn.addEventListener('input', () => {
    state.inkHex = inkCustomIn.value;
    $$('[data-qra-ink]').forEach((b) => b.classList.remove('active'));
  });

  brushSizeIn.addEventListener('input', () => {
    state.brushSize = Number(brushSizeIn.value) || 2.8;
    brushSizeVal.textContent = state.brushSize.toFixed(1);
  });

  brushOpIn.addEventListener('input', () => {
    state.brushOpacity = (Number(brushOpIn.value) || 100) / 100;
    brushOpVal.textContent = `${Math.round(state.brushOpacity * 100)}%`;
  });

  brushSmoothCb.addEventListener('change', () => {
    state.brushSmooth = brushSmoothCb.checked;
  });

  undoBtn.addEventListener('click', () => {
    if (!undoStack.length) return;
    redoStack.push(dctx.getImageData(0, 0, CANVAS_RES, CANVAS_RES));
    dctx.putImageData(undoStack.pop(), 0, 0);
    syncHistoryButtons();
    renderQrArt({ fullValidation: true, recolorOnly: true });
  });

  redoBtn.addEventListener('click', () => {
    if (!redoStack.length) return;
    undoStack.push(dctx.getImageData(0, 0, CANVAS_RES, CANVAS_RES));
    dctx.putImageData(redoStack.pop(), 0, 0);
    syncHistoryButtons();
    renderQrArt({ fullValidation: true, recolorOnly: true });
  });

  clearBtn.addEventListener('click', () => {
    pushUndo();
    state.template = 'none';
    state.uploadedImg = null;
    state.externalAiImg = null;
    state.healLevel = 0;
    state.traceAutoFilled = false;
    dctx.clearRect(0, 0, CANVAS_RES, CANVAS_RES);
    renderQrArt({ fullValidation: true, recolorOnly: true });
  });

  function triggerAutoHeal() {
    if (isArmanDoodleStyle()) {
      const hasDraw =
        state.showDrawLayer &&
        dctx.getImageData(0, 0, CANVAS_RES, CANVAS_RES).data.some((v, idx) => idx % 4 === 3 && v > 20);
      if (hasDraw && state.doodleArt) {
        state.healLevel = state.healLevel >= 1 ? 2 : 1;
        renderCurrentDoodleArt({ animate: false, fullValidation: true });
        showToast('Auto-Healed your drawing while preserving every stroke!');
        return;
      }
      renderQrArt({ fullValidation: true, pushHistory: true });
      showToast('Generated a fresh verified Doodle QR layout!');
      return;
    }
    state.healLevel = 1;
    state.autoGuard = true;
    guardCb.checked = true;
    if (state.style === 'trace') {
      state.showGuides = false;
      showGuidesCb.checked = false;
    }
    renderQrArt({ fullValidation: true });
    showToast('Auto-Healed contrast anchors & re-validated with ZXing!');
  }

  healBtn.addEventListener('click', triggerAutoHeal);
  if (valHealBtn) valHealBtn.addEventListener('click', triggerAutoHeal);

  // Right Pane Tabs
  $$('[data-qra-rtab]').forEach((btn) => {
    btn.addEventListener('click', () => switchRightTab(btn.dataset.qraRtab));
  });

  // AI Panel wiring
  $$('[data-qra-ai-preset]').forEach((btn) => {
    btn.addEventListener('click', () => {
      const preset = AI_PROMPT_PRESETS.find((p) => p.id === btn.dataset.qraAiPreset);
      if (!preset) return;
      state.aiPrompt = preset.prompt;
      aiPromptEl.value = preset.prompt;
      $$('[data-qra-ai-preset]').forEach((b) => b.classList.toggle('active', b === btn));
    });
  });

  aiPromptEl.addEventListener('input', () => {
    state.aiPrompt = aiPromptEl.value;
  });

  aiCreatIn.addEventListener('input', () => {
    state.aiCreativity = Number(aiCreatIn.value) / 100;
    aiCreatVal.textContent = `${aiCreatIn.value}%`;
  });

  aiDetailIn.addEventListener('input', () => {
    state.aiDetail = Number(aiDetailIn.value) / 100;
    aiDetailVal.textContent = `${aiDetailIn.value}%`;
  });

  aiProviderSel.addEventListener('change', () => {
    aiExtFields.classList.toggle('hidden', aiProviderSel.value === 'local');
  });

  aiGenBtn.addEventListener('click', generateVariations);
  aiRegenBtn.addEventListener('click', generateVariations);
  aiApplyBtn.addEventListener('click', applySelectedAiVariation);

  // Validation & Export wiring
  runValBtn.addEventListener('click', () => {
    executeValidation(true);
    showToast('Running 4-pass ZXing + jsQR scan test…');
  });

  dlPrimaryBtn.addEventListener('click', () => {
    exportArtwork(expFmtSel.value, Number(expResSel.value) || 1024);
  });
  dlPngBtn.addEventListener('click', () => exportArtwork('png', 1024));
  dlSvgBtn.addEventListener('click', () => exportArtwork('svg', 1024));
  copyImgBtn.addEventListener('click', async () => {
    try {
      const blob = await new Promise((r) => exportCanvas.toBlob(r, 'image/png'));
      await navigator.clipboard.write([new ClipboardItem({ 'image/png': blob })]);
      showToast('Copied artwork PNG to clipboard!');
    } catch {
      showToast('Clipboard copy unavailable — use Download Artwork');
    }
  });

  // Project Manager wiring
  projNameInput.addEventListener('input', () => {
    state.projectName = projNameInput.value;
  });
  quickSaveBtn.addEventListener('click', handleSaveProject);
  projSaveBtn.addEventListener('click', handleSaveProject);

  projExportJsonBtn.addEventListener('click', () => {
    const payload = JSON.stringify({ name: state.projectName, exportedAt: new Date().toISOString(), config: serializeConfig() }, null, 2);
    downloadBlob(new Blob([payload], { type: 'application/json' }), `${(state.projectName || 'qr-art').toLowerCase().replace(/[^a-z0-9]+/g, '-')}.json`);
    showToast('Exported project JSON!');
  });

  projImportJsonIn.addEventListener('change', () => {
    const f = projImportJsonIn.files?.[0];
    if (!f) return;
    const reader = new FileReader();
    reader.onload = () => {
      try {
        const data = JSON.parse(String(reader.result || '{}'));
        if (!data.config) throw new Error('Invalid project file');
        state.projectId = null;
        state.projectName = data.name || 'Imported QR Art';
        projNameInput.value = state.projectName;
        applyConfig(data.config, data.drawingDataUrl || '');
        showToast(`Imported "${state.projectName}"!`);
      } catch {
        showToast('Could not parse project JSON file');
      }
    };
    reader.readAsText(f);
    projImportJsonIn.value = '';
  });

  // Keyboard shortcuts
  document.addEventListener('keydown', (e) => {
    if (workspaceHost.classList.contains('hidden')) return;
    if (e.key === 'Escape' && shell.classList.contains('is-fullscreen')) {
      shell.classList.remove('is-fullscreen');
      fullscreenBtn.setAttribute('aria-pressed', 'false');
      fullscreenBtn.textContent = '⛶ Fullscreen';
      return;
    }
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

  // Initialize calm cursor & Draw mode OFF
  setDrawMode(false);
  updateDoodleFitNotice();

  let initialized = false;
  return {
    activate() {
      const ext = getExternalPayload?.();
      if (!initialized) {
        initialized = true;
        if (ext && ext.trim()) urlInput.value = ext.trim();
        renderProjectsList();
      }
      renderQrArt({ fullValidation: true });
      ensureJsQr().catch(() => {});
      ensureZxing().catch(() => {});
    },
    getScanStatus: () => ({
      ok: state.lastScanOk,
      style: state.style,
      doodleSearching: state.doodleSearching,
      hasDoodleArt: Boolean(state.doodleArt),
      doodleHistoryCount: state.doodleHistory.length,
      decoded: state.lastDecoded,
      eccHealthPct: state.lastInspection?.eccHealthPct ?? 0,
      version: state.qrInfo?.version ?? 0,
      controlledBits: state.qrInfo?.controlledBits ?? 0,
      stickerCount: state.lastInspection?.stickerCount ?? 0,
      hasVectorSvg: Boolean(state.lastVectorSvg),
      validation: state.lastValidation,
    }),
  };
}
