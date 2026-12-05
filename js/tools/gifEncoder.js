// Zero-dependency Pure-JS Animated GIF89a Encoder (216-color web palette + LZW)

function buildPalette256() {
  const pal = new Uint8Array(256 * 3);
  let idx = 0;
  for (let r = 0; r < 6; r++) {
    for (let g = 0; g < 6; g++) {
      for (let b = 0; b < 6; b++) {
        pal[idx++] = r * 51;
        pal[idx++] = g * 51;
        pal[idx++] = b * 51;
      }
    }
  }
  // Fill remaining 40 slots with grayscale ramp
  for (let i = 0; i < 40; i++) {
    const v = Math.round((i / 39) * 255);
    pal[idx++] = v;
    pal[idx++] = v;
    pal[idx++] = v;
  }
  return pal;
}

function quantizeRgbaToIndices(rgba, count) {
  const out = new Uint8Array(count);
  for (let i = 0; i < count; i++) {
    const o = i * 4;
    const r = Math.min(5, Math.round(rgba[o] / 51));
    const g = Math.min(5, Math.round(rgba[o + 1] / 51));
    const b = Math.min(5, Math.round(rgba[o + 2] / 51));
    out[i] = r * 36 + g * 6 + b;
  }
  return out;
}

function lzwEncode(indices, minCodeSize = 8) {
  const clearCode = 1 << minCodeSize;
  const eoiCode = clearCode + 1;
  const bytes = [];
  let bitBuf = 0;
  let bitCnt = 0;

  const emit = (code, size) => {
    bitBuf |= code << bitCnt;
    bitCnt += size;
    while (bitCnt >= 8) {
      bytes.push(bitBuf & 0xff);
      bitBuf >>>= 8;
      bitCnt -= 8;
    }
  };

  let dict = new Map();
  let nextCode = eoiCode + 1;
  let codeSize = minCodeSize + 1;

  const resetDict = () => {
    dict = new Map();
    nextCode = eoiCode + 1;
    codeSize = minCodeSize + 1;
  };

  emit(clearCode, codeSize);
  if (indices.length > 0) {
    let prefix = indices[0];
    for (let i = 1; i < indices.length; i++) {
      const k = indices[i];
      const key = (prefix << 8) | k;
      const found = dict.get(key);
      if (found !== undefined) {
        prefix = found;
      } else {
        emit(prefix, codeSize);
        if (nextCode < 4096) {
          dict.set(key, nextCode++);
          if (nextCode > (1 << codeSize) && codeSize < 12) codeSize++;
        } else {
          emit(clearCode, codeSize);
          resetDict();
        }
        prefix = k;
      }
    }
    emit(prefix, codeSize);
  }
  emit(eoiCode, codeSize);
  if (bitCnt > 0) bytes.push(bitBuf & 0xff);

  // Pack into GIF sub-blocks (max 255 bytes each)
  const sub = [minCodeSize];
  for (let i = 0; i < bytes.length; i += 255) {
    const chunk = bytes.slice(i, i + 255);
    sub.push(chunk.length, ...chunk);
  }
  sub.push(0);
  return sub;
}

export function encodeAnimatedGif(canvases, delayMs = 400) {
  if (!canvases.length) throw new Error('No frames provided');
  const w = canvases[0].width;
  const h = canvases[0].height;
  const delayCs = Math.max(2, Math.round(delayMs / 10));
  const pal = buildPalette256();
  const out = [];

  const pushStr = (s) => { for (let i = 0; i < s.length; i++) out.push(s.charCodeAt(i)); };
  const pushU16 = (v) => { out.push(v & 0xff, (v >> 8) & 0xff); };

  // Header + Logical Screen Descriptor (Global Color Table 256 colors)
  pushStr('GIF89a');
  pushU16(w);
  pushU16(h);
  out.push(0xf7, 0, 0); // GCT flag=1, color res=7, size=7 (256 colors)
  for (let i = 0; i < pal.length; i++) out.push(pal[i]);

  // NETSCAPE2.0 Application Extension for infinite looping
  out.push(0x21, 0xff, 0x0b);
  pushStr('NETSCAPE2.0');
  out.push(3, 1, 0, 0, 0);

  for (const c of canvases) {
    const ctx = c.getContext('2d', { willReadFrequently: true });
    const rgba = ctx.getImageData(0, 0, w, h).data;
    const indices = quantizeRgbaToIndices(rgba, w * h);
    const lzw = lzwEncode(indices, 8);

    // Graphic Control Extension
    out.push(0x21, 0xf9, 4, 0);
    pushU16(delayCs);
    out.push(0, 0);

    // Image Descriptor
    out.push(0x2c);
    pushU16(0);
    pushU16(0);
    pushU16(w);
    pushU16(h);
    out.push(0);

    for (let i = 0; i < lzw.length; i++) out.push(lzw[i]);
  }

  out.push(0x3b); // GIF Trailer
  return new Blob([new Uint8Array(out)], { type: 'image/gif' });
}
