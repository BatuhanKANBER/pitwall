const test = require('node:test');
const assert = require('node:assert');
const { THEMES, normalize, resolve } = require('../src/shared/themes');

test('her tema 21 geçerli renk içerir', () => {
  for (const [id, t] of Object.entries(THEMES)) {
    assert.equal(Object.keys(t.colors).length, 21, id);
    for (const [k, c] of Object.entries(t.colors)) assert.match(c, /^#[0-9a-f]{6}$/, `${id}.${k}`);
  }
});
test('kayıt yoksa ya da bozuksa varsayılan tema kullanılır', () => {
  for (const bad of [undefined, null, {}, { theme: 'yok' }, { theme: 'constructor' }, { background: 'red' }, { cursor: 5 }]) {
    assert.deepEqual(normalize(bad), { theme: 'pitwall' });
    assert.deepEqual(resolve(bad), THEMES.pitwall.colors);
  }
});
test('özel renkler temanın üzerine yazılır, gerisi korunur', () => {
  const c = resolve({ theme: 'nord', background: '#101010', cursor: '#FF0000' });
  assert.equal(c.background, '#101010'); assert.equal(c.cursorAccent, '#101010'); assert.equal(c.cursor, '#ff0000');
  assert.equal(c.foreground, THEMES.nord.colors.foreground); assert.equal(c.red, THEMES.nord.colors.red);
  assert.notEqual(c.selectionBackground, c.background);
  assert.equal(THEMES.nord.colors.background, '#2e3440');
});
test('temayla aynı olan özel renk saklanmaz', () => {
  assert.deepEqual(normalize({ theme: 'black', background: '#000000', foreground: '#00ff00' }), { theme: 'black', foreground: '#00ff00' });
});
