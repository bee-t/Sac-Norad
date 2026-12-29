// Original Hand-Drawn Monochrome Vector Doodle Sticker Library + Template Matcher + Gaussian RBF Warper
// All 24 stickers & 14 mini silhouettes are authored in clean normalized [-50..+50] vector coordinates
// so they render crisply to both Canvas and true vector <svg>, pack seamlessly into open & locked QR zones,
// and warp smoothly with Gaussian RBF fields to align cleanly with QR module centers!

function hash(a, b, seed = 1) {
  let n = Math.imul(a * 374761393 + b * 668265263 + seed * 1442695041, 1274126177);
  n = (n ^ (n >>> 13)) >>> 0;
  return (n & 0xffff) / 65535;
}

/** Generate points on an ellipse/circle arc in normalized [-50..+50] space. */
function arcPts(cx, cy, rx, ry, a0, a1, steps = 14) {
  const out = [];
  for (let i = 0; i <= steps; i++) {
    const a = a0 + ((a1 - a0) * i) / steps;
    out.push([cx + Math.cos(a) * rx, cy + Math.sin(a) * ry]);
  }
  return out;
}

function subdividePts(pts, maxStep = 10) {
  if (pts.length < 2) return pts.map((p) => [p[0], p[1]]);
  const out = [[pts[0][0], pts[0][1]]];
  for (let i = 1; i < pts.length; i++) {
    const [x0, y0] = pts[i - 1];
    const [x1, y1] = pts[i];
    const d = Math.hypot(x1 - x0, y1 - y0);
    const n = Math.max(1, Math.ceil(d / maxStep));
    for (let s = 1; s <= n; s++) {
      out.push([x0 + ((x1 - x0) * s) / n, y0 + ((y1 - y0) * s) / n]);
    }
  }
  return out;
}

