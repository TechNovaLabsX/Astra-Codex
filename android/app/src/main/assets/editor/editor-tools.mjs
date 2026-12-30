import { extOf } from './ide-state.mjs';

const LINE_COMMENT = {
  py: '# ', sh: '# ', bash: '# ', yml: '# ', yaml: '# ', rb: '# ', toml: '# ', r: '# ',
  sql: '-- ',
  js: '// ', mjs: '// ', cjs: '// ', jsx: '// ', ts: '// ', tsx: '// ',
  java: '// ', kt: '// ', kts: '// ', c: '// ', h: '// ', cpp: '// ', cc: '// ', hpp: '// ',
  cs: '// ', go: '// ', rs: '// ', php: '// ', swift: '// ', dart: '// ',
};

export function commentPrefixFor(name = '') {
  return LINE_COMMENT[extOf(name)] || null;
}

export function toggleLineComment(text, selStart, selEnd, name = '') {
  const prefix = commentPrefixFor(name);
  if (!prefix) return { text, start: selStart, end: selEnd, changed: false };
  const trimPrefix = prefix.trimEnd();
  const blockStart = text.lastIndexOf('\n', Math.max(0, selStart - 1)) + 1;
  let blockEnd = text.indexOf('\n', selEnd);
  if (blockEnd < 0) blockEnd = text.length;
  const lines = text.slice(blockStart, blockEnd).split('\n');
  const nonEmpty = lines.filter(l => l.trim().length > 0);
  const allCommented = nonEmpty.length > 0 && nonEmpty.every(l => l.trimStart().startsWith(trimPrefix));
  let delta = 0;
  const nextLines = lines.map(line => {
    if (!line.trim()) return line;
    const indent = (line.match(/^[ \t]*/) || [''])[0];
    const rest = line.slice(indent.length);
    if (allCommented) {
      if (rest.startsWith(prefix)) { delta -= prefix.length; return indent + rest.slice(prefix.length); }
      if (rest.startsWith(trimPrefix)) { delta -= trimPrefix.length; return indent + rest.slice(trimPrefix.length); }
      return line;
    }
    delta += prefix.length;
    return indent + prefix + rest;
  });
  const updated = text.slice(0, blockStart) + nextLines.join('\n') + text.slice(blockEnd);
  return {
    text: updated,
    start: blockStart,
    end: Math.max(blockStart, blockEnd + delta),
    changed: updated !== text,
  };
}

export function duplicateCurrentLine(text, selStart, selEnd) {
  const blockStart = text.lastIndexOf('\n', Math.max(0, selStart - 1)) + 1;
  let blockEnd = text.indexOf('\n', selEnd);
  if (blockEnd < 0) blockEnd = text.length;
  const chunk = text.slice(blockStart, blockEnd);
  const insertPos = blockEnd;
  const updated = text.slice(0, insertPos) + '\n' + chunk + text.slice(insertPos);
  const shift = chunk.length + 1;
  return { text: updated, start: selStart + shift, end: selEnd + shift };
}

export function moveSelectedLines(text, selStart, selEnd, direction) {
  const lines = text.split('\n');
  const lineStartIdx = text.slice(0, selStart).split('\n').length - 1;
  const lineEndIdx = text.slice(0, Math.max(selStart, selEnd)).split('\n').length - 1;
  if (direction < 0 && lineStartIdx === 0) return { text, start: selStart, end: selEnd, changed: false };
  if (direction > 0 && lineEndIdx >= lines.length - 1) return { text, start: selStart, end: selEnd, changed: false };

  const startOffsetBefore = lines.slice(0, lineStartIdx).reduce((a, l) => a + l.length + 1, 0);
  const endOffsetBefore = lines.slice(0, lineEndIdx + 1).reduce((a, l) => a + l.length + 1, 0) - 1;
  const relStart = selStart - startOffsetBefore;
  const relEnd = selEnd - startOffsetBefore;

  if (direction < 0) {
    const prev = lines[lineStartIdx - 1];
    lines.splice(lineStartIdx - 1, 1);
    lines.splice(lineEndIdx, 0, prev);
    const shift = -(prev.length + 1);
    return { text: lines.join('\n'), start: Math.max(0, selStart + shift), end: Math.max(0, selEnd + shift), changed: true };
  } else {
    const next = lines[lineEndIdx + 1];
    lines.splice(lineEndIdx + 1, 1);
    lines.splice(lineStartIdx, 0, next);
    const shift = next.length + 1;
    void endOffsetBefore; void relStart; void relEnd;
    return { text: lines.join('\n'), start: selStart + shift, end: selEnd + shift, changed: true };
  }
}

