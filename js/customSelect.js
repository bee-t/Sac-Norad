// Universal Apple-style Custom Select Enhancer for Sac-Norad (sac-norad.net)
// Progressively upgrades all <select class="select"> elements (static + dynamically mounted)
// with a frosted-glass floating menu while keeping the native <select> 100% synced in DOM.

const ENHANCED_ATTR = 'data-cselect-ready';
const CHEVRON_SVG = `<svg class="cselect-chevron" width="13" height="13" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.4" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M6 9l6 6 6-6"/></svg>`;
const CHECK_SVG = `<svg class="cselect-check" width="13" height="13" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.6" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><polyline points="20 6 9 17 4 12"/></svg>`;

let portalMenu = null;
let activeState = null; // { sel, wrap, trigger, options, focusIdx }
let typeBuffer = '';
let typeTimer = null;

function ensurePortal() {
  if (portalMenu) return portalMenu;
  portalMenu = document.createElement('div');
  portalMenu.id = 'cselect-portal';
  portalMenu.className = 'cselect-menu hidden';
  portalMenu.setAttribute('role', 'listbox');
  portalMenu.tabIndex = -1;
  document.body.appendChild(portalMenu);
  return portalMenu;
}

function getSelectedLabel(sel) {
  const opt = sel.options[sel.selectedIndex] || sel.options[0];
  return opt ? opt.textContent.trim() : '';
}

function syncTrigger(sel, trigger) {
  const labelEl = trigger.querySelector('.cselect-label');
  if (labelEl) labelEl.textContent = getSelectedLabel(sel);
  trigger.disabled = Boolean(sel.disabled);
  const wrap = trigger.parentElement;
  if (wrap) {
    wrap.classList.toggle('hidden', sel.classList.contains('hidden'));
  }
}

function positionPortal(trigger) {
  const menu = ensurePortal();
  const rect = trigger.getBoundingClientRect();
  const vw = window.innerWidth;
  const vh = window.innerHeight;
  const margin = 12;
  const gap = 6;

  menu.style.minWidth = `${Math.max(Math.round(rect.width), 156)}px`;
  menu.style.maxWidth = `${Math.max(220, vw - margin * 2)}px`;
  menu.style.left = '0px';
  menu.style.top = '0px';
  menu.classList.remove('hidden');

  const mRect = menu.getBoundingClientRect();
  const spaceBelow = vh - rect.bottom - margin;
  const spaceAbove = rect.top - margin;
  const flipUp = spaceBelow < Math.min(mRect.height + gap, 220) && spaceAbove > spaceBelow;

  const maxH = Math.max(120, Math.min(280, (flipUp ? spaceAbove : spaceBelow) - gap));
  menu.style.maxHeight = `${Math.round(maxH)}px`;

  const finalH = Math.min(mRect.height, maxH);
  const top = flipUp ? Math.max(margin, rect.top - finalH - gap) : Math.min(vh - finalH - margin, rect.bottom + gap);

  const isRtl = document.documentElement.dir === 'rtl';
  let left = isRtl ? rect.right - mRect.width : rect.left;
  left = Math.max(margin, Math.min(left, vw - mRect.width - margin));

  menu.style.top = `${Math.round(top)}px`;
  menu.style.left = `${Math.round(left)}px`;
  menu.classList.toggle('cselect-flip-up', flipUp);
}

function closeMenu(returnFocus = false) {
  if (!activeState) return;
  const { wrap, trigger } = activeState;
  wrap.classList.remove('open');
  trigger.setAttribute('aria-expanded', 'false');
  if (portalMenu) {
    portalMenu.classList.add('hidden');
    portalMenu.innerHTML = '';
  }
  activeState = null;
  if (returnFocus) trigger.focus();
}

function setOptionFocus(idx) {
  if (!activeState || !portalMenu) return;
  const items = portalMenu.querySelectorAll('.cselect-opt:not([disabled])');
  if (!items.length) return;
  const clamped = ((idx % items.length) + items.length) % items.length;
  activeState.focusIdx = clamped;
  items.forEach((b, i) => b.classList.toggle('focused', i === clamped));
  items[clamped].scrollIntoView({ block: 'nearest' });
}

function selectOptionValue(sel, trigger, value) {
  const changed = sel.value !== value;
  const protoDesc = Object.getOwnPropertyDescriptor(HTMLSelectElement.prototype, 'value');
  if (protoDesc && protoDesc.set) protoDesc.set.call(sel, value);
  else sel.value = value;
  syncTrigger(sel, trigger);
  closeMenu(true);
  if (changed) {
    sel.dispatchEvent(new Event('input', { bubbles: true }));
    sel.dispatchEvent(new Event('change', { bubbles: true }));
  }
}