// 24 original hand-sketched monochrome doodle stickers in [-50..+50] x [-50..+50]
// Thick comic ink outlines (`width: 8..11`) hit dark QR bits while open white interiors cleanly satisfy light QR bits!
const RAW_STICKERS = [
  {
    id: 'cat',
    strokes: [
      { pts: [[-34, 8], [-36, -12], [-34, -40], [-14, -24], [14, -24], [34, -40], [36, -12], [34, 8], [24, 28], [0, 34], [-24, 28], [-34, 8]], width: 9, closed: true },
      { pts: arcPts(-14, -2, 4.5, 5.5, 0, Math.PI * 2, 8), width: 7, fill: true },
      { pts: arcPts(14, -2, 4.5, 5.5, 0, Math.PI * 2, 8), width: 7, fill: true },
      { pts: [[-10, 12], [-5, 17], [0, 12], [5, 17], [10, 12]], width: 6.5 },
      { pts: [[-46, 2], [-28, 5]], width: 5.5 },
      { pts: [[-45, 14], [-28, 12]], width: 5.5 },
      { pts: [[28, 5], [46, 2]], width: 5.5 },
      { pts: [[28, 12], [45, 14]], width: 5.5 },
    ],
  },
  {
    id: 'bunny',
    strokes: [
      { pts: arcPts(-15, -24, 9, 22, -Math.PI, Math.PI, 14), width: 8.5, closed: true },
      { pts: arcPts(15, -24, 9, 22, -Math.PI, Math.PI, 14), width: 8.5, closed: true },
      { pts: arcPts(0, 14, 30, 26, 0, Math.PI * 2, 18), width: 9, closed: true },
      { pts: arcPts(-11, 10, 4, 5, 0, Math.PI * 2, 8), width: 7, fill: true },
      { pts: arcPts(11, 10, 4, 5, 0, Math.PI * 2, 8), width: 7, fill: true },
      { pts: [[-5, 22], [0, 26], [5, 22]], width: 6.5 },
    ],
  },
  {
    id: 'bear',
    strokes: [
      { pts: arcPts(-26, -24, 12, 12, 0, Math.PI * 2, 12), width: 9, closed: true },
      { pts: arcPts(26, -24, 12, 12, 0, Math.PI * 2, 12), width: 9, closed: true },
      { pts: arcPts(0, 6, 33, 30, 0, Math.PI * 2, 18), width: 9.5, closed: true },
      { pts: arcPts(-12, 0, 4.2, 4.8, 0, Math.PI * 2, 8), width: 7, fill: true },
      { pts: arcPts(12, 0, 4.2, 4.8, 0, Math.PI * 2, 8), width: 7, fill: true },
      { pts: arcPts(0, 12, 8, 5, 0, Math.PI * 2, 10), width: 7, fill: true },
      { pts: [[-8, 22], [0, 26], [8, 22]], width: 6.5 },
    ],
  },
  {
    id: 'ghost',
    strokes: [
      { pts: [...arcPts(0, -10, 30, 32, Math.PI, 0, 14), [30, 34], [18, 22], [6, 36], [-6, 22], [-18, 36], [-30, 24], [-30, -10]], width: 9, closed: true },
      { pts: arcPts(-11, -10, 5, 6.5, 0, Math.PI * 2, 8), width: 7, fill: true },
      { pts: arcPts(11, -10, 5, 6.5, 0, Math.PI * 2, 8), width: 7, fill: true },
      { pts: arcPts(0, 4, 6, 7.5, 0, Math.PI * 2, 10), width: 7, fill: true },
    ],
  },
  {
    id: 'coffee',
    strokes: [
      { pts: [[-28, -8], [22, -8], [18, 36], [-24, 36], [-28, -8]], width: 9, closed: true },
      { pts: [[22, 0], [38, 0], [40, 14], [34, 24], [20, 24]], width: 8.5 },
      { pts: [[-12, -18], [-16, -28], [-10, -38]], width: 6.5 },
      { pts: [[4, -18], [0, -28], [6, -38]], width: 6.5 },
      { pts: [[-34, 42], [28, 42]], width: 8 },
    ],
  },
  {
    id: 'cloud',
    strokes: [
      { pts: [[-30, 22], [-42, 14], [-42, -2], [-28, -12], [-20, -30], [2, -32], [18, -18], [36, -14], [44, 4], [34, 22], [-30, 22]], width: 9.5, closed: true },
      { pts: arcPts(-12, 4, 3.8, 4.5, 0, Math.PI * 2, 8), width: 6.5, fill: true },
      { pts: arcPts(12, 4, 3.8, 4.5, 0, Math.PI * 2, 8), width: 6.5, fill: true },
      { pts: arcPts(0, 9, 7, 5, 0.2, Math.PI - 0.2, 8), width: 6 },
    ],
  },
  {
    id: 'sun',
    strokes: [
      { pts: arcPts(0, 0, 22, 22, 0, Math.PI * 2, 16), width: 9, closed: true },
      ...[0, 1, 2, 3, 4, 5, 6, 7].map((k) => {
        const a = (k / 8) * Math.PI * 2;
        return { pts: [[Math.cos(a) * 30, Math.sin(a) * 30], [Math.cos(a) * 44, Math.sin(a) * 44]], width: 8 };
      }),
      { pts: arcPts(-7, -3, 3.2, 3.8, 0, Math.PI * 2, 6), width: 6, fill: true },
      { pts: arcPts(7, -3, 3.2, 3.8, 0, Math.PI * 2, 6), width: 6, fill: true },
      { pts: arcPts(0, 4, 7, 5, 0.2, Math.PI - 0.2, 8), width: 5.5 },
    ],
  },
  {
    id: 'heart_big',
    strokes: [
      { pts: [[0, 38], [-22, 18], [-40, -2], [-38, -24], [-22, -36], [-6, -30], [0, -18], [6, -30], [22, -36], [38, -24], [40, -2], [22, 18], [0, 38]], width: 10.5, closed: true },
      { pts: [[-22, -16], [-14, -22]], width: 7 },
    ],
  },
  {
    id: 'star_big',
    strokes: [
      {
        pts: Array.from({ length: 11 }, (_, i) => {
          const a = -Math.PI / 2 + (i * Math.PI) / 5;
          const r = i % 2 === 0 ? 44 : 19;
          return [Math.cos(a) * r, Math.sin(a) * r];
        }),
        width: 9.5,
        closed: true,
      },
    ],
  },
  {
    id: 'crown',
    strokes: [
      { pts: [[-38, 26], [-42, -18], [-18, 4], [0, -32], [18, 4], [42, -18], [38, 26], [-38, 26]], width: 9.5, closed: true },
      { pts: [[-38, 36], [38, 36]], width: 8.5 },
      { pts: arcPts(0, 12, 5, 5, 0, Math.PI * 2, 8), width: 6.5, fill: true },
    ],
  },
  {
    id: 'flower',
    strokes: [
      ...[0, 1, 2, 3, 4].map((k) => {
        const a = -Math.PI / 2 + (k * Math.PI * 2) / 5;
        return { pts: arcPts(Math.cos(a) * 24, Math.sin(a) * 24, 15, 15, 0, Math.PI * 2, 12), width: 8.5, closed: true };
      }),
      { pts: arcPts(0, 0, 11, 11, 0, Math.PI * 2, 12), width: 8.5, fill: true },
    ],
  },
  {
    id: 'rocket',
    strokes: [
      { pts: [[0, -44], [18, -16], [20, 20], [-20, 20], [-18, -16], [0, -44]], width: 9, closed: true },
      { pts: [[-20, 4], [-38, 24], [-20, 22]], width: 8.5 },
      { pts: [[20, 4], [38, 24], [20, 22]], width: 8.5 },
      { pts: arcPts(0, -6, 8, 8, 0, Math.PI * 2, 10), width: 7.5, closed: true },
      { pts: [[-10, 28], [0, 44], [10, 28]], width: 8 },
    ],
  },
  {
    id: 'fish',
    strokes: [
      { pts: [[-36, 0], [-18, -24], [10, -24], [26, 0], [42, -20], [42, 20], [26, 0], [10, 24], [-18, 24], [-36, 0]], width: 9, closed: true },
      { pts: arcPts(-14, -4, 4.5, 4.5, 0, Math.PI * 2, 8), width: 7, fill: true },
      { pts: [[0, -12], [6, 0], [0, 12]], width: 6.5 },
    ],
  },
  {
    id: 'house',
    strokes: [
      { pts: [[-42, -2], [0, -40], [42, -2]], width: 9.5 },
      { pts: [[-30, -6], [-30, 38], [30, 38], [30, -6]], width: 9 },
      { pts: [[-10, 38], [-10, 12], [10, 12], [10, 38]], width: 8 },
      { pts: arcPts(0, -14, 6, 6, 0, Math.PI * 2, 8), width: 7, closed: true },
    ],
  },
  {
    id: 'mushroom',
    strokes: [
      { pts: [...arcPts(0, 0, 40, 34, Math.PI, 0, 14), [-40, 0]], width: 9.5, closed: true },
      { pts: [[-16, 2], [-18, 38], [18, 38], [16, 2]], width: 9 },
      { pts: arcPts(-16, -14, 6, 6, 0, Math.PI * 2, 8), width: 7, fill: true },
      { pts: arcPts(14, -18, 5.5, 5.5, 0, Math.PI * 2, 8), width: 7, fill: true },
      { pts: arcPts(4, -4, 4.5, 4.5, 0, Math.PI * 2, 8), width: 6.5, fill: true },
    ],
  },
  {
    id: 'music',
    strokes: [
      { pts: [[-16, 24], [-16, -28], [28, -36], [28, 16]], width: 9.5 },
      { pts: [[-16, -12], [28, -20]], width: 8 },
      { pts: arcPts(-26, 26, 12, 9, 0, Math.PI * 2, 10), width: 8.5, fill: true },
      { pts: arcPts(18, 18, 12, 9, 0, Math.PI * 2, 10), width: 8.5, fill: true },
    ],
  },
  {
    id: 'moon',
    strokes: [
      { pts: [...arcPts(4, 0, 36, 36, -Math.PI * 0.65, Math.PI * 0.65, 14), ...arcPts(18, 0, 26, 28, Math.PI * 0.52, -Math.PI * 0.52, 12)], width: 9.5, closed: true },
      { pts: [[26, -20], [26, -4]], width: 6.5 },
      { pts: [[18, -12], [34, -12]], width: 6.5 },
    ],
  },
  {
    id: 'diamond',
    strokes: [
      { pts: [[-24, -32], [24, -32], [44, -6], [0, 42], [-44, -6], [-24, -32]], width: 9.5, closed: true },
      { pts: [[-42, -6], [42, -6]], width: 7.5 },
      { pts: [[-14, -32], [-18, -6], [0, 40], [18, -6], [14, -32]], width: 7 },
    ],
  },
  {
    id: 'planet',
    strokes: [
      { pts: arcPts(0, 0, 24, 24, 0, Math.PI * 2, 16), width: 9.5, closed: true },
      { pts: arcPts(0, 0, 46, 14, -0.35, Math.PI + 0.35, 16), width: 8.5 },
      { pts: [[-44, -8], [-22, -12]], width: 7.5 },
      { pts: [[22, -12], [44, -8]], width: 7.5 },
    ],
  },
  {
    id: 'paw',
    strokes: [
      { pts: arcPts(0, 18, 20, 15, 0, Math.PI * 2, 14), width: 8.5, closed: true },
      { pts: arcPts(-26, -4, 8.5, 10.5, 0, Math.PI * 2, 10), width: 8, closed: true },
      { pts: arcPts(-10, -22, 8.5, 10.5, 0, Math.PI * 2, 10), width: 8, closed: true },
      { pts: arcPts(10, -22, 8.5, 10.5, 0, Math.PI * 2, 10), width: 8, closed: true },
      { pts: arcPts(26, -4, 8.5, 10.5, 0, Math.PI * 2, 10), width: 8, closed: true },
    ],
  },
  {
    id: 'butterfly',
    strokes: [
      { pts: [[0, -24], [0, 28]], width: 8.5 },
      { pts: [[0, -10], [-36, -34], [-42, -6], [-18, 4], [0, 2]], width: 8.5, closed: true },
      { pts: [[0, -10], [36, -34], [42, -6], [18, 4], [0, 2]], width: 8.5, closed: true },
      { pts: [[0, 4], [-32, 10], [-28, 34], [0, 20]], width: 8.5, closed: true },
      { pts: [[0, 4], [32, 10], [28, 34], [0, 20]], width: 8.5, closed: true },
    ],
  },
  {
    id: 'pizza',
    strokes: [
      { pts: [[0, -40], [36, 32], [-36, 32], [0, -40]], width: 9.5, closed: true },
      { pts: [[-36, 20], [36, 20]], width: 8 },
      { pts: arcPts(-6, -6, 5.5, 5.5, 0, Math.PI * 2, 8), width: 7, fill: true },
      { pts: arcPts(10, 8, 5.5, 5.5, 0, Math.PI * 2, 8), width: 7, fill: true },
      { pts: arcPts(-12, 10, 5, 5, 0, Math.PI * 2, 8), width: 7, fill: true },
    ],
  },
  {
    id: 'bolt',
    strokes: [
      { pts: [[10, -44], [-28, 4], [2, 4], [-12, 44], [28, -6], [-2, -6], [10, -44]], width: 9.5, closed: true },
    ],
  },
  {
    id: 'smile',
    strokes: [
      { pts: arcPts(0, 0, 36, 36, 0, Math.PI * 2, 18), width: 9.5, closed: true },
      { pts: arcPts(-13, -8, 4.5, 5.5, 0, Math.PI * 2, 8), width: 7, fill: true },
      { pts: arcPts(13, -8, 4.5, 5.5, 0, Math.PI * 2, 8), width: 7, fill: true },
      { pts: arcPts(0, 4, 18, 14, 0.25, Math.PI - 0.25, 10), width: 8 },
    ],
  },
];

