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
};

function loadScriptVerified(lib) {
  if (lib.ready()) return Promise.resolve();
  if (scriptPromises.has(lib.url)) return scriptPromises.get(lib.url);

  const promise = new Promise((resolve, reject) => {
    const s = document.createElement('script');
    s.src = lib.url;
    s.integrity = lib.integrity;
    s.crossOrigin = 'anonymous';
    s.async = true;
    s.onload = () => resolve();
    s.onerror = () => {
      scriptPromises.delete(lib.url);
      reject(new Error(`Failed to load ${lib.url}`));
    };
    document.head.appendChild(s);
  });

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

export async function ensureTesseract() {
  await loadScriptVerified(CDN_LIBS.tesseract);
  return window.Tesseract;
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

// Cookieless, zero-PII aggregate event helper (never sends filenames or file contents)
export function trackEvent(name, data) {
  try {
    if (typeof window.umami?.track === 'function') {
      if (data) window.umami.track(name, data);
      else window.umami.track(name);
    }
  } catch {
    // ignore if offline or blocked
  }
}
