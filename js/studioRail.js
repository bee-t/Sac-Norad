// Collapsible macOS-style Studio Rail for Sac-Norad — Local File Studio
// Visible inside studios only (Overview stays clean). Supports collapse/expand,
// category accordions, Recent studios, `[` shortcut, mobile sheet, RTL & 9 languages.

import { t } from './i18n.js';

const STORAGE_EXPANDED = 'sac-norad-rail-expanded';
const STORAGE_RECENT = 'sac-norad-recent-studios';

const STUDIO_GROUPS = [
  {
    id: 'documents',
    labelKey: 'nav_documents',
    items: [
      { route: 'images-to-pdf', name: 'Images to PDF', icon: '<rect x="3" y="3" width="18" height="18" rx="3"/><circle cx="8.5" cy="8.5" r="1.5"/><path d="M21 15l-5-5L5 21"/>' },
      { route: 'pdf-studio', name: 'PDF Studio', icon: '<path d="M14 2H6a2 2 0 0 0-2 2v16a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2V8z"/><polyline points="14 2 14 8 20 8"/>' },
      { route: 'compress-studio', name: 'Compress Studio', icon: '<polyline points="4 14 10 14 10 20"/><polyline points="20 10 14 10 14 4"/><line x1="14" y1="10" x2="21" y2="3"/><line x1="3" y1="21" x2="10" y2="14"/>' },
      { route: 'pdf-sign', name: 'PDF Sign & Stamp', icon: '<path d="M12 20h9"/><path d="M16.5 3.5a2.12 2.12 0 0 1 3 3L7 19l-4 1 1-4L16.5 3.5z"/>' },
      { route: 'pdf-reader', name: 'PDF Reader', icon: '<path d="M2 3h6a4 4 0 0 1 4 4v14a3 3 0 0 0-3-3H2z"/><path d="M22 3h-6a4 4 0 0 0-4 4v14a3 3 0 0 1 3-3h7z"/>' },
      { route: 'invoice-studio', name: 'Invoice & Business Docs', icon: '<path d="M14 2H6a2 2 0 0 0-2 2v16l3-2 3 2 3-2 3 2 2-1.3V8z"/><line x1="8" y1="9" x2="16" y2="9"/><line x1="8" y1="13" x2="13" y2="13"/>' },
    ],
  },
  {
    id: 'privacy',
    labelKey: 'nav_privacy',
    items: [
      { route: 'redact-studio', name: 'Redact Studio', icon: '<path d="M12 22s8-4 8-10V5l-8-3-8 3v7c0 6 8 10 8 10z"/><line x1="9" y1="12" x2="15" y2="12"/>' },
      { route: 'file-vault', name: 'File Vault (AES-256)', icon: '<rect x="3" y="11" width="18" height="11" rx="2" ry="2"/><path d="M7 11V7a5 5 0 0 1 10 0v4"/>' },
    ],
  },
  {
    id: 'media',
    labelKey: 'nav_media',
    items: [
      { route: 'image-optimizer', name: 'Image Studio', icon: '<polygon points="13 2 3 14 12 14 11 22 21 10 12 10 13 2"/>' },
      { route: 'audio-studio', name: 'Audio & Video Lab', icon: '<path d="M9 18V5l12-2v13"/><circle cx="6" cy="18" r="3"/><circle cx="18" cy="16" r="3"/>' },
      { route: 'screen-recorder', name: 'Screen & Webcam', icon: '<rect x="2" y="4" width="20" height="14" rx="2"/><circle cx="12" cy="11" r="3"/><line x1="8" y1="21" x2="16" y2="21"/>' },
      { route: 'ocr-studio', name: 'OCR Studio', icon: '<path d="M4 7V4h3M20 7V4h-3M4 17v3h3M20 17v3h-3"/><line x1="7" y1="12" x2="17" y2="12"/>' },
      { route: 'qr-studio', name: 'QR, Barcodes & Calc', icon: '<rect x="3" y="3" width="7" height="7" rx="1.5"/><rect x="14" y="3" width="7" height="7" rx="1.5"/><rect x="3" y="14" width="7" height="7" rx="1.5"/><path d="M14 14h3v3h-3zM18 18h3v3h-3z"/>' },
    ],
  },
  {
    id: 'data-dev',
    labelKey: 'nav_datadev',
    items: [
      { route: 'data-studio', name: 'Data Studio', icon: '<ellipse cx="12" cy="5" rx="9" ry="3"/><path d="M21 12c0 1.66-4 3-9 3s-9-1.34-9-3"/><path d="M3 5v14c0 1.66 4 3 9 3s9-1.34 9-3V5"/>' },
      { route: 'dev-studio', name: 'Dev Studio', icon: '<polyline points="16 18 22 12 16 6"/><polyline points="8 6 2 12 8 18"/>' },
      { route: 'whiteboard', name: 'Whiteboard', icon: '<rect x="3" y="4" width="18" height="14" rx="2"/><path d="M8 20h8M12 18v2"/><path d="M7 13l3-3 2.5 2.5L17 8"/>' },
      { route: 'map-3d', name: '3D Map Print', icon: '<path d="M3 18l5-8 4 5 4-7 5 10H3z"/><path d="M3 21h18"/>' },
    ],
  },
];

