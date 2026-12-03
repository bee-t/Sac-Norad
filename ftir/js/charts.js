// 1-to-1 JavaScript port of my-app/comparison.py + interactive Plotly charts from app.py
// High-DPI Canvas plotting with reversed wavenumber axis, hover crosshair, drag-to-zoom,
// clickable legend, Light/Dark theme support, and crisp 1600x900 publication PNG export.

export function ratioColor(r) {
  if (r === null || r === undefined || !Number.isFinite(Number(r))) return '#6b7280';
  const val = Number(r);
  const anchors = [
    [0.65, '#2563eb'],
    [0.75, '#16a34a'],
    [1.0, '#e11d48'],
  ];
  let best = anchors[0];
  let bestDist = Math.abs(anchors[0][0] - val);
  for (let i = 1; i < anchors.length; i++) {
    const d = Math.abs(anchors[i][0] - val);
    if (d < bestDist) {
      bestDist = d;
      best = anchors[i];
    }
  }
  return best[1];
}

const COMP_PALETTE = [
  '#2563eb',
  '#16a34a',
  '#e11d48',
  '#d97706',
  '#7c3aed',
  '#0891b2',
  '#db2777',
  '#65a30d',
];

function getThemeColors(forceLight = false) {
  const dark = !forceLight && document.documentElement.getAttribute('data-theme') === 'dark';
  return dark
    ? {
        bg: '#161618',
        plotBg: '#1c1c1e',
        text: '#f5f5f7',
        muted: '#a1a1a6',
        grid: 'rgba(255,255,255,0.09)',
        axis: 'rgba(255,255,255,0.28)',
        combinedLine: '#f5f5f7',
        regionFill: 'rgba(148,163,184,0.12)',
        regionText: '#cbd5e1',
        crosshair: 'rgba(255,255,255,0.35)',
        zoomBox: 'rgba(41,151,255,0.18)',
        zoomStroke: '#2997ff',
      }
    : {
        bg: '#ffffff',
        plotBg: '#ffffff',
        text: '#1d1d1f',
        muted: '#6e6e73',
        grid: '#e5e7eb',
        axis: '#9ca3af',
        combinedLine: '#111827',
        regionFill: 'rgba(100,116,139,0.08)',
        regionText: '#475569',
        crosshair: 'rgba(29,29,31,0.35)',
        zoomBox: 'rgba(37,99,235,0.14)',
        zoomStroke: '#2563eb',
      };
}

function niceTicks(minVal, maxVal, approxCount = 6) {
  if (!Number.isFinite(minVal) || !Number.isFinite(maxVal)) return [0, 1];
  if (minVal === maxVal) return [minVal];
  const span = Math.abs(maxVal - minVal);
  const rawStep = span / Math.max(2, approxCount);
  const mag = Math.pow(10, Math.floor(Math.log10(rawStep)));
  const norm = rawStep / mag;
  let step;
  if (norm < 1.5) step = 1 * mag;
  else if (norm < 3) step = 2 * mag;
  else if (norm < 7) step = 5 * mag;
  else step = 10 * mag;

  const lo = Math.min(minVal, maxVal);
  const hi = Math.max(minVal, maxVal);
  const start = Math.ceil(lo / step - 1e-9) * step;
  const ticks = [];
  for (let v = start; v <= hi + step * 1e-9; v += step) {
    ticks.push(Math.abs(v) < step * 1e-9 ? 0 : v);
    if (ticks.length > 40) break;
  }
  return ticks;
}

function formatTick(v) {
  const abs = Math.abs(v);
  if (abs === 0) return '0';
  if (abs >= 1000 || abs < 0.001) return Number(v.toPrecision(4)).toString();
  if (Math.abs(v - Math.round(v)) < 1e-6) return String(Math.round(v));
  return Number(v.toFixed(3)).toString();
}

function nearestIndexSorted(arr, target) {
  let lo = 0;
  let hi = arr.length - 1;
  if (hi <= 0) return 0;
  if (target <= arr[0]) return 0;
  if (target >= arr[hi]) return hi;
  while (hi - lo > 1) {
    const mid = (lo + hi) >> 1;
    if (arr[mid] <= target) lo = mid;
    else hi = mid;
  }
  return Math.abs(arr[lo] - target) <= Math.abs(arr[hi] - target) ? lo : hi;
}

