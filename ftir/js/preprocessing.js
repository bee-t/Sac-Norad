// 1-to-1 JavaScript port of my-app/preprocessing.py
// Exact Savitzky–Golay (mode='interp'), O(n) pentadiagonal ALS baseline, ATR correction & normalization.

export function median(arr) {
  const vals = [];
  for (let i = 0; i < arr.length; i++) {
    const v = arr[i];
    if (Number.isFinite(v)) vals.push(v);
  }
  if (!vals.length) return NaN;
  vals.sort((a, b) => a - b);
  const mid = vals.length >> 1;
  return vals.length % 2 ? vals[mid] : 0.5 * (vals[mid - 1] + vals[mid]);
}

export function sortSpectrum(xIn, yIn) {
  const n = Math.min(xIn.length, yIn.length);
  const pairs = [];
  for (let i = 0; i < n; i++) {
    const xi = Number(xIn[i]);
    const yi = Number(yIn[i]);
    if (Number.isFinite(xi) && Number.isFinite(yi)) {
      pairs.push([xi, yi]);
    }
  }
  pairs.sort((a, b) => a[0] - b[0]);

  if (!pairs.length) {
    return { x: new Float64Array(0), y: new Float64Array(0) };
  }

  // Average duplicate wavenumbers (exact match to np.unique + np.add.at)
  const ux = [];
  const uy = [];
  let i = 0;
  while (i < pairs.length) {
    const xVal = pairs[i][0];
    let sum = pairs[i][1];
    let count = 1;
    while (i + count < pairs.length && pairs[i + count][0] === xVal) {
      sum += pairs[i + count][1];
      count++;
    }
    ux.push(xVal);
    uy.push(sum / count);
    i += count;
  }

  return { x: Float64Array.from(ux), y: Float64Array.from(uy) };
}

export function transmittanceToAbsorbance(y, percent = false) {
  const div = percent ? 100.0 : 1.0;
  const out = new Float64Array(y.length);
  for (let i = 0; i < y.length; i++) {
    const t = Math.max(y[i] / div, 1e-8);
    out[i] = -Math.log10(t);
  }
  return out;
}

// Solve (W + lam * D D^T) z = W y using exact O(n) symmetric pentadiagonal LDL^T factorization.
// Matches scipy.sparse.diags([1,-2,1],[0,-1,-2], shape=(n, n-2)) + spsolve to ~1e-12.
export function alsBaseline(y, lam = 1e6, p = 0.01, niter = 10) {
  const n = y.length;
  if (n < 4) return new Float64Array(n);

  // Precompute D * D^T pentadiagonal bands h0, h1, h2
  const h0 = new Float64Array(n);
  const h1 = new Float64Array(n - 1);
  const h2 = new Float64Array(n - 2);

  for (let k = 0; k < n - 2; k++) {
    // Column k has [1, -2, 1] at rows [k, k+1, k+2]
    h0[k] += 1.0;
    h0[k + 1] += 4.0;
    h0[k + 2] += 1.0;
    h1[k] += -2.0;
    h1[k + 1] += -2.0;
    h2[k] += 1.0;
  }

  const w = new Float64Array(n);
  w.fill(1.0);

  const dChol = new Float64Array(n);
  const l1 = new Float64Array(n - 1);
  const l2 = new Float64Array(n - 2);
  const u = new Float64Array(n);
  const z = new Float64Array(n);

  const iters = Math.max(1, Math.floor(niter));
  for (let it = 0; it < iters; it++) {
    // LDL^T factorization of A = diag(w) + lam * H
    for (let i = 0; i < n; i++) {
      let di = w[i] + lam * h0[i];
      if (i >= 1) di -= l1[i - 1] * l1[i - 1] * dChol[i - 1];
      if (i >= 2) di -= l2[i - 2] * l2[i - 2] * dChol[i - 2];
      if (di <= 1e-18) di = 1e-18;
      dChol[i] = di;

      if (i + 1 < n) {
        let s1 = lam * h1[i];
        if (i >= 1) s1 -= l2[i - 1] * l1[i - 1] * dChol[i - 1];
        l1[i] = s1 / di;
      }
      if (i + 2 < n) {
        l2[i] = (lam * h2[i]) / di;
      }
    }

    // Forward substitution: L u = w * y
    for (let i = 0; i < n; i++) {
      let val = w[i] * y[i];
      if (i >= 1) val -= l1[i - 1] * u[i - 1];
      if (i >= 2) val -= l2[i - 2] * u[i - 2];
      u[i] = val;
    }

    // Backward substitution: L^T z = D^{-1} u
    for (let i = n - 1; i >= 0; i--) {
      let val = u[i] / dChol[i];
      if (i + 1 < n) val -= l1[i] * z[i + 1];
      if (i + 2 < n) val -= l2[i] * z[i + 2];
      z[i] = val;
    }

    // Check exact constant-signal convergence before updating weights
    let maxDiff = 0;
    for (let i = 0; i < n; i++) {
      const diff = Math.abs(y[i] - z[i]);
      if (diff > maxDiff) maxDiff = diff;
    }
    if (maxDiff < 1e-15) break;

    // Asymmetric weight update: p*(y > z) + (1-p)*(y < z)
    const q = 1.0 - p;
    for (let i = 0; i < n; i++) {
      if (y[i] > z[i]) w[i] = p;
      else if (y[i] < z[i]) w[i] = q;
      else w[i] = 1e-12;
    }
  }

  return z;
}

