// Multi-File Project Workspace, Image Uploads, Export ZIP & Ready Elements Toolbar
// for Sac-Norad Offline LaTeX IDE (100% browser-local, zero eager CDN loads)

import { ensureJsZip, downloadBlob, isImageFile, normalizeImageFile, showToast, trackEvent } from '../utils.js';
import { parseBibTex } from './latexRenderer.js';

const PROJECT_STORAGE_KEY = 'sac-norad-latex-project-v1';

const DEFAULT_BIB = `@article{norad2026,
  author  = {Norad, Sac},
  title   = {Private Browser-Native Document Workflows},
  journal = {Journal of Local-First Computing},
  year    = {2026},
  url     = {https://sac-norad.net}
}

@book{knuth1984,
  author    = {Knuth, Donald E.},
  title     = {The TeXbook},
  publisher = {Addison-Wesley},
  year      = {1984}
}
`;

const SYMBOL_GROUPS = [
  {
    name: 'Greek',
    items: [
      ['α', '\\alpha'], ['β', '\\beta'], ['γ', '\\gamma'], ['δ', '\\delta'],
      ['ε', '\\varepsilon'], ['θ', '\\theta'], ['λ', '\\lambda'], ['μ', '\\mu'],
      ['π', '\\pi'], ['σ', '\\sigma'], ['φ', '\\varphi'], ['ω', '\\omega'],
      ['Δ', '\\Delta'], ['Σ', '\\Sigma'], ['Π', '\\Pi'], ['Ω', '\\Omega'],
    ],
  },
  {
    name: 'Operators & Relations',
    items: [
      ['±', '\\pm'], ['×', '\\times'], ['·', '\\cdot'], ['÷', '\\div'],
      ['≤', '\\leq'], ['≥', '\\geq'], ['≠', '\\neq'], ['≈', '\\approx'],
      ['≡', '\\equiv'], ['∝', '\\propto'], ['∞', '\\infty'], ['∂', '\\partial'],
      ['∇', '\\nabla'], ['∫', '\\int'], ['∑', '\\sum'], ['√', '\\sqrt{}'],
    ],
  },
  {
    name: 'Logic & Arrows',
    items: [
      ['→', '\\to'], ['⇒', '\\implies'], ['⇔', '\\iff'], ['↦', '\\mapsto'],
      ['∈', '\\in'], ['∉', '\\notin'], ['⊂', '\\subset'], ['∪', '\\cup'],
      ['∩', '\\cap'], ['∀', '\\forall'], ['∃', '\\exists'], ['ℝ', '\\mathbb{R}'],
    ],
  },
];

function isTestSandbox() {
  return window.location.search.includes('testRun=');
}

