export const LANG_MAP = {
  py: 'Python', js: 'JavaScript', mjs: 'JavaScript', cjs: 'JavaScript', jsx: 'JavaScript JSX',
  ts: 'TypeScript', tsx: 'TypeScript TSX', html: 'HTML', htm: 'HTML', css: 'CSS', scss: 'SCSS',
  svg: 'SVG', xml: 'XML', json: 'JSON', sql: 'SQL', md: 'Markdown', markdown: 'Markdown',
  java: 'Java', kt: 'Kotlin', kts: 'Kotlin', c: 'C', h: 'C Header', cpp: 'C++', cc: 'C++',
  hpp: 'C++ Header', cs: 'C#', go: 'Go', rs: 'Rust', php: 'PHP', rb: 'Ruby', dart: 'Dart',
  sh: 'Shell', bash: 'Shell', yml: 'YAML', yaml: 'YAML', toml: 'TOML', csv: 'CSV', tsv: 'TSV',
  txt: 'Plain text',
};

export const EXT_ICON_INFO = {
  py: { label: 'PY', color: '#3b82f6' },
  js: { label: 'JS', color: '#eab308' },
  mjs: { label: 'JS', color: '#eab308' },
  ts: { label: 'TS', color: '#38bdf8' },
  tsx: { label: 'TX', color: '#38bdf8' },
  jsx: { label: 'JX', color: '#61dafb' },
  html: { label: '<>', color: '#f97316' },
  htm: { label: '<>', color: '#f97316' },
  css: { label: '#', color: '#38bdf8' },
  sql: { label: 'DB', color: '#a855f7' },
  json: { label: '{}', color: '#facc15' },
  md: { label: 'M', color: '#60a5fa' },
  svg: { label: 'SV', color: '#fb923c' },
  java: { label: 'JV', color: '#ef4444' },
  kt: { label: 'KT', color: '#a78bfa' },
  c: { label: 'C', color: '#60a5fa' },
  cpp: { label: 'C+', color: '#3b82f6' },
  rs: { label: 'RS', color: '#f97316' },
  go: { label: 'GO', color: '#22d3ee' },
  sh: { label: '$', color: '#4ade80' },
  yml: { label: 'YM', color: '#f472b6' },
  yaml: { label: 'YM', color: '#f472b6' },
};

export function extOf(name = '') {
  const i = name.lastIndexOf('.');
  return i >= 0 ? name.slice(i + 1).toLowerCase() : '';
}

export function detectLanguage(name = '') {
  return LANG_MAP[extOf(name)] || 'Plain text';
}

export function sanitizeRelPath(path = '') {
  const parts = String(path)
    .replace(/\\/g, '/')
    .split('/')
    .map(p => p.trim().replace(/[\x00-\x1f]/g, ''))
    .filter(p => p && p !== '.' && p !== '..');
  return parts.join('/');
}

export function baseName(path = '') {
  const clean = sanitizeRelPath(path);
  const i = clean.lastIndexOf('/');
  return i >= 0 ? clean.slice(i + 1) : clean;
}

export function dirName(path = '') {
  const clean = sanitizeRelPath(path);
  const i = clean.lastIndexOf('/');
  return i >= 0 ? clean.slice(0, i) : '';
}

export function buildFileTree(folders = [], files = []) {
  const root = { type: 'folder', name: '', path: '', children: [] };
  const folderMap = new Map([['', root]]);

  const ensureFolder = (rel) => {
    const clean = sanitizeRelPath(rel);
    if (!clean) return root;
    if (folderMap.has(clean)) return folderMap.get(clean);
    const parentPath = dirName(clean);
    const parent = ensureFolder(parentPath);
    const node = { type: 'folder', name: baseName(clean), path: clean, children: [] };
    parent.children.push(node);
    folderMap.set(clean, node);
    return node;
  };

  for (const fp of folders) ensureFolder(fp);
  for (const f of files) {
    const clean = sanitizeRelPath(f.path || f.name);
    const parent = ensureFolder(dirName(clean));
    parent.children.push({ type: 'file', name: baseName(clean), path: clean, file: f });
  }

  const sortNode = (node) => {
    node.children.sort((a, b) => {
      if (a.type !== b.type) return a.type === 'folder' ? -1 : 1;
      return a.name.localeCompare(b.name, undefined, { sensitivity: 'base' });
    });
    for (const ch of node.children) if (ch.type === 'folder') sortNode(ch);
  };
  sortNode(root);
  return root.children;
}

