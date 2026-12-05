import {
  uid,
  formatBytes,
  stripExtension,
  sanitizeFilename,
  downloadBlob,
  showToast,
  bindDropzone,
  loadPdfJs,
  ensurePdfLib,
  ensureJsZip,
  trackEvent,
} from '../utils.js';
import { initFileUtilitiesPack } from './fileDataExtras.js';
import { registerToolLoader, handoffFile } from '../handoff.js';

const PDF_PRESETS = {
  lossless: { label: 'Lossless Structure Clean', dpi: null, quality: null },
  balanced: { label: 'Balanced (Near-Zero Loss)', dpi: 135, quality: 0.82 },
  compact: { label: 'Compact (Max Shrink)', dpi: 100, quality: 0.65 },
};

function formatMbDetail(bytes) {
  const mb = bytes / (1024 * 1024);
  if (bytes >= 1024 * 1024) {
    return `${mb.toFixed(2)} MB (${Math.round(bytes / 1024).toLocaleString()} KB)`;
  }
  return `${formatBytes(bytes)} (${mb.toFixed(3)} MB)`;
}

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
  // TAB 1: Smart PDF Compressor (Presets + Custom Sliders + Exact Target Size)
  // =========================================================================
  const pdfDropzone = document.getElementById('comp-pdf-dropzone');
  const pdfInput = document.getElementById('comp-pdf-input');
  const pdfWorkspace = document.getElementById('comp-pdf-workspace');
  const pdfNameEl = document.getElementById('comp-pdf-name');
  const pdfMetaEl = document.getElementById('comp-pdf-meta');
  const pdfChangeBtn = document.getElementById('comp-pdf-change');
  const pdfModeSelect = document.getElementById('comp-pdf-mode');
  const pdfCustomControls = document.getElementById('comp-pdf-custom-controls');
  const pdfTargetControls = document.getElementById('comp-pdf-target-controls');
  const pdfDpiInput = document.getElementById('comp-pdf-dpi');
  const pdfDpiVal = document.getElementById('comp-pdf-dpi-val');
  const pdfQualityInput = document.getElementById('comp-pdf-quality');
  const pdfQualityVal = document.getElementById('comp-pdf-quality-val');
  const pdfGrayscaleToggle = document.getElementById('comp-pdf-grayscale');
  const pdfTargetVal = document.getElementById('comp-pdf-target-val');
  const pdfTargetUnit = document.getElementById('comp-pdf-target-unit');
  const pdfTargetPresets = Array.from(document.querySelectorAll('.target-chip'));

  const pdfFilename = document.getElementById('comp-pdf-filename');
  const pdfRunBtn = document.getElementById('comp-pdf-run');
  const pdfDownloadBtn = document.getElementById('comp-pdf-download');
  const pdfChainSignBtn = document.getElementById('comp-pdf-chain-sign');
  const pdfChainReaderBtn = document.getElementById('comp-pdf-chain-reader');
  const pdfProgressWrap = document.getElementById('comp-pdf-progress-wrap');
  const pdfProgressFill = document.getElementById('comp-pdf-progress-fill');
  const pdfStatusEl = document.getElementById('comp-pdf-status');
  const pdfResultCard = document.getElementById('comp-pdf-result');
  const pdfOrigSizeEl = document.getElementById('comp-pdf-orig-size');
  const pdfNewSizeEl = document.getElementById('comp-pdf-new-size');
  const pdfSavedBadge = document.getElementById('comp-pdf-saved-badge');
  const pdfNoteEl = document.getElementById('comp-pdf-note');

  let pdfRawBytes = null;
  let pdfPageCount = 0;
  let compressedPdfBlob = null;

  function syncModePanels() {
    const mode = pdfModeSelect.value;
    pdfCustomControls.classList.toggle('hidden', mode !== 'custom');
    pdfTargetControls.classList.toggle('hidden', mode !== 'target');
  }

  pdfModeSelect.addEventListener('change', syncModePanels);
  syncModePanels();

  pdfDpiInput.addEventListener('input', () => {
    pdfDpiVal.textContent = `${pdfDpiInput.value} DPI`;
  });

  pdfQualityInput.addEventListener('input', () => {
    pdfQualityVal.textContent = `${pdfQualityInput.value}%`;
  });

  pdfTargetPresets.forEach((btn) => {
    btn.addEventListener('click', () => {
      pdfTargetVal.value = btn.dataset.val;
      pdfTargetUnit.value = btn.dataset.unit;
      pdfTargetPresets.forEach((b) => b.classList.toggle('active', b === btn));
    });
  });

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
    compressedPdfBlob = null;
    pdfDownloadBtn.disabled = true;
    [pdfChainSignBtn, pdfChainReaderBtn].forEach((b) => {
      if (b) b.disabled = true;
    });
    pdfResultCard.classList.add('hidden');
    pdfStatusEl.textContent = 'Reading PDF…';

    try {
      pdfRawBytes = new Uint8Array(await file.arrayBuffer());
      const doc = await window.PDFLib.PDFDocument.load(pdfRawBytes, { ignoreEncryption: true });
      pdfPageCount = doc.getPageCount();

      pdfNameEl.textContent = file.name;
      pdfMetaEl.textContent = `${pdfPageCount} page${pdfPageCount === 1 ? '' : 's'} · ${formatMbDetail(file.size)}`;
      pdfFilename.value = `${stripExtension(file.name)}-compressed`;
      pdfStatusEl.textContent = 'Ready — choose a preset, custom sliders, or target size, then click Compress PDF.';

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
    const copied = await clean.copyPages(src, src.getPageIndices());
    copied.forEach((p) => clean.addPage(p));
    clean.setCreator('Sac-Norad — Local File Studio (sac-norad.net)');
    return clean.save({ useObjectStreams: true, addDefaultPage: false });
  }

  // Render pages once per (dpi, grayscale) so multiple quality passes are blazing fast
  async function rasterizePages(pdf, dpi, grayscale, onPage) {
    const scale = Math.max(0.5, dpi / 72);
    const rendered = [];
    for (let i = 1; i <= pdf.numPages; i++) {
      if (onPage) onPage(i, pdf.numPages);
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

      if (grayscale) {
        const imgData = ctx.getImageData(0, 0, canvas.width, canvas.height);
        const d = imgData.data;
        for (let p = 0; p < d.length; p += 4) {
          const lum = Math.round(0.299 * d[p] + 0.587 * d[p + 1] + 0.114 * d[p + 2]);
          d[p] = lum;
          d[p + 1] = lum;
          d[p + 2] = lum;
        }
        ctx.putImageData(imgData, 0, 0);
      }

      rendered.push({ canvas, widthPt: vpBase.width, heightPt: vpBase.height });
    }
    return rendered;
  }

  async function buildPdfFromCanvases(renderedPages, quality) {
    const { PDFDocument } = window.PDFLib;
    const outDoc = await PDFDocument.create();
    outDoc.setCreator('Sac-Norad — Local File Studio (sac-norad.net)');

    for (const item of renderedPages) {
      const jpgBlob = await new Promise((r) => item.canvas.toBlob(r, 'image/jpeg', quality));
      const jpgBytes = new Uint8Array(await jpgBlob.arrayBuffer());
      const embedded = await outDoc.embedJpg(jpgBytes);
      const newPage = outDoc.addPage([item.widthPt, item.heightPt]);
      newPage.drawImage(embedded, {
        x: 0,
        y: 0,
        width: item.widthPt,
        height: item.heightPt,
      });
    }

    return outDoc.save({ useObjectStreams: true });
  }

  // Smart Target-Size Solver: finds the HIGHEST quality/DPI that fits strictly <= targetBytes
  async function solvePdfTargetSize(rawBytes, targetBytes, grayscale, onStatus) {
    // 1. Try 100% lossless first — if already under target, keep full vector quality!
    onStatus(12, 'Checking lossless optimization first…');
    const losslessBytes = await compressPdfLossless(rawBytes);
    const bestLossless = losslessBytes.byteLength < rawBytes.byteLength ? losslessBytes : rawBytes;
    if (bestLossless.byteLength <= targetBytes) {
      return {
        bytes: bestLossless,
        hitTarget: true,
        detail: 'Already fits under your target size with 100% lossless vector quality!',
      };
    }

    const pdfjsLib = await loadPdfJs();
    const pdf = await pdfjsLib.getDocument({ data: rawBytes.slice() }).promise;

    // Ranked DPI tiers from sharpest down to compact portal-safe
    const tiers = [
      { dpi: 150, minQ: 0.55, maxQ: 0.9 },
      { dpi: 120, minQ: 0.42, maxQ: 0.85 },
      { dpi: 96, minQ: 0.3, maxQ: 0.78 },
      { dpi: 72, minQ: 0.18, maxQ: 0.65 },
    ];

    let smallestOverall = { bytes: bestLossless, dpi: null, quality: null };

    for (let tIdx = 0; tIdx < tiers.length; tIdx++) {
      const tier = tiers[tIdx];
      const basePct = 18 + tIdx * 20;
      onStatus(basePct, `Trying ${tier.dpi} DPI (tier ${tIdx + 1}/${tiers.length})…`);
      const canvases = await rasterizePages(pdf, tier.dpi, grayscale);

      // Test minimum quality at this DPI first: if even minQ > target, drop to lower DPI immediately
      const minBytes = await buildPdfFromCanvases(canvases, tier.minQ);
      if (minBytes.byteLength < smallestOverall.bytes.byteLength) {
        smallestOverall = { bytes: minBytes, dpi: tier.dpi, quality: tier.minQ };
      }

      if (minBytes.byteLength > targetBytes) {
        continue; // need lower DPI
      }

      // Target is achievable at this DPI! Check maxQ first, otherwise binary search for highest quality <= target
      const maxBytes = await buildPdfFromCanvases(canvases, tier.maxQ);
      if (maxBytes.byteLength <= targetBytes) {
        return {
          bytes: maxBytes,
          hitTarget: true,
          detail: `Fitted under target at ${tier.dpi} DPI · ${Math.round(tier.maxQ * 100)}% quality${grayscale ? ' · Grayscale' : ''}.`,
        };
      }

      let lo = tier.minQ;
      let hi = tier.maxQ;
      let bestFit = { bytes: minBytes, q: tier.minQ };

      for (let iter = 0; iter < 4; iter++) {
        const mid = (lo + hi) / 2;
        onStatus(
          Math.min(96, basePct + 8 + iter * 3),
          `Tuning ${tier.dpi} DPI · ${Math.round(mid * 100)}% quality…`
        );
        const probe = await buildPdfFromCanvases(canvases, mid);
        if (probe.byteLength <= targetBytes) {
          bestFit = { bytes: probe, q: mid };
          lo = mid;
        } else {
          hi = mid;
        }
      }

      return {
        bytes: bestFit.bytes,
        hitTarget: true,
        detail: `Fitted under target at ${tier.dpi} DPI · ${Math.round(bestFit.q * 100)}% quality${grayscale ? ' · Grayscale' : ''}.`,
      };
    }

    return {
      bytes: smallestOverall.bytes,
      hitTarget: false,
      detail: `Reached smallest readable output (${smallestOverall.dpi || 72} DPI · ${Math.round((smallestOverall.quality || 0.18) * 100)}% quality). Try a slightly higher target or enable Grayscale.`,
    };
  }

  pdfRunBtn.addEventListener('click', async () => {
    if (!pdfRawBytes) return;

    const mode = pdfModeSelect.value;
    const prevText = pdfRunBtn.textContent;
    const origSize = pdfRawBytes.byteLength;

    pdfRunBtn.disabled = true;
    pdfDownloadBtn.disabled = true;
    pdfRunBtn.textContent = 'Compressing…';
    pdfProgressWrap.classList.remove('hidden');
    pdfProgressFill.style.width = '10%';

    try {
      await ensurePdfLib();
      let finalBytes;
      let note = '';
      let targetBytes = null;
      let hitTarget = null;

      if (mode === 'lossless') {
        pdfStatusEl.textContent = 'Cleaning PDF structure & object streams…';
        pdfProgressFill.style.width = '55%';
        const out = await compressPdfLossless(pdfRawBytes);
        finalBytes = out.byteLength < origSize ? out : pdfRawBytes;
        note =
          out.byteLength < origSize
            ? '100% lossless cleanup complete — selectable text and original vector quality preserved.'
            : 'This PDF is already tightly packed. Try Balanced, Custom, or Target Size mode for larger savings.';
      } else if (mode === 'target') {
        const rawVal = parseFloat(pdfTargetVal.value);
        if (!Number.isFinite(rawVal) || rawVal <= 0) {
          showToast('Enter a valid target size (e.g. 2 MB or 500 KB)');
          return;
        }
        const unit = pdfTargetUnit.value;
        targetBytes = Math.round(rawVal * (unit === 'MB' ? 1024 * 1024 : 1024));
        const solved = await solvePdfTargetSize(
          pdfRawBytes,
          targetBytes,
          pdfGrayscaleToggle.checked,
          (pct, msg) => {
            pdfProgressFill.style.width = `${pct}%`;
            pdfStatusEl.textContent = msg;
          }
        );
        finalBytes = solved.bytes;
        hitTarget = solved.hitTarget;
        note = solved.detail;
      } else {
        const isCustom = mode === 'custom';
        const preset = PDF_PRESETS[mode] || PDF_PRESETS.balanced;
        const dpi = isCustom ? Number(pdfDpiInput.value) || 120 : preset.dpi;
        const quality = isCustom ? (Number(pdfQualityInput.value) || 75) / 100 : preset.quality;
        const gray = pdfGrayscaleToggle.checked;

        const pdfjsLib = await loadPdfJs();
        const pdf = await pdfjsLib.getDocument({ data: pdfRawBytes.slice() }).promise;
        const canvases = await rasterizePages(pdf, dpi, gray, (cur, total) => {
          const pct = Math.max(12, Math.round((cur / total) * 84));
          pdfProgressFill.style.width = `${pct}%`;
          pdfStatusEl.textContent = `Compressing page ${cur} of ${total} (${dpi} DPI · ${Math.round(quality * 100)}%)…`;
        });
        pdfProgressFill.style.width = '92%';
        const out = await buildPdfFromCanvases(canvases, quality);

        if (out.byteLength >= origSize && !isCustom) {
          finalBytes = pdfRawBytes;
          note = 'This PDF is already highly compressed — keeping your original smaller copy.';
        } else {
          finalBytes = out;
          note = `${dpi} DPI · ${Math.round(quality * 100)}% quality${gray ? ' · Grayscale' : ''} — output is ${formatMbDetail(out.byteLength)}.`;
        }
      }

      pdfProgressFill.style.width = '100%';
      compressedPdfBlob = new Blob([finalBytes], { type: 'application/pdf' });

      pdfOrigSizeEl.textContent = formatMbDetail(origSize);
      pdfNewSizeEl.textContent = formatMbDetail(finalBytes.byteLength);

      const savedPct =
        origSize > 0 ? Math.round(((origSize - finalBytes.byteLength) / origSize) * 100) : 0;

      if (mode === 'target' && targetBytes) {
        const targetLabel = `${pdfTargetVal.value} ${pdfTargetUnit.value}`;
        pdfSavedBadge.textContent = hitTarget
          ? `✓ Under ${targetLabel} (${savedPct > 0 ? `−${savedPct}%` : '0%'})`
          : `Closest: ${formatBytes(finalBytes.byteLength)}`;
        pdfSavedBadge.className = `badge ${hitTarget ? 'badge-success' : 'badge-neutral'}`;
      } else {
        pdfSavedBadge.textContent =
          savedPct > 0 ? `−${savedPct}% smaller` : savedPct === 0 ? 'Already optimal' : `+${Math.abs(savedPct)}%`;
        pdfSavedBadge.className = `badge ${savedPct > 0 ? 'badge-success' : 'badge-neutral'}`;
      }

      pdfNoteEl.textContent = note;
      pdfStatusEl.textContent = `Output ready: ${formatMbDetail(finalBytes.byteLength)}`;
      pdfResultCard.classList.remove('hidden');
      pdfDownloadBtn.disabled = false;
      [pdfChainSignBtn, pdfChainReaderBtn].forEach((b) => {
        if (b) b.disabled = false;
      });

      trackEvent('compress_pdf', { mode, savedPct: Math.max(0, savedPct) });
      showToast(`Output ready: ${formatMbDetail(finalBytes.byteLength)}`);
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

  function makeCompressedFile() {
    if (!compressedPdfBlob) return null;
    const base = sanitizeFilename(pdfFilename.value, 'sac-norad-compressed').replace(/\.pdf$/i, '');
    return new File([compressedPdfBlob], `${base}.pdf`, { type: 'application/pdf' });
  }

  if (pdfChainSignBtn) {
    pdfChainSignBtn.addEventListener('click', () => {
      const f = makeCompressedFile();
      if (f) handoffFile('pdf-sign', f, 'compress-studio');
    });
  }

  if (pdfChainReaderBtn) {
    pdfChainReaderBtn.addEventListener('click', () => {
      const f = makeCompressedFile();
      if (f) handoffFile('pdf-reader', f, 'compress-studio');
    });
  }

  registerToolLoader('compress-studio', (files, opts = {}) => {
    const first = files[0];
    if (!first) return;
    if (opts.tab === 'unzip' || (!opts.tab && first.name.toLowerCase().endsWith('.zip'))) {
      setTab('unzip');
      return inspectZip(first);
    }
    if (opts.tab === 'zip' || (!opts.tab && !first.name.toLowerCase().endsWith('.pdf') && first.type !== 'application/pdf')) {
      setTab('zip');
      for (const f of files) {
        zipItems.push({ id: uid(), file: f, name: f.name, size: f.size });
      }
      zipResultEl.classList.add('hidden');
      renderZipList();
      return;
    }
    setTab('pdf');
    return loadPdfForCompression(first);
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
    zipSummaryEl.textContent = `${zipItems.length} file${zipItems.length === 1 ? '' : 's'} · ${formatMbDetail(totalSize)} uncompressed`;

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
    if (!zipItems.length) return;

    const prevText = zipExportBtn.textContent;
    zipExportBtn.disabled = true;
    zipExportBtn.textContent = 'Compressing ZIP…';

    try {
      const JSZip = await ensureJsZip();
      const level = parseInt(zipLevelSelect.value, 10) || 9;
      const zip = new JSZip();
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
        <span class="grid-meta tabular">${formatMbDetail(origTotal)} → <strong>${formatMbDetail(zipBlob.size)}</strong></span>
      `;

      const base = sanitizeFilename(zipFilenameInput.value, 'sac-norad-archive').replace(/\.zip$/i, '');
      downloadBlob(zipBlob, `${base}.zip`);
      trackEvent('export_lossless_zip', { files: zipItems.length, level });
      showToast(`Downloaded ${base}.zip (${formatMbDetail(zipBlob.size)})`);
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
    showToast(`Inspecting ${file.name}…`);

    try {
      const JSZip = await ensureJsZip();
      const archive = await JSZip.loadAsync(file);
      const entries = [];
      archive.forEach((relPath, entry) => {
        if (!entry.dir) entries.push({ relPath, entry });
      });

      unzipDropzone.classList.add('compact');
      unzipWorkspace.classList.remove('hidden');
      unzipSummaryEl.textContent = `${file.name} · ${entries.length} file${entries.length === 1 ? '' : 's'} · ${formatMbDetail(file.size)}`;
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

  initFileUtilitiesPack();
}
