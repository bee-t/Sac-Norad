// Lightweight Offline LaTeX IDE Engine for Sac-Norad (sac-norad.net)
// Features: Real-time syntax highlighting, synced line-number gutter, 65+ command IntelliSense
// autocomplete, auto-pairing & \begin...\end auto-close, code formatter, live linter,
// clickable document outline, 5 student templates, local auto-save & Split/Focus modes.

import { showToast, trackEvent } from '../utils.js';
import { extractBracedArg } from './latexRenderer.js';

const DRAFT_KEY = 'sac-norad-latex-ide-draft-v1';

export const LATEX_COMPLETIONS = [
  // Core Math
  { cmd: '\\frac', insert: '\\frac{|}{}', desc: 'Fraction a/b', cat: 'Math' },
  { cmd: '\\sqrt', insert: '\\sqrt{|}', desc: 'Square root', cat: 'Math' },
  { cmd: '\\sum', insert: '\\sum_{i=1}^{n} |', desc: 'Summation', cat: 'Math' },
  { cmd: '\\prod', insert: '\\prod_{i=1}^{n} |', desc: 'Product', cat: 'Math' },
  { cmd: '\\int', insert: '\\int_{a}^{b} | \\,dx', desc: 'Definite integral', cat: 'Math' },
  { cmd: '\\iint', insert: '\\iint_{D} | \\,dA', desc: 'Double integral', cat: 'Math' },
  { cmd: '\\oint', insert: '\\oint_{C} | \\,ds', desc: 'Contour integral', cat: 'Math' },
  { cmd: '\\lim', insert: '\\lim_{x \\to 0} |', desc: 'Limit', cat: 'Math' },
  { cmd: '\\partial', insert: '\\partial', desc: 'Partial derivative ∂', cat: 'Math' },
  { cmd: '\\nabla', insert: '\\nabla', desc: 'Gradient / Del ∇', cat: 'Math' },
  { cmd: '\\infty', insert: '\\infty', desc: 'Infinity ∞', cat: 'Math' },
  { cmd: '\\approx', insert: '\\approx', desc: 'Approximately ≈', cat: 'Math' },
  { cmd: '\\neq', insert: '\\neq', desc: 'Not equal ≠', cat: 'Math' },
  { cmd: '\\leq', insert: '\\leq', desc: 'Less or equal ≤', cat: 'Math' },
  { cmd: '\\geq', insert: '\\geq', desc: 'Greater or equal ≥', cat: 'Math' },
  { cmd: '\\pm', insert: '\\pm', desc: 'Plus-minus ±', cat: 'Math' },
  { cmd: '\\cdot', insert: '\\cdot', desc: 'Dot multiply ·', cat: 'Math' },
  { cmd: '\\times', insert: '\\times', desc: 'Cross multiply ×', cat: 'Math' },
  { cmd: '\\to', insert: '\\to', desc: 'Right arrow →', cat: 'Math' },
  { cmd: '\\implies', insert: '\\implies', desc: 'Implies ⟹', cat: 'Math' },
  { cmd: '\\iff', insert: '\\iff', desc: 'If and only if ⟺', cat: 'Math' },
  { cmd: '\\in', insert: '\\in', desc: 'Element of ∈', cat: 'Math' },
  { cmd: '\\subset', insert: '\\subset', desc: 'Subset ⊂', cat: 'Math' },
  { cmd: '\\forall', insert: '\\forall', desc: 'For all ∀', cat: 'Math' },
  { cmd: '\\exists', insert: '\\exists', desc: 'Exists ∃', cat: 'Math' },
  { cmd: '\\vec', insert: '\\vec{|}', desc: 'Vector arrow', cat: 'Math' },
  { cmd: '\\hat', insert: '\\hat{|}', desc: 'Hat accent', cat: 'Math' },
  { cmd: '\\bar', insert: '\\bar{|}', desc: 'Overbar / mean', cat: 'Math' },
  { cmd: '\\mathbf', insert: '\\mathbf{|}', desc: 'Bold math vector/matrix', cat: 'Math' },
  { cmd: '\\mathbb', insert: '\\mathbb{|}', desc: 'Blackboard bold (ℝ, ℕ)', cat: 'Math' },
  { cmd: '\\mathcal', insert: '\\mathcal{|}', desc: 'Calligraphic math', cat: 'Math' },
  { cmd: '\\text', insert: '\\text{|}', desc: 'Upright text inside math', cat: 'Math' },
  { cmd: '\\left(', insert: '\\left( | \\right)', desc: 'Auto-sized parentheses', cat: 'Math' },
  { cmd: '\\quad', insert: '\\quad', desc: 'Horizontal math space', cat: 'Math' },
  // Greek
  { cmd: '\\alpha', insert: '\\alpha', desc: 'Greek α', cat: 'Greek' },
  { cmd: '\\beta', insert: '\\beta', desc: 'Greek β', cat: 'Greek' },
  { cmd: '\\gamma', insert: '\\gamma', desc: 'Greek γ', cat: 'Greek' },
  { cmd: '\\delta', insert: '\\delta', desc: 'Greek δ', cat: 'Greek' },
  { cmd: '\\Delta', insert: '\\Delta', desc: 'Greek Δ', cat: 'Greek' },
  { cmd: '\\epsilon', insert: '\\varepsilon', desc: 'Greek ε', cat: 'Greek' },
  { cmd: '\\theta', insert: '\\theta', desc: 'Greek θ', cat: 'Greek' },
  { cmd: '\\lambda', insert: '\\lambda', desc: 'Greek λ', cat: 'Greek' },
  { cmd: '\\mu', insert: '\\mu', desc: 'Greek μ', cat: 'Greek' },
  { cmd: '\\pi', insert: '\\pi', desc: 'Greek π', cat: 'Greek' },
  { cmd: '\\sigma', insert: '\\sigma', desc: 'Greek σ', cat: 'Greek' },
  { cmd: '\\Sigma', insert: '\\Sigma', desc: 'Greek Σ', cat: 'Greek' },
  { cmd: '\\omega', insert: '\\omega', desc: 'Greek ω', cat: 'Greek' },
  { cmd: '\\Omega', insert: '\\Omega', desc: 'Greek Ω', cat: 'Greek' },
  // Environments (auto-expand full block)
  { cmd: '\\begin{equation}', insert: '\\begin{equation}\n  |\n\\end{equation}', desc: 'Numbered equation block', cat: 'Env' },
  { cmd: '\\begin{align}', insert: '\\begin{align}\n  a &= | \\\\\n  b &= c\n\\end{align}', desc: 'Aligned multi-line equations', cat: 'Env' },
  { cmd: '\\begin{pmatrix}', insert: '\\begin{pmatrix}\n  a & b \\\\\n  c & |\n\\end{pmatrix}', desc: 'Parenthesized matrix', cat: 'Env' },
  { cmd: '\\begin{bmatrix}', insert: '\\begin{bmatrix}\n  1 & 0 \\\\\n  0 & |\n\\end{bmatrix}', desc: 'Bracketed matrix', cat: 'Env' },
  { cmd: '\\begin{cases}', insert: '\\begin{cases}\n  | & x \\ge 0 \\\\\n  -x & x < 0\n\\end{cases}', desc: 'Piecewise cases', cat: 'Env' },
  { cmd: '\\begin{itemize}', insert: '\\begin{itemize}\n  \\item |\n  \\item \n\\end{itemize}', desc: 'Bulleted list', cat: 'Env' },
  { cmd: '\\begin{enumerate}', insert: '\\begin{enumerate}\n  \\item |\n  \\item \n\\end{enumerate}', desc: 'Numbered list', cat: 'Env' },
  { cmd: '\\begin{tabular}', insert: '\\begin{tabular}{lcc}\n  \\hline\n  Metric & Trial 1 & Trial 2 \\\\\n  \\hline\n  | & 0.94 & 0.97 \\\\\n  \\hline\n\\end{tabular}', desc: 'Formatted table', cat: 'Env' },
  { cmd: '\\begin{abstract}', insert: '\\begin{abstract}\n  |\n\\end{abstract}', desc: 'Paper abstract box', cat: 'Env' },
  { cmd: '\\begin{theorem}', insert: '\\begin{theorem}\n  |\n\\end{theorem}', desc: 'Theorem callout box', cat: 'Env' },
  { cmd: '\\begin{proof}', insert: '\\begin{proof}\n  |\n\\end{proof}', desc: 'Proof block with QED ∎', cat: 'Env' },
  // Document structure & formatting
  { cmd: '\\title', insert: '\\title{|}', desc: 'Document title', cat: 'Doc' },
  { cmd: '\\author', insert: '\\author{|}', desc: 'Document author', cat: 'Doc' },
  { cmd: '\\date', insert: '\\date{|}', desc: 'Document date', cat: 'Doc' },
  { cmd: '\\section', insert: '\\section{|}', desc: 'Top-level section', cat: 'Doc' },
  { cmd: '\\subsection', insert: '\\subsection{|}', desc: 'Subsection heading', cat: 'Doc' },
  { cmd: '\\subsubsection', insert: '\\subsubsection{|}', desc: 'Sub-subsection heading', cat: 'Doc' },
  { cmd: '\\textbf', insert: '\\textbf{|}', desc: 'Bold text', cat: 'Doc' },
  { cmd: '\\textit', insert: '\\textit{|}', desc: 'Italic text', cat: 'Doc' },
  { cmd: '\\emph', insert: '\\emph{|}', desc: 'Emphasized text', cat: 'Doc' },
  { cmd: '\\texttt', insert: '\\texttt{|}', desc: 'Monospace code text', cat: 'Doc' },
  { cmd: '\\underline', insert: '\\underline{|}', desc: 'Underlined text', cat: 'Doc' },
  { cmd: '\\cite', insert: '\\cite{|}', desc: 'Bibliography citation', cat: 'Doc' },
  { cmd: '\\footnote', insert: '\\footnote{|}', desc: 'Inline footnote', cat: 'Doc' },
];

