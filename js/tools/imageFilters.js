// Pure-Canvas Image Processing Engine for Sac-Norad Image Studio Pro (100% local)

function clamp255(v) {
  return v < 0 ? 0 : v > 255 ? 255 : v | 0;
}

function hexToRgb(hex) {
  const c = (hex || '#000000').replace('#', '');
  const full = c.length === 3 ? c.split('').map((x) => x + x).join('') : c;
  return [
    parseInt(full.slice(0, 2), 16) || 0,
    parseInt(full.slice(2, 4), 16) || 0,
    parseInt(full.slice(4, 6), 16) || 0,
  ];
}

function drawRoundedPath(ctx, x, y, w, h, r) {
  const rad = Math.min(r, w / 2, h / 2);
  ctx.beginPath();
  ctx.moveTo(x + rad, y);
  ctx.arcTo(x + w, y, x + w, y + h, rad);
  ctx.arcTo(x + w, y + h, x, y + h, rad);
  ctx.arcTo(x, y + h, x, y, rad);
  ctx.arcTo(x, y, x + w, y, rad);
  ctx.closePath();
}

function convolve3x3(src, w, h, kernel, bias = 0) {
  const out = new Uint8ClampedArray(src.length);
  for (let y = 0; y < h; y++) {
    for (let x = 0; x < w; x++) {
      let r = bias;
      let g = bias;
      let b = bias;
      for (let ky = -1; ky <= 1; ky++) {
        const sy = Math.min(h - 1, Math.max(0, y + ky));
        for (let kx = -1; kx <= 1; kx++) {
          const sx = Math.min(w - 1, Math.max(0, x + kx));
          const wt = kernel[(ky + 1) * 3 + (kx + 1)];
          const idx = (sy * w + sx) * 4;
          r += src[idx] * wt;
          g += src[idx + 1] * wt;
          b += src[idx + 2] * wt;
        }
      }
      const o = (y * w + x) * 4;
      out[o] = clamp255(r);
      out[o + 1] = clamp255(g);
      out[o + 2] = clamp255(b);
      out[o + 3] = src[o + 3];
    }
  }
  return out;
}

