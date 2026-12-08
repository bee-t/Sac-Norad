import {
  formatBytes,
  stripExtension,
  downloadBlob,
  showToast,
  bindDropzone,
  loadPdfJs,
  isImageFile,
  normalizeImageFile,
  ensurePdfLib,
  ensureTesseract,
  trackEvent,
} from '../utils.js';
import { registerToolLoader } from '../handoff.js';

function sanitizePdfText(str) {
  return String(str ?? '')
    .replace(/[\r\n\t]+/g, ' ')
    .replace(/[^\x20-\x7E\xA0-\xFF]/g, '')
    .trim();
}

function extractOcrWords(data) {
  const words = [];
  if (Array.isArray(data?.words) && data.words.length) {
    for (const w of data.words) {
      if (w?.text && w?.bbox) words.push({ text: w.text, bbox: w.bbox });
    }
    return words;
  }
  if (Array.isArray(data?.lines) && data.lines.length) {
    for (const line of data.lines) {
      if (Array.isArray(line.words) && line.words.length) {
        for (const w of line.words) {
          if (w?.text && w?.bbox) words.push({ text: w.text, bbox: w.bbox });
        }
      } else if (line?.text && line?.bbox) {
        words.push({ text: line.text, bbox: line.bbox });
      }
    }
  }
  return words;
}

// Pure builder: overlays an invisible selectable/Ctrl+F OCR text layer onto scanned PDFs or images
export async function buildSearchablePdf({
  isPdf = false,
  origPdfBytes = null,
  imageBytes = null,
  imageMime = 'image/png',
  pages = [],
}) {
  const { PDFDocument, StandardFonts, rgb } = await ensurePdfLib();
  let outDoc;

  if (isPdf && origPdfBytes) {
    outDoc = await PDFDocument.load(origPdfBytes);
  } else {
    outDoc = await PDFDocument.create();
    if (!imageBytes) throw new Error('Missing image bytes for searchable PDF');
    const embedded =
      imageMime === 'image/jpeg'
        ? await outDoc.embedJpg(imageBytes)
        : await outDoc.embedPng(imageBytes);
    const pageW = 595.28; // A4 width in pt
    const pageH = Math.max(120, pageW * (embedded.height / Math.max(1, embedded.width)));
    const page = outDoc.addPage([pageW, pageH]);
    page.drawImage(embedded, { x: 0, y: 0, width: pageW, height: pageH });
  }

  outDoc.setCreator('Sac-Norad — Local File Studio (sac-norad.net)');
  const font = await outDoc.embedFont(StandardFonts.Helvetica);
  const pdfPages = outDoc.getPages();

  for (const p of pages) {
    const pdfPage = pdfPages[p.pageIndex || 0];
    if (!pdfPage) continue;
    const { width: pageW, height: pageH } = pdfPage.getSize();
    const srcW = Math.max(1, p.width || pageW);
    const srcH = Math.max(1, p.height || pageH);

    if (p.words && p.words.length) {
      for (const w of p.words) {
        const clean = sanitizePdfText(w.text);
        if (!clean || !w.bbox) continue;
        const x = Math.max(0, Math.min(pageW - 4, (w.bbox.x0 / srcW) * pageW));
        const boxH = Math.max(4, ((w.bbox.y1 - w.bbox.y0) / srcH) * pageH);
        const y = Math.max(2, Math.min(pageH - 4, pageH - (w.bbox.y1 / srcH) * pageH));
        const fontSize = Math.max(4, Math.min(72, boxH * 0.86));
        pdfPage.drawText(clean, {
          x,
          y,
          size: fontSize,
          font,
          color: rgb(0, 0, 0),
          opacity: 0,
        });
      }
    } else if (p.text) {
      // Fallback: place invisible lines from top to bottom so Ctrl+F still works
      const lines = p.text.split(/\r?\n/).map(sanitizePdfText).filter(Boolean);
      const step = Math.max(10, Math.min(16, (pageH - 40) / Math.max(1, lines.length)));
      lines.forEach((ln, idx) => {
        const y = pageH - 24 - idx * step;
        if (y > 8) {
          pdfPage.drawText(ln.slice(0, 180), {
            x: 20,
            y,
            size: 10,
            font,
            color: rgb(0, 0, 0),
            opacity: 0,
          });
        }
      });
    }
  }

  return outDoc.save();
}

