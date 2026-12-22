// Sahne: araçların garaj, pist ve pit arasındaki hareketi. DOM kartları yerleri, canvas araçları çizer.
import { makeTrack, drawGround, catmull, sampled } from './track.js';
import { drawCar, drawCrew, wheelPositions, clearSprites, COMPOUNDS } from './car.js';

const LAP_SECONDS = 11;
const SERVICE = 2.4; // ilk lastik değişimi, saniye
const REPEAT = 8; // bekleyen araçta ekibin tekrar çalışma aralığı
const TAU = Math.PI * 2;
const clamp = (v, a, b) => Math.max(a, Math.min(b, v));
const ease = (t) => (t < 0.5 ? 2 * t * t : 1 - (-2 * t + 2) ** 2 / 2);
const seg = (t, a, b) => clamp((t - a) / (b - a), 0, 1);
const lerpAngle = (a, b, t) => { let d = (b - a) % TAU; if (d > Math.PI) d -= TAU; if (d < -Math.PI) d += TAU; return a + d * t; };
const calm = matchMedia('(prefers-reduced-motion: reduce)');

export class Scene {
  // host: { ground, overlay, view, slot(id, zone), clip(zone), lane(), onLap(id), onArrive(id, zone) }
  constructor(host) {
    this.host = host;
    this.cars = new Map();
    this.g = host.ground.getContext('2d');
    this.c = host.overlay.getContext('2d');
    this.hover = null; this.selected = null; this.running = true; this.last = 0; this.dirty = true;
    this.layout();
    const loop = (now) => { requestAnimationFrame(loop); this.frame(now); };
    requestAnimationFrame(loop);
  }

  // info: { zone: idle|racing|pit, livery, num, name }
  sync(id, info) {
    let car = this.cars.get(id);
    if (!car) {
      const rnd = (id.charCodeAt(0) * 31 + id.charCodeAt(1) * 7 + info.num * 13) % 17;
      car = { id, loc: 'slot', zone: 'idle', x: 0, y: 0, a: 0, len: 84, s: 0, lat: 0, pace: 0.94 + rnd / 140, boost: 0, laps: 0, t0: 0, enter: 1, trail: [], ring: 1, spawn: true };
      this.cars.set(id, car);
    }
    Object.assign(car, info, { want: info.zone, zone: car.zone });
    this.dirty = true;
  }
  remove(id) { this.cars.delete(id); this.dirty = true; }
  boost(id) { const c = this.cars.get(id); if (c) c.boost = Math.min(1, c.boost + 0.55); }
  settle() { this.settleUntil = performance.now() + 450; this.dirty = true; }
  repaint() { clearSprites(); this.layout(); }

  layout() {
    const { ground, overlay, view } = this.host;
    const dpr = (this.dpr = window.devicePixelRatio || 1);
    const W = innerWidth, H = innerHeight;
    for (const cv of [ground, overlay]) {
      if (cv.width !== Math.round(W * dpr) || cv.height !== Math.round(H * dpr)) { cv.width = Math.round(W * dpr); cv.height = Math.round(H * dpr); }
    }
    const b = view.getBoundingClientRect();
    this.view = b;
    this.visible = b.height > 90;
    this.dirty = true;
    this.g.setTransform(dpr, 0, 0, dpr, 0, 0); this.g.clearRect(0, 0, W, H);
    if (!this.visible) return;
    const T = (this.T = makeTrack({ x: b.left, y: b.top, w: b.width, h: b.height }));
    this.gates = {
      pitIn: [b.right, T.at(T.pitIn).y], pitOut: [b.right, T.at(T.pitOut).y],
      garageOut: [b.left, T.at(T.garageOut).y - T.width * 0.6], garageIn: [b.left, T.at(T.garageIn).y + T.width * 0.6],
    };
    drawGround(this.g, T, ['pitIn', 'pitOut', 'garageOut', 'garageIn'].map((k) => { const p = T.at(T[k]); return [[p.x, p.y], this.gates[k]]; }));
  }

  slotPose(id, zone) {
    const el = this.host.slot(id, zone);
    if (!el) return null;
    const r = el.getBoundingClientRect();
    if (!r.width) return null;
    return zone === 'pit'
      ? { x: r.left + r.width / 2, y: r.top + r.height / 2, a: -Math.PI / 2, len: Math.min(r.height * 0.74, 104) }
      : { x: r.left + r.width / 2, y: r.top + r.height / 2, a: 0, len: Math.min(r.width * 0.86, 92) };
  }

  trackLen() { return this.T.width * 1.35; }