// Render a line chart (spectra overlay, deconvolution, or residuals) to a given 2D canvas context
export function drawLinePlot(ctx, width, height, config, state = {}) {
  const {
    traces = [],
    title = '',
    xTitle = 'Wavenumber (cm⁻¹)',
    yTitle = 'Intensity / absorbance',
    reverseX = true,
    highlightRegions = null,
    hlineZero = false,
    forceLight = false,
    showLegend = true,
    legendTitle = 'Sample',
  } = config;

  const theme = getThemeColors(forceLight);
  const hiddenSet = state.hidden || new Set();
  const visibleTraces = traces.filter((_, idx) => !hiddenSet.has(idx));

  ctx.save();
  ctx.fillStyle = theme.bg;
  ctx.fillRect(0, 0, width, height);

  const legendW = showLegend && traces.length > 0 ? Math.min(200, Math.max(135, width * 0.19)) : 0;
  const pad = {
    left: 68,
    right: legendW > 0 ? legendW + 18 : 24,
    top: title ? 48 : 24,
    bottom: 52,
  };
  const plotW = Math.max(80, width - pad.left - pad.right);
  const plotH = Math.max(80, height - pad.top - pad.bottom);

  // Compute data bounds
  let xMin = Infinity;
  let xMax = -Infinity;
  let yMin = Infinity;
  let yMax = -Infinity;

  const scanTraces = visibleTraces.length ? visibleTraces : traces;
  for (const tr of scanTraces) {
    const xs = tr.x;
    const ys = tr.y;
    for (let i = 0; i < xs.length; i++) {
      const xv = xs[i];
      const yv = ys[i];
      if (!Number.isFinite(xv) || !Number.isFinite(yv)) continue;
      if (state.xRange) {
        if (xv < state.xRange[0] || xv > state.xRange[1]) continue;
      }
      if (xv < xMin) xMin = xv;
      if (xv > xMax) xMax = xv;
      if (yv < yMin) yMin = yv;
      if (yv > yMax) yMax = yv;
    }
  }

  if (state.xRange) {
    xMin = state.xRange[0];
    xMax = state.xRange[1];
  }
  if (!Number.isFinite(xMin) || !Number.isFinite(yMin)) {
    xMin = 400;
    xMax = 4000;
    yMin = 0;
    yMax = 1;
  }
  if (hlineZero) {
    yMin = Math.min(yMin, 0);
    yMax = Math.max(yMax, 0);
  }
  const ySpan = yMax - yMin || 1;
  yMin -= ySpan * 0.06;
  yMax += ySpan * 0.08;

  const xToPx = (xv) => {
    const frac = (xv - xMin) / (xMax - xMin || 1);
    return reverseX ? pad.left + (1 - frac) * plotW : pad.left + frac * plotW;
  };
  const pxToX = (px) => {
    const frac = (px - pad.left) / plotW;
    return reverseX ? xMin + (1 - frac) * (xMax - xMin) : xMin + frac * (xMax - xMin);
  };
  const yToPx = (yv) => pad.top + (1 - (yv - yMin) / (yMax - yMin || 1)) * plotH;

  // Plot background
  ctx.fillStyle = theme.plotBg;
  ctx.fillRect(pad.left, pad.top, plotW, plotH);

  // Shaded highlight regions
  if (highlightRegions && highlightRegions.length) {
    ctx.save();
    ctx.beginPath();
    ctx.rect(pad.left, pad.top, plotW, plotH);
    ctx.clip();
    for (let rIdx = 0; rIdx < highlightRegions.length; rIdx++) {
      const reg = highlightRegions[rIdx];
      const p0 = xToPx(reg.lo);
      const p1 = xToPx(reg.hi);
      const rx = Math.min(p0, p1);
      const rw = Math.abs(p1 - p0);
      ctx.fillStyle = theme.regionFill;
      ctx.fillRect(rx, pad.top, rw, plotH);
      ctx.strokeStyle = 'rgba(100,116,139,0.22)';
      ctx.lineWidth = 1;
      ctx.strokeRect(rx, pad.top, rw, plotH);

      if (rw > 22) {
        ctx.fillStyle = theme.regionText;
        ctx.font = '600 10px Inter, -apple-system, sans-serif';
        ctx.textAlign = 'center';
        const labelY = pad.top + 14 + (rIdx % 3) * 13;
        ctx.fillText(reg.name, rx + rw / 2, labelY, Math.max(rw - 4, 48));
      }
    }
    ctx.restore();
  }

  // Grid & ticks
  const xTicks = niceTicks(xMin, xMax, 8);
  const yTicks = niceTicks(yMin, yMax, 6);

  ctx.strokeStyle = theme.grid;
  ctx.lineWidth = 1;
  ctx.font = '500 11px Inter, -apple-system, sans-serif';
  ctx.fillStyle = theme.muted;

  for (const xt of xTicks) {
    const px = xToPx(xt);
    if (px < pad.left - 1 || px > pad.left + plotW + 1) continue;
    ctx.beginPath();
    ctx.moveTo(px, pad.top);
    ctx.lineTo(px, pad.top + plotH);
    ctx.stroke();

    ctx.textAlign = 'center';
    ctx.textBaseline = 'top';
    ctx.fillText(formatTick(xt), px, pad.top + plotH + 7);
  }

  for (const yt of yTicks) {
    const py = yToPx(yt);
    if (py < pad.top - 1 || py > pad.top + plotH + 1) continue;
    ctx.beginPath();
    ctx.moveTo(pad.left, py);
    ctx.lineTo(pad.left + plotW, py);
    ctx.stroke();

    ctx.textAlign = 'right';
    ctx.textBaseline = 'middle';
    ctx.fillText(formatTick(yt), pad.left - 8, py);
  }

  // Zero reference line (for residuals)
  if (hlineZero) {
    const y0 = yToPx(0);
    if (y0 >= pad.top && y0 <= pad.top + plotH) {
      ctx.save();
      ctx.setLineDash([6, 4]);
      ctx.strokeStyle = theme.axis;
      ctx.lineWidth = 1.25;
      ctx.beginPath();
      ctx.moveTo(pad.left, y0);
      ctx.lineTo(pad.left + plotW, y0);
      ctx.stroke();
      ctx.restore();
    }
  }

  // Plot axes border
  ctx.strokeStyle = theme.axis;
  ctx.lineWidth = 1;
  ctx.strokeRect(pad.left, pad.top, plotW, plotH);

  // Traces
  ctx.save();
  ctx.beginPath();
  ctx.rect(pad.left, pad.top, plotW, plotH);
  ctx.clip();

  traces.forEach((tr, idx) => {
    if (hiddenSet.has(idx)) return;
    const xs = tr.x;
    const ys = tr.y;
    if (!xs.length) return;

    ctx.save();
    ctx.strokeStyle = tr.useCombinedColor ? theme.combinedLine : tr.color || '#2563eb';
    ctx.lineWidth = tr.width || 1.6;
    if (tr.dash) ctx.setLineDash(tr.dash);
    ctx.beginPath();
    let started = false;
    // Downsample gracefully only if huge and zoomed out
    const step = xs.length > plotW * 3 ? Math.floor(xs.length / (plotW * 2)) : 1;
    for (let i = 0; i < xs.length; i += step) {
      const xv = xs[i];
      const yv = ys[i];
      if (!Number.isFinite(xv) || !Number.isFinite(yv)) {
        started = false;
        continue;
      }
      const px = xToPx(xv);
      const py = yToPx(yv);
      if (!started) {
        ctx.moveTo(px, py);
        started = true;
      } else {
        ctx.lineTo(px, py);
      }
    }
    ctx.stroke();
    ctx.restore();
  });

  // Drag zoom box
  if (state.dragStartPx !== null && state.dragStartPx !== undefined && state.dragCurPx !== null) {
    const x0 = Math.min(state.dragStartPx, state.dragCurPx);
    const w = Math.abs(state.dragCurPx - state.dragStartPx);
    ctx.fillStyle = theme.zoomBox;
    ctx.fillRect(x0, pad.top, w, plotH);
    ctx.strokeStyle = theme.zoomStroke;
    ctx.lineWidth = 1;
    ctx.strokeRect(x0, pad.top, w, plotH);
  }

  // Hover crosshair
  if (state.hoverPx !== null && state.hoverPx !== undefined) {
    ctx.save();
    ctx.setLineDash([4, 4]);
    ctx.strokeStyle = theme.crosshair;
    ctx.lineWidth = 1;
    ctx.beginPath();
    ctx.moveTo(state.hoverPx, pad.top);
    ctx.lineTo(state.hoverPx, pad.top + plotH);
    ctx.stroke();
    ctx.restore();
  }

  ctx.restore();

  // Title & axis labels
  ctx.fillStyle = theme.text;
  if (title) {
    ctx.font = '600 15px Inter, -apple-system, sans-serif';
    ctx.textAlign = 'left';
    ctx.textBaseline = 'top';
    ctx.fillText(title, pad.left, 14);
  }

  ctx.fillStyle = theme.text;
  ctx.font = '600 12px Inter, -apple-system, sans-serif';
  ctx.textAlign = 'center';
  ctx.textBaseline = 'bottom';
  ctx.fillText(xTitle, pad.left + plotW / 2, height - 8);

  ctx.save();
  ctx.translate(16, pad.top + plotH / 2);
  ctx.rotate(-Math.PI / 2);
  ctx.textAlign = 'center';
  ctx.textBaseline = 'top';
  ctx.fillText(yTitle, 0, 0);
  ctx.restore();

  // Right-hand interactive legend
  const legendHits = [];
  if (showLegend && traces.length > 0) {
    const lx = pad.left + plotW + 14;
    let ly = pad.top + 4;
    ctx.fillStyle = theme.muted;
    ctx.font = '600 11px Inter, -apple-system, sans-serif';
    ctx.textAlign = 'left';
    ctx.textBaseline = 'top';
    ctx.fillText(legendTitle, lx, ly);
    ly += 18;

    const itemH = 18;
    traces.forEach((tr, idx) => {
      if (ly + itemH > height - 10) return;
      const isHidden = hiddenSet.has(idx);
      ctx.save();
      ctx.globalAlpha = isHidden ? 0.35 : 1;
      ctx.strokeStyle = tr.useCombinedColor ? theme.combinedLine : tr.color || '#2563eb';
      ctx.lineWidth = tr.width || 2;
      if (tr.dash) ctx.setLineDash(tr.dash);
      ctx.beginPath();
      ctx.moveTo(lx, ly + 7);
      ctx.lineTo(lx + 18, ly + 7);
      ctx.stroke();
      ctx.restore();

      ctx.fillStyle = isHidden ? theme.muted : theme.text;
      ctx.font = '500 11px Inter, -apple-system, sans-serif';
      ctx.textAlign = 'left';
      ctx.textBaseline = 'top';
      const label = tr.name.length > 22 ? tr.name.slice(0, 21) + '…' : tr.name;
      ctx.fillText(label, lx + 24, ly + 1, Math.max(40, legendW - 26));

      legendHits.push({ idx, x: lx, y: ly, w: legendW, h: itemH });
      ly += itemH;
    });
  }

  ctx.restore();
  return { pad, plotW, plotH, pxToX, xToPx, yToPx, xMin, xMax, legendHits };
}

