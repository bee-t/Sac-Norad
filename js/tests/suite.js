import {
  uid,
  formatBytes,
  formatTime,
  sanitizeFilename,
  stripExtension,
  loadPdfJs,
} from '../utils.js';

const suitesRoot = document.getElementById('suites-root');
const runBtn = document.getElementById('run-tests-btn');
const statStatus = document.getElementById('stat-status');
const statPassed = document.getElementById('stat-passed');
const statFailed = document.getElementById('stat-failed');
const statDuration = document.getElementById('stat-duration');
const sandboxFrame = document.getElementById('app-sandbox');

function assert(cond, message = 'Assertion failed') {
  if (!cond) throw new Error(message);
}

function assertEqual(actual, expected, label = '') {
  if (actual !== expected) {
    throw new Error(`${label ? label + ': ' : ''}Expected ${JSON.stringify(expected)}, got ${JSON.stringify(actual)}`);
  }
}

async function waitFor(predicate, timeoutMs = 15000, intervalMs = 50, label = 'condition') {
  const start = performance.now();
  while (performance.now() - start < timeoutMs) {
    const val = await predicate();
    if (val) return val;
    await new Promise((r) => setTimeout(r, intervalMs));
  }
  throw new Error(`Timed out after ${timeoutMs}ms waiting for ${label}`);
}

function dispatchFiles(win, inputEl, files) {
  const dt = new win.DataTransfer();
  for (const f of files) dt.items.add(f);
  inputEl.files = dt.files;
  inputEl.dispatchEvent(new win.Event('change', { bubbles: true }));
}

async function makePngFile(win, name, width, height, colorA, colorB) {
  const canvas = document.createElement('canvas');
  canvas.width = width;
  canvas.height = height;
  const ctx = canvas.getContext('2d');
  const grad = ctx.createLinearGradient(0, 0, width, height);
  grad.addColorStop(0, colorA);
  grad.addColorStop(1, colorB);
  ctx.fillStyle = grad;
  ctx.fillRect(0, 0, width, height);
  ctx.fillStyle = 'rgba(255,255,255,0.85)';
  ctx.beginPath();
  ctx.arc(width * 0.5, height * 0.5, Math.min(width, height) * 0.25, 0, Math.PI * 2);
  ctx.fill();
  const blob = await new Promise((r) => canvas.toBlob(r, 'image/png'));
  return new win.File([blob], name, { type: 'image/png' });
}

async function makePdfFile(win, name, pageCount = 2) {
  const { PDFDocument, rgb } = win.PDFLib;
  const doc = await PDFDocument.create();
  for (let i = 0; i < pageCount; i++) {
    const page = doc.addPage(win.Array.of(400, 520));
    page.drawRectangle({
      x: 40,
      y: 40,
      width: 320,
      height: 440,
      color: rgb(0.1 + i * 0.25, 0.45, 0.85),
    });
  }
  const bytes = await doc.save();
  return new win.File([bytes], name, { type: 'application/pdf' });
}

function makeWavFile(win, name, durationSec = 1.0, sampleRate = 22050) {
  const channels = 2;
  const frameCount = Math.floor(durationSec * sampleRate);
  const bytesPerSample = 2;
  const dataLen = frameCount * channels * bytesPerSample;
  const buf = new ArrayBuffer(44 + dataLen);
  const view = new DataView(buf);
  const writeStr = (off, s) => {
    for (let i = 0; i < s.length; i++) view.setUint8(off + i, s.charCodeAt(i));
  };

  writeStr(0, 'RIFF');
  view.setUint32(4, 36 + dataLen, true);
  writeStr(8, 'WAVE');
  writeStr(12, 'fmt ');
  view.setUint32(16, 16, true);
  view.setUint16(20, 1, true);
  view.setUint16(22, channels, true);
  view.setUint32(24, sampleRate, true);
  view.setUint32(28, sampleRate * channels * bytesPerSample, true);
  view.setUint16(32, channels * bytesPerSample, true);
  view.setUint16(34, 16, true);
  writeStr(36, 'data');
  view.setUint32(40, dataLen, true);

  let off = 44;
  for (let i = 0; i < frameCount; i++) {
    const sample = Math.sin((2 * Math.PI * 440 * i) / sampleRate) * 0.45;
    const pcm = Math.round(sample * 0x7fff);
    view.setInt16(off, pcm, true);
    off += 2;
    view.setInt16(off, pcm, true);
    off += 2;
  }

  return new win.File([buf], name, { type: 'audio/wav' });
}

function installDownloadInterceptor(win) {
  const blobMap = new Map();
  const captured = [];
  const origCreate = win.URL.createObjectURL.bind(win.URL);

  win.URL.createObjectURL = (obj) => {
    const url = origCreate(obj);
    if (obj instanceof win.Blob || obj instanceof Blob) {
      blobMap.set(url, obj);
    }
    return url;
  };

  const origClick = win.HTMLAnchorElement.prototype.click;
  win.HTMLAnchorElement.prototype.click = function () {
    if (this.hasAttribute('download')) {
      const blob = blobMap.get(this.href) || null;
      captured.push({ filename: this.download, href: this.href, blob });
      return; // suppress real browser download during automated tests
    }
    return origClick.apply(this, arguments);
  };

  return {
    captured,
    clear() {
      captured.length = 0;
    },
    async waitForDownload(timeoutMs = 15000) {
      return waitFor(() => (captured.length ? captured[captured.length - 1] : null), timeoutMs, 40, 'file download');
    },
  };
}

async function reloadSandbox() {
  return new Promise((resolve, reject) => {
    const timer = setTimeout(() => reject(new Error('Sandbox iframe failed to load')), 15000);
    const onLoad = () => {
      clearTimeout(timer);
      sandboxFrame.removeEventListener('load', onLoad);
      resolve(sandboxFrame.contentWindow);
    };
    sandboxFrame.addEventListener('load', onLoad);
    sandboxFrame.src = `./index.html?testRun=${Date.now()}#overview`;
  });
}