export function deleteCurrentLine(text, selStart, selEnd) {
  const blockStart = text.lastIndexOf('\n', Math.max(0, selStart - 1)) + 1;
  let blockEnd = text.indexOf('\n', selEnd);
  if (blockEnd >= 0) blockEnd += 1;
  else blockEnd = text.length;
  const removeStart = (blockEnd === text.length && blockStart > 0) ? blockStart - 1 : blockStart;
  const updated = text.slice(0, removeStart) + text.slice(blockEnd);
  const caret = Math.min(updated.length, removeStart);
  return { text: updated, start: caret, end: caret };
}

function formatMarkup(raw, indent = '  ') {
  const tokens = raw.replace(/>\s+</g, '><').trim().split(/(<[^>]+>)/).filter(t => t.length > 0);
  const voidSet = new Set(['area','base','br','col','embed','hr','img','input','link','meta','param','source','track','wbr']);
  let depth = 0;
  const out = [];
  for (const tok of tokens) {
    const t = tok.trim();
    if (!t) continue;
    if (t.startsWith('</')) {
      depth = Math.max(0, depth - 1);
      out.push(indent.repeat(depth) + t);
    } else if (t.startsWith('<')) {
      out.push(indent.repeat(depth) + t);
      const m = t.match(/^<([A-Za-z][\w:-]*)/);
      const tag = m ? m[1].toLowerCase() : '';
      const isSpecial = t.startsWith('<!') || t.startsWith('<?') || t.endsWith('/>') || voidSet.has(tag);
      if (!isSpecial) depth++;
    } else {
      out.push(indent.repeat(depth) + t);
    }
  }
  return out.join('\n') + '\n';
}

function formatCss(raw, indent = '  ') {
  return raw
    .replace(/\s*\{\s*/g, ' {\n')
    .replace(/\s*;\s*/g, ';\n')
    .replace(/\s*\}\s*/g, '\n}\n\n')
    .split('\n')
    .reduce((acc, line) => {
      const t = line.trim();
      if (!t) { if (acc.lines.length && acc.lines[acc.lines.length - 1] !== '') acc.lines.push(''); return acc; }
      if (t.startsWith('}')) acc.depth = Math.max(0, acc.depth - 1);
      acc.lines.push(indent.repeat(acc.depth) + t);
      if (t.endsWith('{')) acc.depth++;
      return acc;
    }, { lines: [], depth: 0 })
    .lines.join('\n').replace(/\n{3,}/g, '\n\n').trim() + '\n';
}

export function formatDocument(name = '', text = '', tabSize = 4) {
  const ext = extOf(name);
  const indent = ' '.repeat(tabSize === 2 ? 2 : 4);
  if (ext === 'json') {
    const parsed = JSON.parse(text);
    return JSON.stringify(parsed, null, tabSize === 2 ? 2 : 4) + '\n';
  }
  if (ext === 'html' || ext === 'htm' || ext === 'xml' || ext === 'svg') {
    return formatMarkup(text, '  ');
  }
  if (ext === 'css' || ext === 'scss') {
    return formatCss(text, '  ');
  }
  if (ext === 'sql') {
    const trimmed = text.replace(/[ \t]+$/gm, '').replace(/\t/g, indent);
    return trimmed.replace(/\b(select|from|where|insert into|values|update|set|delete from|create table|order by|group by|left join|inner join|join|limit)\b/gi, m => m.toUpperCase()).replace(/\n{3,}/g, '\n\n').trimEnd() + '\n';
  }
  // Safe cleanup for Python, JS/TS, Java, Kotlin, Markdown, etc.: normalize CRLF, strip trailing spaces, tabs->spaces (keep tabs if makefile)
  return text
    .replace(/\r\n/g, '\n')
    .replace(/[ \t]+$/gm, '')
    .replace(/\n{4,}/g, '\n\n\n')
    .replace(/^\t+/gm, (m) => (ext === 'py' ? m.replace(/\t/g, '    ') : m.replace(/\t/g, indent)));
}