// Solve small dense linear system A * X = B via Gauss-Jordan with partial pivoting
function solveSmallMultiRhs(A, B) {
  const m = A.length;
  const k = B[0].length;
  const M = A.map((row) => row.slice());
  const R = B.map((row) => row.slice());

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
    if (pivot !== col) {
      [M[col], M[pivot]] = [M[pivot], M[col]];
      [R[col], R[pivot]] = [R[pivot], R[col]];
    }
    const diag = M[col][col] || 1e-18;
    for (let c = col; c < m; c++) M[col][c] /= diag;
    for (let j = 0; j < k; j++) R[col][j] /= diag;

    for (let r = 0; r < m; r++) {
      if (r === col) continue;
      const factor = M[r][col];
      if (factor === 0) continue;
      for (let c = col; c < m; c++) M[r][c] -= factor * M[col][c];
      for (let j = 0; j < k; j++) R[r][j] -= factor * R[col][j];
    }
  }
  return R;
}

// Exact Savitzky-Golay filter matching scipy.signal.savgol_filter(..., mode='interp')
export function smoothSavgol(y, window = 11, polyorder = 3) {
  const n = y.length;
  let win = Math.max(3, Math.floor(window) | 1);
  if (win > n) win = n % 2 ? n : n - 1;
  const order = Math.min(Math.floor(polyorder), win - 1);
  if (win <= order || win < 3) return Float64Array.from(y);

  const half = (win - 1) >> 1;
  const cols = order + 1;

  // Build Vandermonde V (win x cols) at t = -half .. +half
  const V = Array.from({ length: win }, (_, r) => {
    const t = r - half;
    const row = new Array(cols);
    let pow = 1.0;
    for (let c = 0; c < cols; c++) {
      row[c] = pow;
      pow *= t;
    }
    return row;
  });

  // Normal matrix G = V^T V (cols x cols) and RHS = V^T (cols x win)
  const G = Array.from({ length: cols }, () => new Array(cols).fill(0));
  const Vt = Array.from({ length: cols }, () => new Array(win).fill(0));
  for (let c = 0; c < cols; c++) {
    for (let r = 0; r < win; r++) {
      Vt[c][r] = V[r][c];
      for (let c2 = 0; c2 < cols; c2++) {
        G[c][c2] += V[r][c] * V[r][c2];
      }
    }
  }

  // C = (V^T V)^{-1} V^T  (cols x win)
  const C = solveSmallMultiRhs(G, Vt);
  const centralWeights = C[0];
  const out = new Float64Array(n);

  // Interior points
  for (let i = half; i < n - half; i++) {
    let acc = 0;
    const base = i - half;
    for (let r = 0; r < win; r++) {
      acc += centralWeights[r] * y[base + r];
    }
    out[i] = acc;
  }

  // Left boundary (mode='interp'): fit polynomial to first `win` points
  const leftPoly = new Float64Array(cols);
  for (let c = 0; c < cols; c++) {
    let acc = 0;
    for (let r = 0; r < win; r++) acc += C[c][r] * y[r];
    leftPoly[c] = acc;
  }
  for (let i = 0; i < half; i++) {
    const t = i - half;
    let acc = 0;
    let pow = 1.0;
    for (let c = 0; c < cols; c++) {
      acc += leftPoly[c] * pow;
      pow *= t;
    }
    out[i] = acc;
  }

  // Right boundary (mode='interp'): fit polynomial to last `win` points
  const rightPoly = new Float64Array(cols);
  const startRight = n - win;
  for (let c = 0; c < cols; c++) {
    let acc = 0;
    for (let r = 0; r < win; r++) acc += C[c][r] * y[startRight + r];
    rightPoly[c] = acc;
  }
  for (let i = n - half; i < n; i++) {
    const t = i - startRight - half;
    let acc = 0;
    let pow = 1.0;
    for (let c = 0; c < cols; c++) {
      acc += rightPoly[c] * pow;
      pow *= t;
    }
    out[i] = acc;
  }

  return out;
}

