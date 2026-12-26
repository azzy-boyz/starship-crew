// The troublemakers that live on each world. They never go near the landing site, and nobody really gets hurt:
// beaten foes pop into stardust and come back later. When friends are near, the closest player's game moves a foe
// and tells the others where it is.
import * as THREE from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { paint, cone, cyl, ball, box, hash } from './land.js';
import { detail } from './detail.js';
import { polish, burst, shadow, confetti } from './fx.js';
import { others } from './crew.js';
import { sendCrew } from './net.js';
import * as audio from './audio.js';
const { sfx } = audio;

const LOOKS = {
  verdant: { body: '#7a3f9c', dark: '#4a2a72', spike: '#3fbf8d', eye: '#ffe06a', glow: '#c8ff5a', wing: '#8ff0ff', names: ['Thornling', 'Snapjaw', 'Nightbuzz', 'Old Thornback'] },
  cinder: { body: '#8a3a34', dark: '#3a2430', spike: '#ff8a3a', eye: '#fff0a0', glow: '#ff7a2a', wing: '#ffb04a', names: ['Cinderling', 'Magma crab', 'Spark drone', 'The Furnace King'] },
  frost: { body: '#5f8fe0', dark: '#3a4f9c', spike: '#e4f4ff', eye: '#ff6a8a', glow: '#8ff0ff', wing: '#ffffff', names: ['Frostbite', 'Ice crab', 'Snow wisp', 'Grandfather Glacier'] },
  echo: { body: '#4a3a9a', dark: '#1c1244', spike: '#b79aff', eye: '#ffffff', glow: '#d79aff', wing: '#8a7aff', names: ['Lost echo', 'Lost echo', 'Lost echo', 'Lost echo'] },
};
const HP = [5, 7, 4, 90], AGGRO = [15, 16, 19, 22], R = [0.7, 0.9, 0.6, 1.7], TALL = [1.3, 1.1, 1, 3.6];

