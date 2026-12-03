import {
  formatBytes,
  sanitizeFilename,
  downloadBlob,
  showToast,
  bindDropzone,
  ensureJsZip,
  trackEvent,
} from '../utils.js';
import { registerToolLoader } from '../handoff.js';

const MAGIC = new Uint8Array([0x53, 0x41, 0x43, 0x31]); // 'SAC1'
const PBKDF2_ITERATIONS = 310000;

const WORDLIST = [
  'amber', 'anchor', 'apple', 'atlas', 'aurora', 'bamboo', 'beacon', 'breeze',
  'canyon', 'cedar', 'cinder', 'cobalt', 'comet', 'copper', 'coral', 'crest',
  'delta', 'dune', 'echo', 'ember', 'falcon', 'fern', 'fjord', 'flint',
  'forest', 'frost', 'glacier', 'granite', 'harbor', 'haven', 'hazel', 'horizon',
  'indigo', 'island', 'ivory', 'jasper', 'juniper', 'kestrel', 'lagoon', 'lantern',
  'laurel', 'linen', 'lotus', 'maple', 'marble', 'meadow', 'meteor', 'mist',
  'monarch', 'nebula', 'nordic', 'oak', 'oasis', 'olive', 'onyx', 'orbit',
  'orchid', 'osprey', 'pacific', 'pebble', 'phoenix', 'pine', 'pluto', 'prism',
  'quartz', 'raven', 'redwood', 'ridge', 'ripple', 'river', 'saffron', 'sierra',
  'silver', 'slate', 'solar', 'spruce', 'summit', 'timber', 'topaz', 'tundra',
  'valley', 'velvet', 'verge', 'voyage', 'walnut', 'willow', 'zephyr', 'zenith',
];

function randomInt(max) {
  const arr = new Uint32Array(1);
  crypto.getRandomValues(arr);
  return arr[0] % max;
}

export function generatePassphrase(wordCount = 4) {
  const words = [];
  for (let i = 0; i < wordCount; i++) {
    words.push(WORDLIST[randomInt(WORDLIST.length)]);
  }
  const num = 10 + randomInt(90);
  return `${words.join('-')}-${num}`;
}

function evaluateStrength(pw) {
  if (!pw) return { label: 'Enter a password', cls: 'badge-neutral' };
  let score = 0;
  if (pw.length >= 8) score++;
  if (pw.length >= 14) score++;
  if (pw.length >= 20) score++;
  if (/[a-z]/.test(pw) && /[A-Z]/.test(pw)) score++;
  if (/\d/.test(pw)) score++;
  if (/[^a-zA-Z0-9]/.test(pw)) score++;

  if (score <= 1) return { label: 'Weak — use 12+ characters', cls: 'badge-neutral' };
  if (score <= 3) return { label: 'Fair — add length or symbols', cls: 'badge-neutral' };
  if (score <= 4) return { label: 'Strong', cls: 'badge-success' };
  return { label: 'Excellent (AES-256 ready)', cls: 'badge-success' };
}

async function deriveAesKey(password, salt, usages) {
  const enc = new TextEncoder();
  const keyMaterial = await crypto.subtle.importKey(
    'raw',
    enc.encode(password),
    'PBKDF2',
    false,
    ['deriveKey']
  );
  return crypto.subtle.deriveKey(
    {
      name: 'PBKDF2',
      salt,
      iterations: PBKDF2_ITERATIONS,
      hash: 'SHA-256',
    },
    keyMaterial,
    { name: 'AES-GCM', length: 256 },
    false,
    usages
  );
}