// Subdivide sticker polylines finely once so Gaussian RBF warping bends curves smoothly without jagged corners!
export const DOODLE_STICKERS = RAW_STICKERS.map((s) => ({
  id: s.id,
  strokes: s.strokes.map((st) => ({
    ...st,
    pts: subdividePts(st.pts, 7),
  })),
}));

// 10 ultra-crisp, bold, iconic mini silhouettes in [-50..+50] SVG path strings!
// Every shape is bold & solid across its central [-28..+28] core so even blurred, tilted 240px phone cameras
// decode every dark module effortlessly WITHOUT needing an ugly round circle hidden behind it!
export const MINI_DOODLE_PATHS = [
  'M0 44C-40 16-48-14-28-36-14-48 0-30 0-18 0-30 14-48 28-36 48-14 40 16 0 44Z', // bold heart
  'M0-48L17-20L48-14L26 11L32 46L0 29L-32 46L-26 11L-48-14L-17-20Z', // bold 5-pt star
  'M0-50Q19-19 50 0Q19 19 0 50Q-19 19-50 0Q-19-19 0-50Z', // bold 4-pt sparkle
  'M0-48L46 0L0 48L-46 0Z', // bold diamond
  'M0-46C18-46 28-32 22-18C36-24 48-14 48 0C48 16 34 26 20 20C26 34 16 46 0 46C-16 46-26 34-20 20C-34 26-48 16-48 0C-48-14-36-24-22-18C-28-32-18-46 0-46Z', // bold 4-petal flower
  'M-36-44L-12-24Q0-28 12-24L36-44Q46-8 38 16Q28 42 0 42Q-28 42-38 16Q-46-8-36-44Z', // bold cat silhouette
  'M-44-32L-18-8L0-42L18-8L44-32L38 36H-38Z', // bold mini crown
  'M0-46Q38-8 38 14Q34 46 0 46Q-34 46-38 14Q-38-8 0-46Z', // bold ink droplet / leaf
  'M0-44A44 44 0 1 1 0 44A44 44 0 1 1 0-44Z', // crisp marker dot
  'M-38 34Q-48 12-34-4Q-28-38 0-38Q28-38 34-4Q48 12 38 34Z', // bold puffy cloud
];

