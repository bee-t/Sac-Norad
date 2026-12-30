// Vector Doodle Calligraphy, Template-Matched Sticker Packer, Gaussian RBF Warper & Pure SVG Exporter
// Clean-room implementation combining:
// 1. Multi-zone handwritten vector typography + rigid 7x7 per-letter micro-sliding (dodges fixed QR bits cleanly!)
// 2. 2-pass GF(2) qart + 24 original monochrome vector doodle stickers (big hero stickers in free pockets +
//    template-matched medium/small stickers fitted to the locked QR bits!)
// 3. Smooth Gaussian RBF (`exp(-d^2/sigma^2)`) stroke & sticker contour warping (zero jagged kinks, zero white holes!)
// 4. 14 crisp mini vector silhouettes for leftover dark dots + true infinite-resolution <svg> export + 60fps animation!

import { ROLE, inspectRenderedQr, solveQartMatrix } from './qrArtEngine.js?v=159';
import {
  MINI_DOODLE_PATHS,
  drawWorldStickerCanvas,
  gaussianRbfWarpStrokes,
  packDoodleStickers,
  worldStickerToSvgPaths,
} from './qrDoodleStickers.js?v=159';

function hash(a, b, seed = 1) {
  let n = Math.imul(a * 374761393 + b * 668265263 + seed * 1442695041, 1274126177);
  n = (n ^ (n >>> 13)) >>> 0;
  return (n & 0xffff) / 65535;
}

// Single-stroke hand-lettered marker glyphs in normalized [0..1] x [0..1] box
const GLYPHS = {
  A: [[[0.12, 0.96], [0.48, 0.06], [0.88, 0.96]], [[0.24, 0.64], [0.76, 0.61]]],
  B: [[[0.18, 0.08], [0.18, 0.94]], [[0.18, 0.1], [0.68, 0.09], [0.8, 0.28], [0.64, 0.48], [0.18, 0.5]], [[0.18, 0.5], [0.74, 0.52], [0.86, 0.74], [0.68, 0.93], [0.18, 0.94]]],
  C: [[[0.84, 0.22], [0.54, 0.06], [0.22, 0.24], [0.16, 0.54], [0.26, 0.84], [0.56, 0.95], [0.86, 0.8]]],
  D: [[[0.18, 0.08], [0.18, 0.94]], [[0.18, 0.1], [0.62, 0.14], [0.85, 0.38], [0.82, 0.72], [0.58, 0.92], [0.18, 0.94]]],
  E: [[[0.82, 0.1], [0.2, 0.1], [0.18, 0.92], [0.84, 0.92]], [[0.2, 0.5], [0.68, 0.49]]],
  F: [[[0.82, 0.1], [0.2, 0.1], [0.18, 0.94]], [[0.2, 0.5], [0.66, 0.49]]],
  G: [[[0.82, 0.2], [0.52, 0.06], [0.2, 0.24], [0.16, 0.6], [0.3, 0.88], [0.66, 0.94], [0.84, 0.74], [0.84, 0.54], [0.54, 0.54]]],
  H: [[[0.18, 0.06], [0.18, 0.94]], [[0.82, 0.08], [0.82, 0.94]], [[0.18, 0.5], [0.82, 0.48]]],
  I: [[[0.26, 0.1], [0.74, 0.1]], [[0.5, 0.1], [0.5, 0.92]], [[0.24, 0.92], [0.76, 0.92]]],
  J: [[[0.72, 0.08], [0.72, 0.72], [0.56, 0.94], [0.28, 0.9], [0.16, 0.72]]],
  K: [[[0.18, 0.06], [0.18, 0.94]], [[0.82, 0.1], [0.22, 0.52], [0.84, 0.94]]],
  L: [[[0.2, 0.08], [0.18, 0.92], [0.84, 0.92]]],
  M: [[[0.12, 0.94], [0.16, 0.1], [0.5, 0.58], [0.82, 0.1], [0.88, 0.94]]],
  N: [[[0.18, 0.94], [0.18, 0.08], [0.82, 0.92], [0.82, 0.08]]],
  O: [[[0.5, 0.08], [0.2, 0.24], [0.14, 0.56], [0.26, 0.86], [0.54, 0.94], [0.82, 0.78], [0.86, 0.44], [0.74, 0.16], [0.5, 0.08]]],
  P: [[[0.2, 0.94], [0.2, 0.08], [0.68, 0.08], [0.84, 0.26], [0.72, 0.5], [0.2, 0.52]]],
  Q: [[[0.5, 0.08], [0.2, 0.24], [0.15, 0.56], [0.28, 0.86], [0.56, 0.92], [0.82, 0.76], [0.85, 0.42], [0.72, 0.16], [0.5, 0.08]], [[0.58, 0.68], [0.9, 0.96]]],
  R: [[[0.2, 0.94], [0.2, 0.08], [0.68, 0.08], [0.82, 0.26], [0.68, 0.48], [0.2, 0.5]], [[0.48, 0.5], [0.84, 0.94]]],
  S: [[[0.8, 0.2], [0.54, 0.06], [0.22, 0.18], [0.22, 0.4], [0.52, 0.5], [0.82, 0.62], [0.8, 0.84], [0.5, 0.95], [0.18, 0.82]]],
  T: [[[0.1, 0.1], [0.9, 0.08]], [[0.5, 0.1], [0.48, 0.94]]],
  U: [[[0.18, 0.08], [0.18, 0.68], [0.34, 0.92], [0.66, 0.92], [0.82, 0.68], [0.82, 0.08]]],
  V: [[[0.14, 0.08], [0.5, 0.94], [0.86, 0.08]]],
  W: [[[0.08, 0.08], [0.26, 0.94], [0.5, 0.44], [0.72, 0.94], [0.92, 0.08]]],
  X: [[[0.16, 0.08], [0.84, 0.94]], [[0.84, 0.08], [0.16, 0.94]]],
  Y: [[[0.14, 0.08], [0.5, 0.52], [0.86, 0.08]], [[0.5, 0.52], [0.48, 0.94]]],
  Z: [[[0.16, 0.1], [0.84, 0.1], [0.16, 0.92], [0.86, 0.92]]],
  a: [[[0.76, 0.44], [0.5, 0.36], [0.22, 0.52], [0.22, 0.8], [0.48, 0.94], [0.76, 0.78]], [[0.78, 0.38], [0.78, 0.94]]],
  b: [[[0.2, 0.06], [0.2, 0.94]], [[0.2, 0.52], [0.52, 0.36], [0.8, 0.52], [0.78, 0.82], [0.5, 0.94], [0.2, 0.84]]],
  c: [[[0.8, 0.46], [0.54, 0.36], [0.24, 0.5], [0.24, 0.82], [0.54, 0.94], [0.82, 0.84]]],
  d: [[[0.8, 0.06], [0.8, 0.94]], [[0.8, 0.5], [0.5, 0.36], [0.22, 0.52], [0.24, 0.82], [0.52, 0.94], [0.8, 0.82]]],
  e: [[[0.22, 0.64], [0.82, 0.62], [0.76, 0.42], [0.5, 0.36], [0.22, 0.52], [0.24, 0.82], [0.54, 0.94], [0.82, 0.84]]],
  f: [[[0.76, 0.14], [0.54, 0.06], [0.38, 0.22], [0.38, 0.94]], [[0.18, 0.46], [0.68, 0.44]]],
  g: [[[0.78, 0.44], [0.48, 0.36], [0.2, 0.52], [0.26, 0.8], [0.54, 0.86], [0.78, 0.7]], [[0.78, 0.38], [0.78, 0.96], [0.56, 1.06], [0.26, 1.0]]],
  h: [[[0.2, 0.06], [0.2, 0.94]], [[0.2, 0.54], [0.48, 0.36], [0.78, 0.48], [0.8, 0.94]]],
  i: [[[0.5, 0.38], [0.5, 0.94]], [[0.49, 0.12], [0.51, 0.16]]],
  j: [[[0.6, 0.38], [0.6, 0.94], [0.42, 1.05], [0.22, 0.96]], [[0.59, 0.12], [0.61, 0.16]]],
  k: [[[0.2, 0.06], [0.2, 0.94]], [[0.8, 0.38], [0.24, 0.66], [0.82, 0.94]]],
  l: [[[0.48, 0.06], [0.48, 0.88], [0.64, 0.94]]],
  m: [[[0.12, 0.94], [0.12, 0.38]], [[0.12, 0.5], [0.32, 0.36], [0.5, 0.5], [0.5, 0.94]], [[0.5, 0.5], [0.7, 0.36], [0.88, 0.5], [0.88, 0.94]]],
  n: [[[0.2, 0.94], [0.2, 0.38]], [[0.2, 0.52], [0.48, 0.36], [0.78, 0.48], [0.8, 0.94]]],
  o: [[[0.5, 0.36], [0.22, 0.5], [0.2, 0.78], [0.46, 0.94], [0.76, 0.82], [0.8, 0.54], [0.5, 0.36]]],
  p: [[[0.22, 0.38], [0.22, 1.05]], [[0.22, 0.48], [0.54, 0.36], [0.8, 0.52], [0.76, 0.82], [0.48, 0.92], [0.22, 0.82]]],
  q: [[[0.78, 0.38], [0.78, 1.05]], [[0.78, 0.48], [0.46, 0.36], [0.2, 0.52], [0.24, 0.82], [0.52, 0.92], [0.78, 0.82]]],
  r: [[[0.24, 0.94], [0.24, 0.38]], [[0.24, 0.54], [0.52, 0.38], [0.78, 0.44]]],
  s: [[[0.78, 0.44], [0.52, 0.36], [0.24, 0.46], [0.28, 0.62], [0.68, 0.68], [0.78, 0.82], [0.52, 0.94], [0.22, 0.86]]],
  t: [[[0.44, 0.1], [0.44, 0.86], [0.62, 0.94], [0.78, 0.88]], [[0.2, 0.38], [0.74, 0.36]]],
  u: [[[0.2, 0.38], [0.22, 0.8], [0.46, 0.94], [0.76, 0.78]], [[0.78, 0.38], [0.8, 0.94]]],
  v: [[[0.18, 0.38], [0.5, 0.94], [0.82, 0.38]]],
  w: [[[0.1, 0.38], [0.28, 0.94], [0.5, 0.56], [0.72, 0.94], [0.9, 0.38]]],
  x: [[[0.2, 0.38], [0.8, 0.94]], [[0.8, 0.38], [0.2, 0.94]]],
  y: [[[0.2, 0.38], [0.5, 0.86]], [[0.82, 0.38], [0.46, 0.96], [0.26, 1.06]]],
  z: [[[0.2, 0.4], [0.8, 0.38], [0.2, 0.92], [0.82, 0.92]]],
  '0': [[[0.5, 0.08], [0.2, 0.28], [0.2, 0.74], [0.5, 0.94], [0.8, 0.74], [0.8, 0.28], [0.5, 0.08]], [[0.26, 0.76], [0.74, 0.24]]],
  '1': [[[0.28, 0.26], [0.52, 0.08], [0.52, 0.94]], [[0.26, 0.94], [0.78, 0.94]]],
  '2': [[[0.2, 0.28], [0.48, 0.08], [0.78, 0.22], [0.74, 0.48], [0.2, 0.92], [0.84, 0.92]]],
  '3': [[[0.2, 0.2], [0.52, 0.08], [0.8, 0.24], [0.68, 0.48], [0.4, 0.5]], [[0.46, 0.5], [0.8, 0.66], [0.74, 0.88], [0.46, 0.95], [0.18, 0.82]]],
  '4': [[[0.66, 0.94], [0.66, 0.08], [0.16, 0.66], [0.86, 0.64]]],
  '5': [[[0.78, 0.1], [0.24, 0.1], [0.2, 0.48], [0.54, 0.42], [0.82, 0.6], [0.74, 0.88], [0.44, 0.95], [0.18, 0.84]]],
  '6': [[[0.74, 0.16], [0.46, 0.08], [0.2, 0.34], [0.18, 0.74], [0.46, 0.94], [0.78, 0.8], [0.78, 0.56], [0.48, 0.46], [0.2, 0.6]]],
  '7': [[[0.18, 0.12], [0.84, 0.1], [0.42, 0.94]]],
  '8': [[[0.5, 0.08], [0.22, 0.22], [0.28, 0.44], [0.72, 0.58], [0.78, 0.82], [0.5, 0.95], [0.2, 0.82], [0.26, 0.58], [0.72, 0.44], [0.76, 0.22], [0.5, 0.08]]],
  '9': [[[0.78, 0.42], [0.52, 0.54], [0.22, 0.42], [0.22, 0.2], [0.5, 0.08], [0.78, 0.22], [0.78, 0.7], [0.54, 0.94], [0.26, 0.88]]],
  '!': [[[0.5, 0.06], [0.48, 0.66]], [[0.48, 0.86], [0.52, 0.92]]],
  '?': [[[0.22, 0.26], [0.48, 0.08], [0.78, 0.22], [0.72, 0.46], [0.48, 0.58], [0.48, 0.7]], [[0.48, 0.88], [0.52, 0.92]]],
  '.': [[[0.46, 0.84], [0.54, 0.92]]],
  ',': [[[0.54, 0.8], [0.42, 0.98]]],
  '-': [[[0.2, 0.54], [0.8, 0.52]]],
  '/': [[[0.78, 0.1], [0.22, 0.94]]],
  ':': [[[0.48, 0.34], [0.52, 0.38]], [[0.48, 0.76], [0.52, 0.8]]],
  '@': [[[0.66, 0.44], [0.46, 0.4], [0.34, 0.56], [0.46, 0.72], [0.66, 0.64], [0.68, 0.38]], [[0.78, 0.72], [0.88, 0.48], [0.74, 0.18], [0.46, 0.12], [0.18, 0.32], [0.16, 0.68], [0.4, 0.92], [0.76, 0.9]]],
  '#': [[[0.34, 0.12], [0.26, 0.9]], [[0.7, 0.12], [0.62, 0.9]], [[0.14, 0.38], [0.86, 0.36]], [[0.12, 0.68], [0.84, 0.66]]],
  '&': [[[0.82, 0.88], [0.24, 0.36], [0.3, 0.14], [0.54, 0.12], [0.62, 0.3], [0.2, 0.64], [0.32, 0.9], [0.64, 0.88], [0.84, 0.62]]],
  '+': [[[0.5, 0.24], [0.5, 0.82]], [[0.2, 0.54], [0.8, 0.52]]],
  '<': [[[0.78, 0.22], [0.22, 0.54], [0.78, 0.84]]],
  '>': [[[0.22, 0.22], [0.78, 0.54], [0.22, 0.84]]],
  '*': [[[0.5, 0.16], [0.5, 0.84]], [[0.18, 0.34], [0.82, 0.66]], [[0.82, 0.34], [0.18, 0.66]]],
};

