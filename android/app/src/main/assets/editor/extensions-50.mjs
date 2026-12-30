// Astra Codex — 50 additional student, data, quality, workspace & runtime extensions (#101..#150).
// Pure local implementations with bounded input limits and zero arbitrary eval or network calls.
// Combined with extensions-100.mjs (#01..#100) to form EXTENSIONS_150 (150 unique opt-in modules).

import { EXTENSIONS_100, EXTENSION_CATEGORIES } from './extensions-100.mjs';

const MAX_SCAN = 256 * 1024;
const bounded = (s) => String(s || '').slice(0, MAX_SCAN);
const byteLen = (s) => new TextEncoder().encode(String(s || '')).length;

const mk = (num, slug, name, category, desc, {
  permissions = ['editor:read'],
  activationEvents = ['onCommand'],
  availability = 'ready',
  command = '',
  settingKey = '',
  distribution = 'bundled-opt-in',
  acceptance = '',
  run = null,
} = {}) => ({
  num,
  id: `astra.${num}.${slug}`,
  name,
  category,
  version: '1.0.0',
  apiVersion: '1.0',
  publisher: 'Astra Codex',
  icon: `${num}-${slug}`,
  iconPath: `icons/extension/${String(num).padStart(3, '0')}-${slug}.svg`,
  desc,
  permissions,
  activationEvents,
  availability,
  distribution,
  command,
  settingKey,
  acceptance,
  defaultInstalled: false,
  defaultEnabled: false,
  run: run || (async () => ({ ok: true, kind: 'info', value: `${name} ready.` })),
});

export function extensionIconPath(ext) {
  if (!ext) return 'icons/action/file-code.svg';
  const numStr = String(ext.num).padStart(3, '0');
  const slug = String(ext.id || '').split('.').slice(2).join('.');
  return ext.iconPath || `icons/extension/${numStr}-${slug}.svg`;
}

function scanDecls(text, re) {
  const out = [];
  const lines = bounded(text).split(/\r?\n/);
  for (let i = 0; i < lines.length; i++) {
    const m = lines[i].match(re);
    if (m) out.push({ line: i + 1, kind: m[1], name: m[2] });
  }
  return out;
}

function hexToRgb(hex) {
  const h = String(hex || '').trim().replace(/^#/, '');
  if (!/^[0-9a-f]{3}([0-9a-f]{3})?$/i.test(h)) return null;
  const full = h.length === 3 ? h.split('').map(c => c + c).join('') : h;
  return [parseInt(full.slice(0, 2), 16), parseInt(full.slice(2, 4), 16), parseInt(full.slice(4, 6), 16)];
}

function relLuminance([r, g, b]) {
  const lin = (v) => {
    const c = v / 255;
    return c <= 0.03928 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4;
  };
  return 0.2126 * lin(r) + 0.7152 * lin(g) + 0.0722 * lin(b);
}

function contrastRatio(c1, c2) {
  const a = hexToRgb(c1), b = hexToRgb(c2);
  if (!a || !b) return null;
  const l1 = relLuminance(a), l2 = relLuminance(b);
  const hi = Math.max(l1, l2), lo = Math.min(l1, l2);
  return Math.round(((hi + 0.05) / (lo + 0.05)) * 100) / 100;
}

function parseIni(text) {
  const sections = {};
  const duplicates = [];
  let cur = 'global';
  sections[cur] = {};
  const lines = bounded(text).split(/\r?\n/);
  for (let i = 0; i < lines.length; i++) {
    const raw = lines[i].trim();
    if (!raw || raw.startsWith(';') || raw.startsWith('#')) continue;
    const sec = raw.match(/^\[([^\]]+)\]$/);
    if (sec) {
      cur = sec[1].trim();
      if (!sections[cur]) sections[cur] = {};
      continue;
    }
    const kv = raw.match(/^([^=]+)=(.*)$/);
    if (kv) {
      const k = kv[1].trim(), v = kv[2].trim();
      if (Object.prototype.hasOwnProperty.call(sections[cur], k)) {
        duplicates.push({ line: i + 1, section: cur, key: k });
      }
      sections[cur][k] = v;
    }
  }
  return { sections, duplicates };
}

