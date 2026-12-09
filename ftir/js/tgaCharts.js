// High-DPI Interactive Canvas Plots & Publication PNG Exporters for TGA / DTG / d²TG
// Matches tga_tool.py plot_overview() and plot_tangents() with interactive hover readouts.

import { gridIndex } from './tgaEngine.js';

export const TGA_REGION_COLORS = [
  '#1f77b4',
  '#ff7f0e',
  '#2ca02c',
  '#d62728',
  '#9467bd',
  '#8c564b',
  '#e377c2',
  '#7f7f7f',
];

function niceTicks(minVal, maxVal, count = 6) {
  if (!Number.isFinite(minVal) || !Number.isFinite(maxVal)) return [0, 1];
  if (Math.abs(maxVal - minVal) < 1e-12) return [minVal];
  const span = maxVal - minVal;
  const rawStep = span / Math.max(2, count);
  const mag = Math.pow(10, Math.floor(Math.log10(rawStep)));
  const norm = rawStep / mag;
  const mult = norm < 1.5 ? 1 : norm < 3 ? 2 : norm < 7 ? 5 : 10;
  const step = mult * mag;
  const start = Math.ceil(minVal / step) * step;
  const ticks = [];
  for (let v = start; v <= maxVal + step * 1e-6; v += step) {
    ticks.push(Math.abs(v) < 1e-12 ? 0 : v);
    if (ticks.length > 24) break;
  }
  return ticks;
}

function fmtAxis(v) {
  if (Math.abs(v) >= 100 || Number.isInteger(v)) return String(Math.round(v));
  if (Math.abs(v) >= 1) return v.toFixed(1);
  if (Math.abs(v) >= 0.01) return v.toFixed(3);
  if (v === 0) return '0';
  return v.toExponential(1);
}

function finiteBounds(arr, padFrac = 0.08) {
  let lo = Infinity;
  let hi = -Infinity;
  for (let i = 0; i < arr.length; i++) {
    const v = arr[i];
    if (Number.isFinite(v)) {
      if (v < lo) lo = v;
      if (v > hi) hi = v;
    }
  }
  if (!Number.isFinite(lo) || !Number.isFinite(hi)) return [0, 1];
  if (Math.abs(hi - lo) < 1e-12) return [lo - 1, hi + 1];
  const pad = (hi - lo) * padFrac;
  return [lo - pad, hi + pad];
}

function paletteForTheme(dark) {
  if (dark) {
    return {
      bg: '#161618',
      plotBg: '#1c1c1f',
      text: '#f5f5f7',
      muted: '#9ca3af',
      grid: 'rgba(255,255,255,0.09)',
      axis: 'rgba(255,255,255,0.22)',
      tg: '#f5f5f7',
      tgRaw: 'rgba(148,163,184,0.45)',
      dtg: '#38bdf8',
      d2: '#fb7185',
      crosshair: 'rgba(255,255,255,0.45)',
    };
  }
  return {
    bg: '#ffffff',
    plotBg: '#ffffff',
    text: '#1d1d1f',
    muted: '#52525b',
    grid: 'rgba(0,0,0,0.08)',
    axis: 'rgba(0,0,0,0.25)',
    tg: '#111827',
    tgRaw: 'rgba(100,116,139,0.42)',
    dtg: '#1d4ed8',
    d2: '#dc2626',
    crosshair: 'rgba(0,0,0,0.4)',
  };
}

