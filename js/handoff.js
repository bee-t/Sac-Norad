// In-memory Tool Chaining & Universal Drop bus for Sac-Norad — Local File Studio
// Lets users pass single or multiple files directly between tools with zero re-uploading.

import { showToast, trackEvent } from './utils.js';

const loaders = new Map();
let routerNavigate = null;

const TOOL_LABELS = {
  'images-to-pdf': 'Images to PDF',
  'pdf-studio': 'PDF Studio',
  'compress-studio': 'Compress Studio',
  'redact-studio': 'Redact Studio',
  'file-vault': 'File Vault',
  'pdf-sign': 'PDF Sign & Watermark',
  'pdf-reader': 'PDF Reader',
  'image-optimizer': 'Image Optimizer',
  'audio-studio': 'Audio Studio',
  'screen-recorder': 'Screen & Mic Recorder',
  'ocr-studio': 'OCR Studio',
  'invoice-studio': 'Invoice Studio',
  'data-studio': 'Data Studio',
  'dev-studio': 'Dev Studio',
};

export function registerRouter(fn) {
  routerNavigate = fn;
}

export function registerToolLoader(route, loaderFn) {
  loaders.set(route, loaderFn);
}

export async function handoffFiles(targetRoute, files, sourceTool = '', opts = {}) {
  const list = Array.isArray(files) ? files.filter(Boolean) : files ? [files] : [];
  if (!list.length) return false;
  const loader = loaders.get(targetRoute);
  if (!loader) return false;

  if (routerNavigate) {
    routerNavigate(targetRoute, true);
  }

  // Wait two animation frames so the destination view is visible & measured before rendering
  await new Promise((r) => requestAnimationFrame(() => requestAnimationFrame(r)));
  await loader(list, opts);

  const label = TOOL_LABELS[targetRoute] || targetRoute;
  trackEvent('tool_chain', { from: sourceTool || 'universal', to: targetRoute });
  showToast(`Opened in ${label}`);
  return true;
}

export async function handoffFile(targetRoute, file, sourceTool = '', opts = {}) {
  return handoffFiles(targetRoute, file ? [file] : [], sourceTool, opts);
}
