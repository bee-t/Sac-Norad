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
  { id: 'yellow', label: 'Butter Yellow', bg: '#fef08a', border: '#eab308', text: '#422006' },
  { id: 'peach', label: 'Warm Rose', bg: '#fecaca', border: '#ef4444', text: '#450a0a' },
  { id: 'sky', label: 'Sky Blue', bg: '#bae6fd', border: '#0284c7', text: '#082f49' },
  { id: 'mint', label: 'Fresh Mint', bg: '#bbf7d0', border: '#16a34a', text: '#052e16' },
  { id: 'lavender', label: 'Soft Lavender', bg: '#e9d5ff', border: '#9333ea', text: '#3b0764' },
  { id: 'cloud', label: 'Paper Gray', bg: '#e5e7eb', border: '#9ca3af', text: '#1f2937' },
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
  // ---- System Design (8 templates) ----
  {
    id: 'three-tier',
    category: 'system',
    name: 'Three-Tier Web App',
    desc: 'Users → Cloud CDN → Load Balancer → VPC App Servers → Redis & Postgres',
    build() {
      return [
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
    },
  },
  {
    id: 'serverless',
    category: 'system',
    name: 'Serverless REST API',
    desc: 'Actor → API Gateway → Auth Cloud + Lambdas → DynamoDB & SQS Queue',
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
        mkArrow('se1', 's_cli', 's_gw', 'REST', false, 'ink', 'elbow'),
        mkArrow('se2', 's_gw', 's_auth', 'JWT', true, 'ink', 'straight'),
        mkArrow('se3', 's_gw', 's_fn1', '', false, 'ink', 'elbow'),
        mkArrow('se4', 's_gw', 's_fn2', '', false, 'ink', 'elbow'),
        mkArrow('se5', 's_fn1', 's_ddb', '', false, 'ink', 'elbow'),
        mkArrow('se6', 's_fn1', 's_sqs', 'Async', false, 'ink', 'elbow'),
        mkArrow('se7', 's_fn2', 's_ddb', '', false, 'ink', 'elbow'),
        mkArrow('se8', 's_sqs', 's_wrk', '', false, 'ink', 'elbow'),
      ];
    },
  },
  {
    id: 'event-driven',
    category: 'system',
    name: 'Event-Driven Microservices',
    desc: 'Producer → Kafka Event Bus → Fan-out Queues, Workers, DLQ & S3 Lake',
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
        mkArrow('ee1', 'ev_p', 'ev_bus', 'Publish', false, 'ink', 'elbow'),
        mkArrow('ee2', 'ev_bus', 'ev_q1', '', false, 'ink', 'elbow'),
        mkArrow('ee3', 'ev_bus', 'ev_q2', '', false, 'ink', 'elbow'),
        mkArrow('ee4', 'ev_bus', 'ev_s3', 'Archive', true, 'ink', 'elbow'),
        mkArrow('ee5', 'ev_q1', 'ev_w1', '', false, 'ink', 'elbow'),
        mkArrow('ee6', 'ev_q2', 'ev_w2', '', false, 'ink', 'elbow'),
        mkArrow('ee7', 'ev_w1', 'ev_dlq', 'Retry Fail', true, 'ink', 'curve'),
      ];
    },
  },
  {
    id: 'microservices',
    category: 'system',
    name: 'Microservices on ECS / K8s',
    desc: 'ALB in front of isolated domain services, each owning its own data store',
    build() {
      return [
        mkBox('ms_vpc', 425, 42, 495, 412, 'ECS / Kubernetes Cluster', 'indigo', 'frame', { dashed: true }),
        mkBox('ms_cli', 48, 200, 102, 108, 'Clients', 'ink', 'actor'),
        mkBox('ms_lb', 210, 214, 156, 76, 'API Gateway\n/ ALB', 'blue', 'hexagon'),
        mkBox('ms_s1', 462, 92, 168, 74, 'Users Service\n(Fargate)', 'green'),
        mkBox('ms_s2', 462, 214, 168, 74, 'Orders Service\n(Fargate)', 'green'),
        mkBox('ms_s3', 462, 336, 168, 74, 'Catalog Service\n(Fargate)', 'green'),
        mkBox('ms_d1', 725, 84, 160, 86, 'Users DB\n(Postgres)', 'orange', 'cylinder'),
        mkBox('ms_d2', 725, 206, 160, 86, 'Orders DB\n(Postgres)', 'red', 'cylinder'),
        mkBox('ms_d3', 725, 328, 160, 86, 'Search Index\n(OpenSearch)', 'blue', 'cylinder'),
        mkArrow('mse1', 'ms_cli', 'ms_lb', 'HTTPS', false, 'ink', 'elbow'),
        mkArrow('mse2', 'ms_lb', 'ms_s1', '/users', false, 'ink', 'elbow'),
        mkArrow('mse3', 'ms_lb', 'ms_s2', '/orders', false, 'ink', 'elbow'),
        mkArrow('mse4', 'ms_lb', 'ms_s3', '/search', false, 'ink', 'elbow'),
        mkArrow('mse5', 'ms_s1', 'ms_d1', '', false, 'ink', 'elbow'),
        mkArrow('mse6', 'ms_s2', 'ms_d2', '', false, 'ink', 'elbow'),
        mkArrow('mse7', 'ms_s3', 'ms_d3', '', false, 'ink', 'elbow'),
      ];
    },
  },
  {
    id: 'analytics',
    category: 'system',
    name: 'Streaming Analytics Pipeline',
    desc: 'Producers → Kinesis → Firehose → S3 Lake → Glue ETL → Warehouse & BI',
    build() {
      return [
        mkBox('an_src', 48, 195, 146, 76, 'App Events\n(Producers)', 'ink', 'actor'),
        mkBox('an_kin', 250, 195, 164, 74, 'Kinesis Stream', 'orange', 'parallelogram'),
        mkBox('an_fh', 475, 195, 160, 74, 'Data Firehose', 'indigo', 'hexagon'),
        mkBox('an_s3', 698, 187, 156, 90, 'S3 Data Lake\n(Parquet)', 'green', 'cylinder'),
        mkBox('an_glue', 698, 60, 156, 70, 'Glue ETL\n(Catalog)', 'blue'),
        mkBox('an_ath', 926, 110, 160, 74, 'Athena SQL', 'blue'),
        mkBox('an_rs', 926, 255, 160, 88, 'Redshift\nWarehouse', 'red', 'cylinder'),
        mkBox('an_bi', 1148, 185, 152, 82, 'BI Dashboard\n(QuickSight)', 'pink', 'document'),
        mkArrow('ane1', 'an_src', 'an_kin', 'Stream', false, 'ink', 'elbow'),
        mkArrow('ane2', 'an_kin', 'an_fh', '', false, 'ink', 'elbow'),
        mkArrow('ane3', 'an_fh', 'an_s3', 'Batch', false, 'ink', 'elbow'),
        mkArrow('ane4', 'an_s3', 'an_glue', 'Crawl', true, 'blue', 'straight'),
        mkArrow('ane5', 'an_s3', 'an_ath', '', false, 'ink', 'elbow'),
        mkArrow('ane6', 'an_s3', 'an_rs', 'COPY', false, 'ink', 'elbow'),
        mkArrow('ane7', 'an_ath', 'an_bi', '', false, 'ink', 'elbow'),
        mkArrow('ane8', 'an_rs', 'an_bi', '', false, 'ink', 'elbow'),
      ];
    },
  },
  {
    id: 'system-canvas',
    category: 'system',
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
    category: 'system',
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
    category: 'system',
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
        mkArrow('sne1', 'sn_1', 'sn_2', 'Drop', false, 'ink', 'elbow'),
        mkArrow('sne2', 'sn_2', 'sn_3', 'Vault', false, 'ink', 'curve'),
        mkArrow('sne3', 'sn_2', 'sn_4', 'Convert', false, 'ink', 'curve'),
        mkArrow('sne4', 'sn_3', 'sn_5', '', false, 'ink', 'curve'),
        mkArrow('sne5', 'sn_4', 'sn_5', '', false, 'ink', 'curve'),
      ];
    },
  },

  // ---- Low-Level Design & Flows (5 templates) ----
  {
    id: 'er-schema',
    category: 'lld',
    name: 'Database ER Schema',
    desc: 'Entity table cards with primary/foreign keys and 1 : N relationships',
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
    id: 'class-diagram',
    category: 'lld',
    name: 'OOP Class Diagram',
    desc: 'Strategy interface, concrete implementations & CheckoutService composition',
    build() {
      return [
        mkBox('cl_svc', 60, 160, 215, 132, 'CheckoutService\n- gateway: PaymentGateway\n- repo: OrderRepo\n+ pay(order): Receipt', 'blue', 'card'),
        mkBox('cl_if', 370, 60, 224, 118, '«interface» PaymentGateway\n+ charge(cents, token)\n+ refund(txId)', 'indigo', 'card'),
        mkBox('cl_st', 290, 260, 198, 116, 'StripeGateway\n- apiKey: string\n+ charge(cents, token)', 'green', 'card'),
        mkBox('cl_pp', 530, 260, 198, 116, 'PayPalGateway\n- clientId: string\n+ charge(cents, token)', 'orange', 'card'),
        mkArrow('cle1', 'cl_svc', 'cl_if', 'uses', false, 'blue', 'elbow'),
        mkArrow('cle2', 'cl_st', 'cl_if', 'implements', true, 'green', 'elbow'),
        mkArrow('cle3', 'cl_pp', 'cl_if', 'implements', true, 'orange', 'elbow'),
      ];
    },
  },
  {
    id: 'sequence',
    category: 'lld',
    name: 'Auth Sequence Flow',
    desc: 'Four participants with vertical lifelines, sync calls & dashed responses',
    build() {
      return [
        mkBox('sq_1', 60, 45, 136, 56, 'Client', 'ink'),
        mkBox('sq_2', 270, 45, 136, 56, 'API Gateway', 'blue'),
        mkBox('sq_3', 480, 45, 136, 56, 'Auth Service', 'indigo'),
        mkBox('sq_4', 690, 45, 136, 56, 'Postgres DB', 'green', 'cylinder'),
        { id: 'sq_l1', type: 'line', x1: 128, y1: 101, x2: 128, y2: 390, text: '', color: 'ink', strokeWidth: 1.5, dashed: true, routing: 'straight', arrowHead: 'none' },
        { id: 'sq_l2', type: 'line', x1: 338, y1: 101, x2: 338, y2: 390, text: '', color: 'blue', strokeWidth: 1.5, dashed: true, routing: 'straight', arrowHead: 'none' },
        { id: 'sq_l3', type: 'line', x1: 548, y1: 101, x2: 548, y2: 390, text: '', color: 'indigo', strokeWidth: 1.5, dashed: true, routing: 'straight', arrowHead: 'none' },
        { id: 'sq_l4', type: 'line', x1: 758, y1: 101, x2: 758, y2: 390, text: '', color: 'green', strokeWidth: 1.5, dashed: true, routing: 'straight', arrowHead: 'none' },
        { id: 'sq_m1', type: 'arrow', x1: 128, y1: 145, x2: 338, y2: 145, text: '1. POST /login', color: 'blue', strokeWidth: 2, dashed: false, routing: 'straight', arrowHead: 'end' },
        { id: 'sq_m2', type: 'arrow', x1: 338, y1: 195, x2: 548, y2: 195, text: '2. Verify Creds', color: 'indigo', strokeWidth: 2, dashed: false, routing: 'straight', arrowHead: 'end' },
        { id: 'sq_m3', type: 'arrow', x1: 548, y1: 245, x2: 758, y2: 245, text: '3. SELECT hash', color: 'green', strokeWidth: 2, dashed: false, routing: 'straight', arrowHead: 'end' },
        { id: 'sq_m4', type: 'arrow', x1: 758, y1: 290, x2: 548, y2: 290, text: '4. User Row', color: 'green', strokeWidth: 2, dashed: true, routing: 'straight', arrowHead: 'end' },
        { id: 'sq_m5', type: 'arrow', x1: 548, y1: 335, x2: 128, y2: 335, text: '5. 200 OK + JWT', color: 'blue', strokeWidth: 2, dashed: true, routing: 'straight', arrowHead: 'end' },
      ];
    },
  },
  {
    id: 'state-machine',
    category: 'lld',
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
        mkArrow('sme1', 'sm_1', 'sm_2', 'Checkout', false, 'ink', 'elbow'),
        mkArrow('sme2', 'sm_2', 'sm_3', 'Yes', false, 'ink', 'elbow'),
        mkArrow('sme3', 'sm_2', 'sm_5', 'Timeout', false, 'ink', 'elbow'),
        mkArrow('sme4', 'sm_3', 'sm_4', 'Ship', false, 'ink', 'elbow'),
        mkArrow('sme5', 'sm_4', 'sm_6', 'Return', true, 'ink', 'curve'),
      ];
    },
  },
  {
    id: 'cicd',
    category: 'lld',
    name: 'CI / CD Release Pipeline',
    desc: 'Git Push → Tests & Build → Staging Canary → Gate Diamond → Production',
    build() {
      return [
        mkBox('ci_1', 55, 190, 140, 74, 'Git Push\n(PR / Main)', 'ink', 'document'),
        mkBox('ci_2', 255, 190, 152, 74, 'Lint & Tests\n(Playwright)', 'blue'),
        mkBox('ci_3', 465, 190, 152, 74, 'Build Image\n(SHA-384)', 'indigo', 'hexagon'),
        mkBox('ci_4', 675, 174, 136, 106, 'Canary\nHealthy?', 'orange', 'diamond'),
        mkBox('ci_5', 885, 115, 156, 74, 'Production\nDeploy', 'green', 'cloud'),
        mkBox('ci_6', 885, 275, 156, 74, 'Auto Rollback\n& Alert', 'red'),
        mkArrow('cie1', 'ci_1', 'ci_2', '', false, 'ink', 'elbow'),
        mkArrow('cie2', 'ci_2', 'ci_3', 'Pass', false, 'green', 'elbow'),
        mkArrow('cie3', 'ci_3', 'ci_4', 'Staging', false, 'ink', 'elbow'),
        mkArrow('cie4', 'ci_4', 'ci_5', 'Yes', false, 'green', 'elbow'),
        mkArrow('cie5', 'ci_4', 'ci_6', 'Error Spike', true, 'red', 'elbow'),
      ];
    },
  },
];