function openMenu(sel, wrap, trigger) {
  if (sel.disabled) return;
  if (activeState && activeState.sel === sel) {
    closeMenu(false);
    return;
  }
  closeMenu(false);

  const menu = ensurePortal();
  menu.innerHTML = '';

  const opts = Array.from(sel.options);
  let selectedVisualIdx = 0;
  let enabledIdx = 0;

  opts.forEach((opt) => {
    const btn = document.createElement('button');
    btn.type = 'button';
    btn.className = 'cselect-opt';
    btn.setAttribute('role', 'option');
    btn.dataset.value = opt.value;
    const isSelected = opt.selected || opt.value === sel.value;
    btn.setAttribute('aria-selected', String(isSelected));
    if (isSelected) btn.classList.add('selected');
    if (opt.disabled) btn.disabled = true;

    const textSpan = document.createElement('span');
    textSpan.className = 'cselect-opt-text';
    textSpan.textContent = opt.textContent.trim();
    btn.appendChild(textSpan);

    if (isSelected) {
      const checkWrap = document.createElement('span');
      checkWrap.innerHTML = CHECK_SVG;
      btn.appendChild(checkWrap.firstElementChild);
      if (!opt.disabled) selectedVisualIdx = enabledIdx;
    }
    if (!opt.disabled) enabledIdx++;

    btn.addEventListener('click', (e) => {
      e.stopPropagation();
      selectOptionValue(sel, trigger, opt.value);
    });
    btn.addEventListener('mouseenter', () => {
      const enabled = Array.from(menu.querySelectorAll('.cselect-opt:not([disabled])'));
      const idx = enabled.indexOf(btn);
      if (idx >= 0 && activeState) {
        activeState.focusIdx = idx;
        enabled.forEach((b, i) => b.classList.toggle('focused', i === idx));
      }
    });

    menu.appendChild(btn);
  });

  wrap.classList.add('open');
  trigger.setAttribute('aria-expanded', 'true');
  activeState = { sel, wrap, trigger, focusIdx: selectedVisualIdx };
  positionPortal(trigger);
  setOptionFocus(selectedVisualIdx);
}

