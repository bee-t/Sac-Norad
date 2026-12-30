// Multi-Pass Real QR Validator (ZXing + jsQR), Pluggable AI Connector (Local / ComfyUI / ControlNet / Custom API),
// and Local Project Persistence Manager for Sac-Norad QR Art Studio.

import { ensureJsQr } from '../utils.js';

const ZXING_CDN = 'https://cdn.jsdelivr.net/npm/@zxing/library@0.21.3/umd/index.min.js';
let zxingPromise = null;

/** Lazy-load ZXing browser QR decoder (cached offline by sw.js). */
export function ensureZxing() {
  if (typeof window !== 'undefined' && window.ZXing?.QRCodeReader) {
    return Promise.resolve(window.ZXing);
  }
  if (!zxingPromise) {
    zxingPromise = new Promise((resolve, reject) => {
      const s = document.createElement('script');
      s.src = ZXING_CDN;
      s.async = true;
      s.onload = () => (window.ZXing?.QRCodeReader ? resolve(window.ZXing) : reject(new Error('ZXing unavailable')));
      s.onerror = () => {
        zxingPromise = null;
        reject(new Error('Failed to load ZXing'));
      };
      document.head.appendChild(s);
    });
  }
  return zxingPromise;
}

function decodeWithZxing(ZXing, canvas) {
  if (!ZXing?.QRCodeReader) return null;
  try {
    const lum = new ZXing.HTMLCanvasElementLuminanceSource(canvas);
    const bin = new ZXing.BinaryBitmap(new ZXing.HybridBinarizer(lum));
    return new ZXing.QRCodeReader().decode(bin).getText();
  } catch {
    return null;
  }
}

function decodeWithJsQr(jsQR, canvas) {
  if (!jsQR) return null;
  try {
    const g = canvas.getContext('2d', { willReadFrequently: true });
    const d = g.getImageData(0, 0, canvas.width, canvas.height);
    return jsQR(d.data, canvas.width, canvas.height, { inversionAttempts: 'dontInvert' })?.data || null;
  } catch {
    return null;
  }
}

function makeScaledCanvas(sourceCanvas, size, { blurPx = 0, deg = 0, bg = '#ffffff' } = {}) {
  const out = document.createElement('canvas');
  out.width = size;
  out.height = size;
  const g = out.getContext('2d', { willReadFrequently: true });
  g.fillStyle = bg;
  g.fillRect(0, 0, size, size);
  g.save();
  if (blurPx > 0) g.filter = `blur(${blurPx}px)`;
  if (deg !== 0) {
    g.translate(size / 2, size / 2);
    g.rotate((deg * Math.PI) / 180);
    g.drawImage(sourceCanvas, -size * 0.45, -size * 0.45, size * 0.9, size * 0.9);
  } else {
    g.drawImage(sourceCanvas, 0, 0, size, size);
  }
  g.restore();
  return out;
}

function makeJpegCanvas(sourceCanvas, size = 480, quality = 0.55) {
  return new Promise((resolve) => {
    const scaled = makeScaledCanvas(sourceCanvas, size);
    const dataUrl = scaled.toDataURL('image/jpeg', quality);
    const img = new Image();
    img.onload = () => {
      const out = document.createElement('canvas');
      out.width = size;
      out.height = size;
      const g = out.getContext('2d', { willReadFrequently: true });
      g.drawImage(img, 0, 0, size, size);
      resolve(out);
    };
    img.onerror = () => resolve(scaled);
    img.src = dataUrl;
  });
}

/**
 * Run real multi-pass QR decoding validation directly on the FINAL rendered artwork canvas!
 * Checks:
 * 1. Original resolution (1024px) — ZXing + jsQR
 * 2. Reduced resolution (320px) — ZXing + jsQR
 * 3. Simulated JPEG compression (Q=55) — ZXing + jsQR
 * 4. Blurred + tilted phone-camera stress test (240px, 0.9px blur, -4°) — ZXing + jsQR
 */
