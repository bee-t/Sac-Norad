import { showToast, trackEvent, flushPendingEvents, preloadForRoute } from './utils.js';
import { initI18n, getLocalizedTitle, t } from './i18n.js?v=118';
import { initStudioRail } from './studioRail.js';
import { registerRouter } from './handoff.js';
import { checkIncomingDeviceHandoff } from './deviceHandoff.js?v=125';
import { initUniversalClipboard } from './universalClipboard.js?v=125';
import { initSpotlightAndUniversalDrop } from './spotlight.js';
import { initCustomSelects } from './customSelect.js';
import {
  initUxEnhancements,
  parseRouteHash,
  resolveSubTabButton,
  getSavedSubTab,
  SUBTAB_MAPS,
} from './uxEnhancements.js?v=119';
import { initImagesToPdf } from './tools/imagesToPdf.js';
import { initPdfStudio } from './tools/pdfStudio.js';
import { initPdfSign } from './tools/pdfSign.js';
import { initCompressStudio } from './tools/compressStudio.js';
import { initRedactStudio } from './tools/redactStudio.js';
import { initFileVault } from './tools/fileVault.js';
import { initDataStudio } from './tools/dataStudio.js';
import { initDevStudio } from './tools/devStudio.js?v=125';
import { initWhiteboardStudio } from './tools/whiteboardStudio.js?v=131';
import { initMap3dStudio } from './tools/map3dStudio.js?v=148';
import { initPdfReader } from './tools/pdfReader.js';
import { initImageOptimizer } from './tools/imageOptimizer.js';
import { initAudioStudio } from './tools/audioStudio.js';
import { initQrStudio } from './tools/qrStudio.js?v=151';
import { initOcrStudio } from './tools/ocrStudio.js';
import { initInvoiceStudio } from './tools/invoiceStudio.js';
import { initScreenRecorder } from './tools/screenRecorder.js';

const ROUTE_TITLES = {
  overview: 'Sac-Norad — Local File Studio (500+ Offline Tools)',
  'images-to-pdf': 'Images to PDF — Sac-Norad',
  'pdf-studio': 'PDF Studio (Merge, Split, Booklet, Bates & Compare) — Sac-Norad',
  'compress-studio': 'Compress Studio (PDF, ZIP, Batch Rename & Font Inspector) — Sac-Norad',
  'redact-studio': 'Redact Studio (Permanent PDF & Photo Redaction) — Sac-Norad',
  'file-vault': 'File Vault (AES-256 Encryption) — Sac-Norad',
  'pdf-sign': 'PDF Sign, Watermark & Page Numbers — Sac-Norad',
  'pdf-reader': 'PDF Reader — Sac-Norad',
  'invoice-studio': 'Invoice, Accounting, SEPA QR & ATS CV Studio — Sac-Norad',
  'image-optimizer': 'Image Studio (Filters, Mockups, Social & Passport 4×6) — Sac-Norad',
  'audio-studio': 'Audio & Video Lab (Trim, FX, Synth & GIF89a) — Sac-Norad',
  'screen-recorder': 'Screen, Mic & Webcam Studio — Sac-Norad',
  'ocr-studio': 'OCR Studio (Image & Searchable PDF OCR) — Sac-Norad',
  'data-studio': 'Data Studio (JSON, CSV Charts, Bank Cashflow, Markdown & LaTeX IDE) — Sac-Norad',
  'dev-studio': 'Dev Studio (134+ Dev, Visual CSS/SVG & Text Tools) — Sac-Norad',
  whiteboard: 'Freeform Whiteboard & System Design Simulator — Sac-Norad',
  'map-3d': '3D Map Print Studio (Terrain, Buildings & Roads to STL) — Sac-Norad',
  'qr-studio': 'QR, Barcodes, Calculators & Student Tools — Sac-Norad',
  contact: 'Contact — Sac-Norad',
};

const ROUTES = new Set(Object.keys(ROUTE_TITLES));