function drawOverviewToCanvas(canvas, pr, res, title, dark, hoverT = null) {
  const ctx = canvas.getContext('2d');
  const dpr = canvas.__dpr || 2;
  const W = canvas.width / dpr;
  const H = canvas.height / dpr;
  const pal = paletteForTheme(dark);

  ctx.save();
  ctx.scale(dpr, dpr);
  ctx.fillStyle = pal.bg;
  ctx.fillRect(0, 0, W, H);

  const padL = 74;
  const padR = 24;
  const padT = 38;
  const padB = 46;
  const gapY = 20;
  const plotW = Math.max(120, W - padL - padR);
  const panelH = Math.max(90, (H - padT - padB - gapY * 2) / 3);

  const g = pr.grid;
  const xMin = g[0];
  const xMax = g[g.length - 1];
  const xToPx = (x) => padL + ((x - xMin) / Math.max(1e-9, xMax - xMin)) * plotW;

  // Title
  ctx.fillStyle = pal.text;
  ctx.font = '600 13.5px -apple-system, BlinkMacSystemFont, Inter, sans-serif';
  ctx.textAlign = 'left';
  ctx.fillText(title, padL, 22);

  const xTicks = niceTicks(xMin, xMax, 8);
  const panels = [
    {
      yLabel: 'Mass (%)',
      series: [
        { data: pr.Wbin, color: pal.tgRaw, lw: 1.0 },
        { data: pr.Ws, color: pal.tg, lw: 1.8 },
      ],
      bounds: finiteBounds(pr.Ws, 0.08),
      isTg: true,
    },
    {
      yLabel: 'DTG (%/°C)',
      series: [{ data: pr.dtg, color: pal.dtg, lw: 1.6 }],
      bounds: finiteBounds(pr.dtg, 0.12),
      isDtg: true,
    },
    {
      yLabel: 'd²TG (%/°C²)',
      series: [{ data: pr.d2, color: pal.d2, lw: 1.4 }],
      bounds: finiteBounds(pr.d2, 0.12),
      isD2: true,
    },
  ];

  panels.forEach((p, pIdx) => {
    const top = padT + pIdx * (panelH + gapY);
    const bot = top + panelH;
    const [yMin, yMax] = p.bounds;
    const yToPx = (y) => bot - ((y - yMin) / Math.max(1e-12, yMax - yMin)) * panelH;

    // Panel background
    ctx.fillStyle = pal.plotBg;
    ctx.fillRect(padL, top, plotW, panelH);

    // Region bands
    res.forEach((d, k) => {
      const r = d.region;
      const col = TGA_REGION_COLORS[k % TGA_REGION_COLORS.length];
      const rx1 = Math.max(padL, xToPx(r.start));
      const rx2 = Math.min(padL + plotW, xToPx(r.end));
      if (rx2 > rx1) {
        ctx.fillStyle = col + (dark ? '22' : '16');
        ctx.fillRect(rx1, top, rx2 - rx1, panelH);
      }
      if (p.isTg) {
        ctx.fillStyle = col;
        ctx.font = '700 11px -apple-system, BlinkMacSystemFont, Inter, sans-serif';
        ctx.textAlign = 'center';
        ctx.fillText(r.label, (rx1 + rx2) / 2, top + 14);
      }
      if (p.isDtg && Number.isFinite(r.peak)) {
        const px = xToPx(r.peak);
        ctx.save();
        ctx.strokeStyle = col;
        ctx.setLineDash([3, 3]);
        ctx.lineWidth = 1.1;
        ctx.beginPath();
        ctx.moveTo(px, top);
        ctx.lineTo(px, bot);
        ctx.stroke();
        ctx.restore();
      }
    });

    // Zero line on DTG and d2TG
    if ((p.isDtg || p.isD2) && yMin < 0 && yMax > 0) {
      const zy = yToPx(0);
      ctx.strokeStyle = pal.axis;
      ctx.lineWidth = 1;
      ctx.beginPath();
      ctx.moveTo(padL, zy);
      ctx.lineTo(padL + plotW, zy);
      ctx.stroke();
    }

    // Grid lines
    ctx.strokeStyle = pal.grid;
    ctx.lineWidth = 1;
    const yTicks = niceTicks(yMin, yMax, 4);
    ctx.font = '11px -apple-system, BlinkMacSystemFont, Inter, sans-serif';
    ctx.fillStyle = pal.muted;
    ctx.textAlign = 'right';
    ctx.textBaseline = 'middle';
    for (const yt of yTicks) {
      const py = yToPx(yt);
      if (py < top + 2 || py > bot - 2) continue;
      ctx.beginPath();
      ctx.moveTo(padL, py);
      ctx.lineTo(padL + plotW, py);
      ctx.stroke();
      ctx.fillText(fmtAxis(yt), padL - 7, py);
    }

    ctx.textAlign = 'center';
    ctx.textBaseline = 'top';
    for (const xt of xTicks) {
      const px = xToPx(xt);
      if (px < padL || px > padL + plotW) continue;
      ctx.beginPath();
      ctx.moveTo(px, top);
      ctx.lineTo(px, bot);
      ctx.stroke();
      if (pIdx === 2) {
        ctx.fillText(String(Math.round(xt)), px, bot + 6);
      }
    }

    // Curves
    for (const s of p.series) {
      ctx.strokeStyle = s.color;
      ctx.lineWidth = s.lw;
      ctx.beginPath();
      let started = false;
      for (let i = 0; i < g.length; i++) {
        const yv = s.data[i];
        if (!Number.isFinite(yv)) {
          started = false;
          continue;
        }
        const px = xToPx(g[i]);
        const py = yToPx(yv);
        if (!started) {
          ctx.moveTo(px, py);
          started = true;
        } else {
          ctx.lineTo(px, py);
        }
      }
      ctx.stroke();
    }

    // Hover crosshair
    if (hoverT !== null && hoverT >= xMin && hoverT <= xMax) {
      const hx = xToPx(hoverT);
      ctx.save();
      ctx.strokeStyle = pal.crosshair;
      ctx.setLineDash([4, 3]);
      ctx.lineWidth = 1;
      ctx.beginPath();
      ctx.moveTo(hx, top);
      ctx.lineTo(hx, bot);
      ctx.stroke();
      ctx.restore();
    }

    // Border
    ctx.strokeStyle = pal.axis;
    ctx.lineWidth = 1;
    ctx.strokeRect(padL, top, plotW, panelH);

    // Y-axis rotated label
    ctx.save();
    ctx.translate(16, top + panelH / 2);
    ctx.rotate(-Math.PI / 2);
    ctx.fillStyle = pal.text;
    ctx.font = '600 11.5px -apple-system, BlinkMacSystemFont, Inter, sans-serif';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText(p.yLabel, 0, 0);
    ctx.restore();
  });

  // X-axis label
  ctx.fillStyle = pal.text;
  ctx.font = '600 12px -apple-system, BlinkMacSystemFont, Inter, sans-serif';
  ctx.textAlign = 'center';
  ctx.textBaseline = 'top';
  ctx.fillText('Temperature (°C)', padL + plotW / 2, H - 20);

  ctx.restore();
  return { padL, plotW, xMin, xMax };
}

