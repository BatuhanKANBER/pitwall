// xterm.js sarmalayıcısı. Terminal ekranda olmasa da çıktıyı işler; böylece bildirimler kaçmaz.
import { Terminal } from '@xterm/xterm';
import { FitAddon } from '@xterm/addon-fit';
import { WebglAddon } from '@xterm/addon-webgl';
import { WebLinksAddon } from '@xterm/addon-web-links';
import { SearchAddon } from '@xterm/addon-search';
import { Unicode11Addon } from '@xterm/addon-unicode11';

const theme = {
  background: '#0e1314', foreground: '#e4e9e3', cursor: '#ffd23f', cursorAccent: '#0e1314', selectionBackground: '#48606b',
  black: '#1b2225', red: '#ff6b5e', green: '#5fdc94', yellow: '#ffd23f', blue: '#6ea3ff', magenta: '#c79bff', cyan: '#62d6d6', white: '#d8ded8',
  brightBlack: '#77858a', brightRed: '#ff8f85', brightGreen: '#8df0b4', brightYellow: '#ffe180', brightBlue: '#9bc0ff', brightMagenta: '#dcc0ff', brightCyan: '#95ecec', brightWhite: '#ffffff',
};

export class Term {
  // on: { event(ev), cwd(path), link(url), claude() }
  constructor(id, fontSize, on) {
    this.id = id;
    this.el = document.createElement('div');
    this.el.className = 'term';
    const x = (this.x = new Terminal({
      cols: 110, rows: 30, allowProposedApi: true, fontFamily: '"SF Mono", Menlo, Monaco, monospace', fontSize, lineHeight: 1.18,
      scrollback: 8000, theme, cursorBlink: true, minimumContrastRatio: 3,
      linkHandler: { activate: (_e, url) => on.link(url) },
    }));
    x.loadAddon((this.fitAddon = new FitAddon()));
    x.loadAddon((this.search = new SearchAddon()));
    x.loadAddon(new WebLinksAddon((_e, url) => on.link(url)));
    x.loadAddon(new Unicode11Addon()); x.unicode.activeVersion = '11';

    x.onData((d) => window.pw.write(id, d));
    x.onBinary((d) => window.pw.write(id, d));
    x.onResize(({ cols, rows }) => window.pw.resize(id, cols, rows));
    x.onTitleChange((text) => on.event({ type: 'title', text }));
    x.onBell(() => on.event({ type: 'bell' }));
    const osc = (code, fn) => x.parser.registerOscHandler(code, fn);
    osc(7770, (s) => {
      if (s.startsWith('cwd=')) { on.cwd(s.slice(4)); on.event({ type: 'prompt' }); } else if (s.startsWith('run=')) on.event({ type: 'run', command: s.slice(4) });
      return true;
    });
    osc(9, (s) => { if (!/^\d+(;|$)/.test(s)) on.event({ type: 'bell', explicit: true, message: s }); return true; }); // iTerm2 bildirimi
    osc(777, (s) => { const p = s.split(';'); if (p[0] === 'notify') on.event({ type: 'bell', explicit: true, message: p.slice(1).filter(Boolean).join(': ') }); return true; });

    x.attachCustomKeyEventHandler((e) => {
      // Shift+Enter Claude'da yeni satır açar.
      if (e.key === 'Enter' && e.shiftKey && !e.metaKey && !e.ctrlKey && !e.altKey && on.claude()) {
        e.preventDefault(); if (e.type === 'keydown') window.pw.write(id, '\x1b\r'); return false;
      }
      return true;
    });
    this.el.addEventListener('dragover', (e) => e.preventDefault());
    this.el.addEventListener('drop', (e) => {
      e.preventDefault();
      const paths = [...e.dataTransfer.files].map((f) => window.pw.filePath(f)).filter(Boolean).map((p) => `'${p.replace(/'/g, `'\\''`)}'`);
      if (paths.length) { x.paste(paths.join(' ') + ' '); x.focus(); }
    });
    this.ro = new ResizeObserver(() => { cancelAnimationFrame(this.raf); this.raf = requestAnimationFrame(() => this.fit()); });
  }
  show(parent) {
    parent.append(this.el);
    if (!this.opened) { this.opened = true; this.x.open(this.el); }
    if (!this.gl) try {
      this.gl = new WebglAddon(); this.gl.onContextLoss(() => { this.gl?.dispose(); this.gl = null; }); this.x.loadAddon(this.gl);
    } catch { this.gl = null; } // WebGL yoksa DOM çizimi yeterli
    this.ro.observe(this.el); this.fit();
  }
  hide() { this.ro.disconnect(); this.gl?.dispose(); this.gl = null; this.el.remove(); }
  fit() { if (this.el.clientWidth > 60 && this.el.clientHeight > 40) this.fitAddon.fit(); }
  font(size) { this.x.options.fontSize = size; this.fit(); }
  dispose() { this.hide(); this.x.dispose(); }
}