export async function runMultiPassValidation(exportCanvas, expectedPayload, qrInfo, { fullSuite = true } = {}) {
  const [jsQR, ZXing] = await Promise.all([
    ensureJsQr().catch(() => null),
    ensureZxing().catch(() => null),
  ]);

  const targetA = String(qrInfo?.encodedText || expectedPayload || '');
  const targetB = String(expectedPayload || '');
  const matches = (dec) => Boolean(dec && (dec === targetA || dec === targetB || dec.toLowerCase() === targetB.toLowerCase()));

  const checkCanvas = (cnv) => {
    const dJs = decodeWithJsQr(jsQR, cnv);
    const dZx = decodeWithZxing(ZXing, cnv);
    const decoded = dZx || dJs || '';
    return {
      ok: matches(dJs) || matches(dZx),
      jsqr: matches(dJs),
      zxing: matches(dZx),
      decoded,
    };
  };

  // Pass 1: Full original canvas (always run)
  const full = checkCanvas(exportCanvas);

  // Pass 2: Reduced resolution 320px (fast & always run)
  const reducedCnv = makeScaledCanvas(exportCanvas, 320);
  const reduced = checkCanvas(reducedCnv);

  let jpeg = { ok: reduced.ok, jsqr: reduced.jsqr, zxing: reduced.zxing, decoded: reduced.decoded, skipped: !fullSuite };
  let camera = { ok: reduced.ok, jsqr: reduced.jsqr, zxing: reduced.zxing, decoded: reduced.decoded, skipped: !fullSuite };

  if (fullSuite) {
    const jpegCnv = await makeJpegCanvas(exportCanvas, 480, 0.55);
    jpeg = checkCanvas(jpegCnv);
    const camCnv = makeScaledCanvas(exportCanvas, 240, { blurPx: 0.9, deg: -4 });
    camera = checkCanvas(camCnv);
  }

  const passedCount = [full.ok, reduced.ok, jpeg.ok, camera.ok].filter(Boolean).length;
  let status = 'unscannable';
  if (full.ok && reduced.ok && (jpeg.ok || camera.ok)) status = 'valid';
  else if (full.ok || reduced.ok) status = 'needs_adjustment';

  return {
    status, // 'valid' | 'needs_adjustment' | 'unscannable'
    passedCount,
    totalChecks: 4,
    decoded: full.decoded || reduced.decoded || jpeg.decoded || camera.decoded || '',
    hasZxing: Boolean(ZXing),
    hasJsQr: Boolean(jsQR),
    checks: {
      full,
      reduced,
      jpeg,
      camera,
    },
  };
}

/**
 * Render a clean black-and-white structural reference QR canvas (used for Before/After comparison AND ControlNet conditioning!).
 */
export function buildStructuralQrCanvas(qrInfo, { sizePx = 512, quiet = 4, fg = '#000000', bg = '#ffffff' } = {}) {
  const c = document.createElement('canvas');
  c.width = sizePx;
  c.height = sizePx;
  const g = c.getContext('2d', { willReadFrequently: true });
  g.fillStyle = bg;
  g.fillRect(0, 0, sizePx, sizePx);
  const { size, matrix } = qrInfo;
  const cell = sizePx / (size + quiet * 2);
  g.fillStyle = fg;
  for (let r = 0; r < size; r++) {
    for (let col = 0; col < size; col++) {
      if (matrix[r][col]) {
        g.fillRect((col + quiet) * cell - 0.25, (r + quiet) * cell - 0.25, cell + 0.5, cell + 0.5);
      }
    }
  }
  return c;
}

/**
 * Pluggable AI Image-Generation Provider Connector.
 * Supports:
 * - 'local': Built-in prompt-driven procedural renderer (100% offline, instant, zero keys)
 * - 'a1111': Stable Diffusion WebUI (Automatic1111) + ControlNet QR conditioning
 * - 'comfyui': Local ComfyUI API endpoint
 * - 'custom': Any OpenAI/Replicate/custom JSON proxy endpoint expecting { prompt, reference_qr_png, creativity, detail }
 */
