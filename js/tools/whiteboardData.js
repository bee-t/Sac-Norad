// Templates, System Design Prompts & Live Traffic Simulation Engine
// for Sac-Norad Freeform Whiteboard (inspired by Sohail Haider's Drawer, MIT)

export const WB_COLORS = [
  { id: 'ink', label: 'Ink', light: '#1d1d1f', dark: '#f5f5f7', tintLight: '#ffffff', tintDark: '#1c1c22' },
  { id: 'blue', label: 'Apple Blue', light: '#0071e3', dark: '#2997ff', tintLight: '#eef6ff', tintDark: '#10243d' },
  { id: 'indigo', label: 'Indigo', light: '#5856d6', dark: '#8b89ff', tintLight: '#f3f2ff', tintDark: '#1f1d3d' },
  { id: 'green', label: 'Green', light: '#16a34a', dark: '#30d158', tintLight: '#ecfdf5', tintDark: '#102e1c' },
  { id: 'orange', label: 'Orange', light: '#ea580c', dark: '#ff9f0a', tintLight: '#fff7ed', tintDark: '#38220d' },
  { id: 'red', label: 'Red', light: '#dc2626', dark: '#ff453a', tintLight: '#fef2f2', tintDark: '#3a1414' },
  { id: 'pink', label: 'Pink', light: '#db2777', dark: '#ff375f', tintLight: '#fdf2f8', tintDark: '#381326' },
];

export const STICKY_COLORS = [
  { id: 'yellow', bg: '#fef08a', border: '#eab308', text: '#422006' },
  { id: 'sky', bg: '#bae6fd', border: '#0284c7', text: '#082f49' },
  { id: 'mint', bg: '#bbf7d0', border: '#16a34a', text: '#052e16' },
  { id: 'lavender', bg: '#e9d5ff', border: '#9333ea', text: '#3b0764' },
  { id: 'peach', bg: '#fed7aa', border: '#ea580c', text: '#431407' },
];

export const SYSTEM_PROMPTS = [
  {
    title: 'Peak QPS / RPS Math',
    body: 'Daily actives × actions/day ÷ 86,400 = avg RPS.\nPeak ≈ 3×–5× average.\nWhat happens at 10×?',
    sticky: 'yellow',
  },
  {
    title: 'Availability & SLA',
    body: '99.9% = 43 min/month downtime\n99.95% = 21 min/month\n99.99% = 4.3 min/month.\nWhere are the SPOFs?',
    sticky: 'sky',
  },
  {
    title: 'Storage Growth',
    body: '1 KB × 10M writes/day ≈ 3.6 TB/year.\nAdd 3× replication + indexes.\nHot vs cold archive tier?',
    sticky: 'mint',
  },
  {
    title: 'Idempotency & Retries',
    body: 'Retries create duplicates!\nUse Idempotency-Key + unique DB constraint + outbox pattern.',
    sticky: 'peach',
  },
  {
    title: 'Cache Stampede',
    body: 'If Redis expires a hot key:\nUse request coalescing (singleflight), jittered TTL, or stale-while-revalidate.',
    sticky: 'lavender',
  },
  {
    title: 'Backpressure & DLQ',
    body: 'Decouple bursty writes with SQS/Kafka.\nSet max retries + Dead-Letter Queue (DLQ) + consumer autoscaling.',
    sticky: 'yellow',
  },
];

function mkBox(id, x, y, w, h, text, color = 'blue', shape = 'rect', extra = {}) {
  return { id, type: shape, x, y, w, h, text, color, strokeWidth: 2, dashed: false, filled: true, ...extra };
}

function mkSticky(id, x, y, w, h, text, stickyColor = 'yellow') {
  return { id, type: 'sticky', x, y, w, h, text, stickyColor, color: 'ink', strokeWidth: 1.5, dashed: false, filled: true };
}

function mkArrow(id, fromId, toId, label = '', dashed = false, color = 'ink') {
  return { id, type: 'arrow', fromId, toId, x1: 0, y1: 0, x2: 100, y2: 0, text: label, color, strokeWidth: 2, dashed };
}