function closeAllNavPopovers() {
  document.querySelectorAll('.nav-group.open').forEach((g) => {
    g.classList.remove('open');
    g.querySelector('.nav-group-btn')?.setAttribute('aria-expanded', 'false');
  });
  document.getElementById('surface-switcher')?.classList.remove('open');
  document.getElementById('surface-toggle')?.setAttribute('aria-expanded', 'false');
  document.getElementById('lang-switcher')?.classList.remove('open');
  document.getElementById('lang-btn')?.setAttribute('aria-expanded', 'false');
}

function navigate(routeInput, pushHash = true, explicitSubTab = null) {
  const parsed = typeof routeInput === 'string' && routeInput.includes('/')
    ? parseRouteHash(routeInput)
    : { route: routeInput, subTab: null };
  const target = ROUTES.has(parsed.route) ? parsed.route : 'overview';
  const requestedSub = explicitSubTab || parsed.subTab || null;

  closeAllNavPopovers();

  document.querySelectorAll('.view').forEach((el) => {
    el.classList.toggle('active', el.id === `view-${target}`);
  });

  document.querySelectorAll('.nav-link').forEach((btn) => {
    const isActive = btn.dataset.route === target;
    btn.classList.toggle('active', isActive);
  });

  document.querySelectorAll('.nav-group').forEach((group) => {
    const hasActive = Boolean(group.querySelector(`.nav-link[data-route="${target}"]`));
    group.classList.toggle('has-active', hasActive);
  });

  document.title = getLocalizedTitle(target);
  preloadForRoute(target);
  window.dispatchEvent(new CustomEvent('sac-norad:route', { detail: { route: target, subTab: requestedSub } }));

  const effectiveSub = requestedSub || getSavedSubTab(target);
  const subMap = SUBTAB_MAPS[target];
  const defaultSlug = subMap ? Object.keys(subMap)[0] : null;
  let activeSubSlug = null;

  if (effectiveSub && subMap && subMap[effectiveSub]) {
    const subBtn = resolveSubTabButton(target, effectiveSub);
    if (subBtn) {
      subBtn.click();
      activeSubSlug = effectiveSub;
    }
  }

  if (pushHash) {
    const nextHash = activeSubSlug && activeSubSlug !== defaultSlug ? `#${target}/${activeSubSlug}` : `#${target}`;
    if (window.location.hash !== nextHash) {
      history.pushState(null, '', nextHash);
    }
    if (target !== 'overview') {
      trackEvent('tool_open', { tool: target });
    }
  }

  window.scrollTo({ top: 0, behavior: 'instant' });
}

function initNavMenus() {
  const groups = document.querySelectorAll('.nav-group');
  groups.forEach((group) => {
    const btn = group.querySelector('.nav-group-btn');
    if (!btn) return;
    btn.addEventListener('click', (e) => {
      e.stopPropagation();
      const willOpen = !group.classList.contains('open');
      closeAllNavPopovers();
      if (willOpen) {
        group.classList.add('open');
        btn.setAttribute('aria-expanded', 'true');
      }
    });
  });

  document.addEventListener('click', (e) => {
    if (!e.target.closest('.nav-group')) {
      closeAllNavPopovers();
    }
  });

  document.addEventListener('keydown', (e) => {
    if (e.key === 'Escape') closeAllNavPopovers();
  });
}

function initRouting() {
  registerRouter(navigate);

  document.addEventListener('click', (e) => {
    const trigger = e.target.closest('[data-route]');
    if (!trigger) return;
    e.preventDefault();
    navigate(trigger.dataset.route, true);
  });

  window.addEventListener('hashchange', () => {
    const rawHash = window.location.hash;
    const { route, subTab } = parseRouteHash(rawHash);
    navigate(route, false, subTab);
    checkIncomingDeviceHandoff(navigate, rawHash);
  });

  const initialRawHash = window.location.hash;
  const { route: initialRoute, subTab: initialSub } = parseRouteHash(initialRawHash);
  navigate(initialRoute, false, initialSub);
  checkIncomingDeviceHandoff(navigate, initialRawHash);
}