// Mount an interactive line plot onto a container element
export function mountInteractiveLinePlot(container, config) {
  container.innerHTML = '';
  container.classList.add('ftir-plot-host');

  const canvas = document.createElement('canvas');
  canvas.className = 'ftir-plot-canvas';
  container.appendChild(canvas);

  const tooltip = document.createElement('div');
  tooltip.className = 'ftir-plot-tooltip hidden';
  container.appendChild(tooltip);

  const hint = document.createElement('div');
  hint.className = 'ftir-plot-hint';
  hint.textContent = config.zoomHint || 'Drag to zoom · Double-click to reset · Click legend to toggle';
  container.appendChild(hint);

  const state = {
    xRange: null,
    hidden: new Set(),
    hoverPx: null,
    dragStartPx: null,
    dragCurPx: null,
  };

  let geom = null;

  function render() {
    const dpr = Math.min(window.devicePixelRatio || 1, 2);
    const rect = container.getBoundingClientRect();
    const w = Math.max(320, Math.round(rect.width || 800));
    const h = config.height || 460;
    canvas.width = Math.round(w * dpr);
    canvas.height = Math.round(h * dpr);
    canvas.style.width = `${w}px`;
    canvas.style.height = `${h}px`;

    const ctx = canvas.getContext('2d');
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    geom = drawLinePlot(ctx, w, h, config, state);
  }

  function updateTooltip(clientX, clientY, relX, relY) {
    if (!geom || relX < geom.pad.left || relX > geom.pad.left + geom.plotW || relY < geom.pad.top || relY > geom.pad.top + geom.plotH) {
      tooltip.classList.add('hidden');
      if (state.hoverPx !== null) {
        state.hoverPx = null;
        render();
      }
      return;
    }

    state.hoverPx = relX;
    render();

    const wn = geom.pxToX(relX);
    const lines = [`<div class="tt-head">${wn.toFixed(1)} cm⁻¹</div>`];
    let shown = 0;
    config.traces.forEach((tr, idx) => {
      if (state.hidden.has(idx) || shown >= 12) return;
      if (!tr.x.length) return;
      const near = nearestIndexSorted(tr.x, wn);
      const yv = tr.y[near];
      if (!Number.isFinite(yv)) return;
      const dotColor = tr.useCombinedColor ? '#111827' : tr.color || '#2563eb';
      lines.push(
        `<div class="tt-row"><span class="tt-dot" style="background:${dotColor}"></span><span class="tt-name">${escapeHtml(tr.name)}</span><span class="tt-val">${yv.toFixed(4)}</span></div>`
      );
      shown++;
    });

    tooltip.innerHTML = lines.join('');
    tooltip.classList.remove('hidden');

    const hostRect = container.getBoundingClientRect();
    const ttW = tooltip.offsetWidth || 180;
    const ttH = tooltip.offsetHeight || 80;
    let left = relX + 14;
    if (left + ttW > hostRect.width - 8) left = Math.max(8, relX - ttW - 14);
    let top = relY + 12;
    if (top + ttH > hostRect.height - 8) top = Math.max(8, relY - ttH - 12);
    tooltip.style.left = `${Math.round(left)}px`;
    tooltip.style.top = `${Math.round(top)}px`;
  }

  canvas.addEventListener('pointerdown', (e) => {
    if (!geom) return;
    const rect = canvas.getBoundingClientRect();
    const rx = e.clientX - rect.left;
    const ry = e.clientY - rect.top;

    // Check legend hit
    for (const hit of geom.legendHits || []) {
      if (rx >= hit.x && rx <= hit.x + hit.w && ry >= hit.y && ry <= hit.y + hit.h) {
        if (state.hidden.has(hit.idx)) state.hidden.delete(hit.idx);
        else state.hidden.add(hit.idx);
        render();
        return;
      }
    }

    if (rx >= geom.pad.left && rx <= geom.pad.left + geom.plotW && ry >= geom.pad.top && ry <= geom.pad.top + geom.plotH) {
      state.dragStartPx = rx;
      state.dragCurPx = rx;
      canvas.setPointerCapture?.(e.pointerId);
    }
  });

  canvas.addEventListener('pointermove', (e) => {
    const rect = canvas.getBoundingClientRect();
    const rx = e.clientX - rect.left;
    const ry = e.clientY - rect.top;
    if (state.dragStartPx !== null) {
      state.dragCurPx = Math.max(geom.pad.left, Math.min(geom.pad.left + geom.plotW, rx));
      tooltip.classList.add('hidden');
      render();
    } else {
      updateTooltip(e.clientX, e.clientY, rx, ry);
    }
  });

  canvas.addEventListener('pointerup', () => {
    if (state.dragStartPx !== null && state.dragCurPx !== null && geom) {
      if (Math.abs(state.dragCurPx - state.dragStartPx) > 10) {
        const xA = geom.pxToX(state.dragStartPx);
        const xB = geom.pxToX(state.dragCurPx);
        state.xRange = [Math.min(xA, xB), Math.max(xA, xB)];
      }
    }
    state.dragStartPx = null;
    state.dragCurPx = null;
    render();
  });

  canvas.addEventListener('pointerleave', () => {
    tooltip.classList.add('hidden');
    if (state.hoverPx !== null) {
      state.hoverPx = null;
      render();
    }
  });

  canvas.addEventListener('dblclick', () => {
    state.xRange = null;
    render();
  });

  const ro = new ResizeObserver(() => render());
  ro.observe(container);
  render();

  return {
    rerender: render,
    resetZoom: () => {
      state.xRange = null;
      render();
    },
    destroy: () => ro.disconnect(),
  };
}