export const LATEX_TEMPLATES = {
  notes: `\\documentclass[11pt]{article}
\\title{Sac-Norad Offline \\LaTeX{} Studio}
\\author{Sac Norad}
\\date{\\today}

\\begin{document}
\\maketitle

\\begin{abstract}
Typeset \\textbf{publication-grade equations}, tables, TikZ diagrams, and BibTeX references 100\\% locally in your browser with zero uploads.
\\end{abstract}

\\section{Introduction}\\label{sec:intro}
Write normally in \\texttt{main.tex} or switch to \\texttt{references.bib} in the left \\textbf{Files} panel. Cross-references like Section~\\ref{sec:math} and citations like \\cite{norad2026} resolve automatically at \\href{https://sac-norad.net}{sac-norad.net}.

\\begin{itemize}
  \\item Instant local KaTeX rendering (\\textit{no cloud compile queue})
  \\item Multi-file workspace with image uploads \\& Overleaf-ready \\textbf{ZIP} export
\\end{itemize}

\\section{Mathematics}\\label{sec:math}
Inline math like $E = mc^2$ and $\\nabla \\cdot \\mathbf{E} = \\frac{\\rho}{\\varepsilon_0}$ renders as you type, alongside numbered equations:
\\begin{equation}\\label{eq:gauss}
  \\int_{-\\infty}^{\\infty} e^{-x^2}\\,dx = \\sqrt{\\pi}
\\end{equation}
Equation~\\eqref{eq:gauss} is the Gaussian integral. Matrices render cleanly too:
$$
\\mathbf{A} = \\begin{pmatrix}
  \\cos\\theta & -\\sin\\theta \\\\
  \\sin\\theta & \\cos\\theta
\\end{pmatrix}, \\quad \\det(\\mathbf{A}) = 1
$$

\\begin{theorem}
Every document edited in Sac-Norad stays strictly in browser RAM with zero server round-trips.
\\end{theorem}

\\section{Tables \\& Figures}\\label{sec:figs}
\\begin{table}[h]
  \\centering
  \\caption{Local vs. cloud typesetting comparison.}
  \\begin{tabular}{lcc}
    \\toprule
    Engine & Render Time & Privacy \\\\
    \\midrule
    Sac-Norad KaTeX & <15 ms & 100\\% Local \\\\
    Cloud Compiler & 2--10 s & Uploaded \\\\
    \\bottomrule
  \\end{tabular}
\\end{table}

\\begin{figure}[h]
  \\centering
  \\begin{tikzpicture}
    \\draw[thick, blue!70!black] (0,0) circle (0.9);
    \\fill[orange!80!red] (1.5,-0.55) rectangle (2.65,0.55);
    \\draw[->, thick] (-1.3,0) -- (3.1,0) node[right] {$x$};
  \\end{tikzpicture}
  \\caption{Inline TikZ vector diagram rendered live in SVG.}
\\end{figure}

Upload local photos via \\textbf{↑ Up} and include them with \\verb|\\includegraphics{photo.png}|.

\\bibliographystyle{plain}
\\bibliography{references}
\\end{document}`,

  homework: `\\title{Problem Set 4 — Multivariable Calculus}
\\author{Alex Rivera · Student ID 204819}
\\date{Fall Semester 2026}

\\section{Problem 1: Gradient & Directional Derivative}
Let $f(x, y) = x^2 y + e^{xy}$. Compute $\\nabla f(x, y)$ and evaluate at $(1, 0)$.

\\begin{proof}
Taking partial derivatives with respect to $x$ and $y$:
$$
\\begin{aligned}
  \\frac{\\partial f}{\\partial x} &= 2xy + y e^{xy} \\\\
  \\frac{\\partial f}{\\partial y} &= x^2 + x e^{xy}
\\end{aligned}
$$
Evaluating at $(1, 0)$ gives $\\nabla f(1, 0) = (0, 2)$.
\\end{proof}

\\section{Problem 2: Convergence Test}
Show that the $p$-series $\\sum_{n=1}^{\\infty} \\frac{1}{n^2}$ converges.

\\begin{enumerate}
  \\item Notice $f(x) = x^{-2}$ is positive, continuous, and decreasing on $[1, \\infty)$.
  \\item By the integral test, $\\int_{1}^{\\infty} x^{-2}\\,dx = \\left[-\\frac{1}{x}\\right]_1^{\\infty} = 1 < \\infty$.
\\end{enumerate}`,

  lab: `\\title{Lab Report: Simple Harmonic Oscillation}
\\author{Department of Physics · Group B}
\\date{December 2026}

\\begin{abstract}
We measure the period $T$ of a simple pendulum across five string lengths $L$ and verify the theoretical relation $T = 2\\pi\\sqrt{L/g}$ to estimate gravitational acceleration $g$.
\\end{abstract}

\\section{Theoretical Model}
For small angles ($\\theta < 10^\\circ$), the equation of motion simplifies to:
$$
\\frac{d^2\\theta}{dt^2} + \\frac{g}{L}\\theta = 0 \\implies T = 2\\pi\\sqrt{\\frac{L}{g}}
$$

\\section{Experimental Measurements}
\\begin{tabular}{lccc}
  \\hline
  Length $L$ (m) & Mean $T$ (s) & $T^2$ ($\\text{s}^2$) & Est. $g$ ($\\text{m/s}^2$) \\\\
  \\hline
  0.40 & 1.27 & 1.61 & 9.81 \\\\
  0.60 & 1.56 & 2.43 & 9.75 \\\\
  0.80 & 1.80 & 3.24 & 9.75 \\\\
  1.00 & 2.01 & 4.04 & 9.77 \\\\
  \\hline
\\end{tabular}

\\section{Conclusion}
Linear regression of $T^2$ vs. $L$ yields $g = 9.77 \\pm 0.05\\,\\text{m/s}^2$, within $0.4\\%$ of the standard value \\cite{nist2024}.`,

  paper: `\\title{Privacy-First Browser Computation for Academic Workflows}
\\author{Sac Norad · University Computer Science Lab}
\\date{2026}

\\begin{abstract}
Modern WebAssembly and client-side JavaScript engines enable zero-upload scientific typesetting, encryption, and data analysis directly inside standard web browsers.
\\end{abstract}

\\section{Introduction}
Cloud-hosted editors introduce latency, account walls, and privacy risks for unpublished manuscripts \\cite{norad2026}.

\\begin{theorem}
For any bounded local workload of size $N$, zero-upload client execution eliminates network transfer latency $T_{\\text{net}} = \\frac{2N}{B} + \\text{RTT}$.
\\end{theorem}

\\section{Methodology}
\\begin{itemize}
  \\item \\textbf{Offline Integrity:} Subresource Integrity (SHA-384) verifies cached bundles.
  \\item \\textbf{Instant Preview:} Incremental KaTeX rendering targets $< 16\\,\\text{ms}$ per keystroke.
\\end{itemize}`,

  cheatsheet: `\\title{Exam Quick Reference — Math & Statistics}

\\section{Calculus}
$$
\\frac{d}{dx}(u v) = u'v + uv', \\quad \\int u\\,dv = uv - \\int v\\,du
$$

\\section{Probability & Statistics}
$$
\\mu = \\frac{1}{n}\\sum_{i=1}^{n} x_i, \\quad \\sigma = \\sqrt{\\frac{1}{n}\\sum_{i=1}^{n}(x_i - \\mu)^2}, \\quad P(A|B) = \\frac{P(B|A)P(A)}{P(B)}
$$

\\section{Piecewise & Matrices}
$$
|x| = \\begin{cases}
  x & \\text{if } x \\ge 0 \\\\
  -x & \\text{if } x < 0
\\end{cases}, \\quad \\det\\begin{bmatrix} a & b \\\\ c & d \\end{bmatrix} = ad - bc
$$`,
};

