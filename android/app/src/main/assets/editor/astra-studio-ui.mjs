/* Astra Codex Studio UI Controller — Wires all 12 exclusive tools, Extension Details, Folding & Mobile Quick Keys */

import {
  STUDENT_LABS, RUNTIME_INVENTORY, LEARNING_LIBRARY, PROJECT_TEMPLATES,
  BENCHMARK_SUITES, DEFAULT_QUICK_KEYS, sanitizeQuickKeys,
  createNotebook, addNotebookCell, moveNotebookCell, deleteNotebookCell,
  exportIpynb, importIpynb, buildAssignmentReport, explainError,
  parseTableForStudio, computeCsvStats, buildSvgBarChart, buildSvgLineChart,
  computeFoldRanges,
} from './astra-studio.mjs';
import {
  runPythonOffline, runSqlOffline, transpileTypeScriptOffline, runJsSandboxed,
} from './runtime-runner.mjs';
import { extOf, detectLanguage, sanitizeRelPath } from './ide-state.mjs';
import { computeCompactDiff } from './ai-agent.mjs';

const LS_NB = 'astra-codex-notebook-v1';
const LS_ASSIGN = 'astra-codex-assignments-v1';
const LS_LAB_DONE = 'astra-codex-student-labs-v1';
const LS_QKEYS = 'astra-codex-qkeys-v1';

const el = (tag, cls, text) => {
  const n = document.createElement(tag);
  if (cls) n.className = cls;
  if (text !== undefined) n.textContent = text;
  return n;
};

const safeParseSvg = (svgString) => {
  try {
    const doc = new DOMParser().parseFromString(svgString, 'image/svg+xml');
    const root = doc.documentElement;
    if (root && root.tagName.toLowerCase() === 'svg') return document.importNode(root, true);
  } catch {}
  return el('div', 'muted-small', 'SVG chart preview unavailable.');
};

const STUDIO_TABS = [
  ['lab', 'Student Lab'],
  ['runtimes', 'Runtimes'],
  ['notebook', 'Notebook'],
  ['assign', 'Assignments'],
  ['errors', 'Error Guide'],
  ['checkpoints', 'Checkpoints'],
  ['quickkeys', 'Quick Keys'],
  ['templates', 'Templates'],
  ['library', 'Library'],
  ['bench', 'Benchmarks'],
  ['data', 'Data Studio'],
  ['ai', 'AI Agent'],
];

export function loadQuickKeys() {
  try {
    const raw = JSON.parse(localStorage.getItem(LS_QKEYS) || 'null');
    return sanitizeQuickKeys(raw);
  } catch {
    return DEFAULT_QUICK_KEYS.map(k => ({ ...k }));
  }
}

export function saveQuickKeys(list) {
  const clean = sanitizeQuickKeys(list);
  try { localStorage.setItem(LS_QKEYS, JSON.stringify(clean)); } catch {}
  return clean;
}

export function renderMobileKeybar(container, keys, { onInsert, onCmd }) {
  if (!container) return;
  container.replaceChildren();
  for (const k of keys) {
    if (!k.enabled) continue;
    const b = el('button', '', k.label);
    b.type = 'button';
    b.onclick = () => {
      if (k.cmd) onCmd(k.cmd);
      else onInsert(k.insert || '');
    };
    container.append(b);
  }
  const gear = el('button', 'qk-edit', '⚙');
  gear.type = 'button';
  gear.title = 'Customize Mobile Quick Keys';
  gear.setAttribute('aria-label', 'Customize Mobile Quick Keys');
  gear.onclick = () => onCmd('studio-quickkeys');
  container.append(gear);
}