const MASK_RES = 48;
const stickerMaskCache = new Map();

/** Rasterize a vector sticker once into a tiny 48x48 ink + body silhouette mask for ultra-fast QR template matching! */
function getStickerMasks(sticker) {
  if (stickerMaskCache.has(sticker.id)) return stickerMaskCache.get(sticker.id);
  const c = document.createElement('canvas');
  c.width = MASK_RES;
  c.height = MASK_RES;
  const g = c.getContext('2d', { willReadFrequently: true });

  const renderTo = (extraWidth) => {
    g.clearRect(0, 0, MASK_RES, MASK_RES);
    g.save();
    g.translate(MASK_RES / 2, MASK_RES / 2);
    g.scale(MASK_RES / 112, MASK_RES / 112);
    g.strokeStyle = '#000000';
    g.fillStyle = '#000000';
    g.lineCap = 'round';
    g.lineJoin = 'round';
    for (const st of sticker.strokes) {
      g.lineWidth = st.width + extraWidth;
      g.beginPath();
      g.moveTo(st.pts[0][0], st.pts[0][1]);
      for (let i = 1; i < st.pts.length; i++) g.lineTo(st.pts[i][0], st.pts[i][1]);
      if (st.closed) g.closePath();
      if (st.fill) g.fill();
      g.stroke();
    }
    g.restore();
    const d = g.getImageData(0, 0, MASK_RES, MASK_RES).data;
    const out = new Float32Array(MASK_RES * MASK_RES);
    for (let i = 0; i < out.length; i++) out[i] = d[i * 4 + 3] / 255;
    return out;
  };

  const ink = renderTo(0);
  // Bounding silhouette (includes interior of closed stickers so we reserve clean white interiors inside outlines!)
  const body = renderTo(18);
  // Flood-fill interior of closed strokes too so interior counts as sticker body
  g.clearRect(0, 0, MASK_RES, MASK_RES);
  g.save();
  g.translate(MASK_RES / 2, MASK_RES / 2);
  g.scale(MASK_RES / 112, MASK_RES / 112);
  g.fillStyle = '#000000';
  g.strokeStyle = '#000000';
  g.lineWidth = 14;
  for (const st of sticker.strokes) {
    g.beginPath();
    g.moveTo(st.pts[0][0], st.pts[0][1]);
    for (let i = 1; i < st.pts.length; i++) g.lineTo(st.pts[i][0], st.pts[i][1]);
    if (st.closed || st.fill) {
      g.closePath();
      g.fill();
    }
    g.stroke();
  }
  g.restore();
  const bd = g.getImageData(0, 0, MASK_RES, MASK_RES).data;
  for (let i = 0; i < body.length; i++) {
    body[i] = Math.max(body[i], bd[i * 4 + 3] / 255);
  }

  const res = { ink, body };
  stickerMaskCache.set(sticker.id, res);
  return res;
}

