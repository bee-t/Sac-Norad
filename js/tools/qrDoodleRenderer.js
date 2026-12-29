// Sleek "Rebane-Style" Marker Calligraphy, Trace-Guide Overlay & Doodle Renderer for Sac-Norad
// Supports two complementary workflows:
// 1. Interactive Trace & Doodle (Rebane's exact connect-the-dots light-table workflow!):
//    Pure white paper + 3 crisp corner finders + tiny center target-dot overlay (dark dot = draw ink here,
//    hollow box = keep white, green = nailed!, red X = clash!) + optional faint tracing lightbox stencil.
//    ZERO auto-stamped QR pixels — 100% your own clean handwriting/art IS the QR code!
// 2. Auto Text Doodle (Clean Sleek Marker):
//    Uses Rebane's sleek ~0.30*cell marker stroke width (fits cleanly inside the 70%-wide alleys between
//    white sample dots!), continuous flowing wavy underlines that thread through 1s and dodge 0s,
//    and sparse hand-drawn accents — zero chunky barcode blocks!

import { ROLE, inspectRenderedQr } from './qrArtEngine.js?v=154';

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
  a: [[[0.74, 0.44], [0.46, 0.36], [0.2, 0.54], [0.24, 0.84], [0.52, 0.93], [0.76, 0.76]], [[0.76, 0.38], [0.8, 0.92]]],
  b: [[[0.2, 0.06], [0.2, 0.93]], [[0.22, 0.52], [0.56, 0.38], [0.82, 0.56], [0.76, 0.86], [0.48, 0.94], [0.2, 0.84]]],
  c: [[[0.8, 0.46], [0.52, 0.36], [0.22, 0.54], [0.24, 0.82], [0.52, 0.94], [0.82, 0.82]]],
  d: [[[0.78, 0.06], [0.78, 0.93]], [[0.76, 0.5], [0.46, 0.38], [0.2, 0.56], [0.24, 0.84], [0.52, 0.94], [0.78, 0.82]]],
  e: [[[0.2, 0.64], [0.82, 0.6], [0.74, 0.4], [0.46, 0.36], [0.2, 0.54], [0.24, 0.84], [0.54, 0.94], [0.82, 0.84]]],
  f: [[[0.76, 0.14], [0.54, 0.06], [0.38, 0.22], [0.38, 0.94]], [[0.18, 0.46], [0.68, 0.44]]],
  g: [[[0.78, 0.44], [0.48, 0.36], [0.2, 0.52], [0.26, 0.8], [0.54, 0.86], [0.78, 0.7]], [[0.78, 0.38], [0.78, 0.96], [0.56, 1.06], [0.26, 1.0]]],
  h: [[[0.2, 0.06], [0.2, 0.94]], [[0.22, 0.56], [0.5, 0.38], [0.76, 0.48], [0.8, 0.94]]],
  i: [[[0.5, 0.38], [0.5, 0.94]], [[0.48, 0.14], [0.52, 0.18]]],
  j: [[[0.6, 0.38], [0.6, 0.94], [0.42, 1.05], [0.22, 0.96]], [[0.58, 0.14], [0.62, 0.18]]],
  k: [[[0.22, 0.06], [0.22, 0.94]], [[0.78, 0.38], [0.26, 0.66], [0.8, 0.94]]],
  l: [[[0.46, 0.06], [0.48, 0.88], [0.64, 0.94]]],
  m: [[[0.12, 0.94], [0.14, 0.4], [0.34, 0.42], [0.48, 0.64], [0.5, 0.92]], [[0.48, 0.54], [0.68, 0.38], [0.86, 0.5], [0.88, 0.94]]],
  n: [[[0.2, 0.94], [0.2, 0.38]], [[0.22, 0.54], [0.5, 0.38], [0.78, 0.5], [0.8, 0.94]]],
  o: [[[0.5, 0.38], [0.22, 0.5], [0.18, 0.74], [0.38, 0.94], [0.68, 0.9], [0.84, 0.68], [0.74, 0.44], [0.5, 0.38]]],
  p: [[[0.22, 0.38], [0.22, 1.05]], [[0.24, 0.48], [0.56, 0.38], [0.82, 0.54], [0.76, 0.82], [0.48, 0.92], [0.22, 0.82]]],
  q: [[[0.78, 0.38], [0.78, 1.05]], [[0.76, 0.48], [0.46, 0.38], [0.2, 0.54], [0.26, 0.82], [0.54, 0.92], [0.78, 0.82]]],
  r: [[[0.24, 0.94], [0.24, 0.38]], [[0.26, 0.54], [0.52, 0.38], [0.78, 0.44]]],
  s: [[[0.78, 0.46], [0.52, 0.36], [0.24, 0.46], [0.32, 0.62], [0.68, 0.68], [0.78, 0.82], [0.52, 0.94], [0.22, 0.86]]],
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

/** Stroke a fraction `t` in [0..1] of a smooth polyline (for live pen self-doodling animation!). */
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
      sub.push([
        pts[i][0] + (pts[i + 1][0] - pts[i][0]) * rem,
        pts[i][1] + (pts[i + 1][1] - pts[i][1]) * rem,
      ]);
      break;
    }
    acc += segLens[i];
    sub.push(pts[i + 1]);
  }
  strokeSmoothPolyline(ctx, sub);
}

/** Deterministic Fisher-Yates shuffle using our fast hash so every `seed` creates a totally unique random doodle! */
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

/**
 * Group uncovered `expected=1` cells into playful randomized 8-neighbor connected hand-drawn strokes!
 * - Horizontal, vertical & diagonal steps (0.707*cell clearance from adjacent 0-centers!) become organic
 *   squiggles, curved arrows, vines, chevrons, spirals, stars, hearts & sparkles!
 * - Returns an ordered list of drawable `ops` so we can BOTH render instantaneously to `exportCanvas`
 *   AND play a smooth 60fps stroke-by-stroke "doodles itself" animation on the live canvas!
 */
