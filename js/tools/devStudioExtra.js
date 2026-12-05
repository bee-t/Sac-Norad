import { showToast, trackEvent } from '../utils.js';

// =========================================================================
// Offline Reference Datasets (HTTP Status Codes & MIME Types)
// =========================================================================
const HTTP_STATUS_LIST = [
  [100, 'Continue', 'Client may proceed with sending request body'],
  [101, 'Switching Protocols', 'Server is switching protocols (e.g. WebSocket)'],
  [200, 'OK', 'Request succeeded'],
  [201, 'Created', 'Resource successfully created'],
  [202, 'Accepted', 'Request accepted for async processing'],
  [204, 'No Content', 'Success with empty response body'],
  [206, 'Partial Content', 'Byte-range content served'],
  [301, 'Moved Permanently', 'Resource permanently relocated to new URL'],
  [302, 'Found', 'Temporary redirect to another URL'],
  [304, 'Not Modified', 'Cached representation is still fresh'],
  [307, 'Temporary Redirect', 'Temporary redirect preserving HTTP method'],
  [308, 'Permanent Redirect', 'Permanent redirect preserving HTTP method'],
  [400, 'Bad Request', 'Malformed syntax or invalid parameters'],
  [401, 'Unauthorized', 'Authentication credentials missing or invalid'],
  [402, 'Payment Required', 'Reserved for billing / subscription gates'],
  [403, 'Forbidden', 'Authenticated but lacks permission'],
  [404, 'Not Found', 'Target resource does not exist'],
  [405, 'Method Not Allowed', 'HTTP verb not supported on this endpoint'],
  [408, 'Request Timeout', 'Server timed out waiting for client'],
  [409, 'Conflict', 'State conflict (e.g. duplicate key or stale version)'],
  [410, 'Gone', 'Resource permanently deleted'],
  [413, 'Payload Too Large', 'Request body exceeds server size limit'],
  [415, 'Unsupported Media Type', 'Content-Type header not supported'],
  [418, "I'm a teapot", 'RFC 2324 HTCPCP Easter egg'],
  [422, 'Unprocessable Content', 'Valid syntax, failed semantic validation'],
  [429, 'Too Many Requests', 'Rate limit exceeded — retry later'],
  [451, 'Unavailable For Legal Reasons', 'Blocked due to legal demand'],
  [500, 'Internal Server Error', 'Unexpected server-side exception'],
  [501, 'Not Implemented', 'Server does not support requested functionality'],
  [502, 'Bad Gateway', 'Invalid response received from upstream server'],
  [503, 'Service Unavailable', 'Server overloaded or under maintenance'],
  [504, 'Gateway Timeout', 'Upstream server did not respond in time'],
];

const MIME_LIST = [
  ['html', 'text/html', 'HTML document'],
  ['css', 'text/css', 'Cascading Style Sheets'],
  ['js', 'text/javascript', 'JavaScript module / script'],
  ['json', 'application/json', 'JSON structured data'],
  ['xml', 'application/xml', 'XML document'],
  ['csv', 'text/csv', 'Comma-separated values'],
  ['txt', 'text/plain', 'Plain UTF-8 text'],
  ['md', 'text/markdown', 'Markdown document'],
  ['pdf', 'application/pdf', 'Portable Document Format'],
  ['zip', 'application/zip', 'ZIP archive'],
  ['gz', 'application/gzip', 'Gzip compressed stream'],
  ['tar', 'application/x-tar', 'TAR tape archive'],
  ['png', 'image/png', 'Portable Network Graphics'],
  ['jpg', 'image/jpeg', 'JPEG photographic image'],
  ['webp', 'image/webp', 'WebP modern image'],
  ['avif', 'image/avif', 'AVIF image'],
  ['svg', 'image/svg+xml', 'Scalable Vector Graphics'],
  ['gif', 'image/gif', 'GIF raster / animated image'],
  ['ico', 'image/x-icon', 'Favicon icon'],
  ['mp3', 'audio/mpeg', 'MP3 audio'],
  ['wav', 'audio/wav', 'Uncompressed WAV PCM audio'],
  ['ogg', 'audio/ogg', 'Ogg Vorbis / Opus audio'],
  ['mp4', 'video/mp4', 'MPEG-4 video'],
  ['webm', 'video/webm', 'WebM video / audio'],
  ['woff2', 'font/woff2', 'WOFF2 web font'],
  ['wasm', 'application/wasm', 'WebAssembly binary'],
  ['yaml', 'application/yaml', 'YAML configuration'],
  ['sql', 'application/sql', 'SQL query script'],
];

const HTTP_HEADERS_LIST = [
  ['Authorization', 'Credentials for authenticating client (Bearer token / Basic)'],
  ['Cache-Control', 'Directives for browser and CDN caching (max-age, no-store)'],
  ['Content-Type', 'Media type of request/response body (application/json)'],
  ['Accept', 'Preferred response MIME types from client'],
  ['Access-Control-Allow-Origin', 'CORS header specifying allowed requesting origins'],
  ['Content-Security-Policy', 'Controls allowed script/style/connect sources to prevent XSS'],
  ['Strict-Transport-Security', 'HSTS — forces browsers to connect only over HTTPS'],
  ['ETag', 'Entity tag version identifier for conditional caching'],
  ['If-None-Match', 'Conditional GET using previous ETag to return 304 Not Modified'],
  ['Set-Cookie', 'Server directive to store an HTTP cookie (HttpOnly, Secure, SameSite)'],
  ['X-Forwarded-For', 'Originating client IP chain passed by proxies / load balancers'],
  ['User-Agent', 'Client software/browser identification string'],
  ['Content-Encoding', 'Compression algorithm applied to payload (gzip, br, zstd)'],
  ['Location', 'Target URL for 3xx redirects or 201 Created resources'],
  ['Vary', 'Cache key headers (e.g. Accept-Encoding, Origin)'],
  ['Retry-After', 'Seconds or HTTP-date to wait after 429 / 503 response'],
];

const TRACKING_PARAMS = new Set([
  'fbclid', 'gclid', 'dclid', 'gbraid', 'wbraid', 'msclkid',
  'mc_eid', 'mc_cid', 'igshid', 'si', 'ref', 'ref_src',
  'yclid', '_hsenc', '_hsmi', 'spm', 'trk', 'vero_id',
]);