function drawTangentsToCanvas(canvas, pr, res, title, dark, hoverT = null) {
  const ctx = canvas.getContext('2d');
  const dpr = canvas.__dpr || 2;
  const W = canvas.width / dpr;
  const H = canvas.height / dpr;
  const pal = paletteForTheme(dark);

  ctx.save();
  ctx.scale(dpr, dpr);
  ctx.fillStyle = pal.bg;
  ctx.fillRect(0, 0, W, H);

  const padL = 70;
  const padR = 24;
  const padT = 40;
  const padB = 48;
  const plotW = Math.max(120, W - padL - padR);
  const plotH = Math.max(160, H - padT - padB);

  const g = pr.grid;
  const xMin = g[0];
  const xMax = g[g.length - 1];
  const [yMin, yMax] = finiteBounds(pr.Ws, 0.1);
  const xToPx = (x) => padL + ((x - xMin) / Math.max(1e-9, xMax - xMin)) * plotW;
  const yToPx = (y) => padT + plotH - ((y - yMin) / Math.max(1e-12, yMax - yMin)) * plotH;

  ctx.fillStyle = pal.text;
  ctx.font = '600 13.5px -apple-system, BlinkMacSystemFont, Inter, sans-serif';
  ctx.textAlign = 'left';
  ctx.fillText(title, padL, 22);

  ctx.fillStyle = pal.plotBg;
  ctx.fillRect(padL, padT, plotW, plotH);

  // Shaded regions
  res.forEach((d, k) => {
    const r = d.region;
    const col = TGA_REGION_COLORS[k % TGA_REGION_COLORS.length];
    const rx1 = Math.max(padL, xToPx(r.start));
    const rx2 = Math.min(padL + plotW, xToPx(r.end));
    if (rx2 > rx1) {
      ctx.fillStyle = col + (dark ? '22' : '15');
      ctx.fillRect(rx1, padT, rx2 - rx1, plotH);
    }
  });

  // Grid lines
  ctx.strokeStyle = pal.grid;
  ctx.lineWidth = 1;
  ctx.font = '11px -apple-system, BlinkMacSystemFont, Inter, sans-serif';
  ctx.fillStyle = pal.muted;
  ctx.textAlign = 'right';
  ctx.textBaseline = 'middle';
  for (const yt of niceTicks(yMin, yMax, 6)) {
    const py = yToPx(yt);
    if (py < padT + 2 || py > padT + plotH - 2) continue;
    ctx.beginPath();
    ctx.moveTo(padL, py);
    ctx.lineTo(padL + plotW, py);
    ctx.stroke();
    ctx.fillText(fmtAxis(yt), padL - 7, py);
  }
  ctx.textAlign = 'center';
  ctx.textBaseline = 'top';
  for (const xt of niceTicks(xMin, xMax, 8)) {
    const px = xToPx(xt);
    if (px < padL || px > padL + plotW) continue;
    ctx.beginPath();
    ctx.moveTo(px, padT);
    ctx.lineTo(px, padT + plotH);
    ctx.stroke();
    ctx.fillText(String(Math.round(xt)), px, padT + plotH + 6);
  }

  // Clip plot area for curves & tangents
  ctx.save();
  ctx.beginPath();
  ctx.rect(padL, padT, plotW, plotH);
  ctx.clip();

  // TG smoothed curve
  ctx.strokeStyle = pal.tg;
  ctx.lineWidth = 2.0;
  ctx.beginPath();
  for (let i = 0; i < g.length; i++) {
    const px = xToPx(g[i]);
    const py = yToPx(pr.Ws[i]);
    if (i === 0) ctx.moveTo(px, py);
    else ctx.lineTo(px, py);
  }
  ctx.stroke();

  // Tangent lines & vertical gap bars
  res.forEach((d, k) => {
    const r = d.region;
    const col = TGA_REGION_COLORS[k % TGA_REGION_COLORS.length];
    const tx1 = Math.max(xMin, r.start - 30);
    const tx2 = Math.min(xMax, r.end + 30);

    // Before-tangent (dashed)
    ctx.save();
    ctx.strokeStyle = col;
    ctx.setLineDash([6, 4]);
    ctx.lineWidth = 1.4;
    ctx.beginPath();
    ctx.moveTo(xToPx(tx1), yToPx(d.p1[0] * tx1 + d.p1[1]));
    ctx.lineTo(xToPx(tx2), yToPx(d.p1[0] * tx2 + d.p1[1]));
    ctx.stroke();

    // After-tangent (dotted)
    ctx.setLineDash([2, 3]);
    ctx.lineWidth = 1.7;
    ctx.beginPath();
    ctx.moveTo(xToPx(tx1), yToPx(d.p2[0] * tx1 + d.p2[1]));
    ctx.lineTo(xToPx(tx2), yToPx(d.p2[0] * tx2 + d.p2[1]));
    ctx.stroke();

    // Vertical gap bar at region median
    ctx.setLineDash([]);
    ctx.lineWidth = 3.2;
    const mx = xToPx(d.median);
    const pyA = yToPx(d.ta);
    const pyB = yToPx(d.tb);
    ctx.beginPath();
    ctx.moveTo(mx, pyA);
    ctx.lineTo(mx, pyB);
    ctx.stroke();

    // Endpoint dots
    ctx.fillStyle = col;
    ctx.beginPath();
    ctx.arc(mx, pyA, 3.2, 0, Math.PI * 2);
    ctx.arc(mx, pyB, 3.2, 0, Math.PI * 2);
    ctx.fill();

    // Annotation pill
    const lblY = Math.max(padT + 22, Math.min(pyA, pyB) - 10);
    ctx.font = '700 10.5px -apple-system, BlinkMacSystemFont, Inter, sans-serif';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'bottom';
    ctx.fillText(`${r.label} Δ=${d.tan.toFixed(2)}%`, mx, lblY);
    ctx.restore();
  });

  if (hoverT !== null && hoverT >= xMin && hoverT <= xMax) {
    const hx = xToPx(hoverT);
    ctx.save();
    ctx.strokeStyle = pal.crosshair;
    ctx.setLineDash([4, 3]);
    ctx.lineWidth = 1;
    ctx.beginPath();
    ctx.moveTo(hx, padT);
    ctx.lineTo(hx, padT + plotH);
    ctx.stroke();
    ctx.restore();
  }

  ctx.restore(); // unclip

  ctx.strokeStyle = pal.axis;
  ctx.lineWidth = 1;
  ctx.strokeRect(padL, padT, plotW, plotH);

  // Axis labels
  ctx.save();
  ctx.translate(16, padT + plotH / 2);
  ctx.rotate(-Math.PI / 2);
  ctx.fillStyle = pal.text;
  ctx.font = '600 12px -apple-system, BlinkMacSystemFont, Inter, sans-serif';
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillText('Mass (%)', 0, 0);
  ctx.restore();

  ctx.fillStyle = pal.text;
  ctx.font = '600 12px -apple-system, BlinkMacSystemFont, Inter, sans-serif';
  ctx.textAlign = 'center';
  ctx.textBaseline = 'top';
  ctx.fillText('Temperature (°C)', padL + plotW / 2, H - 20);

  ctx.restore();
  return { padL, plotW, xMin, xMax };
}

