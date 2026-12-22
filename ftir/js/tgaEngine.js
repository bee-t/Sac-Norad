// 1-to-1 JavaScript port of my-app/new/tga_tool.py (v1.0)
// TGA / DTG / d²TG analysis engine for cementitious materials
// Stepwise & Tangential mass-loss methods (Lothenbach, Durdziński & De Weerdt, §5.4).

import { smoothSavgol } from './preprocessing.js';
import { findPeaks } from './peakAnalysis.js';
import { ensureSheetJs } from './tableParser.js';
import { ensureJsZip } from '../../js/utils.js';

export const TGA_VERSION = '1.0';

export function defaultTgaParams(overrides = {}) {
  return {
    bin_width: 0.5,        // °C, raw points averaged in bins of this width
    grid_start: 40.0,      // °C, first analysis temperature
    sg_window_c: 40.0,     // °C, Savitzky-Golay window
    sg_order: 3,
    diff_half_c: 15.0,     // °C, half-width of central differences for DTG / d²TG
    prominence: 0.0008,    // %/°C, minimum DTG peak prominence for an event
    min_region_loss: 0.15, // %, gaps/tails with less loss than this are not reported
    tangent_hw: 10.0,      // °C, half-width of tangent windows about each boundary
    flat_window: 20.0,     // °C, flat "before" window at start of curve
    anhydrous_T: 550.0,    // °C, basis for "per 100 g anhydrous"
    loi: [105.0, 550.0, 950.0],
    custom_loi: [],
    thr_abs: 0.30,         // % flag threshold, absolute method difference
    thr_rel: 0.25,         // fraction flag threshold, relative method difference
    ...overrides,
  };
}

export function sgPointsFor(P) {
  const n = Math.round(P.sg_window_c / P.bin_width) + 1;
  return n % 2 === 1 ? n : n + 1;
}

export function nHalfFor(P) {
  return Math.max(1, Math.round(P.diff_half_c / P.bin_width));
}

function toNum(v) {
  if (typeof v === 'number') return Number.isFinite(v) ? v : NaN;
  if (v === null || v === undefined) return NaN;
  const s = String(v).trim().replace(/\u00a0/g, '').replace(',', '.');
  if (!s) return NaN;
  const n = Number(s);
  return Number.isFinite(n) ? n : NaN;
}

function splitDelimitedLine(line, sep) {
  if (sep === ',') {
    const out = [];
    let cur = '';
    let inQ = false;
    for (let i = 0; i < line.length; i++) {
      const ch = line[i];
      if (ch === '"') {
        if (inQ && line[i + 1] === '"') {
          cur += '"';
          i++;
        } else {
          inQ = !inQ;
        }
      } else if (ch === ',' && !inQ) {
        out.push(cur.trim());
        cur = '';
      } else {
        cur += ch;
      }
    }
    out.push(cur.trim());
    return out;
  }
  return line.split(sep).map((c) => c.trim().replace(/^"|"$/g, ''));
}

function parseCsvToSheet(text) {
  const lines = text.replace(/^\uFEFF/, '').split(/\r?\n/).filter((l) => l.trim().length > 0);
  if (!lines.length) return [];
  const sample = lines.slice(0, 10).join('\n');
  const counts = [
    ['\t', (sample.match(/\t/g) || []).length],
    [';', (sample.match(/;/g) || []).length],
    [',', (sample.match(/,/g) || []).length],
  ].sort((a, b) => b[1] - a[1]);
  const sep = counts[0][1] > 0 ? counts[0][0] : ',';
  return lines.map((l) => splitDelimitedLine(l, sep));
}