async function copyText(text, label = 'Copied to clipboard') {
  if (!text) return;
  try {
    await navigator.clipboard.writeText(text);
    showToast(label);
  } catch {
    showToast('Select and copy manually');
  }
}

// =========================================================================
// cURL Parser -> fetch() / axios()
// =========================================================================
function tokenizeShell(input) {
  const cleaned = input.replace(/\\\r?\n/g, ' ').trim();
  const tokens = [];
  let cur = '';
  let quote = null;
  for (let i = 0; i < cleaned.length; i++) {
    const ch = cleaned[i];
    if (quote) {
      if (ch === '\\' && quote === '"' && i + 1 < cleaned.length) {
        cur += cleaned[++i];
      } else if (ch === quote) {
        quote = null;
      } else {
        cur += ch;
      }
    } else if (ch === '"' || ch === "'") {
      quote = ch;
    } else if (/\s/.test(ch)) {
      if (cur) {
        tokens.push(cur);
        cur = '';
      }
    } else {
      cur += ch;
    }
  }
  if (cur) tokens.push(cur);
  return tokens;
}

function parseCurlCommand(raw) {
  const tokens = tokenizeShell(raw);
  if (!tokens.length) return null;
  let method = '';
  let url = '';
  const headers = {};
  const dataParts = [];

  for (let i = 0; i < tokens.length; i++) {
    const t = tokens[i];
    if (i === 0 && t.toLowerCase() === 'curl') continue;
    if ((t === '-X' || t === '--request') && tokens[i + 1]) {
      method = tokens[++i].toUpperCase();
    } else if ((t === '-H' || t === '--header') && tokens[i + 1]) {
      const h = tokens[++i];
      const idx = h.indexOf(':');
      if (idx > 0) headers[h.slice(0, idx).trim()] = h.slice(idx + 1).trim();
    } else if ((t === '-d' || t === '--data' || t === '--data-raw' || t === '--data-binary' || t === '--data-urlencode') && tokens[i + 1]) {
      dataParts.push(tokens[++i]);
    } else if ((t === '-u' || t === '--user') && tokens[i + 1]) {
      const creds = tokens[++i];
      headers.Authorization = `Basic ${btoa(creds)}`;
    } else if (t === '--url' && tokens[i + 1]) {
      url = tokens[++i];
    } else if (!t.startsWith('-') && !url && /^https?:\/\//i.test(t)) {
      url = t;
    } else if (!t.startsWith('-') && !url && t.includes('.')) {
      url = `https://${t}`;
    }
  }

  if (!url) return null;
  const body = dataParts.length ? dataParts.join('&') : null;
  if (!method) method = body ? 'POST' : 'GET';
  return { method, url, headers, body };
}

function renderCurlCode(parsed, target) {
  if (!parsed) return '// Paste a valid cURL command (e.g. curl -X POST https://api.example.com ...)';
  const { method, url, headers, body } = parsed;
  let parsedJsonBody = null;
  if (body) {
    try {
      parsedJsonBody = JSON.parse(body);
    } catch {
      parsedJsonBody = null;
    }
  }
  const hasHeaders = Object.keys(headers).length > 0;

  if (target === 'httpie') {
    const parts = [`http ${method} ${url}`];
    for (const [k, v] of Object.entries(headers)) parts.push(`  '${k}:${v}'`);
    if (parsedJsonBody && typeof parsedJsonBody === 'object' && !Array.isArray(parsedJsonBody)) {
      for (const [k, v] of Object.entries(parsedJsonBody)) {
        const sep = typeof v === 'string' ? '=' : ':=';
        parts.push(`  ${k}${sep}${typeof v === 'string' ? JSON.stringify(v) : JSON.stringify(v)}`);
      }
    } else if (body !== null) {
      return `echo ${JSON.stringify(body)} | ${parts.join(' \\\n')}`;
    }
    return parts.join(' \\\n');
  }

  if (target === 'axios') {
    const cfg = [`  method: ${JSON.stringify(method.toLowerCase())},`, `  url: ${JSON.stringify(url)},`];
    if (hasHeaders) {
      cfg.push(`  headers: ${JSON.stringify(headers, null, 2).replace(/\n/g, '\n  ')},`);
    }
    if (body !== null) {
      cfg.push(
        parsedJsonBody !== null
          ? `  data: ${JSON.stringify(parsedJsonBody, null, 2).replace(/\n/g, '\n  ')},`
          : `  data: ${JSON.stringify(body)},`
      );
    }
    return `const { data } = await axios({\n${cfg.join('\n')}\n});\nconsole.log(data);`;
  }

  const opts = [];
  if (method !== 'GET') opts.push(`  method: ${JSON.stringify(method)},`);
  if (hasHeaders) opts.push(`  headers: ${JSON.stringify(headers, null, 2).replace(/\n/g, '\n  ')},`);
  if (body !== null) {
    opts.push(
      parsedJsonBody !== null
        ? `  body: JSON.stringify(${JSON.stringify(parsedJsonBody, null, 2).replace(/\n/g, '\n  ')}),`
        : `  body: ${JSON.stringify(body)},`
    );
  }
  if (!opts.length) {
    return `const res = await fetch(${JSON.stringify(url)});\nconst data = await res.json();`;
  }
  return `const res = await fetch(${JSON.stringify(url)}, {\n${opts.join('\n')}\n});\nconst data = await res.json();`;
}

