// 1-to-1 JavaScript port of my-app/peak_analysis.py
// Exact non-uniform composite Simpson integration, SciPy-equivalent find_peaks & peak_widths.

import { median } from './preprocessing.js';

export const DEFAULT_REGIONS = [
  { name: 'Structural OH stretching', lo: 3600.0, hi: 3700.0 },
  { name: 'Si-O stretching', lo: 1000.0, hi: 1200.0 },
  { name: 'Higher-wavenumber silicate', lo: 1000.0, hi: 1100.0 },
  { name: 'Lower-wavenumber silicate', lo: 900.0, hi: 1000.0 },
  { name: 'Silicate fingerprint', lo: 650.0, hi: 800.0 },
  { name: 'Mg-related and lattice', lo: 400.0, hi: 700.0 },
];

// Exact non-uniform Simpson's rule matching scipy.integrate.simpson(y, x=x)
function basicSimpson(y, x, start, end) {
  // end is inclusive, (end - start) is even
  let total = 0;
  for (let i = start; i < end; i += 2) {
    const h0 = x[i + 1] - x[i];
    const h1 = x[i + 2] - x[i + 1];
    if (h0 === 0 || h1 === 0) {
      total += 0.5 * h0 * (y[i] + y[i + 1]) + 0.5 * h1 * (y[i + 1] + y[i + 2]);
      continue;
    }
    const hsum = h0 + h1;
    const hprod = h0 * h1;
    total +=
      (hsum / 6.0) *
      (y[i] * (2.0 - h1 / h0) +
        y[i + 1] * ((hsum * hsum) / hprod) +
        y[i + 2] * (2.0 - h0 / h1));
  }
  return total;
}

export function simpson(y, x) {
  const n = y.length;
  if (n < 2) return NaN;
  if (n === 2) return 0.5 * (x[1] - x[0]) * (y[0] + y[1]);
  if (n % 2 === 1) {
    return basicSimpson(y, x, 0, n - 1);
  }
  // Even N: SciPy 1.12+ default — average of quadratic-corrected first/last sub-intervals
  const h0Last = x[n - 2] - x[n - 3];
  const h1Last = x[n - 1] - x[n - 2];
  const alphaL = (2 * h1Last * h1Last + 3 * h0Last * h1Last) / (6 * (h0Last + h1Last));
  const betaL = (h1Last * h1Last + 3 * h0Last * h1Last) / (6 * h0Last);
  const etaL = (h1Last * h1Last * h1Last) / (6 * h0Last * (h0Last + h1Last));
  const val1 =
    basicSimpson(y, x, 0, n - 2) +
    (alphaL * y[n - 1] + betaL * y[n - 2] - etaL * y[n - 3]);

  const h0First = x[1] - x[0];
  const h1First = x[2] - x[1];
  const alphaF = (2 * h0First * h0First + 3 * h0First * h1First) / (6 * (h0First + h1First));
  const betaF = (h0First * h0First + 3 * h0First * h1First) / (6 * h1First);
  const etaF = (h0First * h0First * h0First) / (6 * h1First * (h0First + h1First));
  const val2 =
    basicSimpson(y, x, 1, n - 1) +
    (alphaF * y[0] + betaF * y[1] - etaF * y[2]);

  return 0.5 * (val1 + val2);
}

// Compute exact SciPy prominence data for a single peak index
function peakProminenceData(y, peak) {
  const n = y.length;
  const peakVal = y[peak];

  let leftMin = peakVal;
  let leftBase = peak;
  for (let i = peak - 1; i >= 0; i--) {
    if (y[i] > peakVal) break;
    if (y[i] < leftMin) {
      leftMin = y[i];
      leftBase = i;
    }
  }

  let rightMin = peakVal;
  let rightBase = peak;
  for (let i = peak + 1; i < n; i++) {
    if (y[i] > peakVal) break;
    if (y[i] < rightMin) {
      rightMin = y[i];
      rightBase = i;
    }
  }

  const refHeight = Math.max(leftMin, rightMin);
  return {
    prominence: peakVal - refHeight,
    leftBase,
    rightBase,
  };
}

// Exact SciPy find_peaks(y, prominence=minProminence) including flat-top plateaus
export function findPeaks(y, minProminence = 0) {
  const n = y.length;
  const candidates = [];
  let i = 1;
  while (i < n - 1) {
    if (y[i - 1] < y[i]) {
      let iAhead = i + 1;
      while (iAhead < n && y[iAhead] === y[i]) iAhead++;
      if (iAhead < n && y[iAhead] < y[i]) {
        const leftEdge = i;
        const rightEdge = iAhead - 1;
        const mid = (leftEdge + rightEdge) >> 1;
        candidates.push(mid);
        i = iAhead;
        continue;
      }
      i = iAhead;
      continue;
    }
    i++;
  }

  const peaks = [];
  const prominences = [];
  for (let k = 0; k < candidates.length; k++) {
    const p = candidates[k];
    const data = peakProminenceData(y, p);
    if (data.prominence >= minProminence) {
      peaks.push(p);
      prominences.push(data.prominence);
    }
  }
  return { peaks, prominences };
}

