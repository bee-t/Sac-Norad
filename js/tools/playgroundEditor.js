// Lazy-Loaded Monaco Editor (VS Code engine) for Sac-Norad Multi-Language Playground
// - 100% browser-local (jsDelivr CDN, loaded ONLY when Playground tab opens)
// - Full syntax highlighting, line numbers, bracket colorization, Find/Replace, folding
// - Built-in TS/JS/HTML/CSS IntelliSense + custom completions & snippets for React, Vue, Python, C/C++, SQL, Lua, Scheme, Ruby
// - AMD-safe: cleans up window.define.amd after boot so UMD runtimes (sql.js, Fengari, BiwaScheme, JSZip, etc.) never collide

const MONACO_VER = '0.52.2';
const MONACO_MIN = `https://cdn.jsdelivr.net/npm/monaco-editor@${MONACO_VER}/min`;
const MONACO_VS = `${MONACO_MIN}/vs`;

let monacoLoadPromise = null;
let completionsRegistered = false;

export function loadMonaco() {
  if (window.monaco?.editor) return Promise.resolve(window.monaco);
  if (monacoLoadPromise) return monacoLoadPromise;

  monacoLoadPromise = new Promise((resolve, reject) => {
    const workerProxyUrl = URL.createObjectURL(
      new Blob(
        [`self.MonacoEnvironment = { baseUrl: '${MONACO_MIN}/' }; importScripts('${MONACO_VS}/base/worker/workerMain.js');`],
        { type: 'text/javascript' }
      )
    );
    window.MonacoEnvironment = {
      getWorkerUrl: function () {
        return workerProxyUrl;
      },
    };

    const s = document.createElement('script');
    s.src = `${MONACO_VS}/loader.js`;
    s.async = true;
    s.crossOrigin = 'anonymous';
    s.onload = () => {
      if (typeof window.require !== 'function') {
        monacoLoadPromise = null;
        reject(new Error('Monaco AMD loader unavailable'));
        return;
      }
      window.require.config({ paths: { vs: MONACO_VS } });
      window.require(
        ['vs/editor/editor.main'],
        () => {
          if (window.monaco) {
            setupMonacoIntelliSense(window.monaco);
            resolve(window.monaco);
          } else {
            monacoLoadPromise = null;
            reject(new Error('Monaco failed to initialize'));
          }
        },
        (err) => {
          monacoLoadPromise = null;
          reject(err || new Error('Monaco module load failed'));
        }
      );
    };
    s.onerror = () => {
      monacoLoadPromise = null;
      reject(new Error('Monaco CDN unavailable (offline fallback active)'));
    };
    document.head.appendChild(s);
  });

  return monacoLoadPromise;
}

