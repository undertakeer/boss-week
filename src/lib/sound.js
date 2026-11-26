/* Звуки собираются на лету через Web Audio — никаких файлов.
   На iPhone звук включается только после первого касания, а это и есть удар. */
let ctx = null;
let enabled = true;

export function setSoundEnabled(v) { enabled = v; }

function create() {
  try {
    const AC = window.AudioContext || window.webkitAudioContext;
    if (AC && !ctx) ctx = new AC();
  } catch {
    ctx = null;
  }
}

/** Создать аудиодвижок заранее, в простое: при первом ударе это стоило бы ~200 мс задержки */
export function warmUpSound() {
  if (ctx || !enabled) return;
  const run = () => create();
  if ("requestIdleCallback" in window) window.requestIdleCallback(run, { timeout: 3000 });
  else setTimeout(run, 1200);
}

function ac() {
  if (!enabled) return null;
  if (!ctx) create();
  if (!ctx) return null;
  if (ctx.state === "suspended") ctx.resume().catch(() => {});
  return ctx;
}

const noiseCache = new Map();

function tone(c, { type = "sine", from, to, dur, gain = 0.2, delay = 0 }) {
  const t = c.currentTime + delay;
  const o = c.createOscillator();
  const g = c.createGain();
  o.type = type;
  o.frequency.setValueAtTime(from, t);
  o.frequency.exponentialRampToValueAtTime(Math.max(20, to), t + dur);
  g.gain.setValueAtTime(0.0001, t);
  g.gain.exponentialRampToValueAtTime(gain, t + 0.008);
  g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
  o.connect(g).connect(c.destination);
  o.start(t);
  o.stop(t + dur + 0.02);
}

function noise(c, { dur = 0.12, gain = 0.25, freq = 1800, delay = 0 }) {
  const t = c.currentTime + delay;
  let buf = noiseCache.get(dur);
  if (!buf) {
    const len = Math.floor(c.sampleRate * dur);
    buf = c.createBuffer(1, len, c.sampleRate);
    const ch = buf.getChannelData(0);
    for (let i = 0; i < len; i++) ch[i] = (Math.random() * 2 - 1) * (1 - i / len) ** 2;
    noiseCache.set(dur, buf);
  }
  const src = c.createBufferSource();
  src.buffer = buf;
  const f = c.createBiquadFilter();
  f.type = "bandpass";
  f.frequency.value = freq;
  const g = c.createGain();
  g.gain.value = gain;
  src.connect(f).connect(g).connect(c.destination);
  src.start(t);
}

export function playHit(crit = false) {
  const c = ac();
  if (!c) return;
  tone(c, { type: "square", from: crit ? 260 : 180, to: 40, dur: 0.16, gain: 0.16 });
  noise(c, { dur: crit ? 0.2 : 0.12, gain: crit ? 0.4 : 0.28, freq: crit ? 2600 : 1600 });
  if (crit) tone(c, { type: "sawtooth", from: 900, to: 1800, dur: 0.12, gain: 0.06, delay: 0.03 });
}

export function playHeal() {
  const c = ac();
  if (!c) return;
  tone(c, { type: "sine", from: 300, to: 700, dur: 0.35, gain: 0.14 });
  tone(c, { type: "triangle", from: 450, to: 1050, dur: 0.4, gain: 0.08, delay: 0.08 });
}

export function playShield() {
  const c = ac();
  if (!c) return;
  tone(c, { type: "triangle", from: 1400, to: 900, dur: 0.25, gain: 0.12 });
  tone(c, { type: "sine", from: 2100, to: 1900, dur: 0.3, gain: 0.06, delay: 0.05 });
}

export function playVictory() {
  const c = ac();
  if (!c) return;
  [523, 659, 784, 1047].forEach((f, i) => tone(c, { type: "square", from: f, to: f, dur: 0.18, gain: 0.08, delay: i * 0.11 }));
  tone(c, { type: "sawtooth", from: 1047, to: 1047, dur: 0.6, gain: 0.06, delay: 0.46 });
}

export function playDefeat() {
  const c = ac();
  if (!c) return;
  [392, 330, 262].forEach((f, i) => tone(c, { type: "triangle", from: f, to: f * 0.97, dur: 0.3, gain: 0.1, delay: i * 0.22 }));
}
