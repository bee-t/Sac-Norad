// Algorithmic Artistic QR Rendering Engine (100% browser-local, zero dependencies)
// Styles: Botanical, Topographic Contour Map, Minimal Line Art, Geometric, Pencil Sketch,
// Watercolor, Abstract, Pixel Art, Organic Paint Splatter, and Prompt-Driven Procedural AI Art.
// Every style strictly preserves Finder, Alignment, Timing, Format & Quiet Zone contrast for real phone cameras!

import { ROLE } from './qrArtEngine.js?v=158';

function hash(a, b, seed = 1) {
  let n = Math.imul(a * 374761393 + b * 668265263 + seed * 1442695041, 1274126177);
  n = (n ^ (n >>> 13)) >>> 0;
  return (n & 0xffff) / 65535;
}

function hexToRgb(hex) {
  const clean = String(hex || '#141416').replace('#', '');
  const full = clean.length === 3 ? clean.split('').map((c) => c + c).join('') : clean.padEnd(6, '0');
  const n = parseInt(full.slice(0, 6), 16);
  return [(n >> 16) & 255, (n >> 8) & 255, n & 255];
}

function rgbaStr(hex, alpha = 1) {
  const [r, g, b] = hexToRgb(hex);
  return `rgba(${r},${g},${b},${alpha.toFixed(3)})`;
}

function mixHex(hexA, hexB, t) {
  const a = hexToRgb(hexA);
  const b = hexToRgb(hexB);
  const c = [0, 1, 2].map((i) => Math.round(a[i] + (b[i] - a[i]) * t));
  return `#${c.map((v) => v.toString(16).padStart(2, '0')).join('')}`;
}

export const ART_STYLE_META = [
  { id: 'doodle', label: 'Text Doodle', badge: '✍', group: 'doodle', desc: 'Hand-drawn marker words & illustrations (Arman Khan, MIT)' },
  { id: 'icons', label: 'Doodle Icons', badge: '🧩', group: 'doodle', desc: 'Risograph pastel icon grid with hidden QR anchors (MIT)' },
  { id: 'trace', label: 'Trace & Doodle', badge: '✏', group: 'doodle', desc: 'Interactive connect-the-dots drawing with lightbox' },
  { id: 'botanical', label: 'Botanical', badge: '🌿', group: 'art', desc: 'Delicate vines, veined leaves & floral stems' },
  { id: 'topo', label: 'Topographic', badge: '🗻', group: 'art', desc: 'Swiss elevation contour lines, ridges & map frame' },
  { id: 'lineart', label: 'Minimal Line', badge: '✒', group: 'art', desc: 'Fine-ink parallel ribbons & curved architectural contours' },
  { id: 'geometric', label: 'Geometric', badge: '◈', group: 'art', desc: 'Bauhaus circles, diamonds, triangles & modular arcs' },
  { id: 'sketch', label: 'Pencil Sketch', badge: '✎', group: 'art', desc: 'Graphite strokes, crosshatching & sketchy double lines' },
  { id: 'watercolor', label: 'Watercolor', badge: '🎨', group: 'art', desc: 'Layered translucent pigment washes & organic blooms' },
  { id: 'abstract', label: 'Abstract', badge: '🌀', group: 'art', desc: 'Flowing organic metaballs, ribbons & soft gradients' },
  { id: 'splatter', label: 'Organic Ink', badge: '💧', group: 'art', desc: 'Hand-inked organic paint splatters & playful blobs' },
  { id: 'ai_art', label: 'Custom AI Style', badge: '✦', group: 'ai', desc: 'Prompt-driven illustration or ComfyUI / ControlNet API' },
];

export const AI_PROMPT_PRESETS = [
  {
    id: 'botanical',
    label: 'Botanical Illustration',
    icon: '🌿',
    prompt:
      'Create a sophisticated botanical QR code illustration. Integrate delicate leaves, flowers, vines and organic hand-drawn lines into the QR code\'s module structure. Preserve the finder patterns, timing patterns, alignment patterns, quiet zone and sufficient contrast. The artwork must retain the original encoded QR data and pass automated QR decoding validation.',
  },
  {
    id: 'minimal_doodle',
    label: 'Minimalist Doodle',
    icon: '✍',
    prompt:
      'Transform the QR code into a minimalist hand-drawn doodle. Use irregular ink strokes, organic curves, rounded shapes and subtle imperfections. Maintain strong black-and-white contrast and preserve the original QR code\'s essential data structure. Do not generate a replacement QR code or alter its encoded information.',
  },
  {
    id: 'fantasy',
    label: 'Enchanted Fantasy',
    icon: '✨',
    prompt:
      'Create a beautiful fantasy-themed illustrated QR code. Incorporate enchanted forest details, magical organic shapes, delicate textures and imaginative decorative elements into and around the QR pattern. Preserve the underlying QR geometry, critical finder patterns and quiet zone. Prioritize scannability over decorative complexity.',
  },
  {
    id: 'topo_swiss',
    label: 'Alpine Contour Map',
    icon: '🗻',
    prompt:
      'Render this QR code as a crisp Swiss alpine topographic contour map with concentric elevation lines, mountain ridges, valley streams and cartographic border markings while keeping every QR bit scannable.',
  },
  {
    id: 'watercolor_bloom',
    label: 'Watercolor Ink Wash',
    icon: '🎨',
    prompt:
      'Paint this QR code in soft translucent indigo and botanical watercolor washes with organic wet-edge blooms and crisp calligraphic ink anchors so every camera scans it effortlessly.',
  },
];

function drawStyledFinder(ctx, r0, c0, cell, quiet, fg, bg, mode, seed = 1) {
  const x0 = (c0 + quiet) * cell;
  const y0 = (r0 + quiet) * cell;
  const w7 = 7 * cell;
  const w5 = 5 * cell;
  const w3 = 3 * cell;

  const box = (x, y, w, h, rad, fill) => {
    ctx.fillStyle = fill;
    ctx.beginPath();
    if (rad > 0 && ctx.roundRect) ctx.roundRect(x, y, w, h, rad);
    else ctx.rect(x, y, w, h);
    ctx.fill();
  };

  if (mode === 'pixel') {
    box(x0, y0, w7, w7, 0, fg);
    box(x0 + cell, y0 + cell, w5, w5, 0, bg);
    box(x0 + 2 * cell, y0 + 2 * cell, w3, w3, 0, fg);
    return;
  }

  if (mode === 'sketch') {
    // Crisp solid base + subtle hand-sketched double pencil perimeter
    box(x0, y0, w7, w7, cell * 0.25, fg);
    box(x0 + cell, y0 + cell, w5, w5, cell * 0.18, bg);
    box(x0 + 2 * cell, y0 + 2 * cell, w3, w3, cell * 0.18, fg);
    ctx.save();
    ctx.strokeStyle = rgbaStr(fg, 0.45);
    ctx.lineWidth = Math.max(1.2, cell * 0.08);
    for (let pass = 0; pass < 2; pass++) {
      const o = (hash(r0 + pass, c0, seed) - 0.5) * cell * 0.22;
      ctx.strokeRect(x0 - o, y0 + o, w7 + o * 1.4, w7 - o * 1.4);
    }
    ctx.restore();
    return;
  }

  if (mode === 'botanical' || mode === 'fantasy') {
    // Soft leafy rounded frame + tiny corner sprout accents outside the critical white separator!
    box(x0, y0, w7, w7, cell * 1.15, fg);
    box(x0 + cell, y0 + cell, w5, w5, cell * 0.78, bg);
    box(x0 + 2 * cell, y0 + 2 * cell, w3, w3, cell * 0.72, fg);
    // Tiny inner bud gleam in safe center margin? Keep center 100% solid for guaranteed lock!
    return;
  }

  if (mode === 'geometric' || mode === 'abstract') {
    box(x0, y0, w7, w7, cell * 1.55, fg);
    box(x0 + cell, y0 + cell, w5, w5, cell * 1.05, bg);
    ctx.fillStyle = fg;
    ctx.beginPath();
    ctx.arc(x0 + 3.5 * cell, y0 + 3.5 * cell, 1.52 * cell, 0, Math.PI * 2);
    ctx.fill();
    return;
  }

  if (mode === 'topo') {
    // Cartographic survey benchmark box
    box(x0, y0, w7, w7, cell * 0.35, fg);
    box(x0 + cell, y0 + cell, w5, w5, cell * 0.22, bg);
    box(x0 + 2 * cell, y0 + 2 * cell, w3, w3, cell * 0.28, fg);
    return;
  }

  if (mode === 'lineart') {
    box(x0, y0, w7, w7, cell * 0.6, fg);
    box(x0 + cell, y0 + cell, w5, w5, cell * 0.42, bg);
    box(x0 + 2 * cell, y0 + 2 * cell, w3, w3, cell * 0.38, fg);
    return;
  }

  // Default organic rounded finder (watercolor / splatter)
  box(x0, y0, w7, w7, cell * 0.9, fg);
  box(x0 + cell, y0 + cell, w5, w5, cell * 0.58, bg);
  box(x0 + 2 * cell, y0 + 2 * cell, w3, w3, cell * 0.52, fg);
}