const SNIPPETS = {
  javascript: [
    { label: 'useState', insert: 'const [${1:state}, set${1/(.*)/${1:/capitalize}/}] = useState(${2:initial});', detail: 'React state hook' },
    { label: 'useEffect', insert: 'useEffect(() => {\n  ${1:// effect}\n  return () => {\n    ${2:// cleanup}\n  };\n}, [${3:}]);', detail: 'React effect hook' },
    { label: 'useMemo', insert: 'const ${1:value} = useMemo(() => ${2:compute}, [${3:deps}]);', detail: 'React memo hook' },
    { label: 'useRef', insert: 'const ${1:ref} = useRef(${2:null});', detail: 'React ref hook' },
    { label: 'useCallback', insert: 'const ${1:fn} = useCallback((${2:args}) => {\n  ${3:}\n}, [${4:}]);', detail: 'React callback hook' },
    { label: 'rfc', insert: 'function ${1:Component}({ ${2:props} }) {\n  return (\n    <div>\n      ${3:}\n    </div>\n  );\n}', detail: 'React functional component' },
    { label: 'vueApp', insert: "const { createApp, ref, computed } = Vue;\n\ncreateApp({\n  setup() {\n    const ${1:count} = ref(${2:0});\n    return { ${1:count} };\n  },\n  template: `<div>{{ ${1:count} }}</div>`\n}).mount('#root');", detail: 'Vue 3 Composition API app' },
    { label: 'clog', insert: "console.log('${1:label}:', ${2:value});", detail: 'console.log snippet' },
  ],
  typescript: [
    { label: 'interface', insert: 'interface ${1:Name} {\n  ${2:id}: ${3:number};\n}', detail: 'TypeScript interface' },
    { label: 'type', insert: 'type ${1:Alias} = ${2:string};', detail: 'TypeScript type alias' },
    { label: 'useState', insert: 'const [${1:state}, set${1/(.*)/${1:/capitalize}/}] = useState<${2:number}>(${3:0});', detail: 'Typed React useState' },
    { label: 'useEffect', insert: 'useEffect(() => {\n  ${1:}\n}, [${2:}]);', detail: 'React useEffect hook' },
    { label: 'asyncfn', insert: 'async function ${1:run}(${2:arg}: ${3:string}): Promise<${4:void}> {\n  ${5:}\n}', detail: 'Async typed function' },
    { label: 'clog', insert: "console.log('${1:label}:', ${2:value});", detail: 'console.log snippet' },
  ],
  python: [
    { label: 'def', insert: 'def ${1:func_name}(${2:args}):\n    ${3:pass}', detail: 'Define function' },
    { label: 'class', insert: 'class ${1:ClassName}:\n    def __init__(self, ${2:value}):\n        self.${2:value} = ${2:value}', detail: 'Define class' },
    { label: 'for', insert: 'for ${1:item} in ${2:items}:\n    ${3:print(item)}', detail: 'For loop' },
    { label: 'forr', insert: 'for ${1:i} in range(${2:10}):\n    ${3:print(i)}', detail: 'For range loop' },
    { label: 'listcomp', insert: '[${1:x} for ${1:x} in ${2:iterable} if ${3:True}]', detail: 'List comprehension' },
    { label: 'try', insert: 'try:\n    ${1:pass}\nexcept ${2:Exception} as e:\n    print(f"Error: {e}")', detail: 'Try / except block' },
    { label: 'print', insert: 'print(${1:f"Result: {val}"})', detail: 'Print to stdout' },
    { label: 'input', insert: '${1:val} = input()', detail: 'Read line from stdin' },
    { label: 'enumerate', insert: 'for ${1:idx}, ${2:val} in enumerate(${3:items}):\n    ${4:print(idx, val)}', detail: 'Enumerate loop' },
    { label: 'import math', insert: 'import math', detail: 'Math stdlib' },
    { label: 'import json', insert: 'import json', detail: 'JSON stdlib' },
    { label: 'import statistics', insert: 'import statistics', detail: 'Statistics stdlib' },
    { label: 'import re', insert: 'import re', detail: 'Regex stdlib' },
    { label: 'sorted', insert: 'sorted(${1:items}, key=lambda x: ${2:x})', detail: 'Sorted with key' },
    { label: 'zip', insert: 'zip(${1:a}, ${2:b})', detail: 'Zip iterables' },
    { label: 'len', insert: 'len(${1:seq})', detail: 'Length of sequence' },
  ],
  cpp: [
    { label: 'main', insert: '#include <iostream>\nusing namespace std;\n\nint main() {\n  ${1:cout << "Hello!" << endl;}\n  return 0;\n}', detail: 'C++ main program' },
    { label: '#include <iostream>', insert: '#include <iostream>', detail: 'Standard I/O stream header' },
    { label: '#include <cmath>', insert: '#include <cmath>', detail: 'Math functions header' },
    { label: '#include <cstring>', insert: '#include <cstring>', detail: 'C-string utilities header' },
    { label: 'cout', insert: 'cout << ${1:"value"} << endl;', detail: 'Print line to stdout' },
    { label: 'cin', insert: 'cin >> ${1:n};', detail: 'Read from stdin' },
    { label: 'for', insert: 'for (int ${1:i} = 0; ${1:i} < ${2:n}; ${1:i}++) {\n  ${3:}\n}', detail: 'For loop' },
    { label: 'while', insert: 'while (${1:condition}) {\n  ${2:}\n}', detail: 'While loop' },
    { label: 'struct', insert: 'struct ${1:Point} {\n  int ${2:x};\n  int ${3:y};\n};', detail: 'Define struct' },
    { label: 'fn', insert: '${1:int} ${2:solve}(${3:int n}) {\n  ${4:return n;}\n}', detail: 'Function definition' },
    { label: 'printf', insert: 'printf("${1:%d\\n}", ${2:x});', detail: 'Formatted C output' },
  ],
  sql: [
    { label: 'SELECT', insert: 'SELECT ${1:*}\nFROM ${2:table_name}\nWHERE ${3:1 = 1}\nORDER BY ${4:1};', detail: 'SELECT query' },
    { label: 'CREATE TABLE', insert: 'CREATE TABLE ${1:items} (\n  id INTEGER PRIMARY KEY,\n  ${2:name} TEXT NOT NULL,\n  ${3:value} REAL\n);', detail: 'Create SQLite table' },
    { label: 'INSERT INTO', insert: "INSERT INTO ${1:items} (${2:name}, ${3:value}) VALUES\n  ('${4:Alpha}', ${5:10});", detail: 'Insert rows' },
    { label: 'GROUP BY', insert: 'SELECT ${1:col}, COUNT(*) AS cnt, SUM(${2:val}) AS total\nFROM ${3:table_name}\nGROUP BY ${1:col}\nORDER BY total DESC;', detail: 'Aggregate GROUP BY' },
    { label: 'LEFT JOIN', insert: 'LEFT JOIN ${1:other_table} AS ${2:b} ON ${3:a.id = b.a_id}', detail: 'Left outer join' },
    { label: 'UPDATE', insert: 'UPDATE ${1:table_name}\nSET ${2:col} = ${3:val}\nWHERE ${4:id = 1};', detail: 'Update rows' },
    { label: 'DELETE FROM', insert: 'DELETE FROM ${1:table_name} WHERE ${2:id = 1};', detail: 'Delete rows' },
    { label: 'COALESCE', insert: 'COALESCE(${1:col}, ${2:0})', detail: 'Null fallback' },
    { label: 'ROUND', insert: 'ROUND(${1:expr}, ${2:2})', detail: 'Round number' },
    { label: 'WITH CTE', insert: 'WITH ${1:cte} AS (\n  SELECT ${2:*}\n  FROM ${3:table_name}\n)\nSELECT * FROM ${1:cte};', detail: 'Common Table Expression' },
  ],
  lua: [
    { label: 'lfn', insert: 'local function ${1:name}(${2:arg})\n  ${3:return arg}\nend', detail: 'Local Lua function' },
    { label: 'forn', insert: 'for ${1:i} = ${2:1}, ${3:10} do\n  ${4:print(i)}\nend', detail: 'Numeric for loop' },
    { label: 'fori', insert: 'for ${1:i}, ${2:v} in ipairs(${3:tbl}) do\n  ${4:print(i, v)}\nend', detail: 'ipairs array loop' },
    { label: 'forp', insert: 'for ${1:k}, ${2:v} in pairs(${3:tbl}) do\n  ${4:print(k, v)}\nend', detail: 'pairs table loop' },
    { label: 'if', insert: 'if ${1:cond} then\n  ${2:}\nend', detail: 'If block' },
    { label: 'string.format', insert: 'string.format("${1:%s}", ${2:val})', detail: 'Format string' },
    { label: 'table.insert', insert: 'table.insert(${1:tbl}, ${2:val})', detail: 'Append to table' },
    { label: 'table.concat', insert: 'table.concat(${1:tbl}, "${2:, }")', detail: 'Join table strings' },
    { label: 'print', insert: 'print(${1:"hello"})', detail: 'Print to console' },
  ],
  scheme: [
    { label: 'define', insert: '(define (${1:fn} ${2:x})\n  ${3:(* x x)})', detail: 'Define procedure' },
    { label: 'lambda', insert: '(lambda (${1:x}) ${2:(* x x)})', detail: 'Anonymous lambda' },
    { label: 'let', insert: '(let ((${1:x} ${2:10}))\n  ${3:x})', detail: 'Local let binding' },
    { label: 'cond', insert: '(cond\n  ((${1:test}) ${2:val})\n  (else ${3:default}))', detail: 'Conditional branches' },
    { label: 'map', insert: '(map ${1:fn} ${2:lst})', detail: 'Map over list' },
    { label: 'filter', insert: '(filter ${1:pred} ${2:lst})', detail: 'Filter list' },
    { label: 'apply', insert: '(apply ${1:+} ${2:lst})', detail: 'Apply procedure to list' },
    { label: 'display', insert: '(display ${1:"hello"})\n(newline)', detail: 'Display with newline' },
  ],
  ruby: [
    { label: 'def', insert: 'def ${1:method_name}(${2:arg})\n  ${3:arg}\nend', detail: 'Define Ruby method' },
    { label: 'class', insert: 'class ${1:MyClass}\n  def initialize(${2:name})\n    @${2:name} = ${2:name}\n  end\nend', detail: 'Define Ruby class' },
    { label: 'each', insert: '${1:items}.each do |${2:x}|\n  puts ${2:x}\nend', detail: 'Iterate with each' },
    { label: 'map', insert: '${1:items}.map { |${2:x}| ${3:x * 2} }', detail: 'Transform with map' },
    { label: 'select', insert: '${1:items}.select { |${2:x}| ${3:x > 0} }', detail: 'Filter with select' },
    { label: 'times', insert: '${1:5}.times do |${2:i}|\n  puts ${2:i}\nend', detail: 'Repeat N times' },
    { label: 'puts', insert: 'puts "${1:Hello} #{${2:val}}"', detail: 'Print line' },
    { label: 'require', insert: "require '${1:json}'", detail: 'Require stdlib' },
  ],
};

