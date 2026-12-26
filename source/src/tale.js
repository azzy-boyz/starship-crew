// What every main quest shares: its list of parts, a kit for building the things and characters in it, and a few helpers
// for finding free ground and the way between two places. The quests themselves are in tale-verdant.js and the others.
import * as THREE from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { detail, Lit } from './detail.js';
import { polish, burst, confetti } from './fx.js';
import { setTargets, addDust, hurt } from './action.js';
import * as audio from './audio.js';
const { sfx } = audio;
export const TAU = Math.PI * 2, wrap = (a) => Math.atan2(Math.sin(a), Math.cos(a)), clamp = (v, a, b) => Math.max(a, Math.min(b, v)), flat = (a, b) => Math.hypot(a.x - b.x, a.z - b.z);

// title and parts: [flag, name, what the quest log says once it is done]. The last flag ends the quest.
// A part can have smaller steps. Their flags are the part's flag with a letter after it.
export function makeTale(G, V, { title, parts, rim = '#bcd0ff' }) {
  const { P, S, has } = G, mat = detail(polish(new Lit({ vertexColors: true }), { rim, k: 0.6 })), gmat = new THREE.MeshBasicMaterial({ vertexColors: true });
  const model = (solid, glow = [], parent = V.group) => { const o = new THREE.Group(); o.userData.soft = true; if (solid.length) o.add(new THREE.Mesh(mergeGeometries(solid), mat)); if (glow.length) o.add(new THREE.Mesh(mergeGeometries(glow), gmat)); parent.add(o); return o; };
  const light = (geo, color, o = {}) => { const m = new THREE.Mesh(geo, new THREE.MeshBasicMaterial({ color, ...o })); V.group.add(m); return m; };
  const box = (x, y, z, w, h, d) => { const c = { x0: x - w / 2, x1: x + w / 2, y0: y, y1: y + h, z0: z - d / 2, z1: z + d / 2, on: true }; V.solids.push(c); return c; };
  const now = () => { const i = parts.findIndex(([k]) => !has(k)); return i < 0 ? parts.length : i; }, on = (k) => parts[now()]?.[0] === k, last = parts[parts.length - 1][0];
  let said = false; const task = (t) => { const e = G.$('task'); if (!t) { if (said) { said = false; e.hidden = true; } return; } said = true; e.hidden = false; if (e.textContent !== t) e.textContent = t; };
  const cheer = (big) => { confetti(P.pos.x, P.pos.y + 2.2, P.pos.z); big ? sfx.win() : sfx.wake(); };
  // finishes a part. Everyone nearby gets the flag, and everyone gets the stardust.
  const finish = (k, text) => { if (has(k)) return false; G.setFlag(k); cheer(k === last); addDust(k === last ? 60 : 10); G.store(); if (text) G.toast(text); G.objective(); return true; };
  const count = (k, letters) => [...letters].filter((l) => has(k + l)).length;
  const heard = (k, name) => { const p = parts.find((q) => q[0] === k); if (p) { cheer(k === last); addDust(k === last ? 60 : 10); G.store(); G.toast(k === last ? `${name} finished the quest with you!` : `${name} finished "${p[1]}" with you.`); return true; } if (parts.some((q) => k.startsWith(q[0]))) { sfx.pick(); G.toast(`${name} helped with the quest.`); return true; } return false; };
  let mine = false; const aim = (l) => { if (l.length || mine) setTargets(l); mine = l.length > 0; };
  return { G, V, P, S, has, mat, gmat, model, light, box, now, on, last, task, finish, count, heard, aim, title, parts, sound: audio, sfx, leave() { task(''); aim([]); if (P.ride) { P.ride = null; P.vel.set(0, 0, 0); } } };
}

