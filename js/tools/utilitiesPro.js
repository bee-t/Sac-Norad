import { downloadBlob, normalizeImageFile, showToast, trackEvent } from '../utils.js';
import {
  UNIT_GROUPS,
  analyzeIntegerMath,
  buildBarcodeSvg,
  computeStatistics,
  convertUnitValue,
  fromRoman,
} from './calcEngine.js';
import { initFlashcards, initStudentGradeTools } from './studentTools.js';
import { initCalendarIcsGenerator } from './everydayTools.js';

function playSoftChime() {
  try {
    const AudioCtx = window.AudioContext || window.webkitAudioContext;
    if (!AudioCtx) return;
    const ctx = new AudioCtx();
    const osc = ctx.createOscillator();
    const gain = ctx.createGain();
    osc.type = 'sine';
    osc.frequency.setValueAtTime(880, ctx.currentTime);
    gain.gain.setValueAtTime(0.12, ctx.currentTime);
    gain.gain.exponentialRampToValueAtTime(0.001, ctx.currentTime + 0.6);
    osc.connect(gain);
    gain.connect(ctx.destination);
    osc.start();
    osc.stop(ctx.currentTime + 0.6);
  } catch {
    // ignore audio block
  }
}

function buildUtilHtml() {
  return `
<!-- TAB 2: Barcodes (Code128 / EAN-13 / UPC-A), vCard QR & Randomizers -->
<div id="util-pane-code" class="dev-stack hidden">
  <div class="two-col-io">
    <div class="panel-elevated">
      <div class="toolbar-row">
        <h2 class="panel-title" style="margin:0;">Vector Barcode Generator</h2>
        <div style="display:flex;gap:6px;">
          <button type="button" id="util-bc-svg" class="btn btn-primary btn-sm">SVG</button>
          <button type="button" id="util-bc-png" class="btn btn-secondary btn-sm">PNG</button>
        </div>
      </div>
      <div class="inv-grid-2" style="margin-bottom:10px;">
        <select id="util-bc-type" class="select">
          <option value="code128" selected>Code 128B (Alphanumeric)</option>
          <option value="ean13">EAN-13 (12–13 digits)</option>
          <option value="upc">UPC-A (11–12 digits)</option>
        </select>
        <input id="util-bc-val" class="input" style="font-family:var(--font-mono);" type="text" value="SAC-NORAD-2026" />
      </div>
      <div id="util-bc-preview" class="img-pro-stage" style="min-height:130px;background:#ffffff;"></div>
    </div>

    <div class="panel-elevated">
      <div class="toolbar-row">
        <h2 class="panel-title" style="margin:0;">vCard Contact → QR Code</h2>
        <button type="button" id="util-vc-send" class="btn btn-primary btn-sm">Open in QR Studio →</button>
      </div>
      <div class="inv-grid-2" style="margin-bottom:8px;">
        <input id="util-vc-name" class="input" type="text" value="Alex Rivera" placeholder="Full Name" />
        <input id="util-vc-org" class="input" type="text" value="Sac-Norad" placeholder="Organization" />
      </div>
      <div class="inv-grid-2" style="margin-bottom:8px;">
        <input id="util-vc-phone" class="input" type="text" value="+1-555-0100" placeholder="Phone" />
        <input id="util-vc-email" class="input" type="email" value="alex@example.com" placeholder="Email" />
      </div>
      <pre id="util-vc-out" class="code-pre" style="min-height:84px;">—</pre>
    </div>
  </div>

  <div class="panel-elevated">
    <div class="toolbar-row">
      <h2 class="panel-title" style="margin:0;">Randomizers — Numbers, Dice, Picker &amp; Color</h2>
      <div style="display:flex;gap:6px;flex-wrap:wrap;">
        <button type="button" id="util-rand-num" class="btn btn-primary btn-sm">Random 1–100</button>
        <button type="button" id="util-rand-dice" class="btn btn-secondary btn-sm">Roll 2d6</button>
        <button type="button" id="util-rand-d20" class="btn btn-secondary btn-sm">Roll 1d20</button>
        <button type="button" id="util-rand-color" class="btn btn-secondary btn-sm">Random Color</button>
        <button type="button" id="util-rand-pick" class="btn btn-secondary btn-sm">Pick From List</button>
      </div>
    </div>
    <div class="two-col-io">
      <textarea id="util-rand-list" class="code-area" style="min-height:90px;" placeholder="One choice per line for Random Picker…">Pizza
Sushi
Ramen
Tacos</textarea>
      <pre id="util-rand-out" class="code-pre" style="min-height:90px;">Click any randomizer button above…</pre>
    </div>
  </div>

  <div class="panel-elevated">
    <div class="toolbar-row">
      <h2 class="panel-title" style="margin:0;">QR &amp; Barcode Scanner (Image or Live Camera)</h2>
      <div style="display:flex;gap:6px;flex-wrap:wrap;">
        <button type="button" id="util-scan-cam" class="btn btn-primary btn-sm">Scan with Camera</button>
        <button type="button" id="util-scan-stop" class="btn btn-ghost btn-sm hidden">Stop Camera</button>
        <button type="button" id="util-scan-copy" class="btn btn-secondary btn-sm" disabled>Copy Decoded</button>
      </div>
    </div>
    <div class="two-col-io">
      <div>
        <label class="field-label" for="util-scan-file">Or Decode QR / Barcode from Image File</label>
        <input id="util-scan-file" class="input" type="file" accept="image/*,.heic,.heif" />
        <video id="util-scan-video" class="rec-video hidden" autoplay muted playsinline style="margin-top:10px;max-height:220px;"></video>
      </div>
      <pre id="util-scan-out" class="code-pre" style="min-height:96px;">Upload a QR/barcode image or start your camera to decode locally…</pre>
    </div>
  </div>
</div>

<!-- TAB 3: Universal Unit Converter, Statistics, Math, Quadratic & Roman/Words -->
<div id="util-pane-unit" class="dev-stack hidden">
  <div class="two-col-io">
    <div class="panel-elevated">
      <h2 class="panel-title">Universal Unit Converter (7 Categories)</h2>
      <div class="field">
        <label class="field-label" for="util-u-group">Category</label>
        <select id="util-u-group" class="select"></select>
      </div>
      <div class="inv-grid-3" style="margin-bottom:10px;">
        <input id="util-u-val" class="input tabular" type="number" step="any" value="100" />
        <select id="util-u-from" class="select"></select>
        <select id="util-u-to" class="select"></select>
      </div>
      <pre id="util-u-out" class="code-pre" style="min-height:110px;">—</pre>
    </div>

    <div class="panel-elevated">
      <h2 class="panel-title">Statistics &amp; Percentiles Calculator</h2>
      <textarea id="util-stat-in" class="code-area" style="min-height:76px;margin-bottom:10px;" placeholder="Enter numbers separated by commas or spaces…">12, 18, 22, 25, 25, 31, 40, 48</textarea>
      <pre id="util-stat-out" class="code-pre" style="min-height:106px;">—</pre>
    </div>
  </div>

  <div class="two-col-io">
    <div class="panel-elevated">
      <h2 class="panel-title">Math, %, Prime, GCD/LCM, Roman &amp; Words</h2>
      <div class="inv-grid-3" style="margin-bottom:10px;">
        <div><label class="field-label" for="util-m-a">Number A</label><input id="util-m-a" class="input tabular" type="number" value="42" /></div>
        <div><label class="field-label" for="util-m-b">Number B</label><input id="util-m-b" class="input tabular" type="number" value="60" /></div>
        <div><label class="field-label" for="util-m-roman">Roman → Dec</label><input id="util-m-roman" class="input" style="font-family:var(--font-mono);" type="text" value="MMXXVI" /></div>
      </div>
      <pre id="util-m-out" class="code-pre" style="min-height:110px;">—</pre>
    </div>

    <div class="panel-elevated">
      <h2 class="panel-title">Quadratic Equation Solver (ax² + bx + c = 0)</h2>
      <div class="inv-grid-3" style="margin-bottom:10px;">
        <div><label class="field-label" for="util-q-a">a</label><input id="util-q-a" class="input tabular" type="number" step="any" value="1" /></div>
        <div><label class="field-label" for="util-q-b">b</label><input id="util-q-b" class="input tabular" type="number" step="any" value="-5" /></div>
        <div><label class="field-label" for="util-q-c">c</label><input id="util-q-c" class="input tabular" type="number" step="any" value="6" /></div>
      </div>
      <pre id="util-q-out" class="code-pre" style="min-height:110px;">—</pre>
    </div>
  </div>
  <div id="util-student-host"></div>
</div>

<!-- TAB 4: Personal Finance (Loan, Compound, Split/Tip, Fuel) & Health (BMI, Calories, Age, Pace) -->
<div id="util-pane-fin" class="dev-stack hidden">
  <div class="two-col-io">
    <div class="panel-elevated">
      <h2 class="panel-title">Loan / EMI, Compound Interest &amp; CAGR</h2>
      <div class="field">
        <select id="util-f-mode" class="select">
          <option value="loan" selected>Loan / Mortgage / EMI Payment</option>
          <option value="compound">Compound &amp; Simple Interest + Rule of 72</option>
          <option value="cagr">CAGR &amp; Inflation Erosion</option>
          <option value="tip">Split Bill, Tip &amp; Fuel Cost</option>
        </select>
      </div>
      <div class="inv-grid-3" style="margin-bottom:10px;">
        <div><label class="field-label" id="util-fl1" for="util-fa">Principal ($)</label><input id="util-fa" class="input tabular" type="number" step="any" value="250000" /></div>
        <div><label class="field-label" id="util-fl2" for="util-fb">Annual Rate (%)</label><input id="util-fb" class="input tabular" type="number" step="any" value="5.5" /></div>
        <div><label class="field-label" id="util-fl3" for="util-fc">Years</label><input id="util-fc" class="input tabular" type="number" step="any" value="30" /></div>
      </div>
      <pre id="util-f-out" class="code-pre" style="min-height:116px;">—</pre>
    </div>

    <div class="panel-elevated">
      <h2 class="panel-title">Health, Age &amp; Running Pace</h2>
      <div class="inv-grid-3" style="margin-bottom:8px;">
        <div><label class="field-label" for="util-h-wt">Weight (kg)</label><input id="util-h-wt" class="input tabular" type="number" value="72" /></div>
        <div><label class="field-label" for="util-h-ht">Height (cm)</label><input id="util-h-ht" class="input tabular" type="number" value="176" /></div>
        <div><label class="field-label" for="util-h-dob">Birth Date</label><input id="util-h-dob" class="input" type="date" value="1995-06-15" /></div>
      </div>
      <div class="inv-grid-2" style="margin-bottom:10px;">
        <div><label class="field-label" for="util-h-km">Run Distance (km)</label><input id="util-h-km" class="input tabular" type="number" step="0.1" value="10" /></div>
        <div><label class="field-label" for="util-h-min">Run Time (minutes)</label><input id="util-h-min" class="input tabular" type="number" step="0.5" value="50" /></div>
      </div>
      <pre id="util-h-out" class="code-pre" style="min-height:104px;">—</pre>
    </div>
  </div>
</div>

<!-- TAB 5: Date Diff, Working Days, World Clock, Stopwatch & Pomodoro Timer -->
<div id="util-pane-time" class="dev-stack hidden">
  <div class="two-col-io">
    <div class="panel-elevated">
      <h2 class="panel-title">Date Difference, Working Days &amp; Add Days</h2>
      <div class="inv-grid-3" style="margin-bottom:10px;">
        <div><label class="field-label" for="util-d-start">Start Date</label><input id="util-d-start" class="input" type="date" /></div>
        <div><label class="field-label" for="util-d-end">End Date</label><input id="util-d-end" class="input" type="date" /></div>
        <div><label class="field-label" for="util-d-add">Add Days (+/−)</label><input id="util-d-add" class="input tabular" type="number" value="30" /></div>
      </div>
      <pre id="util-d-out" class="code-pre" style="min-height:122px;">—</pre>
    </div>

    <div class="panel-elevated">
      <h2 class="panel-title">Live World Clock (9 Major Zones)</h2>
      <pre id="util-clock-out" class="code-pre" style="min-height:178px;">—</pre>
    </div>
  </div>

  <div class="two-col-io">
    <div class="panel-elevated">
      <div class="toolbar-row">
        <h2 class="panel-title" style="margin:0;">Stopwatch &amp; Lap Splits</h2>
        <strong id="util-sw-disp" class="tabular" style="font-family:var(--font-mono);font-size:22px;">00:00.0</strong>
      </div>
      <div style="display:flex;gap:8px;flex-wrap:wrap;margin-bottom:10px;">
        <button type="button" id="util-sw-start" class="btn btn-primary btn-sm">Start</button>
        <button type="button" id="util-sw-lap" class="btn btn-secondary btn-sm">Lap</button>
        <button type="button" id="util-sw-reset" class="btn btn-ghost btn-sm">Reset</button>
      </div>
      <pre id="util-sw-laps" class="code-pre" style="min-height:74px;max-height:120px;overflow:auto;">No laps recorded yet.</pre>
    </div>

    <div class="panel-elevated">
      <div class="toolbar-row">
        <h2 class="panel-title" style="margin:0;">Pomodoro &amp; Countdown Timer</h2>
        <strong id="util-pom-disp" class="tabular" style="font-family:var(--font-mono);font-size:22px;">25:00</strong>
      </div>
      <div style="display:flex;gap:6px;flex-wrap:wrap;margin-bottom:10px;">
        <button type="button" class="dev-mini-chip active" data-pom="25">Focus 25m</button>
        <button type="button" class="dev-mini-chip" data-pom="5">Break 5m</button>
        <button type="button" class="dev-mini-chip" data-pom="15">Long 15m</button>
        <button type="button" class="dev-mini-chip" data-pom="1">1m Quick</button>
      </div>
      <div style="display:flex;gap:8px;flex-wrap:wrap;">
        <button type="button" id="util-pom-start" class="btn btn-primary btn-sm">Start Timer</button>
        <button type="button" id="util-pom-reset" class="btn btn-ghost btn-sm">Reset</button>
      </div>
    </div>
  </div>
  <div id="util-flash-host"></div>
  <div id="util-ics-host"></div>
</div>
`;
}

