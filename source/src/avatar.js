// The astronaut: yours in third-person view, and everyone else's.
import * as THREE from 'three';
import { Lit } from './detail.js';
import { RoundedBoxGeometry } from 'three/addons/geometries/RoundedBoxGeometry.js';
import { polish } from './fx.js';
import { SUITS, BOARDS, wear } from './gear.js';

const G = {}, rb = (w, h, d, r = 0.05, taper = 1) => { const k = [w, h, d, r, taper].join(); if (!G[k]) { const g = (G[k] = new RoundedBoxGeometry(w, h, d, 3, Math.min(r, w / 2, h / 2, d / 2))), a = g.attributes.position; if (taper !== 1) { for (let i = 0; i < a.count; i++) { const t = 1 + (taper - 1) * (0.5 - a.getY(i) / h); a.setX(i, a.getX(i) * t); a.setZ(i, a.getZ(i) * t); } g.computeVertexNormals(); } g.userData.keep = true; } return G[k]; };
const once = (k, f) => { if (!G[k]) { G[k] = f(); G[k].userData.keep = true; } return G[k]; };
const flameM = new THREE.MeshBasicMaterial({ color: new THREE.Color('#8fe3ff').multiplyScalar(1.6), transparent: true, opacity: 0.8, blending: THREE.AdditiveBlending, depthWrite: false });

// The zapper, also used in first person. Its colour shows how strong it is.
export const ZAP = ['#8fe3ff', '#7dffb0', '#ffd04a', '#ff8fe0'];
export function makeZapper(level = 0) {
  const g = new THREE.Group(), M = (c) => polish(new Lit({ color: c })), add = (geo, m, x, y, z) => { const o = new THREE.Mesh(geo, m); o.position.set(x, y, z); g.add(o); return o; }, white = M('#f3f1ee'), dark = M('#34315a'), hot = new THREE.MeshBasicMaterial({ color: new THREE.Color(ZAP[level]).multiplyScalar(1.5) });
  add(rb(0.09, 0.12, 0.34, 0.035), white, 0, 0, -0.06); add(rb(0.07, 0.17, 0.09, 0.03), dark, 0, -0.12, 0.04); add(rb(0.05, 0.035, 0.2, 0.015), dark, 0, 0.068, -0.05);
  for (let i = 0; i < 3; i++) add(once('ring' + i, () => new THREE.TorusGeometry(0.052 - i * 0.008, 0.009, 6, 16)), hot, 0, 0, -0.25 - i * 0.05); add(once('tip', () => new THREE.IcosahedronGeometry(0.026, 1)), hot, 0, 0, -0.38);
  g.userData.level = (n) => hot.color.set(ZAP[n]).multiplyScalar(1.5); const plain = [...g.children], grip = plain[1]; let toy = null;
  g.userData.kind = (i) => { toy?.removeFromParent(); toy = wear('gun', i); plain.forEach((o) => { o.visible = !toy || o === grip; }); if (toy) g.add(toy); }; return g;
}
export function makeBoard(color) {
  const g = new THREE.Group(), top = new THREE.Mesh(rb(0.5, 0.08, 1.7, 0.04), polish(new Lit({ color }))), glow = new THREE.Mesh(rb(0.38, 0.05, 1.45, 0.02), new THREE.MeshBasicMaterial({ color: new THREE.Color('#8fe3ff').multiplyScalar(1.6) })); glow.position.y = -0.05; g.add(top, glow);
  const stripe = new THREE.Mesh(rb(0.12, 0.02, 1.5, 0.008), new Lit({ color: '#ffffff' })); stripe.position.y = 0.045; g.add(stripe); g.userData.paint = top.material; const plain = [...g.children]; let toy = null;
  g.userData.kind = (i) => { g.userData.pet = !!BOARDS[i]?.pet; toy?.removeFromParent(); toy = wear('board', i); plain.forEach((o) => { o.visible = !toy; }); if (toy) g.add(toy); }; return g;
}
// Bit, the little companion drone.
export function makeBit() {
  const g = new THREE.Group(), M = (c) => polish(new Lit({ color: c })), b = new THREE.Mesh(once('bit', () => new THREE.SphereGeometry(0.15, 14, 10)), M('#f3f1ee')), v = new THREE.Mesh(rb(0.2, 0.11, 0.08, 0.04), new THREE.MeshBasicMaterial({ color: '#17305c' })); v.position.z = -0.115; g.add(b, v);
  for (const s of [-1, 1]) { const e = new THREE.Mesh(once('biteye', () => new THREE.SphereGeometry(0.022, 8, 6)), new THREE.MeshBasicMaterial({ color: new THREE.Color('#8ff5ff').multiplyScalar(1.8) })); e.position.set(s * 0.045, 0.005, -0.155); g.add(e); const w = new THREE.Mesh(once('bitwing', () => new THREE.TorusGeometry(0.07, 0.016, 5, 14).rotateX(Math.PI / 2)), M('#ff6f52')); w.position.set(s * 0.21, 0.02, 0); g.add(w); }
  return g;
}