function initPlatformShortcuts() {
  const isApple = /(Mac|iPhone|iPod|iPad)/i.test(navigator.platform || navigator.userAgent || '');
  if (!isApple) return;

  const kbd = document.getElementById('spotlight-kbd');
  if (kbd) kbd.textContent = '⌘K';

  const trigger = document.getElementById('spotlight-trigger');
  if (trigger) {
    trigger.title = 'Quick Search (⌘K)';
    trigger.setAttribute('aria-label', 'Search tools (⌘K)');
  }

  const dropTitle = document.getElementById('universal-drop-title');
  if (dropTitle) dropTitle.textContent = 'Drop any file here — or paste with ⌘V';

  const bentoHint = document.getElementById('bento-shortcut-hint');
  if (bentoHint) bentoHint.textContent = 'Click any studio or press ⌘K to jump anywhere.';
}

function initPrivacyModal() {
  const pill = document.getElementById('privacy-pill');
  const modal = document.getElementById('privacy-modal');
  const closeBtn = document.getElementById('privacy-close-btn');
  const swBadge = document.getElementById('privacy-sw-badge');
  const swSub = document.getElementById('privacy-sw-sub');
  if (!pill || !modal) return;

  function syncProofStatus() {
    const offline = !navigator.onLine;
    const controlled = Boolean(navigator.serviceWorker?.controller);
    if (swBadge) {
      if (offline) {
        swBadge.textContent = 'Offline Active';
        swBadge.className = 'badge badge-success';
      } else if (controlled) {
        swBadge.textContent = 'Cached & Ready';
        swBadge.className = 'badge badge-success';
      } else {
        swBadge.textContent = 'Local Session';
        swBadge.className = 'badge badge-neutral';
      }
    }
    if (swSub) {
      swSub.textContent = offline
        ? 'You are offline right now — all 17 studios remain active'
        : controlled
          ? 'Service Worker active — works even with Wi-Fi turned off'
          : 'All studios run directly in browser memory with zero uploads';
    }
  }

  function open() {
    closeAllNavPopovers();
    syncProofStatus();
    modal.classList.remove('hidden');
  }

  function close() {
    modal.classList.add('hidden');
  }

  pill.addEventListener('click', open);
  document.getElementById('footer-privacy-btn')?.addEventListener('click', open);
  document.getElementById('contact-open-privacy')?.addEventListener('click', open);
  if (closeBtn) closeBtn.addEventListener('click', close);
  modal.addEventListener('click', (e) => {
    if (e.target === modal) close();
  });
  document.addEventListener('keydown', (e) => {
    if (e.key === 'Escape' && !modal.classList.contains('hidden')) close();
  });

  const copyEmailBtn = document.getElementById('contact-copy-email');
  if (copyEmailBtn) {
    copyEmailBtn.addEventListener('click', async () => {
      try {
        await navigator.clipboard.writeText('abtcr7@gmail.com');
        showToast('Copied abtcr7@gmail.com to clipboard');
      } catch {
        showToast('Email: abtcr7@gmail.com');
      }
    });
  }
}

