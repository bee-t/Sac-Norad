// Handwritten Marker Text + Doodle Embellishment Renderer for QR Art Studio
// Turns any user-typed note into a working, scannable handwritten QR code (inspired by Rebane's QR doodler):
// 1. Auto-lays out the user's message across the 3 open QR zones (Top Slot, Middle Band, Bottom-Right Block)
//    in chunky, slightly wobbly hand-drawn marker strokes.
// 2. Uses GF(2) qart solving to morph the QR bits to match the handwriting.
// 3. Replaces remaining needed dark QR modules with hand-drawn wavy underlines, arrows, stars (*),
//    hearts, smileys, and sparkles — ZERO boring square QR pixels!

import { ROLE, inspectRenderedQr } from './qrArtEngine.js?v=150';

function hash(a, b, seed = 1) {
  let n = Math.imul(a * 374761393 + b * 668265263 + seed * 1442695041, 1274126177);
  n = (n ^ (n >>> 13)) >>> 0;
  return (n & 0xffff) / 65535;
}

// Single-stroke hand-lettered marker glyphs in normalized [0..1] x [0..1] box
// Each stroke is an array of [x, y] points connected smoothly with organic marker wobble.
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

function drawMarkerPolyline(ctx, pts, seed) {
  if (pts.length < 2) return;
  ctx.beginPath();
  ctx.moveTo(pts[0][0], pts[0][1]);
  if (pts.length === 2) {
    const mx = (pts[0][0] + pts[1][0]) / 2 + (hash(seed, 1, 7) - 0.5) * 3.5;
    const my = (pts[0][1] + pts[1][1]) / 2 + (hash(seed, 2, 7) - 0.5) * 3.5;
    ctx.quadraticCurveTo(mx, my, pts[1][0], pts[1][1]);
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

function drawHandTextLine(ctx, text, boxX, boxY, boxW, boxH, { color, strokeWidth, seed = 1, underline = false, burst = false }) {
  const clean = text.trim();
  if (!clean) return;
  const chars = Array.from(clean);
  const weights = chars.map((ch) => (ch === ' ' ? 0.48 : /[ilI!.,':]/.test(ch) ? 0.52 : /[MWmw@#]/.test(ch) ? 1.15 : 0.9));
  const totalW = weights.reduce((a, b) => a + b, 0);
  const gapRatio = 0.14;
  // Cap unitW nicely so short words ("Hi!", "special") look natural & hand-lettered instead of awkwardly stretched!
  const maxUnitByHeight = boxH * (underline ? 0.48 : 0.56);
  const unitW = Math.min(maxUnitByHeight, boxW / Math.max(1, totalW + (chars.length - 1) * gapRatio));
  const charH = Math.min(boxH * (underline ? 0.72 : 0.84), unitW * 1.55);
  const linePxW = totalW * unitW + Math.max(0, chars.length - 1) * unitW * gapRatio;
  let curX = boxX + (boxW - linePxW) / 2;
  const baseY = boxY + (boxH - charH) / 2 - (underline ? boxH * 0.08 : 0);

  ctx.save();
  ctx.strokeStyle = color;
  ctx.lineWidth = Math.max(5.5, Math.min(strokeWidth, unitW * 0.38));
  ctx.lineCap = 'round';
  ctx.lineJoin = 'round';

  for (let i = 0; i < chars.length; i++) {
    const ch = chars[i];
    const cw = weights[i] * unitW;
    if (ch !== ' ') {
      const glyph = GLYPHS[ch] || GLYPHS[ch.toUpperCase()] || GLYPHS[ch.toLowerCase()];
      const tilt = (hash(i, seed, 3) - 0.5) * 0.13;
      const yBounce = (hash(i, seed, 5) - 0.5) * charH * 0.11;
      const cx = curX + cw / 2;
      const cy = baseY + charH / 2 + yBounce;
      if (glyph) {
        ctx.save();
        ctx.translate(cx, cy);
        ctx.rotate(tilt);
        for (let s = 0; s < glyph.length; s++) {
          const pts = glyph[s].map(([px, py], pi) => [
            (px - 0.5) * cw + (hash(i * 19 + s, pi, seed) - 0.5) * strokeWidth * 0.18,
            (py - 0.5) * charH + (hash(i * 23 + s, pi, seed + 1) - 0.5) * strokeWidth * 0.18,
          ]);
          drawMarkerPolyline(ctx, pts, seed * 31 + i * 7 + s);
        }
        ctx.restore();
      } else {
        // Fallback for non-Latin / emoji characters
        ctx.fillStyle = color;
        ctx.textAlign = 'center';
        ctx.textBaseline = 'middle';
        ctx.font = `800 ${Math.round(charH * 0.95)}px "Comic Sans MS", "Bradley Hand", "Segoe Print", cursive, sans-serif`;
        ctx.fillText(ch, cx, cy);
      }
    }
    curX += cw + unitW * gapRatio;
  }

  // Optional cute wavy hand-drawn marker underline (just like "check out" & "website AT" in Rebane's doodle!)
  if (underline) {
    const uy = baseY + charH + Math.max(strokeWidth * 0.85, boxH * 0.12);
    const x0 = boxX + (boxW - linePxW) / 2 - strokeWidth * 0.4;
    const x1 = x0 + linePxW + strokeWidth * 0.8;
    const waves = Math.max(4, Math.round((x1 - x0) / (strokeWidth * 4.2)));
    const pts = [];
    for (let k = 0; k <= waves; k++) {
      const t = k / waves;
      const amp = (k % 2 === 0 ? -1 : 1) * strokeWidth * 0.55;
      pts.push([x0 + (x1 - x0) * t, uy + amp + (hash(k, seed, 17) - 0.5) * strokeWidth * 0.35]);
    }
    drawMarkerPolyline(ctx, pts, seed * 97);
  }

  // Optional sunburst accent ticks around an emphasis word ("epic")
  if (burst) {
    const cx = boxX + boxW / 2;
    const cy = baseY + charH / 2;
    const rx = linePxW * 0.58;
    const ry = charH * 0.66;
    for (let k = 0; k < 10; k++) {
      const ang = (k / 10) * Math.PI * 2 + 0.25;
      ctx.beginPath();
      ctx.moveTo(cx + Math.cos(ang) * rx, cy + Math.sin(ang) * ry);
      ctx.lineTo(cx + Math.cos(ang) * (rx + strokeWidth * 1.4), cy + Math.sin(ang) * (ry + strokeWidth * 1.4));
      ctx.stroke();
    }
  }

  ctx.restore();
}

/** Split a user's note cleanly into the 3 open handwritten zones of a QR code (Top Slot, Middle Band, Bottom-Right). */
function splitIntoQrZones(noteText) {
  const raw = String(noteText || '').trim();
  if (!raw) {
    return {
      top: ['Hi!', 'check'],
      mid: ['out my epic'],
      bot: ['website at', 'SAC-NORAD'],
    };
  }

  // Respect explicit user line breaks if they typed multiple lines
  const explicitLines = raw.split(/\r?\n/).map((l) => l.trim()).filter(Boolean);
  if (explicitLines.length >= 3) {
    const n = explicitLines.length;
    if (n === 3) return { top: [explicitLines[0]], mid: [explicitLines[1]], bot: [explicitLines[2]] };
    if (n === 4) return { top: explicitLines.slice(0, 2), mid: [explicitLines[2]], bot: [explicitLines[3]] };
    const topEnd = Math.max(1, Math.floor(n * 0.36));
    const midEnd = Math.max(topEnd + 1, Math.floor(n * 0.64));
    return {
      top: explicitLines.slice(0, topEnd),
      mid: explicitLines.slice(topEnd, midEnd),
      bot: explicitLines.slice(midEnd),
    };
  }

  // Auto-flow single-paragraph note into Top Slot (narrow), Middle Band (wide), Bottom-Right (medium)
  const words = raw.split(/\s+/).filter(Boolean);
  if (words.length === 1) {
    return { top: ['Hi!'], mid: [words[0]], bot: ['scan me!'] };
  }
  if (words.length === 2) {
    return { top: [words[0]], mid: [words[1]], bot: ['★ ★ ★'] };
  }
  if (words.length === 3) {
    return { top: [words[0]], mid: [words[1]], bot: [words[2]] };
  }

  // Distribute words proportionally: ~25% narrow top slot, ~40% full-width middle band, ~35% bottom-right block
  const topWords = [];
  const midWords = [];
  const botWords = [];
  let topChars = 0;
  let midChars = 0;
  const totalChars = raw.length;

  for (let i = 0; i < words.length; i++) {
    const w = words[i];
    if (topWords.length === 0 || (topChars + w.length <= Math.max(9, totalChars * 0.24) && topWords.length < 3 && i < words.length - 2)) {
      topWords.push(w);
      topChars += w.length + 1;
    } else if (midWords.length === 0 || (midChars + w.length <= Math.max(13, totalChars * 0.42) && i < words.length - 1)) {
      midWords.push(w);
      midChars += w.length + 1;
    } else {
      botWords.push(w);
    }
  }

  const wrapPairs = (arr, maxChars) => {
    const out = [];
    let cur = '';
    for (const w of arr) {
      if (cur && cur.length + 1 + w.length > maxChars) {
        out.push(cur);
        cur = w;
      } else {
        cur = cur ? `${cur} ${w}` : w;
      }
    }
    if (cur) out.push(cur);
    return out;
  };

  return {
    top: wrapPairs(topWords, 7).slice(0, 3),
    mid: wrapPairs(midWords, 15).slice(0, 2),
    bot: wrapPairs(botWords, 11).slice(0, 2),
  };
}

/** Paint a cute hand-drawn mini-doodle at cell center (cx, cy) instead of a boring QR square! */
function drawMiniDoodle(ctx, cx, cy, cell, color, seed, kind) {
  ctx.save();
  ctx.translate(cx, cy);
  ctx.strokeStyle = color;
  ctx.fillStyle = color;
  ctx.lineCap = 'round';
  ctx.lineJoin = 'round';
  const r = cell * 0.42;
  // Solid core radius >= 0.35 * cell guarantees crisp dark sample even when downscaled to 360px camera res!
  const coreR = cell * 0.36;

  if (kind === 'star') {
    ctx.lineWidth = Math.max(3, cell * 0.23);
    for (let k = 0; k < 3; k++) {
      const a = (k / 3) * Math.PI + (hash(seed, k, 9) - 0.5) * 0.2;
      ctx.beginPath();
      ctx.moveTo(-Math.cos(a) * r * 1.24, -Math.sin(a) * r * 1.24);
      ctx.lineTo(Math.cos(a) * r * 1.24, Math.sin(a) * r * 1.24);
      ctx.stroke();
    }
    ctx.beginPath();
    ctx.arc(0, 0, coreR, 0, Math.PI * 2);
    ctx.fill();
  } else if (kind === 'heart') {
    const s = cell * 0.44;
    ctx.beginPath();
    ctx.moveTo(0, s * 0.92);
    ctx.bezierCurveTo(-s * 1.32, 0.05 * s, -s * 1.24, -s * 0.98, -s * 0.48, -s * 0.88);
    ctx.bezierCurveTo(-s * 0.1, -s * 0.84, 0, -s * 0.48, 0, -s * 0.34);
    ctx.bezierCurveTo(0, -s * 0.48, s * 0.1, -s * 0.84, s * 0.48, -s * 0.88);
    ctx.bezierCurveTo(s * 1.24, -s * 0.98, s * 1.32, 0.05 * s, 0, s * 0.92);
    ctx.fill();
    ctx.beginPath();
    ctx.arc(0, 0, coreR * 0.92, 0, Math.PI * 2);
    ctx.fill();
  } else if (kind === 'arrow') {
    const ang = Math.floor(hash(seed, 4, 11) * 4) * (Math.PI / 2) + (hash(seed, 5, 11) - 0.5) * 0.38;
    ctx.rotate(ang);
    ctx.lineWidth = Math.max(3, cell * 0.28);
    ctx.beginPath();
    ctx.moveTo(-r * 1.15, 0);
    ctx.lineTo(r * 0.95, 0);
    ctx.moveTo(r * 0.28, -r * 0.66);
    ctx.lineTo(r * 1.0, 0);
    ctx.lineTo(r * 0.28, r * 0.66);
    ctx.stroke();
    ctx.beginPath();
    ctx.arc(0, 0, coreR, 0, Math.PI * 2);
    ctx.fill();
  } else if (kind === 'swirl') {
    ctx.lineWidth = Math.max(3, cell * 0.24);
    ctx.beginPath();
    ctx.arc(0, 0, coreR, 0, Math.PI * 2);
    ctx.fill();
    // Cute tiny sparkle caret / smile arc
    ctx.beginPath();
    ctx.moveTo(-r * 1.05, -r * 0.3);
    ctx.quadraticCurveTo(0, -r * 1.08, r * 1.05, -r * 0.22);
    ctx.stroke();
  } else {
    // Crisp organic marker ink dot
    const rx = coreR * (1.02 + hash(seed, 1, 3) * 0.14);
    const ry = coreR * (0.96 + hash(seed, 2, 3) * 0.16);
    ctx.beginPath();
    ctx.ellipse(0, 0, rx, ry, hash(seed, 3, 3) * Math.PI, 0, Math.PI * 2);
    ctx.fill();
  }

  ctx.restore();
}

/**
 * Paint the handwritten text base onto a scratch canvas so GF(2) qart can solve for it BEFORE drawing embellishments!
 * Avoids corner finders, row-6 timing, row-8/col-8 format lines, and the V2+ bottom-right alignment box!
 */
export function paintHandwrittenNoteBase(
  ctx,
  noteText,
  size,
  canvasRes,
  quiet,
  { ink = '#141416', seed = 1, alignCenters = [] } = {},
) {
  const total = size + quiet * 2;
  const cell = canvasRes / total;
  const gx = (c) => (c + quiet) * cell;
  const gy = (r) => (r + quiet) * cell;
  const strokeW = Math.max(8, cell * 0.50);
  const hasAlign = alignCenters.length >= 2;
  const alignC = hasAlign ? alignCenters[alignCenters.length - 1] : -1;

  const zones = splitIntoQrZones(noteText);

  // Zone 1: Top slot between top-left & top-right finders, ABOVE row-6 timing pattern
  const topX = gx(9.2);
  const topW = Math.max(cell * 4.5, gx(size - 9.2) - topX);
  const topY = gy(0.25);
  const topH = gy(5.55) - topY;
  const topRowH = topH / Math.max(1, zones.top.length);
  zones.top.forEach((line, i) => {
    drawHandTextLine(ctx, line, topX, topY + i * topRowH, topW, topRowH, {
      color: ink,
      strokeWidth: strokeW * 0.94,
      seed: seed * 13 + i * 31,
      underline: false,
    });
  });

  // Zone 2: Full-width middle band BELOW row-8 format info and ABOVE bottom-left finder / alignment box
  // Slightly inset on the right edge (size - 2.2) so less text collides with locked right-edge message columns!
  const midX = gx(0.8);
  const midW = gx(size - 2.0) - midX;
  const midY = gy(9.25);
  const midBotGrid = hasAlign ? Math.min(size - 8.4, alignC - 2.4) : size - 8.35;
  const midH = Math.max(cell * 4.0, gy(midBotGrid) - midY);
  const midRowH = midH / Math.max(1, zones.mid.length);
  zones.mid.forEach((line, i) => {
    drawHandTextLine(ctx, line, midX, midY + i * midRowH, midW, midRowH, {
      color: ink,
      strokeWidth: strokeW * 1.06,
      seed: seed * 29 + i * 47 + 100,
      underline: i === zones.mid.length - 1,
      burst: false,
    });
  });

  // Zone 3: Bottom-right area (RIGHT of col-8 format info)
  if (!hasAlign) {
    // V1 (21x21): ZERO alignment box -> full generous bottom-right block just like Rebane's lyra.horse!
    const botX = gx(9.2);
    const botW = gx(size - 0.6) - botX;
    const botY = gy(size - 7.6);
    const botH = gy(size - 0.35) - botY;
    const botRowH = botH / Math.max(1, zones.bot.length);
    zones.bot.forEach((line, i) => {
      drawHandTextLine(ctx, line, botX, botY + i * botRowH, botW, botRowH, {
        color: ink,
        strokeWidth: strokeW * 0.98,
        seed: seed * 43 + i * 59 + 200,
        underline: true,
      });
    });
  } else {
    // V2+: Place lines cleanly around the 5x5 alignment box centered at (alignC, alignC):
    // - If 1 bottom line: span bottom strip cleanly BELOW alignment box (rows alignC+2.5 .. size-0.25)
    // - If 2+ bottom lines: first line(s) sit beside alignment box (cols 9.3..alignC-2.5), last spans bottom strip!
    const botStripY = gy(alignC + 2.55);
    const botStripH = Math.max(cell * 3.2, gy(size - 0.2) - botStripY);
    const fullBotX = gx(9.3);
    const fullBotW = gx(size - 1.2) - fullBotX;

    if (zones.bot.length === 1) {
      drawHandTextLine(ctx, zones.bot[0], fullBotX, botStripY, fullBotW, botStripH, {
        color: ink,
        strokeWidth: strokeW * 0.96,
        seed: seed * 43 + 200,
        underline: true,
      });
    } else {
      const sideLines = zones.bot.slice(0, -1);
      const lastLine = zones.bot[zones.bot.length - 1];
      const sideX = gx(9.3);
      const sideW = Math.max(cell * 5.2, gx(alignC - 2.55) - sideX);
      const sideY = gy(alignC - 2.2);
      const sideH = gy(alignC + 2.35) - sideY;
      const sideRowH = sideH / Math.max(1, sideLines.length);
      sideLines.forEach((line, i) => {
        drawHandTextLine(ctx, line, sideX, sideY + i * sideRowH, sideW, sideRowH, {
          color: ink,
          strokeWidth: strokeW * 0.94,
          seed: seed * 43 + i * 59 + 200,
          underline: true,
        });
      });
      drawHandTextLine(ctx, lastLine, fullBotX, botStripY, fullBotW, botStripH, {
        color: ink,
        strokeWidth: strokeW * 0.98,
        seed: seed * 61 + 250,
        underline: true,
      });
    }
  }
}

/** Build a grid-resolution mask of where handwritten strokes and their immediate breathing zone sit. */
export function buildNoteTextMask(noteCanvas, size, canvasRes, quiet) {
  const total = size + quiet * 2;
  const cell = canvasRes / total;
  const nData = noteCanvas.getContext('2d', { willReadFrequently: true }).getImageData(0, 0, canvasRes, canvasRes).data;
  const onStroke = Array.from({ length: size }, () => new Uint8Array(size));
  const nearText = Array.from({ length: size }, () => new Uint8Array(size));

  for (let r = 0; r < size; r++) {
    for (let c = 0; c < size; c++) {
      const cx = Math.round((c + quiet + 0.5) * cell);
      const cy = Math.round((r + quiet + 0.5) * cell);
      // Check center sample AND 4 offset points inside the cell so we detect every letter stroke accurately
      const step = Math.max(2, Math.round(cell * 0.28));
      let centerHit = false;
      let anyHit = false;
      const pts = [
        [cx, cy],
        [cx - step, cy],
        [cx + step, cy],
        [cx, cy - step],
        [cx, cy + step],
      ];
      for (let i = 0; i < pts.length; i++) {
        const px = Math.max(0, Math.min(canvasRes - 1, pts[i][0]));
        const py = Math.max(0, Math.min(canvasRes - 1, pts[i][1]));
        const a = nData[(py * canvasRes + px) * 4 + 3];
        if (a > 70) {
          anyHit = true;
          if (i === 0) centerHit = true;
        }
      }
      if (centerHit) onStroke[r][c] = 1;
      if (anyHit) nearText[r][c] = 1;
    }
  }

  // Dilate nearText by 1 cell so immediate whitespace inside & around letters gets clean GF(2) priority
  const textZone = Array.from({ length: size }, () => new Uint8Array(size));
  for (let r = 0; r < size; r++) {
    for (let c = 0; c < size; c++) {
      if (!nearText[r][c]) continue;
      for (let dr = -1; dr <= 1; dr++) {
        for (let dc = -1; dc <= 1; dc++) {
          const nr = r + dr;
          const nc = c + dc;
          if (nr >= 0 && nr < size && nc >= 0 && nc < size) textZone[nr][nc] = 1;
        }
      }
    }
  }

  return { onStroke, nearText, textZone };
}

/**
 * Render a complete scannable Handwritten Doodle Note QR code!
 * - Clean crisp corner finders + crisp alignment marker
 * - User's handwritten marker note across all 3 zones (+ any manual brush doodles on top!)
 * - Reed-Solomon ECC budget preferentially absorbs clashes INSIDE letters so words stay super clean!
 * - Remaining needed dark modules become delicate pen-matched wavy lines, stars, hearts & arrows
 * - Guaranteed solid center cores & crisp structural modules so even 360px phone cameras scan cleanly!
 */
export function renderDoodleNoteQr(
  ectx,
  qrInfo,
  noteCanvas,
  doodleCanvas,
  { canvasRes = 1024, quiet = 4, pal, seed = 1, healLevel = 0, autoGuard = true } = {},
) {
  const { size, roles, blocks } = qrInfo;
  const total = size + quiet * 2;
  const cell = canvasRes / total;
  const gx = (c) => (c + quiet) * cell;
  const gy = (r) => (r + quiet) * cell;

  const { onStroke, textZone } = buildNoteTextMask(noteCanvas, size, canvasRes, quiet);

  // 1. Clean paper-white background
  ectx.fillStyle = pal.bg;
  ectx.fillRect(0, 0, canvasRes, canvasRes);

  // 2. Crisp corner Finder Patterns (clean bold squares, exact 1:1:3:1:1 ratio for instant camera lock)
  const drawCleanFinder = (r0, c0, col) => {
    const x0 = gx(c0);
    const y0 = gy(r0);
    ectx.fillStyle = col;
    ectx.fillRect(x0, y0, 7 * cell, 7 * cell);
    ectx.fillStyle = pal.bg;
    ectx.fillRect(x0 + cell, y0 + cell, 5 * cell, 5 * cell);
    ectx.fillStyle = col;
    ectx.fillRect(x0 + 2 * cell, y0 + 2 * cell, 3 * cell, 3 * cell);
  };
  drawCleanFinder(0, 0, pal.tl);
  drawCleanFinder(0, size - 7, pal.tr);
  drawCleanFinder(size - 7, 0, pal.bl);

  // 3. Draw the handwritten marker note + user's manual brush doodles
  ectx.drawImage(noteCanvas, 0, 0);
  ectx.drawImage(doodleCanvas, 0, 0);

  // 4. Protect Alignment pattern (V2+) with crisp high-contrast box so downscaled cameras lock instantaneously
  for (const cr of qrInfo.alignCenters) {
    for (const cc of qrInfo.alignCenters) {
      if (roles[cr][cc] !== ROLE.ALIGN) continue;
      const x0 = gx(cc - 2);
      const y0 = gy(cr - 2);
      ectx.fillStyle = pal.br;
      ectx.beginPath();
      if (ectx.roundRect) ectx.roundRect(x0, y0, 5 * cell, 5 * cell, cell * 0.36);
      else ectx.rect(x0, y0, 5 * cell, 5 * cell);
      ectx.fill();
      ectx.fillStyle = pal.bg;
      ectx.fillRect(x0 + cell, y0 + cell, 3 * cell, 3 * cell);
      ectx.fillStyle = pal.br;
      ectx.fillRect(x0 + 2 * cell, y0 + 2 * cell, cell, cell);
    }
  }

  // 5. Inspect which cells currently clash against our GF(2)-morphed QR matrix
  let rawImg = ectx.getImageData(0, 0, canvasRes, canvasRes);
  let insp = inspectRenderedQr(qrInfo, rawImg, quiet);

  // Determine which clashes MUST be resolved:
  // Use ~52% of RS ECC budget at healLevel=0 specifically to PROTECT the handwritten letters from dots/holes!
  const maxAllowedRatio = !autoGuard && healLevel === 0 ? 0.82 : healLevel >= 2 ? 0.08 : healLevel === 1 ? 0.28 : 0.52;
  const maxOkPerBlock = Math.floor(insp.maxCorrectable * maxAllowedRatio);

  const fixSet = new Set();
  const fixList = [];
  const addFix = (cl) => {
    const k = `${cl.r},${cl.c}`;
    if (fixSet.has(k)) return;
    fixSet.add(k);
    fixList.push(cl);
  };

  // Always protect ALL structural patterns (Finder separators, Alignment, Timing, Format, Version) cleanly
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

  // Group data/ECC clashes by RS block & byte.
  // CRITICAL: Sort bytes by VISUAL DAMAGE COST (low cost = empty margin, HIGH cost = on top of a handwritten letter!).
  // We fix the LOWEST-damage (margin) bytes and let Reed-Solomon ECC silently absorb the HIGH-damage (letter) bytes!
  const badByBlock = blocks.map(() => new Map());
  for (const cl of insp.clashes) {
    if (cl.role > ROLE.VERSION && cl.meta) {
      const bm = badByBlock[cl.meta.b];
      if (!bm.has(cl.meta.byteIdx)) bm.set(cl.meta.byteIdx, []);
      bm.get(cl.meta.byteIdx).push(cl);
    }
  }
  const damageCost = (arr) =>
    arr.reduce((sum, cl) => {
      if (cl.expected === 0 && onStroke[cl.r][cl.c]) return sum + 40; // Worst: white hole punched through a letter!
      if (textZone[cl.r][cl.c]) return sum + (cl.expected === 0 ? 18 : 14); // High: dot/bar right next to a letter
      return sum + (cl.expected === 0 ? 3.5 : 1.0); // Low: cute star/heart/squiggle in open white margin!
    }, 0);

  for (let b = 0; b < badByBlock.length; b++) {
    const bm = badByBlock[b];
    if (bm.size <= maxOkPerBlock) continue;
    const sorted = Array.from(bm.values()).sort((a, b2) => damageCost(a) - damageCost(b2));
    const toFix = bm.size - maxOkPerBlock;
    for (let i = 0; i < toFix; i++) {
      for (const cl of sorted[i]) addFix(cl);
    }
  }

  // 6. Synthesize delicate pen-matched hand-drawn embellishments for `expected = 1` fixes (NO fat sausages, NO square pixels!)
  const darkFixes = fixList.filter((cl) => cl.expected === 1);
  const lightFixes = fixList.filter((cl) => cl.expected === 0);

  const darkMap = new Map(darkFixes.map((cl) => [`${cl.r},${cl.c}`, cl]));
  const visited = new Set();

  ectx.save();
  ectx.lineCap = 'round';
  ectx.lineJoin = 'round';
  for (const cl of darkFixes) {
    const k = `${cl.r},${cl.c}`;
    if (visited.has(k)) continue;

    // Horizontal run (>= 2) -> smooth wavy hand-drawn marker underline (pen-matched, bead-free, crisp at 360px!)
    const hRun = [cl];
    let nc = cl.c + 1;
    while (darkMap.has(`${cl.r},${nc}`) && !visited.has(`${cl.r},${nc}`) && hRun.length < 7) {
      hRun.push(darkMap.get(`${cl.r},${nc}`));
      nc++;
    }
    if (hRun.length >= 2) {
      hRun.forEach((item) => visited.add(`${item.r},${item.c}`));
      ectx.strokeStyle = pal.ink;
      ectx.lineWidth = Math.max(6, cell * 0.64);
      const pts = hRun.map((item, idx) => [
        gx(item.c + 0.5),
        gy(item.r + 0.5) + (idx % 2 === 0 ? -1 : 1) * cell * 0.06,
      ]);
      drawMarkerPolyline(ectx, pts, seed * 11 + cl.r * 37 + cl.c);
      continue;
    }

    // Vertical run (>= 2) ONLY outside textZone (prevents vertical sticks masquerading as fake 'I'/'l' letters!)
    if (!textZone[cl.r][cl.c]) {
      const vRun = [cl];
      let nr = cl.r + 1;
      while (darkMap.has(`${nr},${cl.c}`) && !visited.has(`${nr},${cl.c}`) && !textZone[nr][cl.c] && vRun.length < 5) {
        vRun.push(darkMap.get(`${nr},${cl.c}`));
        nr++;
      }
      if (vRun.length >= 2) {
        vRun.forEach((item) => visited.add(`${item.r},${item.c}`));
        ectx.strokeStyle = pal.ink;
        ectx.lineWidth = Math.max(6, cell * 0.62);
        const pts = vRun.map((item, idx) => [
          gx(item.c + 0.5) + (idx % 2 === 0 ? -1 : 1) * cell * 0.06,
          gy(item.r + 0.5),
        ]);
        drawMarkerPolyline(ectx, pts, seed * 17 + cl.r * 41 + cl.c);
        continue;
      }
    }

    // Single isolated dark fix -> crisp mini star (*), heart, arrow, sparkle, or clean marker ink dot!
    visited.add(k);
    const hVal = hash(cl.r, cl.c, seed * 53);
    const inText = textZone[cl.r][cl.c] === 1;
    // Keep dots inside text zones tiny & subtle ('dot'), save playful stars/hearts/arrows for open margins!
    const kind =
      cl.role <= ROLE.VERSION || inText
        ? 'dot'
        : hVal < 0.24
          ? 'star'
          : hVal < 0.38
            ? 'heart'
            : hVal < 0.52
              ? 'arrow'
              : hVal < 0.66
                ? 'swirl'
                : 'dot';
    const dCol =
      cl.role === ROLE.TIMING || cl.role === ROLE.FORMAT || inText
        ? pal.ink
        : hVal < 0.38 && pal.tl !== pal.ink
          ? pal.tl
          : pal.ink;
    drawMiniDoodle(ectx, gx(cl.c + 0.5), gy(cl.r + 0.5), cell, dCol, cl.r * 97 + cl.c * 13 + seed, kind);
  }
  ectx.restore();

  // 7. Clean minimal white pen-lifts for `expected = 0` fixes (guaranteed crisp at 360px!)
  for (const cl of lightFixes) {
    const cx = gx(cl.c + 0.5);
    const cy = gy(cl.r + 0.5);
    const r = cl.role <= ROLE.VERSION ? cell * 0.48 : healLevel >= 2 ? cell * 0.45 : cell * 0.41;
    ectx.fillStyle = pal.bg;
    ectx.beginPath();
    ectx.arc(cx, cy, r, 0, Math.PI * 2);
    ectx.fill();
  }

  // 8. Surgical center-contrast guard: ensure non-absorbed cells aren't merely grazing-gray at exact (cx, cy)
  // (Prevents 1-pixel jsQR / 360px downscaled camera misses on thin curved letter strokes without adding bumpy beads!)
  rawImg = ectx.getImageData(0, 0, canvasRes, canvasRes);
  const pxData = rawImg.data;
  const absorbedBytes = new Set();
  for (let b = 0; b < badByBlock.length; b++) {
    const bm = badByBlock[b];
    if (bm.size === 0) continue;
    const sorted = Array.from(bm.entries()).sort((a, b2) => damageCost(a[1]) - damageCost(b2[1]));
    const keepCount = Math.min(bm.size, maxOkPerBlock);
    for (let i = sorted.length - keepCount; i < sorted.length; i++) {
      absorbedBytes.add(`${b}:${sorted[i][0]}`);
    }
  }

  const sampleLum = (px, py) => {
    const x = Math.max(0, Math.min(canvasRes - 1, Math.round(px)));
    const y = Math.max(0, Math.min(canvasRes - 1, Math.round(py)));
    const idx = (y * canvasRes + x) * 4;
    return 0.299 * pxData[idx] + 0.587 * pxData[idx + 1] + 0.114 * pxData[idx + 2];
  };

  let reinforced = false;
  const off = cell * 0.16;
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
        ectx.fillStyle = pal.ink;
        ectx.beginPath();
        ectx.arc(cx, cy, role <= ROLE.VERSION ? cell * 0.39 : cell * 0.33, 0, Math.PI * 2);
        ectx.fill();
        reinforced = true;
      } else if (expected === 0 && Math.min(...lums) < 185) {
        ectx.fillStyle = pal.bg;
        ectx.beginPath();
        ectx.arc(cx, cy, role <= ROLE.VERSION ? cell * 0.44 : cell * 0.37, 0, Math.PI * 2);
        ectx.fill();
        reinforced = true;
      }
    }
  }

  if (reinforced) rawImg = ectx.getImageData(0, 0, canvasRes, canvasRes);
  return inspectRenderedQr(qrInfo, rawImg, quiet);
}