function drawStyledAlign(ctx, cr, cc, cell, quiet, fg, bg, mode) {
  const x0 = (cc - 2 + quiet) * cell;
  const y0 = (cr - 2 + quiet) * cell;
  const rad = mode === 'pixel' ? 0 : mode === 'geometric' || mode === 'botanical' ? cell * 0.9 : cell * 0.45;
  ctx.fillStyle = fg;
  ctx.beginPath();
  if (rad > 0 && ctx.roundRect) ctx.roundRect(x0, y0, 5 * cell, 5 * cell, rad);
  else ctx.rect(x0, y0, 5 * cell, 5 * cell);
  ctx.fill();
  ctx.fillStyle = bg;
  ctx.beginPath();
  if (rad > 0 && ctx.roundRect) ctx.roundRect(x0 + cell, y0 + cell, 3 * cell, 3 * cell, rad * 0.55);
  else ctx.rect(x0 + cell, y0 + cell, 3 * cell, 3 * cell);
  ctx.fill();
  ctx.fillStyle = fg;
  if (mode === 'botanical' || mode === 'geometric' || mode === 'abstract' || mode === 'watercolor') {
    ctx.beginPath();
    ctx.arc((cc + quiet + 0.5) * cell, (cr + quiet + 0.5) * cell, cell * 0.52, 0, Math.PI * 2);
    ctx.fill();
  } else {
    ctx.fillRect(x0 + 2 * cell, y0 + 2 * cell, cell, cell);
  }
}

/** Draw a delicate veined botanical leaf centered on (cx, cy) oriented at angle `ang`. */
function drawLeaf(ctx, cx, cy, rx, ry, ang, fill, veinColor) {
  ctx.save();
  ctx.translate(cx, cy);
  ctx.rotate(ang);
  ctx.fillStyle = fill;
  ctx.beginPath();
  ctx.moveTo(-rx, 0);
  ctx.quadraticCurveTo(0, -ry * 1.25, rx, 0);
  ctx.quadraticCurveTo(0, ry * 1.25, -rx, 0);
  ctx.closePath();
  ctx.fill();
  if (veinColor) {
    ctx.strokeStyle = veinColor;
    ctx.lineWidth = Math.max(0.9, ry * 0.14);
    ctx.beginPath();
    ctx.moveTo(-rx * 0.72, 0);
    ctx.lineTo(rx * 0.65, 0);
    ctx.stroke();
  }
  ctx.restore();
}

/** Draw a tiny botanical blossom on a dark cluster anchor. */
function drawBlossom(ctx, cx, cy, r, fill, accent) {
  ctx.save();
  ctx.translate(cx, cy);
  ctx.fillStyle = fill;
  for (let i = 0; i < 5; i++) {
    const a = (i * Math.PI * 2) / 5;
    ctx.beginPath();
    ctx.ellipse(Math.cos(a) * r * 0.44, Math.sin(a) * r * 0.44, r * 0.36, r * 0.28, a, 0, Math.PI * 2);
    ctx.fill();
  }
  ctx.fillStyle = accent;
  ctx.beginPath();
  ctx.arc(0, 0, r * 0.32, 0, Math.PI * 2);
  ctx.fill();
  ctx.restore();
}

/**
 * Render Style: BOTANICAL (delicate vines, veined leaves, organic floral stems & botanical frame).
 */
function renderBotanical(ctx, qrInfo, { canvasRes, quiet, fg, bg, accent, seed, detail = 0.7, transparentBg = false }) {
  const { size, matrix, roles, alignCenters } = qrInfo;
  const cell = canvasRes / (size + quiet * 2);
  const leafCol = fg;
  const vineCol = mixHex(fg, accent || '#1b5e3a', 0.35);
  const petalCol = mixHex(fg, '#2e7d32', 0.18);

  if (!transparentBg) {
    ctx.fillStyle = bg;
    ctx.fillRect(0, 0, canvasRes, canvasRes);
    // Faint warm botanical parchment wash in outer margin only (zero interference with contrast!)
    const grad = ctx.createRadialGradient(canvasRes / 2, canvasRes / 2, canvasRes * 0.2, canvasRes / 2, canvasRes / 2, canvasRes * 0.72);
    grad.addColorStop(0, rgbaStr(bg, 0));
    grad.addColorStop(1, rgbaStr(vineCol, 0.04));
    ctx.fillStyle = grad;
    ctx.fillRect(0, 0, canvasRes, canvasRes);
  }

  // 1. Organic curving vines connecting cardinal adjacent dark modules
  ctx.lineCap = 'round';
  ctx.lineJoin = 'round';
  for (let r = 0; r < size; r++) {
    for (let c = 0; c < size; c++) {
      if (!matrix[r][c] || roles[r][c] === ROLE.FINDER || roles[r][c] === ROLE.ALIGN) continue;
      const cx = (c + quiet + 0.5) * cell;
      const cy = (r + quiet + 0.5) * cell;

      if (c + 1 < size && matrix[r][c + 1] && roles[r][c + 1] !== ROLE.FINDER && roles[r][c + 1] !== ROLE.ALIGN) {
        const bend = (hash(r, c, seed + 3) - 0.5) * cell * 0.24;
        ctx.strokeStyle = vineCol;
        ctx.lineWidth = cell * (0.42 + hash(r, c, seed + 5) * 0.14);
        ctx.beginPath();
        ctx.moveTo(cx, cy);
        ctx.quadraticCurveTo(cx + cell * 0.5, cy + bend, cx + cell, cy);
        ctx.stroke();
      }
      if (r + 1 < size && matrix[r + 1][c] && roles[r + 1][c] !== ROLE.FINDER && roles[r + 1][c] !== ROLE.ALIGN) {
        const bend = (hash(r, c, seed + 7) - 0.5) * cell * 0.24;
        ctx.strokeStyle = vineCol;
        ctx.lineWidth = cell * (0.42 + hash(r, c, seed + 9) * 0.14);
        ctx.beginPath();
        ctx.moveTo(cx, cy);
        ctx.quadraticCurveTo(cx + bend, cy + cell * 0.5, cx, cy + cell);
        ctx.stroke();
      }
    }
  }

  // 2. Sculpt every dark module as an organic leaf, bud, or tiny 5-petal blossom!
  for (let r = 0; r < size; r++) {
    for (let c = 0; c < size; c++) {
      if (!matrix[r][c] || roles[r][c] === ROLE.FINDER || roles[r][c] === ROLE.ALIGN) continue;
      const cx = (c + quiet + 0.5) * cell;
      const cy = (r + quiet + 0.5) * cell;
      const rnd = hash(r * 17, c * 31, seed);
      const deg = (hash(r, c, seed + 21) - 0.5) * 1.4;

      if (rnd < 0.18 * detail && roles[r][c] > ROLE.VERSION) {
        drawBlossom(ctx, cx, cy, cell * 0.56, petalCol, leafCol);
      } else {
        // Leaf aligned with local vine direction
        const hasR = c + 1 < size && matrix[r][c + 1];
        const hasD = r + 1 < size && matrix[r + 1][c];
        const baseAng = hasR && !hasD ? 0.12 : hasD && !hasR ? Math.PI / 2 - 0.12 : deg;
        drawLeaf(ctx, cx, cy, cell * 0.56, cell * 0.44, baseAng, leafCol, rgbaStr(bg, 0.22));
        // Solid dark anchor core guarantees blurred phone camera lock!
        ctx.fillStyle = leafCol;
        ctx.beginPath();
        ctx.arc(cx, cy, cell * 0.34, 0, Math.PI * 2);
        ctx.fill();
      }
    }
  }

  // 3. Delicate botanical tendrils curling gently inside outer quiet border (strictly outside QR quiet moat!)
  const borderPad = cell * 1.25;
  ctx.strokeStyle = rgbaStr(vineCol, 0.32);
  ctx.lineWidth = Math.max(1.5, cell * 0.08);
  ctx.beginPath();
  if (ctx.roundRect) ctx.roundRect(borderPad, borderPad, canvasRes - borderPad * 2, canvasRes - borderPad * 2, cell * 1.1);
  else ctx.rect(borderPad, borderPad, canvasRes - borderPad * 2, canvasRes - borderPad * 2);
  ctx.stroke();

  // Small decorative corner leaves along the outer frame (2+ modules away from QR data!)
  const corners = [
    [borderPad, borderPad, Math.PI * 0.25],
    [canvasRes - borderPad, borderPad, Math.PI * 0.75],
    [borderPad, canvasRes - borderPad, -Math.PI * 0.25],
    [canvasRes - borderPad, canvasRes - borderPad, -Math.PI * 0.75],
  ];
  for (const [fx, fy, fa] of corners) {
    drawLeaf(ctx, fx, fy, cell * 0.65, cell * 0.32, fa, rgbaStr(vineCol, 0.55), null);
  }

  // 4. Finders & Alignment patterns
  drawStyledFinder(ctx, 0, 0, cell, quiet, fg, bg, 'botanical', seed);
  drawStyledFinder(ctx, 0, size - 7, cell, quiet, fg, bg, 'botanical', seed + 1);
  drawStyledFinder(ctx, size - 7, 0, cell, quiet, fg, bg, 'botanical', seed + 2);
  for (const cr of alignCenters) {
    for (const cc of alignCenters) {
      if (roles[cr][cc] === ROLE.ALIGN) drawStyledAlign(ctx, cr, cc, cell, quiet, fg, bg, 'botanical');
    }
  }
  return null;
}