/** Sample a sticker's ink (0..1) and body coverage over every QR grid cell it covers. */
export function sampleStickerCells(sticker, { x, y, size: stSize, turn }, gridSize) {
  const { ink, body } = getStickerMasks(sticker);
  const cosT = Math.cos(turn);
  const sinT = Math.sin(turn);
  const scale = 112 / stSize;
  const rad = stSize * 0.62 + 0.6;
  const r0 = Math.max(0, Math.floor(y - rad));
  const r1 = Math.min(gridSize - 1, Math.ceil(y + rad));
  const c0 = Math.max(0, Math.floor(x - rad));
  const c1 = Math.min(gridSize - 1, Math.ceil(x + rad));

  const cells = [];
  for (let r = r0; r <= r1; r++) {
    for (let c = c0; c <= c1; c++) {
      const dx = c + 0.5 - x;
      const dy = r + 0.5 - y;
      const lx = (dx * cosT + dy * sinT) * scale;
      const ly = (dy * cosT - dx * sinT) * scale;
      const mx = Math.round((lx / 112 + 0.5) * MASK_RES);
      const my = Math.round((ly / 112 + 0.5) * MASK_RES);
      if (mx < 0 || my < 0 || mx >= MASK_RES || my >= MASK_RES) continue;
      const bVal = body[my * MASK_RES + mx];
      if (bVal < 0.15) continue;

      // Average 5 tight sample points around cell center (exact center + ±0.14 module) for reliable scanner ink estimate
      let inkSum = 0;
      let hitCount = 0;
      const offs = [
        [0, 0],
        [0.14, 0],
        [-0.14, 0],
        [0, 0.14],
        [0, -0.14],
      ];
      for (const [ox, oy] of offs) {
        const sx = ((dx + ox) * cosT + (dy + oy) * sinT) * scale;
        const sy = ((dy + oy) * cosT - (dx + ox) * sinT) * scale;
        const pmx = Math.round((sx / 112 + 0.5) * MASK_RES);
        const pmy = Math.round((sy / 112 + 0.5) * MASK_RES);
        if (pmx >= 0 && pmy >= 0 && pmx < MASK_RES && pmy < MASK_RES) {
          inkSum += ink[pmy * MASK_RES + pmx];
          hitCount++;
        }
      }
      const inkVal = hitCount ? inkSum / hitCount : 0;
      cells.push({ r, c, ink: inkVal, body: bVal });
    }
  }
  return cells;
}

