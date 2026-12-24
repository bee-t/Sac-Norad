import { formatBytes, showToast, bindDropzone, trackEvent } from '../utils.js';
import { initDevStudioExtra } from './devStudioExtra.js';
import { initDevStudioPro } from './devStudioPro.js';
import { initDevStudioAssets } from './devStudioAssets.js?v=121';
import { initDesignCssPro } from './designCssPro.js';
import { initTextSocialPro } from './textSocialPro.js';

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

function bytesToBase64Url(bytes) {
  let bin = '';
  bytes.forEach((b) => (bin += String.fromCharCode(b)));
  return btoa(bin).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');
}

function encodeBase64UrlUtf8(str) {
  return bytesToBase64Url(new TextEncoder().encode(str));
}

function base64UrlToBytes(segment) {
  let s = segment.replace(/-/g, '+').replace(/_/g, '/');
  while (s.length % 4) s += '=';
  const bin = atob(s);
  return Uint8Array.from(bin, (c) => c.charCodeAt(0));
}

function decodeBase64Url(segment) {
  return new TextDecoder().decode(base64UrlToBytes(segment));
}

// =========================================================================
// Extra Codec Helpers (HTML, Hex, Binary, Base32, Unicode, ROT13, Morse)
// =========================================================================
const HTML_ENC_MAP = { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' };
const HTML_DEC_MAP = { amp: '&', lt: '<', gt: '>', quot: '"', apos: "'", nbsp: '\u00A0' };

function encodeHtmlEntities(str) {
  return str.replace(/[&<>"']/g, (ch) => HTML_ENC_MAP[ch]);
}

function decodeHtmlEntities(str) {
  return str.replace(/&(#x[0-9a-fA-F]+|#\d+|[a-zA-Z]+);/g, (m, code) => {
    if (code.startsWith('#x') || code.startsWith('#X')) {
      const cp = parseInt(code.slice(2), 16);
      return Number.isFinite(cp) ? String.fromCodePoint(cp) : m;
    }
    if (code.startsWith('#')) {
      const cp = parseInt(code.slice(1), 10);
      return Number.isFinite(cp) ? String.fromCodePoint(cp) : m;
    }
    const named = HTML_DEC_MAP[code.toLowerCase()];
    return named !== undefined ? named : m;
  });
}

function encodeHexUtf8(str) {
  const bytes = new TextEncoder().encode(str);
  return Array.from(bytes, (b) => b.toString(16).padStart(2, '0')).join(' ');
}

function decodeHexUtf8(hex) {
  const cleaned = hex.replace(/0x/gi, '').replace(/[^0-9a-fA-F]/g, '');
  if (!cleaned || cleaned.length % 2 !== 0) throw new Error('Invalid hex input');
  const bytes = new Uint8Array(cleaned.length / 2);
  for (let i = 0; i < bytes.length; i++) {
    bytes[i] = parseInt(cleaned.slice(i * 2, i * 2 + 2), 16);
  }
  return new TextDecoder().decode(bytes);
}

function encodeBinaryUtf8(str) {
  const bytes = new TextEncoder().encode(str);
  return Array.from(bytes, (b) => b.toString(2).padStart(8, '0')).join(' ');
}

function decodeBinaryUtf8(binStr) {
  const cleaned = binStr.replace(/[^01]/g, '');
  if (!cleaned || cleaned.length % 8 !== 0) throw new Error('Binary length must be a multiple of 8 bits');
  const bytes = new Uint8Array(cleaned.length / 8);
  for (let i = 0; i < bytes.length; i++) {
    bytes[i] = parseInt(cleaned.slice(i * 8, i * 8 + 8), 2);
  }
  return new TextDecoder().decode(bytes);
}

const B32_ALPHA = 'ABCDEFGHIJKLMNOPQRSTUVWXYZ234567';

function encodeBase32Utf8(str) {
  const bytes = new TextEncoder().encode(str);
  let bits = 0;
  let value = 0;
  let out = '';
  for (const b of bytes) {
    value = (value << 8) | b;
    bits += 8;
    while (bits >= 5) {
      out += B32_ALPHA[(value >>> (bits - 5)) & 31];
      bits -= 5;
    }
  }
  if (bits > 0) out += B32_ALPHA[(value << (5 - bits)) & 31];
  while (out.length % 8 !== 0) out += '=';
  return out;
}

function decodeBase32Utf8(input) {
  const cleaned = input.toUpperCase().replace(/[\s=-]/g, '');
  if (!cleaned) return '';
  let bits = 0;
  let value = 0;
  const out = [];
  for (const ch of cleaned) {
    const idx = B32_ALPHA.indexOf(ch);
    if (idx === -1) throw new Error('Invalid Base32 character');
    value = (value << 5) | idx;
    bits += 5;
    if (bits >= 8) {
      out.push((value >>> (bits - 8)) & 255);
      bits -= 8;
    }
  }
  return new TextDecoder().decode(new Uint8Array(out));
}

function encodeUnicodeEscapes(str) {
  let out = '';
  for (let i = 0; i < str.length; i++) {
    const code = str.charCodeAt(i);
    out += code > 127 || code < 32 ? `\\u${code.toString(16).padStart(4, '0')}` : str[i];
  }
  return out;
}

function decodeUnicodeEscapes(str) {
  return str
    .replace(/\\u\{([0-9a-fA-F]+)\}/g, (_, h) => String.fromCodePoint(parseInt(h, 16)))
    .replace(/\\u([0-9a-fA-F]{4})/g, (_, h) => String.fromCharCode(parseInt(h, 16)));
}

function rot13(str) {
  return str.replace(/[a-zA-Z]/g, (c) => {
    const base = c <= 'Z' ? 65 : 97;
    return String.fromCharCode(((c.charCodeAt(0) - base + 13) % 26) + base);
  });
}

const MORSE_MAP = {
  A: '.-', B: '-...', C: '-.-.', D: '-..', E: '.', F: '..-.', G: '--.', H: '....',
  I: '..', J: '.---', K: '-.-', L: '.-..', M: '--', N: '-.', O: '---', P: '.--.',
  Q: '--.-', R: '.-.', S: '...', T: '-', U: '..-', V: '...-', W: '.--', X: '-..-',
  Y: '-.--', Z: '--..',
  0: '-----', 1: '.----', 2: '..---', 3: '...--', 4: '....-',
  5: '.....', 6: '-....', 7: '--...', 8: '---..', 9: '----.',
  '.': '.-.-.-', ',': '--..--', '?': '..--..', '/': '-..-.', '-': '-....-', '@': '.--.-.',
};
const MORSE_REV = Object.fromEntries(Object.entries(MORSE_MAP).map(([k, v]) => [v, k]));

function encodeMorse(str) {
  return str
    .toUpperCase()
    .trim()
    .split(/\s+/)
    .map((word) =>
      Array.from(word)
        .map((ch) => MORSE_MAP[ch] || '')
        .filter(Boolean)
        .join(' ')
    )
    .filter(Boolean)
    .join(' / ');
}

function decodeMorse(str) {
  return str
    .trim()
    .split(/\s*\/\s*/)
    .map((word) =>
      word
        .trim()
        .split(/\s+/)
        .map((tok) => MORSE_REV[tok] || '')
        .join('')
    )
    .join(' ');
}

// =========================================================================
// Web Crypto Digest, HMAC-SHA256 & IDs (UUID v4 / v7 / NanoID / Hex / Token)
// =========================================================================
async function digestHex(algo, buffer) {
  const hashBuf = await crypto.subtle.digest(algo, buffer);
  return Array.from(new Uint8Array(hashBuf))
    .map((b) => b.toString(16).padStart(2, '0'))
    .join('');
}

async function importHmacKey(secret, usages) {
  const raw = new TextEncoder().encode(secret);
  return crypto.subtle.importKey('raw', raw, { name: 'HMAC', hash: 'SHA-256' }, false, usages);
}

async function signJwtHs256(payloadObj, secret) {
  const headerB64 = encodeBase64UrlUtf8(JSON.stringify({ alg: 'HS256', typ: 'JWT' }));
  const payloadB64 = encodeBase64UrlUtf8(JSON.stringify(payloadObj));
  const signingInput = `${headerB64}.${payloadB64}`;
  const key = await importHmacKey(secret, ['sign']);
  const sigBuf = await crypto.subtle.sign('HMAC', key, new TextEncoder().encode(signingInput));
  const sigB64 = bytesToBase64Url(new Uint8Array(sigBuf));
  return `${signingInput}.${sigB64}`;
}

async function verifyJwtHs256(token, secret) {
  const parts = token.trim().split('.');
  if (parts.length !== 3) return false;
  const signingInput = `${parts[0]}.${parts[1]}`;
  const sigBytes = base64UrlToBytes(parts[2]);
  const key = await importHmacKey(secret, ['verify']);
  return crypto.subtle.verify('HMAC', key, sigBytes, new TextEncoder().encode(signingInput));
}

function generateUuidV4() {
  if (crypto.randomUUID) return crypto.randomUUID();
  const b = new Uint8Array(16);
  crypto.getRandomValues(b);
  b[6] = (b[6] & 0x0f) | 0x40;
  b[8] = (b[8] & 0x3f) | 0x80;
  const h = Array.from(b, (x) => x.toString(16).padStart(2, '0')).join('');
  return `${h.slice(0, 8)}-${h.slice(8, 12)}-${h.slice(12, 16)}-${h.slice(16, 20)}-${h.slice(20)}`;
}

function generateUuidV7(msOffset = 0) {
  const b = new Uint8Array(16);
  crypto.getRandomValues(b);
  const ts = BigInt(Date.now() + msOffset);
  b[0] = Number((ts >> 40n) & 0xffn);
  b[1] = Number((ts >> 32n) & 0xffn);
  b[2] = Number((ts >> 24n) & 0xffn);
  b[3] = Number((ts >> 16n) & 0xffn);
  b[4] = Number((ts >> 8n) & 0xffn);
  b[5] = Number(ts & 0xffn);
  b[6] = (b[6] & 0x0f) | 0x70; // version 7
  b[8] = (b[8] & 0x3f) | 0x80; // variant 10xx
  const h = Array.from(b, (x) => x.toString(16).padStart(2, '0')).join('');
  return `${h.slice(0, 8)}-${h.slice(8, 12)}-${h.slice(12, 16)}-${h.slice(16, 20)}-${h.slice(20)}`;
}

const NANOID_ALPHA = '0123456789ABCDEFGHIJKLMNOPQRSTUVWXYZ_abcdefghijklmnopqrstuvwxyz-';

function generateNanoId(len = 21) {
  const b = new Uint8Array(len);
  crypto.getRandomValues(b);
  let out = '';
  for (let i = 0; i < len; i++) out += NANOID_ALPHA[b[i] & 63];
  return out;
}

function generateRandomHex(byteLen = 32) {
  const b = new Uint8Array(byteLen);
  crypto.getRandomValues(b);
  return Array.from(b, (x) => x.toString(16).padStart(2, '0')).join('');
}

function generateUrlSafeToken(byteLen = 32) {
  const b = new Uint8Array(byteLen);
  crypto.getRandomValues(b);
  return bytesToBase64Url(b);
}

function encodeAsciiDec(str) {
  return Array.from(new TextEncoder().encode(str), (b) => String(b)).join(' ');
}

function decodeAsciiDec(str) {
  const nums = str.trim().split(/[\s,;]+/).filter(Boolean).map((n) => parseInt(n, 10));
  if (!nums.length || nums.some((n) => !Number.isFinite(n) || n < 0 || n > 255)) throw new Error('Invalid ASCII decimal bytes (0–255)');
  return new TextDecoder().decode(new Uint8Array(nums));
}

function encodeOctalUtf8(str) {
  return Array.from(new TextEncoder().encode(str), (b) => b.toString(8).padStart(3, '0')).join(' ');
}

function decodeOctalUtf8(str) {
  const nums = str.trim().split(/[\s,;]+/).filter(Boolean).map((n) => parseInt(n, 8));
  if (!nums.length || nums.some((n) => !Number.isFinite(n) || n < 0 || n > 255)) throw new Error('Invalid octal bytes');
  return new TextDecoder().decode(new Uint8Array(nums));
}

function encodeCodePoints(str) {
  return Array.from(str, (ch) => `U+${ch.codePointAt(0).toString(16).toUpperCase().padStart(4, '0')}`).join(' ');
}

function decodeCodePoints(str) {
  const tokens = str.trim().split(/[\s,;]+/).filter(Boolean);
  if (!tokens.length) return '';
  return tokens
    .map((t) => {
      const hex = t.replace(/^U\+/i, '').replace(/^0x/i, '');
      const cp = parseInt(hex, 16);
      if (!Number.isFinite(cp) || cp < 0 || cp > 0x10ffff) throw new Error(`Invalid code point: ${t}`);
      return String.fromCodePoint(cp);
    })
    .join('');
}

function formatHexDump(buffer, maxBytes = 4096) {
  const bytes = new Uint8Array(buffer instanceof ArrayBuffer ? buffer : buffer.buffer || buffer);
  const len = Math.min(bytes.length, maxBytes);
  if (!len) return '(empty)';
  const lines = [];
  for (let off = 0; off < len; off += 16) {
    const addr = off.toString(16).padStart(8, '0');
    const hexParts = [];
    let ascii = '';
    for (let i = 0; i < 16; i++) {
      if (off + i < len) {
        const b = bytes[off + i];
        hexParts.push(b.toString(16).padStart(2, '0'));
        ascii += b >= 32 && b <= 126 ? String.fromCharCode(b) : '.';
      } else {
        hexParts.push('  ');
        ascii += ' ';
      }
    }
    lines.push(`${addr}  ${hexParts.slice(0, 8).join(' ')}  ${hexParts.slice(8).join(' ')}  |${ascii}|`);
  }
  if (bytes.length > maxBytes) lines.push(`... (${bytes.length - maxBytes} more bytes truncated)`);
  return lines.join('\n');
}

export function initDevStudio() {
  const tabs = {
    codec: [document.getElementById('dev-tab-codec'), document.getElementById('dev-pane-codec')],
    jwt: [document.getElementById('dev-tab-jwt'), document.getElementById('dev-pane-jwt')],
    regex: [document.getElementById('dev-tab-regex'), document.getElementById('dev-pane-regex')],
    hash: [document.getElementById('dev-tab-hash'), document.getElementById('dev-pane-hash')],
    http: [document.getElementById('dev-tab-http'), document.getElementById('dev-pane-http')],
    code: [document.getElementById('dev-tab-code'), document.getElementById('dev-pane-code')],
    text: [document.getElementById('dev-tab-text'), document.getElementById('dev-pane-text')],
    net: [document.getElementById('dev-tab-net'), document.getElementById('dev-pane-net')],
    color: [document.getElementById('dev-tab-color'), document.getElementById('dev-pane-color')],
    git: [document.getElementById('dev-tab-git'), document.getElementById('dev-pane-git')],
    play: [document.getElementById('dev-tab-play'), document.getElementById('dev-pane-play')],
    assets: [document.getElementById('dev-tab-assets'), document.getElementById('dev-pane-assets')],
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
  // TAB 1: Encoders (Base64, URL, HTML, Hex, Binary, Base32, Unicode, ROT13, Morse)
  // =========================================================================
  const codecIn = document.getElementById('dev-codec-in');
  const codecOut = document.getElementById('dev-codec-out');
  const b64EncBtn = document.getElementById('dev-b64-enc');
  const b64DecBtn = document.getElementById('dev-b64-dec');
  const urlEncBtn = document.getElementById('dev-url-enc');
  const urlDecBtn = document.getElementById('dev-url-dec');
  const extraSelect = document.getElementById('dev-codec-extra');
  const extraEncBtn = document.getElementById('dev-extra-enc');
  const extraDecBtn = document.getElementById('dev-extra-dec');
  const codecSwapBtn = document.getElementById('dev-codec-swap');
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

  function runExtraCodec(direction) {
    const mode = extraSelect ? extraSelect.value : 'html';
    const val = codecIn.value;
    try {
      if (mode === 'html') codecOut.value = direction === 'enc' ? encodeHtmlEntities(val) : decodeHtmlEntities(val);
      else if (mode === 'hex') codecOut.value = direction === 'enc' ? encodeHexUtf8(val) : decodeHexUtf8(val);
      else if (mode === 'bin') codecOut.value = direction === 'enc' ? encodeBinaryUtf8(val) : decodeBinaryUtf8(val);
      else if (mode === 'b32') codecOut.value = direction === 'enc' ? encodeBase32Utf8(val) : decodeBase32Utf8(val);
      else if (mode === 'ascii') codecOut.value = direction === 'enc' ? encodeAsciiDec(val) : decodeAsciiDec(val);
      else if (mode === 'octal') codecOut.value = direction === 'enc' ? encodeOctalUtf8(val) : decodeOctalUtf8(val);
      else if (mode === 'codepoint') codecOut.value = direction === 'enc' ? encodeCodePoints(val) : decodeCodePoints(val);
      else if (mode === 'uni') codecOut.value = direction === 'enc' ? encodeUnicodeEscapes(val) : decodeUnicodeEscapes(val);
      else if (mode === 'rot13') codecOut.value = rot13(val);
      else if (mode === 'morse') codecOut.value = direction === 'enc' ? encodeMorse(val) : decodeMorse(val);
      trackEvent('dev_codec', { op: `${mode}_${direction}` });
    } catch (err) {
      showToast(err.message || `Invalid ${mode.toUpperCase()} input`);
    }
  }

  if (extraEncBtn) extraEncBtn.addEventListener('click', () => runExtraCodec('enc'));
  if (extraDecBtn) extraDecBtn.addEventListener('click', () => runExtraCodec('dec'));

  if (codecSwapBtn) {
    codecSwapBtn.addEventListener('click', () => {
      const prev = codecIn.value;
      codecIn.value = codecOut.value;
      codecOut.value = prev;
    });
  }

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
  // TAB 2: Offline JWT Inspector + Local HS256 Signer & Verifier
  // =========================================================================
  const jwtInput = document.getElementById('dev-jwt-input');
  const jwtStatus = document.getElementById('dev-jwt-status');
  const jwtHeaderPre = document.getElementById('dev-jwt-header');
  const jwtPayloadPre = document.getElementById('dev-jwt-payload');
  const jwtSampleBtn = document.getElementById('dev-jwt-sample');
  const jwtGenPayload = document.getElementById('dev-jwt-gen-payload');
  const jwtSecretIn = document.getElementById('dev-jwt-secret');
  const jwtSignBtn = document.getElementById('dev-jwt-sign-btn');
  const jwtVerifyBtn = document.getElementById('dev-jwt-verify-btn');
  const jwtVerifyBadge = document.getElementById('dev-jwt-verify-badge');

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

  jwtInput.addEventListener('input', () => {
    inspectJwt();
    if (jwtVerifyBadge) {
      jwtVerifyBadge.textContent = 'Web Crypto HMAC-SHA256';
      jwtVerifyBadge.className = 'badge badge-neutral';
    }
  });

  if (jwtSampleBtn) {
    jwtSampleBtn.addEventListener('click', async () => {
      const nowSec = Math.floor(Date.now() / 1000);
      const samplePayload = {
        sub: 'user_123',
        name: 'Alex',
        role: 'admin',
        iat: nowSec,
        exp: nowSec + 7200,
      };
      if (jwtGenPayload) jwtGenPayload.value = JSON.stringify(samplePayload);
      const secret = (jwtSecretIn?.value || 'sac-norad-local-secret').trim() || 'sac-norad-local-secret';
      try {
        if (window.crypto?.subtle) {
          jwtInput.value = await signJwtHs256(samplePayload, secret);
        } else {
          jwtInput.value = `${encodeBase64UrlUtf8(JSON.stringify({ alg: 'HS256', typ: 'JWT' }))}.${encodeBase64UrlUtf8(JSON.stringify(samplePayload))}.local_demo_sig`;
        }
        inspectJwt();
        if (jwtVerifyBadge) {
          jwtVerifyBadge.textContent = '✓ Sample JWT signed locally';
          jwtVerifyBadge.className = 'badge badge-success';
        }
      } catch {
        showToast('Could not generate sample JWT');
      }
    });
  }

  if (jwtSignBtn) {
    jwtSignBtn.addEventListener('click', async () => {
      if (!window.crypto?.subtle) {
        showToast('Web Crypto unavailable in this context');
        return;
      }
      let payloadObj;
      try {
        payloadObj = JSON.parse(jwtGenPayload.value);
      } catch {
        showToast('Invalid JSON in Payload field');
        if (jwtVerifyBadge) {
          jwtVerifyBadge.textContent = '✕ Invalid payload JSON';
          jwtVerifyBadge.className = 'badge badge-danger';
        }
        return;
      }
      const secret = jwtSecretIn.value;
      if (!secret) {
        showToast('Enter an HMAC-SHA256 secret');
        return;
      }
      const token = await signJwtHs256(payloadObj, secret);
      jwtInput.value = token;
      inspectJwt();
      if (jwtVerifyBadge) {
        jwtVerifyBadge.textContent = '✓ Signed locally with HS256';
        jwtVerifyBadge.className = 'badge badge-success';
      }
      trackEvent('dev_jwt_sign');
    });
  }

  if (jwtVerifyBtn) {
    jwtVerifyBtn.addEventListener('click', async () => {
      if (!window.crypto?.subtle) return;
      const raw = jwtInput.value.trim();
      const secret = jwtSecretIn.value;
      if (!raw || !secret) {
        showToast('Provide both a JWT and a secret');
        return;
      }
      try {
        const ok = await verifyJwtHs256(raw, secret);
        if (jwtVerifyBadge) {
          jwtVerifyBadge.textContent = ok ? '✓ Valid HS256 Signature' : '✕ Signature Mismatch';
          jwtVerifyBadge.className = `badge ${ok ? 'badge-success' : 'badge-danger'}`;
        }
      } catch {
        if (jwtVerifyBadge) {
          jwtVerifyBadge.textContent = '✕ Invalid JWT Format';
          jwtVerifyBadge.className = 'badge badge-danger';
        }
      }
    });
  }

  // =========================================================================
  // TAB 3: Live Regex Tester + Presets + Extractor + Escape
  // =========================================================================
  const rxPattern = document.getElementById('dev-rx-pattern');
  const rxFlags = document.getElementById('dev-rx-flags');
  const rxText = document.getElementById('dev-rx-text');
  const rxStatus = document.getElementById('dev-rx-status');
  const rxPreview = document.getElementById('dev-rx-preview');
  const rxPresets = document.getElementById('dev-rx-presets');
  const rxExtractBtn = document.getElementById('dev-rx-extract');
  const rxEscapeBtn = document.getElementById('dev-rx-escape');
  const rxSplitBtn = document.getElementById('dev-rx-split');
  const rxSplitOut = document.getElementById('dev-rx-split-out');
  let lastRxMatches = [];

  function escapeHtml(s) {
    return s.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;');
  }

  function runRegex() {
    const pat = rxPattern.value;
    const text = rxText.value;
    lastRxMatches = [];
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

      const matches = [];
      let m;
      let guard = 0;
      while ((m = rxAll.exec(text)) !== null && guard < 500) {
        guard++;
        matches.push({ start: m.index, end: m.index + m[0].length, text: m[0] });
        if (m[0].length === 0) rxAll.lastIndex++;
        if (!cleanFlags.includes('g')) break;
      }
      lastRxMatches = matches;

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

  if (rxPresets) {
    rxPresets.addEventListener('click', (e) => {
      const chip = e.target.closest('.dev-mini-chip');
      if (!chip) return;
      rxPattern.value = chip.dataset.rx || '';
      rxFlags.value = chip.dataset.flags || 'g';
      runRegex();
    });
  }

  if (rxExtractBtn) {
    rxExtractBtn.addEventListener('click', async () => {
      if (!lastRxMatches.length) {
        showToast('No matches to copy');
        return;
      }
      const joined = lastRxMatches.map((m) => m.text).join('\n');
      try {
        await navigator.clipboard.writeText(joined);
        showToast(`Copied ${lastRxMatches.length} match${lastRxMatches.length === 1 ? '' : 'es'}`);
      } catch {
        showToast('Clipboard unavailable');
      }
    });
  }

  if (rxEscapeBtn) {
    rxEscapeBtn.addEventListener('click', () => {
      rxPattern.value = rxPattern.value.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
      runRegex();
      showToast('Escaped regex metacharacters');
    });
  }

  if (rxSplitBtn && rxSplitOut) {
    rxSplitBtn.addEventListener('click', () => {
      try {
        const cleanFlags = (rxFlags.value || '').replace(/[^imsu]/g, '');
        const parts = rxText.value.split(new RegExp(rxPattern.value, cleanFlags));
        rxSplitOut.textContent = JSON.stringify(parts, null, 2);
        rxSplitOut.classList.remove('hidden');
      } catch (err) {
        showToast(err.message || 'Invalid regex for split');
      }
    });
  }

  runRegex();

  // =========================================================================
  // TAB 4: SHA-1 / 256 / 384 / 512 Hash, UUID v4/v7/NanoID/Hex & Unix Time
  // =========================================================================
  const hashInput = document.getElementById('dev-hash-input');
  const hashSha1 = document.getElementById('dev-hash-sha1');
  const hashSha256 = document.getElementById('dev-hash-sha256');
  const hashSha384 = document.getElementById('dev-hash-sha384');
  const hashSha512 = document.getElementById('dev-hash-sha512');
  const hashDropzone = document.getElementById('dev-hash-dropzone');
  const hashFileInput = document.getElementById('dev-hash-file');
  const hashFileLabel = document.getElementById('dev-hash-file-label');
  const hexViewOut = document.getElementById('dev-hexview-out');
  const hexViewCopy = document.getElementById('dev-hexview-copy');

  async function writeHashes(buffer) {
    if (hexViewOut) hexViewOut.textContent = formatHexDump(buffer);
    if (!window.crypto?.subtle) return;
    const [s1, s256, s384, s512] = await Promise.all([
      digestHex('SHA-1', buffer),
      digestHex('SHA-256', buffer),
      digestHex('SHA-384', buffer),
      digestHex('SHA-512', buffer),
    ]);
    if (hashSha1) hashSha1.textContent = s1;
    if (hashSha256) hashSha256.textContent = s256;
    if (hashSha384) hashSha384.textContent = s384;
    if (hashSha512) hashSha512.textContent = s512;
  }

  async function computeTextHashes() {
    const bytes = new TextEncoder().encode(hashInput.value);
    await writeHashes(bytes);
  }

  hashInput.addEventListener('input', computeTextHashes);

  bindDropzone(hashDropzone, hashFileInput, async (files) => {
    const f = files[0];
    if (!f || !window.crypto?.subtle) return;
    hashFileLabel.textContent = `${f.name} (${formatBytes(f.size)})`;
    const buf = await f.arrayBuffer();
    await writeHashes(buf);
    trackEvent('dev_file_hash');
    showToast(`Computed SHA-1/256/384/512 for ${f.name}`);
  });

  // UUID v4 / v7 / NanoID / Hex / Secret Token generator
  const idKindSelect = document.getElementById('dev-id-kind');
  const uuidOut = document.getElementById('dev-uuid-out');
  const uuidGenBtn = document.getElementById('dev-uuid-gen');
  const uuidCopyBtn = document.getElementById('dev-uuid-copy');

  function makeIds(count = 5) {
    const kind = idKindSelect ? idKindSelect.value : 'uuid4';
    const list = [];
    for (let i = 0; i < count; i++) {
      if (kind === 'uuid7') list.push(generateUuidV7(i));
      else if (kind === 'nanoid') list.push(generateNanoId(21));
      else if (kind === 'hex32') list.push(generateRandomHex(32));
      else if (kind === 'b64token') list.push(generateUrlSafeToken(32));
      else list.push(generateUuidV4());
    }
    uuidOut.value = list.join('\n');
  }

  uuidGenBtn.addEventListener('click', () => makeIds(5));
  if (idKindSelect) idKindSelect.addEventListener('change', () => makeIds(5));

  uuidCopyBtn.addEventListener('click', async () => {
    try {
      await navigator.clipboard.writeText(uuidOut.value);
      showToast('Copied generated IDs');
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
  makeIds(5);
  tsInput.value = String(Math.floor(Date.now() / 1000));
  updateTimestamp();

  if (hexViewCopy && hexViewOut) {
    hexViewCopy.addEventListener('click', async () => {
      try {
        await navigator.clipboard.writeText(hexViewOut.textContent);
        showToast('Copied hex dump');
      } catch {
        showToast('Select and copy manually');
      }
    });
  }

  // =========================================================================
  // TABS 5–12: Extended Developer Utilities, Git/Mock, Playground & Dev Assets
  // =========================================================================
  initDevStudioExtra();
  initDevStudioPro();
  initDevStudioAssets();
  initDesignCssPro();
  initTextSocialPro();

  // =========================================================================
  // TAB 9: WCAG Color Contrast / HEX-RGB-HSL Converter & Cron Explainer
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

    const runs = [];
    const cur = new Date();
    cur.setSeconds(0, 0);
    cur.setMinutes(cur.getMinutes() + 1);
    const maxSteps = 525600;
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