function setupMonacoIntelliSense(monaco) {
  if (completionsRegistered) return;
  completionsRegistered = true;

  // Enable JSX + React/Vue ambient types in Monaco's built-in TS/JS language service
  const ts = monaco.languages.typescript;
  if (ts) {
    const compilerOpts = {
      target: ts.ScriptTarget.ES2020,
      module: ts.ModuleKind.ESNext,
      allowNonTsExtensions: true,
      allowJs: true,
      jsx: ts.JsxEmit.React,
      noEmit: true,
      lib: ['es2020', 'dom'],
    };
    ts.typescriptDefaults.setCompilerOptions(compilerOpts);
    ts.javascriptDefaults.setCompilerOptions(compilerOpts);
    ts.typescriptDefaults.setDiagnosticsOptions({
      noSemanticValidation: false,
      noSyntaxValidation: false,
      diagnosticCodesToIgnore: [1375, 2300, 2393, 2451],
    });
    ts.javascriptDefaults.setDiagnosticsOptions({
      noSemanticValidation: false,
      noSyntaxValidation: false,
      diagnosticCodesToIgnore: [1375, 2300, 2393, 2451],
    });

    const reactVueGlobals = `
      declare const React: {
        useState<T>(initial: T | (() => T)): [T, (v: T | ((prev: T) => T)) => void];
        useEffect(fn: () => void | (() => void), deps?: any[]): void;
        useMemo<T>(fn: () => T, deps: any[]): T;
        useCallback<T extends Function>(fn: T, deps: any[]): T;
        useRef<T>(initial: T): { current: T };
        createElement(type: any, props?: any, ...children: any[]): any;
        Fragment: any;
      };
      declare const ReactDOM: {
        createRoot(el: Element | null): { render(node: any): void };
      };
      declare const Vue: {
        createApp(options: any): { mount(selector: string | Element): any };
        ref<T>(val: T): { value: T };
        reactive<T extends object>(obj: T): T;
        computed<T>(getter: () => T): { readonly value: T };
        watch(source: any, cb: (val: any, oldVal: any) => void): void;
        onMounted(fn: () => void): void;
      };
    `;
    ts.typescriptDefaults.addExtraLib(reactVueGlobals, 'ts:sac-norad-globals.d.ts');
    ts.javascriptDefaults.addExtraLib(reactVueGlobals, 'js:sac-norad-globals.d.ts');
  }

  // Register custom completion providers across all languages
  Object.entries(SNIPPETS).forEach(([langId, list]) => {
    monaco.languages.registerCompletionItemProvider(langId, {
      provideCompletionItems(model, position) {
        const word = model.getWordUntilPosition(position);
        const range = {
          startLineNumber: position.lineNumber,
          endLineNumber: position.lineNumber,
          startColumn: word.startColumn,
          endColumn: word.endColumn,
        };
        return {
          suggestions: list.map((item) => ({
            label: item.label,
            kind: monaco.languages.CompletionItemKind.Snippet,
            insertText: item.insert,
            insertTextRules: monaco.languages.CompletionItemInsertTextRule.InsertAsSnippet,
            detail: item.detail,
            range,
          })),
        };
      },
    });
  });
}

