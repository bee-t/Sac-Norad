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
          const modalDisplay = getComputedStyle(document.getElementById('privacy-modal')).display;
          return {
            overflowX: document.documentElement.scrollWidth - window.innerWidth,
            sameTopRow: Math.abs(brandRect.top - actionsRect.top) < 18,
            menuLeft: Math.round(menuRect.left),
            menuRight: Math.round(menuRect.right),
            innerWidth: window.innerWidth,
            modalHidden: modalDisplay === 'none',
          };
        });

        // Close menu cleanly before next iteration
        await vpPage.evaluate(() => document.getElementById('lang-btn').click());

        if (!metrics.modalHidden) {
          console.error(`  [FAIL] ${vp.name} [${lang}]: #privacy-modal is visible on initial load (.hidden broken!)`);
          console.log(`::error::${vp.name} [${lang}]: #privacy-modal is visible on initial load`);
          exitCode = 1;
        }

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

    // Unlisted FTIR Lab Passcode Gate + AES-256-GCM Crypto + 1-to-1 Math & Report Export Verification
    console.log('\n=== Running FTIR Lab (Passcode Lock + AES-256-GCM + EN/FI + Math + Deconvolution + Export) Test ===');
    const ftirPage = await browser.newPage({ viewport: { width: 1366, height: 900 } });
    ftirPage.on('pageerror', (err) => pageErrors.push(`[FTIR] ${err.message}`));
    await ftirPage.goto(`http://127.0.0.1:${PORT}/ftir/`, { waitUntil: 'networkidle' });

    const ftirMetrics = await ftirPage.evaluate(async () => {
      // 1. Verify lock screen is active and workspace stays hidden until unlocked
      const gateVisible = !document.getElementById('ftir-lock-gate').classList.contains('hidden');
      const shellHidden = document.getElementById('ftir-shell').classList.contains('hidden');

      // 2. Switch to Finnish on lock screen and confirm translation
      document.querySelector('.ftir-lang-btn[data-lang="fi"]').click();
      const fiLockTitle = document.querySelector('#ftir-lock-gate h1')?.textContent?.trim();

      // 3. Submit wrong passcode and confirm rejection
      const inp = document.getElementById('lock-pass-input');
      inp.value = 'wrong-passcode-ci-test';
      document.getElementById('lock-form').dispatchEvent(new Event('submit', { cancelable: true }));
      const tWait = Date.now();
      while (document.getElementById('lock-error').classList.contains('hidden') && Date.now() - tWait < 5000) {
        await new Promise((r) => setTimeout(r, 50));
      }
      const wrongRejected =
        !document.getElementById('lock-error').classList.contains('hidden') &&
        document.getElementById('ftir-shell').classList.contains('hidden');

      // 4. Verify AES-256-GCM encrypt/decrypt roundtrip via cryptoGate.js
      const { encryptDataset, decryptDataset } = await import('./js/cryptoGate.js');
      const samplePayload = new TextEncoder().encode('Wavenumber,SampleA\n1000,0.5\n1050,0.9');
      const enc = await encryptDataset(samplePayload.buffer, 'ci-secret-42');
      const dec = await decryptDataset(enc.buffer, 'ci-secret-42');
      const decText = new TextDecoder().decode(dec);
      let wrongThrew = false;
      try {
        await decryptDataset(enc.buffer, 'not-the-key');
      } catch (e) {
        wrongThrew = e.message === 'WRONG_PASSPHRASE';
      }

      // 5. Verify 1-to-1 FTIR math, deconvolution & ZIP report export on a synthetic talc spectrum
      const { processSpectrum } = await import('./js/preprocessing.js');
      const { DEFAULT_REGIONS, analyzeSpectrum, silicateRatio } = await import('./js/peakAnalysis.js');
      const { fitPeaks } = await import('./js/deconvolution.js');
      const { exportOverlayPngBytes } = await import('./js/charts.js');
      const { buildZipReport } = await import('./js/reporting.js');

      const xs = [];
      const ys = [];
      for (let wn = 400; wn <= 3800; wn += 2) {
        const sio1 = 0.85 * Math.exp(-Math.pow((wn - 1020) / 18, 2));
        const sio2 = 0.32 * Math.exp(-Math.pow((wn - 1080) / 22, 2));
        const lowSi = 0.40 * Math.exp(-Math.pow((wn - 955) / 20, 2));
        const oh = 0.25 * Math.exp(-Math.pow((wn - 3676) / 8, 2));
        const mg = 0.45 * Math.exp(-Math.pow((wn - 669) / 14, 2));
        const base = 0.04 + 0.00001 * (wn - 400);
        xs.push(wn);
        ys.push(base + sio1 + sio2 + lowSi + oh + mg);
      }

      const proc = processSpectrum(xs, ys, {
        dataMode: 'Absorbance',
        als: true,
        lam: 1e6,
        p: 0.01,
        smoothing: true,
        window: 11,
        polyorder: 3,
      });
      const analysis = analyzeSpectrum(proc.x, proc.processed, DEFAULT_REGIONS, 0.03);
      const ratio = silicateRatio(analysis);
      const sioRow = analysis.find((a) => a.Region === 'Si-O stretching');

      const maskX = [];
      const maskY = [];
      for (let i = 0; i < proc.x.length; i++) {
        if (proc.x[i] >= 1000 && proc.x[i] <= 1200) {
          maskX.push(proc.x[i]);
          maskY.push(proc.processed[i]);
        }
      }
      const fit = fitPeaks(maskX, maskY, 2, 'Pseudo-Voigt');

      const fakeRec = [
        {
          file: 'synthetic.csv',
          name: 'Talc-0.75-Synth',
          mgsi: 0.75,
          additive: 'None',
          additive_conc: '',
          method: 'ATR diamond',
          data_mode: 'Absorbance',
          proc,
          analysis,
          ratio,
        },
      ];
      const png = await exportOverlayPngBytes(fakeRec, 'processed', 'Processed spectra');
      const zipBlob = await buildZipReport(fakeRec, png, 'CI synthetic interpretation.');
      const zip = await window.JSZip.loadAsync(await zipBlob.arrayBuffer());
      const entries = Object.keys(zip.files).sort();

      // 6. Verify multi-file TGA (3 files loaded, dropdown selection, single + combined Excel & ZIP export)
      const tga = window.__FTIR_LAB__.tga();
      const makeTgaCsv = (chDrop, ccDrop) => {
        const lines = ['Time (min),Temperature (°C),Weight (%)'];
        for (let T = 35; T <= 960; T += 2) {
          const t = (T - 35) / 10;
          const freeW = 3.2 / (1 + Math.exp(-(T - 115) / 16));
          const chW = chDrop / (1 + Math.exp(-(T - 455) / 11));
          const ccW = ccDrop / (1 + Math.exp(-(T - 765) / 16));
          const w = 100 - freeW - chW - ccW;
          lines.push(`${t.toFixed(2)},${T.toFixed(1)},${w.toFixed(4)}`);
        }
        return new TextEncoder().encode(lines.join('\n')).buffer;
      };
      await tga.addBuffersForTest([
        { buffer: makeTgaCsv(4.1, 6.2), filename: 'Batch_A.csv' },
        { buffer: makeTgaCsv(3.4, 7.8), filename: 'Batch_B.csv' },
        { buffer: makeTgaCsv(5.0, 5.1), filename: 'Batch_C.csv' },
      ]);
      const tgaSel = document.getElementById('tga-sample-select');
      const tgaOptCount = tgaSel ? tgaSel.options.length : 0;
      if (tgaSel && tgaSel.options.length >= 2) {
        tgaSel.value = tgaSel.options[1].value;
        tgaSel.dispatchEvent(new Event('change'));
      }
      const tgaActiveAfterSwitch = tga.getState().activeIndex;
      const tgaSingleXlsx = await tga.buildXlsxForTest();
      const tgaCombXlsx = await tga.buildCombinedXlsxForTest();
      const combWbZip = await window.JSZip.loadAsync(await tgaCombXlsx.arrayBuffer());
      const combWbXml = await combWbZip.file('xl/workbook.xml').async('string');
      const tgaCombBundle = await tga.buildCombinedZipForTest();
      const combBundleZip = await window.JSZip.loadAsync(await tgaCombBundle.arrayBuffer());
      const combBundleFiles = Object.keys(combBundleZip.files);

      // 7. Verify single multi-sheet .xlsx workbook expands all sample tabs automatically
      const { readTgaFileAll } = await import('./js/tgaEngine.js');
      const msZip = new window.JSZip();
      const makeSheetXml = (chDrop, ccDrop) => {
        const rows = [
          '<row r="1"><c r="A1" t="inlineStr"><is><t>Time</t></is></c><c r="B1" t="inlineStr"><is><t>Temperature</t></is></c><c r="C1" t="inlineStr"><is><t>Weight</t></is></c></row>',
          '<row r="2"><c r="A2" t="inlineStr"><is><t>min</t></is></c><c r="B2" t="inlineStr"><is><t>°C</t></is></c><c r="C2" t="inlineStr"><is><t>%</t></is></c></row>',
        ];
        let rIdx = 3;
        for (let T = 35; T <= 960; T += 5) {
          const t = (T - 35) / 10;
          const freeW = 3.0 / (1 + Math.exp(-(T - 115) / 16));
          const chW = chDrop / (1 + Math.exp(-(T - 455) / 11));
          const ccW = ccDrop / (1 + Math.exp(-(T - 765) / 16));
          const w = 100 - freeW - chW - ccW;
          rows.push(`<row r="${rIdx}"><c r="A${rIdx}"><v>${t.toFixed(2)}</v></c><c r="B${rIdx}"><v>${T.toFixed(1)}</v></c><c r="C${rIdx}"><v>${w.toFixed(4)}</v></c></row>`);
          rIdx++;
        }
        return `<?xml version="1.0" encoding="UTF-8" standalone="yes"?><worksheet xmlns="http://schemas.openxmlformats.org/spreadsheetml/2006/main"><sheetData>${rows.join('')}</sheetData></worksheet>`;
      };
      msZip.file('[Content_Types].xml', '<?xml version="1.0" encoding="UTF-8" standalone="yes"?><Types xmlns="http://schemas.openxmlformats.org/package/2006/content-types"><Default Extension="rels" ContentType="application/vnd.openxmlformats-package.relationships+xml"/><Default Extension="xml" ContentType="application/xml"/><Override PartName="/xl/workbook.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.sheet.main+xml"/><Override PartName="/xl/worksheets/sheet1.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.worksheet+xml"/><Override PartName="/xl/worksheets/sheet2.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.worksheet+xml"/></Types>');
      msZip.file('_rels/.rels', '<?xml version="1.0" encoding="UTF-8" standalone="yes"?><Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships"><Relationship Id="rId1" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/officeDocument" Target="xl/workbook.xml"/></Relationships>');
      msZip.file('xl/workbook.xml', '<?xml version="1.0" encoding="UTF-8" standalone="yes"?><workbook xmlns="http://schemas.openxmlformats.org/spreadsheetml/2006/main" xmlns:r="http://schemas.openxmlformats.org/officeDocument/2006/relationships"><sheets><sheet name="Tab_Alpha" sheetId="1" r:id="rId1"/><sheet name="Tab_Beta" sheetId="2" r:id="rId2"/></sheets></workbook>');
      msZip.file('xl/_rels/workbook.xml.rels', '<?xml version="1.0" encoding="UTF-8" standalone="yes"?><Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships"><Relationship Id="rId1" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/worksheet" Target="worksheets/sheet1.xml"/><Relationship Id="rId2" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/worksheet" Target="worksheets/sheet2.xml"/></Relationships>');
      msZip.file('xl/worksheets/sheet1.xml', makeSheetXml(4.0, 6.0));
      msZip.file('xl/worksheets/sheet2.xml', makeSheetXml(2.5, 8.2));
      const msBuf = await msZip.generateAsync({ type: 'arraybuffer' });
      const msParsed = await readTgaFileAll(msBuf, 'MultiSample.xlsx');
      const msNames = msParsed.map((x) => x.meta.sample);

      return {
        gateVisible,
        shellHidden,
        fiLockTitle,
        wrongRejected,
        cryptoRoundtripOk: decText.includes('1050,0.9') && wrongThrew,
        sioPeak: sioRow?.['Main_peak_cm-1'],
        sioArea: sioRow?.Area,
        ratio,
        deconvR2: fit.r_squared,
        zipEntries: entries,
        zipSize: zipBlob.size,
        tgaSampleCount: tga.getState().sampleCount,
        tgaOptCount,
        tgaActiveAfterSwitch,
        tgaSingleXlsxSize: tgaSingleXlsx.size,
        tgaCombHasAlignedSheets:
          combWbXml.includes('Samples Overview') &&
          combWbXml.includes('All Regions') &&
          combWbXml.includes('TG Curves (Aligned)') &&
          combWbXml.includes('DTG Curves (Aligned)'),
        tgaCombBundleCount: combBundleFiles.length,
        tgaCombBundleHasMaster:
          combBundleFiles.includes('00_TGA_Combined_3_samples.xlsx') &&
          combBundleFiles.includes('00_TGA_Combined_Regions.csv') &&
          combBundleFiles.includes('00_TGA_Combined_LOI.csv'),
        tgaMultiSheetNames: msNames,
      };
    });

    const ftirOk =
      ftirMetrics.gateVisible &&
      ftirMetrics.shellHidden &&
      ftirMetrics.fiLockTitle === 'Suojattu työtila' &&
      ftirMetrics.wrongRejected &&
      ftirMetrics.cryptoRoundtripOk &&
      Number.isFinite(ftirMetrics.sioPeak) &&
      Math.abs(ftirMetrics.sioPeak - 1020) < 6 &&
      Number.isFinite(ftirMetrics.sioArea) &&
      ftirMetrics.sioArea > 0 &&
      Number.isFinite(ftirMetrics.ratio) &&
      ftirMetrics.ratio > 0 &&
      Number.isFinite(ftirMetrics.deconvR2) &&
      ftirMetrics.deconvR2 > 0.95 &&
      ftirMetrics.zipEntries.includes('Talc_FTIR_Analysis.xlsx') &&
      ftirMetrics.zipEntries.includes('Talc_FTIR_Report.pdf') &&
      ftirMetrics.zipEntries.includes('Talc_FTIR_Overlay.png') &&
      ftirMetrics.zipSize > 4000 &&
      ftirMetrics.tgaSampleCount === 3 &&
      ftirMetrics.tgaOptCount === 3 &&
      ftirMetrics.tgaActiveAfterSwitch === 1 &&
      ftirMetrics.tgaSingleXlsxSize > 4000 &&
      ftirMetrics.tgaCombHasAlignedSheets &&
      ftirMetrics.tgaCombBundleHasMaster &&
      ftirMetrics.tgaCombBundleCount >= 12 &&
      Array.isArray(ftirMetrics.tgaMultiSheetNames) &&
      ftirMetrics.tgaMultiSheetNames.join(',') === 'Tab_Alpha,Tab_Beta';

    if (!ftirOk) {
      console.error('  [FAIL] FTIR Lab verification failed:', ftirMetrics);
      console.log(`::error::FTIR Lab verification failed: ${JSON.stringify(ftirMetrics)}`);
      exitCode = 1;
    } else {
      console.log(
        `  [PASS] FTIR Lab lock & math verified (locked=true, AES-256-GCM OK, FI="${ftirMetrics.fiLockTitle}", Si-O peak=${ftirMetrics.sioPeak.toFixed(1)} cm-1, Deconv R2=${ftirMetrics.deconvR2.toFixed(4)}, ZIP=${ftirMetrics.zipSize} bytes)`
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