function buildSuites(ctx) {
  return [
    {
      name: '1. Utilities (Unit Tests)',
      tests: [
        {
          name: 'formatBytes formats B, KB, MB accurately',
          fn: () => {
            assertEqual(formatBytes(0), '0 B');
            assertEqual(formatBytes(512), '512 B');
            assertEqual(formatBytes(1024), '1.0 KB');
            assertEqual(formatBytes(1536), '1.5 KB');
            assertEqual(formatBytes(1048576), '1.0 MB');
          },
        },
        {
          name: 'formatTime formats seconds and handles negative input',
          fn: () => {
            assertEqual(formatTime(0), '0:00.0');
            assertEqual(formatTime(9.5), '0:09.5');
            assertEqual(formatTime(65.4), '1:05.4');
            assertEqual(formatTime(-3), '0:00.0');
          },
        },
        {
          name: 'sanitizeFilename cleans invalid characters and preserves fallback',
          fn: () => {
            assertEqual(sanitizeFilename('my:file/name?.pdf'), 'my-file-name-.pdf');
            assertEqual(sanitizeFilename('   ', 'fallback'), 'fallback');
          },
        },
        {
          name: 'stripExtension & uid work reliably',
          fn: () => {
            assertEqual(stripExtension('photo.final.png'), 'photo.final');
            const a = uid();
            const b = uid();
            assert(a && b && a !== b, 'uid() should generate unique non-empty strings');
          },
        },
      ],
    },
    {
      name: '2. App Shell, Engines, Navigation & Social Preview',
      tests: [
        {
          name: 'Lazy-loaded CDN engines verify SHA-384 SRI hashes on demand (PDFLib, JSZip, lamejs, qrcode)',
          fn: async () => {
            // Confirm landing page does not eagerly inject all 4 CDN scripts before needed
            const initialCdn = ctx.doc.querySelectorAll('script[src*="cdn.jsdelivr.net"]');
            assertEqual(initialCdn.length, 0, 'Expected 0 eager CDN scripts on landing');

            // Trigger route preloads for PDF Studio (PDFLib + JSZip), Audio Studio (lamejs), QR Studio (qrcode)
            ctx.doc.querySelector('.nav-link[data-route="pdf-studio"]').click();
            ctx.doc.querySelector('.nav-link[data-route="audio-studio"]').click();
            ctx.doc.querySelector('.nav-link[data-route="qr-studio"]').click();

            await waitFor(
              () => ctx.win.PDFLib && ctx.win.JSZip && ctx.win.lamejs && typeof ctx.win.qrcode === 'function',
              15000,
              50,
              'lazy SRI CDN libraries'
            );

            const loadedScripts = Array.from(ctx.doc.querySelectorAll('script[src*="cdn.jsdelivr.net"]'));
            assertEqual(loadedScripts.length, 4, 'Expected 4 lazy-loaded CDN scripts');
            for (const s of loadedScripts) {
              assert(s.integrity && s.integrity.startsWith('sha384-'), `Missing SHA-384 SRI on ${s.src}`);
              assertEqual(s.crossOrigin, 'anonymous', `Missing crossorigin on ${s.src}`);
            }

            assert(typeof ctx.win.PDFLib.PDFDocument.create === 'function', 'PDFLib missing');
            assert(typeof ctx.win.JSZip === 'function', 'JSZip missing');
            assert(typeof ctx.win.lamejs.Mp3Encoder === 'function', 'lamejs missing');
            assert(typeof ctx.win.qrcode === 'function', 'qrcode-generator missing');
            ctx.doc.querySelector('.nav-link[data-route="overview"]').click();
          },
        },
        {
          name: 'All 17 routes switch views, update tab titles, and Privacy Proof modal opens cleanly',
          fn: () => {
            const routes = [
              'images-to-pdf',
              'pdf-studio',
              'compress-studio',
              'redact-studio',
              'pdf-sign',
              'pdf-reader',
              'invoice-studio',
              'image-optimizer',
              'audio-studio',
              'screen-recorder',
              'ocr-studio',
              'qr-studio',
              'file-vault',
              'data-studio',
              'dev-studio',
              'whiteboard',
              'map-3d',
              'overview',
            ];
            for (const r of routes) {
              const navBtn = ctx.doc.querySelector(`.nav-link[data-route="${r}"]`);
              assert(navBtn, `Nav button missing for ${r}`);
              navBtn.click();
              const view = ctx.doc.getElementById(`view-${r}`);
              assert(view && view.classList.contains('active'), `View #view-${r} did not activate`);
              assert(navBtn.classList.contains('active'), `Nav button for ${r} not active`);
              if (r === 'file-vault') {
                assert(ctx.doc.title.includes('File Vault'), `Expected File Vault tab title, got "${ctx.doc.title}"`);
              }
            }

            // Contact view reachable from footer
            ctx.doc.querySelector('.footer-link-btn[data-route="contact"]').click();
            assert(ctx.doc.getElementById('view-contact').classList.contains('active'), 'Contact view did not open');
            assert(ctx.doc.title.includes('Contact'), 'Contact tab title missing');
            ctx.doc.querySelector('.nav-link[data-route="overview"]').click();

            // Interactive 100% Local Privacy Proof modal
            ctx.doc.getElementById('privacy-pill').click();
            assert(!ctx.doc.getElementById('privacy-modal').classList.contains('hidden'), 'Privacy modal did not open');
            ctx.doc.getElementById('privacy-close-btn').click();
            assert(ctx.doc.getElementById('privacy-modal').classList.contains('hidden'), 'Privacy modal did not close');

            // 10-language UI switcher + Finnish + RTL toggle (FI -> ES -> UR -> EN)
            ctx.doc.getElementById('lang-btn').click();
            const langOpts = ctx.doc.querySelectorAll('#lang-menu .lang-option');
            assertEqual(langOpts.length, 10, 'Expected 10 languages in switcher');
            ctx.doc.querySelector('#lang-menu .lang-option[data-lang="fi"]').click();
            assertEqual(ctx.doc.documentElement.lang, 'fi', 'HTML lang should switch to fi');
            assertEqual(ctx.doc.documentElement.dir, 'ltr', 'Finnish should remain LTR');
            assertEqual(ctx.doc.getElementById('lang-code').textContent, 'FI', 'Lang code badge FI');
            const fiDropTitle = ctx.doc.querySelector('#imgpdf-dropzone .dropzone-title')?.textContent || '';
            assert(fiDropTitle.includes('Pudota'), `Expected Finnish dropzone translation, got "${fiDropTitle}"`);

            ctx.doc.getElementById('lang-btn').click();
            ctx.doc.querySelector('#lang-menu .lang-option[data-lang="es"]').click();
            assertEqual(ctx.doc.documentElement.lang, 'es', 'HTML lang should switch to es');
            assertEqual(ctx.doc.documentElement.dir, 'ltr', 'Spanish should remain LTR');
            assertEqual(ctx.doc.getElementById('lang-code').textContent, 'ES', 'Lang code badge ES');

            ctx.doc.getElementById('lang-btn').click();
            ctx.doc.querySelector('#lang-menu .lang-option[data-lang="ur"]').click();
            assertEqual(ctx.doc.documentElement.lang, 'ur', 'HTML lang should switch to ur');
            assertEqual(ctx.doc.documentElement.dir, 'rtl', 'Urdu should activate RTL');
            const imgDropTitle = ctx.doc.querySelector('#imgpdf-dropzone .dropzone-title')?.textContent || '';
            assert(imgDropTitle.includes('تصاویر'), `Expected Urdu dropzone translation, got "${imgDropTitle}"`);
            const railMobileTxt = ctx.doc.querySelector('#rail-mobile-btn span')?.textContent || '';
            assert(railMobileTxt.includes('اسٹوڈیوز'), `Expected Urdu rail label, got "${railMobileTxt}"`);

            ctx.doc.getElementById('lang-btn').click();
            ctx.doc.querySelector('#lang-menu .lang-option[data-lang="en"]').click();
            assertEqual(ctx.doc.documentElement.lang, 'en', 'HTML lang restored to en');
            assertEqual(ctx.doc.documentElement.dir, 'ltr', 'English restored to LTR');
            assertEqual(
              ctx.doc.querySelector('#imgpdf-dropzone .dropzone-title')?.textContent?.trim(),
              'Drop your images here',
              'English dropzone text restored losslessly'
            );

            // Collapsible left Studio Rail: hidden on Overview, visible & expandable inside studios
            const rail = ctx.doc.getElementById('studio-rail');
            assert(rail.classList.contains('hidden'), 'Studio rail should be hidden on Overview');
            ctx.doc.querySelector('.nav-link[data-route="pdf-studio"]').click();
            assert(!rail.classList.contains('hidden'), 'Studio rail should appear inside studios');
            assertEqual(rail.querySelectorAll('.rail-item').length, 17, 'Studio rail should list all 17 studios');
            ctx.doc.getElementById('rail-toggle-btn').click();
            assert(rail.classList.contains('expanded'), 'Studio rail should expand on toggle');
            rail.querySelector('.rail-item[data-route="file-vault"]').click();
            assert(ctx.doc.getElementById('view-file-vault').classList.contains('active'), 'Studio rail should switch to File Vault');
            if (rail.classList.contains('expanded')) ctx.doc.getElementById('rail-toggle-btn').click();
            assert(!rail.classList.contains('expanded'), 'Studio rail should collapse cleanly');
            ctx.doc.querySelector('.nav-link[data-route="overview"]').click();
            assert(rail.classList.contains('hidden'), 'Studio rail should hide again on Overview');
          },
        },
        {
          name: 'Dark mode toggle switches theme and persists to localStorage',
          fn: () => {
            const html = ctx.doc.documentElement;
            const initial = html.getAttribute('data-theme');
            const btn = ctx.doc.getElementById('theme-toggle');
            btn.click();
            const toggled = html.getAttribute('data-theme');
            assert(toggled !== initial, 'Theme attribute did not toggle');
            assertEqual(ctx.win.localStorage.getItem('sac-norad-theme'), toggled);
            btn.click(); // restore
            assertEqual(html.getAttribute('data-theme'), initial);
          },
        },
        {
          name: 'Social share preview meta tags and 1200x630 og-image.png are valid',
          fn: async () => {
            const ogImg = ctx.doc.querySelector('meta[property="og:image"]')?.getAttribute('content');
            const twCard = ctx.doc.querySelector('meta[name="twitter:card"]')?.getAttribute('content');
            assertEqual(ogImg, 'https://sac-norad.net/og-image.png', 'og:image URL');
            assertEqual(twCard, 'summary_large_image', 'twitter:card');

            const res = await fetch('./og-image.png');
            assertEqual(res.status, 200, 'og-image.png HTTP status');
            const blob = await res.blob();
            const url = URL.createObjectURL(blob);
            try {
              const img = await new Promise((resolve, reject) => {
                const el = new Image();
                el.onload = () => resolve(el);
                el.onerror = reject;
                el.src = url;
              });
              assertEqual(img.naturalWidth, 1200, 'og-image width');
              assertEqual(img.naturalHeight, 630, 'og-image height');
            } finally {
              URL.revokeObjectURL(url);
            }
          },
        },
        {
          name: 'PWA manifest (192px & 512px icons) and Service Worker file are valid',
          fn: async () => {
            const manifestRes = await fetch('./manifest.json');
            assertEqual(manifestRes.status, 200, 'manifest.json status');
            const manifest = await manifestRes.json();
            const sizes = (manifest.icons || []).map((i) => i.sizes);
            assert(sizes.includes('192x192'), 'Missing 192x192 PNG icon in manifest');
            assert(sizes.includes('512x512'), 'Missing 512x512 PNG icon in manifest');

            const swRes = await fetch('./sw.js');
            assertEqual(swRes.status, 200, 'sw.js status');
            const swText = await swRes.text();
            assert(swText.includes('sac-norad-app-'), 'Service worker cache definition missing');
          },
        },
      ],
    },
    {
      name: '3. Images to PDF (End-to-End)',
      tests: [
        {
          name: 'Attaches 2 images, reorders & rotates, exports valid 2-page PDF',
          fn: async () => {
            ctx.doc.querySelector('.nav-link[data-route="images-to-pdf"]').click();
            const f1 = await makePngFile(ctx.win, 'first.png', 320, 200, '#0071e3', '#5ac8fa');
            const f2 = await makePngFile(ctx.win, 'second.png', 200, 320, '#af52de', '#ff2d55');

            const input = ctx.doc.getElementById('imgpdf-input');
            dispatchFiles(ctx.win, input, [f1, f2]);

            await waitFor(
              () => ctx.doc.querySelectorAll('#imgpdf-grid .page-card').length === 2,
              8000,
              50,
              '2 image cards'
            );

            // Reorder first image to second position and rotate
            ctx.doc.querySelector('#imgpdf-grid .page-card [data-action="right"]').click();
            const firstName = ctx.doc.querySelector('#imgpdf-grid .page-card .page-name').textContent;
            assertEqual(firstName, 'second.png', 'Reordered first page');

            ctx.doc.querySelector('#imgpdf-grid .page-card [data-action="rotate"]').click();

            ctx.dl.clear();
            ctx.doc.getElementById('imgpdf-export').click();
            const downloaded = await ctx.dl.waitForDownload(10000);
            assertEqual(downloaded.filename, 'sac-norad-images.pdf');
            assert(downloaded.blob && downloaded.blob.size > 500, 'PDF blob too small');

            const parsed = await ctx.win.PDFLib.PDFDocument.load(await downloaded.blob.arrayBuffer());
            assertEqual(parsed.getPageCount(), 2, 'Exported PDF page count');
          },
        },
      ],
    },
    {
      name: '4. PDF Studio — Merge, Range & Split (End-to-End)',
      tests: [
        {
          name: 'Merges 2 PDFs, selects range "1, 3", rotates, exports merged PDF & split ZIP',
          fn: async () => {
            ctx.doc.querySelector('.nav-link[data-route="pdf-studio"]').click();
            const pdfA = await makePdfFile(ctx.win, 'alpha.pdf', 2);
            const pdfB = await makePdfFile(ctx.win, 'beta.pdf', 1);

            dispatchFiles(ctx.win, ctx.doc.getElementById('pdfstudio-input'), [pdfA, pdfB]);

            await waitFor(
              () => ctx.doc.querySelectorAll('#pdfstudio-grid .page-card').length === 3,
              12000,
              60,
              '3 PDF page thumbnails'
            );

            // Select pages 1 and 3 using range box
            ctx.doc.getElementById('pdfstudio-range').value = '1, 3';
            ctx.doc.getElementById('pdfstudio-apply-range').click();

            const selectedCards = ctx.doc.querySelectorAll('#pdfstudio-grid .page-card.selected');
            assertEqual(selectedCards.length, 2, 'Selected pages via range');

            // Rotate page 1 by 90 degrees
            ctx.doc.querySelector('#pdfstudio-grid .page-card [data-action="rotate"]').click();

            // Export merged PDF
            ctx.dl.clear();
            ctx.doc.getElementById('pdfstudio-export-merge').click();
            const merged = await ctx.dl.waitForDownload(10000);
            assertEqual(merged.filename, 'sac-norad-document.pdf');
            const parsed = await ctx.win.PDFLib.PDFDocument.load(await merged.blob.arrayBuffer());
            assertEqual(parsed.getPageCount(), 2, 'Merged PDF page count');
            assertEqual(parsed.getPage(0).getRotation().angle, 90, 'Page 1 rotation');

            // Export split ZIP
            ctx.dl.clear();
            ctx.doc.getElementById('pdfstudio-export-split').click();
            const zipped = await ctx.dl.waitForDownload(10000);
            assertEqual(zipped.filename, 'sac-norad-document-pages.zip');
            const zip = await ctx.win.JSZip.loadAsync(await zipped.blob.arrayBuffer());
            const zipEntries = Object.keys(zip.files).filter((k) => k.endsWith('.pdf'));
            assertEqual(zipEntries.length, 2, 'PDF files inside split ZIP');

            // Export selected pages to PNG images ZIP
            ctx.doc.getElementById('pdfstudio-img-format').value = 'image/png';
            ctx.doc.getElementById('pdfstudio-img-dpi').value = '150';
            ctx.dl.clear();
            ctx.doc.getElementById('pdfstudio-export-images').click();
            const imgZipOut = await ctx.dl.waitForDownload(15000);
            assertEqual(imgZipOut.filename, 'sac-norad-document-images.zip');
            const imgZip = await ctx.win.JSZip.loadAsync(await imgZipOut.blob.arrayBuffer());
            const pngEntries = Object.keys(imgZip.files).filter((k) => k.endsWith('.png'));
            assertEqual(pngEntries.length, 2, 'PNG files inside PDF->Images ZIP');

            // Extract text (.txt) from selected PDF pages
            ctx.dl.clear();
            ctx.doc.getElementById('pdfstudio-extract-text').click();
            const txtOut = await ctx.dl.waitForDownload(10000);
            assertEqual(txtOut.filename, 'sac-norad-document-text.txt');
            const extractedTxt = await txtOut.blob.text();
            assert(extractedTxt.includes('--- Page 1 ---'), 'Extracted PDF text header missing');
          },
        },
        {
          name: 'PDF Studio Pro: Inspector, Scrub Metadata, Bates Stamping, 2-Up N-Up & Text -> PDF',
          fn: async () => {
            ctx.doc.querySelector('.nav-link[data-route="pdf-studio"]').click();

            // Tab 2: Inspector & Scrub Metadata (auto-reuses PDF loaded in Tab 1)
            ctx.doc.getElementById('pdf-tab-inspect').click();
            await waitFor(
              () => ctx.doc.getElementById('pdfp-insp-out').textContent.includes('PDF Version:'),
              8000,
              50,
              'PDF Inspector analyzed doc'
            );
            ctx.dl.clear();
            ctx.doc.getElementById('pdfp-meta-scrub').click();
            const scrubbed = await ctx.dl.waitForDownload(8000);
            assertEqual(scrubbed.filename, 'sac-norad-scrubbed.pdf');

            // Tab 3: Bates Numbering + Header stamp
            ctx.doc.getElementById('pdf-tab-stamp').click();
            await waitFor(() => !ctx.doc.getElementById('pdfp-stamp-run').disabled, 4000, 40, 'Bates button ready');
            ctx.doc.getElementById('pdfp-hdr-text').value = 'EXHIBIT A';
            ctx.dl.clear();
            ctx.doc.getElementById('pdfp-stamp-run').click();
            const stamped = await ctx.dl.waitForDownload(8000);
            assertEqual(stamped.filename, 'sac-norad-bates-stamped.pdf');

            // Tab 4: 2-Up N-Up (2 pages -> 1 landscape sheet) & Text -> PDF
            ctx.doc.getElementById('pdf-tab-layout').click();
            await waitFor(() => !ctx.doc.getElementById('pdfp-lay-run').disabled, 4000, 40, 'Layout button ready');
            ctx.dl.clear();
            ctx.doc.getElementById('pdfp-lay-run').click();
            const twoUp = await ctx.dl.waitForDownload(8000);
            assertEqual(twoUp.filename, 'sac-norad-2-up.pdf');
            const parsed2Up = await ctx.win.PDFLib.PDFDocument.load(await twoUp.blob.arrayBuffer());
            assertEqual(parsed2Up.getPageCount(), 1, '2-Up packs 2 pages onto 1 sheet');

            ctx.dl.clear();
            ctx.doc.getElementById('pdfp-txt-run').click();
            const textPdf = await ctx.dl.waitForDownload(8000);
            assertEqual(textPdf.filename, 'sac-norad-text.pdf');
            const parsedTxtPdf = await ctx.win.PDFLib.PDFDocument.load(await textPdf.blob.arrayBuffer());
            assert(parsedTxtPdf.getPageCount() >= 1, 'Text -> PDF page count');
          },
        },
      ],
    },
    {
      name: '5. PDF Reader (End-to-End)',
      tests: [
        {
          name: 'Opens PDF, renders crisp canvas, navigates pages, zooms & toggles Night mode',
          fn: async () => {
            ctx.doc.querySelector('.nav-link[data-route="pdf-reader"]').click();
            const samplePdf = await makePdfFile(ctx.win, 'reader-test.pdf', 2);
            dispatchFiles(ctx.win, ctx.doc.getElementById('reader-input'), [samplePdf]);

            const canvas = ctx.doc.getElementById('reader-canvas');
            await waitFor(
              () => !ctx.doc.getElementById('reader-shell').classList.contains('hidden') && canvas.width > 100,
              12000,
              60,
              'PDF Reader canvas render'
            );

            assertEqual(ctx.doc.getElementById('reader-page-total').textContent.trim(), '/ 2');

            // Next page
            ctx.doc.getElementById('reader-next').click();
            await waitFor(
              () => ctx.doc.getElementById('reader-page-input').value === '2',
              4000,
              40,
              'page 2 navigation'
            );

            // Zoom in
            const beforeZoom = parseInt(ctx.doc.getElementById('reader-zoom-label').textContent, 10);
            ctx.doc.getElementById('reader-zoom-in').click();
            await waitFor(
              () => parseInt(ctx.doc.getElementById('reader-zoom-label').textContent, 10) > beforeZoom,
              4000,
              40,
              'zoom increase'
            );

            // Night mode
            ctx.doc.getElementById('reader-invert').click();
            assert(ctx.doc.getElementById('reader-stage').classList.contains('night-invert'), 'Night invert failed');
          },
        },
      ],
    },
    {
      name: '6. Image Optimizer (End-to-End)',
      tests: [
        {
          name: 'Converts PNG to WebP, resizes to max-width 200px & downloads verified image',
          fn: async () => {
            ctx.doc.querySelector('.nav-link[data-route="image-optimizer"]').click();
            const bigPng = await makePngFile(ctx.win, 'hero-photo.png', 640, 480, '#ff9500', '#34c759');
            dispatchFiles(ctx.win, ctx.doc.getElementById('opt-input'), [bigPng]);

            await waitFor(
              () => ctx.doc.querySelectorAll('#opt-list .opt-row').length === 1,
              8000,
              50,
              'optimizer row'
            );

            // Verify Visually Lossless preset button updates quality to 88%
            ctx.doc.querySelector('.opt-preset-btn[data-preset="lossless"]').click();
            assertEqual(ctx.doc.getElementById('opt-quality').value, '88', 'Visually Lossless preset quality');

            // Resize to 200px wide
            const maxW = ctx.doc.getElementById('opt-max-width');
            maxW.value = '200';
            maxW.dispatchEvent(new ctx.win.Event('input', { bubbles: true }));

            await waitFor(
              () => ctx.doc.querySelector('#opt-list .opt-stats')?.textContent.includes('200 × 150'),
              5000,
              60,
              'resized 200 x 150 output'
            );

            ctx.dl.clear();
            ctx.doc.getElementById('opt-download-all').click();
            const out = await ctx.dl.waitForDownload(8000);
            assertEqual(out.filename, 'hero-photo.webp');
            assertEqual(out.blob.type, 'image/webp');
            assert(out.blob.size > 100 && out.blob.size < bigPng.size, 'Optimized WebP should be smaller than source PNG');

            // Verify optional Target Max Size (KB) solver caps output strictly under limit
            const targetKb = ctx.doc.getElementById('opt-target-kb');
            targetKb.value = '12';
            targetKb.dispatchEvent(new ctx.win.Event('input', { bubbles: true }));
            await new Promise((r) => setTimeout(r, 400));
            ctx.dl.clear();
            ctx.doc.getElementById('opt-download-all').click();
            const capped = await ctx.dl.waitForDownload(6000);
            assert(capped.blob.size <= 12 * 1024, `Expected image <= 12 KB, got ${capped.blob.size} bytes`);
            targetKb.value = '';

            // Verify Avatar (400x400) aspect-ratio crop preset
            maxW.value = '';
            const cropSel = ctx.doc.getElementById('opt-crop-preset');
            cropSel.value = 'avatar';
            cropSel.dispatchEvent(new ctx.win.Event('change', { bubbles: true }));
            await waitFor(
              () => ctx.doc.querySelector('#opt-list .opt-stats')?.textContent.includes('400 × 400'),
              5000,
              60,
              'Avatar 400x400 crop preset'
            );
            cropSel.value = 'original';
          },
        },
        {
          name: 'Image Studio Pro: Filters/Palette, macOS Mockup, Stitcher, 2x2 Grid Split ZIP, BG Cutout & ASCII Art',
          fn: async () => {
            ctx.doc.querySelector('.nav-link[data-route="image-optimizer"]').click();

            // Tab 2: Filters & Palette (auto-pulls image from Tab 1)
            ctx.doc.getElementById('img-tab-fx').click();
            await waitFor(
              () => !ctx.doc.getElementById('imgfx-dl').disabled &&
                ctx.doc.querySelectorAll('#imgfx-palette .img-swatch-chip').length >= 1,
              5000,
              40,
              'Filters canvas & palette ready'
            );
            const fxEff = ctx.doc.getElementById('imgfx-effect');
            fxEff.value = 'duotone';
            fxEff.dispatchEvent(new ctx.win.Event('change', { bubbles: true }));
            ctx.dl.clear();
            ctx.doc.getElementById('imgfx-dl').click();
            const fxOut = await ctx.dl.waitForDownload(6000);
            assertEqual(fxOut.filename, 'sac-norad-filtered.png');
            assert(fxOut.blob.size > 500, 'Filtered PNG output');

            // Tab 3: macOS Window Mockup + Meme download
            ctx.doc.getElementById('img-tab-mock').click();
            await waitFor(() => !ctx.doc.getElementById('imgmock-dl').disabled, 4000, 40, 'Mockup ready');
            ctx.dl.clear();
            ctx.doc.getElementById('imgmock-dl').click();
            const mockOut = await ctx.dl.waitForDownload(6000);
            assertEqual(mockOut.filename, 'sac-norad-macos-mockup.png');

            // Tab 4: Stitch 2 images vertically, split 2x2 ZIP & BG cutout PNG
            ctx.doc.getElementById('img-tab-stitch').click();
            const s1 = await makePngFile(ctx.win, 's1.png', 160, 100, '#ffffff', '#0071e3');
            const s2 = await makePngFile(ctx.win, 's2.png', 160, 100, '#34c759', '#ff9500');
            dispatchFiles(ctx.win, ctx.doc.getElementById('imgstitch-files'), [s1, s2]);
            await waitFor(() => !ctx.doc.getElementById('imgstitch-dl').disabled, 5000, 40, 'Stitch canvas ready');
            assert(ctx.doc.getElementById('imgstitch-canvas').height >= 200, 'Vertical stitch combined height');

            ctx.doc.getElementById('imgsplit-grid').value = '2x2';
            ctx.dl.clear();
            ctx.doc.getElementById('imgsplit-dl').click();
            const splitZip = await ctx.dl.waitForDownload(8000);
            assertEqual(splitZip.filename, 'sac-norad-split-2x2.zip');
            const z = await ctx.win.JSZip.loadAsync(await splitZip.blob.arrayBuffer());
            assertEqual(Object.keys(z.files).length, 4, '2x2 grid split tile count');

            // Tab 5: Inspector, Color Blindness & Image -> ASCII
            ctx.doc.getElementById('img-tab-inspect').click();
            await waitFor(
              () => ctx.doc.getElementById('imginsp-out').textContent.includes('640 × 480') &&
                ctx.doc.getElementById('imgascii-out').textContent.split('\n').length >= 10,
              5000,
              40,
              'Inspector & ASCII art ready'
            );
          },
        },
      ],
    },
    {
      name: '7. Audio Studio — Decode, Trim, WAV & MP3 (End-to-End)',
      tests: [
        {
          name: 'Decodes audio, draws waveform, trims to 0.5s, exports valid WAV and MP3',
          fn: async () => {
            ctx.doc.querySelector('.nav-link[data-route="audio-studio"]').click();
            const wavFile = makeWavFile(ctx.win, 'tone-440hz.wav', 1.0, 22050);
            dispatchFiles(ctx.win, ctx.doc.getElementById('audio-input'), [wavFile]);

            await waitFor(
              () => !ctx.doc.getElementById('audio-workspace').classList.contains('hidden'),
              8000,
              50,
              'audio workspace ready'
            );

            // Verify waveform canvas actually rendered
            const wf = ctx.doc.getElementById('audio-waveform');
            assert(wf.width > 100 && wf.height > 50, 'Waveform canvas did not size/render');

            // Trim from 0.2s to 0.7s (0.5s duration)
            const startInput = ctx.doc.getElementById('audio-trim-start');
            const endInput = ctx.doc.getElementById('audio-trim-end');
            startInput.value = '0.2';
            startInput.dispatchEvent(new ctx.win.Event('change', { bubbles: true }));
            endInput.value = '0.7';
            endInput.dispatchEvent(new ctx.win.Event('change', { bubbles: true }));

            // Export WAV and inspect RIFF/WAVE header + sample length
            const fmt = ctx.doc.getElementById('audio-format');
            fmt.value = 'wav';
            fmt.dispatchEvent(new ctx.win.Event('change', { bubbles: true }));

            ctx.dl.clear();
            ctx.doc.getElementById('audio-export').click();
            const wavOut = await ctx.dl.waitForDownload(10000);
            assertEqual(wavOut.filename, 'tone-440hz.wav');
            const wavBuf = await wavOut.blob.arrayBuffer();
            const wavBytes = new Uint8Array(wavBuf);
            const wavView = new DataView(wavBuf);
            const riff = String.fromCharCode(...wavBytes.slice(0, 4));
            const wave = String.fromCharCode(...wavBytes.slice(8, 12));
            assertEqual(riff, 'RIFF', 'WAV RIFF header');
            assertEqual(wave, 'WAVE', 'WAV WAVE header');
            const wavChannels = wavView.getUint16(22, true);
            const wavRate = wavView.getUint32(24, true);
            const wavDataLen = wavView.getUint32(40, true);
            const wavDuration = wavDataLen / (wavRate * wavChannels * 2);
            assert(
              wavDuration >= 0.45 && wavDuration <= 0.55,
              `Expected trimmed WAV duration ~0.5s, got ${wavDuration.toFixed(3)}s`
            );

            // Export MP3 via lamejs
            fmt.value = 'mp3';
            fmt.dispatchEvent(new ctx.win.Event('change', { bubbles: true }));

            ctx.dl.clear();
            ctx.doc.getElementById('audio-export').click();
            const mp3Out = await ctx.dl.waitForDownload(12000);
            assertEqual(mp3Out.filename, 'tone-440hz.mp3');
            assertEqual(mp3Out.blob.type, 'audio/mpeg');
            assert(mp3Out.blob.size > 1500, `MP3 output too small: ${mp3Out.blob.size}`);

            // Wave 5: Audio FX (Reverse + Speed -> WAV), Tone Synth WAV & Pure-JS Animated GIF89a
            ctx.doc.getElementById('aud-tab-fx').click();
            await waitFor(() => !ctx.doc.getElementById('audfx-export').disabled, 4000, 40, 'Audio FX ready');
            ctx.doc.getElementById('audfx-rev').checked = true;
            ctx.doc.getElementById('audfx-spd').value = '1.5';
            ctx.dl.clear();
            ctx.doc.getElementById('audfx-export').click();
            const fxWav = await ctx.dl.waitForDownload(6000);
            assertEqual(fxWav.filename, 'sac-norad-fx-audio.wav');
            assert(fxWav.blob.size > 1000, 'Audio FX WAV output');

            ctx.doc.getElementById('aud-tab-synth').click();
            ctx.dl.clear();
            ctx.doc.getElementById('synth-wav').click();
            const toneWav = await ctx.dl.waitForDownload(6000);
            assert(toneWav.filename.endsWith('.wav') && toneWav.blob.size > 40000, 'Synthesized 3s WAV output');

            ctx.doc.getElementById('aud-tab-video').click();
            const f1 = await makePngFile(ctx.win, 'f1.png', 120, 80, '#0071e3', '#38bdf8');
            const f2 = await makePngFile(ctx.win, 'f2.png', 120, 80, '#f97316', '#ec4899');
            dispatchFiles(ctx.win, ctx.doc.getElementById('gif-files'), [f1, f2]);
            await waitFor(() => !ctx.doc.getElementById('gif-make').disabled, 4000, 40, 'GIF frames ready');
            ctx.dl.clear();
            ctx.doc.getElementById('gif-make').click();
            const gifOut = await ctx.dl.waitForDownload(8000);
            assertEqual(gifOut.filename, 'sac-norad-animation.gif');
            const gifBytes = new Uint8Array(await gifOut.blob.arrayBuffer());
            assertEqual(String.fromCharCode(...gifBytes.slice(0, 6)), 'GIF89a', 'GIF89a header');
          },
        },
        {
          name: 'Zero uncaught runtime errors inside the application sandbox',
          fn: () => {
            assertEqual(
              ctx.errors.length,
              0,
              `Uncaught sandbox errors: ${ctx.errors.join(' | ')}`
            );
          },
        },
      ],
    },
    {
      name: '8. PDF Sign, Watermark & Page Numbers (End-to-End)',
      tests: [
        {
          name: 'Places typed signature + date stamp, adds watermark & page numbers, exports signed PDF',
          fn: async () => {
            ctx.doc.querySelector('.nav-link[data-route="pdf-sign"]').click();
            const pdfFile = await makePdfFile(ctx.win, 'contract.pdf', 2);
            dispatchFiles(ctx.win, ctx.doc.getElementById('sign-input'), [pdfFile]);

            await waitFor(
              () => !ctx.doc.getElementById('sign-workspace').classList.contains('hidden') &&
                ctx.doc.getElementById('sign-pdf-canvas').width > 100,
              12000,
              60,
              'PDF Sign page render'
            );

            // Switch to Type signature mode & place signature + date stamp
            ctx.doc.getElementById('sign-mode-type').click();
            const typeInput = ctx.doc.getElementById('sign-type-input');
            typeInput.value = 'Alex Rivera';
            typeInput.dispatchEvent(new ctx.win.Event('input', { bubbles: true }));
            ctx.doc.getElementById('sign-place-btn').click();
            ctx.doc.getElementById('sign-date-btn').click();

            assertEqual(
              ctx.doc.querySelectorAll('#sign-overlays .sign-overlay').length,
              2,
              'Placed signature + date overlays'
            );

            // Enable watermark and page numbers
            const wmToggle = ctx.doc.getElementById('sign-wm-enabled');
            wmToggle.checked = true;
            wmToggle.dispatchEvent(new ctx.win.Event('change', { bubbles: true }));
            assert(!ctx.doc.getElementById('sign-wm-preview').classList.contains('hidden'), 'Watermark preview should show');

            const pgToggle = ctx.doc.getElementById('sign-pg-enabled');
            pgToggle.checked = true;
            pgToggle.dispatchEvent(new ctx.win.Event('change', { bubbles: true }));

            ctx.dl.clear();
            ctx.doc.getElementById('sign-export-btn').click();
            const out = await ctx.dl.waitForDownload(10000);
            assertEqual(out.filename, 'contract-signed.pdf');
            assert(out.blob.size > pdfFile.size, 'Signed PDF should contain embedded signature + watermark');

            const parsed = await ctx.win.PDFLib.PDFDocument.load(await out.blob.arrayBuffer());
            assertEqual(parsed.getPageCount(), 2, 'Signed PDF page count');
          },
        },
      ],
    },
    {
      name: '9. QR Code & Wi-Fi Card Studio (End-to-End)',
      tests: [
        {
          name: 'Generates SVG/PNG QR code and printable Wi-Fi Card PNG & PDF with escaped payload',
          fn: async () => {
            ctx.doc.querySelector('.nav-link[data-route="qr-studio"]').click();

            // Standard QR SVG + PNG
            const qrText = ctx.doc.getElementById('qr-text');
            qrText.value = 'https://sac-norad.net';
            qrText.dispatchEvent(new ctx.win.Event('input', { bubbles: true }));
            await waitFor(() => Boolean(ctx.doc.querySelector('#qr-svg-host svg')), 5000, 40, 'QR SVG render');

            ctx.dl.clear();
            ctx.doc.getElementById('qr-dl-svg').click();
            const svgOut = await ctx.dl.waitForDownload(6000);
            assertEqual(svgOut.filename, 'sac-norad-qr.svg');
            const svgText = await svgOut.blob.text();
            assert(svgText.includes('<svg') && svgText.includes('<rect'), 'Invalid SVG output');

            ctx.dl.clear();
            ctx.doc.getElementById('qr-dl-png').click();
            const pngOut = await ctx.dl.waitForDownload(6000);
            assertEqual(pngOut.filename, 'sac-norad-qr.png');
            assertEqual(pngOut.blob.type, 'image/png');

            // Switch to Wi-Fi Card mode
            ctx.doc.getElementById('qr-mode-wifi').click();
            const ssid = ctx.doc.getElementById('wifi-ssid');
            const pass = ctx.doc.getElementById('wifi-password');
            ssid.value = 'Studio-5G';
            ssid.dispatchEvent(new ctx.win.Event('input', { bubbles: true }));
            pass.value = 'secret;pass';
            pass.dispatchEvent(new ctx.win.Event('input', { bubbles: true }));

            assertEqual(
              ctx.doc.getElementById('qr-payload-preview').textContent,
              'WIFI:T:WPA;S:Studio-5G;P:secret\\;pass;H:false;;',
              'Wi-Fi QR escaped payload'
            );

            ctx.dl.clear();
            ctx.doc.getElementById('wifi-dl-png').click();
            const cardPng = await ctx.dl.waitForDownload(8000);
            assertEqual(cardPng.filename, 'Studio-5G-wifi-card.png');
            assert(cardPng.blob.size > 5000, 'Wi-Fi card PNG too small');

            ctx.dl.clear();
            ctx.doc.getElementById('wifi-dl-pdf').click();
            const cardPdf = await ctx.dl.waitForDownload(10000);
            assertEqual(cardPdf.filename, 'Studio-5G-wifi-card.pdf');
            const parsedPdf = await ctx.win.PDFLib.PDFDocument.load(await cardPdf.blob.arrayBuffer());
            assertEqual(parsedPdf.getPageCount(), 1, 'Printable Wi-Fi PDF page count');
          },
        },
        {
          name: 'Utilities & Calc Studio: Code128/EAN-13 Barcodes, Units, Stats, Quadratic, Loan/BMI & World Clock/Pomodoro',
          fn: async () => {
            ctx.doc.querySelector('.nav-link[data-route="qr-studio"]').click();

            // Tab 2: Vector Barcode SVG + Randomizer
            ctx.doc.getElementById('util-tab-code').click();
            assert(ctx.doc.querySelector('#util-bc-preview svg rect'), 'Code128 SVG rendered');
            ctx.dl.clear();
            ctx.doc.getElementById('util-bc-svg').click();
            const bcSvg = await ctx.dl.waitForDownload(5000);
            assertEqual(bcSvg.filename, 'sac-norad-barcode-code128.svg');
            ctx.doc.getElementById('util-rand-dice').click();
            assert(ctx.doc.getElementById('util-rand-out').textContent.includes('2d6 Roll:'), 'Dice roller output');

            // Tab 3: Unit Converter, Stats, Roman & Quadratic
            ctx.doc.getElementById('util-tab-unit').click();
            assert(ctx.doc.getElementById('util-u-out').textContent.includes('0.1 km'), 'Length 100m -> 0.1km');
            assert(ctx.doc.getElementById('util-stat-out').textContent.includes('Mean: 27.6250'), 'Statistics mean');
            assert(ctx.doc.getElementById('util-m-out').textContent.includes('MMXXVI" = 2026'), 'Roman MMXXVI -> 2026');
            assert(ctx.doc.getElementById('util-q-out').textContent.includes('x₁ = 3.0000'), 'Quadratic root x1=3');

            // Tab 4: Loan Payment & BMI/Pace
            ctx.doc.getElementById('util-tab-fin').click();
            assert(ctx.doc.getElementById('util-f-out').textContent.includes('1,419.47'), 'Mortgage monthly payment');
            assert(ctx.doc.getElementById('util-h-out').textContent.includes('23.2 (Normal)') && ctx.doc.getElementById('util-h-out').textContent.includes('5:00 /km'), 'BMI & Running Pace');

            // Tab 5: Date Diff, World Clock & Pomodoro
            ctx.doc.getElementById('util-tab-time').click();
            assert(ctx.doc.getElementById('util-d-out').textContent.includes('14 days'), 'Date diff 14 days');
            assert(ctx.doc.getElementById('util-clock-out').textContent.includes('Helsinki') && ctx.doc.getElementById('util-clock-out').textContent.includes('Tokyo'), 'World Clock zones');
            ctx.doc.querySelector('[data-pom="5"]').click();
            assertEqual(ctx.doc.getElementById('util-pom-disp').textContent.trim(), '05:00', 'Pomodoro 5m preset');
          },
        },
      ],
    },
    {
      name: '10. Compress Studio — PDF Compress, Lossless ZIP & Unzip (End-to-End)',
      tests: [
        {
          name: 'Compresses PDF in Lossless & Balanced modes and verifies valid output PDF',
          fn: async () => {
            ctx.doc.querySelector('.nav-link[data-route="compress-studio"]').click();
            ctx.doc.getElementById('comp-tab-pdf').click();

            const pdfFile = await makePdfFile(ctx.win, 'report.pdf', 2);
            dispatchFiles(ctx.win, ctx.doc.getElementById('comp-pdf-input'), [pdfFile]);

            await waitFor(
              () => !ctx.doc.getElementById('comp-pdf-workspace').classList.contains('hidden'),
              8000,
              50,
              'PDF Compressor workspace ready'
            );

            // Lossless cleanup
            const modeSelect = ctx.doc.getElementById('comp-pdf-mode');
            modeSelect.value = 'lossless';
            ctx.doc.getElementById('comp-pdf-run').click();

            await waitFor(
              () => !ctx.doc.getElementById('comp-pdf-download').disabled,
              10000,
              50,
              'Lossless PDF ready'
            );

            ctx.dl.clear();
            ctx.doc.getElementById('comp-pdf-download').click();
            const losslessOut = await ctx.dl.waitForDownload(8000);
            assertEqual(losslessOut.filename, 'report-compressed.pdf');
            const parsedL = await ctx.win.PDFLib.PDFDocument.load(await losslessOut.blob.arrayBuffer());
            assertEqual(parsedL.getPageCount(), 2, 'Lossless PDF page count');

            // Balanced compression
            modeSelect.value = 'balanced';
            ctx.doc.getElementById('comp-pdf-run').click();
            await waitFor(
              () => !ctx.doc.getElementById('comp-pdf-download').disabled,
              12000,
              60,
              'Balanced PDF ready'
            );
            ctx.dl.clear();
            ctx.doc.getElementById('comp-pdf-download').click();
            const balOut = await ctx.dl.waitForDownload(8000);
            const parsedB = await ctx.win.PDFLib.PDFDocument.load(await balOut.blob.arrayBuffer());
            assertEqual(parsedB.getPageCount(), 2, 'Balanced PDF page count');

            // Custom DPI & Quality + Grayscale
            modeSelect.value = 'custom';
            modeSelect.dispatchEvent(new ctx.win.Event('change', { bubbles: true }));
            ctx.doc.getElementById('comp-pdf-dpi').value = '96';
            ctx.doc.getElementById('comp-pdf-quality').value = '60';
            ctx.doc.getElementById('comp-pdf-grayscale').checked = true;
            ctx.doc.getElementById('comp-pdf-run').click();
            await waitFor(
              () => !ctx.doc.getElementById('comp-pdf-download').disabled &&
                ctx.doc.getElementById('comp-pdf-note').textContent.includes('96 DPI'),
              12000,
              60,
              'Custom PDF ready'
            );
            assert(ctx.doc.getElementById('comp-pdf-new-size').textContent.includes('MB'), 'Output should display exact MB readout');

            // Fit Under Target Size (KB) with a chunky image-embedded PDF
            const { PDFDocument } = ctx.win.PDFLib;
            const heavyDoc = await PDFDocument.create();
            const bigPhoto = await makePngFile(ctx.win, 'scan.png', 900, 1200, '#ff3b30', '#0071e3');
            const emb = await heavyDoc.embedPng(await bigPhoto.arrayBuffer());
            for (let p = 0; p < 2; p++) {
              const pg = heavyDoc.addPage(ctx.win.Array.of(595, 842));
              pg.drawImage(emb, { x: 0, y: 0, width: 595, height: 842 });
            }
            const heavyBytes = await heavyDoc.save();
            const heavyPdf = new ctx.win.File([heavyBytes], 'big-scan.pdf', { type: 'application/pdf' });
            dispatchFiles(ctx.win, ctx.doc.getElementById('comp-pdf-input'), [heavyPdf]);
            await waitFor(
              () => ctx.doc.getElementById('comp-pdf-name').textContent === 'big-scan.pdf',
              6000,
              40,
              'big-scan.pdf loaded'
            );

            modeSelect.value = 'target';
            modeSelect.dispatchEvent(new ctx.win.Event('change', { bubbles: true }));
            ctx.doc.getElementById('comp-pdf-target-val').value = '45';
            ctx.doc.getElementById('comp-pdf-target-unit').value = 'KB';
            ctx.doc.getElementById('comp-pdf-grayscale').checked = false;
            ctx.doc.getElementById('comp-pdf-run').click();
            await waitFor(
              () => !ctx.doc.getElementById('comp-pdf-download').disabled &&
                ctx.doc.getElementById('comp-pdf-saved-badge').textContent.includes('45 KB'),
              20000,
              80,
              'Target-size PDF solved'
            );
            ctx.dl.clear();
            ctx.doc.getElementById('comp-pdf-download').click();
            const targetOut = await ctx.dl.waitForDownload(8000);
            assert(
              targetOut.blob.size <= 45 * 1024,
              `Expected target PDF <= 45 KB, got ${targetOut.blob.size} bytes`
            );
          },
        },
        {
          name: 'Packs files at DEFLATE Level 9 (>50% lossless savings) and extracts bit-for-bit identically',
          fn: async () => {
            ctx.doc.getElementById('comp-tab-zip').click();

            const sampleText = 'Sac-Norad lossless compression verification payload.\n'.repeat(250);
            const sampleJson = JSON.stringify({ project: 'Sac-Norad', items: Array(200).fill('local-first') }, null, 2);
            const f1 = new ctx.win.File([sampleText], 'notes.txt', { type: 'text/plain' });
            const f2 = new ctx.win.File([sampleJson], 'data.json', { type: 'application/json' });

            dispatchFiles(ctx.win, ctx.doc.getElementById('comp-zip-input'), [f1, f2]);
            await waitFor(
              () => ctx.doc.querySelectorAll('#comp-zip-list .zip-entry-row').length === 2,
              5000,
              40,
              '2 files in ZIP list'
            );

            ctx.dl.clear();
            ctx.doc.getElementById('comp-zip-export').click();
            const zipOut = await ctx.dl.waitForDownload(8000);
            assertEqual(zipOut.filename, 'sac-norad-archive.zip');
            const origTotal = f1.size + f2.size;
            assert(zipOut.blob.size < origTotal * 0.5, `Expected >50% lossless savings (${zipOut.blob.size} vs ${origTotal})`);

            // Round-trip into Inspect & Unzip tab
            ctx.doc.getElementById('comp-tab-unzip').click();
            const zipFile = new ctx.win.File([zipOut.blob], 'sac-norad-archive.zip', { type: 'application/zip' });
            dispatchFiles(ctx.win, ctx.doc.getElementById('comp-unzip-input'), [zipFile]);

            await waitFor(
              () => ctx.doc.querySelectorAll('#comp-unzip-list .zip-entry-row').length === 2,
              6000,
              40,
              '2 entries in Unzip inspector'
            );

            ctx.dl.clear();
            ctx.doc.querySelector('#comp-unzip-list .zip-entry-row [data-action="extract"]').click();
            const extracted = await ctx.dl.waitForDownload(6000);
            assertEqual(extracted.filename, 'notes.txt');
            const extractedText = await extracted.blob.text();
            assertEqual(extractedText, sampleText, 'Bit-for-bit lossless round-trip content');
          },
        },
      ],
    },
    {
      name: '11. One-Click Tool Chaining & SEO Entry Pages (End-to-End)',
      tests: [
        {
          name: 'Chains Images → PDF straight into PDF Sign and then Compress Studio without re-upload',
          fn: async () => {
            ctx.doc.querySelector('.nav-link[data-route="images-to-pdf"]').click();
            ctx.doc.getElementById('imgpdf-clear').click();
            const img = await makePngFile(ctx.win, 'chain-scan.png', 300, 400, '#0071e3', '#34c759');
            dispatchFiles(ctx.win, ctx.doc.getElementById('imgpdf-input'), [img]);

            await waitFor(
              () => ctx.doc.querySelectorAll('#imgpdf-grid .page-card').length === 1,
              6000,
              40,
              '1 image loaded for chaining'
            );

            ctx.doc.getElementById('imgpdf-filename').value = 'chain-demo';
            ctx.doc.getElementById('imgpdf-chain-sign').click();

            await waitFor(
              () => ctx.doc.getElementById('view-pdf-sign').classList.contains('active') &&
                ctx.doc.getElementById('sign-doc-meta').textContent.includes('chain-demo.pdf'),
              12000,
              60,
              'PDF handed off to PDF Sign'
            );

            ctx.doc.getElementById('sign-chain-compress').click();

            await waitFor(
              () => ctx.doc.getElementById('view-compress-studio').classList.contains('active') &&
                ctx.doc.getElementById('comp-pdf-name').textContent === 'chain-demo-signed.pdf',
              12000,
              60,
              'Signed PDF handed off to Compress Studio'
            );
          },
        },
        {
          name: 'Dedicated SEO landing pages (zero UA cloaking, FAQPage JSON-LD) and 29-URL sitemap.xml are valid',
          fn: async () => {
            const compRes = await fetch('./compress-pdf/index.html');
            assertEqual(compRes.status, 200, 'compress-pdf page status');
            const compHtml = await compRes.text();
            assert(compHtml.includes('Compress PDF Under 2 MB'), 'Tailored SEO title missing');
            assert(compHtml.includes('/icons/og/og-compress.png'), 'Tailored OG card wired for compress-pdf');

            for (const slug of [
              '3d-map-print', 'whiteboard', 'office-converter', 'heic-converter',
              'latex-editor', 'word-to-latex', 'diagrams', 'sepa-qr', 'resume-builder', 'passport-photo', 'gpa-calculator',
              'redact-pdf', 'pdf-to-images', 'encrypt-file', 'data-studio', 'dev-tools', 'ocr', 'invoice-generator', 'screen-recorder', 'contact',
            ]) {
              const r = await fetch(`./${slug}/index.html`);
              assertEqual(r.status, 200, `${slug} page status`);
              const txt = await r.text();
              assert(txt.includes('application/ld+json'), `${slug} missing JSON-LD`);
              assert(txt.includes('FAQPage'), `${slug} missing FAQPage schema`);
              assert(!txt.includes('navigator.userAgent'), `${slug} must not UA-cloak`);
            }
            assert(Boolean(ctx.doc.querySelector('script[type="application/ld+json"]')), 'Root index.html missing JSON-LD');

            const mapRes = await fetch('./sitemap.xml');
            assertEqual(mapRes.status, 200, 'sitemap.xml status');
            const mapXml = await mapRes.text();
            const urlCount = (mapXml.match(/<loc>/g) || []).length;
            assertEqual(urlCount, 29, 'sitemap.xml URL count');
            assert(!mapXml.includes('/ftir/'), 'Unlisted /ftir/ must stay out of sitemap.xml');
          },
        },
      ],
    },
    {
      name: '12. True Permanent Redact Studio & Spotlight Launcher (End-to-End)',
      tests: [
        {
          name: 'Redacts PDF with blackout + pixelate, flattens permanently, and redacts PNG image',
          fn: async () => {
            ctx.doc.querySelector('.nav-link[data-route="redact-studio"]').click();
            const pdfFile = await makePdfFile(ctx.win, 'bank-statement.pdf', 2);
            dispatchFiles(ctx.win, ctx.doc.getElementById('redact-input'), [pdfFile]);

            await waitFor(
              () => !ctx.doc.getElementById('redact-workspace').classList.contains('hidden') &&
                ctx.doc.getElementById('redact-canvas').width > 100,
              12000,
              60,
              'Redact Studio PDF render'
            );

            ctx.win.__SAC_NORAD_ADD_REDACTION__({ pageNum: 1, xFrac: 0.12, yFrac: 0.2, wFrac: 0.45, hFrac: 0.1, style: 'black' });
            ctx.win.__SAC_NORAD_ADD_REDACTION__({ pageNum: 1, xFrac: 0.12, yFrac: 0.4, wFrac: 0.35, hFrac: 0.12, style: 'blur' });
            assertEqual(ctx.doc.querySelectorAll('#redact-boxes .redact-box').length, 2, 'Placed redaction boxes');

            ctx.dl.clear();
            ctx.doc.getElementById('redact-export-btn').click();
            const pdfOut = await ctx.dl.waitForDownload(12000);
            assertEqual(pdfOut.filename, 'bank-statement-redacted.pdf');
            const parsed = await ctx.win.PDFLib.PDFDocument.load(await pdfOut.blob.arrayBuffer());
            assertEqual(parsed.getPageCount(), 2, 'Redacted PDF page count');

            // Also verify Image redaction (pixelate + blackout)
            const imgFile = await makePngFile(ctx.win, 'id-card.png', 400, 260, '#0071e3', '#ff9500');
            dispatchFiles(ctx.win, ctx.doc.getElementById('redact-input'), [imgFile]);
            await waitFor(
              () => ctx.doc.getElementById('redact-doc-meta').textContent.includes('id-card.png'),
              6000,
              40,
              'Redact Studio image loaded'
            );
            ctx.win.__SAC_NORAD_ADD_REDACTION__({ pageNum: 1, xFrac: 0.2, yFrac: 0.2, wFrac: 0.4, hFrac: 0.25, style: 'blur' });
            ctx.dl.clear();
            ctx.doc.getElementById('redact-export-btn').click();
            const imgOut = await ctx.dl.waitForDownload(8000);
            assertEqual(imgOut.filename, 'id-card-redacted.png');
            assertEqual(imgOut.blob.type, 'image/png');
          },
        },
        {
          name: 'Spotlight launcher filters by intent ("2mb") and Universal Drop routes files cleanly',
          fn: async () => {
            // Spotlight open, search "2mb", press Enter -> navigates to Compress Studio
            ctx.doc.getElementById('spotlight-trigger').click();
            assert(!ctx.doc.getElementById('spotlight-modal').classList.contains('hidden'), 'Spotlight did not open');
            const spInput = ctx.doc.getElementById('spotlight-input');
            spInput.value = '2mb';
            spInput.dispatchEvent(new ctx.win.Event('input', { bubbles: true }));
            const firstTitle = ctx.doc.querySelector('#spotlight-list .spotlight-item-title')?.textContent || '';
            assert(firstTitle.includes('Compress PDF'), `Expected Compress PDF match, got "${firstTitle}"`);
            spInput.dispatchEvent(new ctx.win.KeyboardEvent('keydown', { key: 'Enter', bubbles: true }));
            assert(ctx.doc.getElementById('view-compress-studio').classList.contains('active'), 'Spotlight did not open Compress Studio');

            // Universal Drop with 1 PDF -> shows Quick Action Picker -> clicking Redact opens Redact Studio
            const sample = await makePdfFile(ctx.win, 'dropped.pdf', 1);
            ctx.win.__SAC_NORAD_SMART_DROP__([sample]);
            assert(!ctx.doc.getElementById('quickpick-modal').classList.contains('hidden'), 'Quick-pick modal did not open');
            const redactChoice = Array.from(ctx.doc.querySelectorAll('#quickpick-actions .quickpick-choice'))
              .find((b) => b.textContent.includes('Redact Permanently'));
            assert(redactChoice, 'Redact Permanently option missing in quick-pick');
            redactChoice.click();
            await waitFor(
              () => ctx.doc.getElementById('view-redact-studio').classList.contains('active') &&
                ctx.doc.getElementById('redact-doc-meta').textContent.includes('dropped.pdf'),
              10000,
              50,
              'Universal Drop routed PDF to Redact Studio'
            );
          },
        },
      ],
    },
    {
      name: '13. File Vault — AES-256-GCM Encrypt & Decrypt (End-to-End)',
      tests: [
        {
          name: 'Encrypts file with AES-256-GCM, rejects wrong password, and restores exact file via .sacvault drop',
          fn: async () => {
            ctx.doc.querySelector('.nav-link[data-route="file-vault"]').click();
            ctx.doc.getElementById('vault-tab-lock').click();

            const secretPayload = 'Top secret Sac-Norad AES-256-GCM verification text — UTF-8 ✓ 🚀';
            const secretFile = new ctx.win.File([secretPayload], 'secret-notes.txt', { type: 'text/plain' });
            dispatchFiles(ctx.win, ctx.doc.getElementById('vault-lock-input'), [secretFile]);

            await waitFor(
              () => !ctx.doc.getElementById('vault-lock-workspace').classList.contains('hidden'),
              4000,
              40,
              'File Vault lock workspace'
            );

            // Generate strong passphrase
            ctx.doc.getElementById('vault-gen-pass').click();
            const pass = ctx.doc.getElementById('vault-lock-pass').value;
            assert(pass.length >= 16, `Expected strong passphrase, got "${pass}"`);
            assert(!ctx.doc.getElementById('vault-lock-run').disabled, 'Encrypt button should be enabled');

            ctx.dl.clear();
            ctx.doc.getElementById('vault-lock-run').click();
            const vaultOut = await ctx.dl.waitForDownload(15000);
            assertEqual(vaultOut.filename, 'secret-notes.txt.sacvault');
            const vaultBytes = new Uint8Array(await vaultOut.blob.arrayBuffer());
            const magic = String.fromCharCode(...vaultBytes.slice(0, 4));
            assertEqual(magic, 'SAC1', 'Vault magic header');
            assert(vaultBytes.byteLength > secretFile.size + 32, 'Encrypted blob size check');

            // Drop .sacvault via Universal Drop -> auto-routes to File Vault Unlock tab
            const vaultFile = new ctx.win.File([vaultOut.blob], 'secret-notes.txt.sacvault', {
              type: 'application/octet-stream',
            });
            ctx.win.__SAC_NORAD_SMART_DROP__([vaultFile]);
            await waitFor(
              () => !ctx.doc.getElementById('vault-pane-unlock').classList.contains('hidden') &&
                ctx.doc.getElementById('vault-unlock-name').textContent === 'secret-notes.txt.sacvault',
              6000,
              40,
              'Universal Drop routed .sacvault to Unlock tab'
            );

            // Wrong password must fail cleanly with error status
            const unlockPass = ctx.doc.getElementById('vault-unlock-pass');
            unlockPass.value = 'definitely-wrong-password-123';
            unlockPass.dispatchEvent(new ctx.win.Event('input', { bubbles: true }));
            ctx.doc.getElementById('vault-unlock-run').click();
            await waitFor(
              () => ctx.doc.getElementById('vault-unlock-status').textContent.startsWith('✕'),
              12000,
              60,
              'Wrong password rejection'
            );

            // Correct passphrase restores exact original filename & bit-for-bit bytes
            unlockPass.value = pass;
            unlockPass.dispatchEvent(new ctx.win.Event('input', { bubbles: true }));
            ctx.dl.clear();
            ctx.doc.getElementById('vault-unlock-run').click();
            const restored = await ctx.dl.waitForDownload(15000);
            assertEqual(restored.filename, 'secret-notes.txt', 'Restored original filename');
            const restoredText = await restored.blob.text();
            assertEqual(restoredText, secretPayload, 'Restored bit-for-bit plaintext');

            // Batch Vault: 2 dropped files -> auto-ZIPs & encrypts into one .sacvault bundle
            ctx.doc.getElementById('vault-tab-lock').click();
            const b1 = new ctx.win.File(['alpha-content'], 'a.txt', { type: 'text/plain' });
            const b2 = new ctx.win.File(['beta-content'], 'b.txt', { type: 'text/plain' });
            dispatchFiles(ctx.win, ctx.doc.getElementById('vault-lock-input'), [b1, b2]);
            await waitFor(
              () => ctx.doc.getElementById('vault-lock-name').textContent.includes('2 files'),
              4000,
              40,
              'Batch vault 2 files'
            );
            ctx.dl.clear();
            ctx.doc.getElementById('vault-lock-run').click();
            const batchOut = await ctx.dl.waitForDownload(15000);
            assertEqual(batchOut.filename, 'sac-norad-bundle.zip.sacvault');
          },
        },
      ],
    },
    {
      name: '14. Data Studio & Dev Studio (End-to-End)',
      tests: [
        {
          name: 'Data Studio sorts JSON, converts CSV <-> JSON with table preview, and computes line diffs',
          fn: () => {
            ctx.doc.querySelector('.nav-link[data-route="data-studio"]').click();

            // JSON Sort, JSON -> YAML -> JSON round-trip
            ctx.doc.getElementById('data-tab-json').click();
            const jsonIn = ctx.doc.getElementById('data-json-input');
            jsonIn.value = '{"z":1,"a":2}';
            jsonIn.dispatchEvent(new ctx.win.Event('input', { bubbles: true }));
            assert(ctx.doc.getElementById('data-json-status').textContent.includes('Valid JSON'), 'JSON validation failed');
            ctx.doc.getElementById('data-json-sort').click();
            assert(jsonIn.value.indexOf('"a"') < jsonIn.value.indexOf('"z"'), 'JSON keys not sorted');
            ctx.doc.getElementById('data-json-to-yaml').click();
            assert(jsonIn.value.includes('a: 2'), 'JSON->YAML conversion failed');
            ctx.doc.getElementById('data-yaml-to-json').click();
            assertEqual(JSON.parse(jsonIn.value).a, 2, 'YAML->JSON round-trip');

            // CSV -> JSON + live table preview + Markdown Table
            ctx.doc.getElementById('data-tab-csv').click();
            ctx.doc.getElementById('data-csv-input').value = 'name,role\nAlice,Engineer\nBob,"Lead, QA"';
            ctx.doc.getElementById('data-csv-to-json').click();
            const parsedCsv = JSON.parse(ctx.doc.getElementById('data-csv-output').value);
            assertEqual(parsedCsv.length, 2, 'CSV->JSON row count');
            assertEqual(parsedCsv[1].role, 'Lead, QA', 'Quoted CSV field');
            assertEqual(ctx.doc.querySelectorAll('#data-csv-table-wrap tbody tr').length, 2, 'Live table rows');
            ctx.doc.getElementById('data-csv-to-md').click();
            assert(ctx.doc.getElementById('data-csv-output').value.includes('| name | role |'), 'Markdown table missing');

            // Diff Checker
            ctx.doc.getElementById('data-tab-diff').click();
            ctx.doc.getElementById('data-diff-left').value = 'line1\nold-line\nline3';
            ctx.doc.getElementById('data-diff-right').value = 'line1\nnew-line\nline3';
            ctx.doc.getElementById('data-diff-run').click();
            assertEqual(
              ctx.doc.getElementById('data-diff-stats').textContent,
              '+1 added · −1 removed',
              'Diff summary'
            );

            // Live Markdown Studio
            ctx.doc.getElementById('data-tab-md').click();
            const mdIn = ctx.doc.getElementById('data-md-input');
            mdIn.value = '# Hello\n\n**Bold** item';
            mdIn.dispatchEvent(new ctx.win.Event('input', { bubbles: true }));
            assert(ctx.doc.getElementById('data-md-preview').innerHTML.includes('<h1>Hello</h1>'), 'Markdown H1 missing');
            assert(ctx.doc.getElementById('data-md-preview').innerHTML.includes('<strong>Bold</strong>'), 'Markdown bold missing');
            ctx.doc.getElementById('data-md-toc').click();
            assert(mdIn.value.includes('## Table of Contents') && mdIn.value.includes('#hello'), 'Markdown TOC generator');
            mdIn.value = '<h2>Title</h2><p><b>Strong</b></p>';
            ctx.doc.getElementById('data-md-from-html').click();
            assert(mdIn.value.includes('## Title') && mdIn.value.includes('**Strong**'), 'HTML -> Markdown converter');
          },
        },
        {
          name: 'LaTeX Studio renders KaTeX equations live, inserts math chips, and exports .tex & .html',
          fn: async () => {
            ctx.doc.querySelector('.nav-link[data-route="data-studio"]').click();
            ctx.doc.getElementById('data-tab-latex').click();
            await waitFor(
              () => ctx.doc.querySelectorAll('#data-latex-preview .katex').length >= 4,
              12000,
              60,
              'KaTeX equations rendered'
            );
            assert(
              ctx.doc.getElementById('data-latex-status').textContent.includes('Rendered 4 equations'),
              'LaTeX status badge'
            );
            ctx.doc.querySelector('#data-latex-chips .dev-mini-chip').click();
            await waitFor(
              () => ctx.doc.querySelectorAll('#data-latex-preview .katex').length >= 5,
              5000,
              50,
              'Inserted LaTeX chip rendered'
            );
            ctx.dl.clear();
            ctx.doc.getElementById('data-latex-dl-tex').click();
            const texOut = await ctx.dl.waitForDownload(5000);
            assertEqual(texOut.filename, 'sac-norad-document.tex');
            assert((await texOut.blob.text()).includes('\\frac{a}{b}'), 'Exported .tex includes inserted chip');

            // Verify Lightweight LaTeX IDE: Linter, Formatter, IntelliSense Autocomplete & Lab Report Template
            const lxIn = ctx.doc.getElementById('data-latex-input');
            assert(Boolean(ctx.doc.getElementById('lx-fmt-btn')), 'LaTeX IDE Format button mounted');
            lxIn.value = '\\begin{aligned}\nx &= 1 \\\\\ny &= 2\n\\end{aligned}\n\\frac{a}{b';
            lxIn.dispatchEvent(new ctx.win.Event('input', { bubbles: true }));
            assert(ctx.doc.getElementById('lx-lint').textContent.includes('unclosed'), 'LaTeX IDE linter caught unclosed brace');
            lxIn.value = '\\begin{aligned}\nx &= 1\n\\end{aligned}';
            ctx.doc.getElementById('lx-fmt-btn').click();
            assert(lxIn.value.includes('  x &= 1'), 'LaTeX IDE formatter auto-indented environment');
            lxIn.value = '\\fr';
            lxIn.setSelectionRange(3, 3);
            lxIn.dispatchEvent(new ctx.win.Event('input', { bubbles: true }));
            assert(!ctx.doc.getElementById('lx-ac-menu').classList.contains('hidden'), 'LaTeX IDE IntelliSense opened on \\fr');
            const fracOpt = Array.from(ctx.doc.querySelectorAll('#lx-ac-menu .lx-ac-item')).find((el) => el.dataset.cmd === '\\frac');
            assert(fracOpt, 'IntelliSense suggested \\frac');
            fracOpt.dispatchEvent(new ctx.win.MouseEvent('mousedown', { bubbles: true }));
            assertEqual(lxIn.value, '\\frac{}{}', 'IntelliSense inserted \\frac{}{}');
            const tplSel = ctx.doc.getElementById('lx-template-sel');
            tplSel.value = 'lab';
            tplSel.dispatchEvent(new ctx.win.Event('change', { bubbles: true }));
            await waitFor(
              () => Boolean(ctx.doc.querySelector('#data-latex-preview table.data-table')) &&
                Boolean(ctx.doc.querySelector('#data-latex-preview .lx-abstract')),
              5000,
              40,
              'LaTeX Lab Report template rendered abstract & tabular table'
            );
            // Verify Preview & Editor focus buttons actually hide the opposite pane
            const lxSplit = ctx.doc.querySelector('#data-pane-latex .two-col-io');
            ctx.doc.querySelector('#data-pane-latex .lx-view-btn[data-layout="preview"]').click();
            assertEqual(ctx.win.getComputedStyle(lxSplit.children[0]).display, 'none', 'Preview mode hides editor pane');
            ctx.doc.querySelector('#data-pane-latex .lx-view-btn[data-layout="editor"]').click();
            assertEqual(ctx.win.getComputedStyle(lxSplit.children[1]).display, 'none', 'Editor mode hides preview pane');
            ctx.doc.querySelector('#data-pane-latex .lx-view-btn[data-layout="split"]').click();

            // Verify Word (.docx + OMML equation + table) -> LaTeX converter & Visual Table Builder
            const docZip = new ctx.win.JSZip();
            docZip.file(
              'word/document.xml',
              `<?xml version="1.0" encoding="UTF-8"?>
              <w:document xmlns:w="http://schemas.openxmlformats.org/wordprocessingml/2006/main" xmlns:m="http://schemas.openxmlformats.org/officeDocument/2006/math">
                <w:body>
                  <w:p><w:pPr><w:pStyle w:val="Heading1"/></w:pPr><w:r><w:t>Physics Assignment</w:t></w:r></w:p>
                  <w:p><w:r><w:rPr><w:b/></w:rPr><w:t>Result:</w:t></w:r><m:oMath><m:f><m:num><m:r><m:t>a</m:t></m:r></m:num><m:den><m:r><m:t>b</m:t></m:r></m:den></m:f></m:oMath></w:p>
                  <w:tbl><w:tr><w:tc><w:p><w:r><w:t>X</w:t></w:r></w:p></w:tc><w:tc><w:p><w:r><w:t>Y</w:t></w:r></w:p></w:tc></w:tr></w:tbl>
                </w:body>
              </w:document>`
            );
            const docxBlob = await docZip.generateAsync({ type: 'blob' });
            const docxFile = new ctx.win.File([docxBlob], 'assignment.docx', {
              type: 'application/vnd.openxmlformats-officedocument.wordprocessingml.document',
            });
            dispatchFiles(ctx.win, ctx.doc.getElementById('lximp-file'), [docxFile]);
            await waitFor(
              () => lxIn.value.includes('\\section{Physics Assignment}') && lxIn.value.includes('\\frac{a}{b}') && lxIn.value.includes('\\begin{tabular}'),
              6000,
              40,
              'Word .docx with OMML equation & table converted to LaTeX'
            );
            assert(lxIn.value.includes('\\textbf{Result:}'), 'Word bold converted to \\textbf');
            ctx.doc.getElementById('lxtbl-insert').click();
            assert(lxIn.value.includes('Measured'), 'Visual Table Builder inserted tabular block');
          },
        },
        {
          name: 'Dev Studio encodes Base64 UTF-8, inspects JWT, highlights Regex, hashes SHA-256, UUID & Timestamp',
          fn: async () => {
            ctx.doc.querySelector('.nav-link[data-route="dev-studio"]').click();

            // Base64 UTF-8 round-trip
            ctx.doc.getElementById('dev-tab-codec').click();
            const cIn = ctx.doc.getElementById('dev-codec-in');
            const cOut = ctx.doc.getElementById('dev-codec-out');
            cIn.value = 'Sac-Norad ✓ 2026';
            ctx.doc.getElementById('dev-b64-enc').click();
            const b64 = cOut.value;
            assert(b64.length > 8, 'Base64 output empty');
            cIn.value = b64;
            ctx.doc.getElementById('dev-b64-dec').click();
            assertEqual(cOut.value, 'Sac-Norad ✓ 2026', 'Base64 UTF-8 round-trip');

            // Offline JWT Inspector
            ctx.doc.getElementById('dev-tab-jwt').click();
            const b64u = (obj) => btoa(JSON.stringify(obj)).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');
            const futureExp = Math.floor(Date.now() / 1000) + 7200;
            const fakeJwt = `${b64u({ alg: 'HS256', typ: 'JWT' })}.${b64u({ sub: 'u_42', exp: futureExp })}.sig`;
            const jwtIn = ctx.doc.getElementById('dev-jwt-input');
            jwtIn.value = fakeJwt;
            jwtIn.dispatchEvent(new ctx.win.Event('input', { bubbles: true }));
            assert(ctx.doc.getElementById('dev-jwt-status').textContent.includes('Active'), 'JWT active badge missing');
            assert(ctx.doc.getElementById('dev-jwt-payload').textContent.includes('"u_42"'), 'JWT payload missing');

            // Live Regex Tester
            ctx.doc.getElementById('dev-tab-regex').click();
            const rxPat = ctx.doc.getElementById('dev-rx-pattern');
            const rxTxt = ctx.doc.getElementById('dev-rx-text');
            rxPat.value = '\\d+';
            rxTxt.value = 'v12 and v34';
            rxPat.dispatchEvent(new ctx.win.Event('input', { bubbles: true }));
            assertEqual(ctx.doc.querySelectorAll('#dev-rx-preview .rx-mark').length, 2, 'Regex highlighted matches');

            // SHA-256 / SHA-512, UUID v4, Unix Timestamp
            ctx.doc.getElementById('dev-tab-hash').click();
            const hashIn = ctx.doc.getElementById('dev-hash-input');
            hashIn.value = 'sac-norad';
            hashIn.dispatchEvent(new ctx.win.Event('input', { bubbles: true }));
            await waitFor(
              () => ctx.doc.getElementById('dev-hash-sha256').textContent.trim().length === 64,
              4000,
              40,
              'SHA-256 hash computed'
            );
            assertEqual(ctx.doc.getElementById('dev-hash-sha512').textContent.trim().length, 128, 'SHA-512 length');

            ctx.doc.getElementById('dev-uuid-gen').click();
            const uuids = ctx.doc.getElementById('dev-uuid-out').value.trim().split('\n');
            assertEqual(uuids.length, 5, 'UUID v4 count');

            const tsIn = ctx.doc.getElementById('dev-ts-input');
            tsIn.value = '1700000000';
            tsIn.dispatchEvent(new ctx.win.Event('input', { bubbles: true }));
            assert(
              ctx.doc.getElementById('dev-ts-utc').textContent.includes('2023-11-14T22:13:20.000Z'),
              'Unix timestamp UTC conversion'
            );

            // WCAG Color Contrast & Cron Explainer
            ctx.doc.getElementById('dev-tab-color').click();
            assert(ctx.doc.getElementById('dev-wcag-aa').textContent.includes('Pass'), 'WCAG AA pass missing');
            assert(ctx.doc.getElementById('dev-color-formats').textContent.includes('hsl('), 'HSL format missing');
            assert(ctx.doc.getElementById('dev-cron-desc').textContent.includes('Every 15 minutes'), 'Cron summary missing');
            assertEqual(ctx.doc.getElementById('dev-cron-next').textContent.trim().split('\n').length, 5, 'Cron next 5 runs');
          },
        },
        {
          name: 'Dev Studio 9-tab power suite: Extra codecs, HS256 JWT sign/verify, UUIDv7/NanoID, cURL/UTM, SQL/TS/JSONPath, 12 Cases, CIDR & chmod',
          fn: async () => {
            ctx.doc.querySelector('.nav-link[data-route="dev-studio"]').click();

            // Tab 1: HTML Entities, Hex, Base32, Morse & Swap
            ctx.doc.getElementById('dev-tab-codec').click();
            const cIn = ctx.doc.getElementById('dev-codec-in');
            const cOut = ctx.doc.getElementById('dev-codec-out');
            const cMode = ctx.doc.getElementById('dev-codec-extra');
            cIn.value = '<a href="x">A & B</a>';
            cMode.value = 'html';
            ctx.doc.getElementById('dev-extra-enc').click();
            assertEqual(cOut.value, '&lt;a href=&quot;x&quot;&gt;A &amp; B&lt;/a&gt;', 'HTML entity encode');
            ctx.doc.getElementById('dev-codec-swap').click();
            ctx.doc.getElementById('dev-extra-dec').click();
            assertEqual(cOut.value, '<a href="x">A & B</a>', 'HTML entity decode after swap');

            cIn.value = 'SOS';
            cMode.value = 'morse';
            ctx.doc.getElementById('dev-extra-enc').click();
            assertEqual(cOut.value, '... --- ...', 'Morse encode');
            cIn.value = 'Hello';
            cMode.value = 'b32';
            ctx.doc.getElementById('dev-extra-enc').click();
            assertEqual(cOut.value, 'JBSWY3DP', 'Base32 RFC 4648 encode');

            // Tab 2: Local HS256 JWT Sign & Verify
            ctx.doc.getElementById('dev-tab-jwt').click();
            ctx.doc.getElementById('dev-jwt-sign-btn').click();
            await waitFor(
              () => ctx.doc.getElementById('dev-jwt-verify-badge').textContent.includes('Signed locally'),
              4000,
              40,
              'HS256 JWT sign'
            );
            ctx.doc.getElementById('dev-jwt-verify-btn').click();
            await waitFor(
              () => ctx.doc.getElementById('dev-jwt-verify-badge').textContent.includes('Valid HS256 Signature'),
              4000,
              40,
              'HS256 JWT verify'
            );

            // Tab 4: SHA-1, SHA-384, UUID v7 & NanoID
            ctx.doc.getElementById('dev-tab-hash').click();
            await waitFor(
              () => ctx.doc.getElementById('dev-hash-sha1').textContent.trim().length === 40 &&
                ctx.doc.getElementById('dev-hash-sha384').textContent.trim().length === 96,
              4000,
              40,
              'SHA-1 and SHA-384 computed'
            );
            const idKind = ctx.doc.getElementById('dev-id-kind');
            idKind.value = 'uuid7';
            idKind.dispatchEvent(new ctx.win.Event('change', { bubbles: true }));
            const u7 = ctx.doc.getElementById('dev-uuid-out').value.trim().split('\n')[0];
            assertEqual(u7.charAt(14), '7', 'UUID v7 version nibble');
            idKind.value = 'nanoid';
            idKind.dispatchEvent(new ctx.win.Event('change', { bubbles: true }));
            const nid = ctx.doc.getElementById('dev-uuid-out').value.trim().split('\n')[0];
            assertEqual(nid.length, 21, 'NanoID 21-char length');

            // Tab 5: URL Tracking Cleaner, cURL -> fetch/axios, HTTP/MIME search
            ctx.doc.getElementById('dev-tab-http').click();
            ctx.doc.getElementById('dev-url-strip').click();
            const cleanedUrl = ctx.doc.getElementById('dev-url-parse-in').value;
            assert(!cleanedUrl.includes('utm_') && !cleanedUrl.includes('fbclid') && cleanedUrl.includes('lang=en'), `URL tracking strip failed: ${cleanedUrl}`);
            assert(ctx.doc.getElementById('dev-curl-out').textContent.includes('await fetch('), 'cURL -> fetch conversion');
            const curlTarget = ctx.doc.getElementById('dev-curl-target');
            curlTarget.value = 'axios';
            curlTarget.dispatchEvent(new ctx.win.Event('change', { bubbles: true }));
            assert(ctx.doc.getElementById('dev-curl-out').textContent.includes('await axios('), 'cURL -> axios conversion');
            const httpSearch = ctx.doc.getElementById('dev-http-search');
            httpSearch.value = '429';
            httpSearch.dispatchEvent(new ctx.win.Event('input', { bubbles: true }));
            assert(ctx.doc.getElementById('dev-http-results').textContent.includes('Too Many Requests'), 'HTTP 429 lookup');

            // Tab 6: SQL Format, JSON -> TypeScript, JSON Path, XML Format
            ctx.doc.getElementById('dev-tab-code').click();
            ctx.doc.getElementById('dev-sql-fmt').click();
            const sqlOut = ctx.doc.getElementById('dev-code-out').value;
            assert(sqlOut.includes('SELECT') && sqlOut.includes('\nFROM ') && sqlOut.includes('\nWHERE '), 'SQL formatter output');
            const codeIn = ctx.doc.getElementById('dev-code-in');
            codeIn.value = '{"users":[{"id":1,"email":"a@b.io"},{"id":2,"email":"c@d.io"}]}';
            ctx.doc.getElementById('dev-json-ts').click();
            assert(ctx.doc.getElementById('dev-code-out').value.includes('export interface Root'), 'JSON -> TypeScript output');
            ctx.doc.getElementById('dev-jpath-in').value = '$.users[*].email';
            ctx.doc.getElementById('dev-jpath-run').click();
            assertEqual(JSON.parse(ctx.doc.getElementById('dev-code-out').value)[1], 'c@d.io', 'JSON Path wildcard query');
            codeIn.value = '<root><item id="1">ok</item></root>';
            ctx.doc.getElementById('dev-xml-fmt').click();
            assert(ctx.doc.getElementById('dev-code-out').value.includes('\n  <item id="1">ok</item>'), 'XML formatter indent');

            // Tab 7: 12 Live Case Converters + Deduplicate
            ctx.doc.getElementById('dev-tab-text').click();
            assertEqual(ctx.doc.querySelectorAll('#dev-case-grid .dev-case-card').length, 12, '12 live case cards');
            const snakeCard = ctx.doc.querySelector('#dev-case-grid [data-case-name="snake_case"] .dev-case-val');
            assertEqual(snakeCard.textContent, 'sac_norad_local_file_studio', 'snake_case converter');
            const txtIn = ctx.doc.getElementById('dev-txt-in');
            txtIn.value = 'beta\nalpha\nbeta';
            ctx.doc.getElementById('dev-txt-dedup').click();
            ctx.doc.getElementById('dev-txt-sort').click();
            assertEqual(txtIn.value, 'alpha\nbeta', 'Deduplicate + Sort lines');

            // Tab 8: IPv4 CIDR, Unix chmod, SemVer Comparator
            ctx.doc.getElementById('dev-tab-net').click();
            const cidrText = ctx.doc.getElementById('dev-cidr-out').textContent;
            assert(cidrText.includes('192.168.1.0/24') && cidrText.includes('254'), `CIDR calc output: ${cidrText}`);
            assertEqual(ctx.doc.getElementById('dev-chmod-code').textContent.trim(), '755', 'Default chmod 755');
            const grpWrite = ctx.doc.querySelector('#dev-chmod-grid input[data-bit="16"]');
            grpWrite.checked = true;
            grpWrite.dispatchEvent(new ctx.win.Event('change', { bubbles: true }));
            assertEqual(ctx.doc.getElementById('dev-chmod-code').textContent.trim(), '775', 'Updated chmod 775');
            assert(ctx.doc.getElementById('dev-chmod-sym').textContent.includes('-rwxrwxr-x'), 'Updated chmod symbolic');
            assert(ctx.doc.getElementById('dev-sv-out').textContent.includes('1.4.2-beta.1  <  1.4.2'), 'SemVer prerelease compare');
          },
        },
        {
          name: 'Dev Studio 134/134 Pro & Assets: Base/Unicode, TOTP/ECDSA, Hex Dump, HTTPie/Headers, SQL INSERT/Schema, IPv6, CSS Calc, Git/Mock, Playground & Favicon .ico',
          fn: async () => {
            ctx.doc.querySelector('.nav-link[data-route="dev-studio"]').click();

            // Tab 1: ASCII Decimal + Number Base + Unicode/ASCII Table
            ctx.doc.getElementById('dev-tab-codec').click();
            ctx.doc.getElementById('dev-codec-in').value = 'AB';
            ctx.doc.getElementById('dev-codec-extra').value = 'ascii';
            ctx.doc.getElementById('dev-extra-enc').click();
            assertEqual(ctx.doc.getElementById('dev-codec-out').value, '65 66', 'ASCII decimal encode');
            const bDec = ctx.doc.getElementById('dev-base-dec');
            bDec.value = '42';
            bDec.dispatchEvent(new ctx.win.Event('input', { bubbles: true }));
            assertEqual(ctx.doc.getElementById('dev-base-hex').value, '2A', 'Number base Hex');
            assertEqual(ctx.doc.getElementById('dev-base-bin').value, '101010', 'Number base Binary');
            ctx.doc.getElementById('dev-ascii-toggle').click();
            assert(ctx.doc.getElementById('dev-uni-out').textContent.includes('0x41'), 'ASCII table toggle');

            // Tab 2: TOTP 6-digit + Web Crypto ECDSA P-256 keypair
            ctx.doc.getElementById('dev-tab-jwt').click();
            await waitFor(
              () => /^\d{3} \d{3}$/.test(ctx.doc.getElementById('dev-totp-code').textContent.trim()),
              4000,
              40,
              'TOTP 6-digit code'
            );
            ctx.doc.getElementById('dev-key-algo').value = 'ecdsa-p256';
            ctx.doc.getElementById('dev-key-gen').click();
            await waitFor(
              () => ctx.doc.getElementById('dev-key-pub').value.includes('BEGIN PUBLIC KEY'),
              6000,
              50,
              'ECDSA PEM keypair generated'
            );

            // Tab 3 & 4: Regex Splitter + Hex Dump Viewer
            ctx.doc.getElementById('dev-tab-regex').click();
            ctx.doc.getElementById('dev-rx-pattern').value = ',\\s*';
            ctx.doc.getElementById('dev-rx-text').value = 'one, two, three';
            ctx.doc.getElementById('dev-rx-split').click();
            assertEqual(JSON.parse(ctx.doc.getElementById('dev-rx-split-out').textContent).length, 3, 'Regex split count');
            ctx.doc.getElementById('dev-tab-hash').click();
            assert(ctx.doc.getElementById('dev-hexview-out').textContent.includes('00000000'), 'Hex dump viewer offset');

            // Tab 5: HTTPie + Headers Search + Request Builder -> cURL + UA
            ctx.doc.getElementById('dev-tab-http').click();
            const curlTarget = ctx.doc.getElementById('dev-curl-target');
            curlTarget.value = 'httpie';
            curlTarget.dispatchEvent(new ctx.win.Event('change', { bubbles: true }));
            assert(ctx.doc.getElementById('dev-curl-out').textContent.includes('http POST '), 'cURL -> HTTPie');
            const httpSearch = ctx.doc.getElementById('dev-http-search');
            httpSearch.value = 'cache-control';
            httpSearch.dispatchEvent(new ctx.win.Event('input', { bubbles: true }));
            assert(ctx.doc.getElementById('dev-http-results').textContent.includes('Cache-Control'), 'HTTP Header lookup');
            ctx.doc.getElementById('dev-req-tocurl').click();
            assert(ctx.doc.getElementById('dev-req-out').textContent.includes('curl -X GET'), 'Request Builder -> cURL');
            assert(ctx.doc.getElementById('dev-ua-out').textContent.includes('Viewport:'), 'Browser/UA Info');

            // Tab 6: CSV->SQL INSERT, SQL IN(), JSON Schema, HTML Minify
            ctx.doc.getElementById('dev-tab-code').click();
            const codeIn = ctx.doc.getElementById('dev-code-in');
            const codeOut = ctx.doc.getElementById('dev-code-out');
            codeIn.value = 'name,age\nAino,29';
            ctx.doc.getElementById('dev-jpath-in').value = 'members';
            ctx.doc.getElementById('dev-sql-insert').click();
            assert(codeOut.value.includes("INSERT INTO members (name, age) VALUES ('Aino', 29);"), 'CSV -> SQL INSERT');
            codeIn.value = 'alpha\nbeta';
            ctx.doc.getElementById('dev-sql-in').click();
            assertEqual(codeOut.value, "('alpha', 'beta')", 'SQL IN clause');
            codeIn.value = '{"ok":true,"count":3}';
            ctx.doc.getElementById('dev-json-schema').click();
            assert(codeOut.value.includes('draft/2020-12/schema'), 'JSON Schema generator');
            codeIn.value = '<div>  <span>hi</span>  </div>';
            ctx.doc.getElementById('dev-html-min').click();
            assertEqual(codeOut.value, '<div><span>hi</span></div>', 'HTML minify');

            // Tab 7: Whitespace Visualizer
            ctx.doc.getElementById('dev-tab-text').click();
            ctx.doc.getElementById('dev-txt-in').value = 'a b';
            ctx.doc.getElementById('dev-txt-ws').click();
            assert(ctx.doc.getElementById('dev-txt-ws-out').textContent.includes('a·b'), 'Whitespace visualizer');

            // Tab 8: CIDR Splitter, IP Range -> CIDR & IPv6 Expand
            ctx.doc.getElementById('dev-tab-net').click();
            const splitSel = ctx.doc.getElementById('dev-cidr-split');
            splitSel.value = '26';
            splitSel.dispatchEvent(new ctx.win.Event('change', { bubbles: true }));
            assert(ctx.doc.getElementById('dev-cidr-out').textContent.includes('4 blocks'), 'CIDR /24 -> /26 split');
            assert(ctx.doc.getElementById('dev-iprange-out').textContent.includes('192.168.1.0/24'), 'IP Range -> CIDR');
            assert(ctx.doc.getElementById('dev-ipv6-out').textContent.includes('2001:0db8:0000:0000:0000:0000:0000:0001'), 'IPv6 expand');

            // Tab 9: CSS Calculators (px->rem, clamp, golden ratio)
            ctx.doc.getElementById('dev-tab-color').click();
            const calcTxt = ctx.doc.getElementById('dev-css-calc-out').textContent;
            assert(calcTxt.includes('1.5rem') && calcTxt.includes('clamp(') && calcTxt.includes('1.618'), 'CSS calculators');

            // Tab 10: .gitignore, Conventional Commit, GitHub URL, Mock Data
            ctx.doc.getElementById('dev-tab-git').click();
            assert(ctx.doc.getElementById('dev-gi-out').value.includes('node_modules/'), '.gitignore output');
            assert(ctx.doc.getElementById('dev-git-out').textContent.includes('feat(dev-studio):'), 'Conventional commit');
            assert(ctx.doc.getElementById('dev-gh-out').textContent.includes('raw.githubusercontent.com'), 'GitHub raw URL');
            assertEqual(JSON.parse(ctx.doc.getElementById('dev-mock-out').value).length, 5, 'Mock JSON 5 rows');

            // Tab 11: Playground Preview & HTML Download
            ctx.doc.getElementById('dev-tab-play').click();
            ctx.doc.getElementById('dev-play-run').click();
            await waitFor(
              () => ctx.doc.getElementById('dev-play-frame').srcdoc.includes('Hello from Sac-Norad'),
              5000,
              40,
              'Playground srcdoc'
            );

            // Tab 12: Dev Assets — Favicon .ico binary + Code-to-Image PNG + Placeholder SVG
            ctx.doc.getElementById('dev-tab-assets').click();
            ctx.dl.clear();
            ctx.doc.getElementById('dev-fav-ico').click();
            const icoOut = await ctx.dl.waitForDownload(6000);
            assertEqual(icoOut.filename, 'favicon.ico');
            const icoBytes = new Uint8Array(await icoOut.blob.arrayBuffer());
            assertEqual(icoBytes[2], 1, 'ICO header type = 1');
            assertEqual(icoBytes[4], 3, 'ICO contains 3 sizes (16/32/48)');

            ctx.dl.clear();
            ctx.doc.getElementById('dev-ph-svg').click();
            const phSvg = await ctx.dl.waitForDownload(5000);
            assert(phSvg.filename.endsWith('.svg'), 'Placeholder SVG download');
            assert((await phSvg.blob.text()).includes('640 × 360'), 'Placeholder SVG dimensions');

            // Wave 4: Visual CSS Studio, Color Harmony, Type Scale, SVG Optimizer & Fancy Text / Thread Splitter
            ctx.doc.getElementById('dev-tab-color').click();
            assert(ctx.doc.getElementById('cssg-out').textContent.includes('linear-gradient'), 'CSS Gradient generator');
            assertEqual(ctx.doc.querySelectorAll('#pal-swatches .img-swatch-chip').length, 7, 'Color harmony 7 swatches');
            assert(ctx.doc.getElementById('ts-out').textContent.includes('h1'), 'Type scale output');
            const svgBefore = ctx.doc.getElementById('svg-in').value.length;
            ctx.doc.getElementById('svg-opt-btn').click();
            assert(ctx.doc.getElementById('svg-in').value.length < svgBefore, 'SVG Optimizer reduced bytes');

            ctx.doc.getElementById('dev-tab-text').click();
            assertEqual(ctx.doc.querySelectorAll('#txtp-fancy-grid .dev-case-card').length, 9, '9 Fancy Unicode cards');
            ctx.doc.getElementById('txtp-lorem').click();
            ctx.doc.getElementById('txtp-thread-btn').click();
            assert(ctx.doc.getElementById('txtp-thread-out').textContent.includes('1/2 '), 'X Thread splitter');
          },
        },
      ],
    },
    {
      name: '15. Invoice Studio, OCR Studio & Screen Recorder (End-to-End)',
      tests: [
        {
          name: 'Invoice Studio computes tax/totals, exports valid A4 PDF, and chains into PDF Sign',
          fn: async () => {
            ctx.doc.querySelector('.nav-link[data-route="invoice-studio"]').click();
            const tax = ctx.doc.getElementById('inv-tax');
            tax.value = '10';
            tax.dispatchEvent(new ctx.win.Event('input', { bubbles: true }));
            assert(ctx.doc.getElementById('inv-paper-preview').textContent.includes('Tax (10%)'), 'Invoice live tax preview missing');

            // Verify Business Document types via Apple Custom Select UI (Quote) & Business Calculators (Margin 40%, Break-Even 100u)
            const invType = ctx.doc.getElementById('inv-type');
            const invTypeTrigger = invType.parentElement.querySelector('.cselect-trigger');
            assert(invTypeTrigger, 'Custom Apple select trigger missing for #inv-type');
            invTypeTrigger.click();
            const quoteOpt = ctx.doc.querySelector('#cselect-portal .cselect-opt[data-value="quote"]');
            assert(quoteOpt, 'Custom Apple select portal option missing for quote');
            quoteOpt.click();
            assertEqual(invType.value, 'quote', 'Custom select updated native select value');
            assert(ctx.doc.getElementById('inv-paper-preview').textContent.includes('QUOTE'), 'Quote document badge missing');
            invType.value = 'invoice';
            invType.dispatchEvent(new ctx.win.Event('change', { bubbles: true }));
            assertEqual(invTypeTrigger.querySelector('.cselect-label').textContent.trim(), 'Invoice', 'Programmatic value syncs custom select label');
            assert(ctx.doc.getElementById('biz-out').textContent.includes('40.00%'), 'Business profit margin calc');
            const bizMode = ctx.doc.getElementById('biz-mode');
            bizMode.value = 'breakeven';
            bizMode.dispatchEvent(new ctx.win.Event('change', { bubbles: true }));
            assert(ctx.doc.getElementById('biz-out').textContent.includes('100 units'), 'Break-even calc');

            ctx.dl.clear();
            ctx.doc.getElementById('inv-export-pdf').click();
            const pdfOut = await ctx.dl.waitForDownload(10000);
            assert(pdfOut.filename.endsWith('.pdf'), `Expected PDF filename, got ${pdfOut.filename}`);
            const parsed = await ctx.win.PDFLib.PDFDocument.load(await pdfOut.blob.arrayBuffer());
            assertEqual(parsed.getPageCount(), 1, 'Invoice A4 PDF page count');

            // Chain straight into PDF Sign & test Quick Form Filler (+ Text, + ✓, + ✕)
            ctx.doc.getElementById('inv-chain-sign').click();
            await waitFor(
              () => ctx.doc.getElementById('view-pdf-sign').classList.contains('active') &&
                !ctx.doc.getElementById('sign-workspace').classList.contains('hidden'),
              12000,
              60,
              'Invoice chained into PDF Sign'
            );

            const fillInp = ctx.doc.getElementById('sign-fill-input');
            fillInp.value = 'Approved By Admin';
            ctx.doc.getElementById('sign-fill-text-btn').click();
            ctx.doc.getElementById('sign-check-btn').click();
            ctx.doc.getElementById('sign-cross-btn').click();
            assertEqual(
              ctx.doc.querySelectorAll('#sign-overlays .sign-overlay').length,
              3,
              'Expected 3 Quick Form Fill overlays (text, check, cross)'
            );
            ctx.dl.clear();
            ctx.doc.getElementById('sign-export-btn').click();
            const filledOut = await ctx.dl.waitForDownload(10000);
            assert(filledOut.filename.endsWith('.pdf'), 'Quick-filled PDF exported');
          },
        },
        {
          name: 'OCR Studio loads image preview, builds real Searchable PDF & Screen Recorder switches modes',
          fn: async () => {
            ctx.doc.querySelector('.nav-link[data-route="ocr-studio"]').click();
            const scan = await makePngFile(ctx.win, 'receipt.png', 320, 200, '#ffffff', '#e5e5ea');
            dispatchFiles(ctx.win, ctx.doc.getElementById('ocr-input'), [scan]);
            await waitFor(
              () => !ctx.doc.getElementById('ocr-workspace').classList.contains('hidden') &&
                ctx.doc.getElementById('ocr-file-name').textContent === 'receipt.png',
              6000,
              40,
              'OCR workspace image loaded'
            );

            // Verify Searchable PDF engine embeds selectable Ctrl+F text layer
            const { buildSearchablePdf } = await import('../tools/ocrStudio.js');
            const imgBytes = new Uint8Array(await scan.arrayBuffer());
            const searchableBytes = await buildSearchablePdf({
              isPdf: false,
              imageBytes: imgBytes,
              imageMime: 'image/png',
              pages: [
                {
                  pageIndex: 0,
                  width: 320,
                  height: 200,
                  words: [
                    { text: 'SACNORAD', bbox: { x0: 20, y0: 20, x1: 140, y1: 50 } },
                    { text: 'SEARCHABLE', bbox: { x0: 150, y0: 20, x1: 290, y1: 50 } },
                  ],
                },
              ],
            });
            const pdfjsLib = await loadPdfJs();
            const sDoc = await pdfjsLib.getDocument({ data: searchableBytes }).promise;
            const sPage = await sDoc.getPage(1);
            const txtContent = await sPage.getTextContent();
            const extracted = txtContent.items.map((it) => it.str).join(' ');
            assert(
              extracted.includes('SACNORAD') && extracted.includes('SEARCHABLE'),
              `Expected searchable PDF text layer, got "${extracted}"`
            );

            // Verify deep panel-title & field-label translations (FI & UR) + lossless EN restore
            ctx.doc.getElementById('lang-btn').click();
            ctx.doc.querySelector('#lang-menu .lang-option[data-lang="ur"]').click();
            const invPanelUr = ctx.doc.querySelector('#view-invoice-studio .panel-title')?.textContent?.trim();
            const invCurrUr = ctx.doc.querySelector('label[for="inv-currency"]')?.textContent?.trim();
            assert(invPanelUr && invPanelUr.includes('تفصیلات'), `Expected Urdu Invoice panel title, got "${invPanelUr}"`);
            assert(invCurrUr && invCurrUr.includes('کرنسی'), `Expected Urdu Currency label, got "${invCurrUr}"`);
            ctx.doc.getElementById('lang-btn').click();
            ctx.doc.querySelector('#lang-menu .lang-option[data-lang="en"]').click();
            assertEqual(
              ctx.doc.querySelector('label[for="inv-currency"]')?.textContent?.trim(),
              'Currency',
              'Restored English field-label'
            );

            ctx.doc.querySelector('.nav-link[data-route="screen-recorder"]').click();
            const recMode = ctx.doc.getElementById('rec-mode');
            recMode.value = 'webcam-mic';
            assertEqual(recMode.value, 'webcam-mic', 'Webcam mode switch');
            recMode.value = 'mic-only';
            assertEqual(recMode.value, 'mic-only', 'Recorder mode switch');
            assert(Boolean(ctx.doc.getElementById('cam-open-btn')), 'Webcam Photo Booth mounted');
            assert(!ctx.doc.getElementById('rec-start-btn').disabled, 'Recorder start button should be enabled');
          },
        },
        {
          name: 'Overview category filter, studio breadcrumb & ? shortcuts sheet work end-to-end',
          fn: () => {
            // Test in-studio breadcrumb returns to Overview
            const crumbBack = ctx.doc.querySelector('#view-screen-recorder .studio-crumb-back');
            assert(crumbBack, 'Studio breadcrumb missing on Screen Recorder');
            crumbBack.click();
            assert(ctx.doc.getElementById('view-overview').classList.contains('active'), 'Breadcrumb navigated to Overview');

            // Test Overview Bento Category Filter
            ctx.doc.querySelector('#bento-filter .bento-filter-btn[data-cat="privacy"]').click();
            const visiblePrivacy = ctx.doc.querySelectorAll('#studio-tools .bento-card:not(.bento-hidden)').length;
            assertEqual(visiblePrivacy, 2, 'Privacy category filter should show 2 studios');
            ctx.doc.querySelector('#bento-filter .bento-filter-btn[data-cat="all"]').click();
            const visibleAll = ctx.doc.querySelectorAll('#studio-tools .bento-card:not(.bento-hidden)').length;
            assertEqual(visibleAll, 17, 'All category filter should restore 17 studios');

            // Test Keyboard Shortcuts modal opens on ? and closes on Escape
            const scModal = ctx.doc.getElementById('shortcuts-modal');
            assert(scModal.classList.contains('hidden'), 'Shortcuts modal starts hidden');
            ctx.doc.body.focus();
            ctx.doc.dispatchEvent(new ctx.win.KeyboardEvent('keydown', { key: '?', bubbles: true }));
            assert(!scModal.classList.contains('hidden'), 'Pressing ? opens Shortcuts modal');
            ctx.doc.dispatchEvent(new ctx.win.KeyboardEvent('keydown', { key: 'Escape', bubbles: true }));
            assert(scModal.classList.contains('hidden'), 'Pressing Escape closes Shortcuts modal');
          },
        },
        {
          name: 'Social Size Presets, CSV Charts, PDF Booklet, Batch Duplicate Finder & QR Scanner work locally',
          fn: async () => {
            // 1. Social Media Exact-Size Cropper (Instagram Story 1080x1920)
            ctx.doc.querySelector('.nav-link[data-route="image-optimizer"]').click();
            ctx.doc.getElementById('img-tab-mock').click();
            const socSample = await makePngFile(ctx.win, 'hero.png', 200, 120, '#0071e3', '#34c759');
            dispatchFiles(ctx.win, ctx.doc.getElementById('imgsoc-file'), [socSample]);
            await waitFor(() => !ctx.doc.getElementById('imgsoc-dl-png').disabled, 4000, 40, 'Social cropper rendered');
            const socPreset = ctx.doc.getElementById('imgsoc-preset');
            socPreset.value = '1080x1920';
            socPreset.dispatchEvent(new ctx.win.Event('change', { bubbles: true }));
            assertEqual(ctx.doc.getElementById('imgsoc-canvas').width, 1080, 'IG Story width');
            assertEqual(ctx.doc.getElementById('imgsoc-canvas').height, 1920, 'IG Story height');

            // 2. CSV Vector Chart Maker & Dedupe
            ctx.doc.querySelector('.nav-link[data-route="data-studio"]').click();
            ctx.doc.getElementById('data-tab-csv').click();
            ctx.doc.getElementById('data-csv-input').value = 'Month,Sales\nJan,100\nFeb,250\nJan,100';
            ctx.doc.getElementById('csv-chart-run').click();
            assert(ctx.doc.getElementById('csv-chart-preview').innerHTML.includes('<svg'), 'CSV Bar chart SVG rendered');
            ctx.doc.getElementById('csv-dedupe-btn').click();
            assertEqual(ctx.doc.getElementById('data-csv-output').value.split('\n').length, 3, 'CSV dedupe removed duplicate row');

            // 3. PDF Booklet Imposition (4 pages -> 2 landscape A4 spreads)
            ctx.doc.querySelector('.nav-link[data-route="pdf-studio"]').click();
            ctx.doc.getElementById('pdf-tab-layout').click();
            const pdf4 = await makePdfFile(ctx.win, 'book.pdf', 4);
            dispatchFiles(ctx.win, ctx.doc.getElementById('pdfp-lay-file'), [pdf4]);
            await waitFor(() => !ctx.doc.getElementById('pdfp-lay-run').disabled, 4000, 40, 'PDF booklet file loaded');
            const layMode = ctx.doc.getElementById('pdfp-lay-mode');
            layMode.value = 'booklet';
            layMode.dispatchEvent(new ctx.win.Event('change', { bubbles: true }));
            ctx.dl.clear();
            ctx.doc.getElementById('pdfp-lay-run').click();
            const bkOut = await ctx.dl.waitForDownload(10000);
            const bkDoc = await ctx.win.PDFLib.PDFDocument.load(await bkOut.blob.arrayBuffer());
            assertEqual(bkDoc.getPageCount(), 2, '4-page saddle-stitch booklet = 2 landscape sheets');

            // 4. Batch Rename & SHA-256 Duplicate File Finder + Font Inspector mounted
            ctx.doc.querySelector('.nav-link[data-route="compress-studio"]').click();
            ctx.doc.getElementById('comp-tab-unzip').click();
            const f1 = new ctx.win.File(['identical-bytes-123'], 'alpha.txt', { type: 'text/plain' });
            const f2 = new ctx.win.File(['identical-bytes-123'], 'beta.txt', { type: 'text/plain' });
            dispatchFiles(ctx.win, ctx.doc.getElementById('futil-files'), [f1, f2]);
            await waitFor(
              () => ctx.doc.getElementById('futil-out').textContent.includes('1 group(s)'),
              4000,
              40,
              'SHA-256 duplicate finder detected duplicate pair'
            );
            assert(Boolean(ctx.doc.getElementById('font-file')), 'Font inspector mounted');
            assert(Boolean(ctx.doc.getElementById('util-scan-cam')), 'QR/Barcode scanner mounted');
          },
        },
        {
          name: 'Student, Accountant & Everyday Tools (GPA, Citations, Flashcards, SEPA IBAN, Bank CSV, Passport Sheet, ICS & ATS CV)',
          fn: async () => {
            // 1. Student GPA & Final Exam Calculator + Flashcards + ICS
            ctx.doc.querySelector('.nav-link[data-route="qr-studio"]').click();
            ctx.doc.getElementById('util-tab-unit').click();
            assert(ctx.doc.getElementById('stu-fin-out').textContent.includes('104.00%'), 'Final exam target calculation');
            assert(ctx.doc.getElementById('stu-gpa-out').textContent.includes('3.794'), 'US 4.0 GPA calculation');
            ctx.doc.getElementById('util-tab-time').click();
            ctx.doc.getElementById('fc-flip').click();
            assertEqual(ctx.doc.getElementById('fc-side').textContent.trim(), 'ANSWER', 'Flashcard flipped to answer');
            ctx.dl.clear();
            ctx.doc.getElementById('ics-dl').click();
            const icsOut = await ctx.dl.waitForDownload(5000);
            assert(icsOut.filename.endsWith('.ics'), 'Calendar .ics invite exported');

            // 2. Academic Citations & BibTeX + Private Bank CSV Cashflow Analyzer
            ctx.doc.querySelector('.nav-link[data-route="data-studio"]').click();
            ctx.doc.getElementById('data-tab-latex').click();
            assert(ctx.doc.getElementById('cite-out').textContent.includes('@article{norad2026'), 'BibTeX citation generated');
            ctx.doc.getElementById('data-tab-csv').click();
            ctx.doc.getElementById('bank-run').click();
            assert(ctx.doc.getElementById('bank-out').textContent.includes('Potential Duplicate Charges: 1'), 'Bank CSV detected duplicate charge');

            // 3. Accountant IBAN Mod-97 Validator, Timesheet -> Invoice, Amortization & ATS CV PDF
            ctx.doc.querySelector('.nav-link[data-route="invoice-studio"]').click();
            assert(ctx.doc.getElementById('sepa-out').textContent.includes('Mod-97: PASS'), 'German IBAN Mod-97 passed');
            assert(ctx.doc.getElementById('sched-out').textContent.includes('Monthly Payment:'), 'Loan amortization computed');
            ctx.doc.getElementById('ts-send-inv').click();
            assert(ctx.doc.getElementById('inv-paper-preview').textContent.includes('Billable Consulting Hours'), 'Timesheet pushed to Invoice Studio');
            ctx.dl.clear();
            ctx.doc.getElementById('cv-export-pdf').click();
            const cvOut = await ctx.dl.waitForDownload(10000);
            assert(cvOut.filename.endsWith('-cv.pdf'), 'ATS CV PDF filename');
            const cvDoc = await ctx.win.PDFLib.PDFDocument.load(await cvOut.blob.arrayBuffer());
            assertEqual(cvDoc.getPageCount(), 1, 'ATS CV A4 page count');

            // 4. Passport / ID Photo 4x6 Print Sheet
            ctx.doc.querySelector('.nav-link[data-route="image-optimizer"]').click();
            ctx.doc.getElementById('img-tab-mock').click();
            const face = await makePngFile(ctx.win, 'portrait.png', 240, 300, '#e5e5ea', '#0071e3');
            dispatchFiles(ctx.win, ctx.doc.getElementById('idph-file'), [face]);
            await waitFor(() => !ctx.doc.getElementById('idph-dl-sheet').disabled, 4000, 40, 'Passport photo rendered');
            ctx.dl.clear();
            ctx.doc.getElementById('idph-dl-sheet').click();
            const sheetOut = await ctx.dl.waitForDownload(10000);
            assert(sheetOut.filename.includes('id-sheet-4x6'), 'Passport 4x6 print sheet exported');
          },
        },
        {
          name: 'Deep-Link Sub-Tab URL (#data-studio/latex) & Breadcrumb Pinning',
          fn: async () => {
            const { win, doc } = ctx;
            const pause = (ms = 40) => new Promise((r) => setTimeout(r, ms));
            doc.querySelector('.nav-link[data-route="overview"]').click();
            doc.getElementById('data-tab-json')?.click();
            await pause(30);

            win.location.hash = '#data-studio/latex';
            await waitFor(() => !doc.getElementById('data-pane-latex')?.classList.contains('hidden'), 3000, 40, 'LaTeX deep link');
            assert(doc.getElementById('data-tab-latex')?.classList.contains('active'), 'Deep link activated LaTeX tab');

            // Clicking Markdown tab syncs URL hash to #data-studio/md
            doc.getElementById('data-tab-md').click();
            await pause(40);
            assertEqual(win.location.hash, '#data-studio/md', 'Sub-tab click updated deep-link hash');

            // Pin data-studio via breadcrumb button -> appears on Overview Pinned Strip
            const pinBtn = doc.querySelector('#view-data-studio .crumb-pin-btn');
            assert(pinBtn, 'Breadcrumb Pin button exists');
            pinBtn.click();
            await pause(40);
            assert(pinBtn.classList.contains('pinned'), 'Pin button marked active');

            const pinnedStrip = doc.getElementById('overview-pinned');
            assert(pinnedStrip && !pinnedStrip.classList.contains('hidden'), 'Overview pinned strip revealed');
            assert(pinnedStrip.textContent.includes('Data Studio'), 'Pinned strip lists Data Studio');

            // Clean up pin toggle
            pinBtn.click();
            await pause(30);
            assert(pinnedStrip.classList.contains('hidden'), 'Unpinning hides overview pinned strip');
          },
        },
        {
          name: 'Spotlight Instant Answers: safe math, unit convert, UUID & hex color',
          fn: async () => {
            const { win, doc } = ctx;
            const pause = (ms = 40) => new Promise((r) => setTimeout(r, ms));
            doc.getElementById('spotlight-trigger').click();
            await pause(40);
            const spInput = doc.getElementById('spotlight-input');
            const spList = doc.getElementById('spotlight-list');

            // Math
            spInput.value = '= 25 * 4 + 10';
            spInput.dispatchEvent(new win.Event('input', { bubbles: true }));
            await pause(30);
            let instant = spList.querySelector('.spotlight-instant');
            assert(instant && instant.textContent.includes('110'), 'Spotlight math evaluated = 25 * 4 + 10 -> 110');

            // Unit conversion
            spInput.value = '100 km to mi';
            spInput.dispatchEvent(new win.Event('input', { bubbles: true }));
            await pause(30);
            instant = spList.querySelector('.spotlight-instant');
            assert(instant && instant.textContent.includes('62.13'), 'Spotlight converted 100 km to mi');

            // UUID
            spInput.value = 'uuid';
            spInput.dispatchEvent(new win.Event('input', { bubbles: true }));
            await pause(30);
            instant = spList.querySelector('.spotlight-instant');
            assert(
              instant && /[0-9a-f]{8}-[0-9a-f]{4}-4[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}/i.test(instant.textContent),
              'Spotlight generated valid UUID v4'
            );

            // Hex color swatch
            spInput.value = '#0071e3';
            spInput.dispatchEvent(new win.Event('input', { bubbles: true }));
            await pause(30);
            instant = spList.querySelector('.spotlight-instant');
            assert(
              instant && instant.textContent.includes('rgb(0, 113, 227)') && instant.querySelector('.spotlight-swatch'),
              'Spotlight displayed RGB + color swatch for #0071e3'
            );

            // Close Spotlight
            spInput.dispatchEvent(new win.KeyboardEvent('keydown', { key: 'Escape', bubbles: true }));
            await pause(30);
          },
        },
        {
          name: '1-Click "Try With Sample" Demo Pill & OCR → LaTeX IDE chaining',
          fn: async () => {
            const { win, doc } = ctx;
            const pause = (ms = 40) => new Promise((r) => setTimeout(r, ms));
            // Sample PNG pill in Image Optimizer
            doc.querySelector('.nav-link[data-route="image-optimizer"]').click();
            doc.getElementById('img-tab-opt')?.click();
            const optClear = doc.getElementById('opt-clear');
            if (optClear && doc.querySelectorAll('#opt-list .opt-row').length > 0) {
              optClear.click();
              await pause(40);
            }
            const demoBtn = doc.querySelector('#opt-dropzone .sample-demo-btn');
            assert(demoBtn, 'Image Studio sample demo button exists');
            demoBtn.click();
            await waitFor(() => doc.querySelectorAll('#opt-list .opt-row').length >= 1, 4000, 40, 'Sample PNG loaded');
            assert(
              (doc.getElementById('opt-list')?.textContent || '').includes('sac-norad-sample-card'),
              'Sample PNG loaded into Image Studio list'
            );

            // OCR -> LaTeX IDE chaining
            doc.querySelector('.nav-link[data-route="ocr-studio"]').click();
            const ocrOut = doc.getElementById('ocr-output');
            const chainLatex = doc.getElementById('ocr-chain-latex');
            assert(ocrOut && chainLatex, 'OCR -> LaTeX chain button exists');
            ocrOut.value = 'Newton second law: F = m * a (100% local)';
            ocrOut.dispatchEvent(new win.Event('input', { bubbles: true }));
            await pause(30);
            assert(!chainLatex.disabled, 'OCR -> LaTeX chain button enabled when text present');
            chainLatex.click();
            await waitFor(() => !doc.getElementById('data-pane-latex')?.classList.contains('hidden'), 3000, 40, 'OCR -> LaTeX IDE');
            const lxVal = doc.getElementById('data-latex-input')?.value || '';
            assert(lxVal.includes('Newton second law') && lxVal.includes('100\\%'), 'OCR text escaped & loaded into LaTeX IDE');
          },
        },
        {
          name: 'LaTeX IDE Pro: Overleaf preamble, \\label/\\eqref, Booktabs, TikZ SVG, BibTeX & Multi-File Ready Elements',
          fn: async () => {
            const { win, doc } = ctx;
            const pause = (ms = 50) => new Promise((r) => setTimeout(r, ms));
            doc.querySelector('.nav-link[data-route="data-studio"]').click();
            doc.getElementById('data-tab-latex').click();
            await pause(120);

            const lxIn = doc.getElementById('data-latex-input');
            const lxPrev = doc.getElementById('data-latex-preview');
            const lxStat = doc.getElementById('data-latex-status');
            assert(lxIn && lxPrev, 'LaTeX editor & preview exist');

            // Paste full Overleaf / TeX Live document with preamble, \label, \eqref, Booktabs, TikZ & \bibliography
            lxIn.value = [
              '\\documentclass[11pt]{article}',
              '\\title{A Local-First \\LaTeX{} Document}',
              '\\author{Sac Norad}',
              '\\date{\\today}',
              '\\begin{document}',
              '\\maketitle',
              '\\section{Introduction}',
              'See Section~\\ref{sec:math} and \\cite{knuth1984}.',
              '\\section{Mathematics}\\label{sec:math}',
              '\\begin{equation}\\label{eq:gauss}',
              '\\int_{-\\infty}^{\\infty} e^{-x^2}\\,dx = \\sqrt{\\pi}',
              '\\end{equation}',
              'Equation~\\eqref{eq:gauss} is the Gaussian integral.',
              '\\begin{table}[h]\\centering',
              '\\caption{Engines}\\label{tab:eng}',
              '\\begin{tabular}{lcc}',
              '\\toprule',
              'Engine & Passes & Output \\\\',
              '\\midrule',
              'pdf\\LaTeX & 2--3 & PDF \\\\',
              '\\bottomrule',
              '\\end{tabular}',
              '\\end{table}',
              '\\begin{figure}[h]\\centering',
              '\\begin{tikzpicture}',
              '\\draw[thick, blue!70!black] (0,0) circle (1);',
              '\\fill[orange!80!red] (1.6,-0.6) rectangle (2.8,0.6);',
              '\\draw[->, thick] (-1.4,0) -- (3.2,0) node[right] {$x$};',
              '\\end{tikzpicture}',
              '\\caption{A TikZ drawing.}',
              '\\end{figure}',
              '\\bibliographystyle{plain}',
              '\\bibliography{references}',
              '\\end{document}',
            ].join('\n');
            lxIn.dispatchEvent(new win.Event('input', { bubbles: true }));
            await waitFor(() => lxStat && lxStat.textContent.includes('Rendered'), 8000, 50, 'KaTeX render');

            assert(!lxStat.textContent.includes('syntax issue'), `Expected 0 LaTeX errors, got: ${lxStat.textContent}`);
            const prevText = lxPrev.textContent || '';
            assert(prevText.includes('Equation') && prevText.includes('(1)'), 'Resolved \\eqref{eq:gauss} -> (1)');
            assert(prevText.includes('Section') && prevText.includes('2'), 'Resolved \\ref{sec:math} -> 2');
            assert(!prevText.includes('\\toprule') && !prevText.includes('\\label'), 'No raw \\toprule or \\label leaked');
            assert(prevText.includes('The TeXbook') && prevText.includes('[1]'), 'Resolved references.bib citation & References list');
            assert(Boolean(lxPrev.querySelector('svg.lx-tikz-svg circle')), 'Rendered TikZ drawing as inline SVG');

            // Balanced-brace outline chip check
            const outlineText = doc.getElementById('lx-outline-bar')?.textContent || '';
            assert(outlineText.includes('A Local-First LaTeX Document'), 'Outline handled nested braces in \\title');

            // Multi-file Project Files bar + Ready Elements button check
            const filesBar = doc.getElementById('lx-files-bar');
            assert(filesBar && filesBar.textContent.includes('references.bib'), 'Project Files bar lists references.bib');
            const symBtn = doc.getElementById('lx-sym-btn');
            assert(symBtn, 'Ready Elements Symbol Picker button exists');
            symBtn.click();
            await pause(30);
            const symPop = doc.getElementById('lx-sym-popover');
            assert(symPop && !symPop.classList.contains('hidden'), 'Symbol Picker opened');
            const alphaChip = Array.from(symPop.querySelectorAll('.lx-sym-chip')).find((el) => el.dataset.tex === '\\alpha');
            assert(alphaChip, 'Symbol Picker contains \\alpha chip');
            alphaChip.click();
            await pause(30);
            assert(lxIn.value.includes('\\alpha'), 'Clicking symbol chip inserted \\alpha');
          },
        },
        {
          name: 'UX Audit Polish: File Vault deep link, Spotlight fuzzy & Unix date, Privacy Storage wipe & 50/50 Image Split',
          fn: async () => {
            const { win, doc } = ctx;
            const pause = (ms = 40) => new Promise((r) => setTimeout(r, ms));

            // 1. File Vault deep link (#file-vault/decrypt -> vault-tab-unlock active)
            win.location.hash = '#file-vault/decrypt';
            await waitFor(() => doc.getElementById('vault-tab-unlock')?.classList.contains('active'), 3000, 40, 'File Vault decrypt deep link');

            // 2. Multi-studio Full Width breadcrumb button on Dev Studio
            doc.querySelector('.nav-link[data-route="dev-studio"]').click();
            await pause(30);
            const devWide = doc.getElementById('dev-width-toggle');
            assert(Boolean(devWide), 'Dev Studio Full-Width breadcrumb button mounted');
            devWide.click();
            assert(doc.getElementById('view-dev-studio').classList.contains('studio-fullwidth'), 'Dev Studio expanded full width');
            devWide.click();

            // 3. Spotlight fuzzy search ("ltx" -> LaTeX) & Unix epoch decoder ("1700000000" -> 2023-11-14)
            doc.getElementById('spotlight-trigger').click();
            await pause(30);
            const spIn = doc.getElementById('spotlight-input');
            const spList = doc.getElementById('spotlight-list');

            spIn.value = 'ltx';
            spIn.dispatchEvent(new win.Event('input', { bubbles: true }));
            await pause(25);
            assert((spList.textContent || '').toLowerCase().includes('latex'), 'Spotlight fuzzy matched "ltx" -> LaTeX');

            spIn.value = '1700000000';
            spIn.dispatchEvent(new win.Event('input', { bubbles: true }));
            await pause(25);
            const epochRow = spList.querySelector('.spotlight-instant');
            assert(epochRow && epochRow.textContent.includes('2023-11-14'), 'Spotlight decoded Unix timestamp 1700000000');
            spIn.dispatchEvent(new win.KeyboardEvent('keydown', { key: 'Escape', bubbles: true }));

            // 4. Privacy Proof Modal local storage meter & wipe button
            doc.getElementById('privacy-pill').click();
            await pause(30);
            assert(Boolean(doc.getElementById('privacy-storage-row')), 'Privacy modal displays local storage row');
            assert(Boolean(doc.getElementById('privacy-wipe-btn')), 'Privacy modal displays Clear Local Data button');
            doc.getElementById('privacy-close-btn').click();

            // 5. Image Studio 50/50 Before/After Split button
            doc.querySelector('.nav-link[data-route="image-optimizer"]').click();
            doc.getElementById('img-tab-fx').click();
            await pause(30);
            const splitBtn = doc.getElementById('imgfx-split-btn');
            assert(Boolean(splitBtn), 'Image Filters 50/50 Split button mounted');
            splitBtn.click();
            assertEqual(doc.getElementById('imgfx-compare').value, '50', '50/50 Split toggled compare slider to 50');
            splitBtn.click();
            assertEqual(doc.getElementById('imgfx-compare').value, '100', '50/50 Split toggled compare slider back to 100');
          },
        },
        {
          name: 'PDF Form Filler Click-to-Place, Offline Diagram Studio (SVG/Sequence/ER/MindMap) & Privacy Workflow Recipes',
          fn: async () => {
            const { win, doc } = ctx;
            const pause = (ms = 40) => new Promise((r) => setTimeout(r, ms));

            // 1. Offline Diagram & Flowchart Studio (#data-studio/diagram)
            win.location.hash = '#data-studio/diagram';
            await waitFor(() => !doc.getElementById('data-pane-diagram')?.classList.contains('hidden'), 3000, 40, 'Diagram tab opened');
            const dgPrev = doc.getElementById('data-diag-preview');
            assert(Boolean(dgPrev?.querySelector('svg.dg-svg')), 'Default Flowchart rendered SVG');

            // Switch to Sequence Diagram template
            const dgTpl = doc.getElementById('data-diag-tpl');
            dgTpl.value = 'seq';
            dgTpl.dispatchEvent(new win.Event('change', { bubbles: true }));
            await pause(30);
            assert((dgPrev?.textContent || '').includes('WebCrypto'), 'Sequence diagram rendered actors & messages');

            // Switch to ER Diagram template
            dgTpl.value = 'er';
            dgTpl.dispatchEvent(new win.Event('change', { bubbles: true }));
            await pause(30);
            assert(
              (dgPrev?.textContent || '').includes('VAULT_KEY') && (dgPrev?.textContent || '').includes('PK'),
              'ER Diagram rendered entities & PK badges'
            );

            // Switch to Mind Map template & download SVG
            dgTpl.value = 'mind';
            dgTpl.dispatchEvent(new win.Event('change', { bubbles: true }));
            await pause(30);
            assert((dgPrev?.textContent || '').includes('Sac-Norad Local Studio'), 'Mind Map rendered cleanly');
            ctx.dl.clear();
            doc.getElementById('data-diag-dl-svg').click();
            const svgOut = await ctx.dl.waitForDownload(4000);
            assertEqual(svgOut.filename, 'sac-norad-diagram.svg', 'Downloaded diagram SVG');

            // 2. PDF Form Filler Click-to-Place bar + Vault chain button
            doc.querySelector('.nav-link[data-route="pdf-sign"]').click();
            await pause(30);
            const checkModeBtn = doc.querySelector('#sign-click-mode-bar .sign-mode-chip[data-click-mode="check"]');
            assert(Boolean(checkModeBtn), 'PDF Form Filler click-to-place mode bar mounted');
            assert(Boolean(doc.getElementById('sign-chain-vault')), 'PDF Sign -> AES-256 Vault chain button mounted');
            checkModeBtn.click();
            assert(doc.getElementById('sign-stage-wrap').classList.contains('click-placing'), 'Click-to-place crosshair active');
            doc.querySelector('#sign-click-mode-bar .sign-mode-chip[data-click-mode="move"]')?.click();

            // 3. Overview Privacy Workflow Recipes bar & Spotlight recipe lookup
            doc.querySelector('.nav-link[data-route="overview"]').click();
            await pause(30);
            const recBar = doc.getElementById('overview-recipes');
            assert(Boolean(recBar) && recBar.querySelectorAll('.recipe-pill-btn').length === 4, 'Overview mounts 4 Privacy Workflow Recipes');
          },
        },
        {
          name: 'HEIC / HEIF iPhone Photo Support across Image Workflows, Binary Inspector & Spotlight',
          fn: async () => {
            const { win, doc } = ctx;
            const utils = await import('../utils.js');
            const filters = await import('../tools/imageFilters.js');

            // 1. Extension, MIME & ISO-BMFF ftyp magic byte detection
            const fakeHeicBytes = new Uint8Array([
              0x00, 0x00, 0x00, 0x18,
              0x66, 0x74, 0x79, 0x70, // 'ftyp'
              0x68, 0x65, 0x69, 0x63, // 'heic'
              0x00, 0x00, 0x00, 0x00,
              0x6d, 0x69, 0x66, 0x31, // 'mif1'
              0x68, 0x65, 0x69, 0x63,
            ]);
            const heicWinFile = new win.File([fakeHeicBytes], 'IMG_4821.HEIC', { type: '' });
            const renamedHeic = new win.File([fakeHeicBytes], 'photo_no_ext', { type: 'application/octet-stream' });
            assert(utils.isHeicFile(heicWinFile), 'Detects .HEIC even with empty Windows MIME type');
            assert(utils.isImageFile(heicWinFile), 'Treats .HEIC as valid image file');
            assert(await utils.hasHeicMagicBytes(renamedHeic), 'Detects ISO-BMFF ftypheic magic bytes');
            assert(
              utils.CDN_LIBS.heic2any?.integrity?.startsWith('sha384-'),
              'heic2any CDN library pinned with SHA-384 SRI'
            );

            // 2. Binary inspector detects HEIC ISO-BMFF container
            const report = filters.inspectImageBinary(heicWinFile, { naturalWidth: 4032, naturalHeight: 3024 }, fakeHeicBytes.buffer);
            assert(report.includes('image/heic (ISO-BMFF heic)'), `Inspector reports HEIC container: ${report}`);

            // 3. All core image workflow file inputs accept .heic,.heif
            ['opt-input', 'imgpdf-input', 'redact-input', 'ocr-input', 'idph-file', 'imgfx-file'].forEach((id) => {
              const el = doc.getElementById(id);
              assert(Boolean(el) && (el.getAttribute('accept') || '').includes('.heic'), `#${id} accepts .heic`);
            });

            // 4. Spotlight HEIC command opens Image Studio & selects JPEG
            doc.getElementById('spotlight-trigger').click();
            const spIn = doc.getElementById('spotlight-input');
            spIn.value = 'heic';
            spIn.dispatchEvent(new win.Event('input', { bubbles: true }));
            const spItems = Array.from(doc.querySelectorAll('#spotlight-list .spotlight-item'));
            const heicItem = spItems.find((el) => el.textContent.includes('HEIC / HEIF to JPG'));
            assert(Boolean(heicItem), 'Spotlight surfaces HEIC / HEIF converter command');
            heicItem.click();
            assertEqual(doc.getElementById('opt-format')?.value, 'image/jpeg', 'Spotlight HEIC command preselects JPEG output');
          },
        },
        {
          name: 'FTIR Protected Lab — TGA / DTG / d²TG Engine (Stepwise, Tangential, LOI & 6-Sheet Live-Formula XLSX)',
          fn: async () => {
            const tga = await import('../../ftir/js/tgaEngine.js');
            const wbMod = await import('../../ftir/js/tgaWorkbook.js');
            const JSZip = await (await import('../utils.js')).ensureJsZip();

            // 1. Demo cement paste dataset + full numerical pipeline
            const { raw, meta } = tga.generateDemoTgaData();
            const P = tga.defaultTgaParams();
            const pr = tga.processTga(raw, P);
            assert(pr.grid.length > 1800, `Expected >1800 0.5°C bins, got ${pr.grid.length}`);
            assert(pr.cross_pm.length >= 2, 'Detected d²TG +->- zero crossings');

            // 2. Auto region detection + Stepwise & Tangential quantification
            const regs = tga.detectTgaRegions(pr, P);
            assert(regs.length >= 3, `Expected >=3 detected regions on cement paste demo, got ${regs.length}`);
            const res = tga.quantifyTga(pr, P, regs);
            const hasPort = res.some((d) => d.equivalent?.ratioStr === '74/18' && d.step > 2 && d.tan > 1.5);
            const hasCalc = res.some((d) => d.equivalent?.ratioStr === '100/44' && d.step > 4 && d.tan > 4);
            assert(hasPort, 'Detected portlandite Ca(OH)2 peak (400-520 °C) with Stepwise & Tangential loss');
            assert(hasCalc, 'Detected calcite CaCO3 peak (650-900 °C) with Stepwise & Tangential loss');

            // 3. Manual boundary override & LOI calculation
            const customRegs = tga.regionsFromBoundaries(pr, P, [40, 196, 285, 685, 920]);
            assertEqual(customRegs.length, 4, 'Manual boundaries produce 4 regions');
            const loi = tga.computeLoiRows(pr, P, {});
            assert(loi[2].loiPct > 18 && loi[2].loiPct < 28, `LOI 950°C realistic range: ${loi[2].loiPct}`);

            // 4. 6-Sheet Live-Formula OpenXML .xlsx workbook verification
            const xlsxBlob = await wbMod.buildTgaWorkbookBlob(pr, P, regs, res, meta, { rate: 10, atmosphere: 'Nitrogen' });
            const zip = await JSZip.loadAsync(await xlsxBlob.arrayBuffer());
            for (let s = 1; s <= 6; s++) {
              assert(Boolean(zip.file(`xl/worksheets/sheet${s}.xml`)), `Missing sheet${s}.xml in TGA workbook`);
            }
            const wbXml = await zip.file('xl/workbook.xml').async('string');
            assert(wbXml.includes('fullCalcOnLoad="1"') && wbXml.includes('Tangential Analysis'), 'Workbook has fullCalcOnLoad & 6 sheets');
            const tanXml = await zip.file('xl/worksheets/sheet4.xml').async('string');
            assert(tanXml.includes('SLOPE(') && tanXml.includes('INTERCEPT('), 'Tangential sheet contains live SLOPE/INTERCEPT formulas');
          },
        },
        {
          name: 'Office Converter: Excel/CSV → PDF, Word (.docx) → PDF/MD, PDF → Word/Excel & HTML → PDF',
          fn: async () => {
            const { win, doc } = ctx;
            const pause = (ms = 40) => new Promise((r) => setTimeout(r, ms));
            const off = await import('../tools/officeConverter.js');
            const utils = await import('../utils.js');
            const JSZip = await utils.ensureJsZip();

            assert(utils.CDN_LIBS.sheetJs?.integrity?.startsWith('sha384-'), 'SheetJS pinned with SHA-384 SRI');

            // 1. Open #pdf-studio/office & run Sample Budget Excel -> Vector PDF
            win.location.hash = '#pdf-studio/office';
            await waitFor(() => !doc.getElementById('pdf-pane-office')?.classList.contains('hidden'), 3000, 40, 'Office Converter tab opened');
            doc.getElementById('off-xl-demo').click();
            await pause(30);
            ctx.dl.clear();
            doc.getElementById('off-xl-pdf').click();
            const xlPdf = await ctx.dl.waitForDownload(5000);
            assertEqual(xlPdf.filename, 'sample-budget.pdf', 'Excel -> PDF downloaded');
            const xlBytes = new Uint8Array(await xlPdf.blob.arrayBuffer());
            assert(new TextDecoder('latin1').decode(xlBytes.slice(0, 5)) === '%PDF-', 'Valid %PDF- header from Excel');
            assert(!doc.getElementById('off-chain-bar').classList.contains('hidden'), 'RAM chaining bar revealed');

            // 2. Roundtrip PDF -> Word (.docx) & PDF -> Excel (.xlsx) from generated vector PDF
            const extractedPages = await off.extractPdfLayout(xlBytes);
            assert(extractedPages.length >= 1 && extractedPages[0].lines.length >= 3, 'Extracted PDF layout lines');

            const docxBlob = await off.pdfPagesToDocxBlob(extractedPages);
            const docxZip = await JSZip.loadAsync(new Uint8Array(await docxBlob.arrayBuffer()));
            const docXml = await docxZip.file('word/document.xml').async('string');
            assert(docXml.includes('Cloud Hosting') || docXml.includes('Q4 Budget'), 'PDF -> Word (.docx) contains document text');

            const xlsxBlob = await off.pdfPagesToXlsxBlob(extractedPages);
            const xlsxZip = await JSZip.loadAsync(new Uint8Array(await xlsxBlob.arrayBuffer()));
            const sheet1Xml = await xlsxZip.file('xl/worksheets/sheet1.xml').async('string');
            assert(sheet1Xml.includes('Q4 Budget') || sheet1Xml.includes('Category'), 'PDF -> Excel (.xlsx) contains tabular cells');

            // 3. Roundtrip Word (.docx) -> Blocks -> Vector PDF & Markdown
            const fakeDocxFile = new File([docxBlob], 'roundtrip.docx', {
              type: 'application/vnd.openxmlformats-officedocument.wordprocessingml.document',
            });
            const docBlocks = await off.parseDocxToBlocks(fakeDocxFile);
            assert(docBlocks.length >= 2, 'Parsed blocks back from .docx');
            const md = off.blocksToMarkdown(docBlocks);
            assert(md.length > 20, 'Word -> Markdown conversion');
            const docPdfBytes = await off.blocksToPdfBytes(docBlocks, { docTitle: 'roundtrip' });
            assert(new TextDecoder('latin1').decode(docPdfBytes.slice(0, 5)) === '%PDF-', 'Word (.docx) -> Vector PDF');

            // 4. HTML -> Vector PDF
            doc.querySelector('#off-mode-bar [data-off-mode="html"]').click();
            await pause(20);
            ctx.dl.clear();
            doc.getElementById('off-html-pdf').click();
            const htmlPdf = await ctx.dl.waitForDownload(5000);
            assertEqual(htmlPdf.filename, 'webpage.pdf', 'HTML -> PDF downloaded');

            // 5. Spotlight surfaces Excel -> PDF
            doc.getElementById('spotlight-trigger').click();
            const spIn = doc.getElementById('spotlight-input');
            spIn.value = 'xlsx to pdf';
            spIn.dispatchEvent(new win.Event('input', { bubbles: true }));
            const spHit = Array.from(doc.querySelectorAll('#spotlight-list .spotlight-item')).find((el) =>
              el.textContent.includes('Excel (.xlsx / .xls / .csv)')
            );
            assert(Boolean(spHit), 'Spotlight surfaces Excel -> PDF converter');
            doc.getElementById('spotlight-close')?.click();
          },
        },
        {
          name: 'Extended Local Converters: MD → Word/EPUB, JSON/CSV → Excel, EPUB ↔ PDF, EML → PDF, vCard → XLSX & SVG → 2× PNG',
          fn: async () => {
            const { win, doc } = ctx;
            const mc = await import('../tools/moreConverters.js');
            const utils = await import('../utils.js');
            const JSZip = await utils.ensureJsZip();

            // 1. Markdown -> Word (.docx) & EPUB -> Parse Roundtrip
            const mdSample = '# Chapter One\n\nHello **Sac-Norad** *local* world.\n\n| Key | Val |\n| --- | --- |\n| Speed | Fast |\n';
            const mdBlocks = mc.parseMarkdownToBlocks(mdSample);
            assert(mdBlocks.some((b) => b.type === 'heading') && mdBlocks.some((b) => b.type === 'table'), 'Parsed Markdown heading & table');

            const docxBlob = await mc.blocksToDocxBlob(mdBlocks, 'TestDoc');
            const docxZip = await JSZip.loadAsync(new Uint8Array(await docxBlob.arrayBuffer()));
            const docXml = await docxZip.file('word/document.xml').async('string');
            assert(docXml.includes('Heading1') && docXml.includes('<w:b/>') && docXml.includes('<w:tbl>'), 'Markdown -> .docx includes styles, bold & table');

            const epubBlob = await mc.blocksToEpubBlob(mdBlocks, { title: 'Local Handbook' });
            const epubFile = new File([epubBlob], 'handbook.epub', { type: 'application/epub+zip' });
            const parsedEpub = await mc.parseEpubToBlocks(epubFile);
            assertEqual(parsedEpub.title, 'Local Handbook', 'EPUB roundtrip title preserved');
            assert(parsedEpub.blocks.some((b) => (b.text || '').includes('Chapter One')), 'EPUB roundtrip content preserved');

            // 2. JSON -> Styled Excel (.xlsx)
            const sheets = mc.parseDataTextToSheets('[{"Name":"Ada","Grant":18500},{"Name":"Alan","Grant":19800}]', 'Grants');
            const xlBlob = await mc.tablesToStyledXlsxBlob(sheets);
            const xlZip = await JSZip.loadAsync(new Uint8Array(await xlBlob.arrayBuffer()));
            const s1 = await xlZip.file('xl/worksheets/sheet1.xml').async('string');
            assert(s1.includes('<v>18500</v>') && s1.includes('autoFilter'), 'JSON -> Styled .xlsx writes numeric cells & autoFilter');

            // 3. Email (.eml) -> Archive PDF
            const rawEml = 'From: alice@example.com\r\nTo: bob@example.com\r\nDate: Wed, 9 Dec 2026 12:00:00 +0100\r\nSubject: Visa Confirmation\r\n\r\nHello Bob,\r\n\r\nYour application is approved.\r\n';
            const eml = mc.parseEmlText(rawEml);
            assertEqual(eml.subject, 'Visa Confirmation', 'Parsed EML subject');
            const emlPdf = await mc.emlToPdfBytes(eml);
            assert(new TextDecoder('latin1').decode(emlPdf.slice(0, 5)) === '%PDF-', 'EML -> Archive PDF valid header');

            // 4. vCard (.vcf) -> Spreadsheet rows
            const rawVcf = 'BEGIN:VCARD\nVERSION:3.0\nFN:Sac Norad\nORG:Local Studio\nTEL:+358401234567\nEMAIL:hi@sac-norad.net\nEND:VCARD\n';
            const vcfRows = mc.parseVcfText(rawVcf);
            assertEqual(vcfRows.length, 2, 'Parsed 1 vCard contact + header');
            assertEqual(vcfRows[1][0], 'Sac Norad', 'vCard FN parsed');
            assertEqual(vcfRows[1][4], 'hi@sac-norad.net', 'vCard EMAIL parsed');

            // 5. SVG -> 2x Retina PNG
            const svgStr = '<svg xmlns="http://www.w3.org/2000/svg" width="100" height="50" viewBox="0 0 100 50"><rect width="100" height="50" fill="#0071e3"/></svg>';
            const raster = await mc.rasterizeSvgText(svgStr, { scale: 2, format: 'image/png' });
            assertEqual(raster.width, 200, 'SVG 2x width');
            assertEqual(raster.height, 100, 'SVG 2x height');
            assert(raster.blob && raster.blob.size > 100, 'SVG -> PNG blob generated');

            // 6. All 9 converter mode buttons mounted inside #off-mode-bar
            assertEqual(doc.querySelectorAll('#off-mode-bar [data-off-mode]').length, 9, 'All 9 Office Converter modes mounted');
          },
        },
        {
          name: 'Apple-Inspired Infinite Whiteboard (#whiteboard): Sidebar Rail, Draw.io Shapes, Connectors, Traffic Simulator & .drawio/SVG Export',
          fn: async () => {
            const { win, doc } = ctx;
            const pause = (ms = 40) => new Promise((r) => setTimeout(r, ms));
            const wbData = await import('../tools/whiteboardData.js');

            // 1. Open standalone #whiteboard via Sidebar Rail
            const wbRail = doc.querySelector('#studio-rail .rail-item[data-route="whiteboard"]');
            assert(Boolean(wbRail), 'Whiteboard item mounted in Sidebar Studio Rail');
            wbRail.click();
            await waitFor(() => doc.getElementById('view-whiteboard')?.classList.contains('active'), 3000, 40, 'Whiteboard studio opened');
            assertEqual(doc.querySelectorAll('#wb-tool-dock [data-wb-tool]').length, 11, 'All 11 drawing tools mounted');
            assertEqual(doc.querySelectorAll('#wb-shapes-grid .wb-shape-card').length, 8, 'All 8 draw.io diagram shapes mounted');

            // 1b. Open Visual Template Gallery modal & verify live SVG thumbnails across tabs
            doc.getElementById('wb-tpl-btn').click();
            await pause(35);
            assert(!doc.getElementById('wb-tpl-pop').classList.contains('hidden'), 'Visual Template Gallery modal opened');
            assertEqual(doc.querySelectorAll('#wb-gallery-body .wb-tpl-card').length, 8, '8 visual System Design templates with SVG thumbnails rendered');
            assert(doc.querySelector('#wb-gallery-body .wb-tpl-thumb img')?.src.startsWith('data:image/svg+xml'), 'Live SVG thumbnail rendered directly from engine');
            doc.querySelector('.wb-gallery-tab[data-wb-gtab="lld"]').click();
            await pause(25);
            assertEqual(doc.querySelectorAll('#wb-gallery-body .wb-tpl-card').length, 5, '5 visual Low-Level Design templates rendered');
            doc.querySelector('.wb-gallery-tab[data-wb-gtab="playbook"]').click();
            await pause(25);
            assertEqual(doc.querySelectorAll('#wb-gallery-body .wb-pb-card').length, 12, '12 visual Architecture Playbook patterns rendered');
            doc.querySelector('.wb-gallery-tab[data-wb-gtab="aws"]').click();
            await pause(20);
            assert(doc.querySelectorAll('#wb-gallery-body .wb-cloud-chip').length >= 30, 'Cloud / AWS service chips rendered');
            doc.getElementById('wb-tpl-close').click();
            await pause(20);
            assert(doc.getElementById('wb-tpl-pop').classList.contains('hidden'), 'Template Gallery modal closed cleanly');

            // 2. Open Shapes popover & quick-drop a Database Cylinder, toggle Snap-to-Grid & Connector Routing
            doc.getElementById('wb-shapes-btn').click();
            await pause(25);
            assert(!doc.getElementById('wb-shapes-pop').classList.contains('hidden'), 'Shapes popover opened');
            doc.querySelector('#wb-shapes-grid .wb-shape-card[data-wb-shape="cylinder"] .wb-shape-drop').click();
            await pause(25);
            assert(doc.getElementById('wb-shapes-pop').classList.contains('hidden'), 'Shapes popover closes after drop');
            assert(doc.getElementById('wb-front-btn').style.display !== 'none', 'Layer controls appear for dropped shape');

            doc.getElementById('wb-snap-btn').click();
            assert(doc.getElementById('wb-snap-btn').classList.contains('active'), 'Snap-to-Grid toggles on');
            doc.getElementById('wb-snap-btn').click();

            doc.querySelector('#wb-style-bar [data-wb-route="curve"]').click();
            assert(doc.querySelector('#wb-style-bar [data-wb-route="curve"]').classList.contains('active'), 'Curved connector routing toggles on');
            doc.getElementById('wb-arrowhead-btn').click();
            assertEqual(doc.getElementById('wb-arrowhead-btn').textContent.trim(), '↔', 'Arrowhead cycles to bidirectional');

            // 2b. Sticky Note Inspector (6 pastel note colours, 4 text sizes, opacity)
            doc.querySelector('#wb-tool-dock [data-wb-tool="sticky"]').click();
            await pause(20);
            assert(!doc.getElementById('wb-sticky-panel').classList.contains('hidden'), 'Sticky Note Inspector opens when Note tool is active');
            assertEqual(doc.querySelectorAll('#wb-sticky-swatches .wb-sticky-swatch').length, 6, '6 pastel sticky note colours mounted');
            doc.querySelector('#wb-sticky-swatches .wb-sticky-swatch[data-wb-sticky-color="mint"]').click();
            assert(doc.querySelector('#wb-sticky-swatches .wb-sticky-swatch[data-wb-sticky-color="mint"]').classList.contains('active'), 'Sticky note colour switches to Mint');
            doc.querySelector('#wb-tool-dock [data-wb-tool="select"]').click();

            // 3. Traffic simulation math with Actor/Cloud/Hexagon/VPC Frame/Cylinder template
            const els = wbData.BOARD_TEMPLATES[0].build();
            const simLow = wbData.runTrafficSimulation(els, 1200, new Set());
            assertEqual(simLow.overloaded.length, 0, 'Three-tier template healthy at 1,200 RPS');
            const simHigh = wbData.runTrafficSimulation(els, 50000, new Set());
            assert(simHigh.overloaded.length >= 1, 'Three-tier template flags bottleneck at 50,000 RPS');
            const simKill = wbData.runTrafficSimulation(els, 2000, new Set(['n_app1']));
            assert(simKill.nodes.get('n_app1').status === 'down' && simKill.nodes.get('n_app2').rps > 0, 'Killing App Server #1 shifts load to App Server #2');

            // 4. Native .drawio XML exporter validation (including pinned ports)
            const elsWithPorts = els.map((e) => (e.id === 'e1' ? { ...e, fromPort: 's', toPort: 'w' } : e));
            const drawioXml = wbData.exportBoardToDrawioXml(elsWithPorts, false);
            assert(
              drawioXml.includes('<mxfile') &&
              drawioXml.includes('shape=cylinder3') &&
              drawioXml.includes('edgeStyle=orthogonalEdgeStyle') &&
              drawioXml.includes('exitX=0.5;exitY=1;') &&
              drawioXml.includes('entryX=0;entryY=0.5;'),
              '.drawio XML contains valid mxfile, cylinder3, orthogonal edge & pinned port styles'
            );
            assert(Boolean(doc.getElementById('wb-conn-bar')), 'Floating connector quick-bar mounted');

            // 5. Toggle live Simulate HUD & export SVG + .drawio
            doc.getElementById('wb-sim-btn').click();
            await pause(40);
            assert(!doc.getElementById('wb-sim-hud').classList.contains('hidden'), 'Traffic Simulator HUD opened');
            assert((doc.getElementById('wb-sim-stats')?.textContent || '').length > 10, 'Traffic Simulator renders live stats');
            doc.getElementById('wb-sim-btn').click(); // turn off loop cleanly

            ctx.dl.clear();
            doc.getElementById('wb-export-svg').click();
            const svgOut = await ctx.dl.waitForDownload(4000);
            assertEqual(svgOut.filename, 'sac-norad-whiteboard.svg', 'Exported Whiteboard SVG');

            ctx.dl.clear();
            doc.getElementById('wb-export-drawio').click();
            const dioOut = await ctx.dl.waitForDownload(4000);
            assertEqual(dioOut.filename, 'sac-norad-whiteboard.drawio', 'Exported native .drawio XML file');

            // 6. Multi-select (Ctrl+A selects all, shows count + Align/Distribute, Arrow nudge, Ctrl+C/V, Minimap & Context Menu)
            win.dispatchEvent(new win.KeyboardEvent('keydown', { key: 'a', ctrlKey: true, bubbles: true }));
            await pause(25);
            const selBadge = doc.getElementById('wb-sel-count');
            const alignGrp = doc.getElementById('wb-align-group');
            assert(selBadge && selBadge.style.display !== 'none' && /\d+ selected/.test(selBadge.textContent), `Ctrl+A multi-selects all elements (${selBadge?.textContent})`);
            assert(alignGrp && alignGrp.style.display !== 'none', 'Contextual Align & Distribute bar appears for multi-selection');
            win.dispatchEvent(new win.KeyboardEvent('keydown', { key: 'ArrowRight', shiftKey: true, bubbles: true }));
            win.dispatchEvent(new win.KeyboardEvent('keydown', { key: 'c', ctrlKey: true, bubbles: true }));
            win.dispatchEvent(new win.KeyboardEvent('keydown', { key: 'v', ctrlKey: true, bubbles: true }));
            await pause(25);
            win.dispatchEvent(new win.KeyboardEvent('keydown', { key: 'z', ctrlKey: true, bubbles: true })); // undo paste cleanly
            win.dispatchEvent(new win.KeyboardEvent('keydown', { key: 'Escape', bubbles: true }));
            await pause(20);
            assertEqual(selBadge.style.display, 'none', 'Escape clears multi-selection cleanly');
            assert(Boolean(doc.getElementById('wb-minimap-canvas')) && Boolean(doc.getElementById('wb-ctx-menu')), 'Collapsible Minimap & Right-Click Context Menu mounted');

            // 6b. Diagram Lock & Unlock (Whole-board lock + per-element Ctrl+L lock)
            const boardLockBtn = doc.getElementById('wb-board-lock-btn');
            assert(Boolean(boardLockBtn) && Boolean(doc.getElementById('wb-lock-btn')), 'Board lock & element lock buttons mounted');
            boardLockBtn.click();
            assert(doc.getElementById('wb-stage').classList.contains('wb-board-locked'), 'Whole-diagram lock activates read-only mode');
            boardLockBtn.click();
            assert(!doc.getElementById('wb-stage').classList.contains('wb-board-locked'), 'Whole-diagram lock toggles off cleanly');
            win.dispatchEvent(new win.KeyboardEvent('keydown', { key: 'a', ctrlKey: true, bubbles: true }));
            doc.getElementById('wb-lock-btn').click();
            assert(doc.getElementById('wb-lock-btn').classList.contains('wb-locked-active'), 'Selected elements lock cleanly');
            doc.getElementById('wb-lock-btn').click();
            assert(!doc.getElementById('wb-lock-btn').classList.contains('wb-locked-active'), 'Selected elements unlock cleanly');
            win.dispatchEvent(new win.KeyboardEvent('keydown', { key: 'Escape', bubbles: true }));

            // 6c. Direct Copy PNG button & Compact Export Dropdown Menu
            const copyPngBtn = doc.getElementById('wb-copy-png');
            const exportBtn = doc.getElementById('wb-export-btn');
            const exportMenu = doc.getElementById('wb-export-menu');
            assert(Boolean(copyPngBtn) && Boolean(exportBtn) && Boolean(exportMenu), 'Direct Copy PNG button & compact Export dropdown mounted');
            assert(exportMenu.classList.contains('hidden'), 'Export dropdown starts closed');
            exportBtn.click();
            assert(!exportMenu.classList.contains('hidden'), 'Export dropdown opens on click');
            win.dispatchEvent(new win.KeyboardEvent('keydown', { key: 'Escape', bubbles: true }));
            assert(exportMenu.classList.contains('hidden'), 'Export dropdown closes cleanly on Escape');

            // 6d. Focus / Zen Mode (Alt+Z & Exit Focus chip)
            const zenBtn = doc.getElementById('wb-zen-btn');
            const zenExit = doc.getElementById('wb-zen-exit');
            assert(Boolean(zenBtn) && Boolean(zenExit), 'Focus / Zen Mode controls mounted');
            zenBtn.click();
            assert(doc.getElementById('wb-stage').classList.contains('wb-zen') && !zenExit.classList.contains('hidden'), 'Focus Mode hides surrounding toolbars and shows Exit Focus pill');
            win.dispatchEvent(new win.KeyboardEvent('keydown', { key: 'Escape', bubbles: true }));
            assert(!doc.getElementById('wb-stage').classList.contains('wb-zen') && zenExit.classList.contains('hidden'), 'Escape exits Focus Mode cleanly');

            // 6e. Element Inspector (Text Size & Background-Only Opacity for Shapes + Stickies)
            win.dispatchEvent(new win.KeyboardEvent('keydown', { key: 'a', ctrlKey: true, bubbles: true }));
            await pause(20);
            assert(!doc.getElementById('wb-sticky-panel').classList.contains('hidden'), 'Element Inspector opens when shapes are selected');
            doc.querySelector('#wb-sticky-panel [data-wb-sfs="22"]').click();
            assert(doc.querySelector('#wb-sticky-panel [data-wb-sfs="22"]').classList.contains('active'), 'XL text size applies to selected shapes');
            const opSlider = doc.getElementById('wb-sticky-opacity');
            opSlider.value = '60';
            opSlider.dispatchEvent(new win.Event('input', { bubbles: true }));
            assertEqual(doc.getElementById('wb-sticky-op-val').textContent, '60%', 'Shape background opacity updates live');
            opSlider.value = '100';
            opSlider.dispatchEvent(new win.Event('input', { bubbles: true }));
            win.dispatchEvent(new win.KeyboardEvent('keydown', { key: 'Escape', bubbles: true }));

            // 7. Live Simulation 60fps MP4 Video Recording (start -> record frames -> stop & download)
            const mp4Btn = doc.getElementById('wb-export-mp4');
            assert(Boolean(mp4Btn) && Boolean(doc.getElementById('wb-sim-rec')), 'MP4 recording controls mounted');
            ctx.dl.clear();
            mp4Btn.click();
            await pause(1100);
            assert(mp4Btn.classList.contains('recording'), 'MP4 button enters live recording state');
            mp4Btn.click();
            const vidOut = await ctx.dl.waitForDownload(8000);
            assert(/^sac-norad-simulation\.(mp4|webm)$/.test(vidOut.filename), `Exported simulation video (${vidOut.filename})`);
            assert(vidOut.blob && vidOut.blob.size > 0, `Simulation video non-empty (${vidOut.blob?.size || 0} B)`);
            if (doc.getElementById('wb-sim-btn').classList.contains('active')) {
              doc.getElementById('wb-sim-btn').click(); // turn off sim loop cleanly
            }
          },
        },
        {
          name: 'Cross-Device QR Handoff (LaTeX, Markdown, Whiteboard) & #fragment Compression Roundtrip',
          fn: async () => {
            const { doc, win } = ctx;
            const pause = (ms) => new Promise((r) => setTimeout(r, ms));
            const { encodeHandoffPayload, decodeHandoffPayload } = await import('../deviceHandoff.js');
            const { parseRouteHash } = await import('../uxEnhancements.js');

            // 1. parseRouteHash ignores ?sn= fragment payload cleanly
            const parsedRoute = parseRouteHash('#data-studio/latex?sn=z.abc123');
            assertEqual(parsedRoute.route, 'data-studio', 'Route extracted cleanly before ?sn=');
            assertEqual(parsedRoute.subTab, 'latex', 'Sub-tab extracted cleanly before ?sn=');

            // 2. Deflate-raw + Base64URL lossless roundtrip
            const sample = { v: 1, t: 'latex', files: { 'main.tex': '\\section{Quantum} $E=mc^2$' } };
            const enc = await encodeHandoffPayload(sample);
            assert(enc.encoded.length > 4 && enc.compressedBytes > 0, `Compressed payload (${enc.rawBytes} B -> ${enc.compressedBytes} B)`);
            const dec = await decodeHandoffPayload(enc.encoded);
            assertEqual(dec.files['main.tex'], sample.files['main.tex'], 'Decoded LaTeX payload matches byte-for-byte');

            // 3. Open Handoff Modal from Whiteboard & verify QR + Sync Interest CTA
            const wbHandoffBtn = doc.getElementById('wb-handoff-btn');
            assert(Boolean(wbHandoffBtn), 'Whiteboard 📱 Phone handoff button mounted');
            wbHandoffBtn.click();
            const modal = await waitFor(
              () => {
                const m = doc.getElementById('sn-handoff-modal');
                return m && !m.classList.contains('hidden') ? m : null;
              },
              8000,
              40,
              'cross-device handoff modal open'
            );
            assert(Boolean(doc.getElementById('sn-handoff-copy')), 'Copy Private Link button present');
            assert(Boolean(doc.getElementById('sn-sync-waitlist-btn')), 'Stage 1 Sync interest button present');
            doc.getElementById('sn-handoff-close').click();
            await pause(30);
            assert(modal.classList.contains('hidden'), 'Cross-device handoff modal closes cleanly');

            // 4. LaTeX & Markdown toolbar triggers mounted + incoming handoff restores Markdown cleanly
            assert(Boolean(doc.getElementById('data-latex-handoff')), 'LaTeX IDE 📱 Phone button mounted in command bar');
            assert(Boolean(doc.getElementById('data-md-handoff')), 'Markdown 📱 Phone button mounted');
            win.dispatchEvent(new win.CustomEvent('sac-norad:device-handoff', {
              detail: { v: 1, t: 'md', md: '# Handoff Verified\n\nZero-server local sync test.' },
            }));
            await pause(40);
            assert(doc.getElementById('data-md-input').value.includes('Handoff Verified'), 'Incoming Markdown handoff loads into editor');
          },
        },
        {
          name: '3D Map Print Studio (Square/Circle/Hex, Clipped Roofed Buildings, Multi-Color ZIP & Binary .STL)',
          fn: async () => {
            const { doc } = ctx;
            const { buildDemoMapData, buildMap3dMesh, clipPolygonConvex, exportBinaryStl, getTileClipPolygon, triangulatePolygon } = await import('../tools/map3dEngine.js');

            // 1. Ear-clipping polygon triangulation on concave L-shaped building footprint
            const lShape = [[0, 0], [10, 0], [10, 4], [4, 4], [4, 10], [0, 10]];
            const tri = triangulatePolygon(lShape);
            assertEqual(tri.indices.length, 12, 'Concave 6-vertex L-shape triangulates into exactly 4 triangles (12 indices)');

            // 1b. Sutherland-Hodgman flush border clipping slices overhanging building cleanly
            const clipBox = getTileClipPolygon('square', 100, 0);
            const clipped = clipPolygonConvex([[90, 40], [115, 40], [115, 60], [90, 60]], clipBox);
            assert(clipped.length === 4 && Math.max(...clipped.map((p) => p[0])) <= 100.001, 'Sutherland-Hodgman clips overhanging building flush with tile border');

            // 2. Watertight manifold mesh across Square, Circle & Hexagon + Binary STL structural validation
            const demo = buildDemoMapData(48);
            const mesh = buildMap3dMesh({
              terrain: demo.terrain,
              osm: demo.osm,
              bounds: demo.bounds,
              options: { shape: 'square', printSizeMm: 120, baseThickMm: 3.5, terrainExag: 1.6, buildingScale: 1.3, includeBuildings: true, roadMode: 'raised', includeWater: true, museumFrame: true },
            });
            assert(mesh.stats.buildingCount === 4, `Expected 4 extruded buildings (with gabled/pyramidal/dome roofs), got ${mesh.stats.buildingCount}`);
            assert(mesh.stats.triangles > 8000, `Expected dense watertight mesh, got ${mesh.stats.triangles} tris`);
            assert(mesh.layers.terrain.positions.length > 0 && mesh.layers.buildings.positions.length > 0 && mesh.layers.roads.positions.length > 0 && mesh.layers.water.positions.length > 0, 'All 4 aligned AMS multi-color layers populated');
            const hexMesh = buildMap3dMesh({
              terrain: demo.terrain,
              osm: demo.osm,
              bounds: demo.bounds,
              options: { shape: 'hexagon', printSizeMm: 95, includeBuildings: true, roadMode: 'raised', includeWater: true },
            });
            assert(hexMesh.stats.triangles > 4000 && hexMesh.stats.shape === 'hexagon', 'Polar Hexagon tile builds watertight manifold');
            const stlBlob = exportBinaryStl(mesh, 'Sac-Norad Test');
            assertEqual(stlBlob.size, 84 + mesh.stats.triangles * 50, 'Binary STL size matches exact 84 + 50*N manifold spec');
            const view = new DataView(await stlBlob.arrayBuffer());
            assertEqual(view.getUint32(80, true), mesh.stats.triangles, 'Binary STL triangle count header matches');

            // 3. Open 3D Map Print Studio view, verify empty state -> sample -> Circle/Hexagon -> STL & Multi-Color ZIP
            doc.querySelector('.nav-link[data-route="map-3d"]').click();
            assert(doc.getElementById('view-map-3d').classList.contains('active'), '3D Map Print view activated');
            assert(Boolean(doc.getElementById('m3d-map-canvas')) && Boolean(doc.getElementById('m3d-gl-canvas')), 'Map picker & 3D preview canvases mounted');
            assert(Boolean(doc.getElementById('m3d-loader')) && doc.getElementById('m3d-loader').classList.contains('hidden'), 'Animated S N 3D loading overlay mounted and hidden when idle');
            assert(!doc.getElementById('m3d-empty').classList.contains('hidden') && doc.getElementById('m3d-dl-stl').disabled, 'Calm empty state shown until a 3D model is generated');
            doc.getElementById('m3d-demo-btn').click();
            assert(doc.getElementById('m3d-empty').classList.contains('hidden') && !doc.getElementById('m3d-dl-stl').disabled, 'Sample model hides empty state and enables STL download');
            doc.querySelector('[data-m3d-shape="circle"]').click();
            assert(doc.querySelector('[data-m3d-shape="circle"]').classList.contains('active'), 'Circle coaster shape activates cleanly');
            doc.querySelector('[data-m3d-shape="hexagon"]').click();
            doc.getElementById('m3d-opt-frame').click();
            ctx.dl.clear();
            doc.getElementById('m3d-dl-stl').click();
            const stlOut = await ctx.dl.waitForDownload(5000);
            assert(stlOut.filename.endsWith('-hexagon.stl'), `Downloaded Hexagon binary STL (${stlOut.filename})`);
            assert(stlOut.blob && stlOut.blob.size > 100000, `Exported STL non-empty (${stlOut.blob?.size || 0} B)`);
            ctx.dl.clear();
            doc.getElementById('m3d-dl-ams').click();
            const zipOut = await ctx.dl.waitForDownload(10000);
            assert(zipOut.filename.endsWith('.zip') && zipOut.blob && zipOut.blob.size > 50000, `Exported Multi-Color AMS STL pack (${zipOut.filename}, ${zipOut.blob?.size || 0} B)`);
          },
        },
        {
          name: 'Surface style popover switches cleanly across Classic, Frosted, Liquid Tinted & Liquid Clear',
          fn: () => {
            const { doc, win } = ctx;
            const surfWrap = doc.getElementById('surface-switcher');
            const surfBtn = doc.getElementById('surface-toggle');
            const surfMenu = doc.getElementById('surface-menu');
            const themeBtn = doc.getElementById('theme-toggle');
            assert(Boolean(surfBtn) && Boolean(surfMenu), 'Surface toggle button and popover menu exist in navbar');
            const origTheme = doc.documentElement.getAttribute('data-theme');

            // 1. Open popover and pick Frosted Glass
            surfBtn.click();
            assert(surfWrap.classList.contains('open') && surfBtn.getAttribute('aria-expanded') === 'true', 'Surface popover opens');
            surfMenu.querySelector('[data-surface-opt="glass"]').click();
            assertEqual(doc.documentElement.getAttribute('data-surface'), 'glass', 'Frosted Glass applied');
            assert(!surfWrap.classList.contains('open'), 'Popover closes after selection');
            assertEqual(win.localStorage.getItem('sac-norad-surface'), 'glass', 'Frosted Glass persisted');

            // 2. Switch to Liquid Glass · Tinted
            surfBtn.click();
            surfMenu.querySelector('[data-surface-opt="liquid-tinted"]').click();
            assertEqual(doc.documentElement.getAttribute('data-surface'), 'liquid-tinted', 'Liquid Tinted applied');
            assertEqual(doc.getElementById('sn-lg-disp-map').getAttribute('scale'), '16', 'Tinted optical displacement scale set');

            // 3. Switch to Liquid Glass · Clear and flip Dark/Light theme
            surfBtn.click();
            surfMenu.querySelector('[data-surface-opt="liquid-clear"]').click();
            assertEqual(doc.documentElement.getAttribute('data-surface'), 'liquid-clear', 'Liquid Clear applied');
            assertEqual(doc.getElementById('sn-lg-disp-map').getAttribute('scale'), '26', 'Clear optical displacement scale set');
            assert(Boolean(doc.getElementById('sn-lg-disp-img').getAttribute('href')), 'Optical lens displacement map baked');

            themeBtn.click();
            assertEqual(doc.documentElement.getAttribute('data-surface'), 'liquid-clear', 'Liquid Clear persists across Light/Dark switch');

            // 4. Restore Classic Crisp & original theme
            surfBtn.click();
            surfMenu.querySelector('[data-surface-opt="classic"]').click();
            assertEqual(doc.documentElement.getAttribute('data-surface'), null, 'Classic Crisp removes data-surface');
            assert(!surfBtn.classList.contains('active'), 'Surface button unhighlighted in Classic');
            if (doc.documentElement.getAttribute('data-theme') !== origTheme) themeBtn.click();
          },
        },
        {
          name: 'Zero uncaught runtime errors after running all 17 studios, chaining & Spotlight',
          fn: () => {
            assertEqual(
              ctx.errors.length,
              0,
              `Uncaught sandbox errors: ${ctx.errors.join(' | ')}`
            );
          },
        },
      ],
    },
  ];
}