// Offline multi-sheet .xlsx reader fallback via JSZip + DOMParser
async function readAllXlsxSheetsOffline(arrayBuffer) {
  const JSZip = await ensureJsZip();
  const zip = await JSZip.loadAsync(arrayBuffer);
  const parser = new DOMParser();

  const sharedStrings = [];
  const ssFile = zip.file('xl/sharedStrings.xml');
  if (ssFile) {
    const ssXml = parser.parseFromString(await ssFile.async('string'), 'application/xml');
    const sis = ssXml.getElementsByTagName('si');
    for (let i = 0; i < sis.length; i++) {
      const ts = sis[i].getElementsByTagName('t');
      let txt = '';
      for (let j = 0; j < ts.length; j++) txt += ts[j].textContent || '';
      sharedStrings.push(txt);
    }
  }

  // Read workbook sheet names & rels
  const wbFile = zip.file('xl/workbook.xml');
  const relFile = zip.file('xl/_rels/workbook.xml.rels');
  const sheetEntries = [];
  if (wbFile && relFile) {
    const wbXml = parser.parseFromString(await wbFile.async('string'), 'application/xml');
    const relXml = parser.parseFromString(await relFile.async('string'), 'application/xml');
    const relMap = new Map();
    const rels = relXml.getElementsByTagName('Relationship');
    for (let i = 0; i < rels.length; i++) {
      relMap.set(rels[i].getAttribute('Id'), rels[i].getAttribute('Target'));
    }
    const sheets = wbXml.getElementsByTagName('sheet');
    for (let i = 0; i < sheets.length; i++) {
      const name = sheets[i].getAttribute('name') || `Sheet${i + 1}`;
      const rId = sheets[i].getAttribute('r:id') || sheets[i].getAttributeNS('http://schemas.openxmlformats.org/officeDocument/2006/relationships', 'id');
      let target = (relMap.get(rId) || `worksheets/sheet${i + 1}.xml`).replace(/^\/+/, '');
      if (!target.startsWith('xl/')) target = 'xl/' + target;
      sheetEntries.push({ name, target });
    }
  } else {
    const names = Object.keys(zip.files).filter((k) => /^xl\/worksheets\/sheet\d+\.xml$/i.test(k)).sort();
    names.forEach((target, i) => sheetEntries.push({ name: `Sheet${i + 1}`, target }));
  }

  function colLettersToIdx(ref) {
    const m = /^([A-Z]+)/i.exec(ref || '');
    if (!m) return -1;
    let idx = 0;
    const letters = m[1].toUpperCase();
    for (let i = 0; i < letters.length; i++) idx = idx * 26 + (letters.charCodeAt(i) - 64);
    return idx - 1;
  }

  const out = {};
  for (const { name, target } of sheetEntries) {
    const sf = zip.file(target);
    if (!sf) continue;
    const xml = parser.parseFromString(await sf.async('string'), 'application/xml');
    const rowEls = xml.getElementsByTagName('row');
    const rows = [];
    for (let r = 0; r < rowEls.length; r++) {
      const cells = rowEls[r].getElementsByTagName('c');
      const arr = [];
      for (let c = 0; c < cells.length; c++) {
        const cell = cells[c];
        const colIdx = colLettersToIdx(cell.getAttribute('r'));
        const type = cell.getAttribute('t');
        let val = '';
        if (type === 's') {
          const vEl = cell.getElementsByTagName('v')[0];
          val = vEl ? (sharedStrings[Number(vEl.textContent)] ?? '') : '';
        } else if (type === 'inlineStr') {
          val = cell.textContent || '';
        } else {
          const vEl = cell.getElementsByTagName('v')[0];
          val = vEl ? vEl.textContent : '';
        }
        if (colIdx >= 0) arr[colIdx] = val;
        else arr.push(val);
      }
      rows.push(arr);
    }
    out[name] = rows;
  }
  return out;
}

async function readAllSheets(buffer, filename) {
  const lower = String(filename || '').toLowerCase();
  if (lower.endsWith('.csv') || lower.endsWith('.txt') || lower.endsWith('.tsv')) {
    const text = new TextDecoder('utf-8').decode(buffer);
    return { csv: parseCsvToSheet(text) };
  }

  const u8 = new Uint8Array(buffer);
  if (!u8.length) {
    throw new Error('File is empty (0 bytes). If stored in OneDrive/SharePoint, download a local copy first.');
  }
  const isZip = u8.length >= 4 && u8[0] === 0x50 && u8[1] === 0x4b;
  const isOle2 = u8.length >= 4 && u8[0] === 0xd0 && u8[1] === 0xcf && u8[2] === 0x11 && u8[3] === 0xe0;

  let sheetJsErr = null;
  try {
    const XLSX = await ensureSheetJs();
    const wb = XLSX.read(u8, {
      type: 'array',
      dense: true,
      cellStyles: false,
      cellFormula: false,
      cellHTML: false,
      cellText: false,
    });
    const sheets = {};
    for (const sName of wb.SheetNames) {
      sheets[sName] = XLSX.utils.sheet_to_json(wb.Sheets[sName], { header: 1, raw: true, defval: '' });
    }
    return sheets;
  } catch (err) {
    sheetJsErr = err;
  }

  const msg = String(sheetJsErr?.message || sheetJsErr || '');
  if (isOle2 && (/password|encrypt|protect/i.test(msg) || lower.endsWith('.xlsx'))) {
    throw new Error(
      'File appears encrypted or sensitivity-protected (e.g., Excel password or Microsoft 365 Confidential/Internal label). ' +
        'In Excel, set Sensitivity to Public/Unrestricted (or remove password) and Save As a local .xlsx or .csv copy.'
    );
  }

  if (lower.endsWith('.xlsx') && isZip) {
    try {
      return await readAllXlsxSheetsOffline(buffer);
    } catch (zipErr) {
      const zMsg = String(zipErr?.message || zipErr || '');
      if (/end of central directory|corrupt/i.test(zMsg)) {
        throw new Error(
          'Incomplete or corrupted .xlsx archive (could not find ZIP end of central directory). ' +
            'Re-download the file or open it in Excel and Save As a fresh local .xlsx copy.'
        );
      }
      throw new Error(`Could not read ${filename}: ${zMsg}`);
    }
  }

  if (lower.endsWith('.xlsx') && !isZip) {
    throw new Error(
      'Not a valid .xlsx file (missing ZIP header — file may be encrypted, cloud-only OneDrive placeholder, or corrupted). ' +
        'Open it in Excel and Save As an unrestricted local .xlsx or .csv copy.'
    );
  }

  throw new Error(`Could not read ${filename}: ${msg}`);
}