// =========================================================================
// SQL, JSON -> TypeScript, JSON Flatten/Unflatten/Path, XML & CSS
// =========================================================================
function formatSql(sql) {
  const strings = [];
  let masked = sql.replace(/'(?:''|[^'])*'|"(?:""|[^"])*"/g, (m) => {
    strings.push(m);
    return `__SQLSTR_${strings.length - 1}__`;
  });

  masked = masked.replace(/\s+/g, ' ').trim();

  const clauses = [
    'SELECT', 'FROM', 'WHERE', 'LEFT OUTER JOIN', 'RIGHT OUTER JOIN', 'FULL OUTER JOIN',
    'LEFT JOIN', 'RIGHT JOIN', 'INNER JOIN', 'CROSS JOIN', 'OUTER JOIN', 'JOIN',
    'GROUP BY', 'ORDER BY', 'HAVING', 'LIMIT', 'OFFSET', 'UNION ALL', 'UNION',
    'INSERT INTO', 'VALUES', 'UPDATE', 'SET', 'DELETE FROM', 'RETURNING',
  ];
  const subClauses = ['AND', 'OR', 'ON'];
  const keywords = ['AS', 'DISTINCT', 'ASC', 'DESC', 'IN', 'IS', 'NOT', 'NULL', 'LIKE', 'ILIKE', 'BETWEEN', 'CASE', 'WHEN', 'THEN', 'ELSE', 'END', 'COUNT', 'SUM', 'AVG', 'MIN', 'MAX'];

  for (const kw of [...clauses, ...subClauses, ...keywords]) {
    const rx = new RegExp(`\\b${kw.replace(/ /g, '\\s+')}\\b`, 'gi');
    masked = masked.replace(rx, kw);
  }

  for (const cl of clauses) {
    const rx = new RegExp(`\\s+(${cl.replace(/ /g, '\\s+')})\\b`, 'g');
    masked = masked.replace(rx, `\n$1`);
  }
  for (const sc of subClauses) {
    const rx = new RegExp(`\\s+(${sc})\\b`, 'g');
    masked = masked.replace(rx, `\n  $1`);
  }

  // Indent SELECT column lists cleanly
  masked = masked
    .split('\n')
    .map((line) => {
      if (line.startsWith('SELECT ')) {
        const cols = line.slice(7).split(/,\s*/);
        if (cols.length > 1) return `SELECT\n  ${cols.join(',\n  ')}`;
      }
      return line;
    })
    .join('\n');

  return masked.replace(/__SQLSTR_(\d+)__/g, (_, i) => strings[Number(i)]);
}

function minifySql(sql) {
  const strings = [];
  let masked = sql
    .replace(/--[^\n]*/g, ' ')
    .replace(/\/\*[\s\S]*?\*\//g, ' ')
    .replace(/'(?:''|[^'])*'|"(?:""|[^"])*"/g, (m) => {
      strings.push(m);
      return `__SQLSTR_${strings.length - 1}__`;
    });
  masked = masked.replace(/\s+/g, ' ').replace(/\s*([(),;])\s*/g, '$1 ').replace(/\s+;/g, ';').trim();
  return masked.replace(/__SQLSTR_(\d+)__/g, (_, i) => strings[Number(i)]);
}

function toPascal(name) {
  const cleaned = String(name || 'Root')
    .replace(/[^a-zA-Z0-9]+/g, ' ')
    .trim()
    .split(/\s+/)
    .map((w) => w.charAt(0).toUpperCase() + w.slice(1))
    .join('');
  return cleaned && /^[A-Za-z_]/.test(cleaned) ? cleaned : `Item${cleaned}`;
}

function jsonToTypeScript(data, rootName = 'Root') {
  const interfaces = [];
  const usedNames = new Set();

  function allocName(base) {
    let candidate = toPascal(base);
    let idx = 2;
    while (usedNames.has(candidate)) {
      candidate = `${toPascal(base)}${idx++}`;
    }
    usedNames.add(candidate);
    return candidate;
  }

  function inferType(val, hint) {
    if (val === null) return 'null';
    if (Array.isArray(val)) {
      if (!val.length) return 'unknown[]';
      const elemTypes = Array.from(new Set(val.map((item) => inferType(item, `${hint}Item`))));
      return elemTypes.length === 1 ? `${elemTypes[0]}[]` : `(${elemTypes.join(' | ')})[]`;
    }
    const t = typeof val;
    if (t === 'string' || t === 'number' || t === 'boolean') return t;
    if (t === 'object') {
      const ifaceName = allocName(hint);
      const lines = Object.entries(val).map(([k, v]) => {
        const safeKey = /^[A-Za-z_$][A-Za-z0-9_$]*$/.test(k) ? k : JSON.stringify(k);
        return `  ${safeKey}: ${inferType(v, k)};`;
      });
      interfaces.push(`export interface ${ifaceName} {\n${lines.join('\n')}\n}`);
      return ifaceName;
    }
    return 'unknown';
  }

  const rootType = inferType(data, rootName);
  if (!interfaces.length) return `export type ${rootName} = ${rootType};`;
  return interfaces.reverse().join('\n\n');
}

function flattenJson(obj, prefix = '', out = {}) {
  if (obj === null || typeof obj !== 'object') {
    out[prefix || 'value'] = obj;
    return out;
  }
  if (Array.isArray(obj)) {
    if (!obj.length) out[prefix] = [];
    obj.forEach((v, i) => flattenJson(v, prefix ? `${prefix}.${i}` : String(i), out));
  } else {
    const entries = Object.entries(obj);
    if (!entries.length && prefix) out[prefix] = {};
    for (const [k, v] of entries) {
      flattenJson(v, prefix ? `${prefix}.${k}` : k, out);
    }
  }
  return out;
}

function unflattenJson(flat) {
  const result = {};
  for (const [path, value] of Object.entries(flat)) {
    const parts = path.split('.');
    let cur = result;
    for (let i = 0; i < parts.length; i++) {
      const key = parts[i];
      const isLast = i === parts.length - 1;
      if (isLast) {
        cur[key] = value;
      } else {
        const nextIsIdx = /^\d+$/.test(parts[i + 1]);
        if (cur[key] === undefined || typeof cur[key] !== 'object') {
          cur[key] = nextIsIdx ? [] : {};
        }
        cur = cur[key];
      }
    }
  }
  return result;
}

