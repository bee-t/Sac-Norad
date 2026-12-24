import { downloadBlob, ensureJsZip, normalizeImageFile, showToast, trackEvent } from '../utils.js';
import {
  PLAYGROUND_LANGUAGES,
  getLangConfig,
  buildUiSandboxDoc,
  runLocalLanguage,
} from './playgroundEngines.js?v=122';
import { mountMonacoEditor, monacoLangFor } from './playgroundEditor.js?v=123';

function canvasToBlob(canvas, mime = 'image/png') {
  return new Promise((resolve) => canvas.toBlob((b) => resolve(b), mime));
}

function drawRoundedRect(ctx, x, y, w, h, r) {
  ctx.beginPath();
  ctx.moveTo(x + r, y);
  ctx.arcTo(x + w, y, x + w, y + h, r);
  ctx.arcTo(x + w, y + h, x, y + h, r);
  ctx.arcTo(x, y + h, x, y, r);
  ctx.arcTo(x, y, x + w, y, r);
  ctx.closePath();
}

async function loadImageFromFile(file) {
  const ready = await normalizeImageFile(file);
  return new Promise((resolve, reject) => {
    const url = URL.createObjectURL(ready);
    const img = new Image();
    img.onload = () => {
      URL.revokeObjectURL(url);
      resolve(img);
    };
    img.onerror = () => {
      URL.revokeObjectURL(url);
      reject(new Error(`Could not decode ${file.name}`));
    };
    img.src = url;
  });
}

// Build a real multi-resolution PNG-encoded ICO binary (16, 32, 48px)
function buildIcoFromPngs(entries) {
  const count = entries.length;
  const headerSize = 6 + count * 16;
  const totalBytes = headerSize + entries.reduce((sum, e) => sum + e.bytes.length, 0);
  const out = new Uint8Array(totalBytes);
  const view = new DataView(out.buffer);

  view.setUint16(0, 0, true); // reserved
  view.setUint16(2, 1, true); // type 1 = ICO
  view.setUint16(4, count, true);

  let offset = headerSize;
  entries.forEach((e, i) => {
    const base = 6 + i * 16;
    out[base] = e.size >= 256 ? 0 : e.size;
    out[base + 1] = e.size >= 256 ? 0 : e.size;
    out[base + 2] = 0; // palette
    out[base + 3] = 0; // reserved
    view.setUint16(base + 4, 1, true); // color planes
    view.setUint16(base + 6, 32, true); // bpp
    view.setUint32(base + 8, e.bytes.length, true);
    view.setUint32(base + 12, offset, true);
    out.set(e.bytes, offset);
    offset += e.bytes.length;
  });
  return new Blob([out], { type: 'image/x-icon' });
}

