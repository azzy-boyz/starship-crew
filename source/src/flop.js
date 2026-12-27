// Going limp and tumbling about, bonking things with your helmet, and what happens when somebody bonks you.
import { burst } from './fx.js';
import { others } from './crew.js';
import { sendCrew } from './net.js';
import * as mischief from './mischief.js';
import * as audio from './audio.js';
const { sfx } = audio; let G, safe = 0, clonked = new WeakMap();
export function setupFlop(game) { G = game; G.flop = flop; G.unflop = unflop; }
// Throw the player. Any speed is added to what they already have.
export function flop(vx = 0, vy = 0, vz = 0, own) {
  const { P, S } = G; if (!S.out || S.seat || P.fly || P.car || S.down || S.mode === 'menu') return; G.setBoard(false); G.dance(false); G.stuff()?.drop();
  if (!P.flop) { P.flop = { t: 0, still: 0, air: 0, x: P.pos.x, z: P.pos.z, own }; if (own) mischief.count('flop'); else sfx.yelp(); } P.vel.x += vx; P.vel.z += vz; P.vel.y = Math.max(P.vel.y, 0) + vy; if (vy > 0) P.ground = false; const s = P.vel.length(); if (s > 46) P.vel.multiplyScalar(46 / s);
}
export function unflop() { const { P } = G; if (!P.flop) return; G.landedFlop?.(P.flop); P.flop = null; P.bonk = 0; P.vel.multiplyScalar(0.3); }
export function tickFlop(dt, mx, mz, wantUp, solids, floorAt) {
  const { P } = G, V = G.world(), f = P.flop, R = 0.4; f.t += dt; P.speed = Math.hypot(P.vel.x, P.vel.z); const n = Math.max(1, Math.ceil(P.vel.length() * dt / 0.3)), d = dt / n; let touch = false;
  if (!P.ground) { P.vel.x += mx * 5 * dt; P.vel.z += mz * 5 * dt; }
  for (let i = 0; i < n; i++) {
    P.vel.y -= 11.5 * (G.S.lowG > 0 ? 0.35 : 1) * d;
    for (const [k, a0, a1] of [['x', 'x0', 'x1'], ['z', 'z0', 'z1'], ['y', 'y0', 'y1']]) { P.pos[k] += P.vel[k] * d; for (const c of solids) if (c.on && P.pos.x + R > c.x0 && P.pos.x - R < c.x1 && P.pos.y + 0.9 > c.y0 && P.pos.y < c.y1 && P.pos.z + R > c.z0 && P.pos.z - R < c.z1) { const s = P.vel[k]; if (k === 'y') { P.pos.y = s > 0 ? c.y0 - 0.901 : c.y1 + 0.001; if (s <= 0) touch = true; } else P.pos[k] = s > 0 ? c[a0] - R - 0.001 : c[a1] + R + 0.001; if (Math.abs(s) > 4) hitHard(Math.abs(s)); P.vel[k] = Math.abs(s) > 1.5 ? -s * 0.5 : 0; break; } }
    if (!V.inBounds(P.pos.x, P.pos.z)) { P.pos.x -= P.vel.x * d * 1.2; P.pos.z -= P.vel.z * d * 1.2; P.vel.x *= -0.5; P.vel.z *= -0.5; }
    const h = V.height(P.pos.x, P.pos.z); if (P.pos.y <= h) { if (h - P.pos.y > 1) { P.pos.x -= P.vel.x * d * 1.5; P.pos.z -= P.vel.z * d * 1.5; P.vel.x *= -0.45; P.vel.z *= -0.45; } const s = P.vel.y; P.pos.y = Math.max(P.pos.y, V.height(P.pos.x, P.pos.z)); if (s < -3.5) { hitHard(-s); P.vel.y = -s * 0.42; } else { P.vel.y = 0; touch = true; } P.vel.x -= (V.height(P.pos.x + 0.4, P.pos.z) - V.height(P.pos.x - 0.4, P.pos.z)) / 0.8 * 12 * d; P.vel.z -= (V.height(P.pos.x, P.pos.z + 0.4) - V.height(P.pos.x, P.pos.z - 0.4)) / 0.8 * 12 * d; }
    if (touch) { const q = Math.exp(-d * (P.pos.y < V.WATER ? 3 : 1.35)); P.vel.x *= q; P.vel.z *= q; }
  }
  for (const b of V.bouncers) if (b.on !== false && P.vel.y <= 0 && Math.hypot(b.x - P.pos.x, b.z - P.pos.z) < 1.9 && P.pos.y < b.y + 1.1 && P.pos.y > b.y - 1) { P.vel.y = b.v; b.t = 1; sfx.boing(); }
  P.ground = touch && Math.abs(P.vel.y) < 0.5; P.floor = floorAt(P.pos.x, P.pos.y, P.pos.z); if (!P.ground && P.pos.y > P.floor + 0.6) { f.air += dt; f.top = Math.max(f.top || 0, f.air); mischief.best('air', f.top); } else f.air = 0; const far = Math.hypot(P.pos.x - f.x, P.pos.z - f.z); if (far > (f.far || 0)) { f.far = far; mischief.best('roll', far); }
  if (P.speed > 4 && Math.random() < dt * 14) burst(P.pos.x, P.pos.y + 0.4, P.pos.z, '#ffffff', 1, { glow: false, speed: 0.6, up: 0.6, size: 0.3, t: 0.5 }); if (P.speed > 1) P.face = Math.atan2(-P.vel.x, -P.vel.z);
  f.still = P.ground && P.speed < 1.3 ? f.still + dt : 0; if ((wantUp && f.t > 0.7 && (P.ground || f.t > 4)) || f.still > (f.own ? 25 : 1.3)) { unflop(); P.vel.set(0, wantUp ? 3 : 0, 0); }
}
const hitHard = (s) => { const { P, S } = G; sfx.thump(Math.min(1, s / 14)); S.shake = Math.max(S.shake, Math.min(0.35, s * 0.018)); burst(P.pos.x, P.pos.y + 0.2, P.pos.z, '#ffe06a', Math.min(10, s | 0), { speed: 3, up: 2.5, t: 0.5, size: 0.13 }); if (s > 6) mischief.score('Ouch', 5); };