// Parse all TGA data sheets inside a single file (supports multi-sheet .xlsx/.xls workbooks as well as single-sheet TRIOS exports and CSVs)
export async function readTgaFileAll(buffer, filename) {
  const sheets = await readAllSheets(buffer, filename);

  // Parse TRIOS 'Details' sheet (key / value pairs) if present
  const detailsMeta = { sample: null, mass_mg: null, gas: null, rate: null };
  for (const [sName, rows] of Object.entries(sheets)) {
    if (!String(sName).toLowerCase().startsWith('detail')) continue;
    for (const row of rows || []) {
      if (!row || row.length < 2) continue;
      const k = String(row[0] ?? '').trim().toLowerCase();
      const v = row[1];
      const vStr = typeof v === 'string' ? v.trim() : String(v ?? '').trim();
      if (k === 'sample name' && detailsMeta.sample === null && vStr) detailsMeta.sample = vStr;
      if (k === 'sample mass' && vStr && detailsMeta.mass_mg === null) {
        const m = vStr.match(/([\d.,]+)\s*mg/i);
        if (m) detailsMeta.mass_mg = toNum(m[1]);
      }
      if (k === 'gas 1' && detailsMeta.gas === null && vStr) detailsMeta.gas = vStr;
      if (k === 'proceduresegments' && vStr && detailsMeta.rate === null) {
        const m = vStr.match(/Ramp\s+([\d.,]+)\s*°?C\/min/i);
        if (m) detailsMeta.rate = toNum(m[1]);
      }
    }
  }

  const found = [];
  for (const [sName, rows] of Object.entries(sheets)) {
    if (!rows || !rows.length) continue;
    if (String(sName).toLowerCase().startsWith('detail')) continue;
    const headLen = Math.min(40, rows.length);
    for (let hi = 0; hi < headLen; hi++) {
      const row = (rows[hi] || []).map((v) => String(v ?? '').trim().toLowerCase());
      const ti = row.findIndex(
        (v) =>
          v.startsWith('temperature') ||
          v === 'temp' ||
          v.startsWith('temp.') ||
          v.startsWith('temp ') ||
          v.startsWith('temp(')
      );
      const wi = row.findIndex(
        (v) =>
          !v.includes('deriv') &&
          !v.includes('dtg') &&
          (v === 'weight' ||
            v.startsWith('weight') ||
            v === 'mass' ||
            v.startsWith('mass (') ||
            v.startsWith('mass ') ||
            v === 'tg' ||
            v.startsWith('tg ') ||
            v.startsWith('tg('))
      );
      if (ti >= 0 && wi >= 0) {
        const hi_ = row.findIndex((v) => v.includes('heat flow'));
        const ti_ = row.findIndex((v) => v.startsWith('time'));
        const tArr = [];
        const TArr = [];
        const HFArr = [];
        const WArr = [];
        let finiteTCount = 0;
        for (let r = hi + 1; r < rows.length; r++) {
          const cur = rows[r] || [];
          const Tv = toNum(cur[ti]);
          const Wv = toNum(cur[wi]);
          if (!Number.isFinite(Wv)) continue;
          if (Number.isFinite(Tv)) finiteTCount++;
          tArr.push(ti_ >= 0 ? toNum(cur[ti_]) : NaN);
          TArr.push(Tv);
          HFArr.push(hi_ >= 0 ? toNum(cur[hi_]) : NaN);
          WArr.push(Wv);
        }
        if (WArr.length >= 20 && finiteTCount >= 10) {
          const title = String(rows[0]?.[0] ?? '');
          const m = title.match(/Ramp\s+([\d.,]+)\s*°?C\/min/i);
          found.push({
            sheetName: sName,
            rate: m ? toNum(m[1]) : null,
            raw: {
              t: Float64Array.from(tArr),
              T: Float64Array.from(TArr),
              HF: Float64Array.from(HFArr),
              W: Float64Array.from(WArr),
              length: WArr.length,
            },
          });
        }
        break;
      }
    }
  }

  if (!found.length) {
    throw new Error("Could not find a sheet with 'Temperature' and 'Weight' columns.");
  }

  const isMultiSheet = found.length > 1;
  return found.map((entry) => ({
    raw: entry.raw,
    meta: {
      file: filename,
      sheet: isMultiSheet ? entry.sheetName : null,
      sample: isMultiSheet ? entry.sheetName : detailsMeta.sample,
      mass_mg: isMultiSheet ? null : detailsMeta.mass_mg,
      gas: detailsMeta.gas,
      rate: entry.rate ?? detailsMeta.rate,
    },
  }));
}

