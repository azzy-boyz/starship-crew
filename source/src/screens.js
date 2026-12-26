// Animated computer displays. Each kind is drawn once per tick and shared by every screen of that kind.
import * as THREE from 'three';
const kinds = {}, W = 256, H = 128;
export function screenMat(kind) {
  if (!kinds[kind]) {
    const c = document.createElement('canvas'); c.width = W; c.height = H;
    const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace;
    kinds[kind] = { x: c.getContext('2d'), t, m: new THREE.MeshBasicMaterial({ map: t, color: new THREE.Color(0, 0, 0) }) };
  }
  return kinds[kind].m;
}
const draw = {
  graph(x, t) { x.strokeStyle = '#5df2ff'; x.lineWidth = 3; x.beginPath(); for (let i = 0; i <= W; i += 4) x.lineTo(i, 64 + Math.sin(i * 0.05 + t * 2) * 22 + Math.sin(i * 0.13 - t * 3) * 10); x.stroke(); x.strokeStyle = '#ff7aa8'; x.beginPath(); for (let i = 0; i <= W; i += 4) x.lineTo(i, 74 + Math.sin(i * 0.03 - t) * 26); x.stroke(); },
  bars(x, t) { for (let i = 0; i < 12; i++) { const h = 20 + 70 * Math.abs(Math.sin(i * 1.7 + t * (0.4 + (i % 3) * 0.2))); x.fillStyle = ['#5dffb0', '#ffd166', '#5df2ff'][i % 3]; x.fillRect(14 + i * 19, 114 - h, 13, h); } },
  radar(x, t) { x.strokeStyle = '#5dffb0'; x.lineWidth = 2; for (const r of [18, 36, 54]) { x.beginPath(); x.arc(128, 64, r, 0, 7); x.stroke(); } x.lineWidth = 4; x.beginPath(); x.moveTo(128, 64); x.lineTo(128 + Math.cos(t) * 54, 64 + Math.sin(t) * 54); x.stroke(); x.fillStyle = '#ff7aa8'; for (const [a, r] of [[1, 30], [2.6, 46], [4.4, 24]]) { x.globalAlpha = Math.max(0.15, 1 - (((t - a) % 6.283) + 6.283) % 6.283 / 5); x.beginPath(); x.arc(128 + Math.cos(a) * r, 64 + Math.sin(a) * r, 5, 0, 7); x.fill(); } x.globalAlpha = 1; },
  map(x, t) { x.strokeStyle = '#8f7bff'; x.lineWidth = 2; const p = [[24, 90], [70, 40], [120, 76], [172, 30], [228, 66]]; x.setLineDash([6, 5]); x.lineDashOffset = -t * 12; x.beginPath(); p.forEach((q) => x.lineTo(...q)); x.stroke(); x.setLineDash([]); p.forEach((q, i) => { x.fillStyle = ['#ffd166', '#5dffb0', '#ff7aa8', '#5df2ff', '#fff'][i]; x.beginPath(); x.arc(q[0], q[1], 6 + (i === Math.floor(t) % 5 ? 4 : 0), 0, 7); x.fill(); }); },
  dna(x, t) { for (let i = 0; i < 26; i++) { const a = i * 0.42 + t, y = Math.sin(a) * 34; x.strokeStyle = '#376b80'; x.lineWidth = 2; x.beginPath(); x.moveTo(12 + i * 9, 64 - y); x.lineTo(12 + i * 9, 64 + y); x.stroke(); x.fillStyle = '#5dffb0'; x.fillRect(9 + i * 9, 61 - y, 6, 6); x.fillStyle = '#ff7aa8'; x.fillRect(9 + i * 9, 61 + y, 6, 6); } },
  text(x, t) { for (let i = 0; i < 7; i++) { x.fillStyle = i === 0 ? '#ffd166' : '#a9e8ff'; x.fillRect(16, 14 + i * 15, 40 + ((i * 67) % 150), 6); } if (t % 1 < 0.5) { x.fillStyle = '#fff'; x.fillRect(16, 119, 10, 5); } },
};
export function tickScreens(t, on) {
  for (const k in kinds) { const s = kinds[k]; s.m.color.setScalar(on * 1.35); if (on < 0.05) continue; s.x.fillStyle = '#0c1433'; s.x.fillRect(0, 0, W, H); draw[k](s.x, t); s.t.needsUpdate = true; }
}
export function signTexture(text, accent) {
  const c = document.createElement('canvas'); c.width = 512; c.height = 80; const x = c.getContext('2d');
  x.fillStyle = '#1d1a3a'; x.fillRect(0, 0, 512, 80); x.fillStyle = accent; x.fillRect(0, 70, 512, 10);
  x.fillStyle = '#fff'; x.font = '700 46px Bahnschrift, "Avenir Next", "Segoe UI", Roboto, sans-serif'; x.textAlign = 'center'; x.textBaseline = 'middle'; x.fillText(text, 256, 38);
  const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 4; return t;
}
