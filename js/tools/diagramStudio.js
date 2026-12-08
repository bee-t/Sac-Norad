// Pure Browser-Local Diagram & Flowchart Studio for Sac-Norad (sac-norad.net)
// Zero external CDN dependencies — renders Flowchart (graph LR/TD), Sequence Diagrams
// & Mind Maps to crisp scalable SVG + 2x Retina PNG + 1-click LaTeX Figure handoff in <5ms.

import { downloadBlob, showToast, trackEvent } from '../utils.js';

const THEMES = {
  blue: {
    bg: '#ffffff',
    nodeFill: '#f0f7ff',
    nodeStroke: '#0071e3',
    accentFill: '#0071e3',
    accentText: '#ffffff',
    diamondFill: '#eef2ff',
    diamondStroke: '#4f46e5',
    text: '#1d1d1f',
    sub: '#6e6e73',
    edge: '#64748b',
    labelBg: '#ffffff',
    branches: ['#0071e3', '#5856d6', '#16a34a', '#ea580c', '#db2777', '#0891b2'],
  },
  emerald: {
    bg: '#ffffff',
    nodeFill: '#ecfdf5',
    nodeStroke: '#059669',
    accentFill: '#059669',
    accentText: '#ffffff',
    diamondFill: '#f0fdfa',
    diamondStroke: '#0d9488',
    text: '#1d1d1f',
    sub: '#52525b',
    edge: '#64748b',
    labelBg: '#ffffff',
    branches: ['#059669', '#0d9488', '#0284c7', '#65a30d', '#d97706', '#7c3aed'],
  },
  purple: {
    bg: '#ffffff',
    nodeFill: '#f5f3ff',
    nodeStroke: '#6d28d9',
    accentFill: '#6d28d9',
    accentText: '#ffffff',
    diamondFill: '#fdf2f8',
    diamondStroke: '#db2777',
    text: '#1d1d1f',
    sub: '#52525b',
    edge: '#64748b',
    labelBg: '#ffffff',
    branches: ['#6d28d9', '#db2777', '#2563eb', '#0891b2', '#ea580c', '#16a34a'],
  },
  mono: {
    bg: '#ffffff',
    nodeFill: '#f5f5f7',
    nodeStroke: '#1d1d1f',
    accentFill: '#1d1d1f',
    accentText: '#ffffff',
    diamondFill: '#ffffff',
    diamondStroke: '#1d1d1f',
    text: '#1d1d1f',
    sub: '#6e6e73',
    edge: '#3f3f46',
    labelBg: '#ffffff',
    branches: ['#1d1d1f', '#3f3f46', '#52525b', '#71717a', '#27272a', '#09090b'],
  },
};

export const DIAGRAM_TEMPLATES = {
  arch: `graph LR
  U((User Device)) --> B[Sac-Norad Browser App]
  B -->|Zero Uploads| W[(Local RAM & Web Crypto)]
  B --> P[PDF / OCR / LaTeX Engine]
  P --> O(Exported PDF / ZIP / PNG)`,

  flow: `graph TD
  S((Start)) --> I[Drop File Locally]
  I --> D{Sensitive Data?}
  D -->|Yes| R[Permanent Redact]
  D -->|No| C[Compress Under 2 MB]
  R --> V[AES-256 File Vault]
  C --> F((Ready to Share))
  V --> F`,

  seq: `sequenceDiagram
  participant User
  participant Browser
  participant WebCrypto
  User->>Browser: Drop bank-statement.pdf
  Browser->>WebCrypto: Derive PBKDF2-SHA256 Key
  WebCrypto-->>Browser: AES-256-GCM Ciphertext
  Browser-->>User: Download .sacvault (0 B Uploaded)`,

  mind: `mindmap
  Sac-Norad Local Studio
    Documents
      PDF Merge & Split
      Compress Under 2 MB
      Form Fill & Sign
    Academic & LaTeX
      Offline KaTeX IDE
      Word .docx to LaTeX
      TikZ & BibTeX
    Privacy & Security
      Permanent Redaction
      AES-256 File Vault
      Offline PWA`,
};