export function renderFilteredCanvas(targetCanvas, img, opts) {
  const {
    effect = 'none',
    brightness = 100,
    contrast = 100,
    saturate = 100,
    hue = 0,
    blur = 0,
    gamma = 1,
    rotate = 0,
    flipH = false,
    flipV = false,
    radiusPct = 0,
    circleCrop = false,
    borderPx = 0,
    borderColor = '#ffffff',
    duotoneDark = '#1e1b4b',
    duotoneLight = '#38bdf8',
    comparePct = 100,
    maxDim = 1600,
  } = opts || {};

  const rotNorm = ((rotate % 360) + 360) % 360;
  const swapped = rotNorm === 90 || rotNorm === 270;
  let baseW = swapped ? img.naturalHeight : img.naturalWidth;
  let baseH = swapped ? img.naturalWidth : img.naturalHeight;
  if (circleCrop) {
    const side = Math.min(baseW, baseH);
    baseW = side;
    baseH = side;
  }
  const scale = Math.min(1, maxDim / Math.max(baseW, baseH));
  const w = Math.max(1, Math.round(baseW * scale));
  const h = Math.max(1, Math.round(baseH * scale));
  const pad = Math.max(0, Math.round(borderPx * scale));

  // Helper to draw transformed source into a scratch canvas
  const makeBase = (withCssFilter) => {
    const c = document.createElement('canvas');
    c.width = w;
    c.height = h;
    const ctx = c.getContext('2d');
    if (withCssFilter) {
      ctx.filter = `brightness(${brightness}%) contrast(${contrast}%) saturate(${saturate}%) hue-rotate(${hue}deg)${blur > 0 ? ` blur(${blur}px)` : ''}`;
    }
    ctx.translate(w / 2, h / 2);
    ctx.rotate((rotNorm * Math.PI) / 180);
    ctx.scale(flipH ? -1 : 1, flipV ? -1 : 1);
    const dw = Math.round(img.naturalWidth * scale);
    const dh = Math.round(img.naturalHeight * scale);
    ctx.drawImage(img, -dw / 2, -dh / 2, dw, dh);
    return c;
  };

  const origCanvas = makeBase(false);
  const fxCanvas = makeBase(true);
  const fxCtx = fxCanvas.getContext('2d', { willReadFrequently: true });

  // Pixel-level effects & gamma
  const needsPixels = effect !== 'none' || Math.abs(gamma - 1) > 0.02;
  if (needsPixels) {
    const imgData = fxCtx.getImageData(0, 0, w, h);
    let data = imgData.data;

    if (Math.abs(gamma - 1) > 0.02) {
      const invG = 1 / Math.max(0.1, gamma);
      const lut = new Uint8Array(256);
      for (let i = 0; i < 256; i++) lut[i] = clamp255(Math.pow(i / 255, invG) * 255);
      for (let i = 0; i < data.length; i += 4) {
        data[i] = lut[data[i]];
        data[i + 1] = lut[data[i + 1]];
        data[i + 2] = lut[data[i + 2]];
      }
    }

    if (effect === 'grayscale') {
      for (let i = 0; i < data.length; i += 4) {
        const y = 0.299 * data[i] + 0.587 * data[i + 1] + 0.114 * data[i + 2];
        data[i] = data[i + 1] = data[i + 2] = y;
      }
    } else if (effect === 'sepia') {
      for (let i = 0; i < data.length; i += 4) {
        const r = data[i], g = data[i + 1], b = data[i + 2];
        data[i] = clamp255(r * 0.393 + g * 0.769 + b * 0.189);
        data[i + 1] = clamp255(r * 0.349 + g * 0.686 + b * 0.168);
        data[i + 2] = clamp255(r * 0.272 + g * 0.534 + b * 0.131);
      }
    } else if (effect === 'invert') {
      for (let i = 0; i < data.length; i += 4) {
        data[i] = 255 - data[i];
        data[i + 1] = 255 - data[i + 1];
        data[i + 2] = 255 - data[i + 2];
      }
    } else if (effect === 'duotone') {
      const [dr, dg, db] = hexToRgb(duotoneDark);
      const [lr, lg, lb] = hexToRgb(duotoneLight);
      for (let i = 0; i < data.length; i += 4) {
        const t = (0.299 * data[i] + 0.587 * data[i + 1] + 0.114 * data[i + 2]) / 255;
        data[i] = clamp255(dr + (lr - dr) * t);
        data[i + 1] = clamp255(dg + (lg - dg) * t);
        data[i + 2] = clamp255(db + (lb - db) * t);
      }
    } else if (effect === 'posterize') {
      const levels = 5;
      const step = 255 / (levels - 1);
      for (let i = 0; i < data.length; i += 4) {
        data[i] = Math.round(data[i] / step) * step;
        data[i + 1] = Math.round(data[i + 1] / step) * step;
        data[i + 2] = Math.round(data[i + 2] / step) * step;
      }
    } else if (effect === 'threshold') {
      for (let i = 0; i < data.length; i += 4) {
        const y = 0.299 * data[i] + 0.587 * data[i + 1] + 0.114 * data[i + 2];
        const v = y >= 128 ? 255 : 0;
        data[i] = data[i + 1] = data[i + 2] = v;
      }
    } else if (effect === 'solarize') {
      for (let i = 0; i < data.length; i += 4) {
        if (data[i] > 128) data[i] = 255 - data[i];
        if (data[i + 1] > 128) data[i + 1] = 255 - data[i + 1];
        if (data[i + 2] > 128) data[i + 2] = 255 - data[i + 2];
      }
    } else if (effect === 'sharpen') {
      imgData.data.set(convolve3x3(data, w, h, [0, -1, 0, -1, 5, -1, 0, -1, 0]));
    } else if (effect === 'emboss') {
      imgData.data.set(convolve3x3(data, w, h, [-2, -1, 0, -1, 1, 1, 0, 1, 2], 128));
    } else if (effect === 'edge' || effect === 'sketch') {
      const ed = convolve3x3(data, w, h, [-1, -1, -1, -1, 8, -1, -1, -1, -1]);
      for (let i = 0; i < ed.length; i += 4) {
        const mag = clamp255((ed[i] + ed[i + 1] + ed[i + 2]) / 3);
        const v = effect === 'sketch' ? 255 - mag : mag;
        ed[i] = ed[i + 1] = ed[i + 2] = v;
      }
      imgData.data.set(ed);
    } else if (effect === 'grain') {
      for (let i = 0; i < data.length; i += 4) {
        const n = (Math.random() - 0.5) * 46;
        data[i] = clamp255(data[i] + n);
        data[i + 1] = clamp255(data[i + 1] + n);
        data[i + 2] = clamp255(data[i + 2] + n);
      }
    }

    if (effect !== 'pixelate' && effect !== 'halftone') {
      fxCtx.putImageData(imgData, 0, 0);
    }

    if (effect === 'pixelate') {
      const block = Math.max(4, Math.round(Math.min(w, h) / 48));
      const small = document.createElement('canvas');
      small.width = Math.max(1, Math.round(w / block));
      small.height = Math.max(1, Math.round(h / block));
      small.getContext('2d').drawImage(fxCanvas, 0, 0, small.width, small.height);
      fxCtx.imageSmoothingEnabled = false;
      fxCtx.clearRect(0, 0, w, h);
      fxCtx.drawImage(small, 0, 0, w, h);
    } else if (effect === 'halftone') {
      const step = Math.max(6, Math.round(Math.min(w, h) / 70));
      fxCtx.fillStyle = '#ffffff';
      fxCtx.fillRect(0, 0, w, h);
      fxCtx.fillStyle = '#111113';
      for (let y = 0; y < h; y += step) {
        for (let x = 0; x < w; x += step) {
          const idx = (y * w + x) * 4;
          const lum = (0.299 * data[idx] + 0.587 * data[idx + 1] + 0.114 * data[idx + 2]) / 255;
          const r = (1 - lum) * (step * 0.56);
          if (r > 0.4) {
            fxCtx.beginPath();
            fxCtx.arc(x + step / 2, y + step / 2, r, 0, Math.PI * 2);
            fxCtx.fill();
          }
        }
      }
    } else if (effect === 'vignette') {
      const vg = fxCtx.createRadialGradient(w / 2, h / 2, Math.min(w, h) * 0.25, w / 2, h / 2, Math.max(w, h) * 0.68);
      vg.addColorStop(0, 'rgba(0,0,0,0)');
      vg.addColorStop(1, 'rgba(0,0,0,0.68)');
      fxCtx.fillStyle = vg;
      fxCtx.fillRect(0, 0, w, h);
    }
  }

  // Final composition with optional border, rounded corners / circle crop & before/after compare split
  targetCanvas.width = w + pad * 2;
  targetCanvas.height = h + pad * 2;
  const ctx = targetCanvas.getContext('2d');
  ctx.clearRect(0, 0, targetCanvas.width, targetCanvas.height);

  if (pad > 0) {
    ctx.save();
    if (circleCrop) {
      ctx.beginPath();
      ctx.arc(targetCanvas.width / 2, targetCanvas.height / 2, targetCanvas.width / 2, 0, Math.PI * 2);
      ctx.clip();
    } else if (radiusPct > 0) {
      drawRoundedPath(ctx, 0, 0, targetCanvas.width, targetCanvas.height, (Math.min(w, h) * radiusPct) / 100 + pad);
      ctx.clip();
    }
    ctx.fillStyle = borderColor;
    ctx.fillRect(0, 0, targetCanvas.width, targetCanvas.height);
    ctx.restore();
  }

  ctx.save();
  if (circleCrop) {
    ctx.beginPath();
    ctx.arc(pad + w / 2, pad + h / 2, Math.min(w, h) / 2, 0, Math.PI * 2);
    ctx.clip();
  } else if (radiusPct > 0) {
    drawRoundedPath(ctx, pad, pad, w, h, (Math.min(w, h) * radiusPct) / 100);
    ctx.clip();
  }

  if (comparePct < 100) {
    const splitX = Math.round((w * comparePct) / 100);
    ctx.drawImage(origCanvas, pad, pad);
    ctx.save();
    ctx.beginPath();
    ctx.rect(pad, pad, splitX, h);
    ctx.clip();
    ctx.drawImage(fxCanvas, pad, pad);
    ctx.restore();

    // Crisp Apple-style vertical split divider + centered circular drag knob
    const lineX = pad + splitX;
    ctx.save();
    ctx.shadowColor = 'rgba(0,0,0,0.45)';
    ctx.shadowBlur = 6;
    ctx.strokeStyle = '#ffffff';
    ctx.lineWidth = Math.max(2, Math.round(w / 320));
    ctx.beginPath();
    ctx.moveTo(lineX, pad);
    ctx.lineTo(lineX, pad + h);
    ctx.stroke();

    const knobR = Math.max(12, Math.min(20, Math.round(Math.min(w, h) * 0.036)));
    const knobY = pad + h / 2;
    ctx.fillStyle = 'rgba(255,255,255,0.95)';
    ctx.beginPath();
    ctx.arc(lineX, knobY, knobR, 0, Math.PI * 2);
    ctx.fill();
    ctx.shadowBlur = 0;
    ctx.fillStyle = '#1d1d1f';
    ctx.font = `bold ${Math.round(knobR * 0.85)}px system-ui, -apple-system, sans-serif`;
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText('‹›', lineX, knobY + 0.5);

    // Subtle corner labels when both sides are visible
    if (comparePct > 12 && comparePct < 88 && w >= 220) {
      const fSize = Math.max(11, Math.min(14, Math.round(w * 0.022)));
      ctx.font = `600 ${fSize}px system-ui, -apple-system, sans-serif`;
      const drawTag = (txt, tx, alignRight) => {
        const tw = ctx.measureText(txt).width + 14;
        const th = fSize + 10;
        const rx = alignRight ? tx - tw : tx;
        ctx.fillStyle = 'rgba(0,0,0,0.58)';
        drawRoundedPath(ctx, rx, pad + 10, tw, th, th / 2);
        ctx.fill();
        ctx.fillStyle = '#ffffff';
        ctx.textAlign = 'center';
        ctx.textBaseline = 'middle';
        ctx.fillText(txt, rx + tw / 2, pad + 10 + th / 2);
      };
      drawTag('AFTER', pad + 10, false);
      drawTag('ORIGINAL', pad + w - 10, true);
    }
    ctx.restore();
  } else {
    ctx.drawImage(fxCanvas, pad, pad);
  }
  ctx.restore();
}

