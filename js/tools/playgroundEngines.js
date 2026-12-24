// 100% Browser-Local Multi-Language Playground Engines for Sac-Norad Dev Studio
// Every runtime is lazy-loaded on demand from pinned jsDelivr CDN URLs (zero uploads, zero server).

const loadedScripts = new Map();
let umdLoadChain = Promise.resolve();

function loadExternalScript(url) {
  if (loadedScripts.has(url)) return loadedScripts.get(url);
  const p = umdLoadChain.then(
    () =>
      new Promise((resolve, reject) => {
        const existing = document.querySelector(`script[src="${url}"]`);
        if (existing && existing.dataset.loaded === '1') {
          resolve();
          return;
        }
        // Temporarily mask Monaco's AMD define while UMD runtime executes so it attaches cleanly to window
        const hadDefine = 'define' in window;
        const prevDefine = window.define;
        if (prevDefine && prevDefine.amd) window.define = undefined;
        const restore = () => {
          if (hadDefine) window.define = prevDefine;
        };

        const s = document.createElement('script');
        s.src = url;
        s.async = true;
        s.crossOrigin = 'anonymous';
        s.onload = () => {
          restore();
          s.dataset.loaded = '1';
          resolve();
        };
        s.onerror = () => {
          restore();
          loadedScripts.delete(url);
          reject(new Error(`Failed to load runtime (${url}). Check internet connection on first run.`));
        };
        document.head.appendChild(s);
      })
  );
  umdLoadChain = p.catch(() => {});
  loadedScripts.set(url, p);
  return p;
}

let sucraseMod = null;
async function ensureSucrase() {
  if (sucraseMod) return sucraseMod;
  sucraseMod = await import('https://cdn.jsdelivr.net/npm/sucrase@3.35.0/+esm');
  return sucraseMod;
}

let pyodideInstance = null;
let pyodidePromise = null;
async function ensurePyodide(onStatus) {
  if (pyodideInstance) return pyodideInstance;
  if (pyodidePromise) return pyodidePromise;
  pyodidePromise = (async () => {
    onStatus?.('Loading Python 3.12 WebAssembly runtime (one-time ~8 MB download, cached locally)…');
    await loadExternalScript('https://cdn.jsdelivr.net/pyodide/v0.27.2/full/pyodide.js');
    if (typeof window.loadPyodide !== 'function') throw new Error('Pyodide loader unavailable');
    onStatus?.('Initializing CPython 3.12 in browser RAM…');
    pyodideInstance = await window.loadPyodide({
      indexURL: 'https://cdn.jsdelivr.net/pyodide/v0.27.2/full/',
    });
    return pyodideInstance;
  })().catch((err) => {
    pyodidePromise = null;
    throw err;
  });
  return pyodidePromise;
}

let jscppMod = null;
async function ensureJscpp(onStatus) {
  if (jscppMod) return jscppMod;
  onStatus?.('Loading local C / C++ interpreter (JSCPP ~300 KB)…');
  const mod = await import('https://cdn.jsdelivr.net/npm/JSCPP@2.0.9/+esm');
  jscppMod = mod.default || mod;
  if (!jscppMod || typeof jscppMod.run !== 'function') {
    throw new Error('JSCPP runtime failed to initialize');
  }
  return jscppMod;
}

let sqlJsPromise = null;
async function ensureSqlJs(onStatus) {
  if (sqlJsPromise) return sqlJsPromise;
  sqlJsPromise = (async () => {
    onStatus?.('Loading SQLite 3 WebAssembly runtime (~650 KB)…');
    await loadExternalScript('https://cdn.jsdelivr.net/npm/sql.js@1.12.0/dist/sql-wasm.js');
    if (typeof window.initSqlJs !== 'function') throw new Error('sql.js loader unavailable');
    return await window.initSqlJs({
      locateFile: (file) => `https://cdn.jsdelivr.net/npm/sql.js@1.12.0/dist/${file}`,
    });
  })().catch((err) => {
    sqlJsPromise = null;
    throw err;
  });
  return sqlJsPromise;
}

async function ensureLua(onStatus) {
  if (window.fengari) return window.fengari;
  onStatus?.('Loading Lua 5.3 VM (Fengari ~220 KB)…');
  await loadExternalScript('https://cdn.jsdelivr.net/npm/fengari-web@0.1.4/dist/fengari-web.js');
  if (!window.fengari) throw new Error('Fengari Lua VM unavailable');
  return window.fengari;
}

