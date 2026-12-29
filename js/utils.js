// Shared utilities for Sac-Norad — Local File Studio (sac-norad.net)

let pdfJsPromise = null;
const scriptPromises = new Map();

export const CDN_LIBS = {
  pdfLib: {
    url: 'https://cdn.jsdelivr.net/npm/pdf-lib@1.17.1/dist/pdf-lib.min.js',
    integrity: 'sha384-weMABwrltA6jWR8DDe9Jp5blk+tZQh7ugpCsF3JwSA53WZM9/14PjS5LAJNHNjAI',
    ready: () => Boolean(window.PDFLib?.PDFDocument),
  },
  jsZip: {
    url: 'https://cdn.jsdelivr.net/npm/jszip@3.10.1/dist/jszip.min.js',
    integrity: 'sha384-+mbV2IY1Zk/X1p/nWllGySJSUN8uMs+gUAN10Or95UBH0fpj6GfKgPmgC5EXieXG',
    ready: () => typeof window.JSZip === 'function',
  },
  lameJs: {
    url: 'https://cdn.jsdelivr.net/npm/lamejs@1.2.1/lame.min.js',
    integrity: 'sha384-xuasJXVcyv3hZq0eYpelEkBC8l4yufatZXDsKuyCU2rqfhDCb+ftuE/mSfZAteiK',
    ready: () => Boolean(window.lamejs?.Mp3Encoder),
  },
  qrCode: {
    url: 'https://cdn.jsdelivr.net/npm/qrcode-generator@1.4.4/qrcode.min.js',
    integrity: 'sha384-lQXOAyZwHXE55JFyrOMB7nY2Wv+m5ZWNtJcHrd1rceRQXAYNLak8ukN5TjBTcIwz',
    ready: () => typeof window.qrcode === 'function',
  },
  jsQr: {
    url: 'https://cdn.jsdelivr.net/npm/jsqr@1.4.0/dist/jsQR.js',
    integrity: 'sha384-b5Ya4Bq3qCyz39m2ISh+4DxjAIljdeFwK/BsXLuj9gugaNwAcj/ia15fxNZL9Nlx',
    ready: () => typeof window.jsQR === 'function',
  },
  tesseract: {
    url: 'https://cdn.jsdelivr.net/npm/tesseract.js@5.1.1/dist/tesseract.min.js',
    integrity: 'sha384-GJqSu7vueQ9qN0E9yLPb3Wtpd7OrgK8KmYzC8T1IysG1bcvxvIO4qtYR/D3A991F',
    ready: () => Boolean(window.Tesseract?.createWorker),
  },
  katexJs: {
    url: 'https://cdn.jsdelivr.net/npm/katex@0.16.11/dist/katex.min.js',
    integrity: 'sha384-7zkQWkzuo3B5mTepMUcHkMB5jZaolc2xDwL6VFqjFALcbeS9Ggm/Yr2r3Dy4lfFg',
    ready: () => Boolean(window.katex?.renderToString),
  },
  katexCss: {
    url: 'https://cdn.jsdelivr.net/npm/katex@0.16.11/dist/katex.min.css',
    integrity: 'sha384-nB0miv6/jRmo5UMMR1wu3Gz6NLsoTkbqJghGIsx//Rlm+ZU03BU6SQNC66uf4l5+',
  },
  heic2any: {
    url: 'https://cdn.jsdelivr.net/npm/heic2any@0.0.4/dist/heic2any.min.js',
    integrity: 'sha384-OTofQ0MEeiSgh62havBcemCIK0gqj809wX6UA0uPISNMRnR6NZyCdGzX3SbLrgwL',
    ready: () => typeof window.heic2any === 'function',
  },
  sheetJs: {
    url: 'https://cdn.jsdelivr.net/npm/xlsx@0.18.5/dist/xlsx.full.min.js',
    integrity: 'sha384-vtjasyidUo0kW94K5MXDXntzOJpQgBKXmE7e2Ga4LG0skTTLeBi97eFAXsqewJjw',
    ready: () => Boolean(window.XLSX?.read),
  },
};

let umdScriptChain = Promise.resolve();

