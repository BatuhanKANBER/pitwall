// Sesler dosyasız, WebAudio ile üretilir.
let ctx = null;
let muted = false;
export const setMuted = (v) => { muted = v; };

function tone(freq, at, dur, { type = 'square', gain = 0.035, to = freq, cutoff = 2600 } = {}) {
  const o = ctx.createOscillator(), g = ctx.createGain(), f = ctx.createBiquadFilter(), t = ctx.currentTime + at;
  o.type = type; o.frequency.setValueAtTime(freq, t); o.frequency.exponentialRampToValueAtTime(to, t + dur);
  f.type = 'lowpass'; f.frequency.value = cutoff;
  g.gain.setValueAtTime(0.0001, t); g.gain.exponentialRampToValueAtTime(gain, t + 0.012); g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
  o.connect(f).connect(g).connect(ctx.destination); o.start(t); o.stop(t + dur + 0.02);
}
export function play(name) {
  if (muted) return;
  ctx ??= new AudioContext();
  if (ctx.state === 'suspended') ctx.resume();
  if (name === 'permission') { tone(880, 0, 0.09); tone(880, 0.14, 0.09); tone(1175, 0.28, 0.16); } // telsiz: cevap bekliyor
  else if (name === 'done') { tone(587, 0, 0.12, { type: 'triangle', gain: 0.07 }); tone(880, 0.12, 0.22, { type: 'triangle', gain: 0.07 }); }
  else if (name === 'error') { tone(330, 0, 0.16); tone(220, 0.17, 0.28); }
  else if (name === 'go') { tone(70, 0, 0.75, { type: 'sawtooth', gain: 0.06, to: 290, cutoff: 700 }); }
}
