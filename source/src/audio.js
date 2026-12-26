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
export const sfx = {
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