  startPath(car, way, endPose, reverse, done) {
    // way: ara noktalar; uçlarda yön, hayalet noktalarla verilir.
    const start = { x: car.x, y: car.y, a: car.a, len: car.len };
    const d = 60;
    const P = [[start.x - Math.cos(start.a) * d, start.y - Math.sin(start.a) * d], [start.x, start.y], ...way, [endPose.x, endPose.y],
      [endPose.x + Math.cos(endPose.a) * d * (reverse ? -1 : 1), endPose.y + Math.sin(endPose.a) * d * (reverse ? -1 : 1)]];
    const pts = [];
    for (let i = 0; i < P.length - 3; i++) for (let u = 0; u < 24; u++) pts.push(catmull(P[i], P[i + 1], P[i + 2], P[i + 3], u / 24));
    pts.push([endPose.x, endPose.y]);
    const { pts: path, total } = sampled(pts, 90);
    car.loc = 'path';
    car.path = { path, start, end: endPose, reverse, done, t: 0, dur: clamp(total / 420, 0.8, 2.1) };
  }

  leaveSlot(car) {
    const T = this.T, pit = car.zone === 'pit';
    const s = pit ? T.pitOut : T.garageOut;
    const p = T.at(s), gate = this.gates[pit ? 'pitOut' : 'garageOut'];
    const way = pit ? [[this.host.lane(), clamp(gate[1] + 40, gate[1], Math.max(gate[1], car.y))], gate] : [gate];
    this.startPath(car, way, { x: p.x, y: p.y, a: p.a, len: this.trackLen() }, false, () => { car.loc = 'track'; car.s = s; car.lat = 0; car.odo = 0; });
    car.from = car.zone; car.zone = 'racing';
  }
  leaveTrack(car) {
    const zone = car.want, pose = this.slotPose(car.id, zone);
    if (!pose) return;
    const gate = this.gates[zone === 'pit' ? 'pitIn' : 'garageIn'];
    const way = zone === 'pit' ? [gate, [this.host.lane(), pose.y + (gate[1] > pose.y ? 78 : -78)]] : [gate];
    this.startPath(car, way, pose, zone !== 'pit', () => {
      car.loc = 'slot'; car.zone = zone; car.t0 = this.now; car.ringNext = (car.ring + 1) % 3; this.host.onArrive(car.id, zone);
    });
  }

  // Pist görünmüyorsa (terminal tam boy) araç doğrudan yerine geçer.
  teleport(car) {
    if (car.want === 'racing') { car.loc = 'track'; car.zone = 'racing'; car.lat = 0; car.odo = 0; car.s = car.s || Math.random(); }
    else { car.loc = 'slot'; car.zone = car.want; car.t0 = this.now; car.ringNext = (car.ring + 1) % 3; car.snap = true; this.host.onArrive(car.id, car.want); }
  }

