import { sanitizeFilename, downloadBlob, showToast, ensureQrCode, ensurePdfLib, trackEvent } from '../utils.js';
import { mountQrArtStudio } from './qrArtStudio.js?v=161';
import { initUtilitiesPro } from './utilitiesPro.js';

function escapeWifiField(val) {
  return String(val || '').replace(/([\\;,:"])/g, '\\$1');
}

export function buildWifiPayload({ ssid, password, security, hidden }) {
  const sec = security || 'WPA';
  const s = escapeWifiField(ssid);
  const p = sec === 'nopass' ? '' : escapeWifiField(password);
  const h = hidden ? 'true' : 'false';
  return `WIFI:T:${sec};S:${s};P:${p};H:${h};;`;
}

export function initQrStudio() {
  const modeQrBtn = document.getElementById('qr-mode-standard');
  const modeWifiBtn = document.getElementById('qr-mode-wifi');
  const modeArtBtn = document.getElementById('qr-mode-art');
  const basicSplit = document.getElementById('qr-basic-split');
  const artWorkspaceHost = document.getElementById('qr-art-workspace');
  const standardFields = document.getElementById('qr-standard-fields');
  const wifiFields = document.getElementById('qr-wifi-fields');
  const sharedStyleFields = document.getElementById('qr-shared-style-fields');
  const artControlsHost = document.getElementById('qr-art-controls');
  const previewArtHost = document.getElementById('qr-preview-art');

  const textInput = document.getElementById('qr-text');
  const styleSelect = document.getElementById('qr-style');
  const ecSelect = document.getElementById('qr-ec');
  const fgInput = document.getElementById('qr-fg');
  const bgInput = document.getElementById('qr-bg');
  const colorSwatches = Array.from(document.querySelectorAll('.qr-swatch'));

  const wifiSsid = document.getElementById('wifi-ssid');
  const wifiPass = document.getElementById('wifi-password');
  const wifiSec = document.getElementById('wifi-security');
  const wifiHidden = document.getElementById('wifi-hidden');
  const wifiTitle = document.getElementById('wifi-title');
  const wifiNote = document.getElementById('wifi-note');

  const previewQrCard = document.getElementById('qr-preview-standard');
  const previewWifiCard = document.getElementById('qr-preview-wifi');
  const qrSvgHost = document.getElementById('qr-svg-host');
  const wifiSvgHost = document.getElementById('wifi-svg-host');
  const wifiCardTitleEl = document.getElementById('wifi-card-title');
  const wifiCardNoteEl = document.getElementById('wifi-card-note');
  const wifiCardSsidEl = document.getElementById('wifi-card-ssid');
  const wifiCardPassEl = document.getElementById('wifi-card-pass');
  const wifiPassRow = document.getElementById('wifi-card-pass-row');
  const payloadPreview = document.getElementById('qr-payload-preview');

  const dlSvgBtn = document.getElementById('qr-dl-svg');
  const dlPngBtn = document.getElementById('qr-dl-png');
  const dlCardPngBtn = document.getElementById('wifi-dl-png');
  const dlCardPdfBtn = document.getElementById('wifi-dl-pdf');
  const standardActions = document.getElementById('qr-standard-actions');
  const wifiActions = document.getElementById('qr-wifi-actions');

  let mode = 'standard';
  let currentSvg = '';
  let currentMatrix = null;
  let artStudio = null;

  function setMode(next) {
    mode = next;
    const isWifi = mode === 'wifi';
    const isArt = mode === 'art';
    const isStd = !isWifi && !isArt;

    modeQrBtn.classList.toggle('active', isStd);
    modeWifiBtn.classList.toggle('active', isWifi);
    modeArtBtn?.classList.toggle('active', isArt);

    basicSplit?.classList.toggle('hidden', isArt);
    artWorkspaceHost?.classList.toggle('hidden', !isArt);

    standardFields.classList.toggle('hidden', !isStd);
    wifiFields.classList.toggle('hidden', !isWifi);
    sharedStyleFields?.classList.toggle('hidden', isArt);
    artControlsHost?.classList.toggle('hidden', !isArt);

    previewQrCard.classList.toggle('hidden', !isStd);
    previewWifiCard.classList.toggle('hidden', !isWifi);
    previewArtHost?.classList.toggle('hidden', !isArt);
    payloadPreview?.classList.toggle('hidden', isArt);

    standardActions.classList.toggle('hidden', !isStd);
    wifiActions.classList.toggle('hidden', !isWifi);

    if (isArt) {
      if (!artStudio && artWorkspaceHost) {
        artStudio = mountQrArtStudio(artWorkspaceHost, null, {
          getExternalPayload: () => textInput?.value?.trim() || 'https://sac-norad.net',
          onSwitchMode: (nextMode) => setMode(nextMode),
        });
      }
      artStudio?.activate();
      return;
    }
    render();
  }

  modeQrBtn.addEventListener('click', () => setMode('standard'));
  modeWifiBtn.addEventListener('click', () => setMode('wifi'));
  modeArtBtn?.addEventListener('click', () => setMode('art'));

  colorSwatches.forEach((btn) => {
    btn.addEventListener('click', () => {
      fgInput.value = btn.dataset.color || '#1d1d1f';
      colorSwatches.forEach((b) => b.classList.toggle('active', b === btn));
      render();
    });
  });

  [textInput, styleSelect, ecSelect, fgInput, bgInput, wifiSsid, wifiPass, wifiSec, wifiHidden, wifiTitle, wifiNote].forEach((el) => {
    if (!el) return;
    el.addEventListener('input', render);
    el.addEventListener('change', render);
  });

  function getActivePayload() {
    if (mode === 'wifi') {
      return buildWifiPayload({
        ssid: wifiSsid.value.trim() || 'Home-WiFi',
        password: wifiPass.value,
        security: wifiSec.value,
        hidden: wifiHidden.checked,
      });
    }
    return textInput.value.trim() || 'https://sac-norad.net';
  }

  function generateMatrix(payload, ecLevel) {
    if (typeof window.qrcode !== 'function') return null;
    const qr = window.qrcode(0, ecLevel || 'M');
    qr.addData(payload);
    qr.make();
    const count = qr.getModuleCount();
    const matrix = [];
    for (let r = 0; r < count; r++) {
      const row = [];
      for (let c = 0; c < count; c++) row.push(qr.isDark(r, c));
      matrix.push(row);
    }
    return matrix;
  }

  function isFinderModule(r, c, count) {
    const inTopLeft = r < 7 && c < 7;
    const inTopRight = r < 7 && c >= count - 7;
    const inBottomLeft = r >= count - 7 && c < 7;
    return inTopLeft || inTopRight || inBottomLeft;
  }

  function buildQrSvg(matrix, { fg, bg, rounded }) {
    const count = matrix.length;
    const quiet = 4;
    const total = count + quiet * 2;
    const cell = 10;
    const size = total * cell;

    const parts = [
      `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${size} ${size}" width="${size}" height="${size}" shape-rendering="geometricPrecision">`,
      `<rect width="${size}" height="${size}" fill="${bg}" rx="${rounded ? 24 : 0}"/>`,
    ];

    for (let r = 0; r < count; r++) {
      for (let c = 0; c < count; c++) {
        if (!matrix[r][c]) continue;
        const x = (c + quiet) * cell;
        const y = (r + quiet) * cell;
        if (rounded && !isFinderModule(r, c, count)) {
          parts.push(`<rect x="${x + 0.6}" y="${y + 0.6}" width="${cell - 1.2}" height="${cell - 1.2}" rx="3.4" fill="${fg}"/>`);
        } else {
          parts.push(`<rect x="${x}" y="${y}" width="${cell + 0.2}" height="${cell + 0.2}" rx="${rounded ? 1.5 : 0}" fill="${fg}"/>`);
        }
      }
    }

    parts.push('</svg>');
    return parts.join('');
  }

  function drawMatrixToCanvas(ctx, matrix, x0, y0, drawSize, { fg, bg, rounded }) {
    const count = matrix.length;
    const quiet = 4;
    const total = count + quiet * 2;
    const cell = drawSize / total;

    ctx.fillStyle = bg;
    ctx.fillRect(x0, y0, drawSize, drawSize);
    ctx.fillStyle = fg;

    for (let r = 0; r < count; r++) {
      for (let c = 0; c < count; c++) {
        if (!matrix[r][c]) continue;
        const x = x0 + (c + quiet) * cell;
        const y = y0 + (r + quiet) * cell;
        if (rounded && !isFinderModule(r, c, count) && ctx.roundRect) {
          ctx.beginPath();
          ctx.roundRect(x + cell * 0.06, y + cell * 0.06, cell * 0.88, cell * 0.88, cell * 0.34);
          ctx.fill();
        } else {
          ctx.fillRect(x, y, cell + 0.4, cell + 0.4);
        }
      }
    }
  }

  function render() {
    const payload = getActivePayload();
    const fg = fgInput.value || '#1d1d1f';
    const bg = bgInput.value || '#ffffff';
    const rounded = styleSelect.value === 'rounded';
    const ec = ecSelect.value || 'M';

    if (payloadPreview) payloadPreview.textContent = payload;

    try {
      if (typeof window.qrcode !== 'function') {
        ensureQrCode()
          .then(() => render())
          .catch(() => {});
        return;
      }
      currentMatrix = generateMatrix(payload, ec);
      if (!currentMatrix) return;
      currentSvg = buildQrSvg(currentMatrix, { fg, bg, rounded });
      qrSvgHost.innerHTML = currentSvg;
      wifiSvgHost.innerHTML = buildQrSvg(currentMatrix, { fg, bg: '#ffffff', rounded });
    } catch (err) {
      console.error(err);
      showToast('Input is too long for this QR error correction level.');
    }

    // Update live Wi-Fi Card preview text
    const ssid = wifiSsid.value.trim() || 'Home-WiFi';
    const pass = wifiPass.value;
    const noPass = wifiSec.value === 'nopass';
    wifiCardTitleEl.textContent = wifiTitle.value.trim() || 'Guest Wi-Fi';
    wifiCardNoteEl.textContent = wifiNote.value.trim() || 'Scan with your phone camera to connect';
    wifiCardSsidEl.textContent = ssid;
    wifiCardPassEl.textContent = noPass ? 'Open Network' : pass || '••••••••';
    wifiPassRow.style.opacity = noPass ? '0.6' : '1';
  }

  function renderWifiCardCanvas() {
    const W = 1200;
    const H = 1560;
    const canvas = document.createElement('canvas');
    canvas.width = W;
    canvas.height = H;
    const ctx = canvas.getContext('2d');

    // Outer light background
    ctx.fillStyle = '#f5f5f7';
    ctx.fillRect(0, 0, W, H);

    // Inner Apple white card
    ctx.fillStyle = '#ffffff';
    ctx.beginPath();
    if (ctx.roundRect) ctx.roundRect(70, 70, W - 140, H - 140, 48);
    else ctx.rect(70, 70, W - 140, H - 140);
    ctx.fill();
    ctx.strokeStyle = 'rgba(0,0,0,0.08)';
    ctx.lineWidth = 3;
    ctx.stroke();

    const fg = fgInput.value || '#1d1d1f';
    const rounded = styleSelect.value === 'rounded';

    // Heading
    ctx.fillStyle = '#1d1d1f';
    ctx.textAlign = 'center';
    ctx.font = '700 64px -apple-system, BlinkMacSystemFont, "Inter", "Segoe UI", sans-serif';
    ctx.fillText(wifiTitle.value.trim() || 'Guest Wi-Fi', W / 2, 220);

    ctx.fillStyle = '#6e6e73';
    ctx.font = '400 30px -apple-system, BlinkMacSystemFont, "Inter", "Segoe UI", sans-serif';
    ctx.fillText(wifiNote.value.trim() || 'Scan with your phone camera to connect', W / 2, 282);

    // QR Code centered
    const qrSize = 680;
    const qrX = (W - qrSize) / 2;
    const qrY = 340;
    ctx.strokeStyle = 'rgba(0,0,0,0.07)';
    ctx.lineWidth = 2;
    ctx.beginPath();
    if (ctx.roundRect) ctx.roundRect(qrX - 18, qrY - 18, qrSize + 36, qrSize + 36, 32);
    else ctx.rect(qrX - 18, qrY - 18, qrSize + 36, qrSize + 36);
    ctx.stroke();

    if (currentMatrix) {
      drawMatrixToCanvas(ctx, currentMatrix, qrX, qrY, qrSize, { fg, bg: '#ffffff', rounded });
    }

    // Network + Password info pill boxes
    const boxX = 160;
    const boxW = W - 320;
    const drawInfoBox = (y, label, value) => {
      ctx.fillStyle = '#f5f5f7';
      ctx.beginPath();
      if (ctx.roundRect) ctx.roundRect(boxX, y, boxW, 118, 22);
      else ctx.rect(boxX, y, boxW, 118);
      ctx.fill();

      ctx.textAlign = 'left';
      ctx.fillStyle = '#6e6e73';
      ctx.font = '600 22px -apple-system, BlinkMacSystemFont, "Inter", "Segoe UI", sans-serif';
      ctx.fillText(label.toUpperCase(), boxX + 34, y + 42);

      ctx.fillStyle = '#1d1d1f';
      ctx.font = '600 36px ui-monospace, "SF Mono", Consolas, monospace';
      ctx.fillText(value, boxX + 34, y + 92);
    };

    const ssid = wifiSsid.value.trim() || 'Home-WiFi';
    const noPass = wifiSec.value === 'nopass';
    drawInfoBox(1090, 'Network', ssid);
    drawInfoBox(1232, 'Password', noPass ? 'Open Network (No Password)' : wifiPass.value || '—');

    // Subtle footer credit
    ctx.textAlign = 'center';
    ctx.fillStyle = '#86868b';
    ctx.font = '500 22px -apple-system, BlinkMacSystemFont, "Inter", "Segoe UI", sans-serif';
    ctx.fillText('Created locally on sac-norad.net', W / 2, 1438);

    return canvas;
  }

  dlSvgBtn.addEventListener('click', () => {
    if (!currentSvg) return;
    downloadBlob(new Blob([currentSvg], { type: 'image/svg+xml;charset=utf-8' }), 'sac-norad-qr.svg');
    trackEvent('export_qr', { mode: 'qr', format: 'svg' });
    showToast('Downloaded sac-norad-qr.svg');
  });

  dlPngBtn.addEventListener('click', () => {
    if (!currentMatrix) return;
    const c = document.createElement('canvas');
    c.width = 1024;
    c.height = 1024;
    drawMatrixToCanvas(c.getContext('2d'), currentMatrix, 0, 0, 1024, {
      fg: fgInput.value || '#1d1d1f',
      bg: bgInput.value || '#ffffff',
      rounded: styleSelect.value === 'rounded',
    });
    c.toBlob((blob) => {
      if (!blob) return;
      downloadBlob(blob, 'sac-norad-qr.png');
      trackEvent('export_qr', { mode: 'qr', format: 'png' });
      showToast('Downloaded sac-norad-qr.png');
    }, 'image/png');
  });

  dlCardPngBtn.addEventListener('click', () => {
    if (!currentMatrix) return;
    const canvas = renderWifiCardCanvas();
    const base = sanitizeFilename(wifiSsid.value.trim() || 'guest-wifi', 'guest-wifi');
    canvas.toBlob((blob) => {
      if (!blob) return;
      downloadBlob(blob, `${base}-wifi-card.png`);
      trackEvent('export_qr', { mode: 'wifi', format: 'png' });
      showToast(`Downloaded ${base}-wifi-card.png`);
    }, 'image/png');
  });

  dlCardPdfBtn.addEventListener('click', async () => {
    if (!currentMatrix) return;
    try {
      const canvas = renderWifiCardCanvas();
      const pngBlob = await new Promise((r) => canvas.toBlob(r, 'image/png'));
      const { PDFDocument } = await ensurePdfLib();
      const doc = await PDFDocument.create();
      doc.setCreator('Sac-Norad — Local File Studio (sac-norad.net)');
      const page = doc.addPage([595.28, 841.89]); // A4 printable
      const embedded = await doc.embedPng(await pngBlob.arrayBuffer());
      const maxW = 420;
      const drawW = maxW;
      const drawH = (canvas.height / canvas.width) * drawW;
      page.drawImage(embedded, {
        x: (595.28 - drawW) / 2,
        y: (841.89 - drawH) / 2,
        width: drawW,
        height: drawH,
      });
      const pdfBytes = await doc.save();
      const base = sanitizeFilename(wifiSsid.value.trim() || 'guest-wifi', 'guest-wifi');
      downloadBlob(new Blob([pdfBytes], { type: 'application/pdf' }), `${base}-wifi-card.pdf`);
      trackEvent('export_qr', { mode: 'wifi', format: 'pdf' });
      showToast(`Downloaded printable ${base}-wifi-card.pdf`);
    } catch (err) {
      console.error(err);
      showToast('Could not generate printable Wi-Fi PDF.');
    }
  });

  // Lazy-render QR only when user navigates to QR Studio
  window.addEventListener('sac-norad:route', (e) => {
    if (e.detail?.route === 'qr-studio') {
      ensureQrCode()
        .then(() => render())
        .catch(() => {});
    }
  });
  if (window.location.hash === '#qr-studio') {
    ensureQrCode()
      .then(() => render())
      .catch(() => {});
  }

  initUtilitiesPro();
}
