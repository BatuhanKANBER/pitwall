const { app, BrowserWindow, Menu, Notification, dialog, ipcMain, shell } = require('electron');
const fs = require('fs');
const os = require('os');
const path = require('path');
const pty = require('node-pty');
const { startHookServer } = require('./hooks');
const { startUsage } = require('./usage');

const ROOT = path.join(__dirname, '..', '..');
const SHELL_DIR = path.join(ROOT, 'src', 'shell');
const ptys = new Map();
let win = null;
let hooks = null;
let busy = 0; // pistteki araç sayısı, çıkışta uyarmak için
let quitting = false;

app.setName('Pit Wall');
if (!app.requestSingleInstanceLock()) app.quit();
app.on('second-instance', () => showWindow());

const send = (channel, ...args) => { if (win && !win.isDestroyed()) win.webContents.send(channel, ...args); };
const statePath = () => path.join(app.getPath('userData'), 'state.json');

function showWindow() {
  if (!win) return createWindow();
  if (win.isMinimized()) win.restore();
  win.show();
  win.focus();
}

// ---------- terminaller ----------

function isDir(p) { try { return fs.statSync(p).isDirectory(); } catch { return false; } }

function shellEnv(id) {
  const env = {};
  for (const [k, v] of Object.entries(process.env)) {
    // Uygulama bir Claude oturumundan başlatıldıysa onun değişkenleri terminallere sızmasın.
    if (/^(CLAUDE|ELECTRON_|npm_|PITWALL_)/.test(k) || k === 'AI_AGENT' || k === 'NODE_OPTIONS') continue;
    env[k] = v;
  }
  return Object.assign(env, {
    TERM: 'xterm-256color', COLORTERM: 'truecolor', TERM_PROGRAM: 'PitWall', TERM_PROGRAM_VERSION: app.getVersion(),
    LANG: process.env.LANG || 'tr_TR.UTF-8',
    PITWALL_ID: id, PITWALL_SOCK: hooks.sock, PITWALL_SETTINGS: hooks.settings, PITWALL_SHELL_DIR: SHELL_DIR,
  });
}

ipcMain.handle('spawn', (_e, { id, cwd, cols, rows }) => {
  if (ptys.has(id)) return { cwd };
  const env = shellEnv(id);
  const bin = process.env.SHELL || os.userInfo().shell || '/bin/zsh';
  let args = ['-l'];
  if (path.basename(bin) === 'zsh') {
    if (process.env.ZDOTDIR) env.PITWALL_USER_ZDOTDIR = process.env.ZDOTDIR;
    env.ZDOTDIR = path.join(SHELL_DIR, 'zsh');
  } else if (path.basename(bin) === 'bash') {
    args = ['--rcfile', path.join(SHELL_DIR, 'bashrc'), '-i'];
  }
  const dir = isDir(cwd) ? cwd : os.homedir();
  const p = pty.spawn(bin, args, { name: 'xterm-256color', cwd: dir, env, cols: cols || 110, rows: rows || 30 });
  ptys.set(id, p);

  // Çıktıyı küçük paketler hâlinde topla; her satır için ayrı IPC atma.
  let buf = '';
  let timer = null;
  const flush = () => { timer = null; if (buf) { send('data', id, buf); buf = ''; } };
  p.onData((d) => {
    buf += d;
    if (buf.length > 65536) { clearTimeout(timer); flush(); } else if (!timer) timer = setTimeout(flush, 6);
  });
  p.onExit(({ exitCode }) => { clearTimeout(timer); flush(); ptys.delete(id); send('exit', id, exitCode); });
  return { cwd: dir };
});
ipcMain.on('write', (_e, id, data) => ptys.get(id)?.write(data));
ipcMain.on('resize', (_e, id, cols, rows) => {
  if (cols > 1 && rows > 1) try { ptys.get(id)?.resize(cols, rows); } catch { /* kapanmak üzere */ }
});
ipcMain.on('kill', (_e, id) => { try { ptys.get(id)?.kill(); } catch { /* zaten kapandı */ } });

// ---------- yardımcılar ----------