export const BOARD_TEMPLATES = [
  {
    id: 'three-tier',
    name: 'Three-Tier Web App',
    desc: 'Users → CDN → Load Balancer → 2 App Servers → Redis Cache & Primary DB',
    build() {
      const els = [
        mkBox('n_usr', 60, 210, 145, 76, 'Clients\n(Web / Mobile)', 'ink', 'ellipse'),
        mkBox('n_cdn', 265, 210, 150, 76, 'CDN Edge\n(CloudFront)', 'blue'),
        mkBox('n_lb', 475, 210, 155, 76, 'Load Balancer\n(ALB)', 'indigo'),
        mkBox('n_app1', 700, 125, 165, 76, 'App Server #1\n(API / Node)', 'green'),
        mkBox('n_app2', 700, 295, 165, 76, 'App Server #2\n(API / Node)', 'green'),
        mkBox('n_cache', 940, 125, 160, 76, 'Redis Cache\n(80% Hit)', 'orange'),
        mkBox('n_db', 940, 295, 160, 76, 'Primary DB\n(Postgres RDS)', 'red'),
        mkSticky('n_note', 60, 355, 250, 115, '⚡ Click Simulate above!\nTry ×10 traffic or click App Server #1 to kill it and watch failover.', 'yellow'),
        mkArrow('e1', 'n_usr', 'n_cdn', 'HTTPS'),
        mkArrow('e2', 'n_cdn', 'n_lb', 'Origin'),
        mkArrow('e3', 'n_lb', 'n_app1'),
        mkArrow('e4', 'n_lb', 'n_app2'),
        mkArrow('e5', 'n_app1', 'n_cache', 'Read'),
        mkArrow('e6', 'n_app2', 'n_cache', 'Read'),
        mkArrow('e7', 'n_app1', 'n_db', 'Write'),
        mkArrow('e8', 'n_app2', 'n_db', 'Write'),
      ];
      return els;
    },
  },
  {
    id: 'serverless',
    name: 'Serverless REST API',
    desc: 'Client → API Gateway → Auth + Lambda Functions → DynamoDB & SQS Queue',
    build() {
      return [
        mkBox('s_cli', 60, 200, 140, 74, 'Client App', 'ink', 'ellipse'),
        mkBox('s_gw', 260, 200, 160, 74, 'API Gateway', 'blue'),
        mkBox('s_auth', 260, 65, 160, 70, 'Auth / Cognito', 'indigo'),
        mkBox('s_fn1', 490, 125, 165, 74, 'Lambda Orders', 'orange'),
        mkBox('s_fn2', 490, 275, 165, 74, 'Lambda Search', 'orange'),
        mkBox('s_ddb', 730, 125, 165, 74, 'DynamoDB', 'green'),
        mkBox('s_sqs', 730, 275, 165, 74, 'SQS Queue', 'pink'),
        mkBox('s_wrk', 960, 275, 155, 74, 'Worker Lambda', 'indigo'),
        mkArrow('se1', 's_cli', 's_gw', 'REST'),
        mkArrow('se2', 's_gw', 's_auth', 'JWT', true),
        mkArrow('se3', 's_gw', 's_fn1'),
        mkArrow('se4', 's_gw', 's_fn2'),
        mkArrow('se5', 's_fn1', 's_ddb'),
        mkArrow('se6', 's_fn1', 's_sqs', 'Async'),
        mkArrow('se7', 's_fn2', 's_ddb'),
        mkArrow('se8', 's_sqs', 's_wrk'),
      ];
    },
  },
  {
    id: 'event-driven',
    name: 'Event-Driven Microservices',
    desc: 'Producer → Event Bus / Kafka → Fan-out Consumers, DLQ & Archive',
    build() {
      return [
        mkBox('ev_p', 70, 210, 155, 76, 'Order Service\n(Producer)', 'blue'),
        mkBox('ev_bus', 295, 210, 170, 76, 'Kafka / SNS\nEvent Bus', 'indigo'),
        mkBox('ev_q1', 540, 95, 165, 72, 'Billing Queue', 'orange'),
        mkBox('ev_q2', 540, 210, 165, 72, 'Notify Queue', 'orange'),
        mkBox('ev_dlq', 540, 330, 165, 72, 'Dead-Letter Q', 'red'),
        mkBox('ev_w1', 780, 95, 165, 72, 'Billing Worker', 'green'),
        mkBox('ev_w2', 780, 210, 165, 72, 'Email Worker', 'green'),
        mkBox('ev_s3', 780, 330, 165, 72, 'S3 Audit Lake', 'ink'),
        mkArrow('ee1', 'ev_p', 'ev_bus', 'Publish'),
        mkArrow('ee2', 'ev_bus', 'ev_q1'),
        mkArrow('ee3', 'ev_bus', 'ev_q2'),
        mkArrow('ee4', 'ev_bus', 'ev_s3', 'Archive', true),
        mkArrow('ee5', 'ev_q1', 'ev_w1'),
        mkArrow('ee6', 'ev_q2', 'ev_w2'),
        mkArrow('ee7', 'ev_w1', 'ev_dlq', 'Retry Fail', true),
      ];
    },
  },
  {
    id: 'state-machine',
    name: 'Order State Machine',
    desc: 'Lifecycle states with decision diamond & terminal branches',
    build() {
      return [
        mkBox('sm_1', 70, 210, 145, 70, 'Created', 'blue', 'ellipse'),
        mkBox('sm_2', 280, 192, 140, 106, 'Paid?', 'indigo', 'diamond'),
        mkBox('sm_3', 490, 130, 155, 70, 'Fulfilled', 'green'),
        mkBox('sm_4', 720, 130, 155, 70, 'Delivered', 'green', 'ellipse'),
        mkBox('sm_5', 490, 290, 155, 70, 'Cancelled', 'red'),
        mkBox('sm_6', 720, 290, 155, 70, 'Refunded', 'orange'),
        mkArrow('sme1', 'sm_1', 'sm_2', 'Checkout'),
        mkArrow('sme2', 'sm_2', 'sm_3', 'Yes'),
        mkArrow('sme3', 'sm_2', 'sm_5', 'Timeout'),
        mkArrow('sme4', 'sm_3', 'sm_4', 'Ship'),
        mkArrow('sme5', 'sm_4', 'sm_6', 'Return', true),
      ];
    },
  },
  {
    id: 'system-canvas',
    name: 'System Design Swimlanes',
    desc: 'Empty Clients / Edge / Services / Data lanes + interview prompt notes',
    build() {
      return [
        mkBox('lc_1', 60, 70, 220, 390, '1. Clients', 'ink', 'rect', { filled: false, dashed: true }),
        mkBox('lc_2', 310, 70, 220, 390, '2. Edge / LB', 'blue', 'rect', { filled: false, dashed: true }),
        mkBox('lc_3', 560, 70, 240, 390, '3. Services', 'green', 'rect', { filled: false, dashed: true }),
        mkBox('lc_4', 830, 70, 230, 390, '4. Storage', 'orange', 'rect', { filled: false, dashed: true }),
        mkSticky('lc_n1', 80, 145, 180, 115, 'Target RPS?\nRead : Write ratio?\nLatency SLA?', 'yellow'),
        mkSticky('lc_n2', 850, 145, 190, 115, 'SQL vs NoSQL?\nReplication?\nBackup & TTL?', 'sky'),
      ];
    },
  },
  {
    id: 'brainstorm',
    name: 'Product Brainstorm Board',
    desc: 'Apple Freeform pastel sticky-note cluster for quick ideation',
    build() {
      return [
        mkBox('bs_core', 420, 195, 220, 86, 'Core Product Goal\n100% Local-First', 'blue', 'rect'),
        mkSticky('bs_1', 120, 85, 210, 125, 'Pain Point:\nPeople hate uploading private PDFs to random sites.', 'peach'),
        mkSticky('bs_2', 120, 265, 210, 125, 'Delight:\nInstant <50ms preview & offline PWA.', 'mint'),
        mkSticky('bs_3', 730, 85, 210, 125, 'Growth:\nTailored OG cards + Show HN launch.', 'yellow'),
        mkSticky('bs_4', 730, 265, 210, 125, 'Trust:\nLive 0 B Uploaded proof pill + open source.', 'lavender'),
        mkArrow('bs_e1', 'bs_1', 'bs_core'),
        mkArrow('bs_e2', 'bs_2', 'bs_core'),
        mkArrow('bs_e3', 'bs_core', 'bs_3'),
        mkArrow('bs_e4', 'bs_core', 'bs_4'),
      ];
    },
  },
  {
    id: 'local-first',
    name: 'Sac-Norad Local Architecture',
    desc: 'Zero-upload browser RAM architecture with Web Crypto & Offline PWA',
    build() {
      return [
        mkBox('sn_1', 70, 200, 165, 78, 'User File\n(PDF / XLSX / HEIC)', 'ink', 'ellipse'),
        mkBox('sn_2', 305, 200, 180, 78, 'Browser RAM\nEngine (ES Modules)', 'blue'),
        mkBox('sn_3', 560, 110, 180, 78, 'Web Crypto\nAES-256-GCM', 'green'),
        mkBox('sn_4', 560, 290, 180, 78, 'Canvas / PDF-lib\nLocal Export', 'indigo'),
        mkBox('sn_5', 815, 200, 185, 78, 'Saved Locally\n(0 B Uploaded)', 'green', 'ellipse'),
        mkArrow('sne1', 'sn_1', 'sn_2', 'Drop'),
        mkArrow('sne2', 'sn_2', 'sn_3', 'Vault'),
        mkArrow('sne3', 'sn_2', 'sn_4', 'Convert'),
        mkArrow('sne4', 'sn_3', 'sn_5'),
        mkArrow('sne5', 'sn_4', 'sn_5'),
      ];
    },
  },
];

