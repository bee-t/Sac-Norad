// Global Cross-Studio Universal Clipboard for Sac-Norad
// - 100% Browser-Local (IndexedDB + BroadcastChannel live multi-tab sync)
// - Accessible from any of the 17 studios via Navbar button or Ctrl+Shift+V (Cmd+Shift+V)
// - Supports text, code, links, JSON, and pasted/dropped images
// - Cross-Device Beam via Zero-Server QR Code + URL #fragment (deviceHandoff.js)

import { showToast, trackEvent } from './utils.js';
import { openDeviceHandoff } from './deviceHandoff.js?v=125';
import { handoffFile } from './handoff.js';

const DB_NAME = 'sac-norad-clipboard-v1';
const STORE_NAME = 'clips';
const FALLBACK_KEY = 'sn_universal_clipboard_v1';
const CHANNEL_NAME = 'sac-norad-clipboard-sync';
const MAX_ITEMS = 60;

let dbPromise = null;
let bc = null;
let drawerEl = null;
let navBtnEl = null;
let navBadgeEl = null;
let navRouter = null;
let clips = [];
let activeFilter = 'all'; // 'all' | 'pinned' | 'text' | 'image'
let searchQuery = '';
let isOpen = false;
const objectUrls = new Map();

function uid() {
  return `c_${Date.now().toString(36)}_${Math.random().toString(36).slice(2, 7)}`;
}

function openDb() {
  if (dbPromise) return dbPromise;
  dbPromise = new Promise((resolve, reject) => {
    if (typeof indexedDB === 'undefined') {
      reject(new Error('IndexedDB unavailable'));
      return;
    }
    const req = indexedDB.open(DB_NAME, 1);
    req.onupgradeneeded = () => {
      const db = req.result;
      if (!db.objectStoreNames.contains(STORE_NAME)) {
        db.createObjectStore(STORE_NAME, { keyPath: 'id' });
      }
    };
    req.onsuccess = () => resolve(req.result);
    req.onerror = () => reject(req.error || new Error('IndexedDB open failed'));
  });
  return dbPromise;
}

async function loadAllClips() {
  try {
    const db = await openDb();
    return await new Promise((resolve, reject) => {
      const tx = db.transaction(STORE_NAME, 'readonly');
      const req = tx.objectStore(STORE_NAME).getAll();
      req.onsuccess = () => resolve(Array.isArray(req.result) ? req.result : []);
      req.onerror = () => reject(req.error);
    });
  } catch {
    try {
      const raw = localStorage.getItem(FALLBACK_KEY);
      return raw ? JSON.parse(raw) : [];
    } catch {
      return [];
    }
  }
}

async function saveClipRecord(record) {
  try {
    const db = await openDb();
    await new Promise((resolve, reject) => {
      const tx = db.transaction(STORE_NAME, 'readwrite');
      tx.objectStore(STORE_NAME).put(record);
      tx.oncomplete = () => resolve();
      tx.onerror = () => reject(tx.error);
    });
  } catch {
    if (record.kind === 'text') {
      try {
        const list = clips.filter((c) => c.kind === 'text').slice(0, 30);
        localStorage.setItem(FALLBACK_KEY, JSON.stringify(list));
      } catch {
        // ignore storage quota errors
      }
    }
  }
}

async function deleteClipRecord(id) {
  try {
    const db = await openDb();
    await new Promise((resolve, reject) => {
      const tx = db.transaction(STORE_NAME, 'readwrite');
      tx.objectStore(STORE_NAME).delete(id);
      tx.oncomplete = () => resolve();
      tx.onerror = () => reject(tx.error);
    });
  } catch {
    try {
      const list = clips.filter((c) => c.kind === 'text' && c.id !== id).slice(0, 30);
      localStorage.setItem(FALLBACK_KEY, JSON.stringify(list));
    } catch {
      // ignore
    }
  }
}

