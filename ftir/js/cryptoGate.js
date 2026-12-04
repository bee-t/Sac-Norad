// Zero-knowledge AES-256-GCM + PBKDF2 (310,000 iterations) dataset gate for Sac-Norad FTIR Lab
// Binary format: [4B magic "SNFT"][1B version=1][16B salt][12B iv][ciphertext + 16B GCM auth tag]

const MAGIC = new Uint8Array([0x53, 0x4e, 0x46, 0x54]); // "SNFT"
const VERSION = 1;
const SALT_LEN = 16;
const IV_LEN = 12;
const HEADER_LEN = 4 + 1 + SALT_LEN + IV_LEN;
const PBKDF2_ITERS = 310000;

async function deriveKey(passphrase, salt, usages) {
  const enc = new TextEncoder();
  const baseKey = await crypto.subtle.importKey(
    'raw',
    enc.encode(passphrase),
    { name: 'PBKDF2' },
    false,
    ['deriveKey']
  );
  return crypto.subtle.deriveKey(
    {
      name: 'PBKDF2',
      salt,
      iterations: PBKDF2_ITERS,
      hash: 'SHA-256',
    },
    baseKey,
    { name: 'AES-GCM', length: 256 },
    false,
    usages
  );
}

export async function encryptDataset(plainArrayBuffer, passphrase) {
  if (!passphrase || !passphrase.length) {
    throw new Error('Passphrase is required');
  }
  const salt = crypto.getRandomValues(new Uint8Array(SALT_LEN));
  const iv = crypto.getRandomValues(new Uint8Array(IV_LEN));
  const key = await deriveKey(passphrase, salt, ['encrypt']);
  const cipherBuf = await crypto.subtle.encrypt(
    { name: 'AES-GCM', iv },
    key,
    plainArrayBuffer
  );
  const cipher = new Uint8Array(cipherBuf);
  const out = new Uint8Array(HEADER_LEN + cipher.byteLength);
  out.set(MAGIC, 0);
  out[4] = VERSION;
  out.set(salt, 5);
  out.set(iv, 5 + SALT_LEN);
  out.set(cipher, HEADER_LEN);
  return out;
}

export async function decryptDataset(encArrayBuffer, passphrase) {
  const bytes = new Uint8Array(encArrayBuffer);
  if (bytes.byteLength <= HEADER_LEN + 16) {
    throw new Error('INVALID_ARCHIVE');
  }
  for (let i = 0; i < 4; i++) {
    if (bytes[i] !== MAGIC[i]) throw new Error('INVALID_ARCHIVE');
  }
  if (bytes[4] !== VERSION) {
    throw new Error('UNSUPPORTED_VERSION');
  }
  const salt = bytes.slice(5, 5 + SALT_LEN);
  const iv = bytes.slice(5 + SALT_LEN, HEADER_LEN);
  const ciphertext = bytes.slice(HEADER_LEN);
  const key = await deriveKey(passphrase, salt, ['decrypt']);
  try {
    return await crypto.subtle.decrypt(
      { name: 'AES-GCM', iv },
      key,
      ciphertext
    );
  } catch {
    throw new Error('WRONG_PASSPHRASE');
  }
}