// =========================================================================
// Live Traffic Simulation Engine (Inferred Capacity, Failover, SPOF & Bottleneck)
// =========================================================================
export function inferNodeProfile(text) {
  const s = String(text || '').toLowerCase();
  if (/(client|user|browser|mobile|web\b)/.test(s)) return { role: 'Client', capRps: Infinity, absorb: 0 };
  if (/(cdn|cloudfront|edge|cloudflare|fastly)/.test(s)) return { role: 'CDN', capRps: 100000, absorb: 0.65 };
  if (/(lb|load balancer|alb|nginx|gateway|proxy)/.test(s)) return { role: 'Gateway / LB', capRps: 45000, absorb: 0 };
  if (/(cache|redis|memcache)/.test(s)) return { role: 'Cache', capRps: 35000, absorb: 0.75 };
  if (/(queue|sqs|kafka|sns|bus|rabbit|kinesis|stream)/.test(s)) return { role: 'Queue / Bus', capRps: 25000, absorb: 0 };
  if (/(s3|lake|blob|storage|archive|bucket|saved)/.test(s)) return { role: 'Object Store', capRps: 50000, absorb: 0 };
  if (/(db|postgres|mysql|rds|mongo|sql|dynamo|database|warehouse|redshift)/.test(s)) return { role: 'Database', capRps: 1800, absorb: 0 };
  if (/(auth|cognito|oauth)/.test(s)) return { role: 'Auth', capRps: 12000, absorb: 0 };
  if (/(lambda|worker|server|api|service|app|node|engine|crypto|ecs|fargate)/.test(s)) return { role: 'Compute', capRps: 2500, absorb: 0 };
  return { role: 'Service', capRps: 4000, absorb: 0 };
}