async function ensureScheme(onStatus) {
  if (window.BiwaScheme) return window.BiwaScheme;
  onStatus?.('Loading Scheme / Lisp runtime (BiwaScheme ~370 KB)…');
  await loadExternalScript('https://cdn.jsdelivr.net/npm/biwascheme@0.8.0/release/biwascheme-min.js');
  if (!window.BiwaScheme) throw new Error('BiwaScheme runtime unavailable');
  return window.BiwaScheme;
}

let rubyVmPromise = null;
async function ensureRuby(onStatus) {
  if (rubyVmPromise) return rubyVmPromise;
  rubyVmPromise = (async () => {
    onStatus?.('Loading Ruby 3.3 WebAssembly runtime (one-time download, cached locally)…');
    const mod = await import('https://cdn.jsdelivr.net/npm/@ruby/3.3-wasm-wasi@2.7.1/dist/browser/+esm');
    const DefaultRubyVM = mod.DefaultRubyVM;
    if (typeof DefaultRubyVM !== 'function') throw new Error('Ruby WASM loader unavailable');
    const res = await fetch('https://cdn.jsdelivr.net/npm/@ruby/3.3-wasm-wasi@2.7.1/dist/ruby+stdlib.wasm');
    if (!res.ok) throw new Error(`Ruby WASM fetch HTTP ${res.status}`);
    const wasmBytes = await res.arrayBuffer();
    const wasmModule = await WebAssembly.compile(wasmBytes);
    onStatus?.('Initializing CRuby 3.3 VM in browser RAM…');
    const { vm } = await DefaultRubyVM(wasmModule);
    return vm;
  })().catch((err) => {
    rubyVmPromise = null;
    throw err;
  });
  return rubyVmPromise;
}

