// Apple-Inspired Infinite Freeform Whiteboard for Sac-Norad (#data-studio/board)
// Inspired by Sohail Haider's Drawer (MIT) — pure zero-CDN Canvas2D + SVG export,
// bound connectors, alignment snap guides, 7 architecture templates, System Design prompts,
// and live Traffic Simulation (RPS load, utilization badges, failover & kill-node chaos test).

import { downloadBlob, showToast, trackEvent, uid } from '../utils.js';
import {
  BOARD_TEMPLATES,
  STICKY_COLORS,
  SYSTEM_PROMPTS,
  WB_COLORS,
  runTrafficSimulation,
} from './whiteboardData.js';

const STORAGE_KEY = 'sac-norad-whiteboard-v1';
const FONT_UI = '-apple-system, BlinkMacSystemFont, "SF Pro Text", "Inter", sans-serif';

function isDarkTheme() {
  return document.documentElement.getAttribute('data-theme') === 'dark';
}

function resolveColor(colorId, dark) {
  const c = WB_COLORS.find((x) => x.id === colorId) || WB_COLORS[1];
  return {
    stroke: dark ? c.dark : c.light,
    fill: dark ? c.tintDark : c.tintLight,
  };
}

function resolveSticky(stickyId) {
  return STICKY_COLORS.find((x) => x.id === stickyId) || STICKY_COLORS[0];
}

function getBounds(el) {
  if (el.type === 'pen') {
    if (!el.points?.length) return { x: 0, y: 0, w: 0, h: 0 };
    let minX = Infinity, minY = Infinity, maxX = -Infinity, maxY = -Infinity;
    for (const [px, py] of el.points) {
      if (px < minX) minX = px;
      if (py < minY) minY = py;
      if (px > maxX) maxX = px;
      if (py > maxY) maxY = py;
    }
    return { x: minX, y: minY, w: Math.max(4, maxX - minX), h: Math.max(4, maxY - minY) };
  }
  if (el.type === 'arrow' || el.type === 'line') {
    const x = Math.min(el.x1, el.x2);
    const y = Math.min(el.y1, el.y2);
    return { x, y, w: Math.max(6, Math.abs(el.x2 - el.x1)), h: Math.max(6, Math.abs(el.y2 - el.y1)) };
  }
  return { x: el.x, y: el.y, w: el.w || 120, h: el.h || 60 };
}

function anchorPointOnShape(shape, targetX, targetY) {
  const b = getBounds(shape);
  const cx = b.x + b.w / 2;
  const cy = b.y + b.h / 2;
  const dx = targetX - cx;
  const dy = targetY - cy;
  if (Math.abs(dx) < 1e-3 && Math.abs(dy) < 1e-3) return { x: cx, y: cy };

  if (shape.type === 'ellipse') {
    const rx = b.w / 2;
    const ry = b.h / 2;
    const ang = Math.atan2(dy, dx);
    return { x: cx + rx * Math.cos(ang), y: cy + ry * Math.sin(ang) };
  }
  if (shape.type === 'diamond') {
    const rx = b.w / 2;
    const ry = b.h / 2;
    const t = 1 / (Math.abs(dx) / Math.max(1, rx) + Math.abs(dy) / Math.max(1, ry));
    return { x: cx + dx * t, y: cy + dy * t };
  }
  // Rounded rectangle edge intersection
  const sx = Math.abs(dx) > 1e-6 ? (b.w / 2) / Math.abs(dx) : Infinity;
  const sy = Math.abs(dy) > 1e-6 ? (b.h / 2) / Math.abs(dy) : Infinity;
  const s = Math.min(sx, sy);
  return { x: cx + dx * s, y: cy + dy * s };
}

function resolveConnectorEndpoints(el, elements) {
  let x1 = el.x1, y1 = el.y1, x2 = el.x2, y2 = el.y2;
  const fromEl = el.fromId ? elements.find((e) => e.id === el.fromId) : null;
  const toEl = el.toId ? elements.find((e) => e.id === el.toId) : null;

  if (fromEl && toEl) {
    const fb = getBounds(fromEl);
    const tb = getBounds(toEl);
    const p1 = anchorPointOnShape(fromEl, tb.x + tb.w / 2, tb.y + tb.h / 2);
    const p2 = anchorPointOnShape(toEl, fb.x + fb.w / 2, fb.y + fb.h / 2);
    return { x1: p1.x, y1: p1.y, x2: p2.x, y2: p2.y };
  }
  if (fromEl) {
    const p1 = anchorPointOnShape(fromEl, x2, y2);
    return { x1: p1.x, y1: p1.y, x2, y2 };
  }
  if (toEl) {
    const p2 = anchorPointOnShape(toEl, x1, y1);
    return { x1, y1, x2: p2.x, y2: p2.y };
  }
  return { x1, y1, x2, y2 };
}

function distToSegment(px, py, x1, y1, x2, y2) {
  const vx = x2 - x1;
  const vy = y2 - y1;
  const l2 = vx * vx + vy * vy;
  if (l2 < 1e-6) return Math.hypot(px - x1, py - y1);
  const t = Math.max(0, Math.min(1, ((px - x1) * vx + (py - y1) * vy) / l2));
  return Math.hypot(px - (x1 + t * vx), py - (y1 + t * vy));
}

function hitTest(el, wx, wy, elements, tol = 10) {
  if (el.type === 'pen') {
    const pts = el.points || [];
    for (let i = 1; i < pts.length; i++) {
      if (distToSegment(wx, wy, pts[i - 1][0], pts[i - 1][1], pts[i][0], pts[i][1]) <= tol + (el.strokeWidth || 2)) {
        return true;
      }
    }
    return false;
  }
  if (el.type === 'arrow' || el.type === 'line') {
    const { x1, y1, x2, y2 } = resolveConnectorEndpoints(el, elements);
    return distToSegment(wx, wy, x1, y1, x2, y2) <= tol;
  }
  const b = getBounds(el);
  return wx >= b.x - 4 && wx <= b.x + b.w + 4 && wy >= b.y - 4 && wy <= b.y + b.h + 4;
}

function drawRoundedRectPath(ctx, x, y, w, h, r) {
  const rad = Math.min(r, Math.abs(w) / 2, Math.abs(h) / 2);
  ctx.beginPath();
  ctx.moveTo(x + rad, y);
  ctx.arcTo(x + w, y, x + w, y + h, rad);
  ctx.arcTo(x + w, y + h, x, y + h, rad);
  ctx.arcTo(x, y + h, x, y, rad);
  ctx.arcTo(x, y, x + w, y, rad);
  ctx.closePath();
}

function escXml(s) {
  return String(s ?? '')
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;');
}

