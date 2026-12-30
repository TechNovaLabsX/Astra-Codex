const VOID_TAGS = new Set([
  'area','base','br','col','embed','hr','img','input','link','meta','param','source','track','wbr'
]);
const RAW_TAGS = new Set(['script','style']);
const C_STYLE = new Set(['js','mjs','cjs','jsx','ts','tsx','java','kt','kts','c','cc','cpp','h','hpp','cs','go','rs','php','swift','dart','css','scss','json']);
const HASH_COMMENT = new Set(['py','sh','bash','zsh','yml','yaml','rb','toml','ini','r']);
const PYTHON_BLOCK = /^(?:async\s+)?(?:def|class|if|elif|else|for|while|try|except|finally|with)\b/;
const MAX_ITEMS = 100;

function extOf(name = '') {
  const i = name.lastIndexOf('.');
  return i >= 0 ? name.slice(i + 1).toLowerCase() : '';
}

function offsetToLineCol(text, offset) {
  const clamped = Math.max(0, Math.min(text.length, offset));
  let line = 1, col = 1;
  for (let i = 0; i < clamped; i++) {
    if (text.charCodeAt(i) === 10) { line++; col = 1; } else { col++; }
  }
  return { line, col };
}

function push(items, severity, line, col, code, message) {
  if (items.length < MAX_ITEMS) items.push({ severity, line, col, code, message });
}

function checkJson(text, items) {
  if (!text.trim()) return;
  try {
    JSON.parse(text);
  } catch (e) {
    const msg = e instanceof Error ? e.message : 'Invalid JSON';
    const posMatch = msg.match(/position\s+(\d+)/i);
    const lcMatch = msg.match(/line\s+(\d+)\s+column\s+(\d+)/i);
    let line = 1, col = 1;
    if (lcMatch) { line = Number(lcMatch[1]); col = Number(lcMatch[2]); }
    else if (posMatch) { ({ line, col } = offsetToLineCol(text, Number(posMatch[1]))); }
    else {
      const ctxMatch = msg.match(/,\s*\.{0,3}\s*"([^"]+)"\s*is not valid JSON/i);
      if (ctxMatch) {
        const needle = ctxMatch[1].trim();
        const idx = needle ? text.indexOf(needle) : -1;
        if (idx >= 0) ({ line, col } = offsetToLineCol(text, idx));
      } else {
        const lines = text.split('\n');
        for (let i = lines.length - 1; i >= 0; i--) {
          if (lines[i].trim()) { line = i + 1; col = 1; break; }
        }
      }
    }
    push(items, 'error', line, col, 'json-syntax', msg);
  }
}

