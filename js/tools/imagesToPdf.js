import {
  uid,
  formatBytes,
  sanitizeFilename,
  downloadBlob,
  showToast,
  bindDropzone,
  loadImageElement,
  isImageFile,
  normalizeImageFiles,
  ensurePdfLib,
  trackEvent,
} from '../utils.js';
import { registerToolLoader, handoffFile } from '../handoff.js';

const PAGE_SIZES = {
  a4: [595.28, 841.89],
  letter: [612, 792],
  fit: null,
};

export function initImagesToPdf() {
  const dropzone = document.getElementById('imgpdf-dropzone');
  const fileInput = document.getElementById('imgpdf-input');
  const workspace = document.getElementById('imgpdf-workspace');
  const grid = document.getElementById('imgpdf-grid');
  const countEl = document.getElementById('imgpdf-count');
  const addMoreBtn = document.getElementById('imgpdf-add-more');
  const clearBtn = document.getElementById('imgpdf-clear');
  const exportBtn = document.getElementById('imgpdf-export');
  const chainCompressBtn = document.getElementById('imgpdf-chain-compress');
  const chainSignBtn = document.getElementById('imgpdf-chain-sign');
  const chainReaderBtn = document.getElementById('imgpdf-chain-reader');
  const filenameInput = document.getElementById('imgpdf-filename');
  const pageSizeSelect = document.getElementById('imgpdf-size');
  const orientationSelect = document.getElementById('imgpdf-orientation');
  const marginSelect = document.getElementById('imgpdf-margin');
  const qualityInput = document.getElementById('imgpdf-quality');
  const qualityVal = document.getElementById('imgpdf-quality-val');

  let items = [];
  let dragIndex = null;

  qualityInput.addEventListener('input', () => {
    qualityVal.textContent = `${qualityInput.value}%`;
  });

  bindDropzone(dropzone, fileInput, addFiles);
  addMoreBtn.addEventListener('click', () => fileInput.click());

  clearBtn.addEventListener('click', () => {
    items.forEach((it) => URL.revokeObjectURL(it.url));
    items = [];
    render();
    showToast('Cleared image list');
  });

  async function addFiles(fileList) {
    const rawValid = fileList.filter((f) => isImageFile(f));
    if (!rawValid.length) {
      showToast('Please select image files (PNG, JPG, WebP, HEIC/HEIF)');
      return;
    }

    const valid = await normalizeImageFiles(rawValid);
    if (!valid.length) return;

    let added = 0;
    for (const file of valid) {
      const url = URL.createObjectURL(file);
      try {
        const img = await loadImageElement(url);
        items.push({
          id: uid(),
          file,
          name: file.originalName || file.name,
          size: file.originalSize || file.size,
          width: img.naturalWidth,
          height: img.naturalHeight,
          rotation: 0,
          url,
        });
        added++;
      } catch {
        URL.revokeObjectURL(url);
        showToast(`Could not read ${file.originalName || file.name}`);
      }
    }

    render();
    if (added) {
      showToast(`Added ${added} image${added > 1 ? 's' : ''}`);
    }
  }

  function moveItem(from, to) {
    if (to < 0 || to >= items.length || from === to) return;
    const [moved] = items.splice(from, 1);
    items.splice(to, 0, moved);
    render();
  }

  function render() {
    const hasItems = items.length > 0;
    workspace.classList.toggle('hidden', !hasItems);
    dropzone.classList.toggle('compact', hasItems);
    exportBtn.disabled = !hasItems;
    [chainCompressBtn, chainSignBtn, chainReaderBtn].forEach((b) => {
      if (b) b.disabled = !hasItems;
    });
    countEl.textContent = `${items.length} page${items.length === 1 ? '' : 's'} · Drag cards to reorder`;

    grid.innerHTML = '';
    items.forEach((item, index) => {
      const card = document.createElement('div');
      card.className = 'page-card';
      card.draggable = true;
      card.dataset.index = index;

      card.innerHTML = `
        <div class="page-thumb-wrap">
          <img src="${item.url}" alt="${item.name}" style="transform: rotate(${item.rotation}deg);" />
          <span class="page-badge tabular">${index + 1}</span>
        </div>
        <div class="page-name" title="${item.name}">${item.name}</div>
        <div class="page-sub tabular">${item.width} × ${item.height} · ${formatBytes(item.size)}</div>
        <div class="page-actions">
          <div style="display:flex;gap:4px;">
            <button type="button" class="mini-btn" data-action="left" title="Move earlier" ${index === 0 ? 'disabled' : ''}>
              <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round"><path d="M15 18l-6-6 6-6"/></svg>
            </button>
            <button type="button" class="mini-btn" data-action="right" title="Move later" ${index === items.length - 1 ? 'disabled' : ''}>
              <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round"><path d="M9 18l6-6-6-6"/></svg>
            </button>
            <button type="button" class="mini-btn" data-action="rotate" title="Rotate 90°">
              <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round"><path d="M21 12a9 9 0 1 1-2.64-6.36L21 8"/><path d="M21 3v5h-5"/></svg>
            </button>
          </div>
          <button type="button" class="mini-btn danger" data-action="remove" title="Remove image">
            <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round"><path d="M18 6L6 18M6 6l12 12"/></svg>
          </button>
        </div>
      `;

      card.addEventListener('click', (e) => {
        const btn = e.target.closest('[data-action]');
        if (!btn) return;
        const action = btn.dataset.action;
        if (action === 'left') moveItem(index, index - 1);
        else if (action === 'right') moveItem(index, index + 1);
        else if (action === 'rotate') {
          item.rotation = (item.rotation + 90) % 360;
          render();
        } else if (action === 'remove') {
          URL.revokeObjectURL(item.url);
          items.splice(index, 1);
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
        if (dragIndex !== null && dragIndex !== index) {
          card.classList.add('drag-target');
        }
      });

      card.addEventListener('dragleave', () => {
        card.classList.remove('drag-target');
      });

      card.addEventListener('drop', (e) => {
        e.preventDefault();
        card.classList.remove('drag-target');
        if (dragIndex !== null && dragIndex !== index) {
          moveItem(dragIndex, index);
        }
      });

      grid.appendChild(card);
    });
  }

  async function renderRotatedBytes(item, quality) {
    const img = await loadImageElement(item.url);
    const rot = item.rotation % 360;
    const swap = rot === 90 || rot === 270;
    const canvas = document.createElement('canvas');
    canvas.width = swap ? img.naturalHeight : img.naturalWidth;
    canvas.height = swap ? img.naturalWidth : img.naturalHeight;

    const ctx = canvas.getContext('2d');
    ctx.fillStyle = '#ffffff';
    ctx.fillRect(0, 0, canvas.width, canvas.height);

    ctx.save();
    ctx.translate(canvas.width / 2, canvas.height / 2);
    ctx.rotate((rot * Math.PI) / 180);
    ctx.drawImage(img, -img.naturalWidth / 2, -img.naturalHeight / 2);
    ctx.restore();

    const blob = await new Promise((resolve) => canvas.toBlob(resolve, 'image/jpeg', quality));
    return {
      bytes: new Uint8Array(await blob.arrayBuffer()),
      width: canvas.width,
      height: canvas.height,
    };
  }

  async function buildPdfFile() {
    const { PDFDocument } = await ensurePdfLib();
    const pdfDoc = await PDFDocument.create();
    pdfDoc.setCreator('Sac-Norad — Local File Studio (sac-norad.net)');

    const sizeKey = pageSizeSelect.value;
    const orient = orientationSelect.value;
    const margin = Number(marginSelect.value) || 0;
    const quality = Math.max(0.4, Math.min(1, Number(qualityInput.value) / 100));

    for (const item of items) {
      const { bytes, width, height } = await renderRotatedBytes(item, quality);
      const embedded = await pdfDoc.embedJpg(bytes);

      let pageW;
      let pageH;

      if (sizeKey === 'fit') {
        const pxToPt = 0.75;
        pageW = width * pxToPt + margin * 2;
        pageH = height * pxToPt + margin * 2;
      } else {
        const [baseW, baseH] = PAGE_SIZES[sizeKey] || PAGE_SIZES.a4;
        const isLandscape =
          orient === 'landscape' || (orient === 'auto' && width > height);
        pageW = isLandscape ? baseH : baseW;
        pageH = isLandscape ? baseW : baseH;
      }

      const page = pdfDoc.addPage([pageW, pageH]);
      const availW = Math.max(10, pageW - margin * 2);
      const availH = Math.max(10, pageH - margin * 2);
      const scale = Math.min(availW / width, availH / height);
      const drawW = width * scale;
      const drawH = height * scale;

      page.drawImage(embedded, {
        x: (pageW - drawW) / 2,
        y: (pageH - drawH) / 2,
        width: drawW,
        height: drawH,
      });
    }

    const pdfBytes = await pdfDoc.save();
    const baseName = sanitizeFilename(filenameInput.value, 'sac-norad-images').replace(/\.pdf$/i, '');
    const blob = new Blob([pdfBytes], { type: 'application/pdf' });
    const file = new File([blob], `${baseName}.pdf`, { type: 'application/pdf' });
    return { blob, file, filename: `${baseName}.pdf`, sizeKey };
  }

  exportBtn.addEventListener('click', async () => {
    if (!items.length) return;

    const originalText = exportBtn.textContent;
    exportBtn.disabled = true;
    exportBtn.textContent = 'Building PDF…';

    try {
      const { blob, filename, sizeKey } = await buildPdfFile();
      downloadBlob(blob, filename);
      trackEvent('export_images_to_pdf', { pages: items.length, pageSize: sizeKey });
      showToast(`Downloaded ${filename} (${formatBytes(blob.size)})`);
    } catch (err) {
      console.error(err);
      showToast('Failed to build PDF. Please check your images and try again.');
    } finally {
      exportBtn.disabled = !items.length;
      exportBtn.textContent = originalText;
    }
  });

  async function sendToTool(targetRoute, btn) {
    if (!items.length) return;
    const prev = btn.textContent;
    btn.disabled = true;
    btn.textContent = 'Preparing…';
    try {
      const { file } = await buildPdfFile();
      await handoffFile(targetRoute, file, 'images-to-pdf');
    } catch (err) {
      console.error(err);
      showToast('Could not prepare PDF for handoff.');
    } finally {
      btn.textContent = prev;
      btn.disabled = !items.length;
    }
  }

  if (chainCompressBtn) chainCompressBtn.addEventListener('click', () => sendToTool('compress-studio', chainCompressBtn));
  if (chainSignBtn) chainSignBtn.addEventListener('click', () => sendToTool('pdf-sign', chainSignBtn));
  if (chainReaderBtn) chainReaderBtn.addEventListener('click', () => sendToTool('pdf-reader', chainReaderBtn));

  registerToolLoader('images-to-pdf', (files) => addFiles(files));
}