export const PLAYGROUND_LANGUAGES = [
  {
    id: 'web',
    label: 'HTML / CSS / JS',
    ext: 'html',
    mode: 'web',
    badge: 'Native Sandboxed Iframe · 0 KB',
    hasPreview: true,
    hasStyle: false,
    hasStdin: false,
  },
  {
    id: 'react',
    label: 'React (JSX)',
    ext: 'jsx',
    mode: 'ui',
    badge: 'React 18 + Sucrase JSX · Local',
    hasPreview: true,
    hasStyle: true,
    hasStdin: false,
    style: `body { font-family: -apple-system, BlinkMacSystemFont, sans-serif; padding: 24px; color: #1d1d1f; margin: 0; }
.card { border: 1px solid #e5e5ea; border-radius: 16px; padding: 20px; max-width: 420px; }
.row { display: flex; gap: 8px; margin-top: 12px; }
button { background: #0071e3; color: #fff; border: 0; border-radius: 999px; padding: 8px 16px; font-weight: 600; cursor: pointer; }
button.sec { background: #f2f2f7; color: #1d1d1f; }`,
    template: `const { useState } = React;

function CounterApp() {
  const [count, setCount] = useState(0);
  const [items, setItems] = useState(['Zero uploads', 'Instant JSX']);

  const add = () => {
    const next = count + 1;
    setCount(next);
    console.log('Count updated:', next);
  };

  return (
    <div className="card">
      <h2 style={{ margin: '0 0 8px' }}>React 18 Playground</h2>
      <p style={{ margin: 0, color: '#6e6e73' }}>
        Compiled locally with Sucrase · Count: <strong>{count}</strong>
      </p>
      <div className="row">
        <button onClick={add}>Increment +1</button>
        <button className="sec" onClick={() => setCount(0)}>Reset</button>
      </div>
      <ul style={{ marginTop: 14, paddingLeft: 18 }}>
        {items.map((x, i) => <li key={i}>{x}</li>)}
      </ul>
    </div>
  );
}

ReactDOM.createRoot(document.getElementById('root')).render(<CounterApp />);`,
  },
  {
    id: 'vue',
    label: 'Vue 3',
    ext: 'js',
    mode: 'ui',
    badge: 'Vue 3 Composition API · Local',
    hasPreview: true,
    hasStyle: true,
    hasStdin: false,
    style: `body { font-family: -apple-system, BlinkMacSystemFont, sans-serif; padding: 24px; color: #1d1d1f; margin: 0; }
.card { border: 1px solid #e5e5ea; border-radius: 16px; padding: 20px; max-width: 420px; }
button { background: #10b981; color: #fff; border: 0; border-radius: 999px; padding: 8px 16px; font-weight: 600; cursor: pointer; }`,
    template: `const { createApp, ref, computed } = Vue;

createApp({
  setup() {
    const count = ref(1);
    const doubled = computed(() => count.value * 2);
    const bump = () => {
      count.value++;
      console.log('Vue count:', count.value, 'doubled:', doubled.value);
    };
    return { count, doubled, bump };
  },
  template: \`
    <div class="card">
      <h2 style="margin:0 0 8px">Vue 3 Playground</h2>
      <p style="margin:0 0 14px;color:#6e6e73">
        Count: <strong>{{ count }}</strong> · Doubled: <strong>{{ doubled }}</strong>
      </p>
      <button @click="bump">Multiply ×2</button>
    </div>
  \`,
}).mount('#root');`,
  },
  {
    id: 'typescript',
    label: 'TypeScript',
    ext: 'ts',
    mode: 'console',
    badge: 'TypeScript → Sandboxed JS · Local',
    hasPreview: false,
    hasStyle: false,
    hasStdin: false,
    template: `interface Task {
  id: number;
  title: string;
  done: boolean;
}

function summarize(tasks: Task[]): string {
  const completed = tasks.filter((t) => t.done).length;
  return \`\${completed}/\${tasks.length} tasks completed\`;
}

const list: Task[] = [
  { id: 1, title: 'Transpile TypeScript in browser', done: true },
  { id: 2, title: 'Run inside zero-upload sandbox', done: true },
  { id: 3, title: 'Ship fast', done: false },
];

console.log(summarize(list));
list.forEach((t) => console.log(\`[\${t.done ? 'x' : ' '}] #\${t.id} \${t.title}\`));`,
  },
  {
    id: 'python',
    label: 'Python 3',
    ext: 'py',
    mode: 'console',
    badge: 'CPython 3.12 · Pyodide WebAssembly',
    hasPreview: false,
    hasStyle: false,
    hasStdin: true,
    stdin: 'Sac-Norad',
    template: `import math, statistics, sys

name = input() or "World"
print(f"Hello, {name}! Running Python {sys.version.split()[0]} in WebAssembly.")

primes = [n for n in range(2, 50) if all(n % d != 0 for d in range(2, int(math.isqrt(n)) + 1))]
print("Primes < 50:", primes)
print(f"Count: {len(primes)} | Mean: {statistics.mean(primes):.2f} | Median: {statistics.median(primes)}")`,
  },
  {
    id: 'cpp',
    label: 'C / C++',
    ext: 'cpp',
    mode: 'console',
    badge: 'Core C / C++ Interpreter · Local (JSCPP)',
    hasPreview: false,
    hasStyle: false,
    hasStdin: true,
    stdin: '7',
    template: `#include <iostream>
using namespace std;

int fib(int n) {
  if (n <= 1) return n;
  return fib(n - 1) + fib(n - 2);
}

int main() {
  int n = 7;
  cin >> n;
  if (n <= 0) n = 7;
  if (n > 20) n = 20;
  cout << "First " << n << " Fibonacci numbers:" << endl;
  for (int i = 0; i < n; i++) {
    cout << "F(" << i << ") = " << fib(i) << endl;
  }
  return 0;
}`,
  },
  {
    id: 'sql',
    label: 'SQL (SQLite)',
    ext: 'sql',
    mode: 'sql',
    badge: 'SQLite 3 · sql.js WebAssembly',
    hasPreview: true,
    hasStyle: false,
    hasStdin: false,
    template: `CREATE TABLE studios (
  id INTEGER PRIMARY KEY,
  name TEXT NOT NULL,
  category TEXT NOT NULL,
  tools INTEGER NOT NULL
);

INSERT INTO studios (name, category, tools) VALUES
  ('PDF Studio', 'Documents', 28),
  ('Image Studio', 'Media', 32),
  ('Dev Studio', 'Data & Dev', 130),
  ('3D Map Print', 'Data & Dev', 12),
  ('File Vault', 'Privacy', 6);

SELECT category,
       COUNT(*) AS studio_count,
       SUM(tools) AS total_tools,
       ROUND(AVG(tools), 1) AS avg_tools
FROM studios
GROUP BY category
ORDER BY total_tools DESC;

SELECT name, category, tools
FROM studios
WHERE tools >= 10
ORDER BY tools DESC;`,
  },
  {
    id: 'lua',
    label: 'Lua 5.3',
    ext: 'lua',
    mode: 'console',
    badge: 'Lua 5.3 VM · Fengari Local',
    hasPreview: false,
    hasStyle: false,
    hasStdin: false,
    template: `local function factorial(n)
  if n <= 1 then return 1 end
  return n * factorial(n - 1)
end

print(_VERSION .. " running 100% locally!")
for i = 1, 8 do
  print(string.format("%d! = %d", i, factorial(i)))
end`,
  },
  {
    id: 'scheme',
    label: 'Scheme (Lisp)',
    ext: 'scm',
    mode: 'console',
    badge: 'Scheme / Lisp · BiwaScheme Local',
    hasPreview: false,
    hasStyle: false,
    hasStdin: false,
    template: `(define (square x) (* x x))
(define nums '(1 2 3 4 5 6 7 8))

(display "Squares: ")
(display (map square nums))
(newline)

(display "Sum of squares: ")
(display (apply + (map square nums)))
(newline)`,
  },
  {
    id: 'ruby',
    label: 'Ruby 3.3',
    ext: 'rb',
    mode: 'console',
    badge: 'CRuby 3.3 · WebAssembly Local',
    hasPreview: false,
    hasStyle: false,
    hasStdin: false,
    template: `puts "Hello from Ruby #{RUBY_VERSION} in WebAssembly!"

words = %w[private local offline fast calm]
puts "Uppercased: #{words.map(&:upcase).join(' · ')}"

squares = (1..6).map { |n| [n, n * n] }.to_h
puts "Squares hash: #{squares.inspect}"`,
  },
];