function mountInteractiveCanvas(container, heightPx, drawFn, onTooltip) {
  container.innerHTML = '';
  const wrap = document.createElement('div');
  wrap.className = 'tga-plot-wrap';
  const canvas = document.createElement('canvas');
  canvas.className = 'tga-plot-canvas';
  const tip = document.createElement('div');
  tip.className = 'tga-plot-tip hidden';
  wrap.appendChild(canvas);
  wrap.appendChild(tip);
  container.appendChild(wrap);

  let geom = null;

  function render(hoverT = null) {
    const dpr = Math.min(2, window.devicePixelRatio || 1);
    const cssW = Math.max(320, Math.round(wrap.clientWidth || 760));
    canvas.style.width = `${cssW}px`;
    canvas.style.height = `${heightPx}px`;
    canvas.width = Math.round(cssW * dpr);
    canvas.height = Math.round(heightPx * dpr);
    canvas.__dpr = dpr;
    geom = drawFn(canvas, hoverT);
  }

  render(null);

  canvas.addEventListener('mousemove', (e) => {
    if (!geom) return;
    const rect = canvas.getBoundingClientRect();
    const x = e.clientX - rect.left;
    const frac = (x - geom.padL) / geom.plotW;
    if (frac < 0 || frac > 1) {
      tip.classList.add('hidden');
      render(null);
      return;
    }
    const T = geom.xMin + frac * (geom.xMax - geom.xMin);
    render(T);
    tip.innerHTML = onTooltip(T);
    tip.classList.remove('hidden');
    const left = Math.min(rect.width - 210, Math.max(12, x + 14));
    tip.style.left = `${left}px`;
    tip.style.top = '10px';
  });

  canvas.addEventListener('mouseleave', () => {
    tip.classList.add('hidden');
    render(null);
  });

  const onResize = () => render(null);
  window.addEventListener('resize', onResize, { passive: true });
  return {
    destroy() {
      window.removeEventListener('resize', onResize);
    },
  };
}

