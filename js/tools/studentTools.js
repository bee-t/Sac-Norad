// Student & Academic Tools for Sac-Norad (sac-norad.net)
// 1. Final Exam Score Needed & Multi-Scale GPA Calculator (US 4.0, German 1.0-5.0, %)
// 2. Interactive Study Flashcards Flip Deck (saved locally, pairs with Pomodoro Timer)
// 3. Academic Citation & BibTeX Generator (APA 7, MLA 9, Chicago, IEEE, BibTeX)

import { downloadBlob, showToast, trackEvent } from '../utils.js';

export function initStudentGradeTools() {
  const host = document.getElementById('util-student-host');
  if (!host) return;
  host.innerHTML = `
  <div class="two-col-io">
    <div class="panel-elevated">
      <div class="toolbar-row">
        <h2 class="panel-title" style="margin:0;">Final Exam Grade Needed Calculator</h2>
        <span id="stu-fin-badge" class="badge badge-success">Achievable</span>
      </div>
      <div class="inv-grid-3" style="margin-bottom:10px;">
        <div><label class="field-label" for="stu-cur">Current Grade (%)</label><input id="stu-cur" class="input tabular" type="number" step="0.1" value="84" /></div>
        <div><label class="field-label" for="stu-wt">Final Weight (%)</label><input id="stu-wt" class="input tabular" type="number" step="1" min="1" max="99" value="30" /></div>
        <div><label class="field-label" for="stu-tgt">Target Grade (%)</label><input id="stu-tgt" class="input tabular" type="number" step="0.1" value="90" /></div>
      </div>
      <pre id="stu-fin-out" class="code-pre" style="min-height:92px;">—</pre>
    </div>

    <div class="panel-elevated">
      <div class="toolbar-row">
        <h2 class="panel-title" style="margin:0;">GPA &amp; Weighted Course Calculator</h2>
        <select id="stu-gpa-scale" class="select" style="width:auto;padding:4px 8px;font-size:12px;">
          <option value="us4" selected>US 4.0 Scale (A/B/C/D/F or 0–4)</option>
          <option value="de">German Scale (1.0–5.0)</option>
          <option value="pct">Weighted Percentage (%)</option>
        </select>
      </div>
      <textarea id="stu-gpa-in" class="code-area" style="min-height:84px;margin-bottom:8px;" placeholder="Course, Credits, Grade (one per line)">Algorithms, 5, A
Linear Algebra, 4, A-
Economics, 3, B+
Statistics, 4, A</textarea>
      <pre id="stu-gpa-out" class="code-pre" style="min-height:66px;">—</pre>
    </div>
  </div>`;

  // Final exam calculator
  const curEl = document.getElementById('stu-cur');
  const wtEl = document.getElementById('stu-wt');
  const tgtEl = document.getElementById('stu-tgt');
  const finOut = document.getElementById('stu-fin-out');
  const finBadge = document.getElementById('stu-fin-badge');

  function calcFinal() {
    const cur = parseFloat(curEl.value) || 0;
    const w = Math.max(1, Math.min(99, parseFloat(wtEl.value) || 30)) / 100;
    const tgt = parseFloat(tgtEl.value) || 90;
    const needed = (tgt - cur * (1 - w)) / w;
    const maxPossible = cur * (1 - w) + 100 * w;
    if (needed <= 0) {
      finBadge.textContent = 'Guaranteed';
      finBadge.className = 'badge badge-success';
    } else if (needed <= 100) {
      finBadge.textContent = needed > 92 ? 'Stretch' : 'Achievable';
      finBadge.className = needed > 92 ? 'badge badge-neutral' : 'badge badge-success';
    } else {
      finBadge.textContent = 'Above 100%';
      finBadge.className = 'badge badge-danger';
    }
    finOut.textContent =
      `Required Final Exam Score: ${needed.toFixed(2)}%\n` +
      `Current Contribution (${Math.round((1 - w) * 100)}%): ${(cur * (1 - w)).toFixed(2)} pts\n` +
      `Maximum Possible Course Grade (with 100% final): ${maxPossible.toFixed(2)}%`;
  }
  [curEl, wtEl, tgtEl].forEach((el) => el.addEventListener('input', calcFinal));
  calcFinal();

  // Multi-scale GPA calculator
  const US_LETTERS = { 'A+': 4.0, A: 4.0, 'A-': 3.7, 'B+': 3.3, B: 3.0, 'B-': 2.7, 'C+': 2.3, C: 2.0, 'C-': 1.7, 'D+': 1.3, D: 1.0, 'D-': 0.7, F: 0.0 };
  const scaleSel = document.getElementById('stu-gpa-scale');
  const gpaIn = document.getElementById('stu-gpa-in');
  const gpaOut = document.getElementById('stu-gpa-out');

  function calcGpa() {
    const mode = scaleSel.value;
    const lines = gpaIn.value.split(/\r?\n/).map((l) => l.trim()).filter(Boolean);
    let totCred = 0, weighted = 0, count = 0;
    for (const ln of lines) {
      const parts = ln.split(/[,;\t]+/).map((s) => s.trim());
      if (parts.length < 2) continue;
      const cred = parseFloat(parts.length >= 3 ? parts[1] : '1') || 0;
      const rawG = (parts.length >= 3 ? parts[2] : parts[1]).toUpperCase();
      let g = NaN;
      if (mode === 'us4') {
        g = rawG in US_LETTERS ? US_LETTERS[rawG] : parseFloat(rawG);
      } else {
        g = parseFloat(rawG.replace(',', '.'));
      }
      if (!Number.isFinite(g) || cred <= 0) continue;
      totCred += cred;
      weighted += g * cred;
      count++;
    }
    if (!count || !totCred) {
      gpaOut.textContent = 'Enter lines as: Course, Credits, Grade (e.g. Math, 4, A or Math, 5, 1.3)';
      return;
    }
    const avg = weighted / totCred;
    if (mode === 'us4') {
      gpaOut.textContent = `Cumulative GPA (4.0): ${avg.toFixed(3)} / 4.000\nCourses: ${count} · Total Credits: ${totCred}`;
    } else if (mode === 'de') {
      const usApprox = Math.max(0, Math.min(4, ((4 - avg) / 3) * 3 + 1));
      gpaOut.textContent = `German Weighted Average: ${avg.toFixed(2)} (1.0 best – 5.0 fail)\nCourses: ${count} · ECTS Credits: ${totCred} · ~US GPA: ${usApprox.toFixed(2)}`;
    } else {
      gpaOut.textContent = `Weighted Course Average: ${avg.toFixed(2)}%\nCourses: ${count} · Total Weight/Credits: ${totCred}`;
    }
  }
  scaleSel.addEventListener('change', () => {
    if (scaleSel.value === 'de' && /[A-F]/i.test(gpaIn.value)) {
      gpaIn.value = 'Analysis I, 8, 1.3\nInformatik, 6, 1.0\nStatistik, 5, 1.7\nBWL, 5, 2.0';
    } else if (scaleSel.value === 'pct' && !/\d{2}/.test(gpaIn.value)) {
      gpaIn.value = 'Homework, 20, 95\nMidterm, 30, 86\nLab Project, 20, 92\nFinal Exam, 30, 88';
    } else if (scaleSel.value === 'us4' && !/[A-F]/i.test(gpaIn.value)) {
      gpaIn.value = 'Algorithms, 5, A\nLinear Algebra, 4, A-\nEconomics, 3, B+\nStatistics, 4, A';
    }
    calcGpa();
  });
  gpaIn.addEventListener('input', calcGpa);
  calcGpa();
}

