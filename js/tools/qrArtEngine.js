// ISO/IEC 18004 QR Encoder + GF(2) Gauss-Jordan Reed-Solomon (qart) Art Solver
// 100% browser-local, zero dependencies — computes mathematically valid QR matrices
// whose free padding + ECC bits morph to match user drawings, logos, or photos.

// GF(256) with primitive polynomial 0x11d (x^8 + x^4 + x^3 + x^2 + 1)
const GF_EXP = new Uint8Array(512);
const GF_LOG = new Uint8Array(256);
(() => {
  let x = 1;
  for (let i = 0; i < 255; i++) {
    GF_EXP[i] = x;
    GF_LOG[x] = i;
    x <<= 1;
    if (x & 0x100) x ^= 0x11d;
  }
  for (let i = 255; i < 512; i++) GF_EXP[i] = GF_EXP[i - 255];
})();

function gfMul(a, b) {
  if (a === 0 || b === 0) return 0;
  return GF_EXP[GF_LOG[a] + GF_LOG[b]];
}

const rsGenCache = new Map();
function rsGenerator(deg) {
  if (rsGenCache.has(deg)) return rsGenCache.get(deg);
  let poly = new Uint8Array([1]);
  for (let i = 0; i < deg; i++) {
    const next = new Uint8Array(poly.length + 1);
    const root = GF_EXP[i];
    for (let j = 0; j < poly.length; j++) {
      next[j] ^= poly[j];
      next[j + 1] ^= gfMul(poly[j], root);
    }
    poly = next;
  }
  rsGenCache.set(deg, poly);
  return poly;
}

function rsEncode(data, ecCount) {
  const gen = rsGenerator(ecCount);
  const rem = new Uint8Array(ecCount);
  for (let i = 0; i < data.length; i++) {
    const factor = data[i] ^ rem[0];
    for (let j = 0; j < ecCount - 1; j++) {
      rem[j] = rem[j + 1] ^ gfMul(gen[j + 1], factor);
    }
    rem[ecCount - 1] = gfMul(gen[ecCount], factor);
  }
  return rem;
}

// ISO/IEC 18004 Table 9: [ecPerBlock, g1Count, g1Data, g2Count, g2Data] for versions 1..10
const EC_SPEC = {
  1: { L: [7, 1, 19, 0, 0], M: [10, 1, 16, 0, 0], Q: [13, 1, 13, 0, 0], H: [17, 1, 9, 0, 0] },
  2: { L: [10, 1, 34, 0, 0], M: [16, 1, 28, 0, 0], Q: [22, 1, 22, 0, 0], H: [28, 1, 16, 0, 0] },
  3: { L: [15, 1, 55, 0, 0], M: [26, 1, 44, 0, 0], Q: [18, 2, 17, 0, 0], H: [22, 2, 13, 0, 0] },
  4: { L: [20, 1, 80, 0, 0], M: [18, 2, 32, 0, 0], Q: [26, 2, 24, 0, 0], H: [16, 4, 9, 0, 0] },
  5: { L: [26, 1, 108, 0, 0], M: [24, 2, 43, 0, 0], Q: [18, 2, 15, 2, 16], H: [22, 2, 11, 2, 12] },
  6: { L: [18, 2, 68, 0, 0], M: [16, 4, 27, 0, 0], Q: [24, 4, 19, 0, 0], H: [28, 4, 15, 0, 0] },
  7: { L: [20, 2, 78, 0, 0], M: [18, 4, 31, 0, 0], Q: [18, 2, 14, 4, 15], H: [26, 4, 13, 1, 14] },
  8: { L: [24, 2, 97, 0, 0], M: [22, 2, 38, 2, 39], Q: [22, 4, 18, 2, 19], H: [26, 4, 14, 2, 15] },
  9: { L: [30, 2, 116, 0, 0], M: [22, 3, 36, 2, 37], Q: [20, 4, 16, 4, 17], H: [24, 4, 12, 4, 13] },
  10: { L: [18, 2, 68, 2, 69], M: [26, 4, 43, 1, 44], Q: [24, 6, 19, 2, 20], H: [28, 6, 15, 2, 16] },
};

const ALIGN_CENTERS = {
  1: [],
  2: [6, 18],
  3: [6, 22],
  4: [6, 26],
  5: [6, 30],
  6: [6, 34],
  7: [6, 22, 38],
  8: [6, 24, 42],
  9: [6, 26, 46],
  10: [6, 28, 50],
};

