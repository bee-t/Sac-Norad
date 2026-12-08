import { downloadBlob, ensureJsZip, loadImageElement, normalizeImageFile, showToast, trackEvent } from '../utils.js';
import {
  extractDominantPalette,
  imageToAscii,
  inspectImageBinary,
  renderColorBlindCanvas,
  renderFilteredCanvas,
} from './imageFilters.js';
import { initPassportPhotoMaker } from './everydayTools.js';

function canvasToBlob(canvas, mime = 'image/png', quality = 0.92) {
  return new Promise((resolve) => canvas.toBlob((b) => resolve(b), mime, quality));
}

async function fileToImg(file) {
  const ready = await normalizeImageFile(file);
  const url = URL.createObjectURL(ready);
  try {
    return await loadImageElement(url);
  } finally {
    URL.revokeObjectURL(url);
  }
}

function drawRounded(ctx, x, y, w, h, r) {
  const rad = Math.min(r, w / 2, h / 2);
  ctx.beginPath();
  ctx.moveTo(x + rad, y);
  ctx.arcTo(x + w, y, x + w, y + h, rad);
  ctx.arcTo(x + w, y + h, x, y + h, rad);
  ctx.arcTo(x, y + h, x, y, rad);
  ctx.arcTo(x, y, x + w, y, rad);
  ctx.closePath();
}

const MOCK_GRADS = {
  ocean: ['#0ea5e9', '#2563eb', '#4f46e5'],
  sunset: ['#fb7185', '#f97316', '#f59e0b'],
  aurora: ['#6366f1', '#a855f7', '#ec4899'],
  carbon: ['#27272a', '#18181b', '#09090b'],
  paper: ['#f8fafc', '#e2e8f0', '#cbd5e1'],
};