// Backwards-compatible single-sample reader (1-to-1 port of load_data(path))
export async function readTgaFile(buffer, filename) {
  const all = await readTgaFileAll(buffer, filename);
  return all[0];
}

// Realistic synthetic hydrated cement paste TGA curve (40-1000 °C) for instant demonstration
export function generateDemoTgaData() {
  const N = 1921; // 40.0 to 1000.0 °C at 0.5 °C steps
  const t = new Float64Array(N);
  const T = new Float64Array(N);
  const HF = new Float64Array(N);
  const W = new Float64Array(N);

  const m0 = 52.4; // mg (>= 50 mg recommended)
  // Smooth sigmoid helper: 0 -> 1 across (center, width)
  const sig = (x, c, w) => 1 / (1 + Math.exp(-(x - c) / w));

  // Deterministic tiny PRNG for realistic instrument micro-noise
  let seed = 42197;
  const randn = () => {
    seed = (seed * 1664525 + 1013904223) >>> 0;
    const u1 = Math.max(1e-7, seed / 4294967296);
    seed = (seed * 1664525 + 1013904223) >>> 0;
    const u2 = seed / 4294967296;
    return Math.sqrt(-2 * Math.log(u1)) * Math.cos(2 * Math.PI * u2);
  };

  for (let i = 0; i < N; i++) {
    const temp = 40.0 + i * 0.5;
    T[i] = temp;
    t[i] = (temp - 40.0) / 10.0; // 10 °C/min ramp

    // Realistic cement paste mass-loss profile (%):
    // R1 (~40-195 °C): C-S-H / ettringite / free water ~6.8%
    const l1 = 6.8 * sig(temp, 112, 22);
    // R2 (~195-310 °C): AFm / monosulfate / late gel water ~2.1%
    const l2 = 2.1 * sig(temp, 240, 16);
    // Broad C-S-H continuous dehydration across 40-700 °C ~2.4%
    const lb = 2.4 * ((temp - 40) / 960);
    // R3 (~410-510 °C): Portlandite Ca(OH)2 dehydroxylation ~3.9%
    const l3 = 3.9 * sig(temp, 458, 12);
    // R4 (~660-850 °C): Calcite CaCO3 decarbonation ~7.2%
    const l4 = 7.2 * sig(temp, 758, 20);

    const pct = 100.0 - (l1 + l2 + lb + l3 + l4) + randn() * 0.008;
    W[i] = (pct / 100.0) * m0;
    // Approximate endothermic heat flow (W/g)
    const d1 = -0.35 * Math.exp(-0.5 * ((temp - 112) / 24) ** 2);
    const d3 = -0.55 * Math.exp(-0.5 * ((temp - 458) / 14) ** 2);
    const d4 = -0.78 * Math.exp(-0.5 * ((temp - 758) / 22) ** 2);
    HF[i] = -0.05 + d1 + d3 + d4;
  }

  return {
    raw: { t, T, HF, W, length: N },
    meta: {
      file: 'demo_cement_paste_tga.csv',
      sample: 'Demo Hydrated Cement Paste (OPC + Calcite)',
      mass_mg: m0,
      gas: 'Nitrogen',
      rate: 10,
    },
  };
}

// Binary search helpers matching numpy.searchsorted
function searchSortedLeft(arr, val) {
  let lo = 0;
  let hi = arr.length;
  while (lo < hi) {
    const mid = (lo + hi) >>> 1;
    if (arr[mid] < val) lo = mid + 1;
    else hi = mid;
  }
  return lo;
}

