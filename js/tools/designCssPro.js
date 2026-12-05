import { downloadBlob, showToast, trackEvent } from '../utils.js';

function hexToHsl(hex) {
  const c = (hex || '#0071e3').replace('#', '');
  const f = c.length === 3 ? c.split('').map((x) => x + x).join('') : c;
  const r = parseInt(f.slice(0, 2), 16) / 255;
  const g = parseInt(f.slice(2, 4), 16) / 255;
  const b = parseInt(f.slice(4, 6), 16) / 255;
  const max = Math.max(r, g, b), min = Math.min(r, g, b);
  let h = 0, s = 0;
  const l = (max + min) / 2;
  if (max !== min) {
    const d = max - min;
    s = l > 0.5 ? d / (2 - max - min) : d / (max + min);
    if (max === r) h = ((g - b) / d + (g < b ? 6 : 0)) / 6;
    else if (max === g) h = ((b - r) / d + 2) / 6;
    else h = ((r - g) / d + 4) / 6;
  }
  return [Math.round(h * 360), Math.round(s * 100), Math.round(l * 100)];
}

function hslToHex(h, s, l) {
  const hn = ((h % 360) + 360) % 360;
  const sn = Math.max(0, Math.min(100, s)) / 100;
  const ln = Math.max(0, Math.min(100, l)) / 100;
  const c = (1 - Math.abs(2 * ln - 1)) * sn;
  const x = c * (1 - Math.abs(((hn / 60) % 2) - 1));
  const m = ln - c / 2;
  let r = 0, g = 0, b = 0;
  if (hn < 60) [r, g, b] = [c, x, 0];
  else if (hn < 120) [r, g, b] = [x, c, 0];
  else if (hn < 180) [r, g, b] = [0, c, x];
  else if (hn < 240) [r, g, b] = [0, x, c];
  else if (hn < 300) [r, g, b] = [x, 0, c];
  else [r, g, b] = [c, 0, x];
  return `#${[r, g, b].map((v) => Math.round((v + m) * 255).toString(16).padStart(2, '0')).join('').toUpperCase()}`;
}

async function copyCss(txt, msg = 'Copied CSS') {
  try {
    await navigator.clipboard.writeText(txt);
    showToast(msg);
  } catch {
    showToast('Select and copy manually');
  }
}

