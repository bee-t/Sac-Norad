// Native-App UX Enhancements for Sac-Norad — Local File Studio
// 1. Deep-linkable sub-tab URLs (#data-studio/latex) + Remember last active sub-tab
// 2. Pinned Favorite Studios (★) in Breadcrumb, Overview strip & Studio Rail + Copy Link
// 3. 1-Click "Try With Sample" local RAM-generated demos (PDF, PNG, WAV — zero eager CDN)
// 4. Expanded 1-Click Studio Chaining (OCR → LaTeX IDE / Markdown Studio)

import { showToast, ensurePdfLib, trackEvent } from './utils.js';
import { t } from './i18n.js?v=118';

const STORAGE_PINS = 'sac-norad-pinned-v1';
const STORAGE_LAST_TABS = 'sac-norad-last-tabs-v1';
const STORAGE_HERO_SEEN = 'sac-norad-hero-seen';
const HERO_AUTO_HIDE_MS = 5500;

export const SUBTAB_MAPS = {
  'pdf-studio': {
    org: 'pdf-tab-org',
    inspect: 'pdf-tab-inspect',
    stamp: 'pdf-tab-stamp',
    layout: 'pdf-tab-layout',
    office: 'pdf-tab-office',
  },
  'image-optimizer': {
    opt: 'img-tab-opt',
    fx: 'img-tab-fx',
    mock: 'img-tab-mock',
    stitch: 'img-tab-stitch',
    inspect: 'img-tab-inspect',
  },
  'audio-studio': {
    trim: 'aud-tab-trim',
    fx: 'aud-tab-fx',
    synth: 'aud-tab-synth',
    video: 'aud-tab-video',
  },
  'qr-studio': {
    qr: 'util-tab-qr',
    code: 'util-tab-code',
    unit: 'util-tab-unit',
    fin: 'util-tab-fin',
    time: 'util-tab-time',
  },
  'compress-studio': {
    pdf: 'comp-tab-pdf',
    zip: 'comp-tab-zip',
    unzip: 'comp-tab-unzip',
  },
  'file-vault': {
    lock: 'vault-tab-lock',
    unlock: 'vault-tab-unlock',
    encrypt: 'vault-tab-lock',
    decrypt: 'vault-tab-unlock',
  },
  'data-studio': {
    json: 'data-tab-json',
    csv: 'data-tab-csv',
    diff: 'data-tab-diff',
    md: 'data-tab-md',
    latex: 'data-tab-latex',
    diagram: 'data-tab-diagram',
  },
  'dev-studio': {
    codec: 'dev-tab-codec',
    jwt: 'dev-tab-jwt',
    regex: 'dev-tab-regex',
    hash: 'dev-tab-hash',
    http: 'dev-tab-http',
    code: 'dev-tab-code',
    text: 'dev-tab-text',
    net: 'dev-tab-net',
    color: 'dev-tab-color',
    git: 'dev-tab-git',
    play: 'dev-tab-play',
    assets: 'dev-tab-assets',
  },
};

const STUDIO_LABELS = {
  'images-to-pdf': 'Images to PDF',
  'pdf-studio': 'PDF Studio',
  'compress-studio': 'Compress Studio',
  'pdf-sign': 'PDF Sign & Stamp',
  'pdf-reader': 'PDF Reader',
  'invoice-studio': 'Invoice & Business Docs',
  'redact-studio': 'Redact Studio',
  'file-vault': 'File Vault',
  'image-optimizer': 'Image Studio',
  'audio-studio': 'Audio & Video Lab',
  'screen-recorder': 'Screen & Webcam',
  'ocr-studio': 'OCR Studio',
  'qr-studio': 'QR, Barcodes & Calc',
  'data-studio': 'Data Studio',
  'dev-studio': 'Dev Studio',
  whiteboard: 'Whiteboard',
  'map-3d': '3D Map Print',
};

function isTestSandbox() {
  return window.location.search.includes('testRun=');
}

