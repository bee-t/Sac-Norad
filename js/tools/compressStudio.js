import {
  uid,
  formatBytes,
  stripExtension,
  sanitizeFilename,
  downloadBlob,
  showToast,
  bindDropzone,
  loadPdfJs,
  trackEvent,
} from '../utils.js';

const PDF_PRESETS = {
  lossless: { label: 'Lossless Structure Clean', scale: null, quality: null },
  balanced: { label: 'Balanced (Near-Zero Loss)', scale: 1.65, quality: 0.82 },
  compact: { label: 'Compact (Max Shrink)', scale: 1.25, quality: 0.66 },
};

export function initCompressStudio() {
  // Mode tabs
  const tabPdf = document.getElementById('comp-tab-pdf');
  const tabZip = document.getElementById('comp-tab-zip');
  const tabUnzip = document.getElementById('comp-tab-unzip');
  const panePdf = document.getElementById('comp-pane-pdf');
  const paneZip = document.getElementById('comp-pane-zip');
  const paneUnzip = document.getElementById('comp-pane-unzip');

  function setTab(name) {
    tabPdf.classList.toggle('active', name === 'pdf');
    tabZip.classList.toggle('active', name === 'zip');
    tabUnzip.classList.toggle('active', name === 'unzip');
    panePdf.classList.toggle('hidden', name !== 'pdf');
    paneZip.classList.toggle('hidden', name !== 'zip');
    paneUnzip.classList.toggle('hidden', name !== 'unzip');
  }

  tabPdf.addEventListener('click', () => setTab('pdf'));
  tabZip.addEventListener('click', () => setTab('zip'));
  tabUnzip.addEventListener('click', () => setTab('unzip'));

  // =========================================================================
  // TAB 1: Smart PDF Compressor
  // =========================================================================
  const pdfDropzone = document.getElementById('comp-pdf-dropzone');
  const pdfInput = document.getElementById('comp-pdf-input');
  const pdfWorkspace = document.getElementById('comp-pdf-workspace');
  const pdfNameEl = document.getElementById('comp-pdf-name');
  const pdfMetaEl = document.getElementById('comp-pdf-meta');
  const pdfChangeBtn = document.getElementById('comp-pdf-change');
  const pdfModeSelect = document.getElementById('comp-pdf-mode');
  const pdfFilename = document.getElementById('comp-pdf-filename');
  const pdfRunBtn = document.getElementById('comp-pdf-run');
  const pdfDownloadBtn = document.getElementById('comp-pdf-download');
  const pdfProgressWrap = document.getElementById('comp-pdf-progress-wrap');
  const pdfProgressFill = document.getElementById('comp-pdf-progress-fill');
  const pdfStatusEl = document.getElementById('comp-pdf-status');
  const pdfResultCard = document.getElementById('comp-pdf-result');
  const pdfOrigSizeEl = document.getElementById('comp-pdf-orig-size');
  const pdfNewSizeEl = document.getElementById('comp-pdf-new-size');
  const pdfSavedBadge = document.getElementById('comp-pdf-saved-badge');
  const pdfNoteEl = document.getElementById('comp-pdf-note');

  let pdfFile = null;
  let pdfRawBytes = null;
  let pdfPageCount = 0;
  let compressedPdfBlob = null;

  bindDropzone(pdfDropzone, pdfInput, (files) => {
    const f = files.find(
      (x) => x.type === 'application/pdf' || x.name.toLowerCase().endsWith('.pdf')
    );
    if (!f) {
      showToast('Please select a PDF file');
      return;
    }
    loadPdfForCompression(f);
  });

  pdfChangeBtn.addEventListener('click', () => pdfInput.click());

  async function loadPdfForCompression(file) {
    pdfFile = file;
    compressedPdfBlob = null;
    pdfDownloadBtn.disabled = true;
    pdfResultCard.classList.add('hidden');
    pdfStatusEl.textContent = 'Reading PDF…';

    try {
      pdfRawBytes = new Uint8Array(await file.arrayBuffer());
      const doc = await window.PDFLib.PDFDocument.load(pdfRawBytes, { ignoreEncryption: true });
      pdfPageCount = doc.getPageCount();

      pdfNameEl.textContent = file.name;
      pdfMetaEl.textContent = `${pdfPageCount} page${pdfPageCount === 1 ? '' : 's'} · ${formatBytes(file.size)}`;
      pdfFilename.value = `${stripExtension(file.name)}-compressed`;
      pdfStatusEl.textContent = 'Ready — choose a preset and click Compress PDF.';

      pdfDropzone.classList.add('compact');
      pdfWorkspace.classList.remove('hidden');
      pdfRunBtn.disabled = false;
    } catch (err) {
      console.error(err);
      showToast('Could not read this PDF (it may be password-protected or damaged).');
    }
  }

  async function compressPdfLossless(rawBytes) {
    const { PDFDocument } = window.PDFLib;
    const src = await PDFDocument.load(rawBytes, { ignoreEncryption: true });
    const clean = await PDFDocument.create();
    const indices = src.getPageIndices();
    const copied = await clean.copyPages(src, indices);
    copied.forEach((p) => clean.addPage(p));
    clean.setCreator('Sac-Norad — Local File Studio (sac-norad.net)');
    return clean.save({ useObjectStreams: true, addDefaultPage: false });
  }

  async function compressPdfRaster(rawBytes, scale, quality, onProgress) {
    const pdfjsLib = await loadPdfJs();
    const { PDFDocument } = window.PDFLib;
    const pdf = await pdfjsLib.getDocument({ data: rawBytes.slice() }).promise;
    const outDoc = await PDFDocument.create();
    outDoc.setCreator('Sac-Norad — Local File Studio (sac-norad.net)');

    for (let i = 1; i <= pdf.numPages; i++) {
      onProgress(i, pdf.numPages);
      const page = await pdf.getPage(i);
      const vpBase = page.getViewport({ scale: 1 });
      const vp = page.getViewport({ scale });

      const canvas = document.createElement('canvas');
      canvas.width = Math.max(1, Math.floor(vp.width));
      canvas.height = Math.max(1, Math.floor(vp.height));
      const ctx = canvas.getContext('2d');
      ctx.fillStyle = '#ffffff';
      ctx.fillRect(0, 0, canvas.width, canvas.height);

      await page.render({ canvasContext: ctx, viewport: vp }).promise;
      const jpgBlob = await new Promise((r) => canvas.toBlob(r, 'image/jpeg', quality));
      const jpgBytes = new Uint8Array(await jpgBlob.arrayBuffer());
      const embedded = await outDoc.embedJpg(jpgBytes);

      const newPage = outDoc.addPage([vpBase.width, vpBase.height]);
      newPage.drawImage(embedded, {
        x: 0,
        y: 0,
        width: vpBase.width,
        height: vpBase.height,
      });
    }

    return outDoc.save({ useObjectStreams: true });
  }

  pdfRunBtn.addEventListener('click', async () => {
    if (!pdfRawBytes || !window.PDFLib) return;

    const mode = pdfModeSelect.value;
    const preset = PDF_PRESETS[mode] || PDF_PRESETS.balanced;
    const prevText = pdfRunBtn.textContent;

    pdfRunBtn.disabled = true;
    pdfDownloadBtn.disabled = true;
    pdfRunBtn.textContent = 'Compressing…';
    pdfProgressWrap.classList.remove('hidden');
    pdfProgressFill.style.width = '12%';
    pdfStatusEl.textContent =
      mode === 'lossless' ? 'Cleaning PDF structure & object streams…' : 'Optimizing pages locally…';

    try {
      let outBytes;
      if (mode === 'lossless') {
        pdfProgressFill.style.width = '55%';
        outBytes = await compressPdfLossless(pdfRawBytes);
        pdfProgressFill.style.width = '100%';
      } else {
        outBytes = await compressPdfRaster(pdfRawBytes, preset.scale, preset.quality, (cur, total) => {
          const pct = Math.max(10, Math.round((cur / total) * 94));
          pdfProgressFill.style.width = `${pct}%`;
          pdfStatusEl.textContent = `Optimizing page ${cur} of ${total}…`;
        });
        pdfProgressFill.style.width = '100%';
      }

      const origSize = pdfRawBytes.byteLength;
      const newSize = outBytes.byteLength;
      const savedBytes = origSize - newSize;
      const savedPct = origSize > 0 ? Math.round((savedBytes / origSize) * 100) : 0;

      // Smart safeguard: never deliver a bloated copy if original was already tighter
      let finalBytes = outBytes;
      let note = '';
      if (newSize >= origSize) {
        finalBytes = pdfRawBytes;
        note =
          mode === 'lossless'
            ? 'This PDF is already tightly packed. Try Balanced mode if it contains large scanned images.'
            : 'This PDF is already highly compressed — keeping your original smaller copy so no quality is wasted.';
      } else {
        note =
          mode === 'lossless'
            ? '100% lossless cleanup complete — selectable text and original vector quality preserved.'
            : `${preset.label} complete — saved ${formatBytes(savedBytes)} locally.`;
      }

      compressedPdfBlob = new Blob([finalBytes], { type: 'application/pdf' });
      pdfOrigSizeEl.textContent = formatBytes(origSize);
      pdfNewSizeEl.textContent = formatBytes(finalBytes.byteLength);

      const effectivePct =
        origSize > 0 ? Math.max(0, Math.round(((origSize - finalBytes.byteLength) / origSize) * 100)) : 0;
      pdfSavedBadge.textContent = effectivePct > 0 ? `−${effectivePct}% smaller` : 'Already optimal';
      pdfSavedBadge.className = `badge ${effectivePct > 0 ? 'badge-success' : 'badge-neutral'}`;
      pdfNoteEl.textContent = note;
      pdfStatusEl.textContent = 'Done! Preview savings below or download.';
      pdfResultCard.classList.remove('hidden');
      pdfDownloadBtn.disabled = false;

      trackEvent('compress_pdf', { mode, savedPct: effectivePct });
      showToast(
        effectivePct > 0
          ? `PDF shrunk by ${effectivePct}% (${formatBytes(finalBytes.byteLength)})`
          : 'PDF checked — already well optimized'
      );
    } catch (err) {
      console.error(err);
      pdfStatusEl.textContent = 'Compression failed for this PDF.';
      showToast('Could not compress this PDF.');
    } finally {
      pdfRunBtn.disabled = false;
      pdfRunBtn.textContent = prevText;
      setTimeout(() => {
        pdfProgressWrap.classList.add('hidden');
        pdfProgressFill.style.width = '0%';
      }, 600);
    }
  });

  pdfDownloadBtn.addEventListener('click', () => {
    if (!compressedPdfBlob) return;
    const base = sanitizeFilename(pdfFilename.value, 'sac-norad-compressed').replace(/\.pdf$/i, '');
    downloadBlob(compressedPdfBlob, `${base}.pdf`);
    trackEvent('export_compressed_pdf', { mode: pdfModeSelect.value });
  });

  // =========================================================================
  // TAB 2: Lossless ZIP Packer (Level 9 DEFLATE)
  // =========================================================================
  const zipDropzone = document.getElementById('comp-zip-dropzone');
  const zipInput = document.getElementById('comp-zip-input');
  const zipWorkspace = document.getElementById('comp-zip-workspace');
  const zipListEl = document.getElementById('comp-zip-list');
  const zipSummaryEl = document.getElementById('comp-zip-summary');
  const zipAddMoreBtn = document.getElementById('comp-zip-add-more');
  const zipClearBtn = document.getElementById('comp-zip-clear');
  const zipLevelSelect = document.getElementById('comp-zip-level');
  const zipFilenameInput = document.getElementById('comp-zip-filename');
  const zipExportBtn = document.getElementById('comp-zip-export');
  const zipResultEl = document.getElementById('comp-zip-result');

  let zipItems = [];

  bindDropzone(zipDropzone, zipInput, (files) => {
    for (const file of files) {
      zipItems.push({ id: uid(), file, name: file.name, size: file.size });
    }
    zipResultEl.classList.add('hidden');
    renderZipList();
    showToast(`Added ${files.length} file${files.length === 1 ? '' : 's'}`);
  });

  zipAddMoreBtn.addEventListener('click', () => zipInput.click());
  zipClearBtn.addEventListener('click', () => {
    zipItems = [];
    zipResultEl.classList.add('hidden');
    renderZipList();
  });

  function renderZipList() {
    const has = zipItems.length > 0;
    zipWorkspace.classList.toggle('hidden', !has);
    zipDropzone.classList.toggle('compact', has);
    zipExportBtn.disabled = !has;

    const totalSize = zipItems.reduce((s, it) => s + it.size, 0);
    zipSummaryEl.textContent = `${zipItems.length} file${zipItems.length === 1 ? '' : 's'} · ${formatBytes(totalSize)} uncompressed`;

    zipListEl.innerHTML = '';
    zipItems.forEach((it, idx) => {
      const row = document.createElement('div');
      row.className = 'zip-entry-row';
      row.innerHTML = `
        <div class="zip-entry-main">
          <span class="zip-entry-name" title="${it.name}">${it.name}</span>
          <span class="zip-entry-size tabular">${formatBytes(it.size)}</span>
        </div>
        <button type="button" class="mini-btn danger" data-action="remove" title="Remove">
          <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round"><path d="M18 6L6 18M6 6l12 12"/></svg>
        </button>
      `;
      row.querySelector('[data-action="remove"]').addEventListener('click', () => {
        zipItems.splice(idx, 1);
        renderZipList();
      });
      zipListEl.appendChild(row);
    });
  }

  zipExportBtn.addEventListener('click', async () => {
    if (!zipItems.length || !window.JSZip) return;

    const prevText = zipExportBtn.textContent;
    zipExportBtn.disabled = true;
    zipExportBtn.textContent = 'Compressing ZIP…';

    try {
      const level = parseInt(zipLevelSelect.value, 10) || 9;
      const zip = new window.JSZip();
      const used = new Map();

      for (const it of zipItems) {
        let targetName = it.name;
        const count = (used.get(targetName) || 0) + 1;
        used.set(targetName, count);
        if (count > 1) {
          const dot = targetName.lastIndexOf('.');
          targetName =
            dot > 0
              ? `${targetName.slice(0, dot)}-${count}${targetName.slice(dot)}`
              : `${targetName}-${count}`;
        }
        zip.file(targetName, it.file);
      }

      const zipBlob = await zip.generateAsync({
        type: 'blob',
        compression: 'DEFLATE',
        compressionOptions: { level },
      });

      const origTotal = zipItems.reduce((s, it) => s + it.size, 0);
      const savedPct = origTotal > 0 ? Math.round(((origTotal - zipBlob.size) / origTotal) * 100) : 0;

      zipResultEl.classList.remove('hidden');
      zipResultEl.innerHTML = `
        <span class="badge ${savedPct > 0 ? 'badge-success' : 'badge-neutral'}">
          ${savedPct > 0 ? `−${savedPct}% saved · 100% lossless` : 'Bundled losslessly'}
        </span>
        <span class="grid-meta tabular">${formatBytes(origTotal)} → <strong>${formatBytes(zipBlob.size)}</strong></span>
      `;

      const base = sanitizeFilename(zipFilenameInput.value, 'sac-norad-archive').replace(/\.zip$/i, '');
      downloadBlob(zipBlob, `${base}.zip`);
      trackEvent('export_lossless_zip', { files: zipItems.length, level });
      showToast(`Downloaded ${base}.zip (${formatBytes(zipBlob.size)})`);
    } catch (err) {
      console.error(err);
      showToast('Could not build ZIP archive.');
    } finally {
      zipExportBtn.disabled = !zipItems.length;
      zipExportBtn.textContent = prevText;
    }
  });

  // =========================================================================
  // TAB 3: Inspect & Unzip Archive Locally
  // =========================================================================
  const unzipDropzone = document.getElementById('comp-unzip-dropzone');
  const unzipInput = document.getElementById('comp-unzip-input');
  const unzipWorkspace = document.getElementById('comp-unzip-workspace');
  const unzipSummaryEl = document.getElementById('comp-unzip-summary');
  const unzipListEl = document.getElementById('comp-unzip-list');
  const unzipOpenNewBtn = document.getElementById('comp-unzip-open-new');

  bindDropzone(unzipDropzone, unzipInput, (files) => {
    const z = files.find(
      (f) => f.name.toLowerCase().endsWith('.zip') || f.type.includes('zip')
    );
    if (!z) {
      showToast('Please select a .zip file');
      return;
    }
    inspectZip(z);
  });

  unzipOpenNewBtn.addEventListener('click', () => unzipInput.click());

  async function inspectZip(file) {
    if (!window.JSZip) {
      showToast('ZIP engine is still loading — try again in a moment.');
      return;
    }
    showToast(`Inspecting ${file.name}…`);

    try {
      const archive = await window.JSZip.loadAsync(file);
      const entries = [];
      archive.forEach((relPath, entry) => {
        if (!entry.dir) entries.push({ relPath, entry });
      });

      unzipDropzone.classList.add('compact');
      unzipWorkspace.classList.remove('hidden');
      unzipSummaryEl.textContent = `${file.name} · ${entries.length} file${entries.length === 1 ? '' : 's'} · ${formatBytes(file.size)}`;
      unzipListEl.innerHTML = '';

      if (!entries.length) {
        unzipListEl.innerHTML = '<div class="grid-meta" style="padding:12px 0;">This ZIP archive is empty.</div>';
        return;
      }

      for (const item of entries) {
        const rawSize = item.entry._data?.uncompressedSize;
        const sizeLabel = Number.isFinite(rawSize) ? formatBytes(rawSize) : '';
        const row = document.createElement('div');
        row.className = 'zip-entry-row';
        row.innerHTML = `
          <div class="zip-entry-main">
            <span class="zip-entry-name" title="${item.relPath}">${item.relPath}</span>
            <span class="zip-entry-size tabular">${sizeLabel}</span>
          </div>
          <button type="button" class="btn btn-secondary btn-sm" data-action="extract">Extract</button>
        `;
        row.querySelector('[data-action="extract"]').addEventListener('click', async () => {
          const blob = await item.entry.async('blob');
          const cleanName = item.relPath.split('/').pop() || 'extracted-file';
          downloadBlob(blob, cleanName);
          showToast(`Extracted ${cleanName}`);
        });
        unzipListEl.appendChild(row);
      }

      trackEvent('inspect_zip', { entries: entries.length });
    } catch (err) {
      console.error(err);
      showToast('Could not open this ZIP archive.');
    }
  }
}
