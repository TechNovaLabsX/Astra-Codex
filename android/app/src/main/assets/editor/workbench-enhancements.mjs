import { diagnose } from './diagnostics.mjs';
import { detectPreviewKind, parseMarkdownBlocks, parseInlineTokens, parseDelimited, summarizeJson, RUNTIME_MATRIX } from './preview.mjs';
import { runConsoleCommand } from './console.mjs';

const $ = s => document.querySelector(s);
let latestState = { docs: [], active: null };
let diagTimer = null;
let activePanel = 'output';
let previewBlobUrl = null;
const cmdHistory = [];
let histIdx = -1;

const el = (tag, cls, text) => {
  const n = document.createElement(tag);
  if (cls) n.className = cls;
  if (text !== undefined) n.textContent = text;
  return n;
};

function currentDoc() {
  return latestState.docs.find(d => d.id === latestState.active) || null;
}

function jumpTo(docId, line, col = 1) {
  document.dispatchEvent(new CustomEvent('nova:lab-jump', {
    detail: { id: docId, line: Math.max(0, line - 1), col: Math.max(0, col - 1), len: 0 }
  }));
}

function renderProblems() {
  const host = $('#problems-live');
  const tabBtn = document.querySelector('[data-panel="problems"]');
  if (!host) return;
  const doc = currentDoc();
  host.replaceChildren();
  if (!doc) {
    if (tabBtn) tabBtn.textContent = 'PROBLEMS';
    host.append(el('p', 'diag-empty', 'No active file.'));
    return;
  }
  const result = diagnose(doc.name, doc.text);
  const issueCount = result.counts.error + result.counts.warning;
  if (tabBtn) tabBtn.textContent = issueCount ? `PROBLEMS ${issueCount}` : 'PROBLEMS';
  const summary = el('div', 'diag-summary',
    `${doc.name} · ${result.counts.error} error · ${result.counts.warning} warning · ${result.counts.info} info`);
  host.append(summary);
  if (!result.items.length) {
    host.append(el('p', 'diag-empty diag-ok', 'No syntax or lint issues found offline.'));
    return;
  }
  for (const it of result.items) {
    const row = document.createElement('button');
    row.type = 'button';
    row.className = `diag-row diag-${it.severity}`;
    row.append(
      el('span', 'diag-badge', it.severity.toUpperCase()),
      el('span', 'diag-msg', it.message),
      el('small', 'diag-loc', `Ln ${it.line}:${it.col}`)
    );
    row.onclick = () => jumpTo(doc.id, it.line, it.col);
    host.append(row);
  }
}

function scheduleDiagnostics() {
  clearTimeout(diagTimer);
  diagTimer = setTimeout(renderProblems, 200);
}

function renderInline(parent, text) {
  for (const tok of parseInlineTokens(text)) {
    if (tok.type === 'text') parent.append(tok.value);
    else if (tok.type === 'code') parent.append(el('code', 'md-code', tok.value));
    else if (tok.type === 'strong') parent.append(el('strong', '', tok.value));
    else if (tok.type === 'em') parent.append(el('em', '', tok.value));
    else if (tok.type === 'link') {
      const span = el('span', 'md-link', `${tok.label} (${tok.href})`);
      span.title = tok.href;
      parent.append(span);
    }
  }
}

function renderMarkdown(container, text) {
  const wrap = el('article', 'md-preview');
  for (const b of parseMarkdownBlocks(text)) {
    if (b.type === 'heading') {
      const h = el(`h${Math.min(6, Math.max(1, b.level))}`, 'md-h');
      renderInline(h, b.text); wrap.append(h);
    } else if (b.type === 'code') {
      const pre = el('pre', 'md-pre');
      pre.append(el('code', '', b.text));
      wrap.append(pre);
    } else if (b.type === 'blockquote') {
      const q = el('blockquote', 'md-quote');
      renderInline(q, b.text); wrap.append(q);
    } else if (b.type === 'ul' || b.type === 'ol') {
      const list = el(b.type, 'md-list');
      for (const item of b.items) {
        const li = el('li', '');
        renderInline(li, item); list.append(li);
      }
      wrap.append(list);
    } else if (b.type === 'hr') {
      wrap.append(el('hr', 'md-hr'));
    } else {
      const p = el('p', 'md-p');
      renderInline(p, b.text); wrap.append(p);
    }
  }
  if (!wrap.childNodes.length) wrap.append(el('p', 'diag-empty', 'Empty Markdown document.'));
  container.append(wrap);
}