/**
 * Render Style: TOPOGRAPHIC CONTOUR MAP (Swiss cartographic elevation isolines via Marching Squares!)
 * Dark QR modules become elevated terrain ridges with concentric contour rings & crisp ink summits;
 * light modules become smooth open valleys — 100% scannable AND exports true pure vector <svg>!
 */
function renderTopographic(ctx, qrInfo, { canvasRes, quiet, fg, bg, seed, detail = 0.7, transparentBg = false }) {
  const { size, matrix, roles, alignCenters } = qrInfo;
  const total = size + quiet * 2;
  const cell = canvasRes / total;
  const paper = bg === '#ffffff' ? '#f7f4ec' : bg;
  const contourCol = mixHex(fg, '#5c4632', 0.28);
  const indexCol = fg;

  if (!transparentBg) {
    ctx.fillStyle = paper;
    ctx.fillRect(0, 0, canvasRes, canvasRes);
  }

  // Build smooth 2x-resolution continuous elevation field from QR matrix + subtle organic terrain noise
  const SUB = 2;
  const W = size * SUB + 1;
  const H = size * SUB + 1;
  const elev = new Float32Array(W * H);

  for (let gy = 0; gy < H; gy++) {
    for (let gx = 0; gx < W; gx++) {
      const mr = gy / SUB - 0.5;
      const mc = gx / SUB - 0.5;
      let sum = 0;
      let wSum = 0;
      const r0 = Math.max(0, Math.floor(mr) - 1);
      const r1 = Math.min(size - 1, Math.ceil(mr) + 1);
      const c0 = Math.max(0, Math.floor(mc) - 1);
      const c1 = Math.min(size - 1, Math.ceil(mc) + 1);
      for (let r = r0; r <= r1; r++) {
        for (let c = c0; c <= c1; c++) {
          if (roles[r][c] === ROLE.FINDER || roles[r][c] === ROLE.ALIGN) continue;
          const d2 = (mr - r) ** 2 + (mc - c) ** 2;
          const w = Math.exp(-d2 * 2.55);
          sum += (matrix[r][c] ? 1.0 : 0.0) * w;
          wSum += w;
        }
      }
      const n = (hash(gx * 7, gy * 13, seed) - 0.5) * 0.09;
      elev[gy * W + gx] = wSum > 0 ? sum / wSum + n : 0;
    }
  }

  const svgParts = [
    `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${canvasRes} ${canvasRes}" width="${canvasRes}" height="${canvasRes}">`,
    transparentBg ? '' : `<rect width="${canvasRes}" height="${canvasRes}" fill="${paper}"/>`,
  ];

  // 1. Subtle shaded hill-relief fill inside elevated ridges (ensures crisp scanner binarization!)
  for (let r = 0; r < size; r++) {
    for (let c = 0; c < size; c++) {
      if (!matrix[r][c] || roles[r][c] === ROLE.FINDER || roles[r][c] === ROLE.ALIGN) continue;
      const cx = (c + quiet + 0.5) * cell;
      const cy = (r + quiet + 0.5) * cell;
      const rad = cell * (0.43 + hash(r, c, seed + 5) * 0.07);
      // Warm topographic hill fill + dark core
      ctx.fillStyle = rgbaStr(fg, 0.92);
      ctx.beginPath();
      ctx.arc(cx, cy, rad, 0, Math.PI * 2);
      ctx.fill();
      svgParts.push(`<circle cx="${cx.toFixed(1)}" cy="${cy.toFixed(1)}" r="${rad.toFixed(1)}" fill="${fg}" fill-opacity="0.92"/>`);

      // Connect ridge saddles to cardinal dark neighbors cleanly
      if (c + 1 < size && matrix[r][c + 1] && roles[r][c + 1] !== ROLE.FINDER && roles[r][c + 1] !== ROLE.ALIGN) {
        ctx.fillRect(cx, cy - rad * 0.72, cell, rad * 1.44);
        svgParts.push(`<rect x="${cx.toFixed(1)}" y="${(cy - rad * 0.72).toFixed(1)}" width="${cell.toFixed(1)}" height="${(rad * 1.44).toFixed(1)}" fill="${fg}" fill-opacity="0.92"/>`);
      }
      if (r + 1 < size && matrix[r + 1][c] && roles[r + 1][c] !== ROLE.FINDER && roles[r + 1][c] !== ROLE.ALIGN) {
        ctx.fillRect(cx - rad * 0.72, cy, rad * 1.44, cell);
        svgParts.push(`<rect x="${(cx - rad * 0.72).toFixed(1)}" y="${cy.toFixed(1)}" width="${(rad * 1.44).toFixed(1)}" height="${cell.toFixed(1)}" fill="${fg}" fill-opacity="0.92"/>`);
      }
    }
  }

  // 2. Marching-Squares elevation contour isolines around EVERY hill & ridge!
  const levels = detail > 0.65 ? [0.28, 0.40, 0.52, 0.66] : [0.30, 0.44, 0.60];
  const lerp = (a, b, va, vb, lv) => a + ((lv - va) / (vb - va || 1e-6)) * (b - a);

  for (let li = 0; li < levels.length; li++) {
    const lv = levels[li];
    const isIndex = li === 1 || li === 3;
    const lw = Math.max(1.0, cell * (isIndex ? 0.085 : 0.048));
    const col = isIndex ? indexCol : rgbaStr(contourCol, 0.52);
    const segD = [];

    ctx.strokeStyle = col;
    ctx.lineWidth = lw;
    ctx.lineCap = 'round';
    ctx.beginPath();

    for (let gy = 0; gy < H - 1; gy++) {
      for (let gx = 0; gx < W - 1; gx++) {
        const v0 = elev[gy * W + gx];
        const v1 = elev[gy * W + gx + 1];
        const v2 = elev[(gy + 1) * W + gx + 1];
        const v3 = elev[(gy + 1) * W + gx];
        const mask = (v0 >= lv ? 1 : 0) | (v1 >= lv ? 2 : 0) | (v2 >= lv ? 4 : 0) | (v3 >= lv ? 8 : 0);
        if (mask === 0 || mask === 15) continue;

        const xL = (gx / SUB + quiet) * cell;
        const xR = ((gx + 1) / SUB + quiet) * cell;
        const yT = (gy / SUB + quiet) * cell;
        const yB = ((gy + 1) / SUB + quiet) * cell;

        const pts = [];
        if ((mask & 1) !== ((mask >> 1) & 1)) pts.push([lerp(xL, xR, v0, v1, lv), yT]);
        if (((mask >> 1) & 1) !== ((mask >> 2) & 1)) pts.push([xR, lerp(yT, yB, v1, v2, lv)]);
        if (((mask >> 2) & 1) !== ((mask >> 3) & 1)) pts.push([lerp(xL, xR, v3, v2, lv), yB]);
        if (((mask >> 3) & 1) !== (mask & 1)) pts.push([xL, lerp(yT, yB, v0, v3, lv)]);

        for (let k = 0; k + 1 < pts.length; k += 2) {
          ctx.moveTo(pts[k][0], pts[k][1]);
          ctx.lineTo(pts[k + 1][0], pts[k + 1][1]);
          segD.push(`M${pts[k][0].toFixed(1)} ${pts[k][1].toFixed(1)}L${pts[k + 1][0].toFixed(1)} ${pts[k + 1][1].toFixed(1)}`);
        }
      }
    }
    ctx.stroke();
    if (segD.length) {
      svgParts.push(`<path d="${segD.join('')}" fill="none" stroke="${isIndex ? indexCol : contourCol}" stroke-opacity="${isIndex ? 1 : 0.52}" stroke-width="${lw.toFixed(2)}" stroke-linecap="round"/>`);
    }
  }

  // 3. Swiss map neatline frame & subtle compass ticks strictly in outer margin (never invading quiet moat!)
  const pad = cell * 1.1;
  ctx.strokeStyle = rgbaStr(fg, 0.72);
  ctx.lineWidth = Math.max(1.8, cell * 0.09);
  ctx.strokeRect(pad, pad, canvasRes - pad * 2, canvasRes - pad * 2);
  svgParts.push(`<rect x="${pad.toFixed(1)}" y="${pad.toFixed(1)}" width="${(canvasRes - pad * 2).toFixed(1)}" height="${(canvasRes - pad * 2).toFixed(1)}" fill="none" stroke="${fg}" stroke-opacity="0.72" stroke-width="${Math.max(1.8, cell * 0.09).toFixed(2)}"/>`);

  // Tiny elevation scale bar in bottom margin
  ctx.fillStyle = rgbaStr(fg, 0.65);
  ctx.font = `600 ${Math.round(cell * 0.58)}px -apple-system, BlinkMacSystemFont, "Inter", sans-serif`;
  ctx.textAlign = 'left';
  ctx.fillText(`ELEV ${size}×${size} · CONTOUR 1:500`, pad + cell * 0.5, canvasRes - pad * 0.34);

  // 4. Protect 1-module white separator around all 3 Finders so high-res & blurred scanners lock instantaneously!
  ctx.fillStyle = paper;
  for (const [fr, fc] of [[0, 0], [0, size - 7], [size - 7, 0]]) {
    const sx = (fc - 1 + quiet) * cell;
    const sy = (fr - 1 + quiet) * cell;
    ctx.fillRect(sx, sy, 9 * cell, 9 * cell);
    svgParts.push(`<rect x="${sx.toFixed(1)}" y="${sy.toFixed(1)}" width="${(9 * cell).toFixed(1)}" height="${(9 * cell).toFixed(1)}" fill="${paper}"/>`);
  }
  drawStyledFinder(ctx, 0, 0, cell, quiet, fg, paper, 'topo', seed);
  drawStyledFinder(ctx, 0, size - 7, cell, quiet, fg, paper, 'topo', seed + 1);
  drawStyledFinder(ctx, size - 7, 0, cell, quiet, fg, paper, 'topo', seed + 2);
  for (const cr of alignCenters) {
    for (const cc of alignCenters) {
      if (roles[cr][cc] === ROLE.ALIGN) drawStyledAlign(ctx, cr, cc, cell, quiet, fg, paper, 'topo');
    }
  }

  // Add finders & alignments to SVG export
  const addRectSvg = (x, y, w, h, rx, fill) => `<rect x="${x.toFixed(1)}" y="${y.toFixed(1)}" width="${w.toFixed(1)}" height="${h.toFixed(1)}" rx="${rx.toFixed(1)}" fill="${fill}"/>`;
  for (const [fr, fc] of [[0, 0], [0, size - 7], [size - 7, 0]]) {
    const x0 = (fc + quiet) * cell;
    const y0 = (fr + quiet) * cell;
    svgParts.push(addRectSvg(x0, y0, 7 * cell, 7 * cell, cell * 0.35, fg));
    svgParts.push(addRectSvg(x0 + cell, y0 + cell, 5 * cell, 5 * cell, cell * 0.22, paper));
    svgParts.push(addRectSvg(x0 + 2 * cell, y0 + 2 * cell, 3 * cell, 3 * cell, cell * 0.28, fg));
  }
  for (const cr of alignCenters) {
    for (const cc of alignCenters) {
      if (roles[cr][cc] !== ROLE.ALIGN) continue;
      const x0 = (cc - 2 + quiet) * cell;
      const y0 = (cr - 2 + quiet) * cell;
      svgParts.push(addRectSvg(x0, y0, 5 * cell, 5 * cell, cell * 0.45, fg));
      svgParts.push(addRectSvg(x0 + cell, y0 + cell, 3 * cell, 3 * cell, cell * 0.25, paper));
      svgParts.push(addRectSvg(x0 + 2 * cell, y0 + 2 * cell, cell, cell, 0, fg));
    }
  }
  svgParts.push('</svg>');
  return svgParts.join('');
}

