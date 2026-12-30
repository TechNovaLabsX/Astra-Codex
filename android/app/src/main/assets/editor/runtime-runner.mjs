let pyWorker = null;
let sqlWorker = null;
let tsWorker = null;
let jsFrame = null;
let activeCancel = null;

export function cancelActiveRun() {
  if (activeCancel) {
    const fn = activeCancel;
    activeCancel = null;
    fn();
    return true;
  }
  return false;
}

export function runPythonOffline(code, workspaceFiles = [], { stdin = '', onStdout, onStderr, timeoutMs = 10000 } = {}) {
  cancelActiveRun();
  return new Promise((resolve) => {
    let settled = false;
    const finish = (payload) => {
      if (settled) return;
      settled = true;
      clearTimeout(timer);
      activeCancel = null;
      resolve(payload);
    };
    const killWorker = (reason) => {
      if (pyWorker) { pyWorker.terminate(); pyWorker = null; }
      finish({ ok: false, exitCode: -1, runtime: 'MicroPython v1.24.1', stdout: '', stderr: reason, elapsedMs: 0 });
    };
    try {
      if (!pyWorker) pyWorker = new Worker('runtimes/py-worker.mjs', { type: 'module' });
    } catch (e) {
      finish({ ok: false, exitCode: 1, runtime: 'MicroPython v1.24.1', stdout: '', stderr: `Worker unavailable: ${e?.message || e}`, elapsedMs: 0 });
      return;
    }
    const timer = setTimeout(() => killWorker(`Execution timed out after ${timeoutMs / 1000}s and was stopped.`), timeoutMs);
    activeCancel = () => killWorker('Execution cancelled by user.');

    pyWorker.onmessage = (ev) => {
      const m = ev.data || {};
      if (m.type === 'stdout') onStdout?.(m.text);
      else if (m.type === 'stderr') onStderr?.(m.text);
      else if (m.type === 'done') {
        finish({
          ok: m.exitCode === 0,
          exitCode: m.exitCode,
          runtime: 'MicroPython v1.24.1 (WASM · offline)',
          stdout: m.stdout || '',
          stderr: m.stderr || '',
          result: m.result ?? null,
          elapsedMs: m.elapsedMs || 0,
        });
      }
    };
    pyWorker.onerror = (err) => {
      killWorker(`Python worker error: ${err?.message || 'WASM runtime failed to initialize.'}`);
    };
    const pyFiles = {};
    for (const f of workspaceFiles) {
      if (f && typeof f.path === 'string' && typeof f.text === 'string' && f.text.length <= 262144) {
        pyFiles[f.path] = f.text;
      }
    }
    pyWorker.postMessage({ type: 'run', code, files: pyFiles, stdin });
  });
}

export function resetSqlDatabase() {
  return new Promise((resolve) => {
    try {
      if (!sqlWorker) sqlWorker = new Worker('runtimes/sql-worker.js');
    } catch {
      resolve(false);
      return;
    }
    const onMsg = (ev) => {
      if (ev.data?.type === 'reset-done' || ev.data?.type === 'error') {
        sqlWorker?.removeEventListener('message', onMsg);
        resolve(ev.data?.type === 'reset-done');
      }
    };
    sqlWorker.addEventListener('message', onMsg);
    sqlWorker.postMessage({ type: 'reset' });
  });
}

export function runSqlOffline(code, { fresh = false, timeoutMs = 8000 } = {}) {
  cancelActiveRun();
  return new Promise((resolve) => {
    let settled = false;
    const finish = (payload) => {
      if (settled) return;
      settled = true;
      clearTimeout(timer);
      activeCancel = null;
      resolve(payload);
    };
    const killWorker = (reason) => {
      if (sqlWorker) { sqlWorker.terminate(); sqlWorker = null; }
      finish({ ok: false, runtime: 'SQLite 3 (sql.js v1.13.0 · offline)', error: reason, results: [], tables: [], rowsModified: 0, elapsedMs: 0 });
    };
    try {
      if (!sqlWorker) sqlWorker = new Worker('runtimes/sql-worker.js');
    } catch (e) {
      finish({ ok: false, runtime: 'SQLite 3 (sql.js v1.13.0 · offline)', error: `SQL worker unavailable: ${e?.message || e}`, results: [], tables: [], rowsModified: 0, elapsedMs: 0 });
      return;
    }
    const timer = setTimeout(() => killWorker(`SQL timed out after ${timeoutMs / 1000}s.`), timeoutMs);
    activeCancel = () => killWorker('SQL execution cancelled by user.');

    sqlWorker.onmessage = (ev) => {
      const m = ev.data || {};
      if (m.type === 'done') {
        finish({
          ok: !!m.ok,
          runtime: 'SQLite 3 (sql.js v1.13.0 · offline)',
          results: m.results || [],
          rowsModified: m.rowsModified || 0,
          tables: m.tables || [],
          error: m.error || null,
          elapsedMs: m.elapsedMs || 0,
        });
      } else if (m.type === 'error') {
        finish({ ok: false, runtime: 'SQLite 3', error: m.text, results: [], tables: [], rowsModified: 0, elapsedMs: 0 });
      }
    };
    sqlWorker.onerror = (err) => {
      killWorker(`SQLite worker error: ${err?.message || 'WASM init failed.'}`);
    };
    sqlWorker.postMessage({ type: 'run', code, fresh });
  });
}