function renderTable(container, rows) {
  if (!rows.length) { container.append(el('p', 'diag-empty', 'No rows found.')); return; }
  const wrap = el('div', 'table-scroll');
  const table = el('table', 'data-table');
  const thead = el('thead', '');
  const trH = el('tr', '');
  rows[0].forEach(c => trH.append(el('th', '', c)));
  thead.append(trH); table.append(thead);
  const tbody = el('tbody', '');
  for (const r of rows.slice(1)) {
    const tr = el('tr', '');
    r.forEach(c => tr.append(el('td', '', c)));
    tbody.append(tr);
  }
  table.append(tbody); wrap.append(table); container.append(wrap);
}

function releasePreviewUrl() {
  if (previewBlobUrl) { URL.revokeObjectURL(previewBlobUrl); previewBlobUrl = null; }
}

function openPreview() {
  const dlg = $('#preview-dialog');
  const body = $('#preview-body');
  const meta = $('#preview-meta');
  if (!dlg || !body) return;
  releasePreviewUrl();
  body.replaceChildren();
  const doc = currentDoc();
  if (!doc) {
    meta.textContent = 'No open file';
    body.append(el('p', 'diag-empty', 'Open a file to preview it.'));
    if (!dlg.open) dlg.showModal();
    return;
  }
  const kind = detectPreviewKind(doc.name);
  meta.textContent = `${doc.name} · ${kind.toUpperCase()} preview`;
  if (kind === 'html' || kind === 'svg') {
    const note = el('p', 'preview-note',
      'Sandboxed static preview (scripts and external network are blocked for security).');
    const frame = document.createElement('iframe');
    frame.className = 'preview-frame';
    frame.setAttribute('sandbox', '');
    frame.setAttribute('title', `Sandboxed preview of ${doc.name}`);
    const content = kind === 'svg'
      ? `<!doctype html><meta charset="utf-8"><style>body{margin:0;display:grid;place-items:center;min-height:100vh;background:#101420}</style>${doc.text}`
      : doc.text;
    previewBlobUrl = URL.createObjectURL(new Blob([content], { type: 'text/html;charset=utf-8' }));
    frame.src = previewBlobUrl;
    body.append(note, frame);
  } else if (kind === 'markdown') {
    renderMarkdown(body, doc.text);
  } else if (kind === 'json') {
    const s = summarizeJson(doc.text);
    if (s.valid) {
      body.append(el('p', 'diag-ok', `Valid JSON · ${s.kind} · max depth ${s.depth}`));
      body.append(el('pre', 'md-pre', s.formatted.slice(0, 40000)));
    } else {
      body.append(el('p', 'diag-badge-err', `Invalid JSON: ${s.error}`));
    }
  } else if (kind === 'csv' || kind === 'tsv') {
    const rows = parseDelimited(doc.text, kind === 'csv' ? ',' : '\t');
    body.append(el('p', 'preview-note', `${rows.length} row(s) shown (max 200)`));
    renderTable(body, rows);
  } else {
    const res = diagnose(doc.name, doc.text);
    body.append(el('p', 'preview-note',
      'Native OS compiler/interpreter is not bundled in this offline APK. Showing live static analysis and runtime matrix:'));
    body.append(el('div', 'diag-summary',
      `${doc.name}: ${res.counts.error} error · ${res.counts.warning} warning · ${res.counts.info} info`));
    for (const it of res.items.slice(0, 20)) {
      const b = el('button', `diag-row diag-${it.severity}`);
      b.type = 'button';
      b.append(el('span', 'diag-badge', it.severity.toUpperCase()), el('span', 'diag-msg', it.message), el('small', 'diag-loc', `Ln ${it.line}:${it.col}`));
      b.onclick = () => { dlg.close(); jumpTo(doc.id, it.line, it.col); };
      body.append(b);
    }
    const tbl = el('div', 'runtime-matrix');
    for (const r of RUNTIME_MATRIX) {
      const card = el('div', 'runtime-row');
      card.append(el('strong', '', r.lang), el('span', 'runtime-status', r.status), el('small', '', r.note));
      tbl.append(card);
    }
    body.append(tbl);
  }
  if (!dlg.open) dlg.showModal();
}

function appendConsole(lines, isCmd = false) {
  const out = $('#console-output');
  if (!out) return;
  for (const text of lines) {
    const row = el('div', isCmd ? 'con-cmd' : 'con-line', text);
    out.append(row);
  }
  while (out.childNodes.length > 250) out.firstChild.remove();
  out.scrollTop = out.scrollHeight;
}

async function execConsole(raw) {
  if (!raw.trim()) return;
  cmdHistory.push(raw);
  if (cmdHistory.length > 50) cmdHistory.shift();
  histIdx = cmdHistory.length;
  appendConsole([`workspace> ${raw}`], true);
  const res = await runConsoleCommand(raw, {
    docs: latestState.docs,
    active: latestState.active,
    createTab: name => document.dispatchEvent(new CustomEvent('nova:new-file', { detail: { name } })),
    selectTab: id => document.dispatchEvent(new CustomEvent('nova:select', { detail: id })),
    openPreview,
    gitInspect: async () => (await import('./local-git.mjs')).inspect(),
  });
  if (res.clear) $('#console-output')?.replaceChildren();
  else appendConsole(res.lines, false);
}

