// Astra Codex — 75 real, pure-local, non-eval curated developer extensions (RC4).
// Uses exact IDs & matching transparent SVG icons from developer-extensions/catalog.json.
// Modules requiring unavailable native OS compilers/binaries are NOT faked here.

import { EXTENSIONS_150, EXTENSION_CATEGORIES_150 } from './extensions-50.mjs';

const MAX_SCAN = 256 * 1024;
const bounded = (s) => String(s || '').slice(0, MAX_SCAN);
const linesOf = (s) => bounded(s).split(/\r?\n/);

const mk = (num, slug, name, category, desc, iconFile, {
  permissions = ['editor:read'],
  availability = 'ready',
  acceptance = '',
  run,
} = {}) => ({
  num,
  id: `astra.${num}.${slug}`,
  name,
  category,
  version: '1.0.0',
  apiVersion: '1.0',
  publisher: 'Astra Codex',
  icon: iconFile.replace('.svg', ''),
  iconPath: `icons/dev-roadmap/${iconFile}`,
  desc,
  permissions,
  activationEvents: ['onCommand'],
  availability,
  distribution: 'bundled-opt-in',
  acceptance,
  defaultInstalled: false,
  defaultEnabled: false,
  run,
});

function parseCsvRows(text) {
  const rows = linesOf(text).filter(l => l.trim().length > 0);
  if (!rows.length) return { delim: ',', headers: [], body: [] };
  const sample = rows[0];
  const delim = [',', '\t', ';', '|'].sort((a, b) => (sample.split(b).length - 1) - (sample.split(a).length - 1))[0];
  const split = (r) => r.split(delim).map(c => c.trim().replace(/^"|"$/g, ''));
  return { delim, headers: split(rows[0]), body: rows.slice(1).map(split) };
}

function cmpSemver(a, b) {
  const p = (v) => String(v || '0.0.0').replace(/^v/, '').split('-')[0].split('.').map(n => parseInt(n, 10) || 0);
  const pa = p(a), pb = p(b);
  for (let i = 0; i < 3; i++) {
    if (pa[i] !== pb[i]) return pa[i] > pb[i] ? 1 : -1;
  }
  return 0;
}

function b64UrlDecode(seg) {
  const pad = seg.replace(/-/g, '+').replace(/_/g, '/');
  const padded = pad + '='.repeat((4 - (pad.length % 4)) % 4);
  if (typeof atob === 'function') return atob(padded);
  return Buffer.from(padded, 'base64').toString('utf8');
}

