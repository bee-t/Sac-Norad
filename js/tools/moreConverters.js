// 5 Additional 100% Browser-Local Converters (Zero New CDN Libraries)
//  1. Markdown (.md) -> Editable Word (.docx), Vector PDF & EPUB
//  2. CSV / TSV / JSON -> Styled Excel (.xlsx) & Vector PDF
//  3. EPUB E-Book <-> Vector PDF / Markdown / Text
//  4. Email (.eml) -> Archive PDF  &  Contacts (.vcf vCard) -> CSV / Excel (.xlsx)
//  5. SVG -> High-DPI PNG / JPG / WebP (1x / 2x / 4x / Custom Width, Batch ZIP)

import {
  downloadBlob,
  ensureJsZip,
  ensurePdfLib,
  formatBytes,
  sanitizeFilename,
  showToast,
  stripExtension,
  trackEvent,
} from '../utils.js';
import {
  blocksToHtmlPreview,
  blocksToMarkdown,
  blocksToPdfBytes,
  blocksToPlainText,
  parseHtmlToBlocks,
} from './officeConverter.js';

function escHtml(s) {
  return String(s ?? '')
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;');
}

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

// =========================================================================
// 1. Markdown (.md) -> Blocks -> Real Word (.docx) & Vector PDF
// =========================================================================
export function parseMarkdownToBlocks(mdText) {
  const lines = String(mdText || '').replace(/\r\n/g, '\n').split('\n');
  const blocks = [];
  let i = 0;

  while (i < lines.length) {
    const line = lines[i];
    const trimmed = line.trim();
    if (!trimmed) {
      i++;
      continue;
    }

    // Fenced code block
    if (trimmed.startsWith('```')) {
      const codeLines = [];
      i++;
      while (i < lines.length && !lines[i].trim().startsWith('```')) {
        codeLines.push(lines[i]);
        i++;
      }
      if (i < lines.length) i++;
      blocks.push({ type: 'code', text: codeLines.join('\n') });
      continue;
    }

    // Horizontal rule
    if (/^(-{3,}|\*{3,}|_{3,})$/.test(trimmed)) {
      blocks.push({ type: 'hr' });
      i++;
      continue;
    }

    // Heading
    const hm = trimmed.match(/^(#{1,4})\s+(.+)$/);
    if (hm) {
      const txt = hm[2].replace(/\s+#+$/, '').trim();
      blocks.push({ type: 'heading', level: hm[1].length, text: txt, md: trimmed });
      i++;
      continue;
    }

    // GFM pipe table
    if (trimmed.includes('|') && i + 1 < lines.length && /^\s*\|?[\s:-]+\|[\s|:-]*$/.test(lines[i + 1])) {
      const splitPipe = (ln) =>
        ln
          .trim()
          .replace(/^\|/, '')
          .replace(/\|$/, '')
          .split('|')
          .map((c) => c.trim());
      const rows = [splitPipe(trimmed)];
      i += 2; // skip header + separator
      while (i < lines.length && lines[i].trim().includes('|')) {
        rows.push(splitPipe(lines[i]));
        i++;
      }
      blocks.push({ type: 'table', rows });
      continue;
    }

    // List item
    const lm = trimmed.match(/^([-*+]|\d+\.)\s+(.+)$/);
    if (lm) {
      blocks.push({ type: 'list', text: lm[2].trim(), md: trimmed });
      i++;
      continue;
    }

    // Blockquote
    if (trimmed.startsWith('>')) {
      const q = [];
      while (i < lines.length && lines[i].trim().startsWith('>')) {
        q.push(lines[i].trim().replace(/^>\s?/, ''));
        i++;
      }
      blocks.push({ type: 'paragraph', text: q.join(' '), md: q.join(' '), quote: true });
      continue;
    }

    // Paragraph (join contiguous non-structural lines)
    const pLines = [trimmed];
    i++;
    while (
      i < lines.length &&
      lines[i].trim() &&
      !/^(#{1,4}\s|```|[-*+]\s|\d+\.\s|>|---|___|\*\*\*)/.test(lines[i].trim())
    ) {
      if (lines[i].includes('|') && i + 1 < lines.length && /^\s*\|?[\s:-]+\|/.test(lines[i + 1])) break;
      pLines.push(lines[i].trim());
      i++;
    }
    const joined = pLines.join(' ');
    blocks.push({ type: 'paragraph', text: joined.replace(/\*\*(.+?)\*\*/g, '$1').replace(/\*(.+?)\*/g, '$1').replace(/`(.+?)`/g, '$1'), md: joined });
  }

  return blocks;
}

function inlineMdToDocxRuns(raw) {
  const s = String(raw || '');
  const parts = [];
  const re = /(\*\*\*[^*]+\*\*\*|\*\*[^*]+\*\*|\*[^*]+\*|`[^`]+`)/g;
  let last = 0;
  let m;
  while ((m = re.exec(s)) !== null) {
    if (m.index > last) {
      parts.push(`<w:r><w:t xml:space="preserve">${escXml(s.slice(last, m.index))}</w:t></w:r>`);
    }
    const tok = m[0];
    if (tok.startsWith('***')) {
      parts.push(`<w:r><w:rPr><w:b/><w:i/></w:rPr><w:t xml:space="preserve">${escXml(tok.slice(3, -3))}</w:t></w:r>`);
    } else if (tok.startsWith('**')) {
      parts.push(`<w:r><w:rPr><w:b/></w:rPr><w:t xml:space="preserve">${escXml(tok.slice(2, -2))}</w:t></w:r>`);
    } else if (tok.startsWith('*')) {
      parts.push(`<w:r><w:rPr><w:i/></w:rPr><w:t xml:space="preserve">${escXml(tok.slice(1, -1))}</w:t></w:r>`);
    } else if (tok.startsWith('`')) {
      parts.push(`<w:r><w:rPr><w:rFonts w:ascii="Consolas" w:hAnsi="Consolas"/><w:shd w:val="clear" w:fill="F1F5F9"/></w:rPr><w:t xml:space="preserve">${escXml(tok.slice(1, -1))}</w:t></w:r>`);
    }
    last = m.index + tok.length;
  }
  if (last < s.length) {
    parts.push(`<w:r><w:t xml:space="preserve">${escXml(s.slice(last))}</w:t></w:r>`);
  }
  return parts.join('') || '<w:r><w:t></w:t></w:r>';
}

export async function blocksToDocxBlob(blocks, title = 'Document') {
  const JSZip = await ensureJsZip();
  const zip = new JSZip();

  const bodyParts = [];
  for (const b of blocks) {
    if (b.type === 'heading') {
      const styleId = `Heading${Math.min(3, Math.max(1, b.level || 1))}`;
      bodyParts.push(`<w:p><w:pPr><w:pStyle w:val="${styleId}"/></w:pPr><w:r><w:t xml:space="preserve">${escXml(b.text)}</w:t></w:r></w:p>`);
    } else if (b.type === 'list') {
      const inner = b.md ? b.md.replace(/^([-*+]|\d+\.)\s+/, '') : b.text;
      bodyParts.push(`<w:p><w:pPr><w:ind w:left="420"/></w:pPr><w:r><w:t xml:space="preserve">• </w:t></w:r>${inlineMdToDocxRuns(inner)}</w:p>`);
    } else if (b.type === 'code') {
      const codeLines = String(b.text || '').split('\n');
      for (const cl of codeLines) {
        bodyParts.push(
          `<w:p><w:pPr><w:shd w:val="clear" w:fill="F1F5F9"/><w:ind w:left="240"/></w:pPr><w:r><w:rPr><w:rFonts w:ascii="Consolas" w:hAnsi="Consolas"/><w:sz w:val="19"/></w:rPr><w:t xml:space="preserve">${escXml(cl)}</w:t></w:r></w:p>`
        );
      }
    } else if (b.type === 'hr') {
      bodyParts.push('<w:p><w:pPr><w:pBdr><w:bottom w:val="single" w:sz="6" w:space="1" w:color="CBD5E1"/></w:pBdr></w:pPr></w:p>');
    } else if (b.type === 'table' && b.rows?.length) {
      const trXml = b.rows
        .map((row, rIdx) => {
          const tcXml = row
            .map((cell) => {
              const fill = rIdx === 0 ? '<w:shd w:val="clear" w:fill="1F3864"/>' : rIdx % 2 === 1 ? '<w:shd w:val="clear" w:fill="F8FAFC"/>' : '';
              const rPr = rIdx === 0 ? '<w:rPr><w:b/><w:color w:val="FFFFFF"/></w:rPr>' : '';
              return `<w:tc><w:tcPr>${fill}<w:tcBorders><w:top w:val="single" w:sz="4" w:color="CBD5E1"/><w:bottom w:val="single" w:sz="4" w:color="CBD5E1"/><w:left w:val="single" w:sz="4" w:color="CBD5E1"/><w:right w:val="single" w:sz="4" w:color="CBD5E1"/></w:tcBorders></w:tcPr><w:p><w:r>${rPr}<w:t xml:space="preserve">${escXml(cell)}</w:t></w:r></w:p></w:tc>`;
            })
            .join('');
          return `<w:tr>${tcXml}</w:tr>`;
        })
        .join('');
      bodyParts.push(`<w:tbl><w:tblPr><w:tblW w:w="9000" w:type="dxa"/></w:tblPr>${trXml}</w:tbl>`);
    } else if (b.type === 'paragraph') {
      bodyParts.push(`<w:p>${inlineMdToDocxRuns(b.md || b.text)}</w:p>`);
    }
  }

  zip.file(
    '[Content_Types].xml',
    '<?xml version="1.0" encoding="UTF-8" standalone="yes"?>' +
      '<Types xmlns="http://schemas.openxmlformats.org/package/2006/content-types">' +
      '<Default Extension="rels" ContentType="application/vnd.openxmlformats-package.relationships+xml"/>' +
      '<Default Extension="xml" ContentType="application/xml"/>' +
      '<Override PartName="/word/document.xml" ContentType="application/vnd.openxmlformats-officedocument.wordprocessingml.document.main+xml"/>' +
      '<Override PartName="/word/styles.xml" ContentType="application/vnd.openxmlformats-officedocument.wordprocessingml.styles+xml"/>' +
      '</Types>'
  );
  zip.file(
    '_rels/.rels',
    '<?xml version="1.0" encoding="UTF-8" standalone="yes"?>' +
      '<Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships">' +
      '<Relationship Id="rId1" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/officeDocument" Target="word/document.xml"/>' +
      '</Relationships>'
  );
  zip.file(
    'word/_rels/document.xml.rels',
    '<?xml version="1.0" encoding="UTF-8" standalone="yes"?>' +
      '<Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships">' +
      '<Relationship Id="rId1" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/styles" Target="styles.xml"/>' +
      '</Relationships>'
  );
  zip.file(
    'word/styles.xml',
    '<?xml version="1.0" encoding="UTF-8" standalone="yes"?>' +
      '<w:styles xmlns:w="http://schemas.openxmlformats.org/wordprocessingml/2006/main">' +
      '<w:style w:type="paragraph" w:default="1" w:styleId="Normal"><w:name w:val="Normal"/><w:pPr><w:spacing w:after="140"/></w:pPr><w:rPr><w:rFonts w:ascii="Calibri" w:hAnsi="Calibri"/><w:sz w:val="22"/></w:rPr></w:style>' +
      '<w:style w:type="paragraph" w:styleId="Heading1"><w:name w:val="heading 1"/><w:basedOn w:val="Normal"/><w:pPr><w:spacing w:before="240" w:after="120"/></w:pPr><w:rPr><w:b/><w:color w:val="1F3864"/><w:sz w:val="34"/></w:rPr></w:style>' +
      '<w:style w:type="paragraph" w:styleId="Heading2"><w:name w:val="heading 2"/><w:basedOn w:val="Normal"/><w:pPr><w:spacing w:before="200" w:after="100"/></w:pPr><w:rPr><w:b/><w:color w:val="1F3864"/><w:sz w:val="28"/></w:rPr></w:style>' +
      '<w:style w:type="paragraph" w:styleId="Heading3"><w:name w:val="heading 3"/><w:basedOn w:val="Normal"/><w:pPr><w:spacing w:before="160" w:after="80"/></w:pPr><w:rPr><w:b/><w:color w:val="334155"/><w:sz w:val="24"/></w:rPr></w:style>' +
      '</w:styles>'
  );
  zip.file(
    'word/document.xml',
    '<?xml version="1.0" encoding="UTF-8" standalone="yes"?>' +
      `<w:document xmlns:w="http://schemas.openxmlformats.org/wordprocessingml/2006/main"><w:body>${bodyParts.join('')}<w:sectPr/></w:body></w:document>`
  );

  return await zip.generateAsync({
    type: 'blob',
    mimeType: 'application/vnd.openxmlformats-officedocument.wordprocessingml.document',
  });
}

// =========================================================================
// 2. CSV / TSV / JSON -> Styled Multi-Sheet Excel (.xlsx)
// =========================================================================
function parseCsvRows(text) {
  const lines = String(text || '').replace(/^\uFEFF/, '').split(/\r?\n/).filter((l) => l.trim().length > 0);
  if (!lines.length) return [];
  const sample = lines.slice(0, 10).join('\n');
  const sep = [
    ['\t', (sample.match(/\t/g) || []).length],
    [';', (sample.match(/;/g) || []).length],
    [',', (sample.match(/,/g) || []).length],
  ].sort((a, b) => b[1] - a[1])[0][0];

  return lines.map((line) => {
    if (sep !== ',') return line.split(sep).map((c) => c.trim().replace(/^"|"$/g, ''));
    const cols = [];
    let cur = '';
    let inQ = false;
    for (let i = 0; i < line.length; i++) {
      const ch = line[i];
      if (ch === '"') {
        if (inQ && line[i + 1] === '"') { cur += '"'; i++; }
        else inQ = !inQ;
      } else if (ch === ',' && !inQ) {
        cols.push(cur.trim());
        cur = '';
      } else cur += ch;
    }
    cols.push(cur.trim());
    return cols;
  });
}

function arrayOfObjectsToRows(arr) {
  if (!arr.length) return [];
  if (Array.isArray(arr[0])) return arr.map((r) => r.map((v) => (v === null || v === undefined ? '' : String(v))));
  const keySet = new Set();
  arr.forEach((item) => {
    if (item && typeof item === 'object') Object.keys(item).forEach((k) => keySet.add(k));
  });
  const keys = Array.from(keySet);
  const rows = [keys];
  for (const item of arr) {
    rows.push(
      keys.map((k) => {
        const v = item?.[k];
        if (v === null || v === undefined) return '';
        return typeof v === 'object' ? JSON.stringify(v) : String(v);
      })
    );
  }
  return rows;
}

export function parseDataTextToSheets(text, defaultName = 'Data') {
  const trimmed = String(text || '').trim();
  if (!trimmed) return [];
  if (trimmed.startsWith('[') || trimmed.startsWith('{')) {
    try {
      const parsed = JSON.parse(trimmed);
      if (Array.isArray(parsed)) {
        return [{ name: defaultName.slice(0, 31), rows: arrayOfObjectsToRows(parsed) }];
      }
      if (parsed && typeof parsed === 'object') {
        const sheets = [];
        for (const [k, v] of Object.entries(parsed)) {
          if (Array.isArray(v) && v.length) {
            sheets.push({ name: k.replace(/[\\/*?:[\]]/g, '_').slice(0, 31) || 'Sheet', rows: arrayOfObjectsToRows(v) });
          }
        }
        if (sheets.length) return sheets;
        return [{ name: defaultName.slice(0, 31), rows: [['Key', 'Value'], ...Object.entries(parsed).map(([k, v]) => [k, typeof v === 'object' ? JSON.stringify(v) : String(v ?? '')])] }];
      }
    } catch {
      // fall through to CSV parser
    }
  }
  const rows = parseCsvRows(trimmed);
  return rows.length ? [{ name: defaultName.slice(0, 31), rows }] : [];
}

export async function tablesToStyledXlsxBlob(sheets) {
  const JSZip = await ensureJsZip();
  const zip = new JSZip();

  const built = sheets
    .filter((s) => s.rows && s.rows.length)
    .map((s, idx) => {
      const safeName = (s.name || `Sheet ${idx + 1}`).replace(/[\\/*?:[\]]/g, '_').slice(0, 31);
      const maxCols = Math.max(1, ...s.rows.map((r) => r.length));
      const maxRows = s.rows.length;
      const colWidths = Array.from({ length: maxCols }, (_, c) => {
        let best = 10;
        for (let r = 0; r < Math.min(maxRows, 200); r++) {
          const len = String(s.rows[r]?.[c] ?? '').length;
          if (len > best) best = len;
        }
        return Math.min(46, best + 3);
      });
      const colsXml = colWidths.map((w, i) => `<col min="${i + 1}" max="${i + 1}" width="${w}" customWidth="1"/>`).join('');
      const rowsXml = s.rows
        .map((row, rIdx) => {
          const rNum = rIdx + 1;
          const cells = row
            .map((val, cIdx) => {
              const ref = `${colLetter(cIdx + 1)}${rNum}`;
              const str = String(val ?? '').trim();
              if (!str) return '';
              const st = rIdx === 0 ? ' s="1"' : rIdx % 2 === 1 ? ' s="2"' : '';
              if (rIdx > 0 && /^-?\d+(\.\d+)?$/.test(str) && !/^0\d+/.test(str) && str.length < 15) {
                return `<c r="${ref}"${st}><v>${Number(str)}</v></c>`;
              }
              return `<c r="${ref}" t="inlineStr"${st}><is><t xml:space="preserve">${escXml(str)}</t></is></c>`;
            })
            .join('');
          return `<row r="${rNum}">${cells}</row>`;
        })
        .join('');

      const xml =
        '<?xml version="1.0" encoding="UTF-8" standalone="yes"?>' +
        '<worksheet xmlns="http://schemas.openxmlformats.org/spreadsheetml/2006/main">' +
        `<dimension ref="A1:${colLetter(maxCols)}${maxRows}"/>` +
        '<sheetViews><sheetView workbookViewId="0"><pane ySplit="1" topLeftCell="A2" activePane="bottomLeft" state="frozen"/></sheetView></sheetViews>' +
        `<cols>${colsXml}</cols><sheetData>${rowsXml}</sheetData>` +
        `<autoFilter ref="A1:${colLetter(maxCols)}${maxRows}"/></worksheet>`;
      return { name: safeName, xml };
    });

  zip.file(
    '[Content_Types].xml',
    '<?xml version="1.0" encoding="UTF-8" standalone="yes"?>' +
      '<Types xmlns="http://schemas.openxmlformats.org/package/2006/content-types">' +
      '<Default Extension="rels" ContentType="application/vnd.openxmlformats-package.relationships+xml"/>' +
      '<Default Extension="xml" ContentType="application/xml"/>' +
      '<Override PartName="/xl/workbook.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.sheet.main+xml"/>' +
      '<Override PartName="/xl/styles.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.styles+xml"/>' +
      built.map((_, i) => `<Override PartName="/xl/worksheets/sheet${i + 1}.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.worksheet+xml"/>`).join('') +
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
      built.map((s, i) => `<sheet name="${escXml(s.name)}" sheetId="${i + 1}" r:id="rId${i + 1}"/>`).join('') +
      '</sheets></workbook>'
  );
  zip.file(
    'xl/_rels/workbook.xml.rels',
    '<?xml version="1.0" encoding="UTF-8" standalone="yes"?>' +
      '<Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships">' +
      built.map((_, i) => `<Relationship Id="rId${i + 1}" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/worksheet" Target="worksheets/sheet${i + 1}.xml"/>`).join('') +
      `<Relationship Id="rId${built.length + 1}" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/styles" Target="styles.xml"/>` +
      '</Relationships>'
  );
  zip.file(
    'xl/styles.xml',
    '<?xml version="1.0" encoding="UTF-8" standalone="yes"?>' +
      '<styleSheet xmlns="http://schemas.openxmlformats.org/spreadsheetml/2006/main">' +
      '<fonts count="2"><font><sz val="10"/><name val="Arial"/></font><font><b/><sz val="10"/><color rgb="FFFFFFFF"/><name val="Arial"/></font></fonts>' +
      '<fills count="4"><fill><patternFill patternType="none"/></fill><fill><patternFill patternType="gray125"/></fill><fill><patternFill patternType="solid"><fgColor rgb="FF1F3864"/><bgColor indexed="64"/></patternFill></fill><fill><patternFill patternType="solid"><fgColor rgb="FFF6F8FB"/><bgColor indexed="64"/></patternFill></fill></fills>' +
      '<borders count="1"><border><left/><right/><top/><bottom/><diagonal/></border></borders>' +
      '<cellStyleXfs count="1"><xf numFmtId="0" fontId="0" fillId="0" borderId="0"/></cellStyleXfs>' +
      '<cellXfs count="3"><xf numFmtId="0" fontId="0" fillId="0" borderId="0" xfId="0"/><xf numFmtId="0" fontId="1" fillId="2" borderId="0" xfId="0" applyFont="1" applyFill="1"/><xf numFmtId="0" fontId="0" fillId="3" borderId="0" xfId="0" applyFill="1"/></cellXfs>' +
      '</styleSheet>'
  );
  built.forEach((s, i) => zip.file(`xl/worksheets/sheet${i + 1}.xml`, s.xml));

  return await zip.generateAsync({
    type: 'blob',
    mimeType: 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet',
  });
}

// =========================================================================
// 3. EPUB E-Book <-> Blocks / PDF / Markdown / Text
// =========================================================================
export async function parseEpubToBlocks(file) {
  const JSZip = await ensureJsZip();
  const zip = await JSZip.loadAsync(new Uint8Array(await file.arrayBuffer()));
  const parser = new DOMParser();

  let opfPath = null;
  const contFile = zip.file('META-INF/container.xml');
  if (contFile) {
    const contXml = parser.parseFromString(await contFile.async('string'), 'application/xml');
    opfPath = contXml.getElementsByTagName('rootfile')[0]?.getAttribute('full-path') || null;
  }
  if (!opfPath) {
    opfPath = Object.keys(zip.files).find((k) => k.toLowerCase().endsWith('.opf')) || null;
  }

  let chapterPaths = [];
  let title = stripExtension(file.name || 'ebook');

  if (opfPath && zip.file(opfPath)) {
    const opfXml = parser.parseFromString(await zip.file(opfPath).async('string'), 'application/xml');
    const dcTitle = opfXml.getElementsByTagNameNS('*', 'title')[0]?.textContent?.trim();
    if (dcTitle) title = dcTitle;
    const baseDir = opfPath.includes('/') ? opfPath.slice(0, opfPath.lastIndexOf('/') + 1) : '';
    const manifest = new Map();
    const items = opfXml.getElementsByTagNameNS('*', 'item');
    for (let i = 0; i < items.length; i++) {
      manifest.set(items[i].getAttribute('id'), items[i].getAttribute('href'));
    }
    const itemrefs = opfXml.getElementsByTagNameNS('*', 'itemref');
    for (let i = 0; i < itemrefs.length; i++) {
      const href = manifest.get(itemrefs[i].getAttribute('idref'));
      if (href) chapterPaths.push(decodeURIComponent(baseDir + href));
    }
  }

  if (!chapterPaths.length) {
    chapterPaths = Object.keys(zip.files)
      .filter((k) => /\.(xhtml|html|htm)$/i.test(k) && !/nav\.xhtml$/i.test(k))
      .sort();
  }

  const allBlocks = [];
  for (const path of chapterPaths) {
    const entry = zip.file(path);
    if (!entry) continue;
    const html = await entry.async('string');
    const chBlocks = parseHtmlToBlocks(html);
    if (chBlocks.length) {
      if (allBlocks.length) allBlocks.push({ type: 'hr' });
      allBlocks.push(...chBlocks);
    }
  }
  return { title, chapterCount: chapterPaths.length, blocks: allBlocks };
}

export async function blocksToEpubBlob(blocks, opts = {}) {
  const { title = 'Sac-Norad E-Book', author = 'Sac-Norad Author' } = opts;
  const JSZip = await ensureJsZip();
  const zip = new JSZip();

  // Split blocks into chapters whenever a level-1 heading starts
  const chapters = [];
  let cur = { title, items: [] };
  for (const b of blocks) {
    if (b.type === 'heading' && b.level === 1 && cur.items.length) {
      chapters.push(cur);
      cur = { title: b.text || `Chapter ${chapters.length + 1}`, items: [b] };
    } else {
      if (b.type === 'heading' && b.level === 1 && !cur.items.length) cur.title = b.text;
      cur.items.push(b);
    }
  }
  if (cur.items.length) chapters.push(cur);
  if (!chapters.length) chapters.push({ title, items: [{ type: 'paragraph', text: 'Empty book' }] });

  // Uncompressed mimetype required by EPUB spec
  zip.file('mimetype', 'application/epub+zip', { compression: 'STORE' });
  zip.file(
    'META-INF/container.xml',
    '<?xml version="1.0" encoding="UTF-8"?>' +
      '<container version="1.0" xmlns="urn:oasis:names:tc:opendocument:xmlns:container">' +
      '<rootfiles><rootfile full-path="OEBPS/content.opf" media-type="application/oebps-package+xml"/></rootfiles></container>'
  );

  const uid = `urn:uuid:sac-norad-${Date.now()}`;
  const manifestItems = chapters
    .map((_, i) => `<item id="ch${i + 1}" href="ch${i + 1}.xhtml" media-type="application/xhtml+xml"/>`)
    .join('');
  const spineItems = chapters.map((_, i) => `<itemref idref="ch${i + 1}"/>`).join('');

  zip.file(
    'OEBPS/content.opf',
    '<?xml version="1.0" encoding="UTF-8"?>' +
      '<package xmlns="http://www.idpf.org/2007/opf" version="3.0" unique-identifier="uid">' +
      '<metadata xmlns:dc="http://purl.org/dc/elements/1.1/">' +
      `<dc:identifier id="uid">${uid}</dc:identifier>` +
      `<dc:title>${escXml(title)}</dc:title>` +
      `<dc:creator>${escXml(author)}</dc:creator>` +
      '<dc:language>en</dc:language>' +
      `<meta property="dcterms:modified">${new Date().toISOString().replace(/\.\d+Z$/, 'Z')}</meta>` +
      '</metadata>' +
      `<manifest><item id="nav" href="nav.xhtml" media-type="application/xhtml+xml" properties="nav"/>${manifestItems}</manifest>` +
      `<spine>${spineItems}</spine></package>`
  );

  const navLis = chapters.map((c, i) => `<li><a href="ch${i + 1}.xhtml">${escXml(c.title)}</a></li>`).join('');
  zip.file(
    'OEBPS/nav.xhtml',
    '<?xml version="1.0" encoding="UTF-8"?>' +
      '<!DOCTYPE html><html xmlns="http://www.w3.org/1999/xhtml" xmlns:epub="http://www.idpf.org/2007/ops">' +
      `<head><title>${escXml(title)}</title></head><body><nav epub:type="toc"><h1>Contents</h1><ol>${navLis}</ol></nav></body></html>`
  );

  chapters.forEach((ch, i) => {
    const xhtmlBody = ch.items
      .map((b) => {
        if (b.type === 'heading') return `<h${Math.min(4, b.level)}>${escXml(b.text)}</h${Math.min(4, b.level)}>`;
        if (b.type === 'list') return `<p>• ${escXml(b.text)}</p>`;
        if (b.type === 'code') return `<pre>${escXml(b.text)}</pre>`;
        if (b.type === 'hr') return '<hr/>';
        if (b.type === 'table' && b.rows?.length) {
          return `<table>${b.rows.map((r) => `<tr>${r.map((c) => `<td>${escXml(c)}</td>`).join('')}</tr>`).join('')}</table>`;
        }
        return `<p>${escXml(b.text || '')}</p>`;
      })
      .join('\n');
    zip.file(
      `OEBPS/ch${i + 1}.xhtml`,
      '<?xml version="1.0" encoding="UTF-8"?>' +
        '<!DOCTYPE html><html xmlns="http://www.w3.org/1999/xhtml">' +
        `<head><title>${escXml(ch.title)}</title><style>body{font-family:Georgia,serif;line-height:1.6;}table{border-collapse:collapse;width:100%;}td{border:1px solid #ccc;padding:4px 6px;}</style></head>` +
        `<body>${xhtmlBody}</body></html>`
    );
  });

  return await zip.generateAsync({ type: 'blob', mimeType: 'application/epub+zip' });
}

// =========================================================================
// 4. Email (.eml) -> Archive PDF  &  Contacts (.vcf vCard) -> CSV / XLSX
// =========================================================================
function decodeQuotedPrintable(str) {
  const unfolded = String(str || '').replace(/=\r?\n/g, '');
  const bytes = [];
  for (let i = 0; i < unfolded.length; i++) {
    if (unfolded[i] === '=' && /^[0-9A-Fa-f]{2}$/.test(unfolded.slice(i + 1, i + 3))) {
      bytes.push(parseInt(unfolded.slice(i + 1, i + 3), 16));
      i += 2;
    } else {
      bytes.push(unfolded.charCodeAt(i) & 0xff);
    }
  }
  try {
    return new TextDecoder('utf-8').decode(new Uint8Array(bytes));
  } catch {
    return unfolded;
  }
}

function decodeRfc2047(val) {
  return String(val || '').replace(/=\?([^?]+)\?([BQ])\?([^?]+)\?=/gi, (_, _cs, enc, data) => {
    try {
      if (enc.toUpperCase() === 'B') {
        const bin = atob(data);
        return new TextDecoder('utf-8').decode(Uint8Array.from(bin, (c) => c.charCodeAt(0)));
      }
      return decodeQuotedPrintable(data.replace(/_/g, ' '));
    } catch {
      return data;
    }
  });
}

export function parseEmlText(rawText) {
  const norm = String(rawText || '').replace(/\r\n/g, '\n');
  const splitIdx = norm.indexOf('\n\n');
  const headerPart = splitIdx >= 0 ? norm.slice(0, splitIdx) : norm;
  const bodyPart = splitIdx >= 0 ? norm.slice(splitIdx + 2) : '';

  // Unfold RFC-2822 folded header lines
  const unfolded = headerPart.replace(/\n[ \t]+/g, ' ');
  const headers = {};
  for (const line of unfolded.split('\n')) {
    const colon = line.indexOf(':');
    if (colon <= 0) continue;
    const k = line.slice(0, colon).trim().toLowerCase();
    const v = decodeRfc2047(line.slice(colon + 1).trim());
    if (!headers[k]) headers[k] = v;
  }

  const ct = headers['content-type'] || '';
  const bMatch = ct.match(/boundary="?([^";\s]+)"?/i);
  let plainBody = '';
  let htmlBody = '';
  const attachments = [];

  const decodePartBody = (partHeaders, content) => {
    const cte = (partHeaders['content-transfer-encoding'] || '').toLowerCase();
    if (cte.includes('base64')) {
      try {
        const bin = atob(content.replace(/\s+/g, ''));
        return new TextDecoder('utf-8').decode(Uint8Array.from(bin, (c) => c.charCodeAt(0)));
      } catch {
        return content;
      }
    }
    if (cte.includes('quoted-printable')) return decodeQuotedPrintable(content);
    return content;
  };

  if (bMatch) {
    const parts = bodyPart.split(`--${bMatch[1]}`);
    for (const part of parts.slice(1)) {
      if (part.trim().startsWith('--')) break;
      const pSplit = part.indexOf('\n\n');
      if (pSplit < 0) continue;
      const pHdrStr = part.slice(0, pSplit).replace(/\n[ \t]+/g, ' ');
      const pBody = part.slice(pSplit + 2).trim();
      const pHdr = {};
      for (const ln of pHdrStr.split('\n')) {
        const ci = ln.indexOf(':');
        if (ci > 0) pHdr[ln.slice(0, ci).trim().toLowerCase()] = decodeRfc2047(ln.slice(ci + 1).trim());
      }
      const pCt = (pHdr['content-type'] || '').toLowerCase();
      const pDisp = pHdr['content-disposition'] || '';
      const fnMatch = (pDisp + ' ' + (pHdr['content-type'] || '')).match(/(?:filename|name)="?([^";\n]+)"?/i);
      if (pDisp.toLowerCase().includes('attachment') || (fnMatch && !pCt.startsWith('text/'))) {
        attachments.push(fnMatch ? fnMatch[1].trim() : 'attachment');
      } else if (pCt.includes('text/plain') && !plainBody) {
        plainBody = decodePartBody(pHdr, pBody);
      } else if (pCt.includes('text/html') && !htmlBody) {
        htmlBody = decodePartBody(pHdr, pBody);
      }
    }
  } else {
    const decoded = decodePartBody(headers, bodyPart);
    if (ct.toLowerCase().includes('text/html')) htmlBody = decoded;
    else plainBody = decoded;
  }

  let bodyBlocks = [];
  if (plainBody.trim()) {
    bodyBlocks = plainBody
      .trim()
      .split(/\n{2,}/)
      .map((p) => ({ type: 'paragraph', text: p.replace(/\n/g, ' ').trim() }))
      .filter((b) => b.text);
  } else if (htmlBody.trim()) {
    bodyBlocks = parseHtmlToBlocks(htmlBody);
  }

  return {
    subject: headers.subject || '(No Subject)',
    from: headers.from || '—',
    to: headers.to || '—',
    cc: headers.cc || '',
    date: headers.date || '—',
    attachments,
    bodyBlocks,
  };
}

export async function emlToPdfBytes(eml) {
  const blocks = [
    { type: 'heading', level: 1, text: eml.subject },
    {
      type: 'table',
      rows: [
        ['Field', 'Value'],
        ['From', eml.from],
        ['To', eml.to],
        ...(eml.cc ? [['Cc', eml.cc]] : []),
        ['Date', eml.date],
        ...(eml.attachments.length ? [['Attachments', eml.attachments.join(', ')]] : []),
      ],
    },
    { type: 'hr' },
    ...eml.bodyBlocks,
  ];
  return await blocksToPdfBytes(blocks, { docTitle: eml.subject });
}

export function parseVcfText(rawText) {
  // Unfold vCard folded lines (CRLF + space/tab)
  const unfolded = String(rawText || '').replace(/\r\n/g, '\n').replace(/\n[ \t]/g, '');
  const cards = unfolded.split(/BEGIN:VCARD/i).slice(1);
  const rows = [['Full Name', 'Organization', 'Title', 'Phone', 'Email', 'Address', 'Website', 'Notes']];

  for (const card of cards) {
    const rec = { fn: '', org: '', title: '', tel: [], email: [], adr: '', url: '', note: '' };
    for (const line of card.split('\n')) {
      const trimmed = line.trim();
      if (!trimmed || /^END:VCARD/i.test(trimmed)) continue;
      const ci = trimmed.indexOf(':');
      if (ci <= 0) continue;
      const left = trimmed.slice(0, ci).toUpperCase();
      let val = trimmed.slice(ci + 1).trim();
      if (left.includes('QUOTED-PRINTABLE')) val = decodeQuotedPrintable(val);
      val = val.replace(/\\n/g, ' ').replace(/\\,/g, ',').replace(/\\;/g, ';');
      const prop = left.split(';')[0];

      if (prop === 'FN') rec.fn = val;
      else if (prop === 'N' && !rec.fn) rec.fn = val.split(';').filter(Boolean).reverse().join(' ');
      else if (prop === 'ORG') rec.org = val.replace(/;+/g, ' ').trim();
      else if (prop === 'TITLE') rec.title = val;
      else if (prop === 'TEL') rec.tel.push(val);
      else if (prop === 'EMAIL') rec.email.push(val);
      else if (prop === 'ADR' && !rec.adr) rec.adr = val.split(';').filter(Boolean).join(', ');
      else if (prop === 'URL' && !rec.url) rec.url = val;
      else if (prop === 'NOTE' && !rec.note) rec.note = val;
    }
    if (rec.fn || rec.tel.length || rec.email.length) {
      rows.push([
        rec.fn,
        rec.org,
        rec.title,
        rec.tel.join(' / '),
        rec.email.join(' / '),
        rec.adr,
        rec.url,
        rec.note,
      ]);
    }
  }
  return rows;
}

// =========================================================================
// 5. SVG -> High-DPI PNG / JPG / WebP Rasterizer (1x / 2x / 4x / Custom Width)
// =========================================================================
export async function rasterizeSvgText(svgText, opts = {}) {
  const { scale = 2, customWidth = 0, format = 'image/png', bg = 'transparent', quality = 0.92 } = opts;
  const parser = new DOMParser();
  const doc = parser.parseFromString(svgText, 'image/svg+xml');
  const svgEl = doc.documentElement;
  if (!svgEl || svgEl.tagName.toLowerCase() !== 'svg') {
    throw new Error('Invalid SVG markup');
  }

  let baseW = parseFloat(svgEl.getAttribute('width')) || 0;
  let baseH = parseFloat(svgEl.getAttribute('height')) || 0;
  const vb = (svgEl.getAttribute('viewBox') || '').trim().split(/[\s,]+/).map(Number);
  if ((!baseW || !baseH) && vb.length === 4 && vb[2] > 0 && vb[3] > 0) {
    baseW = vb[2];
    baseH = vb[3];
  }
  if (!baseW || !baseH) {
    baseW = 800;
    baseH = 600;
  }

  const outW = customWidth > 0 ? Math.min(8192, Math.round(customWidth)) : Math.min(8192, Math.round(baseW * scale));
  const outH = Math.max(1, Math.round((outW / baseW) * baseH));

  // Ensure explicit xmlns & dimensions so browser Image() loads cleanly
  svgEl.setAttribute('xmlns', 'http://www.w3.org/2000/svg');
  svgEl.setAttribute('width', String(outW));
  svgEl.setAttribute('height', String(outH));
  const serialized = new XMLSerializer().serializeToString(svgEl);

  const svgBlob = new Blob([serialized], { type: 'image/svg+xml;charset=utf-8' });
  const url = URL.createObjectURL(svgBlob);
  try {
    const img = await new Promise((resolve, reject) => {
      const im = new Image();
      im.onload = () => resolve(im);
      im.onerror = () => reject(new Error('Browser could not rasterize SVG'));
      im.src = url;
    });
    const canvas = document.createElement('canvas');
    canvas.width = outW;
    canvas.height = outH;
    const ctx = canvas.getContext('2d');
    if (bg !== 'transparent' || format === 'image/jpeg') {
      ctx.fillStyle = bg === 'transparent' ? '#ffffff' : bg;
      ctx.fillRect(0, 0, outW, outH);
    }
    ctx.drawImage(img, 0, 0, outW, outH);
    const blob = await new Promise((resolve) => canvas.toBlob(resolve, format, quality));
    return { blob, width: outW, height: outH };
  } finally {
    URL.revokeObjectURL(url);
  }
}

// =========================================================================
// Mount All 5 Converter Panes into Office Converter
// =========================================================================
export function buildExtraOfficeButtonsHtml() {
  return `
    <button type="button" data-off-mode="md2doc">MD → Word / PDF</button>
    <button type="button" data-off-mode="data2xl">CSV / JSON → Excel</button>
    <button type="button" data-off-mode="epub">EPUB ↔ PDF</button>
    <button type="button" data-off-mode="eml">Email / vCard</button>
    <button type="button" data-off-mode="svg">SVG → PNG</button>
  `;
}

export function buildExtraOfficePanesHtml() {
  return `
    <!-- MODE 5: Markdown -> Word (.docx) / Vector PDF / EPUB -->
    <div id="off-pane-md2doc" class="hidden">
      <div class="inv-grid-2" style="margin-bottom:10px;">
        <div>
          <label class="field-label" for="off-md-file">Load Markdown (.md / .txt) or paste below</label>
          <input id="off-md-file" class="input" type="file" accept=".md,.markdown,.txt,text/markdown" />
        </div>
        <div>
          <label class="field-label" for="off-md-title">Document / Book Title</label>
          <input id="off-md-title" class="input" type="text" value="Project Brief" />
        </div>
      </div>
      <div style="display:flex;gap:8px;flex-wrap:wrap;margin-bottom:10px;">
        <button type="button" id="off-md-docx" class="btn btn-primary btn-sm">Download Word (.docx)</button>
        <button type="button" id="off-md-pdf" class="btn btn-secondary btn-sm">Download Vector PDF</button>
        <button type="button" id="off-md-epub" class="btn btn-ghost btn-sm">Export E-Book (.epub)</button>
      </div>
      <textarea id="off-md-in" class="code-area" style="min-height:220px;" spellcheck="false"># Project Proposal

Paste **Markdown** from Notion, GitHub, or AI chats to export a real formatted *Word .docx*, crisp vector PDF, or `.epub` e-book locally.

## Milestones

- Browser-local processing (**0 B uploaded**)
- Real Heading 1/2/3 Word styles &amp; bold/italic runs
- Native OOXML tables

| Phase | Deliverable | Status |
| --- | --- | --- |
| Phase 1 | Core Engine | Done |
| Phase 2 | Office Converters | Live |</textarea>
    </div>

    <!-- MODE 6: CSV / TSV / JSON -> Styled Excel (.xlsx) -->
    <div id="off-pane-data2xl" class="hidden">
      <div class="inv-grid-2" style="margin-bottom:10px;">
        <div>
          <label class="field-label" for="off-d2x-file">Load .csv, .tsv, or .json (or paste below)</label>
          <input id="off-d2x-file" class="input" type="file" accept=".csv,.tsv,.json,.txt,application/json,text/csv" />
        </div>
        <div>
          <label class="field-label" for="off-d2x-name">Workbook Filename</label>
          <input id="off-d2x-name" class="input" type="text" value="sac-norad-table" />
        </div>
      </div>
      <div style="display:flex;gap:8px;flex-wrap:wrap;margin-bottom:10px;">
        <button type="button" id="off-d2x-xlsx" class="btn btn-primary btn-sm">Download Formatted Excel (.xlsx)</button>
        <button type="button" id="off-d2x-pdf" class="btn btn-secondary btn-sm">Download Vector PDF</button>
      </div>
      <textarea id="off-d2x-in" class="code-area" style="min-height:200px;" spellcheck="false">[
  {"Name": "Ada Lovelace", "Department": "Compute", "Grant_EUR": 18500, "Active": true},
  {"Name": "Grace Hopper", "Department": "Compilers", "Grant_EUR": 22400, "Active": true},
  {"Name": "Alan Turing", "Department": "Cryptography", "Grant_EUR": 19800, "Active": true}
]</textarea>
      <div id="off-d2x-status" class="hash-box" style="margin-top:10px;">Supports JSON arrays, multi-sheet JSON objects (<code>{"Sheet1": [...], "Sheet2": [...]}</code>), CSV &amp; TSV — exports UTF-8 safe .xlsx with frozen navy headers &amp; auto-fit widths.</div>
    </div>

    <!-- MODE 7: EPUB E-Book <-> PDF / Markdown / Text -->
    <div id="off-pane-epub" class="hidden">
      <div class="field">
        <label class="field-label" for="off-epub-file">Choose DRM-Free E-Book (.epub)</label>
        <input id="off-epub-file" class="input" type="file" accept=".epub,application/epub+zip" />
      </div>
      <div style="display:flex;gap:8px;flex-wrap:wrap;margin-bottom:12px;">
        <button type="button" id="off-epub-pdf" class="btn btn-primary btn-sm" disabled>Export Vector PDF</button>
        <button type="button" id="off-epub-md" class="btn btn-secondary btn-sm" disabled>Export Markdown (.md)</button>
        <button type="button" id="off-epub-txt" class="btn btn-ghost btn-sm" disabled>Export Text (.txt)</button>
      </div>
      <div id="off-epub-preview" class="code-pre" style="min-height:140px;max-height:280px;overflow:auto;font-family:inherit;white-space:normal;">Drop a DRM-free .epub e-book to extract chapters locally into PDF, Markdown, or Text — or use the "MD → Word / PDF" tab to package Markdown into a new .epub.</div>
    </div>

    <!-- MODE 8: Email (.eml) -> Archive PDF  &  Contacts (.vcf) -> CSV / Excel -->
    <div id="off-pane-eml" class="hidden">
      <div class="two-col-io">
        <div class="panel" style="padding:16px;">
          <h3 style="margin:0 0 8px;font-size:15px;">Email (<code>.eml</code>) → Archive PDF</h3>
          <input id="off-eml-file" class="input" type="file" accept=".eml,message/rfc822" style="margin-bottom:10px;" />
          <button type="button" id="off-eml-pdf" class="btn btn-primary btn-sm" disabled style="margin-bottom:10px;">Download Archive PDF</button>
          <div id="off-eml-preview" class="hash-box">Converts saved emails (.eml) into clean archive PDFs (From, To, Date, Subject, attachments &amp; decoded UTF-8 body) for visas, HR &amp; legal records.</div>
        </div>

        <div class="panel" style="padding:16px;">
          <h3 style="margin:0 0 8px;font-size:15px;">Contacts (<code>.vcf</code> vCard) → Excel / CSV</h3>
          <input id="off-vcf-file" class="input" type="file" accept=".vcf,.vcard,text/vcard,text/x-vcard" style="margin-bottom:10px;" />
          <div style="display:flex;gap:8px;flex-wrap:wrap;margin-bottom:10px;">
            <button type="button" id="off-vcf-xlsx" class="btn btn-primary btn-sm" disabled>Download Excel (.xlsx)</button>
            <button type="button" id="off-vcf-csv" class="btn btn-secondary btn-sm" disabled>Download CSV (.csv)</button>
          </div>
          <div id="off-vcf-preview" class="hash-box">Extracts iPhone / Android / Outlook vCard (.vcf) address books into clean spreadsheets locally in RAM.</div>
        </div>
      </div>
    </div>

    <!-- MODE 9: SVG -> High-DPI PNG / JPG / WebP -->
    <div id="off-pane-svg" class="hidden">
      <div class="inv-grid-3" style="margin-bottom:10px;">
        <div>
          <label class="field-label" for="off-svg-files">Choose SVG File(s)</label>
          <input id="off-svg-files" class="input" type="file" accept=".svg,image/svg+xml" multiple />
        </div>
        <div>
          <label class="field-label" for="off-svg-scale">Resolution &amp; Format</label>
          <div style="display:flex;gap:6px;">
            <select id="off-svg-scale" class="select">
              <option value="1">1×</option>
              <option value="2" selected>2× Retina</option>
              <option value="4">4× Ultra</option>
            </select>
            <select id="off-svg-fmt" class="select">
              <option value="image/png" selected>PNG</option>
              <option value="image/webp">WebP</option>
              <option value="image/jpeg">JPG</option>
            </select>
          </div>
        </div>
        <div>
          <label class="field-label" for="off-svg-width">Custom Width (px, optional)</label>
          <input id="off-svg-width" class="input" type="number" min="0" max="8192" placeholder="Auto (uses scale)" />
        </div>
      </div>
      <div style="display:flex;gap:12px;flex-wrap:wrap;align-items:center;margin-bottom:10px;">
        <label style="display:inline-flex;align-items:center;gap:6px;font-size:13px;">
          Background:
          <select id="off-svg-bg" class="select" style="width:auto;padding:4px 8px;">
            <option value="transparent" selected>Transparent</option>
            <option value="#ffffff">White</option>
            <option value="#000000">Black</option>
          </select>
        </label>
        <button type="button" id="off-svg-run" class="btn btn-primary btn-sm" disabled>Export Raster Image(s)</button>
      </div>
      <div id="off-svg-status" class="hash-box">Select one or more .svg logos, icons, or diagrams to rasterize at 1× / 2× / 4× or exact pixel width (downloads ZIP automatically for multiple SVGs).</div>
    </div>
  `;
}

export function initExtraConverters({ setLastPdf, sheetsToPdfBytes }) {
  // ---- MODE 5: Markdown -> Word (.docx) / Vector PDF / EPUB ----
  const mdFile = document.getElementById('off-md-file');
  const mdTitle = document.getElementById('off-md-title');
  const mdIn = document.getElementById('off-md-in');

  mdFile?.addEventListener('change', async () => {
    const f = mdFile.files?.[0];
    if (!f) return;
    mdIn.value = await f.text();
    mdTitle.value = stripExtension(f.name) || 'Document';
    showToast(`Loaded ${f.name}`);
  });

  document.getElementById('off-md-docx')?.addEventListener('click', async () => {
    const blocks = parseMarkdownToBlocks(mdIn.value);
    if (!blocks.length) return showToast('Enter Markdown content first');
    const title = sanitizeFilename(mdTitle.value, 'document');
    const blob = await blocksToDocxBlob(blocks, title);
    downloadBlob(blob, `${title}.docx`);
    trackEvent('office_md_to_docx');
    showToast(`Exported ${title}.docx (${formatBytes(blob.size)})`);
  });

  document.getElementById('off-md-pdf')?.addEventListener('click', async () => {
    const blocks = parseMarkdownToBlocks(mdIn.value);
    if (!blocks.length) return showToast('Enter Markdown content first');
    const title = sanitizeFilename(mdTitle.value, 'document');
    const bytes = await blocksToPdfBytes(blocks, { docTitle: title });
    setLastPdf(bytes, `${title}.pdf`);
    downloadBlob(new Blob([bytes], { type: 'application/pdf' }), `${title}.pdf`);
    trackEvent('office_md_to_pdf');
    showToast(`Exported ${title}.pdf locally`);
  });

  document.getElementById('off-md-epub')?.addEventListener('click', async () => {
    const blocks = parseMarkdownToBlocks(mdIn.value);
    if (!blocks.length) return showToast('Enter Markdown content first');
    const title = sanitizeFilename(mdTitle.value, 'ebook');
    const blob = await blocksToEpubBlob(blocks, { title: mdTitle.value || 'Sac-Norad E-Book' });
    downloadBlob(blob, `${title}.epub`);
    trackEvent('office_md_to_epub');
    showToast(`Exported ${title}.epub (${formatBytes(blob.size)})`);
  });

  // ---- MODE 6: CSV / JSON -> Styled Excel (.xlsx) ----
  const d2xFile = document.getElementById('off-d2x-file');
  const d2xName = document.getElementById('off-d2x-name');
  const d2xIn = document.getElementById('off-d2x-in');
  const d2xStatus = document.getElementById('off-d2x-status');

  d2xFile?.addEventListener('change', async () => {
    const f = d2xFile.files?.[0];
    if (!f) return;
    d2xIn.value = await f.text();
    d2xName.value = sanitizeFilename(stripExtension(f.name), 'table');
    d2xStatus.textContent = `Loaded ${f.name} (${formatBytes(f.size)}) — click Download Formatted Excel (.xlsx).`;
  });

  document.getElementById('off-d2x-xlsx')?.addEventListener('click', async () => {
    const sheets = parseDataTextToSheets(d2xIn.value, d2xName.value || 'Data');
    if (!sheets.length) return showToast('Paste valid JSON or CSV rows first');
    const blob = await tablesToStyledXlsxBlob(sheets);
    const outName = `${sanitizeFilename(d2xName.value, 'table')}.xlsx`;
    downloadBlob(blob, outName);
    d2xStatus.textContent = `✓ Exported ${outName} (${sheets.length} sheet${sheets.length === 1 ? '' : 's'}, ${formatBytes(blob.size)})`;
    trackEvent('office_data_to_xlsx');
  });

  document.getElementById('off-d2x-pdf')?.addEventListener('click', async () => {
    const sheets = parseDataTextToSheets(d2xIn.value, d2xName.value || 'Data');
    if (!sheets.length) return showToast('Paste valid JSON or CSV rows first');
    const outName = `${sanitizeFilename(d2xName.value, 'table')}.pdf`;
    const bytes = await sheetsToPdfBytes(sheets, { docTitle: d2xName.value || 'Data' });
    setLastPdf(bytes, outName);
    downloadBlob(new Blob([bytes], { type: 'application/pdf' }), outName);
    trackEvent('office_data_to_pdf');
  });

  // ---- MODE 7: EPUB -> PDF / Markdown / Text ----
  const epubFile = document.getElementById('off-epub-file');
  const epubPreview = document.getElementById('off-epub-preview');
  const epubPdfBtn = document.getElementById('off-epub-pdf');
  const epubMdBtn = document.getElementById('off-epub-md');
  const epubTxtBtn = document.getElementById('off-epub-txt');
  let epubState = null;

  async function loadEpub(file) {
    try {
      epubState = await parseEpubToBlocks(file);
      const ok = epubState.blocks.length > 0;
      epubPdfBtn.disabled = epubMdBtn.disabled = epubTxtBtn.disabled = !ok;
      epubPreview.innerHTML = ok
        ? `<div class="grid-meta" style="margin-bottom:8px;"><strong>${escHtml(epubState.title)}</strong> · ${epubState.chapterCount} chapter(s) · ${epubState.blocks.length} blocks</div>` +
          blocksToHtmlPreview(epubState.blocks.slice(0, 40))
        : 'No readable chapters found (DRM-protected EPUBs cannot be opened).';
      showToast(`Loaded EPUB: ${epubState.title}`);
    } catch (err) {
      showToast(`Could not parse EPUB: ${err?.message || err}`);
    }
  }
  epubFile?.addEventListener('change', async () => {
    const f = epubFile.files?.[0];
    if (f) await loadEpub(f);
  });
  epubPdfBtn?.addEventListener('click', async () => {
    if (!epubState?.blocks.length) return;
    const stem = sanitizeFilename(epubState.title, 'ebook');
    const bytes = await blocksToPdfBytes(epubState.blocks, { docTitle: epubState.title });
    setLastPdf(bytes, `${stem}.pdf`);
    downloadBlob(new Blob([bytes], { type: 'application/pdf' }), `${stem}.pdf`);
    trackEvent('office_epub_to_pdf');
  });
  epubMdBtn?.addEventListener('click', () => {
    if (!epubState?.blocks.length) return;
    const stem = sanitizeFilename(epubState.title, 'ebook');
    downloadBlob(new Blob([blocksToMarkdown(epubState.blocks)], { type: 'text/markdown' }), `${stem}.md`);
  });
  epubTxtBtn?.addEventListener('click', () => {
    if (!epubState?.blocks.length) return;
    const stem = sanitizeFilename(epubState.title, 'ebook');
    downloadBlob(new Blob([blocksToPlainText(epubState.blocks)], { type: 'text/plain' }), `${stem}.txt`);
  });

  // ---- MODE 8: Email (.eml) -> Archive PDF  &  vCard (.vcf) -> Excel / CSV ----
  const emlFile = document.getElementById('off-eml-file');
  const emlPdfBtn = document.getElementById('off-eml-pdf');
  const emlPreview = document.getElementById('off-eml-preview');
  let parsedEml = null;

  async function loadEml(file) {
    parsedEml = parseEmlText(await file.text());
    emlPdfBtn.disabled = false;
    emlPreview.innerHTML =
      `<strong>${escHtml(parsedEml.subject)}</strong><br/>` +
      `From: ${escHtml(parsedEml.from)}<br/>To: ${escHtml(parsedEml.to)}<br/>Date: ${escHtml(parsedEml.date)}` +
      (parsedEml.attachments.length ? `<br/>Attachments: ${escHtml(parsedEml.attachments.join(', '))}` : '');
  }
  emlFile?.addEventListener('change', async () => {
    const f = emlFile.files?.[0];
    if (f) await loadEml(f);
  });
  emlPdfBtn?.addEventListener('click', async () => {
    if (!parsedEml) return;
    const stem = sanitizeFilename(parsedEml.subject, 'email-archive');
    const bytes = await emlToPdfBytes(parsedEml);
    setLastPdf(bytes, `${stem}.pdf`);
    downloadBlob(new Blob([bytes], { type: 'application/pdf' }), `${stem}.pdf`);
    trackEvent('office_eml_to_pdf');
  });

  const vcfFile = document.getElementById('off-vcf-file');
  const vcfXlsxBtn = document.getElementById('off-vcf-xlsx');
  const vcfCsvBtn = document.getElementById('off-vcf-csv');
  const vcfPreview = document.getElementById('off-vcf-preview');
  let vcfRows = [];
  let vcfStem = 'contacts';

  async function loadVcf(file) {
    vcfRows = parseVcfText(await file.text());
    vcfStem = sanitizeFilename(stripExtension(file.name), 'contacts');
    const count = Math.max(0, vcfRows.length - 1);
    vcfXlsxBtn.disabled = vcfCsvBtn.disabled = count === 0;
    vcfPreview.textContent = count
      ? `✓ Parsed ${count} contact${count === 1 ? '' : 's'} locally (${vcfRows.slice(1, 4).map((r) => r[0]).filter(Boolean).join(', ')}${count > 3 ? '…' : ''})`
      : 'No contacts found in .vcf file.';
  }
  vcfFile?.addEventListener('change', async () => {
    const f = vcfFile.files?.[0];
    if (f) await loadVcf(f);
  });
  vcfXlsxBtn?.addEventListener('click', async () => {
    if (vcfRows.length < 2) return;
    const blob = await tablesToStyledXlsxBlob([{ name: 'Contacts', rows: vcfRows }]);
    downloadBlob(blob, `${vcfStem}.xlsx`);
    trackEvent('office_vcf_to_xlsx');
  });
  vcfCsvBtn?.addEventListener('click', () => {
    if (vcfRows.length < 2) return;
    const csv = vcfRows.map((r) => r.map((c) => `"${String(c ?? '').replace(/"/g, '""')}"`).join(',')).join('\n');
    downloadBlob(new Blob([csv], { type: 'text/csv;charset=utf-8' }), `${vcfStem}.csv`);
  });

  // ---- MODE 9: SVG -> High-DPI PNG / JPG / WebP ----
  const svgFilesIn = document.getElementById('off-svg-files');
  const svgRunBtn = document.getElementById('off-svg-run');
  const svgStatus = document.getElementById('off-svg-status');
  let svgFileList = [];

  function loadSvgFiles(files) {
    svgFileList = Array.from(files || []).filter((f) => /\.svg$/i.test(f.name) || f.type === 'image/svg+xml');
    svgRunBtn.disabled = svgFileList.length === 0;
    svgStatus.textContent = svgFileList.length
      ? `Ready: ${svgFileList.length} SVG file${svgFileList.length === 1 ? '' : 's'} selected (${svgFileList.map((f) => f.name).slice(0, 3).join(', ')}${svgFileList.length > 3 ? '…' : ''})`
      : 'Select one or more .svg files.';
  }
  svgFilesIn?.addEventListener('change', () => loadSvgFiles(svgFilesIn.files));
  svgRunBtn?.addEventListener('click', async () => {
    if (!svgFileList.length) return;
    svgRunBtn.disabled = true;
    const scale = Number(document.getElementById('off-svg-scale').value) || 2;
    const format = document.getElementById('off-svg-fmt').value || 'image/png';
    const customWidth = Number(document.getElementById('off-svg-width').value) || 0;
    const bg = document.getElementById('off-svg-bg').value || 'transparent';
    const ext = format === 'image/jpeg' ? 'jpg' : format === 'image/webp' ? 'webp' : 'png';

    try {
      if (svgFileList.length === 1) {
        const f = svgFileList[0];
        const { blob, width, height } = await rasterizeSvgText(await f.text(), { scale, customWidth, format, bg });
        const outName = `${sanitizeFilename(stripExtension(f.name), 'vector')}-${width}x${height}.${ext}`;
        downloadBlob(blob, outName);
        svgStatus.textContent = `✓ Exported ${outName} (${width}×${height}, ${formatBytes(blob.size)})`;
      } else {
        const JSZip = await ensureJsZip();
        const zip = new JSZip();
        for (const f of svgFileList) {
          const { blob, width, height } = await rasterizeSvgText(await f.text(), { scale, customWidth, format, bg });
          zip.file(`${sanitizeFilename(stripExtension(f.name), 'vector')}-${width}x${height}.${ext}`, blob);
        }
        const zBlob = await zip.generateAsync({ type: 'blob' });
        downloadBlob(zBlob, `sac-norad-svg-export-${svgFileList.length}.zip`);
        svgStatus.textContent = `✓ Exported ${svgFileList.length} rasterized SVGs as ZIP (${formatBytes(zBlob.size)})`;
      }
      trackEvent('office_svg_to_raster', { count: svgFileList.length, format });
    } catch (err) {
      svgStatus.textContent = `✕ SVG export failed: ${err?.message || err}`;
    } finally {
      svgRunBtn.disabled = false;
    }
  });

  return {
    extraPanes: {
      md2doc: document.getElementById('off-pane-md2doc'),
      data2xl: document.getElementById('off-pane-data2xl'),
      epub: document.getElementById('off-pane-epub'),
      eml: document.getElementById('off-pane-eml'),
      svg: document.getElementById('off-pane-svg'),
    },
    async handleExtraHandoff(files, setMode) {
      const f = files?.[0];
      if (!f) return false;
      const lower = (f.name || '').toLowerCase();
      if (lower.endsWith('.epub')) {
        setMode('epub');
        await loadEpub(f);
        return true;
      }
      if (lower.endsWith('.eml')) {
        setMode('eml');
        await loadEml(f);
        return true;
      }
      if (lower.endsWith('.vcf') || lower.endsWith('.vcard')) {
        setMode('eml');
        await loadVcf(f);
        return true;
      }
      if (lower.endsWith('.svg')) {
        setMode('svg');
        loadSvgFiles(files);
        return true;
      }
      return false;
    },
  };
}
