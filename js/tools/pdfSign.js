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
  trackEvent,
} from '../utils.js';
import { registerToolLoader, handoffFile } from '../handoff.js';

export function initPdfSign() {
  const dropzone = document.getElementById('sign-dropzone');
  const fileInput = document.getElementById('sign-input');
  const workspace = document.getElementById('sign-workspace');
  const changeFileBtn = document.getElementById('sign-change-file');
  const docMetaEl = document.getElementById('sign-doc-meta');

  const prevBtn = document.getElementById('sign-prev');
  const nextBtn = document.getElementById('sign-next');
  const pageLabel = document.getElementById('sign-page-label');
  const stageWrap = document.getElementById('sign-stage-wrap');
  const pdfCanvas = document.getElementById('sign-pdf-canvas');
  const overlaysLayer = document.getElementById('sign-overlays');
  const wmPreview = document.getElementById('sign-wm-preview');

  const modeDrawBtn = document.getElementById('sign-mode-draw');
  const modeTypeBtn = document.getElementById('sign-mode-type');
  const drawPane = document.getElementById('sign-draw-pane');
  const typePane = document.getElementById('sign-type-pane');
  const drawCanvas = document.getElementById('sign-draw-canvas');
  const clearDrawBtn = document.getElementById('sign-clear-draw');
  const typeInput = document.getElementById('sign-type-input');
  const typeFontSelect = document.getElementById('sign-type-font');
  const typePreview = document.getElementById('sign-type-preview');
  const colorBtns = Array.from(document.querySelectorAll('.ink-swatch'));

  const placeSigBtn = document.getElementById('sign-place-btn');
  const placeDateBtn = document.getElementById('sign-date-btn');
  const fillInput = document.getElementById('sign-fill-input');
  const fillTextBtn = document.getElementById('sign-fill-text-btn');
  const checkBtn = document.getElementById('sign-check-btn');
  const crossBtn = document.getElementById('sign-cross-btn');
  const sizeSlider = document.getElementById('sign-size-slider');
  const sizeVal = document.getElementById('sign-size-val');
  const clearPageSigsBtn = document.getElementById('sign-clear-page');

  const wmToggle = document.getElementById('sign-wm-enabled');
  const wmControls = document.getElementById('sign-wm-controls');
  const wmText = document.getElementById('sign-wm-text');
  const wmOpacity = document.getElementById('sign-wm-opacity');
  const wmOpacityVal = document.getElementById('sign-wm-opacity-val');

  const pgToggle = document.getElementById('sign-pg-enabled');
  const pgControls = document.getElementById('sign-pg-controls');
  const pgFormat = document.getElementById('sign-pg-format');
  const pgPos = document.getElementById('sign-pg-pos');

  const filenameInput = document.getElementById('sign-filename');
  const exportBtn = document.getElementById('sign-export-btn');
  const chainCompressBtn = document.getElementById('sign-chain-compress');
  const chainReaderBtn = document.getElementById('sign-chain-reader');
  const chainVaultBtn = document.getElementById('sign-chain-vault');
  const clickModeBar = document.getElementById('sign-click-mode-bar');
  const undoBtn = document.getElementById('sign-undo-btn');
  const circleBtn = document.getElementById('sign-circle-btn');

  let rawPdfBytes = null;
  let pdfDoc = null;
  let currentPage = 1;
  let signMode = 'draw';
  let clickStampMode = 'move';
  let inkColor = '#1d1d1f';
  let hasDrawing = false;
  let drawing = false;
  let lastPt = null;

  // Placed annotations: { id, pageNum, dataUrl, xFrac, yFrac, wFrac, aspect }
  let placements = [];
  let selectedId = null;

  bindDropzone(dropzone, fileInput, (files) => {
    const pdf = files.find(
      (f) => f.type === 'application/pdf' || f.name.toLowerCase().endsWith('.pdf')
    );
    if (!pdf) {
      showToast('Please select a PDF file');
      return;
    }
    loadPdf(pdf);
  });

  changeFileBtn.addEventListener('click', () => fileInput.click());

  // Signature draw canvas setup
  function initDrawPad() {
    const ctx = drawCanvas.getContext('2d');
    ctx.clearRect(0, 0, drawCanvas.width, drawCanvas.height);
    ctx.lineCap = 'round';
    ctx.lineJoin = 'round';
    hasDrawing = false;
  }

  function getPadCoords(e) {
    const rect = drawCanvas.getBoundingClientRect();
    return {
      x: ((e.clientX - rect.left) / rect.width) * drawCanvas.width,
      y: ((e.clientY - rect.top) / rect.height) * drawCanvas.height,
    };
  }

  drawCanvas.addEventListener('pointerdown', (e) => {
    drawing = true;
    drawCanvas.setPointerCapture(e.pointerId);
    lastPt = getPadCoords(e);
    hasDrawing = true;
  });

  drawCanvas.addEventListener('pointermove', (e) => {
    if (!drawing || !lastPt) return;
    const pt = getPadCoords(e);
    const ctx = drawCanvas.getContext('2d');
    ctx.strokeStyle = inkColor;
    ctx.lineWidth = 4.5;
    ctx.lineCap = 'round';
    ctx.lineJoin = 'round';
    ctx.beginPath();
    ctx.moveTo(lastPt.x, lastPt.y);
    ctx.lineTo(pt.x, pt.y);
    ctx.stroke();
    lastPt = pt;
  });

  ['pointerup', 'pointercancel'].forEach((evt) => {
    drawCanvas.addEventListener(evt, () => {
      drawing = false;
      lastPt = null;
    });
  });

  clearDrawBtn.addEventListener('click', initDrawPad);

  // Mode toggle (Draw / Type)
  function setSignMode(mode) {
    signMode = mode;
    modeDrawBtn.classList.toggle('active', mode === 'draw');
    modeTypeBtn.classList.toggle('active', mode === 'type');
    drawPane.classList.toggle('hidden', mode !== 'draw');
    typePane.classList.toggle('hidden', mode !== 'type');
    updateTypePreview();
  }

  modeDrawBtn.addEventListener('click', () => setSignMode('draw'));
  modeTypeBtn.addEventListener('click', () => setSignMode('type'));

  colorBtns.forEach((btn) => {
    btn.addEventListener('click', () => {
      inkColor = btn.dataset.color || '#1d1d1f';
      colorBtns.forEach((b) => b.classList.toggle('active', b === btn));
      updateTypePreview();
    });
  });

  function updateTypePreview() {
    typePreview.textContent = typeInput.value.trim() || 'Your Signature';
    typePreview.style.color = inkColor;
    typePreview.style.fontFamily = typeFontSelect.value;
    typePreview.style.fontStyle = typeFontSelect.value.includes('Georgia') ? 'italic' : 'normal';
  }

  typeInput.addEventListener('input', updateTypePreview);
  typeFontSelect.addEventListener('change', updateTypePreview);

  function renderTextToPng(text, fontFamily, color) {
    const c = document.createElement('canvas');
    c.width = 760;
    c.height = 200;
    const ctx = c.getContext('2d');
    const italic = fontFamily.includes('Georgia') ? 'italic ' : '';
    ctx.font = `${italic}700 84px ${fontFamily}`;
    ctx.fillStyle = color;
    ctx.textBaseline = 'middle';
    ctx.textAlign = 'center';
    ctx.fillText(text, c.width / 2, c.height / 2);
    return trimCanvasToDataUrl(c);
  }

  function trimCanvasToDataUrl(sourceCanvas) {
    const ctx = sourceCanvas.getContext('2d');
    const { width, height } = sourceCanvas;
    const data = ctx.getImageData(0, 0, width, height).data;

    let minX = width;
    let minY = height;
    let maxX = 0;
    let maxY = 0;
    let found = false;

    for (let y = 0; y < height; y++) {
      for (let x = 0; x < width; x++) {
        if (data[(y * width + x) * 4 + 3] > 10) {
          if (x < minX) minX = x;
          if (y < minY) minY = y;
          if (x > maxX) maxX = x;
          if (y > maxY) maxY = y;
          found = true;
        }
      }
    }

    if (!found) return null;

    const pad = 14;
    const sx = Math.max(0, minX - pad);
    const sy = Math.max(0, minY - pad);
    const sw = Math.min(width - sx, maxX - minX + pad * 2);
    const sh = Math.min(height - sy, maxY - minY + pad * 2);

    const out = document.createElement('canvas');
    out.width = Math.max(10, sw);
    out.height = Math.max(10, sh);
    out.getContext('2d').drawImage(sourceCanvas, sx, sy, sw, sh, 0, 0, sw, sh);

    return {
      dataUrl: out.toDataURL('image/png'),
      aspect: out.height / out.width,
      width: out.width,
    };
  }

  function renderFormTextToPng(text, color) {
    const tmp = document.createElement('canvas');
    const tctx = tmp.getContext('2d');
    const fontSpec = '500 56px -apple-system, BlinkMacSystemFont, "Inter", "Segoe UI", sans-serif';
    tctx.font = fontSpec;
    const measured = Math.ceil(tctx.measureText(text).width);
    const c = document.createElement('canvas');
    c.width = Math.max(120, Math.min(2200, measured + 60));
    c.height = 110;
    const ctx = c.getContext('2d');
    ctx.font = fontSpec;
    ctx.fillStyle = color;
    ctx.textBaseline = 'middle';
    ctx.textAlign = 'center';
    ctx.fillText(text, c.width / 2, c.height / 2);
    return trimCanvasToDataUrl(c);
  }

  function renderStampToPng(kind, color) {
    const c = document.createElement('canvas');
    c.width = 160;
    c.height = 160;
    const ctx = c.getContext('2d');
    ctx.strokeStyle = color;
    ctx.lineWidth = 18;
    ctx.lineCap = 'round';
    ctx.lineJoin = 'round';
    ctx.beginPath();
    if (kind === 'check') {
      ctx.moveTo(28, 86);
      ctx.lineTo(66, 124);
      ctx.lineTo(134, 38);
    } else if (kind === 'circle') {
      ctx.arc(80, 80, 52, 0, Math.PI * 2);
    } else {
      ctx.moveTo(34, 34);
      ctx.lineTo(126, 126);
      ctx.moveTo(126, 34);
      ctx.lineTo(34, 126);
    }
    ctx.stroke();
    return trimCanvasToDataUrl(c);
  }

  function addPlacement(rendered, customWFrac = null, atPos = null) {
    if (!pdfDoc || !rendered) return;
    const wFrac =
      customWFrac !== null
        ? Math.max(0.03, Math.min(0.55, customWFrac))
        : Number(sizeSlider.value) / 100;
    const hFrac = wFrac * rendered.aspect * (pdfCanvas.width / Math.max(1, pdfCanvas.height));
    const xFrac = atPos
      ? Math.max(0.01, Math.min(1 - wFrac, atPos.xFrac - wFrac / 2))
      : Math.max(0.05, 0.5 - wFrac / 2);
    const yFrac = atPos
      ? Math.max(0.01, Math.min(0.96, atPos.yFrac - hFrac / 2))
      : customWFrac !== null
        ? 0.45
        : 0.72;
    const item = {
      id: uid(),
      pageNum: currentPage,
      dataUrl: rendered.dataUrl,
      xFrac,
      yFrac,
      wFrac,
      aspect: rendered.aspect,
    };
    placements.push(item);
    selectedId = item.id;
    sizeSlider.value = String(Math.round(wFrac * 100));
    sizeVal.textContent = `${sizeSlider.value}%`;
    renderOverlays();
    if (!atPos) showToast(`Placed on page ${currentPage} — drag to position`);
  }

  placeSigBtn.addEventListener('click', () => {
    if (!pdfDoc) return;
    if (signMode === 'draw') {
      if (!hasDrawing) {
        showToast('Draw your signature in the pad first');
        return;
      }
      const trimmed = trimCanvasToDataUrl(drawCanvas);
      if (!trimmed) {
        showToast('Draw your signature in the pad first');
        return;
      }
      addPlacement(trimmed);
    } else {
      const txt = typeInput.value.trim();
      if (!txt) {
        showToast('Type your name or initials first');
        return;
      }
      const rendered = renderTextToPng(txt, typeFontSelect.value, inkColor);
      addPlacement(rendered);
    }
  });

  placeDateBtn.addEventListener('click', () => {
    if (!pdfDoc) return;
    const today = new Date().toLocaleDateString(undefined, {
      year: 'numeric',
      month: 'short',
      day: 'numeric',
    });
    const rendered = renderFormTextToPng(today, inkColor);
    addPlacement(rendered, rendered ? Math.min(0.24, Math.max(0.11, rendered.width / 1700)) : 0.16);
  });

  function placeFormText() {
    if (!pdfDoc) return;
    const txt = (fillInput?.value || '').trim();
    if (!txt) {
      showToast('Type text to place on the PDF first');
      return;
    }
    const rendered = renderFormTextToPng(txt, inkColor);
    if (!rendered) return;
    addPlacement(rendered, Math.min(0.48, Math.max(0.08, rendered.width / 1650)));
  }

  if (fillTextBtn) fillTextBtn.addEventListener('click', placeFormText);
  if (fillInput) {
    fillInput.addEventListener('keydown', (e) => {
      if (e.key === 'Enter') {
        e.preventDefault();
        placeFormText();
      }
    });
  }
  if (checkBtn) {
    checkBtn.addEventListener('click', () => {
      if (!pdfDoc) return;
      addPlacement(renderStampToPng('check', inkColor), 0.04);
    });
  }
  if (crossBtn) {
    crossBtn.addEventListener('click', () => {
      if (!pdfDoc) return;
      addPlacement(renderStampToPng('cross', inkColor), 0.04);
    });
  }

  document.addEventListener('keydown', (e) => {
    if (!selectedId || (e.key !== 'Delete' && e.key !== 'Backspace')) return;
    const tag = document.activeElement?.tagName;
    if (tag === 'INPUT' || tag === 'TEXTAREA' || tag === 'SELECT' || document.activeElement?.isContentEditable) return;
    if (!document.getElementById('view-pdf-sign')?.classList.contains('active')) return;
    e.preventDefault();
    placements = placements.filter((p) => p.id !== selectedId);
    selectedId = null;
    renderOverlays();
  });

  sizeSlider.addEventListener('input', () => {
    sizeVal.textContent = `${sizeSlider.value}%`;
    const active = placements.find((p) => p.id === selectedId);
    if (active) {
      active.wFrac = Number(sizeSlider.value) / 100;
      active.xFrac = Math.min(1 - active.wFrac, active.xFrac);
      renderOverlays();
    }
  });

  clearPageSigsBtn.addEventListener('click', () => {
    placements = placements.filter((p) => p.pageNum !== currentPage);
    selectedId = null;
    renderOverlays();
    showToast(`Cleared signatures on page ${currentPage}`);
  });

  // Watermark & Page Number toggles
  function syncWatermarkPreview() {
    const enabled = wmToggle.checked;
    wmControls.classList.toggle('hidden', !enabled);
    wmPreview.classList.toggle('hidden', !enabled);
    wmPreview.textContent = wmText.value.trim() || 'CONFIDENTIAL';
    const op = Number(wmOpacity.value) / 100;
    wmPreview.style.opacity = String(op);
    wmOpacityVal.textContent = `${wmOpacity.value}%`;
  }

  wmToggle.addEventListener('change', syncWatermarkPreview);
  wmText.addEventListener('input', syncWatermarkPreview);
  wmOpacity.addEventListener('input', syncWatermarkPreview);

  pgToggle.addEventListener('change', () => {
    pgControls.classList.toggle('hidden', !pgToggle.checked);
  });

  prevBtn.addEventListener('click', () => goToPage(currentPage - 1));
  nextBtn.addEventListener('click', () => goToPage(currentPage + 1));

  async function loadPdf(file) {
    showToast(`Loading ${file.name}…`);
    try {
      const pdfjsLib = await loadPdfJs();
      rawPdfBytes = new Uint8Array(await file.arrayBuffer());
      pdfDoc = await pdfjsLib.getDocument({ data: rawPdfBytes.slice() }).promise;
      currentPage = 1;
      placements = [];
      selectedId = null;

      docMetaEl.textContent = `${file.name} · ${pdfDoc.numPages} page${pdfDoc.numPages === 1 ? '' : 's'} · ${formatBytes(file.size)}`;
      filenameInput.value = `${stripExtension(file.name)}-signed`;

      dropzone.classList.add('compact');
      workspace.classList.remove('hidden');
      exportBtn.disabled = false;
      [chainCompressBtn, chainReaderBtn, chainVaultBtn].forEach((b) => {
        if (b) b.disabled = false;
      });

      await renderPage();
      syncWatermarkPreview();
    } catch (err) {
      console.error(err);
      showToast('Could not open this PDF file.');
    }
  }

  function goToPage(num) {
    if (!pdfDoc) return;
    const clamped = Math.min(pdfDoc.numPages, Math.max(1, num));
    if (clamped === currentPage) return;
    currentPage = clamped;
    renderPage();
  }

  async function renderPage() {
    if (!pdfDoc) return;
    pageLabel.textContent = `Page ${currentPage} of ${pdfDoc.numPages}`;
    prevBtn.disabled = currentPage <= 1;
    nextBtn.disabled = currentPage >= pdfDoc.numPages;

    const page = await pdfDoc.getPage(currentPage);
    const vp1 = page.getViewport({ scale: 1 });
    const availW = Math.min(720, Math.max(300, stageWrap.parentElement.clientWidth - 36));
    const scale = availW / vp1.width;
    const dpr = Math.min(window.devicePixelRatio || 1, 2);
    const viewport = page.getViewport({ scale });

    pdfCanvas.width = Math.floor(viewport.width * dpr);
    pdfCanvas.height = Math.floor(viewport.height * dpr);
    pdfCanvas.style.width = `${Math.floor(viewport.width)}px`;
    pdfCanvas.style.height = `${Math.floor(viewport.height)}px`;

    stageWrap.style.width = `${Math.floor(viewport.width)}px`;
    stageWrap.style.height = `${Math.floor(viewport.height)}px`;

    const ctx = pdfCanvas.getContext('2d');
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    await page.render({ canvasContext: ctx, viewport }).promise;

    renderOverlays();
  }

  function renderOverlays() {
    overlaysLayer.innerHTML = '';
    const pageW = stageWrap.clientWidth || 1;
    const pageH = stageWrap.clientHeight || 1;
    const pageItems = placements.filter((p) => p.pageNum === currentPage);

    for (const item of pageItems) {
      const box = document.createElement('div');
      box.className = `sign-overlay ${item.id === selectedId ? 'selected' : ''}`;
      const wPx = item.wFrac * pageW;
      const hPx = wPx * item.aspect;
      const hFrac = hPx / pageH;
      item.xFrac = Math.max(0, Math.min(1 - item.wFrac, item.xFrac));
      item.yFrac = Math.max(0, Math.min(1 - hFrac, item.yFrac));

      box.style.left = `${item.xFrac * 100}%`;
      box.style.top = `${item.yFrac * 100}%`;
      box.style.width = `${item.wFrac * 100}%`;
      box.innerHTML = `
        <img src="${item.dataUrl}" alt="Signature" draggable="false" />
        <button type="button" class="sign-overlay-del" title="Remove">×</button>
      `;

      box.querySelector('.sign-overlay-del').addEventListener('click', (e) => {
        e.stopPropagation();
        placements = placements.filter((p) => p.id !== item.id);
        if (selectedId === item.id) selectedId = null;
        renderOverlays();
      });

      box.addEventListener('pointerdown', (e) => {
        if (e.target.closest('.sign-overlay-del')) return;
        e.preventDefault();
        selectedId = item.id;
        sizeSlider.value = String(Math.round(item.wFrac * 100));
        sizeVal.textContent = `${sizeSlider.value}%`;

        overlaysLayer.querySelectorAll('.sign-overlay').forEach((el) => el.classList.remove('selected'));
        box.classList.add('selected');

        const startX = e.clientX;
        const startY = e.clientY;
        const origX = item.xFrac;
        const origY = item.yFrac;
        const curW = stageWrap.clientWidth || 1;
        const curH = stageWrap.clientHeight || 1;
        const curHFrac = (item.wFrac * curW * item.aspect) / curH;

        const onMove = (ev) => {
          const dx = (ev.clientX - startX) / curW;
          const dy = (ev.clientY - startY) / curH;
          item.xFrac = Math.max(0, Math.min(1 - item.wFrac, origX + dx));
          item.yFrac = Math.max(0, Math.min(1 - curHFrac, origY + dy));
          box.style.left = `${item.xFrac * 100}%`;
          box.style.top = `${item.yFrac * 100}%`;
        };

        const onUp = () => {
          window.removeEventListener('pointermove', onMove);
          window.removeEventListener('pointerup', onUp);
        };

        window.addEventListener('pointermove', onMove);
        window.addEventListener('pointerup', onUp);
      });

      overlaysLayer.appendChild(box);
    }
  }

  async function buildSignedPdfFile() {
    const { PDFDocument, StandardFonts, rgb, degrees } = await ensurePdfLib();
    const outDoc = await PDFDocument.load(rawPdfBytes);
    outDoc.setCreator('Sac-Norad — Local File Studio (sac-norad.net)');
    const font = await outDoc.embedFont(StandardFonts.Helvetica);
    const boldFont = await outDoc.embedFont(StandardFonts.HelveticaBold);
    const pdfPages = outDoc.getPages();
    const totalPages = pdfPages.length;

    // 1. Embed & draw placed signatures
    for (const item of placements) {
      const page = pdfPages[item.pageNum - 1];
      if (!page) continue;
      const pngBytes = await fetch(item.dataUrl).then((r) => r.arrayBuffer());
      const embedded = await outDoc.embedPng(pngBytes);
      const { width: pageW, height: pageH } = page.getSize();
      const drawW = item.wFrac * pageW;
      const drawH = drawW * item.aspect;
      const drawX = item.xFrac * pageW;
      const drawY = Math.max(0, pageH - item.yFrac * pageH - drawH);

      page.drawImage(embedded, {
        x: drawX,
        y: drawY,
        width: drawW,
        height: drawH,
      });
    }

    // 2. Optional watermark across all pages
    if (wmToggle.checked) {
      const text = wmText.value.trim() || 'CONFIDENTIAL';
      const opacity = Math.max(0.05, Math.min(0.8, Number(wmOpacity.value) / 100));
      for (const page of pdfPages) {
        const { width: pageW, height: pageH } = page.getSize();
        const fontSize = Math.max(24, Math.min(72, Math.round(pageW * 0.085)));
        const tw = boldFont.widthOfTextAtSize(text, fontSize);
        const angleRad = Math.PI / 4;
        const x = pageW / 2 - (tw / 2) * Math.cos(angleRad);
        const y = pageH / 2 - (tw / 2) * Math.sin(angleRad);
        page.drawText(text, {
          x,
          y,
          size: fontSize,
          font: boldFont,
          color: rgb(0.42, 0.42, 0.45),
          opacity,
          rotate: degrees(45),
        });
      }
    }

    // 3. Optional page numbers across all pages
    if (pgToggle.checked) {
      const fmt = pgFormat.value;
      const pos = pgPos.value;
      const fontSize = 11;
      const margin = 28;
      pdfPages.forEach((page, i) => {
        const n = i + 1;
        const label =
          fmt === 'of' ? `${n} / ${totalPages}` : fmt === 'page' ? `Page ${n}` : `${n}`;
        const { width: pageW, height: pageH } = page.getSize();
        const tw = font.widthOfTextAtSize(label, fontSize);

        let x = (pageW - tw) / 2;
        let y = margin;
        if (pos === 'bottom-right') x = pageW - tw - margin;
        else if (pos === 'bottom-left') x = margin;
        else if (pos === 'top-right') {
          x = pageW - tw - margin;
          y = pageH - margin - fontSize;
        }

        page.drawText(label, {
          x,
          y,
          size: fontSize,
          font,
          color: rgb(0.38, 0.38, 0.42),
        });
      });
    }

    const bytes = await outDoc.save();
    const baseName = sanitizeFilename(filenameInput.value, 'sac-norad-signed').replace(/\.pdf$/i, '');
    const blob = new Blob([bytes], { type: 'application/pdf' });
    const file = new File([blob], `${baseName}.pdf`, { type: 'application/pdf' });
    return { blob, file, filename: `${baseName}.pdf` };
  }

  exportBtn.addEventListener('click', async () => {
    if (!rawPdfBytes) return;

    const prevText = exportBtn.textContent;
    exportBtn.disabled = true;
    exportBtn.textContent = 'Applying & Exporting…';

    try {
      const { blob, filename } = await buildSignedPdfFile();
      downloadBlob(blob, filename);
      trackEvent('export_pdf_signed', {
        signatures: placements.length,
        watermark: wmToggle.checked,
        pageNumbers: pgToggle.checked,
      });
      showToast(`Exported ${filename} (${formatBytes(blob.size)})`);
    } catch (err) {
      console.error(err);
      showToast('Could not export signed PDF.');
    } finally {
      exportBtn.disabled = false;
      exportBtn.textContent = prevText;
    }
  });

  async function sendToTool(targetRoute, btn) {
    if (!rawPdfBytes) return;
    const prev = btn.textContent;
    btn.disabled = true;
    btn.textContent = 'Preparing…';
    try {
      const { file } = await buildSignedPdfFile();
      await handoffFile(targetRoute, file, 'pdf-sign');
    } catch (err) {
      console.error(err);
      showToast('Could not prepare signed PDF for handoff.');
    } finally {
      btn.textContent = prev;
      btn.disabled = false;
    }
  }

  if (chainCompressBtn) chainCompressBtn.addEventListener('click', () => sendToTool('compress-studio', chainCompressBtn));
  if (chainReaderBtn) chainReaderBtn.addEventListener('click', () => sendToTool('pdf-reader', chainReaderBtn));
  if (chainVaultBtn) {
    chainVaultBtn.addEventListener('click', async () => {
      if (!rawPdfBytes) return;
      const prev = chainVaultBtn.textContent;
      chainVaultBtn.disabled = true;
      chainVaultBtn.textContent = 'Preparing…';
      try {
        const { file } = await buildSignedPdfFile();
        await handoffFile('file-vault', file, 'pdf-sign', { tab: 'lock' });
      } catch (err) {
        console.error(err);
        showToast('Could not prepare signed PDF for File Vault.');
      } finally {
        chainVaultBtn.textContent = prev;
        chainVaultBtn.disabled = false;
      }
    });
  }

  // Click-to-Place Form Filler Modes (Text, ✓, ✕, ○, Date directly where clicked on the PDF!)
  function setClickMode(mode) {
    clickStampMode = mode;
    if (clickModeBar) {
      clickModeBar.querySelectorAll('.sign-mode-chip').forEach((b) => {
        const act = b.dataset.clickMode === mode;
        b.classList.toggle('active', act);
        b.setAttribute('aria-pressed', String(act));
      });
    }
    stageWrap?.classList.toggle('click-placing', mode !== 'move');
  }

  clickModeBar?.addEventListener('click', (e) => {
    const btn = e.target.closest('.sign-mode-chip');
    if (!btn) return;
    setClickMode(btn.dataset.clickMode || 'move');
  });

  if (circleBtn) {
    circleBtn.addEventListener('click', () => {
      if (!pdfDoc) return;
      addPlacement(renderStampToPng('circle', inkColor), 0.05);
    });
  }

  if (undoBtn) {
    undoBtn.addEventListener('click', () => {
      if (!placements.length) return;
      placements.pop();
      selectedId = placements.length ? placements[placements.length - 1].id : null;
      renderOverlays();
      showToast('Undid last placement');
    });
  }

  stageWrap?.addEventListener('click', (e) => {
    if (!pdfDoc || clickStampMode === 'move') return;
    if (e.target.closest('.sig-placed')) return;
    const rect = pdfCanvas.getBoundingClientRect();
    if (!rect.width || !rect.height) return;
    const xFrac = Math.max(0.02, Math.min(0.98, (e.clientX - rect.left) / rect.width));
    const yFrac = Math.max(0.02, Math.min(0.98, (e.clientY - rect.top) / rect.height));
    const atPos = { xFrac, yFrac };

    if (clickStampMode === 'check' || clickStampMode === 'cross' || clickStampMode === 'circle') {
      addPlacement(renderStampToPng(clickStampMode, inkColor), 0.045, atPos);
    } else if (clickStampMode === 'date') {
      const today = new Date().toLocaleDateString('en-US', { year: 'numeric', month: 'short', day: 'numeric' });
      const rendered = renderFormTextToPng(today, inkColor);
      if (rendered) addPlacement(rendered, 0.16, atPos);
    } else if (clickStampMode === 'text') {
      const txt = fillInput?.value?.trim();
      if (!txt) {
        showToast('Type your form text in "Quick Form Fill" first');
        fillInput?.focus();
        return;
      }
      const rendered = renderFormTextToPng(txt, inkColor);
      if (rendered) {
        const wFrac = Math.max(0.1, Math.min(0.45, txt.length * 0.015));
        addPlacement(rendered, wFrac, atPos);
      }
    }
  });

  registerToolLoader('pdf-sign', (files) => {
    if (files[0]) return loadPdf(files[0]);
  });

  initDrawPad();
  updateTypePreview();
}