export function initLatexWorkspace(textarea, syncLatex) {
  if (!textarea || textarea.dataset.lxWsReady) return null;
  textarea.dataset.lxWsReady = '1';

  const pane = document.getElementById('data-pane-latex');
  const splitGrid = pane?.querySelector('.two-col-io');
  const ideShell = textarea.closest('.lx-editor-shell');
  if (!pane || !splitGrid || !ideShell) return null;

  // ---- Project State ----
  const state = {
    activeFile: 'main.tex',
    files: {
      'main.tex': textarea.value,
      'references.bib': DEFAULT_BIB,
    },
    images: {}, // filename -> dataURL
  };

  if (!isTestSandbox()) {
    try {
      const saved = JSON.parse(localStorage.getItem(PROJECT_STORAGE_KEY) || 'null');
      if (saved && typeof saved === 'object' && saved.files && typeof saved.files['main.tex'] === 'string') {
        state.files = { ...state.files, ...saved.files };
        if (saved.files['main.tex'].trim()) {
          textarea.value = saved.files['main.tex'];
        }
      }
    } catch {
      // ignore corrupted storage
    }
  }

  function persistProject() {
    if (isTestSandbox()) return;
    try {
      localStorage.setItem(PROJECT_STORAGE_KEY, JSON.stringify({ files: state.files }));
    } catch {
      // ignore storage quota
    }
  }

  function syncActiveFromTextarea() {
    state.files[state.activeFile] = textarea.value;
    persistProject();
  }

  // ---- 1. Project Files Section (mounts cleanly inside Left IDE Sidebar) ----
  const sidebarFilesSlot = document.getElementById('lx-sidebar-files-slot');
  const exportSlot = document.getElementById('lx-export-slot');
  const filesBar = document.createElement('div');
  filesBar.id = 'lx-files-bar';
  filesBar.className = 'lx-files-bar';
  filesBar.innerHTML = `
    <div class="lx-sidebar-head-row">
      <span class="lx-sidebar-head">Files</span>
      <div class="lx-sidebar-mini-acts">
        <button type="button" id="lx-newfile-btn" class="lx-mini-icon-btn" title="Add a new .tex or .bib file">+ New</button>
        <button type="button" id="lx-upload-btn" class="lx-mini-icon-btn" title="Upload images (.png, .jpg, .svg) or .tex / .bib files">↑ Up</button>
      </div>
    </div>
    <div id="lx-newfile-form" class="lx-newfile-form hidden">
      <input id="lx-newfile-input" class="input lx-newfile-input" type="text" placeholder="chapter1.tex" aria-label="New file name" />
      <button type="button" id="lx-newfile-ok" class="btn btn-primary btn-sm">Add</button>
      <button type="button" id="lx-newfile-cancel" class="btn btn-ghost btn-sm">✕</button>
    </div>
    <div id="lx-files-list" class="lx-files-list" role="tablist" aria-label="LaTeX project files"></div>
    <input id="lx-upload-input" type="file" multiple accept=".tex,.bib,.txt,image/*,.heic,.heif" style="display:none;" />`;

  if (sidebarFilesSlot) {
    sidebarFilesSlot.appendChild(filesBar);
  } else {
    splitGrid.parentNode.insertBefore(filesBar, splitGrid);
  }

  // Put Export ZIP cleanly into unified top command bar right before Print PDF
  const exportZipBtn = document.createElement('button');
  exportZipBtn.type = 'button';
  exportZipBtn.id = 'lx-export-zip-btn';
  exportZipBtn.className = 'btn btn-secondary btn-sm';
  exportZipBtn.textContent = 'ZIP';
  exportZipBtn.title = 'Export all project files & images as an Overleaf-ready .zip';
  if (exportSlot) {
    const printBtn = document.getElementById('data-latex-print-pdf');
    if (printBtn && printBtn.parentElement === exportSlot) exportSlot.insertBefore(exportZipBtn, printBtn);
    else exportSlot.appendChild(exportZipBtn);
  } else {
    filesBar.appendChild(exportZipBtn);
  }

  const filesListEl = document.getElementById('lx-files-list');
  const newFileBtn = document.getElementById('lx-newfile-btn');
  const newFileForm = document.getElementById('lx-newfile-form');
  const newFileInput = document.getElementById('lx-newfile-input');
  const newFileOk = document.getElementById('lx-newfile-ok');
  const newFileCancel = document.getElementById('lx-newfile-cancel');
  const uploadBtn = document.getElementById('lx-upload-btn');
  const uploadInput = document.getElementById('lx-upload-input');

  // ---- 2. Rich Ready-Elements Formatting Bar (mounted inside top of .lx-editor-shell) ----
  const readyBar = document.createElement('div');
  readyBar.id = 'lx-ready-bar';
  readyBar.className = 'lx-ready-bar';
  readyBar.innerHTML = `
    <span id="lx-active-file-badge" class="lx-active-file-badge">main.tex</span>
    <div class="lx-ready-btns" role="toolbar" aria-label="Insert ready LaTeX elements">
      <button type="button" class="lx-el-btn" data-el="bold" title="Bold (Ctrl+B)"><strong>B</strong></button>
      <button type="button" class="lx-el-btn" data-el="italic" title="Italic (Ctrl+I)"><em>I</em></button>
      <button type="button" class="lx-el-btn" data-el="section" title="Section Heading (\\section{})">H₂</button>
      <button type="button" class="lx-el-btn" data-el="ul" title="Bulleted List (itemize)">•</button>
      <button type="button" class="lx-el-btn" data-el="ol" title="Numbered List (enumerate)">1.</button>
      <button type="button" class="lx-el-btn" data-el="equation" title="Numbered Equation with \\label">∑ Eq</button>
      <button type="button" class="lx-el-btn" data-el="inline-math" title="Inline Math (Ctrl+M)">$x$</button>
      <button type="button" class="lx-el-btn" data-el="figure" title="Figure with \\includegraphics & \\caption">🖼</button>
      <button type="button" class="lx-el-btn" data-el="table" title="Booktabs Table">▦</button>
      <button type="button" class="lx-el-btn" data-el="link" title="Hyperlink (\\href{}{})">🔗</button>
      <button type="button" class="lx-el-btn" data-el="cite" title="Citation (\\cite{})">❝</button>
      <button type="button" class="lx-el-btn" data-el="ref" title="Cross-reference (\\eqref{} / \\ref{})">#</button>
      <button type="button" class="lx-el-btn" data-el="comment" title="Toggle Comment (Ctrl+/)">%</button>
      <button type="button" id="lx-ac-btn" class="lx-el-btn" data-el="suggest" title="IntelliSense Autocomplete (Ctrl+Space)">\\</button>
      <button type="button" id="lx-snip-btn" class="lx-el-btn" data-el="snippets" title="Quick Math Snippets (Fraction, Integral, Matrix…)" aria-expanded="false">Snip</button>
      <button type="button" id="lx-sym-btn" class="lx-el-btn" data-el="symbols" title="Math & Greek Symbol Picker" aria-expanded="false">Ω</button>
      <button type="button" id="lx-find-btn" class="lx-el-btn" data-el="find" title="Find & Replace" aria-expanded="false">🔍</button>
    </div>`;

  // Symbol Picker Popover
  const symPop = document.createElement('div');
  symPop.id = 'lx-sym-popover';
  symPop.className = 'lx-sym-popover hidden';
  symPop.setAttribute('role', 'dialog');
  symPop.setAttribute('aria-label', 'Insert LaTeX symbol');
  symPop.innerHTML = SYMBOL_GROUPS.map(
    (g) => `
      <div class="lx-sym-group">
        <div class="lx-sym-gname">${g.name}</div>
        <div class="lx-sym-grid">
          ${g.items
            .map(
              ([glyph, tex]) =>
                `<button type="button" class="lx-sym-chip" data-tex="${tex}" title="${tex}">${glyph}</button>`
            )
            .join('')}
        </div>
      </div>`
  ).join('');

  // Inline Find & Replace Bar
  const findBar = document.createElement('div');
  findBar.id = 'lx-find-bar';
  findBar.className = 'lx-find-bar hidden';
  findBar.innerHTML = `
    <input id="lx-find-q" class="input lx-find-inp" type="text" placeholder="Find…" aria-label="Find text" />
    <input id="lx-find-rep" class="input lx-find-inp" type="text" placeholder="Replace with…" aria-label="Replace text" />
    <button type="button" id="lx-find-next" class="btn btn-secondary btn-sm">Next</button>
    <button type="button" id="lx-find-replace-all" class="btn btn-secondary btn-sm">Replace All</button>
    <span id="lx-find-count" class="lx-find-count tabular"></span>
    <button type="button" id="lx-find-close" class="btn btn-ghost btn-sm" aria-label="Close find bar">✕</button>`;

  ideShell.insertBefore(readyBar, ideShell.firstChild);
  // Tuck the 8 quick math snippet chips neatly into a toggleable drawer inside .lx-editor-shell
  const existingChips = document.getElementById('data-latex-chips');
  if (existingChips) {
    existingChips.classList.add('lx-snippets-drawer', 'hidden');
    ideShell.insertBefore(existingChips, readyBar.nextSibling);
    ideShell.insertBefore(symPop, existingChips.nextSibling);
  } else {
    ideShell.insertBefore(symPop, readyBar.nextSibling);
  }
  ideShell.insertBefore(findBar, symPop.nextSibling);

  const activeFileBadge = document.getElementById('lx-active-file-badge');
  const snipBtn = document.getElementById('lx-snip-btn');
  const symBtn = document.getElementById('lx-sym-btn');
  const findBtn = document.getElementById('lx-find-btn');

  // ---- Helpers for Inserting / Wrapping Text ----
  function insertAtCursor(snippet, selectToken = '') {
    const val = textarea.value;
    let s = textarea.selectionStart ?? val.length;
    let e = textarea.selectionEnd ?? s;
    const beginDoc = val.match(/\\begin\{document\}/);
    const bodyStart = beginDoc ? beginDoc.index + beginDoc[0].length : 0;
    const endDocIdx = val.lastIndexOf('\\end{document}');
    if (endDocIdx >= 0 && (s < bodyStart || s > endDocIdx)) {
      s = endDocIdx;
      e = endDocIdx;
    }
    textarea.value = val.slice(0, s) + snippet + val.slice(e);
    textarea.focus();
    const idx = selectToken ? snippet.indexOf(selectToken) : -1;
    if (idx >= 0) {
      textarea.setSelectionRange(s + idx, s + idx + selectToken.length);
    } else {
      textarea.setSelectionRange(s + snippet.length, s + snippet.length);
    }
    syncActiveFromTextarea();
    textarea._refreshLatexIde?.();
    syncLatex();
  }

  function wrapSel(before, after, placeholder) {
    const s = textarea.selectionStart ?? 0;
    const e = textarea.selectionEnd ?? s;
    const sel = textarea.value.slice(s, e) || placeholder;
    textarea.value = textarea.value.slice(0, s) + before + sel + after + textarea.value.slice(e);
    textarea.focus();
    textarea.setSelectionRange(s + before.length, s + before.length + sel.length);
    syncActiveFromTextarea();
    textarea._refreshLatexIde?.();
    syncLatex();
  }

  function toggleLineComments() {
    const s = textarea.selectionStart ?? 0;
    const e = textarea.selectionEnd ?? s;
    const val = textarea.value;
    const lineStart = val.lastIndexOf('\n', s - 1) + 1;
    const lineEnd = val.indexOf('\n', e);
    const endPos = lineEnd < 0 ? val.length : lineEnd;
    const block = val.slice(lineStart, endPos).split('\n');
    const allCommented = block.every((l) => /^\s*%/.test(l));
    const next = block
      .map((l) => (allCommented ? l.replace(/^(\s*)%\s?/, '$1') : `% ${l}`))
      .join('\n');
    textarea.value = val.slice(0, lineStart) + next + val.slice(endPos);
    textarea.focus();
    textarea.setSelectionRange(lineStart, lineStart + next.length);
    syncActiveFromTextarea();
    textarea._refreshLatexIde?.();
    syncLatex();
  }

  // ---- File Switching & Rendering Files Bar ----
  function switchFile(fileName) {
    if (!Object.prototype.hasOwnProperty.call(state.files, fileName)) return;
    state.files[state.activeFile] = textarea.value;
    state.activeFile = fileName;
    textarea.value = state.files[fileName];
    if (activeFileBadge) activeFileBadge.textContent = fileName;
    renderFilesBar();
    textarea._refreshLatexIde?.();
    syncLatex();
  }

  function renderFilesBar() {
    if (!filesListEl) return;
    filesListEl.innerHTML = '';

    // Text files (.tex, .bib)
    Object.keys(state.files).forEach((name) => {
      const wrap = document.createElement('div');
      wrap.className = `lx-file-chip${state.activeFile === name ? ' active' : ''}`;

      const btn = document.createElement('button');
      btn.type = 'button';
      btn.className = 'lx-file-chip-go';
      btn.setAttribute('role', 'tab');
      btn.setAttribute('aria-selected', String(state.activeFile === name));
      const icon = name.endsWith('.bib') ? '📚' : name === 'main.tex' ? '★' : '📄';
      btn.textContent = `${icon} ${name}`;
      btn.addEventListener('click', () => switchFile(name));
      wrap.appendChild(btn);

      if (name !== 'main.tex' && name !== 'references.bib') {
        const rm = document.createElement('button');
        rm.type = 'button';
        rm.className = 'lx-file-chip-rm';
        rm.setAttribute('aria-label', `Remove ${name}`);
        rm.textContent = '×';
        rm.addEventListener('click', (e) => {
          e.stopPropagation();
          delete state.files[name];
          if (state.activeFile === name) switchFile('main.tex');
          else {
            persistProject();
            renderFilesBar();
            syncLatex();
          }
        });
        wrap.appendChild(rm);
      }
      filesListEl.appendChild(wrap);
    });

    // Uploaded image chips (click inserts \includegraphics{name})
    Object.keys(state.images).forEach((imgName) => {
      const wrap = document.createElement('div');
      wrap.className = 'lx-file-chip lx-file-img';

      const btn = document.createElement('button');
      btn.type = 'button';
      btn.className = 'lx-file-chip-go';
      btn.title = `Click to insert \\includegraphics{${imgName}} at cursor`;
      btn.textContent = `🖼 ${imgName}`;
      btn.addEventListener('click', () => {
        if (state.activeFile !== 'main.tex' && !state.activeFile.endsWith('.tex')) {
          switchFile('main.tex');
        }
        insertAtCursor(
          `\n\\begin{figure}[h]\n  \\centering\n  \\includegraphics[width=0.8\\linewidth]{${imgName}}\n  \\caption{Caption for ${imgName}.}\n  \\label{fig:${imgName.replace(/[^a-z0-9]/gi, '').toLowerCase()}}\n\\end{figure}\n`,
          `Caption for ${imgName}.`
        );
        showToast(`Inserted figure for ${imgName}`);
      });
      wrap.appendChild(btn);

      const rm = document.createElement('button');
      rm.type = 'button';
      rm.className = 'lx-file-chip-rm';
      rm.setAttribute('aria-label', `Remove ${imgName}`);
      rm.textContent = '×';
      rm.addEventListener('click', (e) => {
        e.stopPropagation();
        delete state.images[imgName];
        renderFilesBar();
        syncLatex();
      });
      wrap.appendChild(rm);
      filesListEl.appendChild(wrap);
    });
  }

  // ---- New File Inline Form ----
  function closeNewFileForm() {
    newFileForm.classList.add('hidden');
    newFileBtn.classList.remove('hidden');
    newFileInput.value = '';
  }

  newFileBtn.addEventListener('click', () => {
    newFileBtn.classList.add('hidden');
    newFileForm.classList.remove('hidden');
    newFileInput.focus();
  });
  newFileCancel.addEventListener('click', closeNewFileForm);

  function addNewFile() {
    let rawName = newFileInput.value.trim().replace(/[^a-zA-Z0-9._-]/g, '');
    if (!rawName) return;
    if (!/\.(tex|bib|txt)$/i.test(rawName)) rawName += '.tex';
    if (!Object.prototype.hasOwnProperty.call(state.files, rawName)) {
      state.files[rawName] = rawName.endsWith('.bib')
        ? `@article{key2026,\n  author = {Author, Name},\n  title  = {Article Title},\n  year   = {2026}\n}\n`
        : `% Include from main.tex using \\input{${rawName.replace(/\.tex$/i, '')}}\n\\section{New Section}\n\n`;
    }
    closeNewFileForm();
    switchFile(rawName);
    persistProject();
    showToast(`Added ${rawName} — include via \\input{${rawName.replace(/\.tex$/i, '')}}`);
  }

  newFileOk.addEventListener('click', addNewFile);
  newFileInput.addEventListener('keydown', (e) => {
    if (e.key === 'Enter') { e.preventDefault(); addNewFile(); }
    else if (e.key === 'Escape') { e.preventDefault(); closeNewFileForm(); }
  });

  // ---- Upload Images / .tex / .bib ----
  uploadBtn.addEventListener('click', () => uploadInput.click());
  uploadInput.addEventListener('change', async () => {
    const list = Array.from(uploadInput.files || []);
    uploadInput.value = '';
    if (!list.length) return;
    let imgCount = 0;
    let txtCount = 0;
    for (const file of list) {
      if (isImageFile(file)) {
        const ready = await normalizeImageFile(file);
        const dataUrl = await new Promise((resolve) => {
          const r = new FileReader();
          r.onload = () => resolve(String(r.result || ''));
          r.readAsDataURL(ready);
        });
        if (dataUrl) {
          state.images[ready.name] = dataUrl;
          imgCount++;
        }
      } else {
        const text = await file.text();
        state.files[file.name] = text;
        txtCount++;
        if (file.name.endsWith('.tex') || file.name.endsWith('.bib')) {
          switchFile(file.name);
        }
      }
    }
    persistProject();
    renderFilesBar();
    syncLatex();
    if (imgCount && txtCount) showToast(`Added ${txtCount} file(s) & ${imgCount} image(s)`);
    else if (imgCount) showToast(`Uploaded ${imgCount} image(s) — click chip to insert \\includegraphics`);
    else if (txtCount) showToast(`Imported ${txtCount} project file(s)`);
    trackEvent('latex_upload_files', { imgCount, txtCount });
  });

  // ---- Export Full Project ZIP (lazy-loads JSZip only on click!) ----
  exportZipBtn.addEventListener('click', async () => {
    syncActiveFromTextarea();
    const prev = exportZipBtn.textContent;
    exportZipBtn.disabled = true;
    exportZipBtn.textContent = 'Zipping…';
    try {
      const JSZip = await ensureJsZip();
      const zip = new JSZip();
      Object.entries(state.files).forEach(([name, content]) => {
        zip.file(name, content);
      });
      Object.entries(state.images).forEach(([name, dataUrl]) => {
        const comma = dataUrl.indexOf(',');
        if (comma >= 0) {
          zip.file(name, dataUrl.slice(comma + 1), { base64: true });
        }
      });
      const blob = await zip.generateAsync({ type: 'blob', compression: 'DEFLATE' });
      downloadBlob(blob, 'sac-norad-latex-project.zip');
      showToast('Exported sac-norad-latex-project.zip (Overleaf / TeX Live ready)');
      trackEvent('latex_export_zip');
    } catch (err) {
      console.error(err);
      showToast('Could not export ZIP archive');
    } finally {
      exportZipBtn.disabled = false;
      exportZipBtn.textContent = prev;
    }
  });

  // ---- Ready Elements Toolbar Actions ----
  readyBar.addEventListener('click', (e) => {
    const btn = e.target.closest('.lx-el-btn');
    if (!btn) return;
    const kind = btn.dataset.el;
    if (kind === 'suggest') {
      textarea._openLatexAutocomplete?.();
      return;
    }
    if (kind === 'snippets' && existingChips) {
      const willOpen = existingChips.classList.contains('hidden');
      existingChips.classList.toggle('hidden', !willOpen);
      snipBtn?.setAttribute('aria-expanded', String(willOpen));
      return;
    }
    if (kind === 'symbols') {
      const willOpen = symPop.classList.contains('hidden');
      symPop.classList.toggle('hidden', !willOpen);
      symBtn.setAttribute('aria-expanded', String(willOpen));
      return;
    }
    if (kind === 'find') {
      const willOpen = findBar.classList.contains('hidden');
      findBar.classList.toggle('hidden', !willOpen);
      findBtn.setAttribute('aria-expanded', String(willOpen));
      if (willOpen) document.getElementById('lx-find-q')?.focus();
      return;
    }

    // Close symbol picker when choosing another action
    symPop.classList.add('hidden');
    symBtn.setAttribute('aria-expanded', 'false');

    if (kind === 'bold') wrapSel('\\textbf{', '}', 'bold text');
    else if (kind === 'italic') wrapSel('\\textit{', '}', 'italic text');
    else if (kind === 'section') insertAtCursor('\n\\section{Section Title}\n\\label{sec:title}\n', 'Section Title');
    else if (kind === 'ul') insertAtCursor('\n\\begin{itemize}\n  \\item First point\n  \\item Second point\n\\end{itemize}\n', 'First point');
    else if (kind === 'ol') insertAtCursor('\n\\begin{enumerate}\n  \\item Step one\n  \\item Step two\n\\end{enumerate}\n', 'Step one');
    else if (kind === 'equation') insertAtCursor('\n\\begin{equation}\n  \\label{eq:result}\n  E = mc^2\n\\end{equation}\n', 'E = mc^2');
    else if (kind === 'inline-math') wrapSel('$', '$', 'x^2 + y^2 = r^2');
    else if (kind === 'figure') {
      const firstImg = Object.keys(state.images)[0] || 'diagram.png';
      insertAtCursor(
        `\n\\begin{figure}[h]\n  \\centering\n  \\includegraphics[width=0.8\\linewidth]{${firstImg}}\n  \\caption{Figure description.}\n  \\label{fig:sample}\n\\end{figure}\n`,
        'Figure description.'
      );
    } else if (kind === 'table') {
      insertAtCursor(
        '\n\\begin{table}[h]\n  \\centering\n  \\caption{Comparison summary.}\n  \\label{tab:summary}\n  \\begin{tabular}{lcc}\n    \\toprule\n    Method & Speed & Accuracy \\\\\n    \\midrule\n    Baseline & 120 ms & 94.2\\% \\\\\n    Local Engine & 12 ms & 99.1\\% \\\\\n    \\bottomrule\n  \\end{tabular}\n\\end{table}\n',
        'Comparison summary.'
      );
    } else if (kind === 'link') wrapSel('\\href{https://sac-norad.net}{', '}', 'link text');
    else if (kind === 'cite') {
      const keys = Array.from(parseBibTex(state.files['references.bib'] || '').keys());
      const firstKey = keys[0] || 'norad2026';
      insertAtCursor(`\\cite{${firstKey}}`, firstKey);
    } else if (kind === 'ref') {
      const lblMatch = textarea.value.match(/\\label\{([^}]+)\}/);
      const key = lblMatch ? lblMatch[1] : 'eq:result';
      const cmd = key.startsWith('eq:') ? `\\eqref{${key}}` : `\\ref{${key}}`;
      insertAtCursor(cmd, key);
    } else if (kind === 'comment') {
      toggleLineComments();
    }
  });

  // Symbol Picker click
  symPop.addEventListener('click', (e) => {
    const chip = e.target.closest('.lx-sym-chip');
    if (!chip) return;
    const tex = chip.dataset.tex || '';
    insertAtCursor(tex);
    symPop.classList.add('hidden');
    symBtn.setAttribute('aria-expanded', 'false');
  });

  // Inline Find & Replace
  const findQ = document.getElementById('lx-find-q');
  const findRep = document.getElementById('lx-find-rep');
  const findNextBtn = document.getElementById('lx-find-next');
  const findRepAllBtn = document.getElementById('lx-find-replace-all');
  const findCount = document.getElementById('lx-find-count');
  const findClose = document.getElementById('lx-find-close');

  function updateFindCount() {
    const q = findQ.value;
    if (!q) { findCount.textContent = ''; return; }
    let count = 0;
    let idx = 0;
    const src = textarea.value;
    while ((idx = src.indexOf(q, idx)) !== -1) {
      count++;
      idx += q.length;
    }
    findCount.textContent = `${count} match${count === 1 ? '' : 'es'}`;
  }

  findQ.addEventListener('input', updateFindCount);
  findNextBtn.addEventListener('click', () => {
    const q = findQ.value;
    if (!q) return;
    const from = (textarea.selectionEnd ?? 0);
    let hit = textarea.value.indexOf(q, from);
    if (hit === -1) hit = textarea.value.indexOf(q, 0);
    if (hit >= 0) {
      textarea.focus();
      textarea.setSelectionRange(hit, hit + q.length);
      updateFindCount();
    } else {
      showToast('No matches found');
    }
  });
  findRepAllBtn.addEventListener('click', () => {
    const q = findQ.value;
    if (!q) return;
    const parts = textarea.value.split(q);
    if (parts.length <= 1) { showToast('No matches to replace'); return; }
    textarea.value = parts.join(findRep.value);
    syncActiveFromTextarea();
    textarea._refreshLatexIde?.();
    syncLatex();
    updateFindCount();
    showToast(`Replaced ${parts.length - 1} occurrence(s)`);
  });
  findClose.addEventListener('click', () => {
    findBar.classList.add('hidden');
    findBtn.setAttribute('aria-expanded', 'false');
    textarea.focus();
  });

  // Keep state synced whenever the user types or external importers/templates load text
  textarea.addEventListener('input', syncActiveFromTextarea);

  renderFilesBar();

  return {
    getRenderContext() {
      syncActiveFromTextarea();
      return {
        mainSource: state.files['main.tex'] ?? textarea.value,
        files: state.files,
        images: state.images,
        bibText: state.files['references.bib'] || '',
        activeFile: state.activeFile,
      };
    },
    setMainSource(tex) {
      state.files['main.tex'] = tex;
      if (state.activeFile !== 'main.tex') {
        state.activeFile = 'main.tex';
        if (activeFileBadge) activeFileBadge.textContent = 'main.tex';
        renderFilesBar();
      }
      textarea.value = tex;
      persistProject();
    },
    loadFiles(fileMap) {
      if (!fileMap || typeof fileMap !== 'object') return;
      const next = {};
      for (const [k, v] of Object.entries(fileMap)) {
        if (typeof k === 'string' && typeof v === 'string') next[k] = v;
      }
      if (!Object.keys(next).length) return;
      state.files = { 'references.bib': DEFAULT_BIB, ...next };
      const mainKey = state.files['main.tex'] !== undefined ? 'main.tex' : Object.keys(state.files)[0];
      state.activeFile = mainKey;
      if (activeFileBadge) activeFileBadge.textContent = mainKey;
      textarea.value = state.files[mainKey] || '';
      renderFilesBar();
      persistProject();
    },
    addImage(name, dataUrl) {
      state.images[name] = dataUrl;
      renderFilesBar();
      syncLatex();
    },
  };
}