// ---------- the helmet bonk: a short dash, head first
export function bonk() { const { P, S } = G; if (G.build?.('turn')) return; if (S.mode !== 'play' || S.seat || P.fly || P.car || P.flop || S.down || (P.bonkCool || 0) > 0) return; G.dance(false); P.bonk = 0.32; P.bonkCool = 0.7; P.hit = null; const k = S.out ? 9 : 5; P.vel.x -= Math.sin(P.yaw) * k; P.vel.z -= Math.cos(P.yaw) * k; if (P.ground) P.vel.y = Math.max(P.vel.y, 1.6); P.ground = false; P.face = P.yaw; sfx.toss(); }
export function tickBonk(dt) {
  const { P, S } = G; safe -= dt; P.bonkCool = Math.max(0, (P.bonkCool || 0) - dt); if (!(P.bonk > 0)) return; P.bonk -= dt; if (P.flop) { P.bonk = 0; return; }
  const sx = -Math.sin(P.yaw), sz = -Math.cos(P.yaw), hx = P.pos.x + sx * 0.8, hz = P.pos.z + sz * 0.8; let hit = false, star = P.pos.y + 1.2; P.hit ||= new Set(); const fresh = (o) => !P.hit.has(o) && P.hit.add(o);
  if (S.out) {
    for (const p of G.stuff()?.inFront(1.25, 0.2) || []) if (fresh(p)) { const m = Math.max(0.6, p.K.m); G.stuff().knock(p, sx * 15 * m ** 0.8 + P.vel.x * 0.3, (p.K.m > 3 ? 0 : 6.5) * m ** 0.8, sz * 15 * m ** 0.8 + P.vel.z * 0.3, true); hit = true; mischief.count('bonk'); }
    for (const f of G.world().foes || []) if (!f.dead && Math.hypot(f.x - hx, f.z - hz) < (f.kind === 3 ? 2.6 : 1.5) && Math.abs(f.y - P.pos.y) < 2.5 && fresh(f)) { G.hurtFoe(f, 2); hit = true; mischief.count('bonkfoe'); mischief.score(`${f.name} bonk`, 30); }
    for (const o of others.values()) if (o.flags & 4 && Math.hypot(o.pos.x - hx, o.pos.z - hz) < 1.35 && Math.abs(o.pos.y - P.pos.y) < 1.8 && fresh(o)) { hit = true; mischief.count('bonkpal'); mischief.score('Crewmate bonk', 25); }
  }
  for (const t of G.targets()) if (Math.hypot(t.p.x - hx, t.p.z - hz) < t.r + 0.7 && Math.abs(t.p.y - P.pos.y - 0.9) < 1.3 && fresh(t)) { t.hit(t); hit = true; }
  if (!hit && !P.hit.has('wall')) for (const c of G.solids()) if (c.on && hx + 0.25 > c.x0 && hx - 0.25 < c.x1 && hz + 0.25 > c.z0 && hz - 0.25 < c.z1 && P.pos.y + 1.6 > c.y0 && P.pos.y + 0.9 < c.y1) { P.hit.add('wall'); hit = true; P.vel.x = -sx * 4; P.vel.z = -sz * 4; P.bonk = 0; c.bonk?.(); if (S.out && !clonked.has(c)) { clonked.set(c, 1); mischief.count('bonk'); mischief.score('Bonk', 5); if (Math.random() < 0.4) G.loot(hx, P.pos.y + 1.8, hz, 1 + (Math.random() * 3 | 0)); } break; }
  if (hit) { sfx.bonk(); S.shake = Math.max(S.shake, 0.28); burst(hx, star, hz, '#ffe06a', 9, { speed: 3.5, up: 2.5, t: 0.4, size: 0.15 }); if (S.out) { const r = (n) => Math.round(n * 100) / 100; sendCrew({ t: 'act', a: [9, r(hx), r(P.pos.y), r(hz), r(sx), r(sz)] }); } }
}
// Someone nearby bonked something. If it was us, over we go. It cannot happen again for a few seconds.
export function hearBonk(a, name) {
  const { P, S } = G; if (a.length < 6) return; burst(a[1], a[2] + 1.2, a[3], '#ffe06a', 8, { speed: 3, up: 2, t: 0.4, size: 0.15 }); const d = Math.hypot(a[1] - P.pos.x, a[3] - P.pos.z); if (d < 14) sfx.bonk(); if (d > 1.35 || Math.abs(a[2] - P.pos.y) > 1.8 || safe > 0 || G.save.nobonk || S.mode === 'panel' || S.mode === 'chat') return; const l = Math.hypot(a[4], a[5]) || 1; safe = 4; flop((a[4] / l) * 9, 5, (a[5] / l) * 9); G.toast(`${name} bonked you!`);
}