function enhanceSelect(sel) {
  if (!sel || sel.tagName !== 'SELECT') return;
  if (sel.multiple || sel.size > 1) return;
  if (sel.hasAttribute(ENHANCED_ATTR)) return;
  if (!sel.classList.contains('select')) return;

  sel.setAttribute(ENHANCED_ATTR, '1');

  const wrap = document.createElement('div');
  wrap.className = 'cselect';

  // Preserve inline layout traits (width:auto, flex, margins, compact font sizing)
  const rawStyle = sel.getAttribute('style') || '';
  if (/width\s*:\s*auto/i.test(rawStyle)) {
    wrap.classList.add('cselect-auto');
  }
  if (/font-size\s*:\s*12(?:\.5)?px/i.test(rawStyle) || /padding\s*:\s*[45]px/i.test(rawStyle)) {
    wrap.classList.add('cselect-compact');
  }
  if (sel.style.marginBottom) wrap.style.marginBottom = sel.style.marginBottom;
  if (sel.style.marginTop) wrap.style.marginTop = sel.style.marginTop;
  if (sel.style.flex) wrap.style.flex = sel.style.flex;
  if (sel.style.minWidth) wrap.style.minWidth = sel.style.minWidth;

  const trigger = document.createElement('button');
  trigger.type = 'button';
  trigger.className = 'cselect-trigger';
  trigger.setAttribute('aria-haspopup', 'listbox');
  trigger.setAttribute('aria-expanded', 'false');
  const ariaLabel = sel.getAttribute('aria-label');
  if (ariaLabel) trigger.setAttribute('aria-label', ariaLabel);

  trigger.innerHTML = `<span class="cselect-label"></span>${CHEVRON_SVG}`;

  // Insert wrapper in place of select
  sel.parentNode.insertBefore(wrap, sel);
  sel.classList.add('cselect-native');
  sel.tabIndex = -1;
  wrap.appendChild(sel);
  wrap.appendChild(trigger);

  syncTrigger(sel, trigger);

  // Clicking <label for="sel.id"> focuses sel -> forward cleanly to trigger
  sel.addEventListener('focus', () => {
    trigger.focus();
  });

  // Sync trigger whenever native value changes via user/script/events
  sel.addEventListener('change', () => syncTrigger(sel, trigger));
  sel.addEventListener('input', () => syncTrigger(sel, trigger));

  // Intercept programmatic `sel.value = '...'` & `sel.selectedIndex = ...`
  const valDesc = Object.getOwnPropertyDescriptor(HTMLSelectElement.prototype, 'value');
  if (valDesc && valDesc.get && valDesc.set) {
    Object.defineProperty(sel, 'value', {
      configurable: true,
      get() {
        return valDesc.get.call(this);
      },
      set(v) {
        valDesc.set.call(this, v);
        syncTrigger(sel, trigger);
      },
    });
  }
  const idxDesc = Object.getOwnPropertyDescriptor(HTMLSelectElement.prototype, 'selectedIndex');
  if (idxDesc && idxDesc.get && idxDesc.set) {
    Object.defineProperty(sel, 'selectedIndex', {
      configurable: true,
      get() {
        return idxDesc.get.call(this);
      },
      set(v) {
        idxDesc.set.call(this, v);
        syncTrigger(sel, trigger);
      },
    });
  }

  // Watch dynamic <option> mutations (e.g. Unit Converter categories, i18n translations)
  const optObs = new MutationObserver(() => syncTrigger(sel, trigger));
  optObs.observe(sel, { childList: true, subtree: true, characterData: true, attributes: true, attributeFilter: ['disabled', 'class'] });

  trigger.addEventListener('click', (e) => {
    e.stopPropagation();
    openMenu(sel, wrap, trigger);
  });

  trigger.addEventListener('keydown', (e) => {
    if (e.key === 'ArrowDown' || e.key === 'ArrowUp' || e.key === 'Enter' || e.key === ' ') {
      e.preventDefault();
      if (!activeState || activeState.sel !== sel) {
        openMenu(sel, wrap, trigger);
      } else if (e.key === 'ArrowDown') {
        setOptionFocus(activeState.focusIdx + 1);
      } else if (e.key === 'ArrowUp') {
        setOptionFocus(activeState.focusIdx - 1);
      } else if (e.key === 'Enter' || e.key === ' ') {
        const items = portalMenu.querySelectorAll('.cselect-opt:not([disabled])');
        const chosen = items[activeState.focusIdx];
        if (chosen) selectOptionValue(sel, trigger, chosen.dataset.value);
      }
    } else if (e.key === 'Home' && activeState && activeState.sel === sel) {
      e.preventDefault();
      setOptionFocus(0);
    } else if (e.key === 'End' && activeState && activeState.sel === sel) {
      e.preventDefault();
      const items = portalMenu.querySelectorAll('.cselect-opt:not([disabled])');
      setOptionFocus(items.length - 1);
    } else if (e.key === 'Escape' && activeState) {
      e.preventDefault();
      closeMenu(true);
    } else if (e.key === 'Tab' && activeState) {
      closeMenu(false);
    } else if (e.key.length === 1 && !e.ctrlKey && !e.metaKey && !e.altKey) {
      typeBuffer += e.key.toLowerCase();
      clearTimeout(typeTimer);
      typeTimer = setTimeout(() => (typeBuffer = ''), 650);
      if (activeState && activeState.sel === sel && portalMenu) {
        const items = Array.from(portalMenu.querySelectorAll('.cselect-opt:not([disabled])'));
        const matchIdx = items.findIndex((b) => b.textContent.trim().toLowerCase().startsWith(typeBuffer));
        if (matchIdx >= 0) setOptionFocus(matchIdx);
      }
    }
  });
}

function scanSelects(root = document) {
  if (!root || !root.querySelectorAll) return;
  root.querySelectorAll('select.select').forEach(enhanceSelect);
}

export function initCustomSelects() {
  ensurePortal();
  scanSelects(document);

  // Enhance any dynamically mounted selects (Wave 1-5 pro hosts, etc.)
  const domObs = new MutationObserver((mutations) => {
    for (const m of mutations) {
      for (const node of m.addedNodes) {
        if (node.nodeType !== 1) continue;
        if (node.tagName === 'SELECT') enhanceSelect(node);
        else if (node.querySelectorAll) scanSelects(node);
      }
    }
  });
  domObs.observe(document.body, { childList: true, subtree: true });

  document.addEventListener('click', (e) => {
    if (!activeState) return;
    if (portalMenu && portalMenu.contains(e.target)) return;
    if (activeState.wrap.contains(e.target)) return;
    closeMenu(false);
  });

  document.addEventListener('keydown', (e) => {
    if (e.key === 'Escape' && activeState) closeMenu(true);
  });

  window.addEventListener('resize', () => {
    if (activeState) positionPortal(activeState.trigger);
  });

  window.addEventListener(
    'scroll',
    (e) => {
      if (!activeState) return;
      if (portalMenu && (e.target === portalMenu || portalMenu.contains(e.target))) return;
      closeMenu(false);
    },
    true
  );

  window.addEventListener('sac-norad:route', () => closeMenu(false));
  window.addEventListener('sac-norad:lang', () => {
    document.querySelectorAll(`select[${ENHANCED_ATTR}]`).forEach((sel) => {
      const trigger = sel.parentElement?.querySelector('.cselect-trigger');
      if (trigger) syncTrigger(sel, trigger);
    });
  });
}