function buildRandomFillOps(darkFixes, { cell, quiet, inkCol, pal, seed, isPastel, textZone }) {
  const gx = (c) => (c + quiet + 0.5) * cell;
  const gy = (r) => (r + quiet + 0.5) * cell;
  const darkMap = new Map(darkFixes.map((cl) => [`${cl.r},${cl.c}`, cl]));
  const visited = new Set();
  const ops = [];

  // Process cells in randomized order so every click of "Doodle Again" connects totally different organic strokes!
  const shuffled = seededShuffle(darkFixes, seed * 19 + 7);
  const dirs8 = [
    [0, 1], [0, -1], [1, 0], [-1, 0],
    [1, 1], [1, -1], [-1, 1], [-1, -1],
  ];

  for (const start of shuffled) {
    const sk = `${start.r},${start.c}`;
    if (visited.has(sk)) continue;
    const startNearTxt = textZone ? textZone[start.r]?.[start.c] === 1 : false;

    // Row 6 timing between top finders -> intentional decorative sparkle row
    if (start.role === ROLE.TIMING && start.r === 6) {
      visited.add(sk);
      ops.push({
        type: 'accent',
        kind: 'sparkle',
        cx: gx(start.c),
        cy: gy(start.r),
        color: inkCol,
        seed: start.r * 97 + start.c * 13 + seed,
        pastel: isPastel,
        compact: true,
      });
      continue;
    }

    // Outside the sacred text zone, walk a randomized 8-neighbor organic doodle chain (2..7 dots!)
    if (!startNearTxt && start.role !== ROLE.TIMING) {
      const chain = [start];
      visited.add(sk);
      const maxLen = 3 + Math.floor(hash(start.r, start.c, seed * 31) * 5); // 3..7 dots per random stroke
      let cur = start;
      let prevDr = 0;
      let prevDc = 0;

      while (chain.length < maxLen) {
        const candidates = [];
        for (const [dr, dc] of dirs8) {
          const nr = cur.r + dr;
          const nc = cur.c + dc;
          const nk = `${nr},${nc}`;
          const next = darkMap.get(nk);
          if (!next || visited.has(nk)) continue;
          if (next.role === ROLE.TIMING) continue;
          if (textZone && textZone[nr]?.[nc] === 1) continue;
          // Prefer smooth momentum (slight bonus for continuing in a similar direction) + random variety!
          const momentum = prevDr || prevDc ? (dr === prevDr && dc === prevDc ? 1.8 : dr * prevDr + dc * prevDc > 0 ? 1.2 : 0.4) : 1.0;
          const rnd = hash(nr * 17 + chain.length, nc * 23 + seed, seed + 5);
          candidates.push({ next, dr, dc, score: momentum + rnd * 1.4 });
        }
        if (!candidates.length) break;
        candidates.sort((a, b) => b.score - a.score);
        const pick = candidates[0];
        visited.add(`${pick.next.r},${pick.next.c}`);
        chain.push(pick.next);
        prevDr = pick.dr;
        prevDc = pick.dc;
        cur = pick.next;
      }

      if (chain.length >= 2) {
        const pts = chain.map((item, idx) => [
          gx(item.c) + (hash(item.r, item.c, seed + idx) - 0.5) * cell * 0.14,
          gy(item.r) + (hash(item.r, item.c, seed + idx + 11) - 0.5) * cell * 0.14,
        ]);
        const styleRoll = hash(start.r, start.c, seed * 43);
        const col =
          styleRoll < 0.16 && pal.tl !== pal.ink
            ? pal.tl
            : styleRoll < 0.28 && pal.tr !== pal.ink
              ? pal.tr
              : inkCol;
        const addArrowTip = chain.length >= 3 && styleRoll > 0.62;
        ops.push({
          type: 'chain',
          pts,
          width: Math.max(5.5, cell * 0.48),
          color: col,
          arrowTip: addArrowTip,
        });
        continue;
      }
    }

    // Isolated cell -> playful randomized doodle icon (sparkle, heart, star, arrow, swirl/tick, or neat marker dot)
    visited.add(sk);
    const hVal = hash(start.r, start.c, seed * 53);
    const kind = startNearTxt
      ? 'dot'
      : start.role <= ROLE.VERSION
        ? hVal < 0.42
          ? 'sparkle'
          : 'dot'
        : hVal < 0.28
          ? 'sparkle'
          : hVal < 0.48
            ? 'heart'
            : hVal < 0.66
              ? 'star'
              : hVal < 0.80
                ? 'arrow'
                : hVal < 0.90
                  ? 'tick'
                  : 'dot';
    const accentCol =
      startNearTxt || start.role <= ROLE.VERSION
        ? inkCol
        : kind === 'heart' && isPastel
          ? '#be1250'
          : hVal < 0.34 && pal.tl !== pal.ink
            ? pal.tl
            : inkCol;

    ops.push({
      type: 'accent',
      kind,
      cx: gx(start.c),
      cy: gy(start.r),
      color: accentCol,
      seed: start.r * 97 + start.c * 13 + seed,
      pastel: isPastel && !startNearTxt,
      compact: startNearTxt || start.role <= ROLE.VERSION,
    });
  }

  return ops;
}