export function initUtilitiesPro() {
  const host = document.getElementById('util-pro-host');
  if (!host) return;
  host.innerHTML = buildUtilHtml();

  const tabs = {
    qr: [document.getElementById('util-tab-qr'), document.getElementById('util-pane-qr')],
    code: [document.getElementById('util-tab-code'), document.getElementById('util-pane-code')],
    unit: [document.getElementById('util-tab-unit'), document.getElementById('util-pane-unit')],
    fin: [document.getElementById('util-tab-fin'), document.getElementById('util-pane-fin')],
    time: [document.getElementById('util-tab-time'), document.getElementById('util-pane-time')],
  };

  function setTab(key) {
    Object.entries(tabs).forEach(([k, [btn, pane]]) => {
      if (btn) btn.classList.toggle('active', k === key);
      if (pane) pane.classList.toggle('hidden', k !== key);
    });
  }
  Object.entries(tabs).forEach(([k, [btn]]) => {
    if (btn) btn.addEventListener('click', () => setTab(k));
  });

  // -------------------------------------------------------------------------
  // TAB 2: Barcodes, vCard QR & Randomizers
  // -------------------------------------------------------------------------
  const bcType = document.getElementById('util-bc-type');
  const bcVal = document.getElementById('util-bc-val');
  const bcPreview = document.getElementById('util-bc-preview');
  let lastBcSvg = '';

  function syncBarcode() {
    lastBcSvg = buildBarcodeSvg(bcVal.value, bcType.value);
    bcPreview.innerHTML = lastBcSvg;
  }
  bcType.addEventListener('change', () => {
    if (bcType.value === 'ean13' && !/^\d{12,13}$/.test(bcVal.value)) bcVal.value = '590123412345';
    else if (bcType.value === 'upc' && !/^\d{11,12}$/.test(bcVal.value)) bcVal.value = '03600029145';
    syncBarcode();
  });
  bcVal.addEventListener('input', syncBarcode);
  syncBarcode();

  document.getElementById('util-bc-svg').addEventListener('click', () => {
    downloadBlob(new Blob([lastBcSvg], { type: 'image/svg+xml' }), `sac-norad-barcode-${bcType.value}.svg`);
    trackEvent('util_barcode_svg', { type: bcType.value });
  });
  document.getElementById('util-bc-png').addEventListener('click', () => {
    const img = new Image();
    const url = URL.createObjectURL(new Blob([lastBcSvg], { type: 'image/svg+xml;charset=utf-8' }));
    img.onload = () => {
      const c = document.createElement('canvas');
      c.width = img.width * 2;
      c.height = img.height * 2;
      const ctx = c.getContext('2d');
      ctx.scale(2, 2);
      ctx.drawImage(img, 0, 0);
      URL.revokeObjectURL(url);
      c.toBlob((b) => b && downloadBlob(b, `sac-norad-barcode-${bcType.value}.png`), 'image/png');
    };
    img.src = url;
  });

  // vCard -> QR Studio
  const vcName = document.getElementById('util-vc-name');
  const vcOrg = document.getElementById('util-vc-org');
  const vcPhone = document.getElementById('util-vc-phone');
  const vcEmail = document.getElementById('util-vc-email');
  const vcOut = document.getElementById('util-vc-out');

  function buildVcard() {
    const txt = [
      'BEGIN:VCARD',
      'VERSION:3.0',
      `FN:${vcName.value.trim()}`,
      vcOrg.value.trim() ? `ORG:${vcOrg.value.trim()}` : '',
      vcPhone.value.trim() ? `TEL:${vcPhone.value.trim()}` : '',
      vcEmail.value.trim() ? `EMAIL:${vcEmail.value.trim()}` : '',
      'END:VCARD',
    ]
      .filter(Boolean)
      .join('\n');
    vcOut.textContent = txt;
    return txt;
  }
  [vcName, vcOrg, vcPhone, vcEmail].forEach((el) => el.addEventListener('input', buildVcard));
  buildVcard();

  document.getElementById('util-vc-send').addEventListener('click', () => {
    const vcard = buildVcard();
    setTab('qr');
    document.getElementById('qr-mode-standard')?.click();
    const qrInput = document.getElementById('qr-text');
    if (qrInput) {
      qrInput.value = vcard;
      qrInput.dispatchEvent(new Event('input', { bubbles: true }));
    }
    showToast('Loaded vCard into QR Studio');
  });

  // Randomizers
  const randList = document.getElementById('util-rand-list');
  const randOut = document.getElementById('util-rand-out');
  const randInt = (min, max) => {
    const arr = new Uint32Array(1);
    crypto.getRandomValues(arr);
    return min + (arr[0] % (max - min + 1));
  };
  document.getElementById('util-rand-num').addEventListener('click', () => {
    randOut.textContent = `Random Integer (1–100): ${randInt(1, 100)}`;
  });
  document.getElementById('util-rand-dice').addEventListener('click', () => {
    const d1 = randInt(1, 6), d2 = randInt(1, 6);
    randOut.textContent = `2d6 Roll: [${d1}] + [${d2}] = ${d1 + d2}`;
  });
  document.getElementById('util-rand-d20').addEventListener('click', () => {
    const d = randInt(1, 20);
    randOut.textContent = `1d20 Roll: ${d}${d === 20 ? ' (Natural 20!)' : d === 1 ? ' (Critical 1)' : ''}`;
  });
  document.getElementById('util-rand-color').addEventListener('click', () => {
    const r = randInt(0, 255), g = randInt(0, 255), b = randInt(0, 255);
    const hex = `#${[r, g, b].map((v) => v.toString(16).padStart(2, '0')).join('').toUpperCase()}`;
    randOut.textContent = `Random Color: ${hex}\nrgb(${r}, ${g}, ${b})`;
  });
  document.getElementById('util-rand-pick').addEventListener('click', () => {
    const opts = randList.value.split(/\r?\n/).map((s) => s.trim()).filter(Boolean);
    if (!opts.length) return;
    randOut.textContent = `Selected Winner: ${opts[randInt(0, opts.length - 1)]} (from ${opts.length} options)`;
  });

  // QR & Barcode Scanner (Native BarcodeDetector — Image + Live Camera)
  const scanFile = document.getElementById('util-scan-file');
  const scanCamBtn = document.getElementById('util-scan-cam');
  const scanStopBtn = document.getElementById('util-scan-stop');
  const scanCopyBtn = document.getElementById('util-scan-copy');
  const scanVideo = document.getElementById('util-scan-video');
  const scanOut = document.getElementById('util-scan-out');
  let scanStream = null;
  let scanLoop = null;
  let lastDecoded = '';

  function stopScanCam() {
    if (scanLoop) {
      clearInterval(scanLoop);
      scanLoop = null;
    }
    if (scanStream) {
      scanStream.getTracks().forEach((t) => t.stop());
      scanStream = null;
    }
    scanVideo.srcObject = null;
    scanVideo.classList.add('hidden');
    scanStopBtn.classList.add('hidden');
    scanCamBtn.disabled = false;
  }

  function showDecoded(results) {
    if (!results || !results.length) return false;
    lastDecoded = results.map((r) => r.rawValue).join('\n');
    scanOut.textContent = results.map((r) => `[${r.format}] ${r.rawValue}`).join('\n');
    scanCopyBtn.disabled = false;
    showToast('Decoded QR / barcode locally');
    return true;
  }

  scanFile.addEventListener('change', async () => {
    const f = scanFile.files?.[0];
    if (!f) return;
    if (!('BarcodeDetector' in window)) {
      scanOut.textContent = 'Native BarcodeDetector API is supported in Chrome, Edge & Android browsers.';
      return;
    }
    try {
      const detector = new window.BarcodeDetector();
      const ready = await normalizeImageFile(f);
      const bmp = await createImageBitmap(ready);
      const found = await detector.detect(bmp);
      if (!showDecoded(found)) {
        scanOut.textContent = 'No QR code or barcode detected in this image.';
      }
    } catch (err) {
      scanOut.textContent = `✕ Scan failed: ${err.message}`;
    }
  });

  scanCamBtn.addEventListener('click', async () => {
    if (!('BarcodeDetector' in window)) {
      scanOut.textContent = 'Live camera QR scanning uses Chrome/Edge native BarcodeDetector API.';
      return;
    }
    try {
      scanStream = await navigator.mediaDevices.getUserMedia({ video: { facingMode: 'environment' }, audio: false });
      scanVideo.srcObject = scanStream;
      scanVideo.classList.remove('hidden');
      scanStopBtn.classList.remove('hidden');
      scanCamBtn.disabled = true;
      scanOut.textContent = 'Point camera at a QR code or barcode…';
      const detector = new window.BarcodeDetector();
      scanLoop = setInterval(async () => {
        if (!scanVideo.videoWidth) return;
        try {
          const found = await detector.detect(scanVideo);
          if (showDecoded(found)) stopScanCam();
        } catch {}
      }, 350);
    } catch (err) {
      scanOut.textContent = `✕ Camera permission denied: ${err.message}`;
      stopScanCam();
    }
  });

  scanStopBtn.addEventListener('click', stopScanCam);
  window.addEventListener('sac-norad:route', stopScanCam);
  scanCopyBtn.addEventListener('click', async () => {
    if (!lastDecoded) return;
    await navigator.clipboard.writeText(lastDecoded).catch(() => {});
    showToast('Copied decoded text');
  });

  // -------------------------------------------------------------------------
  // TAB 3: Units, Statistics, Math & Quadratic
  // -------------------------------------------------------------------------
  const uGroup = document.getElementById('util-u-group');
  const uVal = document.getElementById('util-u-val');
  const uFrom = document.getElementById('util-u-from');
  const uTo = document.getElementById('util-u-to');
  const uOut = document.getElementById('util-u-out');

  Object.entries(UNIT_GROUPS).forEach(([k, cfg]) => {
    const o = document.createElement('option');
    o.value = k;
    o.textContent = cfg.label;
    uGroup.appendChild(o);
  });

  function populateUnitOptions() {
    const keys = Object.keys(UNIT_GROUPS[uGroup.value].units);
    uFrom.innerHTML = keys.map((k) => `<option value="${k}">${k}</option>`).join('');
    uTo.innerHTML = keys.map((k) => `<option value="${k}">${k}</option>`).join('');
    if (keys.length > 1) uTo.value = keys[1];
    syncUnits();
  }

  function syncUnits() {
    const v = parseFloat(uVal.value);
    const grp = uGroup.value;
    const f = uFrom.value;
    const t = uTo.value;
    const res = convertUnitValue(grp, v, f, t);
    const all = Object.keys(UNIT_GROUPS[grp].units)
      .map((u) => {
        const cv = convertUnitValue(grp, v, f, u);
        return `  ${cv.toPrecision(6).replace(/\.?0+$/, '')} ${u}`;
      })
      .join('\n');
    uOut.textContent = `${v} ${f} = ${Number.isFinite(res) ? res.toPrecision(7).replace(/\.?0+$/, '') : '—'} ${t}\n\nAll ${UNIT_GROUPS[grp].label} units:\n${all}`;
  }
  uGroup.addEventListener('change', populateUnitOptions);
  [uVal, uFrom, uTo].forEach((el) => el.addEventListener('input', syncUnits));
  uFrom.addEventListener('change', syncUnits);
  uTo.addEventListener('change', syncUnits);
  populateUnitOptions();

  const statIn = document.getElementById('util-stat-in');
  const statOut = document.getElementById('util-stat-out');
  const syncStat = () => { statOut.textContent = computeStatistics(statIn.value); };
  statIn.addEventListener('input', syncStat);
  syncStat();

  const mA = document.getElementById('util-m-a');
  const mB = document.getElementById('util-m-b');
  const mRom = document.getElementById('util-m-roman');
  const mOut = document.getElementById('util-m-out');
  function syncMath() {
    const romDec = fromRoman(mRom.value);
    mOut.textContent = `${analyzeIntegerMath(parseFloat(mA.value) || 0, parseFloat(mB.value) || 1)}\nRoman "${mRom.value.trim().toUpperCase()}" = ${romDec !== null ? romDec : 'Invalid'}`;
  }
  [mA, mB, mRom].forEach((el) => el.addEventListener('input', syncMath));
  syncMath();

  const qA = document.getElementById('util-q-a');
  const qB = document.getElementById('util-q-b');
  const qC = document.getElementById('util-q-c');
  const qOut = document.getElementById('util-q-out');
  function syncQuad() {
    const a = parseFloat(qA.value) || 0, b = parseFloat(qB.value) || 0, c = parseFloat(qC.value) || 0;
    if (a === 0) {
      qOut.textContent = b !== 0 ? `Linear root: x = ${(-c / b).toFixed(4)}` : 'Enter non-zero a or b';
      return;
    }
    const disc = b * b - 4 * a * c;
    const vx = -b / (2 * a);
    const vy = a * vx * vx + b * vx + c;
    if (disc > 0) {
      const x1 = (-b + Math.sqrt(disc)) / (2 * a);
      const x2 = (-b - Math.sqrt(disc)) / (2 * a);
      qOut.textContent = `Discriminant Δ = ${disc.toFixed(4)} (> 0, two real roots)\nx₁ = ${x1.toFixed(4)}\nx₂ = ${x2.toFixed(4)}\nVertex = (${vx.toFixed(3)}, ${vy.toFixed(3)})`;
    } else if (disc === 0) {
      qOut.textContent = `Discriminant Δ = 0 (double root)\nx = ${vx.toFixed(4)}\nVertex = (${vx.toFixed(3)}, ${vy.toFixed(3)})`;
    } else {
      const imag = Math.sqrt(-disc) / (2 * a);
      qOut.textContent = `Discriminant Δ = ${disc.toFixed(4)} (complex roots)\nx₁ = ${vx.toFixed(4)} + ${Math.abs(imag).toFixed(4)}i\nx₂ = ${vx.toFixed(4)} − ${Math.abs(imag).toFixed(4)}i`;
    }
  }
  [qA, qB, qC].forEach((el) => el.addEventListener('input', syncQuad));
  syncQuad();

  // -------------------------------------------------------------------------
  // TAB 4: Personal Finance & Health
  // -------------------------------------------------------------------------
  const fMode = document.getElementById('util-f-mode');
  const fl1 = document.getElementById('util-fl1'), fl2 = document.getElementById('util-fl2'), fl3 = document.getElementById('util-fl3');
  const fA = document.getElementById('util-fa'), fB = document.getElementById('util-fb'), fC = document.getElementById('util-fc');
  const fOut = document.getElementById('util-f-out');

  const FIN_DEFAULTS = {
    loan: ['Principal ($)', 'Annual Rate (%)', 'Years', 250000, 5.5, 30],
    compound: ['Principal ($)', 'Annual Rate (%)', 'Years', 10000, 7, 15],
    cagr: ['Start Value ($)', 'End Value ($)', 'Years', 10000, 22000, 5],
    tip: ['Total Bill ($)', 'Tip (%)', 'People Splitting', 120, 15, 4],
  };

  function syncFin() {
    const a = parseFloat(fA.value) || 0, b = parseFloat(fB.value) || 0, c = parseFloat(fC.value) || 0;
    const m = fMode.value;
    if (m === 'loan') {
      const n = Math.max(1, c * 12);
      const r = b / 100 / 12;
      const pmt = r > 0 ? (a * r * Math.pow(1 + r, n)) / (Math.pow(1 + r, n) - 1) : a / n;
      const total = pmt * n;
      fOut.textContent = [
        `Monthly Payment: ${pmt.toLocaleString(undefined, { minimumFractionDigits: 2, maximumFractionDigits: 2 })}`,
        `Total Paid:      ${total.toLocaleString(undefined, { minimumFractionDigits: 2, maximumFractionDigits: 2 })} (${n} months)`,
        `Total Interest:  ${(total - a).toLocaleString(undefined, { minimumFractionDigits: 2, maximumFractionDigits: 2 })}`,
      ].join('\n');
    } else if (m === 'compound') {
      const comp = a * Math.pow(1 + b / 100 / 12, 12 * c);
      const simp = a * (1 + (b / 100) * c);
      const dbl = b > 0 ? (72 / b).toFixed(1) : '∞';
      fOut.textContent = [
        `Compound (Monthly): ${comp.toLocaleString(undefined, { minimumFractionDigits: 2, maximumFractionDigits: 2 })} (+${(comp - a).toFixed(2)})`,
        `Simple Interest:    ${simp.toLocaleString(undefined, { minimumFractionDigits: 2, maximumFractionDigits: 2 })}`,
        `Rule of 72:         Doubles in ~${dbl} years`,
      ].join('\n');
    } else if (m === 'cagr') {
      const cagr = a > 0 && b > 0 && c > 0 ? (Math.pow(b / a, 1 / c) - 1) * 100 : 0;
      const infl3 = a / Math.pow(1.03, c);
      fOut.textContent = [
        `CAGR: ${cagr.toFixed(2)}% / year`,
        `Total Growth: ${a > 0 ? (((b - a) / a) * 100).toFixed(2) : 0}%`,
        `Purchasing Power of ${a} after ${c}y @ 3% inflation: ${infl3.toFixed(2)}`,
      ].join('\n');
    } else {
      const tipAmt = a * (b / 100);
      const grand = a + tipAmt;
      const ppl = Math.max(1, Math.round(c));
      fOut.textContent = [
        `Tip (${b}%):  ${tipAmt.toFixed(2)}`,
        `Grand Total: ${grand.toFixed(2)}`,
        `Per Person (${ppl}): ${(grand / ppl).toFixed(2)}`,
      ].join('\n');
    }
  }
  fMode.addEventListener('change', () => {
    const d = FIN_DEFAULTS[fMode.value];
    fl1.textContent = d[0]; fl2.textContent = d[1]; fl3.textContent = d[2];
    fA.value = d[3]; fB.value = d[4]; fC.value = d[5];
    syncFin();
  });
  [fA, fB, fC].forEach((el) => el.addEventListener('input', syncFin));
  syncFin();

  // Health, Age & Running Pace
  const hWt = document.getElementById('util-h-wt');
  const hHt = document.getElementById('util-h-ht');
  const hDob = document.getElementById('util-h-dob');
  const hKm = document.getElementById('util-h-km');
  const hMin = document.getElementById('util-h-min');
  const hOut = document.getElementById('util-h-out');

  function syncHealth() {
    const wt = parseFloat(hWt.value) || 70;
    const htM = Math.max(0.5, (parseFloat(hHt.value) || 175) / 100);
    const bmi = wt / (htM * htM);
    const cat = bmi < 18.5 ? 'Underweight' : bmi < 25 ? 'Normal' : bmi < 30 ? 'Overweight' : 'Obese';

    let ageStr = '—';
    let ageYrs = 30;
    if (hDob.value) {
      const dob = new Date(hDob.value + 'T00:00:00');
      const now = new Date();
      ageYrs = Math.max(0, Math.floor((now - dob) / 31557600000));
      const days = Math.floor((now - dob) / 86400000);
      ageStr = `${ageYrs} years (${days.toLocaleString()} days lived)`;
    }
    const bmr = Math.round(10 * wt + 6.25 * (htM * 100) - 5 * ageYrs + 5);
    const km = Math.max(0.1, parseFloat(hKm.value) || 10);
    const mins = Math.max(0.1, parseFloat(hMin.value) || 50);
    const paceKm = mins / km;
    const paceMi = mins / (km / 1.60934);
    const fmtPace = (p) => `${Math.floor(p)}:${String(Math.round((p % 1) * 60)).padStart(2, '0')}`;

    hOut.textContent = [
      `BMI:       ${bmi.toFixed(1)} (${cat}) · Healthy: ${(18.5 * htM * htM).toFixed(1)}–${(24.9 * htM * htM).toFixed(1)} kg`,
      `BMR / Day: ~${bmr} kcal rest · ~${Math.round(bmr * 1.55)} kcal moderate activity`,
      `Age:       ${ageStr}`,
      `Run Pace:  ${fmtPace(paceKm)} /km · ${fmtPace(paceMi)} /mi (${(km / (mins / 60)).toFixed(1)} km/h)`,
    ].join('\n');
  }
  [hWt, hHt, hDob, hKm, hMin].forEach((el) => el.addEventListener('input', syncHealth));
  syncHealth();

  // -------------------------------------------------------------------------
  // TAB 5: Date Diff, World Clock, Stopwatch & Pomodoro
  // -------------------------------------------------------------------------
  const dStart = document.getElementById('util-d-start');
  const dEnd = document.getElementById('util-d-end');
  const dAdd = document.getElementById('util-d-add');
  const dOut = document.getElementById('util-d-out');
  const todayStr = new Date().toISOString().slice(0, 10);
  dStart.value = todayStr;
  dEnd.value = new Date(Date.now() + 14 * 86400000).toISOString().slice(0, 10);

  function isoWeekNumber(date) {
    const tmp = new Date(Date.UTC(date.getFullYear(), date.getMonth(), date.getDate()));
    tmp.setUTCDate(tmp.getUTCDate() + 4 - (tmp.getUTCDay() || 7));
    const yrStart = new Date(Date.UTC(tmp.getUTCFullYear(), 0, 1));
    return Math.ceil(((tmp - yrStart) / 86400000 + 1) / 7);
  }

  function syncDates() {
    if (!dStart.value || !dEnd.value) return;
    const a = new Date(dStart.value + 'T00:00:00');
    const b = new Date(dEnd.value + 'T00:00:00');
    const diffDays = Math.round((b - a) / 86400000);
    const lo = a <= b ? a : b;
    const hi = a <= b ? b : a;
    let workDays = 0;
    const span = Math.min(3650, Math.abs(diffDays));
    for (let i = 0; i < span; i++) {
      const day = new Date(lo.getTime() + i * 86400000).getDay();
      if (day !== 0 && day !== 6) workDays++;
    }
    const added = new Date(a.getTime() + (parseInt(dAdd.value, 10) || 0) * 86400000);
    dOut.textContent = [
      `Difference:    ${diffDays} days (${(Math.abs(diffDays) / 7).toFixed(1)} weeks)`,
      `Working Days:  ${workDays} weekdays (Mon–Fri)`,
      `ISO Week (A):  Week ${isoWeekNumber(a)} of ${a.getFullYear()}`,
      `Start + ${dAdd.value || 0}d:   ${added.toDateString()} (${added.toISOString().slice(0, 10)})`,
    ].join('\n');
  }
  [dStart, dEnd, dAdd].forEach((el) => el.addEventListener('input', syncDates));
  syncDates();

  // Live World Clock
  const clockOut = document.getElementById('util-clock-out');
  const ZONES = [
    ['UTC', 'UTC'],
    ['Helsinki', 'Europe/Helsinki'],
    ['Berlin', 'Europe/Berlin'],
    ['London', 'Europe/London'],
    ['New York', 'America/New_York'],
    ['San Francisco', 'America/Los_Angeles'],
    ['Dubai', 'Asia/Dubai'],
    ['Tokyo', 'Asia/Tokyo'],
    ['Sydney', 'Australia/Sydney'],
  ];
  function tickClocks() {
    const now = new Date();
    clockOut.textContent = ZONES.map(([label, tz]) => {
      try {
        const str = new Intl.DateTimeFormat('en-GB', {
          timeZone: tz,
          weekday: 'short',
          hour: '2-digit',
          minute: '2-digit',
          second: '2-digit',
          hour12: false,
        }).format(now);
        return `${label.padEnd(15)} ${str}`;
      } catch {
        return `${label.padEnd(15)} —`;
      }
    }).join('\n');
  }
  tickClocks();
  setInterval(tickClocks, 1000);

  // Stopwatch
  const swDisp = document.getElementById('util-sw-disp');
  const swStartBtn = document.getElementById('util-sw-start');
  const swLapBtn = document.getElementById('util-sw-lap');
  const swResetBtn = document.getElementById('util-sw-reset');
  const swLaps = document.getElementById('util-sw-laps');
  let swRunning = false, swElapsed = 0, swLast = 0, swTimer = null, laps = [];

  const fmtSw = (ms) => {
    const mins = Math.floor(ms / 60000);
    const secs = Math.floor((ms % 60000) / 1000);
    const tenths = Math.floor((ms % 1000) / 100);
    return `${String(mins).padStart(2, '0')}:${String(secs).padStart(2, '0')}.${tenths}`;
  };
  swStartBtn.addEventListener('click', () => {
    if (swRunning) {
      clearInterval(swTimer);
      swRunning = false;
      swStartBtn.textContent = 'Resume';
    } else {
      swLast = performance.now();
      swRunning = true;
      swStartBtn.textContent = 'Pause';
      swTimer = setInterval(() => {
        const now = performance.now();
        swElapsed += now - swLast;
        swLast = now;
        swDisp.textContent = fmtSw(swElapsed);
      }, 100);
    }
  });
  swLapBtn.addEventListener('click', () => {
    if (!swElapsed) return;
    laps.push(`Lap ${laps.length + 1}: ${fmtSw(swElapsed)}`);
    swLaps.textContent = laps.join('\n');
  });
  swResetBtn.addEventListener('click', () => {
    clearInterval(swTimer);
    swRunning = false;
    swElapsed = 0;
    laps = [];
    swDisp.textContent = '00:00.0';
    swStartBtn.textContent = 'Start';
    swLaps.textContent = 'No laps recorded yet.';
  });

  // Pomodoro & Countdown Timer
  const pomDisp = document.getElementById('util-pom-disp');
  const pomStartBtn = document.getElementById('util-pom-start');
  const pomResetBtn = document.getElementById('util-pom-reset');
  let pomBaseSec = 25 * 60, pomLeft = 25 * 60, pomTimer = null;

  const renderPom = () => {
    pomDisp.textContent = `${String(Math.floor(pomLeft / 60)).padStart(2, '0')}:${String(pomLeft % 60).padStart(2, '0')}`;
  };
  host.querySelectorAll('[data-pom]').forEach((btn) => {
    btn.addEventListener('click', () => {
      host.querySelectorAll('[data-pom]').forEach((b) => b.classList.toggle('active', b === btn));
      clearInterval(pomTimer);
      pomTimer = null;
      pomBaseSec = Number(btn.dataset.pom) * 60;
      pomLeft = pomBaseSec;
      pomStartBtn.textContent = 'Start Timer';
      renderPom();
    });
  });
  pomStartBtn.addEventListener('click', () => {
    if (pomTimer) {
      clearInterval(pomTimer);
      pomTimer = null;
      pomStartBtn.textContent = 'Resume';
      return;
    }
    pomStartBtn.textContent = 'Pause';
    pomTimer = setInterval(() => {
      if (pomLeft <= 1) {
        pomLeft = 0;
        clearInterval(pomTimer);
        pomTimer = null;
        pomStartBtn.textContent = 'Start Timer';
        renderPom();
        playSoftChime();
        showToast('Timer complete!');
        return;
      }
      pomLeft--;
      renderPom();
    }, 1000);
  });
  pomResetBtn.addEventListener('click', () => {
    clearInterval(pomTimer);
    pomTimer = null;
    pomLeft = pomBaseSec;
    pomStartBtn.textContent = 'Start Timer';
    renderPom();
  });

  initStudentGradeTools();
  initFlashcards();
  initCalendarIcsGenerator();
}
