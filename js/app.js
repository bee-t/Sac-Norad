import { initImagesToPdf } from './tools/imagesToPdf.js';
import { initPdfStudio } from './tools/pdfStudio.js';
import { initPdfSign } from './tools/pdfSign.js';
import { initPdfReader } from './tools/pdfReader.js';
import { initImageOptimizer } from './tools/imageOptimizer.js';
import { initAudioStudio } from './tools/audioStudio.js';
import { initQrStudio } from './tools/qrStudio.js';

const ROUTES = new Set([
  'overview',
  'images-to-pdf',
  'pdf-studio',
  'pdf-sign',
  'pdf-reader',
  'image-optimizer',
  'audio-studio',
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
  }

  window.scrollTo({ top: 0, behavior: 'instant' });
}

function initRouting() {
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

document.addEventListener('DOMContentLoaded', () => {
  initTheme();
  initNavScroll();
  initRouting();
  initImagesToPdf();
  initPdfStudio();
  initPdfSign();
  initPdfReader();
  initImageOptimizer();
  initAudioStudio();
  initQrStudio();
});
