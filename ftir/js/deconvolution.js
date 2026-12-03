// 1-to-1 JavaScript port of my-app/deconvolution.py
// Bounded nonlinear least squares (Levenberg–Marquardt with analytical Jacobian & box projection)
// for Gaussian, Lorentzian, and Pseudo-Voigt (eta=0.5) peak deconvolution.

import { median } from './preprocessing.js';
import { findPeaks, simpson } from './peakAnalysis.js';

const LN2_4 = 4.0 * Math.LN2;

export function gaussian(x, a, c, f) {
  const out = new Float64Array(x.length);
  for (let i = 0; i < x.length; i++) {
    const u = (x[i] - c) / f;
    out[i] = a * Math.exp(-LN2_4 * u * u);
  }
  return out;
}

export function lorentzian(x, a, c, f) {
  const out = new Float64Array(x.length);
  for (let i = 0; i < x.length; i++) {
    const u = (x[i] - c) / f;
    out[i] = a / (1.0 + 4.0 * u * u);
  }
  return out;
}

export function pseudoVoigt(x, a, c, f, eta = 0.5) {
  const out = new Float64Array(x.length);
  const gW = 1.0 - eta;
  for (let i = 0; i < x.length; i++) {
    const u = (x[i] - c) / f;
    const u2 = u * u;
    out[i] = eta * (a / (1.0 + 4.0 * u2)) + gW * (a * Math.exp(-LN2_4 * u2));
  }
  return out;
}

export function component(x, a, c, f, kind) {
  if (kind === 'Gaussian') return gaussian(x, a, c, f);
  if (kind === 'Lorentzian') return lorentzian(x, a, c, f);
  return pseudoVoigt(x, a, c, f, 0.5);
}

function interp1d(c, x, y) {
  const n = x.length;
  if (c <= x[0]) return y[0];
  if (c >= x[n - 1]) return y[n - 1];
  let lo = 0;
  let hi = n - 1;
  while (hi - lo > 1) {
    const mid = (lo + hi) >> 1;
    if (x[mid] <= c) lo = mid;
    else hi = mid;
  }
  const dx = x[hi] - x[lo];
  if (dx === 0) return y[lo];
  return y[lo] + ((c - x[lo]) / dx) * (y[hi] - y[lo]);
}

function linspace(start, stop, count) {
  if (count <= 0) return [];
  if (count === 1) return [start];
  const out = new Array(count);
  const step = (stop - start) / (count - 1);
  for (let i = 0; i < count; i++) out[i] = start + i * step;
  return out;
}

// Solve dense symmetric/general m x m system via Gaussian elimination with partial pivoting
function solveLinear(A, b) {
  const m = b.length;
  const M = A.map((row, idx) => {
    const copy = new Float64Array(m + 1);
    for (let j = 0; j < m; j++) copy[j] = row[j];
    copy[m] = b[idx];
    return copy;
  });

  for (let col = 0; col < m; col++) {
    let pivot = col;
    let best = Math.abs(M[col][col]);
    for (let r = col + 1; r < m; r++) {
      const v = Math.abs(M[r][col]);
      if (v > best) {
        best = v;
        pivot = r;
      }
    }
    if (best < 1e-18) return null;
    if (pivot !== col) {
      const tmp = M[col];
      M[col] = M[pivot];
      M[pivot] = tmp;
    }
    const diag = M[col][col];
    for (let r = col + 1; r < m; r++) {
      const factor = M[r][col] / diag;
      if (factor === 0) continue;
      for (let c = col; c <= m; c++) {
        M[r][c] -= factor * M[col][c];
      }
    }
  }

  const sol = new Float64Array(m);
  for (let i = m - 1; i >= 0; i--) {
    let sum = M[i][m];
    for (let c = i + 1; c < m; c++) sum -= M[i][c] * sol[c];
    sol[i] = sum / M[i][i];
  }
  return sol;
}

