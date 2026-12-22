// Claude Code hook'larını yerel bir Unix soketi üzerinden dinler.
const http = require('http');
const fs = require('fs');
const os = require('os');
const path = require('path');

const EVENTS = ['SessionStart', 'UserPromptSubmit', 'PreToolUse', 'PostToolUse', 'PostToolUseFailure',
  'PermissionRequest', 'Notification', 'Stop', 'StopFailure', 'SessionEnd'];
const MAX_BODY = 8 * 1024 * 1024;

// Arayüze yalnızca gereken alanlar gider; araç çıktıları gibi büyük veriler burada kalır.
function pick(d) {
  const input = d.tool_input && typeof d.tool_input === 'object' ? {} : undefined;
  if (input) {
    for (const k of ['command', 'file_path', 'notebook_path', 'pattern', 'url', 'query', 'description']) {
      if (typeof d.tool_input[k] === 'string') input[k] = d.tool_input[k].slice(0, 300);
    }
    const q = Array.isArray(d.tool_input.questions) && d.tool_input.questions[0];
    if (q && typeof q.question === 'string') input.questions = [{ question: q.question.slice(0, 300) }];
  }
  const str = (v) => (typeof v === 'string' ? v.slice(0, 600) : undefined);
  return {
    session_id: str(d.session_id), source: str(d.source), tool_name: str(d.tool_name), tool_input: input,
    notification_type: str(d.notification_type), message: str(d.message),
    last_assistant_message: str(d.last_assistant_message), error: str(d.error), error_details: str(d.error_details),
  };
}

// Durum satırı verisinden yalnızca limitler ve bağlam doluluğu alınır.
function pickStatus(d) {
  const num = (v) => (Number.isFinite(v) ? v : null), limits = {};
  for (const k of ['five_hour', 'seven_day', 'spend_limit']) {
    const w = d.rate_limits?.[k], used = num(w?.used_percentage), resets = num(w?.resets_at);
    if (used != null && resets != null) limits[k] = { used, resets: resets * 1000 };
  }
  return { limits, context: num(d.context_window?.used_percentage) };
}

// Kullanıcının durum satırı ayarları (boşluk, yenileme aralığı) korunur; komutunu statusline.sh çalıştırır.
function statusLine(script) {
  let own = {};
  try { own = JSON.parse(fs.readFileSync(path.join(process.env.CLAUDE_CONFIG_DIR || path.join(os.homedir(), '.claude'), 'settings.json'), 'utf8')).statusLine || {}; } catch { /* ayar yok */ }
  return { ...own, type: 'command', command: `/bin/bash '${script.replace(/'/g, `'\\''`)}'` };
}

function startHookServer(dir, onEvent, { script, onStatus } = {}) {
  let sock = path.join(dir, 'hooks.sock');
  // macOS soket yolu en fazla 103 bayt olabilir.
  if (Buffer.byteLength(sock) > 100) sock = path.join(fs.mkdtempSync(path.join(os.tmpdir(), 'pw-')), 'h.sock');
  fs.rmSync(sock, { force: true });

  const server = http.createServer((req, res) => {
    const [, id, name] = (req.url || '').split('/');
    const chunks = [];
    let size = 0;
    req.on('data', (c) => { size += c.length; if (size <= MAX_BODY) chunks.push(c); });
    req.on('end', () => {
      res.end();
      if (!EVENTS.includes(name) && name !== 'StatusLine') return;
      let data = {};
      try { data = JSON.parse(Buffer.concat(chunks).toString('utf8')) || {}; } catch { /* olayın adı yeterli */ }
      if (name === 'StatusLine') onStatus?.(id, pickStatus(data)); else onEvent(id, name, pick(data));
    });
  });
  server.on('error', (e) => console.error('hook sunucusu:', e.message));
  server.listen(sock, () => fs.chmodSync(sock, 0o600));

  const hooks = {};
  for (const name of EVENTS) {
    hooks[name] = [{ hooks: [{
      type: 'command', timeout: 5,
      command: `/usr/bin/curl -s -m 2 --unix-socket "$PITWALL_SOCK" --data-binary @- "http://pitwall/$PITWALL_ID/${name}" >/dev/null 2>&1 || true`,
    }] }];
  }
  const settings = path.join(dir, 'claude-hooks.json');
  fs.writeFileSync(settings, JSON.stringify(script ? { hooks, statusLine: statusLine(script) } : { hooks }, null, 2), { mode: 0o600 });
  return { sock, settings, close: () => { server.close(); fs.rmSync(sock, { force: true }); } };
}

module.exports = { startHookServer, pick, pickStatus };