// Poses for photos. l: legs (forward, sideways, knees), a: arms (forward, sideways, elbows, elbows sideways). Left, then right
const POSE = [null, { l: [0, 0, -0.5, 0.5, 0, 0], a: [0, 0, -2.25, 2.25, 0, 0, 0, 0], y: -0.08 }, { l: [0, 0, -0.22, 0.22, 0, 0], a: [0, 2.95, -0.85, 0.15, 0, 0, 1.45, 0], c: 0.12 }, { l: [0, 0, -0.2, 0.2, 0, 0], a: [0, 0, -1.5, 1.5, 0, 0, -1.75, 1.75], c: -0.1 }, { l: [0.1, -0.1, -0.2, 0.2, -0.1, -0.1], a: [1.75, 0.2, 0.75, 2.05, 1.1, 0, 0, 0], h: 0.55, c: 0.15 }, { l: [0.05, -0.05, -0.08, 0.08, 0, 0], a: [0.75, 0.95, 0.35, -0.3, 1.2, 1.95, 0, 0], h: -0.18 },
  { l: [-0.12, -0.3, 0, 0, -0.15, -0.5], a: [0.1, 2.95, -0.2, 0, 0, 0, 0, 0], up: 0.75, lean: -1.2 }, { l: [0.35, -0.3, 0, 0, -0.1, -0.2], a: [1.55, 1.4, 0, 0, 0.05, 0.25, 0, 0], h: 0.4, w: 0.04 }, { l: [0.05, 0.9, 0, 0.55, 0, -1.7], a: [0, 0, -2.65, 2.65, 0, 0, 0.75, -0.75], y: 0.05 }, { l: [1.5, 1.45, -0.12, 0.12, -0.1, -0.25], a: [-0.6, -0.6, -0.3, 0.3, 0, 0, 0, 0], y: -0.66 }, { l: [0, 0, -0.1, 0.1, 0, 0], a: [0, 0, -0.15, 2.45, 0, 0, 0, 0.35], w: 0.28, h: 0.12 }];