function searchSortedRight(arr, val) {
  let lo = 0;
  let hi = arr.length;
  while (lo < hi) {
    const mid = (lo + hi) >>> 1;
    if (arr[mid] <= val) lo = mid + 1;
    else hi = mid;
  }
  return lo;
}

export function gridIndex(pr, T) {
  const i = searchSortedRight(pr.grid, T) - 1;
  return Math.min(Math.max(i, 0), pr.grid.length - 1);
}

export function massAt(pr, T) {
  return pr.Ws[gridIndex(pr, T)];
}

export function dtgMinT(pr, a, b) {
  const i = gridIndex(pr, a);
  const j = gridIndex(pr, b);
  let bestVal = Infinity;
  let bestIdx = -1;
  for (let k = i; k <= j; k++) {
    const v = pr.dtg[k];
    if (Number.isFinite(v) && v < bestVal) {
      bestVal = v;
      bestIdx = k;
    }
  }
  return bestIdx >= 0 ? pr.grid[bestIdx] : (a + b) / 2;
}

// Linear interpolation matching np.interp(x, xp, fp)
function interpLinear(x, xp, fp) {
  const out = new Float64Array(x.length);
  const m = xp.length;
  if (!m) return out;
  let j = 0;
  for (let i = 0; i < x.length; i++) {
    const xi = x[i];
    if (xi <= xp[0]) {
      out[i] = fp[0];
    } else if (xi >= xp[m - 1]) {
      out[i] = fp[m - 1];
    } else {
      while (j + 1 < m && xp[j + 1] < xi) j++;
      const t = (xi - xp[j]) / (xp[j + 1] - xp[j]);
      out[i] = fp[j] + t * (fp[j + 1] - fp[j]);
    }
  }
  return out;
}

// Ordinary least-squares line fit matching np.polyfit(x, y, 1) -> [slope, intercept]
export function polyfit1(xs, ys, i0, i1) {
  const n = i1 - i0 + 1;
  if (n < 2) return [0, ys[i0] || 0];
  let sx = 0;
  let sy = 0;
  for (let k = i0; k <= i1; k++) {
    sx += xs[k];
    sy += ys[k];
  }
  const mx = sx / n;
  const my = sy / n;
  let num = 0;
  let den = 0;
  for (let k = i0; k <= i1; k++) {
    const dx = xs[k] - mx;
    num += dx * (ys[k] - my);
    den += dx * dx;
  }
  const slope = den > 1e-18 ? num / den : 0;
  const intercept = my - slope * mx;
  return [slope, intercept];
}

