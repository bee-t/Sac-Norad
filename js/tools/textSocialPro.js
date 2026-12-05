import { showToast } from '../utils.js';

// Unicode Font Maps (9 Fancy Text styles + Plain Normalizer)
function mapAlphaNum(str, upperBase, lowerBase, digitBase = null) {
  return Array.from(str, (ch) => {
    const c = ch.codePointAt(0);
    if (c >= 65 && c <= 90) return String.fromCodePoint(upperBase + (c - 65));
    if (c >= 97 && c <= 122) return String.fromCodePoint(lowerBase + (c - 97));
    if (digitBase !== null && c >= 48 && c <= 57) return String.fromCodePoint(digitBase + (c - 48));
    return ch;
  }).join('');
}

const SMALL_CAPS = 'ᴀʙᴄᴅᴇꜰɢʜɪᴊᴋʟᴍɴᴏᴘǫʀꜱᴛᴜᴠᴡxʏᴢ';
const UPSIDE_MAP = Object.fromEntries(
  Array.from('abcdefghijklmnopqrstuvwxyzABCDEFGHIJKLMNOPQRSTUVWXYZ1234567890?!.,').map((c, i) => [
    c,
    Array.from('ɐqɔpǝɟƃɥᴉɾʞlɯuodbɹsʇnʌʍxʎz∀qƆpƎℲפHIſʞ˥WNOԀQɹS┴∩ΛMX⅄ZƖᄅƐㄣϛ9ㄥ860¿¡˙\'')[i] || c,
  ])
);

function buildFancyVariants(raw) {
  const s = (raw || 'Sac-Norad Studio').slice(0, 120);
  return [
    ['Bold Serif', mapAlphaNum(s, 0x1d400, 0x1d41a, 0x1d7ce)],
    ['Italic Serif', mapAlphaNum(s, 0x1d434, 0x1d44e).replace(/\u{1d455}/gu, 'ℎ')],
    ['Bold Script', mapAlphaNum(s, 0x1d4d0, 0x1d4ea)],
    ['Monospace', mapAlphaNum(s, 0x1d670, 0x1d68a, 0x1d7f6)],
    ['Bubble', mapAlphaNum(s, 0x24b6, 0x24d0)],
    ['Small Caps', Array.from(s, (c) => (c >= 'a' && c <= 'z' ? SMALL_CAPS[c.charCodeAt(0) - 97] : c)).join('')],
    ['Strikethrough', Array.from(s, (c) => (c === ' ' ? ' ' : c + '\u0336')).join('')],
    ['Upside Down', Array.from(s, (c) => UPSIDE_MAP[c] || c).reverse().join('')],
    ['Fullwidth', Array.from(s, (c) => (c.charCodeAt(0) >= 33 && c.charCodeAt(0) <= 126 ? String.fromCharCode(c.charCodeAt(0) + 0xfee0) : c)).join('')],
  ];
}

const LOREM_PARAS = [
  'Local-first software keeps every document, dataset, and creative asset safely inside your own device memory with zero third-party uploads.',
  'Modern web platforms provide cryptographic hashing, canvas image rendering, audio synthesis, and offline caching directly inside the browser sandbox.',
  'Clean typography, generous spacing, and consistent visual hierarchy turn dense developer utilities into calm, fast everyday tools.',
  'Automated browser testing verifies every workflow across desktop and mobile viewports before a single byte reaches production.',
  'Privacy by architecture means users never have to trust a server policy because no file ever leaves their tab.',
];

function splitSocialThread(text, limit = 272) {
  const words = (text || '').trim().split(/\s+/).filter(Boolean);
  if (!words.length) return [];
  const chunks = [];
  let cur = '';
  for (const w of words) {
    const test = cur ? `${cur} ${w}` : w;
    if (test.length > limit && cur) {
      chunks.push(cur);
      cur = w;
    } else {
      cur = test;
    }
  }
  if (cur) chunks.push(cur);
  return chunks.map((c, i) => `${i + 1}/${chunks.length} ${c}`);
}