export async function encryptFileAesGcm(file, password) {
  const salt = crypto.getRandomValues(new Uint8Array(16));
  const iv = crypto.getRandomValues(new Uint8Array(12));
  const key = await deriveAesKey(password, salt, ['encrypt']);

  const metaJson = new TextEncoder().encode(
    JSON.stringify({
      name: file.name || 'file',
      type: file.type || 'application/octet-stream',
      size: file.size,
    })
  );
  const rawBytes = new Uint8Array(await file.arrayBuffer());

  // Plaintext packet: [2-byte big-endian meta length][meta UTF-8][file bytes]
  const plain = new Uint8Array(2 + metaJson.byteLength + rawBytes.byteLength);
  new DataView(plain.buffer).setUint16(0, metaJson.byteLength, false);
  plain.set(metaJson, 2);
  plain.set(rawBytes, 2 + metaJson.byteLength);

  const cipherBuf = await crypto.subtle.encrypt({ name: 'AES-GCM', iv }, key, plain);
  const cipher = new Uint8Array(cipherBuf);

  // Output envelope: ['SAC1' (4B)][salt (16B)][iv (12B)][AES-GCM ciphertext + 16B tag]
  const out = new Uint8Array(4 + 16 + 12 + cipher.byteLength);
  out.set(MAGIC, 0);
  out.set(salt, 4);
  out.set(iv, 20);
  out.set(cipher, 32);

  return new Blob([out], { type: 'application/octet-stream' });
}

export async function decryptFileAesGcm(encryptedFile, password) {
  const bytes = new Uint8Array(await encryptedFile.arrayBuffer());
  if (bytes.byteLength < 4 + 16 + 12 + 18) {
    throw new Error('Not a valid Sac-Norad vault file.');
  }
  for (let i = 0; i < 4; i++) {
    if (bytes[i] !== MAGIC[i]) {
      throw new Error('Unrecognized file format (expected a .sacvault file).');
    }
  }

  const salt = bytes.slice(4, 20);
  const iv = bytes.slice(20, 32);
  const cipher = bytes.slice(32);

  const key = await deriveAesKey(password, salt, ['decrypt']);
  let plainBuf;
  try {
    plainBuf = await crypto.subtle.decrypt({ name: 'AES-GCM', iv }, key, cipher);
  } catch {
    throw new Error('Wrong password or file was modified.');
  }

  const plain = new Uint8Array(plainBuf);
  const metaLen = new DataView(plain.buffer).getUint16(0, false);
  if (2 + metaLen > plain.byteLength) {
    throw new Error('Corrupted vault header.');
  }
  const meta = JSON.parse(new TextDecoder().decode(plain.slice(2, 2 + metaLen)));
  const fileData = plain.slice(2 + metaLen);
  const blob = new Blob([fileData], { type: meta.type || 'application/octet-stream' });
  return {
    blob,
    name: meta.name || 'restored-file',
    type: meta.type || 'application/octet-stream',
    size: fileData.byteLength,
  };
}

