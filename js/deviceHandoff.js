// Zero-Server Cross-Device Handoff (QR Code + URL #fragment Compression)
// & Opt-in Encrypted Cloud Sync Interest Tracker (Stage 1)
// Everything stays strictly inside the URL #fragment — browsers NEVER transmit #fragments to any server.

import { ensureQrCode, formatBytes, showToast, trackEvent } from './utils.js';

const SYNC_INTEREST_KEY = 'sn_sync_interest_v1';
const MAX_QR_URL_CHARS = 2200;
const MAX_LINK_URL_CHARS = 120000;

function bytesToBase64Url(bytes) {
  let bin = '';
  const chunk = 0x8000;
  for (let i = 0; i < bytes.length; i += chunk) {
    bin += String.fromCharCode(...bytes.subarray(i, i + chunk));
  }
  return btoa(bin).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');
}

function base64UrlToBytes(b64u) {
  const padded = b64u.replace(/-/g, '+').replace(/_/g, '/') + '==='.slice((b64u.length + 3) % 4);
  const bin = atob(padded);
  const out = new Uint8Array(bin.length);
  for (let i = 0; i < bin.length; i++) out[i] = bin.charCodeAt(i);
  return out;
}

async function compressBytes(rawBytes) {
  if (typeof CompressionStream === 'function') {
    const cs = new CompressionStream('deflate-raw');
    const writer = cs.writable.getWriter();
    writer.write(rawBytes);
    writer.close();
    const buf = await new Response(cs.readable).arrayBuffer();
    return { prefix: 'z.', bytes: new Uint8Array(buf) };
  }
  return { prefix: 'u.', bytes: rawBytes };
}

async function decompressBytes(prefix, bytes) {
  if (prefix === 'z') {
    if (typeof DecompressionStream !== 'function') {
      throw new Error('This browser cannot decompress deflate-raw links.');
    }
    const ds = new DecompressionStream('deflate-raw');
    const writer = ds.writable.getWriter();
    writer.write(bytes);
    writer.close();
    const buf = await new Response(ds.readable).arrayBuffer();
    return new Uint8Array(buf);
  }
  return bytes;
}

export async function encodeHandoffPayload(payloadObj) {
  const json = JSON.stringify(payloadObj);
  const rawBytes = new TextEncoder().encode(json);
  const { prefix, bytes } = await compressBytes(rawBytes);
  const encoded = `${prefix}${bytesToBase64Url(bytes)}`;
  return {
    encoded,
    rawBytes: rawBytes.length,
    compressedBytes: bytes.length,
  };
}

export async function decodeHandoffPayload(encoded) {
  const str = String(encoded || '').trim();
  const dotIdx = str.indexOf('.');
  if (dotIdx !== 1) throw new Error('Invalid handoff token');
  const prefix = str.slice(0, 1);
  const b64u = str.slice(2);
  const bytes = base64UrlToBytes(b64u);
  const raw = await decompressBytes(prefix, bytes);
  const json = new TextDecoder().decode(raw);
  const parsed = JSON.parse(json);
  if (!parsed || typeof parsed !== 'object' || !parsed.t) {
    throw new Error('Malformed handoff payload');
  }
  return parsed;
}

