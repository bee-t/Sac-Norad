import {
  uid,
  formatBytes,
  stripExtension,
  sanitizeFilename,
  downloadBlob,
  showToast,
  bindDropzone,
  loadPdfJs,
  loadImageElement,
  isImageFile,
  normalizeImageFile,
  ensurePdfLib,
  trackEvent,
} from '../utils.js';
import { registerToolLoader, handoffFile } from '../handoff.js';

function applyPixelate(ctx, rx, ry, rw, rh) {
  const x = Math.max(0, Math.floor(rx));
  const y = Math.max(0, Math.floor(ry));
  const w = Math.max(1, Math.min(ctx.canvas.width - x, Math.ceil(rw)));
  const h = Math.max(1, Math.min(ctx.canvas.height - y, Math.ceil(rh)));

  const block = Math.max(10, Math.round(Math.min(w, h) / 6));
  const smallW = Math.max(2, Math.ceil(w / block));
  const smallH = Math.max(2, Math.ceil(h / block));

  const tmp = document.createElement('canvas');
  tmp.width = smallW;
  tmp.height = smallH;
  const tctx = tmp.getContext('2d');
  tctx.imageSmoothingEnabled = true;
  tctx.drawImage(ctx.canvas, x, y, w, h, 0, 0, smallW, smallH);

  ctx.save();
  ctx.imageSmoothingEnabled = false;
  ctx.drawImage(tmp, 0, 0, smallW, smallH, x, y, w, h);
  ctx.restore();
}

