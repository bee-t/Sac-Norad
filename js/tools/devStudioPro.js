import { showToast, trackEvent } from '../utils.js';

async function copyText(text, msg = 'Copied to clipboard') {
  if (!text) return;
  try {
    await navigator.clipboard.writeText(text);
    showToast(msg);
  } catch {
    showToast('Select and copy manually');
  }
}

// =========================================================================
// TOTP 2FA (RFC 6238 HMAC-SHA1) & Web Crypto RSA/ECDSA/SSH Keypairs
// =========================================================================
const B32 = 'ABCDEFGHIJKLMNOPQRSTUVWXYZ234567';

function decodeBase32Bytes(secret) {
  const clean = (secret || '').toUpperCase().replace(/[^A-Z2-7]/g, '');
  if (!clean) return new Uint8Array(0);
  let bits = 0;
  let val = 0;
  const out = [];
  for (const ch of clean) {
    val = (val << 5) | B32.indexOf(ch);
    bits += 5;
    if (bits >= 8) {
      out.push((val >>> (bits - 8)) & 255);
      bits -= 8;
    }
  }
  return new Uint8Array(out);
}

async function generateTotp(base32Secret, period = 30) {
  if (!window.crypto?.subtle) return '------';
  const keyBytes = decodeBase32Bytes(base32Secret);
  if (!keyBytes.length) return '------';
  const counter = Math.floor(Date.now() / 1000 / period);
  const msg = new Uint8Array(8);
  let c = counter;
  for (let i = 7; i >= 0; i--) {
    msg[i] = c & 0xff;
    c = Math.floor(c / 256);
  }
  const key = await crypto.subtle.importKey('raw', keyBytes, { name: 'HMAC', hash: 'SHA-1' }, false, ['sign']);
  const sig = new Uint8Array(await crypto.subtle.sign('HMAC', key, msg));
  const offset = sig[sig.length - 1] & 0x0f;
  const code =
    (((sig[offset] & 0x7f) << 24) |
      ((sig[offset + 1] & 0xff) << 16) |
      ((sig[offset + 2] & 0xff) << 8) |
      (sig[offset + 3] & 0xff)) %
    1000000;
  return String(code).padStart(6, '0');
}

function bytesToPem(buf, label) {
  const bytes = new Uint8Array(buf);
  let bin = '';
  bytes.forEach((b) => (bin += String.fromCharCode(b)));
  const b64 = btoa(bin).replace(/(.{64})/g, '$1\n');
  return `-----BEGIN ${label}-----\n${b64}\n-----END ${label}-----`;
}

function base64UrlToUint8(s) {
  let b = s.replace(/-/g, '+').replace(/_/g, '/');
  while (b.length % 4) b += '=';
  const bin = atob(b);
  return Uint8Array.from(bin, (c) => c.charCodeAt(0));
}

function sshMpint(bytes) {
  let start = 0;
  while (start < bytes.length - 1 && bytes[start] === 0) start++;
  const trimmed = bytes.slice(start);
  const needsZero = trimmed[0] & 0x80 ? 1 : 0;
  const out = new Uint8Array(4 + needsZero + trimmed.length);
  const len = trimmed.length + needsZero;
  out[0] = (len >>> 24) & 0xff;
  out[1] = (len >>> 16) & 0xff;
  out[2] = (len >>> 8) & 0xff;
  out[3] = len & 0xff;
  out.set(trimmed, 4 + needsZero);
  return out;
}

function sshString(str) {
  const raw = new TextEncoder().encode(str);
  const out = new Uint8Array(4 + raw.length);
  out[3] = raw.length;
  out.set(raw, 4);
  return out;
}

function jwkToOpenSshRsa(jwk) {
  const p1 = sshString('ssh-rsa');
  const p2 = sshMpint(base64UrlToUint8(jwk.e));
  const p3 = sshMpint(base64UrlToUint8(jwk.n));
  const blob = new Uint8Array(p1.length + p2.length + p3.length);
  blob.set(p1, 0);
  blob.set(p2, p1.length);
  blob.set(p3, p1.length + p2.length);
  let bin = '';
  blob.forEach((b) => (bin += String.fromCharCode(b)));
  return `ssh-rsa ${btoa(bin)} sac-norad-local`;
}

// =========================================================================
// SQL INSERT / IN Clause, JSON Schema & HTML Format/Minify
// =========================================================================
function sqlVal(v) {
  if (v === null || v === undefined || v === '') return 'NULL';
  if (typeof v === 'number' || typeof v === 'boolean') return String(v);
  if (/^-?\d+(\.\d+)?$/.test(String(v))) return String(v);
  return `'${String(v).replace(/'/g, "''")}'`;
}