export function extractDominantPalette(img, maxColors = 6) {
  const c = document.createElement('canvas');
  const s = 64;
  c.width = s;
  c.height = s;
  const ctx = c.getContext('2d', { willReadFrequently: true });
  ctx.drawImage(img, 0, 0, s, s);
  const { data } = ctx.getImageData(0, 0, s, s);
  const buckets = new Map();
  for (let i = 0; i < data.length; i += 4) {
    if (data[i + 3] < 128) continue;
    const rq = (data[i] >> 4) << 4;
    const gq = (data[i + 1] >> 4) << 4;
    const bq = (data[i + 2] >> 4) << 4;
    const key = `${rq},${gq},${bq}`;
    const entry = buckets.get(key) || { r: 0, g: 0, b: 0, n: 0 };
    entry.r += data[i];
    entry.g += data[i + 1];
    entry.b += data[i + 2];
    entry.n++;
    buckets.set(key, entry);
  }
  const sorted = Array.from(buckets.values()).sort((a, b) => b.n - a.n);
  const picked = [];
  for (const b of sorted) {
    const r = Math.round(b.r / b.n);
    const g = Math.round(b.g / b.n);
    const bl = Math.round(b.b / b.n);
    const tooClose = picked.some(
      (p) => Math.hypot(p.r - r, p.g - g, p.b - bl) < 42
    );
    if (!tooClose) {
      picked.push({
        r,
        g,
        b: bl,
        hex: `#${[r, g, bl].map((v) => v.toString(16).padStart(2, '0')).join('').toUpperCase()}`,
      });
    }
    if (picked.length >= maxColors) break;
  }
  return picked;
}

