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

export const DRAWIO_SHAPES = [
  {
    id: 'cylinder',
    name: 'Database',
    desc: 'SQL / NoSQL / Cache cylinder',
    defaultW: 148,
    defaultH: 90,
    defaultText: 'Database\n(PostgreSQL)',
    defaultColor: 'red',
    iconSvg: '<svg viewBox="0 0 36 28" width="32" height="24"><ellipse cx="18" cy="6.5" rx="12" ry="4" fill="currentColor" fill-opacity="0.16" stroke="currentColor" stroke-width="1.8"/><path d="M6 6.5v15c0 2.2 5.4 4 12 4s12-1.8 12-4v-15" fill="currentColor" fill-opacity="0.10" stroke="currentColor" stroke-width="1.8"/></svg>',
  },
  {
    id: 'cloud',
    name: 'Cloud',
    desc: 'CDN / Internet / External API',
    defaultW: 168,
    defaultH: 94,
    defaultText: 'Cloud / CDN',
    defaultColor: 'blue',
    iconSvg: '<svg viewBox="0 0 36 28" width="32" height="24"><path d="M10.5 22.5h15.5a5.5 5.5 0 0 0 .8-10.9A7.2 7.2 0 0 0 13 9.2a5.8 5.8 0 0 0-2.5 13.3Z" fill="currentColor" fill-opacity="0.12" stroke="currentColor" stroke-width="1.8" stroke-linejoin="round"/></svg>',
  },
  {
    id: 'frame',
    name: 'Container / VPC',
    desc: 'Titled swimlane or cluster group',
    defaultW: 340,
    defaultH: 230,
    defaultText: 'VPC / Service Tier',
    defaultColor: 'indigo',
    isContainer: true,
    iconSvg: '<svg viewBox="0 0 36 28" width="32" height="24"><rect x="4" y="4" width="28" height="20" rx="4" fill="currentColor" fill-opacity="0.08" stroke="currentColor" stroke-width="1.8" stroke-dasharray="3 2"/><path d="M4 10.5h28" stroke="currentColor" stroke-width="1.6"/></svg>',
  },
  {
    id: 'hexagon',
    name: 'Hexagon',
    desc: 'Gateway / Microservice / Prep',
    defaultW: 160,
    defaultH: 76,
    defaultText: 'API Gateway',
    defaultColor: 'indigo',
    iconSvg: '<svg viewBox="0 0 36 28" width="32" height="24"><polygon points="10,5 26,5 32,14 26,23 10,23 4,14" fill="currentColor" fill-opacity="0.12" stroke="currentColor" stroke-width="1.8" stroke-linejoin="round"/></svg>',
  },
  {
    id: 'document',
    name: 'Document',
    desc: 'Spec, log, report, or config file',
    defaultW: 150,
    defaultH: 88,
    defaultText: 'Document\n(PDF / Config)',
    defaultColor: 'ink',
    iconSvg: '<svg viewBox="0 0 36 28" width="32" height="24"><path d="M6 5h24v16.5c-5-3-11 3-18 1.5-2.5-.5-4.5-1.2-6-1.8V5Z" fill="currentColor" fill-opacity="0.12" stroke="currentColor" stroke-width="1.8" stroke-linejoin="round"/></svg>',
  },
  {
    id: 'parallelogram',
    name: 'Input / Output',
    desc: 'Queue, stream, or flowchart I/O',
    defaultW: 164,
    defaultH: 74,
    defaultText: 'Event Queue',
    defaultColor: 'orange',
    iconSvg: '<svg viewBox="0 0 36 28" width="32" height="24"><polygon points="10,6 32,6 26,22 4,22" fill="currentColor" fill-opacity="0.12" stroke="currentColor" stroke-width="1.8" stroke-linejoin="round"/></svg>',
  },
  {
    id: 'actor',
    name: 'User / Actor',
    desc: 'Client, admin, or UML actor',
    defaultW: 96,
    defaultH: 108,
    defaultText: 'Client',
    defaultColor: 'ink',
    iconSvg: '<svg viewBox="0 0 36 28" width="32" height="24"><circle cx="18" cy="8.5" r="4.2" fill="currentColor" fill-opacity="0.15" stroke="currentColor" stroke-width="1.8"/><path d="M9.5 23.5c0-4.7 3.8-8 8.5-8s8.5 3.3 8.5 8" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round"/></svg>',
  },
  {
    id: 'card',
    name: 'Entity / UML',
    desc: 'Table schema or class card',
    defaultW: 192,
    defaultH: 124,
    defaultText: 'Users\nid: UUID (PK)\nemail: string\nrole: enum',
    defaultColor: 'blue',
    iconSvg: '<svg viewBox="0 0 36 28" width="32" height="24"><rect x="5" y="4" width="26" height="20" rx="3.5" fill="currentColor" fill-opacity="0.10" stroke="currentColor" stroke-width="1.8"/><path d="M5 10.5h26M9 15h12M9 19h16" stroke="currentColor" stroke-width="1.6" stroke-linecap="round"/></svg>',
  },
];

