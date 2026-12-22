// Pist geometrisi ve sabit zemin çizimi.
const N = 720;

// 0..1 arası kontrol noktaları, saat yönünün tersine. Sol taraf garaja, sağ taraf pite bakar.
const LAYOUT = [
  [0.60, 0.915], [0.76, 0.925], [0.90, 0.90], [0.96, 0.76], [0.90, 0.60], [0.89, 0.46], [0.96, 0.32], [0.93, 0.13],
  [0.80, 0.075], [0.69, 0.15], [0.57, 0.20], [0.45, 0.13], [0.31, 0.065], [0.13, 0.09], [0.045, 0.24],
  [0.10, 0.41], [0.115, 0.55], [0.045, 0.70], [0.09, 0.88], [0.24, 0.93], [0.36, 0.855], [0.48, 0.86],
];

// Centripetal Catmull-Rom parçası
export function catmull(p0, p1, p2, p3, u) {
  const d = (a, b) => Math.max(1e-3, Math.sqrt(Math.hypot(b[0] - a[0], b[1] - a[1])));
  const t1 = d(p0, p1), t2 = t1 + d(p1, p2), t3 = t2 + d(p2, p3), t = t1 + (t2 - t1) * u;
  const mix = (a, b, ta, tb) => [(a[0] * (tb - t) + b[0] * (t - ta)) / (tb - ta), (a[1] * (tb - t) + b[1] * (t - ta)) / (tb - ta)];
  const a1 = mix(p0, p1, 0, t1), a2 = mix(p1, p2, t1, t2), a3 = mix(p2, p3, t2, t3);
  return mix(mix(a1, a2, 0, t2), mix(a2, a3, t1, t3), t1, t2);
}

// Noktaları eşit aralıklı örneklere çevirir; at(u) konum ve yön verir.
export function sampled(points, n) {
  const cum = [0];
  for (let i = 1; i < points.length; i++) cum.push(cum[i - 1] + Math.hypot(points[i][0] - points[i - 1][0], points[i][1] - points[i - 1][1]));
  const total = cum[cum.length - 1];
  const out = [];
  let j = 0;
  for (let i = 0; i <= n; i++) {
    const want = (total * i) / n;
    while (j < cum.length - 2 && cum[j + 1] < want) j++;
    const f = (want - cum[j]) / Math.max(1e-6, cum[j + 1] - cum[j]);
    out.push([points[j][0] + (points[j + 1][0] - points[j][0]) * f, points[j][1] + (points[j + 1][1] - points[j][1]) * f]);
  }
  return { pts: out, total };
}