function buildProHtml() {
  return `
<!-- TAB 2: Filters, Effects, Crop, Compare & Palette -->
<div id="img-pane-fx" class="dev-stack hidden">
  <div class="two-col-io">
    <div class="panel-elevated">
      <div class="toolbar-row">
        <h2 class="panel-title" style="margin:0;">Filters, Effects &amp; Palette</h2>
        <div style="display:flex;gap:6px;flex-wrap:wrap;">
          <button type="button" id="imgfx-split-btn" class="btn btn-secondary btn-sm" title="Toggle 50/50 Before/After split (or drag directly on photo)">50/50 Split</button>
          <button type="button" id="imgfx-reset" class="btn btn-ghost btn-sm">Reset</button>
          <button type="button" id="imgfx-dl" class="btn btn-primary btn-sm" disabled>Download PNG</button>
        </div>
      </div>
      <div class="field">
        <label class="field-label" for="imgfx-file">Choose Image (or uses image from Optimize tab)</label>
        <input id="imgfx-file" class="input" type="file" accept="image/*,.heic,.heif" />
      </div>
      <div class="img-pro-stage img-checkerboard">
        <canvas id="imgfx-canvas" class="img-pro-canvas"></canvas>
      </div>
      <div class="field" style="margin-top:12px;margin-bottom:0;">
        <label class="field-label" for="imgfx-compare">
          <span>Before / After Split Compare (drag directly on photo)</span>
          <span id="imgfx-compare-val" class="field-value">100%</span>
        </label>
        <input id="imgfx-compare" class="range" type="range" min="0" max="100" value="100" />
      </div>
      <div id="imgfx-palette" class="img-palette-row"></div>
    </div>

    <div class="panel-elevated">
      <h2 class="panel-title">Adjustments &amp; Transform</h2>
      <div class="inv-grid-2" style="margin-bottom:10px;">
        <div>
          <label class="field-label" for="imgfx-effect">Filter / Effect</label>
          <select id="imgfx-effect" class="select">
            <option value="none">None (Original)</option>
            <option value="grayscale">Grayscale</option>
            <option value="sepia">Sepia</option>
            <option value="invert">Invert Colors</option>
            <option value="duotone">Duotone</option>
            <option value="sharpen">Sharpen</option>
            <option value="vignette">Vignette</option>
            <option value="grain">Film Grain</option>
            <option value="posterize">Posterize</option>
            <option value="threshold">Threshold (B&amp;W)</option>
            <option value="solarize">Solarize</option>
            <option value="emboss">Emboss</option>
            <option value="edge">Edge Detection</option>
            <option value="sketch">Pencil Sketch</option>
            <option value="pixelate">Pixel Art</option>
            <option value="halftone">Halftone Dots</option>
          </select>
        </div>
        <div>
          <label class="field-label" for="imgfx-format">Export Format</label>
          <select id="imgfx-format" class="select">
            <option value="image/png">PNG (Transparent)</option>
            <option value="image/webp">WebP</option>
            <option value="image/jpeg">JPEG</option>
          </select>
        </div>
      </div>

      <div id="imgfx-duotone-row" class="inv-grid-2 hidden" style="margin-bottom:10px;">
        <div>
          <label class="field-label" for="imgfx-duo-dark">Duotone Shadow</label>
          <input id="imgfx-duo-dark" class="input" type="color" value="#1e1b4b" />
        </div>
        <div>
          <label class="field-label" for="imgfx-duo-light">Duotone Highlight</label>
          <input id="imgfx-duo-light" class="input" type="color" value="#38bdf8" />
        </div>
      </div>

      <div class="inv-grid-2">
        <div class="field"><label class="field-label" for="imgfx-bright"><span>Brightness</span><span id="imgfx-bright-v">100%</span></label><input id="imgfx-bright" class="range" type="range" min="20" max="200" value="100" /></div>
        <div class="field"><label class="field-label" for="imgfx-contrast"><span>Contrast</span><span id="imgfx-contrast-v">100%</span></label><input id="imgfx-contrast" class="range" type="range" min="20" max="220" value="100" /></div>
        <div class="field"><label class="field-label" for="imgfx-sat"><span>Saturation</span><span id="imgfx-sat-v">100%</span></label><input id="imgfx-sat" class="range" type="range" min="0" max="250" value="100" /></div>
        <div class="field"><label class="field-label" for="imgfx-hue"><span>Hue Shift</span><span id="imgfx-hue-v">0°</span></label><input id="imgfx-hue" class="range" type="range" min="-180" max="180" value="0" /></div>
        <div class="field"><label class="field-label" for="imgfx-blur"><span>Blur (px)</span><span id="imgfx-blur-v">0</span></label><input id="imgfx-blur" class="range" type="range" min="0" max="20" value="0" /></div>
        <div class="field"><label class="field-label" for="imgfx-gamma"><span>Gamma</span><span id="imgfx-gamma-v">1.0</span></label><input id="imgfx-gamma" class="range" type="range" min="0.4" max="2.4" step="0.1" value="1.0" /></div>
      </div>

      <div class="divider" style="margin:10px 0 14px;"></div>
      <div style="display:flex;gap:6px;flex-wrap:wrap;margin-bottom:12px;">
        <button type="button" id="imgfx-rot" class="btn btn-secondary btn-sm">Rotate 90°</button>
        <button type="button" id="imgfx-fliph" class="btn btn-secondary btn-sm">Flip H</button>
        <button type="button" id="imgfx-flipv" class="btn btn-secondary btn-sm">Flip V</button>
        <label style="display:inline-flex;align-items:center;gap:6px;font-size:12.5px;margin-left:auto;cursor:pointer;">
          <input id="imgfx-circle" type="checkbox" /> Circle Crop
        </label>
      </div>
      <div class="inv-grid-3">
        <div>
          <label class="field-label" for="imgfx-radius">Corners (%)</label>
          <input id="imgfx-radius" class="input tabular" type="number" min="0" max="50" value="0" />
        </div>
        <div>
          <label class="field-label" for="imgfx-border">Border (px)</label>
          <input id="imgfx-border" class="input tabular" type="number" min="0" max="120" value="0" />
        </div>
        <div>
          <label class="field-label" for="imgfx-border-col">Border Color</label>
          <input id="imgfx-border-col" class="input" type="color" value="#ffffff" />
        </div>
      </div>
    </div>
  </div>
</div>

<!-- TAB 3: Device Mockups, Watermark & Meme / Caption Maker -->
<div id="img-pane-mock" class="dev-stack hidden">
  <div class="two-col-io">
    <div class="panel-elevated">
      <div class="toolbar-row">
        <h2 class="panel-title" style="margin:0;">Device &amp; Window Mockups</h2>
        <button type="button" id="imgmock-dl" class="btn btn-primary btn-sm" disabled>Download Mockup PNG</button>
      </div>
      <div class="field">
        <label class="field-label" for="imgmock-file">Choose Screenshot or Photo</label>
        <input id="imgmock-file" class="input" type="file" accept="image/*,.heic,.heif" />
      </div>
      <div class="inv-grid-3" style="margin-bottom:10px;">
        <select id="imgmock-frame" class="select">
          <option value="macos">macOS Window</option>
          <option value="browser">Browser Frame</option>
          <option value="phone">Phone Mockup</option>
          <option value="laptop">Laptop Frame</option>
          <option value="card">Clean Shadow Card</option>
        </select>
        <select id="imgmock-bg" class="select">
          <option value="ocean">Ocean Blue</option>
          <option value="sunset">Sunset Rose</option>
          <option value="aurora">Aurora Violet</option>
          <option value="carbon">Carbon Dark</option>
          <option value="paper">Minimal Paper</option>
        </select>
        <input id="imgmock-title" class="input" type="text" value="sac-norad.net" placeholder="Window title / URL" />
      </div>
      <div class="img-pro-stage">
        <canvas id="imgmock-canvas" class="img-pro-canvas"></canvas>
      </div>
    </div>

    <div class="panel-elevated">
      <div class="toolbar-row">
        <h2 class="panel-title" style="margin:0;">Watermark &amp; Meme / Caption Maker</h2>
        <button type="button" id="imgmeme-dl" class="btn btn-primary btn-sm" disabled>Download PNG</button>
      </div>
      <div class="field">
        <label class="field-label" for="imgmeme-file">Choose Image</label>
        <input id="imgmeme-file" class="input" type="file" accept="image/*,.heic,.heif" />
      </div>
      <div class="inv-grid-3" style="margin-bottom:8px;">
        <select id="imgmeme-mode" class="select">
          <option value="meme">Meme (Top / Bottom)</option>
          <option value="watermark">Tiled Watermark</option>
          <option value="corner">Corner Stamp</option>
        </select>
        <input id="imgmeme-top" class="input" type="text" value="100% LOCAL" placeholder="Top / Watermark text" />
        <input id="imgmeme-bot" class="input" type="text" value="ZERO UPLOADS" placeholder="Bottom caption" />
      </div>
      <div class="field">
        <label class="field-label" for="imgmeme-opacity"><span>Text / Watermark Opacity</span><span id="imgmeme-op-v">92%</span></label>
        <input id="imgmeme-opacity" class="range" type="range" min="10" max="100" value="92" />
      </div>
      <div class="img-pro-stage">
        <canvas id="imgmeme-canvas" class="img-pro-canvas"></canvas>
      </div>
    </div>
  </div>

  <div class="panel-elevated">
    <div class="toolbar-row">
      <h2 class="panel-title" style="margin:0;">Social Media Exact-Size Cropper (9 Presets)</h2>
      <div style="display:flex;gap:6px;flex-wrap:wrap;">
        <button type="button" id="imgsoc-dl-png" class="btn btn-primary btn-sm" disabled>Download PNG</button>
        <button type="button" id="imgsoc-dl-jpg" class="btn btn-secondary btn-sm" disabled>Download JPG</button>
      </div>
    </div>
    <div class="inv-grid-3" style="margin-bottom:10px;">
      <div>
        <label class="field-label" for="imgsoc-file">Choose Image (or uses Optimize tab)</label>
        <input id="imgsoc-file" class="input" type="file" accept="image/*,.heic,.heif" />
      </div>
      <div>
        <label class="field-label" for="imgsoc-preset">Platform Size</label>
        <select id="imgsoc-preset" class="select">
          <option value="1080x1080" selected>Instagram Post (1080 × 1080)</option>
          <option value="1080x1920">Instagram Story / Reels (1080 × 1920)</option>
          <option value="1200x675">X / Twitter Post (1200 × 675)</option>
          <option value="1500x500">X / Twitter Header (1500 × 500)</option>
          <option value="1200x627">LinkedIn / OG Post (1200 × 627)</option>
          <option value="1584x396">LinkedIn Banner (1584 × 396)</option>
          <option value="1280x720">YouTube Thumbnail (1280 × 720)</option>
          <option value="2560x1440">YouTube Banner (2560 × 1440)</option>
          <option value="512x512">Profile Avatar (512 × 512)</option>
        </select>
      </div>
      <div>
        <label class="field-label" for="imgsoc-fit">Fit Mode</label>
        <select id="imgsoc-fit" class="select">
          <option value="cover" selected>Smart Cover Crop (Fill)</option>
          <option value="blur">Blurred Backdrop (No Crop)</option>
        </select>
      </div>
    </div>
    <div class="img-pro-stage" style="min-height:220px;">
      <canvas id="imgsoc-canvas" class="img-pro-canvas"></canvas>
    </div>
  </div>

  <div id="img-passport-host"></div>
</div>

<!-- TAB 4: Stitcher, Contact Sheet, Grid Splitter & Background Cutout -->
<div id="img-pane-stitch" class="dev-stack hidden">
  <div class="two-col-io">
    <div class="panel-elevated">
      <div class="toolbar-row">
        <h2 class="panel-title" style="margin:0;">Screenshot Stitcher &amp; Contact Sheet</h2>
        <button type="button" id="imgstitch-dl" class="btn btn-primary btn-sm" disabled>Download Stitched PNG</button>
      </div>
      <div class="field">
        <label class="field-label" for="imgstitch-files">Select 2 or more images</label>
        <input id="imgstitch-files" class="input" type="file" accept="image/*,.heic,.heif" multiple />
      </div>
      <div class="inv-grid-3" style="margin-bottom:10px;">
        <select id="imgstitch-mode" class="select">
          <option value="vertical">Stitch Vertical</option>
          <option value="horizontal">Stitch Horizontal</option>
          <option value="grid">Contact Sheet (2-col)</option>
        </select>
        <input id="imgstitch-gap" class="input tabular" type="number" min="0" max="80" value="8" placeholder="Gap px" />
        <input id="imgstitch-bg" class="input" type="color" value="#ffffff" />
      </div>
      <div class="img-pro-stage">
        <canvas id="imgstitch-canvas" class="img-pro-canvas"></canvas>
      </div>
    </div>

    <div class="dev-stack">
      <div class="panel-elevated">
        <div class="toolbar-row">
          <h2 class="panel-title" style="margin:0;">White / Green-Screen BG &amp; Signature Cutout</h2>
          <button type="button" id="imgbg-dl" class="btn btn-primary btn-sm" disabled>Download Transparent PNG</button>
        </div>
        <div class="field">
          <label class="field-label" for="imgbg-file">Choose Logo, Signature, or Chroma-Key Photo</label>
          <input id="imgbg-file" class="input" type="file" accept="image/*,.heic,.heif" />
        </div>
        <div class="dev-chip-row" id="imgbg-presets">
          <button type="button" class="dev-mini-chip active" data-col="#ffffff" data-tol="42">White BG / Signature</button>
          <button type="button" class="dev-mini-chip" data-col="#00ff00" data-tol="85">Green Screen</button>
          <button type="button" class="dev-mini-chip" data-col="#000000" data-tol="38">Black BG</button>
        </div>
        <div class="inv-grid-2" style="margin-bottom:10px;">
          <div>
            <label class="field-label" for="imgbg-color">Target BG Color</label>
            <input id="imgbg-color" class="input" type="color" value="#ffffff" />
          </div>
          <div>
            <label class="field-label" for="imgbg-tol"><span>Tolerance</span><span id="imgbg-tol-v">42</span></label>
            <input id="imgbg-tol" class="range" type="range" min="5" max="150" value="42" />
          </div>
        </div>
        <div class="img-pro-stage img-checkerboard" style="min-height:170px;">
          <canvas id="imgbg-canvas" class="img-pro-canvas" style="max-height:220px;"></canvas>
        </div>
      </div>

      <div class="panel-elevated">
        <div class="toolbar-row">
          <h2 class="panel-title" style="margin:0;">Image Grid Splitter (→ ZIP)</h2>
          <button type="button" id="imgsplit-dl" class="btn btn-secondary btn-sm" disabled>Split &amp; Download ZIP</button>
        </div>
        <div class="inv-grid-2">
          <input id="imgsplit-file" class="input" type="file" accept="image/*,.heic,.heif" />
          <select id="imgsplit-grid" class="select">
            <option value="2x2">2 × 2 (4 tiles)</option>
            <option value="3x3" selected>3 × 3 (Instagram Grid)</option>
            <option value="1x3">1 × 3 (Panorama Strip)</option>
            <option value="3x1">3 × 1 (Vertical Stack)</option>
          </select>
        </div>
      </div>
    </div>
  </div>
</div>

<!-- TAB 5: Inspector / EXIF, Color Blindness Simulator & Image -> ASCII -->
<div id="img-pane-inspect" class="dev-stack hidden">
  <div class="two-col-io">
    <div class="panel-elevated">
      <h2 class="panel-title">Image Inspector &amp; EXIF Detector</h2>
      <div class="field">
        <label class="field-label" for="imginsp-file">Choose Image to Inspect (or uses Optimize tab image)</label>
        <input id="imginsp-file" class="input" type="file" accept="image/*,.heic,.heif" />
      </div>
      <pre id="imginsp-out" class="code-pre" style="min-height:150px;">Choose an image above to view dimensions, aspect ratio, megapixels, and EXIF/GPS markers…</pre>
    </div>

    <div class="panel-elevated">
      <div class="toolbar-row">
        <h2 class="panel-title" style="margin:0;">Color Blindness Simulator</h2>
        <div style="display:flex;gap:6px;">
          <select id="imgcb-mode" class="select" style="width:auto;padding:4px 8px;font-size:12px;">
            <option value="protanopia">Protanopia (Red-blind)</option>
            <option value="deuteranopia">Deuteranopia (Green-blind)</option>
            <option value="tritanopia">Tritanopia (Blue-blind)</option>
            <option value="achromatopsia">Achromatopsia (Mono)</option>
            <option value="normal">Normal Vision</option>
          </select>
          <button type="button" id="imgcb-dl" class="btn btn-secondary btn-sm" disabled>PNG</button>
        </div>
      </div>
      <div class="img-pro-stage" style="min-height:200px;">
        <canvas id="imgcb-canvas" class="img-pro-canvas" style="max-height:260px;"></canvas>
      </div>
    </div>
  </div>

  <div class="panel-elevated">
    <div class="toolbar-row">
      <h2 class="panel-title" style="margin:0;">Image → ASCII Art</h2>
      <div style="display:flex;gap:8px;align-items:center;flex-wrap:wrap;">
        <label style="font-size:12px;color:var(--text-secondary);">Cols: <input id="imgascii-cols" type="range" min="40" max="130" value="84" style="width:90px;vertical-align:middle;" /></label>
        <button type="button" id="imgascii-copy" class="btn btn-secondary btn-sm">Copy ASCII</button>
        <button type="button" id="imgascii-dl" class="btn btn-ghost btn-sm">Download .txt</button>
      </div>
    </div>
    <pre id="imgascii-out" class="img-ascii-pre">Load an image in Inspect or Optimize tab to generate ASCII art…</pre>
  </div>
</div>
`;
}