// kind: 0 hopper, 1 crawler, 2 flyer, 3 boss
function build(kind, L) {
  const m = detail(polish(new THREE.MeshLambertMaterial({ vertexColors: true }), { rim: L.glow, k: 0.9 })), gm = new THREE.MeshBasicMaterial({ vertexColors: true }), g = new THREE.Group(), b = new THREE.Group(), parts = []; g.add(b);
  const add = (p, solid, glow, x = 0, y = 0, z = 0) => { const o = new THREE.Group(); o.position.set(x, y, z); if (solid.length) o.add(new THREE.Mesh(mergeGeometries(solid), m)); if (glow?.length) o.add(new THREE.Mesh(mergeGeometries(glow), gm)); p.add(o); return o; };
  const eyes = (y, z, s, d) => [-1, 1].flatMap((k) => [paint(ball(s, 1), L.eye, 1.4, [k * d, y, z]), paint(ball(s * 0.5, 0), '#1a1030', 1, [k * d * 0.86, y - s * 0.1, z - s * 0.72])]), brows = (y, z, s, d) => [-1, 1].map((k) => paint(box(s * 2.3, s * 0.6, s * 0.7), L.dark, 1, [k * d, y, z], [0, 0, k * 0.42]));
  if (kind === 0) {
    const s = [paint(ball(0.62, 2), L.body, 1, [0, 0.62, 0], null, [1, 0.92, 1]), paint(ball(0.4, 1), L.dark, 1, [0, 0.36, -0.32], null, [1.1, 0.42, 0.8]), ...brows(1.02, -0.5, 0.15, 0.23)], tail = [];
    for (let i = 0; i < 9; i++) { const a = i * 0.698 + 0.35, r = 0.42; if (Math.sin(a) > -0.85) s.push(paint(cone(0.13, 0.5, 4), L.spike, 1, [Math.cos(a) * r, 1.02, Math.sin(a) * r], [Math.sin(a) * 0.8, 0, -Math.cos(a) * 0.8])); } s.push(paint(cone(0.16, 0.6, 4), L.spike, 1, [0, 1.35, 0]));
    for (let i = 0; i < 5; i++) tail.push(paint(cone(0.06, 0.16, 4), '#ffffff', 1.1, [-0.26 + i * 0.13, 0.5, -0.56 + Math.abs(i - 2) * 0.03], [Math.PI, 0, 0])); add(b, s, [...eyes(0.84, -0.47, 0.15, 0.22), ...tail]); for (const k of [-1, 1]) parts.push(add(g, [paint(ball(0.2, 0), L.dark, 1, [0, 0, -0.06], null, [1, 0.6, 1.4])], null, k * 0.3, 0.12, 0));
  } else if (kind === 1) {
    const s = [paint(new THREE.SphereGeometry(0.82, 12, 7, 0, 6.283, 0, 1.75), L.body, 1, [0, 0.42, 0], null, [1.15, 0.8, 1]), paint(cyl(0.72, 0.6, 0.3, 10), L.dark, 1, [0, 0.36, 0])]; for (let i = 0; i < 7; i++) { const a = i * 0.9; s.push(paint(cone(0.14, 0.42, 5), L.spike, 1, [Math.cos(a) * 0.5 * (i ? 1 : 0), 0.98 - (i ? 0.1 : -0.1), Math.sin(a) * 0.5 * (i ? 1 : 0)], [Math.sin(a) * 0.5, 0, -Math.cos(a) * 0.5])); }
    for (const k of [-1, 1]) s.push(paint(cyl(0.05, 0.06, 0.4, 5), L.dark, 1, [k * 0.24, 0.78, -0.72], [-0.3, 0, 0])); add(b, s, eyes(1.0, -0.8, 0.14, 0.24));
    for (const q of [0, 1]) { const l = []; for (const k of [-1, 1]) for (let i = 0; i < 3; i++) if ((i + (k > 0 ? 1 : 0)) % 2 === q) l.push(paint(cone(0.09, 0.75, 4), L.dark, 1, [k * 1.02, 0.24, -0.45 + i * 0.45], [0, 0, k * 2.5])); parts.push(add(g, l)); }
    for (const k of [-1, 1]) parts.push(add(b, [paint(ball(0.27, 1), L.spike, 1, [0, 0, 0], null, [0.8, 0.7, 1.2]), paint(cone(0.1, 0.36, 4), L.spike, 1, [-0.08, 0.02, -0.36], [-1.57, 0, 0]), paint(cone(0.1, 0.36, 4), L.dark, 1, [0.1, 0.02, -0.34], [-1.57, 0, 0])], null, k * 0.62, 0.45, -0.85));
  } else if (kind === 2) {
    add(b, [paint(ball(0.42, 2), L.body, 1, [0, 0, 0]), paint(cone(0.3, 0.9, 7), L.dark, 1, [0, -0.1, 0.6], [1.75, 0, 0]), paint(cyl(0.44, 0.44, 0.12, 10), L.spike, 1, [0, 0, 0.1], [1.57, 0, 0]), paint(box(0.75, 0.13, 0.14), L.dark, 1, [0, 0.3, -0.3], [0.3, 0, 0]), ...[-1, 1].map((k) => paint(cyl(0.02, 0.03, 0.4, 4), L.dark, 1, [k * 0.14, 0.52, -0.16], [-0.4, 0, -k * 0.3]))], [paint(ball(0.21, 1), L.eye, 1.4, [0, 0.03, -0.32]), paint(ball(0.1, 1), '#1a1030', 1, [0, 0.02, -0.5]), ...[-1, 1].map((k) => paint(ball(0.06, 0), L.glow, 1.6, [k * 0.2, 0.72, -0.24])), paint(cone(0.09, 0.35, 5), L.glow, 1.5, [0, -0.2, 1.15], [1.75, 0, 0])]);
    const wm = new THREE.MeshBasicMaterial({ color: L.wing, transparent: true, opacity: 0.5, side: THREE.DoubleSide, depthWrite: false }); for (const k of [-1, 1]) { const w = new THREE.Mesh(new THREE.CircleGeometry(0.62, 9).scale(1, 0.5, 1).rotateX(-1.57).translate(k * 0.62, 0, 0), wm); w.position.set(k * 0.24, 0.22, 0.05); b.add(w); parts.push(w); }
  } else {
    const s = [paint(ball(1.15, 1), L.body, 1, [0, 2.15, 0], null, [1.25, 1, 0.95]), paint(ball(0.72, 1), L.dark, 1, [0, 1.25, 0], null, [1.1, 0.8, 0.9]), paint(ball(0.55, 1), L.body, 1, [0, 3.15, -0.35]), ...brows(3.42, -0.82, 0.17, 0.24)]; for (let i = 0; i < 8; i++) { const a = i * 0.45 - 0.2; s.push(paint(cone(0.26, 1.1 + (i % 2) * 0.5, 5), L.spike, 1, [Math.cos(a) * 1, 3.0 - Math.abs(i - 3.5) * 0.12, Math.sin(a) * 0.55 + 0.25], [Math.sin(a) * 0.7, 0, -Math.cos(a) * 0.8])); } for (let i = 0; i < 5; i++) { const a = i * 1.257; s.push(paint(cone(0.12, 0.45, 5), L.eye, 1, [Math.cos(a) * 0.36, 3.7, -0.35 + Math.sin(a) * 0.36])); }
    add(b, s, [...eyes(3.2, -0.82, 0.17, 0.22), paint(ball(0.34, 1), L.glow, 1.6, [0, 2.2, -0.98]), ...[-1, 1].map((k) => paint(ball(0.13, 0), L.glow, 1.5, [k * 0.6, 1.95, -0.92])), ...[0, 1, 2, 3].map((i) => paint(cone(0.07, 0.2, 4), '#ffffff', 1.1, [-0.21 + i * 0.14, 2.9, -0.84], [Math.PI, 0, 0]))]);
    for (const k of [-1, 1]) parts.push(add(b, [paint(cyl(0.3, 0.24, 1.2, 7), L.dark, 1, [k * 0.1, -0.5, 0]), paint(ball(0.62, 1), L.body, 1, [k * 0.16, -1.35, -0.05]), paint(cone(0.16, 0.5, 5), L.spike, 1, [k * 0.55, -1.3, 0], [0, 0, -k * 1.4])], null, k * 1.55, 2.7, 0)); for (const k of [-1, 1]) parts.push(add(g, [paint(cyl(0.36, 0.46, 1, 7), L.dark, 1, [0, -0.45, 0]), paint(box(0.85, 0.3, 1), L.body, 1, [0, -0.86, -0.1])], null, k * 0.58, 1, 0));
  }
  g.visible = false; return { g, b, m, parts };
}