function loadScriptVerified(lib) {
  if (lib.ready()) return Promise.resolve();
  if (scriptPromises.has(lib.url)) return scriptPromises.get(lib.url);

  const promise = umdScriptChain.then(
    () =>
      new Promise((resolve, reject) => {
        if (lib.ready()) {
          resolve();
          return;
        }
        const hadDefine = 'define' in window;
        const prevDefine = window.define;
        if (prevDefine && prevDefine.amd) window.define = undefined;
        const restore = () => {
          if (hadDefine) window.define = prevDefine;
        };
        const s = document.createElement('script');
        s.src = lib.url;
        s.integrity = lib.integrity;
        s.crossOrigin = 'anonymous';
        s.async = true;
        s.onload = () => {
          restore();
          resolve();
        };
        s.onerror = () => {
          restore();
          scriptPromises.delete(lib.url);
          reject(new Error(`Failed to load ${lib.url}`));
        };
        document.head.appendChild(s);
      })
  );

  umdScriptChain = promise.catch(() => {});
  scriptPromises.set(lib.url, promise);
  return promise;
}

export async function ensurePdfLib() {
  await loadScriptVerified(CDN_LIBS.pdfLib);
  return window.PDFLib;
}

export async function ensureJsZip() {
  await loadScriptVerified(CDN_LIBS.jsZip);
  return window.JSZip;
}

export async function ensureLameJs() {
  await loadScriptVerified(CDN_LIBS.lameJs);
  return window.lamejs;
}

export async function ensureQrCode() {
  await loadScriptVerified(CDN_LIBS.qrCode);
  return window.qrcode;
}

export async function ensureJsQr() {
  await loadScriptVerified(CDN_LIBS.jsQr);
  return window.jsQR;
}

export async function ensureTesseract() {
  await loadScriptVerified(CDN_LIBS.tesseract);
  return window.Tesseract;
}

export async function ensureHeic2Any() {
  await loadScriptVerified(CDN_LIBS.heic2any);
  return window.heic2any;
}

export async function ensureSheetJs() {
  await loadScriptVerified(CDN_LIBS.sheetJs);
  return window.XLSX;
}

let katexCssLoaded = false;
export async function ensureKatex() {
  if (!katexCssLoaded && !document.querySelector(`link[href="${CDN_LIBS.katexCss.url}"]`)) {
    const link = document.createElement('link');
    link.rel = 'stylesheet';
    link.href = CDN_LIBS.katexCss.url;
    link.integrity = CDN_LIBS.katexCss.integrity;
    link.crossOrigin = 'anonymous';
    document.head.appendChild(link);
    katexCssLoaded = true;
  }
  await loadScriptVerified(CDN_LIBS.katexJs);
  return window.katex;
}

export function preloadForRoute(route) {
  switch (route) {
    case 'images-to-pdf':
    case 'invoice-studio':
      ensurePdfLib().catch(() => {});
      break;
    case 'pdf-studio':
    case 'compress-studio':
      ensurePdfLib().catch(() => {});
      ensureJsZip().catch(() => {});
      break;
    case 'redact-studio':
    case 'pdf-sign':
      ensurePdfLib().catch(() => {});
      break;
    case 'image-optimizer':
    case 'file-vault':
      ensureJsZip().catch(() => {});
      break;
    case 'audio-studio':
      ensureLameJs().catch(() => {});
      break;
    case 'qr-studio':
      ensureQrCode().catch(() => {});
      ensurePdfLib().catch(() => {});
      break;
    case 'data-studio':
      ensureKatex().catch(() => {});
      break;
    default:
      break;
  }
}

export function uid() {
  return Math.random().toString(36).slice(2, 10) + Date.now().toString(36).slice(-4);
}

export function formatBytes(bytes) {
  if (!Number.isFinite(bytes) || bytes <= 0) return '0 B';
  const units = ['B', 'KB', 'MB', 'GB'];
  const exp = Math.min(Math.floor(Math.log(bytes) / Math.log(1024)), units.length - 1);
  const val = bytes / Math.pow(1024, exp);
  return `${val < 10 && exp > 0 ? val.toFixed(1) : Math.round(val)} ${units[exp]}`;
}

export function formatTime(seconds) {
  if (!Number.isFinite(seconds) || seconds < 0) return '0:00.0';
  const mins = Math.floor(seconds / 60);
  const secs = seconds % 60;
  return `${mins}:${secs < 10 ? '0' : ''}${secs.toFixed(1)}`;
}

