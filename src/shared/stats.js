// Terminal başına süre ve sayaçlar. Uygulama açıldığından beri tutulur.
const fresh = (now = Date.now()) => ({ racing: 0, pit: 0, jobs: 0, tools: 0, mark: now });

// Durum değişmeden önce çağrılır: geçen süreyi eski duruma yazar.
function tally(s, before, ev, now = Date.now()) {
  const n = { ...s, mark: now };
  if (before === 'racing' || before === 'pit') n[before] += Math.max(0, now - s.mark);
  if (ev?.type === 'hook' && ev.name === 'UserPromptSubmit') n.jobs++;
  if (ev?.type === 'hook' && ev.name === 'PreToolUse') n.tools++;
  return n;
}
function sum(list) {
  return list.reduce((a, s) => ({ racing: a.racing + s.racing, pit: a.pit + s.pit, jobs: a.jobs + s.jobs, tools: a.tools + s.tools }), { racing: 0, pit: 0, jobs: 0, tools: 0 });
}
// Boşta duran oturumlar eski yüzdeyi yineleyebilir: aynı pencerede yüksek olan, farklı pencerede yeni olan geçerli.
const SLACK = 5 * 60 * 1000;
function mergeLimits(old = {}, next = {}, now = Date.now()) {
  const out = {};
  for (const k of ['five_hour', 'seven_day', 'spend_limit']) {
    const [a, b] = [old[k], next[k]].map((w) => (w && w.resets > now ? w : null));
    if (!a || !b) { if (a || b) out[k] = a || b; continue; }
    out[k] = b.resets > a.resets + SLACK ? b : b.resets < a.resets - SLACK ? a : { used: Math.max(a.used, b.used), resets: b.resets };
  }
  return out;
}
module.exports = { fresh, tally, sum, mergeLimits };