export function createSampleWorkspace() {
  return {
    rootName: 'AstraCodeX',
    folders: ['src', 'web', 'data'],
    files: [
      {
        path: 'src/main.py',
        name: 'main.py',
        text: `# Astra Codex — Real Offline Python (MicroPython v1.24.1 WASM)
import math, json, statistics, csv, io

scores = [78, 84, 91, 88, 91, 72]
buf = io.StringIO()
w = csv.writer(buf)
w.writerow(["student", "score"])
for i, s in enumerate(scores, 1):
    w.writerow([f"S{i}", s])

report = {
    "app": "Astra Codex",
    "mean": round(statistics.mean(scores), 2),
    "median": statistics.median(scores),
    "mode": statistics.mode(scores),
    "stdev": round(statistics.stdev(scores), 2),
    "sqrt_144": math.sqrt(144),
    "csv_rows": len(list(csv.reader(io.StringIO(buf.getvalue())))),
}
print("Hello from real offline Python!")
print(json.dumps(report))
`,
      },
      {
        path: 'src/hello.ts',
        name: 'hello.ts',
        text: `// Astra Codex — Real Offline TypeScript 5.8.3 Compiler
interface CourseStats {
  name: string;
  scores: number[];
}

function summarize(course: CourseStats): string {
  const total = course.scores.reduce((acc, n) => acc + n, 0);
  const avg = (total / course.scores.length).toFixed(1);
  return \`\${course.name}: average = \${avg} (\${course.scores.length} students)\`;
}

console.log(summarize({ name: "AI Foundations", scores: [88, 94, 79, 91] }));
`,
      },
      {
        path: 'web/index.html',
        name: 'index.html',
        text: `<!doctype html>
<html lang="en">
<head>
  <meta charset="utf-8">
  <title>Astra Codex Preview</title>
  <link rel="stylesheet" href="style.css">
</head>
<body>
  <main class="card">
    <h1>Astra Codex</h1>
    <p>Multi-file HTML, CSS &amp; JavaScript running offline.</p>
    <button id="btn">Click counter: <span id="count">0</span></button>
  </main>
  <script src="script.js"></script>
</body>
</html>
`,
      },
      {
        path: 'web/style.css',
        name: 'style.css',
        text: `body {
  margin: 0;
  min-height: 100vh;
  display: grid;
  place-items: center;
  background: #141820;
  color: #e6edf3;
  font-family: system-ui, sans-serif;
}
.card {
  background: #1f2430;
  border: 1px solid #30363d;
  border-radius: 12px;
  padding: 24px 28px;
  text-align: center;
}
h1 { margin: 0 0 8px; color: #58a6ff; }
button {
  margin-top: 12px;
  padding: 8px 16px;
  border: 0;
  border-radius: 6px;
  background: #007acc;
  color: #fff;
  cursor: pointer;
}
`,
      },
      {
        path: 'web/script.js',
        name: 'script.js',
        text: `let count = 0;
const btn = document.getElementById('btn');
const span = document.getElementById('count');
if (btn && span) {
  btn.addEventListener('click', () => {
    count += 1;
    span.textContent = String(count);
    console.log('Clicked:', count);
  });
}
console.log('Astra Codex JS ready!');
`,
      },
      {
        path: 'data/schema.sql',
        name: 'schema.sql',
        text: `-- Astra Codex — Real Offline SQLite 3 (sql.js WASM)
CREATE TABLE projects (
  id INTEGER PRIMARY KEY,
  name TEXT NOT NULL,
  language TEXT NOT NULL,
  offline_ready INTEGER NOT NULL
);

INSERT INTO projects (name, language, offline_ready) VALUES
  ('Astra Codex Core', 'Java / WebView', 1),
  ('Python Runner', 'MicroPython WASM', 1),
  ('TypeScript Compiler', 'tsc 5.8.3', 1),
  ('SQL Engine', 'SQLite 3 WASM', 1),
  ('Web Preview', 'HTML/CSS/JS', 1);

SELECT id, name, language FROM projects WHERE offline_ready = 1 ORDER BY id;
`,
      },
      {
        path: 'README.md',
        name: 'README.md',
        text: `# Astra Codex Sample Workspace

Open any file and press **Run** (or \`Ctrl+Enter\`) to test offline runtimes:

- \`src/main.py\` — **MicroPython v1.24.1 (WASM)** with bundled \`statistics\` & \`csv\` pure-Python subsets and \`input()\` queue
- \`src/hello.ts\` — **TypeScript 5.8.3** offline transpile + sandboxed execution
- \`data/schema.sql\` — **SQLite 3 (sql.js v1.13.0 WASM)** with CSV/JSON export & DB persistence
- \`web/index.html\` — Multi-file Live Preview (inlines \`style.css\` & \`script.js\`)
- \`web/script.js\` — Isolated JavaScript sandbox runner

Note: Native OS compilers (C/C++/Java/Kotlin/Rust/Go), full CPython/pip/NumPy/pandas/matplotlib/scikit-learn, and OS PTY shell are not bundled offline.
`,
      },
    ],
  };
}