ipcMain.handle('load', () => {
  let state = null;
  try { state = JSON.parse(fs.readFileSync(statePath(), 'utf8')); } catch { /* ilk açılış */ }
  return { state, home: os.homedir() };
});
ipcMain.on('save', (_e, state) => {
  const tmp = statePath() + '.tmp';
  try { fs.writeFileSync(tmp, JSON.stringify(state)); fs.renameSync(tmp, statePath()); } catch (e) { console.error('kayıt:', e.message); }
});
ipcMain.handle('pick-folder', async (_e, from) => {
  const r = await dialog.showOpenDialog(win, {
    properties: ['openDirectory', 'createDirectory'], buttonLabel: 'Seç', defaultPath: isDir(from) ? from : os.homedir(),
  });
  return r.canceled ? null : r.filePaths[0];
});
ipcMain.handle('confirm', async (_e, { message, detail, ok }) => {
  const r = await dialog.showMessageBox(win, { type: 'warning', message, detail, buttons: [ok, 'Vazgeç'], defaultId: 0, cancelId: 1 });
  return r.response === 0;
});
ipcMain.handle('branch', (_e, cwd) => {
  try {
    for (let dir = cwd; ; dir = path.dirname(dir)) {
      let git = path.join(dir, '.git');
      if (fs.existsSync(git)) {
        if (fs.statSync(git).isFile()) git = path.resolve(dir, fs.readFileSync(git, 'utf8').replace('gitdir:', '').trim());
        const head = fs.readFileSync(path.join(git, 'HEAD'), 'utf8').trim();
        return head.startsWith('ref: refs/heads/') ? head.slice(16) : head.slice(0, 7);
      }
      if (dir === path.dirname(dir)) return '';
    }
  } catch { return ''; }
});
const usage = startUsage();
ipcMain.handle('usage', (_e, sessions) => usage(Array.isArray(sessions) ? sessions.map(String) : []));
ipcMain.on('notify', (_e, { id, title, body }) => {
  if (!Notification.isSupported()) return;
  const n = new Notification({ title, body, silent: true });
  n.on('click', () => { showWindow(); send('command', 'open', id); });
  n.show();
});
ipcMain.on('status', (_e, { racing, pit }) => {
  busy = racing;
  app.dock?.setBadge(pit ? String(pit) : '');
});
const openExternal = (url) => { if (/^https?:\/\//i.test(String(url))) shell.openExternal(url); };
ipcMain.on('open-external', (_e, url) => openExternal(url));

// ---------- pencere ve menü ----------

function createWindow() {
  win = new BrowserWindow({
    width: 1480, height: 940, minWidth: 1080, minHeight: 640,
    titleBarStyle: 'hiddenInset', trafficLightPosition: { x: 18, y: 18 },
    backgroundColor: '#12181a', show: false,
    webPreferences: { preload: path.join(__dirname, 'preload.js'), contextIsolation: true, sandbox: true, nodeIntegration: false, backgroundThrottling: false },
  });
  win.loadFile(path.join(ROOT, 'dist', 'index.html'));
  win.once('ready-to-show', () => win.show());
  win.webContents.setWindowOpenHandler(({ url }) => { openExternal(url); return { action: 'deny' }; });
  win.webContents.on('will-navigate', (e) => e.preventDefault());
  for (const ev of ['hide', 'minimize']) win.on(ev, () => send('visible', false));
  for (const ev of ['show', 'restore', 'focus']) win.on(ev, () => send('visible', true));
  // Kırmızı düğme pencereyi gizler: terminaller çalışmaya devam eder.
  win.on('close', (e) => { if (!quitting) { e.preventDefault(); win.hide(); } });
  win.on('closed', () => { win = null; });
}

function buildMenu() {
  const cmd = (label, accelerator, name, arg) => ({ label, accelerator, click: () => { showWindow(); send('command', name, arg); } });
  const sep = { type: 'separator' };
  Menu.setApplicationMenu(Menu.buildFromTemplate([
    { label: 'Pit Wall', submenu: [
      { role: 'about', label: 'Pit Wall Hakkında' }, sep, { role: 'hide', label: 'Gizle' }, { role: 'hideOthers', label: 'Diğerlerini Gizle' }, sep, { role: 'quit', label: 'Çık' }] },
    { label: 'Araç', submenu: [
      cmd('Hızlı Yeni Terminal', 'Cmd+T', 'quick-new'), cmd('Yeni Araç…', 'Cmd+N', 'new'), sep,
      cmd('Terminali Kapat', 'Cmd+W', 'close')] },
    { label: 'Düzen', submenu: [
      { role: 'undo', label: 'Geri Al' }, { role: 'redo', label: 'Yinele' }, sep,
      { role: 'cut', label: 'Kes' }, { role: 'copy', label: 'Kopyala' }, { role: 'paste', label: 'Yapıştır' }, { role: 'selectAll', label: 'Tümünü Seç' }, sep,
      cmd('Terminalde Bul…', 'Cmd+F', 'find'), cmd('Ekranı Temizle', 'Cmd+K', 'clear')] },
    { label: 'Yarış', submenu: [
      cmd('Pitte Sıradaki', 'Cmd+J', 'next-pit'), sep,
      cmd('Önceki Araç', 'Alt+Cmd+Left', 'step', -1), cmd('Sonraki Araç', 'Alt+Cmd+Right', 'step', 1),
      ...[1, 2, 3, 4, 5, 6, 7, 8, 9].map((n) => cmd(`${n}. Araç`, `Cmd+${n}`, 'number', n))] },
    { label: 'Görünüm', submenu: [
      cmd('Terminali Göster/Gizle', 'Cmd+E', 'toggle-dock'), cmd('Terminali Büyüt/Küçült', 'Shift+Cmd+E', 'max-dock'),
      cmd('Yan Yana Aç', 'Cmd+D', 'split'), cmd('İstatistikleri Göster/Gizle', 'Cmd+I', 'stats'), sep,
      cmd('Yazıyı Büyüt', 'Cmd+Plus', 'font', 1), cmd('Yazıyı Küçült', 'Cmd+-', 'font', -1), cmd('Yazıyı Sıfırla', 'Cmd+0', 'font', 0), cmd('Terminal Renkleri…', 'Cmd+,', 'colors'), sep,
      cmd('Sesi Aç/Kapat', 'Shift+Cmd+M', 'mute'), { role: 'togglefullscreen', label: 'Tam Ekran' }] },
    { label: 'Pencere', role: 'window', submenu: [{ role: 'minimize', label: 'Küçült' }, { role: 'zoom', label: 'Yakınlaştır' }] },
  ]));
}

app.on('before-quit', (e) => {
  if (quitting) return;
  if (busy > 0) {
    const r = dialog.showMessageBoxSync({
      type: 'warning', message: `${busy} araç hâlâ pistte`, detail: 'Çıkarsan çalışan Claude işlemleri durur.',
      buttons: ['Çık', 'Vazgeç'], defaultId: 1, cancelId: 1,
    });
    if (r === 1) { e.preventDefault(); return; }
  }
  quitting = true;
});
// Çıkarken kabuklara (ve içlerindeki Claude'a) düzgün kapanmaları için kısa bir süre tanı.
let drained = false;
app.on('will-quit', async (e) => {
  if (drained) return;
  e.preventDefault();
  const gone = async (ms) => { for (const end = Date.now() + ms; ptys.size && Date.now() < end;) await new Promise((r) => setTimeout(r, 20)); };
  const signal = (sig) => { for (const p of ptys.values()) try { p.kill(sig); } catch { /* zaten kapandı */ } };
  signal('SIGHUP');
  await gone(1500);
  signal('SIGKILL');
  await gone(500);
  hooks?.close();
  drained = true;
  app.quit();
});
app.on('activate', () => showWindow());
app.whenReady().then(() => {
  fs.mkdirSync(app.getPath('userData'), { recursive: true });
  hooks = startHookServer(app.getPath('userData'), (id, name, data) => { if (ptys.has(id)) send('hook', id, name, data); }, {
    script: path.join(SHELL_DIR, 'statusline.sh'), onStatus: (id, data) => { if (ptys.has(id)) send('limits', id, data); },
  });
  buildMenu();
  createWindow();
});