export function initFileVault() {
  const tabLock = document.getElementById('vault-tab-lock');
  const tabUnlock = document.getElementById('vault-tab-unlock');
  const paneLock = document.getElementById('vault-pane-lock');
  const paneUnlock = document.getElementById('vault-pane-unlock');

  function setTab(mode) {
    const isLock = mode === 'lock';
    tabLock.classList.toggle('active', isLock);
    tabUnlock.classList.toggle('active', !isLock);
    paneLock.classList.toggle('hidden', !isLock);
    paneUnlock.classList.toggle('hidden', isLock);
  }

  tabLock.addEventListener('click', () => setTab('lock'));
  tabUnlock.addEventListener('click', () => setTab('unlock'));

  // Lock (Encrypt)
  const lockDropzone = document.getElementById('vault-lock-dropzone');
  const lockInput = document.getElementById('vault-lock-input');
  const lockWorkspace = document.getElementById('vault-lock-workspace');
  const lockNameEl = document.getElementById('vault-lock-name');
  const lockMetaEl = document.getElementById('vault-lock-meta');
  const lockChangeBtn = document.getElementById('vault-lock-change');
  const lockPassInput = document.getElementById('vault-lock-pass');
  const lockToggleVis = document.getElementById('vault-lock-vis');
  const lockGenBtn = document.getElementById('vault-gen-pass');
  const lockCopyBtn = document.getElementById('vault-copy-pass');
  const lockStrengthEl = document.getElementById('vault-strength-badge');
  const lockOutName = document.getElementById('vault-lock-outname');
  const lockRunBtn = document.getElementById('vault-lock-run');

  let lockFiles = [];

  bindDropzone(lockDropzone, lockInput, (files) => {
    if (files.length) selectLockFiles(files);
  });

  lockChangeBtn.addEventListener('click', () => lockInput.click());

  function selectLockFiles(files) {
    lockFiles = Array.from(files || []).filter(Boolean);
    if (!lockFiles.length) return;
    if (lockFiles.length === 1) {
      const f = lockFiles[0];
      lockNameEl.textContent = f.name;
      lockMetaEl.textContent = `${formatBytes(f.size)} · Original filename & bytes will be encrypted`;
      lockOutName.value = `${sanitizeFilename(f.name, 'protected')}.sacvault`;
    } else {
      const total = lockFiles.reduce((s, f) => s + f.size, 0);
      lockNameEl.textContent = `${lockFiles.length} files selected (Batch Vault)`;
      lockMetaEl.textContent = `${formatBytes(total)} · Auto-packed losslessly to ZIP, then encrypted with AES-256-GCM`;
      lockOutName.value = 'sac-norad-bundle.zip.sacvault';
    }
    lockDropzone.classList.add('compact');
    lockWorkspace.classList.remove('hidden');
    syncLockBtn();
  }

  function syncLockBtn() {
    const pw = lockPassInput.value;
    const st = evaluateStrength(pw);
    lockStrengthEl.textContent = st.label;
    lockStrengthEl.className = `badge ${st.cls}`;
    lockRunBtn.disabled = !lockFiles.length || pw.length < 4;
  }

  lockPassInput.addEventListener('input', syncLockBtn);

  lockToggleVis.addEventListener('click', () => {
    const showing = lockPassInput.type === 'text';
    lockPassInput.type = showing ? 'password' : 'text';
    lockToggleVis.textContent = showing ? 'Show' : 'Hide';
  });

  lockGenBtn.addEventListener('click', () => {
    lockPassInput.value = generatePassphrase(4);
    lockPassInput.type = 'text';
    lockToggleVis.textContent = 'Hide';
    syncLockBtn();
    showToast('Generated strong passphrase — copy & save it safely!');
  });

  lockCopyBtn.addEventListener('click', async () => {
    if (!lockPassInput.value) return;
    try {
      await navigator.clipboard.writeText(lockPassInput.value);
      showToast('Passphrase copied to clipboard');
    } catch {
      showToast('Select and copy the passphrase manually');
    }
  });

  lockRunBtn.addEventListener('click', async () => {
    if (!lockFiles.length || lockPassInput.value.length < 4) return;
    if (!window.crypto?.subtle) {
      showToast('Web Crypto API requires HTTPS or localhost.');
      return;
    }

    const prevText = lockRunBtn.textContent;
    lockRunBtn.disabled = true;
    lockRunBtn.textContent = lockFiles.length > 1 ? 'Packing & Encrypting…' : 'Encrypting (AES-256)…';

    try {
      let targetFile = lockFiles[0];
      if (lockFiles.length > 1) {
        const JSZip = await ensureJsZip();
        const zip = new JSZip();
        const used = new Map();
        for (const f of lockFiles) {
          const count = (used.get(f.name) || 0) + 1;
          used.set(f.name, count);
          const name = count > 1 ? `${count}-${f.name}` : f.name;
          zip.file(name, f);
        }
        const zipBlob = await zip.generateAsync({ type: 'blob', compression: 'DEFLATE', compressionOptions: { level: 6 } });
        targetFile = new File([zipBlob], 'sac-norad-bundle.zip', { type: 'application/zip' });
      }

      const blob = await encryptFileAesGcm(targetFile, lockPassInput.value);
      const outName = sanitizeFilename(lockOutName.value, 'protected.sacvault');
      const finalName = outName.endsWith('.sacvault') ? outName : `${outName}.sacvault`;
      downloadBlob(blob, finalName);
      trackEvent('vault_encrypt', { files: lockFiles.length });
      showToast(`Encrypted ${finalName} (${formatBytes(blob.size)})`);
    } catch (err) {
      console.error(err);
      showToast('Encryption failed. Please try again.');
    } finally {
      lockRunBtn.textContent = prevText;
      syncLockBtn();
    }
  });

  // Unlock (Decrypt)
  const unlockDropzone = document.getElementById('vault-unlock-dropzone');
  const unlockInput = document.getElementById('vault-unlock-input');
  const unlockWorkspace = document.getElementById('vault-unlock-workspace');
  const unlockNameEl = document.getElementById('vault-unlock-name');
  const unlockMetaEl = document.getElementById('vault-unlock-meta');
  const unlockChangeBtn = document.getElementById('vault-unlock-change');
  const unlockPassInput = document.getElementById('vault-unlock-pass');
  const unlockToggleVis = document.getElementById('vault-unlock-vis');
  const unlockRunBtn = document.getElementById('vault-unlock-run');
  const unlockStatusEl = document.getElementById('vault-unlock-status');

  let unlockFile = null;

  bindDropzone(unlockDropzone, unlockInput, (files) => {
    if (files[0]) selectUnlockFile(files[0]);
  });

  unlockChangeBtn.addEventListener('click', () => unlockInput.click());

  function selectUnlockFile(file) {
    unlockFile = file;
    unlockNameEl.textContent = file.name;
    unlockMetaEl.textContent = `${formatBytes(file.size)} · AES-256-GCM encrypted vault`;
    unlockStatusEl.textContent = 'Enter the password used to lock this file.';
    unlockDropzone.classList.add('compact');
    unlockWorkspace.classList.remove('hidden');
    unlockRunBtn.disabled = !unlockPassInput.value;
  }

  unlockPassInput.addEventListener('input', () => {
    unlockRunBtn.disabled = !unlockFile || !unlockPassInput.value;
  });

  unlockToggleVis.addEventListener('click', () => {
    const showing = unlockPassInput.type === 'text';
    unlockPassInput.type = showing ? 'password' : 'text';
    unlockToggleVis.textContent = showing ? 'Show' : 'Hide';
  });

  unlockRunBtn.addEventListener('click', async () => {
    if (!unlockFile || !unlockPassInput.value) return;

    const prevText = unlockRunBtn.textContent;
    unlockRunBtn.disabled = true;
    unlockRunBtn.textContent = 'Decrypting…';
    unlockStatusEl.textContent = 'Verifying password & integrity tag…';

    try {
      const restored = await decryptFileAesGcm(unlockFile, unlockPassInput.value);
      downloadBlob(restored.blob, restored.name);
      unlockStatusEl.textContent = `✓ Unlocked & downloaded ${restored.name} (${formatBytes(restored.size)})`;
      trackEvent('vault_decrypt');
      showToast(`Decrypted ${restored.name}`);
    } catch (err) {
      unlockStatusEl.textContent = `✕ ${err?.message || 'Wrong password or corrupted file.'}`;
      showToast(err?.message || 'Wrong password');
    } finally {
      unlockRunBtn.textContent = prevText;
      unlockRunBtn.disabled = !unlockFile || !unlockPassInput.value;
    }
  });

  registerToolLoader('file-vault', (files, opts = {}) => {
    const f = files[0];
    if (!f) return;
    if (files.length === 1 && (opts.tab === 'unlock' || f.name.toLowerCase().endsWith('.sacvault'))) {
      setTab('unlock');
      selectUnlockFile(f);
    } else {
      setTab('lock');
      selectLockFiles(files);
    }
  });
}