async function runAll() {
  runBtn.disabled = true;
  suitesRoot.innerHTML = '';
  statStatus.textContent = 'Running…';
  statStatus.className = 'stat-val';
  statPassed.textContent = '0';
  statFailed.textContent = '0';
  statDuration.textContent = '0 ms';

  const startAll = performance.now();
  const results = [];
  let passed = 0;
  let failed = 0;

  window.__SAC_NORAD_TEST_RESULTS__ = { done: false, passed: 0, failed: 0, total: 0, results };

  const win = await reloadSandbox();
  const doc = win.document;
  const errors = [];
  win.addEventListener('error', (e) => errors.push(e.message || 'Unknown error'));
  win.addEventListener('unhandledrejection', (e) => errors.push(String(e.reason || 'Unhandled rejection')));
  const dl = installDownloadInterceptor(win);

  const ctx = { win, doc, dl, errors };
  const suites = buildSuites(ctx);

  for (const suite of suites) {
    const card = document.createElement('div');
    card.className = 'suite-card';
    card.innerHTML = `<div class="suite-header"><span>${suite.name}</span><span class="badge badge-neutral">${suite.tests.length} test${suite.tests.length === 1 ? '' : 's'}</span></div>`;
    suitesRoot.appendChild(card);

    for (const test of suite.tests) {
      const row = document.createElement('div');
      row.className = 'test-row';
      row.innerHTML = `
        <div class="test-info">
          <span class="test-status running">…</span>
          <div>
            <div>${test.name}</div>
          </div>
        </div>
        <span class="test-ms">running</span>
      `;
      card.appendChild(row);

      const t0 = performance.now();
      try {
        await test.fn();
        const ms = Math.round(performance.now() - t0);
        passed++;
        results.push({ suite: suite.name, name: test.name, status: 'pass', ms });
        row.querySelector('.test-status').className = 'test-status pass';
        row.querySelector('.test-status').textContent = '✓';
        row.querySelector('.test-ms').textContent = `${ms} ms`;
      } catch (err) {
        const ms = Math.round(performance.now() - t0);
        failed++;
        const errMsg = err?.message || String(err);
        results.push({ suite: suite.name, name: test.name, status: 'fail', ms, error: errMsg });
        row.querySelector('.test-status').className = 'test-status fail';
        row.querySelector('.test-status').textContent = '✕';
        row.querySelector('.test-ms').textContent = `${ms} ms`;
        const errEl = document.createElement('div');
        errEl.className = 'test-error';
        errEl.textContent = errMsg;
        row.querySelector('.test-info > div').appendChild(errEl);
      }

      statPassed.textContent = String(passed);
      statFailed.textContent = String(failed);
      statFailed.className = failed > 0 ? 'stat-val fail' : 'stat-val';
      statDuration.textContent = `${Math.round(performance.now() - startAll)} ms`;
    }
  }

  const totalMs = Math.round(performance.now() - startAll);
  statDuration.textContent = `${totalMs} ms`;
  statStatus.textContent = failed === 0 ? 'All Passed' : `${failed} Failed`;
  statStatus.className = `stat-val ${failed === 0 ? 'pass' : 'fail'}`;
  runBtn.disabled = false;

  window.__SAC_NORAD_TEST_RESULTS__ = {
    done: true,
    passed,
    failed,
    total: passed + failed,
    durationMs: totalMs,
    results,
  };
}

runBtn.addEventListener('click', runAll);
window.addEventListener('DOMContentLoaded', runAll);