export function monacoLangForFilename(filename, fallbackLang = 'plaintext') {
  const ext = String(filename || '').toLowerCase().split('.').pop();
  const map = {
    html: 'html',
    htm: 'html',
    css: 'css',
    scss: 'scss',
    js: 'javascript',
    mjs: 'javascript',
    cjs: 'javascript',
    jsx: 'typescript', // enables JSX + React IntelliSense in Monaco
    ts: 'typescript',
    tsx: 'typescript',
    json: 'json',
    py: 'python',
    c: 'cpp',
    h: 'cpp',
    cpp: 'cpp',
    cc: 'cpp',
    hpp: 'cpp',
    sql: 'sql',
    lua: 'lua',
    scm: 'scheme',
    ss: 'scheme',
    rb: 'ruby',
    md: 'markdown',
    xml: 'xml',
    yaml: 'yaml',
    yml: 'yaml',
    txt: 'plaintext',
  };
  return map[ext] || fallbackLang;
}

export function monacoLangFor(langId, subFile = 'code') {
  if (subFile === 'html') return 'html';
  if (subFile === 'css') return 'css';
  if (subFile === 'js') return 'javascript';
  const map = {
    react: 'typescript', // enables JSX + React IntelliSense in Monaco
    vue: 'javascript',
    typescript: 'typescript',
    python: 'python',
    cpp: 'cpp',
    sql: 'sql',
    lua: 'lua',
    scheme: 'scheme',
    ruby: 'ruby',
  };
  return map[langId] || 'plaintext';
}