let G, A, orbs = [], rings = [], orbGeo; const flash = new THREE.Color('#ffffff'), none = new THREE.Color('#000000');
export function setupFoes(game, action) { G = game; A = action; orbGeo = new THREE.IcosahedronGeometry(0.24, 1);
  for (let i = 0; i < 14; i++) { const m = new THREE.Mesh(orbGeo, new THREE.MeshBasicMaterial()); m.visible = false; G.scene.add(m); orbs.push({ m, v: new THREE.Vector3(), t: 0 }); }
  for (let i = 0; i < 3; i++) { const m = new THREE.Mesh(new THREE.TorusGeometry(1, 0.05, 6, 40).rotateX(Math.PI / 2), new THREE.MeshBasicMaterial({ transparent: true, depthWrite: false, blending: THREE.AdditiveBlending })); m.visible = false; G.scene.add(m); rings.push({ m, r: 0 }); } }
export function clearShots() { for (const o of orbs) { o.t = 0; o.m.visible = false; } for (const r of rings) { r.r = 0; r.m.visible = false; } }

export function makeFoes(loc, V, X) {                 // X finds good places to stand
  const L = LOOKS[loc], list = [], camps = loc === 'echo' ? 3 : 6;
  const put = (kind, x, z, i) => { const o = build(kind, L); V.group.add(o.g); const y = V.height(x, z); list.push({ i, kind, ...o, L, name: L.names[kind], hx: x, hz: z, x, y, z, yaw: hash(x, z) * 6.28, hp: HP[kind], max: HP[kind], st: 'idle', t: 0, ph: hash(z, x) * 9, hit: 0, dead: 0, heard: 0, n: 0, tx: x, tz: z }); };
  let n = 0; for (let c = 0; c < camps; c++) { const p = X.find(5, { gap: 26, apart: 34 }); if (!p) continue; for (let k = 0; k < (loc === 'echo' ? 2 : 3); k++) { const a = k * 2.1 + c, x = p[0] + Math.cos(a) * 3, z = p[1] + Math.sin(a) * 3; put((c + k) % 3, x, z, n++); } }
  let den = null; if (loc !== 'echo') { den = X.find(9, { gap: 40, apart: 40, flat: 0.5 }) || X.find(6, { gap: 26, apart: 26 }); if (den) { put(3, den[0], den[1], 60); V.den = den; const y = V.height(...den); const s = []; for (let i = 0; i < 11; i++) { const a = i * 0.571, x = Math.cos(a) * 10.5, z = Math.sin(a) * 10.5; s.push(paint(cone(0.5, 2.6 + hash(i, 3) * 1.6, 5), L.dark, 1, [x, V.height(den[0] + x, den[1] + z) - y + 0.9, z], [Math.sin(a) * 0.25, 0, -Math.cos(a) * 0.25])); } const m = new THREE.Mesh(mergeGeometries(s), polish(new THREE.MeshLambertMaterial({ vertexColors: true, flatShading: true }), { rim: L.glow })); m.position.set(den[0], y, den[1]); V.group.add(m); } }
  return list;
}