// 1-to-1 port of process(raw, P)
export function processTga(raw, P) {
  const len = raw.length;
  const w0 = raw.W[0];
  const Wn = new Float64Array(len);
  for (let i = 0; i < len; i++) Wn[i] = (raw.W[i] / w0) * 100.0;

  // Monotonic increasing-temperature ramp rows before argmax(T)
  let imax = 0;
  let tMax = -Infinity;
  for (let i = 0; i < len; i++) {
    const tv = raw.T[i];
    if (Number.isFinite(tv) && tv > tMax) {
      tMax = tv;
      imax = i;
    }
  }

  const used = new Uint8Array(len);
  let runMax = -Infinity;
  const TuList = [];
  const WuList = [];
  const HuList = [];
  for (let i = 0; i < len; i++) {
    const tv = raw.T[i];
    if (Number.isFinite(tv)) {
      if (tv > runMax) runMax = tv;
      if (tv >= runMax - 1e-9 && i <= imax) {
        used[i] = 1;
        TuList.push(tv);
        WuList.push(Wn[i]);
        HuList.push(raw.HF[i]);
      }
    }
  }

  const Tu = Float64Array.from(TuList);
  const Wu = Float64Array.from(WuList);
  const Hu = Float64Array.from(HuList);
  if (Tu.length < 10) {
    throw new Error('Too few valid increasing-temperature ramp rows in dataset.');
  }

  let tuMin = Tu[0];
  let tuMax = Tu[Tu.length - 1];
  for (let i = 0; i < Tu.length; i++) {
    if (Tu[i] < tuMin) tuMin = Tu[i];
    if (Tu[i] > tuMax) tuMax = Tu[i];
  }

  const bw = P.bin_width;
  const start = Math.max(P.grid_start, Math.ceil((tuMin + bw / 2) / bw) * bw);
  const end = Math.floor((tuMax - bw / 2) / bw) * bw;
  if (end <= start + bw * 4) {
    throw new Error(`Temperature range (${tuMin.toFixed(1)}–${tuMax.toFixed(1)} °C) is too narrow for grid start ${P.grid_start} °C.`);
  }

  const gridArr = [];
  for (let v = start; v <= end + bw / 2 + 1e-9; v += bw) {
    if (v > end + 1e-6) break;
    gridArr.push(Math.round(v * 1e6) / 1e6);
  }
  const grid = Float64Array.from(gridArr);
  const N = grid.length;

  // Prefix sums for O(N) bin averaging
  const cs = new Float64Array(Tu.length + 1);
  const ch = new Float64Array(Tu.length + 1);
  const chCnt = new Int32Array(Tu.length + 1);
  for (let i = 0; i < Tu.length; i++) {
    cs[i + 1] = cs[i] + Wu[i];
    if (Number.isFinite(Hu[i])) {
      ch[i + 1] = ch[i] + Hu[i];
      chCnt[i + 1] = chCnt[i] + 1;
    } else {
      ch[i + 1] = ch[i];
      chCnt[i + 1] = chCnt[i];
    }
  }

  let Wb = new Float64Array(N);
  let Hb = new Float64Array(N);
  const empty_bins = new Uint8Array(N);
  let emptyCount = 0;

  for (let k = 0; k < N; k++) {
    const lo = searchSortedLeft(Tu, grid[k] - bw / 2);
    const hi = searchSortedLeft(Tu, grid[k] + bw / 2);
    const cnt = hi - lo;
    if (cnt > 0) {
      Wb[k] = (cs[hi] - cs[lo]) / cnt;
      const hc = chCnt[hi] - chCnt[lo];
      Hb[k] = hc > 0 ? (ch[hi] - ch[lo]) / hc : NaN;
    } else {
      empty_bins[k] = 1;
      emptyCount++;
      Wb[k] = NaN;
      Hb[k] = NaN;
    }
  }

  if (emptyCount > 0) {
    const goodX = [];
    const goodW = [];
    const goodHx = [];
    const goodH = [];
    for (let k = 0; k < N; k++) {
      if (!empty_bins[k]) {
        goodX.push(grid[k]);
        goodW.push(Wb[k]);
        if (Number.isFinite(Hb[k])) {
          goodHx.push(grid[k]);
          goodH.push(Hb[k]);
        }
      }
    }
    Wb = interpLinear(grid, goodX, goodW);
    if (goodHx.length) Hb = interpLinear(grid, goodHx, goodH);
  }

  const sgPts = sgPointsFor(P);
  const Ws = smoothSavgol(Wb, sgPts, P.sg_order);

  const n = nHalfFor(P);
  const dtg = new Float64Array(N);
  const d2 = new Float64Array(N);
  dtg.fill(NaN);
  d2.fill(NaN);

  const denom1 = 2 * n * bw;
  const denom2 = (n * bw) * (n * bw);
  for (let i = n; i < N - n; i++) {
    dtg[i] = (Ws[i + n] - Ws[i - n]) / denom1;
    d2[i] = (Ws[i + n] - 2 * Ws[i] + Ws[i - n]) / denom2;
  }

  const cross_pm = [];
  const cross_mp = [];
  for (let i = 0; i < N - 1; i++) {
    if (Number.isFinite(d2[i]) && Number.isFinite(d2[i + 1])) {
      if (d2[i] > 0 && d2[i + 1] <= 0) {
        cross_pm.push(grid[i] + (bw * d2[i]) / (d2[i] - d2[i + 1]));
      }
      if (d2[i] < 0 && d2[i + 1] >= 0) {
        cross_mp.push(grid[i] + (bw * (-d2[i])) / (d2[i + 1] - d2[i]));
      }
    }
  }

  // Diagnostic d²TG noise estimate (260–360 °C above grid[0])
  const nsX = [];
  const nsY = [];
  let maxAbsD2 = 0;
  for (let i = 0; i < N; i++) {
    if (Number.isFinite(d2[i])) {
      const a = Math.abs(d2[i]);
      if (a > maxAbsD2) maxAbsD2 = a;
      if (grid[i] > grid[0] + 260 && grid[i] < grid[0] + 360) {
        nsX.push(grid[i]);
        nsY.push(d2[i]);
      }
    }
  }
  let d2Noise = NaN;
  if (nsX.length > 10) {
    const [sl, ic] = polyfit1(nsX, nsY, 0, nsX.length - 1);
    let mean = 0;
    const res = nsX.map((x, i) => nsY[i] - (sl * x + ic));
    for (const v of res) mean += v;
    mean /= res.length;
    let sq = 0;
    for (const v of res) sq += (v - mean) * (v - mean);
    d2Noise = Math.sqrt(sq / res.length);
  }

  return {
    raw: { ...raw, Wn },
    used,
    grid,
    Wbin: Wb,
    empty_bins,
    emptyCount,
    Ws,
    HF: Hb,
    dtg,
    d2,
    cross_pm,
    cross_mp,
    n,
    sgPts,
    d2Noise,
    maxAbsD2,
  };
}