// Color Blindness Simulation Matrices (Machado 2009 / Viénot)
const CB_MATRICES = {
  normal: [1, 0, 0, 0, 1, 0, 0, 0, 1],
  protanopia: [0.567, 0.433, 0, 0.558, 0.442, 0, 0, 0.242, 0.758],
  deuteranopia: [0.625, 0.375, 0, 0.7, 0.3, 0, 0, 0.3, 0.7],
  tritanopia: [0.95, 0.05, 0, 0, 0.433, 0.567, 0, 0.475, 0.525],
  achromatopsia: [0.299, 0.587, 0.114, 0.299, 0.587, 0.114, 0.299, 0.587, 0.114],
};

export function renderColorBlindCanvas(canvas, img, mode = 'normal', maxDim = 900) {
  const scale = Math.min(1, maxDim / Math.max(img.naturalWidth, img.naturalHeight));
  const w = Math.max(1, Math.round(img.naturalWidth * scale));
  const h = Math.max(1, Math.round(img.naturalHeight * scale));
  canvas.width = w;
  canvas.height = h;
  const ctx = canvas.getContext('2d', { willReadFrequently: true });
  ctx.drawImage(img, 0, 0, w, h);
  if (mode === 'normal' || !CB_MATRICES[mode]) return;
  const m = CB_MATRICES[mode];
  const id = ctx.getImageData(0, 0, w, h);
  const d = id.data;
  for (let i = 0; i < d.length; i += 4) {
    const r = d[i], g = d[i + 1], b = d[i + 2];
    d[i] = clamp255(r * m[0] + g * m[1] + b * m[2]);
    d[i + 1] = clamp255(r * m[3] + g * m[4] + b * m[5]);
    d[i + 2] = clamp255(r * m[6] + g * m[7] + b * m[8]);
  }
  ctx.putImageData(id, 0, 0);
}