async function imageFileToCanvasMeta(file) {
  const url = URL.createObjectURL(file);
  try {
    const img = await new Promise((resolve, reject) => {
      const el = new Image();
      el.onload = () => resolve(el);
      el.onerror = () => reject(new Error('Could not decode image'));
      el.src = url;
    });
    const width = img.naturalWidth || img.width;
    const height = img.naturalHeight || img.height;
    const isJpeg = file.type === 'image/jpeg';
    if (isJpeg || file.type === 'image/png') {
      return { width, height, bytes: new Uint8Array(await file.arrayBuffer()), mime: file.type };
    }
    // Convert WebP / other formats cleanly to PNG for PDFLib
    const c = document.createElement('canvas');
    c.width = width;
    c.height = height;
    c.getContext('2d').drawImage(img, 0, 0);
    const blob = await new Promise((resolve) => c.toBlob(resolve, 'image/png'));
    return { width, height, bytes: new Uint8Array(await blob.arrayBuffer()), mime: 'image/png' };
  } finally {
    URL.revokeObjectURL(url);
  }
}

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
  const pdfBtn = document.getElementById('ocr-pdf-btn');

  let activeFile = null;
  let activeIsPdf = false;
  let previewUrl = null;
  let running = false;
  let lastSearchableData = null;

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
    if (pdfBtn) pdfBtn.disabled = !lastSearchableData || !txt;
  }

  outputArea.addEventListener('input', updateStats);

  async function selectFile(rawFile) {
    const isPdf = rawFile.type === 'application/pdf' || rawFile.name.toLowerCase().endsWith('.pdf');
    const isImg = isImageFile(rawFile);
    if (!isPdf && !isImg) {
      showToast('Drop a PNG, JPEG, WebP, HEIC image or a PDF document');
      return;
    }

    let file = rawFile;
    if (isImg) {
      try {
        file = await normalizeImageFile(rawFile);
      } catch {
        showToast(`Could not decode ${rawFile.name}`);
        return;
      }
    }

    if (previewUrl) {
      URL.revokeObjectURL(previewUrl);
      previewUrl = null;
    }

    activeFile = file;
    activeIsPdf = isPdf;
    lastSearchableData = null;
    fileNameEl.textContent = rawFile.name;
    fileMetaEl.textContent = `${formatBytes(rawFile.size)} · ${isPdf ? 'PDF Document (scanned pages supported)' : file.wasHeic ? 'Image (HEIC decoded locally)' : 'Image'}`;
    dropzone.classList.add('compact');
    workspace.classList.remove('hidden');
    statusEl.textContent = 'Ready — click Extract Text to run OCR locally.';
    progressWrap.classList.add('hidden');
    progressFill.style.width = '0%';
    updateStats();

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
    lastSearchableData = null;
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
        const [res, imgMeta] = await Promise.all([
          worker.recognize(activeFile),
          imageFileToCanvasMeta(activeFile),
        ]);
        const text = (res.data?.text || '').trim();
        outputArea.value = text;
        lastSearchableData = {
          isPdf: false,
          imageBytes: imgMeta.bytes,
          imageMime: imgMeta.mime,
          pages: [
            {
              pageIndex: 0,
              width: imgMeta.width,
              height: imgMeta.height,
              words: extractOcrWords(res.data),
              text,
            },
          ],
        };
        progressFill.style.width = '100%';
        statusEl.textContent = `✓ Done · Confidence ${Math.round(res.data?.confidence || 0)}% · Searchable PDF ready`;
        trackEvent('ocr_extract', { kind: 'image', lang });
      } else {
        const pdfjsLib = await loadPdfJs();
        const origPdfBytes = new Uint8Array(await activeFile.arrayBuffer());
        const doc = await pdfjsLib.getDocument({ data: origPdfBytes.slice() }).promise;
        const maxPages = Math.min(doc.numPages, 25);
        const chunks = [];
        const ocrPages = [];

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
          const pageText = (res.data?.text || '').trim();
          chunks.push(`--- Page ${p} ---\n${pageText}`);
          ocrPages.push({
            pageIndex: p - 1,
            width: canvas.width,
            height: canvas.height,
            words: extractOcrWords(res.data),
            text: pageText,
          });
          progressFill.style.width = `${Math.round((p / maxPages) * 100)}%`;
        }

        outputArea.value = chunks.join('\n\n');
        lastSearchableData = {
          isPdf: true,
          origPdfBytes,
          pages: ocrPages,
        };
        statusEl.textContent =
          doc.numPages > maxPages
            ? `✓ Extracted first ${maxPages} of ${doc.numPages} pages · Searchable PDF ready`
            : `✓ Extracted all ${maxPages} page${maxPages === 1 ? '' : 's'} · Searchable PDF ready`;
        trackEvent('ocr_extract', { kind: 'pdf', pages: maxPages, lang });
      }

      updateStats();
      showToast('OCR complete — text & Searchable PDF ready');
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

  if (pdfBtn) {
    pdfBtn.addEventListener('click', async () => {
      if (!lastSearchableData) return;
      const prev = pdfBtn.textContent;
      pdfBtn.disabled = true;
      pdfBtn.textContent = 'Building PDF…';
      try {
        const pdfBytes = await buildSearchablePdf(lastSearchableData);
        const base = stripExtension(activeFile?.name || 'sac-norad-ocr');
        const blob = new Blob([pdfBytes], { type: 'application/pdf' });
        downloadBlob(blob, `${base}-searchable.pdf`);
        trackEvent('export_ocr_searchable_pdf', { isPdf: lastSearchableData.isPdf });
        showToast(`Exported ${base}-searchable.pdf (${formatBytes(blob.size)})`);
      } catch (err) {
        console.error(err);
        showToast('Could not build Searchable PDF');
      } finally {
        pdfBtn.textContent = prev;
        pdfBtn.disabled = !lastSearchableData || !outputArea.value.trim();
      }
    });
  }

  registerToolLoader('ocr-studio', (files) => {
    if (files[0]) selectFile(files[0]);
  });

  updateStats();
}