function parseSimpleCsv(raw) {
  const lines = raw.trim().split(/\r?\n/).filter((l) => l.trim());
  if (lines.length < 2) return null;
  const parseLine = (line) => {
    const out = [];
    let cur = '';
    let inQ = false;
    for (let i = 0; i < line.length; i++) {
      const ch = line[i];
      if (inQ) {
        if (ch === '"' && line[i + 1] === '"') {
          cur += '"';
          i++;
        } else if (ch === '"') inQ = false;
        else cur += ch;
      } else if (ch === '"') inQ = true;
      else if (ch === ',') {
        out.push(cur.trim());
        cur = '';
      } else cur += ch;
    }
    out.push(cur.trim());
    return out;
  };
  const headers = parseLine(lines[0]);
  return lines.slice(1).map((l) => {
    const vals = parseLine(l);
    const obj = {};
    headers.forEach((h, idx) => (obj[h] = vals[idx] ?? ''));
    return obj;
  });
}

function dataToSqlInsert(raw, tableHint) {
  const table = (tableHint || '').trim().replace(/[^a-zA-Z0-9_]/g, '') || 'records';
  let rows = null;
  try {
    const parsed = JSON.parse(raw);
    rows = Array.isArray(parsed) ? parsed : [parsed];
  } catch {
    rows = parseSimpleCsv(raw);
  }
  if (!rows || !rows.length || typeof rows[0] !== 'object') {
    throw new Error('Paste a JSON array/object or CSV with header row');
  }
  const cols = Object.keys(rows[0]);
  const colList = cols.join(', ');
  return rows
    .map((r) => `INSERT INTO ${table} (${colList}) VALUES (${cols.map((c) => sqlVal(r[c])).join(', ')});`)
    .join('\n');
}

function linesToSqlIn(raw) {
  const items = raw
    .split(/[\r\n,]+/)
    .map((s) => s.trim())
    .filter(Boolean);
  if (!items.length) return '()';
  const allNumeric = items.every((x) => /^-?\d+(\.\d+)?$/.test(x));
  return `(${items.map((x) => (allNumeric ? x : `'${x.replace(/'/g, "''")}'`)).join(', ')})`;
}

function inferJsonSchema(val) {
  if (val === null) return { type: 'null' };
  if (Array.isArray(val)) {
    return {
      type: 'array',
      items: val.length ? inferJsonSchema(val[0]) : {},
    };
  }
  if (typeof val === 'object') {
    const props = {};
    const req = [];
    for (const [k, v] of Object.entries(val)) {
      props[k] = inferJsonSchema(v);
      req.push(k);
    }
    return { type: 'object', properties: props, required: req };
  }
  if (typeof val === 'number') return { type: Number.isInteger(val) ? 'integer' : 'number' };
  return { type: typeof val };
}