  step(car, dt) {
    if (car.loc !== 'path' && !this.visible && car.want !== car.zone) this.teleport(car);
    if (car.loc === 'slot') {
      const pose = this.slotPose(car.id, car.zone);
      if (pose) {
        if (car.spawn) { car.spawn = false; car.enter = 0; car.snap = true; }
        const f = this.now * 1000 < (this.settleUntil || 0) && !car.snap ? 1 - Math.exp(-dt * 14) : 1;
        car.x += (pose.x - car.x) * f; car.y += (pose.y - car.y) * f; car.a = lerpAngle(car.a, pose.a, f); car.len += (pose.len - car.len) * f;
        car.snap = false;
      }
      if (car.enter < 1) car.enter = Math.min(1, car.enter + dt / 0.7);
      if (car.want !== car.zone && this.visible && car.enter >= 1) this.leaveSlot(car);
    } else if (car.loc === 'path') {
      const p = car.path; p.t += dt / p.dur;
      const t = clamp(p.t, 0, 1), e = ease(t), f = e * 90, i = Math.min(89, Math.floor(f)), u = f - i;
      const A = p.path[i], B = p.path[i + 1];
      car.x = A[0] + (B[0] - A[0]) * u; car.y = A[1] + (B[1] - A[1]) * u;
      const q = p.path[Math.min(90, i + 3)], w = p.path[Math.max(0, i - 2)];
      const tangent = Math.atan2(q[1] - w[1], q[0] - w[0]);
      const before = car.a;
      // Garaja araç geri geri itilir: burnu hep piste bakar.
      car.a = p.reverse ? lerpAngle(p.start.a, p.end.a, ease(seg(t, 0.05, 0.75))) : lerpAngle(lerpAngle(p.start.a, tangent, seg(t, 0, 0.12)), p.end.a, seg(t, 0.88, 1));
      car.steer = clamp(lerpAngle(0, car.a - before, 1) * 6, -0.45, 0.45);
      car.len = p.start.len + (p.end.len - p.start.len) * e;
      if (t >= 1) { p.done(); car.path = null; car.steer = 0; }
    } else {
      const T = this.T; if (!T) return;
      const here = T.at(car.s);
      const corner = 1 / (1 + Math.abs(here.k) * T.width * 1.5);
      let v = (1 / LAP_SECONDS) * car.pace * (0.62 + 0.62 * corner) * (1 + car.boost * 0.55) * (calm.matches ? 0.3 : 1);
      car.boost = Math.max(0, car.boost - dt * 0.35);
      if (car.want === 'racing') { // takip mesafesi: grup hâlinde yığılma, ama hızlanan araç geçebilsin
        for (const o of this.cars.values()) if (o !== car && o.loc === 'track') {
          const d = ((((o.s - car.s) % 1) + 1) % 1) * T.total, gap = car.len * 2.6;
          if (d < gap && d > 0) v *= 0.8; else if (T.total - d < gap) v *= 1.08;
        }
      }
      if (car.want !== 'racing') { // çıkışa kadar hızlan, kullanıcıyı bekletme
        const exit = T[car.want === 'pit' ? 'pitIn' : 'garageIn'];
        const left = (((exit - car.s) % 1) + 1) % 1;
        car.rush = Math.max(car.rush || 0, left / 1.5, v * 1.5); v = car.rush;
        if (left <= v * dt || left > 0.995) { car.s = exit; car.rush = 0; car.zone = 'racing'; Object.assign(car, this.trackPose(car)); this.leaveTrack(car); return; }
      }
      car.s = (car.s + v * dt) % 1;
      car.odo += v * dt; // tur, piste çıktığı noktadan sayılır
      if (car.odo >= 1) { car.odo -= 1; this.host.onLap(car.id); }
      car.v = v;
      Object.assign(car, this.trackPose(car, dt)); car.len = this.trackLen();
      car.steer = clamp(here.k * T.width * 0.8, -0.4, 0.4);
    }
  }
  trackPose(car, dt = 0) {
    // Yakındaki araçla yan yana geç, üst üste binme.
    const T = this.T; let target = (car.num % 2 ? -1 : 1) * T.width * 0.1;
    for (const o of this.cars.values()) if (o !== car && o.loc === 'track') {
      let d = Math.abs(o.s - car.s); d = Math.min(d, 1 - d) * T.total;
      if (d < car.len * 1.5) target = (car.num < o.num || (car.num === o.num && car.id < o.id) ? -1 : 1) * T.width * 0.25;
    }
    car.lat += (target - car.lat) * (1 - Math.exp(-dt * 4));
    const p = T.at(car.s, car.lat); return { x: p.x, y: p.y, a: p.a };
  }

  frame(ms) {
    const dt = Math.min(0.05, (ms - this.last) / 1000 || 0.016); this.last = ms; this.now = ms / 1000;
    if (!this.running) return;
    const moving = [...this.cars.values()].some((c) => c.loc !== 'slot' || c.zone !== c.want || c.zone === 'pit' || c.enter < 1 || c.spawn);
    if (!moving && !this.dirty && ms > (this.settleUntil || 0)) return; // hareket yoksa pil harcama
    this.dirty = false;
    for (const car of this.cars.values()) this.step(car, dt);
    const c = this.c; c.setTransform(this.dpr, 0, 0, this.dpr, 0, 0); c.clearRect(0, 0, innerWidth, innerHeight);
    for (const zone of ['idle', 'pit']) {
      const r = this.host.clip(zone).getBoundingClientRect();
      c.save(); c.beginPath(); c.rect(r.left, r.top, r.width, r.height); c.clip();
      for (const car of this.cars.values()) if (car.loc === 'slot' && car.zone === zone) (zone === 'pit' ? this.drawPit(car) : this.drawParked(car));
      c.restore();
    }
    if (this.visible) {
      const r = this.view; c.save(); c.beginPath(); c.rect(r.left, r.top, r.width, r.height); c.clip();
      const out = [...this.cars.values()].filter((k) => k.loc === 'track');
      for (const car of out) this.drawTrail(car);
      for (const car of out) this.draw(car);
      for (const car of out) this.drawTag(car);
      c.restore();
      for (const car of this.cars.values()) if (car.loc === 'path') this.draw(car);
    }
  }