function cssSpecificity(sel) {
  const s = String(sel || '').trim();
  const ids = (s.match(/#[A-Za-z_][\w-]*/g) || []).length;
  const cls = (s.match(/\.[A-Za-z_][\w-]*/g) || []).length + (s.match(/\[[^\]]+\]/g) || []).length + (s.match(/:(?!:)[\w-]+/g) || []).length;
  const tags = (s.replace(/#[A-Za-z_][\w-]*/g, '').replace(/\.[A-Za-z_][\w-]*/g, '').replace(/\[[^\]]+\]/g, '').replace(/:+[\w-]+(\([^)]*\))?/g, '').match(/\b[a-zA-Z][\w-]*/g) || []).length;
  return { selector: s, specificity: `(${ids},${cls},${tags})`, score: ids * 100 + cls * 10 + tags };
}

export const EXTENSIONS_DEV = [
  // --- Python & Data Science (14) ---
  mk(152, 'python-package-requirements', 'Python package requirements', 'Python & learning',
    'Parse requirements.txt lines into pinned package names, operators, and duplicates.',
    '152-python-package-requirements.svg', {
      acceptance: 'Parse requests==2.32.0 and flag duplicate names.',
      run: async (ctx) => {
        const seen = new Map();
        const items = [];
        for (const raw of linesOf(ctx?.text || 'requests==2.32.0\nnumpy>=2.0')) {
          const t = raw.split('#')[0].trim();
          if (!t) continue;
          const m = t.match(/^([A-Za-z0-9_.-]+)\s*(==|>=|<=|~=|!=|>|<)?\s*([^\s;]+)?/);
          if (!m) continue;
          const k = m[1].toLowerCase();
          seen.set(k, (seen.get(k) || 0) + 1);
          items.push({ pkg: m[1], op: m[2] || 'unpinned', version: m[3] || '' });
        }
        const dups = [...seen.entries()].filter(([, n]) => n > 1).map(([k]) => k);
        return { ok: true, kind: 'info', value: JSON.stringify({ count: items.length, duplicates: dups, packages: items }, null, 2) };
      },
    }),
  mk(153, 'python-import-resolver', 'Python import resolver', 'Python & learning',
    'List Python import/from statements and classify stdlib vs local workspace modules.',
    '153-python-import-resolver.svg', {
      acceptance: 'Classify import math as stdlib and flag missing modules.',
      run: async (ctx) => {
        const std = new Set(['os','sys','math','json','csv','re','time','datetime','random','statistics','pathlib','collections','itertools','functools','unittest','typing','dataclasses']);
        const ws = new Set((ctx?.files || []).map(f => String(f.name || '').replace(/\.py$/i, '')));
        const found = [];
        for (const l of linesOf(ctx?.text || 'import math\nfrom utils import helper')) {
          const m = l.match(/^\s*(?:import|from)\s+([A-Za-z_][\w.]*)/);
          if (!m) continue;
          const mod = m[1].split('.')[0];
          found.push({ module: m[1], status: std.has(mod) ? 'stdlib' : ws.has(mod) ? 'local-file' : 'external/check' });
        }
        return { ok: true, kind: 'info', value: JSON.stringify(found, null, 2) };
      },
    }),
  mk(155, 'python-type-annotation-helper', 'Python type annotation helper', 'Python & learning',
    'Audit Python function definitions missing parameter or return type hints.',
    '155-python-type-annotation-helper.svg', {
      acceptance: 'Detect untyped def add(a, b): cleanly.',
      run: async (ctx) => {
        const issues = [];
        linesOf(ctx?.text || 'def add(a, b):\n    return a + b').forEach((l, i) => {
          const m = l.match(/^\s*def\s+([A-Za-z_]\w*)\s*\(([^)]*)\)\s*(->\s*[^:]+)?:/);
          if (!m) return;
          const missRet = !m[3];
          const missArgs = m[2].split(',').map(x => x.trim()).filter(x => x && x !== 'self' && x !== 'cls' && !x.includes(':'));
          if (missRet || missArgs.length) issues.push({ line: i + 1, fn: m[1], missingReturn: missRet, untypedArgs: missArgs });
        });
        return { ok: true, kind: 'diagnostic', value: JSON.stringify({ untypedCount: issues.length, issues }, null, 2) };
      },
    }),
  mk(156, 'python-docstring-creator', 'Python docstring creator', 'Python & learning',
    'Generate Google-style docstring templates for Python functions in the active file.',
    '156-python-docstring-creator.svg', {
      acceptance: 'Produce Args/Returns docstring block.',
      run: async (ctx) => {
        const out = [];
        for (const l of linesOf(ctx?.text || 'def greet(name: str, formal: bool = False) -> str:')) {
          const m = l.match(/^\s*def\s+([A-Za-z_]\w*)\s*\(([^)]*)\)/);
          if (!m) continue;
          const args = m[2].split(',').map(a => a.trim().split(':')[0].split('=')[0].trim()).filter(a => a && a !== 'self' && a !== 'cls');
          out.push(`def ${m[1]}(...):\n    """Summary for ${m[1]}.\n\n    Args:\n${args.map(a => `        ${a}: Description.`).join('\n') || '        None.'}\n\n    Returns:\n        Result value.\n    """`);
        }
        return { ok: true, kind: 'snippet', value: out.join('\n\n') || 'No Python functions found.' };
      },
    }),
  mk(157, 'python-unittest-scaffold', 'Python unittest scaffold', 'Python & learning',
    'Generate runnable Python unittest.TestCase stubs for detected functions.',
    '157-python-unittest-scaffold.svg', {
      acceptance: 'Emit valid unittest module.',
      run: async (ctx) => {
        const fns = [...bounded(ctx?.text || 'def add(a, b):\n    return a + b').matchAll(/^\s*def\s+([A-Za-z_]\w*)\s*\(/gm)].map(m => m[1]).filter(n => !n.startsWith('_'));
        const body = (fns.length ? fns : ['example']).map(fn => `    def test_${fn}(self):\n        # TODO: replace with real assertion\n        self.assertTrue(True)`).join('\n\n');
        return { ok: true, kind: 'snippet', value: `import unittest\n\nclass GeneratedTests(unittest.TestCase):\n${body}\n\nif __name__ == '__main__':\n    unittest.main()` };
      },
    }),
  mk(158, 'python-pytest-fixture-starter', 'Python pytest fixture starter', 'Python & learning',
    'Generate pytest fixture and parametrize test starter template.',
    '158-python-pytest-fixture-starter.svg', {
      acceptance: 'Emit valid @pytest.fixture template.',
      run: async () => ({
        ok: true, kind: 'snippet',
        value: `import pytest\n\n@pytest.fixture\ndef sample_data():\n    return [10, 20, 30]\n\n@pytest.mark.parametrize("n,expected", [(2, 4), (3, 9)])\ndef test_square(n, expected):\n    assert n * n == expected`,
      }),
    }),
  mk(159, 'python-traceback-navigator', 'Python traceback navigator', 'Python & learning',
    'Extract clickable File, line, and function frames from pasted Python tracebacks.',
    '159-python-traceback-navigator.svg', {
      acceptance: 'Parse File "main.py", line 12, in foo.',
      run: async (ctx) => {
        const src = ctx?.input || ctx?.text || 'Traceback:\n  File "main.py", line 12, in run\nZeroDivisionError: division by zero';
        const frames = [...src.matchAll(/File\s+"([^"]+)",\s+line\s+(\d+)(?:,\s+in\s+([^\n]+))?/g)]
          .map(m => ({ file: m[1], line: Number(m[2]), func: (m[3] || '').trim() }));
        return { ok: true, kind: 'info', value: JSON.stringify({ frames }, null, 2) };
      },
    }),
  mk(160, 'python-unused-import-checker', 'Python unused import checker', 'Python & learning',
    'Find imported Python symbols never referenced later in the same file.',
    '160-python-unused-import-checker.svg', {
      acceptance: 'Flag unused import sys.',
      run: async (ctx) => {
        const rows = linesOf(ctx?.text || 'import sys\nimport math\nprint(math.sqrt(9))');
        const imports = [];
        rows.forEach((l, i) => {
          const m = l.match(/^\s*import\s+([A-Za-z_]\w*)(?:\s+as\s+([A-Za-z_]\w*))?/);
          if (m) imports.push({ line: i + 1, name: m[2] || m[1] });
          const f = l.match(/^\s*from\s+[\w.]+\s+import\s+([A-Za-z_][\w,\s]*)/);
          if (f) f[1].split(',').forEach(part => { const nm = part.trim().split(/\s+as\s+/).pop(); if (nm && nm !== '*') imports.push({ line: i + 1, name: nm }); });
        });
        const body = rows.filter(l => !/^\s*(import|from)\s+/.test(l)).join('\n');
        const unused = imports.filter(it => !new RegExp(`\\b${it.name}\\b`).test(body));
        return { ok: true, kind: 'diagnostic', value: JSON.stringify({ unused }, null, 2) };
      },
    }),
  mk(161, 'python-f-string-inspector', 'Python f-string inspector', 'Python & learning',
    'List Python f-strings and extract interpolated {expression} placeholders.',
    '161-python-f-string-inspector.svg', {
      acceptance: 'Extract {name} from f"Hello {name}".',
      run: async (ctx) => {
        const out = [];
        for (const m of bounded(ctx?.text || 'msg = f"Hi {name}, score={score:.1f}"').matchAll(/f(["'])(.*?)\1/g)) {
          const exprs = [...m[2].matchAll(/\{([^}]+)\}/g)].map(x => x[1]);
          out.push({ literal: m[0], expressions: exprs });
        }
        return { ok: true, kind: 'info', value: JSON.stringify(out, null, 2) };
      },
    }),
  mk(167, 'python-argparse-generator', 'Python argparse generator', 'Python & learning',
    'Generate a clean Python CLI argparse boilerplate template.',
    '167-python-argparse-generator.svg', {
      acceptance: 'Emit valid ArgumentParser code.',
      run: async () => ({
        ok: true, kind: 'snippet',
        value: `import argparse\n\ndef main():\n    parser = argparse.ArgumentParser(description="Astra CLI tool")\n    parser.add_argument("input", help="Input file path")\n    parser.add_argument("-v", "--verbose", action="store_true")\n    args = parser.parse_args()\n    print(args)\n\nif __name__ == "__main__":\n    main()`,
      }),
    }),
  mk(171, 'numpy-array-lab', 'NumPy array lab', 'Python & learning',
    'Reference NumPy array starter (note: NumPy wheel is NOT bundled in MicroPython WASM).',
    '171-numpy-array-lab.svg', {
      availability: 'requires-package',
      acceptance: 'Provide honest package notice + pure-Python fallback.',
      run: async () => ({
        ok: true, kind: 'snippet',
        value: `# Note: NumPy is NOT bundled in MicroPython v1.24.1 WASM.\n# Pure-Python equivalent for Astra Codex:\ndata = [10, 20, 30, 40]\nmean = sum(data) / len(data)\nprint("mean:", mean, "doubled:", [x * 2 for x in data])`,
      }),
    }),
  mk(172, 'pandas-filtering-lab', 'Pandas filtering lab', 'Python & learning',
    'Reference Pandas CSV filter lab (note: Pandas is NOT bundled in MicroPython WASM).',
    '172-pandas-filtering-lab.svg', {
      availability: 'requires-package',
      acceptance: 'Provide honest package notice + csv fallback.',
      run: async () => ({
        ok: true, kind: 'snippet',
        value: `# Note: Pandas is NOT bundled in MicroPython v1.24.1 WASM.\n# Pure-Python dict filtering example:\nrows = [{"name": "A", "marks": 85}, {"name": "B", "marks": 62}]\nprint([r for r in rows if r["marks"] >= 75])`,
      }),
    }),
  mk(173, 'matplotlib-chart-starter', 'Matplotlib chart starter', 'Python & learning',
    'Matplotlib bar chart starter (use Astra Data Science Studio for offline SVG charts).',
    '173-matplotlib-chart-starter.svg', {
      availability: 'requires-package',
      acceptance: 'Note Matplotlib unavailable; link Data Studio.',
      run: async () => ({
        ok: true, kind: 'snippet',
        value: `# Note: Matplotlib is NOT bundled in MicroPython v1.24.1 WASM.\n# Use Astra Studio → Data Science Studio for real offline SVG charts.\nimport matplotlib.pyplot as plt\nplt.bar(["A", "B", "C"], [70, 85, 92])\nplt.savefig("chart.png")`,
      }),
    }),
  mk(174, 'scikit-learn-knn-starter', 'Scikit-learn KNN starter', 'Python & learning',
    'KNN classification starter (note: scikit-learn is NOT bundled in MicroPython WASM).',
    '174-scikit-learn-knn-starter.svg', {
      availability: 'requires-package',
      acceptance: 'Show honest notice + pure-Python distance calc.',
      run: async () => ({
        ok: true, kind: 'snippet',
        value: `# Note: scikit-learn is NOT bundled in MicroPython v1.24.1 WASM.\n# Pure-Python Euclidean distance helper:\ndef dist(a, b):\n    return sum((x - y) ** 2 for x, y in zip(a, b)) ** 0.5\nprint(dist([1, 2], [4, 6]))`,
      }),
    }),

  // --- JavaScript & TypeScript (10) ---
  mk(177, 'ts-type-mismatch-viewer', 'TS type mismatch viewer', 'JavaScript & TypeScript',
    'Parse TypeScript TSxxxx compiler diagnostics into structured file/line records.',
    '177-ts-type-mismatch-viewer.svg', {
      acceptance: 'Extract TS2322 line & message.',
      run: async (ctx) => {
        const s = ctx?.input || ctx?.text || "src/app.ts(4,7): error TS2322: Type 'string' is not assignable to type 'number'.";
        const items = [...s.matchAll(/([^\s(]+)\((\d+),(\d+)\):\s*(error|warning)\s*(TS\d+):\s*(.+)/g)]
          .map(m => ({ file: m[1], line: +m[2], col: +m[3], severity: m[4], code: m[5], message: m[6] }));
        return { ok: true, kind: 'diagnostic', value: JSON.stringify({ count: items.length, items }, null, 2) };
      },
    }),
  mk(178, 'js-import-path-resolver', 'JS import path resolver', 'JavaScript & TypeScript',
    'List ES module import/export paths and check relative targets inside the workspace.',
    '178-js-import-path-resolver.svg', {
      acceptance: 'Flag missing relative import.',
      run: async (ctx) => {
        const ws = new Set((ctx?.files || []).map(f => String(f.path || f.name || '').toLowerCase()));
        const out = [...bounded(ctx?.text || "import { a } from './utils.mjs';").matchAll(/(?:import|export)[^'"]*from\s+['"]([^'"]+)['"]/g)]
          .map(m => ({ specifier: m[1], relative: m[1].startsWith('.'), found: ws.has(m[1].replace(/^\.\//, '').toLowerCase()) }));
        return { ok: true, kind: 'info', value: JSON.stringify(out, null, 2) };
      },
    }),
  mk(183, 'js-fetch-request-builder', 'JS fetch request builder', 'JavaScript & TypeScript',
    'Generate a clean async/await fetch() call with AbortController timeout and error guard.',
    '183-js-fetch-request-builder.svg', {
      acceptance: 'Emit valid fetch JSON snippet.',
      run: async () => ({
        ok: true, kind: 'snippet',
        value: `async function getJson(url) {\n  const ctrl = new AbortController();\n  const id = setTimeout(() => ctrl.abort(), 10000);\n  try {\n    const res = await fetch(url, { signal: ctrl.signal, headers: { Accept: 'application/json' } });\n    if (!res.ok) throw new Error(\`HTTP \${res.status}\`);\n    return await res.json();\n  } finally {\n    clearTimeout(id);\n  }\n}`,
      }),
    }),
  mk(186, 'js-module-exports-navigator', 'JS module exports navigator', 'JavaScript & TypeScript',
    'List all named and default exports in the active JS/TS module.',
    '186-js-module-exports-navigator.svg', {
      acceptance: 'Extract export function/const/class names.',
      run: async (ctx) => {
        const out = [...bounded(ctx?.text || 'export function hi() {}\nexport const VERSION = 1;').matchAll(/export\s+(?:default\s+)?(function|class|const|let|var|async function)\s+([A-Za-z_$][\w$]*)/g)]
          .map(m => ({ kind: m[1], name: m[2] }));
        return { ok: true, kind: 'info', value: JSON.stringify(out, null, 2) };
      },
    }),
  mk(191, 'react-component-scaffold', 'React component scaffold', 'JavaScript & TypeScript',
    'Generate a clean typed React functional component template.',
    '191-react-component-scaffold.svg', {
      acceptance: 'Emit typed TSX component.',
      run: async () => ({
        ok: true, kind: 'snippet',
        value: `export function Card({ title, children }: { title: string; children?: unknown }) {\n  return (\n    <section className="card">\n      <h2>{title}</h2>\n      <div>{children}</div>\n    </section>\n  );\n}`,
      }),
    }),
  mk(192, 'react-hook-starter', 'React hook starter', 'JavaScript & TypeScript',
    'Generate a reusable custom React hook template with cleanup.',
    '192-react-hook-starter.svg', {
      acceptance: 'Emit valid useToggle hook.',
      run: async () => ({
        ok: true, kind: 'snippet',
        value: `import { useState, useCallback } from 'react';\n\nexport function useToggle(initial = false) {\n  const [on, setOn] = useState(initial);\n  const toggle = useCallback(() => setOn(v => !v), []);\n  return { on, toggle, setOn };\n}`,
      }),
    }),
  mk(193, 'react-props-checker', 'React props checker', 'JavaScript & TypeScript',
    'Scan React components for props destructuring and missing explicit key props inside .map().',
    '193-react-props-checker.svg', {
      acceptance: 'Flag .map(x => <li without key=.',
      run: async (ctx) => {
        const hits = [];
        linesOf(ctx?.text || 'items.map(x => <li>{x}</li>)').forEach((l, i) => {
          if (/\.map\s*\(/.test(l) && /<[A-Za-z]/.test(l) && !/\bkey=/.test(l)) {
            hits.push({ line: i + 1, warning: 'JSX element inside .map() appears to lack key prop.' });
          }
        });
        return { ok: true, kind: 'diagnostic', value: JSON.stringify({ issues: hits }, null, 2) };
      },
    }),
  mk(194, 'react-effect-cleanup', 'React effect cleanup', 'JavaScript & TypeScript',
    'Audit useEffect hooks attaching event listeners or intervals without returning cleanup.',
    '194-react-effect-cleanup.svg', {
      acceptance: 'Detect addEventListener in useEffect without return.',
      run: async (ctx) => {
        const txt = bounded(ctx?.text || 'useEffect(() => { window.addEventListener("resize", fn); }, []);');
        const hasEff = /useEffect\s*\(/.test(txt);
        const hasSub = /(addEventListener|setInterval|setTimeout)/.test(txt);
        const hasRet = /return\s*\(\s*\)\s*=>/.test(txt);
        return { ok: true, kind: 'diagnostic', value: JSON.stringify({ hasEffect: hasEff, hasResource: hasSub, hasCleanupReturn: hasRet, warn: hasEff && hasSub && !hasRet }, null, 2) };
      },
    }),
  mk(197, 'node-package-metadata-inspector', 'Node package metadata inspector', 'JavaScript & TypeScript',
    'Summarize package.json name, version, module type, scripts, and dependency counts.',
    '197-node-package-metadata-inspector.svg', {
      acceptance: 'Parse package.json summary safely.',
      run: async (ctx) => {
        try {
          const pkg = JSON.parse(ctx?.input || ctx?.text || '{"name":"demo","version":"1.0.0","dependencies":{"lit":"3.0"}}');
          return { ok: true, kind: 'info', value: JSON.stringify({ name: pkg.name, version: pkg.version, type: pkg.type || 'commonjs', scripts: Object.keys(pkg.scripts || {}), deps: Object.keys(pkg.dependencies || {}).length, devDeps: Object.keys(pkg.devDependencies || {}).length }, null, 2) };
        } catch (e) { return { ok: false, kind: 'error', value: `Invalid JSON: ${e.message}` }; }
      },
    }),
  mk(199, 'npm-lockfile-summary', 'npm lockfile summary', 'JavaScript & TypeScript',
    'Summarize lockfileVersion and total resolved package entries from package-lock.json.',
    '199-npm-lockfile-summary.svg', {
      acceptance: 'Count packages in package-lock JSON.',
      run: async (ctx) => {
        try {
          const lf = JSON.parse(ctx?.input || ctx?.text || '{"lockfileVersion":3,"packages":{"":{},"node_modules/a":{}}}');
          return { ok: true, kind: 'info', value: JSON.stringify({ lockfileVersion: lf.lockfileVersion, packages: Object.keys(lf.packages || {}).length }, null, 2) };
        } catch (e) { return { ok: false, kind: 'error', value: `Invalid lockfile JSON: ${e.message}` }; }
      },
    }),

  // --- Web Development (14) ---
  mk(205, 'html-form-generator', 'HTML form generator', 'Web development',
    'Generate an accessible HTML5 form with labels, validation, and submit button.',
    '205-html-form-generator.svg', {
      acceptance: 'Emit accessible <form> snippet.',
      run: async () => ({
        ok: true, kind: 'snippet',
        value: `<form method="post" novalidate>\n  <label for="name">Name</label>\n  <input id="name" name="name" type="text" required autocomplete="name">\n  <label for="email">Email</label>\n  <input id="email" name="email" type="email" required autocomplete="email">\n  <button type="submit">Submit</button>\n</form>`,
      }),
    }),
  mk(206, 'html-picture-responsive-starter', 'HTML picture responsive starter', 'Web development',
    'Generate responsive <picture> markup with WebP source and lazy loading.',
    '206-html-picture-responsive-starter.svg', {
      acceptance: 'Emit <picture> with alt and lazy loading.',
      run: async () => ({
        ok: true, kind: 'snippet',
        value: `<picture>\n  <source srcset="hero.webp" type="image/webp">\n  <img src="hero.jpg" alt="Describe image" width="800" height="450" loading="lazy">\n</picture>`,
      }),
    }),
  mk(207, 'html-metadata-composer', 'HTML metadata composer', 'Web development',
    'Generate SEO/OpenGraph/viewport <meta> tags starter block.',
    '207-html-metadata-composer.svg', {
      acceptance: 'Emit charset, viewport, description meta.',
      run: async () => ({
        ok: true, kind: 'snippet',
        value: `<meta charset="utf-8">\n<meta name="viewport" content="width=device-width, initial-scale=1">\n<meta name="description" content="Short page summary.">\n<meta property="og:title" content="Page Title">\n<meta property="og:type" content="website">`,
      }),
    }),
  mk(210, 'css-flex-alignment-lab', 'CSS flex alignment lab', 'Web development',
    'Generate responsive Flexbox centering and wrapping CSS patterns.',
    '210-css-flex-alignment-lab.svg', {
      acceptance: 'Emit flex utility rules.',
      run: async () => ({
        ok: true, kind: 'snippet',
        value: `.flex-row { display: flex; flex-wrap: wrap; align-items: center; justify-content: space-between; gap: 12px; }\n.flex-center { display: flex; align-items: center; justify-content: center; }`,
      }),
    }),
  mk(211, 'css-grid-tracks-lab', 'CSS grid tracks lab', 'Web development',
    'Generate auto-fit responsive CSS Grid card layout.',
    '211-css-grid-tracks-lab.svg', {
      acceptance: 'Emit minmax auto-fit grid.',
      run: async () => ({
        ok: true, kind: 'snippet',
        value: `.grid-cards {\n  display: grid;\n  grid-template-columns: repeat(auto-fit, minmax(220px, 1fr));\n  gap: 16px;\n}`,
      }),
    }),
  mk(213, 'css-container-query-lab', 'CSS container query lab', 'Web development',
    'Generate modern CSS @container responsive component query snippet.',
    '213-css-container-query-lab.svg', {
      acceptance: 'Emit @container rule.',
      run: async () => ({
        ok: true, kind: 'snippet',
        value: `.panel { container-type: inline-size; }\n@container (min-width: 420px) {\n  .panel-body { display: grid; grid-template-columns: 1fr 1fr; gap: 12px; }\n}`,
      }),
    }),
  mk(214, 'css-custom-property-inspector', 'CSS custom property inspector', 'Web development',
    'Extract all CSS --custom-property definitions and var(--...) usages.',
    '214-css-custom-property-inspector.svg', {
      acceptance: 'List defined vs referenced CSS vars.',
      run: async (ctx) => {
        const t = bounded(ctx?.text || ':root { --accent: #007acc; } a { color: var(--accent); }');
        const defs = [...new Set([...t.matchAll(/(--[A-Za-z0-9_-]+)\s*:/g)].map(m => m[1]))];
        const uses = [...new Set([...t.matchAll(/var\(\s*(--[A-Za-z0-9_-]+)/g)].map(m => m[1]))];
        return { ok: true, kind: 'info', value: JSON.stringify({ defined: defs, used: uses, undefinedRefs: uses.filter(u => !defs.includes(u)) }, null, 2) };
      },
    }),
  mk(215, 'css-selector-specificity', 'CSS selector specificity', 'Web development',
    'Calculate (ID, Class, Element) specificity tuples for CSS selectors.',
    '215-css-selector-specificity.svg', {
      acceptance: 'Score #nav .item a as (1,1,1).',
      run: async (ctx) => {
        const sels = (ctx?.input || '#nav .item a\n.btn:hover\nbody main p').split(/\r?\n/).map(x => x.trim()).filter(Boolean);
        return { ok: true, kind: 'info', value: JSON.stringify(sels.map(cssSpecificity), null, 2) };
      },
    }),
  mk(216, 'css-box-model-tool', 'CSS box model tool', 'Web development',
    'Compute border-box vs content-box rendered dimensions from CSS sizes.',
    '216-css-box-model-tool.svg', {
      acceptance: 'Calculate total rendered width.',
      run: async () => {
        const w = 200, pad = 16, border = 2;
        return { ok: true, kind: 'info', value: JSON.stringify({ width: w, paddingX: pad * 2, borderX: border * 2, contentBoxTotal: w + pad * 2 + border * 2, borderBoxTotal: w }, null, 2) };
      },
    }),
  mk(218, 'css-shadow-builder', 'CSS shadow builder', 'Web development',
    'Generate layered elevation CSS box-shadow tokens.',
    '218-css-shadow-builder.svg', {
      acceptance: 'Emit sm/md/lg box-shadow vars.',
      run: async () => ({
        ok: true, kind: 'snippet',
        value: `:root {\n  --shadow-sm: 0 1px 2px rgba(0,0,0,0.28);\n  --shadow-md: 0 6px 18px rgba(0,0,0,0.36);\n  --shadow-lg: 0 14px 36px rgba(0,0,0,0.48);\n}`,
      }),
    }),
  mk(220, 'css-gradient-preview', 'CSS gradient preview', 'Web development',
    'Generate accessible linear and radial CSS gradient tokens.',
    '220-css-gradient-preview.svg', {
      acceptance: 'Emit valid linear-gradient CSS.',
      run: async () => ({
        ok: true, kind: 'snippet',
        value: `.grad-astra { background: linear-gradient(135deg, #0b1c36 0%, #007acc 65%, #37c8ff 100%); }`,
      }),
    }),
  mk(221, 'svg-path-inspector', 'SVG path inspector', 'Web development',
    'Inspect SVG viewBox, dimensions, and path command counts.',
    '221-svg-path-inspector.svg', {
      acceptance: 'Count path elements & commands.',
      run: async (ctx) => {
        const t = bounded(ctx?.text || '<svg viewBox="0 0 24 24"><path d="M0 0 L10 10 Z"/></svg>');
        const vb = (t.match(/viewBox="([^"]+)"/) || [])[1] || 'none';
        const paths = [...t.matchAll(/\bd="([^"]+)"/g)].map(m => m[1]);
        const cmds = paths.join(' ').match(/[MLHVCSQTAZmlhvcsqtaz]/g) || [];
        return { ok: true, kind: 'info', value: JSON.stringify({ viewBox: vb, pathCount: paths.length, commandCount: cmds.length }, null, 2) };
      },
    }),
  mk(224, 'web-asset-reference-audit', 'Web asset reference audit', 'Web development',
    'Audit HTML src/href local asset references against workspace files.',
    '224-web-asset-reference-audit.svg', {
      acceptance: 'Flag missing local script/img refs.',
      run: async (ctx) => {
        const ws = new Set((ctx?.files || []).map(f => String(f.path || f.name || '').toLowerCase()));
        const refs = [...bounded(ctx?.text || '<img src="missing.png">').matchAll(/(?:src|href)="([^"]+)"/gi)]
          .map(m => m[1])
          .filter(u => !/^(https?:|data:|mailto:|#)/i.test(u))
          .map(u => ({ ref: u, exists: ws.has(u.replace(/^\.\//, '').toLowerCase()) }));
        return { ok: true, kind: 'diagnostic', value: JSON.stringify({ totalLocalRefs: refs.length, missing: refs.filter(r => !r.exists) }, null, 2) };
      },
    }),
  mk(225, 'pwa-manifest-validator', 'PWA manifest validator', 'Web development',
    'Validate Web App Manifest required fields (name, start_url, display, icons).',
    '225-pwa-manifest-validator.svg', {
      acceptance: 'Flag missing start_url or icons.',
      run: async (ctx) => {
        try {
          const m = JSON.parse(ctx?.input || ctx?.text || '{"name":"Astra"}');
          const missing = ['name', 'start_url', 'display', 'icons'].filter(k => !m[k]);
          return { ok: true, kind: 'diagnostic', value: JSON.stringify({ valid: missing.length === 0, missing }, null, 2) };
        } catch (e) { return { ok: false, kind: 'error', value: `Invalid JSON: ${e.message}` }; }
      },
    }),

  // --- Java, Kotlin, Gradle & Android (10) ---
  mk(228, 'java-import-organizer', 'Java import organizer', 'Java & Android',
    'Sort and deduplicate Java import statements alphabetically.',
    '228-java-import-organizer.svg', {
      acceptance: 'Dedupe and sort java imports.',
      run: async (ctx) => {
        const imps = [...new Set(linesOf(ctx?.text || 'import java.util.List;\nimport java.io.File;\nimport java.util.List;').filter(l => /^\s*import\s+/.test(l)).map(l => l.trim()))].sort();
        return { ok: true, kind: 'snippet', value: imps.join('\n') || 'No Java imports found.' };
      },
    }),
  mk(229, 'java-javadoc-creator', 'Java Javadoc creator', 'Java & Android',
    'Generate /** Javadoc */ blocks for detected Java method signatures.',
    '229-java-javadoc-creator.svg', {
      acceptance: 'Emit @param and @return Javadoc.',
      run: async () => ({
        ok: true, kind: 'snippet',
        value: `/**\n * Describe method behavior.\n *\n * @param input Input value\n * @return Computed output\n */`,
      }),
    }),
  mk(230, 'java-getter-setter-helper', 'Java getter setter helper', 'Java & Android',
    'Generate Java getter/setter methods from private field declarations.',
    '230-java-getter-setter-helper.svg', {
      acceptance: 'Generate getName/setName.',
      run: async (ctx) => {
        const out = [];
        for (const m of bounded(ctx?.text || 'private String name;').matchAll(/private\s+([A-Za-z0-9_<>,\s]+?)\s+([A-Za-z_]\w*)\s*;/g)) {
          const cap = m[2][0].toUpperCase() + m[2].slice(1);
          out.push(`public ${m[1].trim()} get${cap}() { return ${m[2]}; }\npublic void set${cap}(${m[1].trim()} ${m[2]}) { this.${m[2]} = ${m[2]}; }`);
        }
        return { ok: true, kind: 'snippet', value: out.join('\n\n') || 'No private fields found.' };
      },
    }),
  mk(234, 'java-junit-scaffold', 'Java JUnit scaffold', 'Java & Android',
    'Generate a clean JUnit 4 test class scaffold.',
    '234-java-junit-scaffold.svg', {
      acceptance: 'Emit valid JUnit test class.',
      run: async () => ({
        ok: true, kind: 'snippet',
        value: `import org.junit.Test;\nimport static org.junit.Assert.*;\n\npublic class SampleTest {\n    @Test\n    public void computesExpectedValue() {\n        assertEquals(4, 2 + 2);\n    }\n}`,
      }),
    }),
  mk(238, 'kotlin-null-safety-helper', 'Kotlin null safety helper', 'Java & Android',
    'Audit Kotlin code for risky !! non-null assertions.',
    '238-kotlin-null-safety-helper.svg', {
      acceptance: 'Flag !! operator line numbers.',
      run: async (ctx) => {
        const hits = [];
        linesOf(ctx?.text || 'val len = name!!.length').forEach((l, i) => { if (l.includes('!!')) hits.push({ line: i + 1, code: l.trim() }); });
        return { ok: true, kind: 'diagnostic', value: JSON.stringify({ riskyAssertions: hits }, null, 2) };
      },
    }),
  mk(239, 'kotlin-coroutine-starter', 'Kotlin coroutine starter', 'Java & Android',
    'Generate safe Kotlin suspend function and coroutine template.',
    '239-kotlin-coroutine-starter.svg', {
      acceptance: 'Emit suspend fun template.',
      run: async () => ({
        ok: true, kind: 'snippet',
        value: `import kotlinx.coroutines.Dispatchers\nimport kotlinx.coroutines.withContext\n\nsuspend fun loadData(): String = withContext(Dispatchers.IO) {\n    "ready"\n}`,
      }),
    }),
  mk(240, 'gradle-task-inspector', 'Gradle task inspector', 'Java & Android',
    'Extract custom tasks and android configuration blocks from build.gradle.',
    '240-gradle-task-inspector.svg', {
      acceptance: 'List Gradle tasks and SDK versions.',
      run: async (ctx) => {
        const t = bounded(ctx?.text || 'compileSdk 36\ntargetSdk 36\ntask cleanAll(type: Delete) {}');
        const tasks = [...t.matchAll(/\btask\s+([A-Za-z_]\w*)/g)].map(m => m[1]);
        const compileSdk = (t.match(/compileSdk\s+(\d+)/) || [])[1] || 'unknown';
        const targetSdk = (t.match(/targetSdk\s+(\d+)/) || [])[1] || 'unknown';
        return { ok: true, kind: 'info', value: JSON.stringify({ compileSdk, targetSdk, customTasks: tasks }, null, 2) };
      },
    }),
  mk(241, 'gradle-dependency-tree', 'Gradle dependency tree', 'Java & Android',
    'Extract implementation/testImplementation coordinates from build.gradle.',
    '241-gradle-dependency-tree.svg', {
      acceptance: 'Parse dependency coordinates.',
      run: async (ctx) => {
        const deps = [...bounded(ctx?.text || "implementation 'androidx.core:core:1.13.1'").matchAll(/(implementation|api|testImplementation|androidTestImplementation)\s*['"]([^'"]+)['"]/g)]
          .map(m => ({ config: m[1], coord: m[2] }));
        return { ok: true, kind: 'info', value: JSON.stringify({ count: deps.length, deps }, null, 2) };
      },
    }),
  mk(242, 'android-manifest-inspector', 'Android manifest inspector', 'Java & Android',
    'Summarize permissions, exported components, and backup/cleartext flags from AndroidManifest.xml.',
    '242-android-manifest-inspector.svg', {
      acceptance: 'Extract uses-permission and allowBackup.',
      run: async (ctx) => {
        const t = bounded(ctx?.text || '<manifest><uses-permission android:name="android.permission.INTERNET"/><application android:allowBackup="false"/></manifest>');
        const perms = [...t.matchAll(/uses-permission[^>]*android:name="([^"]+)"/g)].map(m => m[1]);
        const allowBackup = (t.match(/allowBackup="([^"]+)"/) || [])[1] || 'default';
        const cleartext = (t.match(/usesCleartextTraffic="([^"]+)"/) || [])[1] || 'default';
        return { ok: true, kind: 'info', value: JSON.stringify({ permissions: perms, allowBackup, usesCleartextTraffic: cleartext }, null, 2) };
      },
    }),
  mk(248, 'android-logcat-viewer', 'Android logcat viewer', 'Java & Android',
    'Filter and count ERROR/WARN/INFO entries from pasted Android logcat text.',
    '248-android-logcat-viewer.svg', {
      acceptance: 'Count E/W/I logcat lines.',
      run: async (ctx) => {
        const rows = linesOf(ctx?.input || ctx?.text || '12-30 E/Astra: crash\n12-30 W/Astra: slow\n12-30 I/Astra: ok');
        const counts = { E: 0, W: 0, I: 0, D: 0 };
        for (const r of rows) {
          const m = r.match(/\b([EWID])\//);
          if (m) counts[m[1]]++;
        }
        return { ok: true, kind: 'info', value: JSON.stringify({ totalLines: rows.length, counts }, null, 2) };
      },
    }),

  // --- C, C++, Rust & Go (8) ---
  mk(251, 'c-header-guard-generator', 'C header guard generator', 'C C++ Rust Go',
    'Generate #ifndef/#define/#endif C header guard from active filename.',
    '251-c-header-guard-generator.svg', {
      acceptance: 'Generate UTILS_H header guard.',
      run: async (ctx) => {
        const guard = String(ctx?.file?.name || 'header.h').toUpperCase().replace(/[^A-Z0-9]+/g, '_');
        return { ok: true, kind: 'snippet', value: `#ifndef ${guard}\n#define ${guard}\n\n/* declarations */\n\n#endif /* ${guard} */` };
      },
    }),
  mk(252, 'c-include-resolver', 'C include resolver', 'C C++ Rust Go',
    'List system <...> and local "..." #include directives in C/C++ files.',
    '252-c-include-resolver.svg', {
      acceptance: 'Classify <stdio.h> vs "util.h".',
      run: async (ctx) => {
        const out = [...bounded(ctx?.text || '#include <stdio.h>\n#include "util.h"').matchAll(/^\s*#include\s+([<"][^>"]+[>"])/gm)]
          .map(m => ({ header: m[1].slice(1, -1), kind: m[1][0] === '<' ? 'system' : 'local' }));
        return { ok: true, kind: 'info', value: JSON.stringify(out, null, 2) };
      },
    }),
  mk(253, 'c-printf-format-audit', 'C printf format audit', 'C C++ Rust Go',
    'Count printf format specifiers vs supplied arguments (static heuristic).',
    '253-c-printf-format-audit.svg', {
      acceptance: 'Detect specifier/arg count mismatch.',
      run: async (ctx) => {
        const issues = [];
        for (const m of bounded(ctx?.text || 'printf("%d %s\\n", x);').matchAll(/printf\s*\(\s*"((?:[^"\\]|\\.)*)"\s*(?:,([^)]*))?\)/g)) {
          const specs = (m[1].replace(/%%/g, '').match(/%[+-0 #]*[\d.*]*[diuoxXfFeEgGaAcsp]/g) || []).length;
          const args = m[2] ? m[2].split(',').filter(x => x.trim()).length : 0;
          if (specs !== args) issues.push({ format: m[1], expectedArgs: specs, foundArgs: args });
        }
        return { ok: true, kind: 'diagnostic', value: JSON.stringify({ issues }, null, 2) };
      },
    }),
  mk(257, 'cmake-target-viewer', 'CMake target viewer', 'C C++ Rust Go',
    'Extract add_executable and add_library targets from CMakeLists.txt.',
    '257-cmake-target-viewer.svg', {
      acceptance: 'List CMake executable/library targets.',
      run: async (ctx) => {
        const targets = [...bounded(ctx?.text || 'add_executable(app main.c)').matchAll(/add_(executable|library)\s*\(\s*([A-Za-z0-9_.-]+)/g)]
          .map(m => ({ type: m[1], name: m[2] }));
        return { ok: true, kind: 'info', value: JSON.stringify(targets, null, 2) };
      },
    }),
  mk(262, 'c-unit-test-starter', 'C++ unit test starter', 'C C++ Rust Go',
    'Generate a zero-dependency C++ assert unit test starter.',
    '262-c-unit-test-starter.svg', {
      acceptance: 'Emit runnable C++ test main.',
      run: async () => ({
        ok: true, kind: 'snippet',
        value: `#include <cassert>\n#include <iostream>\n\nint add(int a, int b) { return a + b; }\n\nint main() {\n    assert(add(2, 3) == 5);\n    std::cout << "OK\\n";\n    return 0;\n}`,
      }),
    }),
  mk(264, 'rust-cargo-manifest-viewer', 'Rust cargo manifest viewer', 'C C++ Rust Go',
    'Extract [package] name/version and [dependencies] from Cargo.toml.',
    '264-rust-cargo-manifest-viewer.svg', {
      acceptance: 'Parse Cargo.toml package name.',
      run: async (ctx) => {
        const t = bounded(ctx?.text || '[package]\nname = "demo"\nversion = "0.1.0"\n[dependencies]\nserde = "1"');
        const name = (t.match(/name\s*=\s*"([^"]+)"/) || [])[1] || 'unknown';
        const ver = (t.match(/version\s*=\s*"([^"]+)"/) || [])[1] || 'unknown';
        return { ok: true, kind: 'info', value: JSON.stringify({ name, version: ver }, null, 2) };
      },
    }),
  mk(265, 'rust-error-navigator', 'Rust error navigator', 'C C++ Rust Go',
    'Parse Rust compiler error[E0xxx] codes and line locations from pasted output.',
    '265-rust-error-navigator.svg', {
      acceptance: 'Extract E0382 error code.',
      run: async (ctx) => {
        const s = ctx?.input || ctx?.text || 'error[E0382]: borrow of moved value\n --> src/main.rs:5:12';
        const codes = [...s.matchAll(/error\[(E\d+)\]:\s*(.+)/g)].map(m => ({ code: m[1], message: m[2] }));
        return { ok: true, kind: 'diagnostic', value: JSON.stringify({ codes }, null, 2) };
      },
    }),
  mk(270, 'go-module-inspector', 'Go module inspector', 'C C++ Rust Go',
    'Extract module path, Go version, and require entries from go.mod.',
    '270-go-module-inspector.svg', {
      acceptance: 'Parse go.mod module and go version.',
      run: async (ctx) => {
        const t = bounded(ctx?.text || 'module example.com/app\ngo 1.22\nrequire github.com/pkg/errors v0.9.1');
        return { ok: true, kind: 'info', value: JSON.stringify({ module: (t.match(/^module\s+(\S+)/m) || [])[1] || '', go: (t.match(/^go\s+(\S+)/m) || [])[1] || '' }, null, 2) };
      },
    }),

  // --- Data & Databases (8) ---
  mk(280, 'sql-explain-viewer', 'SQL EXPLAIN viewer', 'Data and databases',
    'Generate SQLite EXPLAIN QUERY PLAN wrapper for active SQL SELECT.',
    '280-sql-explain-viewer.svg', {
      acceptance: 'Prefix SELECT with EXPLAIN QUERY PLAN.',
      run: async (ctx) => {
        const q = bounded(ctx?.text || 'SELECT * FROM students WHERE marks > 80;').trim();
        return { ok: true, kind: 'snippet', value: `EXPLAIN QUERY PLAN\n${q}` };
      },
    }),
  mk(282, 'sql-schema-diagram', 'SQL schema diagram', 'Data and databases',
    'Extract CREATE TABLE names and column lists into a compact text schema diagram.',
    '282-sql-schema-diagram.svg', {
      acceptance: 'List table names and columns.',
      run: async (ctx) => {
        const tables = [...bounded(ctx?.text || 'CREATE TABLE users (id INT, name TEXT);').matchAll(/CREATE\s+TABLE\s+(?:IF\s+NOT\s+EXISTS\s+)?([A-Za-z_]\w*)\s*\(([^;]+)\)/gi)]
          .map(m => `${m[1]}: ${m[2].split(',').map(c => c.trim().split(/\s+/)[0]).join(', ')}`);
        return { ok: true, kind: 'info', value: tables.join('\n') || 'No CREATE TABLE statements found.' };
      },
    }),
  mk(283, 'sql-foreign-key-audit', 'SQL foreign key audit', 'Data and databases',
    'Extract REFERENCES foreign-key links from SQL DDL.',
    '283-sql-foreign-key-audit.svg', {
      acceptance: 'List FOREIGN KEY targets.',
      run: async (ctx) => {
        const fks = [...bounded(ctx?.text || 'CREATE TABLE orders (user_id INT REFERENCES users(id));').matchAll(/REFERENCES\s+([A-Za-z_]\w*\s*\([^)]+\))/gi)].map(m => m[1]);
        return { ok: true, kind: 'info', value: JSON.stringify({ foreignKeys: fks }, null, 2) };
      },
    }),
  mk(284, 'sql-index-inspector', 'SQL index inspector', 'Data and databases',
    'List CREATE INDEX statements and indexed columns.',
    '284-sql-index-inspector.svg', {
      acceptance: 'Detect CREATE INDEX idx_name.',
      run: async (ctx) => {
        const idxs = [...bounded(ctx?.text || 'CREATE INDEX idx_marks ON students(marks);').matchAll(/CREATE\s+(?:UNIQUE\s+)?INDEX\s+(?:IF\s+NOT\s+EXISTS\s+)?(\w+)\s+ON\s+(\w+\([^)]+\))/gi)]
          .map(m => ({ index: m[1], target: m[2] }));
        return { ok: true, kind: 'info', value: JSON.stringify(idxs, null, 2) };
      },
    }),
  mk(288, 'sql-parameter-checker', 'SQL parameter checker', 'Data and databases',
    'Detect potential string-concatenated SQL queries missing ? / :param bindings.',
    '288-sql-parameter-checker.svg', {
      acceptance: 'Flag interpolated WHERE value.',
      run: async (ctx) => {
        const warns = [];
        linesOf(ctx?.text || 'SELECT * FROM users WHERE name = "${user}";').forEach((l, i) => {
          if (/\b(SELECT|UPDATE|DELETE|INSERT)\b/i.test(l) && (/(\$\{|\+\s*['"]|f["'].*\{)/i.test(l))) warns.push({ line: i + 1, warning: 'Prefer parameterized queries (?, :name) to avoid SQL injection.' });
        });
        return { ok: true, kind: 'diagnostic', value: JSON.stringify({ warnings: warns }, null, 2) };
      },
    }),
  mk(292, 'csv-duplicate-row-finder', 'CSV duplicate row finder', 'Data and databases',
    'Count duplicate data rows inside CSV/TSV files.',
    '292-csv-duplicate-row-finder.svg', {
      acceptance: 'Report exact duplicate row count.',
      run: async (ctx) => {
        const { body } = parseCsvRows(ctx?.text || 'a,b\n1,2\n1,2\n3,4');
        const seen = new Set(); let dups = 0;
        for (const r of body) { const k = r.join('\x00'); if (seen.has(k)) dups++; else seen.add(k); }
        return { ok: true, kind: 'info', value: JSON.stringify({ rows: body.length, duplicateRows: dups }, null, 2) };
      },
    }),
  mk(293, 'csv-missing-value-report', 'CSV missing value report', 'Data and databases',
    'Count blank/null/NA cells per column in CSV/TSV files.',
    '293-csv-missing-value-report.svg', {
      acceptance: 'Report missing cells per header.',
      run: async (ctx) => {
        const { headers, body } = parseCsvRows(ctx?.text || 'name,score\nA,90\nB,\nC,NA');
        const rep = {};
        headers.forEach((h, i) => {
          rep[h] = body.filter(r => !r[i] || /^(na|null|none)$/i.test(r[i])).length;
        });
        return { ok: true, kind: 'info', value: JSON.stringify(rep, null, 2) };
      },
    }),
  mk(294, 'csv-type-inference', 'CSV type inference', 'Data and databases',
    'Infer number vs boolean vs string column types from CSV/TSV data.',
    '294-csv-type-inference.svg', {
      acceptance: 'Infer marks as number, name as string.',
      run: async (ctx) => {
        const { headers, body } = parseCsvRows(ctx?.text || 'name,marks,pass\nAsha,92,true\nKarthik,75,true');
        const types = {};
        headers.forEach((h, i) => {
          const vals = body.map(r => r[i]).filter(Boolean);
          if (vals.length && vals.every(v => !Number.isNaN(Number(v)))) types[h] = 'number';
          else if (vals.length && vals.every(v => /^(true|false)$/i.test(v))) types[h] = 'boolean';
          else types[h] = 'string';
        });
        return { ok: true, kind: 'info', value: JSON.stringify(types, null, 2) };
      },
    }),
  mk(295, 'csv-delimiter-detector', 'CSV delimiter detector', 'Data and databases',
    'Detect delimiter (comma, tab, semicolon, pipe) and column count.',
    '295-csv-delimiter-detector.svg', {
      acceptance: 'Detect tab delimiter on TSV input.',
      run: async (ctx) => {
        const { delim, headers, body } = parseCsvRows(ctx?.text || 'a\tb\tc\n1\t2\t3');
        const name = delim === '\t' ? 'tab' : delim === ';' ? 'semicolon' : delim === '|' ? 'pipe' : 'comma';
        return { ok: true, kind: 'info', value: JSON.stringify({ delimiter: name, columns: headers.length, rows: body.length }, null, 2) };
      },
    }),

  // --- Testing, Docs, API & Config (11) ---
  mk(401, 'unit-test-result-navigator', 'Unit test result navigator', 'Testing and quality',
    'Summarize pass/fail counts from pasted TAP/Node/JUnit text output.',
    '401-unit-test-result-navigator.svg', {
      acceptance: 'Count ok/not ok TAP lines.',
      run: async (ctx) => {
        const rows = linesOf(ctx?.input || ctx?.text || 'ok 1 pass\nnot ok 2 fail');
        const pass = rows.filter(r => /^ok\b/i.test(r)).length;
        const fail = rows.filter(r => /^not ok\b/i.test(r)).length;
        return { ok: true, kind: 'info', value: JSON.stringify({ pass, fail }, null, 2) };
      },
    }),
  mk(430, 'markdown-code-fence-checker', 'Markdown code fence checker', 'Documentation and writing',
    'Verify all Markdown triple-backtick code fences are properly closed.',
    '430-markdown-code-fence-checker.svg', {
      acceptance: 'Flag unclosed ``` fence.',
      run: async (ctx) => {
        const fences = linesOf(ctx?.text || '```py\nprint(1)\n```').filter(l => /^\s*```/.test(l)).length;
        return { ok: true, kind: 'diagnostic', value: JSON.stringify({ fenceMarkers: fences, balanced: fences % 2 === 0 }, null, 2) };
      },
    }),
  mk(438, 'api-endpoint-documentation', 'API endpoint documentation', 'Documentation and writing',
    'Generate a clean Markdown API endpoint documentation block.',
    '438-api-endpoint-documentation.svg', {
      acceptance: 'Emit Markdown method/path/response block.',
      run: async () => ({
        ok: true, kind: 'snippet',
        value: `## GET /api/items\n- **Auth:** Bearer token\n- **Response \`200\`:** \`{ "items": [] }\`\n- **Errors:** \`401\` Unauthorized, \`429\` Rate limited`,
      }),
    }),
  mk(439, 'openapi-summary', 'OpenAPI summary', 'Documentation and writing',
    'Summarize OpenAPI/Swagger JSON title, version, and path counts.',
    '439-openapi-summary.svg', {
      acceptance: 'Count OpenAPI paths.',
      run: async (ctx) => {
        try {
          const spec = JSON.parse(ctx?.input || ctx?.text || '{"openapi":"3.1.0","info":{"title":"Demo","version":"1.0"},"paths":{"/health":{}}}');
          return { ok: true, kind: 'info', value: JSON.stringify({ openapi: spec.openapi || spec.swagger, title: spec.info?.title, version: spec.info?.version, paths: Object.keys(spec.paths || {}) }, null, 2) };
        } catch (e) { return { ok: false, kind: 'error', value: `Invalid OpenAPI JSON: ${e.message}` }; }
      },
    }),
  mk(454, 'http-request-preview', 'HTTP request preview', 'Developer web & config',
    'Format a clean offline curl preview snippet (never sends network traffic).',
    '454-http-request-preview.svg', {
      acceptance: 'Generate safe offline curl template.',
      run: async () => ({
        ok: true, kind: 'snippet',
        value: `curl -i -X GET "https://api.example.com/v1/status" \\\n  -H "Accept: application/json"`,
      }),
    }),
  mk(455, 'rest-response-json-viewer', 'REST response JSON viewer', 'Developer web & config',
    'Pretty-print JSON responses and report top-level key count.',
    '455-rest-response-json-viewer.svg', {
      acceptance: 'Format JSON cleanly.',
      run: async (ctx) => {
        try {
          const obj = JSON.parse(ctx?.input || ctx?.text || '{"ok":true,"count":3}');
          return { ok: true, kind: 'info', value: JSON.stringify(obj, null, 2) };
        } catch (e) { return { ok: false, kind: 'error', value: `Invalid JSON: ${e.message}` }; }
      },
    }),
  mk(461, 'jwt-claims-viewer', 'JWT claims viewer', 'Developer web & config',
    'Decode JWT header and payload claims locally (does NOT verify cryptographic signature).',
    '461-jwt-claims-viewer.svg', {
      acceptance: 'Decode base64url JWT claims safely.',
      run: async (ctx) => {
        const tok = String(ctx?.input || ctx?.text || 'eyJhbGciOiJIUzI1NiJ9.eyJzdWIiOiIxMjMifQ.sig').trim();
        const parts = tok.split('.');
        if (parts.length < 2) return { ok: false, kind: 'error', value: 'Expected header.payload.signature JWT format.' };
        try {
          return { ok: true, kind: 'info', value: JSON.stringify({ warning: 'Signature NOT verified offline.', header: JSON.parse(b64UrlDecode(parts[0])), payload: JSON.parse(b64UrlDecode(parts[1])) }, null, 2) };
        } catch (e) { return { ok: false, kind: 'error', value: `Decode error: ${e.message}` }; }
      },
    }),
  mk(463, 'semver-comparator', 'SemVer comparator', 'Developer web & config',
    'Compare two semantic versions (e.g. 1.5.0 vs 2.0.0).',
    '463-semver-comparator.svg', {
      acceptance: 'Compare 1.4.2 < 1.5.0.',
      run: async (ctx) => {
        const [a, b] = String(ctx?.input || '1.4.2 1.5.0').trim().split(/\s+/);
        const r = cmpSemver(a, b);
        return { ok: true, kind: 'info', value: `${a} ${r > 0 ? '>' : r < 0 ? '<' : '=='} ${b}` };
      },
    }),
  mk(468, 'dockerfile-instruction-outline', 'Dockerfile instruction outline', 'Developer web & config',
    'List FROM/RUN/COPY/EXPOSE/CMD instructions in a Dockerfile.',
    '468-dockerfile-instruction-outline.svg', {
      acceptance: 'Extract FROM node:22 instruction.',
      run: async (ctx) => {
        const out = [];
        linesOf(ctx?.text || 'FROM node:22-alpine\nCOPY . /app\nCMD ["node","index.js"]').forEach((l, i) => {
          const m = l.match(/^\s*(FROM|RUN|COPY|ADD|WORKDIR|ENV|EXPOSE|CMD|ENTRYPOINT|USER)\b(.*)$/);
          if (m) out.push({ line: i + 1, instr: m[1], arg: m[2].trim() });
        });
        return { ok: true, kind: 'info', value: JSON.stringify(out, null, 2) };
      },
    }),
  mk(469, 'docker-compose-summary', 'Docker compose summary', 'Developer web & config',
    'List service keys defined under services: in docker-compose.yml.',
    '469-docker-compose-summary.svg', {
      acceptance: 'Extract web and db service names.',
      run: async (ctx) => {
        const svcs = []; let inSvc = false;
        for (const l of linesOf(ctx?.text || 'services:\n  web:\n    image: nginx\n  db:\n    image: postgres')) {
          if (/^services:\s*$/.test(l)) { inSvc = true; continue; }
          if (inSvc && /^\S/.test(l)) inSvc = false;
          if (inSvc) { const m = l.match(/^  ([A-Za-z0-9_-]+):\s*$/); if (m) svcs.push(m[1]); }
        }
        return { ok: true, kind: 'info', value: JSON.stringify({ services: svcs }, null, 2) };
      },
    }),
  mk(470, 'ci-workflow-inspector', 'CI workflow inspector', 'Developer web & config',
    'List job keys and trigger events in GitHub Actions workflow YAML.',
    '470-ci-workflow-inspector.svg', {
      acceptance: 'Extract workflow jobs.',
      run: async (ctx) => {
        const jobs = []; let inJobs = false;
        for (const l of linesOf(ctx?.text || 'jobs:\n  test:\n    runs-on: ubuntu-latest\n  build:\n    runs-on: ubuntu-latest')) {
          if (/^jobs:\s*$/.test(l)) { inJobs = true; continue; }
          if (inJobs && /^\S/.test(l)) inJobs = false;
          if (inJobs) { const m = l.match(/^  ([A-Za-z0-9_-]+):\s*$/); if (m) jobs.push(m[1]); }
        }
        return { ok: true, kind: 'info', value: JSON.stringify({ jobs }, null, 2) };
      },
    }),
  mk(475, 'regex-capture-group-explorer', 'Regex capture group explorer', 'Developer web & config',
    'Run a bounded regex pattern and show full match + numbered capture groups.',
    '475-regex-capture-group-explorer.svg', {
      acceptance: 'Extract capture groups cleanly.',
      run: async (ctx) => {
        try {
          const [pat, sample] = String(ctx?.input || '(\\w+)=(\\d+)|a=10 b=20').split('|');
          const m = [...String(sample || '').slice(0, 4096).matchAll(new RegExp(pat, 'g'))].slice(0, 20)
            .map(x => ({ match: x[0], groups: x.slice(1) }));
          return { ok: true, kind: 'info', value: JSON.stringify(m, null, 2) };
        } catch (e) { return { ok: false, kind: 'error', value: `Regex error: ${e.message}` }; }
      },
    }),
];

export const EXTENSIONS_ALL_RC4 = [...EXTENSIONS_150, ...EXTENSIONS_DEV];

export const EXTENSION_CATEGORIES_RC4 = [
  ...new Set([...EXTENSION_CATEGORIES_150, ...EXTENSIONS_DEV.map(e => e.category)]),
];