const KEYWORDS = {
  py: ['def', 'class', 'import', 'from', 'as', 'return', 'if', 'elif', 'else', 'for', 'while', 'in', 'not', 'and', 'or', 'try', 'except', 'finally', 'with', 'lambda', 'pass', 'break', 'continue', 'yield', 'async', 'await', 'True', 'False', 'None', 'print', 'len', 'range', 'dict', 'list', 'str', 'int', 'float'],
  js: ['const', 'let', 'var', 'function', 'return', 'if', 'else', 'for', 'while', 'of', 'in', 'switch', 'case', 'break', 'continue', 'try', 'catch', 'finally', 'throw', 'new', 'class', 'extends', 'import', 'export', 'default', 'async', 'await', 'true', 'false', 'null', 'undefined', 'console', 'console.log', 'document.getElementById', 'addEventListener'],
  sql: ['SELECT', 'FROM', 'WHERE', 'INSERT', 'INTO', 'VALUES', 'UPDATE', 'SET', 'DELETE', 'CREATE', 'TABLE', 'DROP', 'ALTER', 'JOIN', 'LEFT', 'INNER', 'ON', 'GROUP BY', 'ORDER BY', 'LIMIT', 'PRIMARY KEY', 'INTEGER', 'TEXT', 'REAL', 'NOT NULL', 'PRAGMA', 'COUNT', 'SUM', 'AVG'],
  html: ['<!doctype html>', '<html>', '<head>', '<body>', '<div class="">', '<main>', '<section>', '<h1>', '<p>', '<button>', '<link rel="stylesheet" href="">', '<script src=""></script>'],
  css: ['display', 'flex', 'grid', 'margin', 'padding', 'background', 'color', 'border', 'border-radius', 'font-family', 'font-size', 'align-items', 'justify-content', 'min-height'],
  java: ['public', 'private', 'class', 'interface', 'static', 'void', 'final', 'return', 'new', 'if', 'else', 'for', 'while', 'try', 'catch', 'import', 'package'],
  kt: ['fun', 'val', 'var', 'class', 'data class', 'object', 'interface', 'override', 'return', 'if', 'else', 'when', 'for', 'while', 'import', 'package', 'null', 'true', 'false'],
};
KEYWORDS.mjs = KEYWORDS.js;
KEYWORDS.ts = [...KEYWORDS.js, 'interface', 'type', 'enum', 'implements', 'readonly', 'string', 'number', 'boolean'];
KEYWORDS.tsx = KEYWORDS.ts;
KEYWORDS.jsx = KEYWORDS.js;
KEYWORDS.kts = KEYWORDS.kt;
KEYWORDS.java = [...KEYWORDS.java, 'System', 'String', 'println', 'print', 'main', 'Scanner', 'ArrayList', 'HashMap', 'boolean', 'int', 'long', 'double', 'throws', 'throw'];
KEYWORDS.py = [...KEYWORDS.py, 'input', 'enumerate', 'zip', 'sum', 'min', 'max', 'sorted', 'open', 'set', 'tuple', 'isinstance', 'super', 'classmethod', 'staticmethod', 'property', 'Exception'];
Object.assign(KEYWORDS, {
  c: ['int','char','float','double','void','struct','union','enum','typedef','sizeof','include','define','printf','scanf','malloc','free','return','if','else','for','while','switch','case','break','continue','const','static'],
  cpp: ['class','struct','namespace','std::','std::cout','std::cin','std::vector','std::string','include','template','typename','auto','constexpr','public','private','protected','return','if','else','for','while','try','catch','new','delete','nullptr','int','void','main'],
  cs: ['class','namespace','using','public','private','internal','static','void','string','int','var','Console','Console.WriteLine','WriteLine','async','await','interface','struct','record','return','if','else','foreach','for','while','try','catch'],
  rs: ['fn','let','mut','struct','enum','trait','impl','pub','use','mod','match','Some','None','Ok','Err','println!','main','Vec','String','Result','Option','return','for','while','loop','async','await'],
  go: ['func','package','import','var','const','type','struct','interface','go','defer','select','range','map','make','append','len','fmt.Println','Println','return','if','else','for','switch','case','chan','nil','main'],
  php: ['function','class','namespace','use','public','private','protected','static','echo','print','array','foreach','if','else','return','try','catch','new','null','true','false'],
  rb: ['def','class','module','require','include','puts','print','attr_reader','attr_accessor','do','end','if','elsif','else','unless','while','until','each','return','yield','begin','rescue','nil'],
  r: ['function','library','require','data.frame','c','mean','median','sd','plot','ggplot','read.csv','if','else','for','while','return','TRUE','FALSE','NA','NULL'],
  dart: ['class','void','main','final','const','var','dynamic','String','int','double','bool','import','export','extends','implements','Future','async','await','Widget','build','return','if','else','for','while','print'],
  swift: ['func','let','var','struct','class','protocol','extension','enum','import','guard','if','else','switch','case','for','while','return','print','String','Int','Bool','async','await','throws','try','nil'],
  sh: ['echo','printf','read','export','cd','pwd','ls','mkdir','touch','test','if','then','elif','else','fi','for','while','do','done','case','esac','function','local','return','exit'],
  lua: ['function','local','end','if','then','elseif','else','for','while','repeat','until','return','require','print','pairs','ipairs','nil','true','false'],
  json: ['true','false','null'],
  yaml: ['true','false','null'],
  toml: ['true','false'],
  xml: ['<?xml','<root>','<item>'],
  md: ['# Heading','## Heading','```'],
});
for (const [alias, canonical] of Object.entries({cc:'cpp',cxx:'cpp',hpp:'cpp',h:'c',bash:'sh',zsh:'sh',yml:'yaml',htm:'html',scss:'css',sass:'css',markdown:'md',pyw:'py',pyi:'py',mjs:'js',cjs:'js',rs:'rs'})) KEYWORDS[alias] = KEYWORDS[canonical];