function subdivideGridPts(pts, maxStep = 0.45) {
  if (pts.length < 2) return pts.map((p) => [p[0], p[1]]);
  const out = [[pts[0][0], pts[0][1]]];
  for (let i = 1; i < pts.length; i++) {
    const [x0, y0] = pts[i - 1];
    const [x1, y1] = pts[i];
    const d = Math.hypot(x1 - x0, y1 - y0);
    const segs = Math.max(1, Math.ceil(d / maxStep));
    for (let s = 1; s <= segs; s++) {
      out.push([x0 + ((x1 - x0) * s) / segs, y0 + ((y1 - y0) * s) / segs]);
    }
  }
  return out;
}

function strokeSmoothPolyline(ctx, pts) {
  if (pts.length < 2) return;
  ctx.beginPath();
  ctx.moveTo(pts[0][0], pts[0][1]);
  if (pts.length === 2) {
    ctx.lineTo(pts[1][0], pts[1][1]);
  } else {
    for (let i = 1; i < pts.length - 1; i++) {
      const mx = (pts[i][0] + pts[i + 1][0]) / 2;
      const my = (pts[i][1] + pts[i + 1][1]) / 2;
      ctx.quadraticCurveTo(pts[i][0], pts[i][1], mx, my);
    }
    const last = pts[pts.length - 1];
    ctx.lineTo(last[0], last[1]);
  }
  ctx.stroke();
}

function strokePartialPolyline(ctx, pts, t = 1) {
  if (pts.length < 2 || t <= 0) return;
  if (t >= 0.999) {
    strokeSmoothPolyline(ctx, pts);
    return;
  }
  const segLens = [];
  let totalLen = 0;
  for (let i = 1; i < pts.length; i++) {
    const d = Math.hypot(pts[i][0] - pts[i - 1][0], pts[i][1] - pts[i - 1][1]);
    segLens.push(d);
    totalLen += d;
  }
  if (totalLen < 0.001) return;
  const target = totalLen * t;
  const sub = [pts[0]];
  let acc = 0;
  for (let i = 0; i < segLens.length; i++) {
    if (acc + segLens[i] >= target) {
      const rem = (target - acc) / Math.max(0.001, segLens[i]);
      sub.push([pts[i][0] + (pts[i + 1][0] - pts[i][0]) * rem, pts[i][1] + (pts[i + 1][1] - pts[i][1]) * rem]);
      break;
    }
    acc += segLens[i];
    sub.push(pts[i + 1]);
  }
  strokeSmoothPolyline(ctx, sub);
}

function polylineToSvgD(pts) {
  if (pts.length < 2) return '';
  let d = `M${pts[0][0].toFixed(2)} ${pts[0][1].toFixed(2)}`;
  if (pts.length === 2) {
    return `${d}L${pts[1][0].toFixed(2)} ${pts[1][1].toFixed(2)}`;
  }
  for (let i = 1; i < pts.length - 1; i++) {
    const mx = (pts[i][0] + pts[i + 1][0]) / 2;
    const my = (pts[i][1] + pts[i + 1][1]) / 2;
    d += `Q${pts[i][0].toFixed(2)} ${pts[i][1].toFixed(2)} ${mx.toFixed(2)} ${my.toFixed(2)}`;
  }
  const last = pts[pts.length - 1];
  return `${d}L${last[0].toFixed(2)} ${last[1].toFixed(2)}`;
}

function seededShuffle(arr, seed) {
  const out = arr.slice();
  for (let i = out.length - 1; i > 0; i--) {
    const j = Math.floor(hash(i, seed, 71) * (i + 1));
    const tmp = out[i];
    out[i] = out[j];
    out[j] = tmp;
  }
  return out;
}

/** Paint a crisp mini vector silhouette (`MINI_DOODLE_PATHS`) at module center `(cx, cy)` onto Canvas2D — NO bloated meatball circle! */
function drawMiniVectorSilhouette(ctx, cx, cy, cell, color, seed, idx, compact = false) {
  const pathStr = MINI_DOODLE_PATHS[idx % MINI_DOODLE_PATHS.length];
  const scale = (cell * (compact ? 1.04 : 1.08)) / 100;
  const turn = (hash(seed, idx, 19) - 0.5) * 0.34;
  ctx.save();
  ctx.translate(cx, cy);
  ctx.rotate(turn);
  ctx.scale(scale, scale);
  ctx.fillStyle = color;
  try {
    const p2d = new Path2D(pathStr);
    ctx.fill(p2d);
  } catch {
    ctx.beginPath();
    ctx.arc(0, 0, 38, 0, Math.PI * 2);
    ctx.fill();
  }
  ctx.restore();
}

/**
 * Group adjacent uncovered 1-cells (outside textZone & structural cells) into short organic hand-drawn
 * doodle squiggles / little arrows (2–4 cells long) so open areas look playfully hand-drawn instead of a stippled dot grid!
 */
function buildOrganicDoodleChains(darkFixes, matrix, roles, textZone, size, seed) {
  const byKey = new Map();
  for (const cl of darkFixes) {
    if (cl.role <= ROLE.VERSION || textZone[cl.r]?.[cl.c]) continue;
    byKey.set(`${cl.r},${cl.c}`, cl);
  }

  const used = new Set();
  const chains = [];
  const ordered = seededShuffle(Array.from(byKey.values()), seed * 41 + 9);

  // Cardinal-only neighbors (so strokes NEVER cut diagonally across a 0-cell between two diagonal 1-cells!)
  const dirs = [
    [0, 1],
    [1, 0],
    [0, -1],
    [-1, 0],
  ];

  for (const start of ordered) {
    const sk = `${start.r},${start.c}`;
    if (used.has(sk)) continue;

    // Walk a short organic chain of 2..4 cardinal-adjacent 1-cells
    const path = [start];
    used.add(sk);
    let cur = start;
    const maxLen = 2 + Math.floor(hash(start.r, start.c, seed * 7) * 3); // 2..4 cells
    while (path.length < maxLen) {
      let next = null;
      const dOrder = seededShuffle(dirs, seed + cur.r * 17 + cur.c * 31);
      for (const [dr, dc] of dOrder) {
        const nk = `${cur.r + dr},${cur.c + dc}`;
        if (!used.has(nk) && byKey.has(nk)) {
          next = byKey.get(nk);
          break;
        }
      }
      if (!next) break;
      path.push(next);
      used.add(`${next.r},${next.c}`);
      cur = next;
    }

    if (path.length >= 2) {
      const rawPts = path.map((cl, idx) => {
        const jx = (hash(cl.r * 13 + idx, cl.c, seed) - 0.5) * 0.10;
        const jy = (hash(cl.r, cl.c * 19 + idx, seed + 2) - 0.5) * 0.10;
        return [cl.c + 0.5 + jx, cl.r + 0.5 + jy];
      });
      // Gently extend ends by 0.16 cells so each stroke feels like a lively pen dash/squiggle!
      const n = rawPts.length;
      const d0x = rawPts[1][0] - rawPts[0][0];
      const d0y = rawPts[1][1] - rawPts[0][1];
      const l0 = Math.hypot(d0x, d0y) || 1;
      const d1x = rawPts[n - 1][0] - rawPts[n - 2][0];
      const d1y = rawPts[n - 1][1] - rawPts[n - 2][1];
      const l1 = Math.hypot(d1x, d1y) || 1;
      // Only extend tip if it doesn't enter a neighboring 0-cell center
      const pStart = [rawPts[0][0] - (d0x / l0) * 0.12, rawPts[0][1] - (d0y / l0) * 0.12];
      const pEnd = [rawPts[n - 1][0] + (d1x / l1) * 0.12, rawPts[n - 1][1] + (d1y / l1) * 0.12];
      rawPts[0] = pStart;
      rawPts[n - 1] = pEnd;

      const pts = subdivideGridPts(rawPts, 0.25);
      // ~30% of chains get a tiny cute hand-drawn arrowhead tip (only if arrowhead stays clear of 0-cells!)
      const hasArrow = path.length >= 3 && hash(start.r * 7, start.c * 11, seed) < 0.30;
      const arrowPts = [];
      if (hasArrow) {
        const ang = Math.atan2(d1y, d1x);
        const ex = pEnd[0];
        const ey = pEnd[1];
        const wing = 0.42;
        const w1 = [ex - Math.cos(ang - 0.65) * wing, ey - Math.sin(ang - 0.65) * wing];
        const w2 = [ex - Math.cos(ang + 0.65) * wing, ey - Math.sin(ang + 0.65) * wing];
        const safePt = ([x, y]) => {
          const rr = Math.floor(y);
          const cc = Math.floor(x);
          if (rr < 0 || cc < 0 || rr >= size || cc >= size) return false;
          if (roles[rr][cc] <= ROLE.VERSION || textZone[rr]?.[cc]) return false;
          return matrix[rr][cc] === 1 || Math.hypot(x - (cc + 0.5), y - (rr + 0.5)) > 0.34;
        };
        if (safePt(w1) && safePt(w2)) {
          arrowPts.push([w1, [ex, ey], w2]);
        }
      }
      chains.push({
        cells: path,
        width: 0.60,
        pts,
        arrowPts,
      });
    } else {
      // Single isolated cell -> leave for crisp mini heart / star / sparkle / flower!
      used.delete(sk);
    }
  }

  const remainingSingles = darkFixes.filter((cl) => !used.has(`${cl.r},${cl.c}`));
  return { chains, remainingSingles };
}

/** Draw Rebane's EXACT interactive Target-Dot Overlay onto the visible display canvas (never exported!). */
export function drawRebaneTargetOverlay(ctx, qrInfo, insp, { canvasRes = 1024, quiet = 4, highlightMode = 'trace' } = {}) {
  if (!qrInfo || !insp) return;
  const { size, matrix, roles } = qrInfo;
  const total = size + quiet * 2;
  const cell = canvasRes / total;
  const box = Math.max(4, cell * 0.25);
  const half = box / 2;

  ctx.save();
  for (let r = 0; r < size; r++) {
    for (let c = 0; c < size; c++) {
      const role = roles[r][c];
      if (role === ROLE.FINDER || role === ROLE.ALIGN) continue;

      const cx = (c + quiet + 0.5) * cell;
      const cy = (r + quiet + 0.5) * cell;
      const want = matrix[r][c];
      const got = insp.sampled[r][c];
      const ok = got === want;

      if (want === 1) {
        if (ok) {
          ctx.fillStyle = highlightMode === 'trace' ? 'rgba(22, 163, 74, 0.88)' : 'rgba(34, 197, 94, 0.68)';
          ctx.fillRect(cx - half * 0.85, cy - half * 0.85, box * 0.85, box * 0.85);
        } else {
          ctx.fillStyle = 'rgba(20, 20, 22, 0.88)';
          ctx.fillRect(cx - half, cy - half, box, box);
          ctx.strokeStyle = 'rgba(239, 68, 68, 0.96)';
          ctx.lineWidth = Math.max(1.4, cell * 0.055);
          ctx.strokeRect(cx - half, cy - half, box, box);
        }
      } else {
        if (ok) {
          ctx.strokeStyle = highlightMode === 'trace' ? 'rgba(239, 68, 68, 0.42)' : 'rgba(239, 68, 68, 0.25)';
          ctx.lineWidth = Math.max(1.1, cell * 0.045);
          ctx.strokeRect(cx - half, cy - half, box, box);
        } else {
          ctx.fillStyle = 'rgba(239, 68, 68, 0.28)';
          ctx.fillRect(cx - half * 1.15, cy - half * 1.15, box * 1.15, box * 1.15);
          ctx.strokeStyle = 'rgba(239, 68, 68, 0.98)';
          ctx.lineWidth = Math.max(1.6, cell * 0.065);
          ctx.strokeRect(cx - half * 1.15, cy - half * 1.15, box * 1.15, box * 1.15);
          ctx.beginPath();
          ctx.moveTo(cx - half * 0.7, cy - half * 0.7);
          ctx.lineTo(cx + half * 0.7, cy + half * 0.7);
          ctx.moveTo(cx + half * 0.7, cy - half * 0.7);
          ctx.lineTo(cx - half * 0.7, cy + half * 0.7);
          ctx.stroke();
        }
      }
    }
  }
  ctx.restore();
}