// =========================================================================
// Architecture Playbook — Start from the bottleneck/problem, drop the fix!
// =========================================================================
export const PLAYBOOK_GROUPS = [
  {
    id: 'scaling',
    label: 'Scaling Traffic',
    hint: 'Eliminate single-server limits and offload static assets to the edge.',
    items: [
      {
        id: 'pb-lb',
        name: 'Load Balancer & Scale-Out',
        desc: 'Split incoming requests across stateless app servers behind an ALB.',
        build() {
          return [
            mkBox('p1_c', 40, 120, 92, 98, 'Clients', 'ink', 'actor'),
            mkBox('p1_lb', 185, 134, 146, 70, 'Load Balancer', 'indigo', 'hexagon'),
            mkBox('p1_a1', 395, 72, 148, 66, 'App Server #1', 'green'),
            mkBox('p1_a2', 395, 198, 148, 66, 'App Server #2', 'green'),
            mkArrow('p1_e1', 'p1_c', 'p1_lb', '', false, 'ink', 'elbow'),
            mkArrow('p1_e2', 'p1_lb', 'p1_a1', '', false, 'ink', 'elbow'),
            mkArrow('p1_e3', 'p1_lb', 'p1_a2', '', false, 'ink', 'elbow'),
          ];
        },
      },
      {
        id: 'pb-cdn',
        name: 'Object Storage & CDN',
        desc: 'Serve images, videos & static builds from edge PoPs instead of app servers.',
        build() {
          return [
            mkBox('p2_c', 40, 100, 92, 98, 'Users', 'ink', 'actor'),
            mkBox('p2_cdn', 195, 106, 158, 86, 'CloudFront\nCDN Edge', 'blue', 'cloud'),
            mkBox('p2_s3', 425, 106, 148, 86, 'S3 Bucket\nOrigin', 'green', 'cylinder'),
            mkArrow('p2_e1', 'p2_c', 'p2_cdn', 'Hit (95%)', false, 'blue', 'elbow'),
            mkArrow('p2_e2', 'p2_cdn', 'p2_s3', 'Miss', true, 'ink', 'elbow'),
          ];
        },
      },
      {
        id: 'pb-stateless',
        name: 'Stateless Servers + Shared Session',
        desc: 'Move sessions out of local RAM into Redis so any server can handle any request.',
        build() {
          return [
            mkBox('p3_a1', 60, 66, 150, 66, 'App Node A', 'green'),
            mkBox('p3_a2', 60, 186, 150, 66, 'App Node B', 'green'),
            mkBox('p3_r', 295, 118, 156, 86, 'Shared Redis\nSessions', 'orange', 'cylinder'),
            mkArrow('p3_e1', 'p3_a1', 'p3_r', 'JWT / Sess', false, 'orange', 'elbow'),
            mkArrow('p3_e2', 'p3_a2', 'p3_r', 'JWT / Sess', false, 'orange', 'elbow'),
          ];
        },
      },
    ],
  },
  {
    id: 'database',
    label: 'Database Bottlenecks',
    hint: 'Absorb read spikes and scale write throughput past a single primary.',
    items: [
      {
        id: 'pb-cache',
        name: 'Cache-Aside (Redis)',
        desc: 'Check Redis first on reads; fall back to Primary DB on cache miss.',
        build() {
          return [
            mkBox('p4_a', 50, 128, 152, 70, 'API Service', 'green'),
            mkBox('p4_c', 285, 62, 154, 82, 'Redis Cache\n(TTL 5m)', 'orange', 'cylinder'),
            mkBox('p4_d', 285, 188, 154, 82, 'Primary DB', 'red', 'cylinder'),
            mkArrow('p4_e1', 'p4_a', 'p4_c', '1. Get', false, 'orange', 'elbow'),
            mkArrow('p4_e2', 'p4_a', 'p4_d', '2. Miss', true, 'red', 'elbow'),
          ];
        },
      },
      {
        id: 'pb-replicas',
        name: 'Read Replicas',
        desc: 'Route writes to Primary DB and fan out read-heavy queries to async replicas.',
        build() {
          return [
            mkBox('p5_a', 45, 130, 146, 70, 'App Tier', 'green'),
            mkBox('p5_p', 275, 60, 152, 82, 'Primary DB\n(Writes)', 'red', 'cylinder'),
            mkBox('p5_r1', 275, 192, 152, 82, 'Read Replica #1', 'blue', 'cylinder'),
            mkBox('p5_r2', 495, 192, 152, 82, 'Read Replica #2', 'blue', 'cylinder'),
            mkArrow('p5_e1', 'p5_a', 'p5_p', 'Write', false, 'red', 'elbow'),
            mkArrow('p5_e2', 'p5_a', 'p5_r1', 'Read', false, 'blue', 'elbow'),
            mkArrow('p5_e3', 'p5_p', 'p5_r1', 'WAL Sync', true, 'ink', 'straight'),
            mkArrow('p5_e4', 'p5_p', 'p5_r2', 'WAL Sync', true, 'ink', 'elbow'),
          ];
        },
      },
      {
        id: 'pb-shard',
        name: 'Database Sharding',
        desc: 'Partition data by tenant_id / user_id across independent horizontal shards.',
        build() {
          return [
            mkBox('p6_r', 50, 135, 154, 72, 'Shard Router\n(hash key)', 'indigo', 'hexagon'),
            mkBox('p6_s1', 290, 48, 148, 76, 'Shard 0 (A–H)', 'orange', 'cylinder'),
            mkBox('p6_s2', 290, 136, 148, 76, 'Shard 1 (I–P)', 'orange', 'cylinder'),
            mkBox('p6_s3', 290, 224, 148, 76, 'Shard 2 (Q–Z)', 'orange', 'cylinder'),
            mkArrow('p6_e1', 'p6_r', 'p6_s1', '', false, 'ink', 'elbow'),
            mkArrow('p6_e2', 'p6_r', 'p6_s2', '', false, 'ink', 'elbow'),
            mkArrow('p6_e3', 'p6_r', 'p6_s3', '', false, 'ink', 'elbow'),
          ];
        },
      },
    ],
  },
  {
    id: 'async',
    label: 'Async & Reliability',
    hint: 'Decouple bursty traffic, isolate poison messages, and guarantee event delivery.',
    items: [
      {
        id: 'pb-queue',
        name: 'Message Queue & Workers',
        desc: 'Buffer spiky writes in SQS/Kafka and drain steadily with worker pools.',
        build() {
          return [
            mkBox('p7_p', 45, 118, 144, 70, 'API Producer', 'blue'),
            mkBox('p7_q', 250, 118, 156, 70, 'SQS / Kafka', 'orange', 'parallelogram'),
            mkBox('p7_w1', 470, 68, 146, 66, 'Worker #1', 'green'),
            mkBox('p7_w2', 470, 174, 146, 66, 'Worker #2', 'green'),
            mkArrow('p7_e1', 'p7_p', 'p7_q', 'Enqueue', false, 'ink', 'elbow'),
            mkArrow('p7_e2', 'p7_q', 'p7_w1', '', false, 'ink', 'elbow'),
            mkArrow('p7_e3', 'p7_q', 'p7_w2', '', false, 'ink', 'elbow'),
          ];
        },
      },
      {
        id: 'pb-dlq',
        name: 'Dead-Letter Queue (DLQ)',
        desc: 'Quarantine failed jobs after max retries so poison pills never block the queue.',
        build() {
          return [
            mkBox('p8_q', 45, 118, 150, 70, 'Main Queue', 'orange', 'parallelogram'),
            mkBox('p8_w', 260, 118, 148, 70, 'Consumer\n(3 retries)', 'green'),
            mkBox('p8_d', 475, 118, 154, 70, 'Dead-Letter Q\n(Alert)', 'red', 'parallelogram'),
            mkArrow('p8_e1', 'p8_q', 'p8_w', 'Poll', false, 'ink', 'elbow'),
            mkArrow('p8_e2', 'p8_w', 'p8_d', 'Max Retries', true, 'red', 'elbow'),
          ];
        },
      },
      {
        id: 'pb-outbox',
        name: 'Transactional Outbox',
        desc: 'Commit state + outbox event in one DB transaction, then relay asynchronously.',
        build() {
          return [
            mkBox('p9_s', 40, 120, 142, 70, 'Order Service', 'blue'),
            mkBox('p9_db', 240, 110, 158, 88, 'DB + Outbox\n(1 ACID Tx)', 'green', 'cylinder'),
            mkBox('p9_r', 460, 120, 142, 70, 'Relay Worker', 'indigo'),
            mkBox('p9_b', 658, 120, 146, 70, 'Event Bus', 'orange', 'hexagon'),
            mkArrow('p9_e1', 'p9_s', 'p9_db', 'TX', false, 'green', 'elbow'),
            mkArrow('p9_e2', 'p9_db', 'p9_r', 'CDC / Poll', true, 'ink', 'elbow'),
            mkArrow('p9_e3', 'p9_r', 'p9_b', 'Publish', false, 'orange', 'elbow'),
          ];
        },
      },
    ],
  },
  {
    id: 'resilience',
    label: 'Resilience & Safety',
    hint: 'Protect downstream dependencies from abuse, cascading failures, and blind spots.',
    items: [
      {
        id: 'pb-ratelimit',
        name: 'API Rate Limiter',
        desc: 'Enforce per-user token buckets at the edge and reject floods with HTTP 429.',
        build() {
          return [
            mkBox('p10_c', 40, 124, 92, 98, 'Clients', 'ink', 'actor'),
            mkBox('p10_rl', 195, 126, 154, 92, 'Rate Limiter\n(Redis)', 'indigo', 'diamond'),
            mkBox('p10_ok', 425, 70, 152, 68, 'API Service', 'green'),
            mkBox('p10_no', 425, 198, 152, 68, '429 Too Many\nRequests', 'red'),
            mkArrow('p10_e1', 'p10_c', 'p10_rl', '', false, 'ink', 'elbow'),
            mkArrow('p10_e2', 'p10_rl', 'p10_ok', 'Allow', false, 'green', 'elbow'),
            mkArrow('p10_e3', 'p10_rl', 'p10_no', 'Drop', true, 'red', 'elbow'),
          ];
        },
      },
      {
        id: 'pb-cb',
        name: 'Circuit Breaker',
        desc: 'Trip open on error spikes and serve graceful fallback instead of hanging threads.',
        build() {
          return [
            mkBox('p11_a', 40, 134, 140, 68, 'Caller Service', 'blue'),
            mkBox('p11_cb', 240, 122, 146, 92, 'Circuit\nClosed?', 'orange', 'diamond'),
            mkBox('p11_ok', 460, 68, 152, 68, 'Downstream\nAPI', 'green'),
            mkBox('p11_fb', 460, 198, 152, 68, 'Fallback /\nStale Cache', 'indigo'),
            mkArrow('p11_e1', 'p11_a', 'p11_cb', '', false, 'ink', 'elbow'),
            mkArrow('p11_e2', 'p11_cb', 'p11_ok', 'Closed', false, 'green', 'elbow'),
            mkArrow('p11_e3', 'p11_cb', 'p11_fb', 'Open', true, 'orange', 'elbow'),
          ];
        },
      },
      {
        id: 'pb-obs',
        name: 'Observability & Alerts',
        desc: 'Collect metrics, logs & traces into a dashboard with automated SLO paging.',
        build() {
          return [
            mkBox('p12_s', 45, 120, 144, 70, 'Services', 'green'),
            mkBox('p12_c', 250, 114, 156, 82, 'OTel Collector\n(Metrics/Logs)', 'blue', 'document'),
            mkBox('p12_d', 475, 68, 154, 68, 'Grafana / APM', 'indigo'),
            mkBox('p12_a', 475, 184, 154, 68, 'SLO Pager\n(On-Call)', 'red'),
            mkArrow('p12_e1', 'p12_s', 'p12_c', 'Emit', false, 'ink', 'elbow'),
            mkArrow('p12_e2', 'p12_c', 'p12_d', '', false, 'blue', 'elbow'),
            mkArrow('p12_e3', 'p12_c', 'p12_a', 'p99 > SLO', true, 'red', 'elbow'),
          ];
        },
      },
    ],
  },
];

