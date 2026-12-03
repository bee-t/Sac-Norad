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
  '.csv': 'text/csv; charset=utf-8',
};

function startServer() {
  return new Promise((resolve) => {
    const server = http.createServer((req, res) => {
      let cleanPath = (req.url || '/').split('?')[0].replace(/^\/+/, '') || 'index.html';
      let filePath = path.join(ROOT, cleanPath);
      if (fs.existsSync(filePath) && fs.statSync(filePath).isDirectory()) {
        filePath = path.join(filePath, 'index.html');
      }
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

    // Responsive + Multi-Language (LTR & RTL) layout & dropdown viewport checks
    console.log('\n=== Running Responsive & Multi-Language (EN/FI/DE/FR/UR/JA) Checks ===');
    const viewports = [
      { name: 'Desktop', width: 1280, height: 820 },
      { name: 'Tablet', width: 768, height: 1024 },
      { name: 'Mobile', width: 390, height: 844 },
    ];
    const checkLangs = ['en', 'fi', 'de', 'fr', 'ur', 'ja'];

    for (const vp of viewports) {
      const vpPage = await browser.newPage({ viewport: { width: vp.width, height: vp.height } });
      vpPage.on('pageerror', (err) => pageErrors.push(`[${vp.name}] ${err.message}`));
      await vpPage.goto(`http://127.0.0.1:${PORT}/index.html`, { waitUntil: 'networkidle' });

      // Simulate Android/Desktop PWA install button visible so worst-case header width is tested
      await vpPage.evaluate(() => {
        document.getElementById('install-app-btn')?.classList.remove('hidden');
      });

      for (const lang of checkLangs) {
        await vpPage.evaluate((code) => {
          document.getElementById('lang-btn').click();
          document.querySelector(`#lang-menu .lang-option[data-lang="${code}"]`)?.click();
          // Re-open lang menu to verify it stays strictly inside viewport bounds
          document.getElementById('lang-btn').click();
        }, lang);

        const metrics = await vpPage.evaluate(() => {
          const brandRect = document.querySelector('.brand').getBoundingClientRect();
          const actionsRect = document.querySelector('.nav-actions').getBoundingClientRect();
          const menuRect = document.getElementById('lang-menu').getBoundingClientRect();
          return {
            overflowX: document.documentElement.scrollWidth - window.innerWidth,
            sameTopRow: Math.abs(brandRect.top - actionsRect.top) < 18,
            menuLeft: Math.round(menuRect.left),
            menuRight: Math.round(menuRect.right),
            innerWidth: window.innerWidth,
          };
        });

        // Close menu cleanly before next iteration
        await vpPage.evaluate(() => document.getElementById('lang-btn').click());

        if (metrics.overflowX > 2) {
          console.error(`  [FAIL] ${vp.name} [${lang}]: Horizontal page overflow (${metrics.overflowX}px)`);
          console.log(`::error::${vp.name} [${lang}]: Horizontal page overflow (${metrics.overflowX}px)`);
          exitCode = 1;
        }
        if (!metrics.sameTopRow) {
          console.error(`  [FAIL] ${vp.name} [${lang}]: Brand and header actions wrapped onto separate rows`);
          console.log(`::error::${vp.name} [${lang}]: Brand and header actions wrapped onto separate rows`);
          exitCode = 1;
        }
        if (metrics.menuLeft < 6 || metrics.menuRight > metrics.innerWidth - 6) {
          console.error(
            `  [FAIL] ${vp.name} [${lang}]: Language menu clipped viewport (left=${metrics.menuLeft}, right=${metrics.menuRight}, vw=${metrics.innerWidth})`
          );
          console.log(
            `::error::${vp.name} [${lang}]: Language menu clipped (left=${metrics.menuLeft}, right=${metrics.menuRight}, vw=${metrics.innerWidth})`
          );
          exitCode = 1;
        }
      }

      console.log(`  [PASS] ${vp.name} (${vp.width}x${vp.height}): Verified across ${checkLangs.join(', ')}`);
      await vpPage.close();
    }

    // Real Offline PWA Test: install Service Worker, unplug network, reload & execute lazy-loaded tools offline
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

    const offlineInitialTitle = await pwaPage.title();
    const offlineBadge = await pwaPage.evaluate(() => document.getElementById('privacy-label')?.textContent?.trim());

    // Trigger lazy SRI engines completely offline from Service Worker cache
    await pwaPage.evaluate(() => {
      document.querySelector('.nav-link[data-route="pdf-studio"]').click();
      document.querySelector('.nav-link[data-route="audio-studio"]').click();
      document.querySelector('.nav-link[data-route="qr-studio"]').click();
    });

    await pwaPage.waitForFunction(
      () => window.PDFLib && window.JSZip && window.lamejs && typeof window.qrcode === 'function',
      { timeout: 10000 }
    );

    const offlineCheck = await pwaPage.evaluate(async () => {
      const qrInput = document.getElementById('qr-text');
      qrInput.value = 'https://sac-norad.net/offline-verified';
      qrInput.dispatchEvent(new Event('input', { bubbles: true }));
      const hasQrSvg = Boolean(document.querySelector('#qr-svg-host svg'));

      // Test PDFLib PDF creation completely offline
      const doc = await window.PDFLib.PDFDocument.create();
      doc.addPage([300, 300]);
      const pdfBytes = await doc.save();

      return {
        hasQrSvg,
        pdfByteLength: pdfBytes.byteLength,
      };
    });

    if (
      offlineInitialTitle !== 'Sac-Norad — Local File Studio' ||
      offlineBadge !== 'Offline Ready' ||
      !offlineCheck.hasQrSvg ||
      offlineCheck.pdfByteLength < 200
    ) {
      console.error('  [FAIL] Offline PWA verification failed:', { offlineInitialTitle, offlineBadge, ...offlineCheck });
      console.log(`::error::Offline PWA verification failed: ${JSON.stringify({ offlineInitialTitle, offlineBadge, ...offlineCheck })}`);
      exitCode = 1;
    } else {
      console.log(
        `  [PASS] Full offline reload & lazy SRI cache load succeeded (badge="${offlineBadge}", QR SVG rendered, PDF generated: ${offlineCheck.pdfByteLength} bytes)`
      );
    }

    await pwaContext.close();

    // Unlisted FTIR Lab 1-to-1 Functional & Bilingual (EN/FI) Verification
    console.log('\n=== Running FTIR Lab (EN/FI + Math + Deconvolution + Report Export) Test ===');
    const ftirPage = await browser.newPage({ viewport: { width: 1366, height: 900 } });
    ftirPage.on('pageerror', (err) => pageErrors.push(`[FTIR] ${err.message}`));
    await ftirPage.goto(`http://127.0.0.1:${PORT}/ftir/`, { waitUntil: 'networkidle' });
    await ftirPage.waitForFunction(() => (window.__FTIR_LAB__?.getState()?.recordCount || 0) >= 15, {
      timeout: 20000,
    });

    const ftirMetrics = await ftirPage.evaluate(async () => {
      const st = window.__FTIR_LAB__.getState();
      // Switch to Finnish and check translation
      document.querySelector('.ftir-lang-btn[data-lang="fi"]').click();
      const fiTitle = document.querySelector('.ftir-hero h1')?.textContent?.trim();

      // Run 3-component Pseudo-Voigt deconvolution on Si-O stretching
      document.querySelector('.ftir-tab[data-tab="deconv"]').click();
      document.getElementById('fit-peaks-btn').click();
      await new Promise((r) => setTimeout(r, 400));
      const st2 = window.__FTIR_LAB__.getState();

      // Test full ZIP export (Excel + PDF + PNG) via reporting module
      const { buildZipReport } = await import('./js/reporting.js');
      const { exportOverlayPngBytes } = await import('./js/charts.js');
      const png = await exportOverlayPngBytes(st2.records, 'processed', 'Processed spectra');
      const zipBlob = await buildZipReport(st2.records, png, 'CI test interpretation.');
      const zip = await window.JSZip.loadAsync(await zipBlob.arrayBuffer());
      const entries = Object.keys(zip.files).sort();

      const firstRec = st.records[0];
      const sioRow = firstRec.analysis.find((a) => a.Region === 'Si-O stretching');

      return {
        recordCount: st.recordCount,
        firstSample: firstRec.name,
        sioPeak: sioRow?.['Main_peak_cm-1'],
        sioArea: sioRow?.Area,
        silicateRatio: firstRec.ratio,
        fiTitle,
        deconvR2: st2.lastDeconv?.fit?.r_squared,
        deconvCompCount: st2.lastDeconv?.fit?.parameters?.length || 0,
        zipEntries: entries,
        zipSize: zipBlob.size,
      };
    });

    const ftirOk =
      ftirMetrics.recordCount === 15 &&
      Number.isFinite(ftirMetrics.sioPeak) &&
      ftirMetrics.sioPeak >= 1000 &&
      ftirMetrics.sioPeak <= 1200 &&
      Number.isFinite(ftirMetrics.sioArea) &&
      ftirMetrics.sioArea > 0 &&
      ftirMetrics.fiTitle === 'FTIR-talkkianalyysi' &&
      Number.isFinite(ftirMetrics.deconvR2) &&
      ftirMetrics.deconvR2 > 0.9 &&
      ftirMetrics.deconvCompCount === 3 &&
      ftirMetrics.zipEntries.includes('Talc_FTIR_Analysis.xlsx') &&
      ftirMetrics.zipEntries.includes('Talc_FTIR_Report.pdf') &&
      ftirMetrics.zipEntries.includes('Talc_FTIR_Overlay.png') &&
      ftirMetrics.zipSize > 5000;

    if (!ftirOk) {
      console.error('  [FAIL] FTIR Lab verification failed:', ftirMetrics);
      console.log(`::error::FTIR Lab verification failed: ${JSON.stringify(ftirMetrics)}`);
      exitCode = 1;
    } else {
      console.log(
        `  [PASS] FTIR Lab verified (15 spectra, Si-O peak=${ftirMetrics.sioPeak.toFixed(1)} cm-1, Deconv R2=${ftirMetrics.deconvR2.toFixed(4)}, FI="${ftirMetrics.fiTitle}", ZIP=${ftirMetrics.zipSize} bytes)`
      );
    }
    await ftirPage.close();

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
  console.log(`::error::CI runner exception: ${err?.message || err}`);
  process.exit(1);
});