function checkDelimiters(text, ext, items) {
  const stack = [];
  const pairs = { '(': ')', '[': ']', '{': '}' };
  const closeToOpen = { ')': '(', ']': '[', '}': '{' };
  const allowHash = HASH_COMMENT.has(ext);
  const allowSlash = C_STYLE.has(ext) || ext === 'sql' || ext === '';
  const allowBacktick = ['js','mjs','cjs','jsx','ts','tsx','go','sql','kt','kts'].includes(ext);
  let line = 1, col = 1;
  let i = 0;
  while (i < text.length) {
    const ch = text[i];
    const next = text[i + 1];
    if (ch === '\n') { line++; col = 1; i++; continue; }

    // Line comments
    if ((allowSlash && ch === '/' && next === '/') || (allowHash && ch === '#')) {
      while (i < text.length && text[i] !== '\n') { i++; col++; }
      continue;
    }
    // Block comments
    if (allowSlash && ch === '/' && next === '*') {
      const sl = line, sc = col;
      i += 2; col += 2;
      let closed = false;
      while (i < text.length) {
        if (text[i] === '*' && text[i + 1] === '/') { i += 2; col += 2; closed = true; break; }
        if (text[i] === '\n') { line++; col = 1; i++; } else { i++; col++; }
      }
      if (!closed) push(items, 'error', sl, sc, 'unclosed-comment', 'Unclosed block comment /* ... */');
      continue;
    }
    // Python triple quotes
    if (ext === 'py' && (ch === '"' || ch === "'") && text[i + 1] === ch && text[i + 2] === ch) {
      const q = ch, sl = line, sc = col;
      i += 3; col += 3;
      let closed = false;
      while (i < text.length) {
        if (text[i] === '\\' && i + 1 < text.length) {
          if (text[i + 1] === '\n') { line++; col = 1; } else { col += 2; }
          i += 2; continue;
        }
        if (text[i] === q && text[i + 1] === q && text[i + 2] === q) { i += 3; col += 3; closed = true; break; }
        if (text[i] === '\n') { line++; col = 1; i++; } else { i++; col++; }
      }
      if (!closed) push(items, 'error', sl, sc, 'unclosed-string', `Unclosed triple-quoted string (${q}${q}${q})`);
      continue;
    }
    // Strings
    if (ch === '"' || ch === "'" || (allowBacktick && ch === '`')) {
      const q = ch, sl = line, sc = col;
      const multiline = q === '`';
      i++; col++;
      let closed = false;
      while (i < text.length) {
        const c = text[i];
        if (c === '\\' && i + 1 < text.length) {
          if (text[i + 1] === '\n') { line++; col = 1; } else { col += 2; }
          i += 2; continue;
        }
        if (c === q) { i++; col++; closed = true; break; }
        if (c === '\n') {
          if (!multiline) { break; }
          line++; col = 1; i++; continue;
        }
        i++; col++;
      }
      if (!closed && (ext !== 'txt' && ext !== 'md')) {
        push(items, 'error', sl, sc, 'unclosed-string', `Unclosed string literal (${q})`);
      }
      continue;
    }
    if (pairs[ch]) {
      stack.push({ ch, line, col });
    } else if (closeToOpen[ch]) {
      if (!stack.length || stack[stack.length - 1].ch !== closeToOpen[ch]) {
        push(items, 'error', line, col, 'unmatched-close', `Unexpected closing '${ch}'`);
      } else {
        stack.pop();
      }
    }
    i++; col++;
  }
  for (const open of stack.slice(-10)) {
    push(items, 'error', open.line, open.col, 'unclosed-delim', `Unclosed '${open.ch}'`);
  }
}

function checkHtml(text, isXml, items) {
  const stack = [];
  let i = 0, line = 1, col = 1;
  const advanceTo = (end) => {
    while (i < end) {
      if (text[i] === '\n') { line++; col = 1; } else { col++; }
      i++;
    }
  };
  while (i < text.length) {
    const lt = text.indexOf('<', i);
    if (lt < 0) break;
    advanceTo(lt);
    if (text.startsWith('<!--', i)) {
      const end = text.indexOf('-->', i + 4);
      if (end < 0) { push(items, 'error', line, col, 'html-comment', 'Unclosed HTML comment <!--'); return; }
      advanceTo(end + 3); continue;
    }
    if (text.startsWith('<!', i) || text.startsWith('<?', i)) {
      const end = text.indexOf('>', i + 2);
      if (end < 0) { push(items, 'error', line, col, 'html-decl', 'Unclosed declaration tag'); return; }
      advanceTo(end + 1); continue;
    }
    const gt = text.indexOf('>', i + 1);
    if (gt < 0) { push(items, 'error', line, col, 'html-tag', 'Unclosed tag "<"'); return; }
    const raw = text.slice(i + 1, gt);
    const tl = line, tc = col;
    advanceTo(gt + 1);
    const m = raw.match(/^\s*(\/?)\s*([A-Za-z][\w:-]*)/);
    if (!m) continue;
    const isClose = m[1] === '/';
    const tag = isXml ? m[2] : m[2].toLowerCase();
    const selfClose = /\/\s*$/.test(raw) || (!isXml && VOID_TAGS.has(tag));
    if (isClose) {
      const idx = stack.map(s => s.tag).lastIndexOf(tag);
      if (idx < 0) {
        push(items, 'error', tl, tc, 'html-close', `Unexpected closing tag </${tag}>`);
      } else {
        while (stack.length - 1 > idx) {
          const missed = stack.pop();
          push(items, 'warning', missed.line, missed.col, 'html-unclosed', `Tag <${missed.tag}> not closed before </${tag}>`);
        }
        stack.pop();
      }
    } else if (!selfClose) {
      stack.push({ tag, line: tl, col: tc });
      if (!isXml && RAW_TAGS.has(tag)) {
        const closeRe = new RegExp(`</\\s*${tag}\\s*>`, 'i');
        const rest = text.slice(i);
        const cm = rest.match(closeRe);
        if (cm && cm.index !== undefined) {
          stack.pop();
          advanceTo(i + cm.index + cm[0].length);
        } else {
          push(items, 'error', tl, tc, 'html-unclosed', `Unclosed <${tag}> element`);
          stack.pop();
          return;
        }
      }
    }
  }
  for (const s of stack.slice(-10)) {
    push(items, 'warning', s.line, s.col, 'html-unclosed', `Unclosed tag <${s.tag}>`);
  }
}