export function runTrafficSimulation(elements, incomingRps, deadIds = new Set()) {
  const shapeTypes = new Set(['rect', 'ellipse', 'diamond']);
  const nodes = new Map();
  for (const el of elements) {
    if (shapeTypes.has(el.type) && !el.dashed) {
      nodes.set(el.id, {
        el,
        profile: inferNodeProfile(el.text),
        dead: deadIds.has(el.id),
        rps: 0,
        util: 0,
        status: deadIds.has(el.id) ? 'down' : 'idle',
        inEdges: [],
        outEdges: [],
      });
    }
  }

  const edges = [];
  for (const el of elements) {
    if ((el.type === 'arrow' || el.type === 'line') && el.fromId && el.toId && nodes.has(el.fromId) && nodes.has(el.toId)) {
      const edge = { el, from: el.fromId, to: el.toId, rps: 0, active: false };
      edges.push(edge);
      nodes.get(el.fromId).outEdges.push(edge);
      nodes.get(el.toId).inEdges.push(edge);
    }
  }

  if (!nodes.size || !edges.length) {
    return {
      nodes,
      edges,
      overloaded: [],
      spofs: [],
      darkNodes: [],
      firstBreak: null,
      summary: 'Connect shapes with Arrows (A) to simulate live traffic flow.',
    };
  }

  // Entry sources: nodes with in-degree 0 (or first node if cyclic)
  let sources = Array.from(nodes.values()).filter((n) => n.inEdges.length === 0 && n.outEdges.length > 0);
  if (!sources.length) sources = [Array.from(nodes.values())[0]];

  // BFS / topological propagation with cycle guard
  const perSourceRps = incomingRps / sources.length;
  for (const src of sources) {
    if (!src.dead) src.rps += perSourceRps;
  }

  // Relax up to V iterations (DAG-safe and bounded for cycles)
  const order = [];
  const inDeg = new Map();
  for (const [id, n] of nodes) inDeg.set(id, n.inEdges.length);
  const q = Array.from(nodes.values()).filter((n) => n.inEdges.length === 0);
  const seen = new Set(q.map((n) => n.el.id));
  while (q.length) {
    const cur = q.shift();
    order.push(cur);
    for (const e of cur.outEdges) {
      const nxt = nodes.get(e.to);
      inDeg.set(e.to, (inDeg.get(e.to) || 1) - 1);
      if (inDeg.get(e.to) <= 0 && !seen.has(e.to)) {
        seen.add(e.to);
        q.push(nxt);
      }
    }
  }
  for (const n of nodes.values()) {
    if (!seen.has(n.el.id)) order.push(n);
  }

  for (const node of order) {
    if (node.dead || node.rps <= 0) continue;
    const liveOut = node.outEdges.filter((e) => !nodes.get(e.to).dead);
    if (!liveOut.length) continue;

    // Group downstream by role: if multiple nodes share Compute/Service role, load-balance across them;
    // otherwise send passed-through traffic (after CDN/Cache absorption) to each downstream tier (e.g. Cache + DB)
    const effectiveOut = node.rps * (1 - node.profile.absorb);
    const sameRoleTargets = liveOut.filter((e) => nodes.get(e.to).profile.role === 'Compute');
    const isBalancer =
      node.profile.role === 'Gateway / LB' ||
      (sameRoleTargets.length > 1 && sameRoleTargets.length === liveOut.length);

    if (isBalancer) {
      const share = effectiveOut / liveOut.length;
      for (const e of liveOut) {
        e.rps = share;
        e.active = share > 0;
        nodes.get(e.to).rps += share;
      }
    } else {
      // Split read/write or fan-out sensibly
      const hasCache = liveOut.some((e) => nodes.get(e.to).profile.role === 'Cache');
      const hasDb = liveOut.some((e) => nodes.get(e.to).profile.role === 'Database');
      for (const e of liveOut) {
        const tgt = nodes.get(e.to);
        let frac = 1 / Math.max(1, liveOut.length);
        if (hasCache && hasDb) {
          if (tgt.profile.role === 'Cache') frac = 0.85;
          else if (tgt.profile.role === 'Database') frac = 0.25; // cache misses + writes
        } else if (node.profile.role === 'Queue / Bus') {
          frac = 1.0; // fan-out
        } else if (e.el.dashed) {
          frac = 0.15; // async / error / archive side path
        } else {
          frac = 1.0 / liveOut.filter((x) => !x.el.dashed).length;
        }
        const flow = effectiveOut * frac;
        e.rps = flow;
        e.active = flow > 0;
        tgt.rps += flow;
      }
    }
  }

  const overloaded = [];
  const darkNodes = [];
  const spofs = [];
  let firstBreak = null;

  for (const n of nodes.values()) {
    if (n.dead) {
      n.status = 'down';
      continue;
    }
    if (n.inEdges.length > 0 && n.rps <= 0.01) {
      n.status = 'dark';
      darkNodes.push(n);
      continue;
    }
    if (!Number.isFinite(n.profile.capRps)) {
      n.util = 0;
      n.status = 'source';
      continue;
    }
    n.util = n.rps / n.profile.capRps;
    if (n.util >= 1.0) {
      n.status = 'overload';
      overloaded.push(n);
    } else if (n.util >= 0.7) {
      n.status = 'warn';
    } else {
      n.status = 'ok';
    }
    if (n.util > 0) {
      const mult = 1 / n.util;
      if (!firstBreak || mult < firstBreak.mult) {
        firstBreak = { name: (n.el.text || n.profile.role).split('\n')[0], mult, util: n.util };
      }
    }
    // SPOF heuristic: non-client active node that is the ONLY live bridge from its parent to children
    if (n.inEdges.length > 0 && n.outEdges.length > 0) {
      const soleSibling = n.inEdges.every((ie) => nodes.get(ie.from).outEdges.filter((oe) => !oe.el.dashed).length === 1);
      if (soleSibling) spofs.push(n);
    }
  }

  return { nodes, edges, overloaded, spofs, darkNodes, firstBreak };
}
