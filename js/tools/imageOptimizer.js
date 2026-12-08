import {
  uid,
  formatBytes,
  stripExtension,
  downloadBlob,
  showToast,
  bindDropzone,
  loadImageElement,
  isImageFile,
  normalizeImageFiles,
  ensureJsZip,
  trackEvent,
} from '../utils.js';
import { registerToolLoader } from '../handoff.js';
import { initImageStudioPro } from './imageStudioPro.js';

const FORMAT_META = {
  'image/webp': { ext: 'webp', label: 'WebP', lossy: true },
  'image/jpeg': { ext: 'jpg', label: 'JPEG', lossy: true },
  'image/png': { ext: 'png', label: 'PNG', lossy: false },
};

export function initImageOptimizer() {
  const dropzone = document.getElementById('opt-dropzone');
  const fileInput = document.getElementById('opt-input');
  const workspace = document.getElementById('opt-workspace');
  const listEl = document.getElementById('opt-list');
  const summaryEl = document.getElementById('opt-summary');
  const formatSelect = document.getElementById('opt-format');
  const qualityInput = document.getElementById('opt-quality');
  const qualityVal = document.getElementById('opt-quality-val');
  const qualityField = document.getElementById('opt-quality-field');
  const maxWidthInput = document.getElementById('opt-max-width');
  const cropPresetSelect = document.getElementById('opt-crop-preset');
  const targetKbInput = document.getElementById('opt-target-kb');
  const addMoreBtn = document.getElementById('opt-add-more');
  const clearBtn = document.getElementById('opt-clear');
  const downloadAllBtn = document.getElementById('opt-download-all');
  const presetBtns = Array.from(document.querySelectorAll('.opt-preset-btn'));

  let items = [];
  let reprocessTimer = null;

  const OPT_PRESETS = {
    lossless: { format: 'image/webp', quality: 88 },
    balanced: { format: 'image/webp', quality: 80 },
    compact: { format: 'image/webp', quality: 65 },
  };

  presetBtns.forEach((btn) => {
    btn.addEventListener('click', () => {
      const p = OPT_PRESETS[btn.dataset.preset];
      if (!p) return;
      presetBtns.forEach((b) => b.classList.toggle('active', b === btn));
      formatSelect.value = p.format;
      qualityInput.value = String(p.quality);
      scheduleReprocess();
    });
  });

  bindDropzone(dropzone, fileInput, addFiles);
  addMoreBtn.addEventListener('click', () => fileInput.click());

  clearBtn.addEventListener('click', () => {
    items.forEach((it) => {
      URL.revokeObjectURL(it.origUrl);
      if (it.outUrl) URL.revokeObjectURL(it.outUrl);
    });
    items = [];
    render();
    showToast('Cleared images');
  });

  function scheduleReprocess() {
    const meta = FORMAT_META[formatSelect.value];
    qualityField.style.opacity = meta?.lossy ? '1' : '0.45';
    qualityInput.disabled = !meta?.lossy;
    qualityVal.textContent = meta?.lossy ? `${qualityInput.value}%` : 'Lossless';

    clearTimeout(reprocessTimer);
    reprocessTimer = setTimeout(() => processAll(), 140);
  }

  formatSelect.addEventListener('change', scheduleReprocess);
  qualityInput.addEventListener('input', scheduleReprocess);
  maxWidthInput.addEventListener('input', scheduleReprocess);
  if (cropPresetSelect) cropPresetSelect.addEventListener('change', scheduleReprocess);
  if (targetKbInput) targetKbInput.addEventListener('input', scheduleReprocess);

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
      const origUrl = URL.createObjectURL(file);
      try {
        const img = await loadImageElement(origUrl);
        items.push({
          id: uid(),
          file,
          name: file.originalName || file.name,
          wasHeic: Boolean(file.wasHeic),
          origSize: file.originalSize || file.size,
          origW: img.naturalWidth,
          origH: img.naturalHeight,
          origUrl,
          img,
          outBlob: null,
          outUrl: null,
          outW: img.naturalWidth,
          outH: img.naturalHeight,
          outExt: 'webp',
        });
        added++;
      } catch {
        URL.revokeObjectURL(origUrl);
        showToast(`Could not decode ${file.originalName || file.name}`);
      }
    }

    await processAll();
    if (added) {
      const heicCount = valid.filter((f) => f.wasHeic).length;
      showToast(
        heicCount
          ? `Converted & optimized ${added} image${added > 1 ? 's' : ''} (${heicCount} HEIC decoded locally)`
          : `Optimized ${added} image${added > 1 ? 's' : ''}`
      );
    }
  }

  function computeCropRect(origW, origH, preset) {
    const ratios = {
      '16:9': 16 / 9,
      '1:1': 1,
      '4:5': 4 / 5,
      passport: 35 / 45,
      avatar: 1,
    };
    const r = ratios[preset];
    if (!r) return { sx: 0, sy: 0, sw: origW, sh: origH, fixedW: null, fixedH: null };

    const cur = origW / origH;
    let sw = origW;
    let sh = origH;
    if (cur > r) {
      sw = Math.round(origH * r);
    } else {
      sh = Math.round(origW / r);
    }
    const sx = Math.floor((origW - sw) / 2);
    const sy = Math.floor((origH - sh) / 2);
    const fixedW = preset === 'avatar' ? 400 : preset === 'passport' ? 413 : null;
    const fixedH = preset === 'avatar' ? 400 : preset === 'passport' ? 531 : null;
    return { sx, sy, sw, sh, fixedW, fixedH };
  }

  function encodeCanvas(img, crop, w, h, mime, quality, lossy) {
    const canvas = document.createElement('canvas');
    canvas.width = w;
    canvas.height = h;
    const ctx = canvas.getContext('2d');
    if (mime === 'image/jpeg') {
      ctx.fillStyle = '#ffffff';
      ctx.fillRect(0, 0, w, h);
    }
    ctx.drawImage(img, crop.sx, crop.sy, crop.sw, crop.sh, 0, 0, w, h);
    // Re-encoding via Canvas automatically strips EXIF GPS & camera metadata
    return new Promise((resolve) => canvas.toBlob(resolve, mime, lossy ? quality : undefined));
  }

  async function processItem(item) {
    const mime = formatSelect.value;
    const meta = FORMAT_META[mime] || FORMAT_META['image/webp'];
    const quality = Math.max(0.1, Math.min(1, Number(qualityInput.value) / 100));
    const maxW = parseInt(maxWidthInput.value, 10);
    const cropPreset = cropPresetSelect?.value || 'original';
    const crop = computeCropRect(item.origW, item.origH, cropPreset);
    const targetKb = targetKbInput ? parseFloat(targetKbInput.value) : NaN;
    const targetBytes = Number.isFinite(targetKb) && targetKb >= 5 ? Math.round(targetKb * 1024) : null;

    let targetW = crop.fixedW || crop.sw;
    let targetH = crop.fixedH || crop.sh;
    if (Number.isFinite(maxW) && maxW >= 64 && targetW > maxW) {
      const ratio = maxW / targetW;
      targetW = maxW;
      targetH = Math.max(1, Math.round(targetH * ratio));
    }

    let blob = await encodeCanvas(item.img, crop, targetW, targetH, mime, quality, meta.lossy);

    // Optional Target Max Size (KB) binary-search solver
    if (targetBytes && blob && blob.size > targetBytes) {
      let curW = targetW;
      let curH = targetH;

      for (let scaleStep = 0; scaleStep < 5; scaleStep++) {
        if (meta.lossy) {
          const minBlob = await encodeCanvas(item.img, crop, curW, curH, mime, 0.14, true);
          if (minBlob && minBlob.size <= targetBytes) {
            let lo = 0.14;
            let hi = scaleStep === 0 ? quality : 0.9;
            let best = minBlob;
            for (let iter = 0; iter < 5; iter++) {
              const mid = (lo + hi) / 2;
              const probe = await encodeCanvas(item.img, crop, curW, curH, mime, mid, true);
              if (probe && probe.size <= targetBytes) {
                best = probe;
                lo = mid;
              } else {
                hi = mid;
              }
            }
            blob = best;
            targetW = curW;
            targetH = curH;
            break;
          }
          blob = minBlob || blob;
        } else {
          const pngProbe = await encodeCanvas(item.img, crop, curW, curH, mime, undefined, false);
          if (pngProbe) {
            blob = pngProbe;
            targetW = curW;
            targetH = curH;
            if (pngProbe.size <= targetBytes) break;
          }
        }

        curW = Math.max(64, Math.round(curW * 0.8));
        curH = Math.max(64, Math.round(curH * 0.8));
        targetW = curW;
        targetH = curH;
      }
    }

    if (item.outUrl) URL.revokeObjectURL(item.outUrl);
    item.outBlob = blob;
    item.outUrl = blob ? URL.createObjectURL(blob) : null;
    item.outW = targetW;
    item.outH = targetH;
    item.outExt = meta.ext;
  }

  async function processAll() {
    for (const item of items) {
      await processItem(item);
    }
    render();
  }

  function render() {
    const hasItems = items.length > 0;
    workspace.classList.toggle('hidden', !hasItems);
    dropzone.classList.toggle('compact', hasItems);
    downloadAllBtn.disabled = !hasItems;

    const totalOrig = items.reduce((sum, it) => sum + it.origSize, 0);
    const totalOut = items.reduce((sum, it) => sum + (it.outBlob?.size || 0), 0);
    const diffPct = totalOrig > 0 ? Math.round(((totalOrig - totalOut) / totalOrig) * 100) : 0;

    summaryEl.textContent =
      diffPct >= 0
        ? `${items.length} image${items.length === 1 ? '' : 's'} · ${formatBytes(totalOrig)} → ${formatBytes(totalOut)} (${diffPct}% smaller) · EXIF stripped`
        : `${items.length} image${items.length === 1 ? '' : 's'} · ${formatBytes(totalOrig)} → ${formatBytes(totalOut)} · EXIF stripped`;

    listEl.innerHTML = '';
    items.forEach((item, index) => {
      const outSize = item.outBlob?.size || 0;
      const pct = item.origSize > 0 ? Math.round(((item.origSize - outSize) / item.origSize) * 100) : 0;
      const outName = `${stripExtension(item.name)}.${item.outExt}`;

      const row = document.createElement('div');
      row.className = 'opt-row';
      row.innerHTML = `
        <img class="opt-thumb" src="${item.outUrl || item.origUrl}" alt="${outName}" />
        <div>
          <div class="opt-name">${outName}${item.wasHeic ? ' <span class="badge badge-neutral" style="font-size:10.5px;margin-left:4px;">HEIC</span>' : ''}</div>
          <div class="opt-stats tabular">
            <span>${item.outW} × ${item.outH}</span>
            <span>·</span>
            <span>${formatBytes(item.origSize)} → <strong>${formatBytes(outSize)}</strong></span>
            <span class="badge ${pct > 0 ? 'badge-success' : 'badge-neutral'}">
              ${pct > 0 ? `−${pct}%` : pct === 0 ? '0%' : `+${Math.abs(pct)}%`}
            </span>
          </div>
        </div>
        <div class="opt-actions" style="display:flex;gap:8px;align-items:center;">
          <button type="button" class="btn btn-secondary btn-sm" data-action="download">Download</button>
          <button type="button" class="mini-btn danger" data-action="remove" title="Remove">
            <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round"><path d="M18 6L6 18M6 6l12 12"/></svg>
          </button>
        </div>
      `;

      row.addEventListener('click', (e) => {
        const btn = e.target.closest('[data-action]');
        if (!btn) return;
        if (btn.dataset.action === 'download' && item.outBlob) {
          downloadBlob(item.outBlob, outName);
          trackEvent('export_optimized_images', { count: 1, format: formatSelect.value });
        } else if (btn.dataset.action === 'remove') {
          URL.revokeObjectURL(item.origUrl);
          if (item.outUrl) URL.revokeObjectURL(item.outUrl);
          items.splice(index, 1);
          render();
        }
      });

      listEl.appendChild(row);
    });
  }

  downloadAllBtn.addEventListener('click', async () => {
    if (!items.length) return;
    if (items.length === 1 && items[0].outBlob) {
      const it = items[0];
      downloadBlob(it.outBlob, `${stripExtension(it.name)}.${it.outExt}`);
      trackEvent('export_optimized_images', { count: 1, format: formatSelect.value });
      return;
    }

    const prevText = downloadAllBtn.textContent;
    downloadAllBtn.disabled = true;
    downloadAllBtn.textContent = 'Zipping…';

    try {
      const JSZip = await ensureJsZip();
      const zip = new JSZip();
      const usedNames = new Map();

      for (const item of items) {
        if (!item.outBlob) continue;
        const base = stripExtension(item.name);
        const count = (usedNames.get(base) || 0) + 1;
        usedNames.set(base, count);
        const suffix = count > 1 ? `-${count}` : '';
        zip.file(`${base}${suffix}.${item.outExt}`, item.outBlob);
      }

      const zipBlob = await zip.generateAsync({ type: 'blob' });
      downloadBlob(zipBlob, 'sac-norad-optimized-images.zip');
      trackEvent('export_optimized_images', { count: items.length, format: formatSelect.value });
      showToast(`Downloaded ${items.length} images (${formatBytes(zipBlob.size)})`);
    } catch (err) {
      console.error(err);
      showToast('Could not create ZIP archive.');
    } finally {
      downloadAllBtn.disabled = !items.length;
      downloadAllBtn.textContent = prevText;
    }
  });

  registerToolLoader('image-optimizer', (files) => addFiles(files));
  initImageStudioPro(() => (items.length ? items[items.length - 1] : null));
}