function queryJsonPath(data, expr) {
  let path = (expr || '').trim();
  if (!path || path === '$') return data;
  if (path.startsWith('$.')) path = path.slice(2);
  else if (path.startsWith('$')) path = path.slice(1);

  const tokens = [];
  const rx = /\[(\*|\d+|"[^"]*"|'[^']*')\]|\.?([^.\[\]]+)/g;
  let m;
  while ((m = rx.exec(path)) !== null) {
    if (m[1] !== undefined) {
      const raw = m[1];
      if (raw === '*') tokens.push({ type: 'wildcard' });
      else if (/^\d+$/.test(raw)) tokens.push({ type: 'index', value: Number(raw) });
      else tokens.push({ type: 'prop', value: raw.slice(1, -1) });
    } else if (m[2] !== undefined) {
      if (m[2] === '*') tokens.push({ type: 'wildcard' });
      else tokens.push({ type: 'prop', value: m[2] });
    }
  }

  let current = [data];
  for (const tok of tokens) {
    const next = [];
    for (const node of current) {
      if (node === null || node === undefined) continue;
      if (tok.type === 'wildcard') {
        if (Array.isArray(node)) next.push(...node);
        else if (typeof node === 'object') next.push(...Object.values(node));
      } else if (tok.type === 'index') {
        if (Array.isArray(node) && tok.value < node.length) next.push(node[tok.value]);
      } else if (tok.type === 'prop') {
        if (typeof node === 'object' && tok.value in node) next.push(node[tok.value]);
      }
    }
    current = next;
  }
  return current.length === 1 && !path.includes('*') ? current[0] : current;
}

function formatXml(xmlStr) {
  const parser = new DOMParser();
  const doc = parser.parseFromString(xmlStr.trim(), 'application/xml');
  const err = doc.querySelector('parsererror');
  if (err) throw new Error(err.textContent.replace(/\s+/g, ' ').slice(0, 140));

  const serializer = new XMLSerializer();
  const raw = serializer.serializeToString(doc).replace(/>\s*</g, '><');
  const tokens = raw.replace(/(>)(<)(\/*)/g, '$1\n$2$3').split('\n');
  let pad = 0;
  return tokens
    .map((line) => {
      let indent = 0;
      if (/^<\/\w/.test(line)) pad = Math.max(0, pad - 1);
      else if (/^<\w[^>]*[^/]>$/.test(line) && !/<\/\w+>$/.test(line)) indent = 1;
      const out = `${'  '.repeat(pad)}${line}`;
      pad += indent;
      return out;
    })
    .join('\n');
}

function formatCss(css) {
  let depth = 0;
  const clean = css
    .replace(/\s+/g, ' ')
    .replace(/\s*\{\s*/g, ' {\n')
    .replace(/\s*;\s*/g, ';\n')
    .replace(/\s*\}\s*/g, '\n}\n');
  return clean
    .split('\n')
    .map((raw) => raw.trim())
    .filter(Boolean)
    .map((line) => {
      if (line.startsWith('}')) depth = Math.max(0, depth - 1);
      const out = `${'  '.repeat(depth)}${line}`;
      if (line.endsWith('{')) depth++;
      return out;
    })
    .join('\n');
}

function minifyCss(css) {
  return css
    .replace(/\/\*[\s\S]*?\*\//g, '')
    .replace(/\s+/g, ' ')
    .replace(/\s*([{:;,}])\s*/g, '$1')
    .replace(/;}/g, '}')
    .trim();
}

// =========================================================================
// Text & 12 Case Converters
// =========================================================================
function splitWords(str) {
  return (str || '')
    .replace(/([a-z0-9])([A-Z])/g, '$1 $2')
    .replace(/([A-Z]+)([A-Z][a-z])/g, '$1 $2')
    .replace(/[_\-./\\]+/g, ' ')
    .trim()
    .split(/\s+/)
    .filter(Boolean);
}

function buildCaseVariants(raw) {
  const words = splitWords(raw);
  const lower = words.map((w) => w.toLowerCase());
  const cap = (w) => (w ? w.charAt(0).toUpperCase() + w.slice(1).toLowerCase() : '');
  const slug = (raw || '')
    .normalize('NFKD')
    .replace(/[\u0300-\u036f]/g, '')
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '');

  return [
    ['camelCase', lower.map((w, i) => (i === 0 ? w : cap(w))).join('')],
    ['PascalCase', lower.map(cap).join('')],
    ['snake_case', lower.join('_')],
    ['kebab-case', lower.join('-')],
    ['CONSTANT_CASE', lower.map((w) => w.toUpperCase()).join('_')],
    ['dot.case', lower.join('.')],
    ['path/case', lower.join('/')],
    ['Title Case', lower.map(cap).join(' ')],
    ['Sentence case', lower.length ? `${cap(lower[0])}${lower.length > 1 ? ' ' + lower.slice(1).join(' ') : ''}` : ''],
    ['UPPERCASE', (raw || '').toUpperCase()],
    ['lowercase', (raw || '').toLowerCase()],
    ['url-slug', slug],
  ];
}

// =========================================================================
// IPv4 CIDR / Subnet Calculator & SemVer Parser
// =========================================================================
function intToIpv4(n) {
  return [(n >>> 24) & 255, (n >>> 16) & 255, (n >>> 8) & 255, n & 255].join('.');
}

function calcIpv4Cidr(input) {
  const m = (input || '').trim().match(/^(\d{1,3})\.(\d{1,3})\.(\d{1,3})\.(\d{1,3})\/(\d{1,2})$/);
  if (!m) return null;
  const octets = [Number(m[1]), Number(m[2]), Number(m[3]), Number(m[4])];
  const prefix = Number(m[5]);
  if (octets.some((o) => o < 0 || o > 255) || prefix < 0 || prefix > 32) return null;

  const ipInt = (((octets[0] << 24) | (octets[1] << 16) | (octets[2] << 8) | octets[3]) >>> 0);
  const maskInt = prefix === 0 ? 0 : ((0xffffffff << (32 - prefix)) >>> 0);
  const wildcardInt = (~maskInt) >>> 0;
  const netInt = (ipInt & maskInt) >>> 0;
  const bcastInt = (netInt | wildcardInt) >>> 0;
  const total = Math.pow(2, 32 - prefix);

  let usable;
  let firstHost;
  let lastHost;
  if (prefix === 32) {
    usable = 1;
    firstHost = intToIpv4(netInt);
    lastHost = intToIpv4(netInt);
  } else if (prefix === 31) {
    usable = 2; // RFC 3021 point-to-point
    firstHost = intToIpv4(netInt);
    lastHost = intToIpv4(bcastInt);
  } else {
    usable = Math.max(0, total - 2);
    firstHost = intToIpv4((netInt + 1) >>> 0);
    lastHost = intToIpv4((bcastInt - 1) >>> 0);
  }

  let scope = 'Public';
  if (octets[0] === 10 || (octets[0] === 172 && octets[1] >= 16 && octets[1] <= 31) || (octets[0] === 192 && octets[1] === 168)) {
    scope = 'Private (RFC 1918)';
  } else if (octets[0] === 127) {
    scope = 'Loopback';
  } else if (octets[0] === 169 && octets[1] === 254) {
    scope = 'Link-Local';
  } else if (octets[0] === 100 && octets[1] >= 64 && octets[1] <= 127) {
    scope = 'CGNAT (RFC 6598)';
  }

  const binMask = maskInt
    .toString(2)
    .padStart(32, '0')
    .replace(/(.{8})/g, '$1.')
    .slice(0, -1);

  return [
    `Network:      ${intToIpv4(netInt)}/${prefix}`,
    `Broadcast:    ${intToIpv4(bcastInt)}`,
    `Subnet Mask:  ${intToIpv4(maskInt)}`,
    `Wildcard:     ${intToIpv4(wildcardInt)}`,
    `Usable Range: ${firstHost} – ${lastHost}`,
    `Usable Hosts: ${usable.toLocaleString()} (of ${total.toLocaleString()} total)`,
    `Scope:        ${scope}`,
    `Binary Mask:  ${binMask}`,
  ].join('\n');
}