export function renderTgaOverviewPlot(container, pr, res, title, dark) {
  return mountInteractiveCanvas(
    container,
    560,
    (canvas, hoverT) => drawOverviewToCanvas(canvas, pr, res, title, dark, hoverT),
    (T) => {
      const i = gridIndex(pr, T);
      const tVal = pr.grid[i];
      const wVal = pr.Ws[i];
      const d1 = pr.dtg[i];
      const d2 = pr.d2[i];
      return (
        `<strong>T = ${tVal.toFixed(1)} °C</strong><br/>` +
        `TG: ${wVal.toFixed(3)} %<br/>` +
        `DTG: ${Number.isFinite(d1) ? d1.toFixed(5) : '—'} %/°C<br/>` +
        `d²TG: ${Number.isFinite(d2) ? d2.toFixed(6) : '—'} %/°C²`
      );
    }
  );
}

export function renderTgaTangentsPlot(container, pr, res, title, dark) {
  return mountInteractiveCanvas(
    container,
    380,
    (canvas, hoverT) => drawTangentsToCanvas(canvas, pr, res, title, dark, hoverT),
    (T) => {
      const i = gridIndex(pr, T);
      const tVal = pr.grid[i];
      const wVal = pr.Ws[i];
      const hit = res.find((d) => tVal >= d.region.start && tVal <= d.region.end);
      return (
        `<strong>T = ${tVal.toFixed(1)} °C</strong><br/>` +
        `TG smoothed: ${wVal.toFixed(3)} %` +
        (hit ? `<br/>${hit.region.label}: Step ${hit.step.toFixed(2)}% · Tan ${hit.tan.toFixed(2)}%` : '')
      );
    }
  );
}

export async function exportTgaOverviewPng(pr, res, title) {
  const c = document.createElement('canvas');
  c.__dpr = 2;
  c.width = 2200;
  c.height = 2400;
  drawOverviewToCanvas(c, pr, res, title, false, null);
  return await new Promise((resolve) => c.toBlob(resolve, 'image/png'));
}

export async function exportTgaTangentsPng(pr, res, title) {
  const c = document.createElement('canvas');
  c.__dpr = 2;
  c.width = 2200;
  c.height = 1320;
  drawTangentsToCanvas(c, pr, res, title, false, null);
  return await new Promise((resolve) => c.toBlob(resolve, 'image/png'));
}