export function initImageStudioPro(getSharedOptItem) {
  const host = document.getElementById('img-pro-host');
  if (!host) return;
  host.innerHTML = buildProHtml();

  const tabs = {
    opt: [document.getElementById('img-tab-opt'), document.getElementById('img-pane-opt')],
    fx: [document.getElementById('img-tab-fx'), document.getElementById('img-pane-fx')],
    mock: [document.getElementById('img-tab-mock'), document.getElementById('img-pane-mock')],
    stitch: [document.getElementById('img-tab-stitch'), document.getElementById('img-pane-stitch')],
    inspect: [document.getElementById('img-tab-inspect'), document.getElementById('img-pane-inspect')],
  };

  let fxImg = null;
  let mockImg = null;
  let memeImg = null;
  let socImg = null;
  let bgImg = null;
  let splitImg = null;
  let inspFile = null;
  let inspImg = null;

  function setTab(key) {
    Object.entries(tabs).forEach(([k, [btn, pane]]) => {
      if (btn) btn.classList.toggle('active', k === key);
      if (pane) pane.classList.toggle('hidden', k !== key);
    });
    // Auto-pull latest image from Optimize tab if current pro tab has no image yet
    const shared = typeof getSharedOptItem === 'function' ? getSharedOptItem() : null;
    if (shared && shared.img) {
      if (key === 'fx' && !fxImg) {
        fxImg = shared.img;
        syncFx();
      } else if (key === 'mock') {
        if (!mockImg) { mockImg = shared.img; syncMock(); }
        if (!memeImg) { memeImg = shared.img; syncMeme(); }
        if (!socImg) { socImg = shared.img; syncSocial(); }
      } else if (key === 'stitch') {
        if (!bgImg) { bgImg = shared.img; syncBgCutout(); }
        if (!splitImg) { splitImg = shared.img; document.getElementById('imgsplit-dl').disabled = false; }
      } else if (key === 'inspect' && !inspImg) {
        inspFile = shared.file;
        inspImg = shared.img;
        syncInspect();
      }
    }
  }

  Object.entries(tabs).forEach(([k, [btn]]) => {
    if (btn) btn.addEventListener('click', () => setTab(k));
  });

  // =========================================================================
  // TAB 2: Filters, Effects, Transform, Compare & Palette
  // =========================================================================
  const fxFile = document.getElementById('imgfx-file');
  const fxCanvas = document.getElementById('imgfx-canvas');
  const fxDl = document.getElementById('imgfx-dl');
  const fxReset = document.getElementById('imgfx-reset');
  const fxEffect = document.getElementById('imgfx-effect');
  const fxFmt = document.getElementById('imgfx-format');
  const fxDuoRow = document.getElementById('imgfx-duotone-row');
  const fxDuoDark = document.getElementById('imgfx-duo-dark');
  const fxDuoLight = document.getElementById('imgfx-duo-light');
  const fxBright = document.getElementById('imgfx-bright');
  const fxContrast = document.getElementById('imgfx-contrast');
  const fxSat = document.getElementById('imgfx-sat');
  const fxHue = document.getElementById('imgfx-hue');
  const fxBlur = document.getElementById('imgfx-blur');
  const fxGamma = document.getElementById('imgfx-gamma');
  const fxRadius = document.getElementById('imgfx-radius');
  const fxBorder = document.getElementById('imgfx-border');
  const fxBorderCol = document.getElementById('imgfx-border-col');
  const fxCircle = document.getElementById('imgfx-circle');
  const fxCompare = document.getElementById('imgfx-compare');
  const fxPalette = document.getElementById('imgfx-palette');
  let fxRotate = 0;
  let fxFlipH = false;
  let fxFlipV = false;

  function renderPaletteChips(img) {
    if (!fxPalette || !img) return;
    const cols = extractDominantPalette(img, 6);
    fxPalette.innerHTML = '';
    for (const c of cols) {
      const btn = document.createElement('button');
      btn.type = 'button';
      btn.className = 'img-swatch-chip';
      btn.innerHTML = `<span class="img-swatch-dot" style="background:${c.hex};"></span><span>${c.hex}</span>`;
      btn.addEventListener('click', async () => {
        try {
          await navigator.clipboard.writeText(c.hex);
          showToast(`Copied ${c.hex}`);
        } catch {
          showToast(c.hex);
        }
      });
      fxPalette.appendChild(btn);
    }
  }

  function syncFx() {
    document.getElementById('imgfx-bright-v').textContent = `${fxBright.value}%`;
    document.getElementById('imgfx-contrast-v').textContent = `${fxContrast.value}%`;
    document.getElementById('imgfx-sat-v').textContent = `${fxSat.value}%`;
    document.getElementById('imgfx-hue-v').textContent = `${fxHue.value}°`;
    document.getElementById('imgfx-blur-v').textContent = fxBlur.value;
    document.getElementById('imgfx-gamma-v').textContent = Number(fxGamma.value).toFixed(1);
    document.getElementById('imgfx-compare-val').textContent = `${fxCompare.value}%`;
    fxDuoRow.classList.toggle('hidden', fxEffect.value !== 'duotone');

    if (!fxImg) return;
    renderFilteredCanvas(fxCanvas, fxImg, {
      effect: fxEffect.value,
      brightness: Number(fxBright.value),
      contrast: Number(fxContrast.value),
      saturate: Number(fxSat.value),
      hue: Number(fxHue.value),
      blur: Number(fxBlur.value),
      gamma: Number(fxGamma.value),
      rotate: fxRotate,
      flipH: fxFlipH,
      flipV: fxFlipV,
      radiusPct: Number(fxRadius.value) || 0,
      circleCrop: fxCircle.checked,
      borderPx: Number(fxBorder.value) || 0,
      borderColor: fxBorderCol.value,
      duotoneDark: fxDuoDark.value,
      duotoneLight: fxDuoLight.value,
      comparePct: Number(fxCompare.value),
    });
    fxDl.disabled = false;
    if (!fxPalette.children.length) renderPaletteChips(fxImg);
  }

  fxFile.addEventListener('change', async () => {
    const f = fxFile.files?.[0];
    if (!f) return;
    fxImg = await fileToImg(f);
    fxPalette.innerHTML = '';
    syncFx();
  });

  [fxEffect, fxDuoDark, fxDuoLight, fxBright, fxContrast, fxSat, fxHue, fxBlur, fxGamma, fxRadius, fxBorder, fxBorderCol, fxCircle, fxCompare]
    .forEach((el) => el.addEventListener('input', syncFx));
  fxEffect.addEventListener('change', syncFx);
  fxCircle.addEventListener('change', syncFx);

  document.getElementById('imgfx-rot').addEventListener('click', () => { fxRotate = (fxRotate + 90) % 360; syncFx(); });
  document.getElementById('imgfx-fliph').addEventListener('click', () => { fxFlipH = !fxFlipH; syncFx(); });
  document.getElementById('imgfx-flipv').addEventListener('click', () => { fxFlipV = !fxFlipV; syncFx(); });

  // 1-Click 50/50 Split toggle + direct mouse/touch drag scrubbing right on the canvas
  const fxSplitBtn = document.getElementById('imgfx-split-btn');
  fxSplitBtn?.addEventListener('click', () => {
    const cur = Number(fxCompare.value);
    fxCompare.value = cur < 95 ? '100' : '50';
    syncFx();
  });

  let scrubbingCompare = false;
  const scrubFromPointer = (clientX) => {
    if (!fxImg) return;
    const rect = fxCanvas.getBoundingClientRect();
    if (!rect.width) return;
    const pct = Math.max(0, Math.min(100, Math.round(((clientX - rect.left) / rect.width) * 100)));
    fxCompare.value = String(pct);
    syncFx();
  };
  fxCanvas.style.cursor = 'ew-resize';
  fxCanvas.style.touchAction = 'none';
  fxCanvas.addEventListener('pointerdown', (e) => {
    if (!fxImg) return;
    scrubbingCompare = true;
    try { fxCanvas.setPointerCapture(e.pointerId); } catch {}
    scrubFromPointer(e.clientX);
  });
  fxCanvas.addEventListener('pointermove', (e) => {
    if (!scrubbingCompare) return;
    scrubFromPointer(e.clientX);
  });
  const endScrub = (e) => {
    if (!scrubbingCompare) return;
    scrubbingCompare = false;
    if (e && typeof e.pointerId === 'number') {
      try { fxCanvas.releasePointerCapture(e.pointerId); } catch {}
    }
  };
  fxCanvas.addEventListener('pointerup', endScrub);
  fxCanvas.addEventListener('pointercancel', endScrub);
  fxReset.addEventListener('click', () => {
    fxEffect.value = 'none';
    fxBright.value = '100';
    fxContrast.value = '100';
    fxSat.value = '100';
    fxHue.value = '0';
    fxBlur.value = '0';
    fxGamma.value = '1.0';
    fxRadius.value = '0';
    fxBorder.value = '0';
    fxCircle.checked = false;
    fxCompare.value = '100';
    fxRotate = 0;
    fxFlipH = false;
    fxFlipV = false;
    syncFx();
  });

  fxDl.addEventListener('click', async () => {
    if (!fxImg) return;
    // Render full output without compare split line
    const out = document.createElement('canvas');
    renderFilteredCanvas(out, fxImg, {
      effect: fxEffect.value,
      brightness: Number(fxBright.value),
      contrast: Number(fxContrast.value),
      saturate: Number(fxSat.value),
      hue: Number(fxHue.value),
      blur: Number(fxBlur.value),
      gamma: Number(fxGamma.value),
      rotate: fxRotate,
      flipH: fxFlipH,
      flipV: fxFlipV,
      radiusPct: Number(fxRadius.value) || 0,
      circleCrop: fxCircle.checked,
      borderPx: Number(fxBorder.value) || 0,
      borderColor: fxBorderCol.value,
      duotoneDark: fxDuoDark.value,
      duotoneLight: fxDuoLight.value,
      comparePct: 100,
      maxDim: 2400,
    });
    const mime = fxFmt.value;
    const ext = mime === 'image/webp' ? 'webp' : mime === 'image/jpeg' ? 'jpg' : 'png';
    const blob = await canvasToBlob(out, mime, 0.92);
    if (blob) downloadBlob(blob, `sac-norad-filtered.${ext}`);
    trackEvent('img_pro_filter_export', { effect: fxEffect.value });
  });

  // =========================================================================
  // TAB 3: Device Mockups & Watermark / Meme Maker
  // =========================================================================
  const mockFile = document.getElementById('imgmock-file');
  const mockFrame = document.getElementById('imgmock-frame');
  const mockBg = document.getElementById('imgmock-bg');
  const mockTitle = document.getElementById('imgmock-title');
  const mockCanvas = document.getElementById('imgmock-canvas');
  const mockDl = document.getElementById('imgmock-dl');

  function syncMock() {
    if (!mockImg) return;
    const scale = Math.min(1, 1080 / Math.max(mockImg.naturalWidth, mockImg.naturalHeight));
    const iw = Math.round(mockImg.naturalWidth * scale);
    const ih = Math.round(mockImg.naturalHeight * scale);
    const frame = mockFrame.value;
    const pad = frame === 'phone' ? 76 : 64;
    const barH = frame === 'macos' || frame === 'browser' ? 40 : 0;
    const bezel = frame === 'phone' ? 18 : frame === 'laptop' ? 16 : 0;
    const baseH = frame === 'laptop' ? 28 : 0;

    const w = iw + (pad + bezel) * 2;
    const h = ih + barH + (pad + bezel) * 2 + baseH;
    mockCanvas.width = w;
    mockCanvas.height = h;
    const ctx = mockCanvas.getContext('2d');

    const stops = MOCK_GRADS[mockBg.value] || MOCK_GRADS.ocean;
    const grad = ctx.createLinearGradient(0, 0, w, h);
    grad.addColorStop(0, stops[0]);
    grad.addColorStop(0.5, stops[1]);
    grad.addColorStop(1, stops[2]);
    ctx.fillStyle = grad;
    ctx.fillRect(0, 0, w, h);

    const fx = pad;
    const fy = pad;
    const fw = iw + bezel * 2;
    const fh = ih + barH + bezel * 2;
    const rad = frame === 'phone' ? 38 : 16;

    ctx.save();
    ctx.shadowColor = 'rgba(0,0,0,0.36)';
    ctx.shadowBlur = 38;
    ctx.shadowOffsetY = 18;
    drawRounded(ctx, fx, fy, fw, fh, rad);
    ctx.fillStyle = frame === 'phone' || frame === 'laptop' ? '#141416' : '#1d1d1f';
    ctx.fill();
    ctx.restore();

    if (barH > 0) {
      ctx.save();
      drawRounded(ctx, fx, fy, fw, fh, rad);
      ctx.clip();
      ctx.fillStyle = '#242428';
      ctx.fillRect(fx, fy, fw, barH);
      ['#ff5f56', '#ffbd2e', '#27c93f'].forEach((c, i) => {
        ctx.beginPath();
        ctx.arc(fx + 22 + i * 20, fy + barH / 2, 6, 0, Math.PI * 2);
        ctx.fillStyle = c;
        ctx.fill();
      });
      if (frame === 'browser') {
        drawRounded(ctx, fx + fw * 0.24, fy + 8, fw * 0.52, 24, 12);
        ctx.fillStyle = 'rgba(255,255,255,0.1)';
        ctx.fill();
      }
      ctx.fillStyle = 'rgba(255,255,255,0.68)';
      ctx.font = '500 13px Inter, -apple-system, sans-serif';
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.fillText((mockTitle.value || 'sac-norad.net').slice(0, 48), fx + fw / 2, fy + barH / 2);
      ctx.restore();
    }

    // Draw image inside frame
    ctx.save();
    drawRounded(ctx, fx + bezel, fy + bezel + barH, iw, ih, frame === 'phone' ? 24 : frame === 'card' ? 16 : 4);
    ctx.clip();
    ctx.drawImage(mockImg, fx + bezel, fy + bezel + barH, iw, ih);
    ctx.restore();

    if (frame === 'phone') {
      drawRounded(ctx, fx + fw / 2 - 44, fy + bezel + 8, 88, 18, 9);
      ctx.fillStyle = '#09090b';
      ctx.fill();
    } else if (frame === 'laptop') {
      drawRounded(ctx, fx - 32, fy + fh, fw + 64, 20, 8);
      ctx.fillStyle = '#a1a1aa';
      ctx.fill();
    }
    mockDl.disabled = false;
  }

  mockFile.addEventListener('change', async () => {
    const f = mockFile.files?.[0];
    if (!f) return;
    mockImg = await fileToImg(f);
    syncMock();
  });
  [mockFrame, mockBg, mockTitle].forEach((el) => el.addEventListener('input', syncMock));
  mockFrame.addEventListener('change', syncMock);
  mockBg.addEventListener('change', syncMock);
  mockDl.addEventListener('click', async () => {
    const blob = await canvasToBlob(mockCanvas, 'image/png');
    if (blob) downloadBlob(blob, `sac-norad-${mockFrame.value}-mockup.png`);
  });

  // Social Media Exact-Size Cropper
  const socFile = document.getElementById('imgsoc-file');
  const socPreset = document.getElementById('imgsoc-preset');
  const socFit = document.getElementById('imgsoc-fit');
  const socCanvas = document.getElementById('imgsoc-canvas');
  const socDlPng = document.getElementById('imgsoc-dl-png');
  const socDlJpg = document.getElementById('imgsoc-dl-jpg');

  function syncSocial() {
    if (!socImg) return;
    const [tw, th] = (socPreset.value || '1080x1080').split('x').map(Number);
    socCanvas.width = tw;
    socCanvas.height = th;
    const ctx = socCanvas.getContext('2d');
    const iw = socImg.naturalWidth || socImg.width;
    const ih = socImg.naturalHeight || socImg.height;
    ctx.clearRect(0, 0, tw, th);

    if (socFit.value === 'blur') {
      const cov = Math.max(tw / iw, th / ih);
      ctx.save();
      ctx.filter = 'blur(28px) brightness(0.85)';
      ctx.drawImage(socImg, (tw - iw * cov) / 2, (th - ih * cov) / 2, iw * cov, ih * cov);
      ctx.restore();
      const con = Math.min(tw / iw, th / ih);
      ctx.drawImage(socImg, (tw - iw * con) / 2, (th - ih * con) / 2, iw * con, ih * con);
    } else {
      const cov = Math.max(tw / iw, th / ih);
      ctx.drawImage(socImg, (tw - iw * cov) / 2, (th - ih * cov) / 2, iw * cov, ih * cov);
    }
    socDlPng.disabled = false;
    socDlJpg.disabled = false;
  }

  socFile.addEventListener('change', async () => {
    const f = socFile.files?.[0];
    if (!f) return;
    socImg = await fileToImg(f);
    syncSocial();
  });
  socPreset.addEventListener('change', syncSocial);
  socFit.addEventListener('change', syncSocial);
  socDlPng.addEventListener('click', async () => {
    const blob = await canvasToBlob(socCanvas, 'image/png');
    if (blob) downloadBlob(blob, `sac-norad-social-${socPreset.value}.png`);
  });
  socDlJpg.addEventListener('click', async () => {
    const blob = await canvasToBlob(socCanvas, 'image/jpeg', 0.92);
    if (blob) downloadBlob(blob, `sac-norad-social-${socPreset.value}.jpg`);
  });

  // Watermark & Meme Maker
  const memeFile = document.getElementById('imgmeme-file');
  const memeMode = document.getElementById('imgmeme-mode');
  const memeTop = document.getElementById('imgmeme-top');
  const memeBot = document.getElementById('imgmeme-bot');
  const memeOp = document.getElementById('imgmeme-opacity');
  const memeCanvas = document.getElementById('imgmeme-canvas');
  const memeDl = document.getElementById('imgmeme-dl');

  function syncMeme() {
    document.getElementById('imgmeme-op-v').textContent = `${memeOp.value}%`;
    if (!memeImg) return;
    const scale = Math.min(1, 1200 / Math.max(memeImg.naturalWidth, memeImg.naturalHeight));
    const w = Math.round(memeImg.naturalWidth * scale);
    const h = Math.round(memeImg.naturalHeight * scale);
    memeCanvas.width = w;
    memeCanvas.height = h;
    const ctx = memeCanvas.getContext('2d');
    ctx.drawImage(memeImg, 0, 0, w, h);

    ctx.save();
    ctx.globalAlpha = Number(memeOp.value) / 100;
    const mode = memeMode.value;
    if (mode === 'meme') {
      const fs = Math.max(22, Math.round(w * 0.08));
      ctx.font = `900 ${fs}px Impact, "Arial Black", sans-serif`;
      ctx.textAlign = 'center';
      ctx.fillStyle = '#ffffff';
      ctx.strokeStyle = '#000000';
      ctx.lineWidth = Math.max(3, Math.round(fs * 0.1));
      ctx.lineJoin = 'round';
      if (memeTop.value.trim()) {
        ctx.textBaseline = 'top';
        ctx.strokeText(memeTop.value.toUpperCase(), w / 2, h * 0.04, w * 0.92);
        ctx.fillText(memeTop.value.toUpperCase(), w / 2, h * 0.04, w * 0.92);
      }
      if (memeBot.value.trim()) {
        ctx.textBaseline = 'bottom';
        ctx.strokeText(memeBot.value.toUpperCase(), w / 2, h * 0.96, w * 0.92);
        ctx.fillText(memeBot.value.toUpperCase(), w / 2, h * 0.96, w * 0.92);
      }
    } else if (mode === 'watermark') {
      const txt = memeTop.value.trim() || 'SAC-NORAD';
      const fs = Math.max(18, Math.round(w * 0.045));
      ctx.font = `700 ${fs}px Inter, -apple-system, sans-serif`;
      ctx.fillStyle = '#ffffff';
      ctx.strokeStyle = 'rgba(0,0,0,0.4)';
      ctx.lineWidth = 2;
      ctx.translate(w / 2, h / 2);
      ctx.rotate(-Math.PI / 6);
      const stepX = Math.max(180, ctx.measureText(txt).width + 90);
      const stepY = fs * 3.4;
      for (let y = -h; y <= h; y += stepY) {
        for (let x = -w; x <= w; x += stepX) {
          ctx.strokeText(txt, x, y);
          ctx.fillText(txt, x, y);
        }
      }
    } else {
      const txt = memeTop.value.trim() || '© Sac-Norad';
      const fs = Math.max(16, Math.round(w * 0.036));
      ctx.font = `600 ${fs}px Inter, -apple-system, sans-serif`;
      ctx.textAlign = 'right';
      ctx.textBaseline = 'bottom';
      ctx.fillStyle = '#ffffff';
      ctx.shadowColor = 'rgba(0,0,0,0.65)';
      ctx.shadowBlur = 8;
      ctx.fillText(txt, w - 20, h - 18);
    }
    ctx.restore();
    memeDl.disabled = false;
  }

  memeFile.addEventListener('change', async () => {
    const f = memeFile.files?.[0];
    if (!f) return;
    memeImg = await fileToImg(f);
    syncMeme();
  });
  [memeMode, memeTop, memeBot, memeOp].forEach((el) => el.addEventListener('input', syncMeme));
  memeMode.addEventListener('change', syncMeme);
  memeDl.addEventListener('click', async () => {
    const blob = await canvasToBlob(memeCanvas, 'image/png');
    if (blob) downloadBlob(blob, `sac-norad-${memeMode.value}.png`);
  });

  // =========================================================================
  // TAB 4: Stitcher, Contact Sheet, BG Cutout & Grid Splitter
  // =========================================================================
  const stitchFiles = document.getElementById('imgstitch-files');
  const stitchMode = document.getElementById('imgstitch-mode');
  const stitchGap = document.getElementById('imgstitch-gap');
  const stitchBg = document.getElementById('imgstitch-bg');
  const stitchCanvas = document.getElementById('imgstitch-canvas');
  const stitchDl = document.getElementById('imgstitch-dl');
  let stitchImgs = [];

  function syncStitch() {
    if (!stitchImgs.length) return;
    const gap = Math.max(0, Number(stitchGap.value) || 0);
    const mode = stitchMode.value;
    const ctx = stitchCanvas.getContext('2d');
    if (mode === 'vertical') {
      const maxW = Math.min(1800, Math.max(...stitchImgs.map((i) => i.naturalWidth)));
      const scaled = stitchImgs.map((i) => ({ img: i, w: maxW, h: Math.round((i.naturalHeight * maxW) / i.naturalWidth) }));
      stitchCanvas.width = maxW;
      stitchCanvas.height = scaled.reduce((s, x) => s + x.h, 0) + gap * (scaled.length - 1);
      ctx.fillStyle = stitchBg.value;
      ctx.fillRect(0, 0, stitchCanvas.width, stitchCanvas.height);
      let y = 0;
      for (const s of scaled) {
        ctx.drawImage(s.img, 0, y, s.w, s.h);
        y += s.h + gap;
      }
    } else if (mode === 'horizontal') {
      const maxH = Math.min(1200, Math.max(...stitchImgs.map((i) => i.naturalHeight)));
      const scaled = stitchImgs.map((i) => ({ img: i, h: maxH, w: Math.round((i.naturalWidth * maxH) / i.naturalHeight) }));
      stitchCanvas.height = maxH;
      stitchCanvas.width = scaled.reduce((s, x) => s + x.w, 0) + gap * (scaled.length - 1);
      ctx.fillStyle = stitchBg.value;
      ctx.fillRect(0, 0, stitchCanvas.width, stitchCanvas.height);
      let x = 0;
      for (const s of scaled) {
        ctx.drawImage(s.img, x, 0, s.w, s.h);
        x += s.w + gap;
      }
    } else {
      const cols = 2;
      const rows = Math.ceil(stitchImgs.length / cols);
      const cellW = 480;
      const cellH = 340;
      stitchCanvas.width = cols * cellW + gap * (cols + 1);
      stitchCanvas.height = rows * cellH + gap * (rows + 1);
      ctx.fillStyle = stitchBg.value;
      ctx.fillRect(0, 0, stitchCanvas.width, stitchCanvas.height);
      stitchImgs.forEach((img, idx) => {
        const r = Math.floor(idx / cols);
        const c = idx % cols;
        const x = gap + c * (cellW + gap);
        const y = gap + r * (cellH + gap);
        const ratio = Math.min(cellW / img.naturalWidth, cellH / img.naturalHeight);
        const dw = img.naturalWidth * ratio;
        const dh = img.naturalHeight * ratio;
        ctx.drawImage(img, x + (cellW - dw) / 2, y + (cellH - dh) / 2, dw, dh);
      });
    }
    stitchDl.disabled = false;
  }

  stitchFiles.addEventListener('change', async () => {
    const files = Array.from(stitchFiles.files || []);
    if (!files.length) return;
    stitchImgs = await Promise.all(files.map(fileToImg));
    syncStitch();
  });
  [stitchMode, stitchGap, stitchBg].forEach((el) => el.addEventListener('input', syncStitch));
  stitchMode.addEventListener('change', syncStitch);
  stitchDl.addEventListener('click', async () => {
    const blob = await canvasToBlob(stitchCanvas, 'image/png');
    if (blob) downloadBlob(blob, `sac-norad-${stitchMode.value}-stitch.png`);
  });

  // Background Cutout / Chroma-Key / Signature Extractor
  const bgFile = document.getElementById('imgbg-file');
  const bgColor = document.getElementById('imgbg-color');
  const bgTol = document.getElementById('imgbg-tol');
  const bgCanvas = document.getElementById('imgbg-canvas');
  const bgDl = document.getElementById('imgbg-dl');
  const bgPresets = document.getElementById('imgbg-presets');

  function syncBgCutout() {
    document.getElementById('imgbg-tol-v').textContent = bgTol.value;
    if (!bgImg) return;
    const scale = Math.min(1, 1400 / Math.max(bgImg.naturalWidth, bgImg.naturalHeight));
    const w = Math.round(bgImg.naturalWidth * scale);
    const h = Math.round(bgImg.naturalHeight * scale);
    bgCanvas.width = w;
    bgCanvas.height = h;
    const ctx = bgCanvas.getContext('2d', { willReadFrequently: true });
    ctx.drawImage(bgImg, 0, 0, w, h);

    const hex = bgColor.value.replace('#', '');
    const tr = parseInt(hex.slice(0, 2), 16);
    const tg = parseInt(hex.slice(2, 4), 16);
    const tb = parseInt(hex.slice(4, 6), 16);
    const tol = Number(bgTol.value);
    const id = ctx.getImageData(0, 0, w, h);
    const d = id.data;
    for (let i = 0; i < d.length; i += 4) {
      const dist = Math.hypot(d[i] - tr, d[i + 1] - tg, d[i + 2] - tb);
      if (dist <= tol) {
        d[i + 3] = 0;
      } else if (dist <= tol + 24) {
        d[i + 3] = Math.round(((dist - tol) / 24) * d[i + 3]);
      }
    }
    ctx.putImageData(id, 0, 0);
    bgDl.disabled = false;
  }

  bgFile.addEventListener('change', async () => {
    const f = bgFile.files?.[0];
    if (!f) return;
    bgImg = await fileToImg(f);
    syncBgCutout();
  });
  bgPresets.addEventListener('click', (e) => {
    const chip = e.target.closest('.dev-mini-chip');
    if (!chip) return;
    bgPresets.querySelectorAll('.dev-mini-chip').forEach((b) => b.classList.toggle('active', b === chip));
    bgColor.value = chip.dataset.col || '#ffffff';
    bgTol.value = chip.dataset.tol || '42';
    syncBgCutout();
  });
  [bgColor, bgTol].forEach((el) => el.addEventListener('input', syncBgCutout));
  bgDl.addEventListener('click', async () => {
    const blob = await canvasToBlob(bgCanvas, 'image/png');
    if (blob) downloadBlob(blob, 'sac-norad-cutout.png');
  });

  // Image Grid Splitter -> ZIP
  const splitFile = document.getElementById('imgsplit-file');
  const splitGrid = document.getElementById('imgsplit-grid');
  const splitDl = document.getElementById('imgsplit-dl');

  splitFile.addEventListener('change', async () => {
    const f = splitFile.files?.[0];
    if (!f) return;
    splitImg = await fileToImg(f);
    splitDl.disabled = false;
  });

  splitDl.addEventListener('click', async () => {
    if (!splitImg) return;
    const [rows, cols] = splitGrid.value.split('x').map(Number);
    const tileW = Math.floor(splitImg.naturalWidth / cols);
    const tileH = Math.floor(splitImg.naturalHeight / rows);
    const JSZip = await ensureJsZip();
    const zip = new JSZip();
    const c = document.createElement('canvas');
    c.width = tileW;
    c.height = tileH;
    const ctx = c.getContext('2d');
    for (let r = 0; r < rows; r++) {
      for (let col = 0; col < cols; col++) {
        ctx.clearRect(0, 0, tileW, tileH);
        ctx.drawImage(splitImg, col * tileW, r * tileH, tileW, tileH, 0, 0, tileW, tileH);
        const b = await canvasToBlob(c, 'image/png');
        zip.file(`tile-r${r + 1}-c${col + 1}.png`, await b.arrayBuffer());
      }
    }
    const zipBlob = await zip.generateAsync({ type: 'blob' });
    downloadBlob(zipBlob, `sac-norad-split-${rows}x${cols}.zip`);
    trackEvent('img_pro_grid_split', { grid: splitGrid.value });
  });

  // =========================================================================
  // TAB 5: Inspector / EXIF, Color Blindness Simulator & Image -> ASCII
  // =========================================================================
  const inspFileIn = document.getElementById('imginsp-file');
  const inspOut = document.getElementById('imginsp-out');
  const cbMode = document.getElementById('imgcb-mode');
  const cbCanvas = document.getElementById('imgcb-canvas');
  const cbDl = document.getElementById('imgcb-dl');
  const asciiCols = document.getElementById('imgascii-cols');
  const asciiOut = document.getElementById('imgascii-out');
  const asciiCopy = document.getElementById('imgascii-copy');
  const asciiDl = document.getElementById('imgascii-dl');

  async function syncInspect() {
    if (!inspImg) return;
    if (inspFile) {
      const buf = await inspFile.arrayBuffer();
      inspOut.textContent = inspectImageBinary(inspFile, inspImg, buf);
    }
    renderColorBlindCanvas(cbCanvas, inspImg, cbMode.value);
    cbDl.disabled = false;
    asciiOut.textContent = imageToAscii(inspImg, Number(asciiCols.value) || 84);
  }

  inspFileIn.addEventListener('change', async () => {
    const f = inspFileIn.files?.[0];
    if (!f) return;
    inspFile = f;
    inspImg = await fileToImg(f);
    syncInspect();
  });
  cbMode.addEventListener('change', () => {
    if (inspImg) renderColorBlindCanvas(cbCanvas, inspImg, cbMode.value);
  });
  cbDl.addEventListener('click', async () => {
    const blob = await canvasToBlob(cbCanvas, 'image/png');
    if (blob) downloadBlob(blob, `sac-norad-${cbMode.value}.png`);
  });
  asciiCols.addEventListener('input', () => {
    if (inspImg) asciiOut.textContent = imageToAscii(inspImg, Number(asciiCols.value) || 84);
  });
  asciiCopy.addEventListener('click', async () => {
    try {
      await navigator.clipboard.writeText(asciiOut.textContent);
      showToast('Copied ASCII art');
    } catch {
      showToast('Select and copy manually');
    }
  });
  asciiDl.addEventListener('click', () => {
    downloadBlob(new Blob([asciiOut.textContent], { type: 'text/plain;charset=utf-8' }), 'sac-norad-ascii.txt');
  });

  initPassportPhotoMaker(getSharedOptItem);
}