// Render bar chart for Comparison tab (exact match to comparison bar chart in app.py)
export function mountBarChart(container, { labels, values, title, xTitle = 'Sample', yTitle = '' }) {
  container.innerHTML = '';
  container.classList.add('ftir-plot-host');

  const canvas = document.createElement('canvas');
  canvas.className = 'ftir-plot-canvas';
  container.appendChild(canvas);

  function render() {
    const theme = getThemeColors(false);
    const dpr = Math.min(window.devicePixelRatio || 1, 2);
    const rect = container.getBoundingClientRect();
    const w = Math.max(320, Math.round(rect.width || 800));
    const h = 380;
    canvas.width = Math.round(w * dpr);
    canvas.height = Math.round(h * dpr);
    canvas.style.width = `${w}px`;
    canvas.style.height = `${h}px`;

    const ctx = canvas.getContext('2d');
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    ctx.fillStyle = theme.bg;
    ctx.fillRect(0, 0, w, h);

    const pad = { left: 72, right: 24, top: 46, bottom: 92 };
    const plotW = Math.max(80, w - pad.left - pad.right);
    const plotH = Math.max(80, h - pad.top - pad.bottom);

    const finiteVals = values.filter((v) => Number.isFinite(v));
    let yMin = Math.min(0, ...(finiteVals.length ? finiteVals : [0]));
    let yMax = Math.max(0, ...(finiteVals.length ? finiteVals : [1]));
    if (yMax === yMin) yMax = yMin + 1;
    yMax += (yMax - yMin) * 0.12;

    const yToPx = (v) => pad.top + (1 - (v - yMin) / (yMax - yMin)) * plotH;

    ctx.fillStyle = theme.plotBg;
    ctx.fillRect(pad.left, pad.top, plotW, plotH);

    // Y gridlines
    const yTicks = niceTicks(yMin, yMax, 6);
    ctx.font = '500 11px Inter, -apple-system, sans-serif';
    for (const yt of yTicks) {
      const py = yToPx(yt);
      if (py < pad.top - 1 || py > pad.top + plotH + 1) continue;
      ctx.strokeStyle = theme.grid;
      ctx.lineWidth = 1;
      ctx.beginPath();
      ctx.moveTo(pad.left, py);
      ctx.lineTo(pad.left + plotW, py);
      ctx.stroke();

      ctx.fillStyle = theme.muted;
      ctx.textAlign = 'right';
      ctx.textBaseline = 'middle';
      ctx.fillText(formatTick(yt), pad.left - 8, py);
    }

    ctx.strokeStyle = theme.axis;
    ctx.strokeRect(pad.left, pad.top, plotW, plotH);

    // Bars
    const n = labels.length;
    const slotW = n > 0 ? plotW / n : plotW;
    const barW = Math.max(8, Math.min(46, slotW * 0.62));
    const yZero = yToPx(0);

    for (let i = 0; i < n; i++) {
      const cx = pad.left + (i + 0.5) * slotW;
      const v = values[i];
      if (Number.isFinite(v)) {
        const py = yToPx(v);
        const top = Math.min(py, yZero);
        const bh = Math.max(1, Math.abs(yZero - py));
        ctx.fillStyle = '#2563eb';
        ctx.fillRect(cx - barW / 2, top, barW, bh);

        if (n <= 18) {
          ctx.fillStyle = theme.muted;
          ctx.font = '600 10px Inter, -apple-system, sans-serif';
          ctx.textAlign = 'center';
          ctx.textBaseline = 'bottom';
          ctx.fillText(v >= 100 ? v.toFixed(1) : v.toFixed(2), cx, top - 3);
        }
      }

      // Rotated x labels
      ctx.save();
      ctx.translate(cx, pad.top + plotH + 8);
      ctx.rotate(-Math.PI / 5);
      ctx.fillStyle = theme.text;
      ctx.font = '500 10.5px Inter, -apple-system, sans-serif';
      ctx.textAlign = 'right';
      ctx.textBaseline = 'top';
      const lbl = labels[i].length > 18 ? labels[i].slice(0, 17) + '…' : labels[i];
      ctx.fillText(lbl, 0, 0);
      ctx.restore();
    }

    // Title & axis labels
    ctx.fillStyle = theme.text;
    ctx.font = '600 15px Inter, -apple-system, sans-serif';
    ctx.textAlign = 'left';
    ctx.textBaseline = 'top';
    ctx.fillText(title, pad.left, 14);

    ctx.font = '600 12px Inter, -apple-system, sans-serif';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'bottom';
    ctx.fillText(xTitle, pad.left + plotW / 2, h - 6);

    ctx.save();
    ctx.translate(16, pad.top + plotH / 2);
    ctx.rotate(-Math.PI / 2);
    ctx.textAlign = 'center';
    ctx.textBaseline = 'top';
    ctx.fillText(yTitle, 0, 0);
    ctx.restore();
  }

  const ro = new ResizeObserver(() => render());
  ro.observe(container);
  render();
  return { rerender: render, destroy: () => ro.disconnect() };
}

