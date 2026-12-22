// Kuşbakışı F1 aracı ve pit ekibi. Araç koordinatları: burun +x, uzunluk 100 birim.

// Kurgusal takımlar; gerçek takımların renk düzenleri kullanılmıyor.
export const LIVERIES = [
  { name: 'Mercan', a: '#ff5a4d', b: '#ffe9dc', c: '#7a1420' },
  { name: 'Kobalt', a: '#2f6bff', b: '#ffd23f', c: '#0b1f5c' },
  { name: 'Nane', a: '#27d3a2', b: '#0d2b2a', c: '#e9fff6' },
  { name: 'Limon', a: '#ffd21f', b: '#1d1d22', c: '#ff7a1a' },
  { name: 'Menekşe', a: '#8d5bff', b: '#ff9ee5', c: '#2a1266' },
  { name: 'Kemik', a: '#f1ede2', b: '#e4372e', c: '#23262b' },
  { name: 'Turunç', a: '#ff8a1f', b: '#12314a', c: '#ffe3b8' },
  { name: 'Buz', a: '#6fd3ff', b: '#ffffff', c: '#0f4d78' },
  { name: 'Orman', a: '#1f8f4e', b: '#d8f04b', c: '#0a3520' },
  { name: 'Gece', a: '#3b4354', b: '#ff4fa0', c: '#c8d2e6' },
];
export const COMPOUNDS = ['#ff3b30', '#ffd21f', '#f4f4f0']; // yumuşak, orta, sert

const WHEELS = [
  { x: 30, y: -15.5, l: 13, w: 7.4 }, { x: 30, y: 15.5, l: 13, w: 7.4 },
  { x: -32, y: -14.6, l: 15, w: 9.4 }, { x: -32, y: 14.6, l: 15, w: 9.4 },
];
export const wheelPositions = WHEELS;

function poly(c, pts, fill) {
  c.beginPath();
  pts.forEach(([x, y], i) => (i ? c.lineTo(x, y) : c.moveTo(x, y)));
  c.closePath();
  c.fillStyle = fill;
  c.fill();
}
function mirrored(c, draw) {
  draw();
  c.save(); c.scale(1, -1); draw(); c.restore();
}

