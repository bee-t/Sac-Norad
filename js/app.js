import { showToast, trackEvent, preloadForRoute } from './utils.js';
import { initI18n, getLocalizedTitle, t } from './i18n.js';
import { initStudioRail } from './studioRail.js';
import { registerRouter } from './handoff.js';
import { initSpotlightAndUniversalDrop } from './spotlight.js';
import { initCustomSelects } from './customSelect.js';
import { initImagesToPdf } from './tools/imagesToPdf.js';
import { initPdfStudio } from './tools/pdfStudio.js';
import { initPdfSign } from './tools/pdfSign.js';
import { initCompressStudio } from './tools/compressStudio.js';
import { initRedactStudio } from './tools/redactStudio.js';
import { initFileVault } from './tools/fileVault.js';
import { initDataStudio } from './tools/dataStudio.js';
import { initDevStudio } from './tools/devStudio.js';
import { initPdfReader } from './tools/pdfReader.js';
import { initImageOptimizer } from './tools/imageOptimizer.js';
import { initAudioStudio } from './tools/audioStudio.js';
import { initQrStudio } from './tools/qrStudio.js';
import { initOcrStudio } from './tools/ocrStudio.js';
import { initInvoiceStudio } from './tools/invoiceStudio.js';
import { initScreenRecorder } from './tools/screenRecorder.js';

const ROUTE_TITLES = {
  overview: 'Sac-Norad — Local File Studio',
  'images-to-pdf': 'Images to PDF — Sac-Norad',
  'pdf-studio': 'PDF Studio (Merge, Split, Text & Images) — Sac-Norad',
  'compress-studio': 'Compress Studio (PDF & Lossless ZIP) — Sac-Norad',
  'redact-studio': 'Redact Studio (Permanent PDF & Photo Redaction) — Sac-Norad',
  'file-vault': 'File Vault (AES-256 Encryption) — Sac-Norad',
  'pdf-sign': 'PDF Sign, Watermark & Page Numbers — Sac-Norad',
  'pdf-reader': 'PDF Reader — Sac-Norad',
  'invoice-studio': 'Invoice & Receipt PDF Studio — Sac-Norad',
  'image-optimizer': 'Image Optimizer, Crop & EXIF Stripper — Sac-Norad',
  'audio-studio': 'Audio Studio (Extract, Trim, WAV & MP3) — Sac-Norad',
  'screen-recorder': 'Screen & Mic Recorder — Sac-Norad',
  'ocr-studio': 'OCR Studio (Image & PDF to Text) — Sac-Norad',
  'data-studio': 'Data Studio (JSON, YAML, CSV, Diff & Markdown) — Sac-Norad',
  'dev-studio': 'Dev Studio (JWT, Regex, Base64, SHA, Color & Cron) — Sac-Norad',
  'qr-studio': 'QR & Wi-Fi Card Studio — Sac-Norad',
  contact: 'Contact — Sac-Norad',
};

const ROUTES = new Set(Object.keys(ROUTE_TITLES));

function closeAllNavPopovers() {
  document.querySelectorAll('.nav-group.open').forEach((g) => {
    g.classList.remove('open');
    g.querySelector('.nav-group-btn')?.setAttribute('aria-expanded', 'false');
  });
}

function navigate(route, pushHash = true) {
  const target = ROUTES.has(route) ? route : 'overview';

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
  window.dispatchEvent(new CustomEvent('sac-norad:route', { detail: { route: target } }));

  if (pushHash) {
    const nextHash = `#${target}`;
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
    const route = window.location.hash.replace(/^#/, '') || 'overview';
    navigate(route, false);
  });

  const initial = window.location.hash.replace(/^#/, '') || 'overview';
  navigate(initial, false);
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
        ? 'You are offline right now — all 12 studios remain active'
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
  const sunIcon = document.getElementById('theme-icon-sun');
  const moonIcon = document.getElementById('theme-icon-moon');
  const metaTheme = document.querySelector('meta[name="theme-color"]');

  const saved = localStorage.getItem('sac-norad-theme') || localStorage.getItem('folio-theme');
  const prefersDark = window.matchMedia('(prefers-color-scheme: dark)').matches;
  let current = saved || (prefersDark ? 'dark' : 'light');

  function apply(theme) {
    current = theme;
    document.documentElement.setAttribute('data-theme', theme);
    sunIcon.classList.toggle('hidden', theme !== 'dark');
    moonIcon.classList.toggle('hidden', theme === 'dark');
    if (metaTheme) metaTheme.setAttribute('content', theme === 'dark' ? '#000000' : '#ffffff');
    localStorage.setItem('sac-norad-theme', theme);
  }

  apply(current);

  toggleBtn.addEventListener('click', () => {
    apply(current === 'dark' ? 'light' : 'dark');
  });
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

  window.addEventListener('appinstalled', () => {
    deferredPrompt = null;
    if (installBtn) installBtn.classList.add('hidden');
    trackEvent('pwa_install');
    showToast('Sac-Norad installed on your device');
  });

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

document.addEventListener('DOMContentLoaded', () => {
  initTheme();
  initI18n();
  initPwa();
  initPlatformShortcuts();
  initNavMenus();
  initStudioRail(navigate);
  initPrivacyModal();
  initRouting();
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
  initQrStudio();
  initOcrStudio();
  initInvoiceStudio();
  initScreenRecorder();
  initSpotlightAndUniversalDrop(navigate);
  initCustomSelects();
});