const EC_FORMAT_BITS = { L: 1, M: 0, Q: 3, H: 2 };

export const ROLE = {
  FINDER: 1,
  ALIGN: 2,
  TIMING: 3,
  FORMAT: 4,
  VERSION: 5,
  DATA_MSG: 6,
  DATA_PAD: 7,
  ECC: 8,
};

const MASK_FNS = [
  (r, c) => (r + c) % 2 === 0,
  (r, _c) => r % 2 === 0,
  (_r, c) => c % 3 === 0,
  (r, c) => (r + c) % 3 === 0,
  (r, c) => (Math.floor(r / 2) + Math.floor(c / 3)) % 2 === 0,
  (r, c) => ((r * c) % 2) + ((r * c) % 3) === 0,
  (r, c) => (((r * c) % 2) + ((r * c) % 3)) % 2 === 0,
  (r, c) => (((r + c) % 2) + ((r * c) % 3)) % 2 === 0,
];

function computeFormatBits(ecLevel, maskId) {
  const data = (EC_FORMAT_BITS[ecLevel] << 3) | maskId;
  let rem = data << 10;
  for (let i = 14; i >= 10; i--) {
    if (rem & (1 << i)) rem ^= 0x537 << (i - 10);
  }
  return ((data << 10) | rem) ^ 0x5412;
}

function computeVersionBits(version) {
  let rem = version << 12;
  for (let i = 17; i >= 12; i--) {
    if (rem & (1 << i)) rem ^= 0x1f25 << (i - 12);
  }
  return (version << 12) | rem;
}

const ALNUM_CHARS = '0123456789ABCDEFGHIJKLMNOPQRSTUVWXYZ $%*+-./:';
const ALNUM_MAP = new Map(Array.from(ALNUM_CHARS).map((ch, i) => [ch, i]));

/**
 * Normalize a URL for compact QR encoding when `allowUrlUppercase` is true:
 * RFC 3986 defines scheme & hostname as case-insensitive, so uppercasing ONLY the origin
 * (`HTTPS://SAC-NORAD.NET` + untouched `/Path`) lets QR encode the origin at 5.5 bits/char (Alphanumeric)
 * and only switch to 8-bit Byte mode if there is a case-sensitive path tail!
 */
export function normalizeCompactUrl(text, allowUrlUppercase = false) {
  const raw = String(text || '');
  if (!allowUrlUppercase) return raw;
  const m = raw.match(/^(https?:\/\/[a-z0-9.-]+\.[a-z]{2,}(?::\d+)?)(.*)$/i);
  if (m) {
    const tail = m[2] === '/' ? '' : m[2];
    return `${m[1].toUpperCase()}${tail}`;
  }
  if (/^[a-z0-9.-]+\.[a-z]{2,}\/?$/i.test(raw)) {
    return raw.replace(/\/$/, '').toUpperCase();
  }
  return raw;
}

/** Build the shortest valid ISO/IEC 18004 data bit stream (Alphanumeric, Byte, or Hybrid Alnum+Byte). */
function buildOptimalBitStream(text, version) {
  const alnumCountBits = version >= 10 ? 11 : 9;
  const byteCountBits = version >= 10 ? 16 : 8;
  const pushBits = (arr, val, n) => {
    for (let i = n - 1; i >= 0; i--) arr.push((val >> i) & 1);
  };

  const encodeAlnum = (s) => {
    const bits = [];
    pushBits(bits, 0b0010, 4);
    pushBits(bits, s.length, alnumCountBits);
    for (let i = 0; i < s.length; i += 2) {
      if (i + 1 < s.length) pushBits(bits, ALNUM_MAP.get(s[i]) * 45 + ALNUM_MAP.get(s[i + 1]), 11);
      else pushBits(bits, ALNUM_MAP.get(s[i]), 6);
    }
    return bits;
  };

  const encodeByte = (s) => {
    const utf8 = new TextEncoder().encode(s);
    const bits = [];
    pushBits(bits, 0b0100, 4);
    pushBits(bits, utf8.length, byteCountBits);
    for (let i = 0; i < utf8.length; i++) pushBits(bits, utf8[i], 8);
    return bits;
  };

  const firstNonAlnum = Array.from(text).findIndex((ch) => !ALNUM_MAP.has(ch));
  if (firstNonAlnum === -1 && text.length > 0) {
    return { bits: encodeAlnum(text), mode: 'alnum' };
  }
  const pureByte = encodeByte(text);
  if (firstNonAlnum >= 6) {
    const prefix = text.slice(0, firstNonAlnum);
    const suffix = text.slice(firstNonAlnum);
    const hybrid = [...encodeAlnum(prefix), ...encodeByte(suffix)];
    if (hybrid.length < pureByte.length) {
      return { bits: hybrid, mode: 'hybrid' };
    }
  }
  return { bits: pureByte, mode: 'byte' };
}

