// Loose things that can be knocked over, thrown, carried, stacked, popped and blown up. Every device puts the same things
// in the same places, and players tell each other what they hit, so everyone sees roughly the same mess.
import { detail } from './detail.js';
import * as THREE from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { paint, cone, cyl, ball, box, hash } from './land.js';
import { polish, burst, shadow, confetti } from './fx.js';
import { sendCrew } from './net.js';
import * as mischief from './mischief.js';
import * as audio from './audio.js';
const { sfx } = audio, torus = (r, t, a = 6, b = 14) => new THREE.TorusGeometry(r, t, a, b).rotateX(Math.PI / 2);

// r: size when things touch it. lie: how high its middle is once it has fallen over (left out if it cannot fall over).
// m: weight. b: bounciness. roll: how freely it rolls. pop: breaks when hit hard, and in which colour.
export const KIND = {
  crate: { n: 'Crate', r: 0.45, m: 1.2, b: 0.25, pts: 10, g: () => [paint(box(0.86, 0.86, 0.86), '#c98f56'), ...[-0.4, 0.4].flatMap((k) => [paint(box(0.94, 0.12, 0.94), '#8a5a3a', 1, [0, k, 0]), paint(box(0.12, 0.94, 0.94), '#a06c42', 1, [k, 0, 0])])] },
  barrel: { n: 'Barrel', r: 0.46, lie: 0.36, m: 1.4, b: 0.25, pts: 12, g: () => [paint(cyl(0.36, 0.36, 0.92, 12), '#4d86c9'), ...[-0.3, 0.3].map((k) => paint(cyl(0.39, 0.39, 0.09, 12), '#e8edf5', 1, [0, k, 0]))] },
  fizz: { n: 'Fizz barrel', r: 0.46, lie: 0.36, m: 1.2, b: 0.2, pts: 40, boom: 1, g: () => [paint(cyl(0.36, 0.36, 0.92, 12), '#ff4a5a', 1.15), paint(cyl(0.385, 0.385, 0.26, 12), '#ffffff', 1.1), paint(cyl(0.2, 0.36, 0.14, 12), '#ffd04a', 1.1, [0, 0.52, 0]), ...[0, 1, 2, 3].map((i) => paint(ball(0.09, 0), '#ffd04a', 1.3, [Math.cos(i * 1.57) * 0.37, 0.0, Math.sin(i * 1.57) * 0.37]))] },
  melon: { n: 'Space melon', r: 0.36, m: 0.8, b: 0.2, roll: 1, pts: 15, pop: '#ff6a8a', g: () => [paint(ball(0.36, 2), '#3fae6a', 1, [0, 0, 0], null, [1.12, 1, 1]), ...[0, 1, 2].map((i) => paint(new THREE.TorusGeometry(0.355, 0.03, 4, 18), '#1f7a4a', 1, [0, 0, 0], [0, i * 1.05, 0], [1.1, 1, 1]))] },
  gnome: { n: 'Gnome', r: 0.42, lie: 0.24, m: 0.7, b: 0.35, pts: 25, squeak: 1, g: () => [paint(cyl(0.2, 0.27, 0.42, 9), '#4d86c9', 1, [0, -0.2, 0]), paint(ball(0.19, 1), '#ffc9a8', 1, [0, 0.12, 0]), paint(cone(0.17, 0.32, 8), '#ffffff', 1, [0, -0.04, -0.11], [Math.PI, 0, 0]), paint(cone(0.21, 0.5, 9), '#ff5a5a', 1, [0, 0.42, 0]), paint(ball(0.05, 0), '#ff9a8a', 1, [0, 0.12, -0.19]), ...[-1, 1].map((k) => paint(ball(0.026, 0), '#1a1030', 1, [k * 0.07, 0.17, -0.17])), paint(cyl(0.28, 0.28, 0.05, 9), '#34315a', 1, [0, -0.2, 0])] },
  cone: { n: 'Traffic cone', r: 0.36, lie: 0.22, m: 0.5, b: 0.3, pts: 10, g: () => [paint(cone(0.25, 0.7, 10), '#ff7a3a', 1.1, [0, 0.04, 0]), paint(cyl(0.12, 0.17, 0.16, 10), '#ffffff', 1.1, [0, 0.04, 0]), paint(box(0.62, 0.07, 0.62), '#ff7a3a', 1, [0, -0.33, 0])] },
  beach: { n: 'Beach ball', r: 0.55, m: 0.25, b: 0.78, roll: 1, pts: 8, air: 1, g: () => [0, 1, 2, 3, 4, 5].map((i) => paint(new THREE.SphereGeometry(0.55, 4, 10, i * 1.0472, 1.0472), ['#ff6f52', '#ffffff', '#4d9bff', '#ffffff', '#ffd04a', '#ffffff'][i])) },
  duck: { n: 'Rubber duck', r: 0.4, m: 0.4, b: 0.55, pts: 20, squeak: 2, float: 1, g: () => [paint(ball(0.36, 2), '#ffd84a', 1.1, [0, -0.08, 0.04], null, [0.95, 0.8, 1.2]), paint(ball(0.24, 2), '#ffd84a', 1.1, [0, 0.26, -0.18]), paint(cone(0.11, 0.24, 6), '#ff8a3a', 1.1, [0, 0.24, -0.46], [-1.57, 0, 0], [1.3, 0.6, 1]), paint(cone(0.14, 0.3, 5), '#ffd84a', 1.1, [0, 0.06, 0.46], [0.9, 0, 0]), ...[-1, 1].map((k) => paint(ball(0.04, 0), '#1a1030', 1, [k * 0.13, 0.32, -0.35]))] },
  chair: { n: 'Chair', r: 0.44, lie: 0.34, m: 0.8, b: 0.25, pts: 12, g: () => [paint(box(0.62, 0.08, 0.6), '#ff8fb8', 1, [0, 0, 0]), paint(box(0.62, 0.62, 0.08), '#ff8fb8', 1, [0, 0.33, 0.28]), ...[[-1, -1], [1, -1], [-1, 1], [1, 1]].map(([a, b]) => paint(cyl(0.035, 0.035, 0.44, 5), '#f3f1ee', 1, [a * 0.26, -0.22, b * 0.25]))] },
  pot: { n: 'Flower pot', r: 0.36, lie: 0.26, m: 0.7, b: 0.1, pts: 15, pop: '#d9774a', g: () => [paint(cyl(0.29, 0.2, 0.42, 9), '#d9774a', 1, [0, -0.15, 0]), paint(ball(0.26, 1), '#3fae6a', 1, [0, 0.16, 0]), ...[0, 1, 2, 3].map((i) => paint(ball(0.1, 0), ['#ff8fd8', '#ffe06a', '#ffffff', '#ff7a7a'][i], 1.15, [Math.cos(i * 1.6) * 0.18, 0.34, Math.sin(i * 1.6) * 0.18]))] },
  pin: { n: 'Pin', r: 0.36, wide: 0.3, lie: 0.19, m: 0.5, b: 0.3, pts: 10, g: () => [paint(new THREE.LatheGeometry([[0, -0.55], [0.13, -0.55], [0.22, -0.2], [0.2, 0], [0.1, 0.25], [0.14, 0.42], [0.09, 0.55], [0, 0.58]].map((q) => new THREE.Vector2(...q)), 10), '#ffffff', 1.05), paint(cyl(0.125, 0.115, 0.07, 10), '#ff5a5a', 1.1, [0, 0.24, 0])], up: 0.55 },
  bowl: { n: 'Giant bowling ball', r: 0.72, m: 6, b: 0.15, roll: 3, pts: 0, g: () => [paint(ball(0.72, 3), '#5a46c9', 1), ...[[0, 0.1], [-0.12, -0.1], [0.12, -0.1]].map(([a, b]) => paint(ball(0.09, 1), '#1a1030', 1, [a, 0.67, b])), paint(new THREE.TorusGeometry(0.72, 0.03, 5, 26), '#8fe3ff', 1.3)] },
  golf: { n: 'Golf ball', r: 0.24, m: 0.35, b: 0.45, roll: 2, pts: 0, g: () => [paint(ball(0.24, 2), '#ffffff', 1.15), paint(torus(0.235, 0.02), '#ff6f52', 1.2)] },
  jelly: { n: 'Giant jelly', r: 0.7, m: 1, b: 0.85, pts: 20, squeak: 3, g: () => [paint(cyl(0.45, 0.72, 0.9, 10), '#ff5fa8', 1.1), paint(cyl(0.47, 0.4, 0.14, 10), '#ffb0d8', 1.1, [0, 0.48, 0]), paint(ball(0.14, 1), '#ff3a4a', 1.2, [0, 0.62, 0]), paint(cyl(0.95, 0.85, 0.08, 14), '#ffffff', 1, [0, -0.47, 0])] },
  mush: { n: 'Mushroom', r: 0.42, lie: 0.32, m: 0.5, b: 0.6, pts: 12, squeak: 3, g: () => [paint(cyl(0.13, 0.19, 0.5, 8), '#e8f4ff', 1, [0, -0.16, 0]), paint(new THREE.SphereGeometry(0.42, 11, 6, 0, 6.283, 0, 1.6), '#5fe0c8', 1.15, [0, 0.04, 0], null, [1, 0.8, 1]), ...[0, 1, 2, 3].map((i) => paint(ball(0.07, 0), '#ffffff', 1.3, [Math.cos(i * 1.6) * 0.27, 0.27, Math.sin(i * 1.6) * 0.27]))] },
  snow: { n: 'Snowball', r: 0.55, m: 0.7, b: 0.1, roll: 1, pts: 10, pop: '#ffffff', g: () => [paint(ball(0.55, 2), '#f4f8ff', 1.05)] },
  rock: { n: 'Hot rock', r: 0.45, m: 1.6, b: 0.2, roll: 1, pts: 12, g: () => [paint(ball(0.45, 1), '#5a3a48', 1), ...[0, 1, 2, 3, 4].map((i) => paint(ball(0.12, 0), '#ff8a3a', 1.5, [Math.cos(i * 1.3) * 0.36, Math.sin(i * 2.1) * 0.26, Math.sin(i * 1.3) * 0.36]))] },
  star: { n: 'Fallen star', r: 0.42, m: 0.3, b: 0.7, pts: 18, air: 1, squeak: 4, g: () => [0, 1, 2, 3, 4].map((i) => paint(cone(0.17, 0.42, 4), '#ffe08a', 1.3, [-Math.sin(i * 1.2566) * 0.24, Math.cos(i * 1.2566) * 0.24, 0], [0, 0, i * 1.2566])).concat(paint(ball(0.22, 1), '#ffe08a', 1.3, [0, 0, 0], null, [1, 1, 0.7])) },
};
const GEO = {}, geoOf = (k) => (GEO[k] ||= mergeGeometries(KIND[k].g())), REACH = 1.5, r2 = (n) => Math.round(n * 100) / 100;
const q0 = new THREE.Quaternion(), q1 = new THREE.Quaternion(), ax = new THREE.Vector3(), O = new THREE.Object3D(), ONE = new THREE.Vector3(1, 1, 1), M4 = new THREE.Matrix4(), UP = new THREE.Vector3(0, 1, 0), v = new THREE.Vector3();