/** Execute one drawable doodle op at animation progress `t` in [0..1]. */
function drawDoodleOp(ctx, op, cell, t = 1) {
  if (t <= 0) return;
  ctx.save();
  ctx.lineCap = 'round';
  ctx.lineJoin = 'round';

  if (op.type === 'stroke' || op.type === 'chain') {
    ctx.strokeStyle = op.color;
    ctx.lineWidth = op.width;
    strokePartialPolyline(ctx, op.pts, t);
    // For random connected doodle chains, reinforce exact vertex cores so curved turns never miss 240px phone cameras!
    if (op.type === 'chain' && t >= 0.99) {
      ctx.fillStyle = op.color;
      for (const p of op.pts) {
        ctx.beginPath();
        ctx.arc(p[0], p[1], cell * 0.34, 0, Math.PI * 2);
        ctx.fill();
      }
    }
    // Cute hand-drawn arrowhead tip at end of random doodle chains when finished!
    if (op.arrowTip && t > 0.88 && op.pts.length >= 2) {
      const p1 = op.pts[op.pts.length - 1];
      const p0 = op.pts[op.pts.length - 2];
      const ang = Math.atan2(p1[1] - p0[1], p1[0] - p0[0]);
      const head = cell * 0.34 * Math.min(1, (t - 0.88) / 0.12);
      ctx.lineWidth = Math.max(3, op.width * 0.56);
      ctx.beginPath();
      ctx.moveTo(p1[0] - Math.cos(ang - 0.58) * head, p1[1] - Math.sin(ang - 0.58) * head);
      ctx.lineTo(p1[0], p1[1]);
      ctx.lineTo(p1[0] - Math.cos(ang + 0.58) * head, p1[1] - Math.sin(ang + 0.58) * head);
      ctx.stroke();
    }
  } else if (op.type === 'accent') {
    const scalePop = t < 1 ? 0.35 + 0.65 * Math.min(1, t * 1.15) : 1;
    ctx.translate(op.cx, op.cy);
    ctx.scale(scalePop, scalePop);
    ctx.translate(-op.cx, -op.cy);
    drawMarginAccent(ctx, op.cx, op.cy, cell, op.color, op.seed, op.kind, {
      pastel: op.pastel,
      compact: op.compact,
    });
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

/** Paint a single animation frame (progress 0..1) of the self-doodling QR code! */
export function renderDoodleAnimFrame(ctx, animPlan, progress) {
  if (!animPlan) return;
  const { canvasRes, bg, cell, drawBase, ops, lightLifts, reinforcements } = animPlan;
  ctx.fillStyle = bg;
  ctx.fillRect(0, 0, canvasRes, canvasRes);

  // Base layer (clean finders + alignment + user brush strokes + optional mascot)
  drawBase(ctx, progress);

  const totalOps = ops.length;
  if (totalOps > 0) {
    const exact = Math.max(0, Math.min(1, progress)) * totalOps;
    const fullCount = Math.floor(exact);
    const frac = exact - fullCount;
    for (let i = 0; i < fullCount && i < totalOps; i++) {
      drawDoodleOp(ctx, ops[i], cell, 1);
    }
    if (fullCount < totalOps && frac > 0.01) {
      drawDoodleOp(ctx, ops[fullCount], cell, frac);
      // Cute subtle marker nib highlight at the active pen position while self-doodling!
      const curOp = ops[fullCount];
      let tipX = null;
      let tipY = null;
      if ((curOp.type === 'stroke' || curOp.type === 'chain') && curOp.pts.length >= 2) {
        const idx = Math.min(curOp.pts.length - 1, Math.max(1, Math.floor(frac * (curOp.pts.length - 1))));
        tipX = curOp.pts[idx][0];
        tipY = curOp.pts[idx][1];
      } else if (curOp.type === 'accent') {
        tipX = curOp.cx;
        tipY = curOp.cy;
      }
      if (tipX !== null && progress < 0.98) {
        ctx.save();
        ctx.fillStyle = 'rgba(0, 113, 227, 0.25)';
        ctx.beginPath();
        ctx.arc(tipX, tipY, cell * 0.52, 0, Math.PI * 2);
        ctx.fill();
        ctx.fillStyle = '#0071e3';
        ctx.beginPath();
        ctx.arc(tipX, tipY, Math.max(4, cell * 0.2), 0, Math.PI * 2);
        ctx.fill();
        ctx.restore();
      }
    }
  }

  // Apply clean white lifts & final contrast guard as the pen finishes so the final frame matches exportCanvas 1:1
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
/**
 * Draw Rebane's EXACT interactive Target-Dot Overlay onto the visible display canvas (never exported!).
 * - Dark target (expected=1): tiny filled center square with red ring; turns subtle green when cleanly hit!
 * - Light target (expected=0): tiny faint hollow red box; turns bright red X if ink accidentally covers it!
 */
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
          // Hit cleanly! Show subtle green dot in trace mode (or faint green check in inspect mode)
          ctx.fillStyle = highlightMode === 'trace' ? 'rgba(22, 163, 74, 0.88)' : 'rgba(34, 197, 94, 0.68)';
          ctx.fillRect(cx - half * 0.85, cy - half * 0.85, box * 0.85, box * 0.85);
        } else {
          // Needs dark ink here! Crisp dark core + unmistakable red frame (just like Rebane's video!)
          ctx.fillStyle = 'rgba(20, 20, 22, 0.88)';
          ctx.fillRect(cx - half, cy - half, box, box);
          ctx.strokeStyle = 'rgba(239, 68, 68, 0.96)';
          ctx.lineWidth = Math.max(1.4, cell * 0.055);
          ctx.strokeRect(cx - half, cy - half, box, box);
        }
      } else {
        if (ok) {
          // Cleanly white: ultra-light hollow red outline square so you know where to steer strokes around!
          ctx.strokeStyle = highlightMode === 'trace' ? 'rgba(239, 68, 68, 0.42)' : 'rgba(239, 68, 68, 0.25)';
          ctx.lineWidth = Math.max(1.1, cell * 0.045);
          ctx.strokeRect(cx - half, cy - half, box, box);
        } else {
          // Clash: ink accidentally crossed a white dot! Bright warning ring + tiny X!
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

/**
 * Draw clean paper + 3 crisp Finders (+ V2+ Alignment box) + user's pure freehand doodle ONLY!
 * Used for `✏ Trace & Doodle` mode — ZERO auto-stamped QR noise or clutter!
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
  const gx = (c) => (c + quiet) * cell;
  const gy = (r) => (r + quiet) * cell;

  // 1. Pure spotless paper background
  ectx.fillStyle = pal.bg;
  ectx.fillRect(0, 0, canvasRes, canvasRes);

  // 2. User's 100% pure hand-drawn artwork (ZERO background QR pixels!)
  ectx.drawImage(doodleCanvas, 0, 0);

  // 3. Draw 1-module protective white separator + crisp Corner Finders ON TOP of user strokes
  //    so a stray brushstroke can NEVER break phone-camera finder detection!
  const drawBase = (targetCtx) => {
    targetCtx.drawImage(doodleCanvas, 0, 0);
    const drawFinder = (r0, c0, col) => {
      const x0 = gx(c0);
      const y0 = gy(r0);
      targetCtx.fillStyle = pal.bg;
      targetCtx.fillRect(gx(Math.max(-1, c0 - 1)), gy(Math.max(-1, r0 - 1)), 9 * cell, 9 * cell);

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
        const x0 = gx(cc - 2);
        const y0 = gy(cr - 2);
        targetCtx.fillStyle = pal.br;
        targetCtx.fillRect(x0, y0, 5 * cell, 5 * cell);
        targetCtx.fillStyle = pal.bg;
        targetCtx.fillRect(x0 + cell, y0 + cell, 3 * cell, 3 * cell);
        targetCtx.fillStyle = pal.br;
        targetCtx.fillRect(x0 + 2 * cell, y0 + 2 * cell, cell, cell);
      }
    }
  };
  drawBase(ectx);

  let rawImg = ectx.getImageData(0, 0, canvasRes, canvasRes);
  let insp = inspectRenderedQr(qrInfo, rawImg, quiet);

  let animPlan = null;

  // Apply random connected doodle auto-fill OR explicit Auto-Heal!
  if (randomAutoFill || healLevel > 0) {
    const maxOkPerBlock = Math.floor(insp.maxCorrectable * (healLevel >= 2 ? 0.0 : 0.15));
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

    const darkFixes = need.filter((cl) => cl.expected === 1);
    const lightFixes = need.filter((cl) => cl.expected === 0);
    const ops = buildRandomFillOps(darkFixes, {
      cell,
      quiet,
      inkCol: pal.ink,
      pal,
      seed,
      isPastel: roundedFinders,
      textZone: null,
    });
    for (const op of ops) drawDoodleOp(ectx, op, cell, 1);

    const lightLifts = [];
    for (const cl of lightFixes) {
      const cx = gx(cl.c + 0.5);
      const cy = gy(cl.r + 0.5);
      const r = cell * 0.43;
      ectx.fillStyle = pal.bg;
      ectx.beginPath();
      ectx.arc(cx, cy, r, 0, Math.PI * 2);
      ectx.fill();
      lightLifts.push({ cx, cy, r });
    }

    // Surgical contrast check for phone cameras
    rawImg = ectx.getImageData(0, 0, canvasRes, canvasRes);
    const pxData = rawImg.data;
    const reinforcements = [];
    for (const cl of darkFixes) {
      const cx = gx(cl.c + 0.5);
      const cy = gy(cl.r + 0.5);
      const idx = (Math.round(cy) * canvasRes + Math.round(cx)) * 4;
      const lum = 0.299 * pxData[idx] + 0.587 * pxData[idx + 1] + 0.114 * pxData[idx + 2];
      if (lum > 85) {
        const r = cell * 0.36;
        ectx.fillStyle = pal.ink;
        ectx.beginPath();
        ectx.arc(cx, cy, r, 0, Math.PI * 2);
        ectx.fill();
        reinforcements.push({ cx, cy, r, color: pal.ink });
      }
    }

    rawImg = ectx.getImageData(0, 0, canvasRes, canvasRes);
    insp = inspectRenderedQr(qrInfo, rawImg, quiet);
    animPlan = { canvasRes, bg: pal.bg, cell, drawBase, ops, lightLifts, reinforcements };
  }

  insp.animPlan = animPlan;
  return insp;
}

/** Paint a faint tracing-paper ghost stencil onto the visible display canvas (NEVER exported!). */
export function drawGhostLightboxStencil(ctx, text, size, canvasRes, quiet) {
  const clean = String(text || '').trim();
  if (!clean) return;
  ctx.save();
  ctx.globalAlpha = 0.17;
  paintHandwrittenNoteBase(ctx, clean, size, canvasRes, quiet, {
    ink: '#111827',
    seed: 1,
    alignCenters: size >= 25 ? [6, size - 7] : [],
    vibe: 'clean',
  });
  ctx.restore();
}

/** Build ONE clean, sleek hand-lettered line using Rebane's ~0.34*cell pen weight (leaves clean alleys between 0-dots!). */
function buildLineArtwork(text, boxX, boxY, boxW, boxH, { strokeWidth, cell, seed = 1, underline = false }) {
  const clean = text.trim();
  if (!clean) return { letterStrokes: [], ribbons: [], fallbacks: [], bbox: null };
  const chars = Array.from(clean);
  const weights = chars.map((ch) => (ch === ' ' ? 0.44 : /[ilI!.,':]/.test(ch) ? 0.50 : /[MWmw@#]/.test(ch) ? 1.14 : 0.88));
  const totalW = weights.reduce((a, b) => a + b, 0);
  const gapRatio = 0.16;
  const maxUnitByHeight = boxH * (underline ? 0.52 : 0.60);
  const unitW = Math.min(maxUnitByHeight, boxW / Math.max(1, totalW + (chars.length - 1) * gapRatio));
  const charH = Math.min(boxH * (underline ? 0.72 : 0.88), unitW * 1.56);
  const linePxW = totalW * unitW + Math.max(0, chars.length - 1) * unitW * gapRatio;
  let curX = boxX + (boxW - linePxW) / 2;
  const startX = curX;
  const baseY = boxY + (boxH - charH) / 2 - (underline ? boxH * 0.08 : 0);
  const lw = Math.max(6.5, Math.min(strokeWidth, unitW * 0.34));

  const letterStrokes = [];
  const ribbons = [];
  const fallbacks = [];

  for (let i = 0; i < chars.length; i++) {
    const ch = chars[i];
    const cw = weights[i] * unitW;
    if (ch !== ' ') {
      const glyph = GLYPHS[ch] || GLYPHS[ch.toUpperCase()] || GLYPHS[ch.toLowerCase()];
      const tilt = (hash(i, seed, 3) - 0.5) * 0.10;
      const yBounce = (hash(i, seed, 5) - 0.5) * charH * 0.07;
      const cx = curX + cw / 2;
      const cy = baseY + charH / 2 + yBounce;
      if (glyph) {
        const cosT = Math.cos(tilt);
        const sinT = Math.sin(tilt);
        for (let s = 0; s < glyph.length; s++) {
          const pts = glyph[s].map(([px, py], pi) => {
            const lx = (px - 0.5) * cw + (hash(i * 19 + s, pi, seed) - 0.5) * lw * 0.08;
            const ly = (py - 0.5) * charH + (hash(i * 23 + s, pi, seed + 1) - 0.5) * lw * 0.08;
            return [cx + lx * cosT - ly * sinT, cy + lx * sinT + ly * cosT];
          });
          letterStrokes.push({ width: lw, pts });
        }
      } else {
        fallbacks.push({ ch, cx, cy, size: Math.round(charH * 0.92) });
      }
    }
    curX += cw + unitW * gapRatio;
  }

  if (underline) {
    const uy = baseY + charH + Math.max(lw * 1.1, boxH * 0.14);
    const x0 = startX - lw * 0.35;
    const x1 = startX + linePxW + lw * 0.35;
    const count = Math.max(8, Math.round((x1 - x0) / (cell * 0.65)));
    const pts = [];
    for (let k = 0; k <= count; k++) {
      const t = k / count;
      const wave = Math.sin(t * Math.PI * 3.0 + seed) * lw * 0.42;
      pts.push([x0 + (x1 - x0) * t, uy + wave]);
    }
    ribbons.push({ width: Math.max(7.5, lw * 1.04), pts, origPts: pts.map((p) => [p[0], p[1]]) });
  }

  return {
    letterStrokes,
    ribbons,
    fallbacks,
    bbox: {
      x0: startX - lw * 0.8,
      y0: baseY - lw * 0.8,
      x1: startX + linePxW + lw * 0.8,
      y1: baseY + charH + (underline ? lw * 2.2 : lw * 0.8),
    },
  };
}

function splitIntoQrZones(noteText, vibe = 'clean') {
  const raw = String(noteText || '').trim();
  const explicit = raw.split(/\r?\n/).map((l) => l.trim()).filter(Boolean);

  if (vibe === 'mascot') {
    if (!explicit.length) return { top: ['Hi!'], mid: ['sac-norad.net'], bot: [] };
    if (explicit.length === 1) {
      const words = explicit[0].split(/\s+/);
      return words.length <= 1 ? { top: ['Hi!'], mid: [explicit[0]], bot: [] } : { top: [words[0]], mid: [words.slice(1).join(' ')], bot: [] };
    }
    if (explicit.length === 2) return { top: [explicit[0]], mid: [explicit[1]], bot: [] };
    return { top: [explicit[0]], mid: explicit.length >= 4 ? [explicit[explicit.length - 1]] : [explicit.slice(1).join(' ')], bot: [] };
  }

  if (!raw) return { top: ['Hi!'], mid: ['check out my'], bot: ['sac-norad.net'] };
  if (explicit.length >= 3) {
    const n = explicit.length;
    if (n === 3) return { top: [explicit[0]], mid: [explicit[1]], bot: [explicit[2]] };
    if (n === 4) return { top: [explicit[0]], mid: explicit.slice(1, 3), bot: [explicit[3]] };
    return { top: [explicit[0]], mid: explicit.slice(1, 3), bot: explicit.slice(3, 5) };
  }
  if (explicit.length === 2) return { top: [explicit[0]], mid: [explicit[1]], bot: [] };

  const words = raw.split(/\s+/).filter(Boolean);
  if (words.length === 1) return { top: ['Hi!'], mid: [words[0]], bot: [] };
  if (words.length === 2) return { top: [words[0]], mid: [words[1]], bot: [] };
  if (words.length === 3) return { top: [words[0]], mid: [words[1]], bot: [words[2]] };
  const split = Math.ceil((words.length - 1) * 0.55);
  return { top: [words[0]], mid: [words.slice(1, 1 + split).join(' ')], bot: [words.slice(1 + split).join(' ')] };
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

function drawComicSparkle(ctx, cx, cy, cell, inkColor, { pastel = false, scale = 1.0 } = {}) {
  const r = cell * 0.46 * scale;
  const inner = cell * 0.21 * scale;
  ctx.save();
  ctx.translate(cx, cy);
  ctx.fillStyle = inkColor;
  ctx.beginPath();
  ctx.moveTo(0, -r * 1.2);
  ctx.quadraticCurveTo(inner * 0.6, -inner * 0.6, r * 1.12, 0);
  ctx.quadraticCurveTo(inner * 0.6, inner * 0.6, 0, r * 1.2);
  ctx.quadraticCurveTo(-inner * 0.6, inner * 0.6, -r * 1.12, 0);
  ctx.quadraticCurveTo(-inner * 0.6, -inner * 0.6, 0, -r * 1.2);
  ctx.closePath();
  ctx.fill();
  ctx.beginPath();
  ctx.arc(0, 0, cell * 0.32, 0, Math.PI * 2);
  ctx.fill();
  if (pastel) {
    ctx.fillStyle = '#fde68a';
    ctx.beginPath();
    ctx.arc(r * 0.88, -r * 0.82, Math.max(2.4, cell * 0.13), 0, Math.PI * 2);
    ctx.fill();
  }
  ctx.restore();
}

function drawMarginAccent(ctx, cx, cy, cell, color, seed, kind, { pastel = false, compact = false } = {}) {
  ctx.save();
  ctx.translate(cx, cy);
  ctx.strokeStyle = color;
  ctx.fillStyle = color;
  ctx.lineCap = 'round';
  ctx.lineJoin = 'round';
  const coreR = compact ? cell * 0.30 : cell * 0.34;

  if (kind === 'sparkle') {
    ctx.restore();
    drawComicSparkle(ctx, cx, cy, cell, color, { pastel, scale: compact ? 0.80 : 0.94 });
    return;
  }
  if (kind === 'star') {
    const r = cell * (compact ? 0.38 : 0.44);
    ctx.lineWidth = Math.max(2.6, cell * 0.20);
    for (let k = 0; k < 3; k++) {
      const a = (k / 3) * Math.PI + (hash(seed, k, 9) - 0.5) * 0.18;
      ctx.beginPath();
      ctx.moveTo(-Math.cos(a) * r * 1.15, -Math.sin(a) * r * 1.15);
      ctx.lineTo(Math.cos(a) * r * 1.15, Math.sin(a) * r * 1.15);
      ctx.stroke();
    }
    ctx.beginPath();
    ctx.arc(0, 0, coreR, 0, Math.PI * 2);
    ctx.fill();
  } else if (kind === 'heart') {
    const s = cell * (compact ? 0.38 : 0.44);
    ctx.beginPath();
    ctx.moveTo(0, s * 0.88);
    ctx.bezierCurveTo(-s * 1.25, 0.05 * s, -s * 1.2, -s * 0.94, -s * 0.46, -s * 0.85);
    ctx.bezierCurveTo(-s * 0.1, -s * 0.8, 0, -s * 0.46, 0, -s * 0.32);
    ctx.bezierCurveTo(0, -s * 0.46, s * 0.1, -s * 0.8, s * 0.46, -s * 0.85);
    ctx.bezierCurveTo(s * 1.2, -s * 0.94, s * 1.25, 0.05 * s, 0, s * 0.88);
    ctx.fill();
    ctx.beginPath();
    ctx.arc(0, 0, coreR * 0.9, 0, Math.PI * 2);
    ctx.fill();
  } else if (kind === 'arrow') {
    const r = cell * 0.42;
    const ang = Math.floor(hash(seed, 4, 11) * 4) * (Math.PI / 2) + (hash(seed, 5, 11) - 0.5) * 0.35;
    ctx.rotate(ang);
    ctx.lineWidth = Math.max(2.6, cell * 0.24);
    ctx.beginPath();
    ctx.moveTo(-r * 1.05, 0);
    ctx.lineTo(r * 0.88, 0);
    ctx.moveTo(r * 0.24, -r * 0.6);
    ctx.lineTo(r * 0.92, 0);
    ctx.lineTo(r * 0.24, r * 0.6);
    ctx.stroke();
    ctx.beginPath();
    ctx.arc(0, 0, coreR, 0, Math.PI * 2);
    ctx.fill();
  } else if (kind === 'tick') {
    const ang = (hash(seed, 2, 13) - 0.5) * 1.4;
    ctx.rotate(ang);
    ctx.lineWidth = Math.max(5.2, cell * 0.48);
    ctx.beginPath();
    ctx.moveTo(-cell * 0.24, 0);
    ctx.lineTo(cell * 0.24, 0);
    ctx.stroke();
  } else {
    ctx.beginPath();
    ctx.arc(0, 0, coreR, 0, Math.PI * 2);
    ctx.fill();
  }

  ctx.restore();
}

export function buildNoteLayout(noteText, size, canvasRes, quiet, { seed = 1, alignCenters = [], vibe = 'clean' } = {}) {
  const total = size + quiet * 2;
  const cell = canvasRes / total;
  const gx = (c) => (c + quiet) * cell;
  const gy = (r) => (r + quiet) * cell;
  const strokeW = Math.max(7.5, cell * 0.46);
  const hasAlign = alignCenters.length >= 2;
  const alignC = hasAlign ? alignCenters[alignCenters.length - 1] : -1;
  const freeRightCol = size >= 29 ? size - 8.8 : size >= 25 ? size - 6.8 : size - 0.6;

  const zones = splitIntoQrZones(noteText, vibe);
  const letterStrokes = [];
  const ribbons = [];
  const fallbacks = [];
  const textBoxes = [];

  const pushLine = (line, bx, by, bw, bh, opts) => {
    const res = buildLineArtwork(line, bx, by, bw, bh, { cell, ...opts });
    letterStrokes.push(...res.letterStrokes);
    ribbons.push(...res.ribbons);
    fallbacks.push(...res.fallbacks);
    if (res.bbox) textBoxes.push(res.bbox);
  };

  if (vibe === 'mascot') {
    const topX = gx(9.1);
    const topW = Math.max(cell * 4.5, gx(size - 9.1) - topX);
    const topY = gy(0.2);
    const topH = gy(5.4) - topY;
    zones.top.forEach((line, i) => {
      pushLine(line, topX, topY + i * (topH / zones.top.length), topW, topH / zones.top.length, {
        strokeWidth: strokeW * 1.05,
        seed: seed * 13 + i * 31,
        underline: false,
      });
    });

    const midX = gx(0.6);
    const midEndCol = size >= 25 ? freeRightCol : size * 0.54;
    const midW = Math.max(cell * 8, gx(midEndCol) - midX);
    const midY = gy(9.3);
    const midH = gy(size >= 29 ? 17.8 : size >= 25 ? 15.6 : 13.0) - midY;
    zones.mid.forEach((line, i) => {
      pushLine(line, midX, midY + i * (midH / zones.mid.length), midW, midH / zones.mid.length, {
        strokeWidth: strokeW * 1.08,
        seed: seed * 29 + i * 47 + 100,
        underline: i === zones.mid.length - 1,
      });
    });

    const mascotZoneLeft = 9.4;
    const mascotZoneRight = hasAlign ? alignC - 2.6 : size - 0.6;
    const mascotZoneTop = size >= 29 ? 18.2 : size >= 25 ? 16.0 : 10.6;
    const mascotZoneBot = size - 0.6;
    const mcX = gx((mascotZoneLeft + mascotZoneRight) / 2);
    const mcY = gy((mascotZoneTop + mascotZoneBot) / 2 + 0.4);
    const maxU = Math.min(
      ((mascotZoneRight - mascotZoneLeft) * cell) / 9.2,
      ((mascotZoneBot - mascotZoneTop) * cell) / 10.0,
    );

    return {
      letterStrokes,
      ribbons,
      fallbacks,
      textBoxes,
      mascot: { cx: mcX, cy: mcY, u: Math.max(cell * 0.72, maxU) },
    };
  }

  const topX = gx(9.1);
  const topW = Math.max(cell * 4.2, gx(size - 9.1) - topX);
  const topY = gy(0.2);
  const topH = gy(5.4) - topY;
  const topRowH = topH / Math.max(1, zones.top.length);
  zones.top.forEach((line, i) => {
    pushLine(line, topX, topY + i * topRowH, topW, topRowH, {
      strokeWidth: strokeW * 1.0,
      seed: seed * 13 + i * 31,
      underline: false,
    });
  });

  const midX = gx(0.7);
  const midW = Math.max(cell * 10, gx(freeRightCol) - midX);
  const midY = gy(9.35);
  const midBotGrid = hasAlign ? Math.min(size - 8.3, alignC - 2.35) : size - 8.1;
  const midH = Math.max(cell * 4.2, gy(midBotGrid) - midY);
  const midRowH = midH / Math.max(1, zones.mid.length);
  zones.mid.forEach((line, i) => {
    pushLine(line, midX, midY + i * midRowH, midW, midRowH, {
      strokeWidth: strokeW * 1.08,
      seed: seed * 29 + i * 47 + 100,
      underline: i === zones.mid.length - 1,
    });
  });

  if (zones.bot.length > 0) {
    if (!hasAlign) {
      const botX = gx(9.0);
      const botW = gx(size - 0.5) - botX;
      const botY = gy(size - 7.5);
      const botH = gy(size - 0.3) - botY;
      const botRowH = botH / Math.max(1, zones.bot.length);
      zones.bot.forEach((line, i) => {
        pushLine(line, botX, botY + i * botRowH, botW, botRowH, {
          strokeWidth: strokeW * 1.0,
          seed: seed * 43 + i * 59 + 200,
          underline: true,
        });
      });
    } else {
      const sideX = gx(9.2);
      const sideW = Math.max(cell * 6.0, gx(alignC - 2.55) - sideX);
      if (zones.bot.length === 1) {
        const botY = gy(alignC - 1.6);
        const botH = gy(size - 0.5) - botY;
        pushLine(zones.bot[0], sideX, botY, sideW, botH, {
          strokeWidth: strokeW * 1.02,
          seed: seed * 43 + 200,
          underline: true,
        });
      } else {
        const sideLines = zones.bot.slice(0, -1);
        const lastLine = zones.bot[zones.bot.length - 1];
        const sideY = gy(alignC - 2.2);
        const sideH = gy(alignC + 2.3) - sideY;
        const sideRowH = sideH / Math.max(1, sideLines.length);
        sideLines.forEach((line, i) => {
          pushLine(line, sideX, sideY + i * sideRowH, sideW, sideRowH, {
            strokeWidth: strokeW * 0.96,
            seed: seed * 43 + i * 59 + 200,
            underline: true,
          });
        });
        const stripY = gy(alignC + 2.55);
        const stripH = Math.max(cell * 3.0, gy(size - 0.25) - stripY);
        pushLine(lastLine, sideX, stripY, Math.max(sideW, gx(freeRightCol) - sideX), stripH, {
          strokeWidth: strokeW * 0.98,
          seed: seed * 61 + 250,
          underline: true,
        });
      }
    }
  }

  return { letterStrokes, ribbons, fallbacks, textBoxes, mascot: null };
}

export function paintHandwrittenNoteBase(
  ctx,
  noteText,
  size,
  canvasRes,
  quiet,
  { ink = '#1e182e', seed = 1, alignCenters = [], vibe = 'clean' } = {},
) {
  const layout = buildNoteLayout(noteText, size, canvasRes, quiet, { seed, alignCenters, vibe });

  if (layout.mascot) {
    drawCuteMascotArt(ctx, layout.mascot.cx, layout.mascot.cy, layout.mascot.u, ink);
  }

  ctx.save();
  ctx.strokeStyle = ink;
  ctx.fillStyle = ink;
  ctx.lineCap = 'round';
  ctx.lineJoin = 'round';
  for (const s of layout.letterStrokes) {
    ctx.lineWidth = s.width;
    strokeSmoothPolyline(ctx, s.pts);
  }
  for (const r of layout.ribbons) {
    ctx.lineWidth = r.width;
    strokeSmoothPolyline(ctx, r.pts);
  }
  for (const fb of layout.fallbacks) {
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.font = `800 ${fb.size}px "Comic Sans MS", "Bradley Hand", "Segoe Print", cursive, sans-serif`;
    ctx.fillText(fb.ch, fb.cx, fb.cy);
  }
  ctx.restore();

  return layout;
}

export function buildNoteTextMask(noteCanvas, size, canvasRes, quiet, noteLayout = null) {
  const total = size + quiet * 2;
  const cell = canvasRes / total;
  const nData = noteCanvas.getContext('2d', { willReadFrequently: true }).getImageData(0, 0, canvasRes, canvasRes).data;
  const onStroke = Array.from({ length: size }, () => new Uint8Array(size));
  const nearText = Array.from({ length: size }, () => new Uint8Array(size));

  const isDarkPx = (px, py) => {
    const x = Math.max(0, Math.min(canvasRes - 1, px));
    const y = Math.max(0, Math.min(canvasRes - 1, py));
    const i = (y * canvasRes + x) * 4;
    if (nData[i + 3] < 70) return false;
    const lum = 0.299 * nData[i] + 0.587 * nData[i + 1] + 0.114 * nData[i + 2];
    return lum < 145;
  };

  for (let r = 0; r < size; r++) {
    for (let c = 0; c < size; c++) {
      const cx = Math.round((c + quiet + 0.5) * cell);
      const cy = Math.round((r + quiet + 0.5) * cell);
      const step = Math.max(2, Math.round(cell * 0.28));
      if (isDarkPx(cx, cy)) onStroke[r][c] = 1;
      if (
        onStroke[r][c] ||
        isDarkPx(cx - step, cy) ||
        isDarkPx(cx + step, cy) ||
        isDarkPx(cx, cy - step) ||
        isDarkPx(cx, cy + step)
      ) {
        nearText[r][c] = 1;
      }
    }
  }

  const textZone = Array.from({ length: size }, () => new Uint8Array(size));
  for (let r = 0; r < size; r++) {
    for (let c = 0; c < size; c++) {
      const cx = (c + quiet + 0.5) * cell;
      const cy = (r + quiet + 0.5) * cell;
      if (nearText[r][c]) {
        for (let dr = -1; dr <= 1; dr++) {
          for (let dc = -1; dc <= 1; dc++) {
            const nr = r + dr;
            const nc = c + dc;
            if (nr >= 0 && nr < size && nc >= 0 && nc < size) textZone[nr][nc] = 1;
          }
        }
      }
      if (noteLayout?.textBoxes) {
        const pad = cell * 0.65;
        for (const b of noteLayout.textBoxes) {
          if (cx >= b.x0 - pad && cx <= b.x1 + pad && cy >= b.y0 - pad && cy <= b.y1 + pad) {
            textZone[r][c] = 1;
          }
        }
      }
      if (noteLayout?.mascot) {
        const m = noteLayout.mascot;
        if (Math.hypot(cx - m.cx, cy - m.cy) <= m.u * 4.45) {
          textZone[r][c] = 1;
        }
      }
    }
  }

  return { onStroke, nearText, textZone };
}

function waveRibbonsToMatrix(ribbons, qrInfo, cell, quiet, absorbedCells) {
  const { size, matrix, roles } = qrInfo;
  const gx = (c) => (c + quiet + 0.5) * cell;
  const gy = (r) => (r + quiet + 0.5) * cell;

  for (const s of ribbons) {
    const pinned = new WeakSet();
    for (let r = 0; r < size; r++) {
      for (let c = 0; c < size; c++) {
        if (roles[r][c] <= ROLE.ALIGN || matrix[r][c] !== 1 || absorbedCells.has(`${r},${c}`)) continue;
        const cx = gx(c);
        const cy = gy(r);
        let bestIdx = -1;
        let bestD = cell * 0.85;
        for (let i = 0; i < s.pts.length; i++) {
          const d = Math.hypot(s.pts[i][0] - cx, s.pts[i][1] - cy);
          if (d < bestD) {
            bestD = d;
            bestIdx = i;
          }
        }
        if (bestIdx >= 0) {
          const orig = s.origPts[bestIdx];
          const dy = Math.max(-cell * 0.65, Math.min(cell * 0.65, cy - orig[1]));
          s.pts[bestIdx][1] = orig[1] + dy;
          pinned.add(s.pts[bestIdx]);
        }
      }
    }
    for (let pass = 0; pass < 2; pass++) {
      for (let i = 1; i < s.pts.length - 1; i++) {
        if (pinned.has(s.pts[i])) continue;
        s.pts[i][1] = s.pts[i - 1][1] * 0.25 + s.pts[i][1] * 0.5 + s.pts[i + 1][1] * 0.25;
      }
    }
  }
}

export function renderDoodleNoteQr(
  ectx,
  qrInfo,
  noteCanvas,
  doodleCanvas,
  { canvasRes = 1024, quiet = 4, pal, seed = 1, healLevel = 0, autoGuard = true, vibe = 'clean', noteLayout = null } = {},
) {
  const { size, roles, blocks } = qrInfo;
  const total = size + quiet * 2;
  const cell = canvasRes / total;
  const gx = (c) => (c + quiet) * cell;
  const gy = (r) => (r + quiet) * cell;
  const isPastel = vibe !== 'clean';
  const inkCol = vibe === 'clean' ? pal.ink : pal.ink === '#141416' ? '#1e182e' : pal.ink;

  const { onStroke, textZone } = buildNoteTextMask(noteCanvas, size, canvasRes, quiet, noteLayout);
  // Keep strong ~72% real-world ECC safety margin at healLevel=0 so real phone cameras scan reliably through screen glare & blur!
  const maxAllowedRatio = !autoGuard && healLevel === 0 ? 0.72 : healLevel >= 2 ? 0.0 : healLevel === 1 ? 0.14 : 0.28;

  ectx.fillStyle = pal.bg;
  ectx.fillRect(0, 0, canvasRes, canvasRes);
  ectx.drawImage(noteCanvas, 0, 0);
  ectx.drawImage(doodleCanvas, 0, 0);
  const preInsp = inspectRenderedQr(qrInfo, ectx.getImageData(0, 0, canvasRes, canvasRes), quiet);
  const maxOkPerBlock = Math.floor(preInsp.maxCorrectable * maxAllowedRatio);

  const damageCost = (arr) =>
    arr.reduce((sum, cl) => {
      if (cl.expected === 0 && onStroke[cl.r][cl.c]) return sum + 60;
      if (textZone[cl.r][cl.c]) return sum + 32;
      return sum + (cl.expected === 0 ? 3.0 : 1.0);
    }, 0);

  const preAbsorbedCells = new Set();
  const preBadByBlock = blocks.map(() => new Map());
  for (const cl of preInsp.clashes) {
    if (cl.role > ROLE.VERSION && cl.meta) {
      const bm = preBadByBlock[cl.meta.b];
      if (!bm.has(cl.meta.byteIdx)) bm.set(cl.meta.byteIdx, []);
      bm.get(cl.meta.byteIdx).push(cl);
    }
  }
  for (let b = 0; b < preBadByBlock.length; b++) {
    const bm = preBadByBlock[b];
    if (bm.size === 0) continue;
    const sorted = Array.from(bm.entries()).sort((a, b2) => damageCost(a[1]) - damageCost(b2[1]));
    const keep = Math.min(bm.size, maxOkPerBlock);
    for (let i = sorted.length - keep; i < sorted.length; i++) {
      for (const cl of sorted[i][1]) preAbsorbedCells.add(`${cl.r},${cl.c}`);
    }
  }

  const ribbons = (noteLayout?.ribbons || []).map((r) => ({
    width: r.width,
    pts: r.pts.map((p) => [p[0], p[1]]),
    origPts: r.origPts.map((p) => [p[0], p[1]]),
  }));
  waveRibbonsToMatrix(ribbons, qrInfo, cell, quiet, preAbsorbedCells);

  const fTl = vibe === 'clean' ? pal.tl : pal.tl === '#141416' ? inkCol : pal.tl;
  const fTr = vibe === 'clean' ? pal.tr : pal.tr === '#141416' ? inkCol : pal.tr;
  const fBl = vibe === 'clean' ? pal.bl : pal.bl === '#141416' ? inkCol : pal.bl;
  const fBr = vibe === 'clean' ? pal.br : pal.br === '#141416' ? inkCol : pal.br;

  const drawBase = (targetCtx, progress = 1) => {
    const drawFinder = (r0, c0, col) => {
      const x0 = gx(c0);
      const y0 = gy(r0);
      const rad = isPastel ? cell * 0.44 : cell * 0.14;
      const drawBox = (x, y, w, h, rx, fill) => {
        targetCtx.fillStyle = fill;
        targetCtx.beginPath();
        if (targetCtx.roundRect) targetCtx.roundRect(x, y, w, h, rx);
        else targetCtx.rect(x, y, w, h);
        targetCtx.fill();
      };
      drawBox(x0, y0, 7 * cell, 7 * cell, rad, col);
      drawBox(x0 + cell, y0 + cell, 5 * cell, 5 * cell, rad * 0.65, pal.bg);
      drawBox(x0 + 2 * cell, y0 + 2 * cell, 3 * cell, 3 * cell, rad * 0.45, col);
    };
    drawFinder(0, 0, fTl);
    drawFinder(0, size - 7, fTr);
    drawFinder(size - 7, 0, fBl);

    if (noteLayout?.mascot) {
      targetCtx.save();
      targetCtx.globalAlpha = Math.min(1, progress * 3.5);
      drawCuteMascotArt(targetCtx, noteLayout.mascot.cx, noteLayout.mascot.cy, noteLayout.mascot.u, inkCol);
      targetCtx.restore();
    }

    targetCtx.drawImage(doodleCanvas, 0, 0);

    for (const cr of qrInfo.alignCenters) {
      for (const cc of qrInfo.alignCenters) {
        if (roles[cr][cc] !== ROLE.ALIGN) continue;
        const x0 = gx(cc - 2);
        const y0 = gy(cr - 2);
        targetCtx.fillStyle = fBr;
        targetCtx.beginPath();
        if (targetCtx.roundRect) targetCtx.roundRect(x0, y0, 5 * cell, 5 * cell, isPastel ? cell * 0.42 : cell * 0.25);
        else targetCtx.rect(x0, y0, 5 * cell, 5 * cell);
        targetCtx.fill();
        targetCtx.fillStyle = pal.bg;
        targetCtx.fillRect(x0 + cell, y0 + cell, 3 * cell, 3 * cell);
        targetCtx.fillStyle = fBr;
        targetCtx.fillRect(x0 + 2 * cell, y0 + 2 * cell, cell, cell);
      }
    }
  };

  ectx.fillStyle = pal.bg;
  ectx.fillRect(0, 0, canvasRes, canvasRes);
  drawBase(ectx, 1);

  // Build ordered text + underline stroke ops (drawn FIRST in the self-doodling animation!)
  const textOps = [];
  if (noteLayout) {
    for (const s of noteLayout.letterStrokes) {
      textOps.push({ type: 'stroke', pts: s.pts, width: s.width, color: inkCol });
    }
    for (const r of ribbons) {
      textOps.push({ type: 'stroke', pts: r.pts, width: r.width, color: inkCol });
    }
    for (const fb of noteLayout.fallbacks || []) {
      textOps.push({ type: 'fallback', ch: fb.ch, cx: fb.cx, cy: fb.cy, size: fb.size, color: inkCol });
    }
    for (const op of textOps) drawDoodleOp(ectx, op, cell, 1);
  } else {
    ectx.drawImage(noteCanvas, 0, 0);
  }

  let rawImg = ectx.getImageData(0, 0, canvasRes, canvasRes);
  let insp = inspectRenderedQr(qrInfo, rawImg, quiet);

  const fixSet = new Set();
  const fixList = [];
  const addFix = (cl) => {
    const k = `${cl.r},${cl.c}`;
    if (fixSet.has(k)) return;
    fixSet.add(k);
    fixList.push(cl);
  };

  for (let r = 0; r < size; r++) {
    for (let c = 0; c < size; c++) {
      const role = roles[r][c];
      if (role >= ROLE.TIMING && role <= ROLE.VERSION) {
        addFix({ r, c, expected: qrInfo.matrix[r][c], role, meta: null });
      }
    }
  }
  for (const cl of insp.clashes) {
    if (cl.role <= ROLE.VERSION) addFix(cl);
  }

  const badByBlock = blocks.map(() => new Map());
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
    const toFix = Math.max(0, bm.size - maxOkPerBlock);
    for (let i = 0; i < toFix; i++) {
      for (const cl of sorted[i][1]) addFix(cl);
    }
    for (let i = toFix; i < sorted.length; i++) {
      absorbedBytes.add(`${b}:${sorted[i][0]}`);
    }
  }

  const darkFixes = fixList.filter((cl) => cl.expected === 1);
  const lightFixes = fixList.filter((cl) => cl.expected === 0);

  // Randomly connect remaining dark dots into playful 8-neighbor organic squiggles, curved arrows, hearts & sparkles!
  const fillOps = buildRandomFillOps(darkFixes, {
    cell,
    quiet,
    inkCol,
    pal,
    seed,
    isPastel,
    textZone,
  });
  for (const op of fillOps) drawDoodleOp(ectx, op, cell, 1);

  const lightLifts = [];
  for (const cl of lightFixes) {
    const cx = gx(cl.c + 0.5);
    const cy = gy(cl.r + 0.5);
    const r = cl.role <= ROLE.VERSION ? cell * 0.44 : healLevel >= 2 ? cell * 0.41 : cell * 0.36;
    ectx.fillStyle = pal.bg;
    ectx.beginPath();
    ectx.arc(cx, cy, r, 0, Math.PI * 2);
    ectx.fill();
    lightLifts.push({ cx, cy, r });
  }

  rawImg = ectx.getImageData(0, 0, canvasRes, canvasRes);
  const pxData = rawImg.data;
  const sampleLum = (px, py) => {
    const x = Math.max(0, Math.min(canvasRes - 1, Math.round(px)));
    const y = Math.max(0, Math.min(canvasRes - 1, Math.round(py)));
    const idx = (y * canvasRes + x) * 4;
    return 0.299 * pxData[idx] + 0.587 * pxData[idx + 1] + 0.114 * pxData[idx + 2];
  };

  const reinforcements = [];
  const off = cell * 0.15;
  for (let r = 0; r < size; r++) {
    for (let c = 0; c < size; c++) {
      const role = roles[r][c];
      if (role === ROLE.FINDER || role === ROLE.ALIGN) continue;
      const meta = qrInfo.cellMeta[r][c];
      if (meta && absorbedBytes.has(`${meta.b}:${meta.byteIdx}`)) continue;

      const cx = gx(c + 0.5);
      const cy = gy(r + 0.5);
      const expected = qrInfo.matrix[r][c];
      const lums = [
        sampleLum(cx, cy),
        sampleLum(cx - off, cy),
        sampleLum(cx + off, cy),
        sampleLum(cx, cy - off),
        sampleLum(cx, cy + off),
      ];
      if (expected === 1 && Math.max(...lums) > 95) {
        const rad = role <= ROLE.VERSION ? cell * 0.39 : cell * 0.35;
        ectx.fillStyle = inkCol;
        ectx.beginPath();
        ectx.arc(cx, cy, rad, 0, Math.PI * 2);
        ectx.fill();
        reinforcements.push({ cx, cy, r: rad, color: inkCol });
      } else if (expected === 0 && Math.min(...lums) < 185) {
        const rad = role <= ROLE.VERSION ? cell * 0.44 : cell * 0.39;
        ectx.fillStyle = pal.bg;
        ectx.beginPath();
        ectx.arc(cx, cy, rad, 0, Math.PI * 2);
        ectx.fill();
        reinforcements.push({ cx, cy, r: rad, color: pal.bg });
      }
    }
  }

  if (reinforcements.length) rawImg = ectx.getImageData(0, 0, canvasRes, canvasRes);
  const finalInsp = inspectRenderedQr(qrInfo, rawImg, quiet);
  finalInsp.animPlan = {
    canvasRes,
    bg: pal.bg,
    cell,
    drawBase,
    ops: [...textOps, ...fillOps],
    lightLifts,
    reinforcements,
  };
  return finalInsp;
}
