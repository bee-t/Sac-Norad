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
      if (r.error) console.error(`         Error: ${r.error}`);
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