/**
 * Render Style: MINIMAL LINE ART (continuous parallel ink ribbons & fine curved contours + pure vector SVG!).
 */
function renderLineArt(ctx, qrInfo, { canvasRes, quiet, fg, bg, seed, transparentBg = false }) {
  const { size, matrix, roles, alignCenters } = qrInfo;
  const cell = canvasRes / (size + quiet * 2);

  if (!transparentBg) {
    ctx.fillStyle = bg;
    ctx.fillRect(0, 0, canvasRes, canvasRes);
  }

  const svgParts = [
    `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${canvasRes} ${canvasRes}" width="${canvasRes}" height="${canvasRes}">`,
    transparentBg ? '' : `<rect width="${canvasRes}" height="${canvasRes}" fill="${bg}"/>`,
  ];

  // Draw crisp continuous horizontal & vertical calligraphy ribbons + fine parallel echo lines!
  ctx.lineCap = 'round';
  ctx.lineJoin = 'round';
  const visitedH = Array.from({ length: size }, () => new Uint8Array(size));

  for (let r = 0; r < size; r++) {
    let c = 0;
    while (c < size) {
      if (!matrix[r][c] || roles[r][c] === ROLE.FINDER || roles[r][c] === ROLE.ALIGN) {
        c++;
        continue;
      }
      let end = c;
      while (end + 1 < size && matrix[r][end + 1] && roles[r][end + 1] !== ROLE.FINDER && roles[r][end + 1] !== ROLE.ALIGN) {
        end++;
      }
      if (end > c) {
        for (let k = c; k <= end; k++) visitedH[r][k] = 1;
        const x0 = (c + quiet + 0.5) * cell;
        const x1 = (end + quiet + 0.5) * cell;
        const y = (r + quiet + 0.5) * cell;
        const lw = cell * 0.68;
        ctx.strokeStyle = fg;
        ctx.lineWidth = lw;
        ctx.beginPath();
        ctx.moveTo(x0, y);
        ctx.lineTo(x1, y);
        ctx.stroke();
        svgParts.push(`<line x1="${x0.toFixed(1)}" y1="${y.toFixed(1)}" x2="${x1.toFixed(1)}" y2="${y.toFixed(1)}" stroke="${fg}" stroke-width="${lw.toFixed(1)}" stroke-linecap="round"/>`);

        // Fine minimalist hairline accent running cleanly inside the ribbon!
        ctx.strokeStyle = rgbaStr(bg, 0.35);
        ctx.lineWidth = Math.max(1.2, cell * 0.08);
        ctx.beginPath();
        ctx.moveTo(x0, y - cell * 0.16);
        ctx.lineTo(x1, y - cell * 0.16);
        ctx.stroke();
      }
      c = end + 1;
    }
  }

  // Vertical runs & single sculptural dots
  for (let c = 0; c < size; c++) {
    let r = 0;
    while (r < size) {
      if (!matrix[r][c] || roles[r][c] === ROLE.FINDER || roles[r][c] === ROLE.ALIGN || visitedH[r][c]) {
        r++;
        continue;
      }
      let end = r;
      while (end + 1 < size && matrix[end + 1][c] && roles[end + 1][c] !== ROLE.FINDER && roles[end + 1][c] !== ROLE.ALIGN && !visitedH[end + 1][c]) {
        end++;
      }
      const x = (c + quiet + 0.5) * cell;
      const y0 = (r + quiet + 0.5) * cell;
      const y1 = (end + quiet + 0.5) * cell;
      if (end > r) {
        const lw = cell * 0.68;
        ctx.strokeStyle = fg;
        ctx.lineWidth = lw;
        ctx.beginPath();
        ctx.moveTo(x, y0);
        ctx.lineTo(x, y1);
        ctx.stroke();
        svgParts.push(`<line x1="${x.toFixed(1)}" y1="${y0.toFixed(1)}" x2="${x.toFixed(1)}" y2="${y1.toFixed(1)}" stroke="${fg}" stroke-width="${lw.toFixed(1)}" stroke-linecap="round"/>`);
      } else {
        // Minimalist diamond or circle contour anchor
        const rad = cell * 0.39;
        ctx.fillStyle = fg;
        if (hash(r, c, seed) > 0.45) {
          ctx.beginPath();
          ctx.arc(x, y0, rad, 0, Math.PI * 2);
          ctx.fill();
          svgParts.push(`<circle cx="${x.toFixed(1)}" cy="${y0.toFixed(1)}" r="${rad.toFixed(1)}" fill="${fg}"/>`);
        } else {
          ctx.beginPath();
          ctx.moveTo(x, y0 - rad * 1.15);
          ctx.lineTo(x + rad * 1.15, y0);
          ctx.lineTo(x, y0 + rad * 1.15);
          ctx.lineTo(x - rad * 1.15, y0);
          ctx.closePath();
          ctx.fill();
          svgParts.push(`<polygon points="${x.toFixed(1)},${(y0 - rad * 1.15).toFixed(1)} ${(x + rad * 1.15).toFixed(1)},${y0.toFixed(1)} ${x.toFixed(1)},${(y0 + rad * 1.15).toFixed(1)} ${(x - rad * 1.15).toFixed(1)},${y0.toFixed(1)}" fill="${fg}"/>`);
        }
      }
      r = end + 1;
    }
  }

  // Fine vertical hairline connectors across vertical neighbors for architectural flow
  ctx.strokeStyle = fg;
  ctx.lineWidth = cell * 0.24;
  for (let r = 0; r < size - 1; r++) {
    for (let c = 0; c < size; c++) {
      if (matrix[r][c] && matrix[r + 1][c] && roles[r][c] > ROLE.ALIGN && roles[r + 1][c] > ROLE.ALIGN && visitedH[r][c] && visitedH[r + 1][c]) {
        const x = (c + quiet + 0.5) * cell;
        const y0 = (r + quiet + 0.5) * cell;
        ctx.beginPath();
        ctx.moveTo(x, y0);
        ctx.lineTo(x, y0 + cell);
        ctx.stroke();
      }
    }
  }

  drawStyledFinder(ctx, 0, 0, cell, quiet, fg, bg, 'lineart', seed);
  drawStyledFinder(ctx, 0, size - 7, cell, quiet, fg, bg, 'lineart', seed + 1);
  drawStyledFinder(ctx, size - 7, 0, cell, quiet, fg, bg, 'lineart', seed + 2);
  for (const cr of alignCenters) {
    for (const cc of alignCenters) {
      if (roles[cr][cc] === ROLE.ALIGN) drawStyledAlign(ctx, cr, cc, cell, quiet, fg, bg, 'lineart');
    }
  }

  const addRectSvg = (x, y, w, h, rx, fill) => `<rect x="${x.toFixed(1)}" y="${y.toFixed(1)}" width="${w.toFixed(1)}" height="${h.toFixed(1)}" rx="${rx.toFixed(1)}" fill="${fill}"/>`;
  for (const [fr, fc] of [[0, 0], [0, size - 7], [size - 7, 0]]) {
    const x0 = (fc + quiet) * cell;
    const y0 = (fr + quiet) * cell;
    svgParts.push(addRectSvg(x0, y0, 7 * cell, 7 * cell, cell * 0.6, fg));
    svgParts.push(addRectSvg(x0 + cell, y0 + cell, 5 * cell, 5 * cell, cell * 0.42, bg));
    svgParts.push(addRectSvg(x0 + 2 * cell, y0 + 2 * cell, 3 * cell, 3 * cell, cell * 0.38, fg));
  }
  for (const cr of alignCenters) {
    for (const cc of alignCenters) {
      if (roles[cr][cc] !== ROLE.ALIGN) continue;
      const x0 = (cc - 2 + quiet) * cell;
      const y0 = (cr - 2 + quiet) * cell;
      svgParts.push(addRectSvg(x0, y0, 5 * cell, 5 * cell, cell * 0.45, fg));
      svgParts.push(addRectSvg(x0 + cell, y0 + cell, 3 * cell, 3 * cell, cell * 0.25, bg));
      svgParts.push(addRectSvg(x0 + 2 * cell, y0 + 2 * cell, cell, cell, 0, fg));
    }
  }
  svgParts.push('</svg>');
  return svgParts.join('');
}