export function parseRouteHash(rawHash) {
  const clean = String(rawHash || '').replace(/^#/, '').split('?')[0].trim();
  if (!clean) return { route: 'overview', subTab: null };
  const [routePart, subPart] = clean.split('/');
  const route = (routePart || 'overview').toLowerCase();
  const subTab = subPart ? subPart.toLowerCase() : null;
  return { route, subTab };
}

export function resolveSubTabButton(route, subSlug) {
  if (!route || !subSlug) return null;
  const map = SUBTAB_MAPS[route];
  if (!map) return null;
  const btnId = map[subSlug];
  if (!btnId) return null;
  return document.getElementById(btnId);
}

export function getSavedSubTab(route) {
  if (isTestSandbox() || !SUBTAB_MAPS[route]) return null;
  try {
    const raw = JSON.parse(localStorage.getItem(STORAGE_LAST_TABS) || '{}');
    const slug = raw && typeof raw === 'object' ? raw[route] : null;
    return slug && SUBTAB_MAPS[route][slug] ? slug : null;
  } catch {
    return null;
  }
}

function saveSubTab(route, slug) {
  if (isTestSandbox() || !SUBTAB_MAPS[route] || !SUBTAB_MAPS[route][slug]) return;
  try {
    const raw = JSON.parse(localStorage.getItem(STORAGE_LAST_TABS) || '{}');
    const next = raw && typeof raw === 'object' ? raw : {};
    next[route] = slug;
    localStorage.setItem(STORAGE_LAST_TABS, JSON.stringify(next));
  } catch {
    // ignore storage quota errors
  }
}

// =========================================================================
// 1. Deep-Link Sub-Tab URL Sync
// =========================================================================
function initDeepLinkSubTabs() {
  Object.entries(SUBTAB_MAPS).forEach(([route, map]) => {
    const slugs = Object.keys(map);
    const defaultSlug = slugs[0];
    Object.entries(map).forEach(([slug, btnId]) => {
      const btn = document.getElementById(btnId);
      if (!btn || btn.dataset.uxDeepBound) return;
      btn.dataset.uxDeepBound = '1';
      btn.addEventListener('click', () => {
        saveSubTab(route, slug);
        const viewEl = document.getElementById(`view-${route}`);
        if (!viewEl?.classList.contains('active')) return;
        const nextHash = slug === defaultSlug ? `#${route}` : `#${route}/${slug}`;
        if (window.location.hash !== nextHash) {
          try {
            history.replaceState(null, '', nextHash);
          } catch {
            // ignore in restricted contexts
          }
        }
      });
    });
  });
}

// =========================================================================
// 2. Pinned Favorite Studios (★) + Breadcrumb Copy Link
// =========================================================================
function loadPins() {
  try {
    const raw = JSON.parse(localStorage.getItem(STORAGE_PINS) || '[]');
    if (!Array.isArray(raw)) return [];
    return raw.filter((r) => Boolean(STUDIO_LABELS[r])).slice(0, 8);
  } catch {
    return [];
  }
}

function savePins(pins) {
  try {
    localStorage.setItem(STORAGE_PINS, JSON.stringify(pins));
  } catch {
    // ignore
  }
}

function initPinnedAndCopyLink() {
  let pins = isTestSandbox() ? [] : loadPins();

  // Mount Overview Pinned strip right above #studio-tools
  const studioTools = document.getElementById('studio-tools');
  let overviewPinnedEl = document.getElementById('overview-pinned');
  if (!overviewPinnedEl && studioTools && studioTools.parentElement) {
    overviewPinnedEl = document.createElement('section');
    overviewPinnedEl.id = 'overview-pinned';
    overviewPinnedEl.className = 'overview-pinned hidden';
    overviewPinnedEl.setAttribute('aria-label', 'Pinned Studios');
    studioTools.parentElement.insertBefore(overviewPinnedEl, studioTools);
  }

  // Mount Studio Rail Pinned wrap right above #rail-recent-wrap
  const railRecentWrap = document.getElementById('rail-recent-wrap');
  let railPinnedWrap = document.getElementById('rail-pinned-wrap');
  let railPinnedList = document.getElementById('rail-pinned-list');
  if (!railPinnedWrap && railRecentWrap && railRecentWrap.parentElement) {
    railPinnedWrap = document.createElement('div');
    railPinnedWrap.id = 'rail-pinned-wrap';
    railPinnedWrap.className = 'rail-recent-wrap rail-pinned-wrap hidden';
    railPinnedWrap.innerHTML = `
      <div class="rail-section-label">★ Pinned</div>
      <div id="rail-pinned-list" class="rail-recent-list"></div>
    `;
    railRecentWrap.parentElement.insertBefore(railPinnedWrap, railRecentWrap);
    railPinnedList = document.getElementById('rail-pinned-list');
  }

  function renderPins() {
    // Update breadcrumb pin buttons
    document.querySelectorAll('.crumb-pin-btn[data-pin-route]').forEach((btn) => {
      const route = btn.dataset.pinRoute;
      const isPinned = pins.includes(route);
      btn.classList.toggle('pinned', isPinned);
      btn.setAttribute('aria-pressed', String(isPinned));
      btn.innerHTML = isPinned
        ? '<span aria-hidden="true">★</span><span>Pinned</span>'
        : '<span aria-hidden="true">☆</span><span>Pin</span>';
      btn.title = isPinned ? 'Remove from Pinned Studios' : 'Pin this studio to Overview & Sidebar';
    });

    // Update Overview Pinned Strip
    if (overviewPinnedEl) {
      overviewPinnedEl.classList.toggle('hidden', pins.length === 0);
      overviewPinnedEl.innerHTML = '';
      if (pins.length) {
        const head = document.createElement('div');
        head.className = 'overview-pinned-head';
        head.innerHTML = '<span class="overview-pinned-label">★ Pinned</span>';

        const chips = document.createElement('div');
        chips.className = 'overview-pinned-list';

        pins.forEach((route) => {
          const wrap = document.createElement('div');
          wrap.className = 'overview-pin-pill';

          const goBtn = document.createElement('button');
          goBtn.type = 'button';
          goBtn.className = 'overview-pin-go';
          goBtn.dataset.route = route;
          goBtn.textContent = STUDIO_LABELS[route] || route;

          const rmBtn = document.createElement('button');
          rmBtn.type = 'button';
          rmBtn.className = 'overview-pin-rm';
          rmBtn.setAttribute('aria-label', `Unpin ${STUDIO_LABELS[route] || route}`);
          rmBtn.textContent = '×';
          rmBtn.addEventListener('click', (e) => {
            e.stopPropagation();
            togglePin(route);
          });

          wrap.appendChild(goBtn);
          wrap.appendChild(rmBtn);
          chips.appendChild(wrap);
        });

        overviewPinnedEl.appendChild(head);
        overviewPinnedEl.appendChild(chips);
      }
    }

    // Update Studio Rail Pinned section
    if (railPinnedWrap && railPinnedList) {
      railPinnedWrap.classList.toggle('hidden', pins.length === 0);
      railPinnedList.innerHTML = '';
      pins.forEach((route) => {
        const chip = document.createElement('button');
        chip.type = 'button';
        chip.className = 'rail-recent-chip rail-pin-chip';
        chip.dataset.route = route;
        chip.textContent = `★ ${STUDIO_LABELS[route] || route}`;
        railPinnedList.appendChild(chip);
      });
    }
  }

  function togglePin(route) {
    if (!STUDIO_LABELS[route]) return;
    if (pins.includes(route)) {
      pins = pins.filter((r) => r !== route);
      showToast(`Unpinned ${STUDIO_LABELS[route]}`);
    } else {
      pins = [route, ...pins].slice(0, 8);
      showToast(`★ Pinned ${STUDIO_LABELS[route]} to Overview`);
    }
    if (!isTestSandbox()) savePins(pins);
    renderPins();
    trackEvent('studio_pin_toggle', { route, pinned: pins.includes(route) });
  }

  // Enhance every studio breadcrumb bar with Pin + Copy Link actions
  document.querySelectorAll('section.view').forEach((sec) => {
    const route = sec.id.replace(/^view-/, '');
    if (!STUDIO_LABELS[route]) return;
    const crumb = sec.querySelector('.studio-crumb');
    if (!crumb || crumb.querySelector('.crumb-actions')) return;

    const actions = document.createElement('div');
    actions.className = 'crumb-actions';

    const copyBtn = document.createElement('button');
    copyBtn.type = 'button';
    copyBtn.className = 'crumb-pill-btn crumb-copy-btn';
    copyBtn.title = 'Copy direct link to this studio & active tab';
    copyBtn.innerHTML = '<span aria-hidden="true">🔗</span><span>Copy Link</span>';
    copyBtn.addEventListener('click', async () => {
      const url = window.location.href;
      try {
        await navigator.clipboard.writeText(url);
        const orig = copyBtn.innerHTML;
        copyBtn.innerHTML = '<span aria-hidden="true">✓</span><span>Copied</span>';
        showToast('Copied studio link to clipboard');
        setTimeout(() => {
          copyBtn.innerHTML = orig;
        }, 1600);
      } catch {
        showToast(`Link: ${window.location.hash || `#${route}`}`);
      }
    });

    const pinBtn = document.createElement('button');
    pinBtn.type = 'button';
    pinBtn.className = 'crumb-pill-btn crumb-pin-btn';
    pinBtn.dataset.pinRoute = route;
    pinBtn.addEventListener('click', () => togglePin(route));

    actions.appendChild(copyBtn);
    actions.appendChild(pinBtn);

    // Shared Full-Width toggle on all wide multi-pane & canvas studios
    const WIDE_STUDIOS = {
      'data-studio': { id: 'data-width-toggle', key: 'sac-norad-latex-fullwidth-v1', cls: 'lx-fullwidth' },
      'dev-studio': { id: 'dev-width-toggle', key: 'sac-norad-dev-fullwidth-v1', cls: 'studio-fullwidth' },
      whiteboard: { id: 'wb-width-toggle', key: 'sac-norad-wb-fullwidth-v1', cls: 'studio-fullwidth' },
      'map-3d': { id: 'm3d-width-toggle', key: 'sac-norad-m3d-fullwidth-v1', cls: 'studio-fullwidth' },
      'qr-studio': { id: 'qr-width-toggle', key: 'sac-norad-qr-fullwidth-v1', cls: 'studio-fullwidth' },
      'pdf-studio': { id: 'pdf-width-toggle', key: 'sac-norad-pdf-fullwidth-v1', cls: 'studio-fullwidth' },
      'pdf-reader': { id: 'reader-width-toggle', key: 'sac-norad-reader-fullwidth-v1', cls: 'studio-fullwidth' },
      'invoice-studio': { id: 'inv-width-toggle', key: 'sac-norad-inv-fullwidth-v1', cls: 'studio-fullwidth' },
      'image-optimizer': { id: 'img-width-toggle', key: 'sac-norad-img-fullwidth-v1', cls: 'studio-fullwidth' },
    };
    const wideCfg = WIDE_STUDIOS[route];
    if (wideCfg) {
      const widthBtn = document.createElement('button');
      widthBtn.type = 'button';
      widthBtn.id = wideCfg.id;
      widthBtn.className = 'crumb-pill-btn crumb-width-btn';
      const syncCrumbWidth = (wide) => {
        widthBtn.classList.toggle('active', wide);
        widthBtn.setAttribute('aria-pressed', String(wide));
        widthBtn.innerHTML = wide
          ? '<span aria-hidden="true">⇥</span><span>Standard</span>'
          : '<span aria-hidden="true">↔</span><span>Full Width</span>';
        widthBtn.title = wide ? 'Return studio to standard width' : 'Expand studio to full screen width';
      };
      if (!isTestSandbox() && route !== 'data-studio') {
        try {
          if (localStorage.getItem(wideCfg.key) === '1') sec.classList.add(wideCfg.cls);
        } catch {}
      }
      syncCrumbWidth(sec.classList.contains(wideCfg.cls));
      if (route === 'data-studio') {
        window.addEventListener('sac-norad:data-width', (e) => syncCrumbWidth(Boolean(e.detail?.wide)));
      }
      widthBtn.addEventListener('click', () => {
        const next = !sec.classList.contains(wideCfg.cls);
        sec.classList.toggle(wideCfg.cls, next);
        syncCrumbWidth(next);
        if (!isTestSandbox()) {
          try { localStorage.setItem(wideCfg.key, next ? '1' : '0'); } catch {}
        }
        if (route === 'data-studio') {
          window.dispatchEvent(new CustomEvent('sac-norad:data-width', { detail: { wide: next } }));
        }
        showToast(next ? `Expanded ${STUDIO_LABELS[route]} to full width` : 'Restored standard width');
        trackEvent('studio_width_toggle', { route, wide: next });
      });
      actions.appendChild(widthBtn);
    }

    crumb.appendChild(actions);
  });

  renderPins();
}

// =========================================================================
// 3. 1-Click "Try With Sample" Local Demo Pills (Zero Eager CDN!)
// =========================================================================
async function makeSamplePdfFile() {
  const { PDFDocument, StandardFonts, rgb } = await ensurePdfLib();
  const doc = await PDFDocument.create();
  doc.setTitle('Sac-Norad Local Sample Report');
  doc.setAuthor('Sac-Norad — Local File Studio');
  doc.setCreator('sac-norad.net (100% Browser-Local)');

  const bold = await doc.embedFont(StandardFonts.HelveticaBold);
  const regular = await doc.embedFont(StandardFonts.Helvetica);

  const pagesMeta = [
    {
      title: 'Sac-Norad Local Sample Document',
      sub: 'Page 1 of 3 · Executive Summary (Synthesized Locally in Browser RAM)',
      lines: [
        'This sample PDF was generated directly inside your browser memory in <15ms.',
        'Zero network uploads, zero cloud servers, and zero external dependencies.',
        '',
        'What you can test right now:',
        '  • Reorder, rotate, split, compare, or extract pages in PDF Studio',
        '  • Compress or inspect PDF metadata and embedded fonts',
        '  • Permanently redact sensitive fields in Redact Studio',
        '  • Add handwritten signatures, watermarks, or Bates numbering',
      ],
    },
    {
      title: 'Quarterly Privacy & Performance Metrics',
      sub: 'Page 2 of 3 · Sample Table & Notes',
      lines: [
        'Metric                        Local Browser       Cloud Upload Tool',
        '----------------------------------------------------------------------',
        'Files Uploaded                0 Bytes             100% of Document',
        'Offline PWA Support           Full (Service Wk)   Requires Internet',
        'Processing Latency            Instant (RAM)       Upload + Queue',
        'Account / Paywall             Never Required      Often Required',
        '',
        'Reference ID: SN-DEMO-2026-042   |   Contact: demo@example.invalid',
      ],
    },
    {
      title: 'Appendix & Sign-Off Sheet',
      sub: 'Page 3 of 3 · Signature & Verification Block',
      lines: [
        'Use this final page to try adding a drawn signature, date stamp,',
        'custom watermark, or black redaction box over the sample reference code.',
        '',
        'Confidential Demo Token: SAC-NORAD-LOCAL-8842-DEMO',
        '',
        'Approved By: _______________________________   Date: 2026-12-06',
      ],
    },
  ];

  pagesMeta.forEach((p, idx) => {
    const page = doc.addPage([595.28, 841.89]);
    const { width, height } = page.getSize();
    // Top Apple Blue accent bar
    page.drawRectangle({ x: 0, y: height - 8, width, height: 8, color: rgb(0, 0.443, 0.89) });
    // Soft header band
    page.drawRectangle({ x: 48, y: height - 118, width: width - 96, height: 76, color: rgb(0.95, 0.965, 0.99) });
    page.drawText(p.title, { x: 64, y: height - 78, size: 19, font: bold, color: rgb(0.08, 0.08, 0.1) });
    page.drawText(p.sub, { x: 64, y: height - 100, size: 10.5, font: regular, color: rgb(0.32, 0.36, 0.44) });

    let y = height - 160;
    p.lines.forEach((line) => {
      if (line) {
        page.drawText(line, { x: 56, y, size: 11.5, font: regular, color: rgb(0.14, 0.15, 0.18) });
      }
      y -= 22;
    });

    page.drawText(`Sac-Norad Local Demo · Page ${idx + 1} / 3`, {
      x: 56,
      y: 36,
      size: 9,
      font: regular,
      color: rgb(0.45, 0.47, 0.52),
    });
  });

  const bytes = await doc.save();
  return new File([bytes], 'sac-norad-sample-3pages.pdf', { type: 'application/pdf' });
}

async function makeSampleImageFile() {
  const canvas = document.createElement('canvas');
  canvas.width = 960;
  canvas.height = 600;
  const ctx = canvas.getContext('2d');

  // Crisp light card background so both Image Studio & OCR Studio read it clearly
  ctx.fillStyle = '#ffffff';
  ctx.fillRect(0, 0, 960, 600);

  // Top Apple Blue banner
  const grad = ctx.createLinearGradient(0, 0, 960, 140);
  grad.addColorStop(0, '#0071e3');
  grad.addColorStop(1, '#5856d6');
  ctx.fillStyle = grad;
  ctx.fillRect(0, 0, 960, 130);

  ctx.fillStyle = '#ffffff';
  ctx.font = 'bold 42px system-ui, -apple-system, sans-serif';
  ctx.fillText('SAC-NORAD LOCAL DEMO', 56, 78);

  // High-contrast body text for crisp OCR & image filters
  ctx.fillStyle = '#111827';
  ctx.font = 'bold 34px system-ui, -apple-system, sans-serif';
  ctx.fillText('100% Browser-Native File Studio', 56, 215);

  ctx.fillStyle = '#1f2937';
  ctx.font = '24px system-ui, -apple-system, sans-serif';
  ctx.fillText('• Private by Design: Zero bytes leave your device.', 56, 275);
  ctx.fillText('• Try compressing, cropping, filtering, or running OCR.', 56, 322);
  ctx.fillText('• Sample Code: SN-2026-LOCAL-OK', 56, 369);

  // Color calibration swatches for Image Studio filter previews
  const swatches = ['#0071e3', '#34c759', '#ff9500', '#ff3b30', '#af52de', '#1d1d1f'];
  swatches.forEach((col, i) => {
    ctx.fillStyle = col;
    ctx.beginPath();
    ctx.roundRect(56 + i * 142, 430, 120, 96, 16);
    ctx.fill();
  });

  const blob = await new Promise((resolve) => canvas.toBlob(resolve, 'image/png'));
  return new File([blob], 'sac-norad-sample-card.png', { type: 'image/png' });
}

function makeSampleAudioFile() {
  const sampleRate = 44100;
  const durationSec = 2.4;
  const numSamples = Math.floor(sampleRate * durationSec);
  const numChannels = 2;
  const bytesPerSample = 2;
  const dataSize = numSamples * numChannels * bytesPerSample;
  const buffer = new ArrayBuffer(44 + dataSize);
  const view = new DataView(buffer);

  const writeStr = (off, str) => {
    for (let i = 0; i < str.length; i += 1) view.setUint8(off + i, str.charCodeAt(i));
  };

  writeStr(0, 'RIFF');
  view.setUint32(4, 36 + dataSize, true);
  writeStr(8, 'WAVE');
  writeStr(12, 'fmt ');
  view.setUint32(16, 16, true);
  view.setUint16(20, 1, true); // PCM
  view.setUint16(22, numChannels, true);
  view.setUint32(24, sampleRate, true);
  view.setUint32(28, sampleRate * numChannels * bytesPerSample, true);
  view.setUint16(32, numChannels * bytesPerSample, true);
  view.setUint16(34, 16, true);
  writeStr(36, 'data');
  view.setUint32(40, dataSize, true);

  let offset = 44;
  for (let i = 0; i < numSamples; i += 1) {
    const t = i / sampleRate;
    const secondHalf = t >= 1.2;
    const freqs = secondHalf ? [392.0, 493.88, 587.33] : [261.63, 329.63, 392.0]; // C major -> G major
    const localT = secondHalf ? t - 1.2 : t;
    const env = Math.min(1, localT / 0.04) * Math.exp(-localT * 1.45);
    let sample = 0;
    freqs.forEach((f) => {
      sample += Math.sin(2 * Math.PI * f * t);
    });
    const clamped = Math.max(-1, Math.min(1, (sample / freqs.length) * env * 0.65));
    const int16 = Math.round(clamped * 32767);
    view.setInt16(offset, int16, true);
    view.setInt16(offset + 2, int16, true);
    offset += 4;
  }

  return new File([buffer], 'sac-norad-sample-chord.wav', { type: 'audio/wav' });
}

function feedFileToInput(inputEl, file) {
  if (!inputEl || !file) return false;
  const dt = new DataTransfer();
  dt.items.add(file);
  inputEl.files = dt.files;
  inputEl.dispatchEvent(new Event('change', { bubbles: true }));
  return true;
}

function initSampleDemos() {
  const targets = [
    { zoneId: 'pdfstudio-dropzone', inputId: 'pdfstudio-input', kind: 'pdf', label: 'Try with sample 3-page PDF' },
    { zoneId: 'reader-dropzone', inputId: 'reader-input', kind: 'pdf', label: 'Try with sample 3-page PDF' },
    { zoneId: 'comp-pdf-dropzone', inputId: 'comp-pdf-input', kind: 'pdf', label: 'Try with sample 3-page PDF' },
    { zoneId: 'redact-dropzone', inputId: 'redact-input', kind: 'pdf', label: 'Try with sample 3-page PDF' },
    { zoneId: 'sign-dropzone', inputId: 'sign-input', kind: 'pdf', label: 'Try with sample 3-page PDF' },
    { zoneId: 'opt-dropzone', inputId: 'opt-input', kind: 'image', label: 'Try with sample PNG image' },
    { zoneId: 'imgpdf-dropzone', inputId: 'imgpdf-input', kind: 'image', label: 'Try with sample PNG image' },
    { zoneId: 'ocr-dropzone', inputId: 'ocr-input', kind: 'image', label: 'Try with sample OCR card' },
    { zoneId: 'audio-dropzone', inputId: 'audio-input', kind: 'audio', label: 'Try with sample WAV chord' },
  ];

  targets.forEach(({ zoneId, inputId, kind, label }) => {
    const zone = document.getElementById(zoneId);
    const input = document.getElementById(inputId);
    if (!zone || !input || zone.querySelector('.sample-demo-btn')) return;

    const btn = document.createElement('button');
    btn.type = 'button';
    btn.className = 'sample-demo-btn';
    btn.dataset.sampleKind = kind;
    btn.innerHTML = `<span aria-hidden="true">✦</span><span>${label}</span>`;

    btn.addEventListener('click', async (e) => {
      e.preventDefault();
      e.stopPropagation();
      if (btn.disabled) return;
      const prevHtml = btn.innerHTML;
      btn.disabled = true;
      btn.innerHTML = '<span aria-hidden="true">…</span><span>Generating locally…</span>';
      try {
        let file;
        if (kind === 'pdf') file = await makeSamplePdfFile();
        else if (kind === 'image') file = await makeSampleImageFile();
        else file = makeSampleAudioFile();

        feedFileToInput(input, file);
        showToast(`Loaded local sample (${file.name})`);
        trackEvent('sample_demo_load', { zoneId, kind });
      } catch (err) {
        console.error(err);
        showToast('Could not generate sample file');
      } finally {
        btn.disabled = false;
        btn.innerHTML = prevHtml;
      }
    });

    // Prevent Enter/Space on the button from bubbling to the dropzone's click handler
    btn.addEventListener('keydown', (e) => e.stopPropagation());
    zone.appendChild(btn);
  });
}

// =========================================================================
// 4. Expanded 1-Click Studio Chaining (OCR → LaTeX IDE / Markdown Studio)
// =========================================================================
function escapeLatexPlain(text) {
  return String(text || '')
    .replace(/\\/g, '\\textbackslash{}')
    .replace(/([%&#_$])/g, '\\$1')
    .replace(/~/g, '\\textasciitilde{}')
    .replace(/\^/g, '\\textasciicircum{}');
}

function initExtraChaining(navigate) {
  const ocrOut = document.getElementById('ocr-output');
  const ocrPdfBtn = document.getElementById('ocr-pdf-btn');
  const ocrCopyBtn = document.getElementById('ocr-copy-btn');
  if (!ocrOut || !ocrPdfBtn || document.getElementById('ocr-chain-latex')) return;

  const btnGroup = ocrPdfBtn.parentElement;
  if (!btnGroup) return;

  const toLatexBtn = document.createElement('button');
  toLatexBtn.type = 'button';
  toLatexBtn.id = 'ocr-chain-latex';
  toLatexBtn.className = 'btn btn-secondary btn-sm';
  toLatexBtn.textContent = '→ LaTeX IDE';
  toLatexBtn.title = 'Send extracted text straight to the LaTeX IDE';
  toLatexBtn.disabled = !ocrOut.value.trim();

  const toMdBtn = document.createElement('button');
  toMdBtn.type = 'button';
  toMdBtn.id = 'ocr-chain-md';
  toMdBtn.className = 'btn btn-secondary btn-sm';
  toMdBtn.textContent = '→ Markdown';
  toMdBtn.title = 'Send extracted text straight to Markdown Studio';
  toMdBtn.disabled = !ocrOut.value.trim();

  btnGroup.appendChild(toLatexBtn);
  btnGroup.appendChild(toMdBtn);

  function syncButtons() {
    const empty = !ocrOut.value.trim();
    toLatexBtn.disabled = empty;
    toMdBtn.disabled = empty;
  }

  ocrOut.addEventListener('input', syncButtons);
  ocrOut.addEventListener('change', syncButtons);

  // Observe ocrCopyBtn disabled changes (OCR finishes programmatically without firing input)
  if (ocrCopyBtn && typeof MutationObserver !== 'undefined') {
    const mo = new MutationObserver(syncButtons);
    mo.observe(ocrCopyBtn, { attributes: true, attributeFilter: ['disabled'] });
  }

  toLatexBtn.addEventListener('click', () => {
    const raw = ocrOut.value.trim();
    if (!raw) return;
    const escaped = raw
      .split(/\n{2,}/)
      .map((para) => escapeLatexPlain(para.trim()))
      .filter(Boolean)
      .join('\n\n');
    const latexDoc = `\\section{Scanned Document}\n\n${escaped}\n`;
    navigate('data-studio', true, 'latex');
    const target = document.getElementById('data-latex-input');
    if (target) {
      target.value = latexDoc;
      target.dispatchEvent(new Event('input', { bubbles: true }));
    }
    showToast('Opened OCR text in LaTeX IDE');
    trackEvent('tool_chain', { from: 'ocr-studio', to: 'data-studio/latex' });
  });

  toMdBtn.addEventListener('click', () => {
    const raw = ocrOut.value.trim();
    if (!raw) return;
    const mdDoc = `# Scanned Document\n\n${raw}\n`;
    navigate('data-studio', true, 'md');
    const target = document.getElementById('data-md-input');
    if (target) {
      target.value = mdDoc;
      target.dispatchEvent(new Event('input', { bubbles: true }));
    }
    showToast('Opened OCR text in Markdown Studio');
    trackEvent('tool_chain', { from: 'ocr-studio', to: 'data-studio/md' });
  });
}

// =========================================================================
// 5. Privacy Proof Modal: Local Storage Inspector + 2-Tap "Clear Local Data"
// =========================================================================
function initPrivacyStorageWipe() {
  const modal = document.getElementById('privacy-modal');
  const grid = modal?.querySelector('.privacy-proof-grid');
  if (!modal || !grid || document.getElementById('privacy-storage-row')) return;

  const row = document.createElement('div');
  row.id = 'privacy-storage-row';
  row.className = 'privacy-proof-row';
  row.innerHTML = `
    <div>
      <div class="privacy-proof-label">Local Drafts &amp; Preferences</div>
      <div class="privacy-proof-sub" id="privacy-storage-sub">0 B saved in this browser (shared PC? wipe in 1 click)</div>
    </div>
    <button type="button" id="privacy-wipe-btn" class="btn btn-secondary btn-sm">Clear Local Data</button>
  `;
  grid.appendChild(row);

  const subEl = document.getElementById('privacy-storage-sub');
  const wipeBtn = document.getElementById('privacy-wipe-btn');
  let armed = false;
  let armTimer = null;

  function measureLocalKeys() {
    let bytes = 0;
    let count = 0;
    try {
      for (let i = 0; i < localStorage.length; i++) {
        const k = localStorage.key(i);
        if (!k || (!k.startsWith('sac-norad-') && !k.startsWith('folio-'))) continue;
        if (k === 'sac-norad-theme' || k === 'folio-theme') continue;
        const v = localStorage.getItem(k) || '';
        bytes += (k.length + v.length) * 2;
        count++;
      }
    } catch {
      // ignore
    }
    return { bytes, count };
  }

  function syncStorageUi() {
    const { bytes, count } = measureLocalKeys();
    const pretty = bytes < 1024 ? `${bytes} B` : `${(bytes / 1024).toFixed(1)} KB`;
    if (subEl) {
      subEl.textContent = count
        ? `${pretty} across ${count} local item${count === 1 ? '' : 's'} (drafts, pins, flashcards, CV)`
        : '0 B saved — clean local browser session';
    }
    if (wipeBtn) {
      armed = false;
      clearTimeout(armTimer);
      wipeBtn.disabled = count === 0;
      wipeBtn.textContent = count === 0 ? 'Clean ✓' : 'Clear Local Data';
      wipeBtn.classList.remove('btn-danger-soft');
    }
  }

  wipeBtn?.addEventListener('click', () => {
    if (!armed) {
      armed = true;
      wipeBtn.textContent = 'Click again to wipe';
      wipeBtn.classList.add('btn-danger-soft');
      armTimer = setTimeout(syncStorageUi, 3500);
      return;
    }
    clearTimeout(armTimer);
    try {
      const toRemove = [];
      for (let i = 0; i < localStorage.length; i++) {
        const k = localStorage.key(i);
        if (!k || (!k.startsWith('sac-norad-') && !k.startsWith('folio-'))) continue;
        if (k === 'sac-norad-theme' || k === 'folio-theme') continue;
        toRemove.push(k);
      }
      toRemove.forEach((k) => localStorage.removeItem(k));
    } catch {}
    syncStorageUi();
    showToast('Cleared all local drafts, pins & history from this browser');
    trackEvent('privacy_wipe_local_data');
  });

  // Refresh storage counter whenever the Privacy Proof modal opens
  ['privacy-pill', 'footer-privacy-btn', 'contact-open-privacy'].forEach((id) => {
    document.getElementById(id)?.addEventListener('click', () => setTimeout(syncStorageUi, 10));
  });
  syncStorageUi();
}

// =========================================================================
// 6. Calm 1-Click Privacy Workflow Recipes Bar on Overview
// =========================================================================
function initOverviewRecipes(navigate) {
  const whatsNew = document.getElementById('whats-new');
  if (!whatsNew || document.getElementById('overview-recipes')) return;

  const recipes = [
    {
      id: 'safe-id',
      icon: '🛡',
      title: 'Safe ID Share',
      sub: 'Redact → Compress <2 MB',
      run: () => {
        navigate('redact-studio');
        showToast('Recipe: 1) Redact sensitive info → 2) Click "Compress Under 2 MB →"');
      },
    },
    {
      id: 'sign-lock',
      icon: '🔐',
      title: 'Sign & Lock Contract',
      sub: 'Fill & Sign → AES-256 Vault',
      run: () => {
        navigate('pdf-sign');
        showToast('Recipe: 1) Click-to-fill & sign PDF → 2) Click "Encrypt in Vault (AES-256) →"');
      },
    },
    {
      id: 'photo-latex',
      icon: '📷',
      title: 'Scan → LaTeX Notes',
      sub: 'OCR → 1-Click LaTeX IDE',
      run: () => {
        navigate('ocr-studio');
        showToast('Recipe: 1) Extract text locally → 2) Click "→ LaTeX IDE"');
      },
    },
    {
      id: 'diagram-latex',
      icon: '◈',
      title: 'Diagram → LaTeX Figure',
      sub: 'Flowchart → SVG / .tex',
      run: () => {
        navigate('data-studio', true, 'diagram');
        showToast('Recipe: 1) Pick a diagram template → 2) Click "→ Insert in LaTeX IDE"');
      },
    },
  ];

  const shelf = document.getElementById('overview-shelf');
  const bar = document.createElement('section');
  bar.id = 'overview-recipes';
  bar.className = shelf ? 'overview-recipes shelf-pane' : 'overview-recipes';
  bar.setAttribute('role', shelf ? 'tabpanel' : 'region');
  bar.setAttribute('aria-label', '1-Click Privacy Workflow Recipes');
  bar.innerHTML = shelf
    ? '<div class="overview-recipes-row"></div>'
    : `
    <div class="overview-recipes-head">
      <span class="whats-new-pill">Workflow Recipes</span>
      <span class="whats-new-sub">Chain studios locally in 1 click</span>
    </div>
    <div class="overview-recipes-row"></div>
  `;

  const row = bar.querySelector('.overview-recipes-row');
  recipes.forEach((r) => {
    const btn = document.createElement('button');
    btn.type = 'button';
    btn.className = 'recipe-pill-btn';
    btn.dataset.recipe = r.id;
    btn.innerHTML = `<span class="recipe-ico" aria-hidden="true">${r.icon}</span><span class="recipe-txt"><strong>${r.title}</strong><span>${r.sub}</span></span>`;
    btn.addEventListener('click', () => {
      r.run();
      trackEvent('workflow_recipe_launch', { recipe: r.id });
    });
    row.appendChild(btn);
  });

  if (shelf) {
    shelf.appendChild(bar);
    const tabs = Array.from(shelf.querySelectorAll('.overview-shelf-tab[data-shelf-tab]'));
    const subEl = document.getElementById('overview-shelf-sub');
    tabs.forEach((tab) => {
      tab.addEventListener('click', () => {
        const target = tab.dataset.shelfTab;
        tabs.forEach((btn) => {
          const on = btn === tab;
          btn.classList.toggle('active', on);
          btn.setAttribute('aria-selected', on ? 'true' : 'false');
        });
        whatsNew.classList.toggle('active', target === 'whats-new');
        bar.classList.toggle('active', target === 'recipes');
        if (subEl) {
          const key = target === 'recipes' ? 'shelf_recipes_sub' : 'whats_new_sub';
          subEl.setAttribute('data-i18n', key);
          subEl.textContent = t(key);
        }
      });
    });
  } else {
    whatsNew.parentElement?.insertBefore(bar, whatsNew.nextSibling);
  }
}

// ============================================================================
// 7. Auto-Collapsible Overview Hero Intro (First-visit reveal → workspace bar)
// ============================================================================
function initHeroAutoCollapse() {
  const root = document.documentElement;
  const intro = document.getElementById('hero-intro');
  const compactBar = document.getElementById('hero-compact-bar');
  const hideBtn = document.getElementById('hero-hide-btn');
  const expandBtn = document.getElementById('hero-expand-btn');
  if (!intro || !compactBar || !hideBtn || !expandBtn) return;

  // Release initial no-anim guard after first painted frame so manual toggles animate smoothly
  if (root.hasAttribute('data-hero-no-anim')) {
    requestAnimationFrame(() => {
      requestAnimationFrame(() => root.removeAttribute('data-hero-no-anim'));
    });
  }

  let timerId = null;
  let remaining = HERO_AUTO_HIDE_MS;
  let startedAt = null;
  let timerActive = false;

  function stopTimer() {
    timerActive = false;
    if (timerId !== null) {
      clearTimeout(timerId);
      timerId = null;
    }
    startedAt = null;
    hideBtn.classList.remove('is-counting', 'is-paused');
  }

  function syncAria(collapsed) {
    intro.setAttribute('aria-hidden', collapsed ? 'true' : 'false');
    compactBar.setAttribute('aria-hidden', collapsed ? 'false' : 'true');
    hideBtn.setAttribute('aria-expanded', collapsed ? 'false' : 'true');
    expandBtn.setAttribute('aria-expanded', collapsed ? 'false' : 'true');
  }

  function setCollapsed(collapsed, remember = true) {
    stopTimer();
    if (collapsed) {
      root.setAttribute('data-hero-collapsed', '1');
      if (remember && !isTestSandbox()) {
        try {
          localStorage.setItem(STORAGE_HERO_SEEN, '1');
        } catch {}
      }
    } else {
      root.removeAttribute('data-hero-collapsed');
    }
    syncAria(collapsed);
  }

  function scheduleTimer() {
    if (!timerActive || timerId !== null) return;
    startedAt = Date.now();
    hideBtn.classList.remove('is-paused');
    timerId = setTimeout(() => {
      timerId = null;
      if (!timerActive) return;
      const overviewActive = document.getElementById('view-overview')?.classList.contains('active');
      const nearTop = (window.scrollY || document.documentElement.scrollTop || 0) <= 40;
      if (!overviewActive || !nearTop) {
        // Don't yank layout if user already navigated away or scrolled down to read
        stopTimer();
        return;
      }
      setCollapsed(true, true);
      trackEvent('hero_intro_hide', { source: 'auto_timer' });
    }, Math.max(50, remaining));
  }

  function pauseTimer() {
    if (!timerActive) return;
    if (timerId !== null) {
      clearTimeout(timerId);
      timerId = null;
      if (startedAt !== null) {
        remaining = Math.max(150, remaining - (Date.now() - startedAt));
      }
      startedAt = null;
    }
    hideBtn.classList.add('is-paused');
  }

  function resumeTimer() {
    if (!timerActive || document.hidden) return;
    scheduleTimer();
  }

  hideBtn.addEventListener('click', () => {
    setCollapsed(true, true);
    trackEvent('hero_intro_hide', { source: 'manual' });
  });

  expandBtn.addEventListener('click', () => {
    setCollapsed(false, false);
    trackEvent('hero_intro_expand', {});
  });

  // Pause auto-hide while pointer hovers, keyboard focuses inside intro, or tab is hidden
  intro.addEventListener('mouseenter', pauseTimer);
  intro.addEventListener('mouseleave', resumeTimer);
  intro.addEventListener('focusin', pauseTimer);
  intro.addEventListener('focusout', (e) => {
    if (!intro.contains(e.relatedTarget)) resumeTimer();
  });
  document.addEventListener('visibilitychange', () => {
    if (document.hidden) pauseTimer();
    else resumeTimer();
  });

  let alreadySeen = false;
  try {
    alreadySeen = localStorage.getItem(STORAGE_HERO_SEEN) === '1';
  } catch {}

  if (alreadySeen && !isTestSandbox()) {
    root.setAttribute('data-hero-collapsed', '1');
    syncAria(true);
    return;
  }

  syncAria(false);

  // Skip auto-countdown in automated test runs so layout assertions remain deterministic
  if (isTestSandbox()) return;

  // Start smooth 5.5s first-visit countdown
  timerActive = true;
  hideBtn.classList.add('is-counting');
  scheduleTimer();
}

export function initUxEnhancements(navigate) {
  initHeroAutoCollapse();
  initDeepLinkSubTabs();
  initPinnedAndCopyLink();
  initSampleDemos();
  initExtraChaining(navigate);
  initPrivacyStorageWipe();
  initOverviewRecipes(navigate);
}