export function transpileTypeScriptOffline(fileName, code, { timeoutMs = 10000 } = {}) {
  cancelActiveRun();
  return new Promise((resolve) => {
    let settled = false;
    const finish = (payload) => {
      if (settled) return;
      settled = true;
      clearTimeout(timer);
      activeCancel = null;
      resolve(payload);
    };
    const killWorker = (reason) => {
      if (tsWorker) { tsWorker.terminate(); tsWorker = null; }
      finish({ ok: false, version: '5.8.3', outputText: '', diagnostics: [{ severity: 'error', code: 'TS0', line: 1, col: 1, message: reason }], elapsedMs: 0 });
    };
    try {
      if (!tsWorker) tsWorker = new Worker('runtimes/ts-worker.js');
    } catch (e) {
      finish({ ok: false, version: '5.8.3', outputText: '', diagnostics: [{ severity: 'error', code: 'TS0', line: 1, col: 1, message: String(e?.message || e) }], elapsedMs: 0 });
      return;
    }
    const timer = setTimeout(() => killWorker(`TypeScript compile timed out after ${timeoutMs / 1000}s.`), timeoutMs);
    activeCancel = () => killWorker('TypeScript compilation cancelled.');
    tsWorker.onmessage = (ev) => {
      const m = ev.data || {};
      if (m.type === 'done') finish(m);
    };
    tsWorker.onerror = (err) => {
      killWorker(`TypeScript worker error: ${err?.message || 'init failed'}`);
    };
    tsWorker.postMessage({ type: 'transpile', fileName, code });
  });
}

export function runJsSandboxed(code, { timeoutMs = 5000 } = {}) {
  cancelActiveRun();
  return new Promise((resolve) => {
    let settled = false;
    const cleanup = () => {
      if (jsFrame) { jsFrame.remove(); jsFrame = null; }
      window.removeEventListener('message', onMsg);
      clearTimeout(timer);
      activeCancel = null;
    };
    const finish = (payload) => {
      if (settled) return;
      settled = true;
      cleanup();
      resolve(payload);
    };

    const logs = [];
    const errs = [];
    const started = performance.now();
    const token = `astra-${Math.random().toString(36).slice(2)}`;

    const onMsg = (ev) => {
      const d = ev.data;
      if (!d || d.token !== token) return;
      if (d.type === 'log') logs.push(d.text);
      else if (d.type === 'err') errs.push(d.text);
      else if (d.type === 'done') {
        finish({
          ok: errs.length === 0 && d.ok,
          exitCode: (errs.length === 0 && d.ok) ? 0 : 1,
          runtime: 'JavaScript Sandbox (isolated iframe)',
          stdout: logs.join('\n'),
          stderr: errs.join('\n'),
          elapsedMs: Math.round(performance.now() - started),
        });
      }
    };
    window.addEventListener('message', onMsg);

    jsFrame = document.createElement('iframe');
    jsFrame.setAttribute('sandbox', 'allow-scripts');
    jsFrame.style.cssText = 'position:fixed;width:0;height:0;border:0;visibility:hidden';
    jsFrame.onload = () => {
      jsFrame?.contentWindow?.postMessage({ type: 'exec', token, code: String(code || '') }, '*');
    };
    jsFrame.src = 'runtimes/js-sandbox.html';
    document.body.append(jsFrame);

    const timer = setTimeout(() => {
      errs.push(`Execution timed out after ${timeoutMs / 1000}s and was stopped.`);
      finish({ ok: false, exitCode: -1, runtime: 'JavaScript Sandbox', stdout: logs.join('\n'), stderr: errs.join('\n'), elapsedMs: timeoutMs });
    }, timeoutMs);
    activeCancel = () => {
      errs.push('Execution cancelled by user.');
      finish({ ok: false, exitCode: -1, runtime: 'JavaScript Sandbox', stdout: logs.join('\n'), stderr: errs.join('\n'), elapsedMs: Math.round(performance.now() - started) });
    };
  });
}

export function bundleHtmlForPreview(entryPath, htmlText, files, allowScripts = false) {
  const dir = entryPath.includes('/') ? entryPath.slice(0, entryPath.lastIndexOf('/') + 1) : '';
  const lookup = (href) => {
    const clean = href.replace(/^\.\//, '');
    const candidate = dir + clean;
    return files.find(f => f.path === candidate || f.path === clean || f.name === clean) || null;
  };
  let out = String(htmlText || '');
  out = out.replace(/<link\b[^>]*rel=["']stylesheet["'][^>]*href=["']([^"':]+)["'][^>]*\/?>/gi, (full, href) => {
    const f = lookup(href);
    return f ? `<style>/* ${f.name} */\n${f.text}\n</style>` : full;
  });
  out = out.replace(/<link\b[^>]*href=["']([^"':]+)["'][^>]*rel=["']stylesheet["'][^>]*\/?>/gi, (full, href) => {
    const f = lookup(href);
    return f ? `<style>/* ${f.name} */\n${f.text}\n</style>` : full;
  });
  if (allowScripts) {
    out = out.replace(/<script\b[^>]*src=["']([^"':]+)["'][^>]*>\s*<\/script>/gi, (full, src) => {
      const f = lookup(src);
      return f ? `<script>/* ${f.name} */\n${f.text}\n<\/script>` : full;
    });
  }
  return out;
}