function formatHtml(html) {
  const voids = new Set(['area', 'base', 'br', 'col', 'embed', 'hr', 'img', 'input', 'link', 'meta', 'param', 'source', 'track', 'wbr']);
  const tokens = html.replace(/>\s+</g, '><').trim().replace(/(>)(<)/g, '$1\n$2').split('\n');
  let pad = 0;
  return tokens
    .map((line) => {
      const t = line.trim();
      if (/^<\//.test(t)) pad = Math.max(0, pad - 1);
      const out = `${'  '.repeat(pad)}${t}`;
      const openMatch = t.match(/^<([a-zA-Z0-9-]+)/);
      if (openMatch && !/^<\//.test(t) && !/\/>$/.test(t) && !t.includes(`</${openMatch[1]}>`) && !voids.has(openMatch[1].toLowerCase())) {
        pad++;
      }
      return out;
    })
    .join('\n');
}

function minifyHtml(html) {
  return html
    .replace(/<!--[\s\S]*?-->/g, '')
    .replace(/\s+/g, ' ')
    .replace(/>\s+</g, '><')
    .trim();
}

// =========================================================================
// IPv4 Range -> CIDR, IPv4 Formats & IPv6 Expand/Compress
// =========================================================================
function parseIpv4Int(str) {
  const m = (str || '').trim().match(/^(\d{1,3})\.(\d{1,3})\.(\d{1,3})\.(\d{1,3})$/);
  if (!m) return null;
  const o = [Number(m[1]), Number(m[2]), Number(m[3]), Number(m[4])];
  if (o.some((x) => x > 255)) return null;
  return (((o[0] << 24) | (o[1] << 16) | (o[2] << 8) | o[3]) >>> 0);
}

function intToIp(n) {
  return [(n >>> 24) & 255, (n >>> 16) & 255, (n >>> 8) & 255, n & 255].join('.');
}

function ipRangeToCidrs(start, end) {
  const cidrs = [];
  let cur = start >>> 0;
  const limit = end >>> 0;
  while (cur <= limit) {
    let maxBits = 32;
    while (maxBits > 0) {
      const shift = 32 - (maxBits - 1);
      const mask = shift >= 32 ? 0 : ((0xffffffff << shift) >>> 0);
      if (((cur & mask) >>> 0) !== cur) break;
      const size = Math.pow(2, shift);
      if (cur + size - 1 > limit) break;
      maxBits--;
    }
    cidrs.push(`${intToIp(cur)}/${maxBits}`);
    const step = Math.pow(2, 32 - maxBits);
    if (cur + step > 0xffffffff) break;
    cur = (cur + step) >>> 0;
  }
  return cidrs;
}

function expandIpv6(raw) {
  const clean = (raw || '').trim().split('/')[0];
  if (!clean || !clean.includes(':')) return null;
  const halves = clean.split('::');
  if (halves.length > 2) return null;
  const left = halves[0] ? halves[0].split(':') : [];
  const right = halves.length === 2 && halves[1] ? halves[1].split(':') : [];
  const missing = 8 - (left.length + right.length);
  if (missing < 0 || (halves.length === 1 && missing !== 0)) return null;
  const groups = [...left, ...Array(missing).fill('0'), ...right];
  if (groups.length !== 8 || groups.some((g) => !/^[0-9a-fA-F]{1,4}$/.test(g))) return null;
  const expanded = groups.map((g) => g.toLowerCase().padStart(4, '0'));
  const stripped = expanded.map((g) => g.replace(/^0+/, '') || '0');
  // Find longest run of '0's for compression
  let bestStart = -1;
  let bestLen = 0;
  for (let i = 0; i < 8; ) {
    if (stripped[i] === '0') {
      let j = i;
      while (j < 8 && stripped[j] === '0') j++;
      if (j - i > bestLen) {
        bestStart = i;
        bestLen = j - i;
      }
      i = j;
    } else i++;
  }
  let compressed;
  if (bestLen > 1) {
    compressed = `${stripped.slice(0, bestStart).join(':')}::${stripped.slice(bestStart + bestLen).join(':')}`;
  } else {
    compressed = stripped.join(':');
  }
  return { expanded: expanded.join(':'), compressed };
}

// =========================================================================
// .gitignore Templates & Git Commands Reference & Mock Data
// =========================================================================
const GITIGNORE_BLOCKS = {
  node: '# Node.js\nnode_modules/\ndist/\nbuild/\n.next/\nnpm-debug.log*\n.pnpm-debug.log*',
  env: '# Environment Secrets\n.env\n.env.local\n.env.*.local\n*.pem\n*.key',
  os: '# OS Artifacts\n.DS_Store\nThumbs.db\nDesktop.ini',
  python: '# Python\n__pycache__/\n*.py[cod]\n.venv/\nvenv/\n.pytest_cache/',
  vscode: '# VSCode\n.vscode/*\n!.vscode/extensions.json',
  rust: '# Rust\ntarget/\nCargo.lock',
  go: '# Go\nbin/\n*.exe\n*.test\n*.out',
  java: '# Java / Gradle\n*.class\n*.jar\ntarget/\n.gradle/',
  docker: '# Docker\n.docker/\ndocker-compose.override.yml',
};

const GIT_CHEATSHEET = [
  ['git status -sb', 'Compact branch & working tree status'],
  ['git switch -c feat/my-branch', 'Create and switch to a new branch'],
  ['git commit --amend --no-edit', 'Add staged changes to the previous commit'],
  ['git reset --soft HEAD~1', 'Undo last commit while keeping staged changes'],
  ['git stash push -u -m "wip"', 'Stash modified and untracked files with message'],
  ['git stash pop', 'Re-apply and remove latest stash'],
  ['git rebase -i HEAD~3', 'Interactively squash/reword last 3 commits'],
  ['git cherry-pick <sha>', 'Apply a single commit onto current branch'],
  ['git reflog', 'Recover lost commits or reset history'],
  ['git bisect start', 'Binary search commit history to find a regression'],
  ['git worktree add ../wt branch', 'Checkout a second branch in a parallel folder'],
  ['git log --oneline --graph -n 15', 'Visual compact commit history'],
];

const MOCK_FIRST = ['Alex', 'Maya', 'Liam', 'Sora', 'Noah', 'Aino', 'Zara', 'Milo', 'Nadia', 'Leo'];
const MOCK_LAST = ['Rivera', 'Virtanen', 'Chen', 'Patel', 'Korhonen', 'Kim', 'Schmidt', 'Hassan', 'Silva', 'Okafor'];
const MOCK_ROLES = ['Engineer', 'Designer', 'Product Lead', 'Security Analyst', 'Data Scientist', 'DevOps'];
const MOCK_CITIES = ['Helsinki', 'Berlin', 'Zurich', 'Toronto', 'Tokyo', 'Austin', 'London', 'Lisbon'];

function generateMockRows(count) {
  const rows = [];
  for (let i = 1; i <= count; i++) {
    const fn = MOCK_FIRST[(i * 7 + Math.floor(Math.random() * 10)) % MOCK_FIRST.length];
    const ln = MOCK_LAST[(i * 3 + Math.floor(Math.random() * 10)) % MOCK_LAST.length];
    const email = `${fn.toLowerCase()}.${ln.toLowerCase()}${i}@example.com`;
    rows.push({
      id: i,
      name: `${fn} ${ln}`,
      email,
      role: MOCK_ROLES[i % MOCK_ROLES.length],
      city: MOCK_CITIES[i % MOCK_CITIES.length],
      amount: Number((25 + ((i * 37.5) % 480)).toFixed(2)),
      active: i % 4 !== 0,
    });
  }
  return rows;
}

// =========================================================================
// Main Initializer for All Pro Dev Utilities
// =========================================================================
export function initDevStudioPro() {
  // 1. Number Base Converter (Tab 1)
  const bDec = document.getElementById('dev-base-dec');
  const bHex = document.getElementById('dev-base-hex');
  const bBin = document.getElementById('dev-base-bin');
  const bOct = document.getElementById('dev-base-oct');

  function syncBases(source, radix) {
    if (!bDec || !bHex || !bBin || !bOct) return;
    const raw = source.value.trim().replace(/^0[xbo]/i, '').replace(/[\s_]/g, '');
    if (!raw) return;
    const n = parseInt(raw, radix);
    if (!Number.isSafeInteger(n) || n < 0) return;
    if (source !== bDec) bDec.value = n.toString(10);
    if (source !== bHex) bHex.value = n.toString(16).toUpperCase();
    if (source !== bBin) bBin.value = n.toString(2);
    if (source !== bOct) bOct.value = n.toString(8);
  }
  if (bDec) bDec.addEventListener('input', () => syncBases(bDec, 10));
  if (bHex) bHex.addEventListener('input', () => syncBases(bHex, 16));
  if (bBin) bBin.addEventListener('input', () => syncBases(bBin, 2));
  if (bOct) bOct.addEventListener('input', () => syncBases(bOct, 8));

  // 2. Unicode Inspector & ASCII Table (Tab 1)
  const uniIn = document.getElementById('dev-uni-in');
  const uniOut = document.getElementById('dev-uni-out');
  const asciiToggle = document.getElementById('dev-ascii-toggle');
  let showAsciiTable = false;

  function renderUnicodeOrAscii() {
    if (!uniOut) return;
    if (showAsciiTable) {
      const rows = ['DEC  HEX   OCT  CHAR'];
      for (let c = 32; c <= 126; c++) {
        rows.push(
          `${String(c).padStart(3)}  0x${c.toString(16).toUpperCase().padStart(2, '0')}  ${c.toString(8).padStart(3, '0')}  ${c === 32 ? '(space)' : String.fromCharCode(c)}`
        );
      }
      uniOut.textContent = rows.join('\n');
      return;
    }
    const chars = Array.from(uniIn?.value || '');
    if (!chars.length) {
      uniOut.textContent = 'Type characters above to inspect Unicode code points and UTF-8 bytes.';
      return;
    }
    const enc = new TextEncoder();
    uniOut.textContent = chars
      .map((ch) => {
        const cp = ch.codePointAt(0);
        const hexCp = `U+${cp.toString(16).toUpperCase().padStart(4, '0')}`;
        const utf8 = Array.from(enc.encode(ch), (b) => b.toString(16).toUpperCase().padStart(2, '0')).join(' ');
        return `${ch.padEnd(3)} ${hexCp.padEnd(8)} dec=${String(cp).padEnd(7)} UTF-8=[${utf8}]  &#${cp};`;
      })
      .join('\n');
  }
  if (uniIn) uniIn.addEventListener('input', () => { showAsciiTable = false; renderUnicodeOrAscii(); });
  if (asciiToggle) {
    asciiToggle.addEventListener('click', () => {
      showAsciiTable = !showAsciiTable;
      renderUnicodeOrAscii();
    });
  }
  renderUnicodeOrAscii();

  // 3. TOTP 2FA Code Generator (Tab 2)
  const totpSecret = document.getElementById('dev-totp-secret');
  const totpCode = document.getElementById('dev-totp-code');
  const totpTimer = document.getElementById('dev-totp-timer');
  const totpFill = document.getElementById('dev-totp-fill');
  const totpRand = document.getElementById('dev-totp-rand');
  const totpCopy = document.getElementById('dev-totp-copy');

  async function refreshTotp() {
    if (!totpSecret || !totpCode) return;
    const rem = 30 - (Math.floor(Date.now() / 1000) % 30);
    if (totpTimer) totpTimer.textContent = `${rem}s`;
    if (totpFill) totpFill.style.width = `${(rem / 30) * 100}%`;
    const code = await generateTotp(totpSecret.value);
    totpCode.textContent = code.length === 6 ? `${code.slice(0, 3)} ${code.slice(3)}` : code;
  }
  if (totpSecret) {
    totpSecret.addEventListener('input', refreshTotp);
    refreshTotp();
    setInterval(refreshTotp, 1000);
  }
  if (totpRand && totpSecret) {
    totpRand.addEventListener('click', () => {
      const b = new Uint8Array(16);
      crypto.getRandomValues(b);
      totpSecret.value = Array.from(b, (x) => B32[x & 31]).join('');
      refreshTotp();
    });
  }
  if (totpCopy && totpCode) {
    totpCopy.addEventListener('click', () => copyText(totpCode.textContent.replace(/\s+/g, ''), 'Copied 6-digit TOTP code'));
  }

  // 4. RSA-2048 / ECDSA / OpenSSH Keypair Generator (Tab 2)
  const keyAlgo = document.getElementById('dev-key-algo');
  const keyGenBtn = document.getElementById('dev-key-gen');
  const keyPub = document.getElementById('dev-key-pub');
  const keyPriv = document.getElementById('dev-key-priv');
  const keyCopyPub = document.getElementById('dev-key-copy-pub');
  const keyCopyPriv = document.getElementById('dev-key-copy-priv');

  if (keyGenBtn && keyPub && keyPriv) {
    keyGenBtn.addEventListener('click', async () => {
      if (!window.crypto?.subtle) {
        showToast('Web Crypto unavailable');
        return;
      }
      keyGenBtn.disabled = true;
      keyGenBtn.textContent = 'Generating…';
      try {
        const algo = keyAlgo?.value || 'rsa-2048';
        let pair;
        if (algo === 'ecdsa-p256') {
          pair = await crypto.subtle.generateKey({ name: 'ECDSA', namedCurve: 'P-256' }, true, ['sign', 'verify']);
          const spki = await crypto.subtle.exportKey('spki', pair.publicKey);
          const pkcs8 = await crypto.subtle.exportKey('pkcs8', pair.privateKey);
          keyPub.value = bytesToPem(spki, 'PUBLIC KEY');
          keyPriv.value = bytesToPem(pkcs8, 'PRIVATE KEY');
        } else {
          pair = await crypto.subtle.generateKey(
            { name: 'RSASSA-PKCS1-v1_5', modulusLength: 2048, publicExponent: new Uint8Array([1, 0, 1]), hash: 'SHA-256' },
            true,
            ['sign', 'verify']
          );
          const jwkPub = await crypto.subtle.exportKey('jwk', pair.publicKey);
          const spki = await crypto.subtle.exportKey('spki', pair.publicKey);
          const pkcs8 = await crypto.subtle.exportKey('pkcs8', pair.privateKey);
          keyPub.value = `# OpenSSH Public Key\n${jwkToOpenSshRsa(jwkPub)}\n\n# SPKI PEM\n${bytesToPem(spki, 'PUBLIC KEY')}`;
          keyPriv.value = bytesToPem(pkcs8, 'PRIVATE KEY');
        }
        trackEvent('dev_keygen', { algo });
        showToast('Generated keypair locally via Web Crypto');
      } catch (err) {
        showToast(err.message || 'Keypair generation failed');
      } finally {
        keyGenBtn.disabled = false;
        keyGenBtn.textContent = 'Generate';
      }
    });
  }
  if (keyCopyPub && keyPub) keyCopyPub.addEventListener('click', () => copyText(keyPub.value, 'Copied public key'));
  if (keyCopyPriv && keyPriv) keyCopyPriv.addEventListener('click', () => copyText(keyPriv.value, 'Copied private key'));

  // 5. HTTP Request Builder, Live fetch() & User-Agent / Browser Info (Tab 5)
  const reqMethod = document.getElementById('dev-req-method');
  const reqUrl = document.getElementById('dev-req-url');
  const reqHeaders = document.getElementById('dev-req-headers');
  const reqBody = document.getElementById('dev-req-body');
  const reqOut = document.getElementById('dev-req-out');
  const reqToCurl = document.getElementById('dev-req-tocurl');
  const reqToHttpie = document.getElementById('dev-req-tohttpie');
  const reqSend = document.getElementById('dev-req-send');

  function getReqParts() {
    const method = reqMethod?.value || 'GET';
    const url = reqUrl?.value.trim() || '';
    let headers = {};
    if (reqHeaders?.value.trim()) {
      headers = JSON.parse(reqHeaders.value);
    }
    const body = reqBody?.value.trim() || '';
    return { method, url, headers, body };
  }

  if (reqToCurl && reqOut) {
    reqToCurl.addEventListener('click', () => {
      try {
        const { method, url, headers, body } = getReqParts();
        const parts = [`curl -X ${method} '${url}'`];
        for (const [k, v] of Object.entries(headers)) parts.push(`-H '${k}: ${v}'`);
        if (body && method !== 'GET') parts.push(`-d '${body}'`);
        reqOut.textContent = parts.join(' \\\n  ');
      } catch {
        showToast('Invalid JSON in Headers field');
      }
    });
  }
  if (reqToHttpie && reqOut) {
    reqToHttpie.addEventListener('click', () => {
      try {
        const { method, url, headers, body } = getReqParts();
        const parts = [`http ${method} ${url}`];
        for (const [k, v] of Object.entries(headers)) parts.push(`'${k}:${v}'`);
        reqOut.textContent = body && method !== 'GET' ? `echo '${body}' | ${parts.join(' ')}` : parts.join(' ');
      } catch {
        showToast('Invalid JSON in Headers field');
      }
    });
  }
  if (reqSend && reqOut) {
    reqSend.addEventListener('click', async () => {
      try {
        const { method, url, headers, body } = getReqParts();
        if (!/^https?:\/\//i.test(url)) {
          showToast('URL must start with http:// or https://');
          return;
        }
        reqOut.textContent = 'Sending request…';
        const t0 = performance.now();
        const opts = { method, headers };
        if (body && method !== 'GET') opts.body = body;
        const res = await fetch(url, opts);
        const txt = await res.text();
        const ms = Math.round(performance.now() - t0);
        reqOut.textContent = `HTTP ${res.status} ${res.statusText} (${ms} ms)\nContent-Type: ${res.headers.get('content-type') || 'unknown'}\n\n${txt.slice(0, 4000)}`;
      } catch (err) {
        reqOut.textContent = `✕ Request blocked or failed (${err.message}). Note: target server must allow browser CORS.`;
      }
    });
  }

  const uaIn = document.getElementById('dev-ua-in');
  const uaOut = document.getElementById('dev-ua-out');
  function syncUa() {
    if (!uaOut) return;
    const ua = (uaIn?.value || '').trim() || navigator.userAgent;
    const browser =
      /Edg\/([\d.]+)/.exec(ua)?.[0] ||
      /Firefox\/([\d.]+)/.exec(ua)?.[0] ||
      /Chrome\/([\d.]+)/.exec(ua)?.[0] ||
      /Version\/([\d.]+).*Safari/.exec(ua)?.[0] ||
      'Unknown';
    const os = /Windows NT/.test(ua)
      ? 'Windows'
      : /Mac OS X/.test(ua)
        ? 'macOS'
        : /Android/.test(ua)
          ? 'Android'
          : /iPhone|iPad/.test(ua)
            ? 'iOS'
            : /Linux/.test(ua)
              ? 'Linux'
              : 'Other';
    const device = /Mobile|Android|iPhone/.test(ua) ? 'Mobile' : /iPad|Tablet/.test(ua) ? 'Tablet' : 'Desktop';
    uaOut.textContent = [
      `Browser:  ${browser}`,
      `OS:       ${os} (${device})`,
      `Viewport: ${window.innerWidth} × ${window.innerHeight} @ ${window.devicePixelRatio || 1}x DPR`,
      `Screen:   ${screen.width} × ${screen.height}`,
      `CPU/Lang: ${navigator.hardwareConcurrency || '?'} cores · ${navigator.language}`,
      `Timezone: ${Intl.DateTimeFormat().resolvedOptions().timeZone}`,
    ].join('\n');
  }
  if (uaIn) {
    uaIn.value = navigator.userAgent;
    uaIn.addEventListener('input', syncUa);
  }
  syncUa();

  // 6. Code & SQL Extras (Tab 6)
  const codeIn = document.getElementById('dev-code-in');
  const codeOut = document.getElementById('dev-code-out');
  const jpathIn = document.getElementById('dev-jpath-in');
  const sqlInsertBtn = document.getElementById('dev-sql-insert');
  const sqlInBtn = document.getElementById('dev-sql-in');
  const jsonSchemaBtn = document.getElementById('dev-json-schema');
  const jsonEscBtn = document.getElementById('dev-json-esc');
  const jsonUnescBtn = document.getElementById('dev-json-unesc');
  const htmlFmtBtn = document.getElementById('dev-html-fmt');
  const htmlMinBtn = document.getElementById('dev-html-min');

  if (sqlInsertBtn) {
    sqlInsertBtn.addEventListener('click', () => {
      try {
        codeOut.value = dataToSqlInsert(codeIn.value, jpathIn?.value);
      } catch (err) {
        showToast(err.message);
      }
    });
  }
  if (sqlInBtn) {
    sqlInBtn.addEventListener('click', () => {
      codeOut.value = linesToSqlIn(codeIn.value);
    });
  }
  if (jsonSchemaBtn) {
    jsonSchemaBtn.addEventListener('click', () => {
      try {
        const parsed = JSON.parse(codeIn.value);
        codeOut.value = JSON.stringify(
          { $schema: 'https://json-schema.org/draft/2020-12/schema', ...inferJsonSchema(parsed) },
          null,
          2
        );
      } catch {
        showToast('Paste valid JSON into Input first');
      }
    });
  }
  if (jsonEscBtn) {
    jsonEscBtn.addEventListener('click', () => {
      codeOut.value = JSON.stringify(codeIn.value);
    });
  }
  if (jsonUnescBtn) {
    jsonUnescBtn.addEventListener('click', () => {
      try {
        const val = codeIn.value.trim();
        codeOut.value = JSON.parse(val.startsWith('"') ? val : `"${val}"`);
      } catch {
        showToast('Invalid JSON-escaped string');
      }
    });
  }
  if (htmlFmtBtn) htmlFmtBtn.addEventListener('click', () => (codeOut.value = formatHtml(codeIn.value)));
  if (htmlMinBtn) htmlMinBtn.addEventListener('click', () => (codeOut.value = minifyHtml(codeIn.value)));

  // 7. IP Range -> CIDR, IPv4 Formats & IPv6 Expand/Compress (Tab 8)
  const ipRangeIn = document.getElementById('dev-iprange-in');
  const ipRangeOut = document.getElementById('dev-iprange-out');
  function syncIpRange() {
    if (!ipRangeIn || !ipRangeOut) return;
    const raw = ipRangeIn.value.trim();
    if (raw.includes('-')) {
      const [a, b] = raw.split('-').map((s) => parseIpv4Int(s));
      if (a === null || b === null || a > b) {
        ipRangeOut.textContent = '✕ Invalid IPv4 range (expected e.g. 192.168.1.0 - 192.168.1.255)';
        return;
      }
      const cidrs = ipRangeToCidrs(a, b);
      ipRangeOut.textContent = `CIDRs (${cidrs.length}): ${cidrs.join(', ')}\nTotal IPs: ${(b - a + 1).toLocaleString()}`;
    } else {
      const ip = parseIpv4Int(raw);
      if (ip === null) {
        ipRangeOut.textContent = '✕ Enter an IPv4 address or start - end range';
        return;
      }
      ipRangeOut.textContent = [
        `Decimal: ${ip}`,
        `Hex:     0x${ip.toString(16).toUpperCase().padStart(8, '0')}`,
        `Binary:  ${ip.toString(2).padStart(32, '0').replace(/(.{8})/g, '$1.').slice(0, -1)}`,
      ].join('\n');
    }
  }
  if (ipRangeIn) {
    ipRangeIn.addEventListener('input', syncIpRange);
    syncIpRange();
  }

  const ipv6In = document.getElementById('dev-ipv6-in');
  const ipv6Out = document.getElementById('dev-ipv6-out');
  function syncIpv6() {
    if (!ipv6In || !ipv6Out) return;
    const res = expandIpv6(ipv6In.value);
    ipv6Out.textContent = res
      ? `Expanded:   ${res.expanded}\nCompressed: ${res.compressed}`
      : '✕ Invalid IPv6 address (e.g. 2001:db8::1)';
  }
  if (ipv6In) {
    ipv6In.addEventListener('input', syncIpv6);
    syncIpv6();
  }

  // 8. Frontend CSS Calculators (Tab 9)
  const cssPx = document.getElementById('dev-css-px');
  const cssRoot = document.getElementById('dev-css-root');
  const cssVw = document.getElementById('dev-css-vw');
  const cssCols = document.getElementById('dev-css-cols');
  const cssGap = document.getElementById('dev-css-gap');
  const clampMin = document.getElementById('dev-clamp-min');
  const clampMax = document.getElementById('dev-clamp-max');
  const cssCalcOut = document.getElementById('dev-css-calc-out');

  function syncCssCalcs() {
    if (!cssCalcOut) return;
    const px = Number(cssPx?.value) || 16;
    const root = Math.max(1, Number(cssRoot?.value) || 16);
    const vw = Math.max(320, Number(cssVw?.value) || 1440);
    const cols = Math.max(1, Number(cssCols?.value) || 12);
    const gap = Math.max(0, Number(cssGap?.value) || 16);
    const cMin = Number(clampMin?.value) || 16;
    const cMax = Number(clampMax?.value) || 32;

    const rem = (px / root).toFixed(4).replace(/\.?0+$/, '');
    const vwPct = ((px / vw) * 100).toFixed(3).replace(/\.?0+$/, '');
    const colW = ((vw - gap * (cols - 1)) / cols).toFixed(1);
    const phi = 1.61803398875;
    const slope = ((cMax - cMin) / (1440 - 375)) * 100;
    const intercept = cMin - (slope / 100) * 375;
    const clampCss = `clamp(${(cMin / root).toFixed(3)}rem, ${(intercept / root).toFixed(3)}rem + ${slope.toFixed(3)}vw, ${(cMax / root).toFixed(3)}rem)`;

    cssCalcOut.textContent = [
      `px ↔ rem:     ${px}px = ${rem}rem  (root ${root}px)`,
      `Viewport:     ${px}px @ ${vw}px = ${vwPct}vw`,
      `Fluid clamp:  ${clampCss}`,
      `CSS Grid:     ${cols} cols · ${gap}px gap @ ${vw}px → ${colW}px/col`,
      `Golden Ratio: ${(px / phi).toFixed(1)}px ← ${px}px → ${(px * phi).toFixed(1)}px (φ = 1.618)`,
    ].join('\n');
  }
  [cssPx, cssRoot, cssVw, cssCols, cssGap, clampMin, clampMax]
    .filter(Boolean)
    .forEach((el) => el.addEventListener('input', syncCssCalcs));
  syncCssCalcs();

  // 9. Git & GitHub Helpers (Tab 10)
  const giChips = document.getElementById('dev-gi-chips');
  const giOut = document.getElementById('dev-gi-out');
  const giCopy = document.getElementById('dev-gi-copy');

  function syncGitignore() {
    if (!giChips || !giOut) return;
    const active = Array.from(giChips.querySelectorAll('.dev-mini-chip.active')).map((b) => b.dataset.gi);
    giOut.value = active.map((k) => GITIGNORE_BLOCKS[k]).filter(Boolean).join('\n\n') || '# Select presets above';
  }
  if (giChips) {
    giChips.addEventListener('click', (e) => {
      const chip = e.target.closest('.dev-mini-chip');
      if (!chip) return;
      chip.classList.toggle('active');
      syncGitignore();
    });
    syncGitignore();
  }
  if (giCopy && giOut) giCopy.addEventListener('click', () => copyText(giOut.value, 'Copied .gitignore'));

  const gitType = document.getElementById('dev-git-type');
  const gitScope = document.getElementById('dev-git-scope');
  const gitBreak = document.getElementById('dev-git-breaking');
  const gitMsg = document.getElementById('dev-git-msg');
  const gitOut = document.getElementById('dev-git-out');

  function syncGitCommit() {
    if (!gitOut) return;
    const type = gitType?.value || 'feat';
    const scope = (gitScope?.value || '').trim();
    const bang = gitBreak?.checked ? '!' : '';
    const msg = (gitMsg?.value || '').trim() || 'update module';
    const commit = `${type}${scope ? `(${scope})` : ''}${bang}: ${msg}`;
    const slug = `${scope ? `${scope}-` : ''}${msg}`
      .toLowerCase()
      .replace(/[^a-z0-9]+/g, '-')
      .replace(/^-+|-+$/g, '')
      .slice(0, 56);
    gitOut.textContent = `Commit: git commit -m "${commit}"\nBranch: ${type}/${slug}`;
  }
  [gitType, gitScope, gitBreak, gitMsg].filter(Boolean).forEach((el) => el.addEventListener('input', syncGitCommit));
  if (gitBreak) gitBreak.addEventListener('change', syncGitCommit);
  syncGitCommit();

  const ghIn = document.getElementById('dev-gh-in');
  const ghOut = document.getElementById('dev-gh-out');
  function syncGithubUrl() {
    if (!ghIn || !ghOut) return;
    try {
      const u = new URL(ghIn.value.trim());
      const parts = u.pathname.replace(/^\/+|\/+$/g, '').split('/');
      if (parts.length < 2) throw new Error('Expected github.com/owner/repo');
      const [owner, repo, kind, ref, ...rest] = parts;
      const cleanRepo = repo.replace(/\.git$/, '');
      const lines = [
        `Owner/Repo: ${owner}/${cleanRepo}`,
        `HTTPS:      https://github.com/${owner}/${cleanRepo}.git`,
        `SSH:        git@github.com:${owner}/${cleanRepo}.git`,
      ];
      if (kind === 'blob' && ref && rest.length) {
        lines.push(`Raw URL:    https://raw.githubusercontent.com/${owner}/${cleanRepo}/${ref}/${rest.join('/')}`);
      } else if (kind) {
        lines.push(`Resource:   ${kind}${ref ? `/${ref}` : ''}`);
      }
      ghOut.textContent = lines.join('\n');
    } catch {
      ghOut.textContent = '✕ Enter a GitHub URL (e.g. https://github.com/owner/repo/blob/main/README.md)';
    }
  }
  if (ghIn) {
    ghIn.addEventListener('input', syncGithubUrl);
    syncGithubUrl();
  }

  const gitCmdSearch = document.getElementById('dev-gitcmd-search');
  const gitCmdOut = document.getElementById('dev-gitcmd-out');
  function syncGitCmds() {
    if (!gitCmdOut) return;
    const q = (gitCmdSearch?.value || '').trim().toLowerCase();
    const hits = GIT_CHEATSHEET.filter(([cmd, desc]) => !q || cmd.toLowerCase().includes(q) || desc.toLowerCase().includes(q));
    gitCmdOut.textContent = hits.length
      ? hits.map(([c, d]) => `${c}\n  → ${d}`).join('\n')
      : 'No matching Git commands.';
  }
  if (gitCmdSearch) gitCmdSearch.addEventListener('input', syncGitCmds);
  syncGitCmds();

  // 10. Mock Data Generator (Tab 10)
  const mockRowsSel = document.getElementById('dev-mock-rows');
  const mockFmtSel = document.getElementById('dev-mock-fmt');
  const mockGenBtn = document.getElementById('dev-mock-gen');
  const mockCopyBtn = document.getElementById('dev-mock-copy');
  const mockOut = document.getElementById('dev-mock-out');

  function runMockGen() {
    if (!mockOut) return;
    const count = Number(mockRowsSel?.value) || 5;
    const fmt = mockFmtSel?.value || 'json';
    const rows = generateMockRows(count);
    if (fmt === 'csv') {
      const cols = Object.keys(rows[0]);
      mockOut.value = [cols.join(','), ...rows.map((r) => cols.map((c) => r[c]).join(','))].join('\n');
    } else if (fmt === 'sql') {
      mockOut.value = dataToSqlInsert(JSON.stringify(rows), 'users');
    } else {
      mockOut.value = JSON.stringify(rows, null, 2);
    }
  }
  if (mockGenBtn) mockGenBtn.addEventListener('click', runMockGen);
  if (mockRowsSel) mockRowsSel.addEventListener('change', runMockGen);
  if (mockFmtSel) mockFmtSel.addEventListener('change', runMockGen);
  if (mockCopyBtn && mockOut) mockCopyBtn.addEventListener('click', () => copyText(mockOut.value, 'Copied mock dataset'));
  runMockGen();
}