function parseSemver(str) {
  const m = (str || '').trim().match(/^v?(\d+)\.(\d+)\.(\d+)(?:-([0-9A-Za-z.-]+))?(?:\+([0-9A-Za-z.-]+))?$/);
  if (!m) return null;
  return {
    major: Number(m[1]),
    minor: Number(m[2]),
    patch: Number(m[3]),
    pre: m[4] ? m[4].split('.') : [],
    build: m[5] || '',
  };
}

function compareSemver(a, b) {
  if (a.major !== b.major) return a.major - b.major;
  if (a.minor !== b.minor) return a.minor - b.minor;
  if (a.patch !== b.patch) return a.patch - b.patch;
  if (!a.pre.length && !b.pre.length) return 0;
  if (!a.pre.length) return 1;
  if (!b.pre.length) return -1;
  const len = Math.max(a.pre.length, b.pre.length);
  for (let i = 0; i < len; i++) {
    if (a.pre[i] === undefined) return -1;
    if (b.pre[i] === undefined) return 1;
    const na = /^\d+$/.test(a.pre[i]);
    const nb = /^\d+$/.test(b.pre[i]);
    if (na && nb) {
      const diff = Number(a.pre[i]) - Number(b.pre[i]);
      if (diff !== 0) return diff;
    } else if (na !== nb) {
      return na ? -1 : 1;
    } else if (a.pre[i] !== b.pre[i]) {
      return a.pre[i] < b.pre[i] ? -1 : 1;
    }
  }
  return 0;
}

