// Electron.app'i kopyalayıp "Pit Wall.app" hâline getirir ve yerel (ad-hoc) imzalar.
const { execFileSync, spawnSync } = require('child_process');
const fs = require('fs');
const os = require('os');
const path = require('path');
const root = path.join(__dirname, '..');
const pkg = require('../package.json');
const dist = path.join(root, 'node_modules/electron/dist');
const target = path.join(root, 'release', 'Pit Wall.app');
const res = path.join(target, 'Contents/Resources');
const run = (cmd, ...args) => execFileSync(cmd, args, { stdio: ['ignore', 'ignore', 'inherit'] });
const tmp = fs.mkdtempSync(path.join(os.tmpdir(), 'pitwall-icon-'));

fs.rmSync(target, { recursive: true, force: true });
fs.mkdirSync(path.dirname(target), { recursive: true });
run('/bin/cp', '-cR', path.join(dist, 'Electron.app'), target);

// uygulama dosyaları
const app = path.join(res, 'app');
for (const p of ['src/main', 'src/shared', 'src/shell', 'dist']) fs.cpSync(path.join(root, p), path.join(app, p), { recursive: true, filter: (f) => !/\/\.(zsh_history|zsh_sessions|DS_Store)$/.test(f) });
// Dağıtılan pakette Electron ve Chromium lisansları da bulunsun.
for (const f of ['LICENSE', 'LICENSES.chromium.html']) fs.copyFileSync(path.join(dist, f), path.join(res, f));
for (const p of ['package.json', 'lib', 'LICENSE', `prebuilds/darwin-${process.arch}`]) {
  fs.cpSync(path.join(root, 'node_modules/node-pty', p), path.join(app, 'node_modules/node-pty', p), { recursive: true });
}
fs.chmodSync(path.join(app, `node_modules/node-pty/prebuilds/darwin-${process.arch}/spawn-helper`), 0o755);
fs.writeFileSync(path.join(app, 'package.json'), JSON.stringify({ name: pkg.name, productName: pkg.productName, version: pkg.version, main: pkg.main }));
fs.rmSync(path.join(res, 'default_app.asar'), { force: true });

// ikon
const png = path.join(tmp, 'icon.png');
spawnSync(path.join(dist, 'Electron.app/Contents/MacOS/Electron'), [path.join(__dirname, 'icon.js'), png, tmp], { stdio: 'ignore', timeout: 20000, killSignal: 'SIGKILL' });
if (fs.existsSync(png)) {
  const set = path.join(tmp, 'icon.iconset');
  fs.mkdirSync(set);
  for (const s of [16, 32, 128, 256, 512]) for (const k of [1, 2]) run('sips', '-z', String(s * k), String(s * k), png, '--out', path.join(set, `icon_${s}x${s}${k > 1 ? '@2x' : ''}.png`));
  run('iconutil', '-c', 'icns', set, '-o', path.join(res, 'electron.icns'));
} else console.warn('İkon üretilemedi, Electron ikonu kullanılacak.');

const plist = path.join(target, 'Contents/Info.plist');
const set = (k, v) => run('plutil', '-replace', k, '-string', v, plist);
set('CFBundleName', pkg.productName); set('CFBundleDisplayName', pkg.productName); set('CFBundleIdentifier', 'local.pitwall.app');
set('CFBundleShortVersionString', pkg.version); set('CFBundleVersion', pkg.version);
set('LSApplicationCategoryType', 'public.app-category.developer-tools');
run('codesign', '--force', '--deep', '--sign', '-', target);
run('codesign', '--verify', '--deep', '--strict', target);
fs.rmSync(tmp, { recursive: true, force: true });
console.log('Hazır:', target);
