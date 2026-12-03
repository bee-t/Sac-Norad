import { formatBytes, showToast, bindDropzone, trackEvent } from '../utils.js';

function encodeBase64Utf8(str) {
  const bytes = new TextEncoder().encode(str);
  let bin = '';
  bytes.forEach((b) => (bin += String.fromCharCode(b)));
  return btoa(bin);
}

function decodeBase64Utf8(b64) {
  const bin = atob(b64.trim());
  const bytes = Uint8Array.from(bin, (c) => c.charCodeAt(0));
  return new TextDecoder().decode(bytes);
}

function decodeBase64Url(segment) {
  let s = segment.replace(/-/g, '+').replace(/_/g, '/');
  while (s.length % 4) s += '=';
  return decodeBase64Utf8(s);
}

async function digestHex(algo, buffer) {
  const hashBuf = await crypto.subtle.digest(algo, buffer);
  return Array.from(new Uint8Array(hashBuf))
    .map((b) => b.toString(16).padStart(2, '0'))
    .join('');
}

export function initDevStudio() {
  const tabs = {
    codec: [document.getElementById('dev-tab-codec'), document.getElementById('dev-pane-codec')],
    jwt: [document.getElementById('dev-tab-jwt'), document.getElementById('dev-pane-jwt')],
    regex: [document.getElementById('dev-tab-regex'), document.getElementById('dev-pane-regex')],
    hash: [document.getElementById('dev-tab-hash'), document.getElementById('dev-pane-hash')],
    color: [document.getElementById('dev-tab-color'), document.getElementById('dev-pane-color')],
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

  // =========================================================================
  // TAB 1: Base64 & URL Encoder / Decoder
  // =========================================================================
  const codecIn = document.getElementById('dev-codec-in');
  const codecOut = document.getElementById('dev-codec-out');
  const b64EncBtn = document.getElementById('dev-b64-enc');
  const b64DecBtn = document.getElementById('dev-b64-dec');
  const urlEncBtn = document.getElementById('dev-url-enc');
  const urlDecBtn = document.getElementById('dev-url-dec');
  const codecCopyBtn = document.getElementById('dev-codec-copy');

  b64EncBtn.addEventListener('click', () => {
    codecOut.value = encodeBase64Utf8(codecIn.value);
    trackEvent('dev_codec', { op: 'b64_enc' });
  });

  b64DecBtn.addEventListener('click', () => {
    try {
      codecOut.value = decodeBase64Utf8(codecIn.value);
      trackEvent('dev_codec', { op: 'b64_dec' });
    } catch {
      showToast('Invalid Base64 input');
    }
  });

  urlEncBtn.addEventListener('click', () => {
    codecOut.value = encodeURIComponent(codecIn.value);
    trackEvent('dev_codec', { op: 'url_enc' });
  });

  urlDecBtn.addEventListener('click', () => {
    try {
      codecOut.value = decodeURIComponent(codecIn.value);
      trackEvent('dev_codec', { op: 'url_dec' });
    } catch {
      showToast('Invalid URL-encoded string');
    }
  });

  codecCopyBtn.addEventListener('click', async () => {
    if (!codecOut.value) return;
    try {
      await navigator.clipboard.writeText(codecOut.value);
      showToast('Copied output to clipboard');
    } catch {
      showToast('Select and copy manually');
    }
  });

  // =========================================================================
  // TAB 2: Offline JWT Inspector
  // =========================================================================
  const jwtInput = document.getElementById('dev-jwt-input');
  const jwtStatus = document.getElementById('dev-jwt-status');
  const jwtHeaderPre = document.getElementById('dev-jwt-header');
  const jwtPayloadPre = document.getElementById('dev-jwt-payload');

  function inspectJwt() {
    const raw = jwtInput.value.trim();
    if (!raw) {
      jwtStatus.textContent = 'Paste any JWT — decoded 100% locally';
      jwtStatus.className = 'badge badge-neutral';
      jwtHeaderPre.textContent = '{}';
      jwtPayloadPre.textContent = '{}';
      return;
    }

    const parts = raw.split('.');
    if (parts.length < 2) {
      jwtStatus.textContent = '✕ Not a valid JWT (expected header.payload.signature)';
      jwtStatus.className = 'badge badge-danger';
      return;
    }

    try {
      const header = JSON.parse(decodeBase64Url(parts[0]));
      const payload = JSON.parse(decodeBase64Url(parts[1]));
      jwtHeaderPre.textContent = JSON.stringify(header, null, 2);
      jwtPayloadPre.textContent = JSON.stringify(payload, null, 2);

      if (typeof payload.exp === 'number') {
        const expMs = payload.exp * 1000;
        const diffSec = Math.round((expMs - Date.now()) / 1000);
        if (diffSec > 0) {
          const hrs = Math.floor(diffSec / 3600);
          const mins = Math.floor((diffSec % 3600) / 60);
          jwtStatus.textContent = `✓ Active · expires in ${hrs > 0 ? `${hrs}h ` : ''}${mins}m (${new Date(expMs).toLocaleString()})`;
          jwtStatus.className = 'badge badge-success';
        } else {
          jwtStatus.textContent = `Expired on ${new Date(expMs).toLocaleString()}`;
          jwtStatus.className = 'badge badge-danger';
        }
      } else {
        jwtStatus.textContent = `✓ Decoded (${header.alg || 'JWT'} · no exp claim)`;
        jwtStatus.className = 'badge badge-success';
      }
    } catch {
      jwtStatus.textContent = '✕ Could not decode Base64URL JSON segments';
      jwtStatus.className = 'badge badge-danger';
    }
  }

  jwtInput.addEventListener('input', inspectJwt);

  // =========================================================================
  // TAB 3: Live Regex Tester
  // =========================================================================
  const rxPattern = document.getElementById('dev-rx-pattern');
  const rxFlags = document.getElementById('dev-rx-flags');
  const rxText = document.getElementById('dev-rx-text');
  const rxStatus = document.getElementById('dev-rx-status');
  const rxPreview = document.getElementById('dev-rx-preview');

  function escapeHtml(s) {
    return s.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;');
  }

  function runRegex() {
    const pat = rxPattern.value;
    const text = rxText.value;
    if (!pat) {
      rxStatus.textContent = 'Enter a regex pattern';
      rxStatus.className = 'badge badge-neutral';
      rxPreview.textContent = text;
      return;
    }

    try {
      const cleanFlags = (rxFlags.value || '').replace(/[^gimsuyd]/g, '');
      const rx = new RegExp(pat, cleanFlags);
      const globalFlags = cleanFlags.includes('g') ? cleanFlags : `${cleanFlags}g`;
      const rxAll = new RegExp(pat, globalFlags);

      let matches = [];
      let m;
      let guard = 0;
      while ((m = rxAll.exec(text)) !== null && guard < 500) {
        guard++;
        matches.push({ start: m.index, end: m.index + m[0].length, text: m[0] });
        if (m[0].length === 0) rxAll.lastIndex++;
        if (!cleanFlags.includes('g')) break;
      }

      rxStatus.textContent = `${matches.length} match${matches.length === 1 ? '' : 'es'} · /${pat}/${rx.flags}`;
      rxStatus.className = `badge ${matches.length > 0 ? 'badge-success' : 'badge-neutral'}`;

      let out = '';
      let cursor = 0;
      for (const hit of matches) {
        if (hit.start < cursor) continue;
        out += escapeHtml(text.slice(cursor, hit.start));
        out += `<mark class="rx-mark">${escapeHtml(hit.text)}</mark>`;
        cursor = hit.end;
      }
      out += escapeHtml(text.slice(cursor));
      rxPreview.innerHTML = out;
    } catch (err) {
      rxStatus.textContent = `✕ ${err.message}`;
      rxStatus.className = 'badge badge-danger';
      rxPreview.textContent = text;
    }
  }

  [rxPattern, rxFlags, rxText].forEach((el) => el.addEventListener('input', runRegex));
  runRegex();

  // =========================================================================
  // TAB 4: SHA-256 / SHA-512 Hash (Text & File), UUID v4 & Unix Timestamp
  // =========================================================================
  const hashInput = document.getElementById('dev-hash-input');
  const hashSha256 = document.getElementById('dev-hash-sha256');
  const hashSha512 = document.getElementById('dev-hash-sha512');
  const hashDropzone = document.getElementById('dev-hash-dropzone');
  const hashFileInput = document.getElementById('dev-hash-file');
  const hashFileLabel = document.getElementById('dev-hash-file-label');

  async function computeTextHashes() {
    if (!window.crypto?.subtle) return;
    const bytes = new TextEncoder().encode(hashInput.value);
    hashSha256.textContent = await digestHex('SHA-256', bytes);
    hashSha512.textContent = await digestHex('SHA-512', bytes);
  }

  hashInput.addEventListener('input', computeTextHashes);

  bindDropzone(hashDropzone, hashFileInput, async (files) => {
    const f = files[0];
    if (!f || !window.crypto?.subtle) return;
    hashFileLabel.textContent = `${f.name} (${formatBytes(f.size)})`;
    const buf = await f.arrayBuffer();
    hashSha256.textContent = await digestHex('SHA-256', buf);
    hashSha512.textContent = await digestHex('SHA-512', buf);
    trackEvent('dev_file_hash');
    showToast(`Computed SHA-256 & SHA-512 for ${f.name}`);
  });

  // UUID v4 generator
  const uuidOut = document.getElementById('dev-uuid-out');
  const uuidGenBtn = document.getElementById('dev-uuid-gen');
  const uuidCopyBtn = document.getElementById('dev-uuid-copy');

  function makeUuids(count = 5) {
    const list = [];
    for (let i = 0; i < count; i++) {
      list.push(
        crypto.randomUUID
          ? crypto.randomUUID()
          : 'xxxxxxxx-xxxx-4xxx-yxxx-xxxxxxxxxxxx'.replace(/[xy]/g, (c) => {
              const r = (Math.random() * 16) | 0;
              return (c === 'x' ? r : (r & 0x3) | 0x8).toString(16);
            })
      );
    }
    uuidOut.value = list.join('\n');
  }

  uuidGenBtn.addEventListener('click', () => makeUuids(5));
  uuidCopyBtn.addEventListener('click', async () => {
    try {
      await navigator.clipboard.writeText(uuidOut.value);
      showToast('Copied UUIDs');
    } catch {
      showToast('Select and copy manually');
    }
  });

  // Unix Timestamp <-> ISO/Local Date
  const tsInput = document.getElementById('dev-ts-input');
  const tsNowBtn = document.getElementById('dev-ts-now');
  const tsUtcEl = document.getElementById('dev-ts-utc');
  const tsLocalEl = document.getElementById('dev-ts-local');

  function updateTimestamp() {
    const raw = tsInput.value.trim();
    if (!raw) return;
    let ms;
    if (/^-?\d+$/.test(raw)) {
      const n = Number(raw);
      ms = Math.abs(n) > 1e11 ? n : n * 1000;
    } else {
      ms = Date.parse(raw);
    }
    if (!Number.isFinite(ms)) {
      tsUtcEl.textContent = 'Invalid timestamp or date string';
      tsLocalEl.textContent = '—';
      return;
    }
    const d = new Date(ms);
    tsUtcEl.textContent = `${d.toISOString()}  (${Math.floor(ms / 1000)}s)`;
    tsLocalEl.textContent = d.toLocaleString();
  }

  tsInput.addEventListener('input', updateTimestamp);
  tsNowBtn.addEventListener('click', () => {
    tsInput.value = String(Math.floor(Date.now() / 1000));
    updateTimestamp();
  });

  computeTextHashes();
  makeUuids(5);
  tsInput.value = String(Math.floor(Date.now() / 1000));
  updateTimestamp();

  // =========================================================================
  // TAB 5: WCAG Color Contrast / HEX-RGB-HSL Converter & Cron Explainer
  // =========================================================================
  const fgPicker = document.getElementById('dev-color-fg');
  const bgPicker = document.getElementById('dev-color-bg');
  const fgHexIn = document.getElementById('dev-color-fg-hex');
  const bgHexIn = document.getElementById('dev-color-bg-hex');
  const colorPreview = document.getElementById('dev-color-preview');
  const contrastRatioEl = document.getElementById('dev-contrast-ratio');
  const wcagAaEl = document.getElementById('dev-wcag-aa');
  const wcagAaaEl = document.getElementById('dev-wcag-aaa');
  const colorFormatsEl = document.getElementById('dev-color-formats');

  function hexToRgb(hex) {
    const clean = (hex || '').trim().replace(/^#/, '');
    const full = clean.length === 3 ? clean.split('').map((c) => c + c).join('') : clean;
    if (!/^[0-9a-fA-F]{6}$/.test(full)) return null;
    return [parseInt(full.slice(0, 2), 16), parseInt(full.slice(2, 4), 16), parseInt(full.slice(4, 6), 16)];
  }

  function rgbToHsl(r, g, b) {
    const rn = r / 255;
    const gn = g / 255;
    const bn = b / 255;
    const max = Math.max(rn, gn, bn);
    const min = Math.min(rn, gn, bn);
    const l = (max + min) / 2;
    let h = 0;
    let s = 0;
    if (max !== min) {
      const d = max - min;
      s = l > 0.5 ? d / (2 - max - min) : d / (max + min);
      if (max === rn) h = ((gn - bn) / d + (gn < bn ? 6 : 0)) / 6;
      else if (max === gn) h = ((bn - rn) / d + 2) / 6;
      else h = ((rn - gn) / d + 4) / 6;
    }
    return [Math.round(h * 360), Math.round(s * 100), Math.round(l * 100)];
  }

  function relativeLuminance([r, g, b]) {
    const lin = [r, g, b].map((c) => {
      const v = c / 255;
      return v <= 0.03928 ? v / 12.92 : Math.pow((v + 0.055) / 1.055, 2.4);
    });
    return 0.2126 * lin[0] + 0.7152 * lin[1] + 0.0722 * lin[2];
  }

  function syncColorContrast() {
    if (!fgHexIn || !bgHexIn) return;
    const fgRgb = hexToRgb(fgHexIn.value);
    const bgRgb = hexToRgb(bgHexIn.value);
    if (!fgRgb || !bgRgb) return;

    const fgHex = `#${fgRgb.map((v) => v.toString(16).padStart(2, '0')).join('')}`;
    const bgHex = `#${bgRgb.map((v) => v.toString(16).padStart(2, '0')).join('')}`;
    if (fgPicker) fgPicker.value = fgHex;
    if (bgPicker) bgPicker.value = bgHex;

    const l1 = relativeLuminance(fgRgb);
    const l2 = relativeLuminance(bgRgb);
    const ratio = (Math.max(l1, l2) + 0.05) / (Math.min(l1, l2) + 0.05);

    if (colorPreview) {
      colorPreview.style.color = fgHex;
      colorPreview.style.background = bgHex;
    }
    if (contrastRatioEl) contrastRatioEl.textContent = `${ratio.toFixed(2)}:1`;

    if (wcagAaEl) {
      const passAa = ratio >= 4.5;
      wcagAaEl.textContent = passAa ? '✓ WCAG AA Pass' : ratio >= 3 ? 'AA Large Only' : '✕ WCAG AA Fail';
      wcagAaEl.className = `badge ${passAa ? 'badge-success' : 'badge-danger'}`;
    }
    if (wcagAaaEl) {
      const passAaa = ratio >= 7.0;
      wcagAaaEl.textContent = passAaa ? '✓ WCAG AAA Pass' : 'AAA < 7:1';
      wcagAaaEl.className = `badge ${passAaa ? 'badge-success' : 'badge-neutral'}`;
    }
    if (colorFormatsEl) {
      const [h, s, l] = rgbToHsl(...fgRgb);
      colorFormatsEl.textContent = `Text: ${fgHex.toUpperCase()} · rgb(${fgRgb.join(', ')}) · hsl(${h}°, ${s}%, ${l}%)`;
    }
  }

  if (fgPicker) {
    fgPicker.addEventListener('input', () => {
      fgHexIn.value = fgPicker.value;
      syncColorContrast();
    });
  }
  if (bgPicker) {
    bgPicker.addEventListener('input', () => {
      bgHexIn.value = bgPicker.value;
      syncColorContrast();
    });
  }
  if (fgHexIn) fgHexIn.addEventListener('input', syncColorContrast);
  if (bgHexIn) bgHexIn.addEventListener('input', syncColorContrast);
  syncColorContrast();

  // Cron Expression Explainer + Next 5 Runs
  const cronIn = document.getElementById('dev-cron-input');
  const cronDesc = document.getElementById('dev-cron-desc');
  const cronNext = document.getElementById('dev-cron-next');

  function parseCronField(field, min, max) {
    const out = new Set();
    for (const part of field.split(',')) {
      const [rangePart, stepStr] = part.split('/');
      const step = stepStr ? parseInt(stepStr, 10) : 1;
      if (!Number.isFinite(step) || step < 1) return null;
      let start = min;
      let end = max;
      if (rangePart !== '*') {
        if (rangePart.includes('-')) {
          const [a, b] = rangePart.split('-').map((n) => parseInt(n, 10));
          if (!Number.isFinite(a) || !Number.isFinite(b) || a < min || b > max || a > b) return null;
          start = a;
          end = b;
        } else {
          const v = parseInt(rangePart, 10);
          if (!Number.isFinite(v) || v < min || v > max) return null;
          start = v;
          end = stepStr ? max : v;
        }
      }
      for (let v = start; v <= end; v += step) out.add(v);
    }
    return out.size ? out : null;
  }

  function describeCron(expr) {
    const parts = expr.trim().split(/\s+/);
    if (parts.length !== 5) return null;
    const [minS, hrS, domS, monS, dowS] = parts;
    const mins = parseCronField(minS, 0, 59);
    const hrs = parseCronField(hrS, 0, 23);
    const doms = parseCronField(domS, 1, 31);
    const mons = parseCronField(monS, 1, 12);
    const dows = parseCronField(dowS, 0, 6);
    if (!mins || !hrs || !doms || !mons || !dows) return null;

    const days = ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'];
    const summaryParts = [];
    if (minS.startsWith('*/')) summaryParts.push(`Every ${minS.slice(2)} minutes`);
    else if (minS === '*' && hrS === '*') summaryParts.push('Every minute');
    else summaryParts.push(`At minute ${minS}${hrS !== '*' ? ` past hour ${hrS}` : ' of every hour'}`);

    if (domS !== '*') summaryParts.push(`on day-of-month ${domS}`);
    if (monS !== '*') summaryParts.push(`in month ${monS}`);
    if (dowS !== '*') {
      const named = Array.from(dows)
        .map((d) => days[d])
        .join(', ');
      summaryParts.push(`on ${named}`);
    }

    // Compute next 5 matching dates locally (fast minute scan, bounded)
    const runs = [];
    const cur = new Date();
    cur.setSeconds(0, 0);
    cur.setMinutes(cur.getMinutes() + 1);
    const maxSteps = 525600; // 1 year max scan
    for (let step = 0; step < maxSteps && runs.length < 5; step++) {
      if (
        mons.has(cur.getMonth() + 1) &&
        doms.has(cur.getDate()) &&
        dows.has(cur.getDay()) &&
        hrs.has(cur.getHours()) &&
        mins.has(cur.getMinutes())
      ) {
        runs.push(cur.toLocaleString());
      }
      cur.setMinutes(cur.getMinutes() + 1);
    }
    return { summary: summaryParts.join(' · '), runs };
  }

  function syncCron() {
    if (!cronIn || !cronDesc || !cronNext) return;
    const parsed = describeCron(cronIn.value);
    if (!parsed) {
      cronDesc.textContent = '✕ Invalid 5-field cron expression (min hour day month weekday)';
      cronDesc.className = 'badge badge-danger';
      cronNext.textContent = '—';
      return;
    }
    cronDesc.textContent = `✓ ${parsed.summary}`;
    cronDesc.className = 'badge badge-success';
    cronNext.textContent = parsed.runs.length ? parsed.runs.join('\n') : 'No upcoming runs in next 12 months';
  }

  if (cronIn) {
    cronIn.addEventListener('input', syncCron);
    syncCron();
  }
}
