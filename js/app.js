import { showToast, trackEvent } from './utils.js';
import { registerRouter } from './handoff.js';
import { initSpotlightAndUniversalDrop } from './spotlight.js';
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

const ROUTES = new Set([
  'overview',
  'images-to-pdf',
  'pdf-studio',
  'compress-studio',
  'redact-studio',
  'file-vault',
  'pdf-sign',
  'pdf-reader',
  'image-optimizer',
  'audio-studio',
  'data-studio',
  'dev-studio',
  'qr-studio',
]);

function navigate(route, pushHash = true) {
  const target = ROUTES.has(route) ? route : 'overview';

  document.querySelectorAll('.view').forEach((el) => {
    el.classList.toggle('active', el.id === `view-${target}`);
  });

  document.querySelectorAll('.nav-link').forEach((btn) => {
    const isActive = btn.dataset.route === target;
    btn.classList.toggle('active', isActive);
    if (isActive) {
      btn.scrollIntoView({ behavior: 'smooth', inline: 'center', block: 'nearest' });
    }
  });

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

function initNavScroll() {
  const wrap = document.getElementById('nav-scroll-wrap');
  const rail = document.getElementById('nav-links');
  const leftBtn = document.getElementById('nav-scroll-left');
  const rightBtn = document.getElementById('nav-scroll-right');
  if (!wrap || !rail || !leftBtn || !rightBtn) return;

  function syncButtons() {
    const maxScroll = rail.scrollWidth - rail.clientWidth;
    const canLeft = rail.scrollLeft > 4;
    const canRight = maxScroll - rail.scrollLeft > 4;
    wrap.classList.toggle('can-scroll-left', canLeft);
    wrap.classList.toggle('can-scroll-right', canRight);
  }

  leftBtn.addEventListener('click', () => {
    rail.scrollBy({ left: -180, behavior: 'smooth' });
  });

  rightBtn.addEventListener('click', () => {
    rail.scrollBy({ left: 180, behavior: 'smooth' });
  });

  // Translate vertical mouse-wheel scrolling to horizontal nav scrolling when overflowing
  rail.addEventListener(
    'wheel',
    (e) => {
      if (rail.scrollWidth <= rail.clientWidth) return;
      if (Math.abs(e.deltaY) > Math.abs(e.deltaX)) {
        e.preventDefault();
        rail.scrollLeft += e.deltaY;
      }
    },
    { passive: false }
  );

  rail.addEventListener('scroll', syncButtons, { passive: true });
  window.addEventListener('resize', syncButtons);
  if (window.ResizeObserver) {
    new ResizeObserver(syncButtons).observe(rail);
  }
  syncButtons();
}

function initPwa() {
  const installBtn = document.getElementById('install-app-btn');
  const privacyLabel = document.getElementById('privacy-label');
  const privacyPill = document.getElementById('privacy-pill');
  let deferredPrompt = null;

  function syncOnlineState() {
    const offline = !navigator.onLine;
    if (privacyLabel) {
      privacyLabel.textContent = offline ? 'Offline Ready' : '100% Local';
    }
    if (privacyPill) {
      privacyPill.title = offline
        ? 'Running offline — all Sac-Norad tools work without Wi-Fi'
        : 'All files stay on your device and work offline';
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
  initPwa();
  initNavScroll();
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
  initSpotlightAndUniversalDrop(navigate);
});
