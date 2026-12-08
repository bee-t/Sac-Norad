// Pure Browser-Local Diagram & Flowchart Studio for Sac-Norad (sac-norad.net)
// Zero external CDN dependencies — renders Flowchart (graph LR/TD), Sequence Diagrams,
// ER Diagrams (erDiagram) & Mind Maps to crisp scalable SVG + 2x Retina PNG + 1-click LaTeX Figure handoff in <5ms.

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

  er: `erDiagram
  USER {
    uuid id PK
    string email UK
    string role
  }
  DOCUMENT {
    uuid id PK
    uuid owner_id FK
    string mime_type
    int size_bytes
  }
  VAULT_KEY {
    uuid id PK
    uuid doc_id FK
    string cipher
  }
  TAG {
    int id PK
    string label UK
  }
  USER ||--o{ DOCUMENT : owns
  DOCUMENT ||--|| VAULT_KEY : locked_by
  DOCUMENT }o--o{ TAG : tagged_with`,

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

function renderErDiagramSvg(lines, pal) {
  const entities = new Map();
  const rels = [];
  const ensureEntity = (name) => {
    const clean = name.trim();
    if (!clean) return null;
    if (!entities.has(clean)) entities.set(clean, { name: clean, attrs: [] });
    return entities.get(clean);
  };

  let curEntity = null;
  for (let i = 1; i < lines.length; i++) {
    const raw = lines[i].trim();
    if (!raw || raw.startsWith('%%')) continue;

    if (curEntity) {
      if (raw === '}') {
        curEntity = null;
        continue;
      }
      const parts = raw.split(/\s+/);
      if (parts.length >= 2) {
        const type = parts[0];
        const attrName = parts[1];
        const key = parts[2] && /^(PK|FK|UK)$/i.test(parts[2]) ? parts[2].toUpperCase() : '';
        curEntity.attrs.push({ type, name: attrName, key });
      }
      continue;
    }

    const blockStart = raw.match(/^([A-Za-z0-9_-]+)\s*\{$/);
    if (blockStart) {
      curEntity = ensureEntity(blockStart[1]);
      continue;
    }

    const relMatch = raw.match(/^([A-Za-z0-9_-]+)\s+([|}o]{2})(--|\.\.)([|{o]{2})\s+([A-Za-z0-9_-]+)\s*:\s*(.+)$/);
    if (relMatch) {
      const [, from, leftCard, lineStyle, rightCard, to, label] = relMatch;
      ensureEntity(from);
      ensureEntity(to);
      rels.push({
        from,
        to,
        leftCard,
        rightCard,
        dashed: lineStyle === '..',
        label: label.trim().replace(/^"|"$/g, ''),
      });
      continue;
    }

    const solo = raw.match(/^([A-Za-z0-9_-]+)$/);
    if (solo) ensureEntity(solo[1]);
  }

  const list = Array.from(entities.values());
  if (!list.length) {
    return { svg: '', kind: 'ER Diagram', count: 0, error: 'Add entities or relationships (e.g. USER ||--o{ ORDER : places).' };
  }

  const cardW = 216;
  const headerH = 34;
  const rowH = 24;
  const padX = 40;
  const padY = 36;
  const gapX = 112;
  const gapY = 74;
  const cols = list.length <= 2 ? list.length : list.length <= 4 ? 2 : 3;

  list.forEach((ent) => {
    ent.w = cardW;
    ent.h = headerH + Math.max(1, ent.attrs.length) * rowH + 10;
  });

  const rowsCount = Math.ceil(list.length / cols);
  const rowHeights = Array(rowsCount).fill(0);
  list.forEach((ent, idx) => {
    const r = Math.floor(idx / cols);
    rowHeights[r] = Math.max(rowHeights[r], ent.h);
  });

  const rowY = [];
  let cy = padY;
  for (let r = 0; r < rowsCount; r++) {
    rowY.push(cy);
    cy += rowHeights[r] + gapY;
  }

  list.forEach((ent, idx) => {
    const r = Math.floor(idx / cols);
    const c = idx % cols;
    ent.x = padX + c * (cardW + gapX);
    ent.y = rowY[r];
    ent.cx = ent.x + ent.w / 2;
    ent.cy = ent.y + ent.h / 2;
  });

  const svgW = Math.round(padX * 2 + cols * cardW + Math.max(0, cols - 1) * gapX);
  const svgH = Math.round(cy - gapY + padY);
  const parts = [];

  const cardText = (tok) => {
    if (tok === '||') return '1';
    if (tok === '|o' || tok === 'o|') return '0..1';
    if (tok === '}|' || tok === '|{') return '1..*';
    return '0..*';
  };

  const drawCrowFoot = (x, y, dirX, dirY, tok, color) => {
    const px = -dirY;
    const py = dirX;
    const isMany = tok.includes('{') || tok.includes('}');
    const isOpt = tok.includes('o');
    const out = [];
    const base1X = x + dirX * 14;
    const base1Y = y + dirY * 14;
    if (isMany) {
      out.push(`<line x1="${base1X.toFixed(1)}" y1="${base1Y.toFixed(1)}" x2="${(x + px * 7).toFixed(1)}" y2="${(y + py * 7).toFixed(1)}" stroke="${color}" stroke-width="1.8"/>`);
      out.push(`<line x1="${base1X.toFixed(1)}" y1="${base1Y.toFixed(1)}" x2="${(x - px * 7).toFixed(1)}" y2="${(y - py * 7).toFixed(1)}" stroke="${color}" stroke-width="1.8"/>`);
    } else {
      const barX = x + dirX * 8;
      const barY = y + dirY * 8;
      out.push(`<line x1="${(barX + px * 6).toFixed(1)}" y1="${(barY + py * 6).toFixed(1)}" x2="${(barX - px * 6).toFixed(1)}" y2="${(barY - py * 6).toFixed(1)}" stroke="${color}" stroke-width="1.8"/>`);
    }
    const secX = x + dirX * 18;
    const secY = y + dirY * 18;
    if (isOpt) {
      out.push(`<circle cx="${secX.toFixed(1)}" cy="${secY.toFixed(1)}" r="4.2" fill="${pal.bg}" stroke="${color}" stroke-width="1.7"/>`);
    } else {
      const bar2X = x + dirX * 15;
      const bar2Y = y + dirY * 15;
      out.push(`<line x1="${(bar2X + px * 6).toFixed(1)}" y1="${(bar2Y + py * 6).toFixed(1)}" x2="${(bar2X - px * 6).toFixed(1)}" y2="${(bar2Y - py * 6).toFixed(1)}" stroke="${color}" stroke-width="1.8"/>`);
    }
    return out.join('');
  };

  // Draw relationships underneath cards
  for (const r of rels) {
    const a = entities.get(r.from);
    const b = entities.get(r.to);
    if (!a || !b) continue;
    const dx = b.cx - a.cx;
    const dy = b.cy - a.cy;
    let x1, y1, x2, y2, d1x, d1y, d2x, d2y, pathD;

    if (Math.abs(dx) >= Math.abs(dy)) {
      const right = dx >= 0;
      x1 = right ? a.x + a.w : a.x;
      y1 = a.cy;
      x2 = right ? b.x : b.x + b.w;
      y2 = b.cy;
      d1x = right ? 1 : -1;
      d1y = 0;
      d2x = right ? -1 : 1;
      d2y = 0;
      const mx = (x1 + x2) / 2;
      pathD = `M ${x1} ${y1} C ${mx} ${y1}, ${mx} ${y2}, ${x2} ${y2}`;
    } else {
      const down = dy >= 0;
      x1 = a.cx;
      y1 = down ? a.y + a.h : a.y;
      x2 = b.cx;
      y2 = down ? b.y : b.y + b.h;
      d1x = 0;
      d1y = down ? 1 : -1;
      d2x = 0;
      d2y = down ? -1 : 1;
      const my = (y1 + y2) / 2;
      pathD = `M ${x1} ${y1} C ${x1} ${my}, ${x2} ${my}, ${x2} ${y2}`;
    }

    const dash = r.dashed ? ' stroke-dasharray="5 4"' : '';
    parts.push(`<path d="${pathD}" fill="none" stroke="${pal.edge}" stroke-width="1.9"${dash}/>`);
    parts.push(drawCrowFoot(x1, y1, d1x, d1y, r.leftCard, pal.edge));
    parts.push(drawCrowFoot(x2, y2, d2x, d2y, r.rightCard, pal.edge));

    const lx = (x1 + x2) / 2;
    const ly = (y1 + y2) / 2;
    const lblText = `${r.label} (${cardText(r.leftCard)}:${cardText(r.rightCard)})`;
    const lw = Math.max(58, lblText.length * 6.3 + 16);
    parts.push(`<rect x="${(lx - lw / 2).toFixed(1)}" y="${(ly - 11).toFixed(1)}" width="${lw.toFixed(1)}" height="22" rx="11" fill="${pal.labelBg}" stroke="${pal.nodeStroke}" stroke-opacity="0.35" stroke-width="1"/>`);
    parts.push(`<text x="${lx.toFixed(1)}" y="${(ly + 3.5).toFixed(1)}" text-anchor="middle" font-family="Inter, -apple-system, sans-serif" font-size="11" font-weight="600" fill="${pal.sub}">${escXml(lblText)}</text>`);
  }

  // Draw entity cards
  for (const ent of list) {
    parts.push(`<rect x="${ent.x}" y="${ent.y}" width="${ent.w}" height="${ent.h}" rx="12" fill="${pal.bg}" stroke="${pal.nodeStroke}" stroke-width="1.8"/>`);
    parts.push(`<path d="M ${ent.x} ${ent.y + 12} Q ${ent.x} ${ent.y} ${ent.x + 12} ${ent.y} L ${ent.x + ent.w - 12} ${ent.y} Q ${ent.x + ent.w} ${ent.y} ${ent.x + ent.w} ${ent.y + 12} L ${ent.x + ent.w} ${ent.y + headerH} L ${ent.x} ${ent.y + headerH} Z" fill="${pal.accentFill}"/>`);
    parts.push(`<text x="${(ent.x + ent.w / 2).toFixed(1)}" y="${(ent.y + 22).toFixed(1)}" text-anchor="middle" font-family="Inter, -apple-system, sans-serif" font-size="13" font-weight="700" letter-spacing="0.03em" fill="${pal.accentText}">${escXml(ent.name)}</text>`);

    if (!ent.attrs.length) {
      parts.push(`<text x="${(ent.x + ent.w / 2).toFixed(1)}" y="${(ent.y + headerH + 19).toFixed(1)}" text-anchor="middle" font-family="Inter, -apple-system, sans-serif" font-size="11.5" font-style="italic" fill="${pal.sub}">(entity)</text>`);
    } else {
      ent.attrs.forEach((a, i) => {
        const ry = ent.y + headerH + i * rowH;
        if (i > 0) {
          parts.push(`<line x1="${ent.x + 10}" y1="${ry}" x2="${ent.x + ent.w - 10}" y2="${ry}" stroke="${pal.edge}" stroke-opacity="0.16" stroke-width="1"/>`);
        }
        parts.push(`<text x="${ent.x + 12}" y="${ry + 16}" font-family="ui-monospace, SFMono-Regular, Menlo, monospace" font-size="11" fill="${pal.sub}">${escXml(a.type)}</text>`);
        parts.push(`<text x="${ent.x + 68}" y="${ry + 16}" font-family="Inter, -apple-system, sans-serif" font-size="12" font-weight="600" fill="${pal.text}">${escXml(a.name)}</text>`);
        if (a.key) {
          parts.push(`<rect x="${ent.x + ent.w - 34}" y="${ry + 5}" width="24" height="15" rx="4" fill="${pal.nodeFill}" stroke="${pal.nodeStroke}" stroke-opacity="0.45" stroke-width="1"/>`);
          parts.push(`<text x="${ent.x + ent.w - 22}" y="${ry + 15.5}" text-anchor="middle" font-family="Inter, -apple-system, sans-serif" font-size="9.5" font-weight="700" fill="${pal.nodeStroke}">${escXml(a.key)}</text>`);
        }
      });
    }
  }

  const svg = `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${svgW} ${svgH}" width="${svgW}" height="${svgH}" class="dg-svg"><rect width="100%" height="100%" fill="${pal.bg}"/>${parts.join('')}</svg>`;
  return { svg, kind: 'ER Diagram', count: list.length, error: null };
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
  if (head.startsWith('erdiagram')) return renderErDiagramSvg(lines, pal);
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
