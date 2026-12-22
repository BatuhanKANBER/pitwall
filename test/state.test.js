const test = require('node:test');
const assert = require('node:assert');
const { initial, apply } = require('../src/shared/state');

const hook = (name, data = {}) => ({ type: 'hook', name, data });
const title = (text) => ({ type: 'title', text });
const run = (...evs) => evs.reduce((t, e, i) => apply(t, e, 1000 + i), initial());
const at = (t) => [t.status, t.reason];

test('yeni terminal garajda, Claude açılınca da garajda', () => {
  assert.deepEqual(at(initial()), ['idle', null]);
  assert.deepEqual(at(run(hook('SessionStart', { source: 'startup' }))), ['idle', null]);
});
test('prompt -> pist, Stop -> pit, görüldü -> garaj', () => {
  let t = run(hook('SessionStart'), hook('UserPromptSubmit'));
  assert.equal(t.status, 'racing');
  t = apply(t, hook('Stop', { last_assistant_message: 'Bitti' }));
  assert.deepEqual([...at(t), t.message], ['pit', 'done', 'Bitti']);
  assert.equal(apply(t, { type: 'ack' }).status, 'idle');
});
test('izin isteği: görmek yetmez, başlık yeniden çalışınca piste döner', () => {
  let t = run(hook('UserPromptSubmit'), title('◐ iş'), hook('PreToolUse', { tool_name: 'Bash' }), title('✳ iş'),
    hook('PermissionRequest', { tool_name: 'Bash', tool_input: { command: 'touch a' } }));
  assert.deepEqual([...at(t), t.message], ['pit', 'permission', 'Bash: touch a']);
  assert.equal(apply(t, { type: 'ack' }).status, 'pit');
  assert.equal(apply(t, title('◑ iş')).status, 'racing');
});
test('paralel araç çağrısı bekleyen izni gizlemez', () => {
  const t = run(hook('PermissionRequest', { tool_name: 'Bash' }), hook('PreToolUse', { tool_name: 'Read' }), hook('PostToolUse', { tool_name: 'Read' }));
  assert.deepEqual(at(t), ['pit', 'permission']);
  assert.equal(apply(t, hook('PostToolUse', { tool_name: 'Bash' })).status, 'racing');
});
test('Esc ile kesme: Stop gelmez, araç garaja döner', () => {
  const t = run(hook('UserPromptSubmit'), title('◐ iş'), title('✳ iş'));
  assert.equal(t.status, 'racing');
  assert.equal(apply(t, { type: 'settled' }).status, 'idle');
});
test('Stop sonrası gecikmiş başlık karesi aracı piste atmaz', () => {
  assert.equal(run(hook('UserPromptSubmit'), title('◐ iş'), hook('Stop'), title('◑ iş'), title('✳ iş')).status, 'pit');
});
test('hook yoksa başlıktan çalışır', () => {
  let t = run({ type: 'run', command: 'claude' }, title('✳ Claude Code'), title('⠂ iş'));
  assert.equal(t.status, 'racing');
  t = apply(apply(t, title('✳ iş')), { type: 'settled' });
  assert.deepEqual(at(t), ['pit', 'done']);
});
test('zil: istemdeyken yok sayılır, komut çalışırken pite sokar', () => {
  assert.equal(run({ type: 'bell' }).status, 'idle');
  const t = run({ type: 'run', command: 'make' }, { type: 'bell' }, { type: 'prompt' });
  assert.deepEqual(at(t), ['pit', 'bell']);
  assert.equal(run({ type: 'bell', explicit: true, message: 'x' }).status, 'pit');
});
test('idle_prompt görülmüş aracı pite geri çekmez', () => {
  const t = run(hook('UserPromptSubmit'), hook('Stop'), { type: 'ack' }, hook('Notification', { notification_type: 'idle_prompt' }));
  assert.equal(t.status, 'idle');
});
test('Claude çökerse kabuk istemi aracı garaja alır', () => {
  const t = run(hook('UserPromptSubmit'), { type: 'prompt' });
  assert.deepEqual([t.status, t.claude], ['idle', false]);
});
test('soru sorma pite sokar, bekleme süresi sıfırlanmaz', () => {
  const t = run(hook('UserPromptSubmit'), hook('PreToolUse', { tool_name: 'AskUserQuestion', tool_input: { questions: [{ question: 'Hangisi?' }] } }),
    hook('PermissionRequest', { tool_name: 'AskUserQuestion' }));
  assert.deepEqual([...at(t), t.since], ['pit', 'permission', 1001]);
});