export function makeAvatar(look = 0) {
  const color = typeof look === 'string' ? look : SUITS[look].c;
  const g = new THREE.Group(), M = (c) => polish(new Lit({ color: c }), { k: 0.55 });
  const suit = M(color), white = M('#f3f1ee'), dark = M('#34315a'), visor = polish(new Lit({ color: '#1d3f78', emissive: '#0d2348' }), { rim: '#9fe6ff', k: 1.6 }), shine = new THREE.MeshBasicMaterial({ color: '#d8f6ff' }), light = new THREE.MeshBasicMaterial({ color: new THREE.Color('#8fe3ff').multiplyScalar(1.5) });
  const put = (p, geo, m, x, y, z) => { const o = new THREE.Mesh(geo, m); o.position.set(x, y, z); p.add(o); return o; };
  const tilt = new THREE.Group(), body = new THREE.Group(); g.add(tilt); tilt.rotation.order = 'YXZ'; tilt.add(body); const chest = new THREE.Group(); chest.position.y = 0.8; body.add(chest);
  put(chest, rb(0.52, 0.56, 0.34, 0.13, 0.84), white, 0, 0.23, 0); put(chest, rb(0.55, 0.15, 0.37, 0.07), suit, 0, 0.42, 0); put(body, rb(0.44, 0.17, 0.31, 0.07), dark, 0, 0.77, 0);
  put(chest, rb(0.24, 0.15, 0.06, 0.03), suit, 0, 0.21, -0.16); put(chest, once('led', () => new THREE.SphereGeometry(0.022, 8, 6)), light, -0.055, 0.22, -0.195); put(chest, once('led2', () => new THREE.SphereGeometry(0.022, 8, 6)), new THREE.MeshBasicMaterial({ color: new THREE.Color('#5dffb0').multiplyScalar(1.4) }), 0.0, 0.22, -0.195); put(chest, rb(0.05, 0.02, 0.02, 0.008), light, 0.062, 0.22, -0.193);
  put(chest, rb(0.42, 0.5, 0.21, 0.08, 0.9), suit, 0, 0.27, 0.26); put(chest, rb(0.24, 0.09, 0.05, 0.02), white, 0, 0.38, 0.37); const flames = []; for (const s of [-1, 1]) { put(chest, once('noz', () => new THREE.CylinderGeometry(0.05, 0.075, 0.12, 10)), dark, s * 0.12, -0.03, 0.27); const f = put(chest, once('flame', () => new THREE.ConeGeometry(0.07, 0.42, 9).rotateX(Math.PI).translate(0, -0.2, 0)), flameM, s * 0.12, -0.08, 0.27); f.visible = false; flames.push(f); }
  const head = new THREE.Group(); head.position.y = 0.56; chest.add(head); put(head, once('helm', () => new THREE.SphereGeometry(0.27, 22, 16)), white, 0, 0.17, 0); put(head, once('collar', () => new THREE.TorusGeometry(0.18, 0.045, 8, 20).rotateX(Math.PI / 2)), suit, 0, -0.03, 0);
  const vis = put(head, once('vis', () => new THREE.SphereGeometry(0.22, 20, 14)), visor, 0, 0.17, -0.105); vis.scale.set(1.03, 0.8, 0.86); const s = put(head, once('shine', () => new THREE.SphereGeometry(0.03, 8, 6)), shine, -0.095, 0.245, -0.255); s.scale.set(1.7, 0.7, 0.4); s.rotation.z = 0.5;
  for (const k of [-1, 1]) put(head, once('ear', () => new THREE.CylinderGeometry(0.075, 0.085, 0.06, 14).rotateZ(Math.PI / 2)), suit, k * 0.268, 0.17, 0); put(head, once('ant', () => new THREE.CylinderGeometry(0.008, 0.012, 0.2, 5)), dark, 0.27, 0.32, 0.02); put(head, once('bulb', () => new THREE.SphereGeometry(0.025, 8, 6)), light, 0.27, 0.43, 0.02);
  const limb = (p, x, y, upLen, w) => { const top = new THREE.Group(); top.position.set(x, y, 0); p.add(top); put(top, rb(w, upLen + 0.06, w, w * 0.42, 0.88), white, 0, -upLen / 2, 0); const low = new THREE.Group(); low.position.y = -upLen; top.add(low); put(low, rb(w * 0.98, upLen, w * 0.98, w * 0.38, 0.9), suit, 0, -upLen / 2, 0); return { top, low }; };
  const aL = limb(chest, -0.34, 0.46, 0.27, 0.16), aR = limb(chest, 0.34, 0.46, 0.27, 0.16), lL = limb(body, -0.135, 0.76, 0.35, 0.2), lR = limb(body, 0.135, 0.76, 0.35, 0.2);
  for (const a of [aL, aR]) put(a.low, once('hand', () => new THREE.SphereGeometry(0.088, 12, 9)), dark, 0, -0.3, 0); for (const l of [lL, lR]) put(l.low, rb(0.2, 0.13, 0.32, 0.05), dark, 0, -0.35, -0.045);
  const zap = makeZapper(); zap.position.set(0, -0.36, -0.02); zap.rotation.x = -Math.PI / 2; zap.visible = false; aR.low.add(zap); const board = makeBoard(color); board.visible = false; board.position.y = 0.16; tilt.add(board);
  let posed = 0, ph = 0, waveT = 0, bit = null, box = null, T = Math.random() * 9, air0 = false, squash = 0, yaw0 = null, leanZ = 0;
  // put on a suit: its colours, and whatever sits on the helmet and the back
  let on = 0, gear = [], hue = new THREE.Color(), flopA = 0, flopY = 0, bonkT = 0; const mats = [suit, white, dark, visor];
  const setSuit = (i) => { on = i; const s = SUITS[i]; suit.color.set(s.c); board.userData.paint.color.set(s.c); white.color.set(s.w || '#f3f1ee'); dark.color.set(s.d || '#34315a'); visor.color.set(s.v || '#1d3f78'); visor.emissive.set(s.v ? s.v : '#0d2348').multiplyScalar(s.v ? 0.45 : 1); light.color.set(s.glow || '#8fe3ff').multiplyScalar(1.5); for (const m of mats) { m.transparent = !!s.see; m.opacity = s.see || 1; } for (const o of gear) o.removeFromParent(); gear = [['head', head], ['back', chest]].map(([k, p]) => { const o = wear(k, i); if (o) p.add(o); return o; }).filter(Boolean); };
  const to = (o, v, mix, ax = 'x') => { o.rotation[ax] += (v - o.rotation[ax]) * mix; };
  if (typeof look !== 'string') setSuit(look);
  return {
    group: g, head, zap, tint: (c) => { setSuit(0); suit.color.set(c); board.userData.paint.color.set(c); white.color.set(c).lerp(new THREE.Color('#ffffff'), 0.55); }, wave: () => { waveT = 2.2; }, setSuit, setBoard: (i) => board.userData.kind(i), setGun: (i, l) => { zap.userData.kind(i); if (l !== undefined) zap.userData.level(l); },
    // o: board, aim, dance, jet, look (pitch), sit, air, bit, flop (limp and tumbling), bonk (helmet first)
    update(dt, speed, o = {}) {
      T += dt; const { air, look = 0, sit, board: ride, aim: aims, dance, jet, flop, bonk, duck } = o, aim = aims && !flop && !bonk && !o.pose, run = Math.max(0, Math.min(1, (speed - 4.6) / 2.6)), k = Math.min(1, speed / 3), mix = 1 - Math.exp(-dt * 13), slow = 1 - Math.exp(-dt * 7);
      ph += dt * (4.6 + speed * 1.15) * (speed > 0.2 ? 1 : 0); const S = Math.sin(ph), C = Math.cos(ph), still = 1 - k;
      if (air0 && !air) squash = 1; air0 = air; squash = Math.max(0, squash - dt * 4.5); const turn = yaw0 === null ? 0 : Math.atan2(Math.sin(g.rotation.y - yaw0), Math.cos(g.rotation.y - yaw0)) / Math.max(dt, 0.001); yaw0 = g.rotation.y; leanZ += (Math.max(-0.4, Math.min(0.4, turn * 0.05 * k * (ride ? 2 : 1))) - leanZ) * slow;
      if (posed && !o.pose) { posed = 0; for (const l of [aL.low, aR.low, lL.top, lR.top, aL.top, aR.top]) l.rotation.z = 0; }
      if (lL.top.rotation.z && !o.pose && !(ride && board.userData.pet)) lL.top.rotation.z = lR.top.rotation.z = 0;
      zap.visible = !!aim && !sit; board.visible = !!ride && !sit; flames.forEach((f, i) => { f.visible = !!jet; f.scale.y = 0.7 + Math.sin(T * 40 + i * 2) * 0.3; });
      let y = 0, lean = 0, cy = 0, cz = 0, hz = 0;
      if (flop) { const w = 0.35 + Math.min(1.2, speed * 0.12), f = (k) => Math.sin(T * (7 + k * 1.7) + k * 2) * w; to(aL.top, 1.4 + f(1), mix); to(aR.top, 1.2 + f(2), mix); to(aL.low, 0.4 + f(3) * 0.5, mix); to(aR.low, 0.4 + f(4) * 0.5, mix); to(aL.top, -0.9 + f(2) * 0.5, mix, 'z'); to(aR.top, 0.9 + f(5) * 0.5, mix, 'z'); to(lL.top, 0.2 + f(3), mix); to(lR.top, 0.1 + f(1), mix); to(lL.low, -0.6 + f(5) * 0.4, mix); to(lR.low, -0.5 + f(2) * 0.4, mix); hz = f(4) * 0.5; }
      else if (o.pose && POSE[o.pose]) { const p = POSE[o.pose], [a, b, c, d, e, f] = p.l, [q, r, u, z, h, i, j, n] = p.a, w = p.w ? Math.sin(T * 9) * p.w : 0; posed = 1; to(lL.top, a, mix); to(lR.top, b, mix); to(lL.top, c, mix, 'z'); to(lR.top, d, mix, 'z'); to(lL.low, e, mix); to(lR.low, f, mix); to(aL.top, q, mix); to(aR.top, r, mix); to(aL.top, u, mix, 'z'); to(aR.top, z + w, mix, 'z'); to(aL.low, h, mix); to(aR.low, i, mix); to(aL.low, j, mix, 'z'); to(aR.low, n, mix, 'z'); y = p.y || 0; lean = p.lean || 0; hz = p.h || 0; cy = p.c || 0; }
      else if (sit) { for (const l of [lL, lR]) { to(l.top, 1.5, mix); to(l.low, -1.5, mix); } for (const a of [aL, aR]) { to(a.top, 0.5, mix); to(a.low, 0.5, mix); to(a.top, 0, mix, 'z'); } y = -0.3; }
      else if (duck && !ride) { const s = S * 0.35 * k; to(lL.top, 1.75 + s, mix); to(lR.top, 1.75 - s, mix); to(lL.low, -2.3, mix); to(lR.low, -2.3, mix); to(aL.top, 1.1, mix); to(aR.top, 1.1, mix); to(aL.low, 1.2, mix); to(aR.low, 1.2, mix); to(aL.top, 0.25, mix, 'z'); to(aR.top, -0.25, mix, 'z'); y = -0.47; lean = -0.25; }
      else if (dance) { const b = T * 7.4, s1 = Math.sin(b / 2), m = Math.floor(T / 3.4) % 3; y = Math.abs(Math.sin(b / 2)) * 0.09 - 0.04; cy = s1 * 0.35; cz = s1 * 0.12; hz = -s1 * 0.2;
        to(lL.top, 0.25 + s1 * 0.3, mix); to(lR.top, 0.25 - s1 * 0.3, mix); to(lL.low, -0.45 - s1 * 0.3, mix); to(lR.low, -0.45 + s1 * 0.3, mix);
        if (m === 0) { to(aL.top, 2.5 + s1 * 0.4, mix); to(aR.top, 2.5 - s1 * 0.4, mix); to(aL.low, 0.4, mix); to(aR.low, 0.4, mix); } else if (m === 1) { to(aL.top, 1.2 + s1 * 0.8, mix); to(aR.top, 1.2 - s1 * 0.8, mix); to(aL.low, 1.4, mix); to(aR.low, 1.4, mix); } else { to(aL.top, s1 > 0 ? 2.8 : 0.3, mix); to(aR.top, s1 > 0 ? 0.3 : 2.8, mix); to(aL.low, 0.1, mix); to(aR.low, 0.1, mix); } to(aL.top, m === 1 ? 0 : -0.35, mix, 'z'); to(aR.top, m === 1 ? 0 : 0.35, mix, 'z'); }
      else if (ride) { to(lL.top, 0.5, mix); to(lR.top, -0.25, mix); to(lL.low, -0.75, mix); to(lR.low, -0.45, mix); to(aL.top, 0.35 + Math.sin(T * 1.8) * 0.08, mix); to(aR.top, -0.3, mix); to(aL.low, 0.25, mix); to(aR.low, 0.3, mix); to(aL.top, -0.85, mix, 'z'); to(aR.top, 0.85, mix, 'z'); y = 0.2 + Math.sin(T * 3) * 0.03; cy = -0.7; lean = -0.12 * k; const pet = board.userData.pet, hop = pet ? Math.abs(Math.sin(T * 9)) * 0.16 * k : 0; board.position.y = pet ? hop - 0.02 : 0.16; if (pet) { y = 0.42 + hop; cy = 0; lean = 0; to(lL.top, 1.1, 1); to(lR.top, 1.1, 1); to(lL.top, -0.75, 1, 'z'); to(lR.top, 0.75, 1, 'z'); to(lL.low, -1.2, 1); to(lR.low, -1.2, 1); to(aL.top, 0.9, mix); to(aR.top, 0.9, mix); to(aL.top, -0.1, mix, 'z'); to(aR.top, 0.1, mix, 'z'); } }
      else if (air) { to(lL.top, jet ? 0.15 : 0.95, mix); to(lR.top, jet ? -0.1 : 0.05, mix); to(lL.low, jet ? -0.3 : -1.15, mix); to(lR.low, -0.6, mix); to(aL.top, -0.35, mix); to(aR.top, 0.35, mix); to(aL.low, 0.5, mix); to(aR.low, 0.5, mix); to(aL.top, -0.75, mix, 'z'); to(aR.top, 0.75, mix, 'z'); lean = -0.1 - run * 0.15; }
      else {
        const A = 0.6 + run * 0.42; to(lL.top, S * A * k + run * 0.12, mix); to(lR.top, -S * A * k + run * 0.12, mix); to(lL.low, -(Math.max(0, C) * (0.95 + run * 0.75) + 0.08) * k, mix); to(lR.low, -(Math.max(0, -C) * (0.95 + run * 0.75) + 0.08) * k, mix);
        const br = Math.sin(T * 1.7) * 0.03 * still; to(aL.top, -S * A * 0.95 * k + br, mix); to(aR.top, S * A * 0.95 * k - br, mix); to(aL.low, 0.22 + k * 0.35 + run * 0.95, mix); to(aR.low, 0.22 + k * 0.35 + run * 0.95, mix); to(aL.top, -0.07 - br * 0.6, mix, 'z'); to(aR.top, 0.07 + br * 0.6, mix, 'z');
        y = Math.abs(C) * (0.045 + run * 0.06) * k + Math.sin(T * 1.7) * 0.008 * still - squash * 0.12; cy = S * (0.1 + run * 0.14) * k; cz = Math.sin(T * 0.6) * 0.02 * still; lean = -(0.05 + run * 0.24) * k; hz = Math.sin(T * 0.43) * 0.05 * still;
      }
      if (aim && !sit && !dance) { to(aR.top, 1.45 + look, 0.6); to(aR.low, 0.08, 0.6); to(aR.top, 0, 0.6, 'z'); if (!ride) { to(aL.top, 1.25 + look, 0.5); to(aL.low, 0.5, 0.5); to(aL.top, 0.55, 0.5, 'z'); cy *= 0.2; } }
      if (waveT > 0) { waveT -= dt; aR.top.rotation.x = 2.7; aR.low.rotation.x = 0.3; aR.top.rotation.z = 0.2 + Math.sin(waveT * 11) * 0.35; }
      body.position.y += (y - body.position.y) * Math.min(1, dt * 24); tilt.rotation.z = leanZ;
      if (flop) { flopA -= dt * (air ? Math.min(11, 3 + speed * 0.8) : 0); if (!air) { const want = Math.round((flopA - 1.45) / 6.283) * 6.283 + 1.45, w2 = Math.round((flopA + 1.45) / 6.283) * 6.283 - 1.45; flopA += ((Math.abs(want - flopA) < Math.abs(w2 - flopA) ? want : w2) - flopA) * Math.min(1, dt * 9); } flopY += ((air ? 0 : 0.62) - flopY) * Math.min(1, dt * 12); tilt.rotation.x = flopA; tilt.position.set(0, 0.85 - Math.cos(flopA) * 0.85 - flopY, -Math.sin(flopA) * 0.85); }
      else { if (flopA || flopY) { flopA = Math.atan2(Math.sin(flopA), Math.cos(flopA)); tilt.rotation.x = flopA; flopA = flopY = 0; } bonkT = bonk ? 1 : Math.max(0, bonkT - dt * 5); tilt.position.multiplyScalar(Math.exp(-dt * 12)); if (o.pose && POSE[o.pose]?.up) tilt.position.set(0, POSE[o.pose].up + Math.sin(T * 2.2) * 0.08, 0.85); tilt.rotation.x += ((bonk ? -1.0 : lean) - tilt.rotation.x) * (bonk ? Math.min(1, dt * 26) : slow); }
      if (SUITS[on].fx === 'disco') { hue.setHSL((T * 0.25) % 1, 0.85, 0.6); suit.color.copy(hue); visor.color.setHSL((T * 0.25 + 0.5) % 1, 0.9, 0.6); } else if (SUITS[on].fx === 'stars') { suit.emissive.setHSL(0.72 + Math.sin(T) * 0.08, 0.8, 0.12 + Math.sin(T * 2.3) * 0.05); } else if (suit.emissive.r + suit.emissive.b) suit.emissive.set(0);
       to(chest, cy, slow, 'y'); to(chest, cz, slow, 'z'); to(head, flop ? 0 : bonk ? -0.5 : look * 0.6 - lean * 0.7, mix); to(head, -cy * 0.8 + Math.sin(T * 0.37) * 0.22 * still * (sit || dance ? 0 : 1), slow, 'y'); to(head, hz, slow, 'z'); const q = 1 - squash * 0.08; body.scale.set(1 / Math.sqrt(q), q, 1 / Math.sqrt(q));
      if (!!o.box !== !!box) { if (o.box) { box = makeBox(); g.add(box); } else { box.removeFromParent(); box = null; } tilt.visible = !box; }
      if (!!o.bit !== !!bit) { if (o.bit) { bit = makeBit(); g.add(bit); } else { bit.removeFromParent(); bit = null; } } if (bit) { bit.position.set(0.62 + Math.sin(T * 0.8) * 0.08, 1.75 + Math.sin(T * 2.1) * 0.08, 0.25); bit.rotation.set(Math.sin(T * 1.3) * 0.1, Math.sin(T * 0.7) * 0.5, 0); }
    },
  };
}

// A cardboard box, for hiding under
let boxG, boxM, boxT; export function makeBox() {
  boxG ||= new THREE.BoxGeometry(0.92, 0.86, 0.92).translate(0, 0.43, 0); boxG.userData.keep = true; boxM ||= new Lit({ color: '#c99a62' }); boxT ||= new Lit({ color: '#e6cf9e' });
  const b = new THREE.Group(), tape = new THREE.Mesh(new THREE.BoxGeometry(0.94, 0.88, 0.13).translate(0, 0.435, 0), boxT); b.add(new THREE.Mesh(boxG, boxM), tape); return b;
}