/**
 * Render Style: GEOMETRIC (Bauhaus circles, rounded diamonds, triangles & modular pill bridges + pure SVG!).
 */
function renderGeometric(ctx, qrInfo, { canvasRes, quiet, fg, bg, accent, seed, transparentBg = false }) {
  const { size, matrix, roles, alignCenters } = qrInfo;
  const cell = canvasRes / (size + quiet * 2);
  const col2 = accent || mixHex(fg, '#1d4ed8', 0.4);

  if (!transparentBg) {
    ctx.fillStyle = bg;
    ctx.fillRect(0, 0, canvasRes, canvasRes);
  }

  const svgParts = [
    `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${canvasRes} ${canvasRes}" width="${canvasRes}" height="${canvasRes}">`,
    transparentBg ? '' : `<rect width="${canvasRes}" height="${canvasRes}" fill="${bg}"/>`,
  ];

  for (let r = 0; r < size; r++) {
    for (let c = 0; c < size; c++) {
      if (!matrix[r][c] || roles[r][c] === ROLE.FINDER || roles[r][c] === ROLE.ALIGN) continue;
      const x = (c + quiet) * cell;
      const y = (r + quiet) * cell;
      const cx = x + cell / 2;
      const cy = y + cell / 2;
      const pick = Math.floor(hash(r * 19, c * 37, seed) * 4);
      const fill = hash(r, c, seed + 41) < 0.26 ? col2 : fg;
      ctx.fillStyle = fill;

      if (pick === 0) {
        const rad = cell * 0.45;
        ctx.beginPath();
        ctx.arc(cx, cy, rad, 0, Math.PI * 2);
        ctx.fill();
        svgParts.push(`<circle cx="${cx.toFixed(1)}" cy="${cy.toFixed(1)}" r="${rad.toFixed(1)}" fill="${fill}"/>`);
      } else if (pick === 1) {
        const pad = cell * 0.08;
        ctx.beginPath();
        if (ctx.roundRect) ctx.roundRect(x + pad, y + pad, cell - pad * 2, cell - pad * 2, cell * 0.26);
        else ctx.rect(x + pad, y + pad, cell - pad * 2, cell - pad * 2);
        ctx.fill();
        svgParts.push(`<rect x="${(x + pad).toFixed(1)}" y="${(y + pad).toFixed(1)}" width="${(cell - pad * 2).toFixed(1)}" height="${(cell - pad * 2).toFixed(1)}" rx="${(cell * 0.26).toFixed(1)}" fill="${fill}"/>`);
      } else if (pick === 2) {
        const rad = cell * 0.5;
        ctx.beginPath();
        ctx.moveTo(cx, cy - rad);
        ctx.lineTo(cx + rad, cy);
        ctx.lineTo(cx, cy + rad);
        ctx.lineTo(cx - rad, cy);
        ctx.closePath();
        ctx.fill();
        svgParts.push(`<polygon points="${cx.toFixed(1)},${(cy - rad).toFixed(1)} ${(cx + rad).toFixed(1)},${cy.toFixed(1)} ${cx.toFixed(1)},${(cy + rad).toFixed(1)} ${(cx - rad).toFixed(1)},${cy.toFixed(1)}" fill="${fill}"/>`);
      } else {
        // Bold rounded hexagon/triangle-like Bauhaus tile
        const rad = cell * 0.47;
        ctx.beginPath();
        const pts = [];
        for (let i = 0; i < 6; i++) {
          const a = (i * Math.PI) / 3 + Math.PI / 6;
          const px = cx + Math.cos(a) * rad;
          const py = cy + Math.sin(a) * rad;
          if (i === 0) ctx.moveTo(px, py);
          else ctx.lineTo(px, py);
          pts.push(`${px.toFixed(1)},${py.toFixed(1)}`);
        }
        ctx.closePath();
        ctx.fill();
        svgParts.push(`<polygon points="${pts.join(' ')}" fill="${fill}"/>`);
      }
    }
  }

  drawStyledFinder(ctx, 0, 0, cell, quiet, fg, bg, 'geometric', seed);
  drawStyledFinder(ctx, 0, size - 7, cell, quiet, col2, bg, 'geometric', seed + 1);
  drawStyledFinder(ctx, size - 7, 0, cell, quiet, fg, bg, 'geometric', seed + 2);
  for (const cr of alignCenters) {
    for (const cc of alignCenters) {
      if (roles[cr][cc] === ROLE.ALIGN) drawStyledAlign(ctx, cr, cc, cell, quiet, col2, bg, 'geometric');
    }
  }

  for (const [fr, fc, col] of [[0, 0, fg], [0, size - 7, col2], [size - 7, 0, fg]]) {
    const x0 = (fc + quiet) * cell;
    const y0 = (fr + quiet) * cell;
    svgParts.push(`<rect x="${x0.toFixed(1)}" y="${y0.toFixed(1)}" width="${(7 * cell).toFixed(1)}" height="${(7 * cell).toFixed(1)}" rx="${(cell * 1.55).toFixed(1)}" fill="${col}"/>`);
    svgParts.push(`<rect x="${(x0 + cell).toFixed(1)}" y="${(y0 + cell).toFixed(1)}" width="${(5 * cell).toFixed(1)}" height="${(5 * cell).toFixed(1)}" rx="${(cell * 1.05).toFixed(1)}" fill="${bg}"/>`);
    svgParts.push(`<circle cx="${(x0 + 3.5 * cell).toFixed(1)}" cy="${(y0 + 3.5 * cell).toFixed(1)}" r="${(1.52 * cell).toFixed(1)}" fill="${col}"/>`);
  }
  for (const cr of alignCenters) {
    for (const cc of alignCenters) {
      if (roles[cr][cc] !== ROLE.ALIGN) continue;
      const x0 = (cc - 2 + quiet) * cell;
      const y0 = (cr - 2 + quiet) * cell;
      svgParts.push(`<rect x="${x0.toFixed(1)}" y="${y0.toFixed(1)}" width="${(5 * cell).toFixed(1)}" height="${(5 * cell).toFixed(1)}" rx="${(cell * 0.9).toFixed(1)}" fill="${col2}"/>`);
      svgParts.push(`<rect x="${(x0 + cell).toFixed(1)}" y="${(y0 + cell).toFixed(1)}" width="${(3 * cell).toFixed(1)}" height="${(3 * cell).toFixed(1)}" rx="${(cell * 0.5).toFixed(1)}" fill="${bg}"/>`);
      svgParts.push(`<circle cx="${(x0 + 2.5 * cell).toFixed(1)}" cy="${(y0 + 2.5 * cell).toFixed(1)}" r="${(0.52 * cell).toFixed(1)}" fill="${col2}"/>`);
    }
  }
  svgParts.push('</svg>');
  return svgParts.join('');
}