export function getLangConfig(id) {
  return PLAYGROUND_LANGUAGES.find((l) => l.id === id) || PLAYGROUND_LANGUAGES[0];
}

function makeConsoleHookScript(channel) {
  return `<script>
(function(){
  function fmt(a){
    if (a instanceof Error) return a.stack || a.message;
    if (typeof a === 'object' && a !== null) {
      try { return JSON.stringify(a); } catch(e) { return String(a); }
    }
    return String(a);
  }
  function send(level, args){
    try { parent.postMessage({ channel: '${channel}', level: level, text: Array.from(args).map(fmt).join(' ') }, '*'); } catch(e){}
  }
  ['log','info','warn','error'].forEach(function(fn){
    var orig = console[fn];
    console[fn] = function(){ send(fn, arguments); if(orig) orig.apply(console, arguments); };
  });
  window.onerror = function(msg, _s, line){ send('error', [line ? (msg + ' (line ' + line + ')') : msg]); };
  window.addEventListener('unhandledrejection', function(ev){ send('error', ['Unhandled promise rejection:', ev.reason]); });
})();
<\/script>`;
}

// Normalize virtual module path for multi-file JS/TS/JSX bundling
function normModPath(name) {
  return String(name || '')
    .replace(/\\/g, '/')
    .replace(/^\.?\//, '');
}

function makeModuleRuntimeCode(entryName, compiledEntries, jsonFiles) {
  const modDefs = compiledEntries
    .map(
      ({ name, code }) =>
        `${JSON.stringify(name)}: function(require, module, exports) {\n${code}\n}`
    )
    .join(',\n');
  const jsonDefs = jsonFiles
    .map(({ name, content }) => {
      let parsed = 'null';
      try {
        parsed = JSON.stringify(JSON.parse(content));
      } catch {
        parsed = JSON.stringify(content);
      }
      return `${JSON.stringify(name)}: ${parsed}`;
    })
    .join(',\n');

  return `(function(){
  var __mods = {\n${modDefs}\n  };
  var __json = {\n${jsonDefs}\n  };
  var __cache = {};
  function __resolve(req) {
    var clean = String(req || '').replace(/\\\\/g, '/').replace(/^\\.\\//, '').replace(/^\\//, '');
    if (__mods[clean]) return { type: 'js', key: clean };
    if (Object.prototype.hasOwnProperty.call(__json, clean)) return { type: 'json', key: clean };
    var exts = ['.ts', '.tsx', '.js', '.jsx', '.mjs', '.json'];
    for (var i = 0; i < exts.length; i++) {
      var k = clean + exts[i];
      if (__mods[k]) return { type: 'js', key: k };
      if (Object.prototype.hasOwnProperty.call(__json, k)) return { type: 'json', key: k };
    }
    return null;
  }
  function __require(id) {
    if (id === 'react') return typeof React !== 'undefined' ? React : {};
    if (id === 'react-dom' || id === 'react-dom/client') return typeof ReactDOM !== 'undefined' ? ReactDOM : {};
    if (id === 'vue') return typeof Vue !== 'undefined' ? Vue : {};
    var hit = __resolve(id);
    if (!hit) throw new Error('Cannot find local file: ' + id);
    if (hit.type === 'json') return __json[hit.key];
    if (__cache[hit.key]) return __cache[hit.key].exports;
    var mod = { exports: {} };
    __cache[hit.key] = mod;
    __mods[hit.key](__require, mod, mod.exports);
    return mod.exports;
  }
  __require(${JSON.stringify(entryName)});
})();`;
}

async function bundleJsModules(entryName, entryCode, extraFiles = [], transforms = ['typescript', 'jsx']) {
  const extras = Array.isArray(extraFiles) ? extraFiles : [];
  const codeExtras = extras.filter((f) => /\.(ts|tsx|js|jsx|mjs)$/i.test(f.name));
  const jsonExtras = extras.filter((f) => /\.json$/i.test(f.name)).map((f) => ({ name: normModPath(f.name), content: f.content || '' }));
  const usesImports = /\b(import|export)\b/.test(entryCode) || codeExtras.length > 0 || jsonExtras.length > 0;

  if (!usesImports) {
    if (!transforms.length) return entryCode;
    const { transform } = await ensureSucrase();
    return transform(entryCode, { transforms }).code;
  }

  const { transform } = await ensureSucrase();
  const tx = [...new Set([...transforms, 'imports'])];
  const entries = [
    { name: normModPath(entryName), code: transform(entryCode, { transforms: tx }).code },
    ...codeExtras.map((f) => ({
      name: normModPath(f.name),
      code: transform(f.content || '', { transforms: tx }).code,
    })),
  ];
  return makeModuleRuntimeCode(normModPath(entryName), entries, jsonExtras);
}

export async function bundleWebScript(entryCode, extraFiles = []) {
  return bundleJsModules('script.js', entryCode, extraFiles, ['jsx']);
}

export async function buildUiSandboxDoc(langId, code, css, channel, withHook = true, extraFiles = []) {
  const hook = withHook ? makeConsoleHookScript(channel) : '';
  const extras = Array.isArray(extraFiles) ? extraFiles : [];
  const extraCss = extras
    .filter((f) => /\.css$/i.test(f.name))
    .map((f) => `/* ${f.name} */\n${f.content || ''}`)
    .join('\n\n');
  const combinedCss = [css || '', extraCss].filter(Boolean).join('\n\n');

  if (langId === 'react') {
    const compiled = await bundleJsModules('App.jsx', code, extras, ['jsx', 'typescript']);
    return `<!DOCTYPE html>
<html lang="en">
<head>
<meta charset="UTF-8" />
<meta name="viewport" content="width=device-width,initial-scale=1.0" />
<style>${combinedCss}</style>
${hook}
<script crossorigin src="https://cdn.jsdelivr.net/npm/react@18.3.1/umd/react.production.min.js"><\/script>
<script crossorigin src="https://cdn.jsdelivr.net/npm/react-dom@18.3.1/umd/react-dom.production.min.js"><\/script>
</head>
<body>
<div id="root"></div>
<script>
try {
${compiled.replace(/<\/script>/gi, '<\\/script>')}
} catch (err) {
  console.error(err);
  document.getElementById('root').innerHTML = '<pre style="color:#dc2626;font-family:monospace;white-space:pre-wrap;">' + String(err.stack || err) + '</pre>';
}
<\/script>
</body>
</html>`;
  }

  if (langId === 'vue') {
    const compiled = await bundleJsModules('App.js', code, extras, ['typescript']);
    return `<!DOCTYPE html>
<html lang="en">
<head>
<meta charset="UTF-8" />
<meta name="viewport" content="width=device-width,initial-scale=1.0" />
<style>${combinedCss}</style>
${hook}
<script crossorigin src="https://cdn.jsdelivr.net/npm/vue@3.5.13/dist/vue.global.prod.js"><\/script>
</head>
<body>
<div id="root"></div>
<script>
try {
${compiled.replace(/<\/script>/gi, '<\\/script>')}
} catch (err) {
  console.error(err);
  document.getElementById('root').innerHTML = '<pre style="color:#dc2626;font-family:monospace;white-space:pre-wrap;">' + String(err.stack || err) + '</pre>';
}
<\/script>
</body>
</html>`;
  }

  if (langId === 'typescript') {
    const compiled = await bundleJsModules('main.ts', code, extras, ['typescript']);
    return `<!DOCTYPE html>
<html lang="en">
<head><meta charset="UTF-8" />${hook}</head>
<body>
<script>
try {
${compiled.replace(/<\/script>/gi, '<\\/script>')}
  parent.postMessage({ channel: '${channel}', level: 'done', text: '' }, '*');
} catch (err) {
  console.error(err);
  parent.postMessage({ channel: '${channel}', level: 'done', text: '' }, '*');
}
<\/script>
</body>
</html>`;
  }

  return '';
}

function escHtml(s) {
  return String(s ?? '').replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
}

export function buildSqlResultsHtml(resultSets, dark = false) {
  const bg = dark ? '#0b0d12' : '#ffffff';
  const fg = dark ? '#f5f5f7' : '#1d1d1f';
  const muted = dark ? '#9ca3af' : '#6e6e73';
  const border = dark ? 'rgba(255,255,255,0.12)' : 'rgba(0,0,0,0.09)';
  const thBg = dark ? '#161b26' : '#f5f5f7';
  const stripe = dark ? 'rgba(255,255,255,0.03)' : 'rgba(0,0,0,0.02)';

  if (!resultSets.length) {
    return `<!DOCTYPE html><html><body style="margin:0;padding:24px;font-family:-apple-system,sans-serif;background:${bg};color:${muted};">Query executed successfully (no rows returned).</body></html>`;
  }

  const blocks = resultSets
    .map((rs, idx) => {
      const thead = `<tr>${rs.columns.map((c) => `<th>${escHtml(c)}</th>`).join('')}</tr>`;
      const tbody = rs.values
        .map((row) => `<tr>${row.map((v) => `<td>${v === null ? '<span class="null">NULL</span>' : escHtml(v)}</td>`).join('')}</tr>`)
        .join('');
      return `<div class="tbl-block">
        <div class="tbl-meta">Result #${idx + 1} · ${rs.values.length} ${rs.values.length === 1 ? 'row' : 'rows'}</div>
        <div class="tbl-scroll"><table><thead>${thead}</thead><tbody>${tbody}</tbody></table></div>
      </div>`;
    })
    .join('');

  return `<!DOCTYPE html><html><head><meta charset="UTF-8" /><style>
    body { margin: 0; padding: 16px; font-family: -apple-system, BlinkMacSystemFont, "Inter", sans-serif; background: ${bg}; color: ${fg}; font-size: 13px; }
    .tbl-block { margin-bottom: 18px; }
    .tbl-meta { font-size: 11.5px; font-weight: 600; color: ${muted}; margin-bottom: 6px; }
    .tbl-scroll { overflow-x: auto; border: 1px solid ${border}; border-radius: 10px; }
    table { border-collapse: collapse; width: 100%; text-align: left; }
    th, td { padding: 7px 11px; border-bottom: 1px solid ${border}; white-space: nowrap; }
    th { background: ${thBg}; font-weight: 600; font-size: 12px; }
    tbody tr:nth-child(even) { background: ${stripe}; }
    tbody tr:last-child td { border-bottom: none; }
    .null { color: ${muted}; font-style: italic; }
  </style></head><body>${blocks}</body></html>`;
}

function expandCppIncludes(code, extraFiles = []) {
  const extras = Array.isArray(extraFiles) ? extraFiles : [];
  if (!extras.length) return code;
  const map = new Map();
  extras.forEach((f) => map.set(normModPath(f.name), f.content || ''));
  const included = new Set();

  function resolveSource(src, stack) {
    return src.replace(/^\s*#include\s+"([^"]+)"\s*$/gm, (match, inc) => {
      const key = normModPath(inc);
      if (!map.has(key)) return match;
      if (stack.has(key) || included.has(key)) return `// (already included ${key})`;
      included.add(key);
      const nextStack = new Set(stack);
      nextStack.add(key);
      return `// --- ${key} ---\n${resolveSource(map.get(key), nextStack)}\n// --- end ${key} ---`;
    });
  }

  const expandedMain = resolveSource(code, new Set());
  // Also prepend any un-included extra .h/.hpp headers automatically if user forgot #include
  return expandedMain;
}

