import http from 'node:http';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { chromium } from 'playwright';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const ROOT = path.resolve(__dirname, '..');
const PORT = 4173;

const MIME = {
  '.html': 'text/html; charset=utf-8',
  '.css': 'text/css; charset=utf-8',
  '.js': 'application/javascript; charset=utf-8',
  '.mjs': 'application/javascript; charset=utf-8',
  '.json': 'application/json; charset=utf-8',
  '.svg': 'image/svg+xml',
  '.png': 'image/png',
  '.jpg': 'image/jpeg',
  '.ico': 'image/x-icon',
  '.xml': 'application/xml; charset=utf-8',
  '.txt': 'text/plain; charset=utf-8',
};

function startServer() {
  return new Promise((resolve) => {
    const server = http.createServer((req, res) => {
      const cleanPath = (req.url || '/').split('?')[0].replace(/^\/+/, '') || 'index.html';
      const filePath = path.join(ROOT, cleanPath);
      if (fs.existsSync(filePath) && fs.statSync(filePath).isFile()) {
        const ext = path.extname(filePath).toLowerCase();
        res.writeHead(200, { 'Content-Type': MIME[ext] || 'application/octet-stream' });
        fs.createReadStream(filePath).pipe(res);
      } else {
        res.writeHead(404);
        res.end('Not Found');
      }
    });
    server.listen(PORT, '127.0.0.1', () => resolve(server));
  });
}