function escHtml(str) {
  return String(str || '')
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;');
}

export function highlightLatex(src) {
  // Tokenize comments, environments, commands, math delimiters, and braces cleanly
  const lines = String(src || '').split('\n');
  return lines
    .map((line) => {
      // Split comment portion (unescaped %)
      let code = line;
      let comment = '';
      const cIdx = line.search(/(?<!\\)%/);
      if (cIdx >= 0) {
        code = line.slice(0, cIdx);
        comment = line.slice(cIdx);
      }

      let out = escHtml(code)
        // Environments \begin{...} and \end{...}
        .replace(/(\\(?:begin|end))(\{[^}]*\})/g, '<span class="lx-env">$1</span><span class="lx-brace">$2</span>')
        // Math delimiters $$, $, \[, \], \(, \)
        .replace(/(\$\$|\$|\\\[|\\\]|\\\(|\\\))/g, '<span class="lx-math">$1</span>')
        // Commands \word
        .replace(/(\\[a-zA-Z@]+\*?)/g, (m) => (m === '\\begin' || m === '\\end' ? m : `<span class="lx-cmd">${m}</span>`))
        // Braces & brackets
        .replace(/([{}[\]&amp;])/g, (m) => (m === '{' || m === '}' || m === '[' || m === ']' ? `<span class="lx-brace">${m}</span>` : m));

      if (comment) out += `<span class="lx-com">${escHtml(comment)}</span>`;
      return out;
    })
    .join('\n') + '\n';
}

export function formatLatexSource(src) {
  const lines = String(src || '').replace(/\r\n/g, '\n').split('\n');
  const out = [];
  let indent = 0;
  let inDisplayMath = false;
  let blankStreak = 0;

  for (let raw of lines) {
    const trimmed = raw.trim();
    if (!trimmed) {
      blankStreak++;
      if (blankStreak <= 1 && out.length > 0) out.push('');
      continue;
    }
    blankStreak = 0;

    if (trimmed === '$$') {
      if (inDisplayMath) {
        indent = Math.max(0, indent - 1);
        out.push('  '.repeat(indent) + '$$');
        inDisplayMath = false;
      } else {
        out.push('  '.repeat(indent) + '$$');
        indent++;
        inDisplayMath = true;
      }
      continue;
    }

    const startsEnd = /^\\end\{[^}]+\}/.test(trimmed);
    if (startsEnd) indent = Math.max(0, indent - 1);

    // Ensure clean blank line before \section headings
    if (/^\\(?:section|subsection)\*?\{/.test(trimmed) && out.length > 0 && out[out.length - 1] !== '') {
      out.push('');
    }

    out.push('  '.repeat(indent) + trimmed);

    const opensBegin = /\\begin\{[^}]+\}/.test(trimmed) && !/\\end\{[^}]+\}/.test(trimmed);
    if (opensBegin) indent++;
  }

  return out.join('\n').trim();
}