function escXml(s) {
  return String(s ?? '')
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;');
}

function parseNodeToken(raw) {
  const s = raw.trim();
  let m;
  if ((m = s.match(/^([a-zA-Z0-9_-]+)\(\((.+?)\)\)$/))) return { id: m[1], label: m[2].trim(), shape: 'circle' };
  if ((m = s.match(/^([a-zA-Z0-9_-]+)\[\((.+?)\)\]$/))) return { id: m[1], label: m[2].trim(), shape: 'db' };
  if ((m = s.match(/^([a-zA-Z0-9_-]+)\{(.+?)\}$/))) return { id: m[1], label: m[2].trim(), shape: 'diamond' };
  if ((m = s.match(/^([a-zA-Z0-9_-]+)\((.+?)\)$/))) return { id: m[1], label: m[2].trim(), shape: 'round' };
  if ((m = s.match(/^([a-zA-Z0-9_-]+)\[(.+?)\]$/))) return { id: m[1], label: m[2].trim(), shape: 'rect' };
  const id = s.replace(/[^a-zA-Z0-9_-]/g, '') || 'N';
  return { id, label: s, shape: 'rect' };
}

function renderFlowchartSvg(lines, pal) {
  const head = (lines[0] || '').trim().toUpperCase();
  const isLR = head.includes('LR') || head.includes('RL');
  const nodes = new Map();
  const edges = [];

  const ensureNode = (tok) => {
    const parsed = parseNodeToken(tok);
    const existing = nodes.get(parsed.id);
    if (!existing) {
      nodes.set(parsed.id, { ...parsed, inDeg: 0, out: [] });
    } else if (parsed.label !== parsed.id && existing.label === existing.id) {
      existing.label = parsed.label;
      existing.shape = parsed.shape;
    }
    return nodes.get(parsed.id);
  };

  for (let i = 1; i < lines.length; i++) {
    const ln = lines[i].trim();
    if (!ln || ln.startsWith('%%')) continue;
    const m = ln.match(/^(.+?)\s*(-->|==>|-\.->|---)\s*(?:\|([^|]+)\|\s*)?(.+)$/);
    if (m) {
      const a = ensureNode(m[1]);
      const b = ensureNode(m[4]);
      const style = m[2];
      const label = (m[3] || '').trim();
      edges.push({ from: a.id, to: b.id, style, label });
      a.out.push(b.id);
      b.inDeg++;
    } else if (/^[a-zA-Z0-9_-]+[\[\(\{]/.test(ln)) {
      ensureNode(ln);
    }
  }

  if (!nodes.size) {
    return { svg: '', kind: 'Flowchart', count: 0, error: 'Add nodes like A[Start] --> B[End]' };
  }

  // Assign topological layers via BFS
  const rank = new Map();
  const queue = [];
  for (const n of nodes.values()) {
    if (n.inDeg === 0) {
      rank.set(n.id, 0);
      queue.push(n.id);
    }
  }
  if (!queue.length) {
    const first = nodes.keys().next().value;
    rank.set(first, 0);
    queue.push(first);
  }
  let guard = 0;
  while (queue.length && guard++ < 500) {
    const cur = queue.shift();
    const curRank = rank.get(cur) || 0;
    const node = nodes.get(cur);
    for (const nxt of node.out) {
      const nextRank = curRank + 1;
      if (!rank.has(nxt) || (rank.get(nxt) < nextRank && nextRank < nodes.size)) {
        rank.set(nxt, nextRank);
        queue.push(nxt);
      }
    }
  }
  for (const n of nodes.values()) {
    if (!rank.has(n.id)) rank.set(n.id, 0);
  }

  const layers = new Map();
  for (const [id, r] of rank.entries()) {
    if (!layers.has(r)) layers.set(r, []);
    layers.get(r).push(nodes.get(id));
  }
  const sortedRanks = Array.from(layers.keys()).sort((a, b) => a - b);

  // Compute sizes
  for (const n of nodes.values()) {
    const charW = Math.max(110, Math.min(240, n.label.length * 8.4 + 36));
    if (n.shape === 'circle') {
      n.w = Math.max(92, Math.min(148, charW * 0.85));
      n.h = 54;
    } else if (n.shape === 'diamond') {
      n.w = Math.max(136, charW + 18);
      n.h = 68;
    } else {
      n.w = charW;
      n.h = 50;
    }
  }

  const pad = 42;
  const gapMain = isLR ? 92 : 68;
  const gapCross = isLR ? 40 : 48;

  // Position nodes
  let maxW = 0;
  let maxH = 0;
  const layerMeta = sortedRanks.map((r) => {
    const list = layers.get(r);
    const totalCross = list.reduce((acc, n) => acc + (isLR ? n.h : n.w), 0) + Math.max(0, list.length - 1) * gapCross;
    const maxThick = Math.max(...list.map((n) => (isLR ? n.w : n.h)));
    return { r, list, totalCross, maxThick };
  });
  const globalCross = Math.max(...layerMeta.map((l) => l.totalCross), 240);

  let cursorMain = pad;
  for (const lm of layerMeta) {
    let cursorCross = pad + (globalCross - lm.totalCross) / 2;
    for (const n of lm.list) {
      if (isLR) {
        n.x = cursorMain + (lm.maxThick - n.w) / 2;
        n.y = cursorCross;
        cursorCross += n.h + gapCross;
      } else {
        n.x = cursorCross;
        n.y = cursorMain + (lm.maxThick - n.h) / 2;
        cursorCross += n.w + gapCross;
      }
      maxW = Math.max(maxW, n.x + n.w);
      maxH = Math.max(maxH, n.y + n.h);
    }
    cursorMain += lm.maxThick + gapMain;
  }

  const svgW = Math.round(maxW + pad);
  const svgH = Math.round(maxH + pad);
  const parts = [];

  // Draw edges first
  for (const e of edges) {
    const a = nodes.get(e.from);
    const b = nodes.get(e.to);
    if (!a || !b) continue;
    let x1, y1, x2, y2, cx1, cy1, cx2, cy2;
    if (isLR) {
      x1 = a.x + a.w;
      y1 = a.y + a.h / 2;
      x2 = b.x;
      y2 = b.y + b.h / 2;
      const mid = (x1 + x2) / 2;
      cx1 = mid; cy1 = y1; cx2 = mid; cy2 = y2;
    } else {
      x1 = a.x + a.w / 2;
      y1 = a.y + a.h;
      x2 = b.x + b.w / 2;
      y2 = b.y;
      const mid = (y1 + y2) / 2;
      cx1 = x1; cy1 = mid; cx2 = x2; cy2 = mid;
    }
    const dash = e.style === '-.->' ? ' stroke-dasharray="6,4"' : '';
    const sw = e.style === '==>' ? 3 : 2;
    const arr = e.style === '---' ? '' : ' marker-end="url(#dg-arrow)"';
    parts.push(`<path d="M ${x1.toFixed(1)} ${y1.toFixed(1)} C ${cx1.toFixed(1)} ${cy1.toFixed(1)}, ${cx2.toFixed(1)} ${cy2.toFixed(1)}, ${x2.toFixed(1)} ${y2.toFixed(1)}" fill="none" stroke="${pal.edge}" stroke-width="${sw}"${dash}${arr}/>`);

    if (e.label) {
      const mx = (x1 + x2) / 2;
      const my = (y1 + y2) / 2;
      const lw = Math.max(36, e.label.length * 7.2 + 16);
      parts.push(`<rect x="${(mx - lw / 2).toFixed(1)}" y="${(my - 11).toFixed(1)}" width="${lw.toFixed(1)}" height="22" rx="11" fill="${pal.labelBg}" stroke="${pal.edge}" stroke-opacity="0.35" stroke-width="1"/>`);
      parts.push(`<text x="${mx.toFixed(1)}" y="${(my + 4).toFixed(1)}" text-anchor="middle" font-family="Inter, -apple-system, sans-serif" font-size="11.5" font-weight="600" fill="${pal.sub}">${escXml(e.label)}</text>`);
    }
  }

  // Draw nodes
  for (const n of nodes.values()) {
    const cx = n.x + n.w / 2;
    const cy = n.y + n.h / 2;
    if (n.shape === 'diamond') {
      const pts = `${cx},${n.y} ${n.x + n.w},${cy} ${cx},${n.y + n.h} ${n.x},${cy}`;
      parts.push(`<polygon points="${pts}" fill="${pal.diamondFill}" stroke="${pal.diamondStroke}" stroke-width="2" filter="url(#dg-shadow)"/>`);
    } else if (n.shape === 'circle') {
      parts.push(`<rect x="${n.x}" y="${n.y}" width="${n.w}" height="${n.h}" rx="${n.h / 2}" fill="${pal.accentFill}" stroke="${pal.nodeStroke}" stroke-width="2" filter="url(#dg-shadow)"/>`);
    } else if (n.shape === 'db') {
      parts.push(`<rect x="${n.x}" y="${n.y + 6}" width="${n.w}" height="${n.h - 6}" rx="10" fill="${pal.nodeFill}" stroke="${pal.nodeStroke}" stroke-width="2" filter="url(#dg-shadow)"/>`);
      parts.push(`<ellipse cx="${cx}" cy="${n.y + 9}" rx="${n.w / 2}" ry="7" fill="${pal.nodeFill}" stroke="${pal.nodeStroke}" stroke-width="2"/>`);
    } else {
      const r = n.shape === 'round' ? 24 : 12;
      parts.push(`<rect x="${n.x}" y="${n.y}" width="${n.w}" height="${n.h}" rx="${r}" fill="${pal.nodeFill}" stroke="${pal.nodeStroke}" stroke-width="2" filter="url(#dg-shadow)"/>`);
    }
    const txtFill = n.shape === 'circle' ? pal.accentText : pal.text;
    const ty = n.shape === 'db' ? cy + 7 : cy + 4.5;
    parts.push(`<text x="${cx.toFixed(1)}" y="${ty.toFixed(1)}" text-anchor="middle" font-family="Inter, -apple-system, sans-serif" font-size="13.5" font-weight="600" fill="${txtFill}">${escXml(n.label)}</text>`);
  }

  const svg = `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${svgW} ${svgH}" width="${svgW}" height="${svgH}" class="dg-svg"><defs><marker id="dg-arrow" viewBox="0 0 10 10" refX="8.5" refY="5" markerWidth="6.5" markerHeight="6.5" orient="auto-start-reverse"><path d="M 0 1.5 L 10 5 L 0 8.5 z" fill="${pal.edge}"/></marker><filter id="dg-shadow" x="-10%" y="-10%" width="120%" height="130%"><feDropShadow dx="0" dy="2" stdDeviation="2.5" flood-opacity="0.08"/></filter></defs><rect width="100%" height="100%" fill="${pal.bg}"/>${parts.join('')}</svg>`;
  return { svg, kind: isLR ? 'Flowchart (LR)' : 'Flowchart (TD)', count: nodes.size, error: null };
}

function renderSequenceSvg(lines, pal) {
  const actors = [];
  const actorSet = new Set();
  const msgs = [];
  const addActor = (name) => {
    const clean = name.trim();
    if (clean && !actorSet.has(clean)) {
      actorSet.add(clean);
      actors.push(clean);
    }
  };

  for (let i = 1; i < lines.length; i++) {
    const ln = lines[i].trim();
    if (!ln || ln.startsWith('%%')) continue;
    let m;
    if ((m = ln.match(/^participant\s+(.+)$/i))) {
      addActor(m[1]);
    } else if ((m = ln.match(/^([^-:]+?)\s*(-->>|->>|-->|->)\s*([^:]+?)\s*:\s*(.*)$/))) {
      addActor(m[1]);
      addActor(m[3]);
      msgs.push({ from: m[1].trim(), to: m[3].trim(), arrow: m[2], text: m[4].trim() });
    }
  }

  if (!actors.length) return { svg: '', kind: 'Sequence', count: 0, error: 'Add messages like Alice->>Bob: Hello' };

  const colGap = 210;
  const padX = 95;
  const topY = 26;
  const boxW = 136;
  const boxH = 42;
  const rowGap = 54;
  const startMsgY = topY + boxH + 46;
  const endY = startMsgY + Math.max(1, msgs.length) * rowGap + 24;
  const svgW = Math.max(460, padX * 2 + (actors.length - 1) * colGap);
  const svgH = endY + 34;

  const xOf = new Map();
  actors.forEach((a, i) => xOf.set(a, padX + i * colGap));

  const parts = [];
  // Lifelines + Actor Headers
  actors.forEach((a) => {
    const cx = xOf.get(a);
    parts.push(`<line x1="${cx}" y1="${topY + boxH}" x2="${cx}" y2="${endY}" stroke="${pal.edge}" stroke-width="1.6" stroke-dasharray="5,5" opacity="0.65"/>`);
    parts.push(`<rect x="${cx - boxW / 2}" y="${topY}" width="${boxW}" height="${boxH}" rx="12" fill="${pal.nodeFill}" stroke="${pal.nodeStroke}" stroke-width="2"/>`);
    parts.push(`<text x="${cx}" y="${topY + 26}" text-anchor="middle" font-family="Inter, -apple-system, sans-serif" font-size="13.5" font-weight="700" fill="${pal.text}">${escXml(a)}</text>`);
  });

  // Messages
  msgs.forEach((msg, idx) => {
    const y = startMsgY + idx * rowGap;
    const x1 = xOf.get(msg.from);
    const x2 = xOf.get(msg.to);
    const dashed = msg.arrow.startsWith('--') ? ' stroke-dasharray="6,4"' : '';
    if (x1 === x2) {
      parts.push(`<path d="M ${x1} ${y - 8} H ${x1 + 48} V ${y + 12} H ${x1 + 4}" fill="none" stroke="${pal.nodeStroke}" stroke-width="2"${dashed} marker-end="url(#dg-arrow)"/>`);
      parts.push(`<text x="${x1 + 56}" y="${y + 5}" font-family="Inter, -apple-system, sans-serif" font-size="12.5" font-weight="600" fill="${pal.text}">${escXml(msg.text)}</text>`);
    } else {
      const dir = x2 > x1 ? 1 : -1;
      parts.push(`<line x1="${x1}" y1="${y}" x2="${x2 - dir * 5}" y2="${y}" stroke="${pal.nodeStroke}" stroke-width="2"${dashed} marker-end="url(#dg-arrow)"/>`);
      const mx = (x1 + x2) / 2;
      parts.push(`<text x="${mx}" y="${y - 9}" text-anchor="middle" font-family="Inter, -apple-system, sans-serif" font-size="12.5" font-weight="600" fill="${pal.text}">${escXml(msg.text)}</text>`);
    }
  });

  const svg = `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${svgW} ${svgH}" width="${svgW}" height="${svgH}" class="dg-svg"><defs><marker id="dg-arrow" viewBox="0 0 10 10" refX="8" refY="5" markerWidth="7" markerHeight="7" orient="auto"><path d="M 0 1.5 L 10 5 L 0 8.5 z" fill="${pal.nodeStroke}"/></marker></defs><rect width="100%" height="100%" fill="${pal.bg}"/>${parts.join('')}</svg>`;
  return { svg, kind: 'Sequence Diagram', count: msgs.length, error: null };
}

function renderMindmapSvg(lines, pal) {
  const rawNodes = [];
  for (let i = 1; i < lines.length; i++) {
    const raw = lines[i];
    if (!raw.trim() || raw.trim().startsWith('%%')) continue;
    const indent = (raw.match(/^(\s*)/) || ['', ''])[1].length;
    rawNodes.push({ text: raw.trim(), indent, children: [] });
  }
  if (!rawNodes.length) return { svg: '', kind: 'Mind Map', count: 0, error: 'Add indented lines under mindmap' };

  const root = rawNodes[0];
  const stack = [root];
  for (let i = 1; i < rawNodes.length; i++) {
    const cur = rawNodes[i];
    while (stack.length > 1 && stack[stack.length - 1].indent >= cur.indent) stack.pop();
    stack[stack.length - 1].children.push(cur);
    stack.push(cur);
  }

  // Assign vertical leaf slots
  const rowH = 44;
  let leafY = 36;
  const assignY = (node, depth, branchIdx) => {
    node.depth = depth;
    node.branchIdx = branchIdx;
    node.w = Math.max(110, Math.min(230, node.text.length * 8 + 30));
    node.h = depth === 0 ? 44 : 34;
    if (!node.children.length) {
      node.y = leafY;
      leafY += rowH;
    } else {
      node.children.forEach((ch, idx) => assignY(ch, depth + 1, depth === 0 ? idx : branchIdx));
      node.y = (node.children[0].y + node.children[node.children.length - 1].y) / 2;
    }
  };
  assignY(root, 0, 0);

  let maxX = 0;
  const assignX = (node, x) => {
    node.x = x;
    maxX = Math.max(maxX, x + node.w);
    node.children.forEach((ch) => assignX(ch, x + node.w + 64));
  };
  assignX(root, 32);

  const svgW = Math.round(maxX + 40);
  const svgH = Math.round(Math.max(220, leafY + 24));
  const parts = [];

  const drawTree = (node) => {
    const col = pal.branches[node.branchIdx % pal.branches.length];
    node.children.forEach((ch) => {
      const chCol = pal.branches[ch.branchIdx % pal.branches.length];
      const x1 = node.x + node.w;
      const y1 = node.y + node.h / 2;
      const x2 = ch.x;
      const y2 = ch.y + ch.h / 2;
      const mx = (x1 + x2) / 2;
      parts.push(`<path d="M ${x1} ${y1} C ${mx} ${y1}, ${mx} ${y2}, ${x2} ${y2}" fill="none" stroke="${chCol}" stroke-width="2.2" opacity="0.7"/>`);
      drawTree(ch);
    });
    const isRoot = node.depth === 0;
    const fill = isRoot ? pal.accentFill : node.depth === 1 ? col + '18' : pal.bg;
    const stroke = isRoot ? pal.accentFill : col;
    const textCol = isRoot ? pal.accentText : pal.text;
    parts.push(`<rect x="${node.x}" y="${node.y}" width="${node.w}" height="${node.h}" rx="${node.h / 2}" fill="${fill}" stroke="${stroke}" stroke-width="${isRoot ? 2 : 1.7}"/>`);
    parts.push(`<text x="${(node.x + node.w / 2).toFixed(1)}" y="${(node.y + node.h / 2 + 4.5).toFixed(1)}" text-anchor="middle" font-family="Inter, -apple-system, sans-serif" font-size="${isRoot ? 14 : 12.5}" font-weight="${isRoot || node.depth === 1 ? 700 : 500}" fill="${textCol}">${escXml(node.text)}</text>`);
  };
  drawTree(root);

  const svg = `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${svgW} ${svgH}" width="${svgW}" height="${svgH}" class="dg-svg"><rect width="100%" height="100%" fill="${pal.bg}"/>${parts.join('')}</svg>`;
  return { svg, kind: 'Mind Map', count: rawNodes.length, error: null };
}

export function renderDiagramSvg(src, themeName = 'blue') {
  const pal = THEMES[themeName] || THEMES.blue;
  const lines = String(src || '')
    .replace(/\r\n/g, '\n')
    .split('\n')
    .filter((l) => l.trim().length > 0);
  if (!lines.length) return { svg: '', kind: 'Diagram', count: 0, error: 'Enter diagram syntax to preview.' };

  const head = lines[0].trim().toLowerCase();
  if (head.startsWith('sequencediagram')) return renderSequenceSvg(lines, pal);
  if (head.startsWith('mindmap')) return renderMindmapSvg(lines, pal);
  return renderFlowchartSvg(lines, pal);
}

async function svgToRetinaPngBlob(svgStr) {
  const svgBlob = new Blob([svgStr], { type: 'image/svg+xml;charset=utf-8' });
  const url = URL.createObjectURL(svgBlob);
  try {
    const img = await new Promise((resolve, reject) => {
      const im = new Image();
      im.onload = () => resolve(im);
      im.onerror = reject;
      im.src = url;
    });
    const scale = 2;
    const canvas = document.createElement('canvas');
    canvas.width = Math.max(100, Math.round(img.naturalWidth * scale));
    canvas.height = Math.max(100, Math.round(img.naturalHeight * scale));
    const ctx = canvas.getContext('2d');
    ctx.fillStyle = '#ffffff';
    ctx.fillRect(0, 0, canvas.width, canvas.height);
    ctx.scale(scale, scale);
    ctx.drawImage(img, 0, 0);
    return await new Promise((resolve) => canvas.toBlob(resolve, 'image/png'));
  } finally {
    URL.revokeObjectURL(url);
  }
}

export function initDiagramStudio(onSendToLatex) {
  const input = document.getElementById('data-diag-input');
  const preview = document.getElementById('data-diag-preview');
  const statusEl = document.getElementById('data-diag-status');
  const tplSel = document.getElementById('data-diag-tpl');
  const themeSel = document.getElementById('data-diag-theme');
  const dlSvgBtn = document.getElementById('data-diag-dl-svg');
  const dlPngBtn = document.getElementById('data-diag-dl-png');
  const copySvgBtn = document.getElementById('data-diag-copy-svg');
  const toLatexBtn = document.getElementById('data-diag-to-latex');
  if (!input || !preview) return;

  let lastSvg = '';

  function sync() {
    const res = renderDiagramSvg(input.value, themeSel?.value || 'blue');
    lastSvg = res.svg;
    if (res.error || !res.svg) {
      preview.innerHTML = `<p style="color:var(--text-tertiary);text-align:center;">${escXml(res.error || 'Type diagram syntax on the left…')}</p>`;
      if (statusEl) {
        statusEl.textContent = res.error || 'Ready';
        statusEl.className = 'badge badge-neutral';
      }
      return;
    }
    preview.innerHTML = res.svg;
    if (statusEl) {
      statusEl.textContent = `✓ ${res.kind} · ${res.count} items · 0 B Uploaded`;
      statusEl.className = 'badge badge-success';
    }
  }

  input.addEventListener('input', sync);
  themeSel?.addEventListener('change', sync);
  tplSel?.addEventListener('change', () => {
    const key = tplSel.value;
    if (!key || !DIAGRAM_TEMPLATES[key]) return;
    input.value = DIAGRAM_TEMPLATES[key];
    tplSel.value = '';
    sync();
    showToast(`Loaded ${key} diagram template`);
  });

  dlSvgBtn?.addEventListener('click', () => {
    if (!lastSvg) return;
    downloadBlob(new Blob([lastSvg], { type: 'image/svg+xml;charset=utf-8' }), 'sac-norad-diagram.svg');
    trackEvent('diagram_export_svg');
  });

  copySvgBtn?.addEventListener('click', async () => {
    if (!lastSvg) return;
    try {
      await navigator.clipboard.writeText(lastSvg);
      showToast('Copied SVG markup');
    } catch {
      showToast('Could not copy SVG');
    }
  });

  dlPngBtn?.addEventListener('click', async () => {
    if (!lastSvg) return;
    try {
      const png = await svgToRetinaPngBlob(lastSvg);
      if (png) {
        downloadBlob(png, 'sac-norad-diagram-2x.png');
        trackEvent('diagram_export_png');
      }
    } catch {
      showToast('Could not export PNG');
    }
  });

  toLatexBtn?.addEventListener('click', async () => {
    if (!lastSvg || !onSendToLatex) return;
    try {
      const png = await svgToRetinaPngBlob(lastSvg);
      if (!png) return;
      const dataUrl = await new Promise((resolve) => {
        const r = new FileReader();
        r.onload = () => resolve(String(r.result || ''));
        r.readAsDataURL(png);
      });
      onSendToLatex('diagram.png', dataUrl);
      trackEvent('diagram_chain_latex');
    } catch {
      showToast('Could not send diagram to LaTeX IDE');
    }
  });

  sync();
}