export function imageToAscii(img, cols = 84) {
  const ramp = ' .:-=+*#%@';
  const aspect = img.naturalHeight / Math.max(1, img.naturalWidth);
  const rows = Math.max(8, Math.round(cols * aspect * 0.52));
  const c = document.createElement('canvas');
  c.width = cols;
  c.height = rows;
  const ctx = c.getContext('2d', { willReadFrequently: true });
  ctx.drawImage(img, 0, 0, cols, rows);
  const { data } = ctx.getImageData(0, 0, cols, rows);
  const lines = [];
  for (let y = 0; y < rows; y++) {
    let row = '';
    for (let x = 0; x < cols; x++) {
      const idx = (y * cols + x) * 4;
      const lum = (0.299 * data[idx] + 0.587 * data[idx + 1] + 0.114 * data[idx + 2]) / 255;
      row += ramp[Math.min(ramp.length - 1, Math.floor(lum * ramp.length))];
    }
    lines.push(row);
  }
  return lines.join('\n');
}

export function inspectImageBinary(file, img, arrayBuffer) {
  const gcd = (a, b) => (b === 0 ? a : gcd(b, a % b));
  const g = gcd(img.naturalWidth, img.naturalHeight) || 1;
  const mp = ((img.naturalWidth * img.naturalHeight) / 1e6).toFixed(2);
  const bytes = new Uint8Array(arrayBuffer);
  let hasExif = false;
  let hasGps = false;
  let containerHint = file.type || 'unknown';
  if (bytes[0] === 0xff && bytes[1] === 0xd8) {
    // Scan JPEG markers for APP1 Exif header
    const ascii = new TextDecoder('latin1').decode(bytes.slice(0, Math.min(bytes.length, 65536)));
    hasExif = ascii.includes('Exif\0\0');
    hasGps = hasExif && (ascii.includes('GPS') || ascii.includes('\x88\x25'));
  } else if (bytes.length >= 12 && String.fromCharCode(bytes[4], bytes[5], bytes[6], bytes[7]) === 'ftyp') {
    const brand = String.fromCharCode(bytes[8], bytes[9], bytes[10], bytes[11]).toLowerCase();
    if (/^(heic|heix|hevc|hevx|mif1|msf1|heim|heis)$/.test(brand)) {
      containerHint = `image/heic (ISO-BMFF ${brand})`;
      const ascii = new TextDecoder('latin1').decode(bytes.slice(0, Math.min(bytes.length, 65536)));
      hasExif = ascii.includes('Exif') || ascii.includes('exif');
      hasGps = hasExif && ascii.includes('GPS');
    }
  }
  return [
    `Filename:    ${file.name}`,
    `MIME Type:   ${containerHint}`,
    `File Size:   ${(file.size / 1024).toFixed(1)} KB (${file.size.toLocaleString()} bytes)`,
    `Dimensions:  ${img.naturalWidth} × ${img.naturalHeight} px (${mp} MP)`,
    `Aspect:      ${img.naturalWidth / g}:${img.naturalHeight / g} (${(img.naturalWidth / img.naturalHeight).toFixed(3)})`,
    `EXIF Header: ${hasExif ? 'Present (strip via Optimize tab)' : 'None detected'}`,
    `GPS Marker:  ${hasGps ? 'Possible GPS metadata detected' : 'None detected'}`,
  ].join('\n');
}