export function makeStuff(V, G) {
  const { P, S } = G, all = [], sets = {}, height = V.height, liquid = V.LAVA ?? V.WATER, hot = V.LAVA !== undefined; let bangs = [], said = 0;
  const mat = detail(polish(new THREE.MeshLambertMaterial({ vertexColors: true }), { k: 0.5 }));
  const low = (p) => p.K.up ?? (p.K.squeak === 3 && p.kind === 'jelly' ? 0.5 : p.kind === 'cone' ? 0.36 : p.kind === 'pot' ? 0.36 : p.kind === 'chair' ? 0.44 : p.kind === 'gnome' ? 0.41 : p.kind === 'mush' ? 0.41 : p.kind === 'barrel' || p.kind === 'fizz' ? 0.46 : p.kind === 'duck' ? 0.36 : p.K.r);
  const floor = (p) => (p.fallen ? p.K.lie : low(p));
  // o.y: for things on top of other things. o.zone: a name for games to find them by
  const put = (kind, x, z, o = {}) => {
    const p = { i: all.length, kind, K: KIND[kind], hy: 0, hx: x, hz: z, yaw: o.yaw ?? hash(x, z) * 6.28, zone: o.zone || '', x, y: 0, z, vx: 0, vy: 0, vz: 0, wx: 0, wy: 0, wz: 0, q: new THREE.Quaternion(), awake: false, fallen: false, gone: 0, rest: 0, moved: false, mine: 0, cool: 0, grow: 1, keep: !!o.keep };
    p.hy = (o.y ?? height(x, z)) + low(p); p.y = p.hy; p.q.setFromAxisAngle(UP, p.yaw); const s = (sets[kind] ||= []); p.k = s.length; s.push(p); all.push(p); return p;
  };
  const pile = (kinds, x, z, n, o = {}) => { const s = 0.95; let k = 0; for (let l = 0; l < n; l++) for (let i = 0; i < n - l; i++) for (let j = 0; j < (o.deep ? n - l : 1); j++) { const a = o.yaw || 0, u = (i - (n - l - 1) / 2) * s, w = (j - (o.deep ? n - l - 1 : 0) / 2) * s; put(kinds[k++ % kinds.length], x + Math.cos(a) * u + Math.sin(a) * w, z - Math.sin(a) * u + Math.cos(a) * w, { ...o, y: height(x, z) + l * 0.9, yaw: a }); } };
  const show = (p) => { const m = sets[p.kind].mesh; if (!m) return; const s = p.gone > 0 ? 0 : p.grow; O.position.set(p.x, p.y, p.z); M4.compose(O.position, p.q, ONE.set(s, s, s)); m.setMatrixAt(p.k, M4); m.instanceMatrix.needsUpdate = true; };
  const done = () => { for (const k in sets) { const s = sets[k]; if (s.mesh) { s.mesh.removeFromParent(); s.mesh.dispose(); } s.mesh = new THREE.InstancedMesh(geoOf(k), mat, s.length); s.mesh.frustumCulled = false; V.group.add(s.mesh); s.forEach(show); } };
  const home = (p) => { Object.assign(p, { x: p.hx, y: p.hy, z: p.hz, vx: 0, vy: 0, vz: 0, awake: false, fallen: false, gone: 0, moved: false, mine: 0, rest: 0, hop: 0, fuse: 0, grow: 1 }); p.q.setFromAxisAngle(UP, p.yaw); show(p); };
  const noise = (p, s) => { const d = Math.hypot(p.x - P.pos.x, p.z - P.pos.z); if (d > 30 || performance.now() - (p.nT || 0) < 160) return; p.nT = performance.now(); const g = Math.min(1, s / 9) * (1 - d / 32); p.K.squeak ? sfx.squeak(p.K.squeak, g) : sfx.clonk(p.K.m, g); };

  function wake(p, by) {
    if (p.gone > 0) return; if (!p.awake) { p.awake = true; p.rest = 0; for (const q of all) if (!q.awake && q !== p && q.y > p.y + 0.3 && q.y < p.y + 1.3 && Math.hypot(q.x - p.x, q.z - p.z) < 0.85) wake(q, by); }
    if (by) p.mine = 6; if (!p.moved) { p.moved = true; if (by) { mischief.score(p.K.n, p.K.pts); mischief.count(p.kind); mischief.count('knock'); } stuff.onMove?.(p, by); }
  }
  // Hit something. by: this player did it, so everyone else is told
  function knock(p, vx, vy, vz, by, tell = by) {
    if (p.gone > 0) return; wake(p, by); const w = 1 / Math.max(0.6, p.K.m); p.vx = vx * w; p.vy = vy * w; p.vz = vz * w; if (p.K.m > 3) p.vy = Math.min(1, p.vy); const s = Math.hypot(vx, vy, vz) * w; p.wx = p.vz / p.K.r + (hash(p.i, vx) - 0.5) * s; p.wz = -p.vx / p.K.r + (hash(vx, p.i) - 0.5) * s; p.wy = (hash(vz, p.i) - 0.5) * s * 0.7; if (p.K.lie && s > 2.5) p.fallen = true; noise(p, s); p.cool = 0.18; p.from = [p.x, p.z];
    if (tell && performance.now() - said > 60) { said = performance.now(); sendCrew({ t: 'act', a: [7, p.i, r2(p.x), r2(p.y), r2(p.z), r2(p.vx), r2(p.vy), r2(p.vz)] }); }
    if (p.K.boom && s > 6 && !p.fuse) p.fuse = 0.55; if (p.K.pop && s > 13) smash(p, by);
  }
  function smash(p, by, told) { if (p.gone > 0) return; p.gone = 45; p.awake = false; show(p); burst(p.x, p.y, p.z, p.K.pop, 26, { glow: false, speed: 4, up: 4, size: 0.22, t: 0.8 }); burst(p.x, p.y, p.z, '#ffffff', 6, { speed: 3, up: 3, size: 0.1 }); sfx.splat(); if (by) { mischief.score(`${p.K.n} splat`, p.K.pts * 2); mischief.count('splat'); if (!told) sendCrew({ t: 'act', a: [8, p.i] }); } }
  function boom(p, by) { if (p.gone > 0) return; p.gone = 40; p.awake = false; show(p); if (by) sendCrew({ t: 'act', a: [8, p.i] }); if (by) mischief.count('boom'); blast(p.x, p.y, p.z, 7, by, p.K.n); }
  // Everything nearby flies away, the player too
  function blast(x, y, z, R, by, name = '') {
    burst(x, y, z, '#ffffff', 26, { speed: R * 1.1, up: R * 0.8, t: 0.7, size: 0.3 }); burst(x, y, z, '#ffd04a', 24, { speed: R, up: R, t: 0.9, size: 0.2 }); burst(x, y + 0.3, z, '#ff8fb8', 18, { glow: false, speed: R * 0.7, up: R * 0.6, size: 0.6, t: 0.9, g: 1 }); sfx.boom(Math.max(0.15, 1 - Math.hypot(x - P.pos.x, z - P.pos.z) / 60)); if (by && name) mischief.score(`${name} boom`, 40);
    for (const p of all) { const dx = p.x - x, dy = p.y - y, dz = p.z - z, d = Math.hypot(dx, dy, dz); if (d > R || p.gone > 0 || d < 0.01) continue; const s = (1 - d / R) * 17 + 5; if (p.K.boom) { wake(p, by); p.fuse ||= 0.12 + d * 0.05; } knock(p, (dx / d) * s * p.K.m ** 0.5, (3 + s * 0.6) * p.K.m ** 0.5, (dz / d) * s * p.K.m ** 0.5, by, false); }
    if (S.out && by !== undefined) for (const f of V.foes || []) if (!f.dead && Math.hypot(f.x - x, f.z - z) < R * 0.8 && by) G.hurtFoe(f, 3);
    const dx = P.pos.x - x, dz = P.pos.z - z, d = Math.hypot(dx, P.pos.y + 0.8 - y, dz); S.shake = Math.max(S.shake, 0.6 * Math.max(0, 1 - d / 30)); if (S.out && d < R * 0.85) { const s = (1 - d / R) * 13 + 6, l = Math.hypot(dx, dz) || 1; G.flop((dx / l) * s, 7 + s * 0.45, (dz / l) * s); mischief.count('blown'); mischief.score('Blown up', 50); }
  }
  function hear(a, id) {
    const p = all[a[1]]; if (!p) return; if (a[0] === 8) return p.K.boom ? boom(p, false) : p.K.pop ? smash(p, false) : undefined; if (a.length < 8 || p === stuff.held || Math.hypot(a[2] - 100, a[4]) > 200) return; const s = Math.hypot(a[5], a[6], a[7]), c = s > 40 ? 40 / s : 1; void id;
    p.gone = 0; p.x = a[2]; p.y = a[3]; p.z = a[4]; wake(p, false); knock(p, a[5] * c * Math.max(0.6, p.K.m), a[6] * c * Math.max(0.6, p.K.m), a[7] * c * Math.max(0.6, p.K.m), false); if (p.K.pop) p.gone = 0;
  }

  function step(p, dt) {
    const K = p.K, n = Math.max(1, Math.ceil(Math.hypot(p.vx, p.vy, p.vz) * dt / 0.3)), d = dt / n, r = K.wide || Math.min(K.r, 0.7), wet = V.WATER > -100 && p.y - r < V.WATER;
    for (let i = 0; i < n; i++) {
      p.vy -= (K.air ? 7 : 13) * d; if (wet) { const k = Math.min(1, (V.WATER + (K.float ? 0.22 : 0.08) - p.y) * 2.2 + 0.5); p.vy += (13 + 9 * k) * d * (k > 0 ? 1 : 0); const f = Math.exp(-d * 2.2); p.vx *= f; p.vy *= f; p.vz *= f; }
      for (const [k, a0, a1, vk] of AX) { p[k] += p[vk] * d; for (const c of V.at(p.x, p.z)) if (c.on && p.x + r > c.x0 && p.x - r < c.x1 && p.y + r > c.y0 && p.y - floor(p) < c.y1 && p.z + r > c.z0 && p.z - r < c.z1) { const s = p[vk]; if (k === 'y') p.y = s > 0 ? c.y0 - r - 0.001 : c.y1 + floor(p) + 0.001; else p[k] = s > 0 ? c[a0] - r - 0.001 : c[a1] + r + 0.001; if (Math.abs(s) > 3) { noise(p, Math.abs(s)); if (K.pop && Math.abs(s) > 9) return smash(p, p.mine > 0); } p[vk] = Math.abs(s) > 1 ? -s * K.b : 0; if (k === 'y' && s <= 0) grip(p, d); break; } }
      const h = height(p.x, p.z) + floor(p); if (p.y < h && !wet) { const s = p.vy; if (h - p.y > 0.9) { p.x -= p.vx * d * 1.5; p.z -= p.vz * d * 1.5; p.vx *= -0.4; p.vz *= -0.4; p.y = Math.min(h, p.y + 0.3); continue; } p.y = h; if (s < -3) { noise(p, -s); if (K.pop && s < -10) return smash(p, p.mine > 0); if (K.boom && s < -8) p.fuse ||= 0.3; } p.vy = s < -1.2 ? -s * K.b : 0; grip(p, d); const g = K.roll ? 11 : 3; p.vx -= (height(p.x + 0.3, p.z) - height(p.x - 0.3, p.z)) / 0.6 * g * d; p.vz -= (height(p.x, p.z + 0.3) - height(p.x, p.z - 0.3)) / 0.6 * g * d; }
    }
    if (hot && p.y < V.LAVA + 0.4) { burst(p.x, V.LAVA + 0.4, p.z, '#ffb04a', 16, { speed: 2, up: 5 }); if (Math.hypot(p.x - P.pos.x, p.z - P.pos.z) < 30) sfx.sizzle(); p.gone = 30; p.awake = false; if (p.mine > 0) mischief.score('Lava snack', 30); return show(p); }
    if (wet && !p.wet) { burst(p.x, V.WATER + 0.1, p.z, '#c8f4ff', 12, { speed: 2, up: 4 }); if (Math.hypot(p.x - P.pos.x, p.z - P.pos.z) < 30) sfx.splash(); if (p.mine > 0) mischief.count('splash'), mischief.score('Splash', 15); } p.wet = wet; if (Math.hypot(p.x - 100, p.z) > 178) return home(p);
    for (const o of all) { if (o === p || o.gone > 0 || o === stuff.held) continue; const R = (K.wide || K.r * 0.92) + (o.K.wide || o.K.r * 0.92), dx = o.x - p.x, dz = o.z - p.z; if (dx > R || dx < -R || dz > R || dz < -R) continue; const dy = o.y - p.y, e = Math.hypot(dx, dy, dz); if (e >= R || e < 0.001 || (Math.abs(dy) > 0.7 && !o.awake)) continue;
      const nx = dx / e, ny = dy / e, nz = dz / e, rel = (p.vx - o.vx) * nx + (p.vy - o.vy) * ny + (p.vz - o.vz) * nz, a = o.K.m / (o.K.m + K.m); if (!o.awake && rel < 1) { p.x -= nx * (R - e); p.z -= nz * (R - e); if (rel > 0) { p.vx -= nx * rel; p.vz -= nz * rel; } continue; }
      p.x -= nx * (R - e) * a; p.z -= nz * (R - e) * a; if (rel <= 0) continue; const J = rel * 1.35, was = o.moved; if (!o.awake || !was) wake(o, p.mine > 0); p.vx -= nx * J * a; p.vz -= nz * J * a; p.vy -= ny * J * a * 0.4; const b = 1 - a; o.vx += nx * J * b; o.vz += nz * J * b; o.vy += Math.max(0, ny * J * b) + (o.kind === 'pin' ? Math.min(1.2, J * b * 0.1) : J * b * 0.22); if (p.mine > 0) o.mine = 6; o.wx += nz * J * 2; o.wz -= nx * J * 2; if (o.K.lie && J * b > 1.1) o.fallen = true; noise(o, J); if (o.K.boom && J > 5) o.fuse ||= 0.4; }
    const sp = Math.hypot(p.vx, p.vz); if (K.roll && !wet) { if (sp > 0.05) { ax.set(p.vz, 0, -p.vx).normalize(); p.q.premultiply(q0.setFromAxisAngle(ax, sp / K.r * dt)); } } else {
      const w = Math.hypot(p.wx, p.wy, p.wz); if (w > 0.05) p.q.premultiply(q0.setFromAxisAngle(ax.set(p.wx / w, p.wy / w, p.wz / w), Math.min(20, w) * dt)); const slow = Math.abs(p.vy) < 1.5 && (p.touch || wet); if (slow) { const f = Math.exp(-dt * 5); p.wx *= f; p.wy *= f; p.wz *= f; if (sp < 3) p.q.slerp(settle(p), Math.min(1, dt * 7)); } }
    const still = sp < 0.25 && Math.abs(p.vy) < 0.6 && (p.touch || wet); p.touch = false; p.rest = still ? p.rest + dt : 0; if (p.rest > (wet ? 6 : 1.1)) { p.awake = false; p.vx = p.vy = p.vz = 0; if (p.from && p.mine > 0) { const far = Math.hypot(p.x - p.from[0], p.z - p.from[1]); if (far > 18) mischief.score(`${K.n} flew ${Math.round(far)} m`, Math.round(far)); if (p.kind === 'gnome' && far > 20) mischief.count('gnomefly'); } p.mine = 0; p.from = null; }
    show(p);
  }
  const AX = [['x', 'x0', 'x1', 'vx'], ['z', 'z0', 'z1', 'vz'], ['y', 'y0', 'y1', 'vy']], grip = (p, d) => { p.touch = true; const f = Math.exp(-d * (p.K.roll === 3 ? 0.18 : p.K.roll === 2 ? 0.75 : p.K.roll ? 1 : 5)); p.vx *= f; p.vz *= f; };
  const settle = (p) => { ax.set(0, 1, 0).applyQuaternion(p.q); if (p.fallen) { const h = Math.hypot(ax.x, ax.z) || 1; v.set(ax.x / h, 0, ax.z / h); if (h < 0.05) v.set(1, 0, 0); } else v.copy(UP); q0.setFromUnitVectors(ax, v); return q1.copy(p.q).premultiply(q0); };

  const stuff = {
    all, put, pile, done, knock, wake, blast, hear, home, held: null, onMove: null, zone: (z) => all.filter((p) => p.zone === z),
    // Is a flying shot touching something?
    hit: (x, y, z, r = 0.2) => all.find((p) => p.gone <= 0 && p !== stuff.held && Math.abs(p.x - x) < 1.2 && Math.hypot(p.x - x, p.y - y, p.z - z) < p.K.r + r),
    inFront(range = REACH, wide = 0.35) { const s = -Math.sin(P.yaw), c = -Math.cos(P.yaw), o = []; for (const p of all) { if (p.gone > 0 || p === stuff.held) continue; const dx = p.x - P.pos.x, dz = p.z - P.pos.z, d = Math.hypot(dx, dz); if (d < range + p.K.r && p.y > P.pos.y - 0.6 && p.y < P.pos.y + 2.3 && (d < 0.5 || (dx * s + dz * c) / d > wide)) o.push(p); } return o; },
    grab() {
      if (stuff.held) return stuff.toss(); const l = stuff.inFront(3.2, 0.7).filter((p) => p.K.m < 3).sort((a, b) => Math.hypot(a.x - P.pos.x, a.z - P.pos.z) - Math.hypot(b.x - P.pos.x, b.z - P.pos.z)); if (!l.length) { sfx.click(); return G.toast('Nothing here to pick up. Stand in front of something loose.'); } const p = l[0]; wake(p, true); stuff.held = p; p.mine = 6; sfx.grab(); mischief.count('grab');
    },
    toss() { const p = stuff.held; if (!p) return; stuff.held = null; const a = Math.max(-0.4, Math.min(1.2, P.pitch + 0.22)), s = 15 * Math.max(0.6, p.K.m); sfx.toss(); mischief.count('toss'); knock(p, -Math.sin(P.yaw) * Math.cos(a) * s + P.vel.x, Math.sin(a) * s + 3, -Math.cos(P.yaw) * Math.cos(a) * s + P.vel.z, true); p.gone = 0; },
    drop() { const p = stuff.held; stuff.held = null; if (p) { p.awake = true; p.rest = 0; } },
    tick(dt) {
      const px = P.pos.x, py = P.pos.y, pz = P.pos.z; let shades = 0;
      if (stuff.held) { const p = stuff.held; if (!S.out || S.down || P.fly || P.flop) stuff.drop(); else { v.set(px - Math.sin(P.yaw) * 1.7, py + 1.25 + Math.sin(P.pitch) * 1.1, pz - Math.cos(P.yaw) * 1.7); v.y = Math.max(v.y, height(v.x, v.z) + p.K.r); const k = Math.min(1, dt * 14); p.x += (v.x - p.x) * k; p.y += (v.y - p.y) * k; p.z += (v.z - p.z) * k; p.vx = p.vy = p.vz = 0; p.q.slerp(q0.setFromAxisAngle(UP, P.yaw), k * 0.4); show(p); p.sayT = (p.sayT || 0) - dt; if (p.sayT < 0) { p.sayT = 0.2; sendCrew({ t: 'act', a: [7, p.i, r2(p.x), r2(p.y), r2(p.z), 0, 1.3, 0] }); } } }
      for (const p of all) {
        if (p.gone > 0) { p.gone -= dt; if (p.gone <= 0) { if (Math.hypot(px - p.hx, pz - p.hz) < 14 && !p.keep) p.gone = 4; else home(p); } continue; } if (p === stuff.held) continue; p.cool -= dt; const dx = p.x - px, dz = p.z - pz, d = Math.hypot(dx, dz);
        // walking into it
        if (S.out && d < p.K.r + 0.42 && p.y - p.K.r < py + 1.6 && p.y + p.K.r > py + 0.15 && p.cool <= 0 && !S.seat) { const s = Math.max(1.2, Math.hypot(P.vel.x, P.vel.z)), nx = dx / (d || 1), nz = dz / (d || 1), fast = s > 6.5; if (s > 1.5 || p.awake) knock(p, (nx * s * 1.05 + P.vel.x * 0.35) * Math.max(0.6, p.K.m) ** 0.7, fast ? 2.5 + s * 0.28 : p.K.roll ? 0.2 : 0.9, (nz * s * 1.05 + P.vel.z * 0.35) * Math.max(0.6, p.K.m) ** 0.7, true); if (fast && p.K.m > 1 && !P.board) { P.vel.x *= 0.8; P.vel.z *= 0.8; } }
        if (p.fuse > 0) { p.fuse -= dt; if (Math.random() < 0.5) burst(p.x, p.y + 0.5, p.z, '#ffffff', 1, { speed: 1, up: 3, t: 0.4 }); if (p.fuse <= 0) { p.fuse = 0; boom(p, p.mine > 0); continue; } }
        if (p.awake) step(p, Math.min(dt, 0.034)); else if (p.moved && !p.keep) { p.rest += dt; if (p.rest > 75 && d > 32 && Math.hypot(px - p.hx, pz - p.hz) > 32) home(p); }
        if (d < 26 && shades < 26) { shades++; shadow(p.x, Math.max(height(p.x, p.z), p.y > p.hy - 0.1 && !p.awake ? p.y - floor(p) : -99), p.z, p.K.r * 1.25, p.awake || p.y < p.hy + 0.1 ? height : null); }
      }
      void bangs; void confetti;
    },
  };
  return stuff;
}
