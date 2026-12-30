import { diagnose } from './diagnostics.mjs';
import { matchTabs } from './lab-core.mjs';

const UNBUNDLED_RUNTIMES = new Set([
  'python','python3','py','node','npm','npx','yarn','pnpm','java','javac','kotlin','kotlinc',
  'gcc','g++','clang','cc','make','cmake','cargo','rustc','go','php','ruby','perl','dart','flutter',
  'bash','sh','zsh','ssh','scp','curl','wget','apt','pkg','pip','pip3','docker','podman','adb'
]);

const byteLen = s => new TextEncoder().encode(s).length;

export function tokenizeCommand(input = '') {
  const tokens = [];
  const re = /"((?:[^"\\]|\\.)*)"|'([^']*)'|(\S+)/g;
  for (const m of input.trim().matchAll(re)) {
    tokens.push(m[1] !== undefined ? m[1].replace(/\\(.)/g, '$1') : (m[2] ?? m[3]));
  }
  return tokens;
}

export async function runConsoleCommand(raw, ctx) {
  const trimmed = raw.trim();
  if (!trimmed) return { lines: [], clear: false };
  const [cmdRaw, ...args] = tokenizeCommand(trimmed);
  const cmd = (cmdRaw || '').toLowerCase();
  const docs = ctx.docs || [];
  const active = docs.find(d => d.id === ctx.active) || null;
  const findDoc = name => {
    if (!name) return active;
    const lower = name.toLowerCase();
    return docs.find(d => d.name.toLowerCase() === lower) || docs.find(d => d.name.toLowerCase().includes(lower)) || null;
  };

  if (cmd === 'clear' || cmd === 'cls') return { lines: [], clear: true };
  if (cmd === 'pwd') return { lines: ['/workspace'] };
  if (cmd === 'help' || cmd === '?') {
    return {
      lines: [
        'Astra Codex Workspace Console (local virtual commands — no OS PTY shell):',
        '  help               Show this help',
        '  ls | tree          List open tabs or workspace file tree',
        '  pwd                Show virtual workspace path',
        '  cat [file]         Print up to 80 lines of active or named tab',
        '  head [-n N] [file] Print first N lines (default 10)',
        '  tail [-n N] [file] Print last N lines (default 10)',
        '  wc | stat [file]   Count lines, words, UTF-8 bytes & dirty status',
        '  du                 Show total UTF-8 workspace size',
        '  find [pattern]     Find files matching name substring',
        '  grep <query>       Search literal text across all open tabs',
        '  sort [file]        Preview sorted lines (non-destructive)',
        '  uniq [file]        Preview consecutive duplicate-removed lines',
        '  diff <f1> <f2>     Compare two open tabs line-by-line',
        '  echo <text>        Print text to console',
        '  diag [file|--all]  Run offline static diagnostics',
        '  new <filename>     Create a new editor tab',
        '  open <filename>    Switch to an open tab',
        '  preview            Open Live Preview for the active tab',
        '  git status|log     Inspect local workspace Git repository',
        '  runtimes | info    Show bundled vs unavailable runtimes & app info',
        '  clear              Clear console output',
      ]
    };
  }
  if (cmd === 'echo') return { lines: [args.join(' ')] };
  if (cmd === 'tree') {
    if (!docs.length) return { lines: ['(empty workspace)'] };
    return { lines: ['/workspace', ...docs.map(d => `├── ${d.path || d.name} (${byteLen(d.text)} B)`)] };
  }
  if (cmd === 'du') {
    const total = docs.reduce((s, d) => s + byteLen(d.text), 0);
    return { lines: [`${total} bytes across ${docs.length} file(s)`] };
  }
  if (cmd === 'find') {
    const q = (args.join(' ') || '').toLowerCase();
    const hits = docs.filter(d => !q || (d.path || d.name).toLowerCase().includes(q));
    return { lines: hits.length ? hits.map(d => d.path || d.name) : [`find: no match for "${args.join(' ')}"`] };
  }
  if (cmd === 'stat') {
    const d = findDoc(args.join(' '));
    if (!d) return { lines: [`stat: ${args.join(' ')}: tab not found`] };
    return { lines: [`File: ${d.path || d.name}`, `Size: ${byteLen(d.text)} bytes`, `Lines: ${d.text ? d.text.split('\n').length : 0}`, `State: ${d.text !== d.baseline ? 'modified' : 'saved'}`] };
  }
  if (cmd === 'head' || cmd === 'tail') {
    let n = 10;
    const rest = [...args];
    if (rest[0] === '-n' && /^\d+$/.test(rest[1] || '')) { n = Math.min(200, Math.max(1, Number(rest[1]))); rest.splice(0, 2); }
    const d = findDoc(rest.join(' '));
    if (!d) return { lines: [`${cmd}: ${rest.join(' ')}: tab not found`] };
    const rows = d.text.split('\n');
    const slice = cmd === 'head' ? rows.slice(0, n) : rows.slice(Math.max(0, rows.length - n));
    return { lines: slice.map((l, i) => `${String((cmd === 'head' ? i : Math.max(0, rows.length - n) + i) + 1).padStart(3, ' ')} | ${l}`) };
  }
  if (cmd === 'sort' || cmd === 'uniq') {
    const d = findDoc(args.join(' '));
    if (!d) return { lines: [`${cmd}: ${args.join(' ')}: tab not found`] };
    const rows = d.text.split('\n');
    const out = cmd === 'sort'
      ? [...rows].sort((a, b) => a.localeCompare(b))
      : rows.filter((l, i) => i === 0 || l !== rows[i - 1]);
    return { lines: out.slice(0, 80) };
  }
  if (cmd === 'diff') {
    if (args.length < 2) return { lines: ['usage: diff <file1> <file2>'] };
    const a = findDoc(args[0]), b = findDoc(args[1]);
    if (!a || !b) return { lines: ['diff: one or both files not found in open workspace'] };
    const la = a.text.split('\n'), lb = b.text.split('\n'), max = Math.min(120, Math.max(la.length, lb.length));
    const diffs = [];
    for (let i = 0; i < max; i++) {
      if (la[i] !== lb[i]) {
        if (la[i] !== undefined) diffs.push(`- ${i + 1}: ${la[i]}`);
        if (lb[i] !== undefined) diffs.push(`+ ${i + 1}: ${lb[i]}`);
      }
    }
    return { lines: diffs.length ? [`--- ${a.name}`, `+++ ${b.name}`, ...diffs.slice(0, 80)] : ['Files are identical.'] };
  }
  if (cmd === 'ls' || cmd === 'dir') {
    if (!docs.length) return { lines: ['(no open tabs)'] };
    return {
      lines: docs.map(d => {
        const mark = d.id === ctx.active ? '* ' : '  ';
        const dirty = d.text !== d.baseline ? ' [modified]' : ' [saved]';
        return `${mark}${d.name}  (${byteLen(d.text)} B, ${d.text.split('\n').length} ln)${dirty}`;
      })
    };
  }
  if (cmd === 'cat') {
    const d = findDoc(args.join(' '));
    if (!d) return { lines: [`cat: ${args.join(' ')}: tab not found`] };
    const rows = d.text.split('\n');
    const slice = rows.slice(0, 80).map((l, i) => `${String(i + 1).padStart(3, ' ')} | ${l}`);
    if (rows.length > 80) slice.push(`… (${rows.length - 80} more lines truncated)`);
    return { lines: [`--- ${d.name} ---`, ...slice] };
  }
  if (cmd === 'wc') {
    const d = findDoc(args.join(' '));
    if (!d) return { lines: [`wc: ${args.join(' ')}: tab not found`] };
    const lines = d.text ? d.text.split('\n').length : 0;
    const words = d.text.trim() ? d.text.trim().split(/\s+/).length : 0;
    return { lines: [`${lines} lines  ${words} words  ${byteLen(d.text)} bytes  ${d.name}`] };
  }
  if (cmd === 'grep') {
    const q = args.join(' ');
    if (!q) return { lines: ['usage: grep <literal-text>'] };
    const hits = matchTabs(docs, q, false);
    if (!hits.length) return { lines: [`No matches for "${q}".`] };
    return { lines: hits.slice(0, 40).map(h => `${h.name}:${h.line + 1}:${h.col + 1}  ${h.preview}`) };
  }
  if (cmd === 'diag' || cmd === 'problems') {
    const all = args[0] === '--all';
    const targets = all ? docs : (findDoc(args.join(' ')) ? [findDoc(args.join(' '))] : []);
    if (!targets.length) return { lines: ['No matching tab.'] };
    const out = [];
    for (const d of targets) {
      const res = diagnose(d.name, d.text);
      out.push(`${d.name}: ${res.counts.error} error(s), ${res.counts.warning} warning(s), ${res.counts.info} info`);
      for (const it of res.items.slice(0, 20)) {
        out.push(`  [${it.severity.toUpperCase()}] Ln ${it.line}:${it.col} ${it.message}`);
      }
    }
    return { lines: out };
  }
  if (cmd === 'new') {
    const name = (args.join(' ').trim() || 'Untitled.txt').slice(0, 120);
    if (/[\\/\x00-\x1f]/.test(name)) return { lines: ['new: invalid filename'] };
    ctx.createTab?.(name);
    return { lines: [`Created tab: ${name}`] };
  }
  if (cmd === 'open') {
    const d = findDoc(args.join(' '));
    if (!d) return { lines: [`open: ${args.join(' ')}: tab not found`] };
    ctx.selectTab?.(d.id);
    return { lines: [`Switched to: ${d.name}`] };
  }
  if (cmd === 'preview') {
    ctx.openPreview?.();
    return { lines: [`Opened Live Preview for ${active?.name || 'active file'}.`] };
  }
  if (cmd === 'git') {
    const sub = (args[0] || 'status').toLowerCase();
    if (!ctx.gitInspect) return { lines: ['git: local Git engine unavailable'] };
    try {
      const st = await ctx.gitInspect();
      if (sub === 'status') {
        const files = st.files || [];
        return {
          lines: [
            'Local workspace repo (branch: main, no remote configured)',
            files.length ? `Staged (${files.length}): ${files.join(', ')}` : 'Staged: (none)',
            `Commits: ${(st.log || []).length}`,
          ]
        };
      }
      if (sub === 'log') {
        const log = st.log || [];
        if (!log.length) return { lines: ['No local commits yet.'] };
        return { lines: log.slice(0, 10).map(c => `${c.oid.slice(0, 9)}  ${c.message}`) };
      }
      return { lines: [`git ${sub}: supported offline subcommands are "git status" and "git log". Use Source Control panel to stage/commit.`] };
    } catch (e) {
      return { lines: [`git error: ${e instanceof Error ? e.message : 'failed'}`] };
    }
  }
  if (cmd === 'runtimes') {
    return {
      lines: [
        'Astra Codex Runtime Capability Registry:',
        '  [BUNDLED] Python: MicroPython v1.24.1 WASM (NOT CPython / pip / NumPy / pandas / scikit-learn)',
        '  [BUNDLED] TypeScript: tsc 5.8.3 (Apache-2.0) + isolated JS Sandbox',
        '  [BUNDLED] JavaScript: Isolated iframe sandbox (NOT Node.js / npm)',
        '  [BUNDLED] SQL: SQLite 3 via sql.js v1.13.0 WASM (NOT external DB server)',
        '  [BUNDLED] Web Preview: HTML/CSS/SVG/Markdown/JSON/CSV sandboxed iframe',
        '  [UNAVAILABLE] Native OS PTY shell, C/C++/Java/Kotlin/Go/Rust/R compilers',
      ]
    };
  }
  if (cmd === 'info') {
    return {
      lines: [
        'Astra Codex — Offline-First Android Code Editor',
        'Package: io.technovalabsx.astracodex.preview',
        `Open files: ${docs.length} · UTF-8 limit: 256 KiB/file`,
        'Bundled Runtimes: MicroPython v1.24.1 WASM, tsc 5.8.3, SQLite 3 WASM, JS Sandbox, Live Preview',
        'Static Diagnostics: JSON, HTML/XML/SVG, Python, YAML, delimiters, conflicts',
        'Not bundled: OS PTY shell, CPython/pip/NumPy, Node/npm, C/C++/Java/Kotlin/Rust/Go compilers, remote GitHub push',
      ]
    };
  }
  if (UNBUNDLED_RUNTIMES.has(cmd)) {
    return {
      lines: [
        `console: "${cmd}" is not installed in this offline APK.`,
        'Astra Codex does not simulate OS compilers or PTY output. Type "runtimes" or "help" for real workspace commands.',
      ]
    };
  }
  return { lines: [`Unknown command: "${cmd}". Type "help" for available local workspace commands.`] };
}