export function normalize(y, method = 'None') {
  const n = y.length;
  const out = new Float64Array(n);
  let scale = 1.0;
  if (method === 'Maximum') {
    let maxAbs = 0;
    for (let i = 0; i < n; i++) {
      const v = Math.abs(y[i]);
      if (Number.isFinite(v) && v > maxAbs) maxAbs = v;
    }
    scale = maxAbs;
  } else if (method === 'Vector') {
    let sumSq = 0;
    for (let i = 0; i < n; i++) {
      if (Number.isFinite(y[i])) sumSq += y[i] * y[i];
    }
    scale = Math.sqrt(sumSq);
  } else {
    out.set(y);
    return out;
  }

  if (Number.isFinite(scale) && scale > 0) {
    for (let i = 0; i < n; i++) out[i] = y[i] / scale;
  } else {
    out.set(y);
  }
  return out;
}

export function simpleAtrCorrection(x, y, refractiveIndex = 1.5) {
  const ref = median(x);
  const ri = Math.max(refractiveIndex, 1e-6);
  const out = new Float64Array(y.length);
  for (let i = 0; i < y.length; i++) {
    const factor = x[i] !== 0 ? ref / x[i] : 1.0;
    out[i] = (y[i] * factor) / ri;
  }
  return out;
}

export function processSpectrum(
  xIn,
  yIn,
  {
    dataMode = 'Absorbance',
    als = false,
    lam = 1e6,
    p = 0.01,
    smoothing = false,
    window = 11,
    polyorder = 3,
    atr = false,
    normalization = 'None',
  } = {}
) {
  const { x, y: raw } = sortSpectrum(xIn, yIn);
  const mode = String(dataMode || 'Absorbance').toLowerCase();
  let work;
  let label;

  if (mode.includes('transmittance')) {
    const percent = String(dataMode).includes('%') || median(raw) > 2;
    work = transmittanceToAbsorbance(raw, percent);
    label = 'Absorbance (converted from transmittance)';
  } else {
    work = Float64Array.from(raw);
    label = 'Absorbance';
  }

  if (smoothing) {
    work = smoothSavgol(work, window, polyorder);
  }

  const baseline = als ? alsBaseline(work, lam, p, 10) : new Float64Array(work.length);
  let corrected = new Float64Array(work.length);
  for (let i = 0; i < work.length; i++) {
    corrected[i] = work[i] - baseline[i];
  }

  if (atr) {
    corrected = simpleAtrCorrection(x, corrected, 1.5);
  }

  const processed = normalize(corrected, normalization);
  return {
    x,
    raw,
    analysis_input: work,
    baseline,
    corrected,
    processed,
    label,
  };
}