async function run() {
  const server = await startServer();
  const browser = await chromium.launch({ headless: true });
  let exitCode = 0;

  try {
    const context = await browser.newContext({ viewport: { width: 1280, height: 820 } });
    const page = await context.newPage();

    const pageErrors = [];
    const failedRequests = [];

    page.on('pageerror', (err) => pageErrors.push(err.message));
    page.on('response', (res) => {
      if (res.status() >= 400 && !res.url().includes('favicon.ico')) {
        failedRequests.push(`${res.status()} ${res.url()}`);
      }
    });

    console.log('\n=== Running Sac-Norad Unit & E2E Test Suite ===');
    await page.goto(`http://127.0.0.1:${PORT}/tests.html`, { waitUntil: 'networkidle' });
    await page.waitForFunction(() => window.__SAC_NORAD_TEST_RESULTS__?.done === true, {
      timeout: 45000,
    });

    const report = await page.evaluate(() => window.__SAC_NORAD_TEST_RESULTS__);
    for (const r of report.results) {
      const icon = r.status === 'pass' ? 'PASS' : 'FAIL';
      console.log(`  [${icon}] ${r.suite} > ${r.name} (${r.ms}ms)`);
      if (r.error) {
        console.error(`         Error: ${r.error}`);
        console.log(`::error::${r.suite} > ${r.name}: ${r.error}`);
      }
    }

    console.log(`\nSuite summary: ${report.passed}/${report.total} passed in ${report.durationMs}ms`);
    if (report.failed > 0) exitCode = 1;

    // Responsive viewport checks on live index.html
    console.log('\n=== Running Responsive Layout & Nav Checks ===');
    const viewports = [
      { name: 'Desktop', width: 1280, height: 820 },
      { name: 'Narrow Desktop (Scrollable Nav)', width: 720, height: 820 },
      { name: 'Mobile', width: 390, height: 844 },
    ];

    for (const vp of viewports) {
      const vpPage = await browser.newPage({ viewport: { width: vp.width, height: vp.height } });
      vpPage.on('pageerror', (err) => pageErrors.push(`[${vp.name}] ${err.message}`));
      await vpPage.goto(`http://127.0.0.1:${PORT}/index.html`, { waitUntil: 'networkidle' });

      const metrics = await vpPage.evaluate(() => ({
        overflowX: document.documentElement.scrollWidth - window.innerWidth,
        title: document.title,
        navOverflow:
          document.getElementById('nav-links').scrollWidth >
          document.getElementById('nav-links').clientWidth,
        canScrollRight: document
          .getElementById('nav-scroll-wrap')
          .classList.contains('can-scroll-right'),
      }));

      if (metrics.overflowX > 2) {
        console.error(`  [FAIL] ${vp.name}: Horizontal page overflow detected (${metrics.overflowX}px)`);
        exitCode = 1;
      } else {
        console.log(`  [PASS] ${vp.name} (${vp.width}x${vp.height}): Zero horizontal overflow`);
      }

      if (metrics.navOverflow && !metrics.canScrollRight) {
        console.error(`  [FAIL] ${vp.name}: Nav overflowed without enabling scroll chevron`);
        exitCode = 1;
      }

      await vpPage.close();
    }

    // Real Offline PWA Test: install Service Worker, unplug network, reload & execute tools offline
    console.log('\n=== Running Offline PWA Test (Service Worker + Airplane Mode) ===');
    const pwaContext = await browser.newContext({ viewport: { width: 1280, height: 820 } });
    const pwaPage = await pwaContext.newPage();
    pwaPage.on('pageerror', (err) => pageErrors.push(`[Offline PWA] ${err.message}`));

    await pwaPage.goto(`http://127.0.0.1:${PORT}/index.html`, { waitUntil: 'networkidle' });
    await pwaPage.waitForFunction(
      async () => {
        if (!('serviceWorker' in navigator)) return false;
        await navigator.serviceWorker.ready;
        return Boolean(navigator.serviceWorker.controller);
      },
      { timeout: 20000 }
    );
    console.log('  [PASS] Service Worker registered, cached assets & claimed client');

    // Flip Chromium completely offline and reload the app
    await pwaContext.setOffline(true);
    await pwaPage.reload({ waitUntil: 'domcontentloaded' });
    await pwaPage.waitForFunction(
      () => window.PDFLib && window.JSZip && window.lamejs && typeof window.qrcode === 'function',
      { timeout: 10000 }
    );

    const offlineCheck = await pwaPage.evaluate(async () => {
      const title = document.title;
      const badge = document.getElementById('privacy-label')?.textContent?.trim();

      // Test QR Studio completely offline
      document.querySelector('.nav-link[data-route="qr-studio"]').click();
      const qrInput = document.getElementById('qr-text');
      qrInput.value = 'https://sac-norad.net/offline-verified';
      qrInput.dispatchEvent(new Event('input', { bubbles: true }));
      const hasQrSvg = Boolean(document.querySelector('#qr-svg-host svg'));

      // Test PDFLib PDF creation completely offline
      const doc = await window.PDFLib.PDFDocument.create();
      doc.addPage([300, 300]);
      const pdfBytes = await doc.save();

      return {
        title,
        badge,
        hasQrSvg,
        pdfByteLength: pdfBytes.byteLength,
      };
    });

    if (
      offlineCheck.title !== 'Sac-Norad — Local File Studio' ||
      offlineCheck.badge !== 'Offline Ready' ||
      !offlineCheck.hasQrSvg ||
      offlineCheck.pdfByteLength < 200
    ) {
      console.error('  [FAIL] Offline PWA verification failed:', offlineCheck);
      exitCode = 1;
    } else {
      console.log(
        `  [PASS] Full offline reload succeeded (badge="${offlineCheck.badge}", QR SVG rendered, PDF generated: ${offlineCheck.pdfByteLength} bytes)`
      );
    }

    await pwaContext.close();

    if (pageErrors.length) {
      console.error('\nPage errors detected:', pageErrors);
      exitCode = 1;
    }
    if (failedRequests.length) {
      console.error('\nFailed network requests:', failedRequests);
      exitCode = 1;
    }
  } finally {
    await browser.close();
    server.close();
  }

  process.exit(exitCode);
}

run().catch((err) => {
  console.error(err);
  process.exit(1);
});