function initTheme() {
  const toggleBtn = document.getElementById('theme-toggle');
  const surfaceWrap = document.getElementById('surface-switcher');
  const surfaceBtn = document.getElementById('surface-toggle');
  const surfaceMenu = document.getElementById('surface-menu');
  const sunIcon = document.getElementById('theme-icon-sun');
  const moonIcon = document.getElementById('theme-icon-moon');
  const metaTheme = document.querySelector('meta[name="theme-color"]');

  const VALID_SURFACES = new Set(['classic', 'glass', 'liquid-tinted', 'liquid-clear']);
  const SURFACE_META = {
    classic: { label: 'Classic Crisp', toast: 'Classic Crisp surface active (fastest · zero blur)' },
    glass: { label: 'Frosted Glass', toast: 'Frosted Glass enabled — works with Light & Dark' },
    'liquid-tinted': { label: 'Liquid Glass (Tinted)', toast: 'Liquid Glass · Tinted enabled — floating refractive chrome' },
    'liquid-clear': { label: 'Liquid Glass (Clear)', toast: 'Liquid Glass · Clear enabled — optical edge lensing' },
  };

  function safeGet(key) {
    try { return localStorage.getItem(key); } catch { return null; }
  }
  function safeSet(key, val) {
    try { localStorage.setItem(key, val); } catch { /* ignore storage errors */ }
  }

  const saved = safeGet('sac-norad-theme') || safeGet('folio-theme');
  const prefersDark = window.matchMedia('(prefers-color-scheme: dark)').matches;
  let current = saved || (prefersDark ? 'dark' : 'light');
  const rawSurf = safeGet('sac-norad-surface') || 'classic';
  let surface = VALID_SURFACES.has(rawSurf) ? rawSurf : 'classic';
  let lensMapReady = false;

  function ensureLiquidLensMap(mode) {
    const dispMap = document.getElementById('sn-lg-disp-map');
    if (dispMap) {
      dispMap.setAttribute('scale', mode === 'liquid-clear' ? '26' : '16');
    }
    if (lensMapReady) return;
    const feImg = document.getElementById('sn-lg-disp-img');
    if (!feImg) return;
    try {
      const W = 256;
      const H = 96;
      const c = document.createElement('canvas');
      c.width = W;
      c.height = H;
      const ctx = c.getContext('2d');
      if (!ctx) return;
      const img = ctx.createImageData(W, H);
      const d = img.data;
      for (let y = 0; y < H; y++) {
        const ny = (y / (H - 1)) * 2 - 1;
        for (let x = 0; x < W; x++) {
          const nx = (x / (W - 1)) * 2 - 1;
          const ax = Math.abs(nx);
          const ay = Math.abs(ny);
          const edgeX = Math.max(0, (ax - 0.80) / 0.20);
          const edgeY = Math.max(0, (ay - 0.64) / 0.36);
          const r = Math.min(1, Math.hypot(edgeX, edgeY));
          const bend = r * r * (3 - 2 * r);
          const dx = Math.sign(nx) * edgeX * bend;
          const dy = Math.sign(ny) * edgeY * bend;
          const idx = (y * W + x) * 4;
          d[idx] = Math.round(128 - dx * 115);
          d[idx + 1] = Math.round(128 - dy * 115);
          d[idx + 2] = 128;
          d[idx + 3] = 255;
        }
      }
      ctx.putImageData(img, 0, 0);
      feImg.setAttribute('href', c.toDataURL('image/png'));
      lensMapReady = true;
    } catch {
      // ignore canvas errors in restricted contexts
    }
  }

  function syncMetaColor() {
    if (!metaTheme) return;
    if (surface === 'glass') {
      metaTheme.setAttribute('content', current === 'dark' ? '#05070e' : '#edf2f9');
    } else {
      metaTheme.setAttribute('content', current === 'dark' ? '#000000' : '#ffffff');
    }
  }

  function apply(theme) {
    current = theme;
    document.documentElement.setAttribute('data-theme', theme);
    sunIcon.classList.toggle('hidden', theme !== 'dark');
    moonIcon.classList.toggle('hidden', theme === 'dark');
    safeSet('sac-norad-theme', theme);
    syncMetaColor();
  }

  function closeSurfaceMenu() {
    if (!surfaceWrap || !surfaceBtn) return;
    surfaceWrap.classList.remove('open');
    surfaceBtn.setAttribute('aria-expanded', 'false');
  }

  function positionSurfaceMenu() {
    if (!surfaceBtn || !surfaceMenu) return;
    const rect = surfaceBtn.getBoundingClientRect();
    const mw = surfaceMenu.offsetWidth || 268;
    const vw = window.innerWidth;
    const margin = 12;
    let left = document.documentElement.dir === 'rtl' ? rect.left : rect.right - mw;
    left = Math.max(margin, Math.min(left, vw - mw - margin));
    surfaceMenu.style.top = `${Math.round(rect.bottom + 8)}px`;
    surfaceMenu.style.left = `${Math.round(left)}px`;
  }

  function applySurface(mode, announce = false) {
    surface = VALID_SURFACES.has(mode) ? mode : 'classic';
    if (surface === 'classic') {
      document.documentElement.removeAttribute('data-surface');
    } else {
      document.documentElement.setAttribute('data-surface', surface);
      if (surface.startsWith('liquid-')) ensureLiquidLensMap(surface);
    }
    if (surfaceBtn) {
      const active = surface !== 'classic';
      surfaceBtn.classList.toggle('active', active);
      surfaceBtn.title = `Surface: ${SURFACE_META[surface].label} — click to change`;
    }
    if (surfaceMenu) {
      surfaceMenu.querySelectorAll('[data-surface-opt]').forEach((opt) => {
        const isOn = opt.dataset.surfaceOpt === surface;
        opt.classList.toggle('active', isOn);
        opt.setAttribute('aria-checked', isOn ? 'true' : 'false');
      });
    }
    safeSet('sac-norad-surface', surface);
    syncMetaColor();
    if (announce) {
      showToast(SURFACE_META[surface].toast);
      trackEvent('surface_toggle', { surface });
    }
  }

  apply(current);
  applySurface(surface, false);

  window.__snSetSurface = (mode) => {
    closeSurfaceMenu();
    applySurface(mode, true);
  };

  toggleBtn.addEventListener('click', () => {
    closeSurfaceMenu();
    apply(current === 'dark' ? 'light' : 'dark');
  });

  if (surfaceBtn && surfaceWrap && surfaceMenu) {
    surfaceBtn.addEventListener('click', (e) => {
      e.stopPropagation();
      const willOpen = !surfaceWrap.classList.contains('open');
      closeAllNavPopovers();
      document.getElementById('lang-switcher')?.classList.remove('open');
      document.getElementById('lang-btn')?.setAttribute('aria-expanded', 'false');
      surfaceWrap.classList.toggle('open', willOpen);
      surfaceBtn.setAttribute('aria-expanded', willOpen ? 'true' : 'false');
      if (willOpen) positionSurfaceMenu();
    });

    surfaceMenu.addEventListener('click', (e) => {
      const opt = e.target.closest('[data-surface-opt]');
      if (!opt) return;
      e.stopPropagation();
      const chosen = opt.dataset.surfaceOpt;
      closeSurfaceMenu();
      applySurface(chosen, true);
    });

    document.addEventListener('click', (e) => {
      if (surfaceWrap.classList.contains('open') && !surfaceWrap.contains(e.target)) {
        closeSurfaceMenu();
      }
    });
    document.addEventListener('keydown', (e) => {
      if (e.key === 'Escape' && surfaceWrap.classList.contains('open')) {
        closeSurfaceMenu();
        surfaceBtn.focus();
      }
    });
    window.addEventListener('resize', () => {
      if (surfaceWrap.classList.contains('open')) positionSurfaceMenu();
    });
  }
}

