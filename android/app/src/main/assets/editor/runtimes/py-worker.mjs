import { loadMicroPython } from './micropython.mjs';

let mpPromise = null;
let outBuf = [];
let errBuf = [];

const PURE_PY_STATISTICS = `# Astra Codex bundled pure-Python statistics subset (for MicroPython WASM)
import math
class StatisticsError(ValueError):
    pass
def _nums(data):
    vals = list(data)
    if not vals:
        raise StatisticsError("requires at least one data point")
    return vals
def mean(data):
    vals = _nums(data)
    return sum(vals) / len(vals)
def median(data):
    vals = sorted(_nums(data))
    n = len(vals)
    mid = n // 2
    return vals[mid] if n % 2 == 1 else (vals[mid - 1] + vals[mid]) / 2
def mode(data):
    vals = _nums(data)
    counts = {}
    best, best_n = vals[0], 0
    for v in vals:
        c = counts.get(v, 0) + 1
        counts[v] = c
        if c > best_n:
            best, best_n = v, c
    return best
def variance(data, xbar=None):
    vals = _nums(data)
    if len(vals) < 2:
        raise StatisticsError("variance requires at least two data points")
    m = mean(vals) if xbar is None else xbar
    return sum((x - m) ** 2 for x in vals) / (len(vals) - 1)
def pvariance(data, mu=None):
    vals = _nums(data)
    m = mean(vals) if mu is None else mu
    return sum((x - m) ** 2 for x in vals) / len(vals)
def stdev(data, xbar=None):
    return math.sqrt(variance(data, xbar))
def pstdev(data, mu=None):
    return math.sqrt(pvariance(data, mu))
`;

const PURE_PY_CSV = `# Astra Codex bundled pure-Python csv subset (for MicroPython WASM)
def _parse_line(line, delimiter=","):
    row, cell, q, i = [], [], False, 0
    s = line.rstrip("\\r\\n")
    while i < len(s):
        ch = s[i]
        if q:
            if ch == '"':
                if i + 1 < len(s) and s[i + 1] == '"':
                    cell.append('"')
                    i += 1
                else:
                    q = False
            else:
                cell.append(ch)
        elif ch == '"':
            q = True
        elif ch == delimiter:
            row.append("".join(cell))
            cell = []
        else:
            cell.append(ch)
        i += 1
    row.append("".join(cell))
    return row
def reader(iterable, delimiter=","):
    for line in iterable:
        if line:
            yield _parse_line(line, delimiter)
class DictReader:
    def __init__(self, f, fieldnames=None, delimiter=","):
        self._reader = reader(f, delimiter)
        self.fieldnames = list(fieldnames) if fieldnames is not None else next(self._reader, [])
    def __iter__(self):
        return self
    def __next__(self):
        row = next(self._reader)
        return {k: (row[i] if i < len(row) else None) for i, k in enumerate(self.fieldnames)}
class writer:
    def __init__(self, f, delimiter=","):
        self._f = f
        self._d = delimiter
    def writerow(self, row):
        out = []
        for v in row:
            s = "" if v is None else str(v)
            if self._d in s or '"' in s or "\\n" in s:
                s = '"' + s.replace('"', '""') + '"'
            out.append(s)
        self._f.write(self._d.join(out) + "\\n")
    def writerows(self, rows):
        for r in rows:
            self.writerow(r)
class DictWriter:
    def __init__(self, f, fieldnames, delimiter=","):
        self.fieldnames = list(fieldnames)
        self._w = writer(f, delimiter)
    def writeheader(self):
        self._w.writerow(self.fieldnames)
    def writerow(self, rowdict):
        self._w.writerow([rowdict.get(k, "") for k in self.fieldnames])
    def writerows(self, rows):
        for r in rows:
            self.writerow(r)
`;

async function ensureMp() {
  if (!mpPromise) {
    mpPromise = loadMicroPython({
      stdout: (s) => { outBuf.push(s); self.postMessage({ type: 'stdout', text: s }); },
      stderr: (s) => { errBuf.push(s); self.postMessage({ type: 'stderr', text: s }); },
    }).then((mp) => {
      try { mp.FS.mkdir('/astra_lib'); } catch {}
      try {
        mp.FS.writeFile('/astra_lib/statistics.py', PURE_PY_STATISTICS);
        mp.FS.writeFile('/astra_lib/csv.py', PURE_PY_CSV);
      } catch {}
      return mp;
    });
  }
  return mpPromise;
}

self.onmessage = async (ev) => {
  const msg = ev.data || {};
  if (msg.type === 'ping') {
    try {
      await ensureMp();
      self.postMessage({ type: 'ready', runtime: 'MicroPython v1.24.1 (WASM)' });
    } catch (e) {
      self.postMessage({ type: 'error', text: String(e?.message || e) });
    }
    return;
  }
  if (msg.type === 'run') {
    outBuf = [];
    errBuf = [];
    const started = performance.now();
    try {
      const mp = await ensureMp();
      if (msg.files && typeof msg.files === 'object') {
        try {
          for (const [path, content] of Object.entries(msg.files)) {
            if (typeof content !== 'string' || content.length > 262144) continue;
            const clean = path.replace(/^\/+/, '').replace(/\.\./g, '_');
            const parts = clean.split('/');
            let cur = '';
            for (let i = 0; i < parts.length - 1; i++) {
              cur = cur ? `${cur}/${parts[i]}` : parts[i];
              try { mp.FS.mkdir(cur); } catch {}
            }
            if (clean && parts[parts.length - 1]) mp.FS.writeFile(clean, content);
          }
        } catch {}
      }
      // Configure stdin queue & bundled pure-Python stdlib helpers cleanly
      const stdinLines = typeof msg.stdin === 'string' && msg.stdin.length
        ? msg.stdin.replace(/\r\n/g, '\n').split('\n')
        : [];
      const preamble = `import sys, builtins
if '/astra_lib' not in sys.path:
    sys.path.append('/astra_lib')
if '.' not in sys.path:
    sys.path.insert(0, '.')
_astra_stdin = ${JSON.stringify(stdinLines)}
def _astra_input(prompt=""):
    if prompt:
        print(prompt, end="")
    if not _astra_stdin:
        raise EOFError("No stdin line provided (enter lines in the stdin box before Run).")
    line = _astra_stdin.pop(0)
    print(line)
    return line
builtins.input = _astra_input
`;
      mp.runPython(preamble);
      const code = String(msg.code || '');
      const result = mp.runPython(code);
      const elapsed = Math.round(performance.now() - started);
      self.postMessage({
        type: 'done',
        exitCode: 0,
        elapsedMs: elapsed,
        result: result === undefined ? null : String(result),
        stdout: outBuf.join(''),
        stderr: errBuf.join(''),
      });
    } catch (e) {
      const elapsed = Math.round(performance.now() - started);
      self.postMessage({
        type: 'done',
        exitCode: 1,
        elapsedMs: elapsed,
        stdout: outBuf.join(''),
        stderr: errBuf.join('') + (errBuf.length ? '\n' : '') + String(e?.message || e),
      });
    }
  }
};