function buildShareUrl(routeHash, encoded) {
  const base = `${window.location.origin}${window.location.pathname}`;
  const cleanRoute = String(routeHash || '').replace(/^#/, '').split('?')[0];
  return `${base}#${cleanRoute}?sn=${encoded}`;
}

let modalEl = null;
let activeOpenToken = 0;

function ensureModal() {
  if (modalEl) return modalEl;
  modalEl = document.createElement('div');
  modalEl.id = 'sn-handoff-modal';
  modalEl.className = 'sn-handoff-backdrop hidden';
  modalEl.setAttribute('role', 'dialog');
  modalEl.setAttribute('aria-modal', 'true');
  modalEl.setAttribute('aria-labelledby', 'sn-handoff-title');
  modalEl.innerHTML = `
    <div class="sn-handoff-card">
      <div class="sn-handoff-head">
        <div>
          <h3 id="sn-handoff-title">Continue on Another Device</h3>
          <p id="sn-handoff-meta" class="sn-handoff-sub">Scan with your phone camera or copy the private link.</p>
        </div>
        <button type="button" id="sn-handoff-close" class="icon-btn" aria-label="Close">✕</button>
      </div>

      <div id="sn-handoff-qr-wrap" class="sn-handoff-qr-wrap">
        <canvas id="sn-handoff-qr-canvas" width="240" height="240" aria-label="QR code to open document on another device"></canvas>
      </div>
      <div id="sn-handoff-large-note" class="sn-handoff-large-note hidden"></div>
      <div id="sn-handoff-warn" class="sn-handoff-warn hidden"></div>

      <div class="sn-handoff-actions">
        <button type="button" id="sn-handoff-copy" class="btn btn-primary btn-sm">Copy Private Link</button>
        <button type="button" id="sn-handoff-share" class="btn btn-secondary btn-sm hidden">Share…</button>
      </div>

      <p class="sn-handoff-privacy">
        <span aria-hidden="true">🔒</span> Your content is compressed strictly inside the URL <code>#fragment</code> — browsers never upload it to any server.
      </p>

      <div class="sn-sync-card">
        <div class="sn-sync-copy">
          <strong>Want automatic encrypted sync?</strong>
          <span>Opt-in E2EE cloud sync across laptop &amp; phone is planned if enough people want it.</span>
        </div>
        <button type="button" id="sn-sync-waitlist-btn" class="btn btn-secondary btn-sm">✨ I want Sync</button>
      </div>
    </div>
  `;
  document.body.appendChild(modalEl);

  const close = () => {
    activeOpenToken += 1;
    modalEl.classList.add('hidden');
  };
  modalEl.querySelector('#sn-handoff-close').addEventListener('click', close);
  modalEl.addEventListener('click', (e) => {
    if (e.target === modalEl) close();
  });
  window.addEventListener('keydown', (e) => {
    if (e.key === 'Escape' && !modalEl.classList.contains('hidden')) close();
  });

  return modalEl;
}

function renderQrToCanvas(canvas, qrObj) {
  const count = qrObj.getModuleCount();
  const margin = 4;
  const total = count + margin * 2;
  const dpr = Math.min(3, Math.max(2, window.devicePixelRatio || 1));
  const cssSize = 232;
  const pxSize = Math.round(cssSize * dpr);
  const cell = Math.floor(pxSize / total);
  const actual = cell * total;
  canvas.width = actual;
  canvas.height = actual;
  canvas.style.width = `${cssSize}px`;
  canvas.style.height = `${cssSize}px`;

  const ctx = canvas.getContext('2d', { alpha: false });
  ctx.fillStyle = '#ffffff';
  ctx.fillRect(0, 0, actual, actual);
  ctx.fillStyle = '#111113';
  for (let r = 0; r < count; r++) {
    for (let c = 0; c < count; c++) {
      if (qrObj.isDark(r, c)) {
        ctx.fillRect((c + margin) * cell, (r + margin) * cell, cell, cell);
      }
    }
  }
}

export async function openDeviceHandoff({ kind, label, routeHash, payload, note = '' }) {
  const modal = ensureModal();
  const openToken = ++activeOpenToken;
  const titleEl = modal.querySelector('#sn-handoff-title');
  const metaEl = modal.querySelector('#sn-handoff-meta');
  const qrWrap = modal.querySelector('#sn-handoff-qr-wrap');
  const qrCanvas = modal.querySelector('#sn-handoff-qr-canvas');
  const largeNote = modal.querySelector('#sn-handoff-large-note');
  const warnEl = modal.querySelector('#sn-handoff-warn');
  const copyBtn = modal.querySelector('#sn-handoff-copy');
  const shareBtn = modal.querySelector('#sn-handoff-share');
  const syncBtn = modal.querySelector('#sn-sync-waitlist-btn');

  titleEl.textContent = `Continue ${label} on Another Device`;
  metaEl.textContent = 'Compressing locally…';
  warnEl.classList.toggle('hidden', !note);
  warnEl.textContent = note;
  modal.classList.remove('hidden');

  let shareUrl = '';
  let qrRendered = false;

  try {
    const { encoded, rawBytes, compressedBytes } = await encodeHandoffPayload({ v: 1, t: kind, ...payload });
    if (openToken !== activeOpenToken) return;
    shareUrl = buildShareUrl(routeHash, encoded);

    if (shareUrl.length > MAX_LINK_URL_CHARS) {
      modal.classList.add('hidden');
      showToast('Document is too large for a URL link — export a file instead');
      return;
    }

    metaEl.textContent = `Compressed ${formatBytes(rawBytes)} → ${formatBytes(compressedBytes)} locally (${shareUrl.length.toLocaleString()} chars)`;

    if (shareUrl.length <= MAX_QR_URL_CHARS) {
      try {
        const qrFactory = await ensureQrCode();
        if (openToken !== activeOpenToken) return;
        const qr = qrFactory(0, 'L');
        qr.addData(shareUrl);
        qr.make();
        renderQrToCanvas(qrCanvas, qr);
        qrRendered = true;
      } catch {
        qrRendered = false;
      }
    }

    qrWrap.classList.toggle('hidden', !qrRendered);
    if (!qrRendered) {
      largeNote.classList.remove('hidden');
      largeNote.textContent = shareUrl.length > MAX_QR_URL_CHARS
        ? `This ${label.toLowerCase()} is slightly too dense for a single camera QR code (${formatBytes(compressedBytes)} compressed). Use Copy Private Link or Share (AirDrop / Messages / Email) below — it opens instantly on your phone.`
        : 'QR generator unavailable offline right now — use Copy Private Link below.';
    } else {
      largeNote.classList.add('hidden');
    }
  } catch (err) {
    console.error('Device handoff encode failed:', err);
    modal.classList.add('hidden');
    showToast('Could not prepare cross-device link');
    return;
  }

  copyBtn.onclick = async () => {
    try {
      await navigator.clipboard.writeText(shareUrl);
      copyBtn.textContent = '✓ Link Copied';
      showToast('Private handoff link copied — open it on your phone');
      setTimeout(() => { copyBtn.textContent = 'Copy Private Link'; }, 1800);
    } catch {
      showToast('Clipboard blocked — try Share or copy manually');
    }
  };

  if (typeof navigator.share === 'function') {
    shareBtn.classList.remove('hidden');
    shareBtn.onclick = async () => {
      try {
        await navigator.share({ title: `Sac-Norad ${label}`, url: shareUrl });
      } catch {
        // user cancelled share sheet
      }
    };
  } else {
    shareBtn.classList.add('hidden');
  }

  // Stage 1 Opt-in E2EE Cloud Sync demand validator (zero-PII anonymous counter in Umami)
  const syncInterestRecorded = () => {
    try { return localStorage.getItem(SYNC_INTEREST_KEY) === '1'; } catch { return false; }
  };
  const refreshSyncBtn = () => {
    const done = syncInterestRecorded();
    syncBtn.textContent = done ? '✓ Interest recorded' : '✨ I want Sync';
    syncBtn.classList.toggle('btn-primary', done);
    syncBtn.classList.toggle('btn-secondary', !done);
    syncBtn.disabled = done;
  };
  refreshSyncBtn();
  syncBtn.onclick = () => {
    if (syncInterestRecorded()) return;
    try { localStorage.setItem(SYNC_INTEREST_KEY, '1'); } catch { /* ignore */ }
    refreshSyncBtn();
    trackEvent('sync_waitlist_interest', { from: kind }, { queueOffline: true });
    showToast('Vote counted — thank you for helping prioritize E2EE Sync!');
  };

  if (openToken !== activeOpenToken) return;
  trackEvent('device_handoff_create', { kind, qr: qrRendered }, { queueOffline: true });
}

export async function checkIncomingDeviceHandoff(navigate, explicitHash = null) {
  const rawHash = explicitHash ?? (window.location.hash || '');
  const qIdx = rawHash.indexOf('?sn=');
  if (qIdx < 0) return false;

  const cleanHash = rawHash.slice(0, qIdx);
  const params = new URLSearchParams(rawHash.slice(qIdx + 1));
  const token = params.get('sn');
  if (!token) return false;

  try {
    const payload = await decodeHandoffPayload(token);
    if (typeof navigate === 'function') {
      if (payload.t === 'latex') navigate('data-studio', false, 'latex');
      else if (payload.t === 'md') navigate('data-studio', false, 'md');
      else if (payload.t === 'wb') navigate('whiteboard', false);
      else if (payload.t === 'play') navigate('dev-studio', false, 'play');
    }
    // Strip the payload from the URL bar cleanly so future reloads don't overwrite edits
    if (cleanHash && window.location.hash !== cleanHash) {
      history.replaceState(null, '', cleanHash);
    }
    setTimeout(() => {
      window.dispatchEvent(new CustomEvent('sac-norad:device-handoff', { detail: payload }));
    }, 60);
    trackEvent('device_handoff_open', { kind: payload.t }, { queueOffline: true });
    return true;
  } catch (err) {
    console.warn('Incoming handoff decode failed:', err);
    showToast('Could not read cross-device link — it may be truncated');
    return false;
  }
}