const DEF_PATTERNS = [
  /^\s*(?:export\s+)?(?:async\s+)?def\s+([A-Za-z_]\w*)/,
  /^\s*(?:export\s+)?(?:async\s+)?function\s+([A-Za-z_$][\w$]*)/,
  /^\s*(?:export\s+)?(?:const|let|var)\s+([A-Za-z_$][\w$]*)\s*=\s*(?:async\s*)?(?:\([^)]*\)|[A-Za-z_$][\w$]*)\s*=>/,
  /^\s*(?:export\s+)?(?:public\s+|private\s+|data\s+)?(?:class|interface|object|struct|enum)\s+([A-Za-z_]\w*)/,
  /^\s*(?:public\s+|private\s+|override\s+)?fun\s+([A-Za-z_]\w*)/,
  /^\s*CREATE\s+(?:TABLE|VIEW)\s+(?:IF\s+NOT\s+EXISTS\s+)?([A-Za-z_]\w*)/i,
];

export function extractSymbols(text = '') {
  const lines = text.split('\n');
  const syms = [];
  for (let i = 0; i < Math.min(lines.length, 2000); i++) {
    const l = lines[i];
    for (const re of DEF_PATTERNS) {
      const m = l.match(re);
      if (m) {
        syms.push({ name: m[1], line: i + 1, col: Math.max(1, l.indexOf(m[1]) + 1), preview: l.trim().slice(0, 80) });
        break;
      }
    }
  }
  return syms;
}

export function wordAtCursor(text = '', cursor = 0) {
  let s = cursor, e = cursor;
  while (s > 0 && /[A-Za-z0-9_$]/.test(text[s - 1])) s--;
  while (e < text.length && /[A-Za-z0-9_$]/.test(text[e])) e++;
  return text.slice(s, e);
}

export function findDefinition(files = [], symbol = '') {
  if (!symbol) return [];
  const hits = [];
  for (const f of files) {
    for (const sym of extractSymbols(f.text)) {
      if (sym.name === symbol) hits.push({ fileId: f.id, path: f.path, line: sym.line, col: sym.col, preview: sym.preview });
    }
  }
  return hits;
}

export function parseRuntimeErrorLocations(text = '', fallbackName = '') {
  const out = [];
  const src = String(text || '');
  // MicroPython / CPython: File "<stdin>", line 7 or File "main.py", line 7
  for (const m of src.matchAll(/File "([^"]+)", line (\d+)/g)) {
    const file = m[1] === '<stdin>' || m[1] === '<string>' ? fallbackName : m[1];
    out.push({ file, line: Number(m[2]), col: 1, label: `${file}:${m[2]}` });
  }
  // JS stack/error: (line 5) or :5:12
  for (const m of src.matchAll(/\(line (\d+)\)/g)) {
    out.push({ file: fallbackName, line: Number(m[1]), col: 1, label: `${fallbackName || 'script'}:${m[1]}` });
  }
  // Deduplicate
  const seen = new Set();
  return out.filter(x => {
    const k = `${x.file}:${x.line}:${x.col}`;
    if (seen.has(k)) return false;
    seen.add(k);
    return x.line > 0;
  });
}

