// 1-to-1 Browser OpenXML .xlsx Generator for my-app/new/tga_tool.py
// Generates the exact 6-sheet live-formula workbook:
//   1. Experimental Data   2. Derivatives   3. Stepwise Analysis
//   4. Tangential Analysis 5. Method Comparison 6. Final Results
// Includes styled navy headers, blue-on-yellow editable input cells, live Excel formulas
// (AVERAGEIFS, INDEX/MATCH, SLOPE, INTERCEPT, SMALL/COUNTIF, SUM, IF), conditional formatting,
// freeze panes, and fullCalcOnLoad="1" so every sheet recalculates live in Excel.

import { ensureJsZip } from '../../js/utils.js';
import {
  TGA_VERSION,
  tgaAssignment,
  tgaEquivalentKind,
  computeAnhydrousRescale,
  computeLoiRows,
} from './tgaEngine.js?v=6';

function escXml(s) {
  return String(s ?? '')
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&apos;');
}

function colLetter(n) {
  let s = '';
  let k = n;
  while (k > 0) {
    const r = (k - 1) % 26;
    s = String.fromCharCode(65 + r) + s;
    k = Math.floor((k - 1) / 26);
  }
  return s;
}

// Style indices matching styles.xml below:
// 0: default Arial 10
// 1: bold white header on #1F3864 fill, centered wrap, border
// 2: title Arial 14 bold
// 3: section Arial 11 bold
// 4: bold Arial 10 (no border)
// 5: grey Arial 9 (no border)
// 6: normal bordered (text/wrap)
// 7: normal bordered 0.0
// 8: normal bordered 0.000
// 9: normal bordered 0.0000
// 10: normal bordered 0.00000
// 11: normal bordered 0.000000
// 12: normal bordered 0%
// 13: input blue on yellow (#FFFF99), bordered, general / int
// 14: input blue on yellow (#FFFF99), bordered, 0.0
// 15: input blue on yellow (#FFFF99), bordered, 0.00
// 16: input blue on yellow (#FFFF99), bordered, 0.000
// 17: input blue on yellow (#FFFF99), bordered, 0%
// 18: grey bordered (0)
// 19: light grey fill (#EDEDED) bold
// 20: bold 0.000 (no border)
// 21: normal 0.00 (no border)
// 22: normal 0.000 (no border)
// 23: normal 0.0000 (no border)

function makeSheetBuilder() {
  const rowsMap = new Map();
  const rowHeights = new Map();
  let maxRow = 1;
  let maxCol = 1;

  function setCell(r, c, value, style = 0, isFormula = false) {
    if (value === null || value === undefined) return;
    if (typeof value === 'number' && !Number.isFinite(value)) return;
    if (!rowsMap.has(r)) rowsMap.set(r, new Map());
    rowsMap.get(r).set(c, { value, style, isFormula });
    if (r > maxRow) maxRow = r;
    if (c > maxCol) maxCol = c;
  }

  function setFormula(r, c, formula, style = 0) {
    const f = String(formula).startsWith('=') ? String(formula).slice(1) : String(formula);
    setCell(r, c, f, style, true);
  }

  function setHeaderRow(r, headers) {
    headers.forEach((h, i) => setCell(r, i + 1, h, 1, false));
    rowHeights.set(r, 42);
  }

  function setRowHeight(r, h) {
    rowHeights.set(r, h);
  }

  function toXml({ colWidths = [], freeze = null, condFormatXml = '' } = {}) {
    const colsXml = colWidths.length
      ? '<cols>' +
        colWidths
          .map((w, i) => `<col min="${i + 1}" max="${i + 1}" width="${w}" customWidth="1"/>`)
          .join('') +
        '</cols>'
      : '';

    let viewXml = '<sheetViews><sheetView workbookViewId="0">';
    if (freeze) {
      const m = /^([A-Z]+)(\d+)$/.exec(freeze);
      if (m) {
        const xSplit = m[1].charCodeAt(0) - 65;
        const ySplit = Number(m[2]) - 1;
        const activePane = xSplit > 0 && ySplit > 0 ? 'bottomRight' : ySplit > 0 ? 'bottomLeft' : 'topRight';
        viewXml += `<pane${xSplit > 0 ? ` xSplit="${xSplit}"` : ''}${ySplit > 0 ? ` ySplit="${ySplit}"` : ''} topLeftCell="${freeze}" activePane="${activePane}" state="frozen"/>`;
      }
    }
    viewXml += '</sheetView></sheetViews>';

    const sortedRows = Array.from(rowsMap.keys()).sort((a, b) => a - b);
    const out = [
      '<?xml version="1.0" encoding="UTF-8" standalone="yes"?>',
      '<worksheet xmlns="http://schemas.openxmlformats.org/spreadsheetml/2006/main">',
      `<dimension ref="A1:${colLetter(maxCol)}${maxRow}"/>`,
      viewXml,
      colsXml,
      '<sheetData>',
    ];

    for (const r of sortedRows) {
      const cells = rowsMap.get(r);
      const sortedCols = Array.from(cells.keys()).sort((a, b) => a - b);
      const ht = rowHeights.has(r) ? ` ht="${rowHeights.get(r)}" customHeight="1"` : '';
      let rowStr = `<row r="${r}"${ht}>`;
      for (const c of sortedCols) {
        const cell = cells.get(c);
        const ref = `${colLetter(c)}${r}`;
        const sAttr = cell.style ? ` s="${cell.style}"` : '';
        if (cell.isFormula) {
          rowStr += `<c r="${ref}"${sAttr}><f>${escXml(cell.value)}</f></c>`;
        } else if (typeof cell.value === 'number') {
          rowStr += `<c r="${ref}"${sAttr}><v>${cell.value}</v></c>`;
        } else {
          rowStr += `<c r="${ref}" t="inlineStr"${sAttr}><is><t xml:space="preserve">${escXml(cell.value)}</t></is></c>`;
        }
      }
      rowStr += '</row>';
      out.push(rowStr);
    }

    out.push('</sheetData>');
    if (condFormatXml) out.push(condFormatXml);
    out.push('</worksheet>');
    return out.join('');
  }

  return { setCell, setFormula, setHeaderRow, setRowHeight, toXml };
}