export function lintLatexSource(src) {
  const issues = [];
  const lines = String(src || '').split('\n');
  const envStack = [];
  let braceDepth = 0;
  let inDisplay = false;
  let displayOpenLine = 1;

  for (let i = 0; i < lines.length; i++) {
    const ln = i + 1;
    const cIdx = lines[i].search(/(?<!\\)%/);
    const code = cIdx >= 0 ? lines[i].slice(0, cIdx) : lines[i];

    // Check $$ pairs
    const ddMatches = code.match(/\$\$/g);
    if (ddMatches) {
      for (const _ of ddMatches) {
        inDisplay = !inDisplay;
        if (inDisplay) displayOpenLine = ln;
      }
    }

    // Check single inline $ balance per line (outside $$)
    if (!inDisplay) {
      const stripped = code.replace(/\$\$/g, '').replace(/\\\$/g, '');
      const singles = (stripped.match(/\$/g) || []).length;
      if (singles % 2 !== 0) {
        issues.push({ line: ln, msg: `Unclosed inline $ on line ${ln}` });
      }
    }

    // Check braces { }
    for (let j = 0; j < code.length; j++) {
      if (code[j] === '\\') { j++; continue; }
      if (code[j] === '{') braceDepth++;
      else if (code[j] === '}') {
        braceDepth--;
        if (braceDepth < 0) {
          issues.push({ line: ln, msg: `Extra closing '}' on line ${ln}` });
          braceDepth = 0;
        }
      }
    }

    // Check \begin{env} / \end{env}
    const envRe = /\\(begin|end)\{([^}]+)\}/g;
    let m;
    while ((m = envRe.exec(code)) !== null) {
      if (m[1] === 'begin') {
        envStack.push({ name: m[2], line: ln });
      } else {
        const top = envStack.pop();
        if (!top) {
          issues.push({ line: ln, msg: `Unexpected \\end{${m[2]}} on line ${ln}` });
        } else if (top.name !== m[2]) {
          issues.push({ line: ln, msg: `Mismatched \\end{${m[2]}} (expected \\end{${top.name}} from line ${top.line})` });
        }
      }
    }
  }

  if (inDisplay) issues.push({ line: displayOpenLine, msg: `Unclosed $$ display math from line ${displayOpenLine}` });
  if (braceDepth > 0) issues.push({ line: lines.length, msg: `${braceDepth} unclosed '{' brace${braceDepth === 1 ? '' : 's'}` });
  for (const unclosed of envStack) {
    issues.push({ line: unclosed.line, msg: `Unclosed \\begin{${unclosed.name}} on line ${unclosed.line}` });
  }
  return issues;
}

