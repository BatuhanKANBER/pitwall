// node-pty'nin hazır derlenmiş spawn-helper dosyası bazen çalıştırma izni olmadan gelir.
const fs = require('fs');
const path = require('path');
const root = path.join(__dirname, '..', 'node_modules', 'node-pty', 'prebuilds');
if (fs.existsSync(root)) {
  for (const dir of fs.readdirSync(root)) {
    const helper = path.join(root, dir, 'spawn-helper');
    if (fs.existsSync(helper)) fs.chmodSync(helper, 0o755);
  }
}