// 1-to-1 port of detect_regions(pr, P)
export function detectTgaRegions(pr, P) {
  const g = pr.grid;
  const N = g.length;
  const firstT = g[0];
  const lastT = g[Math.max(0, N - 1 - pr.n)];

  const negDtg = new Float64Array(N);
  for (let i = 0; i < N; i++) {
    negDtg[i] = Number.isFinite(pr.dtg[i]) ? -pr.dtg[i] : 0;
  }

  const { peaks } = findPeaks(negDtg, P.prominence);
  const events = [];
  for (const i of peaks) {
    const p = g[i];
    let L = firstT;
    for (let c = pr.cross_pm.length - 1; c >= 0; c--) {
      if (pr.cross_pm[c] < p) {
        L = pr.cross_pm[c];
        break;
      }
    }
    let R = lastT;
    for (let c = 0; c < pr.cross_pm.length; c++) {
      if (pr.cross_pm[c] > p) {
        R = pr.cross_pm[c];
        break;
      }
    }
    L = Math.max(L, firstT);
    if (events.length && L < events[events.length - 1][1]) {
      L = events[events.length - 1][1];
    }
    if (R > L + 1e-6) events.push([L, R, p]);
  }

  const regs = [];
  let cursor = firstT;
  const addGap = (a, b) => {
    if (b - a > 5 && massAt(pr, a) - massAt(pr, b) >= P.min_region_loss) {
      regs.push({ label: '', start: a, end: b, kind: 'broad', peak: dtgMinT(pr, a, b) });
    }
  };

  for (const [L, R, p] of events) {
    addGap(cursor, L);
    regs.push({ label: '', start: L, end: R, kind: 'event', peak: p });
    cursor = R;
  }
  addGap(cursor, lastT);

  regs.forEach((r, k) => {
    r.label = `R${k + 1}`;
  });
  return regs;
}

// 1-to-1 port of regions_from_boundaries(pr, P, bounds)
export function regionsFromBoundaries(pr, P, rawBounds) {
  const g0 = pr.grid[0];
  const g1 = pr.grid[pr.grid.length - 1];
  const bounds = Array.from(
    new Set(
      rawBounds
        .filter((v) => Number.isFinite(v))
        .map((v) => Math.min(g1, Math.max(g0, v)))
    )
  ).sort((a, b) => a - b);

  if (bounds.length < 2) return [];

  const negDtg = new Float64Array(pr.grid.length);
  for (let i = 0; i < pr.grid.length; i++) {
    negDtg[i] = Number.isFinite(pr.dtg[i]) ? -pr.dtg[i] : 0;
  }
  const { peaks } = findPeaks(negDtg, P.prominence);
  const pkT = peaks.map((i) => pr.grid[i]);

  const regs = [];
  for (let k = 0; k < bounds.length - 1; k++) {
    const a = bounds[k];
    const b = bounds[k + 1];
    const inside = pkT.filter((p) => p > a && p < b);
    let peak = dtgMinT(pr, a, b);
    if (inside.length) {
      let bestP = inside[0];
      let bestDtg = pr.dtg[gridIndex(pr, bestP)];
      for (const p of inside) {
        const d = pr.dtg[gridIndex(pr, p)];
        if (d < bestDtg) {
          bestDtg = d;
          bestP = p;
        }
      }
      peak = bestP;
    }
    regs.push({
      label: `R${k + 1}`,
      start: a,
      end: b,
      kind: inside.length ? 'event' : 'broad',
      peak,
    });
  }
  return regs;
}