function buildStylesXml() {
  return (
    '<?xml version="1.0" encoding="UTF-8" standalone="yes"?>' +
    '<styleSheet xmlns="http://schemas.openxmlformats.org/spreadsheetml/2006/main">' +
    '<numFmts count="7">' +
    '<numFmt numFmtId="164" formatCode="0.0"/>' +
    '<numFmt numFmtId="165" formatCode="0.00"/>' +
    '<numFmt numFmtId="166" formatCode="0.000"/>' +
    '<numFmt numFmtId="167" formatCode="0.0000"/>' +
    '<numFmt numFmtId="168" formatCode="0.00000"/>' +
    '<numFmt numFmtId="169" formatCode="0.000000"/>' +
    '<numFmt numFmtId="170" formatCode="0%"/>' +
    '</numFmts>' +
    '<fonts count="7">' +
    '<font><sz val="10"/><name val="Arial"/></font>' + // 0 default
    '<font><b/><sz val="10"/><color rgb="FFFFFFFF"/><name val="Arial"/></font>' + // 1 header white
    '<font><b/><sz val="14"/><name val="Arial"/></font>' + // 2 title
    '<font><b/><sz val="11"/><name val="Arial"/></font>' + // 3 section
    '<font><b/><sz val="10"/><name val="Arial"/></font>' + // 4 bold
    '<font><sz val="9"/><color rgb="FF808080"/><name val="Arial"/></font>' + // 5 grey
    '<font><sz val="10"/><color rgb="FF0000FF"/><name val="Arial"/></font>' + // 6 input blue
    '</fonts>' +
    '<fills count="5">' +
    '<fill><patternFill patternType="none"/></fill>' + // 0
    '<fill><patternFill patternType="gray125"/></fill>' + // 1
    '<fill><patternFill patternType="solid"><fgColor rgb="FF1F3864"/><bgColor indexed="64"/></patternFill></fill>' + // 2 navy
    '<fill><patternFill patternType="solid"><fgColor rgb="FFFFFF99"/><bgColor indexed="64"/></patternFill></fill>' + // 3 yellow
    '<fill><patternFill patternType="solid"><fgColor rgb="FFEDEDED"/><bgColor indexed="64"/></patternFill></fill>' + // 4 light grey
    '</fills>' +
    '<borders count="2">' +
    '<border><left/><right/><top/><bottom/><diagonal/></border>' +
    '<border>' +
    '<left style="thin"><color rgb="FFBFBFBF"/></left>' +
    '<right style="thin"><color rgb="FFBFBFBF"/></right>' +
    '<top style="thin"><color rgb="FFBFBFBF"/></top>' +
    '<bottom style="thin"><color rgb="FFBFBFBF"/></bottom>' +
    '<diagonal/></border>' +
    '</borders>' +
    '<cellStyleXfs count="1"><xf numFmtId="0" fontId="0" fillId="0" borderId="0"/></cellStyleXfs>' +
    '<cellXfs count="24">' +
    '<xf numFmtId="0" fontId="0" fillId="0" borderId="0" xfId="0"/>' + // 0 default
    '<xf numFmtId="0" fontId="1" fillId="2" borderId="1" xfId="0" applyFont="1" applyFill="1" applyBorder="1" applyAlignment="1"><alignment horizontal="center" vertical="center" wrapText="1"/></xf>' + // 1 header
    '<xf numFmtId="0" fontId="2" fillId="0" borderId="0" xfId="0" applyFont="1"/>' + // 2 title
    '<xf numFmtId="0" fontId="3" fillId="0" borderId="0" xfId="0" applyFont="1"/>' + // 3 section
    '<xf numFmtId="0" fontId="4" fillId="0" borderId="0" xfId="0" applyFont="1"/>' + // 4 bold
    '<xf numFmtId="0" fontId="5" fillId="0" borderId="0" xfId="0" applyFont="1"/>' + // 5 grey
    '<xf numFmtId="0" fontId="0" fillId="0" borderId="1" xfId="0" applyBorder="1" applyAlignment="1"><alignment vertical="top" wrapText="1"/></xf>' + // 6 bordered text
    '<xf numFmtId="164" fontId="0" fillId="0" borderId="1" xfId="0" applyNumberFormat="1" applyBorder="1"/>' + // 7 0.0
    '<xf numFmtId="166" fontId="0" fillId="0" borderId="1" xfId="0" applyNumberFormat="1" applyBorder="1"/>' + // 8 0.000
    '<xf numFmtId="167" fontId="0" fillId="0" borderId="1" xfId="0" applyNumberFormat="1" applyBorder="1"/>' + // 9 0.0000
    '<xf numFmtId="168" fontId="0" fillId="0" borderId="1" xfId="0" applyNumberFormat="1" applyBorder="1"/>' + // 10 0.00000
    '<xf numFmtId="169" fontId="0" fillId="0" borderId="1" xfId="0" applyNumberFormat="1" applyBorder="1"/>' + // 11 0.000000
    '<xf numFmtId="170" fontId="0" fillId="0" borderId="1" xfId="0" applyNumberFormat="1" applyBorder="1"/>' + // 12 0%
    '<xf numFmtId="0" fontId="6" fillId="3" borderId="1" xfId="0" applyFont="1" applyFill="1" applyBorder="1"/>' + // 13 input int
    '<xf numFmtId="164" fontId="6" fillId="3" borderId="1" xfId="0" applyNumberFormat="1" applyFont="1" applyFill="1" applyBorder="1"/>' + // 14 input 0.0
    '<xf numFmtId="165" fontId="6" fillId="3" borderId="1" xfId="0" applyNumberFormat="1" applyFont="1" applyFill="1" applyBorder="1"/>' + // 15 input 0.00
    '<xf numFmtId="166" fontId="6" fillId="3" borderId="1" xfId="0" applyNumberFormat="1" applyFont="1" applyFill="1" applyBorder="1"/>' + // 16 input 0.000
    '<xf numFmtId="170" fontId="6" fillId="3" borderId="1" xfId="0" applyNumberFormat="1" applyFont="1" applyFill="1" applyBorder="1"/>' + // 17 input 0%
    '<xf numFmtId="0" fontId="5" fillId="0" borderId="1" xfId="0" applyFont="1" applyBorder="1"/>' + // 18 grey bordered
    '<xf numFmtId="0" fontId="4" fillId="4" borderId="0" xfId="0" applyFont="1" applyFill="1"/>' + // 19 light grey bold
    '<xf numFmtId="166" fontId="4" fillId="0" borderId="0" xfId="0" applyNumberFormat="1" applyFont="1"/>' + // 20 bold 0.000
    '<xf numFmtId="165" fontId="0" fillId="0" borderId="0" xfId="0" applyNumberFormat="1"/>' + // 21 plain 0.00
    '<xf numFmtId="166" fontId="0" fillId="0" borderId="0" xfId="0" applyNumberFormat="1"/>' + // 22 plain 0.000
    '<xf numFmtId="167" fontId="0" fillId="0" borderId="0" xfId="0" applyNumberFormat="1"/>' + // 23 plain 0.0000
    '</cellXfs>' +
    '<dxfs count="1"><dxf><font><b/><color rgb="FF9C0006"/></font><fill><patternFill patternType="solid"><bgColor rgb="FFF8CBAD"/></patternFill></fill></dxf></dxfs>' +
    '</styleSheet>'
  );
}

async function assembleWorkbookBlob(sheetList) {
  const JSZip = await ensureJsZip();
  const zip = new JSZip();
  zip.file(
    '[Content_Types].xml',
    '<?xml version="1.0" encoding="UTF-8" standalone="yes"?>' +
      '<Types xmlns="http://schemas.openxmlformats.org/package/2006/content-types">' +
      '<Default Extension="rels" ContentType="application/vnd.openxmlformats-package.relationships+xml"/>' +
      '<Default Extension="xml" ContentType="application/xml"/>' +
      '<Override PartName="/xl/workbook.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.sheet.main+xml"/>' +
      '<Override PartName="/xl/styles.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.styles+xml"/>' +
      sheetList
        .map(
          (_, i) =>
            `<Override PartName="/xl/worksheets/sheet${i + 1}.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.worksheet+xml"/>`
        )
        .join('') +
      '</Types>'
  );

  zip.file(
    '_rels/.rels',
    '<?xml version="1.0" encoding="UTF-8" standalone="yes"?>' +
      '<Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships">' +
      '<Relationship Id="rId1" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/officeDocument" Target="xl/workbook.xml"/>' +
      '</Relationships>'
  );

  zip.file(
    'xl/workbook.xml',
    '<?xml version="1.0" encoding="UTF-8" standalone="yes"?>' +
      '<workbook xmlns="http://schemas.openxmlformats.org/spreadsheetml/2006/main" xmlns:r="http://schemas.openxmlformats.org/officeDocument/2006/relationships">' +
      '<sheets>' +
      sheetList.map((s, i) => `<sheet name="${escXml(s.name)}" sheetId="${i + 1}" r:id="rId${i + 1}"/>`).join('') +
      '</sheets>' +
      '<calcPr fullCalcOnLoad="1"/>' +
      '</workbook>'
  );

  zip.file(
    'xl/_rels/workbook.xml.rels',
    '<?xml version="1.0" encoding="UTF-8" standalone="yes"?>' +
      '<Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships">' +
      sheetList
        .map(
          (_, i) =>
            `<Relationship Id="rId${i + 1}" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/worksheet" Target="worksheets/sheet${i + 1}.xml"/>`
        )
        .join('') +
      `<Relationship Id="rId${sheetList.length + 1}" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/styles" Target="styles.xml"/>` +
      '</Relationships>'
  );

  zip.file('xl/styles.xml', buildStylesXml());
  sheetList.forEach((s, i) => zip.file(`xl/worksheets/sheet${i + 1}.xml`, s.xml));

  return await zip.generateAsync({
    type: 'blob',
    mimeType: 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet',
    compression: 'DEFLATE',
    compressionOptions: { level: 1 },
  });
}

function sampleLabel(s, idx) {
  return s.meta?.sample || s.meta?.file || `Sample ${idx + 1}`;
}

function sourceFileLabel(meta) {
  if (!meta) return '';
  return meta.sheet ? `${meta.file || ''} [${meta.sheet}]`.trim() : (meta.file || '');
}