  draw(car, extra) {
    drawCar(this.c, { x: car.x, y: car.y, a: car.a, len: car.len, livery: car.livery, num: car.num, dpr: this.dpr, steer: car.steer || 0, ring: COMPOUNDS[car.ring], ...extra });
  }
  drawParked(car) {
    const e = 1 - (1 - car.enter) ** 3;
    this.draw({ ...car, x: car.x - (1 - e) * 120 }, { alpha: e });
  }
  drawTrail(car) {
    const c = this.c, T = this.T, n = 14, span = (car.v || 0) * 0.5;
    c.lineCap = 'round';
    for (let i = 0; i < n; i++) {
      const a = T.at(car.s - (span * i) / n - (car.len * 0.45) / T.total, car.lat), b = T.at(car.s - (span * (i + 1)) / n - (car.len * 0.45) / T.total, car.lat);
      c.strokeStyle = `rgba(255,255,255,${(0.2 + car.boost * 0.3) * (1 - i / n)})`; c.lineWidth = T.width * 0.13 * (1 - i / n) + 0.5;
      c.beginPath(); c.moveTo(a.x, a.y); c.lineTo(b.x, b.y); c.stroke();
    }
  }
  drawTag(car) {
    const c = this.c, on = car.id === this.selected || car.id === this.hover;
    c.font = '600 13px "Barlow Condensed"'; c.textBaseline = 'middle'; c.textAlign = 'left';
    const name = car.name.length > 22 ? car.name.slice(0, 21) + '…' : car.name;
    const w = c.measureText(name).width + 14, r = this.view;
    const x = clamp(car.x - w / 2, r.left + 4, r.right - w - 4);
    let y = car.y - this.T.width * 0.62 - 20; if (y < r.top + 3) y = car.y + this.T.width * 0.62 + 3;
    c.fillStyle = on ? '#ffd23f' : 'rgba(14,19,20,.86)'; c.beginPath(); c.roundRect(x, y, w, 18, 4); c.fill();
    c.fillStyle = on ? '#14181a' : '#f2f4ee'; c.fillText(name, x + 7, y + 9.8);
  }

  drawPit(car) {
    const c = this.c, k = car.len / 100;
    const el = this.now - car.t0;
    let t = el, first = true;
    if (el > SERVICE + 1) { t = (el - SERVICE - 1) % REPEAT; first = false; if (Math.floor((el - SERVICE - 1) / REPEAT) !== car.cycle) { car.cycle = Math.floor((el - SERVICE - 1) / REPEAT); car.ring = car.ringNext ?? car.ring; car.ringNext = (car.ring + 1) % 3; } } else car.cycle = -1;
    if (calm.matches) t = SERVICE + 0.5;
    const active = t < SERVICE;
    const up = seg(t, 0.05, 0.3) - seg(t, 2.05, 2.25);
    const near = seg(t, 0, 0.25) - seg(t, 2.1, SERVICE + 0.6);
    const off = seg(t, 0.55, 0.9), on = seg(t, 1.1, 1.5);
    const cur = COMPOUNDS[car.ring], next = COMPOUNDS[car.ringNext ?? car.ring];
    const wheels = wheelPositions.map(() => (t < 0.55 ? { off: 0, ring: cur } : t < 1.1 ? { off: off * 17, ring: cur } : { off: (1 - on) * 17, ring: next }));
    const toWorld = (px, py) => ({ x: car.x + (Math.cos(car.a) * px - Math.sin(car.a) * py) * k, y: car.y + (Math.sin(car.a) * px + Math.cos(car.a) * py) * k });

    this.draw(car, { wheels, lift: up, rain: !active && Math.floor(this.now * 2) % 2 === 0 });
    const bob = (i) => Math.sin(this.now * 2.2 + i * 1.7) * 0.7;
    const r = 4.3 * k ** 0.5;
    wheelPositions.forEach((w, i) => {
      const side = Math.sign(w.y);
      const gun = toWorld(w.x + 7, w.y + side * (24 - near * 11) + bob(i)), carry = toWorld(w.x - 9, w.y + side * (27 - near * 9 + (t > 0.55 && t < 1.5 ? 3 : 0)) + bob(i + 4));
      drawCrew(c, carry.x, carry.y, car.a - side * Math.PI / 2, car.livery, r);
      drawCrew(c, gun.x, gun.y, car.a - side * Math.PI / 2 - side * 0.25, car.livery, r, true);
      if ((t > 0.28 && t < 0.55) || (t > 1.5 && t < 1.95)) { // tabanca kıvılcımı
        const p = toWorld(w.x + 2, w.y + side * 7);
        c.strokeStyle = first ? '#ffe28a' : '#ffc94d'; c.lineWidth = 1.1;
        for (let n = 0; n < 5; n++) { const a = Math.random() * TAU, l = 3 + Math.random() * 7; c.beginPath(); c.moveTo(p.x, p.y); c.lineTo(p.x + Math.cos(a) * l, p.y + Math.sin(a) * l); c.stroke(); }
      }
    });
    const front = toWorld(62 - near * 3, bob(9)), rear = toWorld(-63 + near * 3, bob(11));
    drawCrew(c, front.x, front.y, car.a + Math.PI, car.livery, r); drawCrew(c, rear.x, rear.y, car.a, car.livery, r);
  }

  hit(x, y) {
    let best = null, bd = 30;
    for (const car of this.cars.values()) if (car.loc !== 'slot') { const d = Math.hypot(car.x - x, car.y - y); if (d < bd) { bd = d; best = car.id; } }
    return best;
  }
}