// Exact SciPy peak_widths(y, [peak], rel_height=0.5) in sample units
export function peakWidthSamples(y, peak, relHeight = 0.5) {
  const { prominence, leftBase, rightBase } = peakProminenceData(y, peak);
  if (!(prominence > 0)) return NaN;
  const height = y[peak] - prominence * relHeight;

  let i = peak;
  while (i > leftBase && y[i] > height) i--;
  let leftIp = i;
  if (y[i] < height && i < peak) {
    leftIp = i + (height - y[i]) / (y[i + 1] - y[i]);
  }

  let j = peak;
  while (j < rightBase && y[j] > height) j++;
  let rightIp = j;
  if (y[j] < height && j > peak) {
    rightIp = j - (height - y[j]) / (y[j - 1] - y[j]);
  }

  return rightIp - leftIp;
}

function sliceRegion(x, y, lo, hi) {
  const a = Math.min(lo, hi);
  const b = Math.max(lo, hi);
  const xr = [];
  const yr = [];
  for (let i = 0; i < x.length; i++) {
    if (x[i] >= a && x[i] <= b && Number.isFinite(y[i])) {
      xr.push(x[i]);
      yr.push(y[i]);
    }
  }
  return { xr: Float64Array.from(xr), yr: Float64Array.from(yr) };
}

export function integratePositive(x, y) {
  const n = x.length;
  if (n < 2) return { area: NaN, unreliable: true };
  let negCount = 0;
  const yPos = new Float64Array(n);
  for (let i = 0; i < n; i++) {
    if (y[i] < 0) negCount++;
    yPos[i] = y[i] > 0 ? y[i] : 0;
  }
  const negFraction = negCount / n;
  const area = Math.abs(simpson(yPos, x));
  return { area, unreliable: negFraction > 0.2 };
}

export function analyzeRegion(x, y, name, lo, hi, prominenceRel = 0.03) {
  const { xr, yr } = sliceRegion(x, y, lo, hi);
  if (xr.length < 5) {
    return {
      Region: name,
      'Lower_cm-1': Number(lo),
      'Upper_cm-1': Number(hi),
      'Main_peak_cm-1': NaN,
      Maximum_intensity: NaN,
      Area: NaN,
      'FWHM_cm-1': NaN,
      Peak_count: 0,
      'Detected_peaks_cm-1': '',
      Warning: 'Insufficient data',
    };
  }

  const yrp = new Float64Array(yr.length);
  let yMin = Infinity;
  let yMax = -Infinity;
  let main = 0;
  for (let i = 0; i < yr.length; i++) {
    const v = yr[i] > 0 ? yr[i] : 0;
    yrp[i] = v;
    if (v < yMin) yMin = v;
    if (v > yMax) {
      yMax = v;
      main = i;
    }
  }

  const span = yMax - yMin;
  const prom = Math.max(span * prominenceRel, Number.EPSILON);
  const { peaks } = findPeaks(yrp, prom);

  let fwhm = NaN;
  if (main > 0 && main < yrp.length - 1 && yrp[main] > 0) {
    const diffs = new Float64Array(xr.length - 1);
    for (let i = 0; i < diffs.length; i++) diffs[i] = xr[i + 1] - xr[i];
    const step = median(diffs);
    const w = peakWidthSamples(yrp, main, 0.5);
    if (Number.isFinite(w) && Number.isFinite(step)) {
      fwhm = Math.abs(w * step);
    }
  }

  const { area, unreliable } = integratePositive(xr, yr);
  const warning = unreliable
    ? 'More than 20% negative values; inspect baseline/integration.'
    : '';

  return {
    Region: name,
    'Lower_cm-1': Number(lo),
    'Upper_cm-1': Number(hi),
    'Main_peak_cm-1': Number(xr[main]),
    Maximum_intensity: Number(yr[main]),
    Area: area,
    'FWHM_cm-1': Number.isFinite(fwhm) ? fwhm : NaN,
    Peak_count: peaks.length,
    'Detected_peaks_cm-1': peaks.map((idx) => xr[idx].toFixed(1)).join(', '),
    Warning: warning,
  };
}

export function analyzeSpectrum(x, y, regions = DEFAULT_REGIONS, prominenceRel = 0.03) {
  return regions.map((r) => analyzeRegion(x, y, r.name, r.lo, r.hi, prominenceRel));
}

export function silicateRatio(analysisRows) {
  let high;
  let low;
  for (const row of analysisRows) {
    if (row.Region === 'Higher-wavenumber silicate') high = row.Area;
    if (row.Region === 'Lower-wavenumber silicate') low = row.Area;
  }
  if (Number.isFinite(high) && Number.isFinite(low) && low !== 0) {
    return high / low;
  }
  return NaN;
}