export function sanitizeFilename(name, fallback = 'sac-norad-export') {
  const cleaned = (name || '')
    .trim()
    .replace(/[<>:"/\\|?*\x00-\x1F]/g, '-')
    .replace(/\s+/g, ' ');
  return cleaned || fallback;
}

export function stripExtension(filename) {
  return (filename || 'file').replace(/\.[^/.]+$/, '');
}

export function downloadBlob(blob, filename) {
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = filename;
  document.body.appendChild(a);
  a.click();
  a.remove();
  setTimeout(() => URL.revokeObjectURL(url), 4000);
}

export function showToast(message, duration = 3000) {
  const container = document.getElementById('toast-container');
  if (!container) return;
  const el = document.createElement('div');
  el.className = 'toast';
  el.textContent = message;
  container.appendChild(el);
  setTimeout(() => {
    el.style.opacity = '0';
    el.style.transform = 'translateY(6px)';
    el.style.transition = 'opacity 0.2s ease, transform 0.2s ease';
    setTimeout(() => el.remove(), 220);
  }, duration);
}

export function bindDropzone(dropzoneEl, inputEl, onFiles) {
  if (!dropzoneEl || !inputEl) return;

  dropzoneEl.addEventListener('click', (e) => {
    if (e.target.closest('button') && e.target !== dropzoneEl) return;
    inputEl.click();
  });

  dropzoneEl.addEventListener('keydown', (e) => {
    if (e.key === 'Enter' || e.key === ' ') {
      e.preventDefault();
      inputEl.click();
    }
  });

  inputEl.addEventListener('change', () => {
    const files = Array.from(inputEl.files || []);
    if (files.length) onFiles(files);
    inputEl.value = '';
  });

  ['dragenter', 'dragover'].forEach((evt) => {
    dropzoneEl.addEventListener(evt, (e) => {
      e.preventDefault();
      e.stopPropagation();
      dropzoneEl.classList.add('drag-over');
    });
  });

  ['dragleave', 'drop'].forEach((evt) => {
    dropzoneEl.addEventListener(evt, (e) => {
      e.preventDefault();
      e.stopPropagation();
      dropzoneEl.classList.remove('drag-over');
    });
  });

  dropzoneEl.addEventListener('drop', (e) => {
    const files = Array.from(e.dataTransfer?.files || []);
    if (files.length) onFiles(files);
  });
}

export async function loadPdfJs() {
  if (!pdfJsPromise) {
    pdfJsPromise = import('https://cdn.jsdelivr.net/npm/pdfjs-dist@4.4.168/build/pdf.min.mjs').then((lib) => {
      lib.GlobalWorkerOptions.workerSrc = 'https://cdn.jsdelivr.net/npm/pdfjs-dist@4.4.168/build/pdf.worker.min.mjs';
      return lib;
    });
  }
  return pdfJsPromise;
}

export function loadImageElement(src) {
  return new Promise((resolve, reject) => {
    const img = new Image();
    img.onload = () => resolve(img);
    img.onerror = reject;
    img.src = src;
  });
}

// =========================================================================
// Shared Browser-Local HEIC / HEIF (iPhone Photo) Detection & Decoding
// =========================================================================
const HEIC_EXT_RE = /\.(heic|heif|hif)$/i;
const HEIC_MIME_RE = /^image\/hei[cf](-sequence)?$/i;
const IMG_EXT_RE = /\.(png|jpe?g|webp|gif|bmp|avif|svg|ico|heic|heif|hif)$/i;
const HEIC_BRANDS = new Set(['heic', 'heix', 'hevc', 'hevx', 'heim', 'heis', 'hevm', 'hevs', 'mif1', 'msf1']);

export function isHeicFile(file) {
  if (!file) return false;
  return HEIC_MIME_RE.test(file.type || '') || HEIC_EXT_RE.test(file.name || '');
}

export function isImageFile(file) {
  if (!file) return false;
  return (
    (file.type && file.type.startsWith('image/')) ||
    isHeicFile(file) ||
    IMG_EXT_RE.test(file.name || '')
  );
}

export async function hasHeicMagicBytes(file) {
  try {
    if (!file || file.size < 12) return false;
    const buf = await file.slice(0, 16).arrayBuffer();
    const u8 = new Uint8Array(buf);
    const box = String.fromCharCode(u8[4], u8[5], u8[6], u8[7]);
    if (box !== 'ftyp') return false;
    const brand = String.fromCharCode(u8[8], u8[9], u8[10], u8[11]).toLowerCase();
    return HEIC_BRANDS.has(brand);
  } catch {
    return false;
  }
}

async function tryNativeHeicToJpeg(file, quality = 0.94) {
  // Safari on macOS / iOS decodes HEIC/ProRAW natively in hardware (~20ms, zero library load)
  try {
    let w = 0;
    let h = 0;
    let drawSrc = null;
    let cleanup = null;

    if (typeof createImageBitmap === 'function') {
      const bmp = await createImageBitmap(file);
      w = bmp.width;
      h = bmp.height;
      drawSrc = bmp;
      cleanup = () => bmp.close?.();
    } else {
      const url = URL.createObjectURL(file);
      const im = await loadImageElement(url);
      w = im.naturalWidth;
      h = im.naturalHeight;
      drawSrc = im;
      cleanup = () => URL.revokeObjectURL(url);
    }

    if (!w || !h) {
      cleanup?.();
      return null;
    }

    const canvas = document.createElement('canvas');
    canvas.width = w;
    canvas.height = h;
    canvas.getContext('2d').drawImage(drawSrc, 0, 0);
    cleanup?.();

    const blob = await new Promise((resolve) => canvas.toBlob(resolve, 'image/jpeg', quality));
    return blob && blob.size > 0 ? blob : null;
  } catch {
    return null;
  }
}

export async function normalizeImageFile(file, opts = {}) {
  if (!file) return file;
  const { silent = false, quality = 0.94 } = opts;

  let heic = isHeicFile(file);
  if (!heic && (!file.type || file.type === 'application/octet-stream')) {
    heic = await hasHeicMagicBytes(file);
  }
  if (!heic) return file;

  if (!silent) {
    showToast(`Decoding iPhone HEIC locally (${file.name})…`, 2600);
  }

  let outBlob = await tryNativeHeicToJpeg(file, quality);
  if (!outBlob) {
    const heic2any = await ensureHeic2Any();
    const res = await heic2any({
      blob: file,
      toType: 'image/jpeg',
      quality,
    });
    outBlob = Array.isArray(res) ? res[0] : res;
  }

  if (!outBlob) {
    throw new Error(`Could not decode HEIC file ${file.name}`);
  }

  const outName = `${stripExtension(file.name)}.jpg`;
  const converted = new File([outBlob], outName, {
    type: outBlob.type || 'image/jpeg',
    lastModified: file.lastModified || Date.now(),
  });
  converted.wasHeic = true;
  converted.originalName = file.name;
  converted.originalSize = file.size;
  converted.originalType = file.type || 'image/heic';
  trackEvent('heic_decode_local');
  return converted;
}

export async function normalizeImageFiles(files) {
  const list = Array.from(files || []);
  const heicCount = list.filter((f) => isHeicFile(f)).length;
  if (heicCount > 1) {
    showToast(`Decoding ${heicCount} iPhone HEIC photos locally…`, 3200);
  }
  const out = [];
  for (const f of list) {
    try {
      out.push(await normalizeImageFile(f, { silent: heicCount > 1 }));
    } catch (err) {
      console.error('HEIC decode failed:', err);
      showToast(`Could not decode HEIC: ${f.name}`);
    }
  }
  return out;
}

// Cookieless, zero-PII aggregate event helper (never sends filenames or file contents).
// Supports an offline-safe local queue so events fired while offline (e.g. PWA standalone launches)
// flush cleanly to Umami the next time the device is online.
const PENDING_EVENTS_KEY = 'sn_pending_events_v1';
let pendingFlushBound = false;

function readPendingEvents() {
  try {
    const raw = JSON.parse(localStorage.getItem(PENDING_EVENTS_KEY) || '[]');
    return Array.isArray(raw) ? raw.slice(-20) : [];
  } catch {
    return [];
  }
}

function writePendingEvents(list) {
  try {
    if (!list.length) localStorage.removeItem(PENDING_EVENTS_KEY);
    else localStorage.setItem(PENDING_EVENTS_KEY, JSON.stringify(list.slice(-20)));
  } catch {
    // ignore storage quota / private mode
  }
}

export function flushPendingEvents() {
  try {
    if (navigator.onLine === false || typeof window.umami?.track !== 'function') return;
    const queued = readPendingEvents();
    if (!queued.length) return;
    writePendingEvents([]);
    for (const item of queued) {
      if (!item || typeof item.name !== 'string') continue;
      if (item.data) window.umami.track(item.name, item.data);
      else window.umami.track(item.name);
    }
  } catch {
    // ignore if blocked
  }
}

function bindPendingFlush() {
  if (pendingFlushBound || typeof window === 'undefined') return;
  pendingFlushBound = true;
  window.addEventListener('online', () => setTimeout(flushPendingEvents, 600));
  window.addEventListener('load', () => setTimeout(flushPendingEvents, 1400));
}

export function trackEvent(name, data, { queueOffline = false } = {}) {
  try {
    if (window.location.search.includes('testRun=')) return;
    bindPendingFlush();
    if (navigator.onLine !== false && typeof window.umami?.track === 'function') {
      if (data) window.umami.track(name, data);
      else window.umami.track(name);
      return;
    }
    if (queueOffline) {
      const queued = readPendingEvents();
      queued.push({ name, data: data || null });
      writePendingEvents(queued);
      // Retry shortly in case Umami defer script was simply still loading
      if (navigator.onLine !== false) {
        setTimeout(flushPendingEvents, 1800);
      }
    }
  } catch {
    // ignore if offline or blocked
  }
}