export function rowsToCsv(columns = [], values = []) {
  const esc = v => {
    const s = v === null || v === undefined ? '' : String(v);
    return /[",\n\r]/.test(s) ? `"${s.replace(/"/g, '""')}"` : s;
  };
  return [columns.map(esc).join(','), ...values.map(r => r.map(esc).join(','))].join('\n');
}

export function rowsToJson(columns = [], values = []) {
  const arr = values.map(r => {
    const o = {};
    columns.forEach((c, i) => { o[c] = r[i]; });
    return o;
  });
  return JSON.stringify(arr, null, 2);
}

/* Minimal dependency-free ZIP (STORE, CRC32) builder for offline multi-file project export */
const CRC_TABLE = (() => {
  const t = new Uint32Array(256);
  for (let i = 0; i < 256; i++) {
    let c = i;
    for (let k = 0; k < 8; k++) c = (c & 1) ? (0xedb88320 ^ (c >>> 1)) : (c >>> 1);
    t[i] = c >>> 0;
  }
  return t;
})();

function crc32(bytes) {
  let c = 0xffffffff;
  for (let i = 0; i < bytes.length; i++) c = CRC_TABLE[(c ^ bytes[i]) & 0xff] ^ (c >>> 8);
  return (c ^ 0xffffffff) >>> 0;
}

export function buildZipBytes(files = []) {
  const enc = new TextEncoder();
  const parts = [];
  const central = [];
  let offset = 0;

  for (const f of files) {
    const nameBytes = enc.encode(String(f.path || f.name).replace(/^\/+/, ''));
    const data = enc.encode(String(f.text ?? ''));
    const crc = crc32(data);

    const lh = new ArrayBuffer(30);
    const lv = new DataView(lh);
    lv.setUint32(0, 0x04034b50, true);
    lv.setUint16(4, 20, true);
    lv.setUint16(6, 0x0800, true); // UTF-8
    lv.setUint16(8, 0, true);      // STORE
    lv.setUint16(10, 0, true);
    lv.setUint16(12, 0x21, true);
    lv.setUint32(14, crc, true);
    lv.setUint32(18, data.length, true);
    lv.setUint32(22, data.length, true);
    lv.setUint16(26, nameBytes.length, true);
    lv.setUint16(28, 0, true);
    parts.push(new Uint8Array(lh), nameBytes, data);

    const ch = new ArrayBuffer(46);
    const cv = new DataView(ch);
    cv.setUint32(0, 0x02014b50, true);
    cv.setUint16(4, 20, true);
    cv.setUint16(6, 20, true);
    cv.setUint16(8, 0x0800, true);
    cv.setUint16(10, 0, true);
    cv.setUint16(12, 0, true);
    cv.setUint16(14, 0x21, true);
    cv.setUint32(16, crc, true);
    cv.setUint32(20, data.length, true);
    cv.setUint32(24, data.length, true);
    cv.setUint16(28, nameBytes.length, true);
    cv.setUint16(30, 0, true);
    cv.setUint16(32, 0, true);
    cv.setUint16(34, 0, true);
    cv.setUint16(36, 0, true);
    cv.setUint32(38, 0, true);
    cv.setUint32(42, offset, true);
    central.push(new Uint8Array(ch), nameBytes);

    offset += 30 + nameBytes.length + data.length;
  }

  let cdSize = 0;
  for (const c of central) cdSize += c.length;
  const eocd = new ArrayBuffer(22);
  const ev = new DataView(eocd);
  ev.setUint32(0, 0x06054b50, true);
  ev.setUint16(4, 0, true);
  ev.setUint16(6, 0, true);
  ev.setUint16(8, files.length, true);
  ev.setUint16(10, files.length, true);
  ev.setUint32(12, cdSize, true);
  ev.setUint32(16, offset, true);
  ev.setUint16(20, 0, true);

  const total = offset + cdSize + 22;
  const out = new Uint8Array(total);
  let pos = 0;
  for (const p of parts) { out.set(p, pos); pos += p.length; }
  for (const c of central) { out.set(c, pos); pos += c.length; }
  out.set(new Uint8Array(eocd), pos);
  return out;
}

/* Safe dependency-free ZIP reader (STORE + DEFLATE via DecompressionStream) for offline workspace import */
export async function parseZipBytes(bytes, { maxFiles = 150, maxFileBytes = 256 * 1024, maxTotalBytes = 4 * 1024 * 1024 } = {}) {
  const buf = bytes instanceof Uint8Array ? bytes : new Uint8Array(bytes);
  if (buf.length < 22) throw new Error('ZIP file is too small or corrupted.');
  // Locate EOCD signature 0x06054b50 from end (max comment 65535 bytes)
  const view = new DataView(buf.buffer, buf.byteOffset, buf.byteLength);
  let eocd = -1;
  const searchStart = Math.max(0, buf.length - 65557);
  for (let i = buf.length - 22; i >= searchStart; i--) {
    if (view.getUint32(i, true) === 0x06054b50) { eocd = i; break; }
  }
  if (eocd < 0) throw new Error('Not a valid ZIP archive (missing EOCD).');
  const totalEntries = view.getUint16(eocd + 10, true);
  const cdOffset = view.getUint32(eocd + 16, true);
  if (totalEntries > maxFiles * 2) throw new Error(`ZIP contains too many entries (${totalEntries}).`);

  const dec = new TextDecoder('utf-8', { fatal: false });
  const files = [];
  let totalOut = 0;
  let pos = cdOffset;

  for (let idx = 0; idx < totalEntries && files.length < maxFiles; idx++) {
    if (pos + 46 > buf.length || view.getUint32(pos, true) !== 0x02014b50) break;
    const method = view.getUint16(pos + 10, true);
    const compSize = view.getUint32(pos + 20, true);
    const uncompSize = view.getUint32(pos + 24, true);
    const nameLen = view.getUint16(pos + 28, true);
    const extraLen = view.getUint16(pos + 30, true);
    const commentLen = view.getUint16(pos + 32, true);
    const localOff = view.getUint32(pos + 42, true);
    const rawName = dec.decode(buf.subarray(pos + 46, pos + 46 + nameLen));
    pos += 46 + nameLen + extraLen + commentLen;

    if (rawName.endsWith('/')) continue; // skip directories
    // Strict traversal & safety rejection
    if (!rawName || /^[A-Za-z]:/.test(rawName) || rawName.startsWith('/') || rawName.startsWith('\\') || rawName.includes('..') || rawName.includes('\\') || rawName.includes('\0')) {
      throw new Error(`Rejected unsafe ZIP entry path: ${rawName}`);
    }
    if (uncompSize > maxFileBytes || compSize > maxTotalBytes) continue; // skip oversized files safely
    if (localOff + 30 > buf.length || view.getUint32(localOff, true) !== 0x04034b50) continue;
    const lhNameLen = view.getUint16(localOff + 26, true);
    const lhExtraLen = view.getUint16(localOff + 28, true);
    const dataStart = localOff + 30 + lhNameLen + lhExtraLen;
    if (dataStart + compSize > buf.length) continue;
    const slice = buf.subarray(dataStart, dataStart + compSize);

    let rawData;
    if (method === 0) {
      rawData = slice;
    } else if (method === 8 && typeof DecompressionStream !== 'undefined') {
      const ds = new DecompressionStream('deflate-raw');
      const writer = ds.writable.getWriter();
      writer.write(slice);
      writer.close();
      const resp = new Response(ds.readable);
      rawData = new Uint8Array(await resp.arrayBuffer());
    } else {
      continue; // skip unsupported compression method
    }
    if (rawData.length > maxFileBytes) continue;
    if (rawData.includes(0)) continue; // skip binary files
    totalOut += rawData.length;
    if (totalOut > maxTotalBytes) throw new Error('Extracted ZIP content exceeded 4 MiB limit.');
    files.push({ path: rawName, text: new TextDecoder('utf-8').decode(rawData) });
  }
  return files;
}

export function sortLines(text = '', desc = false) {
  const lines = String(text).split('\n');
  lines.sort((a, b) => desc ? b.localeCompare(a) : a.localeCompare(b));
  return lines.join('\n');
}

export function trimTrailingSpaces(text = '') {
  return String(text).replace(/[ \t]+$/gm, '');
}

export function convertTextCase(text = '', mode = 'upper') {
  const s = String(text);
  if (mode === 'upper') return s.toUpperCase();
  if (mode === 'lower') return s.toLowerCase();
  if (mode === 'title') return s.replace(/\b\w/g, c => c.toUpperCase());
  if (mode === 'snake') return s.replace(/([a-z0-9])([A-Z])/g, '$1_$2').replace(/[\s-]+/g, '_').toLowerCase();
  if (mode === 'camel') return s.toLowerCase().replace(/[_-\s]+([a-z0-9])/g, (_, c) => c.toUpperCase());
  return s;
}

export function convertColor(raw = '') {
  const s = String(raw).trim();
  const hex = s.match(/^#?([0-9a-f]{3}|[0-9a-f]{6})$/i);
  if (!hex) throw new Error('Enter a valid hex color like #007ACC or #39f.');
  let h = hex[1];
  if (h.length === 3) h = h.split('').map(c => c + c).join('');
  const r = parseInt(h.slice(0, 2), 16);
  const g = parseInt(h.slice(2, 4), 16);
  const b = parseInt(h.slice(4, 6), 16);
  const rn = r / 255, gn = g / 255, bn = b / 255;
  const max = Math.max(rn, gn, bn), min = Math.min(rn, gn, bn);
  const l = (max + min) / 2;
  let hue = 0, sat = 0;
  if (max !== min) {
    const d = max - min;
    sat = l > 0.5 ? d / (2 - max - min) : d / (max + min);
    if (max === rn) hue = (gn - bn) / d + (gn < bn ? 6 : 0);
    else if (max === gn) hue = (bn - rn) / d + 2;
    else hue = (rn - gn) / d + 4;
    hue /= 6;
  }
  return {
    hex: `#${h.toUpperCase()}`,
    rgb: `rgb(${r}, ${g}, ${b})`,
    hsl: `hsl(${Math.round(hue * 360)}, ${Math.round(sat * 100)}%, ${Math.round(l * 100)}%)`,
  };
}

export function convertUnit(value, from, to) {
  const n = Number(value);
  if (!Number.isFinite(n)) throw new Error('Invalid number.');
  const f = String(from).toLowerCase(), t = String(to).toLowerCase();
  if (f === 'px' && t === 'rem') return n / 16;
  if (f === 'rem' && t === 'px') return n * 16;
  if (f === 'kb' && t === 'bytes') return n * 1024;
  if (f === 'bytes' && t === 'kb') return n / 1024;
  if (f === 'mb' && t === 'bytes') return n * 1024 * 1024;
  if (f === 'bytes' && t === 'mb') return n / (1024 * 1024);
  if (f === 'c' && t === 'f') return (n * 9) / 5 + 32;
  if (f === 'f' && t === 'c') return ((n - 32) * 5) / 9;
  if (f === 'deg' && t === 'rad') return (n * Math.PI) / 180;
  if (f === 'rad' && t === 'deg') return (n * 180) / Math.PI;
  if (f === t) return n;
  throw new Error(`Unsupported conversion: ${from} → ${to}`);
}

export function convertTimestamp(raw = '') {
  const s = String(raw).trim();
  if (!s) {
    const now = new Date();
    return { iso: now.toISOString(), unixSec: Math.floor(now.getTime() / 1000), unixMs: now.getTime() };
  }
  if (/^\d{10,13}$/.test(s)) {
    const ms = s.length === 10 ? Number(s) * 1000 : Number(s);
    const d = new Date(ms);
    return { iso: d.toISOString(), unixSec: Math.floor(ms / 1000), unixMs: ms };
  }
  const parsed = Date.parse(s);
  if (Number.isNaN(parsed)) throw new Error('Enter Unix seconds/ms or ISO date.');
  return { iso: new Date(parsed).toISOString(), unixSec: Math.floor(parsed / 1000), unixMs: parsed };
}

export function generateUuid() {
  if (globalThis.crypto?.randomUUID) return globalThis.crypto.randomUUID();
  return 'xxxxxxxx-xxxx-4xxx-yxxx-xxxxxxxxxxxx'.replace(/[xy]/g, c => {
    const r = Math.random() * 16 | 0;
    return (c === 'x' ? r : (r & 0x3 | 0x8)).toString(16);
  });
}

export function testRegex(pattern, flags = 'g', sample = '') {
  const re = new RegExp(pattern, flags);
  const matches = [];
  if (flags.includes('g')) {
    for (const m of String(sample).matchAll(re)) {
      matches.push({ index: m.index, match: m[0], groups: m.slice(1) });
      if (matches.length >= 100) break;
    }
  } else {
    const m = String(sample).match(re);
    if (m) matches.push({ index: m.index, match: m[0], groups: m.slice(1) });
  }
  return matches;
}

