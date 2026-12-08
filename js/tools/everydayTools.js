// Everyday Essentials for Sac-Norad (sac-norad.net)
// 1. Passport / Visa / Student ID Photo Maker + 4x6 Printable Sheet (EU, US, UK, Canada, India)
// 2. Universal Calendar Invite (.ics) Generator (Apple Calendar, Google, Outlook + QR)
// 3. Minimalist ATS-Friendly Resume / CV Builder (Free A4 Vector PDF, Zero Watermarks)

import { downloadBlob, ensurePdfLib, loadImageElement, normalizeImageFile, sanitizeFilename, showToast, trackEvent } from '../utils.js';

const PASSPORT_SIZES = {
  eu: { label: 'EU / Schengen / UK / India (35 × 45 mm)', w: 413, h: 531, cols: 4, rows: 2 },
  us: { label: 'US Passport / Visa (2 × 2 in)', w: 600, h: 600, cols: 3, rows: 2 },
  ca: { label: 'Canada Passport (50 × 70 mm)', w: 590, h: 827, cols: 3, rows: 1 },
};

export function initPassportPhotoMaker(getSharedOptItem) {
  const host = document.getElementById('img-passport-host');
  if (!host) return;
  host.innerHTML = `
  <div class="panel-elevated" style="margin-top:18px;">
    <div class="toolbar-row">
      <h2 class="panel-title" style="margin:0;">Passport, Visa &amp; Student ID Photo Maker (300 DPI + Print Sheet)</h2>
      <div style="display:flex;gap:6px;flex-wrap:wrap;">
        <button type="button" id="idph-dl-single" class="btn btn-primary btn-sm" disabled>Single Photo PNG</button>
        <button type="button" id="idph-dl-sheet" class="btn btn-secondary btn-sm" disabled>4×6 Print Sheet PNG</button>
      </div>
    </div>
    <div class="inv-grid-3" style="margin-bottom:10px;">
      <div>
        <label class="field-label" for="idph-file">Choose Portrait Photo (100% Local)</label>
        <input id="idph-file" class="input" type="file" accept="image/*,.heic,.heif" />
      </div>
      <div>
        <label class="field-label" for="idph-size">Official Document Standard</label>
        <select id="idph-size" class="select">
          <option value="eu" selected>EU / Schengen / UK / India (35 × 45 mm)</option>
          <option value="us">US Passport / Visa (2 × 2 in)</option>
          <option value="ca">Canada Passport (50 × 70 mm)</option>
        </select>
      </div>
      <div>
        <label class="field-label" for="idph-bg">Backdrop Color</label>
        <input id="idph-bg" class="input" type="color" value="#ffffff" />
      </div>
    </div>
    <div class="inv-grid-3" style="align-items:center;margin-bottom:10px;">
      <div><label class="field-label" for="idph-zoom"><span>Zoom</span><span id="idph-zoom-v">100%</span></label><input id="idph-zoom" class="range" type="range" min="100" max="240" value="110" /></div>
      <div><label class="field-label" for="idph-y"><span>Vertical Head Position</span><span id="idph-y-v">0%</span></label><input id="idph-y" class="range" type="range" min="-40" max="40" value="0" /></div>
      <label style="display:inline-flex;align-items:center;gap:8px;font-size:13px;cursor:pointer;">
        <input id="idph-guide" type="checkbox" checked /> Show Biometric Eye / Crown Guide
      </label>
    </div>
    <div class="img-pro-stage" style="min-height:240px;">
      <canvas id="idph-canvas" class="img-pro-canvas" style="max-height:320px;"></canvas>
    </div>
  </div>`;

  const fileIn = document.getElementById('idph-file');
  const sizeSel = document.getElementById('idph-size');
  const bgIn = document.getElementById('idph-bg');
  const zoomIn = document.getElementById('idph-zoom');
  const yIn = document.getElementById('idph-y');
  const guideIn = document.getElementById('idph-guide');
  const canvas = document.getElementById('idph-canvas');
  const dlSingle = document.getElementById('idph-dl-single');
  const dlSheet = document.getElementById('idph-dl-sheet');
  let img = null;

  function renderPortrait(targetCanvas, includeGuide) {
    if (!img) return;
    const spec = PASSPORT_SIZES[sizeSel.value] || PASSPORT_SIZES.eu;
    targetCanvas.width = spec.w;
    targetCanvas.height = spec.h;
    const ctx = targetCanvas.getContext('2d');
    ctx.fillStyle = bgIn.value || '#ffffff';
    ctx.fillRect(0, 0, spec.w, spec.h);

    const iw = img.naturalWidth || img.width;
    const ih = img.naturalHeight || img.height;
    const zoom = (Number(zoomIn.value) || 110) / 100;
    const cov = Math.max(spec.w / iw, spec.h / ih) * zoom;
    const dw = iw * cov, dh = ih * cov;
    const yShift = ((Number(yIn.value) || 0) / 100) * spec.h;
    ctx.drawImage(img, (spec.w - dw) / 2, (spec.h - dh) / 2 + yShift, dw, dh);

    if (includeGuide) {
      ctx.save();
      ctx.strokeStyle = 'rgba(0, 113, 227, 0.72)';
      ctx.setLineDash([6, 5]);
      ctx.lineWidth = 2;
      // Head oval guide
      ctx.beginPath();
      ctx.ellipse(spec.w / 2, spec.h * 0.44, spec.w * 0.27, spec.h * 0.31, 0, 0, Math.PI * 2);
      ctx.stroke();
      // Eye level line
      ctx.beginPath();
      ctx.moveTo(spec.w * 0.14, spec.h * 0.42);
      ctx.lineTo(spec.w * 0.86, spec.h * 0.42);
      ctx.stroke();
      ctx.restore();
    }
  }

  function sync() {
    document.getElementById('idph-zoom-v').textContent = `${zoomIn.value}%`;
    document.getElementById('idph-y-v').textContent = `${yIn.value}%`;
    if (!img) return;
    renderPortrait(canvas, guideIn.checked);
    dlSingle.disabled = false;
    dlSheet.disabled = false;
  }

  fileIn.addEventListener('change', async () => {
    const f = fileIn.files?.[0];
    if (!f) return;
    try {
      const ready = await normalizeImageFile(f);
      const url = URL.createObjectURL(ready);
      try {
        img = await loadImageElement(url);
        sync();
      } finally {
        URL.revokeObjectURL(url);
      }
    } catch {
      showToast(`Could not decode ${f.name}`);
    }
  });

  document.getElementById('img-tab-mock')?.addEventListener('click', () => {
    if (!img && typeof getSharedOptItem === 'function') {
      const shared = getSharedOptItem();
      if (shared && shared.img) { img = shared.img; sync(); }
    }
  });

  [sizeSel, bgIn, zoomIn, yIn, guideIn].forEach((el) => {
    el.addEventListener('input', sync);
    el.addEventListener('change', sync);
  });

  dlSingle.addEventListener('click', () => {
    if (!img) return;
    const clean = document.createElement('canvas');
    renderPortrait(clean, false);
    clean.toBlob((blob) => {
      if (blob) downloadBlob(blob, `sac-norad-id-photo-${sizeSel.value}.png`);
      trackEvent('everyday_passport_single', { size: sizeSel.value });
    }, 'image/png');
  });

  dlSheet.addEventListener('click', () => {
    if (!img) return;
    const spec = PASSPORT_SIZES[sizeSel.value] || PASSPORT_SIZES.eu;
    const single = document.createElement('canvas');
    renderPortrait(single, false);
    // 6x4 inch sheet @ 300 DPI (1800 x 1200 px)
    const sheet = document.createElement('canvas');
    sheet.width = 1800;
    sheet.height = 1200;
    const ctx = sheet.getContext('2d');
    ctx.fillStyle = '#ffffff';
    ctx.fillRect(0, 0, sheet.width, sheet.height);
    const gap = 24;
    const gridW = spec.cols * spec.w + (spec.cols - 1) * gap;
    const gridH = spec.rows * spec.h + (spec.rows - 1) * gap;
    const ox = Math.round((sheet.width - gridW) / 2);
    const oy = Math.round((sheet.height - gridH) / 2);
    ctx.strokeStyle = '#d1d1d6';
    ctx.lineWidth = 1;
    for (let r = 0; r < spec.rows; r++) {
      for (let c = 0; c < spec.cols; c++) {
        const x = ox + c * (spec.w + gap);
        const y = oy + r * (spec.h + gap);
        ctx.drawImage(single, x, y);
        ctx.strokeRect(x, y, spec.w, spec.h);
      }
    }
    sheet.toBlob((blob) => {
      if (blob) downloadBlob(blob, `sac-norad-id-sheet-4x6-${sizeSel.value}.png`);
      showToast(`Exported ${spec.cols * spec.rows}-up 4×6 in print sheet (300 DPI)`);
      trackEvent('everyday_passport_sheet', { size: sizeSel.value });
    }, 'image/png');
  });
}

