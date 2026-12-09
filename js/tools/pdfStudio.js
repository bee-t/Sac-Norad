import {
  uid,
  formatBytes,
  sanitizeFilename,
  downloadBlob,
  showToast,
  bindDropzone,
  loadPdfJs,
  ensurePdfLib,
  ensureJsZip,
  trackEvent,
} from '../utils.js';
import { registerToolLoader, handoffFile } from '../handoff.js';
import { initPdfStudioPro } from './pdfStudioPro.js';

export function initPdfStudio() {
  const dropzone = document.getElementById('pdfstudio-dropzone');
  const fileInput = document.getElementById('pdfstudio-input');
  const workspace = document.getElementById('pdfstudio-workspace');
  const grid = document.getElementById('pdfstudio-grid');
  const countEl = document.getElementById('pdfstudio-count');
  const addMoreBtn = document.getElementById('pdfstudio-add-more');
  const clearBtn = document.getElementById('pdfstudio-clear');
  const selectAllBtn = document.getElementById('pdfstudio-select-all');
  const selectNoneBtn = document.getElementById('pdfstudio-select-none');
  const exportMergeBtn = document.getElementById('pdfstudio-export-merge');
  const exportSplitBtn = document.getElementById('pdfstudio-export-split');
  const exportImgBtn = document.getElementById('pdfstudio-export-images');
  const imgFormatSelect = document.getElementById('pdfstudio-img-format');
  const imgDpiSelect = document.getElementById('pdfstudio-img-dpi');
  const chainCompressBtn = document.getElementById('pdfstudio-chain-compress');
  const chainSignBtn = document.getElementById('pdfstudio-chain-sign');
  const chainReaderBtn = document.getElementById('pdfstudio-chain-reader');
  const filenameInput = document.getElementById('pdfstudio-filename');
  const rangeInput = document.getElementById('pdfstudio-range');
  const applyRangeBtn = document.getElementById('pdfstudio-apply-range');

  const sourceDocs = new Map(); // docId -> { name, bytes }
  let pages = []; // { id, docId, docName, pageIndex, rotation, selected, thumbUrl }
  let dragIndex = null;

  bindDropzone(dropzone, fileInput, addPdfFiles);
  addMoreBtn.addEventListener('click', () => fileInput.click());

  clearBtn.addEventListener('click', () => {
    sourceDocs.clear();
    pages = [];
    render();
    showToast('Cleared PDF workspace');
  });

  selectAllBtn.addEventListener('click', () => {
    pages.forEach((p) => (p.selected = true));
    render();
  });

  selectNoneBtn.addEventListener('click', () => {
    pages.forEach((p) => (p.selected = false));
    render();
  });

  const selOddBtn = document.getElementById('pdfstudio-sel-odd');
  const selEvenBtn = document.getElementById('pdfstudio-sel-even');
  const reverseBtn = document.getElementById('pdfstudio-reverse');
  if (selOddBtn) {
    selOddBtn.addEventListener('click', () => {
      pages.forEach((p, idx) => (p.selected = idx % 2 === 0));
      render();
    });
  }
  if (selEvenBtn) {
    selEvenBtn.addEventListener('click', () => {
      pages.forEach((p, idx) => (p.selected = idx % 2 === 1));
      render();
    });
  }
  if (reverseBtn) {
    reverseBtn.addEventListener('click', () => {
      pages.reverse();
      render();
      showToast('Reversed page order');
    });
  }

  applyRangeBtn.addEventListener('click', () => {
    const raw = rangeInput.value.trim();
    if (!raw) return;
    const targetSet = new Set();
    for (const part of raw.split(',')) {
      const trimmed = part.trim();
      if (/^\d+-\d+$/.test(trimmed)) {
        const [a, b] = trimmed.split('-').map(Number);
        const start = Math.max(1, Math.min(a, b));
        const end = Math.min(pages.length, Math.max(a, b));
        for (let i = start; i <= end; i++) targetSet.add(i);
      } else if (/^\d+$/.test(trimmed)) {
        const n = Number(trimmed);
        if (n >= 1 && n <= pages.length) targetSet.add(n);
      }
    }
    if (!targetSet.size) {
      showToast('Enter valid page numbers like 1-3, 5');
      return;
    }
    pages.forEach((p, idx) => {
      p.selected = targetSet.has(idx + 1);
    });
    render();
    showToast(`Selected ${targetSet.size} page${targetSet.size === 1 ? '' : 's'}`);
  });

  async function addPdfFiles(fileList) {
    const valid = fileList.filter(
      (f) => f.type === 'application/pdf' || f.name.toLowerCase().endsWith('.pdf')
    );
    if (!valid.length) {
      showToast('Please select PDF files');
      return;
    }

    showToast(`Loading ${valid.length} PDF${valid.length > 1 ? 's' : ''}…`);

    try {
      const pdfjsLib = await loadPdfJs();
      let addedPages = 0;

      for (const file of valid) {
        const bytes = new Uint8Array(await file.arrayBuffer());
        const docId = uid();
        sourceDocs.set(docId, { name: file.name, bytes });

        const loadingTask = pdfjsLib.getDocument({ data: bytes.slice() });
        const pdf = await loadingTask.promise;

        for (let num = 1; num <= pdf.numPages; num++) {
          const page = await pdf.getPage(num);
          const viewport = page.getViewport({ scale: 0.45 });
          const canvas = document.createElement('canvas');
          canvas.width = viewport.width;
          canvas.height = viewport.height;
          await page.render({ canvasContext: canvas.getContext('2d'), viewport }).promise;

          pages.push({
            id: uid(),
            docId,
            docName: file.name,
            pageIndex: num - 1,
            rotation: 0,
            selected: true,
            thumbUrl: canvas.toDataURL('image/jpeg', 0.8),
          });
          addedPages++;
        }
      }

      render();
      showToast(`Loaded ${addedPages} page${addedPages === 1 ? '' : 's'}`);
    } catch (err) {
      console.error(err);
      showToast('Could not read one of the PDFs (it may be encrypted or damaged).');
    }
  }

  function movePage(from, to) {
    if (to < 0 || to >= pages.length || from === to) return;
    const [moved] = pages.splice(from, 1);
    pages.splice(to, 0, moved);
    render();
  }

  function render() {
    const hasPages = pages.length > 0;
    const selectedCount = pages.filter((p) => p.selected).length;

    workspace.classList.toggle('hidden', !hasPages);
    dropzone.classList.toggle('compact', hasPages);
    exportMergeBtn.disabled = selectedCount === 0;
    exportSplitBtn.disabled = selectedCount === 0;
    if (exportImgBtn) exportImgBtn.disabled = selectedCount === 0;
    const extBtn = document.getElementById('pdfstudio-extract-text');
    if (extBtn) extBtn.disabled = selectedCount === 0;
    [chainCompressBtn, chainSignBtn, chainReaderBtn].forEach((b) => {
      if (b) b.disabled = selectedCount === 0;
    });

    countEl.textContent = `${selectedCount} of ${pages.length} page${pages.length === 1 ? '' : 's'} selected · Drag to reorder`;
    grid.innerHTML = '';

    pages.forEach((p, index) => {
      const card = document.createElement('div');
      card.className = `page-card ${p.selected ? 'selected' : 'excluded'}`;
      card.draggable = true;

      card.innerHTML = `
        <div class="page-thumb-wrap">
          <img src="${p.thumbUrl}" alt="Page ${index + 1}" style="transform: rotate(${p.rotation}deg);" />
          <span class="page-badge tabular">${index + 1}</span>
          <button type="button" class="page-check" data-action="toggle" title="${p.selected ? 'Exclude page' : 'Include page'}">
            ${p.selected ? '<svg width="13" height="13" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="3" stroke-linecap="round"><path d="M20 6L9 17l-5-5"/></svg>' : ''}
          </button>
        </div>
        <div class="page-name" title="${p.docName}">${p.docName}</div>
        <div class="page-sub tabular">Source p.${p.pageIndex + 1}</div>
        <div class="page-actions">
          <div style="display:flex;gap:4px;">
            <button type="button" class="mini-btn" data-action="left" title="Move earlier" ${index === 0 ? 'disabled' : ''}>
              <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round"><path d="M15 18l-6-6 6-6"/></svg>
            </button>
            <button type="button" class="mini-btn" data-action="right" title="Move later" ${index === pages.length - 1 ? 'disabled' : ''}>
              <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round"><path d="M9 18l6-6-6-6"/></svg>
            </button>
            <button type="button" class="mini-btn" data-action="rotate" title="Rotate 90°">
              <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round"><path d="M21 12a9 9 0 1 1-2.64-6.36L21 8"/><path d="M21 3v5h-5"/></svg>
            </button>
          </div>
          <button type="button" class="mini-btn danger" data-action="remove" title="Remove page">
            <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round"><path d="M18 6L6 18M6 6l12 12"/></svg>
          </button>
        </div>
      `;

      card.addEventListener('click', (e) => {
        const btn = e.target.closest('[data-action]');
        if (!btn) {
          p.selected = !p.selected;
          render();
          return;
        }
        const action = btn.dataset.action;
        if (action === 'toggle') {
          p.selected = !p.selected;
          render();
        } else if (action === 'left') movePage(index, index - 1);
        else if (action === 'right') movePage(index, index + 1);
        else if (action === 'rotate') {
          p.rotation = (p.rotation + 90) % 360;
          render();
        } else if (action === 'remove') {
          pages.splice(index, 1);
          render();
        }
      });

      card.addEventListener('dragstart', (e) => {
        dragIndex = index;
        card.classList.add('dragging');
        e.dataTransfer.effectAllowed = 'move';
      });

      card.addEventListener('dragend', () => {
        card.classList.remove('dragging');
        grid.querySelectorAll('.drag-target').forEach((el) => el.classList.remove('drag-target'));
        dragIndex = null;
      });

      card.addEventListener('dragover', (e) => {
        e.preventDefault();
        if (dragIndex !== null && dragIndex !== index) card.classList.add('drag-target');
      });

      card.addEventListener('dragleave', () => card.classList.remove('drag-target'));

      card.addEventListener('drop', (e) => {
        e.preventDefault();
        card.classList.remove('drag-target');
        if (dragIndex !== null && dragIndex !== index) movePage(dragIndex, index);
      });

      grid.appendChild(card);
    });
  }

  async function loadPdfLibDocs(selectedPages) {
    const { PDFDocument } = await ensurePdfLib();
    const neededIds = new Set(selectedPages.map((p) => p.docId));
    const loaded = new Map();
    for (const id of neededIds) {
      const src = sourceDocs.get(id);
      loaded.set(id, await PDFDocument.load(src.bytes));
    }
    return loaded;
  }

  async function buildMergedPdfFile(selected) {
    const { PDFDocument, degrees } = await ensurePdfLib();
    const loadedDocs = await loadPdfLibDocs(selected);
    const outDoc = await PDFDocument.create();
    outDoc.setCreator('Sac-Norad — Local File Studio (sac-norad.net)');

    for (const p of selected) {
      const srcDoc = loadedDocs.get(p.docId);
      const [copied] = await outDoc.copyPages(srcDoc, [p.pageIndex]);
      if (p.rotation) {
        const current = copied.getRotation().angle || 0;
        copied.setRotation(degrees((current + p.rotation) % 360));
      }
      outDoc.addPage(copied);
    }

    const bytes = await outDoc.save();
    const baseName = sanitizeFilename(filenameInput.value, 'sac-norad-merged').replace(/\.pdf$/i, '');
    const blob = new Blob([bytes], { type: 'application/pdf' });
    const file = new File([blob], `${baseName}.pdf`, { type: 'application/pdf' });
    return { blob, file, filename: `${baseName}.pdf` };
  }

  exportMergeBtn.addEventListener('click', async () => {
    const selected = pages.filter((p) => p.selected);
    if (!selected.length) return;

    const prevText = exportMergeBtn.textContent;
    exportMergeBtn.disabled = true;
    exportMergeBtn.textContent = 'Exporting…';

    try {
      const { blob, filename } = await buildMergedPdfFile(selected);
      downloadBlob(blob, filename);
      trackEvent('export_pdf_merge', { pages: selected.length });
      showToast(`Exported ${filename} (${formatBytes(blob.size)})`);
    } catch (err) {
      console.error(err);
      showToast('Could not export PDF. Please try again.');
    } finally {
      exportMergeBtn.textContent = prevText;
      render();
    }
  });

  async function sendToTool(targetRoute, btn) {
    const selected = pages.filter((p) => p.selected);
    if (!selected.length) return;
    const prev = btn.textContent;
    btn.disabled = true;
    btn.textContent = 'Preparing…';
    try {
      const { file } = await buildMergedPdfFile(selected);
      await handoffFile(targetRoute, file, 'pdf-studio');
    } catch (err) {
      console.error(err);
      showToast('Could not prepare PDF for handoff.');
    } finally {
      btn.textContent = prev;
      render();
    }
  }

  if (chainCompressBtn) chainCompressBtn.addEventListener('click', () => sendToTool('compress-studio', chainCompressBtn));
  if (chainSignBtn) chainSignBtn.addEventListener('click', () => sendToTool('pdf-sign', chainSignBtn));
  if (chainReaderBtn) chainReaderBtn.addEventListener('click', () => sendToTool('pdf-reader', chainReaderBtn));

  let proApi = null;
  registerToolLoader('pdf-studio', (files, opts = {}) => {
    const f0 = files?.[0];
    const isOffice =
      opts?.tab === 'office' ||
      (f0 && /\.(xlsx|xls|docx|html|htm|epub|eml|vcf|vcard|svg)$/i.test(f0.name || ''));
    if (isOffice && proApi?.office) {
      return proApi.office.handleHandoff(files, opts);
    }
    return addPdfFiles(files);
  });

  exportSplitBtn.addEventListener('click', async () => {
    const selected = pages.filter((p) => p.selected);
    if (!selected.length) return;

    const prevText = exportSplitBtn.textContent;
    exportSplitBtn.disabled = true;
    exportSplitBtn.textContent = 'Splitting…';

    try {
      const [{ PDFDocument, degrees }, JSZip] = await Promise.all([ensurePdfLib(), ensureJsZip()]);
      const loadedDocs = await loadPdfLibDocs(selected);
      const zip = new JSZip();
      const baseName = sanitizeFilename(filenameInput.value, 'sac-norad-split').replace(/\.pdf$/i, '');

      for (let i = 0; i < selected.length; i++) {
        const p = selected[i];
        const single = await PDFDocument.create();
        const [copied] = await single.copyPages(loadedDocs.get(p.docId), [p.pageIndex]);
        if (p.rotation) {
          const current = copied.getRotation().angle || 0;
          copied.setRotation(degrees((current + p.rotation) % 360));
        }
        single.addPage(copied);
        const bytes = await single.save();
        const pad = String(i + 1).padStart(String(selected.length).length, '0');
        zip.file(`${baseName}-page-${pad}.pdf`, bytes);
      }

      const zipBlob = await zip.generateAsync({ type: 'blob' });
      downloadBlob(zipBlob, `${baseName}-pages.zip`);
      trackEvent('export_pdf_split', { pages: selected.length });
      showToast(`Exported ${selected.length} PDFs in ZIP (${formatBytes(zipBlob.size)})`);
    } catch (err) {
      console.error(err);
      showToast('Could not split PDF pages.');
    } finally {
      exportSplitBtn.textContent = prevText;
      render();
    }
  });

  if (exportImgBtn) {
    exportImgBtn.addEventListener('click', async () => {
      const selected = pages.filter((p) => p.selected);
      if (!selected.length) return;

      const mime = imgFormatSelect?.value || 'image/png';
      const ext = mime === 'image/jpeg' ? 'jpg' : mime === 'image/webp' ? 'webp' : 'png';
      const dpi = parseInt(imgDpiSelect?.value, 10) || 150;
      const scale = Math.max(1, dpi / 72);
      const baseName = sanitizeFilename(filenameInput.value, 'sac-norad-page').replace(/\.pdf$/i, '');

      const prevText = exportImgBtn.textContent;
      exportImgBtn.disabled = true;
      exportImgBtn.textContent = 'Rendering Images…';

      try {
        const pdfjsLib = await loadPdfJs();
        const loadedPdfJs = new Map();
        for (const id of new Set(selected.map((p) => p.docId))) {
          const src = sourceDocs.get(id);
          loadedPdfJs.set(id, await pdfjsLib.getDocument({ data: src.bytes.slice() }).promise);
        }

        const rendered = [];
        for (let i = 0; i < selected.length; i++) {
          const p = selected[i];
          const pdf = loadedPdfJs.get(p.docId);
          const page = await pdf.getPage(p.pageIndex + 1);
          const vp = page.getViewport({ scale, rotation: (page.rotate + p.rotation) % 360 });
          const canvas = document.createElement('canvas');
          canvas.width = Math.max(1, Math.floor(vp.width));
          canvas.height = Math.max(1, Math.floor(vp.height));
          const ctx = canvas.getContext('2d');
          ctx.fillStyle = '#ffffff';
          ctx.fillRect(0, 0, canvas.width, canvas.height);
          await page.render({ canvasContext: ctx, viewport: vp }).promise;

          const blob = await new Promise((r) =>
            canvas.toBlob(r, mime, mime === 'image/png' ? undefined : 0.92)
          );
          rendered.push({ blob, num: i + 1 });
        }

        if (rendered.length === 1) {
          downloadBlob(rendered[0].blob, `${baseName}-page-1.${ext}`);
          showToast(`Exported ${baseName}-page-1.${ext} (${formatBytes(rendered[0].blob.size)})`);
        } else {
          const JSZip = await ensureJsZip();
          const zip = new JSZip();
          const padLen = String(rendered.length).length;
          rendered.forEach((item) => {
            const pad = String(item.num).padStart(padLen, '0');
            zip.file(`${baseName}-page-${pad}.${ext}`, item.blob);
          });
          const zipBlob = await zip.generateAsync({ type: 'blob' });
          downloadBlob(zipBlob, `${baseName}-images.zip`);
          showToast(`Exported ${rendered.length} ${ext.toUpperCase()} images in ZIP (${formatBytes(zipBlob.size)})`);
        }

        trackEvent('export_pdf_to_images', { pages: selected.length, format: ext, dpi });
      } catch (err) {
        console.error(err);
        showToast('Could not render PDF pages to images.');
      } finally {
        exportImgBtn.textContent = prevText;
        render();
      }
    });
  }

  const extractTextBtn = document.getElementById('pdfstudio-extract-text');
  if (extractTextBtn) {
    extractTextBtn.addEventListener('click', async () => {
      const selected = pages.filter((p) => p.selected);
      if (!selected.length) return;
      const prev = extractTextBtn.textContent;
      extractTextBtn.disabled = true;
      extractTextBtn.textContent = 'Extracting Text…';
      try {
        const pdfjsLib = await loadPdfJs();
        const loadedPdfJs = new Map();
        for (const id of new Set(selected.map((p) => p.docId))) {
          const src = sourceDocs.get(id);
          loadedPdfJs.set(id, await pdfjsLib.getDocument({ data: src.bytes.slice() }).promise);
        }
        const parts = [];
        for (let i = 0; i < selected.length; i++) {
          const p = selected[i];
          const page = await loadedPdfJs.get(p.docId).getPage(p.pageIndex + 1);
          const content = await page.getTextContent();
          const txt = content.items.map((it) => it.str || '').join(' ').replace(/\s+/g, ' ').trim();
          parts.push(`--- Page ${i + 1} ---\n${txt}`);
        }
        const fullText = parts.join('\n\n');
        const baseName = sanitizeFilename(filenameInput.value, 'sac-norad-document').replace(/\.pdf$/i, '');
        downloadBlob(new Blob([fullText], { type: 'text/plain;charset=utf-8' }), `${baseName}-text.txt`);
        trackEvent('export_pdf_text', { pages: selected.length });
        showToast(`Extracted text from ${selected.length} page${selected.length === 1 ? '' : 's'} (${fullText.length} chars)`);
      } catch (err) {
        console.error(err);
        showToast('Could not extract text from PDF.');
      } finally {
        extractTextBtn.textContent = prev;
        extractTextBtn.disabled = !pages.some((p) => p.selected);
      }
    });
  }

  proApi = initPdfStudioPro(() => {
    const first = sourceDocs.values().next().value;
    return first ? { name: first.name, bytes: first.bytes } : null;
  });
}
