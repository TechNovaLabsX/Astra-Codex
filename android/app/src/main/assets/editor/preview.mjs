export function detectPreviewKind(name = '') {
  const i = name.lastIndexOf('.');
  const ext = i >= 0 ? name.slice(i + 1).toLowerCase() : '';
  if (ext === 'html' || ext === 'htm') return 'html';
  if (ext === 'svg') return 'svg';
  if (ext === 'md' || ext === 'markdown') return 'markdown';
  if (ext === 'json') return 'json';
  if (ext === 'csv') return 'csv';
  if (ext === 'tsv') return 'tsv';
  return 'code';
}

export function parseMarkdownBlocks(text = '') {
  const lines = text.replace(/\r\n/g, '\n').split('\n');
  const blocks = [];
  let i = 0;
  while (i < lines.length) {
    const line = lines[i];
    if (line.trimStart().startsWith('```')) {
      const lang = line.trim().slice(3).trim();
      const buf = [];
      i++;
      while (i < lines.length && !lines[i].trimStart().startsWith('```')) { buf.push(lines[i]); i++; }
      i++;
      blocks.push({ type: 'code', lang, text: buf.join('\n') });
      continue;
    }
    const h = line.match(/^(#{1,6})\s+(.+)$/);
    if (h) { blocks.push({ type: 'heading', level: h[1].length, text: h[2].trim() }); i++; continue; }
    if (/^\s*([-*_])\s*\1\s*\1[\s\1]*$/.test(line)) { blocks.push({ type: 'hr' }); i++; continue; }
    if (line.startsWith('>')) {
      const buf = [];
      while (i < lines.length && lines[i].startsWith('>')) { buf.push(lines[i].replace(/^>\s?/, '')); i++; }
      blocks.push({ type: 'blockquote', text: buf.join('\n') });
      continue;
    }
    if (/^\s*[-*+]\s+/.test(line)) {
      const items = [];
      while (i < lines.length && /^\s*[-*+]\s+/.test(lines[i])) { items.push(lines[i].replace(/^\s*[-*+]\s+/, '')); i++; }
      blocks.push({ type: 'ul', items });
      continue;
    }
    if (/^\s*\d+\.\s+/.test(line)) {
      const items = [];
      while (i < lines.length && /^\s*\d+\.\s+/.test(lines[i])) { items.push(lines[i].replace(/^\s*\d+\.\s+/, '')); i++; }
      blocks.push({ type: 'ol', items });
      continue;
    }
    if (!line.trim()) { i++; continue; }
    const buf = [];
    while (i < lines.length && lines[i].trim() && !/^(#{1,6}\s|```|>|\s*[-*+]\s|\s*\d+\.\s)/.test(lines[i])) {
      buf.push(lines[i]); i++;
    }
    blocks.push({ type: 'p', text: buf.join(' ') });
  }
  return blocks;
}

export function parseInlineTokens(text = '') {
  const out = [];
  const re = /(`[^`]+`|\*\*[^*]+\*\*|\*[^*]+\*|\[[^\]]+\]\([^)\s]+\))/g;
  let last = 0;
  for (const m of text.matchAll(re)) {
    if (m.index > last) out.push({ type: 'text', value: text.slice(last, m.index) });
    const s = m[0];
    if (s.startsWith('`')) out.push({ type: 'code', value: s.slice(1, -1) });
    else if (s.startsWith('**')) out.push({ type: 'strong', value: s.slice(2, -2) });
    else if (s.startsWith('*')) out.push({ type: 'em', value: s.slice(1, -1) });
    else {
      const lm = s.match(/^\[([^\]]+)\]\(([^)\s]+)\)$/);
      out.push({ type: 'link', label: lm[1], href: lm[2] });
    }
    last = m.index + s.length;
  }
  if (last < text.length) out.push({ type: 'text', value: text.slice(last) });
  return out;
}

export function parseDelimited(text = '', delimiter = ',') {
  const rows = [];
  let row = [], cell = '', inQuotes = false;
  const src = text.replace(/\r\n/g, '\n');
  for (let i = 0; i < src.length; i++) {
    const ch = src[i];
    if (inQuotes) {
      if (ch === '"' && src[i + 1] === '"') { cell += '"'; i++; }
      else if (ch === '"') { inQuotes = false; }
      else { cell += ch; }
    } else if (ch === '"') {
      inQuotes = true;
    } else if (ch === delimiter) {
      row.push(cell); cell = '';
    } else if (ch === '\n') {
      row.push(cell); cell = '';
      if (row.some(c => c.length > 0)) rows.push(row);
      row = [];
    } else {
      cell += ch;
    }
  }
  if (cell.length > 0 || row.length > 0) { row.push(cell); if (row.some(c => c.length > 0)) rows.push(row); }
  return rows.slice(0, 200);
}

export function summarizeJson(text = '') {
  try {
    const val = JSON.parse(text);
    const maxDepth = (v, d = 0) => {
      if (d > 20 || v === null || typeof v !== 'object') return d;
      const children = Array.isArray(v) ? v : Object.values(v);
      return children.reduce((m, c) => Math.max(m, maxDepth(c, d + 1)), d);
    };
    const kind = val === null ? 'null' : Array.isArray(val) ? `array (${val.length} items)` : typeof val === 'object' ? `object (${Object.keys(val).length} keys)` : typeof val;
    return { valid: true, kind, depth: maxDepth(val), formatted: JSON.stringify(val, null, 2), error: null };
  } catch (e) {
    return { valid: false, kind: 'invalid', depth: 0, formatted: '', error: e instanceof Error ? e.message : 'Invalid JSON' };
  }
}

export const RUNTIME_MATRIX = [
  { lang: 'HTML / CSS / SVG', status: 'Live static preview', note: 'Sandboxed iframe (scripts disabled by default for safety)' },
  { lang: 'Markdown (.md)', status: 'Live preview', note: 'Native safe DOM renderer' },
  { lang: 'JSON / CSV / TSV', status: 'Validate & preview', note: 'Exact syntax errors, formatted tree & table view' },
  { lang: 'Python / JS / TS / Java / Kotlin / C / C++ / Go / Rust / YAML', status: 'Diagnostics & outline', note: 'Static checks offline; native OS compiler/interpreter not bundled' },
  { lang: 'Git (local workspace)', status: 'Stage, commit & log', note: 'Isolated offline isomorphic-git; no GitHub remote push' },
];
