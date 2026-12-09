import { downloadBlob, ensurePdfLib, formatBytes, loadPdfJs, showToast, trackEvent } from '../utils.js';
import { initOfficeConverter } from './officeConverter.js';

function pdfSafe(str) {
  return String(str || '').replace(/[^\x20-\x7E]/g, ' ');
}

function buildPdfProHtml() {
  return `
<!-- TAB 2: PDF Inspector, Metadata Editor/Scrubber & Delete Blank Pages -->
<div id="pdf-pane-inspect" class="dev-stack hidden">
  <div class="two-col-io">
    <div class="panel-elevated">
      <h2 class="panel-title">PDF Inspector &amp; Word Counter</h2>
      <div class="field">
        <label class="field-label" for="pdfp-insp-file">Choose PDF (or uses PDF from Organize tab)</label>
        <input id="pdfp-insp-file" class="input" type="file" accept="application/pdf,.pdf" />
      </div>
      <pre id="pdfp-insp-out" class="code-pre" style="min-height:190px;">Drop or select a PDF to inspect page count, PDF version, dimensions, word count, and hidden metadata…</pre>
    </div>

    <div class="dev-stack">
      <div class="panel-elevated">
        <div class="toolbar-row">
          <h2 class="panel-title" style="margin:0;">Edit or Scrub PDF Metadata</h2>
          <div style="display:flex;gap:6px;flex-wrap:wrap;">
            <button type="button" id="pdfp-meta-scrub" class="btn btn-primary btn-sm" disabled>Scrub All &amp; Download</button>
            <button type="button" id="pdfp-meta-save" class="btn btn-secondary btn-sm" disabled>Save Metadata</button>
          </div>
        </div>
        <div class="inv-grid-2" style="margin-bottom:8px;">
          <div>
            <label class="field-label" for="pdfp-meta-title">Title</label>
            <input id="pdfp-meta-title" class="input" type="text" placeholder="Document title" />
          </div>
          <div>
            <label class="field-label" for="pdfp-meta-author">Author</label>
            <input id="pdfp-meta-author" class="input" type="text" placeholder="Author name" />
          </div>
        </div>
        <div class="field" style="margin-bottom:0;">
          <label class="field-label" for="pdfp-meta-subject">Subject / Keywords</label>
          <input id="pdfp-meta-subject" class="input" type="text" placeholder="Subject or keywords" />
        </div>
      </div>

      <div class="panel-elevated">
        <div class="toolbar-row">
          <h2 class="panel-title" style="margin:0;">Delete Blank Pages</h2>
          <button type="button" id="pdfp-blank-run" class="btn btn-secondary btn-sm" disabled>Detect &amp; Remove Blanks</button>
        </div>
        <div id="pdfp-blank-status" class="hash-box">Scans rendered pages locally for near-empty white sheets and exports a clean PDF.</div>
      </div>
    </div>
  </div>

  <div class="panel-elevated">
    <div class="toolbar-row">
      <h2 class="panel-title" style="margin:0;">Compare 2 PDFs (Text Diff)</h2>
      <button type="button" id="pdfp-cmp-run" class="btn btn-primary btn-sm" disabled>Compare PDFs</button>
    </div>
    <div class="inv-grid-2" style="margin-bottom:10px;">
      <div>
        <label class="field-label" for="pdfp-cmp-a">Original PDF (A)</label>
        <input id="pdfp-cmp-a" class="input" type="file" accept="application/pdf,.pdf" />
      </div>
      <div>
        <label class="field-label" for="pdfp-cmp-b">Modified PDF (B)</label>
        <input id="pdfp-cmp-b" class="input" type="file" accept="application/pdf,.pdf" />
      </div>
    </div>
    <pre id="pdfp-cmp-out" class="code-pre" style="min-height:110px;">Select two PDFs to compare extracted page text line-by-line locally…</pre>
  </div>
</div>

<!-- TAB 3: Header/Footer, Bates Numbering, Flatten & Interleave -->
<div id="pdf-pane-stamp" class="dev-stack hidden">
  <div class="two-col-io">
    <div class="panel-elevated">
      <div class="toolbar-row">
        <h2 class="panel-title" style="margin:0;">Header, Footer &amp; Legal Bates Numbering</h2>
        <button type="button" id="pdfp-stamp-run" class="btn btn-primary btn-sm" disabled>Apply &amp; Download PDF</button>
      </div>
      <div class="field">
        <label class="field-label" for="pdfp-stamp-file">Choose PDF</label>
        <input id="pdfp-stamp-file" class="input" type="file" accept="application/pdf,.pdf" />
      </div>
      <div class="inv-grid-2" style="margin-bottom:8px;">
        <div>
          <label class="field-label" for="pdfp-hdr-text">Header Text (Top Center)</label>
          <input id="pdfp-hdr-text" class="input" type="text" placeholder="e.g. CONFIDENTIAL — EXHIBIT A" />
        </div>
        <div>
          <label class="field-label" for="pdfp-ftr-text">Footer Text (Bottom Left)</label>
          <input id="pdfp-ftr-text" class="input" type="text" placeholder="e.g. Reviewed 2026" />
        </div>
      </div>
      <div class="inv-grid-3">
        <div>
          <label class="field-label" for="pdfp-bates-prefix">Bates Prefix</label>
          <input id="pdfp-bates-prefix" class="input" style="font-family:var(--font-mono);" type="text" value="DOC-" />
        </div>
        <div>
          <label class="field-label" for="pdfp-bates-start">Start #</label>
          <input id="pdfp-bates-start" class="input tabular" type="number" min="0" value="1" />
        </div>
        <div>
          <label class="field-label" for="pdfp-bates-pad">Digits</label>
          <input id="pdfp-bates-pad" class="input tabular" type="number" min="1" max="8" value="4" />
        </div>
      </div>
    </div>

    <div class="dev-stack">
      <div class="panel-elevated">
        <div class="toolbar-row">
          <h2 class="panel-title" style="margin:0;">Flatten PDF (Bake Forms &amp; Annotations)</h2>
          <div style="display:flex;gap:6px;">
            <select id="pdfp-flat-dpi" class="select" style="width:auto;padding:4px 8px;font-size:12px;">
              <option value="150" selected>150 DPI</option>
              <option value="220">220 DPI</option>
            </select>
            <button type="button" id="pdfp-flat-run" class="btn btn-secondary btn-sm" disabled>Flatten PDF</button>
          </div>
        </div>
        <div class="grid-meta">Converts interactive fields &amp; layers into static non-editable pages locally. Uses the PDF loaded on the left.</div>
      </div>

      <div class="panel-elevated">
        <div class="toolbar-row">
          <h2 class="panel-title" style="margin:0;">Interleave 2 PDFs (Duplex Scanner)</h2>
          <button type="button" id="pdfp-int-run" class="btn btn-secondary btn-sm" disabled>Interleave &amp; Download</button>
        </div>
        <div class="inv-grid-2" style="margin-bottom:8px;">
          <div>
            <label class="field-label" for="pdfp-int-a">PDF A (Odd / Fronts)</label>
            <input id="pdfp-int-a" class="input" type="file" accept="application/pdf,.pdf" />
          </div>
          <div>
            <label class="field-label" for="pdfp-int-b">PDF B (Even / Backs)</label>
            <input id="pdfp-int-b" class="input" type="file" accept="application/pdf,.pdf" />
          </div>
        </div>
        <label style="display:inline-flex;align-items:center;gap:6px;font-size:12.5px;cursor:pointer;">
          <input id="pdfp-int-revb" type="checkbox" /> Reverse PDF B order (standard duplex scan stack)
        </label>
      </div>
    </div>
  </div>
</div>

<!-- TAB 4: N-Up, Resize, Margins & Text -> PDF -->
<div id="pdf-pane-layout" class="dev-stack hidden">
  <div class="two-col-io">
    <div class="panel-elevated">
      <div class="toolbar-row">
        <h2 class="panel-title" style="margin:0;">PDF N-Up, Resize &amp; Binding Margins</h2>
        <button type="button" id="pdfp-lay-run" class="btn btn-primary btn-sm" disabled>Export Layout PDF</button>
      </div>
      <div class="field">
        <label class="field-label" for="pdfp-lay-file">Choose PDF</label>
        <input id="pdfp-lay-file" class="input" type="file" accept="application/pdf,.pdf" />
      </div>
      <div class="field">
        <label class="field-label" for="pdfp-lay-mode">Layout Mode</label>
        <select id="pdfp-lay-mode" class="select">
          <option value="2-up" selected>2-Up (2 pages side-by-side per landscape A4)</option>
          <option value="4-up">4-Up (2×2 pages per portrait A4)</option>
          <option value="booklet">Booklet Imposition (Saddle-Stitch Landscape A4)</option>
          <option value="resize-a4">Resize All Pages → Uniform A4</option>
          <option value="resize-letter">Resize All Pages → Uniform US Letter</option>
          <option value="margins-20">Add 20mm Printable Binding Margins</option>
        </select>
      </div>
      <div class="grid-meta">Preserves crisp vector text and graphics using PDF page embedding — zero rasterization.</div>
    </div>

    <div class="panel-elevated">
      <div class="toolbar-row">
        <h2 class="panel-title" style="margin:0;">Plain Text → Clean Vector PDF</h2>
        <button type="button" id="pdfp-txt-run" class="btn btn-primary btn-sm">Generate PDF</button>
      </div>
      <div class="inv-grid-2" style="margin-bottom:8px;">
        <input id="pdfp-txt-title" class="input" type="text" value="Notes — Sac-Norad" placeholder="Document Title" />
        <select id="pdfp-txt-size" class="select">
          <option value="a4" selected>A4 (210 × 297 mm)</option>
          <option value="letter">US Letter (8.5 × 11 in)</option>
        </select>
      </div>
      <textarea id="pdfp-txt-body" class="code-area" style="min-height:170px;" placeholder="Type or paste plain text to wrap cleanly into a paginated vector PDF…">Sac-Norad Local File Studio

Paste meeting notes, agreements, or plain-text documents here to generate a crisp, auto-paginated vector PDF completely offline.</textarea>
    </div>
  </div>
</div>
`;
}

