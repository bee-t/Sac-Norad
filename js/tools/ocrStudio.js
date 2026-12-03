import {
  formatBytes,
  stripExtension,
  downloadBlob,
  showToast,
  bindDropzone,
  loadPdfJs,
  ensureTesseract,
  trackEvent,
} from '../utils.js';
import { registerToolLoader } from '../handoff.js';

export function initOcrStudio() {
  const dropzone = document.getElementById('ocr-dropzone');
  const fileInput = document.getElementById('ocr-input');
  const workspace = document.getElementById('ocr-workspace');
  const fileNameEl = document.getElementById('ocr-file-name');
  const fileMetaEl = document.getElementById('ocr-file-meta');
  const previewImg = document.getElementById('ocr-preview-img');
  const langSelect = document.getElementById('ocr-lang');
  const runBtn = document.getElementById('ocr-run-btn');
  const changeBtn = document.getElementById('ocr-change-btn');
  const progressWrap = document.getElementById('ocr-progress-wrap');
  const progressFill = document.getElementById('ocr-progress-fill');
  const statusEl = document.getElementById('ocr-status');
  const outputArea = document.getElementById('ocr-output');
  const statsEl = document.getElementById('ocr-stats');
  const copyBtn = document.getElementById('ocr-copy-btn');
  const downloadBtn = document.getElementById('ocr-download-btn');

  let activeFile = null;
  let activeIsPdf = false;
  let previewUrl = null;
  let running = false;

  bindDropzone(dropzone, fileInput, (files) => {
    if (files[0]) selectFile(files[0]);
  });

  changeBtn.addEventListener('click', () => fileInput.click());

  function updateStats() {
    const txt = outputArea.value.trim();
    const words = txt ? txt.split(/\s+/).length : 0;
    statsEl.textContent = `${words} word${words === 1 ? '' : 's'} · ${outputArea.value.length} chars`;
    copyBtn.disabled = !txt;
    downloadBtn.disabled = !txt;
  }

  outputArea.addEventListener('input', updateStats);

  async function selectFile(file) {
    const isPdf = file.type === 'application/pdf' || file.name.toLowerCase().endsWith('.pdf');
    const isImg = file.type.startsWith('image/');
    if (!isPdf && !isImg) {
      showToast('Drop a PNG, JPEG, WebP image or a PDF document');
      return;
    }

    if (previewUrl) {
      URL.revokeObjectURL(previewUrl);
      previewUrl = null;
    }

    activeFile = file;
    activeIsPdf = isPdf;
    fileNameEl.textContent = file.name;
    fileMetaEl.textContent = `${formatBytes(file.size)} · ${isPdf ? 'PDF Document (scanned pages supported)' : 'Image'}`;
    dropzone.classList.add('compact');
    workspace.classList.remove('hidden');
    statusEl.textContent = 'Ready — click Extract Text to run OCR locally.';
    progressWrap.classList.add('hidden');
    progressFill.style.width = '0%';

    if (isImg) {
      previewUrl = URL.createObjectURL(file);
      previewImg.src = previewUrl;
      previewImg.classList.remove('hidden');
    } else {
      previewImg.classList.add('hidden');
      try {
        const pdfjsLib = await loadPdfJs();
        const bytes = new Uint8Array(await file.arrayBuffer());
        const doc = await pdfjsLib.getDocument({ data: bytes }).promise;
        fileMetaEl.textContent = `${formatBytes(file.size)} · PDF (${doc.numPages} page${doc.numPages === 1 ? '' : 's'})`;
        const page = await doc.getPage(1);
        const vp = page.getViewport({ scale: 1.0 });
        const c = document.createElement('canvas');
        c.width = Math.max(1, Math.floor(vp.width));
        c.height = Math.max(1, Math.floor(vp.height));
        await page.render({ canvasContext: c.getContext('2d'), viewport: vp }).promise;
        previewImg.src = c.toDataURL('image/png');
        previewImg.classList.remove('hidden');
      } catch (err) {
        console.error(err);
      }
    }
  }

  runBtn.addEventListener('click', async () => {
    if (!activeFile || running) return;
    running = true;
    const prevText = runBtn.textContent;
    runBtn.disabled = true;
    runBtn.textContent = 'Recognizing Text…';
    progressWrap.classList.remove('hidden');
    progressFill.style.width = '8%';
    statusEl.textContent = 'Loading local WebAssembly OCR engine…';

    let worker = null;
    try {
      const Tesseract = await ensureTesseract();
      const lang = langSelect.value || 'eng';

      worker = await Tesseract.createWorker(lang, 1, {
        logger: (m) => {
          if (m.status && typeof m.progress === 'number') {
            const pct = Math.max(10, Math.round(m.progress * 100));
            progressFill.style.width = `${pct}%`;
            statusEl.textContent = `${m.status} (${pct}%)`;
          }
        },
      });

      if (!activeIsPdf) {
        statusEl.textContent = 'Scanning image locally…';
        const res = await worker.recognize(activeFile);
        outputArea.value = (res.data?.text || '').trim();
        progressFill.style.width = '100%';
        statusEl.textContent = `✓ Done · Confidence ${Math.round(res.data?.confidence || 0)}%`;
        trackEvent('ocr_extract', { kind: 'image', lang });
      } else {
        const pdfjsLib = await loadPdfJs();
        const bytes = new Uint8Array(await activeFile.arrayBuffer());
        const doc = await pdfjsLib.getDocument({ data: bytes }).promise;
        const maxPages = Math.min(doc.numPages, 25);
        const chunks = [];

        for (let p = 1; p <= maxPages; p++) {
          statusEl.textContent = `Rendering & scanning page ${p} of ${maxPages}…`;
          const page = await doc.getPage(p);
          const vp = page.getViewport({ scale: 2.0 });
          const canvas = document.createElement('canvas');
          canvas.width = Math.max(1, Math.floor(vp.width));
          canvas.height = Math.max(1, Math.floor(vp.height));
          const ctx = canvas.getContext('2d');
          ctx.fillStyle = '#ffffff';
          ctx.fillRect(0, 0, canvas.width, canvas.height);
          await page.render({ canvasContext: ctx, viewport: vp }).promise;

          const res = await worker.recognize(canvas);
          chunks.push(`--- Page ${p} ---\n${(res.data?.text || '').trim()}`);
          progressFill.style.width = `${Math.round((p / maxPages) * 100)}%`;
        }

        outputArea.value = chunks.join('\n\n');
        statusEl.textContent =
          doc.numPages > maxPages
            ? `✓ Extracted first ${maxPages} of ${doc.numPages} pages`
            : `✓ Extracted all ${maxPages} page${maxPages === 1 ? '' : 's'}`;
        trackEvent('ocr_extract', { kind: 'pdf', pages: maxPages, lang });
      }

      updateStats();
      showToast('OCR complete — text extracted locally');
    } catch (err) {
      console.error(err);
      statusEl.textContent = '✕ OCR failed. Check internet connection for first-time language model download.';
      showToast('Could not complete OCR');
    } finally {
      if (worker) {
        try {
          await worker.terminate();
        } catch {
          // ignore
        }
      }
      running = false;
      runBtn.disabled = false;
      runBtn.textContent = prevText;
    }
  });

  copyBtn.addEventListener('click', async () => {
    if (!outputArea.value) return;
    try {
      await navigator.clipboard.writeText(outputArea.value);
      showToast('Copied extracted text');
    } catch {
      showToast('Select and copy text manually');
    }
  });

  downloadBtn.addEventListener('click', () => {
    if (!outputArea.value) return;
    const base = stripExtension(activeFile?.name || 'sac-norad-ocr');
    downloadBlob(new Blob([outputArea.value], { type: 'text/plain;charset=utf-8' }), `${base}-ocr.txt`);
  });

  registerToolLoader('ocr-studio', (files) => {
    if (files[0]) selectFile(files[0]);
  });

  updateStats();
}