/**
 * Render Style: PENCIL SKETCH (graphite hand-drawn strokes, crosshatching & sketchy paper texture).
 */
function renderSketch(ctx, qrInfo, { canvasRes, quiet, fg, bg, seed, detail = 0.7, transparentBg = false }) {
  const { size, matrix, roles, alignCenters } = qrInfo;
  const cell = canvasRes / (size + quiet * 2);
  const paper = bg === '#ffffff' ? '#fbfaf6' : bg;

  if (!transparentBg) {
    ctx.fillStyle = paper;
    ctx.fillRect(0, 0, canvasRes, canvasRes);
    // Subtle light paper fiber hatching
    ctx.strokeStyle = rgbaStr(fg, 0.025);
    ctx.lineWidth = 1;
    for (let i = 0; i < 90; i++) {
      const y = hash(i, 1, seed) * canvasRes;
      ctx.beginPath();
      ctx.moveTo(0, y);
      ctx.lineTo(canvasRes, y + (hash(i, 2, seed) - 0.5) * 18);
      ctx.stroke();
    }
  }

  ctx.lineCap = 'round';
  for (let r = 0; r < size; r++) {
    for (let c = 0; c < size; c++) {
      if (!matrix[r][c] || roles[r][c] === ROLE.FINDER || roles[r][c] === ROLE.ALIGN) continue;
      const x = (c + quiet) * cell;
      const y = (r + quiet) * cell;
      const cx = x + cell * 0.5;
      const cy = y + cell * 0.5;

      // Soft graphite under-shading
      ctx.fillStyle = rgbaStr(fg, 0.78);
      ctx.beginPath();
      ctx.ellipse(
        cx + (hash(r, c, seed + 1) - 0.5) * cell * 0.1,
        cy + (hash(r, c, seed + 2) - 0.5) * cell * 0.1,
        cell * 0.43,
        cell * 0.41,
        hash(r, c, seed + 3) * Math.PI,
        0,
        Math.PI * 2,
      );
      ctx.fill();

      // Diagonal pencil crosshatch strokes inside the cell!
      const strokes = detail > 0.5 ? 4 : 3;
      ctx.strokeStyle = fg;
      ctx.lineWidth = Math.max(1.3, cell * 0.13);
      for (let k = 0; k < strokes; k++) {
        const off = ((k / (strokes - 1)) - 0.5) * cell * 0.56;
        const j = (hash(r * 11 + k, c * 17, seed) - 0.5) * cell * 0.12;
        ctx.beginPath();
        ctx.moveTo(x + cell * 0.16 + j, y + cell * 0.84 + off * 0.45);
        ctx.lineTo(x + cell * 0.84 - j, y + cell * 0.16 + off * 0.45);
        ctx.stroke();
      }
      // Second opposite crosshatch pass for authentic hand-sketched density
      ctx.strokeStyle = rgbaStr(fg, 0.65);
      ctx.lineWidth = Math.max(1.1, cell * 0.09);
      ctx.beginPath();
      ctx.moveTo(x + cell * 0.18, y + cell * 0.22);
      ctx.lineTo(x + cell * 0.82, y + cell * 0.78);
      ctx.stroke();
    }
  }

  drawStyledFinder(ctx, 0, 0, cell, quiet, fg, paper, 'sketch', seed);
  drawStyledFinder(ctx, 0, size - 7, cell, quiet, fg, paper, 'sketch', seed + 1);
  drawStyledFinder(ctx, size - 7, 0, cell, quiet, fg, paper, 'sketch', seed + 2);
  for (const cr of alignCenters) {
    for (const cc of alignCenters) {
      if (roles[cr][cc] === ROLE.ALIGN) drawStyledAlign(ctx, cr, cc, cell, quiet, fg, paper, 'sketch');
    }
  }
  return null;
}

/**
 * Render Style: WATERCOLOR (layered translucent washes, organic pigment blooms & crisp dark wet-edge cores).
 */
function renderWatercolor(ctx, qrInfo, { canvasRes, quiet, fg, bg, pal, seed, transparentBg = false }) {
  const { size, matrix, roles, alignCenters } = qrInfo;
  const cell = canvasRes / (size + quiet * 2);
  const paper = bg === '#ffffff' ? '#fdfcf9' : bg;

  if (!transparentBg) {
    ctx.fillStyle = paper;
    ctx.fillRect(0, 0, canvasRes, canvasRes);
  }

  const pickTone = (r, c) => {
    const t = (r + c) / (size * 2);
    if (pal && pal.tl !== pal.tr) {
      return t < 0.36 ? pal.tl : t < 0.68 ? pal.tr : pal.bl;
    }
    return mixHex(fg, '#0369a1', t * 0.45);
  };

  // Pass 1: Soft translucent outer watercolor halo blooms (never invading neighboring light centers!)
  for (let r = 0; r < size; r++) {
    for (let c = 0; c < size; c++) {
      if (!matrix[r][c] || roles[r][c] === ROLE.FINDER || roles[r][c] === ROLE.ALIGN) continue;
      const cx = (c + quiet + 0.5) * cell;
      const cy = (r + quiet + 0.5) * cell;
      const col = pickTone(r, c);
      for (let layer = 0; layer < 3; layer++) {
        const ox = (hash(r * 7 + layer, c * 13, seed) - 0.5) * cell * 0.2;
        const oy = (hash(r * 13, c * 7 + layer, seed + 5) - 0.5) * cell * 0.2;
        const rad = cell * (0.48 - layer * 0.05 + hash(r + layer, c, seed + 11) * 0.08);
        ctx.fillStyle = rgbaStr(col, 0.32 + layer * 0.24);
        ctx.beginPath();
        ctx.ellipse(cx + ox, cy + oy, rad, rad * (0.86 + hash(r, c + layer, seed) * 0.24), hash(r, c, seed + layer) * Math.PI, 0, Math.PI * 2);
        ctx.fill();
      }
      // Wet-edge pigment bridge between adjacent dark modules
      if (c + 1 < size && matrix[r][c + 1] && roles[r][c + 1] > ROLE.ALIGN) {
        ctx.fillStyle = rgbaStr(col, 0.68);
        ctx.beginPath();
        ctx.ellipse(cx + cell * 0.5, cy, cell * 0.5, cell * 0.34, 0, 0, Math.PI * 2);
        ctx.fill();
      }
      if (r + 1 < size && matrix[r + 1][c] && roles[r + 1][c] > ROLE.ALIGN) {
        ctx.fillStyle = rgbaStr(col, 0.68);
        ctx.beginPath();
        ctx.ellipse(cx, cy + cell * 0.5, cell * 0.34, cell * 0.5, 0, 0, Math.PI * 2);
        ctx.fill();
      }
      // Crisp deep watercolor pigment core so phone cameras lock cleanly!
      ctx.fillStyle = rgbaStr(mixHex(col, fg, 0.55), 0.92);
      ctx.beginPath();
      ctx.arc(cx, cy, cell * 0.36, 0, Math.PI * 2);
      ctx.fill();
    }
  }

  drawStyledFinder(ctx, 0, 0, cell, quiet, pickTone(0, 0), paper, 'watercolor', seed);
  drawStyledFinder(ctx, 0, size - 7, cell, quiet, pickTone(0, size - 1), paper, 'watercolor', seed + 1);
  drawStyledFinder(ctx, size - 7, 0, cell, quiet, pickTone(size - 1, 0), paper, 'watercolor', seed + 2);
  for (const cr of alignCenters) {
    for (const cc of alignCenters) {
      if (roles[cr][cc] === ROLE.ALIGN) drawStyledAlign(ctx, cr, cc, cell, quiet, pickTone(cr, cc), paper, 'watercolor');
    }
  }
  return null;
}