export function initPdfStudioPro(getSharedDoc) {
  const host = document.getElementById('pdf-pro-host');
  if (!host) return null;
  host.innerHTML = buildPdfProHtml();

  let setTabRef = null;
  const office = initOfficeConverter(getSharedDoc, () => setTabRef?.('office'));

  const tabs = {
    org: [document.getElementById('pdf-tab-org'), document.getElementById('pdf-pane-org')],
    inspect: [document.getElementById('pdf-tab-inspect'), document.getElementById('pdf-pane-inspect')],
    stamp: [document.getElementById('pdf-tab-stamp'), document.getElementById('pdf-pane-stamp')],
    layout: [document.getElementById('pdf-tab-layout'), document.getElementById('pdf-pane-layout')],
    office: [document.getElementById('pdf-tab-office'), document.getElementById('pdf-pane-office')],
  };

  let inspDoc = null; // { name, bytes }
  let stampDoc = null;
  let layDoc = null;
  let intA = null;
  let intB = null;

  function setTab(key) {
    Object.entries(tabs).forEach(([k, [btn, pane]]) => {
      if (btn) btn.classList.toggle('active', k === key);
      if (pane) pane.classList.toggle('hidden', k !== key);
    });
    const shared = typeof getSharedDoc === 'function' ? getSharedDoc() : null;
    if (shared) {
      if (key === 'inspect' && !inspDoc) {
        inspDoc = shared;
        runInspect();
      } else if (key === 'stamp' && !stampDoc) {
        stampDoc = shared;
        document.getElementById('pdfp-stamp-run').disabled = false;
        document.getElementById('pdfp-flat-run').disabled = false;
      } else if (key === 'layout' && !layDoc) {
        layDoc = shared;
        document.getElementById('pdfp-lay-run').disabled = false;
      }
    }
  }

  setTabRef = setTab;
  Object.entries(tabs).forEach(([k, [btn]]) => {
    if (btn) btn.addEventListener('click', () => setTab(k));
  });

  // =========================================================================
  // TAB 2: Inspector, Metadata Editor/Scrubber & Delete Blank Pages
  // =========================================================================
  const inspFile = document.getElementById('pdfp-insp-file');
  const inspOut = document.getElementById('pdfp-insp-out');
  const metaTitle = document.getElementById('pdfp-meta-title');
  const metaAuthor = document.getElementById('pdfp-meta-author');
  const metaSubject = document.getElementById('pdfp-meta-subject');
  const metaScrubBtn = document.getElementById('pdfp-meta-scrub');
  const metaSaveBtn = document.getElementById('pdfp-meta-save');
  const blankRunBtn = document.getElementById('pdfp-blank-run');
  const blankStatus = document.getElementById('pdfp-blank-status');

  async function runInspect() {
    if (!inspDoc) return;
    inspOut.textContent = 'Analyzing PDF locally…';
    try {
      const { PDFDocument } = await ensurePdfLib();
      const doc = await PDFDocument.load(inspDoc.bytes, { ignoreEncryption: true });
      const count = doc.getPageCount();
      const p0 = doc.getPage(0);
      const { width, height } = p0.getSize();
      const wMm = Math.round((width * 25.4) / 72);
      const hMm = Math.round((height * 25.4) / 72);
      const headerStr = new TextDecoder('latin1').decode(inspDoc.bytes.slice(0, 16));
      const ver = (headerStr.match(/%PDF-(\d+\.\d+)/) || [])[1] || '1.x';

      const title = doc.getTitle() || '';
      const author = doc.getAuthor() || '';
      const subject = doc.getSubject() || '';
      const creator = doc.getCreator() || '';
      const producer = doc.getProducer() || '';

      metaTitle.value = title;
      metaAuthor.value = author;
      metaSubject.value = subject;
      metaScrubBtn.disabled = false;
      metaSaveBtn.disabled = false;
      blankRunBtn.disabled = false;

      // Count words across pages using pdf.js
      let words = 0;
      let chars = 0;
      try {
        const pdfjsLib = await loadPdfJs();
        const jsDoc = await pdfjsLib.getDocument({ data: inspDoc.bytes.slice() }).promise;
        for (let i = 1; i <= Math.min(count, 40); i++) {
          const pg = await jsDoc.getPage(i);
          const tc = await pg.getTextContent();
          const txt = tc.items.map((it) => it.str || '').join(' ').trim();
          chars += txt.length;
          if (txt) words += txt.split(/\s+/).length;
        }
      } catch {
        // fallback if pdf.js text extraction unavailable
      }

      inspOut.textContent = [
        `File:        ${inspDoc.name} (${formatBytes(inspDoc.bytes.byteLength)})`,
        `PDF Version: ${ver} · ${count} page${count === 1 ? '' : 's'} (~${formatBytes(inspDoc.bytes.byteLength / Math.max(1, count))}/page)`,
        `Page 1 Size: ${Math.round(width)} × ${Math.round(height)} pt (${wMm} × ${hMm} mm)`,
        `Text Count:  ${words.toLocaleString()} words · ${chars.toLocaleString()} chars`,
        `Title:       ${title || '(none)'}`,
        `Author:      ${author || '(none)'}`,
        `Subject:     ${subject || '(none)'}`,
        `Creator:     ${creator || '(none)'}`,
        `Producer:    ${producer || '(none)'}`,
      ].join('\n');
    } catch (err) {
      inspOut.textContent = `✕ Could not inspect PDF: ${err.message}`;
    }
  }

  inspFile.addEventListener('change', async () => {
    const f = inspFile.files?.[0];
    if (!f) return;
    inspDoc = { name: f.name, bytes: new Uint8Array(await f.arrayBuffer()) };
    runInspect();
  });

  async function exportMetadataPdf(scrub) {
    if (!inspDoc) return;
    const { PDFDocument } = await ensurePdfLib();
    const doc = await PDFDocument.load(inspDoc.bytes, { ignoreEncryption: true });
    doc.setTitle(scrub ? '' : metaTitle.value);
    doc.setAuthor(scrub ? '' : metaAuthor.value);
    doc.setSubject(scrub ? '' : metaSubject.value);
    doc.setKeywords(scrub ? [] : metaSubject.value ? metaSubject.value.split(',').map((s) => s.trim()) : []);
    doc.setCreator(scrub ? '' : 'Sac-Norad');
    doc.setProducer(scrub ? '' : 'Sac-Norad');
    const out = await doc.save();
    downloadBlob(new Blob([out], { type: 'application/pdf' }), scrub ? 'sac-norad-scrubbed.pdf' : 'sac-norad-metadata.pdf');
    showToast(scrub ? 'Scrubbed all PDF metadata' : 'Saved updated PDF metadata');
    trackEvent('pdf_pro_metadata', { scrub });
  }

  metaScrubBtn.addEventListener('click', () => exportMetadataPdf(true));
  metaSaveBtn.addEventListener('click', () => exportMetadataPdf(false));

  // PDF Compare (Text Diff between 2 PDFs)
  const cmpA = document.getElementById('pdfp-cmp-a');
  const cmpB = document.getElementById('pdfp-cmp-b');
  const cmpRun = document.getElementById('pdfp-cmp-run');
  const cmpOut = document.getElementById('pdfp-cmp-out');
  let cmpBytesA = null, cmpBytesB = null;

  const syncCmpReady = () => (cmpRun.disabled = !(cmpBytesA && cmpBytesB));
  cmpA.addEventListener('change', async () => {
    const f = cmpA.files?.[0];
    cmpBytesA = f ? new Uint8Array(await f.arrayBuffer()) : null;
    syncCmpReady();
  });
  cmpB.addEventListener('change', async () => {
    const f = cmpB.files?.[0];
    cmpBytesB = f ? new Uint8Array(await f.arrayBuffer()) : null;
    syncCmpReady();
  });

  async function extractPdfLines(bytes) {
    const pdfjs = await loadPdfJs();
    const pdf = await pdfjs.getDocument({ data: bytes.slice() }).promise;
    const lines = [];
    for (let p = 1; p <= pdf.numPages; p++) {
      const page = await pdf.getPage(p);
      const tc = await page.getTextContent();
      const text = tc.items.map((it) => it.str || '').join(' ').replace(/\s+/g, ' ').trim();
      lines.push(`[Page ${p}] ${text}`);
    }
    return lines;
  }

  cmpRun.addEventListener('click', async () => {
    if (!cmpBytesA || !cmpBytesB) return;
    cmpRun.disabled = true;
    cmpOut.textContent = 'Extracting and comparing text locally…';
    try {
      const [linesA, linesB] = await Promise.all([extractPdfLines(cmpBytesA), extractPdfLines(cmpBytesB)]);
      const setA = new Set(linesA);
      const setB = new Set(linesB);
      const removed = linesA.filter((l) => !setB.has(l)).map((l) => `- ${l}`);
      const added = linesB.filter((l) => !setA.has(l)).map((l) => `+ ${l}`);
      if (!removed.length && !added.length) {
        cmpOut.textContent = `✓ Identical extracted text across all ${linesA.length} page(s).`;
      } else {
        cmpOut.textContent = `Pages: A=${linesA.length}, B=${linesB.length} · Removed: ${removed.length} · Added: ${added.length}\n\n${[...removed, ...added].join('\n')}`;
      }
      trackEvent('pdf_pro_compare');
    } catch (err) {
      cmpOut.textContent = `✕ Compare failed: ${err.message}`;
    } finally {
      syncCmpReady();
    }
  });

  blankRunBtn.addEventListener('click', async () => {
    if (!inspDoc) return;
    blankRunBtn.disabled = true;
    blankStatus.textContent = 'Scanning pages for blank sheets…';
    try {
      const pdfjsLib = await loadPdfJs();
      const jsDoc = await pdfjsLib.getDocument({ data: inspDoc.bytes.slice() }).promise;
      const keepIndices = [];
      const blankPages = [];
      const c = document.createElement('canvas');
      const ctx = c.getContext('2d', { willReadFrequently: true });

      for (let i = 1; i <= jsDoc.numPages; i++) {
        const pg = await jsDoc.getPage(i);
        const vp = pg.getViewport({ scale: 0.2 });
        c.width = Math.max(16, Math.round(vp.width));
        c.height = Math.max(16, Math.round(vp.height));
        ctx.fillStyle = '#ffffff';
        ctx.fillRect(0, 0, c.width, c.height);
        await pg.render({ canvasContext: ctx, viewport: vp }).promise;
        const data = ctx.getImageData(0, 0, c.width, c.height).data;
        let nonWhite = 0;
        const total = c.width * c.height;
        for (let p = 0; p < data.length; p += 4) {
          if (data[p] < 245 || data[p + 1] < 245 || data[p + 2] < 245) nonWhite++;
        }
        if (nonWhite / total < 0.004) blankPages.push(i);
        else keepIndices.push(i - 1);
      }

      if (!blankPages.length) {
        blankStatus.textContent = `✓ Checked ${jsDoc.numPages} pages — 0 blank pages found.`;
        return;
      }
      if (!keepIndices.length) {
        blankStatus.textContent = 'All pages appear blank — nothing removed.';
        return;
      }

      const { PDFDocument } = await ensurePdfLib();
      const src = await PDFDocument.load(inspDoc.bytes, { ignoreEncryption: true });
      const outDoc = await PDFDocument.create();
      const copied = await outDoc.copyPages(src, keepIndices);
      copied.forEach((p) => outDoc.addPage(p));
      const outBytes = await outDoc.save();
      downloadBlob(new Blob([outBytes], { type: 'application/pdf' }), 'sac-norad-no-blanks.pdf');
      blankStatus.textContent = `✓ Removed ${blankPages.length} blank page(s): [${blankPages.join(', ')}]. Exported ${keepIndices.length} pages.`;
    } catch (err) {
      blankStatus.textContent = `✕ Error scanning pages: ${err.message}`;
    } finally {
      blankRunBtn.disabled = false;
    }
  });

  // =========================================================================
  // TAB 3: Header/Footer, Bates Numbering, Flatten & Interleave
  // =========================================================================
  const stampFile = document.getElementById('pdfp-stamp-file');
  const stampRun = document.getElementById('pdfp-stamp-run');
  const flatRun = document.getElementById('pdfp-flat-run');
  const flatDpi = document.getElementById('pdfp-flat-dpi');

  stampFile.addEventListener('change', async () => {
    const f = stampFile.files?.[0];
    if (!f) return;
    stampDoc = { name: f.name, bytes: new Uint8Array(await f.arrayBuffer()) };
    stampRun.disabled = false;
    flatRun.disabled = false;
  });

  stampRun.addEventListener('click', async () => {
    if (!stampDoc) return;
    const { PDFDocument, StandardFonts, rgb } = await ensurePdfLib();
    const doc = await PDFDocument.load(stampDoc.bytes, { ignoreEncryption: true });
    const font = await doc.embedFont(StandardFonts.HelveticaBold);
    const hdr = pdfSafe(document.getElementById('pdfp-hdr-text').value.trim());
    const ftr = pdfSafe(document.getElementById('pdfp-ftr-text').value.trim());
    const bPrefix = pdfSafe(document.getElementById('pdfp-bates-prefix').value);
    const bStart = Number(document.getElementById('pdfp-bates-start').value) || 1;
    const bPad = Math.max(1, Math.min(8, Number(document.getElementById('pdfp-bates-pad').value) || 4));
    const col = rgb(0.25, 0.25, 0.28);

    doc.getPages().forEach((pg, idx) => {
      const { width, height } = pg.getSize();
      if (hdr) {
        const hw = font.widthOfTextAtSize(hdr, 9.5);
        pg.drawText(hdr, { x: (width - hw) / 2, y: height - 24, size: 9.5, font, color: col });
      }
      if (ftr) {
        pg.drawText(ftr, { x: 28, y: 18, size: 9.5, font, color: col });
      }
      if (bPrefix) {
        const bates = `${bPrefix}${String(bStart + idx).padStart(bPad, '0')}`;
        const bw = font.widthOfTextAtSize(bates, 10);
        pg.drawText(bates, { x: width - 28 - bw, y: 18, size: 10, font, color: col });
      }
    });
    const out = await doc.save();
    downloadBlob(new Blob([out], { type: 'application/pdf' }), 'sac-norad-bates-stamped.pdf');
    trackEvent('pdf_pro_bates');
  });

  flatRun.addEventListener('click', async () => {
    if (!stampDoc) return;
    flatRun.disabled = true;
    const prev = flatRun.textContent;
    flatRun.textContent = 'Flattening…';
    try {
      const pdfjsLib = await loadPdfJs();
      const { PDFDocument } = await ensurePdfLib();
      const jsDoc = await pdfjsLib.getDocument({ data: stampDoc.bytes.slice() }).promise;
      const outDoc = await PDFDocument.create();
      const scale = Number(flatDpi.value) / 72;
      const c = document.createElement('canvas');
      const ctx = c.getContext('2d');
      for (let i = 1; i <= jsDoc.numPages; i++) {
        const pg = await jsDoc.getPage(i);
        const origVp = pg.getViewport({ scale: 1 });
        const vp = pg.getViewport({ scale });
        c.width = Math.round(vp.width);
        c.height = Math.round(vp.height);
        ctx.fillStyle = '#ffffff';
        ctx.fillRect(0, 0, c.width, c.height);
        await pg.render({ canvasContext: ctx, viewport: vp }).promise;
        const jpgBlob = await new Promise((r) => c.toBlob(r, 'image/jpeg', 0.9));
        const emb = await outDoc.embedJpg(await jpgBlob.arrayBuffer());
        const outPg = outDoc.addPage([origVp.width, origVp.height]);
        outPg.drawImage(emb, { x: 0, y: 0, width: origVp.width, height: origVp.height });
      }
      const out = await outDoc.save();
      downloadBlob(new Blob([out], { type: 'application/pdf' }), 'sac-norad-flattened.pdf');
      showToast('Flattened PDF locally');
    } finally {
      flatRun.textContent = prev;
      flatRun.disabled = false;
    }
  });

  // Interleave 2 PDFs
  const intAIn = document.getElementById('pdfp-int-a');
  const intBIn = document.getElementById('pdfp-int-b');
  const intRevB = document.getElementById('pdfp-int-revb');
  const intRun = document.getElementById('pdfp-int-run');

  const checkIntReady = () => { intRun.disabled = !(intA && intB); };
  intAIn.addEventListener('change', async () => {
    const f = intAIn.files?.[0];
    if (f) { intA = new Uint8Array(await f.arrayBuffer()); checkIntReady(); }
  });
  intBIn.addEventListener('change', async () => {
    const f = intBIn.files?.[0];
    if (f) { intB = new Uint8Array(await f.arrayBuffer()); checkIntReady(); }
  });
  intRun.addEventListener('click', async () => {
    if (!intA || !intB) return;
    const { PDFDocument } = await ensurePdfLib();
    const docA = await PDFDocument.load(intA, { ignoreEncryption: true });
    const docB = await PDFDocument.load(intB, { ignoreEncryption: true });
    const outDoc = await PDFDocument.create();
    const pagesA = await outDoc.copyPages(docA, docA.getPageIndices());
    const idxB = docB.getPageIndices();
    if (intRevB.checked) idxB.reverse();
    const pagesB = await outDoc.copyPages(docB, idxB);
    const maxLen = Math.max(pagesA.length, pagesB.length);
    for (let i = 0; i < maxLen; i++) {
      if (pagesA[i]) outDoc.addPage(pagesA[i]);
      if (pagesB[i]) outDoc.addPage(pagesB[i]);
    }
    const out = await outDoc.save();
    downloadBlob(new Blob([out], { type: 'application/pdf' }), 'sac-norad-interleaved.pdf');
    showToast(`Interleaved ${pagesA.length} + ${pagesB.length} pages`);
  });

  // =========================================================================
  // TAB 4: N-Up, Resize, Margins & Plain Text -> Vector PDF
  // =========================================================================
  const layFile = document.getElementById('pdfp-lay-file');
  const layMode = document.getElementById('pdfp-lay-mode');
  const layRun = document.getElementById('pdfp-lay-run');

  layFile.addEventListener('change', async () => {
    const f = layFile.files?.[0];
    if (!f) return;
    layDoc = { name: f.name, bytes: new Uint8Array(await f.arrayBuffer()) };
    layRun.disabled = false;
  });

  layRun.addEventListener('click', async () => {
    if (!layDoc) return;
    const { PDFDocument } = await ensurePdfLib();
    const src = await PDFDocument.load(layDoc.bytes, { ignoreEncryption: true });
    const outDoc = await PDFDocument.create();
    const embedded = await outDoc.embedPages(src.getPages());
    const mode = layMode.value;

    const drawFit = (pg, emb, bx, by, bw, bh) => {
      const s = Math.min(bw / emb.width, bh / emb.height);
      const dw = emb.width * s;
      const dh = emb.height * s;
      pg.drawPage(emb, { x: bx + (bw - dw) / 2, y: by + (bh - dh) / 2, width: dw, height: dh });
    };

    if (mode === '2-up') {
      const W = 841.89, H = 595.28, M = 24, G = 16;
      const cw = (W - M * 2 - G) / 2;
      const ch = H - M * 2;
      for (let i = 0; i < embedded.length; i += 2) {
        const pg = outDoc.addPage([W, H]);
        drawFit(pg, embedded[i], M, M, cw, ch);
        if (embedded[i + 1]) drawFit(pg, embedded[i + 1], M + cw + G, M, cw, ch);
      }
    } else if (mode === 'booklet') {
      // Saddle-stitch booklet imposition on landscape A4 (pads to multiple of 4)
      const W = 841.89, H = 595.28, M = 20, G = 14;
      const cw = (W - M * 2 - G) / 2;
      const ch = H - M * 2;
      const total = Math.ceil(embedded.length / 4) * 4;
      const getSlot = (n) => (n >= 1 && n <= embedded.length ? embedded[n - 1] : null);
      for (let i = 0; i < total / 2; i++) {
        const pg = outDoc.addPage([W, H]);
        const leftIdx = i % 2 === 0 ? total - i : i + 1;
        const rightIdx = i % 2 === 0 ? i + 1 : total - i;
        const embL = getSlot(leftIdx);
        const embR = getSlot(rightIdx);
        if (embL) drawFit(pg, embL, M, M, cw, ch);
        if (embR) drawFit(pg, embR, M + cw + G, M, cw, ch);
      }
    } else if (mode === '4-up') {
      const W = 595.28, H = 841.89, M = 24, G = 14;
      const cw = (W - M * 2 - G) / 2;
      const ch = (H - M * 2 - G) / 2;
      for (let i = 0; i < embedded.length; i += 4) {
        const pg = outDoc.addPage([W, H]);
        const slots = [
          [M, M + ch + G],
          [M + cw + G, M + ch + G],
          [M, M],
          [M + cw + G, M],
        ];
        for (let k = 0; k < 4; k++) {
          if (embedded[i + k]) drawFit(pg, embedded[i + k], slots[k][0], slots[k][1], cw, ch);
        }
      }
    } else if (mode === 'resize-a4' || mode === 'resize-letter') {
      const W = mode === 'resize-a4' ? 595.28 : 612;
      const H = mode === 'resize-a4' ? 841.89 : 792;
      for (const emb of embedded) {
        const pg = outDoc.addPage([W, H]);
        drawFit(pg, emb, 18, 18, W - 36, H - 36);
      }
    } else {
      // 20mm (~56.7pt) binding margins
      const pad = 56.7;
      for (const emb of embedded) {
        const pg = outDoc.addPage([emb.width + pad * 2, emb.height + pad * 2]);
        pg.drawPage(emb, { x: pad, y: pad, width: emb.width, height: emb.height });
      }
    }
    const out = await outDoc.save();
    downloadBlob(new Blob([out], { type: 'application/pdf' }), `sac-norad-${mode}.pdf`);
    trackEvent('pdf_pro_layout', { mode });
  });

  // Plain Text -> Clean Vector PDF
  const txtRun = document.getElementById('pdfp-txt-run');
  txtRun.addEventListener('click', async () => {
    const { PDFDocument, StandardFonts, rgb } = await ensurePdfLib();
    const doc = await PDFDocument.create();
    const fontReg = await doc.embedFont(StandardFonts.Helvetica);
    const fontBold = await doc.embedFont(StandardFonts.HelveticaBold);
    const isLetter = document.getElementById('pdfp-txt-size').value === 'letter';
    const W = isLetter ? 612 : 595.28;
    const H = isLetter ? 792 : 841.89;
    const M = 52;
    const maxW = W - M * 2;
    const title = pdfSafe(document.getElementById('pdfp-txt-title').value.trim());
    const body = pdfSafe(document.getElementById('pdfp-txt-body').value);

    const wrapped = [];
    for (const para of body.split(/\r?\n/)) {
      if (!para.trim()) {
        wrapped.push('');
        continue;
      }
      let cur = '';
      for (const word of para.split(/\s+/)) {
        const test = cur ? `${cur} ${word}` : word;
        if (fontReg.widthOfTextAtSize(test, 11) > maxW && cur) {
          wrapped.push(cur);
          cur = word;
        } else {
          cur = test;
        }
      }
      if (cur) wrapped.push(cur);
    }

    let page = doc.addPage([W, H]);
    let y = H - M;
    if (title) {
      page.drawText(title, { x: M, y, size: 17, font: fontBold, color: rgb(0.11, 0.11, 0.12) });
      y -= 28;
    }
    for (const line of wrapped) {
      if (y < M + 16) {
        page = doc.addPage([W, H]);
        y = H - M;
      }
      if (line) page.drawText(line, { x: M, y, size: 11, font: fontReg, color: rgb(0.15, 0.15, 0.17) });
      y -= 16;
    }
    const out = await doc.save();
    downloadBlob(new Blob([out], { type: 'application/pdf' }), 'sac-norad-text.pdf');
    trackEvent('pdf_pro_text_to_pdf');
  });

  return { setTab, office };
}