function initPwa() {
  const installBtn = document.getElementById('install-app-btn');
  const privacyLabel = document.getElementById('privacy-label');
  const privacyPill = document.getElementById('privacy-pill');
  let deferredPrompt = null;

  function syncOnlineState() {
    const offline = !navigator.onLine;
    if (privacyLabel) {
      privacyLabel.textContent = offline ? t('nav_offline') : t('nav_local');
    }
    if (privacyPill) {
      privacyPill.title = offline
        ? 'Running offline — click to view local privacy proof'
        : 'All files stay on your device — click to verify';
    }
  }

  window.addEventListener('online', syncOnlineState);
  window.addEventListener('offline', syncOnlineState);
  syncOnlineState();

  window.addEventListener('beforeinstallprompt', (e) => {
    e.preventDefault();
    deferredPrompt = e;
    if (installBtn) installBtn.classList.remove('hidden');
  });

  if (installBtn) {
    installBtn.addEventListener('click', async () => {
      if (!deferredPrompt) return;
      deferredPrompt.prompt();
      const { outcome } = await deferredPrompt.userChoice;
      deferredPrompt = null;
      installBtn.classList.add('hidden');
      if (outcome === 'accepted') {
        showToast('Sac-Norad installed — ready for offline use');
      }
    });
  }

  function detectPlatformBucket() {
    const ua = navigator.userAgent || '';
    if (/iPhone|iPad|iPod/i.test(ua) || (navigator.platform === 'MacIntel' && navigator.maxTouchPoints > 1)) return 'ios';
    if (/Android/i.test(ua)) return 'android';
    if (/Mac/i.test(ua)) return 'macos';
    if (/Win/i.test(ua)) return 'windows';
    if (/Linux/i.test(ua)) return 'linux';
    return 'other';
  }

  window.addEventListener('appinstalled', () => {
    deferredPrompt = null;
    if (installBtn) installBtn.classList.add('hidden');
    const platform = detectPlatformBucket();
    try { localStorage.setItem('sn_pwa_installed_v1', '1'); } catch { /* ignore */ }
    trackEvent('pwa_install', { source: 'prompt', platform }, { queueOffline: true });
    showToast('Sac-Norad installed on your device');
  });

  // Track installed PWA launches (also catches iOS Home Screen & macOS Dock installs that never fire appinstalled).
  // When launched offline, events queue in localStorage and flush automatically the next time the device is online.
  const isStandalone = Boolean(
    window.matchMedia?.('(display-mode: standalone)')?.matches
    || window.matchMedia?.('(display-mode: window-controls-overlay)')?.matches
    || window.navigator?.standalone === true
  );
  if (isStandalone && !window.location.search.includes('testRun=')) {
    const platform = detectPlatformBucket();
    let seenBefore = false;
    try { seenBefore = localStorage.getItem('sn_pwa_installed_v1') === '1'; } catch { /* ignore */ }
    if (!seenBefore) {
      try { localStorage.setItem('sn_pwa_installed_v1', '1'); } catch { /* ignore */ }
      trackEvent('pwa_install', { source: 'standalone_first_open', platform }, { queueOffline: true });
    }
    let sessionPinged = false;
    try { sessionPinged = sessionStorage.getItem('sn_pwa_session_pinged') === '1'; } catch { /* ignore */ }
    if (!sessionPinged) {
      try { sessionStorage.setItem('sn_pwa_session_pinged', '1'); } catch { /* ignore */ }
      trackEvent('pwa_app_open', { platform, offline: !navigator.onLine }, { queueOffline: true });
    }
  }
  if (!window.location.search.includes('testRun=')) {
    window.addEventListener('load', () => setTimeout(flushPendingEvents, 1600));
  }

  // Register Service Worker for full offline support (skip inside automated test sandbox iframes)
  const isTestSandbox = window.location.search.includes('testRun=');
  if ('serviceWorker' in navigator && !isTestSandbox) {
    window.addEventListener('load', () => {
      navigator.serviceWorker.register('./sw.js', { scope: './' }).catch((err) => {
        console.warn('Service worker registration skipped:', err);
      });
    });
  }
}