export function initCalendarIcsGenerator() {
  const host = document.getElementById('util-ics-host');
  if (!host) return;
  const tomorrow = new Date(Date.now() + 86400000).toISOString().slice(0, 10);
  host.innerHTML = `
  <div class="panel-elevated">
    <div class="toolbar-row">
      <h2 class="panel-title" style="margin:0;">Calendar Invite (.ics) Generator</h2>
      <div style="display:flex;gap:6px;flex-wrap:wrap;">
        <button type="button" id="ics-dl" class="btn btn-primary btn-sm">Download .ics</button>
        <button type="button" id="ics-qr" class="btn btn-secondary btn-sm">Open as QR Code →</button>
      </div>
    </div>
    <div class="inv-grid-3" style="margin-bottom:8px;">
      <div><label class="field-label" for="ics-title">Event Title</label><input id="ics-title" class="input" type="text" value="Project Kickoff Call" /></div>
      <div><label class="field-label" for="ics-date">Date</label><input id="ics-date" class="input" type="date" value="${tomorrow}" /></div>
      <div><label class="field-label" for="ics-time">Start Time</label><input id="ics-time" class="input" type="time" value="10:00" /></div>
    </div>
    <div class="inv-grid-3">
      <div><label class="field-label" for="ics-dur">Duration (mins)</label><input id="ics-dur" class="input tabular" type="number" min="5" max="1440" value="45" /></div>
      <div><label class="field-label" for="ics-loc">Location / Meeting Link</label><input id="ics-loc" class="input" type="text" value="Conference Room A" /></div>
      <div><label class="field-label" for="ics-desc">Notes</label><input id="ics-desc" class="input" type="text" value="Agenda &amp; Q2 milestones" /></div>
    </div>
  </div>`;

  function buildIcs() {
    const dt = (document.getElementById('ics-date').value || tomorrow).replace(/-/g, '');
    const tm = (document.getElementById('ics-time').value || '10:00').replace(':', '');
    const start = new Date(`${document.getElementById('ics-date').value || tomorrow}T${document.getElementById('ics-time').value || '10:00'}:00`);
    const durMin = Math.max(5, parseInt(document.getElementById('ics-dur').value, 10) || 45);
    const end = new Date(start.getTime() + durMin * 60000);
    const fmt = (d) =>
      `${d.getFullYear()}${String(d.getMonth() + 1).padStart(2, '0')}${String(d.getDate()).padStart(2, '0')}T${String(d.getHours()).padStart(2, '0')}${String(d.getMinutes()).padStart(2, '0')}00`;
    const esc = (s) => String(s || '').replace(/\\/g, '\\\\').replace(/;/g, '\\;').replace(/,/g, '\\,').replace(/\n/g, '\\n');
    return [
      'BEGIN:VCALENDAR',
      'VERSION:2.0',
      'PRODID:-//Sac-Norad//Local File Studio//EN',
      'BEGIN:VEVENT',
      `UID:sac-norad-${Date.now()}@sac-norad.net`,
      `DTSTART:${dt}T${tm}00`,
      `DTEND:${fmt(end)}`,
      `SUMMARY:${esc(document.getElementById('ics-title').value)}`,
      `LOCATION:${esc(document.getElementById('ics-loc').value)}`,
      `DESCRIPTION:${esc(document.getElementById('ics-desc').value)}`,
      'END:VEVENT',
      'END:VCALENDAR',
    ].join('\r\n');
  }

  document.getElementById('ics-dl').addEventListener('click', () => {
    const name = sanitizeFilename(document.getElementById('ics-title').value || 'event', 'sac-norad-event');
    downloadBlob(new Blob([buildIcs()], { type: 'text/calendar;charset=utf-8' }), `${name}.ics`);
    showToast('Downloaded .ics calendar invite');
    trackEvent('everyday_ics_download');
  });

  document.getElementById('ics-qr').addEventListener('click', () => {
    document.getElementById('util-tab-qr')?.click();
    document.getElementById('qr-mode-standard')?.click();
    const qrInput = document.getElementById('qr-text');
    if (qrInput) {
      qrInput.value = buildIcs();
      qrInput.dispatchEvent(new Event('input', { bubbles: true }));
    }
    showToast('Loaded calendar invite into QR Studio');
  });
}