function safeStem(filename, fallback = 'sample') {
  return String(filename || fallback)
    .replace(/\.[^/.]+$/, '')
    .replace(/[<>:"/\\|?*\x00-\x1F]+/g, '_')
    .trim() || fallback;
}

function exportStemFor(s, fallback = 'sample') {
  if (s?.meta?.sheet) {
    return String(s.meta.sample || s.meta.sheet)
      .replace(/[<>:"/\\|?*\x00-\x1F]+/g, '_')
      .trim() || fallback;
  }
  return safeStem(s?.meta?.file || s?.meta?.sample, fallback);
}

function interpAt(grid, arr, T) {
  const n = grid.length;
  if (!n || T < grid[0] - 1e-6 || T > grid[n - 1] + 1e-6) return null;
  if (T <= grid[0]) return Number.isFinite(arr[0]) ? arr[0] : null;
  if (T >= grid[n - 1]) return Number.isFinite(arr[n - 1]) ? arr[n - 1] : null;
  let lo = 0;
  let hi = n - 1;
  while (hi - lo > 1) {
    const mid = (lo + hi) >> 1;
    if (grid[mid] <= T) lo = mid;
    else hi = mid;
  }
  const t0 = grid[lo];
  const t1 = grid[hi];
  const y0 = arr[lo];
  const y1 = arr[hi];
  if (!Number.isFinite(y0) || !Number.isFinite(y1)) return null;
  const f = t1 > t0 ? (T - t0) / (t1 - t0) : 0;
  return y0 + f * (y1 - y0);
}

export async function buildTgaWorkbookBlob(pr, P, regs, res, meta, user) {
  const JSZip = await ensureJsZip();
  const N = pr.grid.length;
  const R0 = 6;
  const R1 = R0 + N - 1;
  const n = regs.length;
  const raw = pr.raw;
  const nraw = raw.length;
  const D = (col) => `Derivatives!$${col}$${R0}:$${col}$${R1}`;

  // =========================================================================
  // Sheet 1: Experimental Data
  // =========================================================================
  const s1 = makeSheetBuilder();
  s1.setHeaderRow(1, [
    'Time (min)',
    'Temperature (°C)',
    'Heat Flow, normalised (W/g)',
    'Weight – original (as in file)',
    'Weight – normalised to 100 % (%)',
    'Used in analysis (1 = ramp row)',
  ]);
  for (let i = 0; i < nraw; i++) {
    const r = i + 2;
    if (Number.isFinite(raw.t[i])) s1.setCell(r, 1, raw.t[i]);
    if (Number.isFinite(raw.T[i])) s1.setCell(r, 2, raw.T[i]);
    if (Number.isFinite(raw.HF[i])) s1.setCell(r, 3, raw.HF[i]);
    s1.setCell(r, 4, raw.W[i]);
    s1.setFormula(r, 5, `=D${r}/$D$2*100`);
    s1.setCell(r, 6, pr.used[i]);
  }
  let tMin = Infinity;
  let tMax = -Infinity;
  for (let i = 0; i < nraw; i++) {
    if (Number.isFinite(raw.T[i])) {
      if (raw.T[i] < tMin) tMin = raw.T[i];
      if (raw.T[i] > tMax) tMax = raw.T[i];
    }
  }
  const massTxt = meta.mass_mg
    ? `${meta.mass_mg.toFixed(3)} mg` +
      (meta.mass_mg < 50 ? ' – below the ~50 mg recommended in the reference; expect larger scatter' : '')
    : 'not found in file';
  const info = [
    ['Sample / run information', ''],
    ['Sample name', meta.sample || meta.file],
    ['Source file', sourceFileLabel(meta)],
    ['Sample mass (from file)', massTxt],
    ['Atmosphere', user.atmosphere || 'not given'],
    ['Heating rate', user.rate ? `${user.rate} °C/min` : 'not given'],
    ['First weight value', `${raw.W[0].toFixed(4)} → normalised so that the first point = 100 %`],
    ['Temperature range of data', `${tMin.toFixed(2)}–${tMax.toFixed(2)} °C`],
    ['Column E', 'Formula: original weight / first original weight × 100'],
    ['Column F', 'Static flag: 1 = rows used for 0.5 °C bin averages (increasing-temperature ramp rows); 0 = excluded'],
    ['Created by', `Sac-Norad TGA Lab (tga_tool v${TGA_VERSION})`],
  ];
  info.forEach(([a, b], idx) => {
    const r = idx + 1;
    s1.setCell(r, 8, a, idx === 0 ? 19 : 4);
    if (b) s1.setCell(r, 9, b, idx === 0 ? 19 : 0);
  });

  // =========================================================================
  // Sheet 2: Derivatives
  // =========================================================================
  const s2 = makeSheetBuilder();
  s2.setCell(1, 1, 'Derivatives of the TG curve with respect to temperature (°C)', 2);
  s2.setCell(2, 1, 'Half-width n for finite differences (points, 1–40):', 4);
  s2.setCell(2, 5, pr.n, 13);
  s2.setCell(2, 6, `← input. n = ${pr.n} points = ±${pr.n * P.bin_width} °C`, 5);
  s2.setCell(3, 1, 'Grid step ΔT (°C):', 4);
  s2.setFormula(3, 5, `=A${R0 + 1}-A${R0}`, 21);
  s2.setCell(
    4,
    1,
    `B: mean of ALL ramp points in each ±${P.bin_width / 2} °C bin (live AVERAGEIFS). C: Savitzky–Golay smoothing (${pr.sgPts} pts = ${(pr.sgPts - 1) * P.bin_width} °C, order ${P.sg_order}). E, F: live central-difference DTG and d²TG on C. G, H: live d²TG zero crossings.`,
    5
  );
  s2.setHeaderRow(5, [
    'Temperature (°C)',
    `TG normalised, ${P.bin_width} °C bin mean (%)`,
    'TG smoothed (%)',
    `Heat flow, ${P.bin_width} °C bin mean (W/g)`,
    'DTG (%/°C)',
    'd²TG (%/°C²)',
    'd²TG zero crossing +→− (DTG max = event limit) (°C)',
    'd²TG zero crossing −→+ (DTG min = event peak) (°C)',
  ]);
  const ED = "'Experimental Data'!";
  const hb = P.bin_width / 2;
  for (let k = 0; k < N; k++) {
    const r = R0 + k;
    const i = k + 1;
    s2.setCell(r, 1, Number(pr.grid[k].toFixed(4)), 7);
    if (pr.empty_bins[k]) {
      s2.setCell(r, 2, Number(pr.Wbin[k].toFixed(6)), 8);
    } else {
      s2.setFormula(
        r,
        2,
        `=AVERAGEIFS(${ED}$E$2:$E$${nraw + 1},${ED}$B$2:$B$${nraw + 1},">="&(A${r}-${hb}),${ED}$B$2:$B$${nraw + 1},"<"&(A${r}+${hb}),${ED}$F$2:$F$${nraw + 1},1)`,
        8
      );
    }
    s2.setCell(r, 3, Number(pr.Ws[k].toFixed(6)), 8);
    if (Number.isFinite(pr.HF[k])) s2.setCell(r, 4, Number(pr.HF[k].toFixed(5)), 8);
    s2.setFormula(
      r,
      5,
      `=IF(OR(${i}<$E$2+1,${i}>${N}-$E$2),"",(INDEX($C$${R0}:$C$${R1},${i}+$E$2)-INDEX($C$${R0}:$C$${R1},${i}-$E$2))/(2*$E$2*$E$3))`,
      10
    );
    s2.setFormula(
      r,
      6,
      `=IF(OR(${i}<$E$2+1,${i}>${N}-$E$2),"",(INDEX($C$${R0}:$C$${R1},${i}+$E$2)-2*INDEX($C$${R0}:$C$${R1},${i})+INDEX($C$${R0}:$C$${R1},${i}-$E$2))/($E$2*$E$3)^2)`,
      11
    );
    if (k < N - 1) {
      s2.setFormula(
        r,
        7,
        `=IF(AND(ISNUMBER(F${r}),ISNUMBER(F${r + 1})),IF(AND(F${r}>0,F${r + 1}<=0),A${r}+$E$3*F${r}/(F${r}-F${r + 1}),""),"")`,
        7
      );
      s2.setFormula(
        r,
        8,
        `=IF(AND(ISNUMBER(F${r}),ISNUMBER(F${r + 1})),IF(AND(F${r}<0,F${r + 1}>=0),A${r}+$E$3*(-F${r})/(F${r + 1}-F${r}),""),"")`,
        7
      );
    }
  }

  // Unique boundaries table
  const bvals = Array.from(new Set(regs.flatMap((r) => [Number(r.start.toFixed(6)), Number(r.end.toFixed(6))]))).sort(
    (a, b) => a - b
  );
  const bidx = new Map(bvals.map((v, i) => [v, i]));
  const m_b = bvals.length;

  // =========================================================================
  // Sheet 3: Stepwise Analysis
  // =========================================================================
  const s3 = makeSheetBuilder();
  s3.setCell(1, 1, 'Stepwise method – mass at onset minus mass at end of each event', 2);
  s3.setCell(
    2,
    1,
    'Boundaries come from the d²TG zero crossings (table below; optional manual override). Masses are read from the smoothed TG (Derivatives!C).',
    5
  );
  s3.setHeaderRow(4, [
    'Region',
    'Type',
    'Onset T (°C)',
    'End T (°C)',
    'DTG peak T (°C)',
    'Initial mass Mi (%)',
    'Final mass Mf (%)',
    'Mass loss (%)',
    'Notes',
    'idx onset',
    'idx end',
  ]);
  const BR0 = 5 + n + 5;
  regs.forEach((r, k) => {
    const row = 5 + k;
    s3.setCell(row, 1, r.label, 6);
    s3.setCell(row, 2, r.kind === 'event' ? 'DTG event' : 'Broad loss (between events)', 6);
    s3.setFormula(row, 3, `=F${BR0 + bidx.get(Number(r.start.toFixed(6)))}`, 7);
    s3.setFormula(row, 4, `=F${BR0 + bidx.get(Number(r.end.toFixed(6)))}`, 7);
    s3.setFormula(row, 10, `=MATCH(C${row},${D('A')},1)`, 18);
    s3.setFormula(row, 11, `=MATCH(D${row},${D('A')},1)`, 18);
    s3.setFormula(
      row,
      5,
      `=INDEX(${D('A')},J${row}-1+MATCH(MIN(INDEX(${D('E')},J${row}):INDEX(${D('E')},K${row})),INDEX(${D('E')},J${row}):INDEX(${D('E')},K${row}),0))`,
      7
    );
    s3.setFormula(row, 6, `=INDEX(${D('C')},J${row})`, 8);
    s3.setFormula(row, 7, `=INDEX(${D('C')},K${row})`, 8);
    s3.setFormula(row, 8, `=F${row}-G${row}`, 8);
    s3.setCell(
      row,
      9,
      r.kind === 'event' ? `Detected DTG peak ≈ ${r.peak.toFixed(1)} °C` : 'No prominent DTG peak: region between events',
      6
    );
  });
  const sr = 5 + n + 1;
  s3.setCell(sr, 1, 'Sum of all regions (%)', 4);
  s3.setFormula(sr, 8, `=SUM(H5:H${4 + n})`, 20);

  s3.setCell(BR0 - 3, 1, 'Boundary detection from the second derivative (d²TG)', 3);
  s3.setHeaderRow(BR0 - 1, [
    'Boundary',
    'Used for',
    'Search from (°C)',
    'Search to (°C)',
    'd²TG-detected T (°C)',
    'Boundary used (°C)',
    'Manual override (°C, optional)',
    '',
    'Comment',
  ]);
  const G = pr.grid;
  bvals.forEach((v, i) => {
    const row = BR0 + i;
    s3.setCell(row, 1, `B${i}`, 6);
    const usedFor = regs
      .filter((r) => Math.abs(r.start - v) < 1e-4 || Math.abs(r.end - v) < 1e-4)
      .map((r) => `${r.label} ${Math.abs(r.start - v) < 1e-4 ? 'onset' : 'end'}`)
      .join(', ');
    s3.setCell(row, 2, usedFor, 6);

    let near = null;
    let bestDist = Infinity;
    for (const c of pr.cross_pm) {
      const dist = Math.abs(c - v);
      if (dist < bestDist) {
        bestDist = dist;
        near = c;
      }
    }
    const detected = near !== null && bestDist < 1e-3;
    const atEdge = v <= G[0] + 1e-6 || v >= G[G.length - 1 - pr.n] - 1e-6;
    let ov = null;
    let cm = '';
    if (atEdge && !detected) {
      s3.setCell(row, 5, 'n/a', 6);
      ov = v;
      cm = 'Edge of the range where d²TG is defined (finite-difference margin): fixed via manual override';
    } else {
      let lo = v - 20;
      let hi = v + 20;
      const first = pr.cross_pm.find((c) => c >= lo) ?? null;
      if (first === null || (Math.abs(first - v) > 1e-3 && detected)) {
        lo = v - 0.5;
        hi = v + 0.5;
      }
      s3.setCell(row, 3, Number(lo.toFixed(1)), 14);
      s3.setCell(row, 4, Number(hi.toFixed(1)), 14);
      const rg = D('G');
      s3.setFormula(
        row,
        5,
        `=IFERROR(IF(SMALL(${rg},COUNTIF(${rg},"<"&C${row})+1)<=D${row},SMALL(${rg},COUNTIF(${rg},"<"&C${row})+1),"not found"),"not found")`,
        7
      );
      ov = detected ? null : v;
      cm = detected ? 'Zero crossing +→− of d²TG (DTG local maximum) = event limit' : 'User-specified boundary (manual override)';
    }
    s3.setFormula(row, 6, `=IF(ISNUMBER(G${row}),G${row},E${row})`, 7);
    if (ov !== null) s3.setCell(row, 7, Number(ov.toFixed(1)), 14);
    else s3.setCell(row, 7, '', 14);
    s3.setCell(row, 9, cm, 18);
  });
  s3.setCell(
    BR0 + m_b + 1,
    1,
    'Type a value in the manual-override column to replace any detected boundary; all downstream sheets update.',
    5
  );

  // =========================================================================
  // Sheet 4: Tangential Analysis
  // =========================================================================
  const s4 = makeSheetBuilder();
  s4.setCell(1, 1, 'Tangential method – linear baselines before and after each event, difference read at the event median temperature', 2);
  s4.setCell(
    2,
    1,
    'Rule (Lothenbach et al. Fig. 5.16c / §5.4.4): tangents fitted before & after each event; loss = vertical gap at median temperature.',
    5
  );
  s4.setCell(3, 1, 'Tangent window half-width about each boundary (°C):', 4);
  s4.setCell(3, 5, P.tangent_hw, 14);
  s4.setCell(3, 6, '← input. Windows are formulas; overwrite any cell to set a window manually.', 5);
  s4.setHeaderRow(4, [
    'Region',
    'Onset T (°C)',
    'End T (°C)',
    'Median T (°C)',
    'Before-tangent start (°C)',
    'Before-tangent end (°C)',
    'Slope before (%/°C)',
    'Intercept before (%)',
    'After-tangent start (°C)',
    'After-tangent end (°C)',
    'Slope after (%/°C)',
    'Intercept after (%)',
    'Before-tangent mass at median (%)',
    'After-tangent mass at median (%)',
    'Tangential mass loss (%)',
    'Notes',
    'idx b-start',
    'idx b-end',
    'idx a-start',
    'idx a-end',
  ]);
  regs.forEach((r, k) => {
    const row = 5 + k;
    s4.setCell(row, 1, r.label, 6);
    s4.setFormula(row, 2, `='Stepwise Analysis'!C${row}`, 7);
    s4.setFormula(row, 3, `='Stepwise Analysis'!D${row}`, 7);
    s4.setFormula(row, 4, `=(B${row}+C${row})/2`, 7);
    let note;
    if (r.start <= G[0] + 1e-6) {
      s4.setCell(row, 5, Number(G[0].toFixed(1)), 14);
      s4.setCell(row, 6, Number((G[0] + P.flat_window).toFixed(1)), 14);
      note = 'Before-baseline: flat start of the curve (input window). After-baseline: tangent at the end boundary.';
    } else {
      s4.setFormula(row, 5, `=B${row}-$E$3`, 7);
      s4.setFormula(row, 6, `=B${row}+$E$3`, 7);
      note = 'Baselines taken at the event boundaries (d²TG zero crossings).';
    }
    s4.setFormula(row, 9, `=C${row}-$E$3`, 7);
    s4.setFormula(row, 10, `=C${row}+$E$3`, 7);
    [
      [17, 'E'],
      [18, 'F'],
      [19, 'I'],
      [20, 'J'],
    ].forEach(([cIdx, col]) => s4.setFormula(row, cIdx, `=MATCH(${col}${row},${D('A')},1)`, 18));
    const rng = (col, a, b) => `INDEX(${D(col)},${a}${row}):INDEX(${D(col)},${b}${row})`;
    s4.setFormula(row, 7, `=SLOPE(${rng('C', 'Q', 'R')},${rng('A', 'Q', 'R')})`, 10);
    s4.setFormula(row, 8, `=INTERCEPT(${rng('C', 'Q', 'R')},${rng('A', 'Q', 'R')})`, 9);
    s4.setFormula(row, 11, `=SLOPE(${rng('C', 'S', 'T')},${rng('A', 'S', 'T')})`, 10);
    s4.setFormula(row, 12, `=INTERCEPT(${rng('C', 'S', 'T')},${rng('A', 'S', 'T')})`, 9);
    s4.setFormula(row, 13, `=G${row}*D${row}+H${row}`, 8);
    s4.setFormula(row, 14, `=K${row}*D${row}+L${row}`, 8);
    s4.setFormula(row, 15, `=M${row}-N${row}`, 8);
    s4.setCell(
      row,
      16,
      note + (r.kind === 'broad' ? ' Broad region: tangential value is a lower bound and very window-sensitive.' : ''),
      6
    );
    s4.setRowHeight(row, 32);
  });

  // =========================================================================
  // Sheet 5: Method Comparison
  // =========================================================================
  const s5 = makeSheetBuilder();
  s5.setCell(1, 1, 'Comparison of stepwise and tangential methods', 2);
  s5.setCell(2, 1, 'Flag threshold – absolute difference (% of sample mass):', 4);
  s5.setCell(2, 5, P.thr_abs, 15);
  s5.setCell(3, 1, 'Flag threshold – relative difference vs stepwise (fraction):', 4);
  s5.setCell(3, 5, P.thr_rel, 17);
  s5.setCell(2, 6, '← inputs. A region is flagged SIGNIFICANT if either threshold is reached.', 5);
  s5.setHeaderRow(5, [
    'Region',
    'Temperature range (°C)',
    'Initial mass – stepwise (%)',
    'Final mass – stepwise (%)',
    'Mass loss – stepwise (%)',
    'Initial mass – tangential (%)',
    'Final mass – tangential (%)',
    'Mass loss – tangential (%)',
    'Difference tangential − stepwise (%)',
    'Relative difference (%)',
    'Flag',
    'Possible compound assignment (ESTIMATED, not confirmed)',
    'Comment',
  ]);
  regs.forEach((r, k) => {
    const row = 6 + k;
    const s = 5 + k;
    s5.setCell(row, 1, r.label, 6);
    s5.setFormula(row, 2, `=TEXT('Stepwise Analysis'!C${s},"0")&" – "&TEXT('Stepwise Analysis'!D${s},"0")`, 6);
    s5.setFormula(row, 3, `='Stepwise Analysis'!F${s}`, 8);
    s5.setFormula(row, 4, `='Stepwise Analysis'!G${s}`, 8);
    s5.setFormula(row, 5, `='Stepwise Analysis'!H${s}`, 8);
    s5.setFormula(row, 6, `='Tangential Analysis'!M${s}`, 8);
    s5.setFormula(row, 7, `='Tangential Analysis'!N${s}`, 8);
    s5.setFormula(row, 8, `='Tangential Analysis'!O${s}`, 8);
    s5.setFormula(row, 9, `=H${row}-E${row}`, 8);
    s5.setFormula(row, 10, `=IF(E${row}=0,"",I${row}/E${row})`, 12);
    s5.setFormula(row, 11, `=IF(OR(ABS(I${row})>=$E$2,AND(ISNUMBER(J${row}),ABS(J${row})>=$E$3)),"SIGNIFICANT","within limits")`, 6);
    s5.setCell(row, 12, tgaAssignment(r), 6);
    s5.setCell(
      row,
      13,
      r.kind === 'broad'
        ? 'Broad region without an isolated peak: most of the stepwise loss is treated as baseline by the tangent method'
        : 'Stepwise includes overlapping loss from neighbouring phases; tangential removes the baseline trend',
      6
    );
    s5.setRowHeight(row, 45);
  });
  s5.setCell(
    7 + n,
    1,
    'Tangential losses are not additive across adjacent regions (baselines overlap), so only stepwise losses are summed on Final Results.',
    5
  );
  const s5CondXml = `<conditionalFormatting sqref="K6:K${5 + n}"><cfRule type="expression" dxfId="0" priority="1"><formula>K6="SIGNIFICANT"</formula></cfRule></conditionalFormatting>`;

  // =========================================================================
  // Sheet 6: Final Results
  // =========================================================================
  const s6 = makeSheetBuilder();
  const titleParts = [
    meta.sample || meta.file,
    user.atmosphere ? user.atmosphere : null,
    user.rate ? `${user.rate} °C/min` : null,
  ].filter(Boolean);
  s6.setCell(1, 1, `Final results – ${titleParts.join(' · ')} (TGA)`, 2);
  s6.setCell(
    2,
    1,
    'Status: generated by Sac-Norad TGA Lab – review boundaries and tangent windows before reporting. Compound assignments are ESTIMATES from temperature range only.',
    5
  );
  s6.setCell(4, 1, 'Anhydrous basis temperature (°C)', 4);
  s6.setCell(4, 5, P.anhydrous_T, 14);
  s6.setCell(4, 6, '← input (reference Eq. 5.3/5.4 uses 600 °C)', 5);
  s6.setCell(5, 1, 'Mass at anhydrous basis temperature (%)', 4);
  s6.setFormula(5, 5, `=INDEX(${D('C')},MATCH(E4,${D('A')},1))`, 22);
  s6.setCell(6, 1, 'Rescale factor to 100 g anhydrous (100 / mass)', 4);
  s6.setFormula(6, 5, '=100/E5', 23);
  s6.setCell(7, 1, 'CaCO₃ / CO₂ molar-mass factor (100/44)', 4);
  s6.setFormula(7, 5, '=100/44', 23);
  s6.setCell(7, 6, 'Reference Eq. 5.2', 5);
  s6.setCell(8, 1, 'Ca(OH)₂ / H₂O molar-mass factor (74/18)', 4);
  s6.setFormula(8, 5, '=74/18', 23);
  s6.setCell(8, 6, 'Reference Eq. 5.1', 5);

  const t1 = 10;
  s6.setCell(t1, 1, '1. Mass-loss regions (% of sample, normalised to initial = 100 %)', 3);
  s6.setHeaderRow(t1 + 1, [
    'Region',
    'Temperature range (°C)',
    'DTG peak T (°C)',
    'Initial mass (%)',
    'Final mass (%)',
    'Stepwise loss (%)',
    'Tangential loss (%)',
    'Cumulative stepwise (%)',
    'Cumulative tangential, sum (%)',
    'Stepwise per 100 g anhydrous (%)',
    'Tangential per 100 g anhydrous (%)',
    'Possible compound assignment (ESTIMATED)',
    'Remarks',
  ]);
  const first = t1 + 2;
  const last = first + n - 1;
  regs.forEach((r, k) => {
    const row = first + k;
    const s = 5 + k;
    s6.setCell(row, 1, r.label, 6);
    s6.setFormula(row, 2, `=TEXT('Stepwise Analysis'!C${s},"0")&" – "&TEXT('Stepwise Analysis'!D${s},"0")`, 6);
    s6.setFormula(row, 3, `='Stepwise Analysis'!E${s}`, 7);
    s6.setFormula(row, 4, `='Stepwise Analysis'!F${s}`, 8);
    s6.setFormula(row, 5, `='Stepwise Analysis'!G${s}`, 8);
    s6.setFormula(row, 6, `='Stepwise Analysis'!H${s}`, 8);
    s6.setFormula(row, 7, `='Tangential Analysis'!O${s}`, 8);
    s6.setFormula(row, 8, `=SUM($F$${first}:F${row})`, 8);
    s6.setFormula(row, 9, `=SUM($G$${first}:G${row})`, 8);
    s6.setFormula(row, 10, `=F${row}*$E$6`, 8);
    s6.setFormula(row, 11, `=G${row}*$E$6`, 8);
    s6.setCell(row, 12, tgaAssignment(r), 6);
    s6.setFormula(
      row,
      13,
      `=IF('Method Comparison'!K${6 + k}="SIGNIFICANT","Methods differ significantly – treat as a range (tangential = lower, stepwise = upper bound)","Methods agree within the flag thresholds")`,
      6
    );
    s6.setRowHeight(row, 45);
  });
  const tot = last + 1;
  s6.setCell(tot, 1, 'Total', 4);
  [
    [6, 'F'],
    [7, 'G'],
    [10, 'J'],
    [11, 'K'],
  ].forEach(([cIdx, L]) => s6.setFormula(tot, cIdx, `=SUM(${L}${first}:${L}${last})`, 20));
  s6.setCell(tot + 1, 1, 'Tangential cumulative / total values are sums of non-additive quantities; shown for reference only.', 5);

  const t2 = tot + 3;
  s6.setCell(t2, 1, '2. Phase equivalents (assumptions, not confirmed identifications)', 3);
  s6.setHeaderRow(t2 + 1, [
    'Quantity',
    '',
    '',
    '',
    '',
    'Stepwise',
    'Tangential',
    '',
    '',
    'Stepwise per 100 g anhydrous',
    'Tangential per 100 g anhydrous',
  ]);
  let q = t2 + 2;
  let anyEq = false;
  regs.forEach((r, k) => {
    const eq = tgaEquivalentKind(r);
    if (!eq) return;
    anyEq = true;
    const src = first + k;
    const fac = eq.ratioStr === '74/18' ? '$E$8' : '$E$7';
    s6.setCell(q, 1, `${r.label}: ${eq.label}`, 6);
    [
      [6, 'F'],
      [7, 'G'],
      [10, 'J'],
      [11, 'K'],
    ].forEach(([cIdx, L]) => s6.setFormula(q, cIdx, `=${L}${src}*${fac}`, 8));
    q++;
  });
  if (!anyEq) {
    s6.setCell(q, 1, 'No region has a DTG peak in 400–520 °C (portlandite) or 650–900 °C (CaCO₃): nothing converted.', 0);
    q++;
  }

  const t3 = q + 1;
  s6.setCell(t3, 1, '3. Loss on ignition (LOI) – % of normalised initial mass (initial = 100 %)', 3);
  s6.setHeaderRow(t3 + 1, [
    'Label',
    'Temperature (°C)',
    'Mass from TG (%)',
    'Manual mass value (%) – optional override',
    'Mass used (%)',
    'LOI = 100 − mass used (%)',
    'Loss from first LOI temperature to T (%)',
  ]);
  const loiDefs = [
    ...P.loi.map((T) => [`LOI ${T} °C`, T]),
    ...[0, 1, 2].map((i) => [`Custom ${i + 1}`, Number.isFinite(P.custom_loi[i]) ? P.custom_loi[i] : null]),
  ];
  const l0 = t3 + 2;
  loiDefs.forEach(([lab, T], k) => {
    const row = l0 + k;
    s6.setCell(row, 1, lab, 6);
    if (T !== null) s6.setCell(row, 2, T, 13);
    else s6.setCell(row, 2, '', 13);
    s6.setCell(row, 4, '', 16);
    s6.setFormula(row, 3, `=IF(B${row}="","",IF(B${row}>MAX(${D('A')}),"out of range",INDEX(${D('C')},MATCH(B${row},${D('A')},1))))`, 8);
    s6.setFormula(row, 5, `=IF(D${row}<>"",D${row},C${row})`, 8);
    s6.setFormula(row, 6, `=IF(ISNUMBER(E${row}),100-E${row},"")`, 8);
    s6.setFormula(row, 7, `=IF(AND(ISNUMBER(E${row}),ISNUMBER($E$${l0})),$E$${l0}-E${row},"")`, 8);
  });
  const ln = l0 + loiDefs.length;
  s6.setCell(
    ln,
    1,
    'Enter any temperature (°C) in a Custom row, or type a measured mass (%) in the override column. Column G is relative to the first LOI row.',
    5
  );

  // Assemble all 6 sheets into OpenXML .xlsx ZIP
  const sheetList = [
    { name: 'Experimental Data', xml: s1.toXml({ colWidths: [11, 14, 18, 16, 22, 14, 3, 30, 70], freeze: 'A2' }) },
    { name: 'Derivatives', xml: s2.toXml({ colWidths: [14, 18, 14, 18, 13, 14, 22, 22], freeze: 'A6' }) },
    { name: 'Stepwise Analysis', xml: s3.toXml({ colWidths: [12, 24, 12, 12, 14, 16, 16, 14, 56, 10, 10], freeze: 'A5' }) },
    { name: 'Tangential Analysis', xml: s4.toXml({ colWidths: [14, 10, 10, 10, 13, 13, 12, 12, 13, 13, 12, 12, 14, 14, 14, 50, 8, 8, 8, 8], freeze: 'B5' }) },
    { name: 'Method Comparison', xml: s5.toXml({ colWidths: [11, 14, 13, 13, 13, 13, 13, 13, 15, 13, 15, 48, 55], freeze: 'B6', condFormatXml: s5CondXml }) },
    { name: 'Final Results', xml: s6.toXml({ colWidths: [34, 16, 13, 17, 13, 14, 14, 14, 16, 16, 16, 48, 40], freeze: 'A4' }) },
  ];

  return await assembleWorkbookBlob(sheetList);
}

// =========================================================================
// Combined Multi-Sample Excel Workbook (6 Master Comparison Sheets)
// =========================================================================
export async function buildTgaCombinedWorkbookBlob(samples) {
  const valid = (samples || []).filter((s) => s && s.pr);
  if (!valid.length) throw new Error('No analyzed TGA samples to export.');

  // Collect union of all standard LOI temperatures for overview columns
  const stdLoiTemps = Array.from(
    new Set(valid.flatMap((s) => (s.params?.loi || [105, 550, 950]).filter((v) => Number.isFinite(v))))
  ).sort((a, b) => a - b);

  // Sheet 1: Samples Overview
  const s1 = makeSheetBuilder();
  s1.setCell(1, 1, `Combined TGA / DTG / d²TG Summary (${valid.length} samples)`, 2);
  s1.setCell(
    2,
    1,
    `Created by Sac-Norad TGA Lab (tga_tool v${TGA_VERSION}). Exploratory phase estimates from temperature ranges only — confirm with FTIR/XRD.`,
    5
  );
  const ovHeaders = [
    '#',
    'Sample',
    'Source File',
    'Mass (mg)',
    'Atmosphere',
    'Heating Rate (°C/min)',
    'T Range (°C)',
    'Regions',
    'Total Stepwise Loss (%)',
    'Anhydrous Basis T (°C)',
    'Anhydrous Factor',
    'Ca(OH)₂ eq. Step (%)',
    'Ca(OH)₂ eq. Tan (%)',
    'CaCO₃ eq. Step (%)',
    'CaCO₃ eq. Tan (%)',
    ...stdLoiTemps.map((T) => `LOI ${T} °C (%)`),
  ];
  s1.setHeaderRow(4, ovHeaders);

  valid.forEach((s, idx) => {
    const r = 5 + idx;
    const anh = computeAnhydrousRescale(s.pr, s.params);
    const totalStep = (s.res || []).reduce((acc, d) => acc + d.step, 0);
    const ch = (s.res || []).find((d) => d.equivalent?.ratioStr === '74/18');
    const cc = (s.res || []).find((d) => d.equivalent?.ratioStr === '100/44');
    const loiRows = computeLoiRows(s.pr, s.params, s.customLoiOverrides || {});
    const loiByT = new Map();
    loiRows.forEach((lr) => {
      if (Number.isFinite(lr.T) && lr.loiPct !== null && !loiByT.has(lr.T)) {
        loiByT.set(lr.T, lr.loiPct);
      }
    });
    const g0 = s.pr.grid[0];
    const g1 = s.pr.grid[s.pr.grid.length - 1];

    s1.setCell(r, 1, idx + 1, 6);
    s1.setCell(r, 2, sampleLabel(s, idx), 6);
    s1.setCell(r, 3, sourceFileLabel(s.meta), 6);
    if (Number.isFinite(s.meta?.mass_mg)) s1.setCell(r, 4, Number(s.meta.mass_mg.toFixed(3)), 8);
    else s1.setCell(r, 4, '—', 6);
    s1.setCell(r, 5, s.user?.atmosphere || s.meta?.gas || '—', 6);
    if (Number.isFinite(s.user?.rate)) s1.setCell(r, 6, s.user.rate, 7);
    else s1.setCell(r, 6, '—', 6);
    s1.setCell(r, 7, `${g0.toFixed(0)}–${g1.toFixed(0)}`, 6);
    s1.setCell(r, 8, (s.res || []).length, 6);
    s1.setCell(r, 9, Number(totalStep.toFixed(3)), 8);
    s1.setCell(r, 10, s.params.anhydrous_T, 7);
    if (Number.isFinite(anh.factor)) s1.setCell(r, 11, Number(anh.factor.toFixed(4)), 9);
    else s1.setCell(r, 11, '—', 6);
    if (ch) {
      s1.setCell(r, 12, Number((ch.step * 74 / 18).toFixed(3)), 8);
      s1.setCell(r, 13, Number((ch.tan * 74 / 18).toFixed(3)), 8);
    } else {
      s1.setCell(r, 12, '—', 6);
      s1.setCell(r, 13, '—', 6);
    }
    if (cc) {
      s1.setCell(r, 14, Number((cc.step * 100 / 44).toFixed(3)), 8);
      s1.setCell(r, 15, Number((cc.tan * 100 / 44).toFixed(3)), 8);
    } else {
      s1.setCell(r, 14, '—', 6);
      s1.setCell(r, 15, '—', 6);
    }
    stdLoiTemps.forEach((T, k) => {
      const val = loiByT.get(T);
      if (Number.isFinite(val)) s1.setCell(r, 16 + k, Number(val.toFixed(3)), 8);
      else s1.setCell(r, 16 + k, '—', 6);
    });
  });

  // Sheet 2: All Regions Comparison
  const s2 = makeSheetBuilder();
  s2.setCell(1, 1, 'All Mass-Loss Regions Across All Samples', 2);
  s2.setHeaderRow(3, [
    '#',
    'Sample',
    'Source File',
    'Region',
    'Type',
    'Onset (°C)',
    'End (°C)',
    'DTG Peak (°C)',
    'Mi (%)',
    'Mf (%)',
    'Stepwise (%)',
    'Tangential (%)',
    'Diff (Tan − Step)',
    'Rel. Diff',
    'Flag',
    'Step / 100 g anhyd.',
    'Tan / 100 g anhyd.',
    'Estimated Assignment',
  ]);
  let r2 = 4;
  valid.forEach((s, idx) => {
    const anh = computeAnhydrousRescale(s.pr, s.params);
    const label = sampleLabel(s, idx);
    (s.res || []).forEach((d) => {
      const rg = d.region;
      s2.setCell(r2, 1, idx + 1, 6);
      s2.setCell(r2, 2, label, 6);
      s2.setCell(r2, 3, sourceFileLabel(s.meta), 6);
      s2.setCell(r2, 4, rg.label, 6);
      s2.setCell(r2, 5, rg.kind === 'event' ? 'DTG event' : 'Broad loss', 6);
      s2.setCell(r2, 6, Number(rg.start.toFixed(1)), 7);
      s2.setCell(r2, 7, Number(rg.end.toFixed(1)), 7);
      s2.setCell(r2, 8, Number(rg.peak.toFixed(1)), 7);
      s2.setCell(r2, 9, Number(d.Mi.toFixed(3)), 8);
      s2.setCell(r2, 10, Number(d.Mf.toFixed(3)), 8);
      s2.setCell(r2, 11, Number(d.step.toFixed(3)), 8);
      s2.setCell(r2, 12, Number(d.tan.toFixed(3)), 8);
      s2.setCell(r2, 13, Number(d.diff.toFixed(3)), 8);
      if (Number.isFinite(d.rel)) s2.setCell(r2, 14, Number(d.rel.toFixed(4)), 12);
      else s2.setCell(r2, 14, '—', 6);
      s2.setCell(r2, 15, d.significant ? 'SIGNIFICANT' : 'within limits', 6);
      if (Number.isFinite(anh.factor)) {
        s2.setCell(r2, 16, Number((d.step * anh.factor).toFixed(3)), 8);
        s2.setCell(r2, 17, Number((d.tan * anh.factor).toFixed(3)), 8);
      } else {
        s2.setCell(r2, 16, '—', 6);
        s2.setCell(r2, 17, '—', 6);
      }
      s2.setCell(r2, 18, d.assignment, 6);
      r2++;
    });
  });
  const s2Cond =
    r2 > 4
      ? `<conditionalFormatting sqref="O4:O${r2 - 1}"><cfRule type="cellIs" dxfId="0" priority="1" operator="equal"><formula>"SIGNIFICANT"</formula></cfRule></conditionalFormatting>`
      : '';

  // Sheet 3: LOI Comparison
  const s3 = makeSheetBuilder();
  s3.setCell(1, 1, 'Loss on Ignition (LOI) Comparison Across Samples', 2);
  s3.setHeaderRow(3, [
    '#',
    'Sample',
    'Label',
    'Temperature (°C)',
    'Mass from TG (%)',
    'Manual Override (%)',
    'Mass Used (%)',
    'LOI (100 − m) (%)',
    'Δ from first LOI (%)',
  ]);
  let r3 = 4;
  valid.forEach((s, idx) => {
    const label = sampleLabel(s, idx);
    const loiRows = computeLoiRows(s.pr, s.params, s.customLoiOverrides || {});
    loiRows.forEach((lr) => {
      if (lr.T === null && lr.override === null) return;
      s3.setCell(r3, 1, idx + 1, 6);
      s3.setCell(r3, 2, label, 6);
      s3.setCell(r3, 3, lr.label, 6);
      if (lr.T !== null) s3.setCell(r3, 4, lr.T, 7);
      else s3.setCell(r3, 4, '—', 6);
      if (lr.outOfRange) s3.setCell(r3, 5, 'out of range', 6);
      else if (lr.massTg !== null) s3.setCell(r3, 5, Number(lr.massTg.toFixed(3)), 8);
      else s3.setCell(r3, 5, '—', 6);
      if (lr.override !== null) s3.setCell(r3, 6, Number(lr.override.toFixed(3)), 16);
      else s3.setCell(r3, 6, '', 6);
      if (lr.massUsed !== null) s3.setCell(r3, 7, Number(lr.massUsed.toFixed(3)), 8);
      else s3.setCell(r3, 7, '—', 6);
      if (lr.loiPct !== null) s3.setCell(r3, 8, Number(lr.loiPct.toFixed(3)), 8);
      else s3.setCell(r3, 8, '—', 6);
      if (lr.lossFromFirst !== null) s3.setCell(r3, 9, Number(lr.lossFromFirst.toFixed(3)), 8);
      else s3.setCell(r3, 9, '—', 6);
      r3++;
    });
  });

  // Sheet 4: Phase Equivalents
  const s4 = makeSheetBuilder();
  s4.setCell(1, 1, 'Estimated Phase Equivalents Across Samples (Unconfirmed — Temperature Range Only)', 2);
  s4.setHeaderRow(3, [
    '#',
    'Sample',
    'Region',
    'Phase Equivalent',
    'DTG Peak (°C)',
    'Stepwise (%)',
    'Tangential (%)',
    'Step / 100 g anhyd.',
    'Tan / 100 g anhyd.',
  ]);
  let r4 = 4;
  valid.forEach((s, idx) => {
    const anh = computeAnhydrousRescale(s.pr, s.params);
    const label = sampleLabel(s, idx);
    (s.res || [])
      .filter((d) => d.equivalent)
      .forEach((d) => {
        const f = d.equivalent.factor;
        s4.setCell(r4, 1, idx + 1, 6);
        s4.setCell(r4, 2, label, 6);
        s4.setCell(r4, 3, d.region.label, 6);
        s4.setCell(r4, 4, d.equivalent.label, 6);
        s4.setCell(r4, 5, Number(d.region.peak.toFixed(1)), 7);
        s4.setCell(r4, 6, Number((d.step * f).toFixed(3)), 8);
        s4.setCell(r4, 7, Number((d.tan * f).toFixed(3)), 8);
        if (Number.isFinite(anh.factor)) {
          s4.setCell(r4, 8, Number((d.step * f * anh.factor).toFixed(3)), 8);
          s4.setCell(r4, 9, Number((d.tan * f * anh.factor).toFixed(3)), 8);
        } else {
          s4.setCell(r4, 8, '—', 6);
          s4.setCell(r4, 9, '—', 6);
        }
        r4++;
      });
  });

  // Sheets 5 & 6: Aligned TG (%) and DTG (%/°C) Curves on a Common 0.5 °C Temperature Grid
  const minT = Math.min(...valid.map((s) => s.pr.grid[0]));
  const maxT = Math.max(...valid.map((s) => s.pr.grid[s.pr.grid.length - 1]));
  const stepT = 0.5;
  const nGrid = Math.min(4000, Math.floor((maxT - minT) / stepT) + 1);

  const s5 = makeSheetBuilder();
  const s6 = makeSheetBuilder();
  s5.setHeaderRow(1, ['Temperature (°C)', ...valid.map((s, i) => `${i + 1}. ${sampleLabel(s, i)} – TG (%)`)]);
  s6.setHeaderRow(1, ['Temperature (°C)', ...valid.map((s, i) => `${i + 1}. ${sampleLabel(s, i)} – DTG (%/°C)`)]);

  for (let k = 0; k < nGrid; k++) {
    const T = Number((minT + k * stepT).toFixed(2));
    const r = k + 2;
    s5.setCell(r, 1, T, 7);
    s6.setCell(r, 1, T, 7);
    for (let j = 0; j < valid.length; j++) {
      const pr = valid[j].pr;
      const wVal = interpAt(pr.grid, pr.Ws, T);
      const dVal = interpAt(pr.grid, pr.dtg, T);
      if (wVal !== null) s5.setCell(r, j + 2, Number(wVal.toFixed(4)), 9);
      if (dVal !== null) s6.setCell(r, j + 2, Number(dVal.toFixed(6)), 11);
    }
  }

  const curveWidths = [16, ...valid.map(() => 20)];
  const sheetList = [
    { name: 'Samples Overview', xml: s1.toXml({ colWidths: [5, 24, 26, 11, 13, 14, 13, 9, 16, 15, 14, 15, 15, 15, 15, ...stdLoiTemps.map(() => 14)], freeze: 'C5' }) },
    { name: 'All Regions', xml: s2.toXml({ colWidths: [5, 22, 24, 9, 12, 11, 11, 12, 11, 11, 13, 13, 13, 11, 14, 15, 15, 48], freeze: 'D4', condFormatXml: s2Cond }) },
    { name: 'LOI Comparison', xml: s3.toXml({ colWidths: [5, 24, 15, 15, 15, 16, 14, 15, 16], freeze: 'C4' }) },
    { name: 'Phase Equivalents', xml: s4.toXml({ colWidths: [5, 24, 9, 34, 13, 13, 13, 16, 16], freeze: 'C4' }) },
    { name: 'TG Curves (Aligned)', xml: s5.toXml({ colWidths: curveWidths, freeze: 'B2' }) },
    { name: 'DTG Curves (Aligned)', xml: s6.toXml({ colWidths: curveWidths, freeze: 'B2' }) },
  ];

  return await assembleWorkbookBlob(sheetList);
}

export function buildTgaResultsCsv(res, anhydrous) {
  const headers = [
    'Region',
    'Type',
    'Onset_C',
    'End_C',
    'DTG_Peak_C',
    'Mi_pct',
    'Mf_pct',
    'Stepwise_loss_pct',
    'Tangential_loss_pct',
    'Diff_pct',
    'Rel_diff_pct',
    'Flag',
    'Stepwise_per_100g_anhydrous',
    'Tangential_per_100g_anhydrous',
    'Estimated_assignment',
  ];
  const csvCell = (v) => `"${String(v ?? '').replace(/"/g, '""')}"`;
  const lines = [headers.join(',')];
  for (const d of res) {
    const r = d.region;
    lines.push(
      [
        r.label,
        r.kind,
        r.start.toFixed(1),
        r.end.toFixed(1),
        r.peak.toFixed(1),
        d.Mi.toFixed(3),
        d.Mf.toFixed(3),
        d.step.toFixed(3),
        d.tan.toFixed(3),
        d.diff.toFixed(3),
        Number.isFinite(d.rel) ? (d.rel * 100).toFixed(1) : '',
        d.significant ? 'SIGNIFICANT' : 'within limits',
        Number.isFinite(anhydrous.factor) ? (d.step * anhydrous.factor).toFixed(3) : '',
        Number.isFinite(anhydrous.factor) ? (d.tan * anhydrous.factor).toFixed(3) : '',
        csvCell(d.assignment),
      ].join(',')
    );
  }
  return new Blob([lines.join('\n')], { type: 'text/csv;charset=utf-8' });
}

export function buildTgaCombinedCsv(samples) {
  const headers = [
    'Sample_Index',
    'Sample_Name',
    'Source_File',
    'Region',
    'Type',
    'Onset_C',
    'End_C',
    'DTG_Peak_C',
    'Mi_pct',
    'Mf_pct',
    'Stepwise_loss_pct',
    'Tangential_loss_pct',
    'Diff_pct',
    'Rel_diff_pct',
    'Flag',
    'Stepwise_per_100g_anhydrous',
    'Tangential_per_100g_anhydrous',
    'Estimated_assignment',
  ];
  const csvCell = (v) => `"${String(v ?? '').replace(/"/g, '""')}"`;
  const lines = [headers.join(',')];
  (samples || []).forEach((s, idx) => {
    if (!s?.pr) return;
    const anh = computeAnhydrousRescale(s.pr, s.params);
    const name = sampleLabel(s, idx);
    const file = sourceFileLabel(s.meta);
    for (const d of s.res || []) {
      const r = d.region;
      lines.push(
        [
          idx + 1,
          csvCell(name),
          csvCell(file),
          r.label,
          r.kind,
          r.start.toFixed(1),
          r.end.toFixed(1),
          r.peak.toFixed(1),
          d.Mi.toFixed(3),
          d.Mf.toFixed(3),
          d.step.toFixed(3),
          d.tan.toFixed(3),
          d.diff.toFixed(3),
          Number.isFinite(d.rel) ? (d.rel * 100).toFixed(1) : '',
          d.significant ? 'SIGNIFICANT' : 'within limits',
          Number.isFinite(anh.factor) ? (d.step * anh.factor).toFixed(3) : '',
          Number.isFinite(anh.factor) ? (d.tan * anh.factor).toFixed(3) : '',
          csvCell(d.assignment),
        ].join(',')
      );
    }
  });
  return new Blob([lines.join('\n')], { type: 'text/csv;charset=utf-8' });
}

export function buildTgaCombinedLoiCsv(samples) {
  const headers = [
    'Sample_Index',
    'Sample_Name',
    'Source_File',
    'Label',
    'Temperature_C',
    'Mass_TG_pct',
    'Manual_Override_pct',
    'Mass_Used_pct',
    'LOI_pct',
    'Delta_From_First_LOI_pct',
  ];
  const csvCell = (v) => `"${String(v ?? '').replace(/"/g, '""')}"`;
  const lines = [headers.join(',')];
  (samples || []).forEach((s, idx) => {
    if (!s?.pr) return;
    const name = sampleLabel(s, idx);
    const file = sourceFileLabel(s.meta);
    const loiRows = computeLoiRows(s.pr, s.params, s.customLoiOverrides || {});
    for (const lr of loiRows) {
      if (lr.T === null && lr.override === null) continue;
      lines.push(
        [
          idx + 1,
          csvCell(name),
          csvCell(file),
          csvCell(lr.label),
          lr.T !== null ? lr.T : '',
          lr.outOfRange ? 'out of range' : lr.massTg !== null ? lr.massTg.toFixed(3) : '',
          lr.override !== null ? lr.override.toFixed(3) : '',
          lr.massUsed !== null ? lr.massUsed.toFixed(3) : '',
          lr.loiPct !== null ? lr.loiPct.toFixed(3) : '',
          lr.lossFromFirst !== null ? lr.lossFromFirst.toFixed(3) : '',
        ].join(',')
      );
    }
  });
  return new Blob([lines.join('\n')], { type: 'text/csv;charset=utf-8' });
}

export async function buildTgaBundleZip({ stem, xlsxBlob, overviewPng, tangentsPng, csvBlob }) {
  const JSZip = await ensureJsZip();
  const zip = new JSZip();
  zip.file(`${stem}_TGA_analysis.xlsx`, xlsxBlob);
  if (overviewPng) zip.file(`${stem}_overview.png`, overviewPng);
  if (tangentsPng) zip.file(`${stem}_tangents.png`, tangentsPng);
  if (csvBlob) zip.file(`${stem}_TGA_summary.csv`, csvBlob);
  return await zip.generateAsync({ type: 'blob', mimeType: 'application/zip' });
}

export async function buildTgaCombinedBundleZip(samples, { exportOverviewPng, exportTangentsPng, onProgress } = {}) {
  const valid = (samples || []).filter((s) => s && s.pr);
  if (!valid.length) throw new Error('No analyzed TGA samples to bundle.');
  const JSZip = await ensureJsZip();
  const zip = new JSZip();

  onProgress?.('Building combined master Excel & CSV summaries…');
  const combinedXlsx = await buildTgaCombinedWorkbookBlob(valid);
  zip.file(`00_TGA_Combined_${valid.length}_samples.xlsx`, combinedXlsx);
  zip.file(`00_TGA_Combined_Regions.csv`, buildTgaCombinedCsv(valid));
  zip.file(`00_TGA_Combined_LOI.csv`, buildTgaCombinedLoiCsv(valid));

  for (let i = 0; i < valid.length; i++) {
    const s = valid[i];
    const num = String(i + 1).padStart(2, '0');
    const stem = exportStemFor(s, `sample_${num}`);
    const folder = `samples/${num}_${stem}`;
    onProgress?.(`Packaging sample ${i + 1}/${valid.length}: ${sampleLabel(s, i)}…`);
    if (s.regs?.length) {
      const xlsxBlob = await buildTgaWorkbookBlob(s.pr, s.params, s.regs, s.res, s.meta, s.user || {});
      zip.file(`${folder}/${stem}_TGA_analysis.xlsx`, xlsxBlob);
      zip.file(`${folder}/${stem}_TGA_summary.csv`, buildTgaResultsCsv(s.res, computeAnhydrousRescale(s.pr, s.params)));
    }
    if (exportOverviewPng) {
      const ov = await exportOverviewPng(s.pr, s.res, `${sampleLabel(s, i)} – TG, DTG, d²TG`);
      if (ov) zip.file(`${folder}/${stem}_overview.png`, ov);
    }
    if (exportTangentsPng) {
      const tg = await exportTangentsPng(s.pr, s.res, `${sampleLabel(s, i)} – Tangential method`);
      if (tg) zip.file(`${folder}/${stem}_tangents.png`, tg);
    }
  }

  onProgress?.('Compressing ZIP archive…');
  return await zip.generateAsync({ type: 'blob', mimeType: 'application/zip' });
}