// ---------- finding ground
const low = (V) => (V.LAVA !== undefined ? V.LAVA + 1.3 : V.WATER + 0.3);
export function clear(V, x, z, r, slope = 0.3) {
  const y = V.height(x, z); if (y < low(V) || !V.inBounds(x, z)) return false;
  for (let i = 0; i < 8; i++) { const h = V.height(x + Math.cos(i * 0.785) * r, z + Math.sin(i * 0.785) * r); if (Math.abs(h - y) > r * slope + 0.25 || h < low(V)) return false; }
  return !V.solids.some((c) => c.on && x + r > c.x0 && x - r < c.x1 && z + r > c.z0 && z - r < c.z1 && c.y1 > y + 0.35 && c.y0 < y + 5);
}
// the free, flat place closest to a point
export function spot(V, x, z, r, slope) { for (let d = 0; d < 60; d += 1) for (let i = 0, n = Math.max(1, Math.round(d * 2.5)); i < n; i++) { const a = (i / n) * TAU + d, px = x + Math.cos(a) * d, pz = z + Math.sin(a) * d; if (Math.hypot(px, pz) > 24 && clear(V, px, pz, r, slope)) return [px, pz, V.height(px, pz)]; } return [x, z, V.height(x, z)]; }
// a way to walk from a to b, as points about a metre and a half apart
export function route(V, a, b) {
  const C = 1.5, key = (i, j) => i * 1000 + j, I = (x) => Math.round((x + 100) / C), J = (z) => Math.round((z + 200) / C), X = (i) => i * C - 100, Z = (j) => j * C - 200, end = [I(b[0]), J(b[1])], start = [I(a[0]), J(a[1])], from = new Map([[key(...start), null]]); let edge = [start], hit = null;
  const good = (i, j, h) => { const x = X(i), z = Z(j), y = V.height(x, z); if (Math.abs(y - h) > 0.95 || y < low(V) || !V.inBounds(x, z)) return false; const l = V.at ? V.at(x, z) : V.solids; for (const c of l) if (c.on && x + 0.7 > c.x0 && x - 0.7 < c.x1 && z + 0.7 > c.z0 && z - 0.7 < c.z1 && c.y1 > y + 0.4 && c.y0 < y + 1.6) return false; return true; };
  while (edge.length && !hit) { const next = []; for (const c of edge) { if (Math.abs(c[0] - end[0]) < 2 && Math.abs(c[1] - end[1]) < 2) { hit = c; break; } const h = V.height(X(c[0]), Z(c[1])); for (const [p, q] of [[1, 0], [-1, 0], [0, 1], [0, -1], [1, 1], [1, -1], [-1, 1], [-1, -1]]) { const n = [c[0] + p, c[1] + q], k = key(...n); if (from.has(k) || !good(n[0], n[1], h)) continue; from.set(k, c); next.push(n); } } edge = next; }
  if (!hit) return [a, b]; const out = []; for (let c = hit; c; c = from.get(key(...c))) out.push([X(c[0]), Z(c[1])]); out.reverse(); out.push([b[0], b[1]]);
  for (let k = 0; k < 2; k++) for (let i = 1; i < out.length - 1; i++) out[i] = [(out[i - 1][0] + out[i][0] * 2 + out[i + 1][0]) / 4, (out[i - 1][1] + out[i][1] * 2 + out[i + 1][1]) / 4]; return out;
}

// ---------- rocks that fall from the sky, with a warning on the ground first
export function makeFall(t, color, look) {
  const { V, P } = t, pool = [...Array(7)].map(() => { const ring = t.light(new THREE.RingGeometry(0.75, 1, 28).rotateX(-Math.PI / 2), color, { transparent: true, depthWrite: false, side: THREE.DoubleSide }), rock = look(); ring.visible = rock.visible = false; return { ring, rock, t: -1 }; });
  return {
    drop(x, z, y = V.height(x, z)) { const f = pool.find((q) => q.t < 0); if (!f) return; f.t = 0; f.x = x; f.z = z; f.y = y; f.ring.position.set(x, y + 0.12, z); f.ring.visible = true; },
    tick(dt) { for (const f of pool) { if (f.t < 0) continue; f.t += dt; const u = f.t / 1.25; f.ring.scale.setScalar(2.1 * Math.min(1, u * 3)); f.ring.material.opacity = 0.45 + 0.45 * Math.sin(f.t * 22); f.rock.visible = u > 0.35; f.rock.position.set(f.x, f.y + 26 * (1 - Math.max(0, u - 0.35) / 0.65), f.z); f.rock.rotation.x += dt * 5; f.rock.rotation.y += dt * 3;
      if (u >= 1) { f.t = -1; f.ring.visible = f.rock.visible = false; burst(f.x, f.y + 0.4, f.z, color, 22, { speed: 6, up: 4, t: 0.6, size: 0.18 }); audio.thud(); t.S.shake = Math.max(t.S.shake, 0.18); if (Math.hypot(P.pos.x - f.x, P.pos.z - f.z) < 2 && Math.abs(P.pos.y - f.y) < 2) hurt(1, f.x, f.z); } } },
    clear() { for (const f of pool) { f.t = -1; f.ring.visible = f.rock.visible = false; } },
  };
}
export { burst, confetti };