function initBentoFilter() {
  const bar = document.getElementById('bento-filter');
  if (!bar) return;
  const buttons = Array.from(bar.querySelectorAll('.bento-filter-btn'));
  const cards = Array.from(document.querySelectorAll('#studio-tools .bento-card'));

  bar.addEventListener('click', (e) => {
    const btn = e.target.closest('.bento-filter-btn');
    if (!btn) return;
    const cat = btn.dataset.cat || 'all';
    buttons.forEach((b) => {
      const active = b === btn;
      b.classList.toggle('active', active);
      b.setAttribute('aria-pressed', String(active));
    });
    cards.forEach((card) => {
      const match = cat === 'all' || card.dataset.cat === cat;
      card.classList.toggle('bento-hidden', !match);
    });
  });
}

function initStudioBreadcrumbs() {
  const catNames = {
    'images-to-pdf': 'Documents',
    'pdf-studio': 'Documents',
    'compress-studio': 'Documents',
    'pdf-sign': 'Documents',
    'pdf-reader': 'Documents',
    'invoice-studio': 'Documents',
    'redact-studio': 'Privacy',
    'file-vault': 'Privacy',
    'image-optimizer': 'Media',
    'audio-studio': 'Media',
    'screen-recorder': 'Media',
    'ocr-studio': 'Media',
    'qr-studio': 'Media',
    'data-studio': 'Data & Dev',
    'dev-studio': 'Data & Dev',
    whiteboard: 'Data & Dev',
    'map-3d': 'Data & Dev',
    contact: 'About',
  };

  document.querySelectorAll('section.view').forEach((sec) => {
    const route = sec.id.replace(/^view-/, '');
    if (route === 'overview' || !catNames[route]) return;
    const ws = sec.querySelector('.workspace');
    const hdr = ws?.querySelector('.tool-header');
    if (!ws || !hdr || ws.querySelector('.studio-crumb')) return;

    const nav = document.createElement('nav');
    nav.className = 'studio-crumb';
    nav.setAttribute('aria-label', 'Breadcrumb');
    nav.innerHTML = `
      <button type="button" class="studio-crumb-back" data-route="overview">
        <span class="studio-crumb-arrow" aria-hidden="true">←</span>
        <span>Overview</span>
      </button>
      <span class="studio-crumb-sep" aria-hidden="true">/</span>
      <span class="studio-crumb-cat">${catNames[route]}</span>
    `;
    ws.insertBefore(nav, hdr);
  });
}