function body(c, L, num) {
  // süspansiyon
  c.strokeStyle = '#0c0e10'; c.lineWidth = 1.1; c.lineCap = 'round';
  mirrored(c, () => {
    c.beginPath();
    c.moveTo(24, 3); c.lineTo(31, 13); c.moveTo(35, 3); c.lineTo(29, 13);
    c.moveTo(-24, 4); c.lineTo(-31, 11); c.moveTo(-38, 3); c.lineTo(-33, 11);
    c.stroke();
  });
  // taban
  poly(c, [[15, -9], [10, -15.5], [-20, -15.5], [-28, -9], [-41, -8], [-41, 8], [-28, 9], [-20, 15.5], [10, 15.5], [15, 9]], '#0f1214');
  // ön kanat
  poly(c, [[50, -2.5], [46, -18], [38.5, -18.5], [40, -8], [42, 0], [40, 8], [38.5, 18.5], [46, 18], [50, 2.5]], L.c);
  c.strokeStyle = L.a; c.lineWidth = 1.8;
  c.beginPath(); c.moveTo(42.6, -17.4); c.lineTo(45.4, -4); c.moveTo(42.6, 17.4); c.lineTo(45.4, 4); c.stroke();
  poly(c, [[47.5, -18.8], [37.5, -19.4], [37.5, -17.8], [47.5, -17.2]], L.b);
  poly(c, [[47.5, 18.8], [37.5, 19.4], [37.5, 17.8], [47.5, 17.2]], L.b);
  // yan gövdeler
  mirrored(c, () => {
    c.beginPath();
    c.moveTo(13, 4); c.lineTo(11, 12.4); c.quadraticCurveTo(0, 14.6, -9, 12.4);
    c.quadraticCurveTo(-24, 8.4, -36, 4); c.lineTo(-36, 0); c.lineTo(13, 0); c.closePath();
    c.fillStyle = L.a; c.fill();
    poly(c, [[11.6, 5.6], [10.6, 11.8], [7.8, 12.6], [8.6, 5.6]], '#0b0d0f'); // hava girişi
    c.beginPath(); c.moveTo(5, 12.4); c.quadraticCurveTo(-12, 11.4, -30, 4.6);
    c.strokeStyle = L.b; c.lineWidth = 1.7; c.stroke();
  });
  // burun ve monokok
  c.beginPath();
  c.moveTo(48.5, -1.8); c.quadraticCurveTo(50.4, 0, 48.5, 1.8);
  c.lineTo(22, 5.2); c.lineTo(-8, 6.4); c.lineTo(-40, 2); c.lineTo(-40, -2); c.lineTo(-8, -6.4); c.lineTo(22, -5.2); c.closePath();
  c.fillStyle = L.a; c.fill();
  poly(c, [[48.6, -1.8], [49.4, 0], [48.6, 1.8], [35, 3.4], [35, -3.4]], L.b);
  // motor kapağı omurgası
  poly(c, [[-9, -3.6], [-44, -0.9], [-44, 0.9], [-9, 3.6]], L.c);
  // kokpit, kask, halo
  c.beginPath(); c.ellipse(5, 0, 10, 4.7, 0, 0, 7); c.fillStyle = '#090b0c'; c.fill();
  c.beginPath(); c.arc(2, 0, 3.7, 0, 7); c.fillStyle = L.b; c.fill();
  c.beginPath(); c.arc(2, 0, 3.7, -0.75, 0.75); c.lineWidth = 1.7; c.strokeStyle = '#10151a'; c.stroke();
  c.strokeStyle = '#1e2327'; c.lineWidth = 1.8;
  c.beginPath(); c.moveTo(-4, -5); c.quadraticCurveTo(11, -5.6, 14, 0); c.quadraticCurveTo(11, 5.6, -4, 5); c.moveTo(14, 0); c.lineTo(18, 0); c.stroke();
  // arka kanat
  poly(c, [[-42.5, -15.4], [-50, -15.4], [-50, 15.4], [-42.5, 15.4]], L.c);
  poly(c, [[-44, -14], [-46.6, -14], [-46.6, 14], [-44, 14]], L.a);
  poly(c, [[-41, -16.4], [-50.6, -16.4], [-50.6, -14.9], [-41, -14.9]], L.b);
  poly(c, [[-41, 16.4], [-50.6, 16.4], [-50.6, 14.9], [-41, 14.9]], L.b);
  // yarış numarası (motor kapağında)
  c.save(); c.translate(-18, 0); c.rotate(Math.PI / 2);
  c.beginPath(); c.arc(0, 0, 6, 0, 7); c.fillStyle = '#fbfbf7'; c.fill();
  c.fillStyle = '#14171a'; c.textAlign = 'center'; c.textBaseline = 'middle';
  c.font = `700 ${num > 9 ? 8 : 9.6}px "Barlow Condensed"`; c.fillText(String(num), 0, 0.6);
  c.restore();
  // ışık
  const g = c.createLinearGradient(0, -14, 0, 14);
  g.addColorStop(0, 'rgba(255,255,255,.2)'); g.addColorStop(0.5, 'rgba(255,255,255,0)'); g.addColorStop(1, 'rgba(0,0,0,.2)');
  c.globalCompositeOperation = 'source-atop'; c.fillStyle = g; c.fillRect(-52, -20, 104, 40);
  c.globalCompositeOperation = 'source-over';
}

const cache = new Map();
export function clearSprites() { cache.clear(); }
function sprite(livery, num, px) {
  const size = Math.max(16, Math.ceil(px / 8) * 8);
  const key = `${livery}|${num}|${size}`;
  let s = cache.get(key);
  if (!s) {
    if (cache.size > 200) cache.clear();
    s = document.createElement('canvas');
    s.width = Math.ceil(size * 1.08); s.height = Math.ceil(size * 0.44);
    const c = s.getContext('2d');
    c.translate(s.width / 2, s.height / 2); c.scale(size / 100, size / 100);
    body(c, LIVERIES[livery % LIVERIES.length], num);
    cache.set(key, s);
  }
  return s;
}