export function initTextSocialPro() {
  const host = document.getElementById('dev-text-pro-host');
  const txtIn = document.getElementById('dev-txt-in');
  if (!host || !txtIn) return;

  host.innerHTML = `
<div class="two-col-io">
  <div class="panel-elevated">
    <div class="toolbar-row">
      <h2 class="panel-title" style="margin:0;">Find &amp; Replace · Lines · Lorem Ipsum</h2>
      <div style="display:flex;gap:6px;flex-wrap:wrap;">
        <button type="button" id="txtp-rev" class="btn btn-ghost btn-sm">Reverse</button>
        <button type="button" id="txtp-shuf" class="btn btn-ghost btn-sm">Shuffle</button>
        <button type="button" id="txtp-num" class="btn btn-ghost btn-sm">Number Lines</button>
        <button type="button" id="txtp-lorem" class="btn btn-secondary btn-sm">+ Lorem Ipsum</button>
      </div>
    </div>
    <div class="inv-grid-3" style="margin-bottom:8px;">
      <input id="txtp-find" class="input" type="text" placeholder="Find text or /regex/" />
      <input id="txtp-repl" class="input" type="text" placeholder="Replace with…" />
      <button type="button" id="txtp-run-repl" class="btn btn-primary btn-sm">Replace All</button>
    </div>
    <div style="display:flex;gap:6px;flex-wrap:wrap;align-items:center;">
      <label style="font-size:12px;display:inline-flex;align-items:center;gap:5px;cursor:pointer;margin-right:6px;">
        <input id="txtp-rx" type="checkbox" /> Regex
      </label>
      <button type="button" id="txtp-hash" class="btn btn-secondary btn-sm">Extract #Tags</button>
      <button type="button" id="txtp-ment" class="btn btn-secondary btn-sm">Extract @Mentions</button>
      <button type="button" id="txtp-nums" class="btn btn-secondary btn-sm">Extract Numbers</button>
      <button type="button" id="txtp-plain" class="btn btn-ghost btn-sm">Fancy → Plain</button>
    </div>
  </div>

  <div class="panel-elevated">
    <div class="toolbar-row">
      <h2 class="panel-title" style="margin:0;">Social Counters &amp; X Thread Splitter</h2>
      <button type="button" id="txtp-thread-btn" class="btn btn-secondary btn-sm">Split Thread (280)</button>
    </div>
    <div id="txtp-social-bars" class="hash-box" style="margin-bottom:8px;">—</div>
    <pre id="txtp-thread-out" class="code-pre" style="min-height:76px;max-height:150px;overflow:auto;">Click "Split Thread" to break long copy above into numbered 1/N posts…</pre>
  </div>
</div>

<div class="panel-elevated">
  <h2 class="panel-title">9 Fancy Unicode Text Styles (Click Any to Copy)</h2>
  <div id="txtp-fancy-grid" class="dev-case-grid"></div>
</div>
`;

  const fancyGrid = document.getElementById('txtp-fancy-grid');
  const socialBars = document.getElementById('txtp-social-bars');
  const threadOut = document.getElementById('txtp-thread-out');

  function syncTextPro() {
    const val = txtIn.value;
    const len = val.length;
    socialBars.textContent = `X/Twitter: ${len}/280 (${len <= 280 ? 'OK' : `+${len - 280} over`})  ·  LinkedIn: ${len}/3000  ·  Instagram: ${len}/2200  ·  YT Title: ${len}/100`;

    const firstLine = val.split(/\r?\n/).find((l) => l.trim()) || val;
    fancyGrid.innerHTML = '';
    for (const [name, outVal] of buildFancyVariants(firstLine)) {
      const card = document.createElement('button');
      card.type = 'button';
      card.className = 'dev-case-card';
      card.dataset.fancyName = name;
      card.innerHTML = `<span class="dev-case-name">${name}</span><span class="dev-case-val"></span>`;
      card.querySelector('.dev-case-val').textContent = outVal;
      card.addEventListener('click', async () => {
        try {
          await navigator.clipboard.writeText(outVal);
          showToast(`Copied ${name}`);
        } catch {
          showToast('Select and copy manually');
        }
      });
      fancyGrid.appendChild(card);
    }
  }

  txtIn.addEventListener('input', syncTextPro);
  syncTextPro();

  const triggerTxt = () => txtIn.dispatchEvent(new Event('input', { bubbles: true }));

  document.getElementById('txtp-run-repl').addEventListener('click', () => {
    const f = document.getElementById('txtp-find').value;
    const r = document.getElementById('txtp-repl').value;
    if (!f) return;
    try {
      const rx = document.getElementById('txtp-rx').checked
        ? new RegExp(f, 'g')
        : new RegExp(f.replace(/[.*+?^${}()|[\]\\]/g, '\\$&'), 'g');
      txtIn.value = txtIn.value.replace(rx, r);
      triggerTxt();
      showToast('Replaced matches');
    } catch (e) {
      showToast(e.message || 'Invalid regex');
    }
  });

  document.getElementById('txtp-rev').addEventListener('click', () => {
    txtIn.value = txtIn.value.split(/\r?\n/).reverse().join('\n');
    triggerTxt();
  });
  document.getElementById('txtp-shuf').addEventListener('click', () => {
    const arr = txtIn.value.split(/\r?\n/);
    for (let i = arr.length - 1; i > 0; i--) {
      const j = Math.floor(Math.random() * (i + 1));
      [arr[i], arr[j]] = [arr[j], arr[i]];
    }
    txtIn.value = arr.join('\n');
    triggerTxt();
  });
  document.getElementById('txtp-num').addEventListener('click', () => {
    txtIn.value = txtIn.value.split(/\r?\n/).map((l, i) => `${i + 1}. ${l}`).join('\n');
    triggerTxt();
  });
  document.getElementById('txtp-lorem').addEventListener('click', () => {
    txtIn.value = LOREM_PARAS.slice(0, 3).join('\n\n');
    triggerTxt();
  });
  document.getElementById('txtp-hash').addEventListener('click', () => {
    const m = Array.from(new Set(txtIn.value.match(/#[A-Za-z0-9_]+/g) || []));
    if (!m.length) return showToast('No #hashtags found');
    txtIn.value = m.join('\n');
    triggerTxt();
  });
  document.getElementById('txtp-ment').addEventListener('click', () => {
    const m = Array.from(new Set(txtIn.value.match(/@[A-Za-z0-9_]+/g) || []));
    if (!m.length) return showToast('No @mentions found');
    txtIn.value = m.join('\n');
    triggerTxt();
  });
  document.getElementById('txtp-nums').addEventListener('click', () => {
    const m = txtIn.value.match(/-?\d+(?:\.\d+)?/g) || [];
    if (!m.length) return showToast('No numbers found');
    txtIn.value = m.join('\n');
    triggerTxt();
  });
  document.getElementById('txtp-plain').addEventListener('click', () => {
    txtIn.value = txtIn.value.normalize('NFKD').replace(/[\u0300-\u036f\u0336]/g, '');
    triggerTxt();
    showToast('Normalized fancy Unicode → plain text');
  });
  document.getElementById('txtp-thread-btn').addEventListener('click', () => {
    const tweets = splitSocialThread(txtIn.value);
    threadOut.textContent = tweets.length ? tweets.join('\n\n') : 'Enter text above to split into a thread.';
  });
}