const KEYWORD_SET = {
  py: new Set(KEYWORDS.py),
  js: new Set(KEYWORDS.js),
  ts: new Set(KEYWORDS.ts),
  sql: new Set(KEYWORDS.sql.flatMap(k => k.toLowerCase().split(' '))),
  java: new Set(KEYWORDS.java),
  kt: new Set(KEYWORDS.kt),
};

export function handleAutoIndent(text, selStart, selEnd, tabUnit = '    ') {
  const before = text.slice(0, selStart);
  const after = text.slice(selEnd);
  const lineStart = before.lastIndexOf('\n') + 1;
  const line = before.slice(lineStart);
  const lead = (line.match(/^[ \t]*/) || [''])[0];
  const trimmed = line.trimEnd();
  const extra = /[{([:]$/.test(trimmed) ? tabUnit : '';
  const nextChar = after[0] || '';
  const closingAfter = (trimmed.endsWith('{') && nextChar === '}') ||
    (trimmed.endsWith('[') && nextChar === ']') ||
    (trimmed.endsWith('(') && nextChar === ')');
  if (closingAfter) {
    const insert = `\n${lead}${extra}\n${lead}`;
    const caret = selStart + 1 + lead.length + extra.length;
    return { text: before + insert + after, start: caret, end: caret };
  }
  const insert = `\n${lead}${extra}`;
  const caret = selStart + insert.length;
  return { text: before + insert + after, start: caret, end: caret };
}

const PAIRS = { '(': ')', '[': ']', '{': '}', '"': '"', "'": "'", '`': '`' };
const CLOSERS = new Set([')', ']', '}', '"', "'", '`']);

export function handleBracketPair(text, selStart, selEnd, ch) {
  if (selStart === selEnd && CLOSERS.has(ch) && text[selStart] === ch && !(ch in PAIRS && text[selStart - 1] === ch)) {
    // Skip over matching closer already present
    return { text, start: selStart + 1, end: selStart + 1, handled: true };
  }
  if (!(ch in PAIRS)) return { handled: false };
  const close = PAIRS[ch];
  const before = text.slice(0, selStart);
  const sel = text.slice(selStart, selEnd);
  const after = text.slice(selEnd);
  // Avoid auto-pairing quote right after word char (apostrophes like don't)
  if ((ch === "'" || ch === '"') && selStart === selEnd && /\w/.test(before.slice(-1))) {
    return { handled: false };
  }
  return {
    text: before + ch + sel + close + after,
    start: selStart + 1,
    end: selStart + 1 + sel.length,
    handled: true,
  };
}

export function getCompletions(text, cursor, ext = '') {
  const before = text.slice(0, cursor);
  const m = before.match(/[A-Za-z_#<][\w-]*$/);
  const prefix = m ? m[0] : '';
  const low = prefix.toLowerCase();
  const base = KEYWORDS[String(ext).toLowerCase()] || [];
  const ids = [...new Set((text.match(/\b[A-Za-z_][A-Za-z0-9_]{2,}\b/g) || []).slice(0, 120))];
  const pool = [...new Set([...base, ...ids])];
  const filtered = prefix
    ? pool.filter(item => item.toLowerCase().startsWith(low) && item !== prefix)
    : base.slice(0, 12);
  return { prefix, items: filtered.slice(0, 12) };
}

const SNIPPET_BUILTINS = {
  py: new Set(['print','input','len','range','enumerate','zip','sum','min','max','sorted','open','list','dict','set','tuple','isinstance','super','classmethod','staticmethod','property']),
  js: new Set(['console','JSON','Math','Promise','Array','Object','Map','Set','parseInt','parseFloat']),
  ts: new Set(['console','JSON','Math','Promise','Array','Object','Map','Set','Record','Partial']),
  java: new Set(['System','String','Scanner','ArrayList','HashMap','println','print','main']),
  cpp: new Set(['std::','std::cout','std::cin','std::vector','std::string','main']),
  c: new Set(['printf','scanf','malloc','free','sizeof','main']),
  rs: new Set(['println!','Vec','String','Result','Option','Some','None','Ok','Err','main']),
  go: new Set(['fmt.Println','Println','make','append','len','main']),
  sh: new Set(['echo','printf','read','cd','pwd','ls','mkdir','touch','test']),
};

export function getRichCompletions(text, cursor, ext = '') {
  const safeCursor = Math.max(0, Math.min(text.length, Number(cursor) || 0));
  const lang = String(ext || '').toLowerCase();
  const before = text.slice(0, safeCursor);
  const m = before.match(/[A-Za-z_#<][\w:.-]*$/);
  const prefix = m ? m[0] : '';
  const start = safeCursor - prefix.length;
  const low = prefix.toLowerCase();
  const base = KEYWORDS[lang] || [];
  const builtins = SNIPPET_BUILTINS[lang] || new Set();
  const baseSet = new Set(base);
  const ids = [...new Set((text.match(/\b[A-Za-z_][A-Za-z0-9_]{2,}\b/g) || []).slice(0, 160))];

  const candidates = [];
  const seen = new Set();
  const add = (label, kind, detail) => {
    if (!label || seen.has(label) || label === prefix) return;
    seen.add(label);
    candidates.push({ label, kind, detail, insertText: label, start, end: safeCursor });
  };
  for (const kw of base) {
    if (!prefix || kw.toLowerCase().startsWith(low)) {
      add(kw, builtins.has(kw) ? 'builtin' : 'keyword', `${lang || 'code'} ${builtins.has(kw) ? 'built-in' : 'keyword'}`);
    }
  }
  for (const id of ids) {
    if (baseSet.has(id)) continue;
    if (!prefix || id.toLowerCase().startsWith(low)) {
      add(id, 'symbol', 'Local identifier');
    }
  }
  // Rank exact-case prefix matches first, then keywords/builtins before symbols
  const kindWeight = { keyword: 0, builtin: 1, symbol: 2 };
  candidates.sort((a, b) => {
    const ae = prefix && a.label.startsWith(prefix) ? 0 : 1;
    const be = prefix && b.label.startsWith(prefix) ? 0 : 1;
    if (ae !== be) return ae - be;
    const kw = (kindWeight[a.kind] ?? 3) - (kindWeight[b.kind] ?? 3);
    if (kw !== 0) return kw;
    return a.label.length - b.label.length;
  });
  return { prefix, start, end: safeCursor, lang, items: candidates.slice(0, 12) };
}

export function tokenizeLine(line, ext = '') {
  const tokens = [];
  if (!line) return [{ type: 'plain', value: ' ' }];
  let re;
  if (ext === 'html' || ext === 'htm' || ext === 'svg' || ext === 'xml') {
    re = /(<!--.*?-->|<\/?[A-Za-z][\w:-]*|\/?>|"[^"]*"|'[^']*')/g;
  } else if (ext === 'css' || ext === 'scss') {
    re = /(\/\*.*?\*\/|"(?:[^"\\]|\\.)*"|'(?:[^'\\]|\\.)*'|#[0-9a-fA-F]{3,8}\b|[a-z-]+(?=\s*:)|\b\d+(?:\.\d+)?(?:px|em|rem|%|vh|vw|s|ms)?\b)/g;
  } else if (ext === 'sql') {
    re = /(--.*$|'(?:[^']|'')*'|\b(?:SELECT|FROM|WHERE|INSERT|INTO|VALUES|UPDATE|SET|DELETE|CREATE|TABLE|DROP|ALTER|JOIN|LEFT|RIGHT|INNER|ON|GROUP|BY|ORDER|LIMIT|PRIMARY|KEY|INTEGER|TEXT|REAL|NOT|NULL|AND|OR|AS|DISTINCT|PRAGMA|COUNT|SUM|AVG|MAX|MIN)\b|\b\d+(?:\.\d+)?\b)/gi;
  } else if (ext === 'json') {
    re = /("(?:[^"\\]|\\.)*"(?=\s*:)|"(?:[^"\\]|\\.)*"|\b(?:true|false|null)\b|-?\d+(?:\.\d+)?)/g;
  } else if (ext === 'md' || ext === 'markdown') {
    re = /^(#{1,6}\s.*$)|(```.*$|`[^`]+`|\*\*[^*]+\*\*|^\s*[-*+]\s)/g;
  } else if (ext === 'py' || ext === 'sh' || ext === 'bash' || ext === 'yml' || ext === 'yaml') {
    re = /(#.*$|"(?:[^"\\]|\\.)*"|'(?:[^'\\]|\\.)*'|\b(?:def|class|import|from|as|return|if|elif|else|for|while|in|not|and|or|try|except|finally|with|lambda|pass|break|continue|yield|async|await|True|False|None|true|false|null)\b|@[A-Za-z_]\w*|\b\d+(?:\.\d+)?\b)/g;
  } else {
    re = /(\/\/.*$|\/\*.*?\*\/|"(?:[^"\\]|\\.)*"|'(?:[^'\\]|\\.)*'|`(?:[^`\\]|\\.)*`|\b(?:const|let|var|function|return|if|else|for|while|of|in|switch|case|break|continue|try|catch|finally|throw|new|class|extends|import|export|default|async|await|public|private|static|void|final|fun|val|interface|type|package|true|false|null|undefined|this)\b|\b\d+(?:\.\d+)?\b)/g;
  }

  let last = 0;
  for (const m of line.matchAll(re)) {
    if (m.index > last) tokens.push({ type: 'plain', value: line.slice(last, m.index) });
    const v = m[0];
    let type = 'kw';
    if (v.startsWith('//') || v.startsWith('/*') || v.startsWith('#') && ext !== 'css' && ext !== 'md' || v.startsWith('--') || v.startsWith('<!--')) type = 'comment';
    else if ((v.startsWith('"') && v.endsWith('"') && ext === 'json' && line.slice(m.index + v.length).trimStart().startsWith(':'))) type = 'prop';
    else if (v.startsWith('"') || v.startsWith("'") || v.startsWith('`')) type = 'string';
    else if (/^-?\d/.test(v)) type = 'number';
    else if (v.startsWith('<') || v === '>' || v === '/>') type = 'tag';
    else if (ext === 'css' && line[m.index + v.length] === ':' || (ext === 'css' && v.startsWith('#'))) type = 'prop';
    else if (v.startsWith('@')) type = 'type';
    else if (ext === 'md' && v.startsWith('#')) type = 'tag';
    tokens.push({ type, value: v });
    last = m.index + v.length;
  }
  if (last < line.length) tokens.push({ type: 'plain', value: line.slice(last) });
  return tokens;
}

export const BUILTIN_EXTENSIONS = [
  { id: 'astra.python-wasm', name: 'Python Offline (MicroPython)', version: '1.24.1', publisher: 'Astra Codex', enabled: true, desc: 'Real in-app Python WASM with stdin queue and statistics/csv helpers.' },
  { id: 'astra.ts-compiler', name: 'TypeScript Compiler (offline)', version: '5.8.3', publisher: 'Astra Codex', enabled: true, desc: 'Official Apache-2.0 tsc transpiler + diagnostics + sandboxed JS run.' },
  { id: 'astra.sqlite-wasm', name: 'SQLite 3 Engine (sql.js)', version: '1.13.0', publisher: 'Astra Codex', enabled: true, desc: 'Offline SQLite 3 queries, persistence, CSV/JSON export & schema view.' },
  { id: 'astra.html-preview', name: 'Multi-file Live Preview', version: '1.0.0', publisher: 'Astra Codex', enabled: true, desc: 'Sandboxed HTML/CSS/JS, SVG, Markdown, JSON & CSV preview.' },
  { id: 'astra.offline-toolkit', name: 'Offline Developer Toolkit', version: '1.0.0', publisher: 'Astra Codex', enabled: true, desc: '26 text/JSON/Base64/URL/hash utilities with preview & undo.' },
  { id: 'astra.local-git', name: 'Local Git (isomorphic-git)', version: '1.0.0', publisher: 'Astra Codex', enabled: true, desc: 'Stage, commit & log locally in the workspace without remote upload.' },
  { id: 'astra.icon-kit', name: 'Astra Design Icons (120 SVG)', version: '1.0.0', publisher: 'Astra Codex', enabled: true, desc: 'Bundled SVG icon catalog for workspace UI & reference.' },
];

export function validateExtensionManifest(manifest) {
  if (!manifest || typeof manifest !== 'object') return { ok: false, error: 'Manifest must be a JSON object.' };
  if (typeof manifest.id !== 'string' || !/^[a-z0-9][a-z0-9._-]{2,64}$/i.test(manifest.id)) return { ok: false, error: 'Invalid extension id.' };
  if (typeof manifest.name !== 'string' || !manifest.name.trim()) return { ok: false, error: 'Missing extension name.' };
  if (typeof manifest.version !== 'string' || !/^\d+\.\d+\.\d+/.test(manifest.version)) return { ok: false, error: 'Version must be semver (e.g. 1.0.0).' };
  return { ok: true, error: null };
}

export function lineColFromOffset(text, offset) {
  const safe = Math.max(0, Math.min(text.length, offset));
  let line = 1, col = 1;
  for (let i = 0; i < safe; i++) {
    if (text.charCodeAt(i) === 10) { line++; col = 1; } else col++;
  }
  return { line, col };
}

export function validateEntryName(raw, parent = '', files = [], folders = [], ignoreId = null) {
  const name = String(raw || '').trim();
  if (!name || name === '.' || name === '..') return 'Enter a valid name.';
  if (name.length > 120 || /[\\/:*?"<>|\x00-\x1f]/.test(name)) return 'Name contains invalid characters or is too long.';
  const path = (parent ? parent+'/'+name : name).toLowerCase();
  if (folders.some(p => p.toLowerCase() === path) || files.some(f=> f.id !== ignoreId && f.path.toLowerCase()===path)) return 'A file or folder with this name already exists.';
  return '';
}