export function initFlashcards() {
  const host = document.getElementById('util-flash-host');
  if (!host) return;
  const KEY = 'sac-norad-flashcards-v1';
  const DEFAULT_DECK = `Mitochondria :: Powerhouse of the cell — generates most chemical energy (ATP)
Big-O of Binary Search :: O(log n) time on a sorted array
Accounting Equation :: Assets = Liabilities + Owner's Equity
Euler's Identity :: e^(iπ) + 1 = 0
HTTP 429 :: Too Many Requests (rate limit exceeded)`;

  let savedText = DEFAULT_DECK;
  try {
    savedText = localStorage.getItem(KEY) || DEFAULT_DECK;
  } catch {}

  host.innerHTML = `
  <div class="panel-elevated">
    <div class="toolbar-row">
      <h2 class="panel-title" style="margin:0;">Study Flashcards Flip Deck (Local Study Mode)</h2>
      <div style="display:flex;gap:6px;flex-wrap:wrap;align-items:center;">
        <span id="fc-progress" class="badge badge-neutral tabular">1 / 5 · 0 known</span>
        <button type="button" id="fc-shuffle" class="btn btn-ghost btn-sm">Shuffle</button>
        <button type="button" id="fc-reset" class="btn btn-ghost btn-sm">Reset Progress</button>
      </div>
    </div>
    <div class="two-col-io">
      <div>
        <button type="button" id="fc-card" class="panel" style="width:100%;min-height:150px;display:flex;flex-direction:column;align-items:center;justify-content:center;text-align:center;gap:8px;cursor:pointer;padding:22px;">
          <span id="fc-side" class="badge badge-neutral">FRONT · CLICK TO FLIP</span>
          <div id="fc-text" style="font-size:17px;font-weight:600;line-height:1.45;color:var(--text-primary);">—</div>
        </button>
        <div style="display:flex;gap:8px;justify-content:center;flex-wrap:wrap;margin-top:10px;">
          <button type="button" id="fc-prev" class="btn btn-secondary btn-sm">← Prev</button>
          <button type="button" id="fc-flip" class="btn btn-primary btn-sm">Flip Card</button>
          <button type="button" id="fc-known" class="btn btn-secondary btn-sm">✓ Got It</button>
          <button type="button" id="fc-next" class="btn btn-secondary btn-sm">Next →</button>
        </div>
      </div>
      <div>
        <label class="field-label" for="fc-input">Deck Editor (Term :: Definition, one per line)</label>
        <textarea id="fc-input" class="code-area" style="min-height:150px;"></textarea>
      </div>
    </div>
  </div>`;

  const inp = document.getElementById('fc-input');
  inp.value = savedText;
  const cardBtn = document.getElementById('fc-card');
  const sideEl = document.getElementById('fc-side');
  const textEl = document.getElementById('fc-text');
  const progEl = document.getElementById('fc-progress');
  let cards = [], idx = 0, flipped = false;
  const known = new Set();

  function parseDeck() {
    cards = inp.value
      .split(/\r?\n/)
      .map((l) => l.trim())
      .filter(Boolean)
      .map((l) => {
        const sep = l.includes('::') ? '::' : l.includes('\t') ? '\t' : ',';
        const i = l.indexOf(sep);
        return i > 0 ? { q: l.slice(0, i).trim(), a: l.slice(i + sep.length).trim() } : { q: l, a: '(no definition)' };
      });
    if (idx >= cards.length) idx = 0;
    flipped = false;
    try { localStorage.setItem(KEY, inp.value); } catch {}
    render();
  }

  function render() {
    if (!cards.length) {
      sideEl.textContent = 'EMPTY DECK';
      textEl.textContent = 'Add "Term :: Definition" lines on the right.';
      progEl.textContent = '0 / 0';
      return;
    }
    const c = cards[idx];
    const isKnown = known.has(c.q);
    sideEl.textContent = flipped ? 'ANSWER' : isKnown ? 'FRONT · ✓ KNOWN' : 'FRONT · CLICK TO FLIP';
    sideEl.className = flipped ? 'badge badge-success' : isKnown ? 'badge badge-success' : 'badge badge-neutral';
    textEl.textContent = flipped ? c.a : c.q;
    progEl.textContent = `${idx + 1} / ${cards.length} · ${known.size} known`;
  }

  const doFlip = () => { if (!cards.length) return; flipped = !flipped; render(); };
  cardBtn.addEventListener('click', doFlip);
  document.getElementById('fc-flip').addEventListener('click', doFlip);
  document.getElementById('fc-prev').addEventListener('click', () => {
    if (!cards.length) return;
    idx = (idx - 1 + cards.length) % cards.length;
    flipped = false;
    render();
  });
  document.getElementById('fc-next').addEventListener('click', () => {
    if (!cards.length) return;
    idx = (idx + 1) % cards.length;
    flipped = false;
    render();
  });
  document.getElementById('fc-known').addEventListener('click', () => {
    if (!cards.length) return;
    const q = cards[idx].q;
    if (known.has(q)) known.delete(q);
    else known.add(q);
    idx = (idx + 1) % cards.length;
    flipped = false;
    render();
  });
  document.getElementById('fc-shuffle').addEventListener('click', () => {
    for (let i = cards.length - 1; i > 0; i--) {
      const j = Math.floor(Math.random() * (i + 1));
      [cards[i], cards[j]] = [cards[j], cards[i]];
    }
    idx = 0;
    flipped = false;
    render();
    showToast('Shuffled flashcard deck');
  });
  document.getElementById('fc-reset').addEventListener('click', () => {
    known.clear();
    idx = 0;
    flipped = false;
    render();
  });
  inp.addEventListener('input', parseDeck);
  parseDeck();
}