// 1-to-1 port of assignment(r)
export function tgaAssignment(r) {
  const p = r.kind === 'event' ? r.peak : (r.start + r.end) / 2;
  if (r.kind === 'broad') {
    return (
      `Broad overlapping loss (${r.start.toFixed(0)}–${r.end.toFixed(0)} °C): ` +
      `C-S-H / gel dehydroxylation and possibly amorphous CaCO₃ (reference: 400–600 °C); not a single phase (estimated)`
    );
  }
  let t;
  if (p < 130) t = 'Evaporable / physically bound water; early water loss of C-S-H, ettringite, monosulfate';
  else if (p < 300) t = 'Dehydration of C-S-H / gel water, AFt/AFm-type phases, gypsum (overlapping)';
  else if (p < 400) t = 'Dehydration of C-S-H and other hydrates; hydrotalcite-type phases possible';
  else if (p < 520) t = 'Dehydroxylation of portlandite Ca(OH)₂ (brucite Mg(OH)₂ possible), overlapping C-S-H';
  else if (p < 650) t = 'Amorphous / poorly crystalline CaCO₃ (400–600 °C per reference) and late C-S-H water';
  else if (p < 900) t = 'Decarbonation of CaCO₃ (calcite; other polymorphs possible)';
  else t = 'High-temperature decomposition (phase not assignable from temperature alone)';
  return `${t} (estimated)`;
}

export function tgaEquivalentKind(r) {
  if (r.kind === 'event' && r.peak >= 400 && r.peak < 520) {
    return { label: 'Ca(OH)₂ equivalent (loss × 74/18)', ratioStr: '74/18', factor: 74 / 18 };
  }
  if (r.kind === 'event' && r.peak >= 650 && r.peak < 900) {
    return { label: 'CaCO₃ equivalent (loss × 100/44, assumes all loss is CO₂)', ratioStr: '100/44', factor: 100 / 44 };
  }
  return null;
}

// 1-to-1 port of quantify(pr, P, regs)
export function quantifyTga(pr, P, regs) {
  const firstT = pr.grid[0];
  return regs.map((r) => {
    const Mi = massAt(pr, r.start);
    const Mf = massAt(pr, r.end);
    const step = Mi - Mf;

    const bw =
      r.start <= firstT + 1e-9
        ? [firstT, firstT + P.flat_window]
        : [r.start - P.tangent_hw, r.start + P.tangent_hw];
    const aw = [r.end - P.tangent_hw, r.end + P.tangent_hw];

    const fit = (w) => {
      const i = gridIndex(pr, w[0]);
      const j = gridIndex(pr, w[1]);
      return polyfit1(pr.grid, pr.Ws, Math.min(i, j), Math.max(i, j));
    };

    const p1 = fit(bw);
    const p2 = fit(aw);
    const median = (r.start + r.end) / 2;
    const tb = p1[0] * median + p1[1];
    const ta = p2[0] * median + p2[1];
    const tan = tb - ta;
    const diff = tan - step;
    const rel = step !== 0 ? diff / step : NaN;
    const significant = Math.abs(diff) >= P.thr_abs || (Number.isFinite(rel) && Math.abs(rel) >= P.thr_rel);

    return {
      region: r,
      Mi,
      Mf,
      step,
      tan,
      tb,
      ta,
      p1,
      p2,
      bw,
      aw,
      median,
      diff,
      rel,
      significant,
      assignment: tgaAssignment(r),
      equivalent: tgaEquivalentKind(r),
    };
  });
}

export function computeAnhydrousRescale(pr, P) {
  const mAnhyd = massAt(pr, P.anhydrous_T);
  const factor = mAnhyd > 0 ? 100.0 / mAnhyd : NaN;
  return { massAtBasis: mAnhyd, factor };
}

export function computeLoiRows(pr, P, manualOverrides = {}) {
  const maxT = pr.grid[pr.grid.length - 1];
  const entries = [
    ...P.loi.map((T, i) => ({ key: `std_${i}`, label: `LOI ${T} °C`, T })),
    ...[0, 1, 2].map((i) => ({
      key: `cust_${i}`,
      label: `Custom ${i + 1}`,
      T: Number.isFinite(P.custom_loi[i]) ? P.custom_loi[i] : null,
    })),
  ];

  const rows = entries.map((e) => {
    const outOfRange = e.T !== null && e.T > maxT;
    const massTg = e.T !== null && !outOfRange ? massAt(pr, e.T) : null;
    const overrideRaw = manualOverrides[e.key];
    const override = Number.isFinite(overrideRaw) ? overrideRaw : null;
    const massUsed = override !== null ? override : massTg;
    const loiPct = massUsed !== null ? 100.0 - massUsed : null;
    return { ...e, outOfRange, massTg, override, massUsed, loiPct, lossFromFirst: null };
  });

  const firstMass = rows[0]?.massUsed ?? null;
  for (const r of rows) {
    if (r.massUsed !== null && firstMass !== null) {
      r.lossFromFirst = firstMass - r.massUsed;
    }
  }
  return rows;
}
