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
  craft() { tone(880 + Math.random() * 120, 0, 0.08, 'triangle', 0.18); },
  hang() { [1046, 1318, 1568].forEach((f, i) => tone(f, i * 0.06, 0.5, 'sine', 0.35)); },
  crew() { tone(1568, 0, 0.25, 'sine', 0.12); },
  buy() { tone(523, 0, 0.12, 'square', 0.12); tone(784, 0.08, 0.2, 'square', 0.12); },
  deny() { tone(180, 0, 0.15, 'sawtooth', 0.12); },
  zone() { [523, 659, 784, 1046].forEach((f, i) => tone(f, i * 0.12, 0.6, 'triangle', 0.3)); },
  jingle() {
    // E E E, E E E, E G C D E
    const n = [659, 659, 659, 0, 659, 659, 659, 0, 659, 784, 523, 587, 659];
    n.forEach((f, i) => f && tone(f, i * 0.18, 0.3, 'triangle', 0.35));
  },
  get muted() { return muted; },
  set muted(v) { muted = v; },
};