const near = (x, z) => { const { P } = G; let d = Math.hypot(P.pos.x - x, P.pos.z - z), mine = true; for (const o of others.values()) if (o.flags & 4 && Math.hypot(o.pos.x - x, o.pos.z - z) < d - 1) mine = false; return [d, mine]; };
const wrap = (a) => Math.atan2(Math.sin(a), Math.cos(a));
// Can a foe stand here?
function open(V, f, x, z) { const h = V.height(x, z); if (Math.hypot(x, z) < 43 || !V.inBounds(x, z) || (V.LAVA !== undefined && h < V.LAVA + 1.1) || h < V.WATER || (f.kind !== 2 && Math.abs(h - f.gy) > 1.1)) return false; for (const c of V.at(x, z)) if (c.on && x + 0.5 > c.x0 && x - 0.5 < c.x1 && z + 0.5 > c.z0 && z - 0.5 < c.z1 && h + 1.2 > c.y0 && h + 0.5 < c.y1) return false; return true; }
function go(V, f, dx, dz) { const nx = f.x + dx, nz = f.z + dz; if (open(V, f, nx, nz)) { f.x = nx; f.z = nz; return true; } if (open(V, f, nx, f.z)) { f.x = nx; return true; } if (open(V, f, f.x, nz)) { f.z = nz; return true; } return false; }
function shoot(f, x, y, z, tx, ty, tz, speed) { const o = orbs.find((q) => q.t <= 0); if (!o) return; o.m.material.color.set(f.L.glow).multiplyScalar(1.5); o.m.position.set(x, y, z); o.v.set(tx - x, ty - y, tz - z).normalize().multiplyScalar(speed); o.t = 3; o.m.visible = true; }

export function hurtFoe(f, dmg, from) {               // from: null for our own shots, or the name of the friend who hit it
  if (f.dead > 0) return; f.hp -= dmg; f.hit = 1; if (f.st === 'idle') { f.st = 'chase'; f.t = 0; } if (!from) { A.showFoe(f); if (f.hp > 0) sendCrew({ t: 'act', a: [3, f.i, Math.round(dmg * 10)] }); }
  if (f.hp <= 0) { if (!from) sendCrew({ t: 'act', a: [4, f.i] }); pop(f, from); }
}
export function pop(f, from) {
  if (f.dead > 0) return; const boss = f.kind === 3, y = f.y + TALL[f.kind] * 0.5; f.dead = boss ? 240 : 75; f.hp = 0; f.g.visible = false; f.st = 'idle'; burst(f.x, y, f.z, f.L.glow, boss ? 60 : 20, { speed: boss ? 9 : 5, up: boss ? 7 : 4, t: 0.9, size: 0.16, spread: R[f.kind] }); burst(f.x, y, f.z, f.L.body, boss ? 40 : 14, { speed: 3, up: 3, glow: false, size: 0.3, t: 0.6, spread: R[f.kind] }); boss ? sfx.arrive() : sfx.pop();
  const d = Math.hypot(G.P.pos.x - f.x, G.P.pos.z - f.z); if (d < 34) { A.loot(f.x, y, f.z, boss ? 34 : 3 + f.kind); if (boss) { confetti(f.x, y + 1, f.z); G.S.shake = 0.6; A.beat(f, from); } }
}
export const hear = (V, a, id, name) => {
  const f = V.foes?.find((q) => q.i === a[1]); if (!f) return;
  if (a[0] === 2) { if (f.dead > 0) return; f.heard = 1.2; f.from = id; f.tx = a[2]; f.tz = a[3]; f.st2 = a[4]; } else if (a[0] === 3) hurtFoe(f, Math.min(4, Math.abs(a[2]) / 10), name); else if (a[0] === 4) pop(f, name);
};