export const CONNECTABLE_TYPES = new Set([
  'rect',
  'ellipse',
  'diamond',
  'sticky',
  'cylinder',
  'cloud',
  'document',
  'hexagon',
  'parallelogram',
  'actor',
  'card',
  'frame',
]);

export const SIM_NODE_TYPES = new Set([
  'rect',
  'ellipse',
  'diamond',
  'cylinder',
  'cloud',
  'document',
  'hexagon',
  'parallelogram',
  'actor',
  'card',
]);

function mkBox(id, x, y, w, h, text, color = 'blue', shape = 'rect', extra = {}) {
  return { id, type: shape, x, y, w, h, text, color, strokeWidth: 2, dashed: false, filled: true, ...extra };
}

function mkSticky(id, x, y, w, h, text, stickyColor = 'yellow') {
  return { id, type: 'sticky', x, y, w, h, text, stickyColor, color: 'ink', strokeWidth: 1.5, dashed: false, filled: true };
}

function mkArrow(id, fromId, toId, label = '', dashed = false, color = 'ink', routing = 'elbow', arrowHead = 'end') {
  return { id, type: 'arrow', fromId, toId, x1: 0, y1: 0, x2: 100, y2: 0, text: label, color, strokeWidth: 2, dashed, routing, arrowHead };
}