/**
 * Compute clearance distance transform (in grid modules) from any forbidden cell (finders, alignment, textZone).
 * Lets Pass A immediately spot the largest open pockets for big hero doodle stickers!
 */
function computeClearance(blocked, gridSize) {
  const clear = Array.from({ length: gridSize }, () => new Uint8Array(gridSize));
  for (let r = 0; r < gridSize; r++) {
    for (let c = 0; c < gridSize; c++) {
      clear[r][c] = blocked[r][c] ? 0 : 1;
    }
  }
  for (let step = 1; step <= 4; step++) {
    for (let r = 1; r < gridSize - 1; r++) {
      for (let c = 1; c < gridSize - 1; c++) {
        if (clear[r][c] < step) continue;
        let ok = true;
        for (let dr = -1; dr <= 1 && ok; dr++) {
          for (let dc = -1; dc <= 1; dc++) {
            if (clear[r + dr][c + dc] < step) {
              ok = false;
              break;
            }
          }
        }
        if (ok) clear[r][c] = step + 1;
      }
    }
  }
  return clear;
}

/**
 * Pack big hero stickers into open FREE GF(2) pockets (Pass A) BEFORE re-solving GF(2),
 * OR pack template-matched medium/small stickers onto the LOCKED QR matrix (Pass B) AFTER solving GF(2)!
 */
export function packDoodleStickers({
  gridSize,
  blocked, // Uint8Array[r][c]: 1 = cannot overlap (finders/align/text/timing/existing stickers)
  matrix = null, // null in Pass A (free space); Int8Array[r][c] in Pass B (match actual 0/1 QR bits!)
  sizes = [5.6, 4.6, 3.8],
  maxCount = 4,
  usedIds = new Set(),
  seed = 1,
}) {
  const clearance = computeClearance(blocked, gridSize);
  const angles = [-0.18, 0, 0.18];
  const candidates = [];

  // Pick a seeded random subset order of stickers so every shuffle creates a completely fresh cast of doodles!
  const pool = DOODLE_STICKERS.filter((s) => !usedIds.has(s.id))
    .map((s, idx) => ({ s, r: hash(idx, seed, 83) }))
    .sort((a, b) => a.r - b.r)
    .slice(0, matrix ? 18 : 12)
    .map((x) => x.s);

  for (const stSize of sizes) {
    const minClr = Math.min(4, Math.max(1, Math.floor(stSize * 0.36)));
    const centers = [];
    for (let r = 1; r < gridSize - 1; r++) {
      for (let c = 1; c < gridSize - 1; c++) {
        if (clearance[r][c] >= minClr) centers.push([r, c]);
      }
    }
    if (!centers.length) continue;

    for (const sticker of pool) {
      const turn = angles[Math.floor(hash(sticker.id.length, seed + stSize * 10, 29) * angles.length)];
      for (const [cr, cc] of centers) {
        const placement = { x: cc + 0.5, y: cr + 0.5, size: stSize, turn };
        const cells = sampleStickerCells(sticker, placement, gridSize);
        if (cells.length < 4) continue;

        let valid = true;
        let score = 0;
        let darkClashes = 0;
        let darkHits = 0;

        for (const cl of cells) {
          if (blocked[cl.r][cl.c]) {
            valid = false;
            break;
          }
          if (matrix) {
            const want = matrix[cl.r][cl.c];
            if (want === 1) {
              if (cl.ink >= 0.45) {
                score += 1.45;
                darkHits++;
              } else {
                score -= 0.42;
              }
            } else {
              if (cl.ink >= 0.30) {
                score -= 3.4;
                darkClashes++;
              } else {
                score += 0.35;
              }
            }
          } else {
            // Pass A (free GF(2) space): reward open roomy pockets with rich outline structure!
            score += 0.5 + (cl.ink > 0.4 ? 0.35 : 0.15);
          }
        }

        if (!valid) continue;
        if (matrix) {
          // Strict template-matching threshold: genuinely cover multiple dark QR bits with near-zero 0-clashes!
          if (darkHits < Math.max(2, Math.floor(stSize * 0.65)) || darkClashes > Math.min(1, Math.floor(cells.length * 0.05))) {
            continue;
          }
        }
        const jitter = 0.85 + hash(cr * 31 + cc, sticker.id.charCodeAt(0), seed) * 0.3;
        candidates.push({
          sticker,
          placement,
          cells,
          score: (score / Math.sqrt(cells.length)) * jitter,
        });
      }
    }
  }

  candidates.sort((a, b) => b.score - a.score);
  const placed = [];

  for (const cand of candidates) {
    if (placed.length >= maxCount) break;
    if (usedIds.has(cand.sticker.id)) continue;
    // Re-check overlap AND enforce clean breathing room so stickers spread gracefully across the canvas!
    if (cand.cells.some((cl) => blocked[cl.r][cl.c])) continue;
    if (placed.some((p) => Math.hypot(p.placement.x - cand.placement.x, p.placement.y - cand.placement.y) < (p.placement.size + cand.placement.size) * 0.56 + 0.65)) {
      continue;
    }

    usedIds.add(cand.sticker.id);
    for (const cl of cand.cells) blocked[cl.r][cl.c] = 1;
    placed.push({
      sticker: cand.sticker,
      placement: cand.placement,
      cells: cand.cells,
      worldStrokes: stickerToWorldStrokes(cand.sticker, cand.placement),
    });
  }

  return placed;
}