function classifyText(text) {
  const t = String(text || '').trim();
  if (/^https?:\/\/\S+$/i.test(t)) return 'Link';
  if ((t.startsWith('{') && t.endsWith('}')) || (t.startsWith('[') && t.endsWith(']'))) {
    try {
      JSON.parse(t);
      return 'JSON';
    } catch {
      // not JSON
    }
  }
  if (
    /\b(function|const|let|import|export|interface|class|def |SELECT |#include|return |=>)\b/.test(t) ||
    /[{};]\s*\n/.test(t)
  ) {
    return 'Code';
  }
  return 'Text';
}

function formatRelTime(ts) {
  const sec = Math.max(0, Math.round((Date.now() - ts) / 1000));
  if (sec < 15) return 'Just now';
  if (sec < 60) return `${sec}s ago`;
  const min = Math.round(sec / 60);
  if (min < 60) return `${min}m ago`;
  const hr = Math.round(min / 60);
  if (hr < 24) return `${hr}h ago`;
  return `${Math.round(hr / 24)}d ago`;
}

function sortClips(list) {
  return [...list].sort((a, b) => {
    if (Boolean(a.pinned) !== Boolean(b.pinned)) return a.pinned ? -1 : 1;
    return (b.updatedAt || b.createdAt || 0) - (a.updatedAt || a.createdAt || 0);
  });
}

function notifyTabs() {
  try {
    bc?.postMessage({ type: 'refresh' });
  } catch {
    // ignore
  }
}

function updateBadge() {
  if (!navBadgeEl) return;
  const count = clips.length;
  navBadgeEl.textContent = count > 99 ? '99+' : String(count);
  navBadgeEl.classList.toggle('hidden', count === 0);
}

async function pruneOverflow() {
  if (clips.length <= MAX_ITEMS) return;
  const unpinned = clips
    .filter((c) => !c.pinned)
    .sort((a, b) => (a.createdAt || 0) - (b.createdAt || 0));
  while (clips.length > MAX_ITEMS && unpinned.length) {
    const oldest = unpinned.shift();
    clips = clips.filter((c) => c.id !== oldest.id);
    if (objectUrls.has(oldest.id)) {
      URL.revokeObjectURL(objectUrls.get(oldest.id));
      objectUrls.delete(oldest.id);
    }
    await deleteClipRecord(oldest.id);
  }
}

export async function addTextClip(rawText, opts = {}) {
  const text = String(rawText || '');
  if (!text.trim()) return null;
  const now = Date.now();
  // Deduplicate exact text match by bumping it to the top
  const existing = clips.find((c) => c.kind === 'text' && c.text === text);
  if (existing) {
    existing.updatedAt = now;
    if (opts.pinned) existing.pinned = true;
    clips = sortClips(clips);
    updateBadge();
    renderClips();
    await saveClipRecord(existing);
    notifyTabs();
    return existing;
  }

  const record = {
    id: uid(),
    kind: 'text',
    tag: classifyText(text),
    text,
    pinned: Boolean(opts.pinned),
    createdAt: now,
    updatedAt: now,
  };
  clips.unshift(record);
  clips = sortClips(clips);
  updateBadge();
  renderClips();
  await saveClipRecord(record);
  await pruneOverflow();
  updateBadge();
  notifyTabs();
  if (!opts.silent) trackEvent('universal_clip_add', { kind: 'text', tag: record.tag });
  return record;
}

export async function addImageClip(blob, name = 'pasted-image.png', opts = {}) {
  if (!blob || !(blob instanceof Blob)) return null;
  const now = Date.now();
  const record = {
    id: uid(),
    kind: 'image',
    tag: 'Image',
    name: name || 'pasted-image.png',
    mime: blob.type || 'image/png',
    size: blob.size,
    blob,
    pinned: Boolean(opts.pinned),
    createdAt: now,
    updatedAt: now,
  };
  clips.unshift(record);
  clips = sortClips(clips);
  await saveClipRecord(record);
  await pruneOverflow();
  updateBadge();
  renderClips();
  notifyTabs();
  if (!opts.silent) trackEvent('universal_clip_add', { kind: 'image' });
  return record;
}

async function copyClipToOs(clip) {
  try {
    if (clip.kind === 'text') {
      await navigator.clipboard.writeText(clip.text);
      showToast('Copied clip to clipboard');
      return;
    }
    if (clip.kind === 'image' && clip.blob && typeof window.ClipboardItem === 'function') {
      const pngBlob = clip.blob.type === 'image/png' ? clip.blob : await convertBlobToPng(clip.blob);
      await navigator.clipboard.write([new window.ClipboardItem({ 'image/png': pngBlob })]);
      showToast('Copied image to clipboard');
      return;
    }
    showToast('Clipboard image copy unavailable in this browser');
  } catch {
    showToast('Clipboard access blocked — click the clip to copy manually');
  }
}

function convertBlobToPng(blob) {
  return new Promise((resolve, reject) => {
    const url = URL.createObjectURL(blob);
    const img = new Image();
    img.onload = () => {
      URL.revokeObjectURL(url);
      const c = document.createElement('canvas');
      c.width = img.naturalWidth || img.width;
      c.height = img.naturalHeight || img.height;
      c.getContext('2d').drawImage(img, 0, 0);
      c.toBlob((b) => (b ? resolve(b) : reject(new Error('PNG encode failed'))), 'image/png');
    };
    img.onerror = () => {
      URL.revokeObjectURL(url);
      reject(new Error('Image decode failed'));
    };
    img.src = url;
  });
}

function beamClipsToDevice(list, label = 'Clipboard') {
  const textItems = list
    .filter((c) => c.kind === 'text' && c.text)
    .slice(0, 25)
    .map((c) => ({ x: c.text, p: c.pinned ? 1 : 0 }));
  if (!textItems.length) {
    showToast('Add at least one text or code clip to send across devices');
    return;
  }
  const skippedImages = list.filter((c) => c.kind === 'image').length;
  const note =
    skippedImages > 0
      ? `${skippedImages} local image${skippedImages > 1 ? 's' : ''} stayed on this device (QR links carry text & code clips).`
      : '';
  const currentHash = window.location.hash && window.location.hash !== '#' ? window.location.hash : '#overview';
  openDeviceHandoff({
    kind: 'clip',
    label,
    routeHash: currentHash,
    payload: { items: textItems },
    note,
  });
}

async function sendClipToStudio(clip) {
  if (clip.kind === 'image' && clip.blob) {
    const file = new File([clip.blob], clip.name || 'clipboard-image.png', {
      type: clip.mime || clip.blob.type || 'image/png',
    });
    closeDrawer();
    await handoffFile('image-optimizer', file, 'universal-clipboard');
    return;
  }
  if (clip.kind === 'text') {
    closeDrawer();
    if (typeof navRouter === 'function') navRouter('dev-studio', true, 'play');
    setTimeout(() => {
      window.dispatchEvent(new CustomEvent('sac-norad:send-to-playground', { detail: { text: clip.text } }));
    }, 80);
  }
}

async function pasteFromSystemClipboard() {
  try {
    if (navigator.clipboard && typeof navigator.clipboard.read === 'function') {
      const items = await navigator.clipboard.read();
      let added = 0;
      for (const item of items) {
        const imgType = item.types.find((t) => t.startsWith('image/'));
        if (imgType) {
          const blob = await item.getType(imgType);
          await addImageClip(blob, `clip-${Date.now().toString(36)}.png`);
          added += 1;
          continue;
        }
        if (item.types.includes('text/plain')) {
          const blob = await item.getType('text/plain');
          const txt = await blob.text();
          if (txt.trim()) {
            await addTextClip(txt);
            added += 1;
          }
        }
      }
      if (added) {
        showToast(`Saved ${added} item${added > 1 ? 's' : ''} from clipboard`);
        return;
      }
    }
    if (navigator.clipboard && typeof navigator.clipboard.readText === 'function') {
      const txt = await navigator.clipboard.readText();
      if (txt && txt.trim()) {
        await addTextClip(txt);
        showToast('Saved from clipboard');
        return;
      }
    }
    showToast('Clipboard is empty — press Ctrl+V inside the paste box');
  } catch {
    showToast('Press Ctrl+V in the paste box below to capture text or images');
    drawerEl?.querySelector('#sn-clip-input')?.focus();
  }
}

function getClipImageUrl(clip) {
  if (objectUrls.has(clip.id)) return objectUrls.get(clip.id);
  if (clip.blob instanceof Blob) {
    const url = URL.createObjectURL(clip.blob);
    objectUrls.set(clip.id, url);
    return url;
  }
  return '';
}

function renderClips() {
  if (!drawerEl) return;
  const listEl = drawerEl.querySelector('#sn-clip-list');
  const countEl = drawerEl.querySelector('#sn-clip-count');
  if (!listEl) return;

  const q = searchQuery.trim().toLowerCase();
  const filtered = clips.filter((c) => {
    if (activeFilter === 'pinned' && !c.pinned) return false;
    if (activeFilter === 'text' && c.kind !== 'text') return false;
    if (activeFilter === 'image' && c.kind !== 'image') return false;
    if (q) {
      const hay = c.kind === 'text' ? `${c.tag} ${c.text}` : `${c.tag} ${c.name || ''}`;
      if (!hay.toLowerCase().includes(q)) return false;
    }
    return true;
  });

  if (countEl) {
    countEl.textContent = `${clips.length} ${clips.length === 1 ? 'clip' : 'clips'}`;
  }

  listEl.innerHTML = '';
  if (!filtered.length) {
    const empty = document.createElement('div');
    empty.className = 'sn-clip-empty';
    empty.innerHTML = clips.length
      ? 'No clips match this filter.'
      : '<strong>Nothing clipped yet.</strong><span>Paste text, code, links, or screenshots here (Ctrl+V) — available across all 17 studios and beamable to your phone via QR.</span>';
    listEl.appendChild(empty);
    return;
  }

  filtered.forEach((clip) => {
    const card = document.createElement('div');
    card.className = 'sn-clip-card' + (clip.pinned ? ' pinned' : '');

    const head = document.createElement('div');
    head.className = 'sn-clip-card-head';

    const meta = document.createElement('div');
    meta.className = 'sn-clip-meta';
    const badge = document.createElement('span');
    badge.className = `sn-clip-tag sn-clip-tag-${(clip.tag || 'text').toLowerCase()}`;
    badge.textContent = clip.tag || 'Text';
    const time = document.createElement('span');
    time.className = 'sn-clip-time';
    time.textContent = formatRelTime(clip.updatedAt || clip.createdAt || Date.now());
    meta.appendChild(badge);
    meta.appendChild(time);

    const actions = document.createElement('div');
    actions.className = 'sn-clip-card-actions';

    const copyBtn = document.createElement('button');
    copyBtn.type = 'button';
    copyBtn.className = 'sn-clip-act-btn sn-clip-act-primary';
    copyBtn.textContent = 'Copy';
    copyBtn.title = 'Copy to system clipboard';
    copyBtn.addEventListener('click', async () => {
      await copyClipToOs(clip);
      copyBtn.textContent = '✓';
      setTimeout(() => { copyBtn.textContent = 'Copy'; }, 1200);
    });

    const pinBtn = document.createElement('button');
    pinBtn.type = 'button';
    pinBtn.className = 'sn-clip-act-btn' + (clip.pinned ? ' active' : '');
    pinBtn.textContent = clip.pinned ? '★' : '☆';
    pinBtn.title = clip.pinned ? 'Unpin clip' : 'Pin clip to top';
    pinBtn.addEventListener('click', async () => {
      clip.pinned = !clip.pinned;
      await saveClipRecord(clip);
      clips = sortClips(clips);
      renderClips();
      notifyTabs();
    });

    const studioBtn = document.createElement('button');
    studioBtn.type = 'button';
    studioBtn.className = 'sn-clip-act-btn';
    studioBtn.textContent = clip.kind === 'image' ? 'Image Studio' : 'Playground';
    studioBtn.title = clip.kind === 'image' ? 'Open image in Image Studio' : 'Send snippet to Playground';
    studioBtn.addEventListener('click', () => sendClipToStudio(clip));

    actions.appendChild(copyBtn);
    actions.appendChild(pinBtn);
    if (clip.kind === 'text') {
      const beamBtn = document.createElement('button');
      beamBtn.type = 'button';
      beamBtn.className = 'sn-clip-act-btn';
      beamBtn.textContent = '📱';
      beamBtn.title = 'Send this clip to another device (QR / Private Link)';
      beamBtn.addEventListener('click', () => beamClipsToDevice([clip], 'Clip'));
      actions.appendChild(beamBtn);
    }
    actions.appendChild(studioBtn);

    const delBtn = document.createElement('button');
    delBtn.type = 'button';
    delBtn.className = 'sn-clip-act-btn sn-clip-act-danger';
    delBtn.textContent = '×';
    delBtn.title = 'Delete clip';
    delBtn.setAttribute('aria-label', 'Delete clip');
    delBtn.addEventListener('click', async () => {
      clips = clips.filter((c) => c.id !== clip.id);
      if (objectUrls.has(clip.id)) {
        URL.revokeObjectURL(objectUrls.get(clip.id));
        objectUrls.delete(clip.id);
      }
      await deleteClipRecord(clip.id);
      updateBadge();
      renderClips();
      notifyTabs();
    });
    actions.appendChild(delBtn);

    head.appendChild(meta);
    head.appendChild(actions);
    card.appendChild(head);

    if (clip.kind === 'image') {
      const imgWrap = document.createElement('div');
      imgWrap.className = 'sn-clip-img-wrap';
      const img = document.createElement('img');
      img.src = getClipImageUrl(clip);
      img.alt = clip.name || 'Clipped image';
      img.loading = 'lazy';
      imgWrap.appendChild(img);
      card.appendChild(imgWrap);
    } else {
      const body = document.createElement('pre');
      body.className = 'sn-clip-body' + (clip.tag === 'Code' || clip.tag === 'JSON' ? ' is-code' : '');
      const preview = clip.text.length > 420 ? `${clip.text.slice(0, 420)}…` : clip.text;
      body.textContent = preview;
      body.title = 'Click to copy';
      body.addEventListener('click', () => copyClipToOs(clip));
      card.appendChild(body);
    }

    listEl.appendChild(card);
  });
}

function ensureDrawer() {
  if (drawerEl) return drawerEl;
  drawerEl = document.createElement('aside');
  drawerEl.id = 'sn-clipboard-drawer';
  drawerEl.className = 'sn-clip-drawer hidden';
  drawerEl.setAttribute('role', 'dialog');
  drawerEl.setAttribute('aria-label', 'Universal Clipboard');
  drawerEl.innerHTML = `
    <div class="sn-clip-head">
      <div>
        <div class="sn-clip-title-row">
          <h3>Universal Clipboard</h3>
          <span id="sn-clip-count" class="sn-clip-count">0 clips</span>
        </div>
        <p class="sn-clip-sub">Shared across all 17 studios · 100% local · QR beam to any device</p>
      </div>
      <button type="button" id="sn-clip-close" class="icon-btn" aria-label="Close Universal Clipboard">✕</button>
    </div>

    <div class="sn-clip-composer">
      <textarea id="sn-clip-input" class="sn-clip-input" rows="2" placeholder="Paste text, code, links, or screenshots (Ctrl+V) — or type a quick note…"></textarea>
      <div class="sn-clip-composer-row">
        <button type="button" id="sn-clip-save" class="btn btn-primary btn-sm">Save Clip</button>
        <button type="button" id="sn-clip-read-os" class="btn btn-secondary btn-sm" title="Import from system clipboard">Paste OS</button>
        <button type="button" id="sn-clip-beam-all" class="btn btn-secondary btn-sm" title="Beam clips to phone or another laptop (QR / Private Link)">📱 Sync to Device</button>
      </div>
    </div>

    <div class="sn-clip-toolbar">
      <input type="search" id="sn-clip-search" class="sn-clip-search" placeholder="Filter clips…" aria-label="Filter clips" />
      <div class="sn-clip-filters" role="tablist" aria-label="Filter clips">
        <button type="button" class="sn-clip-filter active" data-clip-filter="all">All</button>
        <button type="button" class="sn-clip-filter" data-clip-filter="pinned">Pinned</button>
        <button type="button" class="sn-clip-filter" data-clip-filter="text">Text</button>
        <button type="button" class="sn-clip-filter" data-clip-filter="image">Images</button>
      </div>
    </div>

    <div id="sn-clip-list" class="sn-clip-list"></div>

    <div class="sn-clip-foot">
      <span class="sn-clip-shortcut-hint">Ctrl+Shift+V anywhere</span>
      <button type="button" id="sn-clip-clear-unpinned" class="btn btn-ghost btn-sm">Clear unpinned</button>
    </div>
  `;
  document.body.appendChild(drawerEl);

  const input = drawerEl.querySelector('#sn-clip-input');
  const saveBtn = drawerEl.querySelector('#sn-clip-save');
  const readOsBtn = drawerEl.querySelector('#sn-clip-read-os');
  const beamAllBtn = drawerEl.querySelector('#sn-clip-beam-all');
  const closeBtn = drawerEl.querySelector('#sn-clip-close');
  const searchEl = drawerEl.querySelector('#sn-clip-search');
  const clearBtn = drawerEl.querySelector('#sn-clip-clear-unpinned');

  const commitInput = async () => {
    const val = input.value;
    if (!val.trim()) return;
    await addTextClip(val);
    input.value = '';
  };

  saveBtn.addEventListener('click', commitInput);
  input.addEventListener('keydown', (e) => {
    if ((e.ctrlKey || e.metaKey) && e.key === 'Enter') {
      e.preventDefault();
      commitInput();
    }
  });
  readOsBtn.addEventListener('click', pasteFromSystemClipboard);
  beamAllBtn.addEventListener('click', () => beamClipsToDevice(clips, 'Clipboard'));
  closeBtn.addEventListener('click', closeDrawer);

  searchEl.addEventListener('input', () => {
    searchQuery = searchEl.value;
    renderClips();
  });

  drawerEl.querySelectorAll('.sn-clip-filter').forEach((btn) => {
    btn.addEventListener('click', () => {
      activeFilter = btn.dataset.clipFilter || 'all';
      drawerEl.querySelectorAll('.sn-clip-filter').forEach((b) => b.classList.toggle('active', b === btn));
      renderClips();
    });
  });

  clearBtn.addEventListener('click', async () => {
    const toRemove = clips.filter((c) => !c.pinned);
    if (!toRemove.length) {
      showToast('No unpinned clips to clear');
      return;
    }
    clips = clips.filter((c) => c.pinned);
    for (const c of toRemove) {
      if (objectUrls.has(c.id)) {
        URL.revokeObjectURL(objectUrls.get(c.id));
        objectUrls.delete(c.id);
      }
      await deleteClipRecord(c.id);
    }
    updateBadge();
    renderClips();
    notifyTabs();
    showToast(`Cleared ${toRemove.length} unpinned clip${toRemove.length > 1 ? 's' : ''}`);
  });

  // Allow dropping images or text files straight onto the drawer
  drawerEl.addEventListener('dragover', (e) => {
    e.preventDefault();
    drawerEl.classList.add('drag-over');
  });
  drawerEl.addEventListener('dragleave', () => drawerEl.classList.remove('drag-over'));
  drawerEl.addEventListener('drop', async (e) => {
    e.preventDefault();
    drawerEl.classList.remove('drag-over');
    const files = Array.from(e.dataTransfer?.files || []);
    let added = 0;
    for (const f of files) {
      if (f.type.startsWith('image/')) {
        await addImageClip(f, f.name);
        added += 1;
      } else if (f.size < 250000) {
        const txt = await f.text();
        if (txt.trim()) {
          await addTextClip(txt);
          added += 1;
        }
      }
    }
    const droppedText = e.dataTransfer?.getData('text/plain');
    if (!files.length && droppedText && droppedText.trim()) {
      await addTextClip(droppedText);
      added += 1;
    }
    if (added) showToast(`Saved ${added} item${added > 1 ? 's' : ''} to Universal Clipboard`);
  });

  return drawerEl;
}

export function openDrawer() {
  const el = ensureDrawer();
  isOpen = true;
  el.classList.remove('hidden');
  navBtnEl?.classList.add('active');
  navBtnEl?.setAttribute('aria-expanded', 'true');
  renderClips();
  requestAnimationFrame(() => el.querySelector('#sn-clip-input')?.focus());
}

export function closeDrawer() {
  if (!drawerEl) return;
  isOpen = false;
  drawerEl.classList.add('hidden');
  navBtnEl?.classList.remove('active');
  navBtnEl?.setAttribute('aria-expanded', 'false');
}

export function toggleDrawer() {
  if (isOpen) closeDrawer();
  else openDrawer();
}

export async function initUniversalClipboard(navigate) {
  navRouter = navigate;
  navBtnEl = document.getElementById('clipboard-toggle-btn');
  navBadgeEl = document.getElementById('clipboard-nav-badge');

  if (navBtnEl) {
    navBtnEl.addEventListener('click', (e) => {
      e.stopPropagation();
      toggleDrawer();
    });
  }

  clips = sortClips(await loadAllClips());
  updateBadge();

  if (typeof BroadcastChannel === 'function') {
    bc = new BroadcastChannel(CHANNEL_NAME);
    bc.onmessage = async (ev) => {
      if (ev.data?.type === 'refresh') {
        clips = sortClips(await loadAllClips());
        updateBadge();
        if (isOpen) renderClips();
      }
    };
  }

  // Capture Ctrl+V text or screenshots directly while drawer is open
  document.addEventListener('paste', async (e) => {
    if (!isOpen) return;
    const dt = e.clipboardData;
    if (!dt) return;
    const imgItem = Array.from(dt.items || []).find((i) => i.type.startsWith('image/'));
    if (imgItem) {
      e.preventDefault();
      const file = imgItem.getAsFile();
      if (file) {
        await addImageClip(file, `screenshot-${Date.now().toString(36)}.png`);
        showToast('Image saved to Universal Clipboard');
      }
      return;
    }
    const target = e.target;
    const inSearch = target && target.id === 'sn-clip-search';
    const inInput = target && target.id === 'sn-clip-input';
    if (!inSearch && !inInput) {
      const txt = dt.getData('text/plain');
      if (txt && txt.trim()) {
        e.preventDefault();
        await addTextClip(txt);
        showToast('Saved to Universal Clipboard');
      }
    }
  });

  // Global Ctrl+Shift+V (or Cmd+Shift+V) toggle + Esc close
  document.addEventListener('keydown', (e) => {
    if ((e.ctrlKey || e.metaKey) && e.shiftKey && e.key.toLowerCase() === 'v') {
      e.preventDefault();
      toggleDrawer();
      return;
    }
    if (e.key === 'Escape' && isOpen) {
      e.stopPropagation();
      closeDrawer();
    }
  }, true);

  // Close drawer on outside click (ignoring device handoff modal so QR flow stays smooth)
  document.addEventListener('click', (e) => {
    if (!isOpen) return;
    if (e.target.closest('#sn-clipboard-drawer')) return;
    if (e.target.closest('#clipboard-toggle-btn')) return;
    if (e.target.closest('#sn-handoff-modal')) return;
    closeDrawer();
  });

  // Receive clips beamed from another device via QR / Private #fragment Link
  window.addEventListener('sac-norad:device-handoff', async (e) => {
    const p = e.detail;
    if (!p || p.t !== 'clip' || !Array.isArray(p.items)) return;
    let imported = 0;
    for (const item of p.items.slice().reverse()) {
      const txt = typeof item === 'string' ? item : item?.x;
      const pinned = Boolean(typeof item === 'object' && item?.p);
      if (txt && String(txt).trim()) {
        await addTextClip(String(txt), { pinned, silent: true });
        imported += 1;
      }
    }
    if (imported > 0) {
      openDrawer();
      showToast(`Imported ${imported} clip${imported > 1 ? 's' : ''} from another device`);
    }
  });
}