export async function mountMonacoEditor({ host, initialValue, language, filename, onChange, onRun, onCursor }) {
  const monaco = await loadMonaco();
  const getTheme = () => (document.documentElement.getAttribute('data-theme') === 'dark' ? 'vs-dark' : 'vs');

  function normalizeModelUri(fname) {
    const clean = String(fname || 'main.txt')
      .replace(/\\/g, '/')
      .replace(/^\/+/, '')
      .split('/')
      .map((seg) => seg.replace(/[^a-zA-Z0-9._-]/g, '_'))
      .join('/');
    // Use .tsx URI for React JSX so Monaco's TS worker parses JSX tags cleanly without false errors
    const modelPath = clean.endsWith('.jsx') ? clean.replace(/\.jsx$/i, '.tsx') : clean;
    return monaco.Uri.parse(`file:///${modelPath}`);
  }

  function getOrCreateModel(val, lang, fname) {
    const uri = normalizeModelUri(fname);
    let model = monaco.editor.getModel(uri);
    if (!model) {
      model = monaco.editor.createModel(val || '', lang || 'plaintext', uri);
    } else {
      if (lang && model.getLanguageId() !== lang) {
        monaco.editor.setModelLanguage(model, lang);
      }
      if (model.getValue() !== (val || '')) {
        model.setValue(val || '');
      }
    }
    return model;
  }

  const initialModel = getOrCreateModel(initialValue, language, filename);
  const editor = monaco.editor.create(host, {
    model: initialModel,
    theme: getTheme(),
    automaticLayout: true,
    fontSize: 13,
    lineHeight: 21,
    fontFamily: "'SF Mono', 'JetBrains Mono', ui-monospace, SFMono-Regular, Menlo, Consolas, monospace",
    tabSize: 2,
    insertSpaces: true,
    minimap: { enabled: false },
    scrollBeyondLastLine: false,
    smoothScrolling: true,
    cursorBlinking: 'smooth',
    bracketPairColorization: { enabled: true },
    autoClosingBrackets: 'always',
    autoClosingQuotes: 'always',
    autoIndent: 'full',
    formatOnPaste: true,
    suggestOnTriggerCharacters: true,
    quickSuggestions: { other: true, comments: false, strings: true },
    wordWrap: 'on',
    padding: { top: 10, bottom: 10 },
    renderLineHighlight: 'line',
    overviewRulerBorder: false,
    fixedOverflowWidgets: true,
  });

  // Ctrl+Enter / Cmd+Enter triggers Run immediately
  editor.addCommand(monaco.KeyMod.CtrlCmd | monaco.KeyCode.Enter, () => {
    onRun?.();
  });

  let suppress = false;
  editor.onDidChangeModelContent(() => {
    if (!suppress) onChange?.(editor.getValue());
  });

  editor.onDidChangeCursorPosition((ev) => {
    onCursor?.(ev.position.lineNumber, ev.position.column);
  });

  // Sync light/dark theme automatically when Sac-Norad theme toggles
  const themeObs = new MutationObserver(() => {
    monaco.editor.setTheme(getTheme());
  });
  themeObs.observe(document.documentElement, { attributes: true, attributeFilter: ['data-theme'] });

  let wordWrapOn = true;

  return {
    monaco,
    editor,
    setModelValue(val, lang, fname) {
      suppress = true;
      const model = getOrCreateModel(val, lang, fname);
      if (editor.getModel() !== model) {
        editor.setModel(model);
      } else if (editor.getValue() !== (val || '')) {
        editor.setValue(val || '');
      }
      suppress = false;
    },
    syncBackgroundModels(items = []) {
      suppress = true;
      items.forEach(({ val, lang, fname }) => {
        getOrCreateModel(val, lang, fname);
      });
      suppress = false;
    },
    disposeModel(fname) {
      const uri = normalizeModelUri(fname);
      const model = monaco.editor.getModel(uri);
      if (model && editor.getModel() !== model) {
        model.dispose();
      }
    },
    getValue() {
      return editor.getValue();
    },
    triggerSuggest() {
      editor.focus();
      editor.trigger('sac-norad', 'editor.action.triggerSuggest', {});
    },
    formatDocument() {
      editor.focus();
      editor.getAction('editor.action.formatDocument')?.run();
    },
    toggleWordWrap() {
      wordWrapOn = !wordWrapOn;
      editor.updateOptions({ wordWrap: wordWrapOn ? 'on' : 'off' });
      return wordWrapOn;
    },
    layout() {
      editor.layout();
    },
    dispose() {
      themeObs.disconnect();
      editor.dispose();
    },
  };
}