/** Convert a sticker's normalized strokes into grid-module coordinates so we can smoothly RBF-warp & export to SVG! */
export function stickerToWorldStrokes(sticker, { x, y, size: stSize, turn }) {
  const cosT = Math.cos(turn);
  const sinT = Math.sin(turn);
  const scale = stSize / 112;
  return sticker.strokes.map((st) => ({
    width: Math.max(0.24, st.width * scale),
    closed: Boolean(st.closed),
    fill: Boolean(st.fill),
    pts: st.pts.map(([lx, ly]) => [x + (lx * cosT - ly * sinT) * scale, y + (lx * sinT + ly * cosT) * scale]),
  }));
}

/**
 * Smooth Gaussian Radial Basis Function (RBF) warp (`exp(-d^2 / sigma^2)`) in grid-module coordinates!
 * Gently curves strokes cleanly around 0-centers and onto nearby 1-centers with a per-point displacement cap
 * (`maxDisp`) so letters stay 100% legible and illustrations keep their recognizable charming proportions!
 */
export function gaussianRbfWarpStrokes(strokes, matrix, gridSize, { iterations = 16, sigma = 0.68, maxDisp = 0.44, absorbed = null } = {}) {
  // Record original coordinates so no vertex ever drifts past maxDisp from its clean artwork shape!
  const orig = strokes.map((st) => st.pts.map((p) => [p[0], p[1]]));

  for (let iter = 0; iter < iterations; iter++) {
    const pulls = [];

    for (const st of strokes) {
      const half = st.width * 0.5;
      for (const [px, py] of st.pts) {
        const c0 = Math.floor(px);
        const r0 = Math.floor(py);
        for (let dr = -1; dr <= 1; dr++) {
          for (let dc = -1; dc <= 1; dc++) {
            const r = r0 + dr;
            const c = c0 + dc;
            if (r < 0 || c < 0 || r >= gridSize || c >= gridSize) continue;
            if (absorbed?.has(`${r},${c}`)) continue;
            const want = matrix[r][c];
            const cx = c + 0.5;
            const cy = r + 0.5;
            const dx = px - cx;
            const dy = py - cy;
            const dist = Math.hypot(dx, dy);

            if (want === 0) {
              // Repel cleanly past half + 0.30 so 0-centers stay spotless even under 240px phone camera blur!
              const need = half + 0.30;
              if (dist < need - 0.01) {
                const safeD = Math.max(0.04, dist);
                const push = (need - safeD) / safeD;
                pulls.push({ x: px, y: py, dx: dx * push * 0.56, dy: dy * push * 0.56 });
              }
            } else if (want === 1 && !st.fill) {
              // Gently pull stroke edge onto very close 1-centers
              const targetD = Math.max(0.04, half - 0.08);
              if (dist > targetD && dist < half + 0.22) {
                const pull = (dist - targetD) / Math.max(0.05, dist);
                pulls.push({ x: px, y: py, dx: -dx * pull * 0.28, dy: -dy * pull * 0.28 });
              }
            }
          }
        }
      }
    }

    if (!pulls.length) break;

    const invSig2 = 1 / (sigma * sigma);
    for (let si = 0; si < strokes.length; si++) {
      const st = strokes[si];
      const oPts = orig[si];
      for (let i = 0; i < st.pts.length; i++) {
        const p = st.pts[i];
        let wSum = 0;
        let sx = 0;
        let sy = 0;
        for (let k = 0; k < pulls.length; k++) {
          const pl = pulls[k];
          const d2 = ((p[0] - pl.x) ** 2 + (p[1] - pl.y) ** 2) * invSig2;
          if (d2 < 6) {
            const w = Math.exp(-d2);
            wSum += w;
            sx += pl.dx * w;
            sy += pl.dy * w;
          }
        }
        if (wSum > 0.001) {
          const gain = 0.48 / Math.max(1, wSum);
          let nx = p[0] + sx * gain;
          let ny = p[1] + sy * gain;
          const ox = nx - oPts[i][0];
          const oy = ny - oPts[i][1];
          const disp = Math.hypot(ox, oy);
          if (disp > maxDisp) {
            const cl = maxDisp / disp;
            nx = oPts[i][0] + ox * cl;
            ny = oPts[i][1] + oy * cl;
          }
          p[0] = nx;
          p[1] = ny;
        }
      }
    }
  }
}