function evalModelAndJacobian(x, p, nPeaks, kind, outY, outJ) {
  const n = x.length;
  const isGauss = kind === 'Gaussian';
  const isLor = kind === 'Lorentzian';
  outY.fill(0);

  for (let k = 0; k < nPeaks; k++) {
    const base = 3 * k;
    const a = p[base];
    const c = p[base + 1];
    const f = p[base + 2];
    const invF = 1.0 / f;

    for (let i = 0; i < n; i++) {
      const u = (x[i] - c) * invF;
      const u2 = u * u;
      let val;
      let da;
      let dc;
      let df;

      if (isGauss) {
        const eg = Math.exp(-LN2_4 * u2);
        val = a * eg;
        da = eg;
        const gFac = val * 2.0 * LN2_4 * u * invF;
        dc = gFac;
        df = gFac * u;
      } else if (isLor) {
        const denom = 1.0 + 4.0 * u2;
        const invD = 1.0 / denom;
        val = a * invD;
        da = invD;
        const lFac = a * 8.0 * u * invF * invD * invD;
        dc = lFac;
        df = lFac * u;
      } else {
        const eg = Math.exp(-LN2_4 * u2);
        const denom = 1.0 + 4.0 * u2;
        const invD = 1.0 / denom;
        const vg = a * eg;
        val = 0.5 * (a * invD + vg);
        da = 0.5 * (invD + eg);
        const gFac = vg * 2.0 * LN2_4 * u * invF;
        const lFac = a * 8.0 * u * invF * invD * invD;
        dc = 0.5 * (lFac + gFac);
        df = 0.5 * (lFac + gFac) * u;
      }

      outY[i] += val;
      if (outJ) {
        const rowOffset = i * (3 * nPeaks) + base;
        outJ[rowOffset] = da;
        outJ[rowOffset + 1] = dc;
        outJ[rowOffset + 2] = df;
      }
    }
  }
}

