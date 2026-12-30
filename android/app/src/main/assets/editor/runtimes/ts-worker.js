/* global ts, importScripts */
let loaded = false;

function ensureTs() {
  if (!loaded) {
    importScripts('./typescript.js');
    loaded = true;
  }
}

self.onmessage = (ev) => {
  const msg = ev.data || {};
  if (msg.type === 'ping') {
    try {
      ensureTs();
      self.postMessage({ type: 'ready', runtime: `TypeScript ${ts.version}` });
    } catch (e) {
      self.postMessage({ type: 'error', text: String(e?.message || e) });
    }
    return;
  }
  if (msg.type === 'transpile') {
    const started = performance.now();
    try {
      ensureTs();
      const fileName = String(msg.fileName || 'script.ts');
      const isTsx = fileName.toLowerCase().endsWith('.tsx');
      const res = ts.transpileModule(String(msg.code || ''), {
        fileName,
        reportDiagnostics: true,
        compilerOptions: {
          module: ts.ModuleKind.ESNext,
          target: ts.ScriptTarget.ES2020,
          strict: true,
          esModuleInterop: true,
          ...(isTsx ? { jsx: ts.JsxEmit.React } : {}),
        },
      });
      const diagnostics = (res.diagnostics || []).map(d => {
        const msgText = ts.flattenDiagnosticMessageText(d.messageText, '\n');
        let line = 1, col = 1;
        if (d.file && typeof d.start === 'number') {
          const pos = d.file.getLineAndCharacterOfPosition(d.start);
          line = pos.line + 1;
          col = pos.character + 1;
        }
        return {
          severity: d.category === ts.DiagnosticCategory.Error ? 'error' : 'warning',
          code: `TS${d.code}`,
          line,
          col,
          message: msgText,
        };
      });
      self.postMessage({
        type: 'done',
        ok: !diagnostics.some(d => d.severity === 'error'),
        version: ts.version,
        outputText: res.outputText,
        diagnostics,
        elapsedMs: Math.round(performance.now() - started),
      });
    } catch (e) {
      self.postMessage({
        type: 'done',
        ok: false,
        version: loaded && typeof ts !== 'undefined' ? ts.version : 'unknown',
        outputText: '',
        diagnostics: [{ severity: 'error', code: 'TS0', line: 1, col: 1, message: String(e?.message || e) }],
        elapsedMs: Math.round(performance.now() - started),
      });
    }
  }
};