export function buildSpectraTraces(records, field = 'processed') {
  return records.map((rec) => ({
    name: rec.name,
    x: rec.proc.x,
    y: rec.proc[field],
    color: ratioColor(rec.mgsi),
    width: 1.6,
  }));
}

export function buildDeconvolutionTraces(fit, labels = {}) {
  const traces = [
    {
      name: labels.observed || 'Observed',
      x: fit.x,
      y: fit.y,
      color: '#2563eb',
      width: 2.0,
    },
  ];
  fit.components.forEach((comp, i) => {
    traces.push({
      name: `${labels.component || 'Component'} ${i + 1}`,
      x: fit.x,
      y: comp,
      color: COMP_PALETTE[(i + 1) % COMP_PALETTE.length],
      width: 1.5,
      dash: [4, 4],
    });
  });
  traces.push({
    name: labels.combined || 'Combined fit',
    x: fit.x,
    y: fit.fit,
    useCombinedColor: true,
    width: 2.2,
  });
  return traces;
}

// Export crisp publication-ready PNG (1600x900 @ 1x white background, matching fig.to_image)
export async function exportOverlayPngBytes(records, field = 'processed', title = 'Processed spectra', highlightRegions = null, labels = {}) {
  const width = 1600;
  const height = 900;
  const canvas = document.createElement('canvas');
  canvas.width = width;
  canvas.height = height;
  const ctx = canvas.getContext('2d');
  ctx.scale(2, 2);

  drawLinePlot(ctx, width / 2, height / 2, {
    traces: buildSpectraTraces(records, field),
    title,
    xTitle: labels.xTitle || 'Wavenumber (cm⁻¹)',
    yTitle: labels.yTitle || 'Intensity / absorbance',
    legendTitle: labels.legendTitle || 'Sample',
    reverseX: true,
    highlightRegions,
    forceLight: true,
    showLegend: true,
  });

  const blob = await new Promise((resolve) => canvas.toBlob(resolve, 'image/png'));
  if (!blob) return null;
  return new Uint8Array(await blob.arrayBuffer());
}

function escapeHtml(s) {
  return String(s).replace(/[&<>"']/g, (ch) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[ch]));
}