export function createStudioController(ctx) {
  // ctx provides: getState, activeFile, createFiles, openTab, mutateFileText, execCmd,
  // logOutput, switchPanel, setStatus, downloadOrSaveText, openAiSettings, prefillAi,
  // jumpToLine, getLabCheckpoints, restoreCheckpoint, saveCheckpoint, refreshKeybar
  let notebook = (() => {
    try {
      const saved = JSON.parse(localStorage.getItem(LS_NB) || 'null');
      if (saved && Array.isArray(saved.cells)) return saved;
    } catch {}
    return createNotebook();
  })();
  let assignments = (() => {
    try {
      const saved = JSON.parse(localStorage.getItem(LS_ASSIGN) || 'null');
      if (Array.isArray(saved)) return saved;
    } catch {}
    return [];
  })();
  let labDone = (() => {
    try { return JSON.parse(localStorage.getItem(LS_LAB_DONE) || '{}') || {}; } catch { return {}; }
  })();
  let benchResults = [];
  let activeTab = 'lab';
  let lastSvg = '';

  const saveNb = () => { try { localStorage.setItem(LS_NB, JSON.stringify(notebook)); } catch {} };
  const saveAssign = () => { try { localStorage.setItem(LS_ASSIGN, JSON.stringify(assignments)); } catch {} };
  const saveLabDone = () => { try { localStorage.setItem(LS_LAB_DONE, JSON.stringify(labDone)); } catch {} };

  async function runSnippet(lang, code) {
    const files = ctx.getState().files || [];
    if (lang === 'python') {
      const r = await runPythonOffline(code, files);
      return { ok: r.ok, stdout: r.stdout || '', stderr: r.stderr || '', elapsedMs: r.elapsedMs, exitCode: r.exitCode };
    }
    if (lang === 'typescript') {
      const tr = await transpileTypeScriptOffline('cell.ts', code);
      if (!tr.ok) {
        const msg = (tr.diagnostics || []).map(d => `[${d.code}] Ln ${d.line}: ${d.message}`).join('\n');
        return { ok: false, stdout: '', stderr: msg || 'TS compile failed', elapsedMs: tr.elapsedMs, exitCode: 1 };
      }
      const r = await runJsSandboxed(tr.outputText);
      return { ok: r.ok, stdout: r.stdout || '', stderr: r.stderr || '', elapsedMs: tr.elapsedMs + r.elapsedMs, exitCode: r.exitCode };
    }
    if (lang === 'sql') {
      const r = await runSqlOffline(code, { fresh: true });
      if (!r.ok) return { ok: false, stdout: '', stderr: r.error || 'SQL error', elapsedMs: r.elapsedMs || 0, exitCode: 1 };
      const lines = [];
      for (const res of (r.results || [])) {
        lines.push((res.columns || []).join(' | '));
        for (const row of (res.values || []).slice(0, 20)) lines.push(row.map(v => v === null ? 'NULL' : String(v)).join(' | '));
      }
      return { ok: true, stdout: lines.join('\n') || `${r.rowsModified || 0} row(s) affected`, stderr: '', elapsedMs: r.elapsedMs, exitCode: 0 };
    }
    const r = await runJsSandboxed(code);
    return { ok: r.ok, stdout: r.stdout || '', stderr: r.stderr || '', elapsedMs: r.elapsedMs, exitCode: r.exitCode };
  }

  function renderStudioBody(body) {
    body.replaceChildren();
    const st = ctx.getState();

    if (activeTab === 'lab') {
      body.append(el('p', 'muted-small', 'Guided hands-on labs tailored for mobile CS/AI/Data students. Progress saves offline.'));
      for (const lab of STUDENT_LABS) {
        const card = el('div', 'info-card studio-card');
        const head = el('div', 'row-between');
        head.append(el('strong', '', `${lab.track} — ${lab.title}`), el('span', 'ext-badge-status st-diag', lab.difficulty));
        const meta = el('small', '', `Runtime: ${lab.runtime} · Files: ${lab.files.map(f => f.path).join(', ')}`);
        const ol = el('div', 'studio-steps');
        lab.steps.forEach((stepText, idx) => {
          const key = `${lab.id}:${idx}`;
          const lbl = el('label', 'toggle-row studio-step-row');
          const cb = document.createElement('input');
          cb.type = 'checkbox';
          cb.checked = !!labDone[key];
          cb.onchange = () => { labDone[key] = cb.checked; saveLabDone(); };
          lbl.append(el('span', '', `${idx + 1}. ${stepText}`), cb);
          ol.append(lbl);
        });
        const btn = el('button', 'btn-blue', 'Open Lab Files in Workspace');
        btn.type = 'button';
        btn.onclick = () => {
          ctx.createFiles(lab.files);
          document.getElementById('dlg-studio')?.close();
          ctx.setStatus(`Opened Student Lab: ${lab.title}`);
        };
        card.append(head, meta, ol, btn);
        body.append(card);
      }
      return;
    }

    if (activeTab === 'runtimes') {
      const wsBytes = new TextEncoder().encode(JSON.stringify(st.files || [])).length;
      body.append(el('p', 'muted-small', `Honest offline runtime inventory · Workspace text in memory: ${(wsBytes / 1024).toFixed(1)} KiB · 0 native .so libraries.`));
      for (const rt of RUNTIME_INVENTORY) {
        const card = el('div', 'info-card studio-card');
        const row = el('div', 'row-between');
        row.append(
          el('strong', '', `${rt.name} (${rt.version})`),
          el('span', rt.status === 'installed' ? 'ext-badge-status st-ready' : 'ext-badge-status st-req', rt.status === 'installed' ? 'BUNDLED' : 'NOT BUNDLED')
        );
        card.append(row, el('small', '', `Mode: ${rt.mode} · License: ${rt.license}`), el('small', '', rt.caveat));
        if (rt.testExt && rt.testExt !== 'html') {
          const resEl = el('div', 'muted-small', '');
          const btn = el('button', 'pill-action', `Run Live Self-Test (.${rt.testExt})`);
          btn.type = 'button';
          btn.onclick = async () => {
            resEl.textContent = 'Running real test...';
            const r = rt.testExt === 'py' ? await runSnippet('python', 'import statistics; print("OK", statistics.mean([2,4,6]))')
              : rt.testExt === 'ts' ? await runSnippet('typescript', 'const ok: string = "OK"; console.log(ok);')
              : rt.testExt === 'sql' ? await runSnippet('sql', 'SELECT "OK" AS status, 2+2 AS calc;')
              : await runSnippet('javascript', 'console.log("OK", 2 + 2);');
            resEl.textContent = r.ok ? `PASS (${r.elapsedMs} ms): ${(r.stdout || '').trim()}` : `FAIL: ${r.stderr}`;
          };
          card.append(btn, resEl);
        }
        body.append(card);
      }
      return;
    }

    if (activeTab === 'notebook') {
      const bar = el('div', 'row-gap studio-toolbar');
      const addPy = el('button', 'pill-action', '+ Python');
      const addTs = el('button', 'pill-action', '+ TS');
      const addSql = el('button', 'pill-action', '+ SQL');
      const addJs = el('button', 'pill-action', '+ JS');
      const addMd = el('button', 'pill-action', '+ Note');
      const runAll = el('button', 'btn-blue', 'Run All');
      const expBtn = el('button', 'pill-action', 'Export .ipynb');
      const impBtn = el('button', 'pill-action', 'Import .ipynb');
      addPy.type = addTs.type = addSql.type = addJs.type = addMd.type = runAll.type = expBtn.type = impBtn.type = 'button';
      addPy.onclick = () => { notebook = addNotebookCell(notebook, 'python', 'print("Hello cell")'); saveNb(); renderStudioBody(body); };
      addTs.onclick = () => { notebook = addNotebookCell(notebook, 'typescript', 'const x: number = 42;\nconsole.log(x);'); saveNb(); renderStudioBody(body); };
      addSql.onclick = () => { notebook = addNotebookCell(notebook, 'sql', 'SELECT 1 + 1 AS sum;'); saveNb(); renderStudioBody(body); };
      addJs.onclick = () => { notebook = addNotebookCell(notebook, 'javascript', 'console.log("JS cell");'); saveNb(); renderStudioBody(body); };
      addMd.onclick = () => { notebook = addNotebookCell(notebook, 'markdown', '## Study Note\nWrite notes here.'); saveNb(); renderStudioBody(body); };
      runAll.onclick = async () => {
        for (const c of notebook.cells) {
          if (c.kind === 'markdown') continue;
          const r = await runSnippet(c.kind, c.source);
          c.output = r.stdout; c.error = r.stderr; c.elapsedMs = r.elapsedMs; c.exitCode = r.exitCode;
        }
        saveNb(); renderStudioBody(body);
        ctx.setStatus('Notebook Run All complete.');
      };
      expBtn.onclick = () => {
        ctx.downloadOrSaveText('nb-export', 'astra-notebook.ipynb', exportIpynb(notebook), 'application/json');
        ctx.setStatus('Exported .ipynb notebook (nbformat 4.5).');
      };
      const fileInp = document.createElement('input');
      fileInp.type = 'file';
      fileInp.accept = '.ipynb,.json';
      fileInp.hidden = true;
      fileInp.onchange = async (e) => {
        const f = e.target.files?.[0];
        if (!f) return;
        try {
          notebook = importIpynb(await f.text());
          saveNb(); renderStudioBody(body);
          ctx.setStatus(`Imported ${f.name} (${notebook.cells.length} cells).`);
        } catch (err) { ctx.setStatus(`Import failed: ${err.message}`); }
      };
      impBtn.onclick = () => fileInp.click();
      bar.append(addPy, addTs, addSql, addJs, addMd, runAll, expBtn, impBtn, fileInp);
      body.append(bar, el('small', 'muted-small', 'Runs offline on MicroPython v1.24.1, TypeScript 5.8.3, SQLite 3 & JS Sandbox (not full CPython/Jupyter kernel).'));

      for (const cell of notebook.cells) {
        const card = el('div', 'info-card studio-card');
        const head = el('div', 'row-between');
        head.append(el('strong', '', `${cell.kind.toUpperCase()} CELL`));
        const ctrl = el('div', 'row-gap');
        if (cell.kind !== 'markdown') {
          const rBtn = el('button', 'btn-blue', 'Run');
          rBtn.type = 'button';
          rBtn.onclick = async () => {
            const r = await runSnippet(cell.kind, cell.source);
            cell.output = r.stdout; cell.error = r.stderr; cell.elapsedMs = r.elapsedMs; cell.exitCode = r.exitCode;
            saveNb(); renderStudioBody(body);
          };
          ctrl.append(rBtn);
        }
        const up = el('button', 'pill-action', '↑');
        const dn = el('button', 'pill-action', '↓');
        const rm = el('button', 'pill-action', '×');
        up.type = dn.type = rm.type = 'button';
        up.onclick = () => { notebook = moveNotebookCell(notebook, cell.id, -1); saveNb(); renderStudioBody(body); };
        dn.onclick = () => { notebook = moveNotebookCell(notebook, cell.id, 1); saveNb(); renderStudioBody(body); };
        rm.onclick = () => { notebook = deleteNotebookCell(notebook, cell.id); saveNb(); renderStudioBody(body); };
        ctrl.append(up, dn, rm);
        head.append(ctrl);

        const ta = document.createElement('textarea');
        ta.className = 'field studio-code-ta';
        ta.rows = Math.min(8, Math.max(2, String(cell.source).split('\n').length));
        ta.value = cell.source;
        ta.oninput = () => { cell.source = ta.value; saveNb(); };
        card.append(head, ta);
        if (cell.output || cell.error || cell.exitCode !== null) {
          const out = el('pre', 'studio-cell-out', `${cell.output || ''}${cell.error ? '\n[stderr]\n' + cell.error : ''}\n[exit ${cell.exitCode ?? '—'} · ${cell.elapsedMs || 0} ms]`.trim());
          card.append(out);
        }
        body.append(card);
      }
      return;
    }

    if (activeTab === 'assign') {
      const form = el('div', 'row-gap studio-toolbar');
      const titleInp = el('input', 'field');
      titleInp.placeholder = 'Assignment title (e.g. Lab 3 Recursion)...';
      const addBtn = el('button', 'btn-blue', 'Create Task');
      addBtn.type = 'button';
      addBtn.onclick = () => {
        const t = titleInp.value.trim();
        if (!t) return;
        const slug = t.toLowerCase().replace(/[^a-z0-9]+/g, '_').replace(/^_|_$/g, '') || 'task';
        const af = ctx.activeFile();
        const filePath = af ? af.path : `assignments/${slug}/main.py`;
        if (!af) ctx.createFiles([{ path: filePath, text: `# ${t}\nprint("Solution ready")\n` }]);
        assignments.unshift({ id: `as-${Date.now()}`, title: t, filePath, notes: '', status: 'in-progress', lastOutput: '', exitCode: null, elapsedMs: 0, runAt: '' });
        saveAssign(); renderStudioBody(body);
      };
      form.append(titleInp, addBtn);
      body.append(form, el('small', 'muted-small', 'Runs your real file to capture authentic stdout/stderr, then exports a Markdown or HTML report.'));

      if (!assignments.length) body.append(el('p', 'muted-small', 'No assignments created yet.'));
      for (const a of assignments) {
        const card = el('div', 'info-card studio-card');
        const head = el('div', 'row-between');
        head.append(el('strong', '', a.title), el('span', a.exitCode === 0 ? 'ext-badge-status st-ready' : 'ext-badge-status st-diag', a.status.toUpperCase()));
        const notes = document.createElement('textarea');
        notes.className = 'field';
        notes.rows = 2;
        notes.placeholder = 'Add explanation / observations...';
        notes.value = a.notes || '';
        notes.oninput = () => { a.notes = notes.value; saveAssign(); };

        const acts = el('div', 'row-gap');
        const runBtn = el('button', 'btn-blue', 'Capture Real Run');
        const mdBtn = el('button', 'pill-action', 'Export MD');
        const htmlBtn = el('button', 'pill-action', 'Export HTML');
        const delBtn = el('button', 'pill-action', 'Delete');
        runBtn.type = mdBtn.type = htmlBtn.type = delBtn.type = 'button';
        runBtn.onclick = async () => {
          const target = st.files.find(f => f.path === a.filePath) || ctx.activeFile();
          if (!target) { ctx.setStatus('File not found in workspace.'); return; }
          const ext = extOf(target.name);
          const lang = ext === 'py' ? 'python' : (ext === 'ts' || ext === 'tsx') ? 'typescript' : ext === 'sql' ? 'sql' : 'javascript';
          const r = await runSnippet(lang, target.text);
          a.lastOutput = (r.stdout + (r.stderr ? '\n[stderr]\n' + r.stderr : '')).trim() || '(no output)';
          a.exitCode = r.exitCode; a.elapsedMs = r.elapsedMs; a.runAt = new Date().toISOString();
          a.status = r.ok ? 'captured' : 'error';
          saveAssign(); renderStudioBody(body);
        };
        mdBtn.onclick = () => ctx.downloadOrSaveText('assign-md', `${a.title.replace(/\W+/g, '_')}.md`, buildAssignmentReport(a, 'markdown'), 'text/markdown');
        htmlBtn.onclick = () => ctx.downloadOrSaveText('assign-html', `${a.title.replace(/\W+/g, '_')}.html`, buildAssignmentReport(a, 'html'), 'text/html');
        delBtn.onclick = () => { assignments = assignments.filter(x => x.id !== a.id); saveAssign(); renderStudioBody(body); };
        acts.append(runBtn, mdBtn, htmlBtn, delBtn);
        card.append(el('small', '', `File: ${a.filePath}`), head, notes, acts);
        if (a.lastOutput) card.append(el('pre', 'studio-cell-out', `${a.lastOutput}\n[exit ${a.exitCode} · ${a.elapsedMs} ms]`));
        body.append(card);
      }
      return;
    }

    if (activeTab === 'errors') {
      const inp = document.createElement('textarea');
      inp.className = 'field studio-code-ta';
      inp.rows = 3;
      const lastErr = (st.outputRaw || '').split('\n').filter(l => /error|exception|traceback|TS\d{4}|no such table/i.test(l)).slice(-4).join('\n');
      inp.value = lastErr || (st.lastDiagnostics?.[0]?.message || '');
      inp.placeholder = 'Paste an error message (Python, TypeScript, SQLite, JS, JSON, HTML)...';
      const out = el('div', 'info-card studio-card');
      const analyze = () => {
        const exp = explainError(inp.value, ctx.activeFile()?.name || '');
        out.replaceChildren(
          el('strong', '', `${exp.title} (${exp.source})`),
          el('small', '', `Cause: ${exp.cause}`),
          el('small', '', `Suggested Fix: ${exp.fix}`),
        );
      };
      const row = el('div', 'row-gap');
      const goBtn = el('button', 'btn-blue', 'Explain Offline');
      const aiBtn = el('button', 'pill-action', 'Ask AI (No Auto-Send)');
      goBtn.type = aiBtn.type = 'button';
      goBtn.onclick = analyze;
      aiBtn.onclick = () => {
        document.getElementById('dlg-studio')?.close();
        ctx.prefillAi(`Explain and fix this error:\n${inp.value}`);
      };
      row.append(goBtn, aiBtn);
      body.append(el('p', 'muted-small', 'Offline deterministic error rules — zero internet needed. Optional Ask AI button only prefills your prompt.'), inp, row, out);
      if (inp.value) analyze();
      return;
    }

    if (activeTab === 'checkpoints') {
      const bar = el('div', 'row-gap studio-toolbar');
      const labelInp = el('input', 'field');
      labelInp.placeholder = 'Snapshot label...';
      const snapBtn = el('button', 'btn-blue', 'Save Snapshot');
      snapBtn.type = 'button';
      snapBtn.onclick = () => { ctx.saveCheckpoint(labelInp.value.trim() || `Snapshot ${new Date().toLocaleTimeString()}`); labelInp.value = ''; renderStudioBody(body); };
      bar.append(labelInp, snapBtn);
      body.append(bar);
      const list = ctx.getLabCheckpoints();
      if (!list.length) { body.append(el('p', 'muted-small', 'No snapshots yet.')); return; }
      for (const cp of list) {
        const card = el('div', 'info-card studio-card');
        const head = el('div', 'row-between');
        head.append(el('strong', '', cp.label || 'Checkpoint'), el('small', '', new Date(cp.ts || Date.now()).toLocaleString()));
        const diffBox = el('pre', 'ai-diff-pre');
        diffBox.hidden = true;
        const acts = el('div', 'row-gap');
        const cmpBtn = el('button', 'pill-action', 'Compare Active');
        const resBtn = el('button', 'btn-blue', 'Restore');
        cmpBtn.type = resBtn.type = 'button';
        cmpBtn.onclick = () => {
          const af = ctx.activeFile();
          const savedFile = (cp.files || []).find(x => x.path === af?.path);
          if (!af || !savedFile) { diffBox.hidden = false; diffBox.textContent = 'Active file not found in this snapshot.'; return; }
          diffBox.replaceChildren(...computeCompactDiff(savedFile.text, af.text).map(l => el('span', l.kind === 'add' ? 'diff-add' : l.kind === 'del' ? 'diff-del' : 'diff-ctx', l.text)));
          diffBox.hidden = false;
        };
        resBtn.onclick = async () => {
          const ok = window.astraConfirm ? await window.astraConfirm(`Restore snapshot "${cp.label}"? Unsaved edits will be replaced.`, 'Restore Snapshot', 'Restore') : true;
          if (!ok) return;
          ctx.restoreCheckpoint(cp);
          document.getElementById('dlg-studio')?.close();
        };
        acts.append(cmpBtn, resBtn);
        card.append(head, acts, diffBox);
        body.append(card);
      }
      return;
    }

    if (activeTab === 'quickkeys') {
      let keys = loadQuickKeys();
      body.append(el('p', 'muted-small', 'Toggle or add custom keys shown on the mobile coding keyboard bar. Changes persist offline.'));
      const listEl = el('div', 'list-stack');
      const redraw = () => {
        listEl.replaceChildren();
        keys.forEach((k, idx) => {
          const row = el('div', 'info-card row-between');
          const left = el('label', 'row-gap');
          const cb = document.createElement('input');
          cb.type = 'checkbox';
          cb.checked = !!k.enabled;
          cb.onchange = () => { k.enabled = cb.checked; saveQuickKeys(keys); ctx.refreshKeybar(); };
          left.append(cb, el('strong', '', k.label), el('small', '', k.cmd ? `(cmd: ${k.cmd})` : `(insert: ${JSON.stringify(k.insert)})`));
          const rm = el('button', 'pill-action', '×');
          rm.type = 'button';
          rm.onclick = () => { keys = keys.filter((_, i) => i !== idx); saveQuickKeys(keys); ctx.refreshKeybar(); redraw(); };
          row.append(left, rm);
          listEl.append(row);
        });
      };
      redraw();
      const addRow = el('div', 'row-gap studio-toolbar');
      const lbl = el('input', 'field'); lbl.placeholder = 'Label (e.g. def)';
      const ins = el('input', 'field'); ins.placeholder = 'Insert text (e.g. def f():)';
      const addBtn = el('button', 'btn-blue', 'Add Key'); addBtn.type = 'button';
      addBtn.onclick = () => {
        if (!lbl.value.trim()) return;
        keys.push({ id: `u-${Date.now()}`, label: lbl.value.trim(), insert: ins.value, enabled: true });
        keys = saveQuickKeys(keys); ctx.refreshKeybar(); lbl.value = ''; ins.value = ''; redraw();
      };
      const resetBtn = el('button', 'pill-action', 'Reset'); resetBtn.type = 'button';
      resetBtn.onclick = () => { keys = saveQuickKeys(DEFAULT_QUICK_KEYS); ctx.refreshKeybar(); redraw(); };
      addRow.append(lbl, ins, addBtn, resetBtn);
      body.append(addRow, listEl);
      return;
    }

    if (activeTab === 'templates') {
      body.append(el('p', 'muted-small', 'Multi-file runnable starter projects added safely into your workspace.'));
      for (const tpl of PROJECT_TEMPLATES) {
        const card = el('div', 'info-card studio-card');
        const head = el('div', 'row-between');
        head.append(el('strong', '', tpl.name), el('span', 'ext-badge-status st-ready', tpl.tag));
        const btn = el('button', 'btn-blue', `Create in templates/${tpl.id.replace('tpl-', '')}/`);
        btn.type = 'button';
        btn.onclick = () => {
          const prefix = `templates/${tpl.id.replace('tpl-', '')}`;
          ctx.createFiles(tpl.files.map(f => ({ path: `${prefix}/${f.path}`, text: f.text })));
          document.getElementById('dlg-studio')?.close();
          ctx.setStatus(`Created template: ${tpl.name}`);
        };
        card.append(head, el('small', '', tpl.desc), btn);
        body.append(card);
      }
      return;
    }

    if (activeTab === 'library') {
      const search = el('input', 'field');
      search.type = 'search';
      search.placeholder = 'Search offline reference (Python, TS, SQL, HTML, CSS, Git)...';
      const host = el('div', 'list-stack');
      const draw = () => {
        const q = search.value.trim().toLowerCase();
        host.replaceChildren();
        for (const item of LEARNING_LIBRARY) {
          if (q && !(item.cat + item.title + item.summary + item.code).toLowerCase().includes(q)) continue;
          const card = el('div', 'info-card studio-card');
          card.append(el('strong', '', `${item.cat} — ${item.title}`), el('small', '', item.summary), el('pre', 'studio-cell-out', item.code));
          const ins = el('button', 'pill-action', 'Insert Example into Editor');
          ins.type = 'button';
          ins.onclick = () => {
            const f = ctx.activeFile();
            if (!f) { ctx.setStatus('Open a file first.'); return; }
            ctx.mutateFileText(f, f.text + (f.text.endsWith('\n') ? '' : '\n') + item.code);
            document.getElementById('dlg-studio')?.close();
            ctx.setStatus(`Inserted example: ${item.title}`);
          };
          card.append(ins);
          host.append(card);
        }
      };
      search.oninput = draw;
      draw();
      body.append(search, host);
      return;
    }

    if (activeTab === 'bench') {
      const runBtn = el('button', 'btn-blue', 'Run All Offline Benchmarks');
      runBtn.type = 'button';
      const resBox = el('div', 'list-stack');
      const renderBench = () => {
        resBox.replaceChildren();
        if (!benchResults.length) { resBox.append(el('p', 'muted-small', 'Tap Run to measure real wall-clock execution time across MicroPython, TypeScript 5.8.3, SQLite 3 & JS Sandbox.')); return; }
        const chart = buildSvgBarChart(benchResults.map(r => r.lang.slice(0, 6)), benchResults.map(r => r.elapsedMs), 'Execution Time (ms — lower is faster)');
        resBox.append(safeParseSvg(chart));
        for (const r of benchResults) {
          resBox.append(el('div', 'info-card', `${r.name} · ${r.ok ? 'PASS' : 'ERR'} · ${r.elapsedMs} ms · output: ${r.output.trim().slice(0, 60)}`));
        }
      };
      runBtn.onclick = async () => {
        runBtn.disabled = true; runBtn.textContent = 'Benchmarking...';
        benchResults = [];
        for (const b of BENCHMARK_SUITES) {
          const r = await runSnippet(b.lang, b.code);
          benchResults.push({ name: b.name, lang: b.lang, ok: r.ok, elapsedMs: r.elapsedMs, output: r.stdout || r.stderr });
        }
        runBtn.disabled = false; runBtn.textContent = 'Run All Offline Benchmarks';
        renderBench();
      };
      body.append(runBtn, resBox);
      renderBench();
      return;
    }

    if (activeTab === 'data') {
      const csvFiles = (st.files || []).filter(f => ['csv', 'tsv'].includes(extOf(f.name)));
      const selFile = document.createElement('select'); selFile.className = 'field';
      const selCol = document.createElement('select'); selCol.className = 'field';
      const selChart = document.createElement('select'); selChart.className = 'field';
      ['bar', 'line'].forEach(t => { const o = el('option', '', `${t.toUpperCase()} Chart`); o.value = t; selChart.append(o); });
      const statsBox = el('div', 'info-card');
      const chartBox = el('div', 'studio-chart-box');

      const sampleOpt = el('option', '', '(built-in sample.csv)'); sampleOpt.value = '__sample__';
      selFile.append(sampleOpt);
      csvFiles.forEach(f => { const o = el('option', '', f.path); o.value = f.id; selFile.append(o); });

      const loadTable = () => {
        const chosen = csvFiles.find(f => f.id === selFile.value);
        const text = chosen ? chosen.text : 'month,revenue,units\nJan,1200,40\nFeb,1550,51\nMar,1380,45\nApr,1820,60\nMay,2100,68\nJun,1940,62\n';
        const tbl = parseTableForStudio(text, chosen ? extOf(chosen.name) : 'csv');
        selCol.replaceChildren(...tbl.numericCols.map(c => { const o = el('option', '', c); o.value = c; return o; }));
        const drawStats = () => {
          if (!tbl.numericCols.length) { statsBox.textContent = 'No numeric columns detected.'; chartBox.replaceChildren(); return; }
          const stats = computeCsvStats(tbl, selCol.value);
          statsBox.replaceChildren(
            el('strong', '', `Stats · ${stats.column} (n=${stats.count})`),
            el('small', '', `min=${stats.min} · max=${stats.max} · sum=${stats.sum} · mean=${stats.mean} · median=${stats.median} · mode=${stats.mode} · stdev=${stats.stdev} · Q1=${stats.q1} · Q3=${stats.q3}`)
          );
          const labels = tbl.rows.map((r, i) => String(r[0] || i + 1));
          lastSvg = selChart.value === 'line'
            ? buildSvgLineChart(labels, stats.values, `${stats.column} (line)`)
            : buildSvgBarChart(labels, stats.values, `${stats.column} (bar)`);
          chartBox.replaceChildren(safeParseSvg(lastSvg));
        };
        selCol.onchange = drawStats;
        selChart.onchange = drawStats;
        drawStats();
      };
      selFile.onchange = loadTable;
      const expSvg = el('button', 'pill-action', 'Export SVG'); expSvg.type = 'button';
      expSvg.onclick = () => { if (lastSvg) ctx.downloadOrSaveText('chart-svg', 'astra-chart.svg', lastSvg, 'image/svg+xml'); };
      const bar = el('div', 'row-gap studio-toolbar'); bar.append(selFile, selCol, selChart, expSvg);
      body.append(el('small', 'muted-small', 'Real pure-JS descriptive statistics & offline SVG charts (no pandas/matplotlib required).'), bar, statsBox, chartBox);
      loadTable();
      return;
    }

    if (activeTab === 'ai') {
      const cfg = st.aiConfig;
      const card = el('div', 'info-card studio-card');
      card.append(
        el('strong', '', cfg?.hasKey ? `Configured: ${cfg.provider.toUpperCase()} · ${cfg.model}` : 'Astra AI — Not Connected'),
        el('small', '', 'Consent-based Ask & Agent workflow using your own Keystore-encrypted API key. Zero background upload.'),
      );
      const acts = el('div', 'row-gap');
      const setup = el('button', 'btn-blue', 'Settings → AI Providers');
      const ask = el('button', 'pill-action', 'Open Ask Mode');
      const agent = el('button', 'pill-action', 'Open Agent (Diff Review)');
      setup.type = ask.type = agent.type = 'button';
      setup.onclick = () => { document.getElementById('dlg-studio')?.close(); ctx.openAiSettings(); };
      ask.onclick = () => { document.getElementById('dlg-studio')?.close(); ctx.execCmd('ai-ask'); };
      agent.onclick = () => { document.getElementById('dlg-studio')?.close(); ctx.execCmd('ai-agent'); };
      acts.append(setup, ask, agent);
      card.append(acts);
      body.append(card);
    }
  }

  function openStudio(tab = 'lab') {
    activeTab = tab || 'lab';
    const dlg = document.getElementById('dlg-studio');
    const tabBar = document.getElementById('studio-tabs');
    const body = document.getElementById('studio-body');
    if (!dlg || !tabBar || !body) return;
    const renderTabs = () => {
      tabBar.replaceChildren(...STUDIO_TABS.map(([id, label]) => {
        const b = el('button', `studio-tab${activeTab === id ? ' is-active' : ''}`, label);
        b.type = 'button';
        b.onclick = () => { activeTab = id; renderTabs(); renderStudioBody(body); };
        return b;
      }));
    };
    renderTabs();
    renderStudioBody(body);
    if (!dlg.open) dlg.showModal();
  }

  function openExtDetail(ext, st, { onInstallToggle, onEnableToggle, onRun }) {
    const dlg = document.getElementById('dlg-ext-detail');
    const body = document.getElementById('ext-detail-body');
    const title = document.getElementById('ext-detail-title');
    if (!dlg || !body || !title) return;
    title.textContent = `#${String(ext.num).padStart(2, '0')} · ${ext.name}`;
    const icon = document.createElement('img');
    icon.src = `design/icons/svg/${ext.icon}.svg`;
    icon.alt = '';
    icon.className = 'ext-detail-icon';
    const compatNote = ext.availability === 'diagnostic-only'
      ? 'Editor syntax/diagnostics only — native compiler is NOT bundled.'
      : ext.availability === 'requires-package'
        ? 'Snippet/guide ready; optional full CPython wheel (NumPy/pandas) is NOT bundled.'
        : ext.availability === 'requires-ai'
          ? 'Requires your own HTTPS API key in Settings → AI Providers.'
          : '100% functional offline inside Astra Codex.';
    const head = el('div', 'row-gap');
    const meta = el('div', '');
    meta.append(el('strong', '', ext.name), el('div', 'muted-small', `${ext.id} · v${ext.version} · ${ext.publisher}`));
    head.append(icon, meta);
    const info = el('div', 'info-card');
    info.append(
      el('small', '', `Category: ${ext.category}`),
      el('small', '', `Activation: ${(ext.activationEvents || []).join(', ')}`),
      el('small', '', `Permissions: ${(ext.permissions || []).join(', ')}`),
      el('small', '', `Compatibility: ${compatNote}`),
      el('small', '', `State: ${st.installed ? (st.enabled ? 'Installed & Enabled' : 'Installed (Disabled)') : 'Not Installed'}`),
      el('small', '', 'Test Evidence: Verified individually in astra-studio.test.mjs (Astra-native offline catalog).'),
    );
    const acts = el('div', 'row-gap');
    const instBtn = el('button', 'pill-action', st.installed ? 'Uninstall' : 'Install');
    instBtn.type = 'button';
    instBtn.onclick = () => { onInstallToggle(); dlg.close(); };
    acts.append(instBtn);
    if (st.installed) {
      const togBtn = el('button', 'pill-action', st.enabled ? 'Disable' : 'Enable');
      togBtn.type = 'button';
      togBtn.onclick = () => { onEnableToggle(); dlg.close(); };
      acts.append(togBtn);
      if (st.enabled) {
        const runBtn = el('button', 'btn-blue', 'Run Extension');
        runBtn.type = 'button';
        runBtn.onclick = () => { dlg.close(); onRun(); };
        acts.append(runBtn);
      }
    }
    body.replaceChildren(head, el('p', 'ext-desc', ext.desc), info, acts);
    dlg.showModal();
  }

  function openFoldNavigator() {
    const dlg = document.getElementById('dlg-fold');
    const body = document.getElementById('fold-body');
    const f = ctx.activeFile();
    if (!dlg || !body) return;
    body.replaceChildren();
    if (!f) { body.append(el('p', 'muted-small', 'Open a file to inspect foldable blocks.')); dlg.showModal(); return; }
    const ranges = computeFoldRanges(f.text, f.name);
    body.append(el('p', 'muted-small', `${f.path} (${detectLanguage(f.name)}) · ${ranges.length} foldable region(s). Source text is preserved safely.`));
    if (!ranges.length) body.append(el('p', 'muted-small', 'No foldable blocks detected.'));
    for (const r of ranges) {
      const det = document.createElement('details');
      det.className = 'info-card fold-item';
      const sum = document.createElement('summary');
      sum.textContent = `Lines ${r.startLine}–${r.endLine}: ${r.label}`;
      const snippet = f.text.split('\n').slice(r.startLine - 1, r.endLine).join('\n');
      const pre = el('pre', 'studio-cell-out', snippet);
      const jump = el('button', 'pill-action', `Jump to Ln ${r.startLine}`);
      jump.type = 'button';
      jump.onclick = () => { dlg.close(); ctx.jumpToLine(f.id, r.startLine, 1); };
      det.append(sum, pre, jump);
      body.append(det);
    }
    dlg.showModal();
  }

  return { openStudio, openExtDetail, openFoldNavigator };
}