export function initDesignCssPro() {
  const host = document.getElementById('dev-design-pro-host');
  if (!host) return;

  host.innerHTML = `
<div class="two-col-io">
  <div class="panel-elevated">
    <div class="toolbar-row">
      <h2 class="panel-title" style="margin:0;">Visual CSS Generators</h2>
      <div style="display:flex;gap:6px;">
        <button type="button" id="cssg-rand" class="btn btn-secondary btn-sm">Randomize</button>
        <button type="button" id="cssg-copy" class="btn btn-primary btn-sm">Copy CSS</button>
      </div>
    </div>
    <div class="inv-grid-3" style="margin-bottom:10px;">
      <select id="cssg-mode" class="select">
        <option value="gradient" selected>Linear / Mesh Gradient</option>
        <option value="glass">Glassmorphism</option>
        <option value="shadow">Box &amp; Text Shadow</option>
        <option value="blob">Organic Blob Radius</option>
        <option value="pattern">CSS Pattern / Dots</option>
        <option value="neubrutal">Neo-Brutalism Card</option>
      </select>
      <input id="cssg-c1" class="input" type="color" value="#0ea5e9" />
      <input id="cssg-c2" class="input" type="color" value="#6366f1" />
    </div>
    <div class="inv-grid-2" style="margin-bottom:10px;">
      <div><label class="field-label" for="cssg-p1"><span id="cssg-l1">Angle / Blur</span><span id="cssg-v1">135</span></label><input id="cssg-p1" class="range" type="range" min="0" max="360" value="135" /></div>
      <div><label class="field-label" for="cssg-p2"><span id="cssg-l2">Intensity / Size</span><span id="cssg-v2">24</span></label><input id="cssg-p2" class="range" type="range" min="4" max="80" value="24" /></div>
    </div>
    <div id="cssg-stage" style="height:140px;border-radius:14px;display:flex;align-items:center;justify-content:center;margin-bottom:10px;border:1px solid var(--border-hairline);overflow:hidden;">
      <div id="cssg-box" style="padding:18px 26px;font-weight:700;font-size:15px;">Sac-Norad Preview</div>
    </div>
    <pre id="cssg-out" class="code-pre" style="min-height:82px;">—</pre>
  </div>

  <div class="dev-stack">
    <div class="panel-elevated">
      <div class="toolbar-row">
        <h2 class="panel-title" style="margin:0;">Color Harmony Palette &amp; Type Scale</h2>
      </div>
      <div class="inv-grid-3" style="margin-bottom:8px;">
        <div><label class="field-label" for="pal-base">Base Color</label><input id="pal-base" class="input" type="color" value="#0071e3" /></div>
        <div><label class="field-label" for="ts-base">Body px</label><input id="ts-base" class="input tabular" type="number" value="16" min="10" max="32" /></div>
        <div><label class="field-label" for="ts-ratio">Type Ratio</label>
          <select id="ts-ratio" class="select">
            <option value="1.2">1.200 Minor 3rd</option>
            <option value="1.25" selected>1.250 Major 3rd</option>
            <option value="1.333">1.333 Perfect 4th</option>
            <option value="1.618">1.618 Golden</option>
          </select>
        </div>
      </div>
      <div id="pal-swatches" class="img-palette-row" style="margin-bottom:10px;"></div>
      <pre id="ts-out" class="code-pre" style="min-height:94px;">—</pre>
    </div>

    <div class="panel-elevated">
      <div class="toolbar-row">
        <h2 class="panel-title" style="margin:0;">SVG Optimizer, Inspector &amp; → PNG</h2>
        <div style="display:flex;gap:6px;flex-wrap:wrap;">
          <button type="button" id="svg-opt-btn" class="btn btn-primary btn-sm">Optimize SVG</button>
          <button type="button" id="svg-png-btn" class="btn btn-secondary btn-sm">Export 2× PNG</button>
        </div>
      </div>
      <div class="field" style="margin-bottom:8px;">
        <input id="svg-file" class="input" type="file" accept=".svg,image/svg+xml" />
      </div>
      <textarea id="svg-in" class="code-area" style="min-height:90px;margin-bottom:8px;" spellcheck="false"><svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 120 120" width="120" height="120">
  <!-- Sample SVG -->
  <rect x="10" y="10" width="100" height="100" rx="24" fill="#0071e3" />
  <circle cx="60" cy="60" r="24" fill="#ffffff" />
</svg></textarea>
      <div id="svg-meta" class="hash-box">—</div>
    </div>
  </div>
</div>
`;

  // 1. Visual CSS Generators
  const modeSel = document.getElementById('cssg-mode');
  const c1 = document.getElementById('cssg-c1');
  const c2 = document.getElementById('cssg-c2');
  const p1 = document.getElementById('cssg-p1');
  const p2 = document.getElementById('cssg-p2');
  const stage = document.getElementById('cssg-stage');
  const box = document.getElementById('cssg-box');
  const out = document.getElementById('cssg-out');
  let blobShape = '42% 58% 64% 36% / 44% 38% 62% 56%';

  function syncCssGen() {
    document.getElementById('cssg-v1').textContent = p1.value;
    document.getElementById('cssg-v2').textContent = p2.value;
    const m = modeSel.value;
    const a = c1.value, b = c2.value;
    const v1 = Number(p1.value), v2 = Number(p2.value);

    // Reset inline styles cleanly
    stage.style.cssText = 'height:140px;border-radius:14px;display:flex;align-items:center;justify-content:center;margin-bottom:10px;border:1px solid var(--border-hairline);overflow:hidden;';
    box.style.cssText = 'padding:18px 26px;font-weight:700;font-size:15px;';

    let css = '';
    if (m === 'gradient') {
      const grad = `linear-gradient(${v1}deg, ${a} 0%, ${b} 100%)`;
      stage.style.background = grad;
      box.style.color = '#ffffff';
      css = `background: ${grad};`;
    } else if (m === 'glass') {
      const blur = Math.max(2, Math.round(v2 / 2));
      stage.style.background = `radial-gradient(circle at 25% 30%, ${a}, ${b})`;
      box.style.background = 'rgba(255, 255, 255, 0.18)';
      box.style.backdropFilter = `blur(${blur}px)`;
      box.style.borderRadius = '16px';
      box.style.border = '1px solid rgba(255, 255, 255, 0.32)';
      box.style.color = '#ffffff';
      css = `background: rgba(255, 255, 255, 0.18);\nbackdrop-filter: blur(${blur}px);\n-webkit-backdrop-filter: blur(${blur}px);\nborder: 1px solid rgba(255, 255, 255, 0.32);\nborder-radius: 16px;`;
    } else if (m === 'shadow') {
      const y = Math.round(v2 * 0.5);
      const blur = v2;
      const sh = `0 ${y}px ${blur}px -4px ${a}55, 0 4px 12px rgba(0, 0, 0, 0.08)`;
      stage.style.background = 'var(--bg-subtle)';
      box.style.background = 'var(--bg-elevated)';
      box.style.borderRadius = '14px';
      box.style.boxShadow = sh;
      css = `box-shadow: ${sh};\ntext-shadow: 0 2px 8px ${b}44;`;
    } else if (m === 'blob') {
      stage.style.background = 'var(--bg-subtle)';
      box.style.background = `linear-gradient(135deg, ${a}, ${b})`;
      box.style.color = '#ffffff';
      box.style.borderRadius = blobShape;
      box.style.padding = '34px 40px';
      css = `border-radius: ${blobShape};\nbackground: linear-gradient(135deg, ${a}, ${b});`;
    } else if (m === 'pattern') {
      const sz = Math.max(10, v2);
      const pat = `radial-gradient(${a} 1.5px, transparent 1.5px)`;
      stage.style.backgroundColor = `${b}18`;
      stage.style.backgroundImage = pat;
      stage.style.backgroundSize = `${sz}px ${sz}px`;
      css = `background-color: ${b}18;\nbackground-image: ${pat};\nbackground-size: ${sz}px ${sz}px;`;
    } else {
      stage.style.background = `${b}22`;
      box.style.background = a;
      box.style.color = '#ffffff';
      box.style.border = '3px solid #111113';
      box.style.borderRadius = '10px';
      box.style.boxShadow = '6px 6px 0 #111113';
      css = `background: ${a};\nborder: 3px solid #111113;\nborder-radius: 10px;\nbox-shadow: 6px 6px 0 #111113;`;
    }
    out.textContent = css;
  }

  [modeSel, c1, c2, p1, p2].forEach((el) => el.addEventListener('input', syncCssGen));
  modeSel.addEventListener('change', syncCssGen);
  document.getElementById('cssg-rand').addEventListener('click', () => {
    const r = (min, max) => Math.floor(min + Math.random() * (max - min));
    c1.value = hslToHex(r(0, 360), r(65, 92), r(45, 60));
    c2.value = hslToHex(r(0, 360), r(65, 92), r(42, 58));
    p1.value = String(r(0, 360));
    blobShape = `${r(28, 72)}% ${r(28, 72)}% ${r(28, 72)}% ${r(28, 72)}% / ${r(28, 72)}% ${r(28, 72)}% ${r(28, 72)}% ${r(28, 72)}%`;
    syncCssGen();
  });
  document.getElementById('cssg-copy').addEventListener('click', () => copyCss(out.textContent));
  syncCssGen();

  // 2. Color Harmony Palette & Modular Type Scale
  const palBase = document.getElementById('pal-base');
  const palSwatches = document.getElementById('pal-swatches');
  const tsBase = document.getElementById('ts-base');
  const tsRatio = document.getElementById('ts-ratio');
  const tsOut = document.getElementById('ts-out');

  function syncPaletteAndType() {
    const [h, s, l] = hexToHsl(palBase.value);
    const items = [
      ['Base', hslToHex(h, s, l)],
      ['Comp', hslToHex(h + 180, s, l)],
      ['Analog -30°', hslToHex(h - 30, s, l)],
      ['Analog +30°', hslToHex(h + 30, s, l)],
      ['Triad', hslToHex(h + 120, s, l)],
      ['Tint', hslToHex(h, Math.max(20, s - 12), Math.min(92, l + 24))],
      ['Shade', hslToHex(h, s, Math.max(16, l - 22))],
    ];
    palSwatches.innerHTML = '';
    for (const [label, hex] of items) {
      const btn = document.createElement('button');
      btn.type = 'button';
      btn.className = 'img-swatch-chip';
      btn.title = `${label}: ${hex}`;
      btn.innerHTML = `<span class="img-swatch-dot" style="background:${hex};"></span><span>${hex}</span>`;
      btn.addEventListener('click', () => copyCss(hex, `Copied ${label} ${hex}`));
      palSwatches.appendChild(btn);
    }

    const base = Math.max(10, parseFloat(tsBase.value) || 16);
    const ratio = parseFloat(tsRatio.value) || 1.25;
    const steps = [
      ['h1', 4], ['h2', 3], ['h3', 2], ['h4', 1], ['body', 0], ['small', -1],
    ];
    tsOut.textContent = steps
      .map(([tag, exp]) => {
        const px = base * Math.pow(ratio, exp);
        return `${tag.padEnd(6)} ${px.toFixed(1).padStart(5)}px  (${(px / 16).toFixed(3)}rem)`;
      })
      .join('\n');
  }
  [palBase, tsBase, tsRatio].forEach((el) => el.addEventListener('input', syncPaletteAndType));
  tsRatio.addEventListener('change', syncPaletteAndType);
  syncPaletteAndType();

  // 3. SVG Optimizer, Inspector & SVG -> 2x PNG
  const svgFile = document.getElementById('svg-file');
  const svgIn = document.getElementById('svg-in');
  const svgMeta = document.getElementById('svg-meta');

  function inspectSvg() {
    const raw = svgIn.value.trim();
    const doc = new DOMParser().parseFromString(raw, 'image/svg+xml');
    const svgEl = doc.querySelector('svg');
    if (!svgEl || doc.querySelector('parsererror')) {
      svgMeta.textContent = '✕ Invalid SVG markup';
      return;
    }
    const vb = svgEl.getAttribute('viewBox') || 'none';
    const els = svgEl.querySelectorAll('path,rect,circle,ellipse,polygon,polyline,line,text').length;
    svgMeta.textContent = `Valid SVG · ${raw.length} bytes · viewBox="${vb}" · ${els} vector primitives`;
  }
  svgIn.addEventListener('input', inspectSvg);
  svgFile.addEventListener('change', async () => {
    const f = svgFile.files?.[0];
    if (!f) return;
    svgIn.value = await f.text();
    inspectSvg();
  });
  inspectSvg();

  document.getElementById('svg-opt-btn').addEventListener('click', () => {
    const orig = svgIn.value;
    const opt = orig
      .replace(/<\?xml[\s\S]*?\?>/gi, '')
      .replace(/<!--[\s\S]*?-->/g, '')
      .replace(/<metadata[\s\S]*?<\/metadata>/gi, '')
      .replace(/\s{2,}/g, ' ')
      .replace(/>\s+</g, '><')
      .trim();
    const saved = Math.max(0, orig.length - opt.length);
    svgIn.value = opt;
    inspectSvg();
    showToast(`Optimized SVG — saved ${saved} bytes (${orig.length ? Math.round((saved / orig.length) * 100) : 0}%)`);
    trackEvent('dev_svg_optimize');
  });

  document.getElementById('svg-png-btn').addEventListener('click', () => {
    const raw = svgIn.value.trim();
    const blob = new Blob([raw], { type: 'image/svg+xml;charset=utf-8' });
    const url = URL.createObjectURL(blob);
    const img = new Image();
    img.onload = () => {
      const c = document.createElement('canvas');
      c.width = (img.width || 512) * 2;
      c.height = (img.height || 512) * 2;
      const ctx = c.getContext('2d');
      ctx.scale(2, 2);
      ctx.drawImage(img, 0, 0);
      URL.revokeObjectURL(url);
      c.toBlob((b) => b && downloadBlob(b, 'sac-norad-svg-2x.png'), 'image/png');
    };
    img.onerror = () => {
      URL.revokeObjectURL(url);
      showToast('Could not rasterize SVG');
    };
    img.src = url;
  });
}