/** Pick the minimum QR version (1..10) that fits `text` with optimal segment encoding. */
export function chooseVersion(byteLen, ecLevel, minVersion = 3, optimalText = null) {
  const start = Math.max(1, Math.min(10, minVersion));
  for (let v = start; v <= 10; v++) {
    const [, g1c, g1d, g2c, g2d] = EC_SPEC[v][ecLevel];
    const capBits = (g1c * g1d + g2c * g2d) * 8;
    const neededBits =
      optimalText !== null
        ? buildOptimalBitStream(optimalText, v).bits.length
        : 4 + (v >= 10 ? 16 : 8) + byteLen * 8;
    if (neededBits <= capBits) return v;
  }
  return 10;
}

/** Build the structural function-module grid and zig-zag bit coordinate map for a QR version. */
function buildLayout(version) {
  const size = 17 + version * 4;
  const grid = Array.from({ length: size }, () => new Int8Array(size).fill(-1));
  const roles = Array.from({ length: size }, () => new Uint8Array(size));

  const setFunc = (r, c, dark, role) => {
    if (r < 0 || c < 0 || r >= size || c >= size) return;
    grid[r][c] = dark ? 1 : 0;
    roles[r][c] = role;
  };

  // 3 Finder patterns + 1-module white separators
  const placeFinder = (r0, c0) => {
    for (let dr = -1; dr <= 7; dr++) {
      for (let dc = -1; dc <= 7; dc++) {
        const r = r0 + dr;
        const c = c0 + dc;
        if (r < 0 || c < 0 || r >= size || c >= size) continue;
        const inOuter = dr >= 0 && dr <= 6 && dc >= 0 && dc <= 6;
        const dark =
          inOuter &&
          (dr === 0 || dr === 6 || dc === 0 || dc === 6 || (dr >= 2 && dr <= 4 && dc >= 2 && dc <= 4));
        setFunc(r, c, dark, ROLE.FINDER);
      }
    }
  };
  placeFinder(0, 0);
  placeFinder(0, size - 7);
  placeFinder(size - 7, 0);

  // Alignment patterns
  const centers = ALIGN_CENTERS[version] || [];
  for (const cr of centers) {
    for (const cc of centers) {
      if (roles[cr][cc] !== 0) continue; // Skip finder overlaps
      for (let dr = -2; dr <= 2; dr++) {
        for (let dc = -2; dc <= 2; dc++) {
          const dark = Math.max(Math.abs(dr), Math.abs(dc)) !== 1;
          setFunc(cr + dr, cc + dc, dark, ROLE.ALIGN);
        }
      }
    }
  }

  // Timing patterns
  for (let i = 8; i < size - 8; i++) {
    if (roles[6][i] === 0) setFunc(6, i, i % 2 === 0, ROLE.TIMING);
    if (roles[i][6] === 0) setFunc(i, 6, i % 2 === 0, ROLE.TIMING);
  }

  // Reserve Format Info slots + fixed dark module
  for (let i = 0; i <= 8; i++) {
    if (roles[8][i] === 0) setFunc(8, i, false, ROLE.FORMAT);
    if (roles[i][8] === 0) setFunc(i, 8, false, ROLE.FORMAT);
  }
  for (let i = size - 8; i < size; i++) {
    if (roles[8][i] === 0) setFunc(8, i, false, ROLE.FORMAT);
    if (roles[i][8] === 0) setFunc(i, 8, false, ROLE.FORMAT);
  }
  setFunc(size - 8, 8, true, ROLE.FORMAT);

  // Version info (V7+)
  if (version >= 7) {
    const vb = computeVersionBits(version);
    for (let i = 0; i < 18; i++) {
      const bit = Boolean((vb >> i) & 1);
      const a = Math.floor(i / 3);
      const b = size - 11 + (i % 3);
      setFunc(a, b, bit, ROLE.VERSION);
      setFunc(b, a, bit, ROLE.VERSION);
    }
  }

  // Standard zig-zag module placement order
  const coords = [];
  let dirUp = true;
  for (let right = size - 1; right >= 1; right -= 2) {
    if (right === 6) right = 5;
    for (let step = 0; step < size; step++) {
      const r = dirUp ? size - 1 - step : step;
      for (let d = 0; d < 2; d++) {
        const c = right - d;
        if (roles[r][c] === 0) coords.push([r, c]);
      }
    }
    dirUp = !dirUp;
  }

  return { size, grid, roles, coords };
}