export function initDevStudioAssets() {
  // =========================================================================
  // TAB 11: Multi-Language Local Sandboxed Playground (10 Languages)
  // =========================================================================
  const playPane = document.getElementById('dev-pane-play');
  const playLangsBar = document.getElementById('dev-play-langs');
  const playBadge = document.getElementById('dev-play-badge');
  const playIdeWrap = document.getElementById('dev-play-ide-wrap');
  const playFallbackWrap = document.getElementById('dev-play-fallback-wrap');
  const playFileTabs = document.getElementById('dev-play-file-tabs');
  const playMonacoHost = document.getElementById('dev-play-monaco-host');
  const playCursorEl = document.getElementById('dev-play-cursor');
  const playSuggestBtn = document.getElementById('dev-play-suggest');
  const playFormatBtn = document.getElementById('dev-play-format');
  const playWrapBtn = document.getElementById('dev-play-wrap');
  const playFsBtn = document.getElementById('dev-play-fs');
  const playWebEditors = document.getElementById('dev-play-web-editors');
  const playSingleWrap = document.getElementById('dev-play-single-wrap');
  const playCodeLabel = document.getElementById('dev-play-code-label');
  const playCode = document.getElementById('dev-play-code');
  const playStyleWrap = document.getElementById('dev-play-style-wrap');
  const playStyle = document.getElementById('dev-play-style');
  const playStdinWrap = document.getElementById('dev-play-stdin-wrap');
  const playStdin = document.getElementById('dev-play-stdin');
  const playPreviewWrap = document.getElementById('dev-play-preview-wrap');
  const playPreviewLabel = document.getElementById('dev-play-preview-label');
  const playConsoleLabel = document.getElementById('dev-play-console-label');
  const playHtml = document.getElementById('dev-play-html');
  const playCss = document.getElementById('dev-play-css');
  const playJs = document.getElementById('dev-play-js');
  const playFrame = document.getElementById('dev-play-frame');
  const playConsole = document.getElementById('dev-play-console');
  const playRunBtn = document.getElementById('dev-play-run');
  const playResetBtn = document.getElementById('dev-play-reset');
  const playDlBtn = document.getElementById('dev-play-dl');
  const playPdfBtn = document.getElementById('dev-play-pdf');
  const playCopyBtn = document.getElementById('dev-play-copy');
  const playClearBtn = document.getElementById('dev-play-clear');

  const PLAY_CHANNEL = 'sac-norad-playground-log';
  const defaultWeb = {
    html: playHtml?.value || '',
    css: playCss?.value || '',
    js: playJs?.value || '',
  };
  const langDrafts = new Map();
  let activeLang = 'web';
  let activeFileKey = 'html'; // 'html' | 'css' | 'js' | 'code' | 'style'
  let monacoCtl = null;
  let monacoBooting = false;
  let consoleLines = [];
  let runSeq = 0;

  function getFileTabsFor(langId) {
    if (langId === 'web') {
      return [
        { key: 'html', label: 'index.html', lang: 'html' },
        { key: 'css', label: 'styles.css', lang: 'css' },
        { key: 'js', label: 'script.js', lang: 'javascript' },
      ];
    }
    const cfg = getLangConfig(langId);
    const mainName =
      langId === 'react'
        ? 'App.jsx'
        : langId === 'vue'
          ? 'App.js'
          : `main.${cfg.ext}`;
    const tabs = [{ key: 'code', label: mainName, lang: monacoLangFor(langId, 'code') }];
    if (cfg.hasStyle) {
      tabs.push({ key: 'style', label: 'styles.css', lang: 'css' });
    }
    return tabs;
  }

  function getTextareaForKey(key) {
    if (key === 'html') return playHtml;
    if (key === 'css') return playCss;
    if (key === 'js') return playJs;
    if (key === 'style') return playStyle;
    return playCode;
  }

  function syncMonacoToActiveFile() {
    if (!monacoCtl) return;
    const tabs = getFileTabsFor(activeLang);
    const tab = tabs.find((t) => t.key === activeFileKey) || tabs[0];
    activeFileKey = tab.key;
    const ta = getTextareaForKey(tab.key);
    const modelFile = `${activeLang}_${tab.label}`;
    monacoCtl.setModelValue(ta?.value || '', tab.lang, modelFile);
    monacoCtl.layout();
  }

  function renderFileTabs() {
    if (!playFileTabs) return;
    const tabs = getFileTabsFor(activeLang);
    if (!tabs.some((t) => t.key === activeFileKey)) activeFileKey = tabs[0].key;
    playFileTabs.innerHTML = '';
    tabs.forEach((tab) => {
      const btn = document.createElement('button');
      btn.type = 'button';
      btn.className = 'dev-play-file-tab' + (tab.key === activeFileKey ? ' active' : '');
      btn.setAttribute('role', 'tab');
      btn.setAttribute('aria-selected', tab.key === activeFileKey ? 'true' : 'false');
      btn.textContent = tab.label;
      btn.addEventListener('click', () => {
        activeFileKey = tab.key;
        renderFileTabs();
        syncMonacoToActiveFile();
      });
      playFileTabs.appendChild(btn);
    });
  }

  async function ensureMonacoMounted() {
    if (monacoCtl || monacoBooting || !playMonacoHost || window.location.search.includes('testRun=')) return;
    monacoBooting = true;
    try {
      const tabs = getFileTabsFor(activeLang);
      const tab = tabs.find((t) => t.key === activeFileKey) || tabs[0];
      const ta = getTextareaForKey(tab.key);
      playIdeWrap?.classList.remove('hidden');
      playFallbackWrap?.classList.add('hidden');
      renderFileTabs();
      monacoCtl = await mountMonacoEditor({
        host: playMonacoHost,
        initialValue: ta?.value || '',
        language: tab.lang,
        filename: `${activeLang}_${tab.label}`,
        onChange: (val) => {
          const curTa = getTextareaForKey(activeFileKey);
          if (curTa) curTa.value = val;
        },
        onRun: () => runPlayground(),
        onCursor: (ln, col) => {
          if (playCursorEl) playCursorEl.textContent = `Ln ${ln}, Col ${col}`;
        },
      });
      syncMonacoToActiveFile();
    } catch {
      // Graceful offline fallback: keep textarea editors visible
      playIdeWrap?.classList.add('hidden');
      playFallbackWrap?.classList.remove('hidden');
    } finally {
      monacoBooting = false;
    }
  }

  // Lazy-boot Monaco ONLY when the user clicks the Playground tab (or opens #dev-studio/play)
  document.getElementById('dev-tab-play')?.addEventListener('click', () => {
    setTimeout(() => {
      ensureMonacoMounted();
      monacoCtl?.layout();
    }, 30);
  });
  if (document.getElementById('dev-pane-play') && !document.getElementById('dev-pane-play').classList.contains('hidden')) {
    ensureMonacoMounted();
  }

  playSuggestBtn?.addEventListener('click', () => monacoCtl?.triggerSuggest());
  playFormatBtn?.addEventListener('click', () => monacoCtl?.formatDocument());
  playWrapBtn?.addEventListener('click', () => {
    if (!monacoCtl) return;
    const on = monacoCtl.toggleWordWrap();
    playWrapBtn.classList.toggle('active', on);
  });

  // Fullscreen IDE Mode (matches Whiteboard fullscreen behavior; Esc exits)
  function setPlaygroundFullscreen(active) {
    if (!playPane) return;
    const next = typeof active === 'boolean' ? active : !playPane.classList.contains('play-fullscreen');
    playPane.classList.toggle('play-fullscreen', next);
    document.body.classList.toggle('play-fs-lock', next);
    if (playFsBtn) {
      playFsBtn.setAttribute('aria-pressed', next ? 'true' : 'false');
      playFsBtn.textContent = next ? '✕ Exit Fullscreen' : '⛶ Fullscreen';
    }
    requestAnimationFrame(() => monacoCtl?.layout());
    setTimeout(() => monacoCtl?.layout(), 80);
  }
  playFsBtn?.addEventListener('click', () => setPlaygroundFullscreen());
  document.addEventListener('keydown', (e) => {
    if (e.key === 'Escape' && playPane?.classList.contains('play-fullscreen')) {
      setPlaygroundFullscreen(false);
    }
  });

  function saveCurrentDraft() {
    if (activeLang === 'web') return;
    langDrafts.set(activeLang, {
      code: playCode?.value || '',
      style: playStyle?.value || '',
      stdin: playStdin?.value || '',
    });
  }

  function renderLangPills() {
    if (!playLangsBar) return;
    playLangsBar.innerHTML = '';
    PLAYGROUND_LANGUAGES.forEach((lang) => {
      const btn = document.createElement('button');
      btn.type = 'button';
      btn.className = 'dev-play-lang-btn' + (lang.id === activeLang ? ' active' : '');
      btn.dataset.lang = lang.id;
      btn.setAttribute('role', 'tab');
      btn.setAttribute('aria-selected', lang.id === activeLang ? 'true' : 'false');
      btn.textContent = lang.label;
      btn.addEventListener('click', () => selectLanguage(lang.id));
      playLangsBar.appendChild(btn);
    });
  }

  function selectLanguage(langId) {
    saveCurrentDraft();
    activeLang = langId;
    const cfg = getLangConfig(langId);

    if (playLangsBar) {
      playLangsBar.querySelectorAll('.dev-play-lang-btn').forEach((b) => {
        const on = b.dataset.lang === langId;
        b.classList.toggle('active', on);
        b.setAttribute('aria-selected', on ? 'true' : 'false');
      });
    }
    if (playBadge) playBadge.textContent = cfg.badge;

    const isWeb = langId === 'web';
    playWebEditors?.classList.toggle('hidden', !isWeb);
    playSingleWrap?.classList.toggle('hidden', isWeb);

    if (!isWeb) {
      const draft = langDrafts.get(langId);
      if (playCodeLabel) playCodeLabel.textContent = `${cfg.label} Code`;
      if (playCode) playCode.value = draft ? draft.code : (cfg.template || '');
      playStyleWrap?.classList.toggle('hidden', !cfg.hasStyle);
      if (playStyle && cfg.hasStyle) playStyle.value = draft ? draft.style : (cfg.style || '');
      playStdinWrap?.classList.toggle('hidden', !cfg.hasStdin);
      if (playStdin && cfg.hasStdin) playStdin.value = draft ? draft.stdin : (cfg.stdin || '');
    } else {
      playStdinWrap?.classList.add('hidden');
    }

    activeFileKey = isWeb ? 'html' : 'code';
    renderFileTabs();
    syncMonacoToActiveFile();

    playPreviewWrap?.classList.toggle('hidden', !cfg.hasPreview);
    if (playPreviewLabel) {
      playPreviewLabel.textContent = langId === 'sql' ? 'SQL Query Results' : 'Live Preview (Sandboxed)';
    }
    if (playConsoleLabel) {
      playConsoleLabel.textContent = cfg.hasPreview ? 'Console Output' : 'Terminal Output (100% Local)';
    }
    playConsole?.classList.toggle('dev-play-console-tall', !cfg.hasPreview);
    if (playDlBtn) playDlBtn.textContent = `Download .${cfg.ext}`;
    playPdfBtn?.classList.toggle('hidden', cfg.mode !== 'web' && cfg.mode !== 'ui');
    if (playRunBtn) playRunBtn.textContent = cfg.hasPreview ? 'Run Preview' : `Run ${cfg.label.split(' ')[0]}`;
    if (playConsole) playConsole.textContent = `Ready (${cfg.label}) — click Run or press Ctrl+Enter.`;
  }

  window.addEventListener('message', (e) => {
    if (!e.data || e.data.channel !== PLAY_CHANNEL || !playConsole) return;
    if (e.data.level === 'done') {
      if (!consoleLines.length) playConsole.textContent = '(No console output)';
      return;
    }
    consoleLines.push(`[${e.data.level}] ${e.data.text}`);
    playConsole.textContent = consoleLines.slice(-80).join('\n');
  });

  function buildWebDoc(withHook = true) {
    const html = playHtml?.value || '';
    const css = playCss?.value || '';
    const js = playJs?.value || '';
    const hook = withHook
      ? `<script>
(function(){
  function send(level, args){
    try { parent.postMessage({ channel: '${PLAY_CHANNEL}', level, text: Array.from(args).map(function(a){ return typeof a === 'object' ? JSON.stringify(a) : String(a); }).join(' ') }, '*'); } catch(e){}
  }
  ['log','warn','error'].forEach(function(fn){
    var orig = console[fn];
    console[fn] = function(){ send(fn, arguments); if(orig) orig.apply(console, arguments); };
  });
  window.onerror = function(msg){ send('error', [msg]); };
})();
</script>`
      : '';
    return `<!DOCTYPE html>
<html lang="en">
<head>
<meta charset="UTF-8" />
<meta name="viewport" content="width=device-width,initial-scale=1.0" />
<style>${css}</style>
${hook}
</head>
<body>
${html}
<script>${js}<\/script>
</body>
</html>`;
  }

  async function runPlayground() {
    if (!playFrame) return;
    const seq = ++runSeq;
    const cfg = getLangConfig(activeLang);
    consoleLines = [];

    if (activeLang === 'web') {
      if (playConsole) playConsole.textContent = 'Running…';
      playFrame.srcdoc = buildWebDoc(true);
      trackEvent('dev_play_run', { lang: 'web' });
      return;
    }

    const code = playCode?.value || '';
    const css = playStyle?.value || '';
    const stdin = playStdin?.value || '';
    if (playRunBtn) playRunBtn.disabled = true;

    try {
      if (activeLang === 'react' || activeLang === 'vue') {
        if (playConsole) playConsole.textContent = `Compiling ${cfg.label} locally…`;
        const doc = await buildUiSandboxDoc(activeLang, code, css, PLAY_CHANNEL, true);
        if (seq !== runSeq) return;
        if (playConsole) playConsole.textContent = 'Preview updated.';
        playFrame.srcdoc = doc;
        trackEvent('dev_play_run', { lang: activeLang });
        return;
      }

      const dark = document.documentElement.getAttribute('data-theme') === 'dark';
      if (playConsole) playConsole.textContent = `Running ${cfg.label} locally…`;
      const res = await runLocalLanguage({
        langId: activeLang,
        code,
        stdin,
        dark,
        onStatus: (msg) => {
          if (seq === runSeq && playConsole) playConsole.textContent = msg;
        },
      });
      if (seq !== runSeq) return;

      if (res.htmlPreview && playFrame) {
        playFrame.srcdoc = res.htmlPreview;
      }

      const parts = [];
      if (res.stdout) parts.push(res.stdout);
      if (res.stderr) parts.push(`[error]\n${res.stderr}`);
      if (!parts.length) parts.push('(Program finished with no output)');
      const footer = `— Finished in ${res.ms} ms${res.meta ? ` (${res.meta})` : ''} · 100% local`;
      parts.push(`\n${footer}`);
      if (playConsole) playConsole.textContent = parts.join('\n');
      trackEvent('dev_play_run', { lang: activeLang });
    } catch (err) {
      if (seq === runSeq && playConsole) {
        playConsole.textContent = `[error] ${err?.message || err}`;
      }
    } finally {
      if (seq === runSeq && playRunBtn) playRunBtn.disabled = false;
    }
  }

  // Ergonomic code-editor keys: Tab inserts 2 spaces, Ctrl+Enter runs immediately
  [playHtml, playCss, playJs, playCode, playStyle].forEach((ta) => {
    if (!ta) return;
    ta.addEventListener('keydown', (e) => {
      if ((e.ctrlKey || e.metaKey) && e.key === 'Enter') {
        e.preventDefault();
        runPlayground();
        return;
      }
      if (e.key === 'Tab') {
        e.preventDefault();
        const s = ta.selectionStart;
        const end = ta.selectionEnd;
        ta.value = ta.value.slice(0, s) + '  ' + ta.value.slice(end);
        ta.selectionStart = ta.selectionEnd = s + 2;
      }
    });
  });

  renderLangPills();
  selectLanguage('web');

  if (playRunBtn) playRunBtn.addEventListener('click', runPlayground);
  if (playResetBtn) {
    playResetBtn.addEventListener('click', () => {
      if (activeLang === 'web') {
        if (playHtml) playHtml.value = defaultWeb.html;
        if (playCss) playCss.value = defaultWeb.css;
        if (playJs) playJs.value = defaultWeb.js;
        syncMonacoToActiveFile();
      } else {
        langDrafts.delete(activeLang);
        selectLanguage(activeLang);
      }
      showToast('Starter template restored');
    });
  }
  if (playDlBtn) {
    playDlBtn.addEventListener('click', async () => {
      const cfg = getLangConfig(activeLang);
      if (activeLang === 'web') {
        downloadBlob(new Blob([buildWebDoc(false)], { type: 'text/html;charset=utf-8' }), 'sac-norad-playground.html');
      } else if (cfg.mode === 'ui') {
        try {
          const doc = await buildUiSandboxDoc(activeLang, playCode?.value || '', playStyle?.value || '', PLAY_CHANNEL, false);
          downloadBlob(new Blob([doc], { type: 'text/html;charset=utf-8' }), `sac-norad-${activeLang}.html`);
        } catch (err) {
          showToast(`Export failed: ${err?.message || err}`);
          return;
        }
      } else {
        downloadBlob(new Blob([playCode?.value || ''], { type: 'text/plain;charset=utf-8' }), `sac-norad-playground.${cfg.ext}`);
      }
      trackEvent('dev_play_download', { lang: activeLang });
    });
  }
  if (playPdfBtn) {
    playPdfBtn.addEventListener('click', async () => {
      const w = window.open('', '_blank', 'width=900,height=700');
      if (!w) {
        showToast('Allow pop-ups to print HTML to PDF');
        return;
      }
      const htmlDoc =
        activeLang === 'web'
          ? buildWebDoc(false)
          : await buildUiSandboxDoc(activeLang, playCode?.value || '', playStyle?.value || '', PLAY_CHANNEL, false);
      w.document.open();
      w.document.write(htmlDoc);
      w.document.close();
      w.focus();
      setTimeout(() => w.print(), 350);
    });
  }
  if (playCopyBtn) {
    playCopyBtn.addEventListener('click', async () => {
      try {
        await navigator.clipboard.writeText(playConsole?.textContent || '');
        showToast('Console output copied');
      } catch {
        showToast('Clipboard copy unavailable');
      }
    });
  }
  if (playClearBtn) {
    playClearBtn.addEventListener('click', () => {
      consoleLines = [];
      if (playConsole) playConsole.textContent = '';
    });
  }

  // =========================================================================
  // TAB 12.1: Code-to-Image (Ray.so / Carbon PNG)
  // =========================================================================
  const c2iTitle = document.getElementById('dev-c2i-title');
  const c2iBg = document.getElementById('dev-c2i-bg');
  const c2iCode = document.getElementById('dev-c2i-code');
  const c2iCanvas = document.getElementById('dev-c2i-canvas');
  const c2iDl = document.getElementById('dev-c2i-dl');

  const GRADIENTS = {
    ocean: ['#0ea5e9', '#2563eb', '#4f46e5'],
    sunset: ['#fb7185', '#f97316', '#f59e0b'],
    aurora: ['#6366f1', '#a855f7', '#ec4899'],
    slate: ['#334155', '#1e293b', '#0f172a'],
  };

  function renderCodeToImage() {
    if (!c2iCanvas) return;
    const lines = (c2iCode?.value || '').split(/\r?\n/);
    const lineHeight = 26;
    const padX = 56;
    const padY = 48;
    const cardPad = 24;
    const headerH = 44;
    const cardH = Math.max(150, headerH + cardPad * 2 + lines.length * lineHeight);
    const w = 840;
    const h = cardH + padY * 2;
    c2iCanvas.width = w;
    c2iCanvas.height = h;
    const ctx = c2iCanvas.getContext('2d');

    const stops = GRADIENTS[c2iBg?.value || 'ocean'] || GRADIENTS.ocean;
    const grad = ctx.createLinearGradient(0, 0, w, h);
    grad.addColorStop(0, stops[0]);
    grad.addColorStop(0.5, stops[1]);
    grad.addColorStop(1, stops[2]);
    ctx.fillStyle = grad;
    ctx.fillRect(0, 0, w, h);

    // Editor window card
    ctx.save();
    ctx.shadowColor = 'rgba(0,0,0,0.38)';
    ctx.shadowBlur = 32;
    ctx.shadowOffsetY = 14;
    drawRoundedRect(ctx, padX, padY, w - padX * 2, cardH, 16);
    ctx.fillStyle = '#14161c';
    ctx.fill();
    ctx.restore();

    // Window traffic lights
    const dots = ['#ff5f56', '#ffbd2e', '#27c93f'];
    dots.forEach((col, i) => {
      ctx.beginPath();
      ctx.arc(padX + 24 + i * 20, padY + 23, 6, 0, Math.PI * 2);
      ctx.fillStyle = col;
      ctx.fill();
    });

    // Filename title
    ctx.fillStyle = 'rgba(255,255,255,0.55)';
    ctx.font = '600 13px Inter, -apple-system, sans-serif';
    ctx.textAlign = 'center';
    ctx.fillText(c2iTitle?.value || 'snippet.ts', w / 2, padY + 27);

    // Code lines
    ctx.textAlign = 'left';
    ctx.font = '15px "SF Mono", Menlo, Consolas, monospace';
    lines.forEach((line, idx) => {
      const y = padY + headerH + cardPad + idx * lineHeight;
      ctx.fillStyle = 'rgba(255,255,255,0.28)';
      ctx.fillText(String(idx + 1).padStart(2, ' '), padX + 20, y);
      ctx.fillStyle = '#e5e7eb';
      ctx.fillText(line.slice(0, 82), padX + 56, y);
    });
  }

  [c2iTitle, c2iBg, c2iCode].filter(Boolean).forEach((el) => el.addEventListener('input', renderCodeToImage));
  if (c2iBg) c2iBg.addEventListener('change', renderCodeToImage);
  renderCodeToImage();

  if (c2iDl && c2iCanvas) {
    c2iDl.addEventListener('click', async () => {
      const blob = await canvasToBlob(c2iCanvas, 'image/png');
      if (blob) downloadBlob(blob, `${(c2iTitle?.value || 'code-snippet').replace(/[^a-z0-9._-]/gi, '_')}.png`);
      trackEvent('dev_code_to_image');
    });
  }

  // =========================================================================
  // TAB 12.2: OG Social Image Maker (1200x630) & Placeholder Generator
  // =========================================================================
  const ogTitle = document.getElementById('dev-og-title');
  const ogSub = document.getElementById('dev-og-sub');
  const ogCanvas = document.getElementById('dev-og-canvas');
  const ogDl = document.getElementById('dev-og-dl');

  function renderOgImage() {
    if (!ogCanvas) return;
    const ctx = ogCanvas.getContext('2d');
    const w = 1200;
    const h = 630;
    const grad = ctx.createLinearGradient(0, 0, w, h);
    grad.addColorStop(0, '#090b10');
    grad.addColorStop(0.55, '#111827');
    grad.addColorStop(1, '#1e1b4b');
    ctx.fillStyle = grad;
    ctx.fillRect(0, 0, w, h);

    // Subtle glow
    const glow = ctx.createRadialGradient(w * 0.8, h * 0.25, 20, w * 0.8, h * 0.25, 420);
    glow.addColorStop(0, 'rgba(56, 189, 248, 0.28)');
    glow.addColorStop(1, 'rgba(56, 189, 248, 0)');
    ctx.fillStyle = glow;
    ctx.fillRect(0, 0, w, h);

    // Subtle grid lines
    ctx.strokeStyle = 'rgba(255,255,255,0.05)';
    ctx.lineWidth = 1;
    for (let x = 0; x < w; x += 60) {
      ctx.beginPath();
      ctx.moveTo(x, 0);
      ctx.lineTo(x, h);
      ctx.stroke();
    }
    for (let y = 0; y < h; y += 60) {
      ctx.beginPath();
      ctx.moveTo(0, y);
      ctx.lineTo(w, y);
      ctx.stroke();
    }

    // Pill badge
    drawRoundedRect(ctx, 88, 130, 210, 42, 21);
    ctx.fillStyle = 'rgba(56, 189, 248, 0.16)';
    ctx.fill();
    ctx.fillStyle = '#38bdf8';
    ctx.font = '600 18px Inter, -apple-system, sans-serif';
    ctx.fillText('100% LOCAL · FREE', 112, 158);

    // Title & subtitle
    ctx.fillStyle = '#ffffff';
    ctx.font = '700 66px Inter, -apple-system, sans-serif';
    ctx.fillText((ogTitle?.value || 'Your Project Title').slice(0, 32), 88, 285);

    ctx.fillStyle = 'rgba(255,255,255,0.72)';
    ctx.font = '400 32px Inter, -apple-system, sans-serif';
    ctx.fillText((ogSub?.value || '').slice(0, 56), 88, 355);

    ctx.fillStyle = 'rgba(255,255,255,0.4)';
    ctx.font = '500 22px Inter, -apple-system, sans-serif';
    ctx.fillText('1200 × 630 Open Graph Preview', 88, 540);
  }
  [ogTitle, ogSub].filter(Boolean).forEach((el) => el.addEventListener('input', renderOgImage));
  renderOgImage();

  if (ogDl && ogCanvas) {
    ogDl.addEventListener('click', async () => {
      const blob = await canvasToBlob(ogCanvas, 'image/png');
      if (blob) downloadBlob(blob, 'og-image-1200x630.png');
      trackEvent('dev_og_image');
    });
  }

  // Placeholder Image Generator (SVG & PNG)
  const phW = document.getElementById('dev-ph-w');
  const phH = document.getElementById('dev-ph-h');
  const phBg = document.getElementById('dev-ph-bg');
  const phSvgBtn = document.getElementById('dev-ph-svg');
  const phPngBtn = document.getElementById('dev-ph-png');

  if (phSvgBtn) {
    phSvgBtn.addEventListener('click', () => {
      const w = Math.max(16, Math.min(4000, Number(phW?.value) || 640));
      const h = Math.max(16, Math.min(4000, Number(phH?.value) || 360));
      const bg = phBg?.value || '#1d1d1f';
      const fontSize = Math.max(14, Math.round(Math.min(w, h) * 0.14));
      const svg = `<svg xmlns="http://www.w3.org/2000/svg" width="${w}" height="${h}" viewBox="0 0 ${w} ${h}">
  <rect width="100%" height="100%" fill="${bg}"/>
  <text x="50%" y="50%" fill="#ffffff" fill-opacity="0.85" font-family="-apple-system,Inter,sans-serif" font-size="${fontSize}" font-weight="600" text-anchor="middle" dominant-baseline="central">${w} × ${h}</text>
</svg>`;
      downloadBlob(new Blob([svg], { type: 'image/svg+xml' }), `placeholder-${w}x${h}.svg`);
    });
  }
  if (phPngBtn) {
    phPngBtn.addEventListener('click', async () => {
      const w = Math.max(16, Math.min(4000, Number(phW?.value) || 640));
      const h = Math.max(16, Math.min(4000, Number(phH?.value) || 360));
      const c = document.createElement('canvas');
      c.width = w;
      c.height = h;
      const ctx = c.getContext('2d');
      ctx.fillStyle = phBg?.value || '#1d1d1f';
      ctx.fillRect(0, 0, w, h);
      const fontSize = Math.max(14, Math.round(Math.min(w, h) * 0.14));
      ctx.fillStyle = 'rgba(255,255,255,0.85)';
      ctx.font = `600 ${fontSize}px Inter, -apple-system, sans-serif`;
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.fillText(`${w} × ${h}`, w / 2, h / 2);
      const blob = await canvasToBlob(c, 'image/png');
      if (blob) downloadBlob(blob, `placeholder-${w}x${h}.png`);
    });
  }

  // =========================================================================
  // TAB 12.3: Favicon (.ico) & App Icon ZIP Generator
  // =========================================================================
  const favText = document.getElementById('dev-fav-text');
  const favBg = document.getElementById('dev-fav-bg');
  const favFg = document.getElementById('dev-fav-fg');
  const favFile = document.getElementById('dev-fav-file');
  const favCanvas = document.getElementById('dev-fav-canvas');
  const favIcoBtn = document.getElementById('dev-fav-ico');
  const favZipBtn = document.getElementById('dev-fav-zip');
  let customFavImg = null;

  function drawIconToCanvas(canvas, size) {
    canvas.width = size;
    canvas.height = size;
    const ctx = canvas.getContext('2d');
    ctx.clearRect(0, 0, size, size);
    if (customFavImg) {
      drawRoundedRect(ctx, 0, 0, size, size, size * 0.22);
      ctx.clip();
      ctx.drawImage(customFavImg, 0, 0, size, size);
      return;
    }
    drawRoundedRect(ctx, 0, 0, size, size, size * 0.22);
    ctx.fillStyle = favBg?.value || '#0071e3';
    ctx.fill();
    const txt = (favText?.value || 'SN').trim() || 'SN';
    ctx.fillStyle = favFg?.value || '#ffffff';
    ctx.font = `700 ${Math.round(size * (txt.length > 2 ? 0.36 : 0.48))}px Inter, -apple-system, sans-serif`;
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText(txt, size / 2, size * 0.53);
  }

  function refreshFavPreview() {
    if (favCanvas) drawIconToCanvas(favCanvas, 128);
  }
  [favText, favBg, favFg].filter(Boolean).forEach((el) =>
    el.addEventListener('input', () => {
      customFavImg = null;
      refreshFavPreview();
    })
  );
  if (favFile) {
    favFile.addEventListener('change', async () => {
      const f = favFile.files?.[0];
      if (!f) return;
      try {
        customFavImg = await loadImageFromFile(f);
        refreshFavPreview();
      } catch (err) {
        showToast(err.message);
      }
    });
  }
  refreshFavPreview();

  async function renderIconPngBytes(size) {
    const c = document.createElement('canvas');
    drawIconToCanvas(c, size);
    const blob = await canvasToBlob(c, 'image/png');
    return new Uint8Array(await blob.arrayBuffer());
  }

  if (favIcoBtn) {
    favIcoBtn.addEventListener('click', async () => {
      const entries = await Promise.all([16, 32, 48].map(async (size) => ({ size, bytes: await renderIconPngBytes(size) })));
      downloadBlob(buildIcoFromPngs(entries), 'favicon.ico');
      trackEvent('dev_favicon_ico');
    });
  }

  if (favZipBtn) {
    favZipBtn.addEventListener('click', async () => {
      const JSZip = await ensureJsZip();
      const zip = new JSZip();
      const sizes = [16, 32, 48, 180, 192, 512];
      const icoEntries = [];
      for (const s of sizes) {
        const bytes = await renderIconPngBytes(s);
        zip.file(`icon-${s}x${s}.png`, bytes);
        if (s <= 48) icoEntries.push({ size: s, bytes });
      }
      zip.file('favicon.ico', await buildIcoFromPngs(icoEntries).arrayBuffer());
      zip.file(
        'manifest-icons.json',
        JSON.stringify(
          {
            icons: [
              { src: '/icon-192x192.png', sizes: '192x192', type: 'image/png' },
              { src: '/icon-512x512.png', sizes: '512x512', type: 'image/png' },
            ],
          },
          null,
          2
        )
      );
      const blob = await zip.generateAsync({ type: 'blob' });
      downloadBlob(blob, 'sac-norad-app-icons.zip');
      trackEvent('dev_app_icon_zip');
    });
  }

  // =========================================================================
  // TAB 12.4: Image -> Base64 Data URI & CSS Sprite Sheet Generator
  // =========================================================================
  const b64ImgFile = document.getElementById('dev-b64img-file');
  const b64ImgOut = document.getElementById('dev-b64img-out');
  const b64ImgCopy = document.getElementById('dev-b64img-copy');
  const b64ImgCss = document.getElementById('dev-b64img-css');

  if (b64ImgFile && b64ImgOut) {
    b64ImgFile.addEventListener('change', async () => {
      const f = b64ImgFile.files?.[0];
      if (!f) return;
      try {
        const ready = await normalizeImageFile(f);
        const reader = new FileReader();
        reader.onload = () => {
          b64ImgOut.value = String(reader.result || '');
        };
        reader.readAsDataURL(ready);
      } catch {
        showToast(`Could not decode ${f.name}`);
      }
    });
  }
  if (b64ImgCopy && b64ImgOut) {
    b64ImgCopy.addEventListener('click', async () => {
      if (!b64ImgOut.value) return;
      try {
        await navigator.clipboard.writeText(b64ImgOut.value);
        showToast('Copied Base64 Data URI');
      } catch {
        showToast('Select and copy manually');
      }
    });
  }
  if (b64ImgCss && b64ImgOut) {
    b64ImgCss.addEventListener('click', async () => {
      if (!b64ImgOut.value) return;
      try {
        await navigator.clipboard.writeText(`background-image: url("${b64ImgOut.value}");`);
        showToast('Copied CSS background-image url()');
      } catch {
        showToast('Select and copy manually');
      }
    });
  }

  const spriteFiles = document.getElementById('dev-sprite-files');
  const spriteDl = document.getElementById('dev-sprite-dl');
  const spriteCss = document.getElementById('dev-sprite-css');
  let spriteBlob = null;

  if (spriteFiles && spriteCss) {
    spriteFiles.addEventListener('change', async () => {
      const files = Array.from(spriteFiles.files || []);
      if (!files.length) return;
      try {
        const loaded = await Promise.all(files.map(async (f) => ({ name: f.name, img: await loadImageFromFile(f) })));
        const gap = 4;
        const totalW = loaded.reduce((s, it) => s + it.img.width + gap, 0) - gap;
        const maxH = Math.max(...loaded.map((it) => it.img.height));
        const c = document.createElement('canvas');
        c.width = totalW;
        c.height = maxH;
        const ctx = c.getContext('2d');
        const rules = ['.sprite { background-image: url("sprite-sheet.png"); background-repeat: no-repeat; display: inline-block; }'];
        let x = 0;
        for (const item of loaded) {
          ctx.drawImage(item.img, x, 0);
          const slug = item.name.replace(/\.[^.]+$/, '').toLowerCase().replace(/[^a-z0-9]+/g, '-');
          rules.push(`.sprite-${slug} { width: ${item.img.width}px; height: ${item.img.height}px; background-position: -${x}px 0; }`);
          x += item.img.width + gap;
        }
        spriteBlob = await canvasToBlob(c, 'image/png');
        spriteCss.textContent = rules.join('\n');
        if (spriteDl) spriteDl.disabled = !spriteBlob;
      } catch (err) {
        showToast(err.message || 'Sprite packing failed');
      }
    });
  }
  if (spriteDl) {
    spriteDl.addEventListener('click', () => {
      if (spriteBlob) downloadBlob(spriteBlob, 'sprite-sheet.png');
    });
  }
}