let tell = 0;
export function tickFoes(dt, T, V, eye) {
  const { P, S } = G, now = Date.now() / 1000; tell -= dt; const say = tell <= 0; if (say) tell = 0.28; const lone = ![...others.values()].some((o) => o.flags & 4);
  for (const f of V.foes) {
    if (f.dead > 0) { f.dead -= dt; if (f.dead <= 0 && Math.hypot(P.pos.x - f.hx, P.pos.z - f.hz) < 22) f.dead = 6; if (f.dead > 0) continue; f.hp = f.max; f.x = f.hx; f.z = f.hz; f.st = 'idle'; f.dead = 0; }
    f.slow = Math.max(0, (f.slow || 0) - dt); const [d, mine] = near(f.x, f.z); if (d > 95) { f.g.visible = false; continue; } f.g.visible = true; f.t += dt * (f.slow ? 0.45 : 1); f.heard -= dt; f.calm = f.st === 'idle' && !f.hit ? (f.calm || 0) + dt : 0; if (f.calm > 8) f.hp = Math.min(f.max, f.hp + dt * 5); f.hit = Math.max(0, f.hit - dt * 5); f.gy = V.height(f.x, f.z); const k = f.kind, speedy = k === 3 ? 1 : 1; let hop = 0, mv = 0;
    const px = P.pos.x - f.x, pz = P.pos.z - f.z, py = P.pos.y - f.gy, reach = S.out && S.mode !== 'menu' && !S.down && mine && Math.abs(py) < 7 && Math.hypot(P.pos.x - f.hx, P.pos.z - f.hz) < (k === 3 ? 36 : 32) && Math.hypot(P.pos.x, P.pos.z) > 44;
    const turn = (a, q) => { f.yaw += wrap(a - f.yaw) * Math.min(1, dt * q); }, face = Math.atan2(-px, -pz), step = (v) => { if (f.slow) v *= 0.35; mv = v; return go(V, f, -Math.sin(f.yaw) * v * dt, -Math.cos(f.yaw) * v * dt); };
    if (!mine && f.heard > 0) { const ex = f.tx - f.x, ez = f.tz - f.z, e = Math.hypot(ex, ez); f.x += ex * Math.min(1, dt * 6); f.z += ez * Math.min(1, dt * 6); if (e > 0.15) turn(Math.atan2(-ex, -ez), 8); mv = e * 5; hop = k === 0 ? Math.abs(Math.sin(f.t * 5)) * 0.5 : 0; f.st = 'idle'; }
    else if (f.st === 'idle') {
      if (reach && d < AGGRO[k]) { f.st = 'chase'; f.t = 0; f.n = 0; if (k === 3) { sfx.roar(); A.showFoe(f); } else sfx.chirp(k); }
      const w = Math.floor(now / 5 + f.ph), a = hash(w, f.i) * 6.283, r = 2 + hash(f.i, w) * 4, gx = f.hx + Math.cos(a) * r - f.x, gz = f.hz + Math.sin(a) * r - f.z, e = Math.hypot(gx, gz); if (e > 0.8) { turn(Math.atan2(-gx, -gz), 3); step(e > 14 ? 4 : 1.3); if (e > 45) { f.x = f.hx; f.z = f.hz; } } if (k === 0) hop = mv ? Math.abs(Math.sin(now * 5 + f.ph)) * 0.25 : 0;
    } else {
      if (!reach || d > AGGRO[k] + 12) { f.st = 'idle'; f.t = 0; }
      else if (f.st === 'chase') {
        turn(face, k === 3 ? 2.6 : 6);
        if (k === 0) { const c = f.t % 0.62; hop = Math.sin(Math.min(1, c / 0.46) * Math.PI) * 0.75; if (c < 0.46) step(5); if (d < 3 && c > 0.5) { f.st = 'wind'; f.t = 0; } }
        else if (k === 1) { if (d > 3) step(3.3); if (d < 8.5 && f.t > 0.9) { f.st = 'wind'; f.t = 0; } }
        else if (k === 2) { const s = d > 9 ? 4.4 : d < 5.5 ? -3.6 : 0; if (s) step(s); go(V, f, Math.cos(f.yaw) * Math.sin(now * 0.7 + f.ph) * 2.6 * dt, -Math.sin(f.yaw) * Math.sin(now * 0.7 + f.ph) * 2.6 * dt); if (f.t > 2 && d < 16) { f.st = 'wind'; f.t = 0; } }
        else { if (d > 3.2) step(2.7); if (f.t > 1.7) { f.st = 'wind'; f.t = 0; f.n++; } }
      } else if (f.st === 'wind') { if (k !== 1 || f.t < 0.3) turn(face, 7); if (f.t > [0.34, 0.6, 0.55, 0.85][k]) { f.st = 'strike'; f.t = 0; if (k === 2) { sfx.orb(); shoot(f, f.x, f.y + 0.1, f.z, P.pos.x + P.vel.x * 0.35, P.pos.y + 1, P.pos.z + P.vel.z * 0.35, 9.5); } } }
      else if (f.st === 'strike') {
        if (k === 0) { step(8.5); hop = Math.sin(Math.min(1, f.t / 0.42) * Math.PI) * 0.9; if (f.t > 0.42) { f.st = 'rest'; f.t = 0; } } else if (k === 1) { if (!step(9.5) || f.t > 0.85) { f.st = 'rest'; f.t = 0; } burst(f.x, f.gy + 0.1, f.z, f.L.dark, 1, { glow: false, size: 0.25, up: 1, speed: 1 }); } else if (k === 2) { f.st = 'chase'; f.t = 0; }
        else if (f.n % 2) { hop = Math.sin(Math.min(1, f.t / 0.7) * Math.PI) * 3; if (f.t < 0.7 && d > 2.5) step(4); if (f.t > 0.7) { slam(f, V); f.st = 'rest'; f.t = 0; } }
        else if (f.t > 0.25) { for (let i = -1; i <= 1; i++) { const a = f.yaw + i * 0.24; shoot(f, f.x - Math.sin(a) * 1.4, f.gy + 2.3, f.z - Math.cos(a) * 1.4, f.x - Math.sin(a) * d, P.pos.y + 1, f.z - Math.cos(a) * d, 10); } sfx.orb(); f.st = 'rest'; f.t = 0; }
      } else if (f.st === 'rest' && f.t > [0.75, 1.3, 0.5, 1.2][k]) { f.st = 'chase'; f.t = k === 3 ? 0.4 : 0; }
      const fly = k === 2 ? 1 : 0; if (d < R[k] + 0.45 && !fly && py + 1.5 > hop && py < hop + TALL[k]) A.hurt(1, f.x, f.z);
      if (say && !lone) sendCrew({ t: 'act', a: [2, f.i, Math.round(f.x * 10) / 10, Math.round(f.z * 10) / 10, 1] });
    }
    f.gy = V.height(f.x, f.z); const want = f.gy + (k === 2 ? 1.9 + Math.sin(T * 2.2 + f.ph) * 0.25 : hop); f.y = k === 2 ? (f.g.position.y ? f.y + (want - f.y) * Math.min(1, dt * 5) : want) : want; f.g.position.set(f.x, f.y, f.z); f.g.rotation.y = f.yaw; void speedy;
    // ---- how it moves its body
    const w = f.st === 'wind' ? Math.min(1, f.t * 3) : 0, B = f.b, p = f.parts, shiver = w ? Math.sin(f.t * 60) * 0.03 * w : 0; B.position.x = shiver; f.m.emissive.copy(none).lerp(flash, f.hit * 0.8); if (f.slow) f.m.emissive.lerp(cold, 0.35); if (w) f.m.emissive.lerp(tint.set(f.L.glow), w * 0.35 * (0.5 + 0.5 * Math.sin(f.t * 22)));
    if (k === 0) { const s = w ? 1 - w * 0.3 : hop > 0.05 ? 1 + hop * 0.22 : 1 + Math.sin(T * 3 + f.ph) * 0.03; B.scale.set(1 / Math.sqrt(s), s, 1 / Math.sqrt(s)); B.rotation.x = f.st === 'strike' ? -0.4 : 0; p.forEach((q, i) => { q.position.y = 0.12 - Math.min(0.12, hop * 0.3); q.rotation.x = hop * 0.9 * (i ? 1 : 0.8); }); }
    else if (k === 1) { const s = T * (mv ? 14 : 2); p[0].rotation.y = Math.sin(s) * (mv ? 0.28 : 0.03); p[1].rotation.y = -p[0].rotation.y; p[0].position.y = Math.max(0, Math.sin(s)) * (mv ? 0.12 : 0); p[1].position.y = Math.max(0, -Math.sin(s)) * (mv ? 0.12 : 0); B.rotation.x = w * 0.35; B.position.y = Math.sin(T * 3 + f.ph) * 0.02 + w * 0.1; p[2].rotation.y = 0.3 + Math.sin(T * 5) * 0.15 + w * 0.5; p[3].rotation.y = -0.3 - Math.sin(T * 5) * 0.15 - w * 0.5; p[2].position.y = p[3].position.y = 0.45 + w * 0.5; }
    else if (k === 2) { p[0].rotation.z = Math.sin(T * 42) * 0.6; p[1].rotation.z = -p[0].rotation.z; B.rotation.x = -mv * 0.05 + w * 0.4; B.rotation.z = Math.sin(T * 1.7 + f.ph) * 0.12; const s = 1 + w * 0.2; B.scale.setScalar(s); }
    else { const s = T * 4.4, st = mv ? 1 : 0; p[2].rotation.x = Math.sin(s) * 0.5 * st; p[3].rotation.x = -p[2].rotation.x; const slamming = f.n % 2 && (w || f.st === 'strike'), up = slamming ? (w ? w * 2.7 : f.t > 0.5 ? 0.3 : 2.7) : f.st === 'wind' ? w * 1.6 : f.st === 'strike' ? 1.7 : 0; for (const [i, q] of [[0, 1], [1, -1]]) { p[i].rotation.x += (up + (up ? 0 : Math.sin(s) * 0.45 * q * st) - p[i].rotation.x) * Math.min(1, dt * 14); p[i].rotation.z = -q * (0.12 + Math.sin(T * 1.6) * 0.04); } B.position.y = Math.abs(Math.sin(s)) * 0.08 * st + Math.sin(T * 1.6) * 0.04 - (slamming && w ? w * 0.35 : 0); B.rotation.y = Math.sin(s) * 0.08 * st; }
    if (d < 45) shadow(f.x, f.gy, f.z, R[k] * 1.5 * (1 - Math.min(0.5, (f.y - f.gy) * 0.14)), V.height);
  }
  for (const o of orbs) {
    if (o.t <= 0) continue; o.t -= dt; const q = o.m.position; q.addScaledVector(o.v, dt); o.m.scale.setScalar(1 + Math.sin(T * 30) * 0.15); if (Math.random() < 0.5) burst(q.x, q.y, q.z, o.m.material.color, 1, { speed: 0.3, up: 0.2, g: 0, t: 0.35, size: 0.14 });
    if (Math.hypot(q.x - P.pos.x, q.z - P.pos.z) < 0.62 && q.y > P.pos.y - 0.1 && q.y < P.pos.y + 1.95 && S.out) { A.hurt(1, q.x - o.v.x, q.z - o.v.z); o.t = 0; } else if (q.y < V.height(q.x, q.z) || V.at(q.x, q.z).some((c) => c.on && q.x > c.x0 && q.x < c.x1 && q.y > c.y0 && q.y < c.y1 && q.z > c.z0 && q.z < c.z1)) o.t = 0; if (o.t <= 0) { o.m.visible = false; burst(q.x, q.y, q.z, o.m.material.color, 6, { speed: 2, up: 1, t: 0.3 }); }
  }
  for (const r of rings) { if (!r.r) continue; r.r += dt * 10; r.m.scale.set(r.r, 3, r.r); r.m.material.opacity = Math.max(0, 1 - r.r / 13); const d = Math.hypot(P.pos.x - r.m.position.x, P.pos.z - r.m.position.z); if (r.own && Math.abs(d - r.r) < 0.6 && P.ground && Math.abs(P.pos.y - r.m.position.y) < 1.6) A.hurt(1, r.m.position.x, r.m.position.z); if (r.r > 13) { r.r = 0; r.m.visible = false; } }
}
const tint = new THREE.Color(), cold = new THREE.Color('#5ab4ff');
function slam(f, V) { const r = rings.find((q) => !q.r); audio.thud(); G.S.shake = Math.max(G.S.shake, 0.4); burst(f.x, f.gy + 0.2, f.z, f.L.dark, 24, { speed: 7, up: 2, glow: false, size: 0.4 }); if (!r) return; r.r = 1; r.own = true; r.m.visible = true; r.m.material.color.set(f.L.glow).multiplyScalar(1.5); r.m.position.set(f.x, V.height(f.x, f.z) + 0.35, f.z); }
export const HIT = { R, TALL };