function syncDockVisibility(panel) {
  activePanel = panel;
  const msg = $('#output-message');
  const prob = $('#problems-live');
  const con = $('#console-live');
  if (prob) prob.hidden = panel !== 'problems';
  if (con) con.hidden = panel !== 'terminal';
  if (msg) msg.hidden = panel === 'problems' || panel === 'terminal';
  if (panel === 'problems') renderProblems();
}

function enhanceRunPane() {
  const runHost = $('#run-actions');
  if (!runHost || runHost.dataset.ready) return;
  runHost.dataset.ready = '1';
  const btnPrev = el('button', 'compare-button', '▶  Preview / Analyze active file');
  btnPrev.type = 'button';
  btnPrev.onclick = openPreview;
  const btnDiag = el('button', 'inline-stage', '✓  Run static diagnostics');
  btnDiag.type = 'button';
  btnDiag.onclick = () => {
    document.querySelector('[data-panel="problems"]')?.click();
    renderProblems();
    if (!window.matchMedia('(min-width:690px) and (orientation: landscape)').matches) openPreview();
  };
  runHost.append(btnPrev, btnDiag);
}

function openAbout() {
  const dlg = $('#about-dialog');
  if (dlg && !dlg.open) dlg.showModal();
}

function renameActive() {
  const doc = currentDoc();
  if (!doc) return;
  const next = prompt('Rename active tab to:', doc.name);
  if (!next || !next.trim()) return;
  const safe = next.trim().replace(/[\\/\x00-\x1f]/g, '_').slice(0, 120);
  if (safe && safe !== '.' && safe !== '..') {
    document.dispatchEvent(new CustomEvent('nova:rename', { detail: { id: doc.id, name: safe } }));
  }
}

document.addEventListener('nova:state', e => {
  latestState = e.detail;
  scheduleDiagnostics();
});

document.addEventListener('nova:panel-changed', e => syncDockVisibility(e.detail));
document.addEventListener('nova:open-preview', openPreview);
document.addEventListener('nova:open-about', openAbout);
document.addEventListener('nova:rename-active', renameActive);

// Wire console UI
const conForm = $('#console-form');
const conInput = $('#console-input');
if (conForm && conInput) {
  appendConsole(['Astra Codex Workspace Console · offline local commands (no OS PTY shell). Type "help".']);
  conForm.addEventListener('submit', e => {
    e.preventDefault();
    const v = conInput.value;
    conInput.value = '';
    void execConsole(v);
  });
  conInput.addEventListener('keydown', e => {
    if (e.key === 'ArrowUp' && cmdHistory.length) {
      e.preventDefault();
      histIdx = Math.max(0, histIdx - 1);
      conInput.value = cmdHistory[histIdx] || '';
    } else if (e.key === 'ArrowDown') {
      e.preventDefault();
      histIdx = Math.min(cmdHistory.length, histIdx + 1);
      conInput.value = cmdHistory[histIdx] || '';
    }
  });
}

// Wire buttons & dialogs
$('#preview-close')?.addEventListener('click', () => { releasePreviewUrl(); $('#preview-dialog')?.close(); });
$('#preview-dialog')?.addEventListener('close', releasePreviewUrl);
$('#preview-header-btn')?.addEventListener('click', openPreview);
$('#about-close')?.addEventListener('click', () => $('#about-dialog')?.close());
$('#brand-home')?.addEventListener('click', openAbout);
$('#mobile-preview')?.addEventListener('click', openPreview);
$('#mobile-diag')?.addEventListener('click', () => {
  document.querySelector('[data-panel="problems"]')?.click();
  openPreview();
});
$('#mobile-rename')?.addEventListener('click', renameActive);

// Panel tab listeners (in case desktop.mjs didn't emit custom event yet)
document.querySelectorAll('[data-panel]').forEach(b => {
  b.addEventListener('click', () => syncDockVisibility(b.dataset.panel));
});

// Close top-most dialog cleanly on Android back button
window.astraHandleBack = () => {
  const openDialogs = [...document.querySelectorAll('dialog[open]')];
  if (openDialogs.length) {
    const top = openDialogs[openDialogs.length - 1];
    if (top.id === 'preview-dialog') releasePreviewUrl();
    top.close();
    return true;
  }
  return false;
};

enhanceRunPane();
syncDockVisibility(activePanel);
document.dispatchEvent(new Event('nova:request-state'));
