import { formatBytes, showToast, bindDropzone, loadPdfJs, trackEvent } from '../utils.js';
import { registerToolLoader, handoffFile } from '../handoff.js';

export function initPdfReader() {
  const dropzone = document.getElementById('reader-dropzone');
  const fileInput = document.getElementById('reader-input');
  const shell = document.getElementById('reader-shell');
  const body = document.getElementById('reader-body');
  const sidebar = document.getElementById('reader-sidebar');
  const stage = document.getElementById('reader-stage');
  const canvas = document.getElementById('reader-canvas');

  const docTitleEl = document.getElementById('reader-doc-title');
  const pageInput = document.getElementById('reader-page-input');
  const pageTotalEl = document.getElementById('reader-page-total');
  const zoomLabel = document.getElementById('reader-zoom-label');

  const sidebarBtn = document.getElementById('reader-toggle-sidebar');
  const prevBtn = document.getElementById('reader-prev');
  const nextBtn = document.getElementById('reader-next');
  const zoomOutBtn = document.getElementById('reader-zoom-out');
  const zoomInBtn = document.getElementById('reader-zoom-in');
  const fitBtn = document.getElementById('reader-fit');
  const rotateBtn = document.getElementById('reader-rotate');
  const invertBtn = document.getElementById('reader-invert');
  const openNewBtn = document.getElementById('reader-open-new');
  const chainSignBtn = document.getElementById('reader-chain-sign');
  const chainCompressBtn = document.getElementById('reader-chain-compress');

  let currentFile = null;
  let pdfDoc = null;
  let currentPage = 1;
  let scale = 1.25;
  let rotation = 0;
  let renderTask = null;

  bindDropzone(dropzone, fileInput, (files) => {
    const pdf = files.find(
      (f) => f.type === 'application/pdf' || f.name.toLowerCase().endsWith('.pdf')
    );
    if (!pdf) {
      showToast('Please select a PDF file');
      return;
    }
    openPdf(pdf);
  });

  openNewBtn.addEventListener('click', () => fileInput.click());

  sidebarBtn.addEventListener('click', () => {
    body.classList.toggle('sidebar-hidden');
  });

  prevBtn.addEventListener('click', () => goToPage(currentPage - 1));
  nextBtn.addEventListener('click', () => goToPage(currentPage + 1));

  pageInput.addEventListener('change', () => {
    const val = parseInt(pageInput.value, 10);
    if (Number.isFinite(val)) goToPage(val);
    else pageInput.value = currentPage;
  });

  zoomOutBtn.addEventListener('click', () => setScale(scale - 0.2));
  zoomInBtn.addEventListener('click', () => setScale(scale + 0.2));

  fitBtn.addEventListener('click', async () => {
    if (!pdfDoc) return;
    const page = await pdfDoc.getPage(currentPage);
    const vp = page.getViewport({ scale: 1, rotation });
    const availW = Math.max(320, stage.clientWidth - 64);
    setScale(availW / vp.width);
  });

  rotateBtn.addEventListener('click', () => {
    rotation = (rotation + 90) % 360;
    renderCurrentPage();
  });

  invertBtn.addEventListener('click', () => {
    const isNight = stage.classList.toggle('night-invert');
    invertBtn.classList.toggle('btn-primary', isNight);
    invertBtn.classList.toggle('btn-secondary', !isNight);
  });

  document.addEventListener('keydown', (e) => {
    const view = document.getElementById('view-pdf-reader');
    if (!view || !view.classList.contains('active') || !pdfDoc) return;
    if (document.activeElement?.tagName === 'INPUT') return;

    if (e.key === 'ArrowRight' || e.key === 'PageDown') {
      e.preventDefault();
      goToPage(currentPage + 1);
    } else if (e.key === 'ArrowLeft' || e.key === 'PageUp') {
      e.preventDefault();
      goToPage(currentPage - 1);
    } else if (e.key === '+' || e.key === '=') {
      e.preventDefault();
      setScale(scale + 0.15);
    } else if (e.key === '-') {
      e.preventDefault();
      setScale(scale - 0.15);
    }
  });

  async function openPdf(file) {
    currentFile = file;
    showToast(`Opening ${file.name}…`);
    try {
      const pdfjsLib = await loadPdfJs();
      const bytes = new Uint8Array(await file.arrayBuffer());
      pdfDoc = await pdfjsLib.getDocument({ data: bytes }).promise;
      currentPage = 1;
      rotation = 0;

      docTitleEl.textContent = `${file.name} · ${formatBytes(file.size)}`;
      pageTotalEl.textContent = `/ ${pdfDoc.numPages}`;
      dropzone.classList.add('hidden');
      shell.classList.remove('hidden');

      // Auto fit width on initial open
      const firstPage = await pdfDoc.getPage(1);
      const vp = firstPage.getViewport({ scale: 1 });
      const availW = Math.max(320, stage.clientWidth - 64);
      scale = Math.min(1.6, Math.max(0.7, availW / vp.width));

      await renderCurrentPage();
      buildThumbnails();
      trackEvent('open_pdf_reader', { pages: pdfDoc.numPages });
    } catch (err) {
      console.error(err);
      showToast('Unable to open this PDF file.');
    }
  }

  function setScale(nextScale) {
    scale = Math.min(3.0, Math.max(0.4, nextScale));
    renderCurrentPage();
  }

  function goToPage(num) {
    if (!pdfDoc) return;
    const clamped = Math.min(pdfDoc.numPages, Math.max(1, num));
    if (clamped === currentPage && pageInput.value === String(clamped)) return;
    currentPage = clamped;
    renderCurrentPage();
  }

  async function renderCurrentPage() {
    if (!pdfDoc) return;
    if (renderTask) {
      try {
        renderTask.cancel();
      } catch {
        // ignore cancel error
      }
    }

    pageInput.value = currentPage;
    prevBtn.disabled = currentPage <= 1;
    nextBtn.disabled = currentPage >= pdfDoc.numPages;
    zoomLabel.textContent = `${Math.round(scale * 100)}%`;

    sidebar.querySelectorAll('.reader-thumb').forEach((el, idx) => {
      el.classList.toggle('active', idx + 1 === currentPage);
    });

    const page = await pdfDoc.getPage(currentPage);
    const dpr = Math.min(window.devicePixelRatio || 1, 2);
    const viewport = page.getViewport({ scale, rotation });

    canvas.width = Math.floor(viewport.width * dpr);
    canvas.height = Math.floor(viewport.height * dpr);
    canvas.style.width = `${Math.floor(viewport.width)}px`;
    canvas.style.height = `${Math.floor(viewport.height)}px`;

    const ctx = canvas.getContext('2d');
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);

    renderTask = page.render({ canvasContext: ctx, viewport });
    try {
      await renderTask.promise;
    } catch (err) {
      if (err?.name !== 'RenderingCancelledException') console.error(err);
    }
    stage.scrollTop = 0;
  }

  async function buildThumbnails() {
    sidebar.innerHTML = '';
    if (!pdfDoc) return;

    const maxThumbs = Math.min(pdfDoc.numPages, 60);
    for (let i = 1; i <= maxThumbs; i++) {
      const btn = document.createElement('button');
      btn.type = 'button';
      btn.className = `reader-thumb ${i === currentPage ? 'active' : ''}`;

      const thumbCanvas = document.createElement('canvas');
      const label = document.createElement('span');
      label.className = 'tabular';
      label.textContent = `Page ${i}`;

      btn.appendChild(thumbCanvas);
      btn.appendChild(label);
      btn.addEventListener('click', () => goToPage(i));
      sidebar.appendChild(btn);

      try {
        const page = await pdfDoc.getPage(i);
        const vp = page.getViewport({ scale: 0.25 });
        thumbCanvas.width = vp.width;
        thumbCanvas.height = vp.height;
        await page.render({ canvasContext: thumbCanvas.getContext('2d'), viewport: vp }).promise;
      } catch {
        // ignore thumbnail error
      }
    }
  }

  if (chainSignBtn) {
    chainSignBtn.addEventListener('click', () => {
      if (currentFile) handoffFile('pdf-sign', currentFile, 'pdf-reader');
    });
  }
  if (chainCompressBtn) {
    chainCompressBtn.addEventListener('click', () => {
      if (currentFile) handoffFile('compress-studio', currentFile, 'pdf-reader');
    });
  }

  registerToolLoader('pdf-reader', (files) => {
    if (files[0]) return openPdf(files[0]);
  });
}
