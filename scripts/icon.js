// Electron ile çalışır: uygulama ikonunu aracın kendi çizim kodundan üretir.
const { app, BrowserWindow } = require('electron');
const fs = require('fs');
const path = require('path');
const [out, tmp] = process.argv.slice(-2);
app.setPath('userData', path.join(tmp, 'profile'));
app.whenReady().then(async () => {
  const w = new BrowserWindow({ show: false });
  await w.loadURL('about:blank');
  const src = fs.readFileSync(path.join(__dirname, '..', 'dist', 'car.js'), 'utf8');
  const url = await w.webContents.executeJavaScript(`${src};(() => {
    const cv = document.createElement('canvas'); cv.width = cv.height = 1024; const c = cv.getContext('2d');
    c.beginPath(); c.roundRect(100, 100, 824, 824, 186); c.clip();
    c.fillStyle = '#24452f'; c.fillRect(0, 0, 1024, 1024);
    c.translate(512, 512); c.rotate(-Math.PI / 4);
    c.fillStyle = '#f3f2ec'; c.fillRect(-800, -248, 1600, 496);
    c.fillStyle = '#e2362c'; for (let x = -800; x < 800; x += 150) c.fillRect(x, -248, 75, 496);
    c.fillStyle = '#363b3f'; c.fillRect(-800, -200, 1600, 400);
    PW.drawCar(c, { x: 0, y: 0, a: 0, len: 760, livery: 0, num: 1 });
    return cv.toDataURL('image/png');
  })()`);
  fs.writeFileSync(out, Buffer.from(url.split(',')[1], 'base64'));
  process.kill(process.pid, 'SIGKILL');
});
