// Sac-Norad Service Worker — Full Offline PWA Support (sac-norad.net)

const APP_CACHE = 'sac-norad-app-v162';
const CDN_CACHE = 'sac-norad-cdn-v1';

const APP_ASSETS = [
  './',
  './index.html',
  './manifest.json',
  './favicon.svg',
  './icons/icon-192.png',
  './icons/icon-512.png',
  './icons/apple-touch-icon.png',
  './css/styles.css',
  './css/styles.css?v=162',
  './js/app.js',
  './js/app.js?v=162',
  './js/customSelect.js',
  './js/uxEnhancements.js',
  './js/uxEnhancements.js?v=162',
  './js/i18n.js',
  './js/i18n.js?v=118',
  './js/i18nDeep.js',
  './js/studioRail.js',
  './js/utils.js',
  './js/handoff.js',
  './js/deviceHandoff.js',
  './js/universalClipboard.js',
  './js/spotlight.js',
  './js/tools/imagesToPdf.js',
  './js/tools/pdfStudio.js',
  './js/tools/pdfStudioPro.js',
  './js/tools/officeConverter.js',
  './js/tools/moreConverters.js',
  './js/tools/compressStudio.js',
  './js/tools/redactStudio.js',
  './js/tools/fileVault.js',
  './js/tools/pdfSign.js',
  './js/tools/pdfReader.js',
  './js/tools/invoiceStudio.js',
  './js/tools/businessCalc.js',
  './js/tools/imageOptimizer.js',
  './js/tools/imageFilters.js',
  './js/tools/imageStudioPro.js',
  './js/tools/audioStudio.js',
  './js/tools/gifEncoder.js',
  './js/tools/audioStudioPro.js',
  './js/tools/screenRecorder.js',
  './js/tools/ocrStudio.js',
  './js/tools/dataStudio.js',
  './js/tools/diagramStudio.js',
  './js/tools/whiteboardData.js',
  './js/tools/whiteboardStudio.js',
  './js/tools/map3dEngine.js',
  './js/tools/map3dStudio.js',
  './js/tools/city3dStudio.js',
  './js/tools/city3dBundle.js',
  './js/tools/latexIde.js',
  './js/tools/latexRenderer.js',
  './js/tools/latexWorkspace.js',
  './js/tools/latexImporter.js',
  './js/tools/fileDataExtras.js',
  './js/tools/devStudio.js',
  './js/tools/devStudioExtra.js',
  './js/tools/devStudioPro.js',
  './js/tools/devStudioAssets.js',
  './js/tools/playgroundEngines.js',
  './js/tools/playgroundEditor.js',
  './js/tools/designCssPro.js',
  './js/tools/textSocialPro.js',
  './js/tools/qrStudio.js',
  './js/tools/qrArtEngine.js',
  './js/tools/qrDoodleStickers.js',
  './js/tools/qrDoodleRenderer.js',
  './js/tools/doodleQrEngine.js',
  './js/tools/vendor/mp4-muxer.js',
  './js/tools/qrArtStyles.js',
  './js/tools/qrValidatorAi.js',
  './js/tools/qrArtStudio.js',
  './js/tools/calcEngine.js',
  './js/tools/utilitiesPro.js',
  './js/tools/studentTools.js',
  './js/tools/accountantTools.js',
  './js/tools/everydayTools.js',
];

const CDN_ASSETS = [
  'https://cdn.jsdelivr.net/npm/pdf-lib@1.17.1/dist/pdf-lib.min.js',
  'https://cdn.jsdelivr.net/npm/jszip@3.10.1/dist/jszip.min.js',
  'https://cdn.jsdelivr.net/npm/lamejs@1.2.1/lame.min.js',
  'https://cdn.jsdelivr.net/npm/qrcode-generator@1.4.4/qrcode.min.js',
  'https://cdn.jsdelivr.net/npm/jsqr@1.4.0/dist/jsQR.js',
  'https://cdn.jsdelivr.net/npm/@zxing/library@0.21.3/umd/index.min.js',
  'https://cdn.jsdelivr.net/npm/pdfjs-dist@4.4.168/build/pdf.min.mjs',
  'https://cdn.jsdelivr.net/npm/pdfjs-dist@4.4.168/build/pdf.worker.min.mjs',
  'https://cdn.jsdelivr.net/npm/katex@0.16.11/dist/katex.min.js',
  'https://cdn.jsdelivr.net/npm/katex@0.16.11/dist/katex.min.css',
  'https://cdn.jsdelivr.net/npm/xlsx@0.18.5/dist/xlsx.full.min.js',
  'https://cdn.jsdelivr.net/npm/heic2any@0.0.4/dist/heic2any.min.js',
];

const CACHEABLE_EXTERNAL_HOSTS = new Set([
  'cdn.jsdelivr.net',
  'esm.sh',
  'fonts.googleapis.com',
  'fonts.gstatic.com',
]);

self.addEventListener('install', (event) => {
  event.waitUntil(
    (async () => {
      const appCache = await caches.open(APP_CACHE);
      await appCache.addAll(APP_ASSETS);

      // Pre-warm pinned third-party libraries so every tool works offline immediately
      const cdnCache = await caches.open(CDN_CACHE);
      await Promise.allSettled(
        CDN_ASSETS.map(async (url) => {
          const existing = await cdnCache.match(url);
          if (existing) return;
          const res = await fetch(url, { mode: 'cors' });
          if (res.ok) await cdnCache.put(url, res);
        })
      );

      await self.skipWaiting();
    })()
  );
});

self.addEventListener('activate', (event) => {
  event.waitUntil(
    (async () => {
      const keys = await caches.keys();
      await Promise.all(
        keys
          .filter((k) => k !== APP_CACHE && k !== CDN_CACHE)
          .map((k) => caches.delete(k))
      );
      await self.clients.claim();
    })()
  );
});

self.addEventListener('fetch', (event) => {
  const { request } = event;
  if (request.method !== 'GET') return;

  const url = new URL(request.url);

  // Never intercept test runner traffic
  if (url.pathname.endsWith('/tests.html') || url.searchParams.has('testRun')) {
    return;
  }

  // Immutable CDN libraries & Google Fonts: Cache-First with network fallback
  if (CACHEABLE_EXTERNAL_HOSTS.has(url.hostname)) {
    event.respondWith(
      (async () => {
        const cache = await caches.open(CDN_CACHE);
        const cached = await cache.match(request);
        if (cached) return cached;

        try {
          const response = await fetch(request);
          if (response && (response.ok || response.type === 'opaque')) {
            cache.put(request, response.clone());
          }
          return response;
        } catch {
          return new Response('', { status: 504, statusText: 'Offline' });
        }
      })()
    );
    return;
  }

  // Same-origin app assets: Network-First so updates land immediately, with instant offline cache fallback
  if (url.origin === self.location.origin) {
    const isHtmlDoc = request.mode === 'navigate' || url.pathname === '/' || url.pathname.endsWith('/index.html');
    event.respondWith(
      (async () => {
        const cache = await caches.open(APP_CACHE);
        try {
          const response = await fetch(request, isHtmlDoc ? { cache: 'no-cache' } : undefined);
          if (response && response.ok) {
            cache.put(request, response.clone());
          }
          return response;
        } catch {
          const exact = await cache.match(request);
          if (exact) return exact;
          const loose = await cache.match(request, { ignoreSearch: true });
          if (loose) return loose;
          if (request.mode === 'navigate') {
            return (await cache.match('./index.html')) || Response.error();
          }
          return Response.error();
        }
      })()
    );
  }
});