export function initLatexIde(textarea, previewEl, syncLatex) {
  if (!textarea || textarea.dataset.lxIdeReady) return;
  textarea.dataset.lxIdeReady = '1';

  const pane = document.getElementById('data-pane-latex');
  const splitGrid = pane?.querySelector('.two-col-io');
  const leftCol = textarea.parentElement;
  if (!pane || !splitGrid || !leftCol) return;

  // 1. Unified Calm Top Command Bar (absorbs status & export buttons — cuts 6 stacked rows to 1!)
  const oldToolbarRow = pane.querySelector(':scope > .toolbar-row');
  const commandBar = document.createElement('div');
  commandBar.className = 'lx-command-bar';
  commandBar.innerHTML = `
    <div class="lx-ide-group">
      <button type="button" id="lx-sidebar-toggle" class="btn btn-secondary btn-sm lx-sidebar-btn" title="Toggle Files & Outline sidebar" aria-expanded="true">◧ Files</button>
      <button type="button" id="lx-width-toggle" class="btn btn-secondary btn-sm lx-sidebar-btn" title="Toggle between standard and full-screen width" aria-pressed="false">↔ Full Width</button>
      <select id="lx-template-sel" class="select" style="width:auto;padding:4px 8px;font-size:12px;" aria-label="LaTeX template">
        <option value="">Template…</option>
        <option value="notes">All-Elements Showcase (Default)</option>
        <option value="homework">Homework / Problem Set</option>
        <option value="lab">Lab Report (with Table)</option>
        <option value="paper">Research Paper (Abstract + Theorem)</option>
        <option value="cheatsheet">Exam Math Cheat Sheet</option>
      </select>
      <button type="button" id="lx-fmt-btn" class="btn btn-secondary btn-sm" title="Auto-indent & format LaTeX (Ctrl+Shift+F)">Format</button>
      <button type="button" id="lx-import-jump" class="btn btn-secondary btn-sm" title="Convert Word (.docx), Google Docs or PDF to LaTeX">Import .docx</button>
    </div>
    <div class="lx-ide-group lx-command-right">
      <span id="lx-status-slot"></span>
      <div class="segmented" style="padding:2px;" role="group" aria-label="Editor layout">
        <button type="button" class="lx-view-btn active" data-layout="split" style="padding:4px 10px;font-size:12px;">Split</button>
        <button type="button" class="lx-view-btn" data-layout="editor" style="padding:4px 10px;font-size:12px;">Editor</button>
        <button type="button" class="lx-view-btn" data-layout="preview" style="padding:4px 10px;font-size:12px;">Preview</button>
      </div>
      <div id="lx-export-slot" class="lx-export-slot"></div>
    </div>`;
  splitGrid.parentNode.insertBefore(commandBar, splitGrid);

  // Move existing status badge & export buttons cleanly into the unified command bar
  const statusSlot = document.getElementById('lx-status-slot');
  const exportSlot = document.getElementById('lx-export-slot');
  const statusBadge = document.getElementById('data-latex-status');
  if (statusBadge && statusSlot) statusSlot.replaceWith(statusBadge);
  const copyBtn = document.getElementById('data-latex-copy');
  const handoffBtn = document.getElementById('data-latex-handoff');
  const dlTexBtn = document.getElementById('data-latex-dl-tex');
  const dlHtmlBtn = document.getElementById('data-latex-dl-html');
  const printBtn = document.getElementById('data-latex-print-pdf');
  if (copyBtn) { copyBtn.textContent = 'Copy'; copyBtn.title = 'Copy LaTeX source'; exportSlot.appendChild(copyBtn); }
  if (handoffBtn) { handoffBtn.textContent = '📱 Phone'; handoffBtn.title = 'Continue on Phone (QR / Private Link)'; exportSlot.appendChild(handoffBtn); }
  if (dlTexBtn) { dlTexBtn.textContent = '.tex'; dlTexBtn.title = 'Download .tex file'; exportSlot.appendChild(dlTexBtn); }
  if (dlHtmlBtn) { dlHtmlBtn.textContent = '.html'; dlHtmlBtn.title = 'Download standalone HTML'; exportSlot.appendChild(dlHtmlBtn); }
  if (printBtn) { printBtn.textContent = 'Print PDF'; printBtn.title = 'Print or Save as PDF'; exportSlot.appendChild(printBtn); }
  if (oldToolbarRow) oldToolbarRow.classList.add('hidden');

  // 2. 3-Pane Desktop IDE Workbench (Collapsible Left Files + Outline Sidebar | Editor | Live Preview)
  const workbench = document.createElement('div');
  workbench.id = 'lx-workbench';
  workbench.className = 'lx-workbench';

  const sidebar = document.createElement('aside');
  sidebar.id = 'lx-sidebar';
  sidebar.className = 'lx-sidebar';
  sidebar.setAttribute('aria-label', 'Project files and document outline');
  sidebar.innerHTML = `
    <div id="lx-sidebar-files-slot" class="lx-sidebar-sec"></div>
    <div class="lx-sidebar-sec lx-sidebar-outline-sec">
      <div class="lx-sidebar-head">Outline</div>
      <div id="lx-outline-bar" class="lx-outline-bar"></div>
    </div>`;

  splitGrid.parentNode.insertBefore(workbench, splitGrid);
  workbench.appendChild(sidebar);
  workbench.appendChild(splitGrid);

  // Drag-to-resize vertical height handle right below the 3-pane workbench
  const resizeHandle = document.createElement('div');
  resizeHandle.id = 'lx-resize-handle';
  resizeHandle.className = 'lx-resize-handle';
  resizeHandle.setAttribute('role', 'separator');
  resizeHandle.setAttribute('aria-orientation', 'horizontal');
  resizeHandle.setAttribute('aria-label', 'Drag to resize LaTeX workspace height (double-click to reset)');
  resizeHandle.setAttribute('tabindex', '0');
  resizeHandle.title = 'Drag to resize height · Double-click to reset';
  resizeHandle.innerHTML = '<span class="lx-resize-pill" aria-hidden="true"></span>';
  workbench.parentNode.insertBefore(resizeHandle, workbench.nextSibling);

  const HEIGHT_STORAGE_KEY = 'sac-norad-latex-height-v1';
  const MIN_WB_H = 220;
  const MAX_WB_H = 1150;
  const clampHeight = (h) => Math.max(MIN_WB_H, Math.min(MAX_WB_H, Math.round(h)));

  const applyWbHeight = (px, persist = true) => {
    if (px === null) {
      workbench.style.removeProperty('--lx-wb-height');
      if (persist && !window.location.search.includes('testRun=')) {
        try { localStorage.removeItem(HEIGHT_STORAGE_KEY); } catch {}
      }
      return;
    }
    const clamped = clampHeight(px);
    workbench.style.setProperty('--lx-wb-height', `${clamped}px`);
    if (persist && !window.location.search.includes('testRun=')) {
      try { localStorage.setItem(HEIGHT_STORAGE_KEY, String(clamped)); } catch {}
    }
  };

  if (!window.location.search.includes('testRun=')) {
    try {
      const savedH = Number(localStorage.getItem(HEIGHT_STORAGE_KEY));
      if (Number.isFinite(savedH) && savedH >= MIN_WB_H && savedH <= MAX_WB_H) {
        applyWbHeight(savedH, false);
      }
    } catch {}
  }

  let dragStartY = 0;
  let dragStartH = 0;
  let dragging = false;

  const getActivePaneEl = () => {
    const ed = workbench.querySelector('.lx-editor-shell');
    const pv = workbench.querySelector('.lx-preview-shell');
    if (ed && ed.getBoundingClientRect().height > 0) return ed;
    if (pv && pv.getBoundingClientRect().height > 0) return pv;
    return workbench;
  };

  resizeHandle.addEventListener('pointerdown', (e) => {
    e.preventDefault();
    dragging = true;
    dragStartY = e.clientY;
    dragStartH = getActivePaneEl().getBoundingClientRect().height;
    resizeHandle.classList.add('dragging');
    document.body.classList.add('lx-resizing');
    try { resizeHandle.setPointerCapture(e.pointerId); } catch {}
  });

  resizeHandle.addEventListener('pointermove', (e) => {
    if (!dragging) return;
    // When Split mode stacks vertically (<= 820px), both panes grow together so halve delta for 1:1 tracking
    const isStackedSplit =
      window.innerWidth <= 820 &&
      !splitGrid.classList.contains('lx-mode-editor') &&
      !splitGrid.classList.contains('lx-mode-preview');
    const dy = (e.clientY - dragStartY) * (isStackedSplit ? 0.5 : 1);
    applyWbHeight(dragStartH + dy, false);
  });

  const endDrag = (e) => {
    if (!dragging) return;
    dragging = false;
    resizeHandle.classList.remove('dragging');
    document.body.classList.remove('lx-resizing');
    if (e && typeof e.pointerId === 'number') {
      try { resizeHandle.releasePointerCapture(e.pointerId); } catch {}
    }
    const cur = parseInt(workbench.style.getPropertyValue('--lx-wb-height'), 10);
    if (Number.isFinite(cur)) applyWbHeight(cur, true);
  };

  resizeHandle.addEventListener('pointerup', endDrag);
  resizeHandle.addEventListener('pointercancel', endDrag);
  resizeHandle.addEventListener('dblclick', () => {
    applyWbHeight(null, true);
    showToast('Reset LaTeX workspace height');
  });
  resizeHandle.addEventListener('keydown', (e) => {
    const cur = getActivePaneEl().getBoundingClientRect().height;
    if (e.key === 'ArrowDown') { e.preventDefault(); applyWbHeight(cur + 32, true); }
    else if (e.key === 'ArrowUp') { e.preventDefault(); applyWbHeight(cur - 32, true); }
    else if (e.key === 'Home') { e.preventDefault(); applyWbHeight(null, true); }
  });

  const outlineBar = document.getElementById('lx-outline-bar');
  const sidebarToggleBtn = document.getElementById('lx-sidebar-toggle');
  const setSidebarOpen = (open) => {
    workbench.classList.toggle('lx-sidebar-collapsed', !open);
    if (sidebarToggleBtn) {
      sidebarToggleBtn.setAttribute('aria-expanded', String(open));
      sidebarToggleBtn.classList.toggle('active', open);
    }
  };
  // Open by default on wide desktops (>= 1320px); 1-click toggle on narrower laptops & phones
  setSidebarOpen(window.innerWidth >= 1320);
  let lastWasNarrow = window.innerWidth < 980;
  window.addEventListener('resize', () => {
    const isNarrow = window.innerWidth < 980;
    if (isNarrow && !lastWasNarrow) setSidebarOpen(false);
    lastWasNarrow = isNarrow;
  });
  sidebarToggleBtn?.addEventListener('click', () => {
    setSidebarOpen(workbench.classList.contains('lx-sidebar-collapsed'));
  });

  // Full-Width Screen Toggle (synced across ALL Data Studio sub-pages via shared event)
  const dataStudioView = document.getElementById('view-data-studio');
  const widthToggleBtn = document.getElementById('lx-width-toggle');
  const WIDTH_STORAGE_KEY = 'sac-norad-latex-fullwidth-v1';

  const syncWidthButton = (wide) => {
    if (!widthToggleBtn) return;
    widthToggleBtn.classList.toggle('active', wide);
    widthToggleBtn.setAttribute('aria-pressed', String(wide));
    widthToggleBtn.textContent = wide ? '⇥ Standard' : '↔ Full Width';
    widthToggleBtn.title = wide ? 'Return Data Studio to standard width' : 'Expand Data Studio to full screen width';
  };

  const setFullWidth = (wide, persist = true) => {
    if (!dataStudioView) return;
    dataStudioView.classList.toggle('lx-fullwidth', wide);
    syncWidthButton(wide);
    if (persist && !window.location.search.includes('testRun=')) {
      try { localStorage.setItem(WIDTH_STORAGE_KEY, wide ? '1' : '0'); } catch {}
    }
    window.dispatchEvent(new CustomEvent('sac-norad:data-width', { detail: { wide } }));
  };

  if (!window.location.search.includes('testRun=')) {
    try {
      if (localStorage.getItem(WIDTH_STORAGE_KEY) === '1') setFullWidth(true, false);
    } catch {}
  }

  window.addEventListener('sac-norad:data-width', (e) => {
    syncWidthButton(Boolean(e.detail?.wide));
  });

  widthToggleBtn?.addEventListener('click', () => {
    const next = !dataStudioView?.classList.contains('lx-fullwidth');
    setFullWidth(next, true);
    showToast(next ? 'Expanded Data Studio to full width' : 'Restored standard width');
    trackEvent('latex_width_toggle', { wide: next });
  });

  // Hide verbose field labels visually (keep screen-reader accessible) & align Preview shell
  const srcLabel = leftCol.querySelector('label[for="data-latex-input"]');
  if (srcLabel) srcLabel.classList.add('sr-only');
  const rightCol = previewEl?.parentElement;
  const prevLabel = rightCol?.querySelector('.field-label');
  if (prevLabel) prevLabel.classList.add('sr-only');

  if (previewEl && rightCol && !rightCol.querySelector('.lx-preview-shell')) {
    const prevShell = document.createElement('div');
    prevShell.className = 'lx-preview-shell';
    prevShell.innerHTML = `
      <div class="lx-preview-head">
        <span class="lx-preview-title">Live Typeset Preview</span>
        <span class="lx-preview-hint">Instant KaTeX · 100% Local</span>
      </div>`;
    rightCol.insertBefore(prevShell, previewEl);
    prevShell.appendChild(previewEl);
  }

  // 3. Wrap existing #data-latex-input inside IDE Editor Box (gutter + highlight overlay + textarea + statusbar)
  const ideWrap = document.createElement('div');
  ideWrap.className = 'lx-editor-shell';

  const editorBox = document.createElement('div');
  editorBox.className = 'lx-editor-box';

  const gutter = document.createElement('div');
  gutter.className = 'lx-gutter';
  gutter.setAttribute('aria-hidden', 'true');

  const codeStage = document.createElement('div');
  codeStage.className = 'lx-code-stage';

  const highlightPre = document.createElement('pre');
  highlightPre.className = 'lx-highlight';
  highlightPre.setAttribute('aria-hidden', 'true');

  const acMenu = document.createElement('div');
  acMenu.id = 'lx-ac-menu';
  acMenu.className = 'lx-ac-menu hidden';
  acMenu.setAttribute('role', 'listbox');

  const statusBar = document.createElement('div');
  statusBar.className = 'lx-statusbar';
  statusBar.innerHTML = `<span id="lx-pos">Ln 1, Col 1</span><span id="lx-words">0 words</span><span id="lx-lint" class="lx-lint-ok">✓ 0 lint issues</span>`;

  textarea.parentNode.insertBefore(ideWrap, textarea);
  textarea.classList.add('lx-textarea');
  textarea.removeAttribute('style');
  codeStage.appendChild(highlightPre);
  codeStage.appendChild(textarea);
  editorBox.appendChild(gutter);
  editorBox.appendChild(codeStage);
  editorBox.appendChild(acMenu);
  ideWrap.appendChild(editorBox);
  ideWrap.appendChild(statusBar);

  const posEl = document.getElementById('lx-pos');
  const wordsEl = document.getElementById('lx-words');
  const lintEl = document.getElementById('lx-lint');

  // Restore local draft only outside automated test sandboxes
  const isTest = window.location.search.includes('testRun=');
  if (!isTest) {
    try {
      const saved = localStorage.getItem(DRAFT_KEY);
      if (saved && saved.trim()) textarea.value = saved;
    } catch {}
  }

  // ---- Autocomplete State ----
  let acItems = [];
  let acIdx = 0;
  let acStart = 0;

  function hideAc() {
    acItems = [];
    acMenu.classList.add('hidden');
    acMenu.innerHTML = '';
  }

  function applyCompletion(item) {
    if (!item) return;
    const pos = textarea.selectionStart ?? textarea.value.length;
    const before = textarea.value.slice(0, acStart);
    const after = textarea.value.slice(pos);
    const pipeIdx = item.insert.indexOf('|');
    const cleanInsert = item.insert.replace('|', '');
    textarea.value = before + cleanInsert + after;
    const nextCursor = acStart + (pipeIdx >= 0 ? pipeIdx : cleanInsert.length);
    textarea.focus();
    textarea.setSelectionRange(nextCursor, nextCursor);
    hideAc();
    refreshIde();
    syncLatex();
  }

  function renderAc() {
    if (!acItems.length) return hideAc();
    acMenu.innerHTML = '';
    acItems.forEach((it, i) => {
      const btn = document.createElement('button');
      btn.type = 'button';
      btn.className = `lx-ac-item${i === acIdx ? ' active' : ''}`;
      btn.setAttribute('role', 'option');
      btn.dataset.cmd = it.cmd;
      btn.innerHTML = `<span class="lx-ac-cmd">${escHtml(it.cmd)}</span><span class="lx-ac-desc">${escHtml(it.desc)}</span><span class="lx-ac-cat">${it.cat}</span>`;
      btn.addEventListener('mousedown', (e) => {
        e.preventDefault();
        applyCompletion(it);
      });
      acMenu.appendChild(btn);
    });
    acMenu.classList.remove('hidden');
  }

  function checkAutocomplete(force = false) {
    const pos = textarea.selectionStart ?? 0;
    if (pos !== textarea.selectionEnd) return hideAc();
    const before = textarea.value.slice(0, pos);
    const m = before.match(/(\\[a-zA-Z]*(?:\{[a-zA-Z]*)?)$/);
    if (!m && !force) return hideAc();
    const prefix = m ? m[1] : '\\';
    if (!force && prefix.length < 2) return hideAc();
    acStart = m ? pos - prefix.length : pos;
    const q = prefix.toLowerCase();
    acItems = LATEX_COMPLETIONS.filter((c) => c.cmd.toLowerCase().startsWith(q)).slice(0, 8);
    if (!acItems.length && force) acItems = LATEX_COMPLETIONS.slice(0, 8);
    acIdx = 0;
    renderAc();
  }

  // ---- Gutter, Syntax Highlight, Outline, Cursor & Linter Sync ----
  function syncScroll() {
    highlightPre.scrollTop = textarea.scrollTop;
    highlightPre.scrollLeft = textarea.scrollLeft;
    gutter.scrollTop = textarea.scrollTop;
  }

  function updateCursorMeta() {
    const pos = textarea.selectionStart ?? 0;
    const before = textarea.value.slice(0, pos);
    const lines = before.split('\n');
    const ln = lines.length;
    const col = lines[lines.length - 1].length + 1;
    posEl.textContent = `Ln ${ln}, Col ${col}`;
  }

  function updateOutline() {
    const lines = textarea.value.split('\n');
    const secs = [];
    lines.forEach((l, idx) => {
      const m = l.match(/\\(title|section|subsection)\*?\{/);
      if (m) {
        const braceIdx = m.index + m[0].length - 1;
        const arg = extractBracedArg(l, braceIdx);
        if (arg) {
          const clean = arg.value
            .replace(/\\LaTeX(?:\{\})?/g, 'LaTeX')
            .replace(/\\TeX(?:\{\})?/g, 'TeX')
            .replace(/\\[a-zA-Z]+\{([^}]*)\}/g, '$1')
            .replace(/[{}]/g, '')
            .trim();
          if (clean) secs.push({ kind: m[1], title: clean, line: idx + 1 });
        }
      }
    });
    if (!secs.length) {
      outlineBar.innerHTML = '<span class="lx-outline-hint">Add <code>\\section{}</code> headings to navigate your document.</span>';
      return;
    }
    outlineBar.innerHTML = '';
    secs.slice(0, 14).forEach((s) => {
      const btn = document.createElement('button');
      btn.type = 'button';
      btn.className = 'lx-outline-chip';
      const label = s.title.length > 34 ? `${s.title.slice(0, 33)}…` : s.title;
      btn.textContent = `${s.kind === 'subsection' ? '§§' : '§'} ${label}`;
      btn.title = `Jump to line ${s.line}`;
      btn.addEventListener('click', () => {
        const offset = lines.slice(0, s.line - 1).join('\n').length + (s.line > 1 ? 1 : 0);
        textarea.focus();
        textarea.setSelectionRange(offset, offset);
        textarea.scrollTop = Math.max(0, (s.line - 3) * 21);
        syncScroll();
        updateCursorMeta();
      });
      outlineBar.appendChild(btn);
    });
  }

  function refreshIde() {
    const val = textarea.value;
    highlightPre.innerHTML = highlightLatex(val);

    const lineCount = Math.max(1, val.split('\n').length);
    let gHtml = '';
    for (let i = 1; i <= lineCount; i++) gHtml += `<div>${i}</div>`;
    gutter.innerHTML = gHtml;

    const plainWords = val.replace(/\\[a-zA-Z]+/g, ' ').replace(/[${}\\]/g, ' ').trim();
    const wc = plainWords ? plainWords.split(/\s+/).length : 0;
    wordsEl.textContent = `${wc} words · ${lineCount} lines`;

    const issues = lintLatexSource(val);
    if (!issues.length) {
      lintEl.textContent = '✓ 0 lint issues';
      lintEl.className = 'lx-lint-ok';
      lintEl.title = 'All braces, math delimiters, and environments match cleanly';
    } else {
      lintEl.textContent = `⚠ ${issues[0].msg}${issues.length > 1 ? ` (+${issues.length - 1})` : ''}`;
      lintEl.className = 'lx-lint-err';
      lintEl.title = issues.map((x) => x.msg).join('\n');
    }

    updateOutline();
    updateCursorMeta();
    syncScroll();
    if (!isTest) {
      try { localStorage.setItem(DRAFT_KEY, val); } catch {}
    }
  }

  // ---- Formatting & Selection Helpers ----
  function wrapSelection(before, after, placeholder = 'text') {
    const s = textarea.selectionStart ?? 0;
    const e = textarea.selectionEnd ?? s;
    const sel = textarea.value.slice(s, e) || placeholder;
    textarea.value = textarea.value.slice(0, s) + before + sel + after + textarea.value.slice(e);
    textarea.focus();
    textarea.setSelectionRange(s + before.length, s + before.length + sel.length);
    refreshIde();
    syncLatex();
  }

  function runFormat() {
    textarea.value = formatLatexSource(textarea.value);
    refreshIde();
    syncLatex();
    showToast('Formatted LaTeX indentation & structure');
    trackEvent('latex_ide_format');
  }

  // ---- IDE Keyboard Ergonomics ----
  const PAIRS = { '{': '}', '(': ')', '[': ']', '$': '$' };

  textarea.addEventListener('keydown', (e) => {
    // 1. Autocomplete navigation
    if (acItems.length && !acMenu.classList.contains('hidden')) {
      if (e.key === 'ArrowDown') {
        e.preventDefault();
        acIdx = (acIdx + 1) % acItems.length;
        renderAc();
        return;
      }
      if (e.key === 'ArrowUp') {
        e.preventDefault();
        acIdx = (acIdx - 1 + acItems.length) % acItems.length;
        renderAc();
        return;
      }
      if (e.key === 'Tab' || e.key === 'Enter') {
        e.preventDefault();
        applyCompletion(acItems[acIdx]);
        return;
      }
      if (e.key === 'Escape') {
        e.preventDefault();
        hideAc();
        return;
      }
    }

    const mod = e.ctrlKey || e.metaKey;

    // 2. Ctrl+Space -> open IntelliSense
    if (mod && e.code === 'Space') {
      e.preventDefault();
      checkAutocomplete(true);
      return;
    }

    // 3. Ctrl+Shift+F -> Format LaTeX
    if (mod && e.shiftKey && e.key.toLowerCase() === 'f') {
      e.preventDefault();
      runFormat();
      return;
    }

    // 4. Ctrl+B / Ctrl+I / Ctrl+M -> Bold / Italic / Math
    if (mod && !e.shiftKey && e.key.toLowerCase() === 'b') {
      e.preventDefault();
      wrapSelection('\\textbf{', '}', 'bold');
      return;
    }
    if (mod && !e.shiftKey && e.key.toLowerCase() === 'i') {
      e.preventDefault();
      wrapSelection('\\textit{', '}', 'italic');
      return;
    }
    if (mod && !e.shiftKey && e.key.toLowerCase() === 'm') {
      e.preventDefault();
      wrapSelection('$', '$', 'x^2');
      return;
    }

    // 5. Ctrl+/ -> Toggle % line comments
    if (mod && e.key === '/') {
      e.preventDefault();
      const s = textarea.selectionStart ?? 0;
      const en = textarea.selectionEnd ?? s;
      const v = textarea.value;
      const lineStart = v.lastIndexOf('\n', s - 1) + 1;
      const lineEndIdx = v.indexOf('\n', en);
      const lineEnd = lineEndIdx < 0 ? v.length : lineEndIdx;
      const block = v.slice(lineStart, lineEnd).split('\n');
      const allCommented = block.every((l) => /^\s*%/.test(l));
      const next = block.map((l) => (allCommented ? l.replace(/^(\s*)%\s?/, '$1') : `% ${l}`)).join('\n');
      textarea.value = v.slice(0, lineStart) + next + v.slice(lineEnd);
      textarea.setSelectionRange(lineStart, lineStart + next.length);
      refreshIde();
      syncLatex();
      return;
    }

    // 6. Tab / Shift+Tab -> 2-space indent / outdent
    if (e.key === 'Tab') {
      e.preventDefault();
      const s = textarea.selectionStart ?? 0;
      const en = textarea.selectionEnd ?? s;
      const v = textarea.value;
      if (s === en && !e.shiftKey) {
        textarea.value = v.slice(0, s) + '  ' + v.slice(en);
        textarea.setSelectionRange(s + 2, s + 2);
      } else {
        const ls = v.lastIndexOf('\n', s - 1) + 1;
        const leIdx = v.indexOf('\n', en);
        const le = leIdx < 0 ? v.length : leIdx;
        const block = v.slice(ls, le).split('\n');
        const next = block.map((l) => (e.shiftKey ? l.replace(/^  /, '') : '  ' + l)).join('\n');
        textarea.value = v.slice(0, ls) + next + v.slice(le);
        textarea.setSelectionRange(ls, ls + next.length);
      }
      refreshIde();
      return;
    }

    // 7. Enter -> smart auto-indent & auto-close \begin{env}
    if (e.key === 'Enter') {
      const s = textarea.selectionStart ?? 0;
      const v = textarea.value;
      const ls = v.lastIndexOf('\n', s - 1) + 1;
      const curLine = v.slice(ls, s);
      const baseIndent = (curLine.match(/^(\s*)/) || ['', ''])[1];
      const beginMatch = curLine.match(/\\begin\{([a-zA-Z*]+)\}\s*$/);
      if (beginMatch) {
        const env = beginMatch[1];
        const rest = v.slice(s);
        if (!rest.includes(`\\end{${env}}`)) {
          e.preventDefault();
          const ins = `\n${baseIndent}  \n${baseIndent}\\end{${env}}`;
          textarea.value = v.slice(0, s) + ins + rest;
          const cursor = s + 1 + baseIndent.length + 2;
          textarea.setSelectionRange(cursor, cursor);
          refreshIde();
          syncLatex();
          return;
        }
      }
      if (baseIndent) {
        e.preventDefault();
        const ins = `\n${baseIndent}`;
        textarea.value = v.slice(0, s) + ins + v.slice(textarea.selectionEnd ?? s);
        textarea.setSelectionRange(s + ins.length, s + ins.length);
        refreshIde();
        return;
      }
    }

    // 8. Auto-pair { ( [ $
    if (!mod && !e.altKey && PAIRS[e.key]) {
      const s = textarea.selectionStart ?? 0;
      const en = textarea.selectionEnd ?? s;
      const v = textarea.value;
      // Don't double-insert $ right after $ (allow typing $$ naturally)
      if (e.key === '$' && s === en && (v[s] === '$' || v[s - 1] === '$')) return;
      e.preventDefault();
      const close = PAIRS[e.key];
      const sel = v.slice(s, en);
      textarea.value = v.slice(0, s) + e.key + sel + close + v.slice(en);
      textarea.setSelectionRange(s + 1, s + 1 + sel.length);
      refreshIde();
      syncLatex();
    }
  });

  textarea.addEventListener('input', () => {
    refreshIde();
    checkAutocomplete(false);
  });
  textarea.addEventListener('scroll', syncScroll);
  textarea.addEventListener('click', () => { updateCursorMeta(); hideAc(); });
  textarea.addEventListener('keyup', updateCursorMeta);
  textarea.addEventListener('blur', () => setTimeout(hideAc, 160));

  // Toolbar Actions
  const tplSel = document.getElementById('lx-template-sel');
  tplSel.addEventListener('change', () => {
    const key = tplSel.value;
    if (!key || !LATEX_TEMPLATES[key]) return;
    textarea.value = LATEX_TEMPLATES[key];
    tplSel.value = '';
    refreshIde();
    syncLatex();
    showToast(`Loaded ${key} template`);
    trackEvent('latex_ide_template', { template: key });
  });

  document.getElementById('lx-fmt-btn').addEventListener('click', runFormat);
  document.getElementById('lx-import-jump').addEventListener('click', () => {
    document.getElementById('data-latex-import-host')?.scrollIntoView({ behavior: 'smooth', block: 'center' });
  });
  textarea._openLatexAutocomplete = () => {
    textarea.focus();
    checkAutocomplete(true);
  };

  // Split / Editor / Preview Layout Switcher
  commandBar.querySelectorAll('.lx-view-btn').forEach((btn) => {
    btn.addEventListener('click', () => {
      commandBar.querySelectorAll('.lx-view-btn').forEach((b) => b.classList.toggle('active', b === btn));
      const mode = btn.dataset.layout || 'split';
      splitGrid.classList.toggle('lx-mode-editor', mode === 'editor');
      splitGrid.classList.toggle('lx-mode-preview', mode === 'preview');
    });
  });

  // Expose refresh hook for external snippet chips / universal drop
  textarea._refreshLatexIde = refreshIde;
  refreshIde();
}