// =========================================================================
// Main Initializer for Dev Studio Tabs 5–8
// =========================================================================
export function initDevStudioExtra() {
  // -----------------------------------------------------------------------
  // TAB 5: URL Parser, Tracking Cleaner, UTM Builder, cURL & HTTP/MIME
  // -----------------------------------------------------------------------
  const urlParseIn = document.getElementById('dev-url-parse-in');
  const urlPartsEl = document.getElementById('dev-url-parts');
  const urlStripBtn = document.getElementById('dev-url-strip');
  const urlCopyBtn = document.getElementById('dev-url-copy');
  const utmSrc = document.getElementById('dev-utm-src');
  const utmMed = document.getElementById('dev-utm-med');
  const utmCmp = document.getElementById('dev-utm-cmp');
  const qsExtra = document.getElementById('dev-qs-extra');
  const utmBuildBtn = document.getElementById('dev-utm-build');
  const utmOut = document.getElementById('dev-utm-out');

  function syncUrlParser() {
    if (!urlParseIn || !urlPartsEl) return;
    const raw = urlParseIn.value.trim();
    if (!raw) {
      urlPartsEl.textContent = '—';
      return;
    }
    try {
      const u = new URL(raw);
      const params = Array.from(u.searchParams.entries());
      const lines = [
        `Protocol: ${u.protocol}`,
        `Host:     ${u.host}${u.port ? ` (port ${u.port})` : ''}`,
        `Path:     ${u.pathname}`,
        `Hash:     ${u.hash || '(none)'}`,
        `Params (${params.length}):`,
      ];
      if (!params.length) {
        lines.push('  (none)');
      } else {
        for (const [k, v] of params) {
          const isTracker = k.toLowerCase().startsWith('utm_') || TRACKING_PARAMS.has(k.toLowerCase());
          lines.push(`  ${k} = ${v}${isTracker ? '  [tracker]' : ''}`);
        }
      }
      urlPartsEl.textContent = lines.join('\n');
    } catch {
      urlPartsEl.textContent = '✕ Invalid URL (include https://)';
    }
  }

  if (urlParseIn) {
    urlParseIn.addEventListener('input', syncUrlParser);
    syncUrlParser();
  }

  if (urlStripBtn && urlParseIn) {
    urlStripBtn.addEventListener('click', () => {
      try {
        const u = new URL(urlParseIn.value.trim());
        const toDelete = [];
        for (const [k] of u.searchParams.entries()) {
          const lk = k.toLowerCase();
          if (lk.startsWith('utm_') || TRACKING_PARAMS.has(lk)) toDelete.push(k);
        }
        toDelete.forEach((k) => u.searchParams.delete(k));
        urlParseIn.value = u.toString();
        syncUrlParser();
        showToast(
          toDelete.length
            ? `Stripped ${toDelete.length} tracking parameter${toDelete.length === 1 ? '' : 's'}`
            : 'No tracking parameters found'
        );
        trackEvent('dev_url_strip', { count: toDelete.length });
      } catch {
        showToast('Enter a valid URL starting with https://');
      }
    });
  }

  if (urlCopyBtn && urlParseIn) {
    urlCopyBtn.addEventListener('click', () => copyText(urlParseIn.value.trim(), 'Copied URL'));
  }

  if (utmBuildBtn && urlParseIn && utmOut) {
    utmBuildBtn.addEventListener('click', () => {
      try {
        const u = new URL(urlParseIn.value.trim() || 'https://sac-norad.net');
        if (utmSrc?.value.trim()) u.searchParams.set('utm_source', utmSrc.value.trim());
        if (utmMed?.value.trim()) u.searchParams.set('utm_medium', utmMed.value.trim());
        if (utmCmp?.value.trim()) u.searchParams.set('utm_campaign', utmCmp.value.trim());
        if (qsExtra?.value.trim()) {
          qsExtra.value
            .split(/[,&\n]+/)
            .map((s) => s.trim())
            .filter(Boolean)
            .forEach((pair) => {
              const eq = pair.indexOf('=');
              if (eq > 0) u.searchParams.set(pair.slice(0, eq).trim(), pair.slice(eq + 1).trim());
            });
        }
        utmOut.textContent = u.toString();
        copyText(u.toString(), 'Built & copied UTM URL');
      } catch {
        showToast('Enter a valid base URL above first');
      }
    });
  }

  // cURL -> fetch / axios
  const curlIn = document.getElementById('dev-curl-in');
  const curlTarget = document.getElementById('dev-curl-target');
  const curlOut = document.getElementById('dev-curl-out');
  const curlCopyBtn = document.getElementById('dev-curl-copy');

  function syncCurl() {
    if (!curlIn || !curlOut) return;
    const parsed = parseCurlCommand(curlIn.value);
    curlOut.textContent = renderCurlCode(parsed, curlTarget ? curlTarget.value : 'fetch');
  }

  if (curlIn) {
    curlIn.addEventListener('input', syncCurl);
    if (curlTarget) curlTarget.addEventListener('change', syncCurl);
    syncCurl();
  }
  if (curlCopyBtn && curlOut) {
    curlCopyBtn.addEventListener('click', () => copyText(curlOut.textContent, 'Copied generated code'));
  }

  // HTTP Status & MIME Search
  const httpSearch = document.getElementById('dev-http-search');
  const httpResults = document.getElementById('dev-http-results');

  function syncHttpSearch() {
    if (!httpResults) return;
    const q = (httpSearch?.value || '').trim().toLowerCase();
    const statusHits = HTTP_STATUS_LIST.filter(
      ([code, title, desc]) =>
        !q || String(code).includes(q) || title.toLowerCase().includes(q) || desc.toLowerCase().includes(q)
    );
    const headerHits = HTTP_HEADERS_LIST.filter(
      ([name, desc]) => !q || name.toLowerCase().includes(q) || desc.toLowerCase().includes(q)
    );
    const mimeHits = MIME_LIST.filter(
      ([ext, mime, desc]) =>
        !q || ext.includes(q.replace(/^\./, '')) || mime.toLowerCase().includes(q) || desc.toLowerCase().includes(q)
    );

    const lines = [];
    if (statusHits.length) {
      lines.push('HTTP Status Codes:');
      statusHits.slice(0, q ? 10 : 5).forEach(([c, t, d]) => lines.push(`  ${c} ${t} — ${d}`));
    }
    if (headerHits.length) {
      if (lines.length) lines.push('');
      lines.push('HTTP Headers:');
      headerHits.slice(0, q ? 10 : 4).forEach(([n, d]) => lines.push(`  ${n} — ${d}`));
    }
    if (mimeHits.length) {
      if (lines.length) lines.push('');
      lines.push('MIME Types:');
      mimeHits.slice(0, q ? 10 : 5).forEach(([e, m, d]) => lines.push(`  .${e.padEnd(5)} → ${m} (${d})`));
    }
    httpResults.textContent = lines.length ? lines.join('\n') : 'No matching HTTP status codes, headers, or MIME types.';
  }

  if (httpSearch) httpSearch.addEventListener('input', syncHttpSearch);
  syncHttpSearch();

  // -----------------------------------------------------------------------
  // TAB 6: Code & SQL
  // -----------------------------------------------------------------------
  const codeIn = document.getElementById('dev-code-in');
  const codeOut = document.getElementById('dev-code-out');
  const sqlFmtBtn = document.getElementById('dev-sql-fmt');
  const sqlMinBtn = document.getElementById('dev-sql-min');
  const jsonTsBtn = document.getElementById('dev-json-ts');
  const jsonFlatBtn = document.getElementById('dev-json-flat');
  const jsonUnflatBtn = document.getElementById('dev-json-unflat');
  const xmlFmtBtn = document.getElementById('dev-xml-fmt');
  const cssFmtBtn = document.getElementById('dev-css-fmt');
  const cssMinBtn = document.getElementById('dev-css-min');
  const jpathIn = document.getElementById('dev-jpath-in');
  const jpathRunBtn = document.getElementById('dev-jpath-run');
  const codeCopyBtn = document.getElementById('dev-code-copy');

  if (sqlFmtBtn) {
    sqlFmtBtn.addEventListener('click', () => {
      codeOut.value = formatSql(codeIn.value);
      trackEvent('dev_code', { op: 'sql_fmt' });
    });
  }
  if (sqlMinBtn) {
    sqlMinBtn.addEventListener('click', () => {
      codeOut.value = minifySql(codeIn.value);
      trackEvent('dev_code', { op: 'sql_min' });
    });
  }
  if (jsonTsBtn) {
    jsonTsBtn.addEventListener('click', () => {
      try {
        const parsed = JSON.parse(codeIn.value);
        codeOut.value = jsonToTypeScript(parsed, 'Root');
        trackEvent('dev_code', { op: 'json_ts' });
      } catch {
        showToast('Paste valid JSON into Input first');
      }
    });
  }
  if (jsonFlatBtn) {
    jsonFlatBtn.addEventListener('click', () => {
      try {
        const parsed = JSON.parse(codeIn.value);
        codeOut.value = JSON.stringify(flattenJson(parsed), null, 2);
        trackEvent('dev_code', { op: 'json_flat' });
      } catch {
        showToast('Paste valid JSON into Input first');
      }
    });
  }
  if (jsonUnflatBtn) {
    jsonUnflatBtn.addEventListener('click', () => {
      try {
        const parsed = JSON.parse(codeIn.value);
        codeOut.value = JSON.stringify(unflattenJson(parsed), null, 2);
        trackEvent('dev_code', { op: 'json_unflat' });
      } catch {
        showToast('Paste valid flattened JSON object into Input');
      }
    });
  }
  if (xmlFmtBtn) {
    xmlFmtBtn.addEventListener('click', () => {
      try {
        codeOut.value = formatXml(codeIn.value);
        trackEvent('dev_code', { op: 'xml_fmt' });
      } catch (err) {
        showToast(err.message || 'Invalid XML input');
      }
    });
  }
  if (cssFmtBtn) {
    cssFmtBtn.addEventListener('click', () => {
      codeOut.value = formatCss(codeIn.value);
      trackEvent('dev_code', { op: 'css_fmt' });
    });
  }
  if (cssMinBtn) {
    cssMinBtn.addEventListener('click', () => {
      codeOut.value = minifyCss(codeIn.value);
      trackEvent('dev_code', { op: 'css_min' });
    });
  }
  if (jpathRunBtn) {
    jpathRunBtn.addEventListener('click', () => {
      try {
        const parsed = JSON.parse(codeIn.value);
        const res = queryJsonPath(parsed, jpathIn?.value || '$');
        codeOut.value = JSON.stringify(res, null, 2);
        trackEvent('dev_code', { op: 'json_path' });
      } catch {
        showToast('Paste valid JSON into Input to run JSON Path');
      }
    });
  }
  if (codeCopyBtn && codeOut) {
    codeCopyBtn.addEventListener('click', () => copyText(codeOut.value, 'Copied code output'));
  }

  // -----------------------------------------------------------------------
  // TAB 7: Text & 12 Case Converters
  // -----------------------------------------------------------------------
  const txtIn = document.getElementById('dev-txt-in');
  const txtStats = document.getElementById('dev-text-stats');
  const caseGrid = document.getElementById('dev-case-grid');
  const txtSortBtn = document.getElementById('dev-txt-sort');
  const txtDedupBtn = document.getElementById('dev-txt-dedup');
  const txtTrimBtn = document.getElementById('dev-txt-trim');
  const txtStripHtmlBtn = document.getElementById('dev-txt-striphtml');
  const txtEmailsBtn = document.getElementById('dev-txt-emails');
  const txtUrlsBtn = document.getElementById('dev-txt-urls');
  const txtWsBtn = document.getElementById('dev-txt-ws');
  const txtWsOut = document.getElementById('dev-txt-ws-out');
  const txtCopyBtn = document.getElementById('dev-txt-copy');

  function syncWhitespace() {
    if (!txtWsOut || txtWsOut.classList.contains('hidden') || !txtIn) return;
    const raw = txtIn.value;
    const spaces = (raw.match(/ /g) || []).length;
    const tabs = (raw.match(/\t/g) || []).length;
    const crlf = (raw.match(/\r\n/g) || []).length;
    const lf = (raw.match(/(?<!\r)\n/g) || []).length;
    const vis = raw
      .replace(/\r\n/g, '␍↵\n')
      .replace(/\n/g, '↵\n')
      .replace(/\t/g, '→   ')
      .replace(/ /g, '·');
    txtWsOut.textContent = `[spaces=${spaces} · tabs=${tabs} · LF=${lf} · CRLF=${crlf}]\n${vis}`;
  }

  function syncTextTools() {
    if (!txtIn) return;
    const val = txtIn.value;
    const words = val.trim() ? val.trim().split(/\s+/).length : 0;
    const lines = val ? val.split(/\r?\n/).length : 0;
    const mins = Math.max(1, Math.ceil(words / 220));
    if (txtStats) {
      txtStats.textContent = `${words} word${words === 1 ? '' : 's'} · ${val.length} chars · ${lines} line${lines === 1 ? '' : 's'} · ~${mins} min read`;
    }
    if (caseGrid) {
      const firstLine = val.split(/\r?\n/).find((l) => l.trim()) || val;
      const variants = buildCaseVariants(firstLine);
      caseGrid.innerHTML = '';
      for (const [name, outVal] of variants) {
        const card = document.createElement('button');
        card.type = 'button';
        card.className = 'dev-case-card';
        card.dataset.caseName = name;
        const nameEl = document.createElement('span');
        nameEl.className = 'dev-case-name';
        nameEl.textContent = name;
        const valEl = document.createElement('span');
        valEl.className = 'dev-case-val';
        valEl.textContent = outVal || '—';
        card.append(nameEl, valEl);
        card.addEventListener('click', () => copyText(outVal, `Copied ${name}`));
        caseGrid.appendChild(card);
      }
    }
  }

  if (txtIn) {
    txtIn.addEventListener('input', () => {
      syncTextTools();
      syncWhitespace();
    });
    syncTextTools();
  }
  if (txtWsBtn && txtWsOut) {
    txtWsBtn.addEventListener('click', () => {
      txtWsOut.classList.toggle('hidden');
      syncWhitespace();
    });
  }
  if (txtSortBtn && txtIn) {
    txtSortBtn.addEventListener('click', () => {
      txtIn.value = txtIn.value.split(/\r?\n/).sort((a, b) => a.localeCompare(b)).join('\n');
      syncTextTools();
    });
  }
  if (txtDedupBtn && txtIn) {
    txtDedupBtn.addEventListener('click', () => {
      txtIn.value = Array.from(new Set(txtIn.value.split(/\r?\n/))).join('\n');
      syncTextTools();
    });
  }
  if (txtTrimBtn && txtIn) {
    txtTrimBtn.addEventListener('click', () => {
      txtIn.value = txtIn.value
        .split(/\r?\n/)
        .map((l) => l.trim().replace(/\s+/g, ' '))
        .filter(Boolean)
        .join('\n');
      syncTextTools();
    });
  }
  if (txtStripHtmlBtn && txtIn) {
    txtStripHtmlBtn.addEventListener('click', () => {
      const doc = new DOMParser().parseFromString(txtIn.value, 'text/html');
      txtIn.value = (doc.body.textContent || '').trim();
      syncTextTools();
    });
  }
  if (txtEmailsBtn && txtIn) {
    txtEmailsBtn.addEventListener('click', () => {
      const hits = txtIn.value.match(/\b[A-Z0-9._%+-]+@[A-Z0-9.-]+\.[A-Z]{2,}\b/gi) || [];
      const uniq = Array.from(new Set(hits));
      if (!uniq.length) {
        showToast('No emails found in text');
        return;
      }
      txtIn.value = uniq.join('\n');
      syncTextTools();
      showToast(`Extracted ${uniq.length} unique email${uniq.length === 1 ? '' : 's'}`);
    });
  }
  if (txtUrlsBtn && txtIn) {
    txtUrlsBtn.addEventListener('click', () => {
      const hits = txtIn.value.match(/https?:\/\/[^\s"'<>)]+/gi) || [];
      const uniq = Array.from(new Set(hits));
      if (!uniq.length) {
        showToast('No URLs found in text');
        return;
      }
      txtIn.value = uniq.join('\n');
      syncTextTools();
      showToast(`Extracted ${uniq.length} unique URL${uniq.length === 1 ? '' : 's'}`);
    });
  }
  if (txtCopyBtn && txtIn) {
    txtCopyBtn.addEventListener('click', () => copyText(txtIn.value, 'Copied text'));
  }

  // -----------------------------------------------------------------------
  // TAB 8: Network & Unix (CIDR, chmod, SemVer, Keyboard Inspector)
  // -----------------------------------------------------------------------
  const cidrIn = document.getElementById('dev-cidr-in');
  const cidrSplit = document.getElementById('dev-cidr-split');
  const cidrOut = document.getElementById('dev-cidr-out');

  function syncCidr() {
    if (!cidrIn || !cidrOut) return;
    const res = calcIpv4Cidr(cidrIn.value);
    if (!res) {
      cidrOut.textContent = '✕ Enter valid IPv4/CIDR (e.g. 192.168.1.42/24 or 10.0.0.0/16)';
      return;
    }
    const splitPrefix = cidrSplit && cidrSplit.value ? Number(cidrSplit.value) : 0;
    const m = cidrIn.value.trim().match(/^(\d+)\.(\d+)\.(\d+)\.(\d+)\/(\d+)$/);
    if (m && splitPrefix > Number(m[5]) && splitPrefix <= 32) {
      const basePrefix = Number(m[5]);
      const ipInt = (((Number(m[1]) << 24) | (Number(m[2]) << 16) | (Number(m[3]) << 8) | Number(m[4])) >>> 0);
      const baseMask = basePrefix === 0 ? 0 : ((0xffffffff << (32 - basePrefix)) >>> 0);
      const netInt = (ipInt & baseMask) >>> 0;
      const count = Math.pow(2, splitPrefix - basePrefix);
      const step = Math.pow(2, 32 - splitPrefix);
      const list = [];
      for (let i = 0; i < Math.min(count, 16); i++) {
        const subNet = (netInt + i * step) >>> 0;
        const subBcast = (subNet + step - 1) >>> 0;
        list.push(`  #${i + 1}: ${intToIpv4(subNet)}/${splitPrefix} (${intToIpv4(subNet)} – ${intToIpv4(subBcast)})`);
      }
      if (count > 16) list.push(`  ... (${count} subnets total)`);
      cidrOut.textContent = `${res}\n\nSubnets (/${splitPrefix} · ${count} blocks):\n${list.join('\n')}`;
      return;
    }
    cidrOut.textContent = res;
  }
  if (cidrIn) {
    cidrIn.addEventListener('input', syncCidr);
    if (cidrSplit) cidrSplit.addEventListener('change', syncCidr);
    syncCidr();
  }

  // Unix chmod calculator
  const chmodGrid = document.getElementById('dev-chmod-grid');
  const chmodCode = document.getElementById('dev-chmod-code');
  const chmodSym = document.getElementById('dev-chmod-sym');

  function syncChmod() {
    if (!chmodGrid) return;
    let mask = 0;
    chmodGrid.querySelectorAll('input[type="checkbox"][data-bit]').forEach((cb) => {
      if (cb.checked) mask |= Number(cb.dataset.bit);
    });
    const u = (mask >> 6) & 7;
    const g = (mask >> 3) & 7;
    const o = mask & 7;
    const octal = `${u}${g}${o}`;
    const toRwx = (n) => `${n & 4 ? 'r' : '-'}${n & 2 ? 'w' : '-'}${n & 1 ? 'x' : '-'}`;
    const sym = `-${toRwx(u)}${toRwx(g)}${toRwx(o)}`;
    if (chmodCode) chmodCode.textContent = octal;
    if (chmodSym) chmodSym.textContent = `${sym}  ·  chmod ${octal} file`;
  }
  if (chmodGrid) {
    chmodGrid.addEventListener('change', syncChmod);
    syncChmod();
  }

  // SemVer Parser & Comparator
  const svAIn = document.getElementById('dev-sv-a');
  const svBIn = document.getElementById('dev-sv-b');
  const svOut = document.getElementById('dev-sv-out');

  function syncSemver() {
    if (!svAIn || !svOut) return;
    const a = parseSemver(svAIn.value);
    if (!a) {
      svOut.textContent = '✕ Version A is not valid SemVer (e.g. 1.4.2-beta.1)';
      return;
    }
    const lines = [
      `Parsed A: major=${a.major}, minor=${a.minor}, patch=${a.patch}${a.pre.length ? `, pre=${a.pre.join('.')}` : ''}${a.build ? `, build=${a.build}` : ''}`,
      `Next:     patch → ${a.major}.${a.minor}.${a.patch + 1} · minor → ${a.major}.${a.minor + 1}.0 · major → ${a.major + 1}.0.0`,
    ];
    if (svBIn && svBIn.value.trim()) {
      const b = parseSemver(svBIn.value);
      if (!b) {
        lines.push('Compare:  ✕ Version B is not valid SemVer');
      } else {
        const cmp = compareSemver(a, b);
        const sym = cmp < 0 ? '<' : cmp > 0 ? '>' : '==';
        lines.push(`Compare:  ${svAIn.value.trim()}  ${sym}  ${svBIn.value.trim()}`);
      }
    }
    svOut.textContent = lines.join('\n');
  }
  if (svAIn) {
    svAIn.addEventListener('input', syncSemver);
    if (svBIn) svBIn.addEventListener('input', syncSemver);
    syncSemver();
  }

  // Live Keyboard Event Inspector
  const kbdStage = document.getElementById('dev-kbd-stage');
  const kbdOut = document.getElementById('dev-kbd-out');

  if (kbdStage && kbdOut) {
    const locNames = ['Standard (0)', 'Left (1)', 'Right (2)', 'Numpad (3)'];
    kbdStage.addEventListener('keydown', (e) => {
      e.preventDefault();
      const mods = [];
      if (e.ctrlKey) mods.push('Ctrl');
      if (e.metaKey) mods.push('Meta');
      if (e.altKey) mods.push('Alt');
      if (e.shiftKey) mods.push('Shift');
      const displayKey = e.key === ' ' ? 'Space' : e.key;
      kbdStage.textContent = mods.length ? `${mods.join(' + ')} + ${displayKey}` : displayKey;
      kbdOut.textContent = [
        `event.key:      ${JSON.stringify(e.key)}`,
        `event.code:     ${JSON.stringify(e.code)}`,
        `event.keyCode:  ${e.keyCode} (legacy)`,
        `event.location: ${locNames[e.location] || e.location}`,
        `modifiers:      ctrl=${e.ctrlKey} shift=${e.shiftKey} alt=${e.altKey} meta=${e.metaKey}`,
      ].join('\n');
    });
  }
}
