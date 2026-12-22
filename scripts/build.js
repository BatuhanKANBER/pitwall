const esbuild = require('esbuild');
const fs = require('fs');
const path = require('path');
const root = path.join(__dirname, '..');
const out = path.join(root, 'dist');

// Paketleri Node'un kendi çözücüsüyle bul. esbuild, üst klasörlerde kalmış bir .pnp.cjs görürse
// (ör. ana klasörde eski bir Yarn dosyası) node_modules'a bakmayı bırakıyor.
const resolver = {
  name: 'node-resolve',
  setup(b) {
    b.onResolve({ filter: /^@(xterm|fontsource)\// }, (a) => ({ path: require.resolve(a.path) }));
  },
};

fs.mkdirSync(out, { recursive: true });
esbuild.build({
  entryPoints: [
    { in: path.join(root, 'src/renderer/app.js'), out: 'app' },
    { in: path.join(root, 'src/renderer/style.css'), out: 'app' },
    { in: path.join(root, 'src/renderer/car.js'), out: 'car' },
  ],
  outdir: out, bundle: true, minify: true, format: 'iife', globalName: 'PW', target: 'chrome140',
  loader: { '.woff': 'dataurl', '.woff2': 'dataurl' }, logLevel: 'warning', plugins: [resolver],
}).then(() => fs.copyFileSync(path.join(root, 'src/renderer/index.html'), path.join(out, 'index.html')), () => process.exit(1));