function writeFormat(grid, size, ecLevel, maskId) {
  const bits = computeFormatBits(ecLevel, maskId);
  // Copy 1: around top-left finder
  const tl = [
    [8, 0], [8, 1], [8, 2], [8, 3], [8, 4], [8, 5], [8, 7], [8, 8],
    [7, 8], [5, 8], [4, 8], [3, 8], [2, 8], [1, 8], [0, 8],
  ];
  for (let i = 0; i < 15; i++) {
    const dark = (bits >> (14 - i)) & 1;
    grid[tl[i][0]][tl[i][1]] = dark;
  }
  // Copy 2: bottom-left (bits 14..8) + top-right (bits 7..0)
  for (let i = 0; i < 7; i++) {
    grid[size - 1 - i][8] = (bits >> (14 - i)) & 1;
  }
  for (let i = 0; i < 8; i++) {
    grid[8][size - 8 + i] = (bits >> (7 - i)) & 1;
  }
}

/**
 * Solve a mathematically valid QR matrix whose free padding + ECC bits best match
 * an optional target art bitmap using true GF(2) Gauss-Jordan elimination (qart).
 *
 * @param {object} opts
 * @param {string} opts.text - Payload URL or text
 * @param {'L'|'M'|'Q'|'H'} [opts.ecLevel='H'] - Error correction level
 * @param {number} [opts.minVersion=3] - Minimum QR version (3=29x29, 4=33x33, 5=37x37)
 * @param {number} [opts.forcedMask=-1] - Force a specific mask 0..7 or -1 for auto-best
 * @param {Int8Array[]|null} [opts.target=null] - Desired module color per (r,c): 1=dark, 0=light, -1=don't care
 * @param {Float32Array[]|null} [opts.priority=null] - Visual priority >= 0 per (r,c)
 */