/** Paint a placed world-coordinate sticker onto a Canvas2D context (at scale `cell` with quiet offset). */
export function drawWorldStickerCanvas(ctx, placedSticker, { cell, quiet, color, t = 1 }) {
  if (t <= 0) return;
  const gx = (u) => (u + quiet) * cell;
  const gy = (v) => (v + quiet) * cell;
  ctx.save();
  ctx.strokeStyle = color;
  ctx.fillStyle = color;
  ctx.lineCap = 'round';
  ctx.lineJoin = 'round';
  if (t < 1) {
    const cx = gx(placedSticker.placement.x);
    const cy = gy(placedSticker.placement.y);
    const sc = 0.45 + 0.55 * Math.min(1, t * 1.15);
    ctx.translate(cx, cy);
    ctx.scale(sc, sc);
    ctx.translate(-cx, -cy);
  }
  for (const st of placedSticker.worldStrokes) {
    ctx.lineWidth = st.width * cell;
    ctx.beginPath();
    ctx.moveTo(gx(st.pts[0][0]), gy(st.pts[0][1]));
    for (let i = 1; i < st.pts.length - 1; i++) {
      const mx = (st.pts[i][0] + st.pts[i + 1][0]) / 2;
      const my = (st.pts[i][1] + st.pts[i + 1][1]) / 2;
      ctx.quadraticCurveTo(gx(st.pts[i][0]), gy(st.pts[i][1]), gx(mx), gy(my));
    }
    const last = st.pts[st.pts.length - 1];
    ctx.lineTo(gx(last[0]), gy(last[1]));
    if (st.closed) ctx.closePath();
    if (st.fill) ctx.fill();
    ctx.stroke();
  }
  ctx.restore();
}

/** Convert a placed world-coordinate sticker directly into crisp SVG `<path>` elements (in QR module units)! */
export function worldStickerToSvgPaths(placedSticker, color) {
  const out = [];
  for (const st of placedSticker.worldStrokes) {
    if (st.pts.length < 2) continue;
    let d = `M${st.pts[0][0].toFixed(2)} ${st.pts[0][1].toFixed(2)}`;
    for (let i = 1; i < st.pts.length - 1; i++) {
      const mx = (st.pts[i][0] + st.pts[i + 1][0]) / 2;
      const my = (st.pts[i][1] + st.pts[i + 1][1]) / 2;
      d += `Q${st.pts[i][0].toFixed(2)} ${st.pts[i][1].toFixed(2)} ${mx.toFixed(2)} ${my.toFixed(2)}`;
    }
    const last = st.pts[st.pts.length - 1];
    d += `L${last[0].toFixed(2)} ${last[1].toFixed(2)}`;
    if (st.closed) d += 'Z';
    if (st.fill) {
      out.push(`<path d="${d}" fill="${color}" stroke="${color}" stroke-width="${st.width.toFixed(2)}" stroke-linecap="round" stroke-linejoin="round"/>`);
    } else {
      out.push(`<path d="${d}" fill="none" stroke="${color}" stroke-width="${st.width.toFixed(2)}" stroke-linecap="round" stroke-linejoin="round"/>`);
    }
  }
  return out;
}