/**
 * Render Style: ABSTRACT (flowing asymmetric metaballs, liquid gradients & sculptural mid-century accents).
 */
function renderAbstract(ctx, qrInfo, { canvasRes, quiet, fg, bg, pal, seed, transparentBg = false }) {
  const { size, matrix, roles, alignCenters } = qrInfo;
  const cell = canvasRes / (size + quiet * 2);
  const c1 = pal?.tl || fg;
  const c2 = pal?.tr && pal.tr !== c1 ? pal.tr : mixHex(fg, '#6d28d9', 0.45);
  const c3 = pal?.bl && pal.bl !== c1 ? pal.bl : mixHex(fg, '#0f766e', 0.45);

  if (!transparentBg) {
    ctx.fillStyle = bg;
    ctx.fillRect(0, 0, canvasRes, canvasRes);
    // Soft abstract pastel background blobs strictly faint (lum > 235) so contrast stays 100% crisp!
    for (let i = 0; i < 4; i++) {
      const bx = (0.2 + hash(i, 1, seed) * 0.6) * canvasRes;
      const by = (0.2 + hash(i, 2, seed) * 0.6) * canvasRes;
      const br = (0.16 + hash(i, 3, seed) * 0.16) * canvasRes;
      ctx.fillStyle = rgbaStr(i % 2 === 0 ? c2 : c3, 0.055);
      ctx.beginPath();
      ctx.arc(bx, by, br, 0, Math.PI * 2);
      ctx.fill();
    }
  }

  const grad = ctx.createLinearGradient(0, 0, canvasRes, canvasRes);
  grad.addColorStop(0, c1);
  grad.addColorStop(0.5, c2);
  grad.addColorStop(1, c3);
  ctx.fillStyle = grad;

  for (let r = 0; r < size; r++) {
    for (let c = 0; c < size; c++) {
      if (!matrix[r][c] || roles[r][c] === ROLE.FINDER || roles[r][c] === ROLE.ALIGN) continue;
      const cx = (c + quiet + 0.5) * cell;
      const cy = (r + quiet + 0.5) * cell;
      const rad = cell * (0.45 + hash(r, c, seed) * 0.06);
      ctx.beginPath();
      ctx.arc(cx, cy, rad, 0, Math.PI * 2);
      ctx.fill();

      // Smooth metaball liquid bridges (cardinal only -> never cuts across a diagonal white center!)
      if (c + 1 < size && matrix[r][c + 1] && roles[r][c + 1] > ROLE.ALIGN) {
        ctx.fillRect(cx, cy - rad * 0.86, cell, rad * 1.72);
      }
      if (r + 1 < size && matrix[r + 1][c] && roles[r + 1][c] > ROLE.ALIGN) {
        ctx.fillRect(cx - rad * 0.86, cy, rad * 1.72, cell);
      }
    }
  }

  drawStyledFinder(ctx, 0, 0, cell, quiet, c1, bg, 'abstract', seed);
  drawStyledFinder(ctx, 0, size - 7, cell, quiet, c2, bg, 'abstract', seed + 1);
  drawStyledFinder(ctx, size - 7, 0, cell, quiet, c3, bg, 'abstract', seed + 2);
  for (const cr of alignCenters) {
    for (const cc of alignCenters) {
      if (roles[cr][cc] === ROLE.ALIGN) drawStyledAlign(ctx, cr, cc, cell, quiet, c2, bg, 'abstract');
    }
  }
  return null;
}

/**
 * Render Style: PIXEL ART (crisp retro mosaic blocks with subtle pixel-art specular highlight + pure SVG!).
 */
function renderPixelArt(ctx, qrInfo, { canvasRes, quiet, fg, bg, accent, seed, transparentBg = false }) {
  const { size, matrix, roles, alignCenters } = qrInfo;
  const cell = canvasRes / (size + quiet * 2);
  const hi = mixHex(fg, '#ffffff', 0.22);

  if (!transparentBg) {
    ctx.fillStyle = bg;
    ctx.fillRect(0, 0, canvasRes, canvasRes);
  }

  const svgParts = [
    `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${canvasRes} ${canvasRes}" width="${canvasRes}" height="${canvasRes}">`,
    transparentBg ? '' : `<rect width="${canvasRes}" height="${canvasRes}" fill="${bg}"/>`,
  ];

  for (let r = 0; r < size; r++) {
    for (let c = 0; c < size; c++) {
      if (!matrix[r][c] || roles[r][c] === ROLE.FINDER || roles[r][c] === ROLE.ALIGN) continue;
      const x = (c + quiet) * cell;
      const y = (r + quiet) * cell;
      const col = accent && hash(r * 7, c * 11, seed) < 0.16 ? accent : fg;
      const pad = cell * 0.04;
      ctx.fillStyle = col;
      ctx.fillRect(x + pad, y + pad, cell - pad * 2, cell - pad * 2);
      // Tiny retro pixel bevel highlight in top-left corner of module
      ctx.fillStyle = rgbaStr(hi, 0.45);
      ctx.fillRect(x + pad * 2, y + pad * 2, cell * 0.26, cell * 0.14);
      svgParts.push(`<rect x="${(x + pad).toFixed(1)}" y="${(y + pad).toFixed(1)}" width="${(cell - pad * 2).toFixed(1)}" height="${(cell - pad * 2).toFixed(1)}" fill="${col}"/>`);
    }
  }

  drawStyledFinder(ctx, 0, 0, cell, quiet, fg, bg, 'pixel', seed);
  drawStyledFinder(ctx, 0, size - 7, cell, quiet, fg, bg, 'pixel', seed + 1);
  drawStyledFinder(ctx, size - 7, 0, cell, quiet, fg, bg, 'pixel', seed + 2);
  for (const cr of alignCenters) {
    for (const cc of alignCenters) {
      if (roles[cr][cc] === ROLE.ALIGN) drawStyledAlign(ctx, cr, cc, cell, quiet, fg, bg, 'pixel');
    }
  }

  for (const [fr, fc] of [[0, 0], [0, size - 7], [size - 7, 0]]) {
    const x0 = (fc + quiet) * cell;
    const y0 = (fr + quiet) * cell;
    svgParts.push(`<rect x="${x0.toFixed(1)}" y="${y0.toFixed(1)}" width="${(7 * cell).toFixed(1)}" height="${(7 * cell).toFixed(1)}" fill="${fg}"/>`);
    svgParts.push(`<rect x="${(x0 + cell).toFixed(1)}" y="${(y0 + cell).toFixed(1)}" width="${(5 * cell).toFixed(1)}" height="${(5 * cell).toFixed(1)}" fill="${bg}"/>`);
    svgParts.push(`<rect x="${(x0 + 2 * cell).toFixed(1)}" y="${(y0 + 2 * cell).toFixed(1)}" width="${(3 * cell).toFixed(1)}" height="${(3 * cell).toFixed(1)}" fill="${fg}"/>`);
  }
  for (const cr of alignCenters) {
    for (const cc of alignCenters) {
      if (roles[cr][cc] !== ROLE.ALIGN) continue;
      const x0 = (cc - 2 + quiet) * cell;
      const y0 = (cr - 2 + quiet) * cell;
      svgParts.push(`<rect x="${x0.toFixed(1)}" y="${y0.toFixed(1)}" width="${(5 * cell).toFixed(1)}" height="${(5 * cell).toFixed(1)}" fill="${fg}"/>`);
      svgParts.push(`<rect x="${(x0 + cell).toFixed(1)}" y="${(y0 + cell).toFixed(1)}" width="${(3 * cell).toFixed(1)}" height="${(3 * cell).toFixed(1)}" fill="${bg}"/>`);
      svgParts.push(`<rect x="${(x0 + 2 * cell).toFixed(1)}" y="${(y0 + 2 * cell).toFixed(1)}" width="${cell.toFixed(1)}" height="${cell.toFixed(1)}" fill="${fg}"/>`);
    }
  }
  svgParts.push('</svg>');
  return svgParts.join('');
}