export function solveQartMatrix({
  text,
  ecLevel = 'H',
  minVersion = 3,
  forcedMask = -1,
  target = null,
  priority = null,
  preferAlnum = false,
}) {
  const rawPayload = String(text || 'https://sac-norad.net');
  const encodedCandidate = normalizeCompactUrl(rawPayload, preferAlnum);
  const utf8 = new TextEncoder().encode(encodedCandidate);
  const version = chooseVersion(utf8.length, ecLevel, minVersion, encodedCandidate);
  const [ecPerBlock, g1c, g1d, g2c, g2d] = EC_SPEC[version][ecLevel];
  const totalBlocks = g1c + g2c;
  const totalDataBytes = g1c * g1d + g2c * g2d;

  // Build optimal segment bit stream (Alphanumeric, Hybrid Alnum+Byte, or Byte) and safely clamp if over capacity
  let encodedText = encodedCandidate;
  let stream = buildOptimalBitStream(encodedText, version);
  while (stream.bits.length > totalDataBytes * 8 && encodedText.length > 1) {
    encodedText = encodedText.slice(0, -1);
    stream = buildOptimalBitStream(encodedText, version);
  }
  const msgBits = stream.bits.slice();
  const mode = stream.mode;
  const termLen = Math.min(4, totalDataBytes * 8 - msgBits.length);
  for (let i = 0; i < termLen; i++) msgBits.push(0);
  while (msgBits.length % 8 !== 0) msgBits.push(0);

  const lockedByteCount = msgBits.length / 8;
  const baseDataBytes = new Uint8Array(totalDataBytes);
  for (let i = 0; i < lockedByteCount; i++) {
    let b = 0;
    for (let k = 0; k < 8; k++) b = (b << 1) | msgBits[i * 8 + k];
    baseDataBytes[i] = b;
  }
  const padPattern = [0xec, 0x11];
  for (let i = lockedByteCount; i < totalDataBytes; i++) {
    baseDataBytes[i] = padPattern[(i - lockedByteCount) & 1];
  }

  // Split data bytes into RS blocks & compute interleaving maps
  const blocks = [];
  let cursor = 0;
  for (let b = 0; b < totalBlocks; b++) {
    const dataLen = b < g1c ? g1d : g2d;
    const data = baseDataBytes.slice(cursor, cursor + dataLen);
    const lockedBytesInBlock = Math.max(0, Math.min(dataLen, lockedByteCount - cursor));
    blocks.push({
      index: b,
      dataLen,
      ecLen: ecPerBlock,
      totalLen: dataLen + ecPerBlock,
      baseData: data,
      lockedBytes: lockedBytesInBlock,
    });
    cursor += dataLen;
  }

  const layout = buildLayout(version);
  const { size, coords } = layout;

  // Map every stream codeword slot to (blockIdx, byteInBlock, isEc)
  const cwSlots = [];
  const maxDataLen = Math.max(g1d, g2d);
  for (let i = 0; i < maxDataLen; i++) {
    for (let b = 0; b < totalBlocks; b++) {
      if (i < blocks[b].dataLen) cwSlots.push({ b, byteIdx: i, isEc: false });
    }
  }
  for (let i = 0; i < ecPerBlock; i++) {
    for (let b = 0; b < totalBlocks; b++) {
      cwSlots.push({ b, byteIdx: blocks[b].dataLen + i, isEc: true });
    }
  }

  // Map each block bit -> (r, c) on the QR grid, and reverse map (r, c) -> codeword metadata
  const blockBitPos = blocks.map((blk) => new Array(blk.totalLen * 8));
  const cellMeta = Array.from({ length: size }, () => new Array(size).fill(null));
  const roles = layout.roles.map((row) => new Uint8Array(row));

  for (let s = 0; s < cwSlots.length; s++) {
    const { b, byteIdx, isEc } = cwSlots[s];
    const blk = blocks[b];
    const role = isEc ? ROLE.ECC : byteIdx < blk.lockedBytes ? ROLE.DATA_MSG : ROLE.DATA_PAD;
    for (let bit = 0; bit < 8; bit++) {
      const streamBitIdx = s * 8 + bit;
      if (streamBitIdx >= coords.length) break;
      const [r, c] = coords[streamBitIdx];
      roles[r][c] = role;
      const bitInBlock = byteIdx * 8 + bit;
      blockBitPos[b][bitInBlock] = [r, c];
      cellMeta[r][c] = { b, byteIdx, bit, isEc, role };
    }
  }

  // Precompute GF(2) basis vectors per block (only once across all 8 masks!)
  const blockBases = blocks.map((blk) => {
    const totalBits = blk.totalLen * 8;
    const words = Math.ceil(totalBits / 32);
    const baseVec = new Uint32Array(words);
    const baseEc = rsEncode(blk.baseData, blk.ecLen);

    const writeBytesToVec = (vec, dataBytes, ecBytes) => {
      for (let i = 0; i < dataBytes.length; i++) {
        const val = dataBytes[i];
        for (let k = 0; k < 8; k++) {
          if ((val >> (7 - k)) & 1) {
            const bitPos = i * 8 + k;
            vec[bitPos >>> 5] |= 1 << (bitPos & 31);
          }
        }
      }
      for (let i = 0; i < ecBytes.length; i++) {
        const val = ecBytes[i];
        for (let k = 0; k < 8; k++) {
          if ((val >> (7 - k)) & 1) {
            const bitPos = (dataBytes.length + i) * 8 + k;
            vec[bitPos >>> 5] |= 1 << (bitPos & 31);
          }
        }
      }
    };
    writeBytesToVec(baseVec, blk.baseData, baseEc);

    const freeVectors = [];
    const tmpData = new Uint8Array(blk.dataLen);
    for (let byteIdx = blk.lockedBytes; byteIdx < blk.dataLen; byteIdx++) {
      for (let k = 0; k < 8; k++) {
        tmpData[byteIdx] = 1 << (7 - k);
        const ec = rsEncode(tmpData, blk.ecLen);
        const vec = new Uint32Array(words);
        const bitPos = byteIdx * 8 + k;
        vec[bitPos >>> 5] |= 1 << (bitPos & 31);
        for (let e = 0; e < ec.length; e++) {
          const val = ec[e];
          if (!val) continue;
          for (let eb = 0; eb < 8; eb++) {
            if ((val >> (7 - eb)) & 1) {
              const ep = (blk.dataLen + e) * 8 + eb;
              vec[ep >>> 5] |= 1 << (ep & 31);
            }
          }
        }
        tmpData[byteIdx] = 0;
        freeVectors.push(vec);
      }
    }
    return { words, totalBits, baseVec, freeVectors };
  });

  const getBit = (vec, pos) => (vec[pos >>> 5] >>> (pos & 31)) & 1;
  const xorInto = (dst, src) => {
    for (let i = 0; i < dst.length; i++) dst[i] ^= src[i];
  };

  const hasTarget = Boolean(target && target.length === size);
  const masksToTry = forcedMask >= 0 && forcedMask <= 7 ? [forcedMask] : [0, 1, 2, 3, 4, 5, 6, 7];

  let bestResult = null;
  let bestScore = -Infinity;

  for (const maskId of masksToTry) {
    const maskFn = MASK_FNS[maskId];
    const grid = layout.grid.map((row) => new Int8Array(row));
    let controlledCount = 0;
    let matchedWeight = 0;
    let totalWeight = 0;

    for (let b = 0; b < totalBlocks; b++) {
      const blk = blocks[b];
      const { words, totalBits, baseVec, freeVectors } = blockBases[b];
      const sol = new Uint32Array(baseVec);

      if (hasTarget && freeVectors.length > 0) {
        // Clone basis vectors for this mask's elimination pass
        const basis = freeVectors.map((v) => new Uint32Array(v));
        const candidates = [];
        const lockedBitLimit = blk.lockedBytes * 8;

        for (let bitPos = lockedBitLimit; bitPos < totalBits; bitPos++) {
          const rc = blockBitPos[b][bitPos];
          if (!rc) continue;
          const [r, c] = rc;
          const want = target[r][c];
          if (want !== 0 && want !== 1) continue;
          const p = priority ? priority[r][c] : 1;
          candidates.push({ bitPos, desired: want ^ (maskFn(r, c) ? 1 : 0), prio: p });
        }

        // Highest priority artwork pixels get first dibs on GF(2) degrees of freedom!
        candidates.sort((a, b2) => b2.prio - a.prio);

        let used = 0;
        for (let ci = 0; ci < candidates.length && used < basis.length; ci++) {
          const { bitPos, desired } = candidates[ci];
          let pivot = -1;
          for (let j = used; j < basis.length; j++) {
            if (getBit(basis[j], bitPos)) {
              pivot = j;
              break;
            }
          }
          if (pivot < 0) continue;
          // Swap pivot to `used`
          if (pivot !== used) {
            const tmp = basis[used];
            basis[used] = basis[pivot];
            basis[pivot] = tmp;
          }
          const pivVec = basis[used];
          // Eliminate bitPos from all remaining basis vectors so later choices never clobber this pixel
          for (let j = used + 1; j < basis.length; j++) {
            if (getBit(basis[j], bitPos)) xorInto(basis[j], pivVec);
          }
          // Flip solution if needed to match desired bit
          if (getBit(sol, bitPos) !== desired) xorInto(sol, pivVec);
          used++;
          controlledCount++;
        }
      }

      // Project solved block bits onto the QR grid with XOR mask
      for (let bitPos = 0; bitPos < totalBits; bitPos++) {
        const rc = blockBitPos[b][bitPos];
        if (!rc) continue;
        const [r, c] = rc;
        const val = getBit(sol, bitPos) ^ (maskFn(r, c) ? 1 : 0);
        grid[r][c] = val;
        if (hasTarget) {
          const want = target[r][c];
          if (want === 0 || want === 1) {
            const w = priority ? Math.max(0.1, priority[r][c]) : 1;
            totalWeight += w;
            if (val === want) matchedWeight += w;
          }
        }
      }
    }

    // Any remaining remainder bits (for V2..V10) get 0 ^ mask
    for (let s = cwSlots.length * 8; s < coords.length; s++) {
      const [r, c] = coords[s];
      grid[r][c] = maskFn(r, c) ? 1 : 0;
    }

    writeFormat(grid, size, ecLevel, maskId);

    // Also include format-info cell match in mask scoring so the solver chooses the mask whose format bits clash least with letters!
    if (hasTarget) {
      for (let r = 0; r < size; r++) {
        for (let c = 0; c < size; c++) {
          if (roles[r][c] !== ROLE.FORMAT) continue;
          const want = target[r][c];
          if (want === 0 || want === 1) {
            const w = priority ? Math.max(0.1, priority[r][c]) : 1;
            totalWeight += w;
            if (grid[r][c] === want) matchedWeight += w;
          }
        }
      }
    }

    // Score: artwork match quality (primary) minus gentle QR visual penalty (tiebreaker)
    const artScore = totalWeight > 0 ? (matchedWeight / totalWeight) * 1000 : 0;
    const score = hasTarget ? artScore : -maskId;
    if (score > bestScore) {
      bestScore = score;
      bestResult = {
        version,
        size,
        ecLevel,
        maskId,
        matrix: grid,
        roles,
        cellMeta,
        blocks,
        ecPerBlock,
        freeBits: (totalDataBytes - lockedByteCount) * 8,
        controlledBits: controlledCount,
        artMatchPct: totalWeight > 0 ? Math.round((matchedWeight / totalWeight) * 100) : 100,
        artLoss: Math.max(0, totalWeight - matchedWeight),
        alignCenters: ALIGN_CENTERS[version] || [],
        encodedText,
        mode,
      };
    }
  }

  return bestResult;
}