export function initAtsCvBuilder() {
  const host = document.getElementById('inv-cv-host');
  if (!host) return;
  const KEY = 'sac-norad-cv-draft-v1';
  let d = {
    name: 'Alex Rivera',
    role: 'Senior Product Designer & Frontend Engineer',
    contact: 'alex@example.com  ·  +1 555-0148  ·  Berlin, Germany  ·  github.com/alex',
    summary: 'Product-minded engineer with 7+ years building fast, privacy-first web applications and design systems.',
    exp: 'Northstar Studio — Lead Frontend Engineer (2022–Present)\n- Architected zero-backend local browser studio serving 100k+ monthly users.\n- Improved Lighthouse performance score from 74 to 99 across desktop and mobile.\n\nHelios Labs — UI Engineer (2019–2022)\n- Built accessible component library in TypeScript & CSS with full RTL support.',
    edu: 'B.Sc. Computer Science — Technical University of Munich (2015–2019)',
    skills: 'TypeScript, JavaScript (ES Modules), HTML5/CSS3, Web Crypto, Canvas/SVG, UI/UX Systems, SQL, Git',
  };
  try {
    const saved = JSON.parse(localStorage.getItem(KEY) || 'null');
    if (saved && saved.name) d = { ...d, ...saved };
  } catch {}

  host.innerHTML = `
  <div class="panel-elevated" style="margin-top:20px;">
    <div class="toolbar-row">
      <h2 class="panel-title" style="margin:0;">ATS-Friendly Resume / CV Builder (Free A4 PDF · Zero Watermarks)</h2>
      <button type="button" id="cv-export-pdf" class="btn btn-primary btn-sm">Download Crisp A4 CV PDF</button>
    </div>
    <div class="inv-grid-3" style="margin-bottom:8px;">
      <div><label class="field-label" for="cv-name">Full Name</label><input id="cv-name" class="input" type="text" /></div>
      <div><label class="field-label" for="cv-role">Headline / Role</label><input id="cv-role" class="input" type="text" /></div>
      <div><label class="field-label" for="cv-contact">Contact Line</label><input id="cv-contact" class="input" type="text" /></div>
    </div>
    <div class="inv-grid-2" style="margin-bottom:8px;">
      <div><label class="field-label" for="cv-summary">Professional Summary</label><textarea id="cv-summary" class="input" rows="2"></textarea></div>
      <div><label class="field-label" for="cv-skills">Core Skills</label><textarea id="cv-skills" class="input" rows="2"></textarea></div>
    </div>
    <div class="inv-grid-2">
      <div><label class="field-label" for="cv-exp">Experience (Role lines + "- " bullets)</label><textarea id="cv-exp" class="input" style="min-height:110px;"></textarea></div>
      <div><label class="field-label" for="cv-edu">Education &amp; Certifications</label><textarea id="cv-edu" class="input" style="min-height:110px;"></textarea></div>
    </div>
  </div>`;

  const fields = ['name', 'role', 'contact', 'summary', 'exp', 'edu', 'skills'];
  const getEl = (k) => document.getElementById(`cv-${k}`);
  fields.forEach((k) => {
    const el = getEl(k);
    if (el) el.value = String(d[k] ?? '');
  });
  const save = () => {
    const obj = {};
    fields.forEach((k) => (obj[k] = getEl(k).value));
    try { localStorage.setItem(KEY, JSON.stringify(obj)); } catch {}
    return obj;
  };
  fields.forEach((k) => getEl(k).addEventListener('input', save));

  const pdfSafe = (s) => String(s || '').replace(/·/g, '|').replace(/[–—]/g, '-').replace(/[^\x20-\x7E]/g, ' ');

  function wrap(txt, font, sz, maxW) {
    const lines = [];
    for (const para of String(txt || '').split(/\r?\n/)) {
      const clean = pdfSafe(para).trim();
      if (!clean) { lines.push(''); continue; }
      let cur = '';
      for (const word of clean.split(/\s+/)) {
        const test = cur ? `${cur} ${word}` : word;
        if (font.widthOfTextAtSize(test, sz) > maxW && cur) { lines.push(cur); cur = word; }
        else cur = test;
      }
      if (cur) lines.push(cur);
    }
    return lines;
  }

  document.getElementById('cv-export-pdf').addEventListener('click', async () => {
    const data = save();
    const { PDFDocument, StandardFonts, rgb } = await ensurePdfLib();
    const doc = await PDFDocument.create();
    const page = doc.addPage([595.28, 841.89]);
    const fontReg = await doc.embedFont(StandardFonts.Helvetica);
    const fontBold = await doc.embedFont(StandardFonts.HelveticaBold);
    const ink = rgb(0.11, 0.11, 0.12), muted = rgb(0.42, 0.42, 0.45), accent = rgb(0, 0.44, 0.89), rule = rgb(0.86, 0.86, 0.89);
    const M = 48, W = 595.28, maxW = W - M * 2;
    let y = 794;

    page.drawRectangle({ x: 0, y: 838.89, width: W, height: 3, color: accent });
    page.drawText(pdfSafe(data.name || 'Your Name'), { x: M, y, size: 20, font: fontBold, color: ink });
    y -= 18;
    if (data.role.trim()) {
      page.drawText(pdfSafe(data.role), { x: M, y, size: 11, font: fontBold, color: accent });
      y -= 15;
    }
    if (data.contact.trim()) {
      page.drawText(pdfSafe(data.contact), { x: M, y, size: 9.2, font: fontReg, color: muted });
      y -= 16;
    }
    page.drawLine({ start: { x: M, y }, end: { x: W - M, y }, thickness: 0.8, color: rule });
    y -= 20;

    const section = (title, body, bulletStyle = false) => {
      if (!body.trim() || y < 80) return;
      page.drawText(title, { x: M, y, size: 9, font: fontBold, color: accent });
      y -= 14;
      for (const rawLine of body.split(/\r?\n/)) {
        if (y < 52) break;
        const t = rawLine.trim();
        if (!t) { y -= 7; continue; }
        const isBullet = bulletStyle && (t.startsWith('-') || t.startsWith('*'));
        const isHeading = bulletStyle && !isBullet;
        const font = isHeading ? fontBold : fontReg;
        const indent = isBullet ? 10 : 0;
        const wrapped = wrap(isBullet ? `- ${t.replace(/^[-*]\s*/, '')}` : t, font, 9.8, maxW - indent);
        for (const wl of wrapped) {
          if (y < 52) break;
          page.drawText(wl, { x: M + indent, y, size: 9.8, font, color: isHeading ? ink : rgb(0.18, 0.18, 0.2) });
          y -= 13.5;
        }
      }
      y -= 10;
    };

    section('SUMMARY', data.summary);
    section('EXPERIENCE', data.exp, true);
    section('EDUCATION', data.edu, true);
    section('SKILLS', data.skills);

    const out = await doc.save();
    const fname = `${sanitizeFilename(data.name || 'resume', 'resume')}-cv.pdf`;
    downloadBlob(new Blob([out], { type: 'application/pdf' }), fname);
    showToast(`Downloaded ATS-friendly CV (${fname})`);
    trackEvent('everyday_ats_cv_pdf');
  });
}