// =========================================================================
// Grouped System Design "Ask Yourself" Interview Questions
// =========================================================================
export const ASK_GROUPS = [
  {
    id: 'scale',
    label: 'Traffic & Scale',
    hint: 'Size the system before drawing boxes — numbers decide your architecture.',
    color: '#eab308',
    sticky: 'yellow',
    questions: [
      {
        title: 'Peak QPS / RPS Math',
        body: 'Daily actives × actions/day ÷ 86,400 = avg RPS.\nPeak ≈ 3×–5× average.\nWhat breaks first at 10×?',
      },
      {
        title: 'Read : Write Ratio',
        body: '100:1 read-heavy → CDN + Redis + Read Replicas.\nWrite-heavy → Queue + LSM/NoSQL + Sharding.',
      },
      {
        title: 'Availability & SLA',
        body: '99.9% = 43 min/mo · 99.99% = 4.3 min/mo.\nEliminate every single point of failure (SPOF).',
      },
    ],
  },
  {
    id: 'data',
    label: 'Data & Storage',
    hint: 'Pick storage models by access pattern, growth rate, and consistency needs.',
    color: '#0284c7',
    sticky: 'sky',
    questions: [
      {
        title: 'Storage Growth',
        body: '1 KB × 10M writes/day ≈ 3.6 TB/year.\nAdd 3× replication + indexes.\nHot vs cold archive TTL?',
      },
      {
        title: 'Cache Stampede',
        body: 'When a hot Redis key expires:\nUse request coalescing (singleflight), jittered TTL, or stale-while-revalidate.',
      },
      {
        title: 'SQL vs NoSQL',
        body: 'Strong ACID & joins → Postgres/MySQL.\nMassive KV/time-series scale → DynamoDB / Cassandra.',
      },
    ],
  },
  {
    id: 'reliability',
    label: 'Reliability & Failure Modes',
    hint: 'Assume networks drop packets, retries duplicate writes, and nodes die mid-request.',
    color: '#16a34a',
    sticky: 'mint',
    questions: [
      {
        title: 'Idempotency & Retries',
        body: 'Retries create duplicates!\nUse Idempotency-Key + unique DB constraint + transactional outbox.',
      },
      {
        title: 'Backpressure & DLQ',
        body: 'Decouple bursty writes with SQS/Kafka.\nConfigure max retries + Dead-Letter Queue + consumer autoscaling.',
      },
      {
        title: 'Observability & Rollback',
        body: 'Track p50/p95/p99 latency, error rate & saturation.\nUse canary deploys + feature flags for instant rollback.',
      },
    ],
  },
];