function wheel(c, w, ring, steer = 0) {
  c.save(); c.translate(w.x, w.y); c.rotate(steer);
  c.fillStyle = '#0a0b0c'; c.beginPath(); c.roundRect(-w.l / 2, -w.w / 2, w.l, w.w, 2.2); c.fill();
  c.fillStyle = '#25292c'; c.fillRect(-w.l / 2 + 1.6, -w.w / 2 + 1.7, w.l - 3.2, w.w - 3.4);
  c.fillStyle = ring; const out = Math.sign(w.y);
  c.fillRect(-w.l / 2 + 1.8, out > 0 ? w.w / 2 - 1.4 : -w.w / 2 + 0.2, w.l - 3.6, 1.2);
  c.restore();
}

// opts: steer, wheels: her teker için {off, ring} (off: dışa kayma, null: teker yok), lift, alpha, rain
export function drawCar(c, { x, y, a, len, livery, num, dpr = 1, steer = 0, wheels, ring = COMPOUNDS[1], lift = 0, alpha = 1, rain = false }) {
  const k = len / 100;
  c.save();
  c.globalAlpha *= alpha;
  c.translate(x, y);
  c.save(); // gölge ekranda hep aynı yöne düşer
  c.translate(2.5 * k + lift * 3, 4 * k + lift * 5); c.rotate(a);
  c.fillStyle = `rgba(0,0,0,${0.36 - lift * 0.08})`;
  c.beginPath(); c.roundRect(-50 * k, -17 * k, 99 * k, 34 * k, 9 * k); c.fill();
  c.restore();
  c.rotate(a); c.scale(k * (1 + lift * 0.05), k * (1 + lift * 0.05));
  WHEELS.forEach((w, i) => {
    const o = wheels ? wheels[i] : null;
    if (wheels && !o) return;
    const off = o ? o.off * Math.sign(w.y) : 0;
    wheel(c, { ...w, y: w.y + off }, o ? o.ring : ring, i < 2 ? steer : 0);
  });
  const s = sprite(livery, num, len * dpr);
  c.drawImage(s, -54, -22, 108, 44);
  if (rain) { c.fillStyle = '#ff2a1f'; c.shadowColor = '#ff2a1f'; c.shadowBlur = 12; c.fillRect(-51.5, -2.4, 3, 4.8); }
  c.restore();
}

// Ekip üyesi: kask ve omuzlar. a: baktığı yön.
export function drawCrew(c, x, y, a, livery, r = 4.4, gun = false) {
  const L = LIVERIES[livery % LIVERIES.length];
  c.save(); c.translate(x, y);
  c.fillStyle = 'rgba(0,0,0,.3)'; c.beginPath(); c.ellipse(1.5, 2.5, r * 1.3, r * 1.5, a, 0, 7); c.fill();
  c.rotate(a);
  c.fillStyle = '#2b3036'; c.beginPath(); c.ellipse(0, 0, r * 0.95, r * 1.55, 0, 0, 7); c.fill();
  c.strokeStyle = '#2b3036'; c.lineWidth = r * 0.55; c.lineCap = 'round';
  c.beginPath(); c.moveTo(r * 0.3, -r * 1.2); c.lineTo(r * 1.5, -r * 0.55); c.moveTo(r * 0.3, r * 1.2); c.lineTo(r * 1.5, r * 0.55); c.stroke();
  if (gun) { c.strokeStyle = '#d7dcdf'; c.lineWidth = r * 0.5; c.beginPath(); c.moveTo(r * 1.4, 0); c.lineTo(r * 2.4, 0); c.stroke(); }
  c.fillStyle = L.a; c.beginPath(); c.arc(0, 0, r * 0.86, 0, 7); c.fill();
  c.fillStyle = '#0f1316'; c.beginPath(); c.arc(0, 0, r * 0.86, -0.7, 0.7); c.lineTo(r * 0.25, 0); c.fill();
  c.restore();
}