export async function requestExternalAiArtwork({
  provider = 'local',
  endpoint = '',
  apiKey = '',
  prompt = '',
  creativity = 0.65,
  detail = 0.72,
  seed = 1,
  structuralCanvas,
}) {
  if (provider === 'local' || !endpoint.trim()) {
    return { mode: 'local', image: null };
  }

  const baseUrl = endpoint.trim().replace(/\/+$/, '');
  const qrDataUrl = structuralCanvas.toDataURL('image/png');
  const qrB64 = qrDataUrl.split(',')[1];
  const headers = { 'Content-Type': 'application/json' };
  if (apiKey.trim()) headers.Authorization = `Bearer ${apiKey.trim()}`;

  const loadImg = (src) =>
    new Promise((resolve, reject) => {
      const im = new Image();
      im.crossOrigin = 'anonymous';
      im.onload = () => resolve(im);
      im.onerror = () => reject(new Error('Could not decode generated image'));
      im.src = src;
    });

  if (provider === 'a1111') {
    const res = await fetch(`${baseUrl}/sdapi/v1/txt2img`, {
      method: 'POST',
      headers,
      body: JSON.stringify({
        prompt,
        negative_prompt: 'blurry, low contrast, distorted finder squares, illegible qr',
        steps: Math.round(18 + detail * 16),
        cfg_scale: 7.5,
        width: 768,
        height: 768,
        seed,
        alwayson_scripts: {
          controlnet: {
            args: [
              {
                enabled: true,
                input_image: qrB64,
                module: 'none',
                model: 'control_v1p_sd15_qrcode_monster',
                weight: Number((1.35 - creativity * 0.45).toFixed(2)),
                guidance_start: 0.08,
                guidance_end: 0.92,
              },
            ],
          },
        },
      }),
    });
    if (!res.ok) throw new Error(`SD WebUI HTTP ${res.status}`);
    const data = await res.json();
    if (!data.images?.[0]) throw new Error('No image returned from SD WebUI');
    return { mode: 'a1111', image: await loadImg(`data:image/png;base64,${data.images[0]}`) };
  }

  // Generic / ComfyUI proxy endpoint contract: POST JSON -> returns { image_base64 } or { image_url } or { data: [{ b64_json | url }] }
  const res = await fetch(baseUrl, {
    method: 'POST',
    headers,
    body: JSON.stringify({
      provider,
      prompt,
      reference_qr_png: qrDataUrl,
      creativity,
      detail,
      seed,
    }),
  });
  if (!res.ok) throw new Error(`AI API HTTP ${res.status}`);
  const data = await res.json();
  const b64 = data.image_base64 || data.image || data.data?.[0]?.b64_json;
  const url = data.image_url || data.url || data.data?.[0]?.url;
  if (b64) {
    const src = b64.startsWith('data:') ? b64 : `data:image/png;base64,${b64}`;
    return { mode: provider, image: await loadImg(src) };
  }
  if (url) {
    return { mode: provider, image: await loadImg(url) };
  }
  throw new Error('Unexpected AI API response format');
}

// --- Local Project Persistence Manager ---
const PROJECTS_KEY = 'sac-norad-qr-art-projects-v1';