export function makeTrack(rect) {
  const { x, y, w, h } = rect;
  const width = Math.max(28, Math.min(46, Math.min(w * 0.75, h) * 0.078));
  const pad = width * 0.75, iw = w - pad * 2, ih = h - pad * 2;
  // Panel basıkken pist ezilmesin: uçlardaki virajlar oranını korur, yalnızca aradaki düzlükler uzar.
  const END = 0.3, end = Math.min(iw, ih * 1.3), flat = 1 - end / iw;
  const mapX = (u) => x + pad + (u < END ? u * end : u > 1 - END ? iw - (1 - u) * end : END * end + ((u - END) / (1 - END * 2)) * (iw - END * 2 * end));
  // Düzlüklerdeki kıvrımlar da basıklık arttıkça yatışır, ortadaki tabloya yer kalır.
  const mapY = (u, v) => y + pad + (u > END && u < 1 - END ? v + ((v < 0.5 ? 0.08 : 0.92) - v) * flat : v) * ih;
  const P = LAYOUT.map(([u, v]) => [mapX(u), mapY(u, v)]);
  const dense = [];
  for (let i = 0; i < P.length; i++) {
    const g = (k) => P[(i + k + P.length) % P.length];
    for (let s = 0; s < 40; s++) dense.push(catmull(g(-1), g(0), g(1), g(2), s / 40));
  }
  dense.push(dense[0]);
  const { pts, total } = sampled(dense, N);
  pts.pop();
  const ang = pts.map((_, i) => {
    const a = pts[(i - 2 + N) % N], b = pts[(i + 2) % N];
    return Math.atan2(b[1] - a[1], b[0] - a[0]);
  });
  const raw = ang.map((_, i) => {
    let d = ang[(i + 4) % N] - ang[(i - 4 + N) % N];
    if (d > Math.PI) d -= 2 * Math.PI; if (d < -Math.PI) d += 2 * Math.PI;
    return d / ((8 * total) / N);
  });
  const curv = raw.map((_, i) => { let s = 0; for (let k = -10; k <= 10; k++) s += raw[(i + k + N) % N]; return s / 21; });

  const at = (s, lat = 0) => {
    const f = (((s % 1) + 1) % 1) * N, i = Math.floor(f) % N, j = (i + 1) % N, u = f - Math.floor(f);
    let da = ang[j] - ang[i];
    if (da > Math.PI) da -= 2 * Math.PI; if (da < -Math.PI) da += 2 * Math.PI;
    const a = ang[i] + da * u;
    return {
      x: pts[i][0] + (pts[j][0] - pts[i][0]) * u - Math.sin(a) * lat,
      y: pts[i][1] + (pts[j][1] - pts[i][1]) * u + Math.cos(a) * lat, a, k: curv[i],
    };
  };
  const nearest = (u, v) => {
    const px = mapX(u), py = mapY(u, v);
    let best = 0, bd = Infinity;
    pts.forEach((p, i) => { const d = Math.hypot(p[0] - px, p[1] - py); if (d < bd) { bd = d; best = i; } });
    return best / N;
  };
  // Ortadaki tablo, en basık hâlde bile asfalta ve çakıla değmesin.
  const left = Math.max(mapX(0.19), mapX(0.115) + width * 1.15), right = Math.min(mapX(0.81), mapX(0.89) - width * 1.15);
  const top = Math.max(y + h * 0.27, mapY(0.57, 0.20) + width * 0.5 + 4), bottom = Math.min(y + h * 0.77, mapY(0.48, 0.86) - width * 0.5 - 4);
  return {
    rect, width, total, pts, ang, curv, at,
    pitIn: nearest(0.95, 0.72), pitOut: nearest(0.95, 0.30), garageOut: nearest(0.055, 0.26), garageIn: nearest(0.05, 0.70),
    infield: { x: left, y: top, w: right - left, h: bottom - top },
  };
}

function rng(seed) { return () => ((seed = (seed * 16807) % 2147483647) / 2147483647); }