export function initRedactStudio() {
  const dropzone = document.getElementById('redact-dropzone');
  const fileInput = document.getElementById('redact-input');
  const workspace = document.getElementById('redact-workspace');
  const docMetaEl = document.getElementById('redact-doc-meta');
  const pageControls = document.getElementById('redact-page-controls');
  const prevBtn = document.getElementById('redact-prev');
  const nextBtn = document.getElementById('redact-next');
  const pageLabel = document.getElementById('redact-page-label');
  const undoBtn = document.getElementById('redact-undo');
  const clearPageBtn = document.getElementById('redact-clear-page');
  const changeFileBtn = document.getElementById('redact-change-file');

  const stageWrap = document.getElementById('redact-stage-wrap');
  const canvas = document.getElementById('redact-canvas');
  const boxesLayer = document.getElementById('redact-boxes');

  const styleBlackBtn = document.getElementById('redact-style-black');
  const styleWhiteBtn = document.getElementById('redact-style-white');
  const styleBlurBtn = document.getElementById('redact-style-blur');
  const flattenAllWrap = document.getElementById('redact-flatten-wrap');
  const flattenAllToggle = document.getElementById('redact-flatten-all');
  const countBadge = document.getElementById('redact-count-badge');
  const filenameInput = document.getElementById('redact-filename');
  const exportBtn = document.getElementById('redact-export-btn');
  const chainBox = document.getElementById('redact-chain-box');
  const chainCompressBtn = document.getElementById('redact-chain-compress');
  const chainSignBtn = document.getElementById('redact-chain-sign');
  const chainReaderBtn = document.getElementById('redact-chain-reader');

  let fileKind = null; // 'pdf' | 'image'
  let rawPdfBytes = null;
  let pdfDoc = null;
  let sourceImage = null;
  let sourceImageUrl = null;
  let currentPage = 1;
  let activeStyle = 'black'; // 'black' | 'white' | 'blur'

  // Redaction boxes: { id, pageNum, xFrac, yFrac, wFrac, hFrac, style }
  let boxes = [];
  let dragStart = null;
  let draftEl = null;

  function setStyle(style) {
    activeStyle = style;
    styleBlackBtn.classList.toggle('active', style === 'black');
    styleWhiteBtn.classList.toggle('active', style === 'white');
    styleBlurBtn.classList.toggle('active', style === 'blur');
  }

  styleBlackBtn.addEventListener('click', () => setStyle('black'));
  styleWhiteBtn.addEventListener('click', () => setStyle('white'));
  styleBlurBtn.addEventListener('click', () => setStyle('blur'));

  bindDropzone(dropzone, fileInput, (files) => {
    if (files[0]) loadFile(files[0]);
  });

  changeFileBtn.addEventListener('click', () => fileInput.click());

  async function loadFile(file) {
    const isPdf = file.type === 'application/pdf' || file.name.toLowerCase().endsWith('.pdf');
    const isImg = isImageFile(file);
    if (!isPdf && !isImg) {
      showToast('Please select a PDF or image file (PNG, JPG, WebP, HEIC)');
      return;
    }

    if (sourceImageUrl) {
      URL.revokeObjectURL(sourceImageUrl);
      sourceImageUrl = null;
    }

    boxes = [];
    currentPage = 1;
    filenameInput.value = `${stripExtension(file.name)}-redacted`;

    if (isPdf) {
      showToast(`Loading ${file.name}…`);
      try {
        const pdfjsLib = await loadPdfJs();
        rawPdfBytes = new Uint8Array(await file.arrayBuffer());
        pdfDoc = await pdfjsLib.getDocument({ data: rawPdfBytes.slice() }).promise;
        sourceImage = null;
        fileKind = 'pdf';

        docMetaEl.textContent = `${file.name} · ${pdfDoc.numPages} page${pdfDoc.numPages === 1 ? '' : 's'} · ${formatBytes(file.size)}`;
        pageControls.classList.remove('hidden');
        flattenAllWrap.classList.remove('hidden');
        chainBox.classList.remove('hidden');
        exportBtn.textContent = 'Export Permanently Redacted PDF';

        dropzone.classList.add('compact');
        workspace.classList.remove('hidden');
        exportBtn.disabled = false;
        [chainCompressBtn, chainSignBtn, chainReaderBtn].forEach((b) => {
          if (b) b.disabled = false;
        });

        await renderStage();
      } catch (err) {
        console.error(err);
        showToast('Could not open this PDF file.');
      }
    } else {
      try {
        const ready = await normalizeImageFile(file);
        sourceImageUrl = URL.createObjectURL(ready);
        sourceImage = await loadImageElement(sourceImageUrl);
        rawPdfBytes = null;
        pdfDoc = null;
        fileKind = 'image';

        docMetaEl.textContent = `${file.name} · ${sourceImage.naturalWidth} × ${sourceImage.naturalHeight} · ${formatBytes(file.size)}`;
        pageControls.classList.add('hidden');
        flattenAllWrap.classList.add('hidden');
        chainBox.classList.add('hidden');
        exportBtn.textContent = 'Export Redacted Image (PNG)';

        dropzone.classList.add('compact');
        workspace.classList.remove('hidden');
        exportBtn.disabled = false;

        await renderStage();
      } catch (err) {
        console.error(err);
        showToast('Could not open this image file.');
      }
    }
  }

  prevBtn.addEventListener('click', () => {
    if (pdfDoc && currentPage > 1) {
      currentPage--;
      renderStage();
    }
  });

  nextBtn.addEventListener('click', () => {
    if (pdfDoc && currentPage < pdfDoc.numPages) {
      currentPage++;
      renderStage();
    }
  });

  undoBtn.addEventListener('click', () => {
    const idx = [...boxes].reverse().findIndex((b) => b.pageNum === currentPage);
    if (idx === -1) return;
    boxes.splice(boxes.length - 1 - idx, 1);
    renderBoxes();
  });

  clearPageBtn.addEventListener('click', () => {
    boxes = boxes.filter((b) => b.pageNum !== currentPage);
    renderBoxes();
    showToast('Cleared redactions on this page');
  });

  async function renderStage() {
    const availW = Math.min(740, Math.max(300, stageWrap.parentElement.clientWidth - 36));
    const dpr = Math.min(window.devicePixelRatio || 1, 2);

    if (fileKind === 'pdf' && pdfDoc) {
      pageLabel.textContent = `Page ${currentPage} of ${pdfDoc.numPages}`;
      prevBtn.disabled = currentPage <= 1;
      nextBtn.disabled = currentPage >= pdfDoc.numPages;

      const page = await pdfDoc.getPage(currentPage);
      const vp1 = page.getViewport({ scale: 1 });
      const scale = availW / vp1.width;
      const viewport = page.getViewport({ scale });

      canvas.width = Math.floor(viewport.width * dpr);
      canvas.height = Math.floor(viewport.height * dpr);
      canvas.style.width = `${Math.floor(viewport.width)}px`;
      canvas.style.height = `${Math.floor(viewport.height)}px`;
      stageWrap.style.width = `${Math.floor(viewport.width)}px`;
      stageWrap.style.height = `${Math.floor(viewport.height)}px`;

      const ctx = canvas.getContext('2d');
      ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
      await page.render({ canvasContext: ctx, viewport }).promise;
    } else if (fileKind === 'image' && sourceImage) {
      const scale = Math.min(1, availW / sourceImage.naturalWidth);
      const drawW = Math.max(120, Math.floor(sourceImage.naturalWidth * scale));
      const drawH = Math.max(80, Math.floor(sourceImage.naturalHeight * scale));

      canvas.width = Math.floor(drawW * dpr);
      canvas.height = Math.floor(drawH * dpr);
      canvas.style.width = `${drawW}px`;
      canvas.style.height = `${drawH}px`;
      stageWrap.style.width = `${drawW}px`;
      stageWrap.style.height = `${drawH}px`;

      const ctx = canvas.getContext('2d');
      ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
      ctx.clearRect(0, 0, drawW, drawH);
      ctx.drawImage(sourceImage, 0, 0, drawW, drawH);
    }

    renderBoxes();
  }

  function renderBoxes() {
    boxesLayer.innerHTML = '';
    const pageBoxes = boxes.filter((b) => b.pageNum === currentPage);
    const total = boxes.length;
    countBadge.textContent = `${total} redaction box${total === 1 ? '' : 'es'} placed`;

    for (const item of pageBoxes) {
      const el = document.createElement('div');
      el.className = `redact-box style-${item.style}`;
      el.style.left = `${item.xFrac * 100}%`;
      el.style.top = `${item.yFrac * 100}%`;
      el.style.width = `${item.wFrac * 100}%`;
      el.style.height = `${item.hFrac * 100}%`;
      el.innerHTML = `<button type="button" class="sign-overlay-del" title="Remove redaction">×</button>`;

      el.querySelector('.sign-overlay-del').addEventListener('click', (e) => {
        e.stopPropagation();
        boxes = boxes.filter((b) => b.id !== item.id);
        renderBoxes();
      });

      boxesLayer.appendChild(el);
    }
  }

  // Click-and-drag directly on the rendered page/image to draw redaction rectangles
  function getFracCoords(e) {
    const rect = stageWrap.getBoundingClientRect();
    return {
      x: Math.max(0, Math.min(1, (e.clientX - rect.left) / rect.width)),
      y: Math.max(0, Math.min(1, (e.clientY - rect.top) / rect.height)),
    };
  }

  boxesLayer.addEventListener('pointerdown', (e) => {
    if (e.target.closest('.sign-overlay-del') || !fileKind) return;
    e.preventDefault();
    boxesLayer.setPointerCapture(e.pointerId);
    dragStart = getFracCoords(e);

    draftEl = document.createElement('div');
    draftEl.className = `redact-box draft style-${activeStyle}`;
    draftEl.style.left = `${dragStart.x * 100}%`;
    draftEl.style.top = `${dragStart.y * 100}%`;
    draftEl.style.width = '0%';
    draftEl.style.height = '0%';
    boxesLayer.appendChild(draftEl);
  });

  boxesLayer.addEventListener('pointermove', (e) => {
    if (!dragStart || !draftEl) return;
    const cur = getFracCoords(e);
    const x = Math.min(dragStart.x, cur.x);
    const y = Math.min(dragStart.y, cur.y);
    const w = Math.abs(cur.x - dragStart.x);
    const h = Math.abs(cur.y - dragStart.y);
    draftEl.style.left = `${x * 100}%`;
    draftEl.style.top = `${y * 100}%`;
    draftEl.style.width = `${w * 100}%`;
    draftEl.style.height = `${h * 100}%`;
  });

  function finishDrag(e) {
    if (!dragStart) return;
    const cur = getFracCoords(e);
    const x = Math.min(dragStart.x, cur.x);
    const y = Math.min(dragStart.y, cur.y);
    const w = Math.abs(cur.x - dragStart.x);
    const h = Math.abs(cur.y - dragStart.y);

    if (draftEl) {
      draftEl.remove();
      draftEl = null;
    }
    dragStart = null;

    // Ignore accidental tiny taps (< 1.2% width or height)
    if (w < 0.012 || h < 0.012) return;

    boxes.push({
      id: uid(),
      pageNum: currentPage,
      xFrac: x,
      yFrac: y,
      wFrac: w,
      hFrac: h,
      style: activeStyle,
    });
    renderBoxes();
  }

  boxesLayer.addEventListener('pointerup', finishDrag);
  boxesLayer.addEventListener('pointercancel', () => {
    if (draftEl) draftEl.remove();
    draftEl = null;
    dragStart = null;
  });

  function paintRedactionsOnContext(ctx, pageBoxes) {
    const W = ctx.canvas.width;
    const H = ctx.canvas.height;
    for (const b of pageBoxes) {
      const rx = b.xFrac * W;
      const ry = b.yFrac * H;
      const rw = b.wFrac * W;
      const rh = b.hFrac * H;
      if (b.style === 'blur') {
        applyPixelate(ctx, rx, ry, rw, rh);
      } else {
        ctx.fillStyle = b.style === 'white' ? '#ffffff' : '#000000';
        ctx.fillRect(rx, ry, rw, rh);
      }
    }
  }

  async function buildRedactedPdfFile() {
    const { PDFDocument } = await ensurePdfLib();
    const srcDoc = await PDFDocument.load(rawPdfBytes, { ignoreEncryption: true });
    const outDoc = await PDFDocument.create();
    outDoc.setCreator('Sac-Norad — Local File Studio (sac-norad.net)');

    const flattenAll = flattenAllToggle.checked;

    for (let i = 1; i <= pdfDoc.numPages; i++) {
      const pageBoxes = boxes.filter((b) => b.pageNum === i);
      const shouldFlatten = flattenAll || pageBoxes.length > 0;

      if (!shouldFlatten) {
        const [copied] = await outDoc.copyPages(srcDoc, [i - 1]);
        outDoc.addPage(copied);
        continue;
      }

      // Render high-DPI bitmap and burn permanent redactions into pixels (0 recoverable text)
      const page = await pdfDoc.getPage(i);
      const vpBase = page.getViewport({ scale: 1 });
      const vp = page.getViewport({ scale: 2.1 });

      const off = document.createElement('canvas');
      off.width = Math.max(1, Math.floor(vp.width));
      off.height = Math.max(1, Math.floor(vp.height));
      const ctx = off.getContext('2d');
      ctx.fillStyle = '#ffffff';
      ctx.fillRect(0, 0, off.width, off.height);
      await page.render({ canvasContext: ctx, viewport: vp }).promise;

      paintRedactionsOnContext(ctx, pageBoxes);

      const jpgBlob = await new Promise((r) => off.toBlob(r, 'image/jpeg', 0.9));
      const embedded = await outDoc.embedJpg(await jpgBlob.arrayBuffer());
      const newPage = outDoc.addPage([vpBase.width, vpBase.height]);
      newPage.drawImage(embedded, {
        x: 0,
        y: 0,
        width: vpBase.width,
        height: vpBase.height,
      });
    }

    const bytes = await outDoc.save({ useObjectStreams: true });
    const baseName = sanitizeFilename(filenameInput.value, 'sac-norad-redacted').replace(/\.pdf$/i, '');
    const blob = new Blob([bytes], { type: 'application/pdf' });
    const file = new File([blob], `${baseName}.pdf`, { type: 'application/pdf' });
    return { blob, file, filename: `${baseName}.pdf` };
  }

  async function buildRedactedImageFile() {
    const off = document.createElement('canvas');
    off.width = sourceImage.naturalWidth;
    off.height = sourceImage.naturalHeight;
    const ctx = off.getContext('2d');
    ctx.drawImage(sourceImage, 0, 0);
    paintRedactionsOnContext(ctx, boxes);

    const blob = await new Promise((r) => off.toBlob(r, 'image/png'));
    const baseName = sanitizeFilename(filenameInput.value, 'sac-norad-redacted').replace(/\.(png|jpg|jpeg|webp)$/i, '');
    const filename = `${baseName}.png`;
    return { blob, filename };
  }

  exportBtn.addEventListener('click', async () => {
    if (!fileKind) return;
    if (boxes.length === 0) {
      showToast('Drag on the document to draw at least one redaction box first');
      return;
    }

    const prevText = exportBtn.textContent;
    exportBtn.disabled = true;
    exportBtn.textContent = 'Permanently Flattening…';

    try {
      if (fileKind === 'pdf') {
        const { blob, filename } = await buildRedactedPdfFile();
        downloadBlob(blob, filename);
        trackEvent('export_redacted_pdf', { boxes: boxes.length, flattenAll: flattenAllToggle.checked });
        showToast(`Exported permanently redacted ${filename} (${formatBytes(blob.size)})`);
      } else {
        const { blob, filename } = await buildRedactedImageFile();
        downloadBlob(blob, filename);
        trackEvent('export_redacted_image', { boxes: boxes.length });
        showToast(`Exported redacted ${filename} (${formatBytes(blob.size)})`);
      }
    } catch (err) {
      console.error(err);
      showToast('Could not export redacted file.');
    } finally {
      exportBtn.disabled = false;
      exportBtn.textContent = prevText;
    }
  });

  async function sendPdfToTool(targetRoute, btn) {
    if (fileKind !== 'pdf' || !rawPdfBytes) return;
    const prev = btn.textContent;
    btn.disabled = true;
    btn.textContent = 'Flattening…';
    try {
      const { file } = await buildRedactedPdfFile();
      await handoffFile(targetRoute, file, 'redact-studio');
    } catch (err) {
      console.error(err);
      showToast('Could not prepare redacted PDF.');
    } finally {
      btn.textContent = prev;
      btn.disabled = false;
    }
  }

  if (chainCompressBtn) chainCompressBtn.addEventListener('click', () => sendPdfToTool('compress-studio', chainCompressBtn));
  if (chainSignBtn) chainSignBtn.addEventListener('click', () => sendPdfToTool('pdf-sign', chainSignBtn));
  if (chainReaderBtn) chainReaderBtn.addEventListener('click', () => sendPdfToTool('pdf-reader', chainReaderBtn));

  registerToolLoader('redact-studio', (files) => {
    if (files[0]) return loadFile(files[0]);
  });

  // Helper exposed for programmatic/test redaction without pointer geometry flakiness
  window.__SAC_NORAD_ADD_REDACTION__ = (box) => {
    if (!fileKind) return;
    boxes.push({
      id: uid(),
      pageNum: box.pageNum || currentPage,
      xFrac: box.xFrac ?? 0.15,
      yFrac: box.yFrac ?? 0.15,
      wFrac: box.wFrac ?? 0.4,
      hFrac: box.hFrac ?? 0.12,
      style: box.style || activeStyle,
    });
    renderBoxes();
  };
}
