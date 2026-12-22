// Sağ alttaki canlı istatistik paneli.
import { tally, sum, mergeLimits } from '../shared/stats.js';

const short = new Intl.NumberFormat('tr', { notation: 'compact', maximumFractionDigits: 1 });
const compact = { format: (n) => short.format(n).replace(/\sB$/, ' bin') }; // "B" milyar sanılabiliyor
const full = new Intl.NumberFormat('tr');
const KEYS = ['out', 'fresh', 'cached'];
const total = (models) => Object.values(models).reduce((a, m) => { for (const k of KEYS) a[k] += m[k]; return a; }, { out: 0, fresh: 0, cached: 0 });
const span = (ms) => { const s = Math.floor(ms / 1000), h = Math.floor(s / 3600), m = Math.floor(s / 60) % 60; return h ? `${h} sa ${m} dk` : m ? `${m} dk ${s % 60} sn` : `${s} sn`; };
const until = (at, now) => {
  const min = Math.max(1, Math.ceil((at - now) / 60000));
  if (min < 24 * 60) return min < 60 ? `${min} dk sonra` : `${Math.floor(min / 60)} sa ${min % 60} dk sonra`;
  return new Date(at).toLocaleDateString('tr', { weekday: 'long' }) + ' ' + new Date(at).toLocaleTimeString('tr', { hour: '2-digit', minute: '2-digit' });
};
// claude-opus-5-5 → Opus 5.5
export const modelName = (id) => { const [name, ...v] = id.replace(/^claude-/, '').replace(/-\d{8}$/, '').split('-'); return name.charAt(0).toUpperCase() + name.slice(1) + (v.length ? ' ' + v.join('.') : ''); };

export class StatsPanel {
  // host: { root, usage(sessions), car(), cars(), changed(), saved() }
  constructor(host, prefs) {
    this.host = host; this.prefs = prefs; this.data = null; this.hover = null; this.busy = false;
    const q = (s) => host.root.querySelector(s);
    this.ui = { toggle: q('#st-toggle'), body: q('#st-body'), car: q('#st-car'), carList: q('#st-car-list'), title: q('#st-title'), range: q('#st-range'), limits: q('#st-limits'), tiles: q('#st-tiles'), bars: q('#st-bars'), models: q('#st-models') };
    this.ui.toggle.onclick = () => this.toggle();
    this.ui.range.onclick = () => { this.prefs.week = !this.prefs.week; this.drawUsage(); host.changed(); };
    this.carRows = this.rows(this.ui.carList, ['Çalışma', 'Bekleme', 'Verilen iş', 'Araç çağrısı', 'Yazılan token', 'Bağlam']);
    this.tiles = [['Yazılan', "Claude'un ürettiği token"], ['Okunan', 'Claude\'a ilk kez gönderilen token'], ['Önbellek', 'Önbellekten yeniden okunan token']].map(([name, tip]) => {
      const d = document.createElement('div'), v = document.createElement('b'), l = document.createElement('span'); l.textContent = name; d.title = tip; d.append(v, l); this.ui.tiles.append(d); return v;
    });
    this.show(); setInterval(() => { this.drawLimits(); this.refresh(); }, 3000);
  }
  rows(parent, names) {
    return names.map((n) => { const k = document.createElement('dt'), v = document.createElement('dd'); k.textContent = n; parent.append(k, v); return v; });
  }
  toggle() { this.prefs.hidden = !this.prefs.hidden; this.show(); this.host.changed(); }
  show() {
    this.ui.body.hidden = !!this.prefs.hidden; this.ui.toggle.setAttribute('aria-expanded', String(!this.prefs.hidden));
    if (!this.prefs.hidden) { this.drawCar(); this.drawLimits(); this.drawUsage(); this.refresh(); }
  }
  setLimits(next) {
    const merged = mergeLimits(this.prefs.limits, next);
    if (JSON.stringify(merged) === JSON.stringify(this.prefs.limits)) return;
    this.prefs.limits = merged; this.drawLimits(); this.host.saved();
  }
  drawLimits() {
    if (this.prefs.hidden) return;
    const now = Date.now(), cur = mergeLimits(this.prefs.limits, {}, now), root = this.ui.limits;
    const list = [['five_hour', '5 saatlik limit'], ['seven_day', 'Haftalık limit'], ['spend_limit', 'Harcama limiti']].filter(([k]) => cur[k]);
    root.replaceChildren(...list.map(([k, name]) => {
      const { used, resets } = cur[k], pct = Math.round(used), d = document.createElement('div'), n = document.createElement('span'), v = document.createElement('b'), m = document.createElement('i'), f = document.createElement('u'), r = document.createElement('small');
      n.textContent = name; v.textContent = `%${pct}`; f.style.width = Math.min(100, used) + '%'; m.append(f); r.textContent = `${until(resets, now)} sıfırlanır`;
      m.setAttribute('role', 'meter'); m.setAttribute('aria-label', name); m.setAttribute('aria-valuemin', 0); m.setAttribute('aria-valuemax', 100); m.setAttribute('aria-valuenow', Math.min(100, pct));
      d.classList.toggle('high', used >= 90); d.append(n, v, m, r); return d;
    }));
    if (!list.length) { const p = document.createElement('p'); p.className = 'st-note'; p.textContent = "Limitler, Claude aboneliğinde ilk yanıttan sonra görünür."; root.append(p); }
  }
  async refresh() {
    if (this.busy || this.prefs.hidden || document.hidden) return;
    this.busy = true;
    try { this.data = (await this.host.usage(this.host.cars().map((c) => c.st.sessionId).filter(Boolean))) || this.data; } catch { /* sonraki turda yeniden dene */ }
    this.busy = false; this.drawUsage(); this.drawCar();
  }
  put(n, t) { if (n.textContent !== t) n.textContent = t; }