function checkPython(text, items) {
  const lines = text.split('\n');
  let sawTabs = false, sawSpaces = false;
  for (let i = 0; i < lines.length; i++) {
    const raw = lines[i];
    const lead = raw.match(/^[ \t]+/)?.[0] || '';
    if (lead.includes('\t')) sawTabs = true;
    if (lead.includes(' ')) sawSpaces = true;
    if (lead.includes('\t') && lead.includes(' ')) {
      push(items, 'error', i + 1, 1, 'py-indent', 'Mixed tabs and spaces in indentation');
    }
    const codeOnly = raw.replace(/#.*$/, '').trim();
    if (PYTHON_BLOCK.test(codeOnly) && !codeOnly.endsWith(':') && !codeOnly.endsWith('\\') && !codeOnly.includes(':')) {
      const openCount = (codeOnly.match(/\(/g) || []).length - (codeOnly.match(/\)/g) || []).length;
      if (openCount === 0) {
        push(items, 'warning', i + 1, Math.max(1, raw.length), 'py-colon', 'Block header may be missing a trailing ":"');
      }
    }
  }
  if (sawTabs && sawSpaces) {
    push(items, 'warning', 1, 1, 'py-mixed-indent', 'File mixes tabs and spaces for indentation');
  }
}

function checkCommon(text, ext, items) {
  const lines = text.split('\n');
  let trailing = 0;
  for (let i = 0; i < lines.length; i++) {
    const l = lines[i];
    if (/^(<{7}|={7}|>{7})(\s|$)/.test(l)) {
      push(items, 'error', i + 1, 1, 'merge-conflict', 'Unresolved Git merge conflict marker');
    }
    if ((ext === 'yml' || ext === 'yaml') && /^\t+/.test(l)) {
      push(items, 'error', i + 1, 1, 'yaml-tab', 'YAML indentation must use spaces, not tabs');
    }
    const todo = l.match(/\b(TODO|FIXME|HACK)\b/);
    if (todo) {
      push(items, 'info', i + 1, (todo.index ?? 0) + 1, 'task-marker', `${todo[1]}: ${l.trim().slice(0, 80)}`);
    }
    if (/[ \t]+$/.test(l)) trailing++;
  }
  if (trailing > 0) {
    push(items, 'info', 1, 1, 'trailing-ws', `${trailing} line(s) have trailing whitespace (Offline Toolkit → Trim)`);
  }
}

export function diagnose(name, text = '') {
  const items = [];
  const ext = extOf(name);
  if (ext === 'json') checkJson(text, items);
  else if (ext === 'html' || ext === 'htm' || ext === 'svg' || ext === 'xml') checkHtml(text, ext === 'xml' || ext === 'svg', items);
  else if (ext === 'py') { checkPython(text, items); checkDelimiters(text, ext, items); }
  else if (ext !== 'md' && ext !== 'txt' && ext !== 'csv' && ext !== 'tsv') checkDelimiters(text, ext, items);
  checkCommon(text, ext, items);
  const counts = { error: 0, warning: 0, info: 0 };
  for (const it of items) counts[it.severity]++;
  return { ext, counts, items };
}