export const EXAMPLE_PROJECTS = [
  {
    id: 'ex-botanical',
    name: 'Botanical Garden Link',
    isExample: true,
    updatedAt: 'Preset',
    config: {
      contentType: 'url',
      payload: 'https://sac-norad.net',
      style: 'botanical',
      ecLevel: 'H',
      quiet: 4,
      minVersion: 3,
      fg: '#1a3a2a',
      bg: '#ffffff',
      palette: 'mono',
      doodleSeed: 7,
      aiPrompt: 'Create a sophisticated botanical QR code illustration with delicate leaves, flowers, vines and organic hand-drawn lines.',
      aiCreativity: 0.65,
      aiDetail: 0.8,
    },
  },
  {
    id: 'ex-topo',
    name: 'Swiss Alpine Topo Map',
    isExample: true,
    updatedAt: 'Preset',
    config: {
      contentType: 'url',
      payload: 'https://sac-norad.net/#map-3d',
      style: 'topo',
      ecLevel: 'M',
      quiet: 4,
      minVersion: 3,
      fg: '#1e293b',
      bg: '#f7f4ec',
      palette: 'mono',
      doodleSeed: 12,
      aiPrompt: 'Swiss alpine topographic contour map with concentric elevation lines and mountain ridges.',
      aiCreativity: 0.55,
      aiDetail: 0.85,
    },
  },
  {
    id: 'ex-doodle',
    name: 'Hand-Drawn Doodle QR',
    isExample: true,
    updatedAt: 'Preset',
    config: {
      contentType: 'url',
      payload: 'https://sac-norad.net',
      style: 'doodle',
      doodleInk: '#000000',
      doodleNote: 'hi! visit sac-norad.net',
      ecLevel: 'L',
      quiet: 4,
      minVersion: 3,
      fg: '#000000',
      bg: '#ffffff',
      palette: 'mono',
      doodleSeed: 1,
    },
  },
  {
    id: 'ex-icons',
    name: 'Risograph Doodle Icons',
    isExample: true,
    updatedAt: 'Preset',
    config: {
      contentType: 'url',
      payload: 'https://sac-norad.net',
      style: 'icons',
      doodleInk: '#1c3aa9',
      doodleNote: 'Hi!',
      ecLevel: 'M',
      quiet: 4,
      minVersion: 3,
      fg: '#1c3aa9',
      bg: '#ffffff',
      palette: 'mono',
      doodleSeed: 1,
    },
  },
];

export function listSavedProjects() {
  try {
    const raw = localStorage.getItem(PROJECTS_KEY);
    const parsed = raw ? JSON.parse(raw) : [];
    return Array.isArray(parsed) ? parsed : [];
  } catch {
    return [];
  }
}

function writeSavedProjects(list) {
  try {
    localStorage.setItem(PROJECTS_KEY, JSON.stringify(list.slice(0, 30)));
    return true;
  } catch {
    return false;
  }
}

export function saveProjectRecord({ id, name, config, thumbDataUrl, drawingDataUrl }) {
  const list = listSavedProjects();
  const now = new Date().toISOString();
  const projId = id || `qra-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`;
  const record = {
    id: projId,
    name: (name || 'Untitled QR Art').trim().slice(0, 60),
    updatedAt: now,
    thumbDataUrl: thumbDataUrl || '',
    drawingDataUrl: drawingDataUrl || '',
    config,
  };
  const idx = list.findIndex((p) => p.id === projId);
  if (idx >= 0) list[idx] = record;
  else list.unshift(record);
  writeSavedProjects(list);
  return record;
}

export function duplicateProjectRecord(id) {
  const list = listSavedProjects();
  const src = list.find((p) => p.id === id);
  if (!src) return null;
  const copy = {
    ...src,
    id: `qra-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
    name: `${src.name} (Copy)`,
    updatedAt: new Date().toISOString(),
  };
  list.unshift(copy);
  writeSavedProjects(list);
  return copy;
}

export function renameProjectRecord(id, nextName) {
  const list = listSavedProjects();
  const item = list.find((p) => p.id === id);
  if (!item || !nextName.trim()) return null;
  item.name = nextName.trim().slice(0, 60);
  item.updatedAt = new Date().toISOString();
  writeSavedProjects(list);
  return item;
}

export function deleteProjectRecord(id) {
  const list = listSavedProjects().filter((p) => p.id !== id);
  writeSavedProjects(list);
  return list;
}