/**
 * Evaluate how well a rendered RGBA canvas matches the mathematically valid QR matrix.
 * Returns exact per-RS-block codeword corruption counts and which cells clash.
 */
export function inspectRenderedQr(qrInfo, imageData, quiet = 4) {
  const { size, matrix, roles, cellMeta, blocks, ecPerBlock } = qrInfo;
  const { width, height, data } = imageData;
  const total = size + quiet * 2;
  const cellW = width / total;
  const cellH = height / total;

  // Sample average luminance of central 3x3 patch of each module
  const sampled = Array.from({ length: size }, () => new Uint8Array(size));
  const clashes = [];
  let structErrors = 0;
  const blockBadBytes = blocks.map(() => new Set());

  for (let r = 0; r < size; r++) {
    for (let c = 0; c < size; c++) {
      const cx = Math.round((c + quiet + 0.5) * cellW);
      const cy = Math.round((r + quiet + 0.5) * cellH);
      let lumSum = 0;
      let count = 0;
      const rad = Math.max(1, Math.floor(Math.min(cellW, cellH) * 0.14));
      for (let dy = -rad; dy <= rad; dy++) {
        const py = cy + dy;
        if (py < 0 || py >= height) continue;
        for (let dx = -rad; dx <= rad; dx++) {
          const px = cx + dx;
          if (px < 0 || px >= width) continue;
          const idx = (py * width + px) * 4;
          const a = data[idx + 3] / 255;
          const R = data[idx] * a + 255 * (1 - a);
          const G = data[idx + 1] * a + 255 * (1 - a);
          const B = data[idx + 2] * a + 255 * (1 - a);
          lumSum += 0.299 * R + 0.587 * G + 0.114 * B;
          count++;
        }
      }
      const lum = count ? lumSum / count : 255;
      const isDark = lum < 148 ? 1 : 0;
      sampled[r][c] = isDark;
      const expected = matrix[r][c];
      if (isDark !== expected) {
        const role = roles[r][c];
        const meta = cellMeta[r][c];
        clashes.push({ r, c, expected, role, meta });
        if (role <= ROLE.VERSION) {
          structErrors++;
        } else if (meta) {
          blockBadBytes[meta.b].add(meta.byteIdx);
        }
      }
    }
  }

  const maxCorrectable = Math.floor(ecPerBlock / 2);
  let worstBlockUsed = 0;
  let totalBadBytes = 0;
  const blockUsage = blockBadBytes.map((set) => {
    totalBadBytes += set.size;
    const ratio = maxCorrectable > 0 ? set.size / maxCorrectable : 1;
    if (ratio > worstBlockUsed) worstBlockUsed = ratio;
    return { bad: set.size, max: maxCorrectable, ratio };
  });

  const eccHealthPct = Math.max(0, Math.round((1 - worstBlockUsed) * 100));
  const theoreticalOk = structErrors === 0 && worstBlockUsed <= 1.0;

  return {
    sampled,
    clashes,
    structErrors,
    totalBadBytes,
    maxCorrectable,
    blockUsage,
    eccHealthPct,
    theoreticalOk,
  };
}