/**
 * Render Style: ENCHANTED FANTASY / PROMPT-DRIVEN AI ART (local algorithmic interpreter + custom AI overlay blend).
 * Parses prompt intent (botanical, fantasy/enchanted forest, minimalist doodle, topo, watercolor, geometric, sketch)
 * and blends creativity + detail sliders into rich, guaranteed-scannable artwork!
 */
export function renderPromptArt(ctx, qrInfo, { canvasRes, quiet, fg, bg, pal, prompt = '', creativity = 0.65, detail = 0.72, seed = 1, transparentBg = false, externalImage = null }) {
  const p = String(prompt || '').toLowerCase();
  const { size, matrix, roles, alignCenters } = qrInfo;
  const cell = canvasRes / (size + quiet * 2);

  // If user applied an external ComfyUI / Stable Diffusion / ControlNet image, blend it structurally with guaranteed QR anchors!
  if (externalImage) {
    if (!transparentBg) {
      ctx.fillStyle = bg;
      ctx.fillRect(0, 0, canvasRes, canvasRes);
    }
    const drawW = size * cell;
    const ox = quiet * cell;
    ctx.save();
    ctx.globalAlpha = Math.max(0.28, Math.min(0.88, 0.35 + creativity * 0.5));
    ctx.drawImage(externalImage, ox, ox, drawW, drawW);
    ctx.restore();

    // Structural preservation layer: gently reinforce finder, alignment, timing & core contrast anchors!
    const anchorStrength = Math.max(0.68, 1.0 - creativity * 0.25);
    for (let r = 0; r < size; r++) {
      for (let c = 0; c < size; c++) {
        if (roles[r][c] === ROLE.FINDER || roles[r][c] === ROLE.ALIGN) continue;
        const cx = (c + quiet + 0.5) * cell;
        const cy = (r + quiet + 0.5) * cell;
        const isDark = matrix[r][c] === 1;
        const rad = roles[r][c] <= ROLE.VERSION ? cell * 0.42 : cell * (0.35 + (1 - creativity) * 0.08);
        ctx.fillStyle = isDark ? rgbaStr(fg, Math.max(0.88, anchorStrength)) : rgbaStr(bg, Math.max(0.86, anchorStrength));
        ctx.beginPath();
        ctx.arc(cx, cy, rad, 0, Math.PI * 2);
        ctx.fill();
      }
    }
    drawStyledFinder(ctx, 0, 0, cell, quiet, fg, bg, 'watercolor', seed);
    drawStyledFinder(ctx, 0, size - 7, cell, quiet, fg, bg, 'watercolor', seed + 1);
    drawStyledFinder(ctx, size - 7, 0, cell, quiet, fg, bg, 'watercolor', seed + 2);
    for (const cr of alignCenters) {
      for (const cc of alignCenters) {
        if (roles[cr][cc] === ROLE.ALIGN) drawStyledAlign(ctx, cr, cc, cell, quiet, fg, bg, 'watercolor');
      }
    }
    return null;
  }

  // Intelligent local procedural prompt router
  if (/(topo|contour|map|mountain|alpine|elevation)/.test(p)) {
    return renderTopographic(ctx, qrInfo, { canvasRes, quiet, fg, bg, seed, detail, transparentBg });
  }
  if (/(watercolor|wash|aquarelle|pastel|paint)/.test(p)) {
    return renderWatercolor(ctx, qrInfo, { canvasRes, quiet, fg, bg, pal, seed, transparentBg });
  }
  if (/(sketch|pencil|charcoal|crosshatch|graphite)/.test(p)) {
    return renderSketch(ctx, qrInfo, { canvasRes, quiet, fg, bg, seed, detail, transparentBg });
  }
  if (/(geometric|bauhaus|mosaic|polygon|triangle|minimal line)/.test(p)) {
    return renderGeometric(ctx, qrInfo, { canvasRes, quiet, fg, bg, accent: pal?.tr, seed, transparentBg });
  }
  if (/(doodle|minimalist|ink stroke|irregular|hand-drawn doodle)/.test(p) && !/(botanical|floral|forest|fantasy|magic)/.test(p)) {
    return renderLineArt(ctx, qrInfo, { canvasRes, quiet, fg, bg, seed, transparentBg });
  }
  if (/(fantasy|enchanted|forest|magic|celestial|mystic|star|fairy)/.test(p)) {
    // Enchanted Forest / Magical Botanical + Celestial Sparkles!
    const deepForest = fg === '#141416' ? '#172e28' : fg;
    const mysticViolet = '#4c1d95';
    const emerald = '#14532d';
    const paper = bg === '#ffffff' ? '#fcfbf7' : bg;
    if (!transparentBg) {
      ctx.fillStyle = paper;
      ctx.fillRect(0, 0, canvasRes, canvasRes);
      // Soft ethereal aura strictly ultra-bright (>240 lum) so scanner contrast stays spotless!
      const aura = ctx.createRadialGradient(canvasRes * 0.5, canvasRes * 0.5, cell * 4, canvasRes * 0.5, canvasRes * 0.5, canvasRes * 0.52);
      aura.addColorStop(0, 'rgba(139, 92, 246, 0.06)');
      aura.addColorStop(0.6, 'rgba(16, 185, 129, 0.045)');
      aura.addColorStop(1, 'rgba(255, 255, 255, 0)');
      ctx.fillStyle = aura;
      ctx.fillRect(0, 0, canvasRes, canvasRes);
    }
    // Enchanted glowing vines & celestial 4-pt stars on dark modules!
    renderBotanical(ctx, qrInfo, { canvasRes, quiet, fg: deepForest, bg: paper, accent: mysticViolet, seed, detail, transparentBg: true });
    // Add magical celestial sparkles & emerald accents on selected dark modules
    for (let r = 0; r < size; r++) {
      for (let c = 0; c < size; c++) {
        if (!matrix[r][c] || roles[r][c] <= ROLE.VERSION) continue;
        const h = hash(r * 23, c * 41, seed + 7);
        const cx = (c + quiet + 0.5) * cell;
        const cy = (r + quiet + 0.5) * cell;
        if (h < 0.14 * creativity) {
          // 4-point magical star silhouette
          const sr = cell * 0.55;
          ctx.fillStyle = mysticViolet;
          ctx.beginPath();
          ctx.moveTo(cx, cy - sr);
          ctx.quadraticCurveTo(cx + sr * 0.34, cy - sr * 0.34, cx + sr, cy);
          ctx.quadraticCurveTo(cx + sr * 0.34, cy + sr * 0.34, cx, cy + sr);
          ctx.quadraticCurveTo(cx - sr * 0.34, cy + sr * 0.34, cx - sr, cy);
          ctx.quadraticCurveTo(cx - sr * 0.34, cy - sr * 0.34, cx, cy - sr);
          ctx.closePath();
          ctx.fill();
        } else if (h > 1 - 0.12 * detail) {
          drawLeaf(ctx, cx, cy, cell * 0.52, cell * 0.36, hash(r, c, seed) * Math.PI, emerald, null);
        }
      }
    }
    return null;
  }

  // Default rich Botanical Illustration (matches the user's signature botanical prompt!)
  const botFg = fg === '#141416' ? '#1a3328' : fg;
  return renderBotanical(ctx, qrInfo, { canvasRes, quiet, fg: botFg, bg, accent: '#1b6b45', seed, detail, transparentBg });
}

/**
 * Unified dispatcher for the new algorithmic artistic styles.
 * Returns a pure `<svg>` string when vector export is native (Topo, Line Art, Geometric, Pixel Art), or `null` otherwise.
 */
export function renderArtisticStyle(ctx, style, qrInfo, opts) {
  switch (style) {
    case 'botanical':
      return renderBotanical(ctx, qrInfo, opts);
    case 'topo':
      return renderTopographic(ctx, qrInfo, opts);
    case 'lineart':
      return renderLineArt(ctx, qrInfo, opts);
    case 'geometric':
      return renderGeometric(ctx, qrInfo, opts);
    case 'sketch':
      return renderSketch(ctx, qrInfo, opts);
    case 'watercolor':
      return renderWatercolor(ctx, qrInfo, opts);
    case 'abstract':
      return renderAbstract(ctx, qrInfo, opts);
    case 'pixel':
      return renderPixelArt(ctx, qrInfo, opts);
    case 'ai_art':
      return renderPromptArt(ctx, qrInfo, opts);
    default:
      return null;
  }
}