export function drawGround(c, T, gates) {
  const { rect: r, width: W, pts, curv, ang } = T;
  c.save();
  c.beginPath(); c.rect(r.x, r.y, r.w, r.h); c.clip();
  c.fillStyle = '#1d3a2a'; c.fillRect(r.x, r.y, r.w, r.h);
  // biçilmiş çim şeritleri
  c.save(); c.translate(r.x, r.y); c.rotate(-0.42); c.fillStyle = 'rgba(255,255,255,.022)';
  const diag = r.w + r.h; for (let i = -diag; i < diag; i += 56) c.fillRect(i, -diag, 28, diag * 3);
  c.restore();

  const path = new Path2D();
  pts.forEach((p, i) => (i ? path.lineTo(p[0], p[1]) : path.moveTo(p[0], p[1]))); path.closePath();
  c.lineJoin = 'round'; c.lineCap = 'butt';

  // virajların dışında çakıl
  const thr = 0.55 / W / 3.2;
  const runs = [];
  for (let i = 0; i < N; i++) if (Math.abs(curv[i]) > thr) {
    const last = runs[runs.length - 1];
    if (last && last.end === i - 1 && Math.sign(curv[i]) === last.sign) last.end = i; else runs.push({ start: i, end: i, sign: Math.sign(curv[i]) });
  }
  const offset = (i, d) => [pts[i][0] - Math.sin(ang[i]) * d, pts[i][1] + Math.cos(ang[i]) * d];
  const strokeRun = (run, d, lw, color, dash) => {
    c.beginPath();
    for (let i = run.start; i <= run.end; i++) { const p = offset(i, d); i === run.start ? c.moveTo(...p) : c.lineTo(...p); }
    c.strokeStyle = color; c.lineWidth = lw; c.setLineDash(dash || []); c.stroke(); c.setLineDash([]);
  };
  c.lineCap = 'round';
  for (const run of runs) if (run.end - run.start > 14) strokeRun({ start: run.start + 5, end: run.end - 5 }, -run.sign * W * 0.72, W * 0.62, '#8f7f5c');
  c.lineCap = 'butt';

  // garaj ve pit bağlantı yolları
  for (const g of gates) {
    c.beginPath(); g.forEach((p, i) => (i ? c.lineTo(p[0], p[1]) : c.moveTo(p[0], p[1])));
    c.strokeStyle = 'rgba(255,255,255,.5)'; c.lineWidth = W * 0.8 + 3; c.stroke();
    c.strokeStyle = '#33383b'; c.lineWidth = W * 0.8; c.stroke();
  }

  // asfalt
  c.strokeStyle = 'rgba(0,0,0,.25)'; c.lineWidth = W + 12; c.stroke(path);
  c.strokeStyle = '#eef1ea'; c.lineWidth = W + 3; c.stroke(path);
  c.strokeStyle = '#363b3f'; c.lineWidth = W; c.stroke(path);
  c.strokeStyle = 'rgba(0,0,0,.13)'; c.lineWidth = W * 0.42; c.stroke(path);
  // kerbler: içeride ve dışarıda kırmızı-beyaz
  const kw = Math.max(4, W * 0.15);
  for (const run of runs) if (run.end - run.start > 6) for (const side of run.end - run.start > 55 ? [1, -1] : [run.sign]) {
    strokeRun(run, side * (W / 2 + 0.5), kw, '#f3f2ec');
    strokeRun(run, side * (W / 2 + 0.5), kw, '#e2362c', [kw * 1.7, kw * 1.7]);
  }
  // başlangıç çizgisi ve grid kutuları
  const s0 = T.at(0); c.save(); c.translate(s0.x, s0.y); c.rotate(s0.a);
  const q = W / 6; for (let i = 0; i < 6; i++) for (let j = 0; j < 2; j++) { c.fillStyle = (i + j) % 2 ? '#111' : '#f5f5f0'; c.fillRect(j * q - q, i * q - W / 2, q, q); }
  c.restore();
  c.strokeStyle = 'rgba(255,255,255,.4)'; c.lineWidth = 1.4;
  for (let i = 0; i < 6; i++) {
    const g = T.at(-(16 + i * W * 0.62) / T.total, (i % 2 ? 1 : -1) * W * 0.22);
    c.save(); c.translate(g.x, g.y); c.rotate(g.a); c.beginPath(); c.moveTo(-5, -W * 0.16); c.lineTo(0, -W * 0.16); c.lineTo(0, W * 0.16); c.lineTo(-5, W * 0.16); c.stroke(); c.restore();
  }

  // ağaçlar: pistten, yollardan ve iç alandaki tablodan uzak
  const rand = rng(77), f = T.infield, avoid = gates.flat();
  const count = Math.round((r.w * r.h) / 5200);
  for (let n = 0; n < count; n++) {
    const tx = r.x + rand() * r.w, ty = r.y + rand() * r.h, tr = 5 + rand() * 9, tone = rand();
    if (tx > f.x - 14 && tx < f.x + f.w + 14 && ty > f.y - 14 && ty < f.y + f.h + 14) continue;
    if (pts.some((p) => Math.hypot(p[0] - tx, p[1] - ty) < W * 1.15 + tr)) continue;
    if (avoid.some((p) => Math.hypot(p[0] - tx, p[1] - ty) < W * 1.1 + tr)) continue;
    c.fillStyle = 'rgba(0,0,0,.28)'; c.beginPath(); c.arc(tx + 3, ty + 4, tr, 0, 7); c.fill();
    c.fillStyle = tone > 0.6 ? '#2f6a45' : tone > 0.25 ? '#275a3b' : '#3c7547'; c.beginPath(); c.arc(tx, ty, tr, 0, 7); c.fill();
    c.fillStyle = 'rgba(255,255,255,.07)'; c.beginPath(); c.arc(tx - tr * 0.25, ty - tr * 0.3, tr * 0.55, 0, 7); c.fill();
  }
  c.restore();
}
