// All sounds are made in code, so there are no sound files to load.
let ac, out, hum, humGain, noiseBuf;
export function start(vol) {
  if (ac) { ac.resume?.(); return; }
  try {
    ac = new (window.AudioContext || window.webkitAudioContext)(); out = ac.createGain(); out.gain.value = vol; out.connect(ac.destination);
    noiseBuf = ac.createBuffer(1, ac.sampleRate * 2, ac.sampleRate); const d = noiseBuf.getChannelData(0); for (let i = 0; i < d.length; i++) d[i] = Math.random() * 2 - 1;
    humGain = ac.createGain(); humGain.gain.value = 0.0; humGain.connect(out);
    const f = ac.createBiquadFilter(); f.type = 'lowpass'; f.frequency.value = 170; f.connect(humGain);
    const n = ac.createBufferSource(); n.buffer = noiseBuf; n.loop = true; const ng = ac.createGain(); ng.gain.value = 0.5; n.connect(ng).connect(f); n.start();
    for (const [q, g] of [[55, 0.28], [55.6, 0.24], [82.5, 0.1]]) { hum = ac.createOscillator(); hum.type = 'triangle'; hum.frequency.value = q; const k = ac.createGain(); k.gain.value = g; hum.connect(k).connect(f); hum.start(); }
  } catch { ac = null; }
}
export const volume = (v) => { if (out) out.gain.value = v; };
export const engine = (v) => { if (humGain) humGain.gain.setTargetAtTime(v, ac.currentTime, 0.8); };
// A soft engine while you drive. n: 0 off, 1 buggy, 2 jet bike, 3 mech
let mot; export function motor(n, k = 0, fast) {
  if (!ac || (!n && !mot)) return; if (!mot) { const g = ac.createGain(), f = ac.createBiquadFilter(), o = ac.createOscillator(), p = ac.createOscillator(); g.gain.value = 0; f.type = 'lowpass'; f.frequency.value = 300; o.type = 'triangle'; p.type = 'sawtooth'; const q = ac.createGain(); q.gain.value = 0.25; o.connect(f); p.connect(q).connect(f); f.connect(g).connect(out); o.start(); p.start(); mot = { g, f, o, p, on: 0 }; }
  const t = ac.currentTime; if (!n) { if (mot.on) { mot.on = 0; mot.g.gain.setTargetAtTime(0, t, 0.12); } return; } mot.on = n; const hz = [0, 46, 88, 34][n] * (1 + k * [0, 1.25, 1.5, 0.3][n]); mot.o.frequency.setTargetAtTime(hz, t, 0.08); mot.p.frequency.setTargetAtTime(hz * 1.01, t, 0.08); mot.f.frequency.setTargetAtTime(220 + k * 420 + (fast ? 200 : 0), t, 0.1); mot.g.gain.setTargetAtTime(0.018 + k * 0.05 + (fast ? 0.015 : 0), t, 0.12);
}
export const pause = (p) => { if (ac) p ? ac.suspend() : ac.resume(); };
function tone(f0, f1, t, g, type = 'sine', at = 0) {
  if (!ac) return; const o = ac.createOscillator(), k = ac.createGain(), s = ac.currentTime + at;
  o.type = type; o.frequency.setValueAtTime(f0, s); o.frequency.exponentialRampToValueAtTime(f1, s + t);
  k.gain.setValueAtTime(0, s); k.gain.linearRampToValueAtTime(g, s + 0.012); k.gain.exponentialRampToValueAtTime(0.0005, s + t); o.connect(k).connect(out); o.start(s); o.stop(s + t + 0.02);
}
function hiss(f0, f1, t, g, q = 1, type = 'bandpass') {
  if (!ac) return; const n = ac.createBufferSource(), f = ac.createBiquadFilter(), k = ac.createGain(), s = ac.currentTime;
  n.buffer = noiseBuf; f.type = type; f.Q.value = q; f.frequency.setValueAtTime(f0, s); f.frequency.exponentialRampToValueAtTime(f1, s + t);
  k.gain.setValueAtTime(g, s); k.gain.exponentialRampToValueAtTime(0.0005, s + t); n.connect(f).connect(k).connect(out); n.start(s, Math.random()); n.stop(s + t);
}
let wind, place = ''; const AIR = { verdant: [520, 0.05], cinder: [130, 0.16], frost: [760, 0.075], echo: [300, 0.03], home: [600, 0.03], ghost: [240, 0.11] };
export function wild(where) {                    // the sound of being outside: wind, and birds, bubbling or chimes
  if (!ac) return; if (!wind) { wind = ac.createGain(); wind.gain.value = 0; wind.connect(out); const n = ac.createBufferSource(), f = ac.createBiquadFilter(); n.buffer = noiseBuf; n.loop = true; f.type = 'bandpass'; f.frequency.value = 520; f.Q.value = 0.6; n.connect(f).connect(wind); n.start(); wind.f = f; setInterval(() => { if (!place || ac.state !== 'running' || Math.random() > 0.6) return; if (place === 'cinder') { const b = 60 + Math.random() * 60; tone(b, b * 2.2, 0.16, 0.07); return; } if (place !== 'verdant' && place !== 'home') { if (Math.random() < 0.45) { const f = [784, 880, 1047, 1175, 1319][Math.floor(Math.random() * 5)] * (place === 'echo' ? 0.5 : 1); tone(f, f, 2.2, 0.018); } return; } { const b = 900 + Math.random() * 1700; [0, 1, 2].slice(0, 1 + Math.random() * 3).forEach((i) => tone(b * (1 + i * 0.12), b * (1.15 + i * 0.1), 0.12, 0.018, 'sine', i * 0.16)); } }, 900); }
  place = where; const [f, g] = AIR[where] || [520, 0]; if (where) wind.f.frequency.value = f; wind.gain.setTargetAtTime(g, ac.currentTime, 0.8);
}
export const note = (f, g = 0.16) => { tone(f, f, 1.1, g, 'triangle'); tone(f * 2, f * 2, 0.7, g * 0.4); };
export const giggle = (g) => { for (let i = 0; i < 4; i++) tone(900 + (i % 2) * 260 + Math.random() * 90, 1150 + (i % 2) * 260, 0.08, 0.09 * g, 'triangle', i * 0.1); };
export const patter = (g) => tone(180, 90, 0.07, 0.12 * g, 'square');
const audioThud = () => thud();
export const thud = () => { tone(90, 38, 0.3, 0.2, 'triangle'); hiss(300, 80, 0.2, 0.2); };
let mg, mTimer = 0, mStep = 0, mNext = 0, mSong = 0;
// Three small tunes for the jukebox. Each is [seconds per step, bass, lead], written as steps above a low A. A dot is a rest.
const TUNES = [null, [0.145, '0...0.7.5...5.3.3...3.7.7...7.5.2.', '..12.15.17.15.12...10.12.15.12.10.7.10', 'square'], [0.23, '0...5...8...7...0...5...3...7...', '12.....15..17......20..19......15..12......', 'triangle'], [0.125, '0.0.0.0.3.3.3.3.5.5.5.5.7.7.10.7.', '...12.12..15....12.10.12....19.17.15.', 'sawtooth']].map((t) => t && [t[0], ...[t[1], t[2]].map((s) => s.match(/\d+|\./g)), t[3]]);
export function music(n) {
  mSong = n; clearInterval(mTimer); if (!ac || !n) return; if (!mg) { mg = ac.createGain(); mg.gain.value = 0; mg.connect(out); } mStep = 0; mNext = ac.currentTime + 0.1; const [len, bass, lead, wave] = TUNES[n];
  const play = (f, at, d, g, type) => { const o = ac.createOscillator(), k = ac.createGain(), l = ac.createBiquadFilter(); l.type = 'lowpass'; l.frequency.value = 1500; o.type = type; o.frequency.value = f; k.gain.setValueAtTime(g, at); k.gain.exponentialRampToValueAtTime(0.0005, at + d); o.connect(l).connect(k).connect(mg); o.start(at); o.stop(at + d); };
  mTimer = setInterval(() => { if (ac.state !== 'running') { mNext = ac.currentTime + 0.1; return; } while (mNext < ac.currentTime + 0.4) { const b = bass[mStep % bass.length], q = lead[mStep % lead.length], hz = (k) => 110 * 2 ** (k / 12); if (b !== '.') play(hz(+b), mNext, len * 1.9, 0.2, 'triangle'); if (q !== '.') play(hz(+q + 12), mNext, len * 3, 0.045, wave); if (n !== 2 || mStep % 8 === 4) { if (mStep % 4 === 0) { const o = ac.createOscillator(), k = ac.createGain(); o.frequency.setValueAtTime(140, mNext); o.frequency.exponentialRampToValueAtTime(40, mNext + 0.14); k.gain.setValueAtTime(0.26, mNext); k.gain.exponentialRampToValueAtTime(0.0005, mNext + 0.16); o.connect(k).connect(mg); o.start(mNext); o.stop(mNext + 0.17); } if (mStep % 4 === 2) { const s = ac.createBufferSource(), f = ac.createBiquadFilter(), k = ac.createGain(); s.buffer = noiseBuf; f.type = 'highpass'; f.frequency.value = 6000; k.gain.setValueAtTime(0.07, mNext); k.gain.exponentialRampToValueAtTime(0.0005, mNext + 0.05); s.connect(f).connect(k).connect(mg); s.start(mNext, Math.random()); s.stop(mNext + 0.06); } } mNext += len; mStep++; } }, 120);
}
export const musicGain = (v) => { if (mg && ac) mg.gain.setTargetAtTime(mSong ? v : 0, ac.currentTime, 0.2); };
export const sfx = {
  clonk: (m, g = 1) => { const f = 330 / Math.max(0.5, m); tone(f, f * 0.55, 0.12, 0.2 * g, 'triangle'); hiss(900 / m, 300, 0.07, 0.25 * g); }, squeak: (k, g = 1) => { const [a, b, t, w] = [[700, 1300, 0.12, 'square'], [900, 1500, 0.16, 'sawtooth'], [180, 420, 0.25, 'triangle'], [1200, 1800, 0.3, 'triangle']][k - 1]; tone(a, b, t * 0.6, 0.09 * g, w); tone(b, a * 0.9, t, 0.08 * g, w, t * 0.55); },
  splat: () => { hiss(500, 120, 0.25, 0.5, 0.7); tone(220, 70, 0.2, 0.15, 'triangle'); }, boom: (g = 1) => { tone(110, 30, 0.8, 0.45 * g, 'triangle'); hiss(900, 60, 0.9, 0.7 * g, 0.5); [784, 1047, 1319].forEach((f, i) => tone(f, f * 1.2, 0.18, 0.05 * g, 'square', 0.1 + i * 0.06)); }, grab: () => tone(300, 620, 0.16, 0.12, 'sine'), toss: () => { hiss(500, 1500, 0.2, 0.2); tone(500, 260, 0.18, 0.08, 'sine'); },
  bonk: () => { tone(210, 90, 0.16, 0.32, 'square'); tone(520, 300, 0.1, 0.12, 'triangle'); }, yelp: () => { tone(500, 1100, 0.18, 0.1, 'triangle'); tone(1100, 380, 0.35, 0.1, 'triangle', 0.17); }, thump: (g = 1) => { tone(120, 50, 0.16, 0.25 * g, 'triangle'); hiss(260, 90, 0.12, 0.35 * g); }, bubble: () => tone(420, 900, 0.14, 0.09, 'sine'), pfft: () => { hiss(2200, 900, 0.16, 0.3, 0.8); tone(700, 1400, 0.1, 0.05, 'square'); }, sproing: () => tone(240, 560, 0.18, 0.12, 'square'), snow: () => hiss(2600, 1600, 0.12, 0.09, 0.7), slap: () => { hiss(1100, 300, 0.08, 0.35); tone(300, 160, 0.09, 0.12, 'square'); }, quack: () => { tone(420, 300, 0.12, 0.14, 'sawtooth'); tone(400, 260, 0.16, 0.13, 'sawtooth', 0.15); }, egg: () => [784, 988, 1175, 1568, 1976].forEach((f, i) => tone(f, f, 0.5, 0.08, 'triangle', i * 0.09)),
  zap: (l = 0, g = 1) => { tone(1500 + l * 180, 260, 0.13, 0.09 * g, 'square'); tone(2300, 700, 0.07, 0.05 * g, 'sine'); }, hit: () => { tone(320, 120, 0.1, 0.16, 'triangle'); hiss(1800, 700, 0.07, 0.16); }, pop: () => { tone(260, 900, 0.16, 0.16, 'triangle'); hiss(1400, 300, 0.22, 0.3, 0.8); },
  chirp: (k) => [[380, 620], [210, 150], [900, 1300]][k]?.reduce((a, b) => { tone(a, b, 0.14, 0.08, 'square'); tone(b, a, 0.12, 0.06, 'square', 0.13); }), roar: () => { tone(120, 48, 0.9, 0.3, 'sawtooth'); hiss(500, 120, 0.9, 0.35, 0.8); }, orb: () => tone(700, 240, 0.22, 0.08, 'sine'),
  ouch: () => { tone(420, 130, 0.22, 0.2, 'square'); hiss(700, 200, 0.16, 0.2); }, gem: (n = 1) => { const f = 660 * 2 ** ([0, 2, 4, 7, 9, 12, 14, 16, 19, 21, 24, 26, 28, 31, 33][n | 0] / 12); tone(f, f, 0.16, 0.06, 'triangle'); tone(f * 2, f * 2, 0.1, 0.025); }, ring: (n = 1) => { const f = 392 * 2 ** (Math.min(16, n) / 12); tone(f, f * 1.5, 0.25, 0.12, 'triangle'); },
  win: () => [523, 659, 784, 1047, 784, 1047].forEach((f, i) => tone(f, f, 0.3, 0.1, 'triangle', i * 0.11)), chest: () => { tone(120, 260, 0.35, 0.12, 'sawtooth'); [523, 659, 784, 988].forEach((f, i) => tone(f, f, 0.5, 0.07, 'triangle', 0.25 + i * 0.07)); }, launch: () => { hiss(300, 2600, 0.9, 0.5, 0.7); tone(70, 420, 0.7, 0.28, 'sawtooth'); audioThud(); }, purr: () => [440, 554, 659].forEach((f, i) => tone(f, f * 1.12, 0.13, 0.07, 'sine', i * 0.1)),
  bite: () => [880, 1175, 880, 1175].forEach((f, i) => tone(f, f, 0.08, 0.08, 'square', i * 0.09)), gong: () => { for (const [f, g] of [[98, 0.25], [147, 0.12], [233, 0.08], [311, 0.05]]) tone(f, f * 0.98, 3.2, g, 'triangle'); }, kick: () => { tone(180, 80, 0.12, 0.2, 'triangle'); hiss(900, 300, 0.06, 0.12); }, bounce: () => tone(150, 90, 0.09, 0.09, 'triangle'), horn: () => { for (const f of [87, 110, 131]) { tone(f, f, 1.3, 0.13, 'sawtooth'); tone(f, f, 1.6, 0.1, 'sawtooth', 0.0); } }, jet: () => hiss(500, 1700, 0.35, 0.22, 0.8), board: () => { tone(160, 420, 0.3, 0.1, 'sine'); hiss(700, 1500, 0.25, 0.08); },
  sizzle: () => { hiss(3500, 900, 0.8, 0.25, 0.6); tone(300, 700, 0.25, 0.1, 'triangle'); }, crack: () => { hiss(2600, 700, 0.18, 0.4, 2); tone(900, 200, 0.12, 0.12, 'square'); },
  boing: () => { tone(130, 420, 0.35, 0.2, 'triangle'); hiss(300, 900, 0.2, 0.08); }, creak: () => { tone(95, 60, 0.7, 0.16, 'sawtooth'); hiss(400, 200, 0.6, 0.12, 3); }, splash: () => hiss(900, 400, 0.14, 0.1),
  wake: () => [262, 330, 392, 523, 659].forEach((f, i) => tone(f, f, 1.8, 0.09, 'triangle', i * 0.13)), wrong: () => tone(170, 110, 0.4, 0.12, 'square'),
  jump: () => { tone(40, 520, 3.4, 0.2, 'sawtooth'); hiss(200, 3000, 3.4, 0.25); }, arrive: () => { hiss(2400, 90, 2.2, 0.5, 0.7); tone(300, 45, 1.6, 0.25, 'triangle'); },
  step: () => hiss(190 + Math.random() * 120, 90, 0.09, 0.3, 1.2),
  land: () => hiss(160, 60, 0.16, 0.6),
  door: () => { hiss(500, 1700, 0.28, 0.12, 1.5); tone(140, 90, 0.2, 0.08, 'triangle'); },
  click: () => tone(620, 880, 0.09, 0.09, 'triangle'),
  pick: () => [523, 784, 1047].forEach((f, i) => tone(f, f, 0.22, 0.1, 'triangle', i * 0.07)),
  power: () => { tone(45, 240, 2.4, 0.22, 'sawtooth'); [262, 330, 392, 523].forEach((f, i) => tone(f, f, 1.3, 0.08, 'triangle', 1.5 + i * 0.12)); },
  air: () => hiss(2600, 700, 2.2, 0.22, 0.7),
  beep: () => [880, 1320, 990].forEach((f, i) => tone(f, f * 1.1, 0.09, 0.05, 'square', i * 0.1)),
  odd: () => [196, 185, 233, 175].forEach((f, i) => tone(f, f * 0.98, 0.9, 0.09, 'sine', i * 0.32)),
};
// the same sound cannot start again within a twentieth of a second, so nothing can ever buzz
for (const k in sfx) { const f = sfx[k]; let last = -1; sfx[k] = (...a) => { const t = performance.now(); if (t - last < 50) return; last = t; f(...a); }; }