export function exportBoardToSvg(elements, dark = false) {
  let minX = Infinity, minY = Infinity, maxX = -Infinity, maxY = -Infinity;
  for (const el of elements) {
    if (el.type === 'arrow' || el.type === 'line') {
      const p = resolveConnectorEndpoints(el, elements);
      minX = Math.min(minX, p.x1, p.x2);
      minY = Math.min(minY, p.y1, p.y2);
      maxX = Math.max(maxX, p.x1, p.x2);
      maxY = Math.max(maxY, p.y1, p.y2);
    } else {
      const b = getBounds(el);
      minX = Math.min(minX, b.x);
      minY = Math.min(minY, b.y);
      maxX = Math.max(maxX, b.x + b.w);
      maxY = Math.max(maxY, b.y + b.h);
    }
  }
  if (!Number.isFinite(minX)) {
    minX = 0; minY = 0; maxX = 800; maxY = 500;
  }
  const pad = 48;
  const vx = Math.round(minX - pad);
  const vy = Math.round(minY - pad);
  const vw = Math.max(200, Math.round(maxX - minX + pad * 2));
  const vh = Math.max(150, Math.round(maxY - minY + pad * 2));

  const bg = dark ? '#0b0b0e' : '#ffffff';
  const parts = [`<rect x="${vx}" y="${vy}" width="${vw}" height="${vh}" fill="${bg}"/>`];

  // Arrows & lines first
  for (const el of elements) {
    if (el.type !== 'arrow' && el.type !== 'line') continue;
    const { x1, y1, x2, y2 } = resolveConnectorEndpoints(el, elements);
    const col = resolveColor(el.color, dark).stroke;
    const dash = el.dashed ? ' stroke-dasharray="7 5"' : '';
    parts.push(`<line x1="${x1.toFixed(1)}" y1="${y1.toFixed(1)}" x2="${x2.toFixed(1)}" y2="${y2.toFixed(1)}" stroke="${col}" stroke-width="${el.strokeWidth || 2}" stroke-linecap="round"${dash}/>`);
    if (el.type === 'arrow') {
      const ang = Math.atan2(y2 - y1, x2 - x1);
      const sz = 11;
      const ax1 = x2 - sz * Math.cos(ang - 0.42);
      const ay1 = y2 - sz * Math.sin(ang - 0.42);
      const ax2 = x2 - sz * Math.cos(ang + 0.42);
      const ay2 = y2 - sz * Math.sin(ang + 0.42);
      parts.push(`<polygon points="${x2.toFixed(1)},${y2.toFixed(1)} ${ax1.toFixed(1)},${ay1.toFixed(1)} ${ax2.toFixed(1)},${ay2.toFixed(1)}" fill="${col}"/>`);
    }
    if (el.text) {
      const mx = (x1 + x2) / 2;
      const my = (y1 + y2) / 2 - 8;
      parts.push(`<text x="${mx.toFixed(1)}" y="${my.toFixed(1)}" text-anchor="middle" font-family="Inter, sans-serif" font-size="12" font-weight="600" fill="${col}">${escXml(el.text)}</text>`);
    }
  }

  for (const el of elements) {
    if (el.type === 'arrow' || el.type === 'line') continue;
    const col = resolveColor(el.color, dark);
    const dash = el.dashed ? ' stroke-dasharray="7 5"' : '';
    if (el.type === 'rect') {
      parts.push(`<rect x="${el.x}" y="${el.y}" width="${el.w}" height="${el.h}" rx="14" fill="${el.filled ? col.fill : 'none'}" stroke="${col.stroke}" stroke-width="${el.strokeWidth || 2}"${dash}/>`);
    } else if (el.type === 'ellipse') {
      parts.push(`<ellipse cx="${el.x + el.w / 2}" cy="${el.y + el.h / 2}" rx="${el.w / 2}" ry="${el.h / 2}" fill="${el.filled ? col.fill : 'none'}" stroke="${col.stroke}" stroke-width="${el.strokeWidth || 2}"${dash}/>`);
    } else if (el.type === 'diamond') {
      const cx = el.x + el.w / 2, cy = el.y + el.h / 2;
      parts.push(`<polygon points="${cx},${el.y} ${el.x + el.w},${cy} ${cx},${el.y + el.h} ${el.x},${cy}" fill="${el.filled ? col.fill : 'none'}" stroke="${col.stroke}" stroke-width="${el.strokeWidth || 2}"${dash}/>`);
    } else if (el.type === 'sticky') {
      const st = resolveSticky(el.stickyColor);
      parts.push(`<rect x="${el.x}" y="${el.y}" width="${el.w}" height="${el.h}" rx="10" fill="${st.bg}" stroke="${st.border}" stroke-width="1.4"/>`);
    } else if (el.type === 'pen' && el.points?.length > 1) {
      const d = el.points.map(([px, py], i) => `${i === 0 ? 'M' : 'L'} ${px.toFixed(1)} ${py.toFixed(1)}`).join(' ');
      parts.push(`<path d="${d}" fill="none" stroke="${col.stroke}" stroke-width="${el.strokeWidth || 2.5}" stroke-linecap="round" stroke-linejoin="round"/>`);
    }
    if (el.text && el.type !== 'pen') {
      const lines = String(el.text).split('\n');
      const cx = el.type === 'sticky' ? el.x + 14 : el.x + (el.w || 120) / 2;
      const anchor = el.type === 'sticky' || el.type === 'text' ? 'start' : 'middle';
      const baseY = el.type === 'sticky' ? el.y + 26 : el.type === 'text' ? el.y + 20 : el.y + (el.h || 60) / 2 - ((lines.length - 1) * 18) / 2 + 5;
      const tCol = el.type === 'sticky' ? resolveSticky(el.stickyColor).text : dark ? '#f5f5f7' : '#1d1d1f';
      lines.forEach((ln, li) => {
        parts.push(`<text x="${(el.type === 'text' ? el.x : cx).toFixed(1)}" y="${(baseY + li * 18).toFixed(1)}" text-anchor="${anchor}" font-family="Inter, sans-serif" font-size="${el.type === 'text' ? 16 : 13.5}" font-weight="${li === 0 ? 600 : 400}" fill="${tCol}">${escXml(ln)}</text>`);
      });
    }
  }

  return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="${vx} ${vy} ${vw} ${vh}" width="${vw}" height="${vh}">${parts.join('')}</svg>`;
}

function buildWhiteboardHtml() {
  return `
<div id="wb-stage" class="wb-stage">
  <canvas id="wb-canvas" class="wb-canvas"></canvas>
  <textarea id="wb-inline-editor" class="wb-inline-editor hidden" spellcheck="false"></textarea>

  <!-- Floating Top-Left Apple Glass Pill -->
  <div class="wb-pill wb-top-left">
    <button type="button" id="wb-undo" class="wb-icon-btn" title="Undo (Ctrl+Z)" disabled>↶</button>
    <button type="button" id="wb-redo" class="wb-icon-btn" title="Redo (Ctrl+Shift+Z)" disabled>↷</button>
    <span class="wb-sep"></span>
    <button type="button" id="wb-tpl-btn" class="wb-label-btn" title="Architecture Templates &amp; System Design Prompts">◫ Templates</button>
    <button type="button" id="wb-sim-btn" class="wb-label-btn wb-sim-toggle" title="Simulate live RPS traffic &amp; node failover">⚡ Simulate</button>
  </div>

  <!-- Floating Top-Right Apple Glass Pill -->
  <div class="wb-pill wb-top-right">
    <button type="button" id="wb-grid-btn" class="wb-icon-btn active" title="Toggle Dot Grid">⊞</button>
    <button type="button" id="wb-export-png" class="wb-label-btn" title="Export 2× Retina PNG">PNG</button>
    <button type="button" id="wb-export-svg" class="wb-label-btn" title="Export Vector SVG">SVG</button>
    <button type="button" id="wb-to-latex" class="wb-label-btn" title="Insert Board Figure into LaTeX IDE">→ LaTeX</button>
    <span class="wb-sep"></span>
    <button type="button" id="wb-save-json" class="wb-icon-btn" title="Save Board (.json)">↓</button>
    <button type="button" id="wb-open-json" class="wb-icon-btn" title="Open Board (.json)">↑</button>
    <input id="wb-open-input" type="file" accept="application/json,.json" class="hidden" />
    <button type="button" id="wb-fs-btn" class="wb-icon-btn" title="Toggle Fullscreen">⛶</button>
    <button type="button" id="wb-clear-btn" class="wb-icon-btn wb-danger" title="Clear Board">✕</button>
  </div>

  <!-- Templates & System Design "Ask Yourself" Popover -->
  <div id="wb-tpl-pop" class="wb-popover hidden">
    <div class="wb-pop-tabs">
      <button type="button" class="wb-pop-tab active" data-wb-poptab="templates">Architecture Templates</button>
      <button type="button" class="wb-pop-tab" data-wb-poptab="prompts">Ask Yourself (Sticky Notes)</button>
    </div>
    <div id="wb-tpl-list" class="wb-pop-list"></div>
    <div id="wb-prompt-list" class="wb-pop-list hidden"></div>
    <div class="wb-pop-foot">Inspired by <a href="https://github.com/sohailhaider/drawer" target="_blank" rel="noopener">Drawer (MIT)</a> · 100% browser-local</div>
  </div>

  <!-- Live Traffic Simulation Floating HUD -->
  <div id="wb-sim-hud" class="wb-sim-hud hidden">
    <div class="wb-sim-row">
      <strong>⚡ Traffic Simulator</strong>
      <div style="display:flex;gap:5px;align-items:center;">
        <button type="button" id="wb-sim-10x" class="wb-mini-pill">×10</button>
        <button type="button" id="wb-sim-div10" class="wb-mini-pill">÷10</button>
        <button type="button" id="wb-sim-heal" class="wb-mini-pill">Heal All</button>
      </div>
    </div>
    <label class="wb-sim-slider-lbl">
      <span>Incoming Load</span>
      <strong id="wb-sim-rps-val" class="tabular">1,200 RPS</strong>
    </label>
    <input id="wb-sim-rps" class="range" type="range" min="100" max="50000" step="100" value="1200" />
    <div id="wb-sim-stats" class="wb-sim-stats"></div>
    <div class="wb-sim-hint">Tip: Click any service box on the board to simulate an outage (kill / revive node).</div>
  </div>

  <!-- Contextual Floating Style Pill (Colors, Stroke, Fill, Layer) -->
  <div id="wb-style-bar" class="wb-pill wb-style-bar">
    <div id="wb-swatches" class="wb-swatches"></div>
    <span class="wb-sep"></span>
    <button type="button" class="wb-mini-pill active" data-wb-sw="2" title="Medium stroke">2px</button>
    <button type="button" class="wb-mini-pill" data-wb-sw="3.5" title="Bold stroke">4px</button>
    <button type="button" id="wb-dash-btn" class="wb-mini-pill" title="Toggle Dashed Stroke">╌</button>
    <button type="button" id="wb-fill-btn" class="wb-mini-pill active" title="Toggle Soft Fill">◩</button>
    <span class="wb-sep" id="wb-sel-sep" style="display:none;"></span>
    <button type="button" id="wb-dup-btn" class="wb-mini-pill" style="display:none;" title="Duplicate (Ctrl+D)">Dup</button>
    <button type="button" id="wb-del-btn" class="wb-mini-pill wb-danger" style="display:none;" title="Delete (Del)">Del</button>
  </div>

  <!-- Bottom-Left Floating Zoom Pill -->
  <div class="wb-pill wb-bottom-left">
    <button type="button" id="wb-zoom-out" class="wb-icon-btn" title="Zoom Out">−</button>
    <button type="button" id="wb-zoom-reset" class="wb-zoom-val tabular" title="Reset 100%">100%</button>
    <button type="button" id="wb-zoom-in" class="wb-icon-btn" title="Zoom In">+</button>
    <span class="wb-sep"></span>
    <button type="button" id="wb-zoom-fit" class="wb-icon-btn" title="Zoom to Fit">⤢</button>
  </div>

  <!-- Bottom-Center Floating Apple Tool Dock -->
  <div class="wb-pill wb-tool-dock" id="wb-tool-dock" role="toolbar" aria-label="Whiteboard drawing tools">
    <button type="button" class="wb-tool-btn active" data-wb-tool="select" title="Select &amp; Move (V)">↖<span>Select</span></button>
    <button type="button" class="wb-tool-btn" data-wb-tool="pan" title="Pan Canvas (H / Space)">✋<span>Pan</span></button>
    <span class="wb-sep"></span>
    <button type="button" class="wb-tool-btn" data-wb-tool="pen" title="Freehand Pen (P)">✎<span>Pen</span></button>
    <button type="button" class="wb-tool-btn" data-wb-tool="eraser" title="Eraser (E)">⌫<span>Erase</span></button>
    <span class="wb-sep"></span>
    <button type="button" class="wb-tool-btn" data-wb-tool="rect" title="Rectangle (R)">▭<span>Box</span></button>
    <button type="button" class="wb-tool-btn" data-wb-tool="ellipse" title="Ellipse (O)">◯<span>Oval</span></button>
    <button type="button" class="wb-tool-btn" data-wb-tool="diamond" title="Diamond (D)">◇<span>Decision</span></button>
    <button type="button" class="wb-tool-btn" data-wb-tool="line" title="Line (L)">╱<span>Line</span></button>
    <button type="button" class="wb-tool-btn" data-wb-tool="arrow" title="Smart Bound Arrow (A)">↗<span>Arrow</span></button>
    <span class="wb-sep"></span>
    <button type="button" class="wb-tool-btn" data-wb-tool="text" title="Text Label (T)">T<span>Text</span></button>
    <button type="button" class="wb-tool-btn" data-wb-tool="sticky" title="Sticky Note (N)">🗒<span>Note</span></button>
  </div>
</div>`;
}

export function initWhiteboardStudio(onSendToLatex) {
  const host = document.getElementById('whiteboard-host') || document.getElementById('data-pane-board');
  if (!host) return null;
  host.innerHTML = buildWhiteboardHtml();

  const stage = document.getElementById('wb-stage');
  const canvas = document.getElementById('wb-canvas');
  const ctx = canvas.getContext('2d');
  const inlineEd = document.getElementById('wb-inline-editor');
  const tplPop = document.getElementById('wb-tpl-pop');
  const simHud = document.getElementById('wb-sim-hud');
  const simRpsInput = document.getElementById('wb-sim-rps');
  const simRpsVal = document.getElementById('wb-sim-rps-val');
  const simStats = document.getElementById('wb-sim-stats');
  const zoomResetBtn = document.getElementById('wb-zoom-reset');
  const undoBtn = document.getElementById('wb-undo');
  const redoBtn = document.getElementById('wb-redo');
  const dupBtn = document.getElementById('wb-dup-btn');
  const delBtn = document.getElementById('wb-del-btn');
  const selSep = document.getElementById('wb-sel-sep');

  const state = {
    elements: [],
    selectedId: null,
    tool: 'select',
    color: 'blue',
    stickyColor: 'yellow',
    strokeWidth: 2,
    dashed: false,
    filled: true,
    showGrid: true,
    camX: 0,
    camY: 0,
    zoom: 1,
    history: [],
    future: [],
    simActive: false,
    simRps: 1200,
    deadIds: new Set(),
    simResult: null,
    snapLines: [],
  };

  let drag = null;
  let spaceDown = false;
  let simRaf = null;
  let editingId = null;
  let lastStageW = 0;
  let lastStageH = 0;
  let isFitted = true;

  // Load saved board or default Three-Tier Web App template
  function loadInitial() {
    try {
      const saved = JSON.parse(localStorage.getItem(STORAGE_KEY) || 'null');
      if (saved && Array.isArray(saved.elements) && saved.elements.length) {
        state.elements = saved.elements;
        return;
      }
    } catch {}
    state.elements = BOARD_TEMPLATES[0].build();
  }

  function persist() {
    try {
      localStorage.setItem(STORAGE_KEY, JSON.stringify({ v: 1, elements: state.elements }));
    } catch {}
  }

  function pushHistory() {
    state.history.push(JSON.stringify(state.elements));
    if (state.history.length > 50) state.history.shift();
    state.future = [];
    syncUndoUi();
    persist();
    if (state.simActive) recomputeSim();
  }

  function syncUndoUi() {
    undoBtn.disabled = state.history.length === 0;
    redoBtn.disabled = state.future.length === 0;
  }

  function syncSelectionUi() {
    const hasSel = Boolean(state.selectedId && state.elements.some((e) => e.id === state.selectedId));
    dupBtn.style.display = hasSel ? '' : 'none';
    delBtn.style.display = hasSel ? '' : 'none';
    selSep.style.display = hasSel ? '' : 'none';
  }

  function worldToScreen(wx, wy) {
    return { x: (wx - state.camX) * state.zoom, y: (wy - state.camY) * state.zoom };
  }

  function screenToWorld(sx, sy) {
    return { x: sx / state.zoom + state.camX, y: sy / state.zoom + state.camY };
  }

  function resizeCanvas() {
    const rect = stage.getBoundingClientRect();
    if (rect.width < 10 || rect.height < 10) return;
    const prevW = lastStageW;
    const prevH = lastStageH;
    const dpr = Math.min(2, window.devicePixelRatio || 1);
    canvas.width = Math.round(rect.width * dpr);
    canvas.height = Math.round(rect.height * dpr);
    canvas.style.width = `${rect.width}px`;
    canvas.style.height = `${rect.height}px`;
    canvas.__dpr = dpr;
    lastStageW = rect.width;
    lastStageH = rect.height;

    if (prevW > 10 && prevH > 10 && (Math.abs(rect.width - prevW) > 1 || Math.abs(rect.height - prevH) > 1)) {
      if (isFitted && state.elements.length) {
        zoomToFit();
        return;
      }
      // Preserve the exact world point at the center of the viewport when width/height changes
      const worldCx = state.camX + prevW / (2 * state.zoom);
      const worldCy = state.camY + prevH / (2 * state.zoom);
      state.camX = worldCx - rect.width / (2 * state.zoom);
      state.camY = worldCy - rect.height / (2 * state.zoom);
    }
    render();
  }

  function zoomAroundCenter(nextZoom) {
    const rect = stage.getBoundingClientRect();
    const cx = state.camX + rect.width / (2 * state.zoom);
    const cy = state.camY + rect.height / (2 * state.zoom);
    state.zoom = Math.max(0.2, Math.min(3.5, nextZoom));
    state.camX = cx - rect.width / (2 * state.zoom);
    state.camY = cy - rect.height / (2 * state.zoom);
    isFitted = false;
    zoomResetBtn.textContent = `${Math.round(state.zoom * 100)}%`;
    render();
  }

  function zoomToFit() {
    const rect = stage.getBoundingClientRect();
    if (!state.elements.length || rect.width < 40) {
      state.camX = 0;
      state.camY = 0;
      state.zoom = 1;
      isFitted = true;
      zoomResetBtn.textContent = '100%';
      render();
      return;
    }
    let minX = Infinity, minY = Infinity, maxX = -Infinity, maxY = -Infinity;
    for (const el of state.elements) {
      const b = getBounds(el);
      if (el.type === 'arrow' || el.type === 'line') {
        const p = resolveConnectorEndpoints(el, state.elements);
        minX = Math.min(minX, p.x1, p.x2);
        minY = Math.min(minY, p.y1, p.y2);
        maxX = Math.max(maxX, p.x1, p.x2);
        maxY = Math.max(maxY, p.y1, p.y2);
      } else {
        minX = Math.min(minX, b.x);
        minY = Math.min(minY, b.y);
        maxX = Math.max(maxX, b.x + b.w);
        maxY = Math.max(maxY, b.y + b.h);
      }
    }
    const bw = Math.max(120, maxX - minX);
    const bh = Math.max(120, maxY - minY);
    const padX = Math.min(110, Math.max(48, rect.width * 0.08));
    const padY = Math.min(120, Math.max(68, rect.height * 0.14));
    state.zoom = Math.max(0.25, Math.min(1.4, Math.min((rect.width - padX * 2) / bw, (rect.height - padY * 2) / bh)));
    const cx = (minX + maxX) / 2;
    const cy = (minY + maxY) / 2;
    state.camX = cx - rect.width / (2 * state.zoom);
    state.camY = cy - rect.height / (2 * state.zoom);
    isFitted = true;
    zoomResetBtn.textContent = `${Math.round(state.zoom * 100)}%`;
    render();
  }

  function recomputeSim() {
    state.simResult = runTrafficSimulation(state.elements, state.simRps, state.deadIds);
    const r = state.simResult;
    const lines = [];
    if (r.overloaded.length) {
      lines.push(`<span class="wb-sim-bad">⚠ Overloaded (${r.overloaded.length}): ${r.overloaded.map((n) => (n.el.text || '').split('\n')[0]).join(', ')}</span>`);
    } else if (r.darkNodes.length) {
      lines.push(`<span class="wb-sim-warn">● Dark / unreachable (${r.darkNodes.length}): ${r.darkNodes.map((n) => (n.el.text || '').split('\n')[0]).join(', ')}</span>`);
    } else {
      lines.push(`<span class="wb-sim-ok">✓ All active services healthy</span>`);
    }
    if (r.firstBreak) {
      const m = r.firstBreak.mult;
      lines.push(`First bottleneck: <strong>${r.firstBreak.name}</strong> (${m >= 1 ? `breaks at ${m.toFixed(1)}× load` : 'overloaded now'})`);
    }
    if (r.spofs.length) {
      lines.push(`SPOF (${r.spofs.length}): ${r.spofs.slice(0, 3).map((n) => (n.el.text || '').split('\n')[0]).join(', ')}`);
    }
    simStats.innerHTML = lines.join('<br/>');
  }

  function drawWrappedText(c, text, x, y, w, h, align, color, fontSize = 13.5, boldFirst = true) {
    const rawLines = String(text || '').split('\n');
    const lines = [];
    for (const rl of rawLines) {
      c.font = `600 ${fontSize}px ${FONT_UI}`;
      const words = rl.split(' ');
      let cur = '';
      for (const word of words) {
        const test = cur ? `${cur} ${word}` : word;
        if (w > 40 && c.measureText(test).width > w - 20 && cur) {
          lines.push(cur);
          cur = word;
        } else cur = test;
      }
      lines.push(cur);
    }
    const lh = fontSize * 1.35;
    c.fillStyle = color;
    c.textAlign = align;
    c.textBaseline = 'middle';
    const startY = align === 'left' ? y + 20 : y + h / 2 - ((lines.length - 1) * lh) / 2;
    lines.forEach((ln, i) => {
      c.font = `${boldFirst && i === 0 ? 650 : 450} ${fontSize}px ${FONT_UI}`;
      c.fillText(ln, align === 'left' ? x + 14 : x + w / 2, startY + i * lh);
    });
  }

  function render(nowTs = performance.now()) {
    const dpr = canvas.__dpr || 1;
    const W = canvas.width / dpr;
    const H = canvas.height / dpr;
    if (W < 4 || H < 4) return;
    const dark = isDarkTheme();

    ctx.save();
    ctx.scale(dpr, dpr);

    // Background
    ctx.fillStyle = dark ? '#0b0b0e' : '#f5f5f7';
    ctx.fillRect(0, 0, W, H);

    // Infinite dot grid
    if (state.showGrid) {
      const step = state.zoom < 0.5 ? 48 : 24;
      const sx0 = Math.floor(state.camX / step) * step;
      const sy0 = Math.floor(state.camY / step) * step;
      const endX = state.camX + W / state.zoom;
      const endY = state.camY + H / state.zoom;
      ctx.fillStyle = dark ? 'rgba(255,255,255,0.11)' : 'rgba(0,0,0,0.12)';
      const r = Math.max(0.8, Math.min(1.5, state.zoom));
      for (let gx = sx0; gx <= endX; gx += step) {
        const px = (gx - state.camX) * state.zoom;
        for (let gy = sy0; gy <= endY; gy += step) {
          const py = (gy - state.camY) * state.zoom;
          ctx.fillRect(px - r * 0.5, py - r * 0.5, r, r);
        }
      }
    }

    // World transform
    ctx.save();
    ctx.scale(state.zoom, state.zoom);
    ctx.translate(-state.camX, -state.camY);

    // 1. Draw connectors first
    for (const el of state.elements) {
      if (el.type !== 'arrow' && el.type !== 'line') continue;
      const { x1, y1, x2, y2 } = resolveConnectorEndpoints(el, state.elements);
      const col = resolveColor(el.color, dark).stroke;
      const simEdge = state.simActive ? state.simResult?.edges.find((e) => e.el.id === el.id) : null;

      ctx.save();
      ctx.strokeStyle = simEdge ? (simEdge.active ? (dark ? '#2997ff' : '#0071e3') : 'rgba(148,163,184,0.35)') : col;
      ctx.lineWidth = (el.strokeWidth || 2) + (el.id === state.selectedId ? 1.2 : 0);
      ctx.lineCap = 'round';
      if (el.dashed) ctx.setLineDash([7, 5]);
      ctx.beginPath();
      ctx.moveTo(x1, y1);
      ctx.lineTo(x2, y2);
      ctx.stroke();

      if (el.type === 'arrow') {
        const ang = Math.atan2(y2 - y1, x2 - x1);
        const sz = 11;
        ctx.setLineDash([]);
        ctx.fillStyle = ctx.strokeStyle;
        ctx.beginPath();
        ctx.moveTo(x2, y2);
        ctx.lineTo(x2 - sz * Math.cos(ang - 0.42), y2 - sz * Math.sin(ang - 0.42));
        ctx.lineTo(x2 - sz * Math.cos(ang + 0.42), y2 - sz * Math.sin(ang + 0.42));
        ctx.closePath();
        ctx.fill();
      }

      // Edge label pill
      if (el.text) {
        const mx = (x1 + x2) / 2;
        const my = (y1 + y2) / 2;
        ctx.font = `600 11.5px ${FONT_UI}`;
        const tw = ctx.measureText(el.text).width + 12;
        drawRoundedRectPath(ctx, mx - tw / 2, my - 10, tw, 20, 10);
        ctx.fillStyle = dark ? '#16161c' : '#ffffff';
        ctx.fill();
        ctx.fillStyle = dark ? '#d1d5db' : '#52525b';
        ctx.textAlign = 'center';
        ctx.textBaseline = 'middle';
        ctx.fillText(el.text, mx, my + 0.5);
      }

      // Animated traffic packets during Simulate
      if (simEdge && simEdge.active) {
        const speed = 0.00055 + Math.min(0.0008, simEdge.rps / 30000);
        const count = simEdge.rps > 4000 ? 3 : 2;
        for (let k = 0; k < count; k++) {
          const t = ((nowTs * speed) + k / count) % 1;
          const px = x1 + (x2 - x1) * t;
          const py = y1 + (y2 - y1) * t;
          ctx.beginPath();
          ctx.arc(px, py, 5.5, 0, Math.PI * 2);
          ctx.fillStyle = 'rgba(41,151,255,0.28)';
          ctx.fill();
          ctx.beginPath();
          ctx.arc(px, py, 3.1, 0, Math.PI * 2);
          ctx.fillStyle = '#30d158';
          ctx.fill();
        }
      }
      ctx.restore();
    }

    // 2. Draw shapes, sticky notes, text, and pen strokes
    for (const el of state.elements) {
      if (el.type === 'arrow' || el.type === 'line') continue;
      const col = resolveColor(el.color, dark);
      const simNode = state.simActive ? state.simResult?.nodes.get(el.id) : null;

      ctx.save();
      if (el.type === 'rect' || el.type === 'ellipse' || el.type === 'diamond') {
        if (el.filled && !el.dashed) {
          ctx.shadowColor = dark ? 'rgba(0,0,0,0.45)' : 'rgba(0,0,0,0.08)';
          ctx.shadowBlur = 14;
          ctx.shadowOffsetY = 5;
        }
        let strokeCol = col.stroke;
        let fillCol = col.fill;
        if (simNode) {
          if (simNode.status === 'down') { strokeCol = '#ef4444'; fillCol = dark ? '#2a1215' : '#fee2e2'; }
          else if (simNode.status === 'overload') { strokeCol = '#ef4444'; }
          else if (simNode.status === 'warn') { strokeCol = '#f59e0b'; }
          else if (simNode.status === 'dark') { ctx.globalAlpha = 0.45; }
        }
        if (el.dashed) ctx.setLineDash([7, 5]);
        ctx.lineWidth = el.strokeWidth || 2;
        ctx.strokeStyle = strokeCol;
        ctx.fillStyle = fillCol;

        if (el.type === 'rect') {
          drawRoundedRectPath(ctx, el.x, el.y, el.w, el.h, 14);
        } else if (el.type === 'ellipse') {
          ctx.beginPath();
          ctx.ellipse(el.x + el.w / 2, el.y + el.h / 2, Math.abs(el.w) / 2, Math.abs(el.h) / 2, 0, 0, Math.PI * 2);
        } else {
          const cx = el.x + el.w / 2, cy = el.y + el.h / 2;
          ctx.beginPath();
          ctx.moveTo(cx, el.y);
          ctx.lineTo(el.x + el.w, cy);
          ctx.lineTo(cx, el.y + el.h);
          ctx.lineTo(el.x, cy);
          ctx.closePath();
        }
        if (el.filled) ctx.fill();
        ctx.shadowColor = 'transparent';
        ctx.stroke();

        if (el.text && el.id !== editingId) {
          const txtCol = dark ? '#f5f5f7' : '#1d1d1f';
          if (el.dashed && !el.filled) {
            drawWrappedText(ctx, el.text, el.x, el.y + 4, el.w, 28, 'center', col.stroke, 13, true);
          } else {
            drawWrappedText(ctx, el.text, el.x, el.y, el.w, el.h, 'center', txtCol, 13.5, true);
          }
        }

        // Simulation status badge pill above node
        if (simNode) {
          let badgeTxt = '';
          let badgeBg = '#16a34a';
          if (simNode.status === 'down') { badgeTxt = '✕ DOWN'; badgeBg = '#dc2626'; }
          else if (simNode.status === 'dark') { badgeTxt = 'DARK'; badgeBg = '#64748b'; }
          else if (simNode.status === 'source') { badgeTxt = `${Math.round(simNode.rps).toLocaleString()} RPS`; badgeBg = '#0071e3'; }
          else {
            const pct = Math.round(simNode.util * 100);
            badgeTxt = `${Math.round(simNode.rps).toLocaleString()} RPS · ${pct}%`;
            badgeBg = simNode.status === 'overload' ? '#dc2626' : simNode.status === 'warn' ? '#d97706' : '#16a34a';
          }
          ctx.setLineDash([]);
          ctx.font = `700 10.5px ${FONT_UI}`;
          const bw = ctx.measureText(badgeTxt).width + 14;
          const bx = el.x + el.w / 2 - bw / 2;
          const by = el.y - 24;
          drawRoundedRectPath(ctx, bx, by, bw, 19, 9.5);
          ctx.fillStyle = badgeBg;
          ctx.fill();
          ctx.fillStyle = '#ffffff';
          ctx.textAlign = 'center';
          ctx.textBaseline = 'middle';
          ctx.fillText(badgeTxt, el.x + el.w / 2, by + 9.5);
        }
      } else if (el.type === 'sticky') {
        const st = resolveSticky(el.stickyColor);
        ctx.shadowColor = dark ? 'rgba(0,0,0,0.48)' : 'rgba(0,0,0,0.13)';
        ctx.shadowBlur = 16;
        ctx.shadowOffsetY = 6;
        drawRoundedRectPath(ctx, el.x, el.y, el.w, el.h, 12);
        ctx.fillStyle = st.bg;
        ctx.fill();
        ctx.shadowColor = 'transparent';
        ctx.strokeStyle = st.border;
        ctx.lineWidth = 1.2;
        ctx.stroke();
        // Folded corner accent
        ctx.beginPath();
        ctx.moveTo(el.x + el.w - 18, el.y + el.h);
        ctx.lineTo(el.x + el.w, el.y + el.h - 18);
        ctx.lineTo(el.x + el.w - 18, el.y + el.h - 18);
        ctx.closePath();
        ctx.fillStyle = 'rgba(0,0,0,0.08)';
        ctx.fill();
        if (el.text && el.id !== editingId) {
          drawWrappedText(ctx, el.text, el.x, el.y, el.w, el.h, 'left', st.text, 13, false);
        }
      } else if (el.type === 'text') {
        if (el.text && el.id !== editingId) {
          drawWrappedText(ctx, el.text, el.x - 10, el.y - 8, el.w || 220, el.h || 32, 'left', col.stroke, 16, true);
        }
      } else if (el.type === 'pen' && el.points?.length > 1) {
        ctx.strokeStyle = col.stroke;
        ctx.lineWidth = el.strokeWidth || 2.5;
        ctx.lineCap = 'round';
        ctx.lineJoin = 'round';
        ctx.beginPath();
        ctx.moveTo(el.points[0][0], el.points[0][1]);
        for (let i = 1; i < el.points.length - 1; i++) {
          const mx = (el.points[i][0] + el.points[i + 1][0]) / 2;
          const my = (el.points[i][1] + el.points[i + 1][1]) / 2;
          ctx.quadraticCurveTo(el.points[i][0], el.points[i][1], mx, my);
        }
        const last = el.points[el.points.length - 1];
        ctx.lineTo(last[0], last[1]);
        ctx.stroke();
      }
      ctx.restore();

      // Selection bounding box & resize handle
      if (el.id === state.selectedId) {
        const b = getBounds(el);
        ctx.save();
        ctx.strokeStyle = dark ? '#2997ff' : '#0071e3';
        ctx.lineWidth = 1.5 / state.zoom;
        ctx.setLineDash([4 / state.zoom, 3 / state.zoom]);
        ctx.strokeRect(b.x - 5, b.y - 5, b.w + 10, b.h + 10);
        if (el.type !== 'pen' && el.type !== 'arrow' && el.type !== 'line') {
          ctx.setLineDash([]);
          ctx.fillStyle = '#ffffff';
          ctx.strokeStyle = dark ? '#2997ff' : '#0071e3';
          ctx.lineWidth = 2 / state.zoom;
          ctx.beginPath();
          ctx.arc(b.x + b.w + 5, b.y + b.h + 5, 5.5 / state.zoom, 0, Math.PI * 2);
          ctx.fill();
          ctx.stroke();
        }
        ctx.restore();
      }
    }

    // Alignment snap guides
    for (const g of state.snapLines) {
      ctx.save();
      ctx.strokeStyle = '#ff375f';
      ctx.lineWidth = 1 / state.zoom;
      ctx.setLineDash([5 / state.zoom, 4 / state.zoom]);
      ctx.beginPath();
      if (g.axis === 'x') { ctx.moveTo(g.val, g.a); ctx.lineTo(g.val, g.b); }
      else { ctx.moveTo(g.a, g.val); ctx.lineTo(g.b, g.val); }
      ctx.stroke();
      ctx.restore();
    }

    ctx.restore(); // world
    ctx.restore(); // dpr
  }

  function startSimLoop() {
    if (simRaf) return;
    const loop = (ts) => {
      if (!state.simActive) { simRaf = null; return; }
      render(ts);
      simRaf = requestAnimationFrame(loop);
    };
    simRaf = requestAnimationFrame(loop);
  }

  function setTool(tool) {
    state.tool = tool;
    document.querySelectorAll('#wb-tool-dock [data-wb-tool]').forEach((b) => {
      b.classList.toggle('active', b.dataset.wbTool === tool);
    });
    canvas.style.cursor =
      tool === 'pan' ? 'grab' : tool === 'select' ? 'default' : tool === 'eraser' ? 'cell' : 'crosshair';
  }

  function openInlineEditor(el) {
    if (!el || el.type === 'pen') return;
    editingId = el.id;
    const b = el.type === 'arrow' || el.type === 'line'
      ? (() => { const p = resolveConnectorEndpoints(el, state.elements); return { x: (p.x1 + p.x2) / 2 - 70, y: (p.y1 + p.y2) / 2 - 18, w: 140, h: 36 }; })()
      : getBounds(el);
    const tl = worldToScreen(b.x, b.y);
    inlineEd.value = el.text || '';
    inlineEd.style.left = `${Math.max(8, tl.x)}px`;
    inlineEd.style.top = `${Math.max(8, tl.y)}px`;
    inlineEd.style.width = `${Math.max(110, b.w * state.zoom)}px`;
    inlineEd.style.height = `${Math.max(38, b.h * state.zoom)}px`;
    inlineEd.classList.remove('hidden');
    inlineEd.focus();
    inlineEd.select();
    render();
  }

  function commitInlineEditor() {
    if (!editingId) return;
    const el = state.elements.find((e) => e.id === editingId);
    if (el) {
      el.text = inlineEd.value.trim();
      pushHistory();
    }
    editingId = null;
    inlineEd.classList.add('hidden');
    render();
  }

  inlineEd.addEventListener('blur', commitInlineEditor);
  inlineEd.addEventListener('keydown', (e) => {
    if (e.key === 'Escape') {
      editingId = null;
      inlineEd.classList.add('hidden');
      render();
    } else if (e.key === 'Enter' && (e.ctrlKey || e.metaKey)) {
      commitInlineEditor();
    }
  });

  function pointerWorld(e) {
    const rect = canvas.getBoundingClientRect();
    return screenToWorld(e.clientX - rect.left, e.clientY - rect.top);
  }

  canvas.addEventListener('pointerdown', (e) => {
    if (editingId) commitInlineEditor();
    tplPop.classList.add('hidden');
    canvas.setPointerCapture(e.pointerId);
    const pt = pointerWorld(e);

    // Middle mouse or Space or Pan tool
    if (e.button === 1 || spaceDown || state.tool === 'pan') {
      drag = { mode: 'pan', sx: e.clientX, sy: e.clientY, cx0: state.camX, cy0: state.camY };
      canvas.style.cursor = 'grabbing';
      return;
    }

    // During Simulate mode, clicking a service node kills/revives it
    if (state.simActive && state.tool === 'select') {
      const hit = [...state.elements].reverse().find((el) => ['rect', 'ellipse', 'diamond'].includes(el.type) && !el.dashed && hitTest(el, pt.x, pt.y, state.elements));
      if (hit) {
        if (state.deadIds.has(hit.id)) state.deadIds.delete(hit.id);
        else state.deadIds.add(hit.id);
        recomputeSim();
        render();
        return;
      }
    }

    if (state.tool === 'eraser') {
      const idx = state.elements.findLastIndex((el) => hitTest(el, pt.x, pt.y, state.elements, 14));
      if (idx >= 0) {
        const remId = state.elements[idx].id;
        state.elements.splice(idx, 1);
        if (state.selectedId === remId) state.selectedId = null;
        syncSelectionUi();
        pushHistory();
        render();
      }
      drag = { mode: 'erase' };
      return;
    }

    if (state.tool === 'select') {
      // Check resize handle on selected shape
      if (state.selectedId) {
        const sel = state.elements.find((x) => x.id === state.selectedId);
        if (sel && sel.type !== 'pen' && sel.type !== 'arrow' && sel.type !== 'line') {
          const b = getBounds(sel);
          if (Math.hypot(pt.x - (b.x + b.w + 5), pt.y - (b.y + b.h + 5)) <= 12 / state.zoom) {
            drag = { mode: 'resize', el: sel, startX: pt.x, startY: pt.y, w0: sel.w, h0: sel.h };
            return;
          }
        }
      }
      const hit = [...state.elements].reverse().find((el) => hitTest(el, pt.x, pt.y, state.elements, 10 / state.zoom));
      state.selectedId = hit ? hit.id : null;
      syncSelectionUi();
      if (hit) {
        drag = {
          mode: 'move',
          el: hit,
          startX: pt.x,
          startY: pt.y,
          x0: hit.x,
          y0: hit.y,
          x10: hit.x1,
          y10: hit.y1,
          x20: hit.x2,
          y20: hit.y2,
          pts0: hit.points ? hit.points.map((p) => [...p]) : null,
          moved: false,
        };
      } else {
        drag = { mode: 'pan', sx: e.clientX, sy: e.clientY, cx0: state.camX, cy0: state.camY };
      }
      render();
      return;
    }

    if (state.tool === 'pen') {
      const el = { id: uid(), type: 'pen', points: [[pt.x, pt.y]], color: state.color, strokeWidth: state.strokeWidth };
      state.elements.push(el);
      drag = { mode: 'pen', el };
      render();
      return;
    }

    if (state.tool === 'text') {
      const el = { id: uid(), type: 'text', x: pt.x, y: pt.y, w: 180, h: 34, text: 'Label', color: state.color };
      state.elements.push(el);
      state.selectedId = el.id;
      syncSelectionUi();
      pushHistory();
      setTool('select');
      openInlineEditor(el);
      return;
    }

    if (state.tool === 'sticky') {
      const el = { id: uid(), type: 'sticky', x: pt.x - 95, y: pt.y - 60, w: 195, h: 120, text: 'Sticky note…', stickyColor: state.stickyColor, color: 'ink', filled: true };
      state.elements.push(el);
      state.selectedId = el.id;
      syncSelectionUi();
      pushHistory();
      setTool('select');
      openInlineEditor(el);
      return;
    }

    if (state.tool === 'arrow' || state.tool === 'line') {
      const fromHit = [...state.elements].reverse().find((el) => ['rect', 'ellipse', 'diamond', 'sticky'].includes(el.type) && hitTest(el, pt.x, pt.y, state.elements));
      const el = {
        id: uid(),
        type: state.tool,
        fromId: fromHit ? fromHit.id : null,
        toId: null,
        x1: pt.x,
        y1: pt.y,
        x2: pt.x + 1,
        y2: pt.y + 1,
        text: '',
        color: state.color,
        strokeWidth: state.strokeWidth,
        dashed: state.dashed,
      };
      state.elements.push(el);
      state.selectedId = el.id;
      drag = { mode: 'connect', el };
      render();
      return;
    }

    // Shapes: rect, ellipse, diamond
    const el = {
      id: uid(),
      type: state.tool,
      x: pt.x,
      y: pt.y,
      w: 10,
      h: 10,
      text: '',
      color: state.color,
      strokeWidth: state.strokeWidth,
      dashed: state.dashed,
      filled: state.filled,
    };
    state.elements.push(el);
    state.selectedId = el.id;
    drag = { mode: 'draw', el, x0: pt.x, y0: pt.y };
    render();
  });

  canvas.addEventListener('pointermove', (e) => {
    if (!drag) return;
    if (drag.mode === 'pan') {
      isFitted = false;
      state.camX = drag.cx0 - (e.clientX - drag.sx) / state.zoom;
      state.camY = drag.cy0 - (e.clientY - drag.sy) / state.zoom;
      render();
      return;
    }
    const pt = pointerWorld(e);
    if (drag.mode === 'erase') {
      const idx = state.elements.findLastIndex((el) => hitTest(el, pt.x, pt.y, state.elements, 14));
      if (idx >= 0) {
        state.elements.splice(idx, 1);
        pushHistory();
        render();
      }
      return;
    }
    if (drag.mode === 'pen') {
      drag.el.points.push([pt.x, pt.y]);
      render();
      return;
    }
    if (drag.mode === 'draw') {
      drag.el.x = Math.min(drag.x0, pt.x);
      drag.el.y = Math.min(drag.y0, pt.y);
      drag.el.w = Math.max(12, Math.abs(pt.x - drag.x0));
      drag.el.h = Math.max(12, Math.abs(pt.y - drag.y0));
      render();
      return;
    }
    if (drag.mode === 'connect') {
      drag.el.x2 = pt.x;
      drag.el.y2 = pt.y;
      const toHit = [...state.elements].reverse().find((el) => el.id !== drag.el.fromId && ['rect', 'ellipse', 'diamond', 'sticky'].includes(el.type) && hitTest(el, pt.x, pt.y, state.elements));
      drag.el.toId = toHit ? toHit.id : null;
      render();
      return;
    }
    if (drag.mode === 'resize') {
      drag.el.w = Math.max(44, drag.w0 + (pt.x - drag.startX));
      drag.el.h = Math.max(32, drag.h0 + (pt.y - drag.startY));
      render();
      return;
    }
    if (drag.mode === 'move') {
      const dx = pt.x - drag.startX;
      const dy = pt.y - drag.startY;
      drag.moved = true;
      const el = drag.el;
      if (el.type === 'pen') {
        el.points = drag.pts0.map(([px, py]) => [px + dx, py + dy]);
      } else if (el.type === 'arrow' || el.type === 'line') {
        el.fromId = null;
        el.toId = null;
        el.x1 = drag.x10 + dx;
        el.y1 = drag.y10 + dy;
        el.x2 = drag.x20 + dx;
        el.y2 = drag.y20 + dy;
      } else {
        let nx = drag.x0 + dx;
        let ny = drag.y0 + dy;
        // Alignment snap guides against other shapes
        const snaps = [];
        const cx = nx + (el.w || 0) / 2;
        const cy = ny + (el.h || 0) / 2;
        for (const other of state.elements) {
          if (other.id === el.id || other.type === 'pen' || other.type === 'arrow' || other.type === 'line') continue;
          const ob = getBounds(other);
          const ocx = ob.x + ob.w / 2;
          const ocy = ob.y + ob.h / 2;
          if (Math.abs(cx - ocx) < 7) {
            nx = ocx - (el.w || 0) / 2;
            snaps.push({ axis: 'x', val: ocx, a: Math.min(ny, ob.y) - 24, b: Math.max(ny + el.h, ob.y + ob.h) + 24 });
          }
          if (Math.abs(cy - ocy) < 7) {
            ny = ocy - (el.h || 0) / 2;
            snaps.push({ axis: 'y', val: ocy, a: Math.min(nx, ob.x) - 24, b: Math.max(nx + el.w, ob.x + ob.w) + 24 });
          }
        }
        el.x = nx;
        el.y = ny;
        state.snapLines = snaps.slice(0, 2);
      }
      render();
    }
  });

  canvas.addEventListener('pointerup', () => {
    if (!drag) return;
    const d = drag;
    drag = null;
    state.snapLines = [];
    canvas.style.cursor = state.tool === 'pan' ? 'grab' : state.tool === 'select' ? 'default' : 'crosshair';

    if (d.mode === 'draw') {
      if (d.el.w < 24 && d.el.h < 24) {
        d.el.w = 150;
        d.el.h = 74;
      }
      pushHistory();
      syncSelectionUi();
      setTool('select');
    } else if (d.mode === 'connect' || d.mode === 'pen' || d.mode === 'resize' || (d.mode === 'move' && d.moved)) {
      pushHistory();
      syncSelectionUi();
      if (d.mode === 'connect') setTool('select');
    }
    render();
  });

  canvas.addEventListener('dblclick', (e) => {
    const pt = pointerWorld(e);
    const hit = [...state.elements].reverse().find((el) => el.type !== 'pen' && hitTest(el, pt.x, pt.y, state.elements));
    if (hit) {
      state.selectedId = hit.id;
      syncSelectionUi();
      openInlineEditor(hit);
    }
  });

  canvas.addEventListener(
    'wheel',
    (e) => {
      e.preventDefault();
      const rect = canvas.getBoundingClientRect();
      const sx = e.clientX - rect.left;
      const sy = e.clientY - rect.top;
      if (e.ctrlKey || e.metaKey || Math.abs(e.deltaY) >= 50) {
        const before = screenToWorld(sx, sy);
        const factor = e.deltaY < 0 ? 1.1 : 0.91;
        state.zoom = Math.max(0.2, Math.min(3.5, state.zoom * factor));
        state.camX = before.x - sx / state.zoom;
        state.camY = before.y - sy / state.zoom;
        isFitted = false;
        zoomResetBtn.textContent = `${Math.round(state.zoom * 100)}%`;
      } else {
        isFitted = false;
        state.camX += e.deltaX / state.zoom;
        state.camY += e.deltaY / state.zoom;
      }
      render();
    },
    { passive: false }
  );

  // Build swatches
  const swHost = document.getElementById('wb-swatches');
  WB_COLORS.forEach((c) => {
    const b = document.createElement('button');
    b.type = 'button';
    b.className = `wb-swatch${c.id === state.color ? ' active' : ''}`;
    b.style.background = c.light;
    b.title = c.label;
    b.dataset.wbColor = c.id;
    b.addEventListener('click', () => {
      state.color = c.id;
      swHost.querySelectorAll('.wb-swatch').forEach((x) => x.classList.toggle('active', x === b));
      const sel = state.elements.find((e) => e.id === state.selectedId);
      if (sel) {
        sel.color = c.id;
        pushHistory();
        render();
      }
    });
    swHost.appendChild(b);
  });

  // Tool dock buttons
  document.querySelectorAll('#wb-tool-dock [data-wb-tool]').forEach((btn) => {
    btn.addEventListener('click', () => setTool(btn.dataset.wbTool));
  });

  // Style buttons
  document.querySelectorAll('#wb-style-bar [data-wb-sw]').forEach((btn) => {
    btn.addEventListener('click', () => {
      state.strokeWidth = Number(btn.dataset.wbSw) || 2;
      document.querySelectorAll('#wb-style-bar [data-wb-sw]').forEach((b) => b.classList.toggle('active', b === btn));
      const sel = state.elements.find((e) => e.id === state.selectedId);
      if (sel) { sel.strokeWidth = state.strokeWidth; pushHistory(); render(); }
    });
  });
  document.getElementById('wb-dash-btn').addEventListener('click', (e) => {
    state.dashed = !state.dashed;
    e.currentTarget.classList.toggle('active', state.dashed);
    const sel = state.elements.find((x) => x.id === state.selectedId);
    if (sel) { sel.dashed = state.dashed; pushHistory(); render(); }
  });
  document.getElementById('wb-fill-btn').addEventListener('click', (e) => {
    state.filled = !state.filled;
    e.currentTarget.classList.toggle('active', state.filled);
    const sel = state.elements.find((x) => x.id === state.selectedId);
    if (sel) { sel.filled = state.filled; pushHistory(); render(); }
  });

  function deleteSelected() {
    if (!state.selectedId) return;
    state.elements = state.elements.filter((e) => e.id !== state.selectedId && e.fromId !== state.selectedId && e.toId !== state.selectedId);
    state.selectedId = null;
    syncSelectionUi();
    pushHistory();
    render();
  }

  function duplicateSelected() {
    const sel = state.elements.find((e) => e.id === state.selectedId);
    if (!sel) return;
    const clone = JSON.parse(JSON.stringify(sel));
    clone.id = uid();
    if (clone.type === 'pen') clone.points = clone.points.map(([x, y]) => [x + 28, y + 28]);
    else if (clone.type === 'arrow' || clone.type === 'line') {
      clone.fromId = null; clone.toId = null;
      clone.x1 += 28; clone.y1 += 28; clone.x2 += 28; clone.y2 += 28;
    } else {
      clone.x += 28; clone.y += 28;
    }
    state.elements.push(clone);
    state.selectedId = clone.id;
    pushHistory();
    render();
  }

  delBtn.addEventListener('click', deleteSelected);
  dupBtn.addEventListener('click', duplicateSelected);

  // Undo / Redo
  function undo() {
    if (!state.history.length) return;
    state.future.push(JSON.stringify(state.elements));
    state.elements = JSON.parse(state.history.pop());
    state.selectedId = null;
    syncUndoUi();
    syncSelectionUi();
    persist();
    if (state.simActive) recomputeSim();
    render();
  }
  function redo() {
    if (!state.future.length) return;
    state.history.push(JSON.stringify(state.elements));
    state.elements = JSON.parse(state.future.pop());
    state.selectedId = null;
    syncUndoUi();
    syncSelectionUi();
    persist();
    if (state.simActive) recomputeSim();
    render();
  }
  undoBtn.addEventListener('click', undo);
  redoBtn.addEventListener('click', redo);

  // Templates & Prompts popover
  const tplList = document.getElementById('wb-tpl-list');
  const promptList = document.getElementById('wb-prompt-list');
  BOARD_TEMPLATES.forEach((tpl) => {
    const btn = document.createElement('button');
    btn.type = 'button';
    btn.className = 'wb-pop-item';
    btn.innerHTML = `<strong>${tpl.name}</strong><span>${tpl.desc}</span>`;
    btn.addEventListener('click', () => {
      state.history.push(JSON.stringify(state.elements));
      state.elements = tpl.build();
      state.deadIds.clear();
      state.selectedId = null;
      syncUndoUi();
      syncSelectionUi();
      persist();
      if (state.simActive) recomputeSim();
      tplPop.classList.add('hidden');
      zoomToFit();
      showToast(`Loaded "${tpl.name}" template`);
      trackEvent('whiteboard_template', { id: tpl.id });
    });
    tplList.appendChild(btn);
  });

  SYSTEM_PROMPTS.forEach((pr) => {
    const btn = document.createElement('button');
    btn.type = 'button';
    btn.className = 'wb-pop-item';
    btn.innerHTML = `<strong>${pr.title}</strong><span>${pr.body.replace(/\n/g, ' · ')}</span>`;
    btn.addEventListener('click', () => {
      const rect = stage.getBoundingClientRect();
      const center = screenToWorld(rect.width / 2, rect.height / 2);
      const note = {
        id: uid(),
        type: 'sticky',
        x: center.x - 120 + (Math.random() * 40 - 20),
        y: center.y - 65 + (Math.random() * 40 - 20),
        w: 245,
        h: 132,
        text: `${pr.title}\n${pr.body}`,
        stickyColor: pr.sticky,
        color: 'ink',
        filled: true,
      };
      state.elements.push(note);
      state.selectedId = note.id;
      pushHistory();
      syncSelectionUi();
      tplPop.classList.add('hidden');
      render();
      showToast('Added System Design sticky note');
    });
    promptList.appendChild(btn);
  });

  document.getElementById('wb-tpl-btn').addEventListener('click', () => {
    tplPop.classList.toggle('hidden');
  });
  document.querySelectorAll('.wb-pop-tab').forEach((tab) => {
    tab.addEventListener('click', () => {
      const target = tab.dataset.wbPoptab;
      document.querySelectorAll('.wb-pop-tab').forEach((b) => b.classList.toggle('active', b === tab));
      tplList.classList.toggle('hidden', target !== 'templates');
      promptList.classList.toggle('hidden', target !== 'prompts');
    });
  });

  // Traffic Simulation controls
  const simBtn = document.getElementById('wb-sim-btn');
  function toggleSim(forceVal) {
    state.simActive = typeof forceVal === 'boolean' ? forceVal : !state.simActive;
    simBtn.classList.toggle('active', state.simActive);
    simHud.classList.toggle('hidden', !state.simActive);
    if (state.simActive) {
      recomputeSim();
      startSimLoop();
      trackEvent('whiteboard_simulate');
    } else {
      state.deadIds.clear();
      render();
    }
  }
  simBtn.addEventListener('click', () => toggleSim());
  simRpsInput.addEventListener('input', () => {
    state.simRps = Number(simRpsInput.value) || 1000;
    simRpsVal.textContent = `${state.simRps.toLocaleString()} RPS`;
    recomputeSim();
  });
  document.getElementById('wb-sim-10x').addEventListener('click', () => {
    state.simRps = Math.min(50000, state.simRps * 10);
    simRpsInput.value = String(state.simRps);
    simRpsVal.textContent = `${state.simRps.toLocaleString()} RPS`;
    recomputeSim();
  });
  document.getElementById('wb-sim-div10').addEventListener('click', () => {
    state.simRps = Math.max(100, Math.round(state.simRps / 10));
    simRpsInput.value = String(state.simRps);
    simRpsVal.textContent = `${state.simRps.toLocaleString()} RPS`;
    recomputeSim();
  });
  document.getElementById('wb-sim-heal').addEventListener('click', () => {
    state.deadIds.clear();
    recomputeSim();
    render();
  });

  // Grid, Zoom, Fullscreen, Clear
  document.getElementById('wb-grid-btn').addEventListener('click', (e) => {
    state.showGrid = !state.showGrid;
    e.currentTarget.classList.toggle('active', state.showGrid);
    render();
  });
  document.getElementById('wb-zoom-in').addEventListener('click', () => zoomAroundCenter(state.zoom * 1.2));
  document.getElementById('wb-zoom-out').addEventListener('click', () => zoomAroundCenter(state.zoom / 1.2));
  zoomResetBtn.addEventListener('click', () => zoomAroundCenter(1));
  document.getElementById('wb-zoom-fit').addEventListener('click', zoomToFit);

  document.getElementById('wb-fs-btn').addEventListener('click', () => {
    stage.classList.toggle('wb-fullscreen');
    requestAnimationFrame(() => resizeCanvas());
  });

  document.getElementById('wb-clear-btn').addEventListener('click', () => {
    if (!state.elements.length) return;
    pushHistory();
    state.elements = [];
    state.selectedId = null;
    state.deadIds.clear();
    syncSelectionUi();
    persist();
    if (state.simActive) recomputeSim();
    render();
    showToast('Cleared whiteboard (Ctrl+Z to undo)');
  });

  // Exports: 2x PNG, Vector SVG, JSON Save/Open, -> LaTeX IDE
  async function boardToPngBlob(dark = false) {
    const svg = exportBoardToSvg(state.elements, dark);
    const svgBlob = new Blob([svg], { type: 'image/svg+xml;charset=utf-8' });
    const url = URL.createObjectURL(svgBlob);
    try {
      const img = await new Promise((resolve, reject) => {
        const im = new Image();
        im.onload = () => resolve(im);
        im.onerror = reject;
        im.src = url;
      });
      const c = document.createElement('canvas');
      c.width = Math.max(200, Math.round(img.naturalWidth * 2));
      c.height = Math.max(150, Math.round(img.naturalHeight * 2));
      const g = c.getContext('2d');
      g.fillStyle = dark ? '#0b0b0e' : '#ffffff';
      g.fillRect(0, 0, c.width, c.height);
      g.scale(2, 2);
      g.drawImage(img, 0, 0);
      return await new Promise((resolve) => c.toBlob(resolve, 'image/png'));
    } finally {
      URL.revokeObjectURL(url);
    }
  }

  document.getElementById('wb-export-png').addEventListener('click', async () => {
    const blob = await boardToPngBlob(isDarkTheme());
    if (blob) {
      downloadBlob(blob, 'sac-norad-whiteboard-2x.png');
      trackEvent('whiteboard_export_png');
    }
  });

  document.getElementById('wb-export-svg').addEventListener('click', () => {
    const svg = exportBoardToSvg(state.elements, isDarkTheme());
    downloadBlob(new Blob([svg], { type: 'image/svg+xml;charset=utf-8' }), 'sac-norad-whiteboard.svg');
    trackEvent('whiteboard_export_svg');
  });

  document.getElementById('wb-to-latex').addEventListener('click', async () => {
    if (!onSendToLatex) return;
    const png = await boardToPngBlob(false);
    if (!png) return;
    const dataUrl = await new Promise((resolve) => {
      const r = new FileReader();
      r.onload = () => resolve(String(r.result || ''));
      r.readAsDataURL(png);
    });
    onSendToLatex('whiteboard.png', dataUrl);
    trackEvent('whiteboard_chain_latex');
  });

  document.getElementById('wb-save-json').addEventListener('click', () => {
    const payload = JSON.stringify({ app: 'Sac-Norad Whiteboard', version: 1, elements: state.elements }, null, 2);
    downloadBlob(new Blob([payload], { type: 'application/json' }), 'sac-norad-board.json');
  });

  const openIn = document.getElementById('wb-open-input');
  document.getElementById('wb-open-json').addEventListener('click', () => openIn.click());
  openIn.addEventListener('change', async () => {
    const f = openIn.files?.[0];
    openIn.value = '';
    if (!f) return;
    try {
      const parsed = JSON.parse(await f.text());
      const els = Array.isArray(parsed) ? parsed : parsed.elements;
      if (!Array.isArray(els)) throw new Error('Invalid board JSON');
      pushHistory();
      state.elements = els;
      state.selectedId = null;
      state.deadIds.clear();
      persist();
      zoomToFit();
      showToast(`Opened ${f.name} (${els.length} items)`);
    } catch {
      showToast('Could not read whiteboard .json file');
    }
  });

  // Keyboard shortcuts scoped when Whiteboard studio is active
  window.addEventListener('keydown', (e) => {
    const viewEl = document.getElementById('view-whiteboard');
    if (viewEl ? !viewEl.classList.contains('active') : host.classList.contains('hidden')) return;
    if (e.target && /^(INPUT|TEXTAREA|SELECT)$/.test(e.target.tagName)) return;
    const k = e.key.toLowerCase();
    if (e.key === ' ') { spaceDown = true; canvas.style.cursor = 'grab'; return; }
    if ((e.ctrlKey || e.metaKey) && k === 'z') { e.preventDefault(); if (e.shiftKey) redo(); else undo(); return; }
    if ((e.ctrlKey || e.metaKey) && k === 'd') { e.preventDefault(); duplicateSelected(); return; }
    if (e.key === 'Delete' || e.key === 'Backspace') { if (state.selectedId) { e.preventDefault(); deleteSelected(); } return; }
    if (e.key === 'Escape' && stage.classList.contains('wb-fullscreen')) { stage.classList.remove('wb-fullscreen'); setTimeout(resizeCanvas, 40); return; }
    const map = { v: 'select', h: 'pan', p: 'pen', e: 'eraser', r: 'rect', o: 'ellipse', d: 'diamond', l: 'line', a: 'arrow', t: 'text', n: 'sticky' };
    if (!e.ctrlKey && !e.metaKey && !e.altKey && map[k]) setTool(map[k]);
  });
  window.addEventListener('keyup', (e) => {
    if (e.key === ' ') { spaceDown = false; setTool(state.tool); }
  });

  // Observe theme changes & stage container size changes (Full Width <-> Standard, Sidebar toggle, Fullscreen)
  new MutationObserver(() => render()).observe(document.documentElement, { attributes: true, attributeFilter: ['data-theme'] });
  if (typeof ResizeObserver === 'function') {
    new ResizeObserver(() => resizeCanvas()).observe(stage);
  }
  window.addEventListener('resize', resizeCanvas, { passive: true });

  loadInitial();

  const onShow = () => {
    setTimeout(() => {
      resizeCanvas();
      if (state.camX === 0 && state.camY === 0 && state.zoom === 1) zoomToFit();
    }, 35);
  };

  window.addEventListener('sac-norad:route', (e) => {
    if (e.detail?.route === 'whiteboard') onShow();
  });

  return {
    onShow,
    toggleSim,
    getState: () => ({ count: state.elements.length, simActive: state.simActive, simResult: state.simResult }),
  };
}