// =========================================================================
// Cloud / AWS Service Nodes (color-coded & mapped to smart draw.io shapes)
// =========================================================================
export const CLOUD_GROUPS = [
  {
    id: 'compute',
    label: 'Compute',
    color: 'orange',
    items: [
      { name: 'EC2', shape: 'rect' },
      { name: 'Lambda', shape: 'hexagon' },
      { name: 'ECS / Fargate', shape: 'rect' },
      { name: 'EKS / K8s', shape: 'rect' },
      { name: 'Auto Scaling', shape: 'rect' },
      { name: 'Batch Worker', shape: 'rect' },
    ],
  },
  {
    id: 'storage',
    label: 'Storage',
    color: 'green',
    items: [
      { name: 'S3 Bucket', shape: 'cylinder' },
      { name: 'EBS Volume', shape: 'cylinder' },
      { name: 'EFS', shape: 'cylinder' },
      { name: 'S3 Glacier', shape: 'cylinder' },
    ],
  },
  {
    id: 'database',
    label: 'Database & Cache',
    color: 'blue',
    items: [
      { name: 'RDS Postgres', shape: 'cylinder' },
      { name: 'Aurora', shape: 'cylinder' },
      { name: 'DynamoDB', shape: 'cylinder' },
      { name: 'Redis / ElastiCache', shape: 'cylinder' },
      { name: 'Redshift', shape: 'cylinder' },
      { name: 'OpenSearch', shape: 'cylinder' },
    ],
  },
  {
    id: 'network',
    label: 'Networking & Edge',
    color: 'indigo',
    items: [
      { name: 'Route 53 DNS', shape: 'cloud' },
      { name: 'CloudFront CDN', shape: 'cloud' },
      { name: 'API Gateway', shape: 'hexagon' },
      { name: 'Load Balancer', shape: 'hexagon' },
      { name: 'Private VPC', shape: 'frame' },
      { name: 'Global Accelerator', shape: 'cloud' },
    ],
  },
  {
    id: 'integration',
    label: 'Messaging & Events',
    color: 'pink',
    items: [
      { name: 'SQS Queue', shape: 'parallelogram' },
      { name: 'SNS Topic', shape: 'hexagon' },
      { name: 'Kafka Stream', shape: 'parallelogram' },
      { name: 'EventBridge', shape: 'hexagon' },
      { name: 'Step Functions', shape: 'diamond' },
    ],
  },
  {
    id: 'analytics',
    label: 'Analytics & ETL',
    color: 'blue',
    items: [
      { name: 'Kinesis', shape: 'parallelogram' },
      { name: 'Data Firehose', shape: 'parallelogram' },
      { name: 'Glue ETL', shape: 'hexagon' },
      { name: 'Athena SQL', shape: 'document' },
      { name: 'QuickSight BI', shape: 'document' },
    ],
  },
  {
    id: 'security',
    label: 'Security & Ops',
    color: 'red',
    items: [
      { name: 'IAM', shape: 'hexagon' },
      { name: 'Cognito Auth', shape: 'cloud' },
      { name: 'WAF & Shield', shape: 'cloud' },
      { name: 'Secrets Manager', shape: 'cylinder' },
      { name: 'KMS Keys', shape: 'hexagon' },
      { name: 'CloudWatch', shape: 'document' },
    ],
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
