// Word (.docx + OMML Equations), Google Docs Paste, Text PDF & Visual Table -> LaTeX Converter
// 100% browser-local using JSZip + DOMParser + pdf.js (zero extra dependencies, works offline).

import { ensureJsZip, loadPdfJs, showToast, trackEvent } from '../utils.js';
import { formatLatexSource } from './latexIde.js';

function escLatex(str) {
  return String(str || '')
    .replace(/\\/g, '\\textbackslash{}')
    .replace(/([%&#_$])/g, '\\$1')
    .replace(/~/g, '\\textasciitilde{}')
    .replace(/\^/g, '\\textasciicircum{}');
}

function localName(el) {
  return (el?.localName || el?.nodeName || '').replace(/^.*:/, '');
}

function childByName(parent, name) {
  if (!parent) return null;
  for (const c of parent.childNodes) {
    if (c.nodeType === 1 && localName(c) === name) return c;
  }
  return null;
}

function childrenByName(parent, name) {
  const out = [];
  if (!parent) return out;
  for (const c of parent.childNodes) {
    if (c.nodeType === 1 && localName(c) === name) out.push(c);
  }
  return out;
}

// Recursive Office Math Markup Language (OMML <m:oMath>) -> LaTeX math converter
function ommlToLatex(node) {
  if (!node) return '';
  if (node.nodeType === 3) return node.nodeValue || '';
  if (node.nodeType !== 1) return '';

  const tag = localName(node);
  const joinChildren = (el) => Array.from(el.childNodes).map(ommlToLatex).join('');

  if (tag === 't') {
    const raw = node.textContent || '';
    const map = {
      'α': '\\alpha ', 'β': '\\beta ', 'γ': '\\gamma ', 'δ': '\\delta ', 'ε': '\\varepsilon ',
      'θ': '\\theta ', 'λ': '\\lambda ', 'μ': '\\mu ', 'π': '\\pi ', 'σ': '\\sigma ', 'ω': '\\omega ',
      'Δ': '\\Delta ', 'Σ': '\\Sigma ', 'Ω': '\\Omega ', '∞': '\\infty ', '±': '\\pm ',
      '×': '\\times ', '·': '\\cdot ', '≤': '\\leq ', '≥': '\\geq ', '≠': '\\neq ',
      '≈': '\\approx ', '→': '\\to ', '∂': '\\partial ', '∇': '\\nabla ', '∫': '\\int ', '∑': '\\sum ',
    };
    return raw.replace(/./g, (ch) => map[ch] || ch);
  }
  if (tag === 'f') {
    const num = ommlToLatex(childByName(node, 'num')).trim();
    const den = ommlToLatex(childByName(node, 'den')).trim();
    return `\\frac{${num}}{${den}}`;
  }
  if (tag === 'sSup') {
    const e = ommlToLatex(childByName(node, 'e')).trim();
    const sup = ommlToLatex(childByName(node, 'sup')).trim();
    return `${e}^{${sup}}`;
  }
  if (tag === 'sSub') {
    const e = ommlToLatex(childByName(node, 'e')).trim();
    const sub = ommlToLatex(childByName(node, 'sub')).trim();
    return `${e}_{${sub}}`;
  }
  if (tag === 'sSubSup') {
    const e = ommlToLatex(childByName(node, 'e')).trim();
    const sub = ommlToLatex(childByName(node, 'sub')).trim();
    const sup = ommlToLatex(childByName(node, 'sup')).trim();
    return `${e}_{${sub}}^{${sup}}`;
  }
  if (tag === 'rad') {
    const deg = ommlToLatex(childByName(node, 'deg')).trim();
    const e = ommlToLatex(childByName(node, 'e')).trim();
    return deg ? `\\sqrt[${deg}]{${e}}` : `\\sqrt{${e}}`;
  }
  if (tag === 'nary') {
    const pr = childByName(node, 'naryPr');
    const chrEl = childByName(pr, 'chr');
    const ch = chrEl?.getAttribute('m:val') || chrEl?.getAttribute('val') || '∫';
    const op = ch === '∑' ? '\\sum' : ch === '∏' ? '\\prod' : '\\int';
    const sub = ommlToLatex(childByName(node, 'sub')).trim();
    const sup = ommlToLatex(childByName(node, 'sup')).trim();
    const e = ommlToLatex(childByName(node, 'e')).trim();
    return `${op}${sub ? `_{${sub}}` : ''}${sup ? `^{${sup}}` : ''} ${e}`;
  }
  if (tag === 'd') {
    const pr = childByName(node, 'dPr');
    const beg = childByName(pr, 'begChr')?.getAttribute('m:val') || childByName(pr, 'begChr')?.getAttribute('val') || '(';
    const end = childByName(pr, 'endChr')?.getAttribute('m:val') || childByName(pr, 'endChr')?.getAttribute('val') || ')';
    const inner = childrenByName(node, 'e').map(ommlToLatex).join(', ');
    return `\\left${beg}${inner}\\right${end}`;
  }
  if (tag === 'rPr' || tag === 'fPr' || tag === 'naryPr' || tag === 'dPr' || tag === 'radPr') return '';
  return joinChildren(node);
}

function docxRunToLatex(rEl) {
  let raw = '';
  for (const c of rEl.childNodes) {
    if (c.nodeType !== 1) continue;
    const t = localName(c);
    if (t === 't') raw += c.textContent || '';
    else if (t === 'tab') raw += ' ';
    else if (t === 'br') raw += ' \\\\ ';
  }
  if (!raw) return '';
  let text = escLatex(raw);
  const rPr = childByName(rEl, 'rPr');
  if (rPr) {
    const hasFlag = (name) => {
      const f = childByName(rPr, name);
      if (!f) return false;
      const v = f.getAttribute('w:val') || f.getAttribute('val');
      return v !== '0' && v !== 'false' && v !== 'none';
    };
    const trimmed = text.trim();
    if (trimmed) {
      const lead = text.match(/^\s*/)[0];
      const trail = text.match(/\s*$/)[0];
      let inner = trimmed;
      if (hasFlag('b')) inner = `\\textbf{${inner}}`;
      if (hasFlag('i')) inner = `\\textit{${inner}}`;
      if (hasFlag('u')) inner = `\\underline{${inner}}`;
      text = lead + inner + trail;
    }
  }
  return text;
}

function docxParagraphToParts(pEl) {
  const pPr = childByName(pEl, 'pPr');
  const pStyle = childByName(pPr, 'pStyle');
  const styleVal = (pStyle?.getAttribute('w:val') || pStyle?.getAttribute('val') || '').toLowerCase();
  const isList = Boolean(childByName(pPr, 'numPr'));

  let content = '';
  let onlyDisplayMath = false;
  let mathCount = 0;

  for (const c of pEl.childNodes) {
    if (c.nodeType !== 1) continue;
    const t = localName(c);
    if (t === 'r') content += docxRunToLatex(c);
    else if (t === 'hyperlink') {
      for (const hr of childrenByName(c, 'r')) content += docxRunToLatex(hr);
    } else if (t === 'oMath') {
      const m = ommlToLatex(c).trim();
      if (m) { content += `$${m}$`; mathCount++; }
    } else if (t === 'oMathPara') {
      const m = ommlToLatex(c).trim();
      if (m) {
        content += `\n$$\n${m}\n$$\n`;
        mathCount++;
        onlyDisplayMath = true;
      }
    }
  }

  return { styleVal, isList, content: content.trim(), onlyDisplayMath, mathCount };
}

export async function docxToLatex(file) {
  const JSZip = await ensureJsZip();
  const zip = await JSZip.loadAsync(file);
  const docEntry = zip.file('word/document.xml');
  if (!docEntry) throw new Error('Not a valid .docx file (missing word/document.xml)');
  const xmlText = await docEntry.async('text');
  const xml = new DOMParser().parseFromString(xmlText, 'application/xml');
  const body = xml.getElementsByTagNameNS('*', 'body')[0] || xml.documentElement;

  const blocks = [];
  let inList = false;
  let stats = { sections: 0, tables: 0, equations: 0 };

  const closeList = () => {
    if (inList) {
      blocks.push('\\end{itemize}');
      inList = false;
    }
  };

  for (const node of body.childNodes) {
    if (node.nodeType !== 1) continue;
    const tag = localName(node);

    if (tag === 'p') {
      const { styleVal, isList, content, onlyDisplayMath, mathCount } = docxParagraphToParts(node);
      stats.equations += mathCount;
      if (!content) continue;

      if (isList) {
        if (!inList) { blocks.push('\\begin{itemize}'); inList = true; }
        blocks.push(`  \\item ${content}`);
        continue;
      }
      closeList();

      if (onlyDisplayMath) {
        blocks.push(content);
      } else if (styleVal === 'title') {
        blocks.push(`\\title{${content}}`);
      } else if (styleVal.includes('heading1') || styleVal === 'heading 1') {
        stats.sections++;
        blocks.push(`\\section{${content}}`);
      } else if (styleVal.includes('heading2') || styleVal === 'heading 2') {
        stats.sections++;
        blocks.push(`\\subsection{${content}}`);
      } else if (styleVal.includes('heading3') || styleVal === 'heading 3') {
        stats.sections++;
        blocks.push(`\\subsubsection{${content}}`);
      } else {
        blocks.push(content);
      }
    } else if (tag === 'tbl') {
      closeList();
      const rows = childrenByName(node, 'tr').map((tr) =>
        childrenByName(tr, 'tc').map((tc) =>
          childrenByName(tc, 'p')
            .map((p) => docxParagraphToParts(p).content)
            .filter(Boolean)
            .join(' ')
        )
      );
      if (!rows.length) continue;
      stats.tables++;
      const cols = Math.max(1, ...rows.map((r) => r.length));
      const spec = 'l' + 'c'.repeat(Math.max(0, cols - 1));
      const tLines = [`\\begin{tabular}{${spec}}`, '  \\hline'];
      rows.forEach((r, idx) => {
        const padded = Array.from({ length: cols }, (_, i) => r[i] || '');
        tLines.push(`  ${padded.join(' & ')} \\\\`);
        if (idx === 0 || idx === rows.length - 1) tLines.push('  \\hline');
      });
      tLines.push('\\end{tabular}');
      blocks.push(tLines.join('\n'));
    }
  }
  closeList();

  return { tex: formatLatexSource(blocks.join('\n\n')), stats };
}

// Rich HTML (pasted from Microsoft Word, Google Docs, or Notion) -> clean LaTeX
export function htmlToLatex(html) {
  const doc = new DOMParser().parseFromString(html, 'text/html');
  const walkInline = (el) => {
    let out = '';
    for (const c of el.childNodes) {
      if (c.nodeType === 3) {
        out += escLatex(c.nodeValue || '');
      } else if (c.nodeType === 1) {
        const tag = c.tagName.toLowerCase();
        const inner = walkInline(c);
        if (!inner.trim()) { out += inner; continue; }
        if (tag === 'strong' || tag === 'b' || /font-weight:\s*(bold|[6-9]00)/i.test(c.getAttribute('style') || '')) {
          out += `\\textbf{${inner.trim()}}`;
        } else if (tag === 'em' || tag === 'i' || /font-style:\s*italic/i.test(c.getAttribute('style') || '')) {
          out += `\\textit{${inner.trim()}}`;
        } else if (tag === 'u') {
          out += `\\underline{${inner.trim()}}`;
        } else if (tag === 'code') {
          out += `\\texttt{${inner.trim()}}`;
        } else if (tag === 'sup') {
          out += `$^{${inner.trim()}}$`;
        } else if (tag === 'sub') {
          out += `$_{${inner.trim()}}$`;
        } else if (tag === 'br') {
          out += ' \\\\ ';
        } else {
          out += inner;
        }
      }
    }
    return out;
  };

  const blocks = [];
  const walkBlock = (container) => {
    for (const el of container.children) {
      const tag = el.tagName.toLowerCase();
      if (tag === 'h1') { const t = walkInline(el).trim(); if (t) blocks.push(`\\title{${t}}`); }
      else if (tag === 'h2') { const t = walkInline(el).trim(); if (t) blocks.push(`\\section{${t}}`); }
      else if (tag === 'h3') { const t = walkInline(el).trim(); if (t) blocks.push(`\\subsection{${t}}`); }
      else if (tag === 'h4') { const t = walkInline(el).trim(); if (t) blocks.push(`\\subsubsection{${t}}`); }
      else if (tag === 'ul' || tag === 'ol') {
        const env = tag === 'ol' ? 'enumerate' : 'itemize';
        const lis = Array.from(el.querySelectorAll(':scope > li'))
          .map((li) => `  \\item ${walkInline(li).trim()}`)
          .filter((s) => s.length > 8);
        if (lis.length) blocks.push(`\\begin{${env}}\n${lis.join('\n')}\n\\end{${env}}`);
      } else if (tag === 'table') {
        const rows = Array.from(el.querySelectorAll('tr')).map((tr) =>
          Array.from(tr.querySelectorAll('th,td')).map((td) => walkInline(td).trim())
        );
        if (!rows.length) continue;
        const cols = Math.max(1, ...rows.map((r) => r.length));
        const spec = 'l' + 'c'.repeat(Math.max(0, cols - 1));
        const lines = [`\\begin{tabular}{${spec}}`, '  \\hline'];
        rows.forEach((r, idx) => {
          lines.push(`  ${Array.from({ length: cols }, (_, i) => r[i] || '').join(' & ')} \\\\`);
          if (idx === 0 || idx === rows.length - 1) lines.push('  \\hline');
        });
        lines.push('\\end{tabular}');
        blocks.push(lines.join('\n'));
      } else if (tag === 'p' || tag === 'blockquote') {
        const t = walkInline(el).trim();
        if (t) blocks.push(t);
      } else if (tag === 'div' || tag === 'section' || tag === 'article' || tag === 'main') {
        if (el.children.length) walkBlock(el);
        else { const t = walkInline(el).trim(); if (t) blocks.push(t); }
      }
    }
  };
  walkBlock(doc.body);
  if (!blocks.length) {
    const plain = (doc.body.textContent || '').trim();
    return plain ? escLatex(plain) : '';
  }
  return formatLatexSource(blocks.join('\n\n'));
}

// Text-based PDF -> Structured LaTeX Draft (font-size heuristic for headings & bullets)
export async function pdfToLatex(file) {
  const pdfjs = await loadPdfJs();
  const bytes = new Uint8Array(await file.arrayBuffer());
  const pdf = await pdfjs.getDocument({ data: bytes }).promise;

  const allLines = [];
  const sizes = [];

  for (let p = 1; p <= Math.min(pdf.numPages, 25); p++) {
    const page = await pdf.getPage(p);
    const tc = await page.getTextContent();
    const byY = new Map();
    for (const it of tc.items) {
      const str = (it.str || '').trim();
      if (!str) continue;
      const yKey = Math.round((it.transform?.[5] || 0) / 3) * 3;
      const sz = Math.abs(it.transform?.[0] || it.height || 11);
      sizes.push(sz);
      if (!byY.has(yKey)) byY.set(yKey, { y: yKey, maxSz: sz, parts: [] });
      const row = byY.get(yKey);
      row.maxSz = Math.max(row.maxSz, sz);
      row.parts.push(str);
    }
    const sorted = [...byY.values()].sort((a, b) => b.y - a.y);
    for (const r of sorted) {
      allLines.push({ text: r.parts.join(' ').replace(/\s+/g, ' ').trim(), sz: r.maxSz });
    }
  }

  sizes.sort((a, b) => a - b);
  const median = sizes.length ? sizes[Math.floor(sizes.length / 2)] : 11;

  const blocks = [];
  let inList = false;
  let paraBuf = [];
  const flushPara = () => {
    if (paraBuf.length) { blocks.push(paraBuf.join(' ')); paraBuf = []; }
  };
  const closeList = () => {
    if (inList) { blocks.push('\\end{itemize}'); inList = false; }
  };

  for (const ln of allLines) {
    if (!ln.text) continue;
    const safe = escLatex(ln.text);
    if (ln.sz >= median * 1.32 && ln.text.length <= 95) {
      flushPara(); closeList();
      blocks.push(`\\section{${safe}}`);
    } else if (ln.sz >= median * 1.14 && ln.text.length <= 95) {
      flushPara(); closeList();
      blocks.push(`\\subsection{${safe}}`);
    } else if (/^[•\-*▪]\s+/.test(ln.text)) {
      flushPara();
      if (!inList) { blocks.push('\\begin{itemize}'); inList = true; }
      blocks.push(`  \\item ${escLatex(ln.text.replace(/^[•\-*▪]\s+/, ''))}`);
    } else {
      closeList();
      paraBuf.push(safe);
      if (/[.!?]$/.test(ln.text) && paraBuf.join(' ').length > 140) flushPara();
    }
  }
  flushPara();
  closeList();

  return { tex: formatLatexSource(blocks.join('\n\n')), pages: pdf.numPages };
}

export function initLatexImporter(onLoadLatex, onInsertSnippet) {
  const host = document.getElementById('data-latex-import-host');
  const pane = document.getElementById('data-pane-latex');
  if (!host || !pane) return;

  // 1. Highlighted "What's New in LaTeX Studio" Strip at the top of LaTeX Studio (matching Overview style)
  const DISMISS_KEY = 'sac-norad-lx-whatsnew-hidden';
  let dismissed = false;
  try { dismissed = localStorage.getItem(DISMISS_KEY) === '1'; } catch {}
  if (!pane.querySelector('#lx-whats-new')) {
    const strip = document.createElement('div');
    strip.id = 'lx-whats-new';
    strip.className = `whats-new lx-whats-new${dismissed ? ' hidden' : ''}`;
    strip.setAttribute('aria-label', "What's new in LaTeX Studio");
    strip.innerHTML = `
      <div class="whats-new-head">
        <span class="whats-new-pill">What’s New</span>
        <span class="whats-new-sub">New to LaTeX? Bring your Word, Google Docs or PDF straight into the offline IDE</span>
        <button type="button" id="lx-wn-dismiss" class="btn btn-ghost btn-sm" style="margin-left:auto;padding:3px 9px;font-size:11.5px;">Hide</button>
      </div>
      <div class="whats-new-grid">
        <button type="button" id="lx-wn-docx" class="whats-new-card">
          <span class="whats-new-icon">
            <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round">
              <path d="M14 2H6a2 2 0 0 0-2 2v16a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2V8z"/><polyline points="14 2 14 8 20 8"/><path d="M9 15l2 2 4-4"/>
            </svg>
          </span>
          <span class="whats-new-body">
            <span class="whats-new-title">Word (.docx) &amp; PDF → LaTeX</span>
            <span class="whats-new-desc">Headings, tables &amp; Word equations</span>
          </span>
          <span class="whats-new-arrow">→</span>
        </button>

        <button type="button" id="lx-wn-paste" class="whats-new-card">
          <span class="whats-new-icon emerald">
            <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round">
              <rect x="9" y="9" width="13" height="13" rx="2"/><path d="M5 15H4a2 2 0 0 1-2-2V4a2 2 0 0 1 2-2h9a2 2 0 0 1 2 2v1"/>
            </svg>
          </span>
          <span class="whats-new-body">
            <span class="whats-new-title">Paste from Google Docs</span>
            <span class="whats-new-desc">Copy-paste rich text, lists &amp; tables</span>
          </span>
          <span class="whats-new-arrow">→</span>
        </button>

        <button type="button" id="lx-wn-table" class="whats-new-card">
          <span class="whats-new-icon purple">
            <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round">
              <rect x="3" y="3" width="18" height="18" rx="2"/><line x1="3" y1="9" x2="21" y2="9"/><line x1="3" y1="15" x2="21" y2="15"/><line x1="9" y1="3" x2="9" y2="21"/>
            </svg>
          </span>
          <span class="whats-new-body">
            <span class="whats-new-title">Visual LaTeX Table Builder</span>
            <span class="whats-new-desc">Type like Excel → \\begin{tabular}</span>
          </span>
          <span class="whats-new-arrow">→</span>
        </button>
      </div>`;
    pane.insertBefore(strip, pane.firstChild);

    // Subtle restore pill shown only when the What's New strip is hidden
    const restoreWrap = document.createElement('div');
    restoreWrap.id = 'lx-wn-restore-wrap';
    restoreWrap.className = dismissed ? '' : 'hidden';
    restoreWrap.style.cssText = 'display:flex;justify-content:flex-end;margin-bottom:8px;';
    restoreWrap.innerHTML = `<button type="button" id="lx-wn-restore" class="whats-new-pill" style="border:1px solid rgba(0,113,227,0.22);cursor:pointer;">What’s New · Word → LaTeX ▾</button>`;
    pane.insertBefore(restoreWrap, strip.nextSibling);
    if (!dismissed) restoreWrap.style.display = 'none';

    document.getElementById('lx-wn-dismiss')?.addEventListener('click', () => {
      strip.classList.add('hidden');
      restoreWrap.classList.remove('hidden');
      restoreWrap.style.display = 'flex';
      try { localStorage.setItem(DISMISS_KEY, '1'); } catch {}
    });
    document.getElementById('lx-wn-restore')?.addEventListener('click', () => {
      strip.classList.remove('hidden');
      restoreWrap.classList.add('hidden');
      restoreWrap.style.display = 'none';
      try { localStorage.removeItem(DISMISS_KEY); } catch {}
    });
  }

  // 2. Highlighted Dedicated Word -> LaTeX Bridge Section below the IDE
  host.innerHTML = `
  <div class="lx-bridge-section">
    <div class="whats-new-head" style="margin-bottom:14px;">
      <span class="whats-new-pill">New · Word → LaTeX Bridge</span>
      <span class="whats-new-sub">Convert existing Word (.docx), Google Docs &amp; PDFs or build tables visually — 100% locally</span>
    </div>
    <div class="two-col-io">
      <div class="panel-elevated" style="padding:18px;">
        <div class="toolbar-row" style="margin-bottom:10px;">
          <h3 class="panel-title" style="margin:0;">Import Word (.docx), Google Docs or PDF</h3>
          <span id="lximp-status" class="badge badge-neutral">100% Local</span>
        </div>
        <div class="field" style="margin-bottom:10px;">
          <label class="field-label" for="lximp-file">Upload Word (.docx) or Text PDF — preserves headings, bold/italic, lists, tables &amp; Word equations</label>
          <input id="lximp-file" class="input" type="file" accept=".docx,.pdf,application/pdf,application/vnd.openxmlformats-officedocument.wordprocessingml.document" />
        </div>
        <div class="field" style="margin-bottom:0;">
          <label class="field-label" for="lximp-paste">Or Copy-Paste Directly From Word / Google Docs / Notion Here</label>
          <div id="lximp-paste" class="input" contenteditable="true" role="textbox" aria-label="Paste rich text from Word or Google Docs" style="min-height:66px;height:auto;padding:10px 12px;line-height:1.45;color:var(--text-secondary);">Paste formatted text, lists, or tables from Word / Google Docs here — auto-converts to LaTeX…</div>
        </div>
      </div>

      <div class="panel-elevated" style="padding:18px;">
        <div class="toolbar-row" style="margin-bottom:10px;">
          <h3 class="panel-title" style="margin:0;">No-Code Visual LaTeX Table Builder</h3>
          <div style="display:flex;gap:6px;flex-wrap:wrap;">
            <button type="button" id="lxtbl-add-row" class="btn btn-ghost btn-sm">+ Row</button>
            <button type="button" id="lxtbl-add-col" class="btn btn-ghost btn-sm">+ Col</button>
            <button type="button" id="lxtbl-insert" class="btn btn-primary btn-sm">Insert into IDE ↑</button>
          </div>
        </div>
        <div id="lxtbl-grid-host" style="overflow-x:auto;"></div>
        <div class="grid-meta" style="margin-top:8px;">Type plain values like a spreadsheet — generates a clean <code>\\begin{tabular}</code> block automatically.</div>
      </div>
    </div>
  </div>`;

  const fileIn = document.getElementById('lximp-file');
  const statusEl = document.getElementById('lximp-status');
  const pasteBox = document.getElementById('lximp-paste');

  document.getElementById('lx-wn-docx')?.addEventListener('click', () => {
    host.scrollIntoView({ behavior: 'smooth', block: 'center' });
    fileIn.click();
  });
  document.getElementById('lx-wn-paste')?.addEventListener('click', () => {
    host.scrollIntoView({ behavior: 'smooth', block: 'center' });
    setTimeout(() => pasteBox.focus(), 220);
  });
  document.getElementById('lx-wn-table')?.addEventListener('click', () => {
    host.scrollIntoView({ behavior: 'smooth', block: 'center' });
    setTimeout(() => document.querySelector('#lxtbl-grid-host input')?.focus(), 220);
  });

  async function handleImportFile(file) {
    if (!file) return;
    const lower = file.name.toLowerCase();
    statusEl.textContent = 'Converting…';
    statusEl.className = 'badge badge-neutral';
    try {
      if (lower.endsWith('.docx')) {
        const { tex, stats } = await docxToLatex(file);
        onLoadLatex(tex);
        statusEl.textContent = `✓ .docx (${stats.sections} sec · ${stats.tables} tbl · ${stats.equations} eq)`;
        statusEl.className = 'badge badge-success';
        showToast(`Converted ${file.name} to LaTeX locally`);
        trackEvent('latex_import_docx');
      } else if (lower.endsWith('.pdf')) {
        const { tex, pages } = await pdfToLatex(file);
        onLoadLatex(tex);
        statusEl.textContent = `✓ PDF Draft (${pages} pg)`;
        statusEl.className = 'badge badge-success';
        showToast(`Extracted structured LaTeX draft from ${file.name}`);
        trackEvent('latex_import_pdf');
      } else {
        showToast('Please choose a .docx or .pdf file');
      }
    } catch (err) {
      statusEl.textContent = '✕ Import failed';
      statusEl.className = 'badge badge-danger';
      showToast(`Could not convert file: ${err.message}`);
    }
  }

  fileIn.addEventListener('change', () => {
    const f = fileIn.files?.[0];
    if (f) handleImportFile(f);
    fileIn.value = '';
  });

  pasteBox.addEventListener('focus', () => {
    if (pasteBox.textContent.includes('auto-converts to LaTeX')) {
      pasteBox.textContent = '';
      pasteBox.style.color = 'var(--text-primary)';
    }
  });

  pasteBox.addEventListener('paste', (e) => {
    e.preventDefault();
    const html = e.clipboardData?.getData('text/html');
    const plain = e.clipboardData?.getData('text/plain') || '';
    const tex = html && html.trim() ? htmlToLatex(html) : escLatex(plain);
    if (!tex.trim()) return;
    onLoadLatex(tex);
    pasteBox.textContent = '✓ Converted pasted Word / Docs content into the LaTeX IDE above!';
    statusEl.textContent = '✓ Pasted Docs → LaTeX';
    statusEl.className = 'badge badge-success';
    showToast('Converted pasted rich text to LaTeX');
    trackEvent('latex_import_paste');
  });

  // Visual Table Builder
  let tableData = [
    ['Variable', 'Measured', 'Expected'],
    ['Trial 1', '9.81', '9.80'],
    ['Trial 2', '9.76', '9.80'],
  ];
  const gridHost = document.getElementById('lxtbl-grid-host');

  function renderTableGrid() {
    const cols = tableData[0].length;
    const html = `<table class="data-table" style="margin:0;"><tbody>${tableData
      .map(
        (row, r) =>
          `<tr>${row
            .map(
              (cell, c) =>
                `<td style="padding:4px;"><input type="text" class="input" data-r="${r}" data-c="${c}" value="${cell.replace(/"/g, '&quot;')}" style="height:32px;font-size:12.5px;${r === 0 ? 'font-weight:700;' : ''}" aria-label="Cell ${r + 1},${c + 1}" /></td>`
            )
            .join('')}</tr>`
      )
      .join('')}</tbody></table>`;
    gridHost.innerHTML = html;
    gridHost.querySelectorAll('input').forEach((inp) => {
      inp.addEventListener('input', () => {
        tableData[Number(inp.dataset.r)][Number(inp.dataset.c)] = inp.value;
      });
    });
  }
  renderTableGrid();

  document.getElementById('lxtbl-add-row').addEventListener('click', () => {
    if (tableData.length >= 10) return;
    tableData.push(Array(tableData[0].length).fill(''));
    renderTableGrid();
  });
  document.getElementById('lxtbl-add-col').addEventListener('click', () => {
    if (tableData[0].length >= 6) return;
    tableData.forEach((r, i) => r.push(i === 0 ? `Col ${r.length + 1}` : ''));
    renderTableGrid();
  });
  document.getElementById('lxtbl-insert').addEventListener('click', () => {
    const cols = tableData[0].length;
    const spec = 'l' + 'c'.repeat(Math.max(0, cols - 1));
    const lines = [`\\begin{tabular}{${spec}}`, '  \\hline'];
    tableData.forEach((r, i) => {
      lines.push(`  ${r.map((c) => escLatex(c.trim())).join(' & ')} \\\\`);
      if (i === 0 || i === tableData.length - 1) lines.push('  \\hline');
    });
    lines.push('\\end{tabular}');
    onInsertSnippet(`\n${lines.join('\n')}\n`);
    showToast('Inserted LaTeX table into IDE');
    trackEvent('latex_visual_table_insert');
  });

  // Expose file importer for Universal Drag-and-Drop (.docx)
  host._importDocxFile = handleImportFile;
}
