// Bir terminalin (aracın) durum makinesi. Saf fonksiyonlar: test edilebilir, yan etkisi yok.
//
//   idle   -> garaj  (yeni, boşta ya da sonucu görülmüş)
//   racing -> pist   (Claude çalışıyor)
//   pit    -> pit    (kullanıcıyı bekliyor: izin, biten iş, bildirim, hata)

const WORKING = /^[\u25D0-\u25D3\u2800-\u28FF]/u; // ◐◑ ve braille spinner
const WAITING = /^\u2733/u; // ✳

const IGNORED_NOTIFICATIONS = new Set(['auth_success', 'elicitation_complete', 'elicitation_response']);

function initial(over = {}) {
  return {
    status: 'idle',
    reason: null, // permission | done | bell | error
    message: '',
    since: 0,
    claude: false, // Claude Code bu terminalde açık mı
    hooked: false, // hook'lardan haber alıyor muyuz
    running: null, // kabukta çalışan komut
    titleKind: null,
    topic: '',
    tool: '',
    tools: 0,
    pendingTool: null,
    sessionId: null,
    fresh: true,
    ...over,
  };
}

const base = (p) => String(p || '').split('/').filter(Boolean).pop() || '';
const clip = (s, n = 160) => {
  const flat = String(s || '').replace(/\s+/g, ' ').trim();
  return flat.length > n ? flat.slice(0, n - 1) + '…' : flat;
};

function describeTool(name, input = {}) {
  input = input || {};
  const detail =
    input.command || base(input.file_path || input.notebook_path) || input.pattern || input.url ||
    input.query || input.description || '';
  const short = String(name || '').replace(/^mcp__/, '').replace(/__/g, ' · ');
  return clip(detail ? `${short}: ${detail}` : short);
}

const race = (t, now, extra) => ({
  ...t, status: 'racing', reason: null, message: '', pendingTool: null, fresh: false,
  since: t.status === 'racing' ? t.since : now, ...extra,
});
const pit = (t, now, reason, message, extra) => ({
  ...t, status: 'pit', reason, message: clip(message), pendingTool: null, fresh: false, tool: '',
  since: t.status === 'pit' && t.reason === reason ? t.since : now, ...extra,
});
const garage = (t, now, extra) => ({
  ...t, status: 'idle', reason: null, message: '', tool: '', pendingTool: null,
  since: t.status === 'idle' ? t.since : now, ...extra,
});

function onHook(t0, name, d, now) {
  const t = { ...t0, claude: true, hooked: true, sessionId: d.session_id || t0.sessionId };
  switch (name) {
    case 'SessionStart':
      return d.source === 'compact' ? t : garage(t, now, { topic: '', tools: 0 });
    case 'UserPromptSubmit':
      return race(t, now, { tools: 0, tool: '' });
    case 'PreToolUse': {
      if (d.tool_name === 'AskUserQuestion') {
        const q = d.tool_input && d.tool_input.questions && d.tool_input.questions[0];
        return pit(t, now, 'permission', (q && q.question) || 'Claude bir soru soruyor', { pendingTool: d.tool_name });
      }
      const next = { tool: describeTool(d.tool_name, d.tool_input), tools: t.tools + 1 };
      // Paralel bir araç çağrısı, bekleyen izin isteğini gizlememeli.
      if (t.status === 'pit' && t.reason === 'permission') return { ...t, tools: next.tools };
      return race(t, now, next);
    }
    case 'PostToolUse':
    case 'PostToolUseFailure':
      if (t.status === 'pit' && t.reason === 'permission' && t.pendingTool && t.pendingTool !== d.tool_name) return t;
      return race(t, now);
    case 'PermissionRequest':
      return pit(t, now, 'permission', describeTool(d.tool_name, d.tool_input), { pendingTool: d.tool_name });
    case 'Notification': {
      const type = d.notification_type;
      if (IGNORED_NOTIFICATIONS.has(type)) return t;
      if (type === 'idle_prompt') return t.status === 'racing' ? pit(t, now, 'done', d.message) : t;
      if (type === 'permission_prompt' || type === 'elicitation_dialog') {
        return t.status === 'pit' && t.reason === 'permission' ? t : pit(t, now, 'permission', d.message);
      }
      return pit(t, now, 'bell', d.message);
    }
    case 'Stop':
      return pit(t, now, 'done', d.last_assistant_message);
    case 'StopFailure':
      return pit(t, now, 'error', d.error_details || d.error || 'Claude bir hatayla durdu');
    case 'SessionEnd':
      return garage(t, now, { claude: false, hooked: false, topic: '' });
    default:
      return t0;
  }
}

function onTitle(t, text, now) {
  const kind = WORKING.test(text) ? 'working' : WAITING.test(text) ? 'waiting' : null;
  if (!kind) return { ...t, titleKind: null };
  const topic = text.slice(1).trim();
  const next = { ...t, titleKind: kind, topic: topic === 'Claude Code' ? '' : clip(topic, 80) };
  // Yalnızca geçişe bak: Stop'tan sonra gecikmiş bir "çalışıyor" karesi aracı piste geri atmasın.
  if (kind === 'working' && t.titleKind !== 'working' && t.status !== 'racing') return race(next, now);
  return next;
}

function apply(t, ev, now = Date.now()) {
  switch (ev.type) {
    case 'hook':
      return onHook(t, ev.name, ev.data || {}, now);
    case 'title':
      return onTitle(t, ev.text || '', now);
    case 'settled':
      // Başlık bir süredir "bekliyor". Hook varsa ve Stop gelmediyse kullanıcı Esc ile kesmiştir.
      if (t.titleKind !== 'waiting' || t.status !== 'racing') return t;
      return t.hooked ? garage(t, now) : pit(t, now, 'done', '');
    case 'bell':
      if (t.hooked) return t; // Claude'un bildirimi zaten hook ile geliyor
      if (!ev.explicit && !t.running) return t; // kabuk isteminin kendi bip sesi (Tab vb.)
      return pit(t, now, 'bell', ev.message || (t.running ? `Zil: ${t.running}` : 'Terminal bildirimi'));
    case 'run':
      return { ...t, running: clip(ev.command, 120), fresh: false };
    case 'prompt': {
      const next = { ...t, running: null, claude: false, hooked: false, titleKind: null, topic: '' };
      if (t.status === 'racing' || (t.status === 'pit' && t.reason === 'permission')) return garage(next, now);
      return next;
    }
    case 'ack':
      return t.status === 'pit' && t.reason !== 'permission' ? garage(t, now) : t;
    default:
      return t;
  }
}

module.exports = { initial, apply, describeTool, clip, base };
