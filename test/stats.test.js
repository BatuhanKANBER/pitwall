const test = require('node:test');
const assert = require('node:assert');
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');
const { fresh, tally, sum } = require('../src/shared/stats');
const { Usage } = require('../src/main/usage');

const now = new Date(2026, 11, 22, 15);
const line = (id, out, over = {}) => JSON.stringify({ type: 'assistant', timestamp: now.toISOString(), message: { id, model: 'claude-opus-5-5', usage: { input_tokens: 1, cache_creation_input_tokens: 2, cache_read_input_tokens: 10, output_tokens: out } }, ...over }) + '\n';
function setup(t) {
  const root = fs.mkdtempSync(path.join(os.tmpdir(), 'pw-usage-')); t.after(() => fs.rmSync(root, { recursive: true }));
  fs.mkdirSync(path.join(root, 'p/s1/subagents'), { recursive: true });
  const write = (f, s, flag = 'w') => { const p = path.join(root, 'p', f); fs.writeFileSync(p, s, { flag }); fs.utimesSync(p, now, now); };
  return { u: new Usage(root), write };
}
const today = (r) => r.days.at(-1).models['claude-opus-5-5'];

test('süreler geçilen duruma yazılır, garaj sayılmaz', () => {
  let s = fresh(0);
  s = tally(s, 'idle', { type: 'hook', name: 'UserPromptSubmit' }, 100);
  s = tally(s, 'racing', { type: 'hook', name: 'PreToolUse' }, 400);
  s = tally(s, 'racing', { type: 'hook', name: 'Stop' }, 1100);
  s = tally(s, 'pit', { type: 'ack' }, 1600);
  assert.deepEqual(sum([s, s]), { racing: 2000, pit: 1000, jobs: 2, tools: 2 });
});
test('bölünen ve kopyalanan mesajlar bir kez sayılır', (t) => {
  const { u, write } = setup(t);
  write('s1.jsonl', line('a', 5) + line('a', 5) + line('b', 7)); write('s2.jsonl', line('a', 5));
  const r = u.collect(['s1'], now);
  assert.deepEqual(today(r), { out: 12, fresh: 6, cached: 20 });
  assert.deepEqual(r.sessions.s1, { out: 12, fresh: 6, cached: 20, context: 13 });
});
test('yarım satır tamamlanınca sayılır, alt ajanlar oturuma eklenir', (t) => {
  const { u, write } = setup(t), l = line('b', 7);
  write('s1.jsonl', line('a', 5) + l.slice(0, 40)); assert.equal(today(u.collect([], now)).out, 5);
  write('s1.jsonl', l.slice(40), 'a'); write('s1/subagents/x.jsonl', line('c', 1, { isSidechain: true }));
  const r = u.collect(['s1'], now);
  assert.equal(today(r).out, 13); assert.equal(r.sessions.s1.out, 13);
});
test('eski günler, bozuk satırlar ve boş klasör', (t) => {
  const { u, write } = setup(t);
  write('s1.jsonl', '{bozuk "type":"assistant" "usage"\n' + line('a', 5, { timestamp: new Date(2026, 10, 1).toISOString() }));
  const r = u.collect([], now); assert.equal(r.days.length, 7); assert.ok(r.days.every((d) => !Object.keys(d.models).length));
  assert.equal(new Usage('/yok/boyle').collect([], now).days.length, 7);
});
test('limitler: eski oturum yeni yüzdeyi ezmez, süresi dolan pencere düşer', () => {
  const { mergeLimits } = require('../src/shared/stats'), H = 3600e3, w = (used, resets) => ({ five_hour: { used, resets } });
  assert.equal(mergeLimits(w(40, 2 * H), w(10, 2 * H), 0).five_hour.used, 40);
  assert.equal(mergeLimits(w(90, 1 * H), w(3, 6 * H), 0).five_hour.used, 3);
  assert.equal(mergeLimits(w(3, 6 * H), w(90, 1 * H), 0).five_hour.used, 3);
  assert.deepEqual(mergeLimits(w(90, 1 * H), {}, 2 * H), {});
});
test('durum satırı limitleri iletir ve kullanıcının kendi satırını korur', async (t) => {
  const { startHookServer } = require('../src/main/hooks'), { execFile } = require('node:child_process');
  const home = fs.mkdtempSync('/tmp/pw-'); t.after(() => fs.rmSync(home, { recursive: true }));
  let got; const h = startHookServer(home, () => {}, { script: path.join(__dirname, '../src/shell/statusline.sh'), onStatus: (id, d) => { got = [id, d]; } }); t.after(() => h.close());
  const cmd = JSON.parse(fs.readFileSync(h.settings)).statusLine.command, input = JSON.stringify({ model: { display_name: 'X' }, context_window: { used_percentage: 8 }, rate_limits: { five_hour: { used_percentage: 23.5, resets_at: 100 } } });
  await new Promise((r) => setTimeout(r, 50));
  const go = () => new Promise((r) => { const p = execFile('/bin/sh', ['-c', cmd], { cwd: home, env: { PATH: '/usr/bin:/bin', HOME: home, PITWALL_SOCK: h.sock, PITWALL_ID: 'abc' } }, (e, out) => r([e, out])); p.stdin.end(input); });
  assert.deepEqual(await go(), [null, '']);
  assert.deepEqual(got, ['abc', { limits: { five_hour: { used: 23.5, resets: 100000 } }, context: 8 }]);
  fs.mkdirSync(path.join(home, '.claude')); fs.writeFileSync(path.join(home, '.claude/settings.json'), JSON.stringify({ statusLine: { type: 'command', command: 'echo "benim: $(cat | wc -c | tr -d \' \')"' } }));
  assert.deepEqual(await go(), [null, `benim: ${input.length}\n`]);
});