export function fitPeaks(xIn, yIn, nPeaks = 3, kind = 'Pseudo-Voigt') {
  const n = Math.min(xIn.length, yIn.length);
  const idx = Array.from({ length: n }, (_, i) => i).sort((a, b) => xIn[a] - xIn[b]);
  const x = new Float64Array(n);
  const y = new Float64Array(n);
  const yy = new Float64Array(n);
  let yMin = Infinity;
  let yMax = -Infinity;

  for (let i = 0; i < n; i++) {
    x[i] = Number(xIn[idx[i]]);
    y[i] = Number(yIn[idx[i]]);
    const yp = y[i] > 0 ? y[i] : 0;
    yy[i] = yp;
    if (yp < yMin) yMin = yp;
    if (yp > yMax) yMax = yp;
  }

  const xMin = x[0];
  const xMax = x[n - 1];
  const span = Math.max(xMax - xMin, 1.0);
  const yyPtp = yMax - yMin;

  // Exact initial peak selection matching deconvolution.py lines 17-22
  const { peaks } = findPeaks(yy, Math.max(yyPtp * 0.03, 1e-12));
  const sortedPeaks = peaks.slice().sort((a, b) => yy[a] - yy[b]);
  const chosen = sortedPeaks.slice(-nPeaks);
  const centers = chosen.map((pIdx) => x[pIdx]);
  if (centers.length < nPeaks) {
    const extra = linspace(
      xMin + span / (nPeaks + 1),
      xMax - span / (nPeaks + 1),
      nPeaks - centers.length
    );
    centers.push(...extra);
  }
  centers.sort((a, b) => a - b);

  const diffs = new Float64Array(Math.max(1, n - 1));
  for (let i = 0; i < n - 1; i++) diffs[i] = x[i + 1] - x[i];
  const minFwhm = Math.max(median(diffs) * 2.0, 0.2);
  const maxAmp = Math.max(yMax * 3.0, 1e-6);

  const m = 3 * nPeaks;
  const p = new Float64Array(m);
  const lo = new Float64Array(m);
  const hi = new Float64Array(m);

  for (let k = 0; k < nPeaks; k++) {
    const base = 3 * k;
    lo[base] = 0.0;
    lo[base + 1] = xMin;
    lo[base + 2] = minFwhm;
    hi[base] = maxAmp;
    hi[base + 1] = xMax;
    hi[base + 2] = span;

    const c = centers[k];
    p[base] = Math.min(hi[base], Math.max(lo[base], Math.max(interp1d(c, x, yy), yyPtp * 0.1, 1e-8)));
    p[base + 1] = Math.min(hi[base + 1], Math.max(lo[base + 1], c));
    p[base + 2] = Math.min(hi[base + 2], Math.max(lo[base + 2], span / (3.0 * nPeaks)));
  }

  // Projected Levenberg-Marquardt optimization
  const yFit = new Float64Array(n);
  const yTrial = new Float64Array(n);
  const J = new Float64Array(n * m);
  const JtJ = Array.from({ length: m }, () => new Float64Array(m));
  const A = Array.from({ length: m }, () => new Float64Array(m));
  const g = new Float64Array(m);
  const pTrial = new Float64Array(m);

  evalModelAndJacobian(x, p, nPeaks, kind, yFit, J);
  let cost = 0;
  for (let i = 0; i < n; i++) {
    const r = yFit[i] - y[i];
    cost += r * r;
  }

  let mu = 1e-3;
  let converged = false;
  const maxIter = 350;

  for (let iter = 0; iter < maxIter; iter++) {
    // Form J^T J and g = -J^T r
    for (let a = 0; a < m; a++) {
      g[a] = 0;
      JtJ[a].fill(0);
    }
    for (let i = 0; i < n; i++) {
      const r = yFit[i] - y[i];
      const off = i * m;
      for (let a = 0; a < m; a++) {
        const jia = J[off + a];
        g[a] -= jia * r;
        for (let b = a; b < m; b++) {
          JtJ[a][b] += jia * J[off + b];
        }
      }
    }
    for (let a = 0; a < m; a++) {
      for (let b = 0; b < a; b++) JtJ[a][b] = JtJ[b][a];
    }

    // Check projected gradient norm for convergence
    let pgNorm = 0;
    for (let a = 0; a < m; a++) {
      const atLo = p[a] <= lo[a] + 1e-12 && g[a] < 0;
      const atHi = p[a] >= hi[a] - 1e-12 && g[a] > 0;
      if (!atLo && !atHi) {
        const av = Math.abs(g[a]);
        if (av > pgNorm) pgNorm = av;
      }
    }
    if (pgNorm < 1e-9) {
      converged = true;
      break;
    }

    let accepted = false;
    for (let tries = 0; tries < 12; tries++) {
      for (let a = 0; a < m; a++) {
        for (let b = 0; b < m; b++) A[a][b] = JtJ[a][b];
        const diag = Math.max(JtJ[a][a], 1e-6);
        A[a][a] += mu * diag;
      }

      const step = solveLinear(A, g);
      if (!step) {
        mu *= 10.0;
        continue;
      }

      let stepNorm = 0;
      for (let a = 0; a < m; a++) {
        let v = p[a] + step[a];
        if (v < lo[a]) v = lo[a];
        else if (v > hi[a]) v = hi[a];
        pTrial[a] = v;
        const d = Math.abs(v - p[a]);
        if (d > stepNorm) stepNorm = d;
      }

      evalModelAndJacobian(x, pTrial, nPeaks, kind, yTrial, null);
      let trialCost = 0;
      for (let i = 0; i < n; i++) {
        const r = yTrial[i] - y[i];
        trialCost += r * r;
      }

      if (trialCost < cost) {
        const relImprove = (cost - trialCost) / Math.max(cost, 1e-15);
        p.set(pTrial);
        cost = trialCost;
        evalModelAndJacobian(x, p, nPeaks, kind, yFit, J);
        mu = Math.max(mu * 0.3, 1e-10);
        accepted = true;
        if (relImprove < 1e-11 || stepNorm < 1e-9) {
          converged = true;
        }
        break;
      } else {
        mu = Math.min(mu * 5.0, 1e12);
      }
    }

    if (converged || !accepted) break;
  }

  // Final evaluation & statistics
  evalModelAndJacobian(x, p, nPeaks, kind, yFit, null);
  let yMean = 0;
  for (let i = 0; i < n; i++) yMean += y[i];
  yMean /= n;

  let ssr = 0;
  let sst = 0;
  const residual = new Float64Array(n);
  for (let i = 0; i < n; i++) {
    const r = y[i] - yFit[i];
    residual[i] = r;
    ssr += r * r;
    const dy = y[i] - yMean;
    sst += dy * dy;
  }
  const r2 = sst > 0 ? 1.0 - ssr / sst : NaN;

  const components = [];
  const parameters = [];
  for (let k = 0; k < nPeaks; k++) {
    const a = p[3 * k];
    const c = p[3 * k + 1];
    const f = p[3 * k + 2];
    const yc = component(x, a, c, f, kind);
    components.push(yc);
    parameters.push({
      Component: k + 1,
      'Position_cm-1': c,
      Height: a,
      'FWHM_cm-1': f,
      Area: Math.abs(simpson(yc, x)),
    });
  }

  return {
    x,
    y,
    fit: yFit,
    components,
    residual,
    r_squared: r2,
    parameters,
    success: converged || Number.isFinite(r2),
    message: converged ? 'Optimization terminated successfully.' : 'Maximum iterations reached.',
  };
}