  // Seçili terminal; hiçbiri açık değilse hepsinin toplamı.
  drawCar() {
    if (this.prefs.hidden) return;
    const c = this.host.car(), list = c ? [c] : this.host.cars(), now = Date.now();
    const s = sum(list.map((x) => tally(x.stat, x.st.status, null, now)));
    const used = [...new Set(list.map((x) => x.st.sessionId))].map((id) => this.data?.sessions[id]).filter(Boolean);
    this.put(this.ui.car, c ? `${c.num} ${c.name}` : 'Tüm terminaller');
    const v = [span(s.racing), span(s.pit), String(s.jobs), String(s.tools), used.length ? compact.format(used.reduce((a, u) => a + u.out, 0)) : '–', c && used.length ? (c.context != null ? `%${Math.round(c.context)} · ` : '') + compact.format(used[0].context) : '–'];
    v.forEach((t, i) => this.put(this.carRows[i], t));
  }
  drawUsage() {
    if (this.prefs.hidden) return;
    const { ui } = this, days = this.data?.days;
    if (!days) { this.put(ui.title, 'Kullanım okunuyor…'); return; }
    const pick = this.hover != null ? [days[this.hover]] : this.prefs.week ? days : days.slice(-1);
    const date = (d) => new Date(d + 'T12:00');
    this.put(ui.title, this.hover != null ? date(days[this.hover].day).toLocaleDateString('tr', { day: 'numeric', month: 'long', weekday: 'long' }) : this.prefs.week ? 'Claude · Son 7 gün' : 'Claude · Bugün');
    this.put(ui.range, this.prefs.week ? 'Bugünü göster' : '7 günü göster');
    const models = {};
    for (const d of pick) for (const [m, u] of Object.entries(d.models)) { const t = (models[m] ??= { out: 0, fresh: 0, cached: 0 }); for (const k of KEYS) t[k] += u[k]; }
    const t = total(models);
    KEYS.forEach((k, i) => { this.put(this.tiles[i], compact.format(t[k])); this.tiles[i].title = full.format(t[k]); });
    const names = Object.keys(models).sort((a, b) => models[b].out - models[a].out);
    this.put(ui.models, names.length ? names.slice(0, 3).map((m) => `${modelName(m)}: ${compact.format(models[m].out)}`).join(' · ') + (names.length > 3 ? ` · +${names.length - 3}` : '') : 'Kullanım yok');
    if (!ui.bars.children.length) days.forEach((_, i) => {
      const b = document.createElement('div'), bar = document.createElement('i'), l = document.createElement('span'); b.append(bar, l); b.tabIndex = 0; b.setAttribute('role', 'img');
      b.onmouseenter = b.onfocus = () => { this.hover = i; this.drawUsage(); }; b.onmouseleave = b.onblur = () => { this.hover = null; this.drawUsage(); };
      ui.bars.append(b);
    });
    const outs = days.map((d) => total(d.models).out), max = Math.max(1, ...outs);
    [...ui.bars.children].forEach((b, i) => {
      const [bar, l] = b.children; bar.style.height = outs[i] ? Math.max(2, (outs[i] / max) * 34) + 'px' : '0';
      this.put(l, date(days[i].day).toLocaleDateString('tr', { weekday: 'short' }));
      b.classList.toggle('on', this.hover != null ? i === this.hover : this.prefs.week || i === days.length - 1);
      b.setAttribute('aria-label', `${date(days[i].day).toLocaleDateString('tr', { day: 'numeric', month: 'long' })}: ${full.format(outs[i])} token yazıldı`);
    });
  }
}