export const BOARD_TEMPLATES = [
  {
    id: 'three-tier',
    name: 'Three-Tier Web App',
    desc: 'Users → Cloud CDN → Load Balancer → VPC App Servers → Redis & Postgres Cylinders',
    build() {
      const els = [
        mkBox('n_vpc', 668, 72, 224, 326, 'Private VPC · Compute Tier', 'green', 'frame', { dashed: true }),
        mkBox('n_usr', 65, 192, 108, 110, 'Clients\n(Web/App)', 'ink', 'actor'),
        mkBox('n_cdn', 235, 200, 165, 92, 'CDN Edge\n(CloudFront)', 'blue', 'cloud'),
        mkBox('n_lb', 462, 208, 158, 76, 'Load Balancer\n(ALB)', 'indigo', 'hexagon'),
        mkBox('n_app1', 698, 125, 164, 76, 'App Server #1\n(API / Node)', 'green'),
        mkBox('n_app2', 698, 290, 164, 76, 'App Server #2\n(API / Node)', 'green'),
        mkBox('n_cache', 948, 118, 156, 90, 'Redis Cache\n(80% Hit)', 'orange', 'cylinder'),
        mkBox('n_db', 948, 282, 156, 90, 'Primary DB\n(Postgres)', 'red', 'cylinder'),
        mkSticky('n_note', 60, 355, 255, 115, '⚡ Click Simulate above!\nTry ×10 traffic, hover any shape for quick-connect ports, or click App Server #1 to test failover.', 'yellow'),
        mkArrow('e1', 'n_usr', 'n_cdn', 'HTTPS', false, 'ink', 'elbow'),
        mkArrow('e2', 'n_cdn', 'n_lb', 'Origin', false, 'ink', 'elbow'),
        mkArrow('e3', 'n_lb', 'n_app1', '', false, 'ink', 'elbow'),
        mkArrow('e4', 'n_lb', 'n_app2', '', false, 'ink', 'elbow'),
        mkArrow('e5', 'n_app1', 'n_cache', 'Read', false, 'ink', 'elbow'),
        mkArrow('e6', 'n_app2', 'n_cache', 'Read', false, 'ink', 'elbow'),
        mkArrow('e7', 'n_app1', 'n_db', 'Write', false, 'ink', 'elbow'),
        mkArrow('e8', 'n_app2', 'n_db', 'Write', false, 'ink', 'elbow'),
      ];
      return els;
    },
  },
  {
    id: 'serverless',
    name: 'Serverless REST API',
    desc: 'Actor → API Gateway → Auth + Lambda Functions → DynamoDB Cylinder & SQS Queue',
    build() {
      return [
        mkBox('s_cli', 60, 185, 104, 108, 'Client App', 'ink', 'actor'),
        mkBox('s_gw', 235, 200, 164, 76, 'API Gateway', 'blue', 'hexagon'),
        mkBox('s_auth', 235, 55, 164, 86, 'Auth / Cognito', 'indigo', 'cloud'),
        mkBox('s_fn1', 480, 125, 165, 74, 'Lambda Orders', 'orange'),
        mkBox('s_fn2', 480, 275, 165, 74, 'Lambda Search', 'orange'),
        mkBox('s_ddb', 730, 116, 158, 90, 'DynamoDB', 'green', 'cylinder'),
        mkBox('s_sqs', 730, 275, 165, 74, 'SQS Queue', 'pink', 'parallelogram'),
        mkBox('s_wrk', 960, 275, 155, 74, 'Worker Lambda', 'indigo'),
        mkArrow('se1', 's_cli', 's_gw', 'REST', false, 'ink', 'straight'),
        mkArrow('se2', 's_gw', 's_auth', 'JWT', true, 'ink', 'straight'),
        mkArrow('se3', 's_gw', 's_fn1', '', false, 'ink', 'elbow'),
        mkArrow('se4', 's_gw', 's_fn2', '', false, 'ink', 'elbow'),
        mkArrow('se5', 's_fn1', 's_ddb', '', false, 'ink', 'elbow'),
        mkArrow('se6', 's_fn1', 's_sqs', 'Async', false, 'ink', 'elbow'),
        mkArrow('se7', 's_fn2', 's_ddb', '', false, 'ink', 'elbow'),
        mkArrow('se8', 's_sqs', 's_wrk', '', false, 'ink', 'straight'),
      ];
    },
  },
  {
    id: 'event-driven',
    name: 'Event-Driven Microservices',
    desc: 'Producer → Kafka Event Bus → Fan-out Queues, Workers & S3 Data Lake',
    build() {
      return [
        mkBox('ev_p', 70, 210, 155, 76, 'Order Service\n(Producer)', 'blue'),
        mkBox('ev_bus', 295, 210, 174, 76, 'Kafka / SNS\nEvent Bus', 'indigo', 'hexagon'),
        mkBox('ev_q1', 540, 95, 168, 72, 'Billing Queue', 'orange', 'parallelogram'),
        mkBox('ev_q2', 540, 210, 168, 72, 'Notify Queue', 'orange', 'parallelogram'),
        mkBox('ev_dlq', 540, 330, 168, 72, 'Dead-Letter Q', 'red', 'parallelogram'),
        mkBox('ev_w1', 785, 95, 162, 72, 'Billing Worker', 'green'),
        mkBox('ev_w2', 785, 210, 162, 72, 'Email Worker', 'green'),
        mkBox('ev_s3', 785, 322, 162, 88, 'S3 Audit Lake', 'ink', 'cylinder'),
        mkArrow('ee1', 'ev_p', 'ev_bus', 'Publish', false, 'ink', 'straight'),
        mkArrow('ee2', 'ev_bus', 'ev_q1', '', false, 'ink', 'elbow'),
        mkArrow('ee3', 'ev_bus', 'ev_q2', '', false, 'ink', 'elbow'),
        mkArrow('ee4', 'ev_bus', 'ev_s3', 'Archive', true, 'ink', 'elbow'),
        mkArrow('ee5', 'ev_q1', 'ev_w1', '', false, 'ink', 'straight'),
        mkArrow('ee6', 'ev_q2', 'ev_w2', '', false, 'ink', 'straight'),
        mkArrow('ee7', 'ev_w1', 'ev_dlq', 'Retry Fail', true, 'ink', 'curve'),
      ];
    },
  },
  {
    id: 'er-schema',
    name: 'Database ER Schema',
    desc: 'Draw.io Entity / UML table cards with primary keys and relationships',
    build() {
      return [
        mkBox('er_u', 80, 120, 200, 134, 'Users\nid: UUID (PK)\nemail: varchar\nplan: enum\ncreated_at: timestamp', 'blue', 'card'),
        mkBox('er_o', 370, 120, 206, 134, 'Orders\nid: UUID (PK)\nuser_id: UUID (FK)\ntotal_cents: int\nstatus: enum', 'indigo', 'card'),
        mkBox('er_i', 670, 120, 206, 134, 'OrderItems\nid: UUID (PK)\norder_id: UUID (FK)\nproduct_id: UUID (FK)\nqty: int', 'green', 'card'),
        mkBox('er_p', 670, 315, 206, 124, 'Products\nid: UUID (PK)\nsku: varchar\nprice_cents: int', 'orange', 'card'),
        mkArrow('ere1', 'er_u', 'er_o', '1 : N', false, 'blue', 'elbow'),
        mkArrow('ere2', 'er_o', 'er_i', '1 : N', false, 'indigo', 'elbow'),
        mkArrow('ere3', 'er_p', 'er_i', '1 : N', false, 'orange', 'elbow'),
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
        mkArrow('sme1', 'sm_1', 'sm_2', 'Checkout', false, 'ink', 'straight'),
        mkArrow('sme2', 'sm_2', 'sm_3', 'Yes', false, 'ink', 'elbow'),
        mkArrow('sme3', 'sm_2', 'sm_5', 'Timeout', false, 'ink', 'elbow'),
        mkArrow('sme4', 'sm_3', 'sm_4', 'Ship', false, 'ink', 'straight'),
        mkArrow('sme5', 'sm_4', 'sm_6', 'Return', true, 'ink', 'curve'),
      ];
    },
  },
  {
    id: 'system-canvas',
    name: 'System Design Swimlanes',
    desc: 'Titled Clients / Edge / Services / Data containers + interview notes',
    build() {
      return [
        mkBox('lc_1', 60, 70, 220, 390, '1. Clients', 'ink', 'frame', { dashed: true }),
        mkBox('lc_2', 310, 70, 220, 390, '2. Edge / LB', 'blue', 'frame', { dashed: true }),
        mkBox('lc_3', 560, 70, 240, 390, '3. Services', 'green', 'frame', { dashed: true }),
        mkBox('lc_4', 830, 70, 230, 390, '4. Storage', 'orange', 'frame', { dashed: true }),
        mkSticky('lc_n1', 80, 145, 180, 115, 'Target RPS?\nRead : Write ratio?\nLatency SLA?', 'yellow'),
        mkSticky('lc_n2', 850, 145, 190, 115, 'SQL vs NoSQL?\nReplication?\nBackup & TTL?', 'sky'),
      ];
    },
  },
  {
    id: 'brainstorm',
    name: 'Product Brainstorm Board',
    desc: 'Apple Freeform pastel sticky-note cluster with smooth curved connectors',
    build() {
      return [
        mkBox('bs_core', 420, 195, 220, 86, 'Core Product Goal\n100% Local-First', 'blue', 'rect'),
        mkSticky('bs_1', 120, 85, 210, 125, 'Pain Point:\nPeople hate uploading private PDFs to random sites.', 'peach'),
        mkSticky('bs_2', 120, 265, 210, 125, 'Delight:\nInstant <50ms preview & offline PWA.', 'mint'),
        mkSticky('bs_3', 730, 85, 210, 125, 'Growth:\nTailored OG cards + Show HN launch.', 'yellow'),
        mkSticky('bs_4', 730, 265, 210, 125, 'Trust:\nLive 0 B Uploaded proof pill + open source.', 'lavender'),
        mkArrow('bs_e1', 'bs_1', 'bs_core', '', false, 'ink', 'curve'),
        mkArrow('bs_e2', 'bs_2', 'bs_core', '', false, 'ink', 'curve'),
        mkArrow('bs_e3', 'bs_core', 'bs_3', '', false, 'ink', 'curve'),
        mkArrow('bs_e4', 'bs_core', 'bs_4', '', false, 'ink', 'curve'),
      ];
    },
  },
  {
    id: 'local-first',
    name: 'Sac-Norad Local Architecture',
    desc: 'Zero-upload browser RAM container with Web Crypto & Local Export',
    build() {
      return [
        mkBox('sn_box', 280, 58, 495, 345, '100% Local Browser RAM (0 B Uploaded)', 'blue', 'frame', { dashed: true }),
        mkBox('sn_1', 60, 196, 155, 86, 'User File\n(PDF/XLSX)', 'ink', 'document'),
        mkBox('sn_2', 310, 200, 178, 78, 'Browser Engine\n(ES Modules)', 'blue'),
        mkBox('sn_3', 560, 115, 184, 78, 'Web Crypto\nAES-256-GCM', 'green', 'hexagon'),
        mkBox('sn_4', 560, 285, 184, 78, 'Canvas / PDF-lib\nLocal Export', 'indigo'),
        mkBox('sn_5', 835, 192, 168, 92, 'Saved Locally\n(Disk / PWA)', 'green', 'cylinder'),
        mkArrow('sne1', 'sn_1', 'sn_2', 'Drop', false, 'ink', 'straight'),
        mkArrow('sne2', 'sn_2', 'sn_3', 'Vault', false, 'ink', 'curve'),
        mkArrow('sne3', 'sn_2', 'sn_4', 'Convert', false, 'ink', 'curve'),
        mkArrow('sne4', 'sn_3', 'sn_5', '', false, 'ink', 'curve'),
        mkArrow('sne5', 'sn_4', 'sn_5', '', false, 'ink', 'curve'),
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
  const nodes = new Map();
  for (const el of elements) {
    if (SIM_NODE_TYPES.has(el.type) && !el.dashed) {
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

// =========================================================================
// Native draw.io (.drawio / mxGraph XML) Exporter — Opens in app.diagrams.net
// =========================================================================
function escAttr(s) {
  return String(s ?? '')
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;');
}

export function exportBoardToDrawioXml(elements, dark = false) {
  const idMap = new Map();
  let seq = 2;
  for (const el of elements) {
    if (el.type === 'pen') continue;
    idMap.set(el.id, String(seq++));
  }

  const cells = [
    '        <mxCell id="0" />',
    '        <mxCell id="1" parent="0" />',
  ];

  // Vertices first (preserving z-order so frames sit behind child shapes)
  for (const el of elements) {
    if (el.type === 'arrow' || el.type === 'line' || el.type === 'pen') continue;
    const cid = idMap.get(el.id);
    const cObj = WB_COLORS.find((c) => c.id === el.color) || WB_COLORS[1];
    const stroke = dark ? cObj.dark : cObj.light;
    const fill = el.filled === false ? 'none' : (dark ? cObj.tintDark : cObj.tintLight);
    const fontCol = dark ? '#f5f5f7' : '#1d1d1f';
    const dashed = el.dashed ? 'dashed=1;' : '';
    const sw = el.strokeWidth || 2;

    let style = `rounded=1;whiteSpace=wrap;html=1;arcSize=18;fillColor=${fill};strokeColor=${stroke};strokeWidth=${sw};fontColor=${fontCol};${dashed}`;
    let value = escAttr(el.text || '').replace(/\n/g, '&lt;br&gt;');

    if (el.type === 'ellipse') {
      style = `ellipse;whiteSpace=wrap;html=1;fillColor=${fill};strokeColor=${stroke};strokeWidth=${sw};fontColor=${fontCol};${dashed}`;
    } else if (el.type === 'diamond') {
      style = `rhombus;whiteSpace=wrap;html=1;fillColor=${fill};strokeColor=${stroke};strokeWidth=${sw};fontColor=${fontCol};${dashed}`;
    } else if (el.type === 'cylinder') {
      style = `shape=cylinder3;whiteSpace=wrap;html=1;boundedLbl=1;backgroundOutline=1;size=14;fillColor=${fill};strokeColor=${stroke};strokeWidth=${sw};fontColor=${fontCol};${dashed}`;
    } else if (el.type === 'cloud') {
      style = `ellipse;shape=cloud;whiteSpace=wrap;html=1;fillColor=${fill};strokeColor=${stroke};strokeWidth=${sw};fontColor=${fontCol};${dashed}`;
    } else if (el.type === 'document') {
      style = `shape=document;whiteSpace=wrap;html=1;boundedLbl=1;fillColor=${fill};strokeColor=${stroke};strokeWidth=${sw};fontColor=${fontCol};${dashed}`;
    } else if (el.type === 'hexagon') {
      style = `shape=hexagon;perimeter=hexagonPerimeter2;whiteSpace=wrap;html=1;fixedSize=1;size=18;fillColor=${fill};strokeColor=${stroke};strokeWidth=${sw};fontColor=${fontCol};${dashed}`;
    } else if (el.type === 'parallelogram') {
      style = `shape=parallelogram;perimeter=parallelogramPerimeter;whiteSpace=wrap;html=1;fixedSize=1;size=18;fillColor=${fill};strokeColor=${stroke};strokeWidth=${sw};fontColor=${fontCol};${dashed}`;
    } else if (el.type === 'actor') {
      style = `shape=umlActor;verticalLabelPosition=bottom;verticalAlign=top;html=1;outlineConnect=0;fillColor=${fill};strokeColor=${stroke};strokeWidth=${sw};fontColor=${fontCol};`;
    } else if (el.type === 'frame') {
      style = `swimlane;fontStyle=1;align=left;verticalAlign=top;startSize=30;rounded=1;arcSize=8;html=1;fillColor=${fill};strokeColor=${stroke};strokeWidth=${sw};fontColor=${stroke};${dashed}`;
    } else if (el.type === 'card') {
      const lines = String(el.text || '').split('\n');
      const title = escAttr(lines[0] || 'Entity');
      const body = lines.slice(1).map((l) => escAttr(l)).join('&lt;br&gt;');
      value = `&lt;b&gt;${title}&lt;/b&gt;${body ? `&lt;hr size=&quot;1&quot;&gt;&lt;div style=&quot;text-align:left;padding:2px 6px;&quot;&gt;${body}&lt;/div&gt;` : ''}`;
      style = `rounded=1;whiteSpace=wrap;html=1;align=center;verticalAlign=top;arcSize=10;fillColor=${fill};strokeColor=${stroke};strokeWidth=${sw};fontColor=${fontCol};`;
    } else if (el.type === 'sticky') {
      const st = STICKY_COLORS.find((s) => s.id === el.stickyColor) || STICKY_COLORS[0];
      style = `shape=note;whiteSpace=wrap;html=1;backgroundOutline=1;size=16;align=left;verticalAlign=top;spacingLeft=10;spacingTop=8;fillColor=${st.bg};strokeColor=${st.border};fontColor=${st.text};`;
    } else if (el.type === 'text') {
      style = `text;html=1;align=left;verticalAlign=middle;whiteSpace=wrap;rounded=0;fontStyle=1;fontSize=15;fontColor=${stroke};`;
    }

    const x = Math.round(el.x || 0);
    const y = Math.round(el.y || 0);
    const w = Math.round(el.w || 140);
    const h = Math.round(el.h || 70);
    cells.push(
      `        <mxCell id="${cid}" value="${value}" style="${style}" vertex="1" parent="1">\n` +
      `          <mxGeometry x="${x}" y="${y}" width="${w}" height="${h}" as="geometry" />\n` +
      `        </mxCell>`
    );
  }

  // Edges
  for (const el of elements) {
    if (el.type !== 'arrow' && el.type !== 'line') continue;
    const cid = idMap.get(el.id);
    const cObj = WB_COLORS.find((c) => c.id === el.color) || WB_COLORS[0];
    const stroke = dark ? cObj.dark : cObj.light;
    const sw = el.strokeWidth || 2;
    const routing = el.routing || 'straight';
    const arrowHead = el.arrowHead || (el.type === 'line' ? 'none' : 'end');
    const edgeStyle = routing === 'elbow'
      ? 'edgeStyle=orthogonalEdgeStyle;rounded=1;orthogonalLoop=1;jettySize=auto;'
      : routing === 'curve'
        ? 'curved=1;'
        : '';
    const startA = arrowHead === 'both' ? 'startArrow=classic;startFill=1;' : 'startArrow=none;';
    const endA = arrowHead === 'none' ? 'endArrow=none;' : 'endArrow=classic;endFill=1;';
    const dashed = el.dashed ? 'dashed=1;' : '';
    const portCoord = { n: [0.5, 0], s: [0.5, 1], e: [1, 0.5], w: [0, 0.5] };
    const exitStyle = el.fromPort && portCoord[el.fromPort]
      ? `exitX=${portCoord[el.fromPort][0]};exitY=${portCoord[el.fromPort][1]};exitDx=0;exitDy=0;`
      : '';
    const entryStyle = el.toPort && portCoord[el.toPort]
      ? `entryX=${portCoord[el.toPort][0]};entryY=${portCoord[el.toPort][1]};entryDx=0;entryDy=0;`
      : '';
    const style = `${edgeStyle}${exitStyle}${entryStyle}${startA}${endA}html=1;strokeColor=${stroke};strokeWidth=${sw};${dashed}`;

    const srcAttr = el.fromId && idMap.has(el.fromId) ? ` source="${idMap.get(el.fromId)}"` : '';
    const tgtAttr = el.toId && idMap.has(el.toId) ? ` target="${idMap.get(el.toId)}"` : '';
    const val = escAttr(el.text || '');

    let geom = '          <mxGeometry relative="1" as="geometry" />';
    if (!srcAttr || !tgtAttr) {
      const pts = [];
      if (!srcAttr) pts.push(`            <mxPoint x="${Math.round(el.x1 || 0)}" y="${Math.round(el.y1 || 0)}" as="sourcePoint" />`);
      if (!tgtAttr) pts.push(`            <mxPoint x="${Math.round(el.x2 || 100)}" y="${Math.round(el.y2 || 0)}" as="targetPoint" />`);
      geom = `          <mxGeometry relative="1" as="geometry">\n${pts.join('\n')}\n          </mxGeometry>`;
    }
    cells.push(
      `        <mxCell id="${cid}" value="${val}" style="${style}" edge="1" parent="1"${srcAttr}${tgtAttr}>\n` +
      `${geom}\n` +
      `        </mxCell>`
    );
  }

  return (
    `<?xml version="1.0" encoding="UTF-8"?>\n` +
    `<mxfile host="sac-norad.net" modified="${new Date().toISOString()}" agent="Sac-Norad Local Whiteboard" version="1.0">\n` +
    `  <diagram id="sac-norad-board" name="Whiteboard">\n` +
    `    <mxGraphModel dx="1200" dy="800" grid="1" gridSize="20" guides="1" tooltips="1" connect="1" arrows="1" fold="1" page="0" pageScale="1" pageWidth="1169" pageHeight="827">\n` +
    `      <root>\n${cells.join('\n')}\n      </root>\n` +
    `    </mxGraphModel>\n` +
    `  </diagram>\n` +
    `</mxfile>\n`
  );
}