function initShortcutsModal() {
  const modal = document.getElementById('shortcuts-modal');
  const closeBtn = document.getElementById('shortcuts-close-btn');
  if (!modal) return;

  const isMac = /Mac|iPhone|iPad|iPod/i.test(navigator.platform || navigator.userAgent);
  if (isMac) {
    modal.querySelectorAll('.mod-key').forEach((k) => (k.textContent = '⌘'));
  }

  function open() {
    closeAllNavPopovers();
    document.getElementById('spotlight-modal')?.classList.add('hidden');
    modal.classList.remove('hidden');
  }
  function close() {
    modal.classList.add('hidden');
  }

  document.getElementById('footer-shortcuts-btn')?.addEventListener('click', open);
  document.getElementById('spotlight-shortcuts-btn')?.addEventListener('click', open);
  if (closeBtn) closeBtn.addEventListener('click', close);
  modal.addEventListener('click', (e) => {
    if (e.target === modal) close();
  });

  document.addEventListener('keydown', (e) => {
    if (e.key === 'Escape' && !modal.classList.contains('hidden')) {
      close();
      return;
    }
    if (e.key === '?' && !e.ctrlKey && !e.metaKey && !e.altKey) {
      const tag = document.activeElement?.tagName;
      if (tag === 'INPUT' || tag === 'TEXTAREA' || tag === 'SELECT' || document.activeElement?.isContentEditable) return;
      e.preventDefault();
      if (modal.classList.contains('hidden')) open();
      else close();
    }
  });
}

document.addEventListener('DOMContentLoaded', () => {
  initTheme();
  initI18n();
  initPwa();
  initPlatformShortcuts();
  initNavMenus();
  initStudioRail(navigate);
  initPrivacyModal();
  initBentoFilter();
  initStudioBreadcrumbs();
  initShortcutsModal();
  initImagesToPdf();
  initPdfStudio();
  initCompressStudio();
  initRedactStudio();
  initFileVault();
  initPdfSign();
  initPdfReader();
  initImageOptimizer();
  initAudioStudio();
  initDataStudio();
  initDevStudio();
  initWhiteboardStudio((imgName, dataUrl) => {
    navigate('data-studio', true, 'latex');
    setTimeout(() => {
      window.dispatchEvent(new CustomEvent('sac-norad:insert-latex-figure', { detail: { imgName, dataUrl } }));
    }, 50);
  });
  initMap3dStudio();
  initQrStudio();
  initOcrStudio();
  initInvoiceStudio();
  initScreenRecorder();
  initSpotlightAndUniversalDrop(navigate);
  initUniversalClipboard(navigate);
  initUxEnhancements(navigate);
  initRouting();
  initCustomSelects();
});
