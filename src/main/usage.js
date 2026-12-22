// Claude Code'un yerel konuşma kayıtlarından token kullanımını toplar. Hiçbir şey dışarı gönderilmez,
// mesaj içerikleri okunup saklanmaz. Terminalleri bekletmemek için ayrı iş parçacığında çalışır.
const { Worker, isMainThread, parentPort, workerData } = require('worker_threads');
const fs = require('fs');
const os = require('os');
const path = require('path');

const DAYS = 7;
const CHUNK = 4 * 1024 * 1024;
const KEYS = ['out', 'fresh', 'cached'];
const zero = () => ({ out: 0, fresh: 0, cached: 0 });
const add = (a, b) => { for (const k of KEYS) a[k] += b[k]; return a; };
const pad = (n) => String(n).padStart(2, '0');
const dayKey = (d) => `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`;
function lastDays(now) {
  return Array.from({ length: DAYS }, (_, i) => dayKey(new Date(now.getFullYear(), now.getMonth(), now.getDate() - (DAYS - 1 - i), 12)));
}

function parseLine(line) {
  if (!line.includes('"type":"assistant"') || !line.includes('"usage"')) return null;
  let d; try { d = JSON.parse(line); } catch { return null; }
  const m = d.message, u = m && m.usage;
  if (d.type !== 'assistant' || !u || !m.id || m.model === '<synthetic>') return null;
  const n = (v) => (Number.isFinite(v) ? v : 0);
  return {
    id: m.id, model: String(m.model || ''), day: dayKey(new Date(d.timestamp)), side: !!d.isSidechain,
    out: n(u.output_tokens), fresh: n(u.input_tokens) + n(u.cache_creation_input_tokens), cached: n(u.cache_read_input_tokens),
  };
}

class Usage {
  constructor(root) { this.root = root; this.files = new Map(); }

  // Yalnızca son okumadan beri eklenen satırları okur.
  readFile(file, st) {
    let f = this.files.get(file);
    if (!f || st.size < f.pos) this.files.set(file, (f = { pos: 0, size: 0, entries: new Map(), context: 0 }));
    if (st.size === f.size) return;
    const fd = fs.openSync(file, 'r');
    try {
      let rest = Buffer.alloc(0), at = f.pos;
      for (;;) {
        const buf = Buffer.allocUnsafe(CHUNK), got = fs.readSync(fd, buf, 0, CHUNK, at);
        if (!got) break;
        at += got;
        const data = rest.length ? Buffer.concat([rest, buf.subarray(0, got)]) : buf.subarray(0, got), end = data.lastIndexOf(10);
        if (end < 0) { rest = Buffer.from(data); continue; }
        for (const line of data.toString('utf8', 0, end).split('\n')) {
          const e = parseLine(line); if (!e) continue;
          f.entries.set(e.id, e); // aynı mesaj birkaç satıra bölünür; bir kez say
          if (!e.side) f.context = e.fresh + e.cached;
        }
        rest = Buffer.from(data.subarray(end + 1));
      }
      f.pos = at - rest.length; f.size = at;
    } finally { fs.closeSync(fd); }
  }

  collect(sessions = [], now = new Date()) {
    const days = lastDays(now), since = new Date(now.getFullYear(), now.getMonth(), now.getDate() - DAYS + 1).getTime(), want = new Set(sessions);
    let names = []; try { names = fs.readdirSync(this.root, { recursive: true }); } catch { /* Claude hiç kullanılmamış */ }
    const seen = new Set(), perDay = Object.fromEntries(days.map((d) => [d, {}])), perSession = {}, live = new Set();
    for (const name of names) {
      if (!name.endsWith('.jsonl')) continue;
      const file = path.join(this.root, name), parts = name.split(path.sep), sid = path.basename(parts[1] || '', '.jsonl');
      try { const st = fs.statSync(file); if (!st.isFile() || (st.mtimeMs < since && !want.has(sid))) continue; this.readFile(file, st); } catch { continue; }
      live.add(file);
      const f = this.files.get(file);
      if (want.has(sid)) {
        const s = (perSession[sid] ??= { ...zero(), context: 0 });
        for (const e of f.entries.values()) add(s, e);
        if (parts.length === 2) s.context = f.context;
      }
      for (const e of f.entries.values()) {
        if (seen.has(e.id) || !perDay[e.day]) continue; // çatallanan konuşmalar eski mesajları kopyalar
        seen.add(e.id); add((perDay[e.day][e.model] ??= zero()), e);
      }
    }
    for (const file of this.files.keys()) if (!live.has(file)) this.files.delete(file);
    return { days: days.map((day) => ({ day, models: perDay[day] })), sessions: perSession };
  }
}

function startUsage() {
  let worker = null, seq = 0;
  const waiting = new Map();
  const fail = () => { worker = null; for (const done of waiting.values()) done(null); waiting.clear(); };
  return (sessions) => new Promise((done) => {
    if (!worker) {
      worker = new Worker(__filename, { workerData: { usage: path.join(process.env.CLAUDE_CONFIG_DIR || path.join(os.homedir(), '.claude'), 'projects') } });
      worker.on('message', ({ id, result }) => { waiting.get(id)?.(result); waiting.delete(id); });
      worker.on('error', (e) => { console.error('kullanım:', e.message); fail(); });
      worker.unref();
    }
    waiting.set(++seq, done); worker.postMessage({ id: seq, sessions });
  });
}

if (!isMainThread && workerData?.usage) {
  const usage = new Usage(workerData.usage);
  parentPort.on('message', ({ id, sessions }) => parentPort.postMessage({ id, result: usage.collect(sessions) }));
}
module.exports = { Usage, startUsage, dayKey };