function parseTomlSubset(text) {
  const tables = { root: {} };
  let cur = 'root';
  const lines = bounded(text).split(/\r?\n/);
  for (let i = 0; i < lines.length; i++) {
    const raw = lines[i].replace(/#.*$/, '').trim();
    if (!raw) continue;
    const sec = raw.match(/^\[([A-Za-z0-9_.-]+)\]$/);
    if (sec) { cur = sec[1]; tables[cur] = tables[cur] || {}; continue; }
    const kv = raw.match(/^([A-Za-z0-9_.-]+)\s*=\s*(.+)$/);
    if (kv) {
      tables[cur][kv[1]] = kv[2].replace(/^["']|["']$/g, '');
    }
  }
  return tables;
}

function validateYamlIndent(text) {
  const lines = bounded(text).split(/\r?\n/);
  const errors = [];
  let prevIndent = 0;
  let prevWasBlock = false;
  for (let i = 0; i < lines.length; i++) {
    const l = lines[i];
    if (!l.trim() || l.trim().startsWith('#')) continue;
    const lead = l.match(/^(\s*)/)[1];
    if (lead.includes('\t')) errors.push(`Line ${i + 1}: tabs are not allowed in YAML indentation`);
    const indent = lead.length;
    if (indent % 2 !== 0) errors.push(`Line ${i + 1}: odd indentation (${indent} spaces)`);
    if (prevWasBlock && indent <= prevIndent && !l.trim().startsWith('-')) {
      errors.push(`Line ${i + 1}: expected indented child block after line ${i}`);
    }
    if (!prevWasBlock && indent > prevIndent && indent - prevIndent > 2) {
      errors.push(`Line ${i + 1}: unexpected indentation jump (${prevIndent} -> ${indent})`);
    }
    prevIndent = indent;
    prevWasBlock = l.trim().endsWith(':') || l.trim().endsWith('|') || l.trim().endsWith('>');
  }
  return { ok: errors.length === 0, errors };
}

function inspectXmlSafe(text) {
  const src = bounded(text);
  if (/<!DOCTYPE|<!ENTITY/i.test(src)) {
    return { ok: false, error: 'External entities/DOCTYPE disabled for security.' };
  }
  const nodes = [];
  const stack = [];
  const re = /<\/?([A-Za-z_][A-Za-z0-9_.:-]*)[^>]*?(\/?)>/g;
  let m;
  while ((m = re.exec(src))) {
    const raw = m[0];
    const tag = m[1];
    if (raw.startsWith('</')) {
      const top = stack.pop();
      if (top !== tag) return { ok: false, error: `Mismatched closing tag </${tag}> (expected </${top || 'none'}>)` };
    } else if (m[2] === '/') {
      nodes.push({ depth: stack.length, tag, selfClosing: true });
    } else {
      nodes.push({ depth: stack.length, tag, selfClosing: false });
      stack.push(tag);
    }
  }
  if (stack.length) return { ok: false, error: `Unclosed tag(s): ${stack.join(', ')}` };
  return { ok: true, root: nodes[0]?.tag || null, nodes };
}

function validateJsonSchemaLite(data, schema, path = '$') {
  const errors = [];
  if (!schema || typeof schema !== 'object') return errors;
  if (schema.type) {
    const actual = Array.isArray(data) ? 'array' : (data === null ? 'null' : typeof data);
    if (actual !== schema.type) errors.push(`${path}: expected ${schema.type}, got ${actual}`);
  }
  if (Array.isArray(schema.required) && data && typeof data === 'object' && !Array.isArray(data)) {
    for (const k of schema.required) {
      if (!Object.prototype.hasOwnProperty.call(data, k)) errors.push(`${path}.${k}: missing required property`);
    }
  }
  if (schema.properties && data && typeof data === 'object' && !Array.isArray(data)) {
    for (const [k, sub] of Object.entries(schema.properties)) {
      if (Object.prototype.hasOwnProperty.call(data, k)) errors.push(...validateJsonSchemaLite(data[k], sub, `${path}.${k}`));
    }
  }
  return errors;
}

function computeDistribution(nums) {
  const arr = nums.filter(Number.isFinite).sort((a, b) => a - b);
  if (!arr.length) return null;
  const n = arr.length;
  const mean = arr.reduce((a, b) => a + b, 0) / n;
  const median = n % 2 ? arr[(n - 1) / 2] : (arr[n / 2 - 1] + arr[n / 2]) / 2;
  const min = arr[0], max = arr[n - 1];
  const bins = Array(Math.min(5, Math.max(1, n))).fill(0);
  const span = max - min || 1;
  for (const v of arr) {
    const idx = Math.min(bins.length - 1, Math.floor(((v - min) / span) * bins.length));
    bins[idx]++;
  }
  return { count: n, min, max, mean: Math.round(mean * 1000) / 1000, median, bins };
}

function linearRegression(points) {
  const pts = points.filter(p => Number.isFinite(p[0]) && Number.isFinite(p[1]));
  if (pts.length < 2) return null;
  const n = pts.length;
  const sx = pts.reduce((a, p) => a + p[0], 0);
  const sy = pts.reduce((a, p) => a + p[1], 0);
  const sxx = pts.reduce((a, p) => a + p[0] * p[0], 0);
  const sxy = pts.reduce((a, p) => a + p[0] * p[1], 0);
  const denom = n * sxx - sx * sx;
  if (!denom) return null;
  const slope = (n * sxy - sx * sy) / denom;
  const intercept = (sy - slope * sx) / n;
  return { slope: Math.round(slope * 10000) / 10000, intercept: Math.round(intercept * 10000) / 10000, predict: (x) => Math.round((slope * x + intercept) * 10000) / 10000 };
}

async function sha256Hex(text) {
  const buf = new TextEncoder().encode(String(text || ''));
  const digest = await globalThis.crypto.subtle.digest('SHA-256', buf);
  return [...new Uint8Array(digest)].map(b => b.toString(16).padStart(2, '0')).join('');
}

export const EXTENSIONS_50 = [
  // 101-108: Language Navigators (editor/symbols only — honest about unbundled toolchains)
  mk(101, 'kotlin', 'Kotlin Language Navigator', 'Language', 'Highlight Kotlin declarations and provide symbol navigation; no JVM execution until toolchain verified.', {
    availability: 'diagnostic-only', activationEvents: ['onLanguage:kt'], acceptance: 'Find class Student in sample .kt.',
    run: async (ctx) => ({ ok: true, kind: 'info', value: JSON.stringify({ symbols: scanDecls(ctx?.text || 'class Student(val name: String)\nfun greet() {}', /^\s*(class|object|interface|fun|data\s+class)\s+([A-Za-z_]\w*)/), note: 'Editor & symbol navigation only (no on-device kotlinc).' }, null, 2) }),
  }),
  mk(102, 'rust', 'Rust Module Explorer', 'Language', 'Parse module declarations and jump to local symbols; no compiler claim.', {
    availability: 'diagnostic-only', activationEvents: ['onLanguage:rs'], acceptance: 'Jump from mod utils to utils.rs.',
    run: async (ctx) => ({ ok: true, kind: 'info', value: JSON.stringify({ items: scanDecls(ctx?.text || 'mod utils;\nfn main() {}', /^\s*(?:pub\s+)?(mod|fn|struct|enum|trait)\s+([A-Za-z_]\w*)/), note: 'Editor & module index only (no on-device rustc).' }, null, 2) }),
  }),
  mk(103, 'go', 'Go Package Navigator', 'Language', 'Index local Go package and function declarations.', {
    availability: 'diagnostic-only', activationEvents: ['onLanguage:go'], acceptance: 'Find func main in main.go.',
    run: async (ctx) => ({ ok: true, kind: 'info', value: JSON.stringify({ decls: scanDecls(ctx?.text || 'package main\nfunc main() {}', /^\s*(package|func|type)\s+([A-Za-z_]\w*)/), note: 'Editor & package index only (no on-device Go toolchain).' }, null, 2) }),
  }),
  mk(104, 'swift', 'Swift Syntax Assistant', 'Language', 'Highlight Swift structures and navigate symbols; editor-only.', {
    availability: 'diagnostic-only', activationEvents: ['onLanguage:swift'], acceptance: 'Find struct Student.',
    run: async (ctx) => ({ ok: true, kind: 'info', value: JSON.stringify({ symbols: scanDecls(ctx?.text || 'struct Student { var id: Int }', /^\s*(struct|class|enum|protocol|func)\s+([A-Za-z_]\w*)/), note: 'Editor-only (no Swift compiler bundled).' }, null, 2) }),
  }),
  mk(105, 'dart', 'Dart Widget Explorer', 'Language', 'Index widget classes and constructor references; no Flutter runtime claim.', {
    availability: 'diagnostic-only', activationEvents: ['onLanguage:dart'], acceptance: 'Find StatelessWidget subclass.',
    run: async (ctx) => {
      const src = ctx?.text || 'class HomePage extends StatelessWidget {}';
      const widgets = [...src.matchAll(/class\s+(\w+)\s+extends\s+(StatelessWidget|StatefulWidget)/g)].map(m => ({ widget: m[1], base: m[2] }));
      return { ok: true, kind: 'info', value: JSON.stringify({ widgets, note: 'Index only (no Flutter/Dart runtime bundled).' }, null, 2) };
    },
  }),
  mk(106, 'r', 'R Data Script Assistant', 'Language', 'Highlight R expressions and basic syntax, no R runtime claim.', {
    availability: 'diagnostic-only', activationEvents: ['onLanguage:r'], acceptance: 'Identify data.frame expression.',
    run: async (ctx) => {
      const src = ctx?.text || 'df <- data.frame(x = c(1, 2, 3))';
      const frames = [...src.matchAll(/([A-Za-z_.]\w*)\s*(?:<-|=)\s*data\.frame\(/g)].map(m => m[1]);
      return { ok: true, kind: 'info', value: JSON.stringify({ dataFrames: frames, note: 'Editor-only (no R interpreter bundled).' }, null, 2) };
    },
  }),
  mk(107, 'php', 'PHP Template Inspector', 'Language', 'Highlight PHP open tags and template structure, no PHP runtime claim.', {
    availability: 'diagnostic-only', activationEvents: ['onLanguage:php'], acceptance: 'Detect missing closing delimiter.',
    run: async (ctx) => {
      const src = ctx?.text || '<?php echo "hi";';
      const opens = (src.match(/<\?(?:php|=)?/gi) || []).length;
      const closes = (src.match(/\?>/g) || []).length;
      return { ok: true, kind: 'info', value: JSON.stringify({ opens, closes, unclosed: Math.max(0, opens - closes), note: 'Template check only (no PHP runtime bundled).' }, null, 2) };
    },
  }),
  mk(108, 'ruby', 'Ruby Method Index', 'Language', 'Show class and def symbols, editor only.', {
    availability: 'diagnostic-only', activationEvents: ['onLanguage:rb'], acceptance: 'Navigate to def total.',
    run: async (ctx) => ({ ok: true, kind: 'info', value: JSON.stringify({ symbols: scanDecls(ctx?.text || 'class Cart\n  def total\n  end\nend', /^\s*(class|module|def)\s+([A-Za-z_]\w*[!?]?)/), note: 'Symbol index only (no Ruby runtime bundled).' }, null, 2) }),
  }),

  // 109-115: Data & Config Tools
  mk(109, 'yaml', 'YAML Configuration Validator', 'Data', 'Parse supported YAML safely with size limits and useful errors.', {
    acceptance: 'Reject invalid indentation with line message.',
    run: async (ctx) => ({ ok: true, kind: 'info', value: JSON.stringify(validateYamlIndent(ctx?.text || 'name: astra\nitems:\n  - one\n'), null, 2) }),
  }),
  mk(110, 'xml', 'XML Structure Inspector', 'Data', 'Parse XML with external entities disabled and tree navigation.', {
    acceptance: 'Show root and child nodes.',
    run: async (ctx) => ({ ok: true, kind: 'info', value: JSON.stringify(inspectXmlSafe(ctx?.text || '<root><child/></root>'), null, 2) }),
  }),
  mk(111, 'toml', 'TOML Config Reader', 'Data', 'Parse TOML safely and display tables and keys.', {
    acceptance: 'Show package.name from config.',
    run: async (ctx) => ({ ok: true, kind: 'info', value: JSON.stringify(parseTomlSubset(ctx?.text || '[package]\nname = "astra"\nversion = "1.0.0"'), null, 2) }),
  }),
  mk(112, 'ini', 'INI Settings Viewer', 'Data', 'Show sections and key values; flag duplicate keys.', {
    acceptance: 'Detect duplicate port.',
    run: async (ctx) => ({ ok: true, kind: 'info', value: JSON.stringify(parseIni(ctx?.text || '[server]\nport=8080\nport=9090'), null, 2) }),
  }),
  mk(113, 'csv', 'CSV Column Profiler', 'Data', 'Report header, missing cells, sample counts and inferred types.', {
    acceptance: '3 rows, one missing value.',
    run: async (ctx) => {
      const lines = bounded(ctx?.text || 'name,score\nAsha,90\nBala,\nCara,85').trim().split(/\r?\n/);
      const headers = (lines[0] || '').split(',').map(s => s.trim());
      const rows = lines.slice(1).map(l => l.split(','));
      const missing = rows.reduce((acc, r) => acc + headers.filter((_, i) => !String(r[i] ?? '').trim()).length, 0);
      return { ok: true, kind: 'info', value: JSON.stringify({ headers, rowCount: rows.length, missingCells: missing }, null, 2) };
    },
  }),
  mk(114, 'tsv', 'TSV Grid Inspector', 'Data', 'Open tab-separated data, count columns, detect ragged rows.', {
    acceptance: 'Flag row with missing column.',
    run: async (ctx) => {
      const lines = bounded(ctx?.text || 'a\tb\tc\n1\t2\t3\n4\t5').trim().split(/\r?\n/);
      const expected = (lines[0] || '').split('\t').length;
      const ragged = lines.slice(1).map((l, idx) => ({ line: idx + 2, cols: l.split('\t').length })).filter(r => r.cols !== expected);
      return { ok: true, kind: 'info', value: JSON.stringify({ expectedColumns: expected, rows: lines.length - 1, raggedRows: ragged }, null, 2) };
    },
  }),
  mk(115, 'json-schema', 'JSON Schema Lite', 'Data', 'Validate local schema subset and list JSON property paths.', {
    acceptance: 'Missing required name produces error.',
    run: async (ctx) => {
      let data = {};
      try { data = JSON.parse(ctx?.text || '{}'); } catch (e) { return { ok: true, kind: 'info', value: JSON.stringify({ ok: false, errors: [e.message] }) }; }
      const schema = ctx?.schema || { type: 'object', required: ['name'] };
      const errors = validateJsonSchemaLite(data, schema);
      return { ok: true, kind: 'info', value: JSON.stringify({ ok: errors.length === 0, errors }, null, 2) };
    },
  }),

  // 116-122: Student Math/Data/Algorithms
  mk(116, 'distribution', 'Data Distribution Summary', 'Student', 'Generate min/max/mean/median and histogram bins for numeric columns.', {
    acceptance: 'For 1,2,3 show median 2.',
    run: async (ctx) => {
      const nums = (String(ctx?.text || '1, 2, 3').match(/-?\d+(?:\.\d+)?/g) || []).map(Number);
      return { ok: true, kind: 'info', value: JSON.stringify(computeDistribution(nums), null, 2) };
    },
  }),
  mk(117, 'probability', 'Probability Practice Builder', 'Student', 'Create deterministic coin/dice probability exercises with explanation.', {
    acceptance: 'P(6 on fair die)=1/6.',
    run: async () => ({ ok: true, kind: 'info', value: 'Fair die: P(6) = 1/6 ≈ 0.1667\nFair coin: P(Heads) = 1/2 = 0.5\nTwo coins: P(at least 1 Head) = 3/4 = 0.75' }),
  }),
  mk(118, 'confusion', 'Confusion Matrix Calculator', 'Student', 'Calculate TP,TN,FP,FN and metrics from supplied labels.', {
    acceptance: '[1,0],[1,1] yields TP=1 FP=1.',
    run: async (ctx) => {
      const yTrue = ctx?.yTrue || [1, 0];
      const yPred = ctx?.yPred || [1, 1];
      let TP = 0, TN = 0, FP = 0, FN = 0;
      for (let i = 0; i < Math.min(yTrue.length, yPred.length); i++) {
        if (yTrue[i] === 1 && yPred[i] === 1) TP++;
        else if (yTrue[i] === 0 && yPred[i] === 0) TN++;
        else if (yTrue[i] === 0 && yPred[i] === 1) FP++;
        else FN++;
      }
      const acc = (TP + TN) / Math.max(1, TP + TN + FP + FN);
      return { ok: true, kind: 'info', value: JSON.stringify({ TP, TN, FP, FN, accuracy: Math.round(acc * 1000) / 1000 }, null, 2) };
    },
  }),
  mk(119, 'regression', 'Regression Sandbox', 'Student', 'Demonstrate simple least-squares using local arithmetic, not external ML.', {
    acceptance: '(1,10),(2,20) predicts 30 at 3.',
    run: async (ctx) => {
      const pts = ctx?.points || [[1, 10], [2, 20]];
      const model = linearRegression(pts);
      return { ok: true, kind: 'info', value: JSON.stringify(model ? { slope: model.slope, intercept: model.intercept, predictAt3: model.predict(3) } : { error: 'Need >= 2 points' }, null, 2) };
    },
  }),
  mk(120, 'algorithm', 'Algorithm Trace Tutor', 'Student', 'Trace small predefined sorting/search examples step by step.', {
    acceptance: 'Sort [3,1,2] shows snapshots.',
    run: async () => {
      const a = [3, 1, 2], steps = [`start: [${a}]`];
      for (let i = 0; i < a.length; i++) {
        for (let j = 0; j < a.length - i - 1; j++) {
          if (a[j] > a[j + 1]) { [a[j], a[j + 1]] = [a[j + 1], a[j]]; steps.push(`swap(${j},${j + 1}): [${a}]`); }
        }
      }
      return { ok: true, kind: 'info', value: steps.join('\n') };
    },
  }),
  mk(121, 'pattern', 'Python Pattern Lab', 'Student', 'Generate loop exercises and runnable simple Python snippets.', {
    acceptance: 'Star pattern 1..5.',
    run: async () => ({ ok: true, kind: 'snippet', label: 'Star Pattern 1..5', value: 'for i in range(1, 6):\n    print("*" * i)\n' }),
  }),
  mk(122, 'sql-practice', 'SQL Query Practice Deck', 'Student', 'Provide offline SQL exercises with temporary datasets and expected results.', {
    acceptance: 'SELECT COUNT(*) returns 3.',
    run: async () => ({ ok: true, kind: 'snippet', label: 'SQL Practice Deck', value: 'CREATE TABLE items(id INT, name TEXT);\nINSERT INTO items VALUES (1,"A"),(2,"B"),(3,"C");\nSELECT COUNT(*) AS total FROM items; -- expected: 3\n' }),
  }),

  // 123-127: Quality & Accessibility
  mk(123, 'accessibility', 'HTML Accessibility Checker', 'Quality', 'Inspect headings, missing alt text and form labels locally.', {
    acceptance: 'Flag img without alt.',
    run: async (ctx) => {
      const src = bounded(ctx?.text || '<img src="a.png">');
      const issues = [];
      for (const m of src.matchAll(/<img\b[^>]*>/gi)) {
        if (!/\balt\s*=/i.test(m[0])) issues.push(`Image missing alt attribute: ${m[0].slice(0, 60)}`);
      }
      return { ok: true, kind: 'info', value: JSON.stringify({ issues, ok: issues.length === 0 }, null, 2) };
    },
  }),
  mk(124, 'contrast', 'CSS Contrast Meter', 'Quality', 'Compute WCAG-style color contrast ratio with exact colors.', {
    acceptance: 'Black/white ratio 21:1.',
    run: async (ctx) => {
      const cols = (String(ctx?.text || '#000000 #FFFFFF').match(/#[0-9a-f]{3,6}/gi) || ['#000000', '#FFFFFF']);
      const ratio = contrastRatio(cols[0], cols[1] || '#FFFFFF');
      return { ok: true, kind: 'info', value: JSON.stringify({ fg: cols[0], bg: cols[1] || '#FFFFFF', ratio: `${ratio}:1`, aaNormal: ratio >= 4.5, aaaNormal: ratio >= 7 }, null, 2) };
    },
  }),
  mk(125, 'duplicate-lines', 'Duplicate Line Detector', 'Quality', 'Find exact repeated nonempty lines with line references.', {
    acceptance: 'Show duplicate at lines 1 and 3.',
    run: async (ctx) => {
      const seen = new Map();
      const dups = [];
      bounded(ctx?.text || 'alpha\nbeta\nalpha').split(/\r?\n/).forEach((l, i) => {
        const t = l.trim(); if (!t) return;
        const arr = seen.get(t) || [];
        arr.push(i + 1);
        seen.set(t, arr);
      });
      for (const [text, lines] of seen) if (lines.length > 1) dups.push({ text, lines });
      return { ok: true, kind: 'info', value: JSON.stringify({ duplicates: dups }, null, 2) };
    },
  }),
  mk(126, 'dead-links', 'Dead Link Scanner', 'Quality', 'Check broken local relative links without network calls.', {
    acceptance: 'Flag absent local file.',
    run: async (ctx) => {
      const known = new Set((ctx?.files || []).map(f => f.path || f.name));
      const src = bounded(ctx?.text || '<a href="missing.html">Go</a>');
      const broken = [];
      for (const m of src.matchAll(/(?:href|src)=["']([^"'#]+)["']/gi)) {
        const target = m[1].trim();
        if (/^(https?:|mailto:|data:|tel:)/i.test(target)) continue;
        if (!known.has(target) && !known.has(target.replace(/^\.\//, ''))) broken.push(target);
      }
      return { ok: true, kind: 'info', value: JSON.stringify({ broken }, null, 2) };
    },
  }),
  mk(127, 'whitespace-diff', 'Whitespace Diff Inspector', 'Quality', 'Show changed tabs/spaces/newline counts between snapshots.', {
    acceptance: 'Identify CRLF vs LF.',
    run: async (ctx) => {
      const src = bounded(ctx?.text || 'line1\r\nline2\n');
      return { ok: true, kind: 'info', value: JSON.stringify({ crlf: (src.match(/\r\n/g) || []).length, lf: (src.match(/(?<!\r)\n/g) || []).length, tabs: (src.match(/\t/g) || []).length, trailingLines: src.split(/\r?\n/).filter(l => /[ \t]+$/.test(l)).length }, null, 2) };
    },
  }),

  // 128-134: Workspace Productivity
  mk(128, 'todo-board', 'TODO Board', 'Workspace', 'Extract TODO/FIXME markers with path and line.', {
    permissions: ['workspace:read'], acceptance: 'Click TODO jumps correctly.',
    run: async (ctx) => {
      const items = [];
      const files = ctx?.files?.length ? ctx.files : [{ path: ctx?.path || 'active', text: ctx?.text || '// TODO: wire button' }];
      for (const f of files) {
        String(f.text || '').split(/\r?\n/).forEach((l, i) => {
          if (/\b(TODO|FIXME|HACK)\b/.test(l)) items.push({ path: f.path, line: i + 1, text: l.trim().slice(0, 80) });
        });
      }
      return { ok: true, kind: 'info', value: JSON.stringify({ count: items.length, items }, null, 2) };
    },
  }),
  mk(129, 'size-analyzer', 'Workspace Size Analyzer', 'Workspace', 'Calculate actual document sizes and sort largest files.', {
    permissions: ['workspace:read'], acceptance: 'UTF-8 bytes counted.',
    run: async (ctx) => {
      const files = ctx?.files?.length ? ctx.files : [{ path: ctx?.name || 'active', text: ctx?.text || 'abc' }];
      const ranked = files.map(f => ({ path: f.path || f.name, bytes: byteLen(f.text) })).sort((a, b) => b.bytes - a.bytes);
      return { ok: true, kind: 'info', value: JSON.stringify({ totalBytes: ranked.reduce((a, b) => a + b.bytes, 0), files: ranked }, null, 2) };
    },
  }),
  mk(130, 'batch-name', 'File Name Batch Planner', 'Workspace', 'Preview safe renames; require approval before write.', {
    permissions: ['workspace:read'], acceptance: 'Reject duplicate target.',
    run: async (ctx) => {
      const files = (ctx?.files || []).map(f => f.name);
      const targets = files.map(n => n.replace(/\s+/g, '_').toLowerCase());
      const dupes = targets.filter((t, i) => targets.indexOf(t) !== i);
      return { ok: true, kind: 'info', value: JSON.stringify({ previewCount: targets.length, duplicateTargets: dupes, ok: dupes.length === 0 }, null, 2) };
    },
  }),
  mk(131, 'recovery-browser', 'Recovery Snapshot Browser', 'Workspace', 'View and selectively restore retained autosave drafts with diffs.', {
    permissions: ['workspace:read'], command: 'studio-checkpoints', acceptance: 'Recover second dirty draft.',
    run: async (ctx) => { if (ctx?.exec) ctx.exec('studio-checkpoints'); return { ok: true, kind: 'command', value: 'Opened Checkpoints & Recovery Browser.' }; },
  }),
  mk(132, 'dependency-notes', 'Project Dependency Notes', 'Workspace', 'Read local manifest paths and show offline dependency summary.', {
    permissions: ['workspace:read'], acceptance: 'Read package.json deps.',
    run: async (ctx) => {
      const pkg = (ctx?.files || []).find(f => f.name === 'package.json');
      if (!pkg && ctx?.text?.includes('dependencies')) {
        const j = JSON.parse(ctx.text);
        return { ok: true, kind: 'info', value: JSON.stringify({ deps: Object.keys(j.dependencies || {}), devDeps: Object.keys(j.devDependencies || {}) }, null, 2) };
      }
      if (pkg) {
        const j = JSON.parse(pkg.text);
        return { ok: true, kind: 'info', value: JSON.stringify({ file: pkg.path, deps: Object.keys(j.dependencies || {}), devDeps: Object.keys(j.devDependencies || {}) }, null, 2) };
      }
      return { ok: true, kind: 'info', value: 'No package.json found in workspace.' };
    },
  }),
  mk(133, 'reference-graph', 'Local Reference Graph', 'Workspace', 'Build graph from local imports only; no external access.', {
    permissions: ['workspace:read'], acceptance: 'main.js → util.js.',
    run: async (ctx) => {
      const files = ctx?.files?.length ? ctx.files : [{ path: ctx?.path || 'main.js', text: ctx?.text || "import './util.js'" }];
      const edges = [];
      for (const f of files) {
        for (const m of String(f.text || '').matchAll(/(?:import\s+[^'"]*|from\s+|require\()["']([^'"]+)["']/g)) {
          edges.push(`${f.path} -> ${m[1]}`);
        }
      }
      return { ok: true, kind: 'info', value: edges.length ? edges.join('\n') : 'No local import edges detected.' };
    },
  }),
  mk(134, 'task-checklist', 'Task Checklist', 'Workspace', 'Store per-project task status and notes offline.', {
    permissions: ['workspace:read'], acceptance: 'Mark one task complete and reopen.',
    run: async () => ({ ok: true, kind: 'info', value: 'Use Astra Studio → Assignment Workspace for persistent per-project tasks & reports.' }),
  }),

  // 135-142: Student Study & Accessibility
  mk(135, 'study-timer', 'Study Timer', 'Student', 'Opt-in Pomodoro style focus timer with pause and local notification.', {
    acceptance: 'Timer pause preserves remaining time.',
    run: async () => ({ ok: true, kind: 'info', value: 'Focus preset: 25 min study / 5 min break. Opt-in notification channel: Study Timer.' }),
  }),
  mk(136, 'cell-export', 'Notebook Cell Exporter', 'Student', 'Export selected supported notebook cells to source files after preview.', {
    command: 'studio-notebook', acceptance: 'Two Python cells become .py.',
    run: async (ctx) => { if (ctx?.exec) ctx.exec('studio-notebook'); return { ok: true, kind: 'command', value: 'Opened Notebook (.ipynb) Cell Exporter.' }; },
  }),
  mk(137, 'table-builder', 'Markdown Table Builder', 'Student', 'Generate aligned Markdown tables from provided grid.', {
    acceptance: '2 rows export valid table.',
    run: async (ctx) => {
      const rows = bounded(ctx?.text || 'Col1,Col2\nA,1\nB,2').trim().split(/\r?\n/).map(l => l.split(',').map(c => c.trim()));
      const head = `| ${rows[0].join(' | ')} |`;
      const sep = `| ${rows[0].map(() => '---').join(' | ')} |`;
      const body = rows.slice(1).map(r => `| ${r.join(' | ')} |`);
      return { ok: true, kind: 'info', value: [head, sep, ...body].join('\n') };
    },
  }),
  mk(138, 'flashcards', 'Flashcard Maker', 'Student', 'Convert selected definitions into local flashcards; no network.', {
    acceptance: 'Flip card and retain answer.',
    run: async (ctx) => {
      const cards = bounded(ctx?.text || 'Stack: LIFO structure\nQueue: FIFO structure').split(/\r?\n/).map(l => l.split(':')).filter(p => p.length >= 2).map(([q, ...a]) => ({ q: q.trim(), a: a.join(':').trim() }));
      return { ok: true, kind: 'info', value: JSON.stringify({ cards }, null, 2) };
    },
  }),
  mk(139, 'error-cards', 'Error Explanation Cards', 'Student', 'Offer curated offline explanations for recognized common errors.', {
    command: 'studio-errors', acceptance: 'Explain Python indentation error without AI.',
    run: async (ctx) => { if (ctx?.exec) ctx.exec('studio-errors'); return { ok: true, kind: 'command', value: 'Opened Smart Error Guide (offline rule cards).' }; },
  }),
  mk(140, 'reading-mode', 'Code Reading Mode', 'Accessibility', 'Distraction-free code read view with large text, optional line numbers.', {
    command: 'toggle-focus', acceptance: 'Exit restores original panel sizes.',
    run: async (ctx) => { if (ctx?.exec) ctx.exec('toggle-focus'); return { ok: true, kind: 'command', value: 'Toggled Focus / Reading Mode.' }; },
  }),
  mk(141, 'label-audit', 'Screen Reader Labels Audit', 'Accessibility', 'Check control accessibility names in local HTML.', {
    acceptance: 'Flag unlabeled button.',
    run: async (ctx) => {
      const src = bounded(ctx?.text || '<button></button>');
      const issues = [];
      for (const m of src.matchAll(/<button\b([^>]*)>([\s\S]*?)<\/button>/gi)) {
        const attrs = m[1], inner = m[2].replace(/<[^>]+>/g, '').trim();
        if (!inner && !/aria-label\s*=|title\s*=/i.test(attrs)) issues.push(`Unlabeled button: ${m[0].slice(0, 60)}`);
      }
      return { ok: true, kind: 'info', value: JSON.stringify({ issues, ok: issues.length === 0 }, null, 2) };
    },
  }),
  mk(142, 'shortcut-trainer', 'Keyboard Shortcut Trainer', 'Student', 'Practice selected editor shortcuts and give local feedback.', {
    command: 'open-shortcuts', acceptance: 'Correct shortcut marks complete.',
    run: async (ctx) => { if (ctx?.exec) ctx.exec('open-shortcuts'); return { ok: true, kind: 'command', value: 'Opened Keyboard Shortcuts reference.' }; },
  }),

  // 143-150: Git, Compliance, Runtime & Workflow
  mk(143, 'commit-coach', 'Git Commit Message Coach', 'Git', "Validate message structure locally; don't auto commit.", {
    acceptance: 'Warn on empty summary.',
    run: async (ctx) => {
      const msg = String(ctx?.text || '').trim();
      const warnings = [];
      if (!msg) warnings.push('Commit summary is empty.');
      else if (msg.split('\n')[0].length > 72) warnings.push('Summary exceeds 72 characters.');
      return { ok: true, kind: 'info', value: JSON.stringify({ ok: warnings.length === 0, warnings }, null, 2) };
    },
  }),
  mk(144, 'conflict-view', 'Git Conflict Marker Viewer', 'Git', 'Locate merge markers and show sections without automatic overwrite.', {
    acceptance: 'Show conflict blocks in file.',
    run: async (ctx) => {
      const markers = [];
      bounded(ctx?.text || '<<<<<<< HEAD\na\n=======\nb\n>>>>>>> main').split(/\r?\n/).forEach((l, i) => {
        if (/^(<{7}|={7}|>{7})/.test(l)) markers.push({ line: i + 1, marker: l.slice(0, 20) });
      });
      return { ok: true, kind: 'info', value: JSON.stringify({ conflicts: markers }, null, 2) };
    },
  }),
  mk(145, 'license-inventory', 'License Inventory', 'Quality', 'Find LICENSE/NOTICE files and report missing license metadata, no legal claim.', {
    permissions: ['workspace:read'], acceptance: 'List license files in workspace.',
    run: async (ctx) => {
      const found = (ctx?.files || []).filter(f => /^(license|notice|copying)/i.test(f.name)).map(f => f.path);
      return { ok: true, kind: 'info', value: JSON.stringify({ found, missingNotice: found.length === 0 }, null, 2) };
    },
  }),
  mk(146, 'checksum-manifest', 'Checksum Manifest Builder', 'Quality', 'Compute SHA-256 for selected local files and export manifest.', {
    acceptance: 'Verify known SHA-256 test vector.',
    run: async (ctx) => {
      const digest = await sha256Hex(ctx?.text ?? 'abc');
      return { ok: true, kind: 'info', value: `SHA-256: ${digest}` };
    },
  }),
  mk(147, 'run-profile', 'Run Configuration Profiles', 'Runtime', 'Save named language/input configurations; execute only supported runners.', {
    command: 'view-run', acceptance: 'Choose stdin for Python.',
    run: async (ctx) => { if (ctx?.exec) ctx.exec('view-run'); return { ok: true, kind: 'command', value: 'Opened Run & Debug profiles.' }; },
  }),
  mk(148, 'runtime-inspector', 'Runtime Capability Inspector', 'Runtime', 'Show actual runtime versions, support and unavailable package actions.', {
    command: 'studio-runtimes', acceptance: 'Display MicroPython not CPython.',
    run: async () => ({ ok: true, kind: 'info', value: 'Bundled: MicroPython v1.24.1 WASM (NOT CPython/pip/NumPy/pandas), TypeScript 5.8.3, SQLite 3 (sql.js v1.13.0), JS Sandbox, Live Preview.\nNot bundled: Native OS PTY shell, C/C++/Java/Kotlin/R/Rust/Go compilers.' }),
  }),
  mk(149, 'notification-history', 'Notification History', 'Workflow', 'Show local event history and controls for notification preferences.', {
    command: 'open-notifications', acceptance: 'Show run completion once.',
    run: async (ctx) => { if (ctx?.exec) ctx.exec('open-notifications'); return { ok: true, kind: 'command', value: 'Opened Notifications & Permissions.' }; },
  }),
  mk(150, 'lesson-manager', 'Offline Lesson Pack Manager', 'Student', 'Import safe local study packs with manifest and offline tasks.', {
    acceptance: 'Reject path traversal archive.',
    run: async (ctx) => {
      const names = ctx?.archiveEntries || ['lesson1/README.md', '../evil.txt'];
      const unsafe = names.filter(n => /(^\/|\.\.[/\\]|\\|\0)/.test(n));
      return { ok: true, kind: 'info', value: JSON.stringify({ ok: unsafe.length === 0, rejectedTraversalEntries: unsafe }, null, 2) };
    },
  }),
];

export const EXTENSIONS_150 = [...EXTENSIONS_100, ...EXTENSIONS_50];

export const EXTENSION_CATEGORIES_150 = [
  ...new Set([...EXTENSION_CATEGORIES, ...EXTENSIONS_50.map(e => e.category)]),
];
