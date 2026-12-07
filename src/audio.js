// Tiny WebAudio sound kit: no files to load.
let ctx = null, master = null, muted = false;

function ensure() {
  if (!ctx) {
    const AC = window.AudioContext || window.webkitAudioContext;
    if (!AC) return null;
    ctx = new AC();
    master = ctx.createGain(); master.gain.value = 0.25; master.connect(ctx.destination);
  }
  if (ctx.state === 'suspended') ctx.resume();
  return ctx;
}

function tone(freq, start, dur, type = 'sine', vol = 0.5) {
  if (muted || !ensure()) return;
  const o = ctx.createOscillator(), g = ctx.createGain();
  o.type = type; o.frequency.value = freq;
  const t = ctx.currentTime + start;
  g.gain.setValueAtTime(0, t);
  g.gain.linearRampToValueAtTime(vol, t + 0.01);
  g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
  o.connect(g); g.connect(master);
  o.start(t); o.stop(t + dur + 0.05);
}

export const sfx = {
  unlock: ensure,
  pick() { tone(660, 0, 0.06, 'triangle', 0.15); },
  hang() { [1046, 1318, 1568].forEach((f, i) => tone(f, i * 0.06, 0.5, 'sine', 0.35)); },
  greet() { tone(784, 0, 0.18, 'triangle', 0.3); tone(1046, 0.12, 0.3, 'triangle', 0.3); },
  buy() { tone(523, 0, 0.12, 'square', 0.12); tone(784, 0.08, 0.2, 'square', 0.12); },
  deny() { tone(180, 0, 0.15, 'sawtooth', 0.12); },
  door() { tone(140, 0, 0.25, 'triangle', 0.3); tone(110, 0.1, 0.35, 'triangle', 0.25); },
  area() { [523, 659, 784, 1046].forEach((f, i) => tone(f, i * 0.12, 0.6, 'triangle', 0.3)); },
  bikeBell() { tone(2093, 0, 0.5, 'sine', 0.25); tone(2637, 0.09, 0.6, 'sine', 0.25); },
  sleighBells() { for (let i = 0; i < 3; i++) tone(3000 + Math.random() * 1200, i * 0.05, 0.12, 'sine', 0.07); },
  star() { [1568, 2093, 2637, 3136].forEach((f, i) => tone(f, i * 0.05, 0.45, 'sine', 0.22)); },
  jingle() {
    const n = [659, 659, 659, 0, 659, 659, 659, 0, 659, 784, 523, 587, 659];
    n.forEach((f, i) => f && tone(f, i * 0.18, 0.3, 'triangle', 0.35));
  },
  get muted() { return muted; },
  set muted(v) { muted = v; },
};