const ALL_STUDIOS = new Map();
STUDIO_GROUPS.forEach((g) => g.items.forEach((it) => ALL_STUDIOS.set(it.route, { ...it, groupId: g.id })));

function svgIcon(paths) {
  return `<svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.9" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">${paths}</svg>`;
}

export function initStudioRail(navigate) {
  const rail = document.getElementById('studio-rail');
  const toggleBtn = document.getElementById('rail-toggle-btn');
  const mobileBtn = document.getElementById('rail-mobile-btn');
  const backdrop = document.getElementById('rail-backdrop');
  const bodyEl = document.getElementById('rail-body');
  const recentWrap = document.getElementById('rail-recent-wrap');
  const recentList = document.getElementById('rail-recent-list');
  if (!rail || !bodyEl) return;

  let currentRoute = 'overview';
  let expanded = false;
  try {
    expanded = localStorage.getItem(STORAGE_EXPANDED) === '1' && window.innerWidth >= 1280;
  } catch {
    expanded = false;
  }

  let recent = [];
  try {
    const raw = JSON.parse(localStorage.getItem(STORAGE_RECENT) || '[]');
    if (Array.isArray(raw)) recent = raw.filter((r) => ALL_STUDIOS.has(r)).slice(0, 4);
  } catch {
    recent = [];
  }

  // Instant floating tooltip for collapsed icon rail (never clipped by scroll containers)
  const tooltipEl = document.createElement('div');
  tooltipEl.className = 'rail-tooltip';
  tooltipEl.setAttribute('role', 'tooltip');
  document.body.appendChild(tooltipEl);

  function showTooltip(anchor, text) {
    if (expanded || window.innerWidth < 1180 || !text) return;
    const rect = anchor.getBoundingClientRect();
    const isRtl = document.documentElement.dir === 'rtl';
    tooltipEl.textContent = text;
    tooltipEl.style.top = `${Math.round(rect.top + rect.height / 2)}px`;
    if (isRtl) {
      tooltipEl.style.left = 'auto';
      tooltipEl.style.right = `${Math.round(window.innerWidth - rect.left + 10)}px`;
    } else {
      tooltipEl.style.right = 'auto';
      tooltipEl.style.left = `${Math.round(rect.right + 10)}px`;
    }
    tooltipEl.classList.add('visible');
  }

  function hideTooltip() {
    tooltipEl.classList.remove('visible');
  }

  if (toggleBtn) {
    toggleBtn.addEventListener('mouseenter', () => {
      const label = toggleBtn.querySelector('.rail-top-title')?.textContent?.trim() || 'Studios';
      showTooltip(toggleBtn, label);
    });
    toggleBtn.addEventListener('mouseleave', hideTooltip);
    toggleBtn.addEventListener('focus', () => {
      const label = toggleBtn.querySelector('.rail-top-title')?.textContent?.trim() || 'Studios';
      showTooltip(toggleBtn, label);
    });
    toggleBtn.addEventListener('blur', hideTooltip);
  }

  // Build category accordions once
  bodyEl.innerHTML = '';
  STUDIO_GROUPS.forEach((group) => {
    const sec = document.createElement('div');
    sec.className = 'rail-group';
    sec.dataset.railGroup = group.id;

    const headBtn = document.createElement('button');
    headBtn.type = 'button';
    headBtn.className = 'rail-group-head';
    headBtn.setAttribute('aria-expanded', 'true');
    headBtn.innerHTML = `
      <span class="rail-group-label" data-i18n="${group.labelKey}">${t(group.labelKey)}</span>
      <svg class="rail-caret" width="11" height="11" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.4" stroke-linecap="round" stroke-linejoin="round"><path d="M6 9l6 6 6-6"/></svg>
    `;
    headBtn.addEventListener('click', () => {
      const collapsed = sec.classList.toggle('collapsed');
      headBtn.setAttribute('aria-expanded', String(!collapsed));
    });

    const itemsWrap = document.createElement('div');
    itemsWrap.className = 'rail-group-items';

    group.items.forEach((it) => {
      const btn = document.createElement('button');
      btn.type = 'button';
      btn.className = 'rail-item';
      btn.dataset.route = it.route;
      btn.setAttribute('aria-label', it.name);
      btn.innerHTML = `
        <span class="rail-icon">${svgIcon(it.icon)}</span>
        <span class="rail-label">${it.name}</span>
      `;
      btn.addEventListener('mouseenter', () => {
        const liveName = btn.querySelector('.rail-label')?.textContent?.trim() || it.name;
        showTooltip(btn, liveName);
      });
      btn.addEventListener('mouseleave', hideTooltip);
      btn.addEventListener('focus', () => {
        const liveName = btn.querySelector('.rail-label')?.textContent?.trim() || it.name;
        showTooltip(btn, liveName);
      });
      btn.addEventListener('blur', hideTooltip);
      btn.addEventListener('click', () => {
        hideTooltip();
        if (window.innerWidth < 1180) setExpanded(false, false);
      });
      itemsWrap.appendChild(btn);
    });

    sec.appendChild(headBtn);
    sec.appendChild(itemsWrap);
    bodyEl.appendChild(sec);
  });

  bodyEl.addEventListener('scroll', hideTooltip, { passive: true });

  function renderRecent() {
    if (!recentWrap || !recentList) return;
    const others = recent.filter((r) => r !== currentRoute).slice(0, 3);
    recentWrap.classList.toggle('hidden', others.length === 0);
    recentList.innerHTML = '';
    others.forEach((r) => {
      const meta = ALL_STUDIOS.get(r);
      if (!meta) return;
      const liveLabel =
        document.querySelector(`#studio-rail .rail-item[data-route="${r}"] .rail-label`)?.textContent || meta.name;
      const chip = document.createElement('button');
      chip.type = 'button';
      chip.className = 'rail-recent-chip';
      chip.dataset.route = r;
      chip.textContent = liveLabel;
      chip.addEventListener('click', () => {
        if (window.innerWidth < 1180) setExpanded(false, false);
      });
      recentList.appendChild(chip);
    });
  }

  function setExpanded(next, persist = true) {
    hideTooltip();
    expanded = Boolean(next);
    rail.classList.toggle('expanded', expanded);
    document.body.classList.toggle('rail-expanded', expanded);
    if (toggleBtn) toggleBtn.setAttribute('aria-expanded', String(expanded));
    if (mobileBtn) mobileBtn.setAttribute('aria-expanded', String(expanded));
    if (backdrop) {
      backdrop.classList.toggle('hidden', !(expanded && window.innerWidth < 1180));
    }
    if (persist) {
      try {
        localStorage.setItem(STORAGE_EXPANDED, expanded ? '1' : '0');
      } catch {
        // ignore
      }
    }
  }

  function syncRoute(route) {
    currentRoute = route;
    const inStudio = ALL_STUDIOS.has(route);
    document.body.classList.toggle('in-studio', inStudio);
    rail.classList.toggle('hidden', !inStudio);
    if (mobileBtn) mobileBtn.classList.toggle('hidden', !inStudio);
    if (!inStudio) {
      if (backdrop) backdrop.classList.add('hidden');
      return;
    }

    // Track recent studios (up to 4)
    recent = [route, ...recent.filter((r) => r !== route)].slice(0, 4);
    try {
      localStorage.setItem(STORAGE_RECENT, JSON.stringify(recent));
    } catch {
      // ignore
    }

    // Highlight active item and ensure its category accordion is expanded
    rail.querySelectorAll('.rail-item').forEach((btn) => {
      btn.classList.toggle('active', btn.dataset.route === route);
    });
    const meta = ALL_STUDIOS.get(route);
    if (meta) {
      const grp = rail.querySelector(`.rail-group[data-rail-group="${meta.groupId}"]`);
      if (grp) {
        grp.classList.remove('collapsed');
        grp.querySelector('.rail-group-head')?.setAttribute('aria-expanded', 'true');
      }
    }

    renderRecent();
  }

  if (toggleBtn) toggleBtn.addEventListener('click', () => setExpanded(!expanded, true));
  if (mobileBtn) mobileBtn.addEventListener('click', () => setExpanded(!expanded, false));
  if (backdrop) backdrop.addEventListener('click', () => setExpanded(false, false));

  // Keyboard shortcut `[` to toggle studio sidebar when inside a studio
  document.addEventListener('keydown', (e) => {
    if (!ALL_STUDIOS.has(currentRoute)) return;
    if (e.key === 'Escape' && expanded && window.innerWidth < 1380) {
      setExpanded(false, false);
      return;
    }
    if (e.key === '[' && !e.metaKey && !e.ctrlKey && !e.altKey) {
      const tag = document.activeElement?.tagName;
      if (tag === 'INPUT' || tag === 'TEXTAREA' || tag === 'SELECT' || document.activeElement?.isContentEditable) return;
      e.preventDefault();
      setExpanded(!expanded, true);
    }
  });

  window.addEventListener('sac-norad:route', (e) => syncRoute(e.detail?.route || 'overview'));
  window.addEventListener('sac-norad:lang', () => renderRecent());
  window.addEventListener('resize', () => {
    if (backdrop) backdrop.classList.toggle('hidden', !(expanded && window.innerWidth < 1180));
  });

  setExpanded(expanded, false);
  syncRoute(window.location.hash.replace(/^#/, '').split('/')[0] || 'overview');
}
