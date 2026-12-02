// In-memory Tool Chaining bus for Sac-Norad — Local File Studio
// Lets users pass generated PDFs directly between tools without downloading & re-uploading.

import { showToast, trackEvent } from './utils.js';

const loaders = new Map();
let routerNavigate = null;

const TOOL_LABELS = {
  'pdf-studio': 'PDF Studio',
  'compress-studio': 'Compress Studio',
  'pdf-sign': 'PDF Sign & Watermark',
  'pdf-reader': 'PDF Reader',
};

export function registerRouter(fn) {
  routerNavigate = fn;
}

export function registerToolLoader(route, loaderFn) {
  loaders.set(route, loaderFn);
}

export async function handoffFile(targetRoute, file, sourceTool = '') {
  if (!file) return false;
  const loader = loaders.get(targetRoute);
  if (!loader) return false;

  if (routerNavigate) {
    routerNavigate(targetRoute, true);
  }

  // Wait one animation frame so the destination view is visible & measured before rendering
  await new Promise((r) => requestAnimationFrame(() => requestAnimationFrame(r)));
  await loader(file);

  const label = TOOL_LABELS[targetRoute] || targetRoute;
  trackEvent('tool_chain', { from: sourceTool, to: targetRoute });
  showToast(`Opened in ${label}`);
  return true;
}
