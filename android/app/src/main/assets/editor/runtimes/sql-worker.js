/* global initSqlJs, importScripts */
let sqlPromise = null;
let db = null;

async function ensureSql() {
  if (!sqlPromise) {
    importScripts('./sql-wasm.js');
    sqlPromise = initSqlJs({ locateFile: () => './sql-wasm.wasm' });
  }
  return sqlPromise;
}

self.onmessage = async (ev) => {
  const msg = ev.data || {};
  if (msg.type === 'reset') {
    try {
      if (db) db.close();
      const SQL = await ensureSql();
      db = new SQL.Database();
      self.postMessage({ type: 'reset-done' });
    } catch (e) {
      self.postMessage({ type: 'error', text: String(e?.message || e) });
    }
    return;
  }
  if (msg.type === 'run') {
    const started = performance.now();
    try {
      const SQL = await ensureSql();
      if (!db || msg.fresh) {
        if (db) db.close();
        db = new SQL.Database();
      }
      const query = String(msg.code || '');
      const results = db.exec(query);
      const rowsModified = db.getRowsModified();
      const schemaRes = db.exec("SELECT type, name FROM sqlite_master WHERE type IN ('table','view') AND name NOT LIKE 'sqlite_%' ORDER BY type, name;");
      const tables = schemaRes.length ? schemaRes[0].values.map(r => `${r[0]}: ${r[1]}`) : [];
      self.postMessage({
        type: 'done',
        ok: true,
        elapsedMs: Math.round(performance.now() - started),
        results,
        rowsModified,
        tables,
      });
    } catch (e) {
      self.postMessage({
        type: 'done',
        ok: false,
        elapsedMs: Math.round(performance.now() - started),
        error: String(e?.message || e),
      });
    }
  }
};