export function initCitationGenerator() {
  const host = document.getElementById('data-cite-host');
  if (!host) return;
  host.innerHTML = `
  <div class="divider" style="margin:20px 0;"></div>
  <div class="toolbar-row">
    <h3 class="panel-title" style="margin:0;">Academic Citation &amp; BibTeX Generator (APA 7 · MLA 9 · Chicago · IEEE)</h3>
    <div style="display:flex;gap:6px;flex-wrap:wrap;">
      <button type="button" id="cite-copy" class="btn btn-primary btn-sm">Copy Citations</button>
      <button type="button" id="cite-bib-dl" class="btn btn-secondary btn-sm">Download .bib</button>
    </div>
  </div>
  <div class="inv-grid-3" style="margin-bottom:8px;">
    <div><label class="field-label" for="cite-type">Source Type</label>
      <select id="cite-type" class="select">
        <option value="article" selected>Journal Article</option>
        <option value="book">Book</option>
        <option value="web">Website / Report</option>
      </select>
    </div>
    <div><label class="field-label" for="cite-author">Author(s) (Last, First)</label><input id="cite-author" class="input" type="text" value="Norad, Sac" placeholder="Last, First" /></div>
    <div><label class="field-label" for="cite-year">Year</label><input id="cite-year" class="input tabular" type="text" value="2026" placeholder="2026" /></div>
  </div>
  <div class="inv-grid-3" style="margin-bottom:10px;">
    <div><label class="field-label" for="cite-title">Title</label><input id="cite-title" class="input" type="text" value="Private Browser-Native Document Workflows" placeholder="Document or article title" /></div>
    <div><label class="field-label" for="cite-pub">Journal / Publisher / Site</label><input id="cite-pub" class="input" type="text" value="Journal of Local-First Computing" placeholder="Journal, publisher, or site" /></div>
    <div><label class="field-label" for="cite-url">DOI or URL (optional)</label><input id="cite-url" class="input" type="text" value="https://sac-norad.net" placeholder="https://example.org" /></div>
  </div>
  <pre id="cite-out" class="code-pre" style="min-height:132px;">—</pre>`;

  const typeEl = document.getElementById('cite-type');
  const authEl = document.getElementById('cite-author');
  const yearEl = document.getElementById('cite-year');
  const titleEl = document.getElementById('cite-title');
  const pubEl = document.getElementById('cite-pub');
  const urlEl = document.getElementById('cite-url');
  const outEl = document.getElementById('cite-out');
  let lastBib = '';

  function build() {
    const kind = typeEl.value;
    const author = authEl.value.trim() || 'Anonymous';
    const year = yearEl.value.trim() || 'n.d.';
    const title = titleEl.value.trim() || 'Untitled';
    const pub = pubEl.value.trim() || '';
    const url = urlEl.value.trim();

    const parts = author.split(',').map((s) => s.trim());
    const last = parts[0] || author;
    const first = parts[1] || '';
    const initial = first ? `${first[0]}.` : '';
    const apaAuthor = first ? `${last}, ${initial}` : last;
    const ieeeAuthor = first ? `${initial} ${last}` : last;

    const apa = `${apaAuthor} (${year}). ${title}.${pub ? ` ${pub}.` : ''}${url ? ` ${url}` : ''}`;
    const mla = `${author}. "${title}."${pub ? ` ${pub},` : ''} ${year}.${url ? ` ${url}.` : ''}`;
    const chicago = `${author}. ${year}. "${title}."${pub ? ` ${pub}.` : ''}${url ? ` ${url}.` : ''}`;
    const ieee = `${ieeeAuthor}, "${title},"${pub ? ` ${pub},` : ''} ${year}.${url ? ` [Online]. Available: ${url}` : ''}`;

    const key = `${last.toLowerCase().replace(/[^a-z]/g, '') || 'ref'}${year.replace(/[^0-9]/g, '')}`;
    const bibType = kind === 'book' ? 'book' : kind === 'web' ? 'misc' : 'article';
    const venueKey = kind === 'book' ? 'publisher' : kind === 'web' ? 'howpublished' : 'journal';
    lastBib = `@${bibType}{${key},\n  author = {${author}},\n  title = {${title}},\n  ${venueKey} = {${pub}},\n  year = {${year}}${url ? `,\n  url = {${url}}` : ''}\n}`;

    outEl.textContent = `APA 7:\n  ${apa}\n\nMLA 9:\n  ${mla}\n\nChicago:\n  ${chicago}\n\nIEEE:\n  ${ieee}\n\nBibTeX:\n${lastBib}`;
  }

  [typeEl, authEl, yearEl, titleEl, pubEl, urlEl].forEach((el) => {
    el.addEventListener('input', build);
    el.addEventListener('change', build);
  });
  build();

  document.getElementById('cite-copy').addEventListener('click', async () => {
    await navigator.clipboard.writeText(outEl.textContent).catch(() => {});
    showToast('Copied formatted citations & BibTeX');
    trackEvent('student_citation_copy');
  });
  document.getElementById('cite-bib-dl').addEventListener('click', () => {
    downloadBlob(new Blob([lastBib], { type: 'application/x-bibtex;charset=utf-8' }), 'sac-norad-reference.bib');
    trackEvent('student_bibtex_download');
  });
}
