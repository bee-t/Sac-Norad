// Full-Featured Browser-Local LaTeX Document Renderer for Sac-Norad (sac-norad.net)
// Renders standard Overleaf / TeX Live .tex documents in <15ms using KaTeX + pure JS:
// - Preamble \title/\author/\date + \maketitle + \today
// - Auto-numbered \section/\subsection, \begin{equation}/\align with \label/\ref/\eqref
// - Booktabs tables (\toprule/\midrule/\bottomrule), \begin{table}/\begin{figure} + \caption
// - Local \includegraphics from Project Files + lightweight TikZ -> SVG renderer
// - Real BibTeX (.bib) parser resolving \cite{key} -> [1] and \bibliography{...}
// - \verb|...|, \href, \url, \LaTeX{}, \TeX{}, \input{file}

function escHtml(s) {
  return String(s ?? '')
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;');
}

function escAttr(s) {
  return escHtml(s).replace(/"/g, '&quot;');
}

// Balanced-brace extractor: returns { value, endIndex } for \cmd{...} starting at openBraceIdx
export function extractBracedArg(str, openBraceIdx) {
  if (!str || str[openBraceIdx] !== '{') return null;
  let depth = 0;
  for (let i = openBraceIdx; i < str.length; i++) {
    if (str[i] === '\\') {
      i++;
      continue;
    }
    if (str[i] === '{') depth++;
    else if (str[i] === '}') {
      depth--;
      if (depth === 0) {
        return { value: str.slice(openBraceIdx + 1, i), endIndex: i + 1 };
      }
    }
  }
  return null;
}

// Replace all occurrences of \cmd{...} (handling nested braces cleanly)
function replaceBracedCommand(str, cmdName, replacer) {
  const re = new RegExp(`\\\\${cmdName}(\\*?)\\s*\\{`, 'g');
  let out = '';
  let last = 0;
  let m;
  while ((m = re.exec(str)) !== null) {
    const braceIdx = m.index + m[0].length - 1;
    const arg = extractBracedArg(str, braceIdx);
    if (!arg) continue;
    out += str.slice(last, m.index);
    out += replacer(arg.value, m[1] === '*', m.index);
    last = arg.endIndex;
    re.lastIndex = arg.endIndex;
  }
  out += str.slice(last);
  return out;
}

// Parse standard BibTeX (.bib) content into a Map<key, entry>
export function parseBibTex(bibText) {
  const map = new Map();
  if (!bibText || !bibText.trim()) return map;
  const headRe = /@([a-zA-Z]+)\s*\{\s*([^,\s]+)\s*,/g;
  let m;
  while ((m = headRe.exec(bibText)) !== null) {
    const type = m[1].toLowerCase();
    const key = m[2].trim();
    const startBrace = bibText.indexOf('{', m.index);
    const full = extractBracedArg(bibText, startBrace);
    if (!full) continue;
    const body = full.value.slice(full.value.indexOf(',') + 1);
    const fields = { type, key };
    const fieldRe = /([a-zA-Z_]+)\s*=\s*(\{|"|([0-9]+))/g;
    let fm;
    while ((fm = fieldRe.exec(body)) !== null) {
      const fName = fm[1].toLowerCase();
      let fVal = '';
      if (fm[2] === '{') {
        const arg = extractBracedArg(body, fm.index + fm[0].length - 1);
        if (arg) {
          fVal = arg.value;
          fieldRe.lastIndex = arg.endIndex;
        }
      } else if (fm[2] === '"') {
        const qStart = fm.index + fm[0].length;
        const qEnd = body.indexOf('"', qStart);
        if (qEnd >= 0) {
          fVal = body.slice(qStart, qEnd);
          fieldRe.lastIndex = qEnd + 1;
        }
      } else {
        fVal = fm[3] || '';
      }
      fields[fName] = fVal.replace(/\s+/g, ' ').replace(/[{}]/g, '').trim();
    }
    map.set(key, fields);
    headRe.lastIndex = full.endIndex;
  }
  return map;
}

function formatBibEntry(entry) {
  const parts = [];
  if (entry.author) parts.push(`${escHtml(entry.author)}.`);
  if (entry.title) parts.push(`<em>${escHtml(entry.title)}</em>.`);
  const venue = entry.journal || entry.booktitle || entry.publisher || '';
  if (venue) parts.push(`${escHtml(venue)}${entry.year ? `, ${escHtml(entry.year)}` : ''}.`);
  else if (entry.year) parts.push(`${escHtml(entry.year)}.`);
  if (entry.url && /^https?:\/\//i.test(entry.url)) {
    parts.push(`<a href="${escAttr(entry.url)}" target="_blank" rel="noopener noreferrer">${escHtml(entry.url)}</a>`);
  }
  return parts.join(' ');
}

// Convert simple xcolor specifications (e.g., blue!70!black, orange!80!red) into CSS colors
function resolveTikzColor(opts, fallback = '#0071e3') {
  const named = {
    black: [29, 29, 31],
    white: [255, 255, 255],
    red: [220, 38, 38],
    blue: [0, 113, 227],
    green: [22, 163, 74],
    orange: [249, 115, 22],
    purple: [147, 51, 234],
    gray: [110, 110, 115],
    cyan: [6, 182, 212],
    teal: [20, 184, 166],
    yellow: [234, 179, 8],
  };
  const tokens = String(opts || '')
    .split(',')
    .map((t) => t.trim())
    .filter(Boolean);
  for (const tok of tokens) {
    if (tok.includes('!')) {
      const parts = tok.split('!').map((p) => p.trim().toLowerCase());
      const c1 = named[parts[0]];
      const pct = Math.max(0, Math.min(100, Number(parts[1]) || 50)) / 100;
      const c2 = named[parts[2]] || named.white;
      if (c1) {
        const r = Math.round(c1[0] * pct + c2[0] * (1 - pct));
        const g = Math.round(c1[1] * pct + c2[1] * (1 - pct));
        const b = Math.round(c1[2] * pct + c2[2] * (1 - pct));
        return `rgb(${r},${g},${b})`;
      }
    } else if (named[tok.toLowerCase()]) {
      const c = named[tok.toLowerCase()];
      return `rgb(${c[0]},${c[1]},${c[2]})`;
    }
  }
  return fallback;
}

// Lightweight pure-JS TikZ -> inline SVG renderer for common geometric figures
function renderTikzToSvg(code) {
  const cmds = String(code || '')
    .split(';')
    .map((s) => s.trim())
    .filter(Boolean);

  const shapes = [];
  let minX = Infinity;
  let maxX = -Infinity;
  let minY = Infinity;
  let maxY = -Infinity;

  const trackPt = (x, y, pad = 0.35) => {
    if (x - pad < minX) minX = x - pad;
    if (x + pad > maxX) maxX = x + pad;
    if (y - pad < minY) minY = y - pad;
    if (y + pad > maxY) maxY = y + pad;
  };

  for (const cmd of cmds) {
    const head = cmd.match(/^\\(draw|fill|filldraw)(?:\[([^\]]*)\])?\s+([\s\S]+)$/);
    if (!head) continue;
    const kind = head[1];
    const opts = head[2] || '';
    const rest = head[3];
    const color = resolveTikzColor(opts, 'currentColor');
    const sw = /very thick/.test(opts) ? 2.6 : /thick/.test(opts) ? 2.0 : 1.4;
    const dash = /dashed/.test(opts) ? ' stroke-dasharray="5,4"' : /dotted/.test(opts) ? ' stroke-dasharray="2,3"' : '';
    const hasArrow = /->/.test(opts);

    // Circle: (x,y) circle (r)
    const circ = rest.match(/\(\s*([-\d.]+)\s*,\s*([-\d.]+)\s*\)\s*circle\s*\(\s*([-\d.]+)\s*\)/);
    if (circ) {
      const cx = Number(circ[1]);
      const cy = Number(circ[2]);
      const r = Math.abs(Number(circ[3]));
      trackPt(cx - r, cy - r);
      trackPt(cx + r, cy + r);
      shapes.push({ type: 'circle', kind, cx, cy, r, color, sw, dash });
      continue;
    }

    // Rectangle: (x1,y1) rectangle (x2,y2)
    const rect = rest.match(/\(\s*([-\d.]+)\s*,\s*([-\d.]+)\s*\)\s*rectangle\s*\(\s*([-\d.]+)\s*,\s*([-\d.]+)\s*\)/);
    if (rect) {
      const x1 = Number(rect[1]);
      const y1 = Number(rect[2]);
      const x2 = Number(rect[3]);
      const y2 = Number(rect[4]);
      trackPt(Math.min(x1, x2), Math.min(y1, y2));
      trackPt(Math.max(x1, x2), Math.max(y1, y2));
      shapes.push({ type: 'rect', kind, x1, y1, x2, y2, color, sw, dash });
      continue;
    }

    // Polyline / line: (x1,y1) -- (x2,y2) [node[pos]{label}]
    const pts = [];
    const ptRe = /\(\s*([-\d.]+)\s*,\s*([-\d.]+)\s*\)/g;
    let pm;
    while ((pm = ptRe.exec(rest)) !== null) {
      const x = Number(pm[1]);
      const y = Number(pm[2]);
      pts.push([x, y]);
      trackPt(x, y);
    }
    if (pts.length >= 2) {
      let nodeLabel = '';
      let nodePos = 'right';
      const nm = rest.match(/node(?:\[([^\]]*)\])?\s*\{([^}]*)\}/);
      if (nm) {
        nodePos = (nm[1] || 'right').toLowerCase();
        nodeLabel = nm[2].replace(/\$/g, '').trim();
        trackPt(pts[pts.length - 1][0] + 0.55, pts[pts.length - 1][1]);
      }
      shapes.push({ type: 'line', kind, pts, color, sw, dash, hasArrow, nodeLabel, nodePos });
    }
  }

  if (!shapes.length || !Number.isFinite(minX)) {
    return `<div class="lx-tikz-fallback">TikZ diagram preview (export .tex/.zip to compile complex pgfplots/TikZ in TeX Live)</div>`;
  }

  const scale = 54;
  const padPx = 22;
  const width = Math.max(180, Math.round((maxX - minX) * scale + padPx * 2));
  const height = Math.max(110, Math.round((maxY - minY) * scale + padPx * 2));
  const sx = (x) => ((x - minX) * scale + padPx).toFixed(1);
  const sy = (y) => ((maxY - y) * scale + padPx).toFixed(1);

  const markerId = `lx-arr-${Math.random().toString(36).slice(2, 8)}`;
  const els = [];

  for (const s of shapes) {
    const fillAttr = s.kind === 'fill' || s.kind === 'filldraw' ? s.color : 'none';
    const strokeAttr = s.kind === 'fill' ? 'none' : s.color;
    if (s.type === 'circle') {
      els.push(`<circle cx="${sx(s.cx)}" cy="${sy(s.cy)}" r="${(s.r * scale).toFixed(1)}" fill="${fillAttr}" stroke="${strokeAttr}" stroke-width="${s.sw}"${s.dash}/>`);
    } else if (s.type === 'rect') {
      const x = Math.min(s.x1, s.x2);
      const y = Math.max(s.y1, s.y2);
      const w = Math.abs(s.x2 - s.x1) * scale;
      const h = Math.abs(s.y2 - s.y1) * scale;
      els.push(`<rect x="${sx(x)}" y="${sy(y)}" width="${w.toFixed(1)}" height="${h.toFixed(1)}" rx="2" fill="${fillAttr}" stroke="${strokeAttr}" stroke-width="${s.sw}"${s.dash}/>`);
    } else if (s.type === 'line') {
      const d = s.pts.map((p, i) => `${i === 0 ? 'M' : 'L'}${sx(p[0])} ${sy(p[1])}`).join(' ');
      const arr = s.hasArrow ? ` marker-end="url(#${markerId})"` : '';
      els.push(`<path d="${d}" fill="none" stroke="${s.color}" stroke-width="${s.sw}" stroke-linecap="round"${s.dash}${arr}/>`);
      if (s.nodeLabel) {
        const last = s.pts[s.pts.length - 1];
        const dx = s.nodePos.includes('left') ? -14 : s.nodePos.includes('right') ? 10 : 0;
        const dy = s.nodePos.includes('above') ? -10 : s.nodePos.includes('below') ? 16 : 4;
        els.push(`<text x="${(Number(sx(last[0])) + dx).toFixed(1)}" y="${(Number(sy(last[1])) + dy).toFixed(1)}" fill="currentColor" font-family="Georgia,serif" font-style="italic" font-size="14">${escHtml(s.nodeLabel)}</text>`);
      }
    }
  }

  return `<div class="lx-tikz-wrap"><svg viewBox="0 0 ${width} ${height}" width="${width}" height="${height}" class="lx-tikz-svg" role="img" aria-label="TikZ diagram"><defs><marker id="${markerId}" viewBox="0 0 10 10" refX="8" refY="5" markerWidth="6" markerHeight="6" orient="auto-start-reverse"><path d="M 0 1.5 L 10 5 L 0 8.5 z" fill="currentColor"/></marker></defs>${els.join('')}</svg></div>`;
}

function formatTodayDate() {
  try {
    return new Date().toLocaleDateString('en-US', { month: 'long', day: 'numeric', year: 'numeric' });
  } catch {
    return new Date().toISOString().slice(0, 10);
  }
}

function formatTexInlineTypography(str) {
  return str
    .replace(/\\today\b/g, formatTodayDate())
    .replace(/pdf\\LaTeX(?:\{\}|\b)/g, 'pdf<span class="lx-logo">L<sup>A</sup>T<sub>E</sub>X</span>')
    .replace(/Xe\\LaTeX(?:\{\}|\b)/g, 'Xe<span class="lx-logo">L<sup>A</sup>T<sub>E</sub>X</span>')
    .replace(/Lua\\LaTeX(?:\{\}|\b)/g, 'Lua<span class="lx-logo">L<sup>A</sup>T<sub>E</sub>X</span>')
    .replace(/\\LaTeX(?:\{\}|\b)/g, '<span class="lx-logo">L<sup>A</sup>T<sub>E</sub>X</span>')
    .replace(/\\TeX(?:\{\}|\b)/g, '<span class="lx-logo">T<sub>E</sub>X</span>')
    .replace(/~/g, '&nbsp;')
    .replace(/---/g, '&mdash;')
    .replace(/--/g, '&ndash;')
    .replace(/\\%/g, '%')
    .replace(/\\&amp;/g, '&amp;')
    .replace(/\\_/g, '_')
    .replace(/\\\$/g, '$')
    .replace(/\\#/g, '#');
}

export function renderLatexDocument(src, katex, projectCtx = {}) {
  const files = projectCtx.files || {};
  const images = projectCtx.images || {};
  const bibText = projectCtx.bibText || files['references.bib'] || '';
  const bibMap = parseBibTex(bibText);

  let raw = String(src || '');
  // Strip unescaped % comments first (preserving \%)
  raw = raw.replace(/(?<!\\)%.*$/gm, '');

  // Expand local \input{name} / \include{name} from Project Files (max depth 3)
  for (let pass = 0; pass < 3; pass++) {
    let changed = false;
    raw = raw.replace(/\\(?:input|include)\{([^}]+)\}/g, (full, name) => {
      const clean = name.trim();
      const hit = files[clean] ?? files[`${clean}.tex`];
      if (typeof hit === 'string') {
        changed = true;
        return `\n${hit.replace(/(?<!\\)%.*$/gm, '')}\n`;
      }
      return full;
    });
    if (!changed) break;
  }

  // Extract preamble metadata (\title, \author, \date) before \begin{document}
  let preamble = '';
  let body = raw;
  const docMatch = raw.match(/([\s\S]*?)\\begin\{document\}([\s\S]*?)\\end\{document\}/);
  if (docMatch) {
    preamble = docMatch[1];
    body = docMatch[2];
  }

  let docTitle = '';
  let docAuthor = '';
  let docDate = '';

  const pullMeta = (text) => {
    let t = replaceBracedCommand(text, 'title', (v) => {
      docTitle = v.trim();
      return '';
    });
    t = replaceBracedCommand(t, 'author', (v) => {
      docAuthor = v.trim();
      return '';
    });
    t = replaceBracedCommand(t, 'date', (v) => {
      docDate = v.trim();
      return '';
    });
    return t;
  };

  if (preamble) pullMeta(preamble);

  // Counters, cross-references & citations
  let mathCount = 0;
  let errCount = 0;
  let eqCounter = 0;
  let secCounter = 0;
  let subCounter = 0;
  let figCounter = 0;
  let tabCounter = 0;
  const labels = new Map();
  const citeOrder = [];
  const citeNumbers = new Map();
  const placeholders = [];

  const stashHtml = (htmlStr, block = false) => {
    const id = `@@LATEX_TOKEN_${placeholders.length}@@`;
    placeholders.push(htmlStr);
    return block ? `\n\n${id}\n\n` : id;
  };

  // 0. Stash \verb|...| before math/prose escaping
  body = body.replace(/\\verb([^a-zA-Z\s])([\s\S]*?)\1/g, (_, _delim, code) =>
    stashHtml(`<code class="lx-verb">${escHtml(code)}</code>`, false)
  );

  // 1. Stash TikZ diagrams before math parsing (TikZ nodes can contain $x$)
  body = body.replace(/\\begin\{tikzpicture\}(?:\[[^\]]*\])?([\s\S]*?)\\end\{tikzpicture\}/g, (_, tikzCode) =>
    stashHtml(renderTikzToSvg(tikzCode), true)
  );

  // 2. Display & numbered math environments
  const stashMath = (expr, displayMode, numbered = false) => {
    mathCount++;
    let cleanExpr = String(expr || '');
    const lbls = [];
    cleanExpr = cleanExpr.replace(/\\label\{([^}]+)\}/g, (_, key) => {
      lbls.push(key.trim());
      return '';
    });
    const noNum = /\\notag\b|\\nonumber\b/.test(cleanExpr);
    cleanExpr = cleanExpr.replace(/\\notag\b|\\nonumber\b/g, '');

    let eqTag = '';
    if (numbered && !noNum) {
      eqCounter++;
      eqTag = `(${eqCounter})`;
      lbls.forEach((k) => labels.set(k, String(eqCounter)));
    } else if (lbls.length) {
      lbls.forEach((k) => labels.set(k, String(Math.max(1, eqCounter))));
    }

    let html;
    try {
      html = katex.renderToString(cleanExpr.trim(), { displayMode, throwOnError: true, strict: false });
      if (displayMode) {
        const idAttr = lbls[0] ? ` id="lx-ref-${escAttr(lbls[0])}"` : '';
        html = eqTag
          ? `<div class="latex-block latex-numbered"${idAttr}><span class="latex-eq-main">${html}</span><span class="latex-eq-tag">${eqTag}</span></div>`
          : `<div class="latex-block"${idAttr}>${html}</div>`;
      }
    } catch (e) {
      errCount++;
      html = `<span class="latex-err">${escHtml(e.message || 'LaTeX syntax error')}</span>`;
    }
    return stashHtml(html, displayMode);
  };

  body = body.replace(/\$\$([\s\S]+?)\$\$/g, (_, m) => stashMath(m, true, false));
  body = body.replace(/\\\[([\s\S]+?)\\\]/g, (_, m) => stashMath(m, true, false));
  body = body.replace(
    /\\begin\{(equation\*?|align\*?|gather\*?)\}([\s\S]+?)\\end\{\1\}/g,
    (_, env, inner) => {
      const starred = env.endsWith('*');
      const mathSrc = env.startsWith('align') ? `\\begin{aligned}${inner}\\end{aligned}` : inner;
      return stashMath(mathSrc, true, !starred);
    }
  );

  // 3. Inline math: \(...\) and $...$
  body = body.replace(/\\\(([\s\S]+?)\\\)/g, (_, m) => stashMath(m, false, false));
  body = body.replace(/(?<!\\)\$([^$\n]+?)(?<!\\)\$/g, (_, m) => stashMath(m, false, false));

  // 4. Escape prose and handle structured environments/commands
  let html = escHtml(body);

  // Handle \title/\author/\date if written inside body (without preamble) + \maketitle
  const renderTitleBlock = () => {
    const parts = [];
    if (docTitle) parts.push(`<h1 class="lx-doc-title">${formatTexInlineTypography(escHtml(docTitle))}</h1>`);
    if (docAuthor) parts.push(`<div class="lx-doc-meta">${formatTexInlineTypography(escHtml(docAuthor))}</div>`);
    if (docDate) parts.push(`<div class="lx-doc-date">${formatTexInlineTypography(escHtml(docDate))}</div>`);
    return parts.join('\n');
  };

  if (html.includes('\\maketitle')) {
    html = html.replace(/\\maketitle\b/g, () => stashHtml(renderTitleBlock(), true));
  } else {
    html = replaceBracedCommand(html, 'title', (v) => `<h1 class="lx-doc-title">${formatTexInlineTypography(v)}</h1>`);
    html = replaceBracedCommand(html, 'author', (v) => `<div class="lx-doc-meta">${formatTexInlineTypography(v)}</div>`);
    html = replaceBracedCommand(html, 'date', (v) => `<div class="lx-doc-date">${formatTexInlineTypography(v)}</div>`);
  }

  // Figures & Tables wrapper environments (with auto-caption numbering & \label capture)
  const renderTabular = (inner) => {
    const cleanRows = inner
      .replace(/\\(?:hline|toprule|midrule|bottomrule)\b/g, '')
      .replace(/\\(?:cline|cmidrule)(?:\([^)]*\))?\{[^}]*\}/g, '')
      .split(/\\\\/)
      .map((r) => r.trim())
      .filter(Boolean);
    if (!cleanRows.length) return '';
    const toCells = (r, tag) =>
      r
        .split('&amp;')
        .map((c) => `<${tag}>${c.trim()}</${tag}>`)
        .join('');
    const head = `<thead><tr>${toCells(cleanRows[0], 'th')}</tr></thead>`;
    const rowsHtml = cleanRows
      .slice(1)
      .map((r) => `<tr>${toCells(r, 'td')}</tr>`)
      .join('');
    return `<div class="data-table-wrap"><table class="data-table lx-booktabs">${head}<tbody>${rowsHtml}</tbody></table></div>`;
  };

  html = html.replace(/\\begin\{tabular\}(?:\[[^\]]*\])?\{[^}]*\}([\s\S]*?)\\end\{tabular\}/g, (_, inner) =>
    stashHtml(renderTabular(inner), true)
  );

  // \includegraphics[...]{file}
  html = html.replace(/\\includegraphics(?:\[[^\]]*\])?\{([^}]+)\}/g, (_, fileRef) => {
    const cleanName = fileRef.trim();
    const baseName = cleanName.split('/').pop();
    const dataUrl = images[cleanName] || images[baseName];
    if (dataUrl) {
      return stashHtml(`<div class="lx-fig-media"><img class="lx-fig-img" src="${escAttr(dataUrl)}" alt="${escAttr(baseName)}" /></div>`, true);
    }
    return stashHtml(
      `<div class="lx-fig-missing">Image <code>${escHtml(baseName)}</code> — click <strong>↑ Upload</strong> in Project Files above to preview it live.</div>`,
      true
    );
  });

  // \begin{figure}[h]...\end{figure} & \begin{table}[h]...\end{table}
  html = html.replace(/\\begin\{(figure|table)\*?\}(?:\[[^\]]*\])?([\s\S]*?)\\end\{\1\*?\}/g, (_, env, inner) => {
    const isFig = env === 'figure';
    if (isFig) figCounter++;
    else tabCounter++;
    const num = isFig ? figCounter : tabCounter;

    let capText = '';
    let lblKey = '';
    let content = inner.replace(/\\centering\b/g, '');
    content = content.replace(/\\label\{([^}]+)\}/g, (__, k) => {
      lblKey = k.trim();
      labels.set(lblKey, String(num));
      return '';
    });
    content = replaceBracedCommand(content, 'caption', (v) => {
      capText = v.trim();
      return '';
    });
    const capHtml = capText
      ? `<figcaption class="lx-caption"><strong>${isFig ? 'Figure' : 'Table'} ${num}:</strong> ${formatTexInlineTypography(capText)}</figcaption>`
      : '';
    const idAttr = lblKey ? ` id="lx-ref-${escAttr(lblKey)}"` : '';
    const bodyHtml = isFig ? `${content.trim()}${capHtml}` : `${capHtml}${content.trim()}`;
    return stashHtml(`<figure class="lx-float lx-float-${env}"${idAttr}>${bodyHtml}</figure>`, true);
  });

  // Sections & Subsections (auto-numbered + capture trailing \label{...})
  html = replaceBracedCommand(html, 'section', (v, starred) => {
    if (starred) return `<h2>${formatTexInlineTypography(v)}</h2>`;
    secCounter++;
    subCounter = 0;
    return `@@LX_SEC_MARKER:${secCounter}@@<h2><span class="lx-sec-num">${secCounter}</span> ${formatTexInlineTypography(v)}</h2>`;
  });
  html = replaceBracedCommand(html, 'subsection', (v, starred) => {
    if (starred) return `<h3>${formatTexInlineTypography(v)}</h3>`;
    subCounter++;
    const num = `${secCounter || 1}.${subCounter}`;
    return `@@LX_SEC_MARKER:${num}@@<h3><span class="lx-sec-num">${num}</span> ${formatTexInlineTypography(v)}</h3>`;
  });
  html = replaceBracedCommand(html, 'subsubsection', (v) => `<h4>${formatTexInlineTypography(v)}</h4>`);

  // Capture \label{key} placed near a section marker
  let lastSecNum = '1';
  html = html.replace(/@@LX_SEC_MARKER:([^@]+)@@|\\label\{([^}]+)\}/g, (_, secNum, lblKey) => {
    if (secNum) {
      lastSecNum = secNum;
      return '';
    }
    if (lblKey) {
      labels.set(lblKey.trim(), lastSecNum);
      return '';
    }
    return '';
  });

  // Inline formatting & links (balanced-brace safe)
  html = replaceBracedCommand(html, 'textbf', (v) => `<strong>${v}</strong>`);
  html = replaceBracedCommand(html, 'textit', (v) => `<em>${v}</em>`);
  html = replaceBracedCommand(html, 'emph', (v) => `<em>${v}</em>`);
  html = replaceBracedCommand(html, 'texttt', (v) => `<code>${v}</code>`);
  html = replaceBracedCommand(html, 'underline', (v) => `<u>${v}</u>`);
  html = replaceBracedCommand(html, 'footnote', (v) => `<span class="lx-fn" title="${escAttr(v)}">[*]</span>`);

  // \href{url}{label} & \url{url}
  html = html.replace(/\\href\{([^}]+)\}\{([^}]+)\}/g, (_, href, label) => {
    const safe = /^https?:\/\//i.test(href.trim()) ? href.trim() : '#';
    return `<a href="${escAttr(safe)}" target="_blank" rel="noopener noreferrer">${label}</a>`;
  });
  html = html.replace(/\\url\{([^}]+)\}/g, (_, href) => {
    const safe = /^https?:\/\//i.test(href.trim()) ? href.trim() : '#';
    return `<a href="${escAttr(safe)}" target="_blank" rel="noopener noreferrer"><code>${href}</code></a>`;
  });

  // \cite{key1, key2} -> numbered [1] using BibTeX map
  html = html.replace(/\\cite(?:\[([^\]]*)\])?\{([^}]+)\}/g, (_, note, keysRaw) => {
    const keys = keysRaw.split(',').map((k) => k.trim()).filter(Boolean);
    const rendered = keys.map((k) => {
      if (!citeNumbers.has(k)) {
        citeOrder.push(k);
        citeNumbers.set(k, citeOrder.length);
      }
      const num = citeNumbers.get(k);
      const entry = bibMap.get(k);
      const tip = entry ? `${entry.author || ''} (${entry.year || ''}) ${entry.title || k}`.trim() : k;
      return `<span class="lx-cite" title="${escAttr(tip)}">[${bibMap.has(k) ? num : escHtml(k)}${note ? `, ${note}` : ''}]</span>`;
    });
    return rendered.join(' ');
  });

  // Boxes & lists
  html = html
    .replace(/\\begin\{abstract\}([\s\S]*?)\\end\{abstract\}/g, '<div class="lx-abstract"><div class="lx-box-lbl">Abstract</div>$1</div>')
    .replace(/\\begin\{theorem\}([\s\S]*?)\\end\{theorem\}/g, '<div class="lx-theorem"><div class="lx-box-lbl">Theorem</div>$1</div>')
    .replace(/\\begin\{proof\}([\s\S]*?)\\end\{proof\}/g, '<div class="lx-proof"><div class="lx-box-lbl">Proof</div>$1<span class="lx-qed">∎</span></div>')
    .replace(/\\begin\{enumerate\}([\s\S]*?)\\end\{enumerate\}/g, (_, inner) => {
      const items = inner
        .split(/\\item\b/)
        .map((s) => s.trim())
        .filter(Boolean)
        .map((s) => `<li>${s}</li>`)
        .join('');
      return `<ol>${items}</ol>`;
    })
    .replace(/\\begin\{itemize\}([\s\S]*?)\\end\{itemize\}/g, (_, inner) => {
      const items = inner
        .split(/\\item\b/)
        .map((s) => s.trim())
        .filter(Boolean)
        .map((s) => `<li>${s}</li>`)
        .join('');
      return `<ul>${items}</ul>`;
    });

  // \bibliographystyle{...} & \bibliography{...}
  html = html.replace(/\\bibliographystyle\{[^}]*\}/g, '');
  html = html.replace(/\\bibliography\{[^}]*\}/g, () => {
    const keysToShow = citeOrder.length ? citeOrder : Array.from(bibMap.keys());
    if (!keysToShow.length) return '';
    const rows = keysToShow
      .map((k, idx) => {
        const entry = bibMap.get(k);
        const text = entry ? formatBibEntry(entry) : `<code>${escHtml(k)}</code> (add entry to <code>references.bib</code>)`;
        return `<li><span class="lx-bib-num">[${idx + 1}]</span> ${text}</li>`;
      })
      .join('');
    return stashHtml(`<section class="lx-bib"><h2>References</h2><ol class="lx-bib-list">${rows}</ol></section>`, true);
  });

  // Strip benign layout commands
  html = html
    .replace(/\\(?:noindent|centering|newpage|clearpage|tableofcontents|medskip|bigskip|smallskip)\b/g, '')
    .replace(/\\(?:vspace|hspace)\*?\{[^}]*\}/g, '');

  // Resolve \ref{key} and \eqref{key}
  html = html.replace(/\\eqref\{([^}]+)\}/g, (_, key) => {
    const k = key.trim();
    const num = labels.get(k);
    return num ? `<span class="lx-ref">(${escHtml(num)})</span>` : `<span class="lx-ref">(?)</span>`;
  });
  html = html.replace(/\\ref\{([^}]+)\}/g, (_, key) => {
    const k = key.trim();
    const num = labels.get(k);
    return num ? `<span class="lx-ref">${escHtml(num)}</span>` : `<span class="lx-ref">?</span>`;
  });

  // Typography & explicit line breaks
  html = formatTexInlineTypography(html).replace(/\\\\/g, '<br />');

  // Paragraph wrapping
  html = html
    .split(/\n{2,}/)
    .map((blk) => blk.trim())
    .filter(Boolean)
    .map((blk) => (/^<(h[1-4]|ul|ol|div|figure|section)\b|^@@LATEX_TOKEN_\d+@@$/.test(blk) ? blk : `<p>${blk.replace(/\n/g, ' ')}</p>`))
    .join('\n');

  // Restore stashed tokens (2 passes in case a figure contains a stashed TikZ/table/image token)
  for (let p = 0; p < 2; p++) {
    html = html.replace(/@@LATEX_TOKEN_(\d+)@@/g, (_, idx) => placeholders[Number(idx)] || '');
  }

  return { html, mathCount, errCount };
}
