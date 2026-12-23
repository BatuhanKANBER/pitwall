// Terminal renkleri: hazır temalar ve kullanıcının üzerine yazdığı renkler.
const ANSI = ['black', 'red', 'green', 'yellow', 'blue', 'magenta', 'cyan', 'white', 'brightBlack', 'brightRed', 'brightGreen', 'brightYellow', 'brightBlue', 'brightMagenta', 'brightCyan', 'brightWhite'];
const make = (name, background, foreground, cursor, selectionBackground, ansi) => ({
  name, colors: { background, foreground, cursor, cursorAccent: background, selectionBackground, ...Object.fromEntries(ansi.split(' ').map((c, i) => [ANSI[i], '#' + c])) },
});

const THEMES = {
  pitwall: make('Pit Wall', '#0e1314', '#e4e9e3', '#ffd23f', '#48606b', '1b2225 ff6b5e 5fdc94 ffd23f 6ea3ff c79bff 62d6d6 d8ded8 77858a ff8f85 8df0b4 ffe180 9bc0ff dcc0ff 95ecec ffffff'),
  black: make('Siyah', '#000000', '#f2f2f2', '#ffffff', '#4d4d4d', '1a1a1a ff5f56 4be37a ffd75f 6c9eff d787ff 5fd7d7 d9d9d9 808080 ff8780 7df0a0 ffe58f 9abdff e5afff 8fe9e9 ffffff'),
  dracula: make('Dracula', '#282a36', '#f8f8f2', '#f8f8f2', '#44475a', '21222c ff5555 50fa7b f1fa8c bd93f9 ff79c6 8be9fd f8f8f2 6272a4 ff6e6e 69ff94 ffffa5 d6acff ff92df a4ffff ffffff'),
  nord: make('Nord', '#2e3440', '#d8dee9', '#d8dee9', '#4c566a', '3b4252 bf616a a3be8c ebcb8b 81a1c1 b48ead 88c0d0 e5e9f0 4c566a bf616a a3be8c ebcb8b 81a1c1 b48ead 8fbcbb eceff4'),
  solarized: make('Solarized', '#002b36', '#93a1a1', '#93a1a1', '#0f5264', '073642 dc322f 859900 b58900 268bd2 d33682 2aa198 eee8d5 586e75 cb4b16 859900 b58900 839496 6c71c4 93a1a1 fdf6e3'),
  light: make('Açık', '#fafafa', '#24292e', '#0550ae', '#b6d4f5', '24292e c4262e 1a7f37 8a6100 0550ae 8250df 1b7c83 6e7781 57606a a40e26 116329 6f4e00 0969da 6639ba 136a70 24292e'),
};
const CUSTOM = ['background', 'foreground', 'cursor'];
const isHex = (c) => typeof c === 'string' && /^#[0-9a-f]{6}$/i.test(c);

// Kayıttan gelen seçimi doğrular; bilinmeyen tema ya da bozuk renk varsayılana döner.
function normalize(pick) {
  const out = { theme: Object.hasOwn(THEMES, pick?.theme) ? pick.theme : 'pitwall' };
  for (const k of CUSTOM) if (isHex(pick?.[k]) && pick[k].toLowerCase() !== THEMES[out.theme].colors[k]) out[k] = pick[k].toLowerCase();
  return out;
}
function mix(a, b, t) {
  const at = (hex, i) => parseInt(hex.slice(i, i + 2), 16);
  return '#' + [1, 3, 5].map((i) => Math.round(at(a, i) + (at(b, i) - at(a, i)) * t).toString(16).padStart(2, '0')).join('');
}
// xterm.js'in beklediği tema nesnesi.
function resolve(pick) {
  const { theme, ...own } = normalize(pick), colors = { ...THEMES[theme].colors, ...own };
  colors.cursorAccent = colors.background;
  // Temanın seçim rengi yeni zeminde kaybolabilir; zemin ile yazı arasından türet.
  if (own.background || own.foreground) colors.selectionBackground = mix(colors.background, colors.foreground, 0.3);
  return colors;
}

module.exports = { THEMES, CUSTOM, normalize, resolve };