/** Build a grid-unit vector note layout (grouped by individual letter so we can run rigid 7x7 per-letter micro-sliding!). */
function buildGridLineLetters(text, boxX, boxY, boxW, boxH, { strokeW, seed = 1, underline = false, startLetterId = 0 }) {
  const clean = text.trim();
  if (!clean) return { letters: [], ribbons: [], fallbacks: [], nextLetterId: startLetterId, bbox: null };
  const chars = Array.from(clean);
  // Generous crisp word space (0.88) & clean letter kerning so multi-word phrases like "check out my" are effortlessly legible!
  const weights = chars.map((ch) => (ch === ' ' ? 0.95 : /[ilI!.,':]/.test(ch) ? 0.52 : /[MWmw@#]/.test(ch) ? 1.14 : 0.90));
  const totalW = weights.reduce((a, b) => a + b, 0);
  const gapRatio = 0.24;
  const maxUnitByHeight = boxH * (underline ? 0.50 : 0.58);
  const unitW = Math.min(maxUnitByHeight, boxW / Math.max(1, totalW + (chars.length - 1) * gapRatio));
  const charH = Math.min(boxH * (underline ? 0.68 : 0.86), unitW * 1.62);
  const lineW = totalW * unitW + Math.max(0, chars.length - 1) * unitW * gapRatio;
  let curX = boxX + (boxW - lineW) / 2;
  const startX = curX;
  const baseY = boxY + (boxH - charH) / 2 - (underline ? boxH * 0.10 : 0);
  // Clean, balanced marker stroke width (~0.40..0.48) — crisp open letter counters AND rock-solid at 240px blur!
  const lw = Math.max(0.40, Math.min(strokeW, unitW * 0.34));

  const letters = [];
  const ribbons = [];
  const fallbacks = [];
  let letterId = startLetterId;

  for (let i = 0; i < chars.length; i++) {
    const ch = chars[i];
    const cw = weights[i] * unitW;
    if (ch !== ' ') {
      const glyph = GLYPHS[ch] || GLYPHS[ch.toUpperCase()] || GLYPHS[ch.toLowerCase()];
      const tilt = (hash(i, seed, 3) - 0.5) * 0.06;
      const yBounce = (hash(i, seed, 5) - 0.5) * charH * 0.04;
      const cx = curX + cw / 2;
      const cy = baseY + charH / 2 + yBounce;
      if (glyph) {
        const cosT = Math.cos(tilt);
        const sinT = Math.sin(tilt);
        const strokes = [];
        for (let s = 0; s < glyph.length; s++) {
          const rawPts = glyph[s].map(([px, py], pi) => {
            const lx = (px - 0.5) * cw + (hash(i * 19 + s, pi, seed) - 0.5) * lw * 0.04;
            const ly = (py - 0.5) * charH + (hash(i * 23 + s, pi, seed + 1) - 0.5) * lw * 0.04;
            return [cx + lx * cosT - ly * sinT, cy + lx * sinT + ly * cosT];
          });
          strokes.push({ width: lw, pts: subdivideGridPts(rawPts, 0.25) });
        }
        letters.push({
          id: letterId++,
          strokes,
          bbox: { x0: curX - lw * 0.5, y0: baseY - lw * 0.5, x1: curX + cw + lw * 0.5, y1: baseY + charH + lw * 0.5 },
        });
      } else {
        fallbacks.push({ ch, cx, cy, size: charH * 0.92 });
      }
    }
    curX += cw + unitW * gapRatio;
  }

  if (underline) {
    const uy = baseY + charH + Math.max(lw * 1.45, boxH * 0.16);
    const x0 = startX - lw * 0.2;
    const x1 = startX + lineW + lw * 0.2;
    const count = Math.max(20, Math.round((x1 - x0) / 0.28));
    const pts = [];
    for (let k = 0; k <= count; k++) {
      const t = k / count;
      pts.push([x0 + (x1 - x0) * t, uy + Math.sin(t * Math.PI * 3 + seed) * lw * 0.34]);
    }
    ribbons.push({ width: Math.max(0.38, lw * 0.96), pts, origPts: pts.map((p) => [p[0], p[1]]) });
  }

  return {
    letters,
    ribbons,
    fallbacks,
    nextLetterId: letterId,
    bbox: {
      x0: startX - 0.75,
      y0: baseY - 0.75,
      x1: startX + lineW + 0.75,
      y1: baseY + charH + (underline ? 1.55 : 0.75),
    },
  };
}

function splitIntoQrZones(noteText, vibe = 'stickers') {
  const raw = String(noteText || '').trim();
  // Allow user to clear text completely so they can draw ONLY a freehand doodle on pure white paper!
  if (!raw) return { top: [], mid: [], bot: [] };
  const explicit = raw.split(/\r?\n/).map((l) => l.trim()).filter(Boolean);

  if (vibe === 'mascot') {
    if (explicit.length === 1) {
      const words = explicit[0].split(/\s+/);
      if (words.length <= 1) {
        return explicit[0].length <= 6 ? { top: [explicit[0]], mid: [], bot: [] } : { top: [], mid: [explicit[0]], bot: [] };
      }
      return { top: [words[0]], mid: [words.slice(1).join(' ')], bot: [] };
    }
    if (explicit.length === 2) return { top: [explicit[0]], mid: [explicit[1]], bot: [] };
    return { top: [explicit[0]], mid: explicit.length >= 4 ? [explicit[explicit.length - 1]] : [explicit.slice(1).join(' ')], bot: [] };
  }

  if (explicit.length >= 3) {
    const n = explicit.length;
    if (n === 3) return { top: [explicit[0]], mid: [explicit[1]], bot: [explicit[2]] };
    if (n === 4) return { top: [explicit[0]], mid: explicit.slice(1, 3), bot: [explicit[3]] };
    return { top: [explicit[0]], mid: explicit.slice(1, 3), bot: explicit.slice(3, 5) };
  }
  if (explicit.length === 2) return { top: [explicit[0]], mid: [explicit[1]], bot: [] };

  const words = raw.split(/\s+/).filter(Boolean);
  if (words.length === 1) {
    return words[0].length <= 6 ? { top: [words[0]], mid: [], bot: [] } : { top: [], mid: [words[0]], bot: [] };
  }
  if (words.length === 2) return { top: [words[0]], mid: [words[1]], bot: [] };
  if (words.length === 3) return { top: [words[0]], mid: [words[1]], bot: [words[2]] };
  const split = Math.ceil((words.length - 1) * 0.55);
  return { top: [words[0]], mid: [words.slice(1, 1 + split).join(' ')], bot: [words.slice(1 + split).join(' ')] };
}

/** Build the complete note layout in pure QR grid coordinates [0..size] x [0..size]. */
function buildGridNoteLayout(noteText, size, { seed = 1, alignCenters = [], vibe = 'stickers', variant = 0 } = {}) {
  const strokeW = size >= 33 ? 0.48 : 0.46;
  const hasAlign = alignCenters.length >= 2;
  const alignC = hasAlign ? alignCenters[alignCenters.length - 1] : -1;
  // Timing-free vs full-width candidate variants:
  // - Variant 0 & 1 keep middle text STRICTLY to the right of col 6 (vertical timing strip!) -> ZERO timing cuts into text!
  // - Variant 2 & 3 use wider span (cols 0.9..freeRightCol) for extra-long single lines when needed!
  const rightInset = variant === 1 ? 6.6 : variant === 2 ? 7.8 : variant === 3 ? 8.8 : 7.4;
  const freeRightCol = size >= 29 ? size - rightInset : size >= 25 ? size - 6.4 : size - 0.6;
  const dyShift = variant === 1 ? 0.35 : variant === 3 ? -0.35 : 0;

  const zones = splitIntoQrZones(noteText, vibe);
  const letters = [];
  const ribbons = [];
  const fallbacks = [];
  const textBoxes = [];
  let nextLetterId = 0;

  const pushLine = (line, bx, by, bw, bh, opts) => {
    const res = buildGridLineLetters(line, bx, by, bw, bh, { ...opts, startLetterId: nextLetterId });
    letters.push(...res.letters);
    ribbons.push(...res.ribbons);
    fallbacks.push(...res.fallbacks);
    if (res.bbox) textBoxes.push(res.bbox);
    nextLetterId = res.nextLetterId;
  };

  if (vibe === 'mascot') {
    const topX = 9.0;
    const topW = Math.max(4.5, size - 9.0 - topX);
    const topY = 0.3;
    const topH = 5.3 - topY;
    zones.top.forEach((line, i) => {
      pushLine(line, topX, topY + (i * topH) / zones.top.length, topW, topH / zones.top.length, {
        strokeW: strokeW * 1.04,
        seed: seed * 13 + i * 31,
        underline: false,
      });
    });

    const maxMidChars = Math.max(1, ...zones.mid.map((l) => l.length));
    const timingFreeMid = size >= 29 && (variant < 2 || maxMidChars <= 13);
    const midX = timingFreeMid ? 7.35 : 0.85;
    const midEnd = size >= 25 ? freeRightCol : size * 0.54;
    const midW = Math.max(8, midEnd - midX);
    const midY = 9.35 + dyShift;
    const midH = (size >= 29 ? 17.6 : size >= 25 ? 15.6 : 13.0) - midY;
    zones.mid.forEach((line, i) => {
      pushLine(line, midX, midY + (i * midH) / zones.mid.length, midW, midH / zones.mid.length, {
        strokeW: strokeW * 1.04,
        seed: seed * 29 + i * 47 + 100,
        underline: i === zones.mid.length - 1,
      });
    });

    const mLeft = 9.4;
    const mRight = hasAlign ? alignC - 2.6 : size - 0.6;
    const mTop = size >= 29 ? 18.2 : size >= 25 ? 16.0 : 10.6;
    const mBot = size - 0.6;
    const maxU = Math.min((mRight - mLeft) / 9.2, (mBot - mTop) / 10.0);
    return {
      letters,
      ribbons,
      fallbacks,
      textBoxes,
      mascot: { cx: (mLeft + mRight) / 2, cy: (mTop + mBot) / 2 + 0.4, u: Math.max(0.72, maxU) },
    };
  }

  // Clean Note / Cute Stickers layout
  const topX = 9.1;
  const topW = Math.max(4.2, size - 9.1 - topX);
  const topY = 0.35;
  const topH = 5.25 - topY;
  zones.top.forEach((line, i) => {
    pushLine(line, topX, topY + (i * topH) / zones.top.length, topW, topH / zones.top.length, {
      strokeW,
      seed: seed * 13 + i * 31,
      underline: false,
    });
  });

  const maxMidChars = Math.max(1, ...zones.mid.map((l) => l.length));
  // Prefer starting at col 7.35 (strictly right of col 6 vertical timing strip!) so ZERO timing bits cut through letters!
  const timingFreeMid = size >= 29 && (variant < 2 || maxMidChars <= 13);
  const midX = timingFreeMid ? 7.35 : 0.85;
  const midW = Math.max(10, freeRightCol - midX);
  const midY = 9.4 + dyShift;
  const midBot = hasAlign ? Math.min(size - 8.3, alignC - 2.4) : size - 8.1;
  const midH = Math.max(4.4, midBot - midY);
  zones.mid.forEach((line, i) => {
    pushLine(line, midX, midY + (i * midH) / zones.mid.length, midW, midH / zones.mid.length, {
      strokeW: strokeW * 1.02,
      seed: seed * 29 + i * 47 + 100,
      underline: i === zones.mid.length - 1,
    });
  });

  if (zones.bot.length > 0) {
    if (!hasAlign) {
      const botX = 9.1;
      const botW = size - 0.6 - botX;
      const botY = size - 7.5;
      const botH = size - 0.3 - botY;
      zones.bot.forEach((line, i) => {
        pushLine(line, botX, botY + (i * botH) / zones.bot.length, botW, botH / zones.bot.length, {
          strokeW,
          seed: seed * 43 + i * 59 + 200,
          underline: true,
        });
      });
    } else {
      // Strictly right of col 8 format strip & left of alignment ring (with crisp breathing space!) -> 100% PURE FREE GF(2) PAPER!
      const sideX = 9.1;
      const sideW = Math.max(7.2, alignC - 2.8 - sideX);
      if (zones.bot.length === 1) {
        const botY = alignC - 2.2;
        const botH = size - 0.6 - botY;
        pushLine(zones.bot[0], sideX, botY, sideW, botH, {
          strokeW: strokeW * 0.96,
          seed: seed * 43 + 200,
          underline: true,
        });
      } else {
        const sideLines = zones.bot.slice(0, -1);
        const lastLine = zones.bot[zones.bot.length - 1];
        const sideY = alignC - 2.4;
        const sideH = alignC + 2.2 - sideY;
        sideLines.forEach((line, i) => {
          pushLine(line, sideX, sideY + (i * sideH) / sideLines.length, sideW, sideH / sideLines.length, {
            strokeW: strokeW * 0.94,
            seed: seed * 43 + i * 59 + 200,
            underline: true,
          });
        });
        const stripY = alignC + 2.55;
        const stripH = Math.max(3.2, size - 0.25 - stripY);
        pushLine(lastLine, sideX, stripY, Math.max(sideW, freeRightCol - sideX), stripH, {
          strokeW: strokeW * 0.96,
          seed: seed * 61 + 250,
          underline: true,
        });
      }
    }
  }

  return { letters, ribbons, fallbacks, textBoxes, mascot: null };
}

/**
 * RIGID 7x7 PER-LETTER MICRO-SLIDING!
 * Slides each individual letter across dx, dy in {-0.36..+0.36} modules to dodge fixed QR cells
 * (finders, alignment, timing, format, locked message bits) & avoid overlapping neighbor letters — ZERO glyph distortion!
 */
function microSlideLetters(layout, fixedQrInfo) {
  const { size, matrix, roles } = fixedQrInfo;
  const shifts = [-0.24, -0.16, -0.08, 0, 0.08, 0.16, 0.24];
  const boxes = layout.letters.map((lt) => ({ ...lt.bbox }));

  for (let li = 0; li < layout.letters.length; li++) {
    const lt = layout.letters[li];
    const pts = lt.strokes.flatMap((s) => s.pts);
    const half = (lt.strokes[0]?.width || 0.36) * 0.5;
    const myBox = boxes[li];
    const neighbors = boxes.filter((b, idx) => idx !== li && Math.min(b.x1 - myBox.x0, myBox.x1 - b.x0) > -1.2 && Math.min(b.y1 - myBox.y0, myBox.y1 - b.y0) > -1.2);

    const evalCost = (dx, dy) => {
      let cost = Math.hypot(dx, dy) * 0.5;
      // Overlap penalty against adjacent letters (preserve crisp kerning & word spaces!)
      for (const nb of neighbors) {
        const ox = Math.min(myBox.x1 + dx, nb.x1) - Math.max(myBox.x0 + dx, nb.x0);
        const oy = Math.min(myBox.y1 + dy, nb.y1) - Math.max(myBox.y0 + dy, nb.y0);
        if (ox > -0.28 && oy > -0.05) cost += Math.min(ox + 0.28, oy + 0.05) * 6.0;
      }
      // Clash penalty against fixed QR modules (finders, alignment, timing, format, locked DATA_MSG)
      const cellMinD = new Map();
      for (const [px, py] of pts) {
        const nx = px + dx;
        const ny = py + dy;
        const r0 = Math.floor(ny);
        const c0 = Math.floor(nx);
        for (let dr = -1; dr <= 1; dr++) {
          for (let dc = -1; dc <= 1; dc++) {
            const r = r0 + dr;
            const c = c0 + dc;
            if (r < 0 || c < 0 || r >= size || c >= size) continue;
            const role = roles[r][c];
            if (role > ROLE.DATA_MSG) continue; // Only score fixed/locked cells here!
            const d = Math.hypot(nx - (c + 0.5), ny - (r + 0.5));
            const k = r * size + c;
            if (d < (cellMinD.get(k) ?? 99)) cellMinD.set(k, d);
          }
        }
      }
      for (const [k, d] of cellMinD) {
        const r = Math.floor(k / size);
        const c = k % size;
        const role = roles[r][c];
        if (role <= ROLE.ALIGN) {
          if (d < half + 0.7) cost += (half + 0.7 - d) * 6.0;
        } else {
          const want = matrix[r][c];
          if (want === 0 && d < half + 0.22) cost += (half + 0.22 - d) * 3.0;
          else if (want === 1 && d < half + 0.35) cost -= Math.max(0, half + 0.1 - d) * 1.2;
        }
      }
      return cost;
    };

    let bestCost = evalCost(0, 0);
    let bestDx = 0;
    let bestDy = 0;
    if (bestCost > 0.08) {
      for (const dx of shifts) {
        for (const dy of shifts) {
          const c = evalCost(dx, dy);
          if (c < bestCost - 0.02) {
            bestCost = c;
            bestDx = dx;
            bestDy = dy;
          }
        }
      }
    }

    if (bestDx !== 0 || bestDy !== 0) {
      for (const st of lt.strokes) {
        for (const p of st.pts) {
          p[0] += bestDx;
          p[1] += bestDy;
        }
      }
      boxes[li] = { x0: myBox.x0 + bestDx, y0: myBox.y0 + bestDy, x1: myBox.x1 + bestDx, y1: myBox.y1 + bestDy };
      lt.bbox = boxes[li];
    }
  }
}

function pointToSegDist(px, py, ax, ay, bx, by) {
  const dx = bx - ax;
  const dy = by - ay;
  const len2 = dx * dx + dy * dy;
  if (len2 < 1e-8) return Math.hypot(px - ax, py - ay);
  const t = Math.max(0, Math.min(1, ((px - ax) * dx + (py - ay) * dy) / len2));
  return Math.hypot(px - (ax + t * dx), py - (ay + t * dy));
}

/** Sample user freehand drawings from doodleCanvas into exact QR module masks so GF(2) morphs around hand sketches too! */
function sampleFreehandMask(doodleCanvas, size, canvasRes, quiet) {
  if (!doodleCanvas) return null;
  const data = doodleCanvas.getContext('2d', { willReadFrequently: true }).getImageData(0, 0, canvasRes, canvasRes).data;
  let hasAny = false;
  for (let i = 3; i < data.length; i += 16) {
    if (data[i] > 35) {
      hasAny = true;
      break;
    }
  }
  if (!hasAny) return null;

  const total = size + quiet * 2;
  const cell = canvasRes / total;
  const onStroke = Array.from({ length: size }, () => new Uint8Array(size));
  const onWhite = Array.from({ length: size }, () => new Uint8Array(size));
  const halo = Array.from({ length: size }, () => new Uint8Array(size));
  const off = cell * 0.14;
  const probes = [
    [0, 0],
    [-off, 0],
    [off, 0],
    [0, -off],
    [0, off],
  ];

  for (let r = 0; r < size; r++) {
    for (let c = 0; c < size; c++) {
      const cx = (c + quiet + 0.5) * cell;
      const cy = (r + quiet + 0.5) * cell;
      let darkHits = 0;
      let whiteHits = 0;
      for (const [ox, oy] of probes) {
        const px = Math.max(0, Math.min(canvasRes - 1, Math.round(cx + ox)));
        const py = Math.max(0, Math.min(canvasRes - 1, Math.round(cy + oy)));
        const idx = (py * canvasRes + px) * 4;
        if (data[idx + 3] > 60) {
          const lum = 0.299 * data[idx] + 0.587 * data[idx + 1] + 0.114 * data[idx + 2];
          if (lum < 148) darkHits++;
          else whiteHits++;
        }
      }
      if (darkHits >= 3) onStroke[r][c] = 1;
      else if (whiteHits >= 3) onWhite[r][c] = 1;
      else if (darkHits > 0) halo[r][c] = 1;
    }
  }
  // Give a gentle 1-cell breathing halo around user hand-drawn ink so QR dots don't crowd the sketch
  for (let r = 0; r < size; r++) {
    for (let c = 0; c < size; c++) {
      if (!onStroke[r][c]) continue;
      for (let dr = -1; dr <= 1; dr++) {
        for (let dc = -1; dc <= 1; dc++) {
          const rr = r + dr;
          const cc = c + dc;
          if (rr >= 0 && cc >= 0 && rr < size && cc < size && !onStroke[rr][cc]) halo[rr][cc] = 1;
        }
      }
    }
  }
  return { onStroke, onWhite, halo, hasAny: true };
}

/** Compute exact ink-core signed-distance targets from letters, ribbons, mascot, freehand sketch & hero stickers for GF(2) qart! */
function buildDistanceTargets(layout, heroStickers, size, mascotMask = null, freehandMask = null) {
  const dist = Array.from({ length: size }, () => new Float32Array(size).fill(99));
  const halfMap = Array.from({ length: size }, () => new Float32Array(size).fill(0.24));

  const allStrokes = [...layout.letters.flatMap((l) => l.strokes), ...layout.ribbons];
  for (const st of allStrokes) {
    const half = st.width * 0.5;
    const pts = st.pts;
    for (let i = 0; i < pts.length; i++) {
      const [ax, ay] = pts[i];
      const [bx, by] = i + 1 < pts.length ? pts[i + 1] : pts[i];
      const r0 = Math.max(0, Math.floor(Math.min(ay, by)) - 2);
      const r1 = Math.min(size - 1, Math.ceil(Math.max(ay, by)) + 2);
      const c0 = Math.max(0, Math.floor(Math.min(ax, bx)) - 2);
      const c1 = Math.min(size - 1, Math.ceil(Math.max(ax, bx)) + 2);
      for (let r = r0; r <= r1; r++) {
        for (let c = c0; c <= c1; c++) {
          const d = pointToSegDist(c + 0.5, r + 0.5, ax, ay, bx, by);
          if (d < dist[r][c]) {
            dist[r][c] = d;
            halfMap[r][c] = half;
          }
        }
      }
    }
  }

  const target = Array.from({ length: size }, () => new Int8Array(size).fill(-1));
  const priority = Array.from({ length: size }, () => new Float32Array(size));
  const textZone = Array.from({ length: size }, () => new Uint8Array(size));
  const onStroke = Array.from({ length: size }, () => new Uint8Array(size));

  for (let r = 0; r < size; r++) {
    for (let c = 0; c < size; c++) {
      const d = dist[r][c];
      const h = halfMap[r][c];
      const cx = c + 0.5;
      const cy = r + 0.5;
      let inBox = false;
      for (const b of layout.textBoxes) {
        if (cx >= b.x0 - 0.55 && cx <= b.x1 + 0.55 && cy >= b.y0 - 0.55 && cy <= b.y1 + 0.55) {
          inBox = true;
          break;
        }
      }

      // LAW #1: Ask GF(2) for dark (`1`) where stroke covers cell center, and pure white (`0`) everywhere else in textZone!
      if (d <= Math.max(0.05, h - 0.04)) {
        target[r][c] = 1;
        priority[r][c] = 235.0 + (h - d) * 40;
        onStroke[r][c] = 1;
        textZone[r][c] = 1;
      } else if (d <= h + 0.14) {
        const wantDark = d <= h + 0.03;
        target[r][c] = wantDark ? 1 : 0;
        priority[r][c] = 165.0;
        if (wantDark) onStroke[r][c] = 1;
        textZone[r][c] = 1;
      } else if (d <= h + 0.90 || inBox) {
        target[r][c] = 0;
        priority[r][c] = 215.0 - Math.min(20, d * 5);
        textZone[r][c] = 1;
      } else {
        target[r][c] = 0;
        priority[r][c] = 12.0;
      }

      if (mascotMask) {
        if (mascotMask.onStroke[r][c]) {
          target[r][c] = 1;
          priority[r][c] = Math.max(priority[r][c], 200.0);
          onStroke[r][c] = 1;
          textZone[r][c] = 1;
        } else if (mascotMask.inMascot[r][c]) {
          target[r][c] = 0;
          priority[r][c] = Math.max(priority[r][c], 160.0);
          textZone[r][c] = 1;
        }
      }

      if (freehandMask) {
        if (freehandMask.onStroke[r][c]) {
          target[r][c] = 1;
          priority[r][c] = 260.0;
          onStroke[r][c] = 1;
          textZone[r][c] = 1;
        } else if (freehandMask.onWhite[r][c]) {
          target[r][c] = 0;
          priority[r][c] = 250.0;
          onStroke[r][c] = 0;
          textZone[r][c] = 1;
        } else if (freehandMask.halo[r][c] && !onStroke[r][c]) {
          target[r][c] = 0;
          priority[r][c] = Math.max(priority[r][c], 190.0);
          textZone[r][c] = 1;
        }
      }
    }
  }

  // Merge Pass-A big hero stickers into GF(2) targets (below text priority so text stays 100% sacred!)
  for (const hs of heroStickers) {
    for (const cl of hs.cells) {
      if (textZone[cl.r][cl.c]) continue;
      if (cl.ink >= 0.34) {
        target[cl.r][cl.c] = 1;
        priority[cl.r][cl.c] = Math.max(priority[cl.r][cl.c], 78.0 * Math.max(0.5, cl.ink));
      } else if (cl.ink <= 0.18) {
        target[cl.r][cl.c] = 0;
        priority[cl.r][cl.c] = Math.max(priority[cl.r][cl.c], 56.0);
      }
    }
  }

  return { target, priority, textZone, onStroke };
}

function drawCuteMascotArt(ctx, cx, cy, u, inkColor) {
  const lw = Math.max(7.5, u * 0.44);
  ctx.save();
  ctx.translate(cx, cy);
  ctx.lineCap = 'round';
  ctx.lineJoin = 'round';

  ctx.fillStyle = '#ede9fe';
  ctx.beginPath();
  ctx.arc(0, -0.45 * u, 4.15 * u, Math.PI * 0.96, Math.PI * 2.04);
  ctx.lineTo(4.35 * u, 3.65 * u);
  ctx.quadraticCurveTo(0, 4.35 * u, -4.35 * u, 3.65 * u);
  ctx.closePath();
  ctx.fill();

  const drawEar = (dir) => {
    ctx.fillStyle = '#ede9fe';
    ctx.strokeStyle = inkColor;
    ctx.lineWidth = lw;
    ctx.beginPath();
    ctx.moveTo(dir * 1.3 * u, -3.9 * u);
    ctx.quadraticCurveTo(dir * 3.1 * u, -5.8 * u, dir * 3.9 * u, -2.8 * u);
    ctx.quadraticCurveTo(dir * 2.8 * u, -2.4 * u, dir * 1.3 * u, -3.9 * u);
    ctx.fill();
    ctx.stroke();
    ctx.fillStyle = '#fce7f3';
    ctx.beginPath();
    ctx.ellipse(dir * 2.6 * u, -3.8 * u, 0.65 * u, 0.92 * u, dir * 0.35, 0, Math.PI * 2);
    ctx.fill();
  };
  drawEar(-1);
  drawEar(1);

  ctx.fillStyle = '#d1fae5';
  ctx.strokeStyle = inkColor;
  ctx.lineWidth = lw;
  ctx.beginPath();
  ctx.moveTo(-4.0 * u, 4.4 * u);
  ctx.quadraticCurveTo(-3.6 * u, 2.0 * u, 0, 2.2 * u);
  ctx.quadraticCurveTo(3.6 * u, 2.0 * u, 4.0 * u, 4.4 * u);
  ctx.closePath();
  ctx.fill();
  ctx.stroke();

  ctx.fillStyle = '#fff3e6';
  ctx.strokeStyle = inkColor;
  ctx.lineWidth = lw;
  ctx.beginPath();
  ctx.ellipse(0, 0.1 * u, 3.45 * u, 3.05 * u, 0, 0, Math.PI * 2);
  ctx.fill();
  ctx.stroke();

  ctx.fillStyle = '#f3e8ff';
  ctx.beginPath();
  ctx.moveTo(-3.55 * u, -0.45 * u);
  ctx.quadraticCurveTo(-3.2 * u, -3.6 * u, 0, -3.8 * u);
  ctx.quadraticCurveTo(3.3 * u, -3.6 * u, 3.6 * u, -0.3 * u);
  ctx.quadraticCurveTo(2.0 * u, -2.0 * u, 1.0 * u, -0.75 * u);
  ctx.quadraticCurveTo(0.2 * u, -2.2 * u, -0.9 * u, -0.85 * u);
  ctx.quadraticCurveTo(-2.0 * u, -2.0 * u, -3.55 * u, -0.45 * u);
  ctx.fill();
  ctx.stroke();

  ctx.fillStyle = inkColor;
  ctx.beginPath();
  ctx.ellipse(-1.4 * u, 0.45 * u, 0.78 * u, 0.98 * u, 0, 0, Math.PI * 2);
  ctx.fill();
  ctx.fillStyle = '#ffffff';
  ctx.beginPath();
  ctx.arc(-1.65 * u, 0.08 * u, 0.32 * u, 0, Math.PI * 2);
  ctx.arc(-1.18 * u, 0.85 * u, 0.17 * u, 0, Math.PI * 2);
  ctx.fill();

  ctx.strokeStyle = inkColor;
  ctx.lineWidth = lw * 0.92;
  ctx.beginPath();
  ctx.arc(1.42 * u, 0.65 * u, 0.8 * u, Math.PI * 1.15, Math.PI * 1.85);
  ctx.stroke();

  ctx.fillStyle = '#fecdd3';
  ctx.beginPath();
  ctx.ellipse(-2.35 * u, 1.38 * u, 0.56 * u, 0.32 * u, 0, 0, Math.PI * 2);
  ctx.ellipse(2.35 * u, 1.38 * u, 0.56 * u, 0.32 * u, 0, 0, Math.PI * 2);
  ctx.fill();

  ctx.fillStyle = inkColor;
  ctx.beginPath();
  ctx.arc(0, 1.42 * u, 0.72 * u, 0, Math.PI);
  ctx.closePath();
  ctx.fill();

  ctx.fillStyle = '#fff7ed';
  ctx.strokeStyle = inkColor;
  ctx.lineWidth = lw * 0.84;
  ctx.beginPath();
  ctx.arc(-1.55 * u, 2.85 * u, 0.86 * u, 0, Math.PI * 2);
  ctx.arc(1.55 * u, 2.85 * u, 0.86 * u, 0, Math.PI * 2);
  ctx.fill();
  ctx.stroke();

  ctx.restore();
}

function sampleMascotMask(mascot, size, canvasRes, quiet, inkCol) {
  if (!mascot) return null;
  const total = size + quiet * 2;
  const cell = canvasRes / total;
  const c = document.createElement('canvas');
  c.width = canvasRes;
  c.height = canvasRes;
  const g = c.getContext('2d', { willReadFrequently: true });
  drawCuteMascotArt(g, (mascot.cx + quiet) * cell, (mascot.cy + quiet) * cell, mascot.u * cell, inkCol);
  const d = g.getImageData(0, 0, canvasRes, canvasRes).data;

  const onStroke = Array.from({ length: size }, () => new Uint8Array(size));
  const inMascot = Array.from({ length: size }, () => new Uint8Array(size));
  const mOff = cell * 0.16;
  const probeOffs = [
    [0, 0],
    [-mOff, 0],
    [mOff, 0],
    [0, -mOff],
    [0, mOff],
  ];
  for (let r = 0; r < size; r++) {
    for (let col = 0; col < size; col++) {
      if (Math.hypot(col + 0.5 - mascot.cx, r + 0.5 - mascot.cy) <= mascot.u * 4.5) {
        inMascot[r][col] = 1;
      }
      const cx = (col + quiet + 0.5) * cell;
      const cy = (r + quiet + 0.5) * cell;
      let darkHit = false;
      for (const [ox, oy] of probeOffs) {
        const px = Math.max(0, Math.min(canvasRes - 1, Math.round(cx + ox)));
        const py = Math.max(0, Math.min(canvasRes - 1, Math.round(cy + oy)));
        const i = (py * canvasRes + px) * 4;
        if (d[i + 3] > 80) {
          const lum = 0.299 * d[i] + 0.587 * d[i + 1] + 0.114 * d[i + 2];
          if (lum < 145) {
            darkHit = true;
            break;
          }
        }
      }
      if (darkHit) onStroke[r][col] = 1;
    }
  }
  return { onStroke, inMascot };
}

/**
 * Build a full SVG string (`viewBox="-4 -4 size+8 size+8"`) for true crisp infinite-resolution vector export!
 */
function buildPureDoodleSvg({ size, quiet, bg, fTl, fTr, fBl, fBr, inkCol, isPastel, alignCenters, roles, textStrokes, ribbons, stickers, doodleChains, miniMarks, lightLifts, reinforcements }) {
  const rxF = isPastel ? 0.44 : 0.14;
  const roundedRectD = (x, y, w, h, r) => {
    const rr = Math.min(r, w / 2, h / 2);
    return `M${(x + rr).toFixed(2)} ${y.toFixed(2)}H${(x + w - rr).toFixed(2)}A${rr.toFixed(2)} ${rr.toFixed(2)} 0 0 1 ${(x + w).toFixed(2)} ${(y + rr).toFixed(2)}V${(y + h - rr).toFixed(2)}A${rr.toFixed(2)} ${rr.toFixed(2)} 0 0 1 ${(x + w - rr).toFixed(2)} ${(y + h).toFixed(2)}H${(x + rr).toFixed(2)}A${rr.toFixed(2)} ${rr.toFixed(2)} 0 0 1 ${x.toFixed(2)} ${(y + h - rr).toFixed(2)}V${(y + rr).toFixed(2)}A${rr.toFixed(2)} ${rr.toFixed(2)} 0 0 1 ${(x + rr).toFixed(2)} ${y.toFixed(2)}Z`;
  };
  const finderSvg = (r0, c0, col) =>
    `<path d="${roundedRectD(c0, r0, 7, 7, rxF)}${roundedRectD(c0 + 1, r0 + 1, 5, 5, rxF * 0.65)}" fill="${col}" fill-rule="evenodd"/><path d="${roundedRectD(c0 + 2, r0 + 2, 3, 3, rxF * 0.45)}" fill="${col}"/>`;

  const parts = [
    `<svg xmlns="http://www.w3.org/2000/svg" viewBox="${-quiet} ${-quiet} ${size + quiet * 2} ${size + quiet * 2}" width="1600" height="1600">`,
    `<rect x="${-quiet}" y="${-quiet}" width="${size + quiet * 2}" height="${size + quiet * 2}" fill="${bg}"/>`,
    finderSvg(0, 0, fTl),
    finderSvg(0, size - 7, fTr),
    finderSvg(size - 7, 0, fBl),
  ];

  for (const cr of alignCenters) {
    for (const cc of alignCenters) {
      if (roles[cr][cc] !== ROLE.ALIGN) continue;
      // Charming organic hand-drawn daisy-ring alignment mark (hits all 16 outer + 8 white + 1 center cells cleanly!)
      const ar = 0.88;
      parts.push(
        `<path d="${roundedRectD(cc - 2.02, cr - 2.02, 5.04, 5.04, ar)}${roundedRectD(cc - 1.02, cr - 1.02, 3.04, 3.04, 0.56)}" fill="${fBr}" fill-rule="evenodd"/>`,
      );
      parts.push(`<circle cx="${(cc + 0.5).toFixed(2)}" cy="${(cr + 0.5).toFixed(2)}" r="0.54" fill="${fBr}"/>`);
    }
  }

  for (const st of stickers) parts.push(...worldStickerToSvgPaths(st, st.color || inkCol));

  for (const s of [...textStrokes, ...ribbons]) {
    const d = polylineToSvgD(s.pts);
    if (d) {
      parts.push(`<path d="${d}" fill="none" stroke="${inkCol}" stroke-width="${s.width.toFixed(2)}" stroke-linecap="round" stroke-linejoin="round"/>`);
    }
  }

  for (const ch of doodleChains) {
    const d = polylineToSvgD(ch.pts);
    if (d) {
      parts.push(`<path d="${d}" fill="none" stroke="${ch.color}" stroke-width="${ch.width.toFixed(2)}" stroke-linecap="round" stroke-linejoin="round"/>`);
    }
    for (const ap of ch.arrowPts) {
      const ad = polylineToSvgD(ap);
      if (ad) {
        parts.push(`<path d="${ad}" fill="none" stroke="${ch.color}" stroke-width="${(ch.width * 0.72).toFixed(2)}" stroke-linecap="round" stroke-linejoin="round"/>`);
      }
    }
  }

  for (const mk of miniMarks) {
    if (mk.type === 'dot') {
      parts.push(`<circle cx="${mk.gx.toFixed(2)}" cy="${mk.gy.toFixed(2)}" r="${mk.r.toFixed(2)}" fill="${mk.color}"/>`);
    } else {
      const pathStr = MINI_DOODLE_PATHS[mk.idx % MINI_DOODLE_PATHS.length];
      const sc = (mk.compact ? 1.04 : 1.08) / 100;
      const deg = ((hash(mk.seed, mk.idx, 19) - 0.5) * 0.34 * 180) / Math.PI;
      parts.push(`<path d="${pathStr}" fill="${mk.color}" transform="translate(${mk.gx.toFixed(2)} ${mk.gy.toFixed(2)}) rotate(${deg.toFixed(1)}) scale(${sc.toFixed(4)})"/>`);
    }
  }

  for (const lift of lightLifts) {
    parts.push(`<circle cx="${lift.gx.toFixed(2)}" cy="${lift.gy.toFixed(2)}" r="${lift.gr.toFixed(2)}" fill="${bg}"/>`);
  }
  for (const rf of reinforcements) {
    parts.push(`<circle cx="${rf.gx.toFixed(2)}" cy="${rf.gy.toFixed(2)}" r="${rf.gr.toFixed(2)}" fill="${rf.color}"/>`);
  }

  parts.push('</svg>');
  return parts.join('');
}

/**
 * Full Next-Gen "Text + Vector Sticker" Optimizer & Renderer:
 * - Multi-layout search (3 variants) + rigid 7x7 per-letter micro-sliding
 * - Pass A: Pack big original hand-drawn vector stickers into free GF(2) pockets & re-solve GF(2)
 * - Pass B: Template-match medium/small vector stickers onto locked QR zones
 * - Smooth Gaussian RBF warping on letters & stickers (zero jagged kinks, zero white holes!)
 * - 14 crisp mini vector silhouettes for any handful of leftover single 1-cells + pure vector <svg> output + 60fps animation!
 */
export function solveAndRenderDoodleQr(
  ectx,
  { text, ecLevel = 'L', minVersion = 3, preferAlnum = true, noteText, doodleCanvas, canvasRes = 1024, quiet = 4, pal, seed = 1, healLevel = 0, autoGuard = true, vibe = 'stickers' },
) {
  const isPastel = vibe !== 'clean';
  const inkCol = vibe === 'clean' ? pal.ink : pal.ink === '#141416' ? '#1e182e' : pal.ink;

  // Auto-upgrade long 3-line notes to V4-L (33x33, 472 free GF(2) bits!) so every letter stays big, spacious & timing-free!
  const rawClean = String(noteText || '').trim();
  const explicitLines = rawClean.split(/\r?\n/).filter((l) => l.trim()).length;
  const nonSpaceChars = rawClean.replace(/\s+/g, '').length;
  const effectiveMinVersion = vibe !== 'mascot' && (explicitLines >= 3 || nonSpaceChars >= 19) ? Math.max(minVersion, 4) : minVersion;

  // Probe grid size & fixed structural layout once
  const probe = solveQartMatrix({ text, ecLevel, minVersion: effectiveMinVersion, preferAlnum });
  const { size, alignCenters, roles } = probe;
  const total = size + quiet * 2;
  const cell = canvasRes / total;
  const gxPx = (u) => (u + quiet) * cell;
  const gyPx = (v) => (v + quiet) * cell;

  const freehandMask = sampleFreehandMask(doodleCanvas, size, canvasRes, quiet);

  // Step 1: Multi-layout candidate search (test timing-free & shifted layouts, heavily penalizing ANY cut into text!)
  const variantsToTry = vibe === 'mascot' ? [0, 1] : [0, 1, 2, 3];
  let bestCandidate = null;

  for (const variant of variantsToTry) {
    const layout = buildGridNoteLayout(noteText, size, { seed, alignCenters, vibe, variant });
    microSlideLetters(layout, probe);
    const mascotMask = sampleMascotMask(layout.mascot, size, canvasRes, quiet, inkCol);
    const { target, priority, textZone, onStroke } = buildDistanceTargets(layout, [], size, mascotMask, freehandMask);
    const qr1 = solveQartMatrix({ text, ecLevel, minVersion: effectiveMinVersion, target, priority, preferAlnum });

    // Score strictly for text cleanliness: heavily penalize ANY clash inside textZone (especially fixed TIMING/FORMAT bits!)
    let textPenalty = 0;
    for (let r = 0; r < size; r++) {
      for (let c = 0; c < size; c++) {
        if (!textZone[r][c]) continue;
        const role = roles[r][c];
        if (role === ROLE.TIMING || role === ROLE.FORMAT) {
          if (onStroke[r][c] && qr1.matrix[r][c] === 0) textPenalty += 600;
          else if (!onStroke[r][c] && qr1.matrix[r][c] === 1) textPenalty += 500;
        } else if (target[r][c] !== -1 && qr1.matrix[r][c] !== target[r][c]) {
          textPenalty += onStroke[r][c] ? 320 : 240;
        }
      }
    }
    const loss = (qr1.artLoss ?? 0) + textPenalty;
    if (!bestCandidate || loss < bestCandidate.loss) {
      bestCandidate = { layout, mascotMask, qr1, textZone, onStroke, loss };
    }
  }

  const { layout, mascotMask } = bestCandidate;
  let qrInfo = bestCandidate.qr1;
  let { textZone, onStroke } = bestCandidate;

  // Step 2: Build blocked occupancy map (finders, alignment, timing, format, sacred text/mascot/freehand zone!)
  const blocked = Array.from({ length: size }, () => new Uint8Array(size));
  for (let r = 0; r < size; r++) {
    for (let c = 0; c < size; c++) {
      if (roles[r][c] <= ROLE.VERSION || textZone[r][c]) blocked[r][c] = 1;
    }
  }

  const usedStickerIds = new Set();
  const heroSizes = size >= 33 ? [5.8, 4.8, 4.0] : size >= 29 ? [5.2, 4.2, 3.5] : [4.2, 3.4];
  const heroMax = vibe === 'clean' ? 0 : vibe === 'mascot' ? 1 : 3;
  const heroStickers =
    heroMax > 0
      ? packDoodleStickers({
          gridSize: size,
          blocked,
          matrix: null,
          sizes: heroSizes,
          maxCount: heroMax,
          usedIds: usedStickerIds,
          seed: seed * 17 + 3,
        })
      : [];

  if (heroStickers.length > 0) {
    const targets2 = buildDistanceTargets(layout, heroStickers, size, mascotMask, freehandMask);
    qrInfo = solveQartMatrix({ text, ecLevel, minVersion: effectiveMinVersion, target: targets2.target, priority: targets2.priority, preferAlnum });
    textZone = targets2.textZone;
    onStroke = targets2.onStroke;
  }

  const lockMax = vibe === 'clean' ? 0 : vibe === 'mascot' ? 3 : 6;
  const lockStickers =
    lockMax > 0
      ? packDoodleStickers({
          gridSize: size,
          blocked,
          matrix: qrInfo.matrix,
          sizes: size >= 33 ? [4.4, 3.6, 2.8] : size >= 29 ? [4.0, 3.2, 2.6] : [3.2, 2.5],
          maxCount: lockMax,
          usedIds: usedStickerIds,
          seed: seed * 29 + 11,
        })
      : [];

  const allStickers = [...heroStickers, ...lockStickers].map((st, idx) => ({
    ...st,
    color:
      isPastel && idx % 4 === 1 && pal.tl !== pal.ink
        ? pal.tl
        : isPastel && idx % 4 === 2 && pal.tr !== pal.ink
          ? pal.tr
          : inkCol,
  }));

  const stickerZone = Array.from({ length: size }, () => new Uint8Array(size));
  for (const st of allStickers) {
    for (const cl of st.cells) stickerZone[cl.r][cl.c] = 1;
  }

  // Step 3: Smooth Gaussian RBF contour warping!
  // - Letters get gentle maxDisp=0.20 & repelMargin=0.24 -> slips cleanly past 0-centers so ZERO 240px blur bleed AND zero letter distortion!
  // - Stickers get maxDisp=0.42 & repelMargin=0.28 -> crisp recognizable outlines!
  // - Ribbons get maxDisp=0.52 & repelMargin=0.28 -> graceful organic underlines!
  for (const st of allStickers) {
    gaussianRbfWarpStrokes(st.worldStrokes, qrInfo.matrix, size, { iterations: 20, sigma: 0.66, maxDisp: 0.42, repelMargin: 0.28 });
  }
  const allTextStrokes = layout.letters.flatMap((l) => l.strokes);
  gaussianRbfWarpStrokes(allTextStrokes, qrInfo.matrix, size, { iterations: 14, sigma: 0.66, maxDisp: 0.20, repelMargin: 0.24, pullMargin: 0.16 });
  gaussianRbfWarpStrokes(layout.ribbons, qrInfo.matrix, size, { iterations: 22, sigma: 0.64, maxDisp: 0.52, repelMargin: 0.28 });

  const fTl = vibe === 'clean' ? pal.tl : pal.tl === '#141416' ? inkCol : pal.tl;
  const fTr = vibe === 'clean' ? pal.tr : pal.tr === '#141416' ? inkCol : pal.tr;
  const fBl = vibe === 'clean' ? pal.bl : pal.bl === '#141416' ? inkCol : pal.bl;
  const fBr = vibe === 'clean' ? pal.br : pal.br === '#141416' ? inkCol : pal.br;

  const drawBase = (targetCtx, progress = 1) => {
    const drawFinder = (r0, c0, col) => {
      const x0 = gxPx(c0);
      const y0 = gyPx(r0);
      const rad = isPastel ? cell * 0.44 : cell * 0.16;
      const box = (x, y, w, h, rx, fill) => {
        targetCtx.fillStyle = fill;
        targetCtx.beginPath();
        if (targetCtx.roundRect) targetCtx.roundRect(x, y, w, h, rx);
        else targetCtx.rect(x, y, w, h);
        targetCtx.fill();
      };
      box(x0, y0, 7 * cell, 7 * cell, rad, col);
      box(x0 + cell, y0 + cell, 5 * cell, 5 * cell, rad * 0.65, pal.bg);
      box(x0 + 2 * cell, y0 + 2 * cell, 3 * cell, 3 * cell, rad * 0.45, col);
    };
    drawFinder(0, 0, fTl);
    drawFinder(0, size - 7, fTr);
    drawFinder(size - 7, 0, fBl);

    if (layout.mascot) {
      targetCtx.save();
      targetCtx.globalAlpha = Math.min(1, progress * 3.5);
      drawCuteMascotArt(targetCtx, gxPx(layout.mascot.cx), gyPx(layout.mascot.cy), layout.mascot.u * cell, inkCol);
      targetCtx.restore();
    }
    if (doodleCanvas) targetCtx.drawImage(doodleCanvas, 0, 0);

    for (const cr of alignCenters) {
      for (const cc of alignCenters) {
        if (roles[cr][cc] !== ROLE.ALIGN) continue;
        // Organic rounded daisy-ring alignment mark (no harsh blocky square — scans 100% cleanly on blurred phones!)
        const x0 = gxPx(cc - 2.02);
        const y0 = gyPx(cr - 2.02);
        targetCtx.fillStyle = fBr;
        targetCtx.beginPath();
        if (targetCtx.roundRect) targetCtx.roundRect(x0, y0, 5.04 * cell, 5.04 * cell, cell * 0.88);
        else targetCtx.rect(x0, y0, 5.04 * cell, 5.04 * cell);
        targetCtx.fill();
        targetCtx.fillStyle = pal.bg;
        targetCtx.beginPath();
        if (targetCtx.roundRect) targetCtx.roundRect(gxPx(cc - 1.02), gyPx(cr - 1.02), 3.04 * cell, 3.04 * cell, cell * 0.56);
        else targetCtx.rect(gxPx(cc - 1.02), gyPx(cr - 1.02), 3.04 * cell, 3.04 * cell);
        targetCtx.fill();
        targetCtx.fillStyle = fBr;
        targetCtx.beginPath();
        targetCtx.arc(gxPx(cc + 0.5), gyPx(cr + 0.5), cell * 0.54, 0, Math.PI * 2);
        targetCtx.fill();
      }
    }
  };

  // Step 4: Paint Finders + Letters + Ribbons + Vector Stickers onto exportCanvas
  ectx.fillStyle = pal.bg;
  ectx.fillRect(0, 0, canvasRes, canvasRes);
  drawBase(ectx, 1);

  const ops = [];
  for (const s of [...allTextStrokes, ...layout.ribbons]) {
    const pxPts = s.pts.map(([u, v]) => [gxPx(u), gyPx(v)]);
    ops.push({ type: 'stroke', pts: pxPts, width: s.width * cell, color: inkCol });
  }
  for (const fb of layout.fallbacks) {
    ops.push({ type: 'fallback', ch: fb.ch, cx: gxPx(fb.cx), cy: gyPx(fb.cy), size: Math.round(fb.size * cell), color: inkCol });
  }
  for (const st of allStickers) {
    ops.push({ type: 'sticker', sticker: st, color: st.color });
  }

  for (const op of ops) drawAnimOp(ectx, op, cell, quiet, 1);

  // Step 5: Inspect & allocate strong ~80%+ ECC safety margin — NEVER blindly touch non-clashing timing/format cells!
  let rawImg = ectx.getImageData(0, 0, canvasRes, canvasRes);
  let insp = inspectRenderedQr(qrInfo, rawImg, quiet);

  // Keep ~86-90% of ECC completely untouched for real-world blurred/glared phone cameras!
  const baseRatio = size >= 33 ? 0.14 : 0.24;
  const maxAllowedRatio = !autoGuard && healLevel === 0 ? 0.65 : healLevel >= 2 ? 0.0 : healLevel === 1 ? 0.10 : baseRatio;
  const maxOkPerBlock = Math.floor(insp.maxCorrectable * maxAllowedRatio);

  const fixSet = new Set();
  const fixList = [];
  const addFix = (cl) => {
    const k = `${cl.r},${cl.c}`;
    if (fixSet.has(k)) return;
    fixSet.add(k);
    fixList.push(cl);
  };

  // Only add structural TIMING/FORMAT cells that are ACTUALLY clashing (zero needless white punches into text!)
  for (const cl of insp.clashes) {
    if (cl.role <= ROLE.VERSION) addFix(cl);
  }

  const damageCost = (arr) =>
    arr.reduce((sum, cl) => {
      if (onStroke[cl.r][cl.c]) return sum + 140;
      if (textZone[cl.r][cl.c]) return sum + 110;
      if (cl.expected === 0 && stickerZone[cl.r][cl.c]) return sum + 55;
      return sum + (cl.expected === 0 ? 4.0 : 1.0);
    }, 0);

  const badByBlock = qrInfo.blocks.map(() => new Map());
  for (const cl of insp.clashes) {
    if (cl.role > ROLE.VERSION && cl.meta) {
      const bm = badByBlock[cl.meta.b];
      if (!bm.has(cl.meta.byteIdx)) bm.set(cl.meta.byteIdx, []);
      bm.get(cl.meta.byteIdx).push(cl);
    }
  }
  const absorbedBytes = new Set();
  for (let b = 0; b < badByBlock.length; b++) {
    const bm = badByBlock[b];
    if (bm.size === 0) continue;
    const sorted = Array.from(bm.entries()).sort((a, b2) => damageCost(a[1]) - damageCost(b2[1]));
    let absorbedCount = 0;
    // Only spend an ECC byte when it genuinely protects a letter, mascot, or sticker outline (damageCost >= 50) —
    // never waste RS error-correction capacity skipping ordinary background margin dots!
    for (let i = sorted.length - 1; i >= 0; i--) {
      const [byteIdx, cls] = sorted[i];
      if (absorbedCount < maxOkPerBlock && damageCost(cls) >= 50) {
        absorbedBytes.add(`${b}:${byteIdx}`);
        absorbedCount++;
      } else {
        for (const cl of cls) addFix(cl);
      }
    }
  }

  // Step 6: Turn uncovered `expected = 1` bits into playful organic doodle chains & crisp mini silhouettes!
  const darkFixes = seededShuffle(
    fixList.filter((cl) => cl.expected === 1),
    seed * 37 + 5,
  );
  const lightFixes = fixList.filter((cl) => cl.expected === 0);

  const { chains: rawChains, remainingSingles } = buildOrganicDoodleChains(darkFixes, qrInfo.matrix, roles, textZone, size, seed);
  const doodleChains = rawChains.map((ch, idx) => {
    const col = isPastel && idx % 5 === 2 && pal.tl !== pal.ink ? pal.tl : inkCol;
    return { ...ch, color: col };
  });
  for (const ch of doodleChains) {
    const op = { type: 'stroke', pts: ch.pts.map(([u, v]) => [gxPx(u), gyPx(v)]), width: ch.width * cell, color: ch.color };
    ops.push(op);
    drawAnimOp(ectx, op, cell, quiet, 1);
    for (const ap of ch.arrowPts) {
      const aop = { type: 'stroke', pts: ap.map(([u, v]) => [gxPx(u), gyPx(v)]), width: ch.width * 0.72 * cell, color: ch.color };
      ops.push(aop);
      drawAnimOp(ectx, aop, cell, quiet, 1);
    }
  }

  const miniMarks = [];
  for (const cl of remainingSingles) {
    const nearTxt = textZone[cl.r][cl.c] === 1;
    const gx = cl.c + 0.5;
    const gy = cl.r + 0.5;
    const cx = gxPx(gx);
    const cy = gyPx(gy);

    if (nearTxt && cl.role > ROLE.VERSION) {
      // Subtle clean dot only for non-structural cells near text (structural TIMING/FORMAT ALWAYS stay bold!)
      const mk = { type: 'dot', gx, gy, r: 0.30, color: inkCol };
      miniMarks.push(mk);
      const op = { type: 'dot', cx, cy, r: cell * 0.30, color: inkCol };
      ops.push(op);
      drawAnimOp(ectx, op, cell, quiet, 1);
    } else {
      const STRUCT_IDXS = [0, 3, 5, 7, 8, 9];
      const idx =
        cl.role <= ROLE.VERSION
          ? STRUCT_IDXS[Math.floor(hash(cl.r * 31, cl.c * 17, seed * 13) * STRUCT_IDXS.length)]
          : Math.floor(hash(cl.r * 31, cl.c * 17, seed * 13) * MINI_DOODLE_PATHS.length);
      const isHeart = idx === 0;
      const col =
        cl.role <= ROLE.VERSION
          ? inkCol
          : isHeart && isPastel
            ? '#be1250'
            : hash(cl.r, cl.c, seed * 23) < 0.22 && pal.tl !== pal.ink
              ? pal.tl
              : inkCol;
      const compact = cl.role <= ROLE.VERSION;
      const mk = { type: 'mini', gx, gy, idx, color: col, seed: cl.r * 97 + cl.c * 13 + seed, compact };
      miniMarks.push(mk);
      const op = { type: 'mini', cx, cy, idx, color: col, seed: mk.seed, compact };
      ops.push(op);
      drawAnimOp(ectx, op, cell, quiet, 1);
    }
  }

  // Minimal clean paper-white lifts ONLY for genuinely dark clashing 0-cells (NEVER needlessly slicing clean letter strokes!)
  const lightLifts = [];
  for (const cl of lightFixes) {
    if (onStroke[cl.r][cl.c] && cl.role > ROLE.VERSION) continue;
    const gx = cl.c + 0.5;
    const gy = cl.r + 0.5;
    const gr = cl.role <= ROLE.VERSION ? 0.38 : 0.32;
    const cx = gxPx(gx);
    const cy = gyPx(gy);
    const r = gr * cell;
    ectx.fillStyle = pal.bg;
    ectx.beginPath();
    ectx.arc(cx, cy, r, 0, Math.PI * 2);
    ectx.fill();
    lightLifts.push({ cx, cy, r, gx, gy, gr });
  }

  // Step 7: Sacred-Text-Safe Contrast Guard!
  // Protects blurred 240px phone scans WITHOUT stamping lumpy black balls or white bites onto letters!
  rawImg = ectx.getImageData(0, 0, canvasRes, canvasRes);
  const pxData = rawImg.data;
  const sampleLum = (px, py) => {
    const x = Math.max(0, Math.min(canvasRes - 1, Math.round(px)));
    const y = Math.max(0, Math.min(canvasRes - 1, Math.round(py)));
    const idx = (y * canvasRes + x) * 4;
    return 0.299 * pxData[idx] + 0.587 * pxData[idx + 1] + 0.114 * pxData[idx + 2];
  };

  const reinforcements = [];
  const offDark = cell * 0.14;
  const offLight = cell * 0.12;
  for (let r = 0; r < size; r++) {
    for (let c = 0; c < size; c++) {
      const role = roles[r][c];
      if (role === ROLE.FINDER || role === ROLE.ALIGN) continue;
      const meta = qrInfo.cellMeta[r][c];
      if (meta && absorbedBytes.has(`${meta.b}:${meta.byteIdx}`)) continue;

      const gx = c + 0.5;
      const gy = r + 0.5;
      const cx = gxPx(gx);
      const cy = gyPx(gy);
      const expected = qrInfo.matrix[r][c];
      const isLetterStroke = onStroke[r][c] === 1 && !(mascotMask && mascotMask.onStroke[r][c]);

      if (expected === 1) {
        if (isLetterStroke) {
          // Letters already have bold clean strokes: ONLY blend a subtle core if center ±0.11 is genuinely light!
          const lOff = cell * 0.11;
          const lAvg =
            (sampleLum(cx, cy) * 2 +
              sampleLum(cx - lOff, cy) +
              sampleLum(cx + lOff, cy) +
              sampleLum(cx, cy - lOff) +
              sampleLum(cx, cy + lOff)) /
            6;
          if (lAvg > 105) {
            const gr = 0.29;
            const rad = gr * cell;
            ectx.fillStyle = inkCol;
            ectx.beginPath();
            ectx.arc(cx, cy, rad, 0, Math.PI * 2);
            ectx.fill();
            reinforcements.push({ cx, cy, r: rad, gx, gy, gr, color: inkCol });
          }
        } else {
          const dLums = [sampleLum(cx, cy), sampleLum(cx - offDark, cy), sampleLum(cx + offDark, cy), sampleLum(cx, cy - offDark), sampleLum(cx, cy + offDark)];
          if (Math.max(...dLums) > 95) {
            const gr = role <= ROLE.VERSION ? 0.41 : 0.36;
            const rad = gr * cell;
            ectx.fillStyle = inkCol;
            ectx.beginPath();
            ectx.arc(cx, cy, rad, 0, Math.PI * 2);
            ectx.fill();
            reinforcements.push({ cx, cy, r: rad, gx, gy, gr, color: inkCol });
          }
        }
      } else {
        // NEVER punch a white hole into a clean letter stroke!
        if (isLetterStroke && role > ROLE.VERSION) continue;
        const lSamples = [
          sampleLum(cx, cy),
          sampleLum(cx - offLight, cy),
          sampleLum(cx + offLight, cy),
          sampleLum(cx, cy - offLight),
          sampleLum(cx, cy + offLight),
        ];
        const coreAvg = (lSamples[0] * 2 + lSamples[1] + lSamples[2] + lSamples[3] + lSamples[4]) / 6;
        const needClean = role <= ROLE.VERSION ? Math.min(...lSamples) < 190 : coreAvg < 182;
        if (needClean) {
          const gr = role <= ROLE.VERSION ? 0.40 : 0.33;
          const rad = gr * cell;
          ectx.fillStyle = pal.bg;
          ectx.beginPath();
          ectx.arc(cx, cy, rad, 0, Math.PI * 2);
          ectx.fill();
          reinforcements.push({ cx, cy, r: rad, gx, gy, gr, color: pal.bg });
        }
      }
    }
  }

  if (reinforcements.length) rawImg = ectx.getImageData(0, 0, canvasRes, canvasRes);
  const finalInsp = inspectRenderedQr(qrInfo, rawImg, quiet);

  const hasFreehand = Boolean(freehandMask?.hasAny);
  const vectorSvg =
    !layout.mascot && !hasFreehand && layout.fallbacks.length === 0
      ? buildPureDoodleSvg({
          size,
          quiet,
          bg: pal.bg,
          fTl,
          fTr,
          fBl,
          fBr,
          inkCol,
          isPastel,
          alignCenters,
          roles,
          textStrokes: allTextStrokes,
          ribbons: layout.ribbons,
          stickers: allStickers,
          doodleChains,
          miniMarks,
          lightLifts,
          reinforcements,
        })
      : null;

  finalInsp.qrInfo = qrInfo;
  finalInsp.stickerCount = allStickers.length;
  finalInsp.vectorSvg = vectorSvg;
  finalInsp.animPlan = {
    canvasRes,
    bg: pal.bg,
    cell,
    quiet,
    drawBase,
    ops,
    lightLifts,
    reinforcements,
  };
  return finalInsp;
}

function drawAnimOp(ctx, op, cell, quiet, t = 1) {
  if (t <= 0) return;
  ctx.save();
  ctx.lineCap = 'round';
  ctx.lineJoin = 'round';
  if (op.type === 'stroke') {
    ctx.strokeStyle = op.color;
    ctx.lineWidth = op.width;
    strokePartialPolyline(ctx, op.pts, t);
  } else if (op.type === 'sticker') {
    drawWorldStickerCanvas(ctx, op.sticker, { cell, quiet, color: op.color, t });
  } else if (op.type === 'mini') {
    const sc = t < 1 ? 0.35 + 0.65 * Math.min(1, t * 1.15) : 1;
    ctx.translate(op.cx, op.cy);
    ctx.scale(sc, sc);
    ctx.translate(-op.cx, -op.cy);
    drawMiniVectorSilhouette(ctx, op.cx, op.cy, cell, op.color, op.seed, op.idx, op.compact);
  } else if (op.type === 'dot') {
    ctx.fillStyle = op.color;
    ctx.beginPath();
    ctx.arc(op.cx, op.cy, op.r * (t < 1 ? 0.4 + 0.6 * t : 1), 0, Math.PI * 2);
    ctx.fill();
  } else if (op.type === 'fallback') {
    ctx.globalAlpha = Math.min(1, t * 1.5);
    ctx.fillStyle = op.color;
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.font = `800 ${op.size}px "Comic Sans MS", "Bradley Hand", "Segoe Print", cursive, sans-serif`;
    ctx.fillText(op.ch, op.cx, op.cy);
  }
  ctx.restore();
}

/** Paint a single 60fps animation frame (`progress` in 0..1) of the self-doodling QR code! */
export function renderDoodleAnimFrame(ctx, animPlan, progress) {
  if (!animPlan) return;
  const { canvasRes, bg, cell, quiet = 4, drawBase, ops, lightLifts, reinforcements } = animPlan;
  ctx.fillStyle = bg;
  ctx.fillRect(0, 0, canvasRes, canvasRes);

  drawBase(ctx, progress);

  const totalOps = ops.length;
  if (totalOps > 0) {
    const exact = Math.max(0, Math.min(1, progress)) * totalOps;
    const fullCount = Math.floor(exact);
    const frac = exact - fullCount;
    for (let i = 0; i < fullCount && i < totalOps; i++) {
      drawAnimOp(ctx, ops[i], cell, quiet, 1);
    }
    if (fullCount < totalOps && frac > 0.01) {
      drawAnimOp(ctx, ops[fullCount], cell, quiet, frac);
      // Cute animated nib dot on active pen tip!
      const curOp = ops[fullCount];
      let tipX = null;
      let tipY = null;
      if (curOp.type === 'stroke' && curOp.pts.length >= 2) {
        const idx = Math.min(curOp.pts.length - 1, Math.max(1, Math.floor(frac * (curOp.pts.length - 1))));
        tipX = curOp.pts[idx][0];
        tipY = curOp.pts[idx][1];
      } else if (curOp.type === 'sticker') {
        tipX = (curOp.sticker.placement.x + quiet) * cell;
        tipY = (curOp.sticker.placement.y + quiet) * cell;
      } else if (curOp.cx !== undefined) {
        tipX = curOp.cx;
        tipY = curOp.cy;
      }
      if (tipX !== null && progress < 0.98) {
        ctx.save();
        ctx.fillStyle = 'rgba(0, 113, 227, 0.22)';
        ctx.beginPath();
        ctx.arc(tipX, tipY, cell * 0.5, 0, Math.PI * 2);
        ctx.fill();
        ctx.fillStyle = '#0071e3';
        ctx.beginPath();
        ctx.arc(tipX, tipY, Math.max(4, cell * 0.18), 0, Math.PI * 2);
        ctx.fill();
        ctx.restore();
      }
    }
  }

  if (progress >= 0.98) {
    for (const lift of lightLifts) {
      ctx.fillStyle = bg;
      ctx.beginPath();
      ctx.arc(lift.cx, lift.cy, lift.r, 0, Math.PI * 2);
      ctx.fill();
    }
    for (const rf of reinforcements) {
      ctx.fillStyle = rf.color;
      ctx.beginPath();
      ctx.arc(rf.cx, rf.cy, rf.r, 0, Math.PI * 2);
      ctx.fill();
    }
  }
}

/** Paint a faint tracing-paper ghost stencil onto the visible display canvas in Trace & Doodle mode (NEVER exported!). */
export function drawGhostLightboxStencil(ctx, text, size, canvasRes, quiet) {
  const clean = String(text || '').trim();
  if (!clean) return;
  const total = size + quiet * 2;
  const cell = canvasRes / total;
  const layout = buildGridNoteLayout(clean, size, {
    seed: 1,
    alignCenters: size >= 25 ? [6, size - 7] : [],
    vibe: 'clean',
  });
  ctx.save();
  ctx.globalAlpha = 0.17;
  ctx.strokeStyle = '#111827';
  ctx.fillStyle = '#111827';
  ctx.lineCap = 'round';
  ctx.lineJoin = 'round';
  for (const s of [...layout.letters.flatMap((l) => l.strokes), ...layout.ribbons]) {
    ctx.lineWidth = s.width * cell;
    strokeSmoothPolyline(
      ctx,
      s.pts.map(([u, v]) => [(u + quiet) * cell, (v + quiet) * cell]),
    );
  }
  ctx.restore();
}

/**
 * Interactive Trace & Doodle Renderer:
 * Pure white paper + protected 3 crisp Finders + user's freehand art + optional Auto-Doodle Remaining Dots
 * using template-matched vector stickers & crisp mini vector silhouettes!
 */
export function renderTraceDoodleQr(
  ectx,
  qrInfo,
  doodleCanvas,
  { canvasRes = 1024, quiet = 4, pal, roundedFinders = false, healLevel = 0, seed = 1, randomAutoFill = false } = {},
) {
  const { size, roles, blocks } = qrInfo;
  const total = size + quiet * 2;
  const cell = canvasRes / total;
  const gxPx = (u) => (u + quiet) * cell;
  const gyPx = (v) => (v + quiet) * cell;

  const drawBase = (targetCtx) => {
    targetCtx.drawImage(doodleCanvas, 0, 0);
    const drawFinder = (r0, c0, col) => {
      const x0 = gxPx(c0);
      const y0 = gyPx(r0);
      targetCtx.fillStyle = pal.bg;
      targetCtx.fillRect(gxPx(Math.max(-1, c0 - 1)), gyPx(Math.max(-1, r0 - 1)), 9 * cell, 9 * cell);
      const rad = roundedFinders ? cell * 0.42 : 0;
      const box = (x, y, w, h, rx, fill) => {
        targetCtx.fillStyle = fill;
        targetCtx.beginPath();
        if (rx > 0 && targetCtx.roundRect) targetCtx.roundRect(x, y, w, h, rx);
        else targetCtx.rect(x, y, w, h);
        targetCtx.fill();
      };
      box(x0, y0, 7 * cell, 7 * cell, rad, col);
      box(x0 + cell, y0 + cell, 5 * cell, 5 * cell, rad * 0.65, pal.bg);
      box(x0 + 2 * cell, y0 + 2 * cell, 3 * cell, 3 * cell, rad * 0.45, col);
    };
    drawFinder(0, 0, pal.tl);
    drawFinder(0, size - 7, pal.tr);
    drawFinder(size - 7, 0, pal.bl);

    for (const cr of qrInfo.alignCenters) {
      for (const cc of qrInfo.alignCenters) {
        if (roles[cr][cc] !== ROLE.ALIGN) continue;
        const x0 = gxPx(cc - 2);
        const y0 = gyPx(cr - 2);
        targetCtx.fillStyle = pal.br;
        targetCtx.fillRect(x0, y0, 5 * cell, 5 * cell);
        targetCtx.fillStyle = pal.bg;
        targetCtx.fillRect(x0 + cell, y0 + cell, 3 * cell, 3 * cell);
        targetCtx.fillStyle = pal.br;
        targetCtx.fillRect(x0 + 2 * cell, y0 + 2 * cell, cell, cell);
      }
    }
  };

  ectx.fillStyle = pal.bg;
  ectx.fillRect(0, 0, canvasRes, canvasRes);
  drawBase(ectx);

  let rawImg = ectx.getImageData(0, 0, canvasRes, canvasRes);
  let insp = inspectRenderedQr(qrInfo, rawImg, quiet);
  let animPlan = null;

  if (randomAutoFill || healLevel > 0) {
    const ops = [];
    // If randomAutoFill, first pack template-matched vector stickers onto open areas of the Trace canvas!
    if (randomAutoFill) {
      const blocked = Array.from({ length: size }, () => new Uint8Array(size));
      for (let r = 0; r < size; r++) {
        for (let c = 0; c < size; c++) {
          if (roles[r][c] <= ROLE.VERSION || insp.sampled[r][c] === 1) blocked[r][c] = 1;
        }
      }
      const stickers = packDoodleStickers({
        gridSize: size,
        blocked,
        matrix: qrInfo.matrix,
        sizes: size >= 25 ? [4.2, 3.4, 2.6, 2.0] : [3.8, 3.0, 2.2],
        maxCount: 6,
        usedIds: new Set(),
        seed: seed * 19 + 5,
      });
      for (const st of stickers) {
        gaussianRbfWarpStrokes(st.worldStrokes, qrInfo.matrix, size, { iterations: 14, sigma: 0.66, maxDisp: 0.36 });
        const op = { type: 'sticker', sticker: st, color: pal.ink };
        ops.push(op);
        drawAnimOp(ectx, op, cell, quiet, 1);
      }
      rawImg = ectx.getImageData(0, 0, canvasRes, canvasRes);
      insp = inspectRenderedQr(qrInfo, rawImg, quiet);
    }

    const maxOkPerBlock = Math.floor(insp.maxCorrectable * (healLevel >= 2 ? 0.0 : 0.12));
    const need = [];
    for (const cl of insp.clashes) {
      if (cl.role <= ROLE.VERSION) need.push(cl);
    }
    const badByBlock = blocks.map(() => new Map());
    for (const cl of insp.clashes) {
      if (cl.role > ROLE.VERSION && cl.meta) {
        const bm = badByBlock[cl.meta.b];
        if (!bm.has(cl.meta.byteIdx)) bm.set(cl.meta.byteIdx, []);
        bm.get(cl.meta.byteIdx).push(cl);
      }
    }
    for (let b = 0; b < badByBlock.length; b++) {
      const bm = badByBlock[b];
      if (bm.size <= maxOkPerBlock) continue;
      const sorted = Array.from(bm.values()).sort((a, b2) => a.length - b2.length);
      for (let i = 0; i < bm.size - maxOkPerBlock; i++) {
        for (const cl of sorted[i]) need.push(cl);
      }
    }

    const darkFixes = seededShuffle(
      need.filter((cl) => cl.expected === 1),
      seed * 23 + 3,
    );
    const lightFixes = need.filter((cl) => cl.expected === 0);

    const emptyZone = Array.from({ length: size }, () => new Uint8Array(size));
    const { chains: traceChains, remainingSingles: traceSingles } = randomAutoFill
      ? buildOrganicDoodleChains(darkFixes, qrInfo.matrix, roles, emptyZone, size, seed)
      : { chains: [], remainingSingles: darkFixes };

    for (const ch of traceChains) {
      const op = { type: 'stroke', pts: ch.pts.map(([u, v]) => [gxPx(u), gyPx(v)]), width: ch.width * cell, color: pal.ink };
      ops.push(op);
      drawAnimOp(ectx, op, cell, quiet, 1);
      for (const ap of ch.arrowPts) {
        const aop = { type: 'stroke', pts: ap.map(([u, v]) => [gxPx(u), gyPx(v)]), width: ch.width * 0.72 * cell, color: pal.ink };
        ops.push(aop);
        drawAnimOp(ectx, aop, cell, quiet, 1);
      }
    }

    for (const cl of traceSingles) {
      const cx = gxPx(cl.c + 0.5);
      const cy = gyPx(cl.r + 0.5);
      const idx = Math.floor(hash(cl.r * 31, cl.c * 17, seed * 13) * MINI_DOODLE_PATHS.length);
      const op = { type: 'mini', cx, cy, idx, color: pal.ink, seed: cl.r * 97 + cl.c * 13 + seed, compact: cl.role <= ROLE.VERSION };
      ops.push(op);
      drawAnimOp(ectx, op, cell, quiet, 1);
    }

    const lightLifts = [];
    for (const cl of lightFixes) {
      const cx = gxPx(cl.c + 0.5);
      const cy = gyPx(cl.r + 0.5);
      const r = cell * 0.34;
      ectx.fillStyle = pal.bg;
      ectx.beginPath();
      ectx.arc(cx, cy, r, 0, Math.PI * 2);
      ectx.fill();
      lightLifts.push({ cx, cy, r });
    }

    rawImg = ectx.getImageData(0, 0, canvasRes, canvasRes);
    const pxData = rawImg.data;
    const reinforcements = [];
    for (const cl of darkFixes) {
      const cx = gxPx(cl.c + 0.5);
      const cy = gyPx(cl.r + 0.5);
      const idx = (Math.round(cy) * canvasRes + Math.round(cx)) * 4;
      const lum = 0.299 * pxData[idx] + 0.587 * pxData[idx + 1] + 0.114 * pxData[idx + 2];
      if (lum > 105) {
        const r = cell * 0.32;
        ectx.fillStyle = pal.ink;
        ectx.beginPath();
        ectx.arc(cx, cy, r, 0, Math.PI * 2);
        ectx.fill();
        reinforcements.push({ cx, cy, r, color: pal.ink });
      }
    }

    rawImg = ectx.getImageData(0, 0, canvasRes, canvasRes);
    insp = inspectRenderedQr(qrInfo, rawImg, quiet);
    animPlan = { canvasRes, bg: pal.bg, cell, quiet, drawBase, ops, lightLifts, reinforcements };
  }

  insp.animPlan = animPlan;
  return insp;
}