export async function runLocalLanguage({ langId, code, stdin = '', extraFiles = [], onStatus, dark = false }) {
  const t0 = performance.now();
  const extras = Array.isArray(extraFiles) ? extraFiles : [];

  if (langId === 'typescript') {
    onStatus?.('Transpiling TypeScript locally (Sucrase)…');
    const compiled = await bundleJsModules('main.ts', code, extras, ['typescript']);
    return await new Promise((resolve) => {
      const out = [];
      const err = [];
      const workerCode = `
const __fmt = (a) => {
  if (a instanceof Error) return a.stack || a.message;
  if (typeof a === 'object' && a !== null) { try { return JSON.stringify(a); } catch { return String(a); } }
  return String(a);
};
const __send = (level, args) => self.postMessage({ level, text: Array.from(args).map(__fmt).join(' ') });
console.log = (...a) => __send('log', a);
console.info = (...a) => __send('info', a);
console.warn = (...a) => __send('warn', a);
console.error = (...a) => __send('error', a);
try {
${compiled}
} catch (e) {
  __send('error', [e]);
}
self.postMessage({ level: 'done' });
`;
      const blobUrl = URL.createObjectURL(new Blob([workerCode], { type: 'application/javascript' }));
      const worker = new Worker(blobUrl);
      let settled = false;
      const finish = () => {
        if (settled) return;
        settled = true;
        clearTimeout(timer);
        worker.terminate();
        URL.revokeObjectURL(blobUrl);
        resolve({ stdout: out.join('\n'), stderr: err.join('\n'), ms: Math.round(performance.now() - t0) });
      };
      worker.onmessage = (ev) => {
        if (!ev.data) return;
        if (ev.data.level === 'done') {
          finish();
          return;
        }
        if (ev.data.level === 'error') err.push(ev.data.text);
        else out.push(ev.data.text);
      };
      worker.onerror = (ev) => {
        err.push(ev.message || 'Runtime error');
        finish();
      };
      const timer = setTimeout(() => {
        err.push('Execution timed out (4s) — worker terminated.');
        finish();
      }, 4000);
    });
  }

  if (langId === 'python') {
    const py = await ensurePyodide(onStatus);
    const out = [];
    const err = [];
    const stdinLines = String(stdin || '').split(/\r?\n/);
    let stdinIdx = 0;
    py.setStdout({ batched: (line) => out.push(line) });
    py.setStderr({ batched: (line) => err.push(line) });
    py.setStdin({
      stdin: () => (stdinIdx < stdinLines.length ? stdinLines[stdinIdx++] : undefined),
    });
    // Sync extra files to Pyodide virtual filesystem and clear stale module cache
    if (extras.length) {
      const modNames = [];
      extras.forEach((f) => {
        const fname = normModPath(f.name).split('/').pop();
        if (!fname) return;
        py.FS.writeFile(fname, f.content || '', { encoding: 'utf8' });
        if (fname.endsWith('.py')) modNames.push(fname.slice(0, -3));
      });
      await py.runPythonAsync(
        `import sys, importlib\nif '.' not in sys.path: sys.path.insert(0, '.')\nfor _m in ${JSON.stringify(modNames)}: sys.modules.pop(_m, None)\nimportlib.invalidate_caches()`
      );
    }
    try {
      const result = await py.runPythonAsync(code);
      if (result !== undefined && result !== null && !out.length) {
        out.push(String(result));
      }
      if (result && typeof result.destroy === 'function') result.destroy();
    } catch (e) {
      err.push(String(e?.message || e));
    }
    return {
      stdout: out.join('\n'),
      stderr: err.join('\n'),
      ms: Math.round(performance.now() - t0),
    };
  }

  if (langId === 'cpp') {
    const JSCPP = await ensureJscpp(onStatus);
    let out = '';
    let exitCode = 0;
    const mergedCpp = expandCppIncludes(code, extras);
    try {
      exitCode = JSCPP.run(mergedCpp, String(stdin || ''), {
        stdio: {
          write: (s) => {
            out += s;
          },
        },
        maxTimeout: 4000,
      });
    } catch (e) {
      return {
        stdout: out,
        stderr: String(e?.message || e),
        ms: Math.round(performance.now() - t0),
      };
    }
    return {
      stdout: out,
      stderr: '',
      meta: `exit code ${exitCode}`,
      ms: Math.round(performance.now() - t0),
    };
  }

  if (langId === 'sql') {
    const SQL = await ensureSqlJs(onStatus);
    const db = new SQL.Database();
    try {
      const extraSql = extras
        .filter((f) => /\.sql$/i.test(f.name))
        .map((f) => f.content || '')
        .filter((s) => s.trim());
      const combinedSql = [...extraSql, code].join(';\n');
      const res = db.exec(combinedSql);
      const totalRows = res.reduce((s, r) => s + r.values.length, 0);
      return {
        stdout: `Executed ${res.length} result set${res.length === 1 ? '' : 's'} (${totalRows} total rows).`,
        stderr: '',
        htmlPreview: buildSqlResultsHtml(res, dark),
        ms: Math.round(performance.now() - t0),
      };
    } catch (e) {
      return {
        stdout: '',
        stderr: String(e?.message || e),
        htmlPreview: buildSqlResultsHtml([], dark),
        ms: Math.round(performance.now() - t0),
      };
    } finally {
      db.close();
    }
  }

  if (langId === 'lua') {
    const fengari = await ensureLua(onStatus);
    const { lua, lauxlib, lualib, to_luastring, to_jsstring } = fengari;
    const L = lauxlib.luaL_newstate();
    lualib.luaL_openlibs(L);
    const out = [];
    // Override Lua print() to capture stdout cleanly
    lua.lua_pushjsfunction(L, (state) => {
      const n = lua.lua_gettop(state);
      const parts = [];
      for (let i = 1; i <= n; i++) {
        lauxlib.luaL_tolstring(state, i);
        parts.push(to_jsstring(lua.lua_tostring(state, -1)));
        lua.lua_pop(state, 1);
      }
      out.push(parts.join('\t'));
      return 0;
    });
    lua.lua_setglobal(L, to_luastring('print'));

    // Preload extra .lua files into package.preload so require("utils") works natively
    let preloadScript = '';
    extras
      .filter((f) => /\.lua$/i.test(f.name))
      .forEach((f) => {
        const modName = normModPath(f.name).replace(/\.lua$/i, '');
        const eq = '='.repeat(4);
        preloadScript += `package.preload[${JSON.stringify(modName)}] = function() local fn, err = load([${eq}[\n${f.content || ''}\n]${eq}], ${JSON.stringify(f.name)}); if not fn then error(err) end; return fn() end\n`;
      });

    const fullLua = preloadScript ? `${preloadScript}\n${code}` : code;
    const loadStatus = lauxlib.luaL_loadstring(L, to_luastring(fullLua));
    if (loadStatus !== lua.LUA_OK) {
      const msg = to_jsstring(lua.lua_tostring(L, -1));
      return { stdout: out.join('\n'), stderr: `Syntax error: ${msg}`, ms: Math.round(performance.now() - t0) };
    }
    const callStatus = lua.lua_pcall(L, 0, lua.LUA_MULTRET, 0);
    if (callStatus !== lua.LUA_OK) {
      const msg = to_jsstring(lua.lua_tostring(L, -1));
      return { stdout: out.join('\n'), stderr: `Runtime error: ${msg}`, ms: Math.round(performance.now() - t0) };
    }
    return { stdout: out.join('\n'), stderr: '', ms: Math.round(performance.now() - t0) };
  }

  if (langId === 'scheme') {
    const BiwaScheme = await ensureScheme(onStatus);
    const out = [];
    const errs = [];
    const origPort = BiwaScheme.Port.current_output;
    BiwaScheme.Port.current_output = new BiwaScheme.Port.CustomOutput((str) => out.push(str));
    try {
      const intp = new BiwaScheme.Interpreter((e) => errs.push(String(e?.message || e)));
      const combinedScheme = [...extras.map((f) => f.content || ''), code].join('\n\n');
      const val = await new Promise((resolve) => {
        intp.evaluate(combinedScheme, (res) => resolve(res));
      });
      if (!out.length && val !== undefined && val !== BiwaScheme.undef) {
        out.push(BiwaScheme.to_write(val));
      }
    } catch (e) {
      errs.push(String(e?.message || e));
    } finally {
      BiwaScheme.Port.current_output = origPort;
    }
    return {
      stdout: out.join(''),
      stderr: errs.join('\n'),
      ms: Math.round(performance.now() - t0),
    };
  }

  if (langId === 'ruby') {
    const vm = await ensureRuby(onStatus);
    try {
      // Pass user code + extra files via unique single-quoted heredocs so Ruby never pre-interpolates #{...}
      const delim = `__SAC_NORAD_RB_${Math.random().toString(36).slice(2, 10).toUpperCase()}__`;
      const extraRubyLines = extras
        .map((f, idx) => {
          const d = `${delim}_F${idx}`;
          const key = normModPath(f.name);
          return `__SAC_FILES[${JSON.stringify(key)}] = <<'${d}'\n${f.content || ''}\n${d}`;
        })
        .join('\n');
      const wrapped = `
require 'stringio'
__SAC_FILES = {}
__SAC_LOADED = {}
${extraRubyLines}
module Kernel
  def require_relative(path)
    key = path.to_s.sub(%r{\\A\\./}, '')
    hit = __SAC_FILES.key?(key) ? key : (__SAC_FILES.key?(key + '.rb') ? key + '.rb' : nil)
    if hit
      return false if __SAC_LOADED[hit]
      __SAC_LOADED[hit] = true
      eval(__SAC_FILES[hit], TOPLEVEL_BINDING, hit, 1)
      return true
    end
    super
  end
end
__code = <<'${delim}'
${code}
${delim}
__out = StringIO.new
__err = StringIO.new
__orig_out, __orig_err = $stdout, $stderr
$stdout, $stderr = __out, __err
begin
  __res = eval(__code, TOPLEVEL_BINDING, "playground.rb", 1)
  __out.puts(__res.inspect) if __out.string.empty? && !__res.nil?
rescue Exception => e
  __err.puts("#{e.class}: #{e.message}")
  __err.puts(e.backtrace.first(6).join("\\n")) if e.backtrace
ensure
  $stdout, $stderr = __orig_out, __orig_err
end
__out.string + "\\x00" + __err.string
`;
      const combined = String(vm.eval(wrapped));
      const [stdout, stderr = ''] = combined.split('\x00');
      return {
        stdout: stdout.trimEnd(),
        stderr: stderr.trimEnd(),
        ms: Math.round(performance.now() - t0),
      };
    } catch (e) {
      return {
        stdout: '',
        stderr: String(e?.message || e),
        ms: Math.round(performance.now() - t0),
      };
    }
  }

  throw new Error(`Unsupported language: ${langId}`);
}
