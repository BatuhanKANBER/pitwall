import state from '../shared/state.js';
import { Scene } from './scene.js';
import { Term } from './terminals.js';
import { LIVERIES, drawCar } from './car.js';
import { play, setMuted } from './sound.js';
import { StatsPanel } from './statspanel.js';
import stats from '../shared/stats.js';
import themes from '../shared/themes.js';

const $ = (id) => document.getElementById(id);
const pw = window.pw;
const cars = new Map(); // id -> { id, num, name, named, cwd, livery, branch, resume, st, term, ui }
const settings = { muted: false, font: 13, dock: 0.56, autoClaude: true, recents: [], colors: { theme: 'pitwall' }, stats: { hidden: false, week: false } };
let home = '';
let open = []; // kokpitte görünen terminaller, en fazla 3
let active = null;
let lastActive = null;
let maxed = false;
let scene;
let panel;

// ---------- küçük yardımcılar ----------
function el(tag, cls, text) { const n = document.createElement(tag); if (cls) n.className = cls; if (text != null) n.textContent = text; return n; }
function put(n, text) { if (n.textContent !== text) n.textContent = text; }
const PATHS = {
  close: 'M4 4l8 8M12 4l-8 8', split: 'M2.5 3h11v10h-11zM8 3v10', max: 'M9.5 2.5h4v4M6.5 13.5h-4v-4M13.5 2.5l-4.5 4.5M2.5 13.5l4.5-4.5', down: 'M3.5 6l4.5 4.5L12.5 6',
  palette: 'M8 2.2c2.4 2.8 4.2 5 4.2 7.2a4.2 4.2 0 0 1-8.4 0C3.8 7.2 5.6 5 8 2.2zM6 9.6a2 2 0 0 0 2 2',
  sound: 'M2.5 6v4h2.5l3.5 3V3L5 6zM11 5.5a3.5 3.5 0 0 1 0 5M12.8 3.5a6 6 0 0 1 0 9', mute: 'M2.5 6v4h2.5l3.5 3V3L5 6zM11 6l3.5 4M14.5 6L11 10',
};
function icon(name) {
  const s = document.createElementNS('http://www.w3.org/2000/svg', 'svg'); s.setAttribute('viewBox', '0 0 16 16'); s.setAttribute('aria-hidden', 'true');
  const p = document.createElementNS('http://www.w3.org/2000/svg', 'path'); p.setAttribute('d', PATHS[name]); s.append(p); return s;
}
function iconButton(name, label, fn, cls = 'icon') { const b = el('button', cls); b.append(icon(name)); b.title = label; b.setAttribute('aria-label', label.replace(/ \(.*/, '')); b.onclick = (e) => { e.stopPropagation(); fn(); }; return b; }
const short = (p) => (p === home ? '~' : p.startsWith(home + '/') ? '~' + p.slice(home.length) : p);
// Dar kartlarda yolun sonu daha bilgilendirici.
const tail = (p) => { const s = short(p), k = s.split('/'); return k.length > 3 ? '…/' + k.slice(-2).join('/') : s; };
const untilde = (p) => (p === '~' || p.startsWith('~/') ? home + p.slice(1) : p);
const clock = (ms) => { const s = Math.max(0, Math.floor(ms / 1000)), h = Math.floor(s / 3600), m = Math.floor(s / 60) % 60, q = String(s % 60).padStart(2, '0'); return h ? `${h}:${String(m).padStart(2, '0')}:${q}` : `${m}:${q}`; };
const byNum = () => [...cars.values()].sort((a, b) => a.num - b.num);
const pitQueue = () => [...cars.values()].filter((c) => c.st.status === 'pit').sort((a, b) => (b.st.reason === 'permission') - (a.st.reason === 'permission') || a.st.since - b.st.since);
const label = (c) => (c.st.topic && !c.named ? `${c.name} · ${c.st.topic}` : c.name);
const ink = (hex) => { const n = parseInt(hex.slice(1), 16); return ((n >> 16) * 299 + ((n >> 8) & 255) * 587 + (n & 255) * 114) / 1000 > 140 ? '#14181a' : '#fff'; };
function numChip(c) { const L = LIVERIES[c.livery], n = el('span', 'num', c.num); n.style.setProperty('--a', L.a); n.style.setProperty('--b', L.b); n.style.setProperty('--n', ink(L.a)); return n; }
const WHY = { permission: 'Cevabını bekliyor', done: 'İşini bitirdi', bell: 'Bildirim gönderdi', error: 'Hata verdi' };

function control(c, text) { const b = el('b', '', `${c.num} ${c.name}`); $('control').replaceChildren(b, ' ' + text); }

let saveTimer;
function save() {
  clearTimeout(saveTimer);
  saveTimer = setTimeout(() => pw.save({
    settings, cars: byNum().map((c) => ({ num: c.num, name: c.name, named: c.named, cwd: c.cwd, livery: c.livery, session: c.st.sessionId || c.resume || null })),
  }), 300);
}

// ---------- araç yaşam döngüsü ----------
async function createCar({ cwd, name, livery, claude = false, num, named, session, boot = claude ? 'claude' : null }) {
  const used = new Set([...cars.values()].map((c) => c.num));
  if (!num || used.has(num)) for (num = 1; used.has(num); num++);
  if (livery == null) livery = freeLivery();
  const id = Math.random().toString(36).slice(2, 10).padEnd(8, 'x');
  const c = { id, num, cwd, name: name || state.base(cwd) || 'ev', named: named ?? !!name, livery: livery % LIVERIES.length, branch: '', resume: session || null, st: state.initial({ since: Date.now() }), stat: stats.fresh(), boot };
  c.term = new Term(id, settings.font, themes.resolve(settings.colors), {
    event: (ev) => dispatch(c, ev), link: (u) => pw.openExternal(u), claude: () => c.st.claude,
    cwd: (p) => {
      if (p !== c.cwd) { c.cwd = p; if (!c.named) c.name = state.base(p) || '/'; save(); }
      pw.branch(p).then((b) => { c.branch = b; refresh(c); });
      if (c.boot) { const run = c.boot; c.boot = null; setTimeout(() => pw.write(id, run + '\r'), 80); }
    },
  });
  buildCards(c);
  cars.set(id, c);
  const r = await pw.spawn({ id, cwd, cols: 110, rows: 30 });
  c.cwd = r.cwd;
  // Kabuk entegrasyonu yoksa (ör. fish) istem haberi gelmez; yine de Claude'u başlat.
  if (boot) setTimeout(() => { if (c.boot && cars.has(id)) { const run = c.boot; c.boot = null; pw.write(id, run + '\r'); } }, 4000);
  if (c.term.opened) pw.resize(id, c.term.x.cols, c.term.x.rows);
  render(); save();
  return c;
}
function freeLivery() { const used = [...cars.values()].map((c) => c.livery); let best = 0, n = Infinity; LIVERIES.forEach((_, i) => { const k = used.filter((u) => u === i).length; if (k < n) { n = k; best = i; } }); return best; }

function quickNew() {
  const from = cars.get(active) || cars.get(lastActive);
  return createCar({ cwd: from ? from.cwd : settings.recents[0] || home, claude: settings.autoClaude }).then((c) => openCar(c.id));
}
async function closeCar(id) {
  const c = cars.get(id); if (!c) return;
  const what = c.st.status === 'racing' ? 'Claude şu anda çalışıyor.' : c.st.claude ? 'Claude oturumu açık.' : c.st.running ? `"${c.st.running}" çalışıyor.` : null;
  if (what && !(await pw.confirm({ message: `${c.num} ${c.name} kapatılsın mı?`, detail: `${what} Terminali kapatmak onu durdurur.`, ok: 'Kapat' }))) return;
  pw.kill(id); removeCar(id);
}
function removeCar(id) {
  const c = cars.get(id); if (!c) return;
  clearTimeout(c.settleTimer);
  cars.delete(id); scene.remove(id);
  if (open.includes(id)) setOpen(open.filter((x) => x !== id), active === id ? undefined : active);
  c.term.dispose(); Object.values(c.ui).forEach((u) => u.root.remove());
  if (lastActive === id) lastActive = null;
  render(); save();
}

// ---------- olaylar ----------
function dispatch(c, ev) {
  if (!cars.has(c.id)) return;
  const before = c.st;
  c.stat = stats.tally(c.stat, before.status, ev);
  const now = (c.st = state.apply(before, ev));
  if (now === before) return;
  if (ev.type === 'hook' && ev.name === 'PreToolUse') scene.boost(c.id);
  if (now.sessionId !== before.sessionId) save();
  clearTimeout(c.settleTimer);
  if (now.titleKind === 'waiting' && now.status === 'racing') c.settleTimer = setTimeout(() => dispatch(c, { type: 'settled' }), 1500);

  const entered = now.status === 'pit' && (before.status !== 'pit' || (now.reason === 'permission' && before.reason !== 'permission'));
  if (entered) {
    const text = { permission: 'cevabını bekliyor', done: 'işini bitirdi, pite giriyor', bell: 'bildirim gönderdi', error: 'hata verdi' }[now.reason];
    control(c, text);
    const watching = document.hasFocus() && active === c.id;
    if (!watching) play({ permission: 'permission', error: 'error' }[now.reason] || 'done');
    if (!document.hasFocus()) pw.notify({ id: c.id, title: `${c.num} ${c.name} ${text.split(',')[0]}`, body: now.message || short(c.cwd) });
  } else if (now.status === 'racing' && before.status !== 'racing') { control(c, 'piste çıktı'); play('go'); }
  if (now.status !== before.status || now.reason !== before.reason) render(); else refresh(c);
}

// ---------- kartlar ----------
function buildCards(c) {
  const go = (e) => openCar(c.id, e.metaKey);
  // garaj
  const g = el('div', 'card bay'); g.dataset.id = c.id;
  const gs = el('div', 'slot'), gt = el('div'), gn = el('div', 'name'), gsub = el('div', 'sub'), gst = el('div', 'sub'), gh = el('button', 'hit');
  gt.append(gn, gsub, gst); gh.onclick = go;
  const acts = el('div', 'acts act'), start = el('button', '', 'Claude'), resume = el('button', '', 'Devam et');
  start.title = "Bu terminalde Claude'u başlat"; resume.title = 'Son Claude oturumunu sürdür';
  start.onclick = () => { pw.write(c.id, 'claude\r'); openCar(c.id); };
  resume.onclick = () => { pw.write(c.id, `claude --resume ${c.resume}\r`); c.resume = null; openCar(c.id); };
  acts.append(resume, start, iconButton('close', 'Terminali kapat', () => closeCar(c.id), 'x'));
  g.append(gs, gt, gh, acts);
  // pit
  const p = el('div', 'card box'); p.dataset.id = c.id;
  const ps = el('div', 'slot'), info = el('div', 'info'), pn = el('div', 'name'), why = el('div', 'why'), wt = el('span'), time = el('time'), msg = el('div', 'msg'), foot = el('div', 'foot act'), ph = el('button', 'hit');
  why.append(wt, time); info.append(pn, why, msg, foot); ph.onclick = go;
  const reply = el('input'); reply.placeholder = 'Sıradaki iş'; reply.setAttribute('aria-label', `${c.name} için sıradaki iş`);
  reply.onkeydown = (e) => {
    if (e.key === 'Escape') reply.blur();
    if (e.key !== 'Enter' || e.isComposing) return;
    const text = reply.value.trim(); if (!text) return;
    reply.value = ''; reply.blur();
    pw.write(c.id, text); setTimeout(() => pw.write(c.id, '\r'), 200); // tek parça gelirse Claude yapıştırma sanıyor
  };
  const answer = el('button', '', 'Cevapla'); answer.onclick = go;
  foot.append(reply, answer); p.append(ps, ph, info);
  // pist
  const t = el('button', 'row-car'); t.dataset.id = c.id; t.onclick = go;
  const tm = el('span'), tn = el('span', 'name'), tt = el('span', 'sub'), tr = el('span', 'time'), tc = el('span'), tl = el('span', 'laps');
  tm.append(tn, tt); tr.append(tc, tl); t.append(numChip(c), tm, tr);
  t.onmouseenter = () => { scene.hover = c.id; }; t.onmouseleave = () => { scene.hover = null; };
  c.ui = {
    idle: { root: g, slot: gs, name: gn, sub: gsub, st: gst, hit: gh, start, resume },
    pit: { root: p, slot: ps, name: pn, why: wt, time, msg, hit: ph, reply, answer },
    racing: { root: t, name: tn, tool: tt, time: tc, laps: tl },
  };
}

function idleText(c) {
  if (c.st.claude) return 'Claude hazır';
  if (c.st.running) return `Çalışıyor: ${c.st.running}`;
  return c.st.fresh ? 'Yeni' : 'Boşta';
}
function place(c) { return short(c.cwd) + (c.branch ? `  (${c.branch})` : ''); }

function refresh(c) {
  const { idle, pit, racing } = c.ui, s = c.st, name = label(c);
  if (s.status === 'idle') {
    put(idle.name, name); put(idle.sub, tail(c.cwd) + (c.branch ? ` (${c.branch})` : '')); put(idle.st, idleText(c)); idle.root.title = `${name}\n${place(c)}`;
    idle.hit.setAttribute('aria-label', `${c.num} ${name} terminalini aç`);
    idle.start.hidden = s.claude || !!s.running; idle.resume.hidden = s.claude || !!s.running || !/^[0-9a-f-]{36}$/.test(c.resume || '');
  } else if (s.status === 'pit') {
    put(pit.name, name); put(pit.why, WHY[s.reason]); put(pit.msg, s.message || place(c)); pit.msg.title = s.message;
    pit.root.className = `card box ${s.reason}${c.id === active ? ' active' : ''}`;
    pit.hit.setAttribute('aria-label', `${c.num} ${name}: ${WHY[s.reason]}. Terminali aç`);
    pit.reply.hidden = !(s.reason === 'done' && s.claude); pit.answer.hidden = s.reason !== 'permission';
  } else { put(racing.name, name); put(racing.tool, s.tool || 'Düşünüyor'); }
  scene.sync(c.id, { zone: s.status, livery: c.livery, num: c.num, name: c.name });
  if (c.pane) {
    put(c.pane.name, name); put(c.pane.sub, tail(c.cwd) + (c.branch ? ` (${c.branch})` : '')); c.pane.sub.title = place(c);
    c.pane.state.className = `state ${s.status} ${s.reason || ''}`;
    put(c.pane.state, s.status === 'racing' ? 'Pistte' : s.status === 'pit' ? WHY[s.reason] : idleText(c));
  }
}
function arrange(parent, nodes) {
  // Yalnızca sırası değişen kartları taşı; yazı yazılan kutunun odağı bozulmasın.
  const keep = new Set(nodes); [...parent.children].forEach((n) => { if (!keep.has(n)) n.remove(); });
  nodes.forEach((n, i) => { if (parent.children[i] !== n) parent.insertBefore(n, parent.children[i] || null); });
}
function render() {
  const all = byNum(), q = pitQueue(), racing = all.filter((c) => c.st.status === 'racing'), idle = all.filter((c) => c.st.status === 'idle');
  arrange($('garage'), idle.map((c) => c.ui.idle.root)); arrange($('pit'), q.map((c) => c.ui.pit.root)); arrange($('tower'), racing.map((c) => c.ui.racing.root));
  put($('n-idle'), String(idle.length)); put($('n-pit'), String(q.length));
  $('next').hidden = !q.length; $('pit-empty').hidden = !!q.length;
  $('tower').hidden = !racing.length; $('track-empty').hidden = !!racing.length;
  put($('track-empty'), all.length ? "Pist boş. Bir terminalde Claude'a iş verince aracı burada tura çıkar." : 'Garaj boş. İlk aracını ⌘N ile getir.');
  for (const c of all) { refresh(c); for (const u of Object.values(c.ui)) u.root.classList.toggle('active', c.id === active); }
  pw.status({ racing: racing.length, pit: q.filter((c) => !(c.id === active && document.hasFocus())).length });
  scene.selected = active; scene.settle(); panel?.drawCar();
}
setInterval(() => {
  const now = Date.now();
  for (const c of cars.values()) {
    if (c.st.status === 'pit') put(c.ui.pit.time, clock(now - c.st.since));
    else if (c.st.status === 'racing') { put(c.ui.racing.time, clock(now - c.st.since)); put(c.ui.racing.laps, `${c.laps || 0} tur`); }
  }
  panel?.drawCar();
}, 500);

// ---------- kokpit ----------
function openCar(id, beside = false) {
  if (!cars.has(id)) return;
  if (open.includes(id)) setOpen(open, id);
  else if (beside && open.length) setOpen([...open, id].slice(-3), id);
  else setOpen(open.length ? open.map((x) => (x === active ? id : x)) : [id], id);
}
function setOpen(next, focus = next[next.length - 1] ?? null) {
  const left = [...new Set([active, ...open])].filter((id) => id && (id !== focus && (id === active || !next.includes(id))));
  for (const id of open) if (!next.includes(id)) { const c = cars.get(id); if (c) { c.term.hide(); c.pane?.root.remove(); c.pane = null; } }
  open = next; if (active) lastActive = active; active = focus;
  // Sonucunu görüp ayrıldığın araç garaja döner.
  for (const id of left) { const c = cars.get(id); if (c) { c.stat = stats.tally(c.stat, c.st.status); c.st = state.apply(c.st, { type: 'ack' }); } }
  const dock = $('dock'); dock.hidden = $('splitter').hidden = !open.length;
  if (!open.length) maxed = false;
  dock.classList.toggle('multi', open.length > 1);
  layoutDock();
  for (const id of open) { const c = cars.get(id); if (!c.pane) buildPane(c); }
  arrange(dock, open.map((id) => cars.get(id).pane.root));
  for (const id of open) { const c = cars.get(id); if (!c.term.el.isConnected) c.term.show(c.pane.body); c.pane.root.classList.toggle('active', id === active); }
  render();
  if (active) cars.get(active).term.x.focus();
}
function buildPane(c) {
  const root = el('div', 'pane'), head = el('div', 'pane-head'), body = el('div', 'term-host'), name = el('div', 'name'), sub = el('div', 'sub'), st = el('div', 'state');
  body.style.cssText = 'flex:1;min-height:0;display:flex;flex-direction:column';
  name.title = 'Adını değiştirmek için çift tıkla';
  name.ondblclick = () => {
    const i = el('input'); i.value = c.name; i.maxLength = 40; i.setAttribute('aria-label', 'Terminal adı'); name.replaceWith(i); i.select();
    let done = false;
    const end = (ok) => { if (done) return; done = true; const v = i.value.trim(); if (ok) { c.named = !!v; c.name = v || state.base(c.cwd); save(); } i.replaceWith(name); refresh(c); c.term.x.focus(); };
    i.onblur = () => end(true); i.onkeydown = (e) => { if (e.key === 'Enter') end(true); if (e.key === 'Escape') end(false); };
  };
  head.append(numChip(c), name, sub, st, iconButton('split', 'Yan yana aç (⌘D)', () => { setOpen(open, c.id); command('split'); }), iconButton('max', 'Büyüt ya da küçült (⇧⌘E)', () => command('max-dock')),
    iconButton('down', 'Gizle (⌘E)', () => setOpen(open.filter((x) => x !== c.id))), iconButton('close', 'Terminali kapat (⌘W)', () => closeCar(c.id)));
  root.append(head, body);
  root.addEventListener('pointerdown', (e) => { if (active !== c.id && !e.target.closest('button')) setOpen(open, c.id); }, true);
  c.pane = { root, body, name, sub, state: st };
}
function layoutDock() {
  const h = $('center').clientHeight;
  $('center').classList.toggle('max-dock', maxed); $('dock').classList.toggle('max', maxed);
  $('dock').style.height = maxed ? '' : Math.round(Math.max(170, Math.min(h - 210, h * settings.dock))) + 'px';
  relayout();
}
function relayout() {
  scene.layout();
  const f = scene.T && scene.visible ? scene.T.infield : null, v = $('view').getBoundingClientRect(), n = $('infield');
  n.hidden = !f; if (f) Object.assign(n.style, { left: f.x - v.left + 'px', top: f.y - v.top + 'px', width: f.w + 'px', height: f.h + 'px' });
}
$('splitter').onpointerdown = (e) => {
  const s = $('splitter'), box = $('center').getBoundingClientRect(); s.setPointerCapture(e.pointerId);
  s.onpointermove = (m) => { maxed = false; settings.dock = Math.max(0.2, Math.min(0.85, (box.bottom - m.clientY) / box.height)); layoutDock(); };
  s.onpointerup = s.onpointercancel = () => { s.onpointermove = null; save(); };
};

function find() {
  const c = cars.get(active); if (!c) return;
  const old = c.pane.root.querySelector('.find'); if (old) { old.querySelector('input').select(); return; }
  const bar = el('div', 'find'), i = el('input'); i.placeholder = 'Terminalde bul'; i.setAttribute('aria-label', 'Terminalde bul');
  const end = () => { bar.remove(); c.term.search.clearDecorations(); c.term.x.focus(); };
  i.oninput = () => c.term.search.findPrevious(i.value, { incremental: true });
  i.onkeydown = (e) => { if (e.key === 'Escape') end(); if (e.key === 'Enter') (e.shiftKey ? c.term.search.findNext(i.value) : c.term.search.findPrevious(i.value)); };
  bar.append(i, iconButton('close', 'Aramayı kapat', end)); c.pane.body.before(bar); i.focus();
}

// ---------- komutlar ----------
function command(name, arg) {
  if (document.querySelector('dialog[open]')) return;
  const list = byNum();
  switch (name) {
    case 'new': return showDialog();
    case 'quick-new': return quickNew();
    case 'open': return openCar(arg);
    case 'close': return active ? closeCar(active) : undefined;
    case 'number': { const c = list.find((x) => x.num === arg); return c && openCar(c.id); }
    case 'next-pit': { const q = pitQueue(); const i = q.findIndex((c) => c.id === active); const c = q[(i + 1) % q.length]; return c && openCar(c.id); }
    case 'step': { if (!list.length) return; const i = list.findIndex((c) => c.id === active); return openCar(list[(i < 0 ? 0 : i + arg + list.length) % list.length].id); }
    case 'toggle-dock': { if (open.length) return setOpen([], null); const id = cars.has(lastActive) ? lastActive : list[0]?.id; return id && openCar(id); }
    case 'max-dock': if (!open.length) return; maxed = !maxed; return layoutDock();
    case 'split': {
      if (!open.length) return command('toggle-dock');
      const next = [...pitQueue(), ...list].find((c) => !open.includes(c.id));
      return next ? openCar(next.id, true) : undefined;
    }
    case 'font': settings.font = arg ? Math.max(9, Math.min(24, settings.font + arg)) : 13; cars.forEach((c) => c.term.font(settings.font)); return save();
    case 'colors': return showColors();
    case 'clear': return cars.get(active)?.term.x.clear();
    case 'find': return find();
    case 'stats': return panel.toggle();
    case 'mute': settings.muted = !settings.muted; showMute(); return save();
  }
}
function showMute() { setMuted(settings.muted); const b = $('mute'); b.replaceChildren(icon(settings.muted ? 'mute' : 'sound')); b.setAttribute('aria-label', settings.muted ? 'Sesi aç' : 'Sesi kapat'); }

// ---------- yeni araç penceresi ----------
function showDialog() {
  const from = cars.get(active) || cars.get(lastActive), pick = freeLivery();
  $('f-cwd').value = short(from ? from.cwd : settings.recents[0] || home); $('f-name').value = ''; $('f-claude').checked = settings.autoClaude;
  $('f-recents').replaceChildren(...settings.recents.slice(0, 5).map((p) => { const b = el('button', '', state.base(p) || '/'); b.type = 'button'; b.title = short(p); b.onclick = () => { $('f-cwd').value = short(p); hint(); }; return b; }));
  $('f-liveries').replaceChildren(...LIVERIES.map((L, i) => {
    const l = el('label'), r = el('input'), cv = el('canvas'); r.type = 'radio'; r.name = 'livery'; r.value = i; r.checked = i === pick;
    cv.width = 144; cv.height = 64; const x = cv.getContext('2d'); x.scale(2, 2); drawCar(x, { x: 36, y: 15, a: 0, len: 66, livery: i, num: 1, dpr: 2 });
    l.append(r, cv, L.name); return l;
  }));
  hint(); $('dialog').showModal(); $('f-cwd').select();
}
const hint = () => { $('f-name').placeholder = state.base(untilde($('f-cwd').value.trim())) || 'Klasör adı kullanılır'; };
$('f-cwd').oninput = hint;
$('f-pick').onclick = async () => { const p = await pw.pickFolder(untilde($('f-cwd').value.trim())); if (p) { $('f-cwd').value = short(p); hint(); } };
$('f-cancel').onclick = () => $('dialog').close();
$('form').onsubmit = () => {
  const cwd = untilde($('f-cwd').value.trim()).replace(/(.)\/+$/, '$1');
  settings.autoClaude = $('f-claude').checked;
  createCar({ cwd, name: $('f-name').value.trim(), livery: +$('form').elements.livery.value, claude: settings.autoClaude }).then((c) => {
    if (c.cwd !== cwd) control(c, 'ana klasörde açıldı, istenen klasör bulunamadı');
    settings.recents = [c.cwd, ...settings.recents.filter((p) => p !== c.cwd)].slice(0, 8); save(); openCar(c.id);
  });
};

// ---------- terminal renkleri ----------
function applyColors(pick) {
  const c = themes.resolve(pick);
  document.documentElement.style.setProperty('--term', c.background);
  cars.forEach((car) => car.term.colors(c));
}
// Seçim terminallerde anında görünür; Kaydet'e basılmazsa eski renklere dönülür.
function showColors() {
  const form = $('col-form'), dlg = $('colors');
  let pick = themes.normalize(settings.colors);
  const paint = (node, c) => { node.style.background = c.background; node.style.color = c.foreground; };
  const span = (text, color) => { const s = el('span', '', text); if (color) s.style.color = color; return s; };
  const show = () => {
    const c = themes.resolve(pick), box = $('col-preview'), cursor = span(' '); cursor.style.background = c.cursor;
    for (const k of themes.CUSTOM) form.elements[k].value = c[k];
    $('col-reset').disabled = Object.keys(pick).length === 1;
    paint(box, c);
    box.replaceChildren(span('~/proje', c.blue), span(' (main)', c.magenta), ' npm test\n', span('✓ 24 test geçti', c.green), '  ', span('✗ 1 hata', c.red), '  ', span('! 2 uyarı', c.yellow), '\n', span('~/proje', c.blue), ' ', cursor);
    applyColors(pick);
  };
  $('col-themes').replaceChildren(...Object.entries(themes.THEMES).map(([id, t]) => {
    const l = el('label'), r = el('input'), dots = el('span', 'dots'); r.type = 'radio'; r.name = 'theme'; r.value = id; r.checked = id === pick.theme;
    r.onchange = () => { pick = { theme: id }; show(); };
    dots.append(...['red', 'yellow', 'green', 'blue', 'magenta'].map((k) => { const d = el('i'); d.style.background = t.colors[k]; return d; }));
    paint(l, t.colors); l.append(r, el('span', '', t.name), dots); return l;
  }));
  for (const k of themes.CUSTOM) form.elements[k].oninput = (e) => { pick = themes.normalize({ ...pick, [k]: e.target.value }); show(); };
  $('col-reset').onclick = () => { pick = { theme: pick.theme }; show(); };
  $('col-cancel').onclick = () => dlg.close('');
  dlg.onclose = () => { if (dlg.returnValue === 'ok') { settings.colors = pick; save(); } applyColors(settings.colors); cars.get(active)?.term.x.focus(); };
  dlg.returnValue = ''; show(); dlg.showModal();
}

// ---------- başlangıç ----------
async function main() {
  const { state: saved, home: h } = await pw.load();
  home = h; Object.assign(settings, saved?.settings);
  await Promise.all(['600 17px "Barlow Condensed"', '700 17px "Barlow Condensed"', '400 14px Barlow', '600 14px Barlow'].map((f) => document.fonts.load(f, 'AğışÖ1')));
  scene = new Scene({
    ground: $('ground'), overlay: $('overlay'), view: $('view'),
    slot: (id, zone) => cars.get(id)?.ui[zone]?.slot, clip: (zone) => $(zone === 'pit' ? 'pit' : 'garage'),
    lane: () => $('pit').getBoundingClientRect().left + 21,
    onLap: (id) => { const c = cars.get(id); if (c) c.laps = (c.laps || 0) + 1; }, onArrive: () => {},
  });
  settings.colors = themes.normalize(settings.colors); applyColors(settings.colors);
  settings.stats = { hidden: false, week: false, ...settings.stats };
  panel = new StatsPanel({ root: $('stats'), usage: pw.usage, car: () => cars.get(active), cars: () => [...cars.values()], changed: () => { scene.settle(); save(); }, saved: save }, settings.stats);
  showMute(); layoutDock();
  pw.onData((id, d) => cars.get(id)?.term.x.write(d));
  pw.onHook((id, name, data) => { const c = cars.get(id); if (c) { if (name === 'UserPromptSubmit') c.laps = 0; if (name === 'SessionStart') c.context = null; dispatch(c, { type: 'hook', name, data }); } });
  pw.onLimits((id, d) => { const c = cars.get(id); if (c && d.context != null) c.context = d.context; panel.setLimits(d.limits); });
  pw.onExit((id) => { const c = cars.get(id); if (c) { control(c, 'yarıştan çekildi, terminal kapandı'); removeCar(id); } });
  pw.onCommand(command);
  pw.onVisible((v) => { scene.running = v; scene.dirty = true; });
  $('new').onclick = () => showDialog(); $('mute').onclick = () => command('mute'); $('palette').append(icon('palette')); $('palette').onclick = () => command('colors'); $('next').onclick = () => command('next-pit');
  addEventListener('resize', layoutDock);
  for (const n of ['garage', 'pit']) $(n).addEventListener('scroll', () => { scene.dirty = true; });
  const at = (e) => scene.hit(e.clientX, e.clientY);
  $('view').addEventListener('click', (e) => { if (e.target.closest('button')) return; const id = at(e); if (id) openCar(id, e.metaKey); });
  $('view').addEventListener('mousemove', (e) => { if (e.target.closest('button')) return; const id = at(e); scene.hover = id; $('view').style.cursor = id ? 'pointer' : ''; });
  matchMedia(`(resolution: ${devicePixelRatio}dppx)`).addEventListener('change', () => { scene.repaint(); relayout(); });
  // state.json'daki `boot` komutu bir kez çalışır; save() onu geri yazmaz.
  for (const c of saved?.cars || []) await createCar(c);
  render();
}
main();
