// Driving: a buggy that drifts, a jet bike that skims over water, and a giant mech that stomps and shoots jelly. Everybody can have
// one vehicle at a time. Left alone it stays where it is, a friend can climb into the second seat, or take it over when it is empty.
import * as THREE from 'three';
import { makeVehicle, dropVehicle, SEATS } from './garage.js';
import { burst, shadow, confetti } from './fx.js';
import { others } from './crew.js';
import { net, myId, sendCrew } from './net.js';
import { SUITS } from './gear.js';
import { shot } from './action.js';
import { playing as battling, onStage } from './battle.js';
import { playing as seeking } from './seek.js';
import { playing as sneaking } from './gremlin.js';
import { busy as onMission } from './mission.js';
import * as race from './race.js';
import * as mischief from './mischief.js';
import * as audio from './audio.js';

const { sfx } = audio, TAU = Math.PI * 2, clamp = (v, a, b) => Math.max(a, Math.min(b, v)), r2 = (v) => Math.round(v * 100) / 100, near = (a) => Math.atan2(Math.sin(a), Math.cos(a));
export const num = (s) => { let h = 7; for (const c of s) h = (h * 31 + c.charCodeAt(0)) % 9973; return h; };
// max: metres a second. turn: how sharply it steers. grip: how quickly it goes where it points. climb: the steepest hill. r, tall: how big it is
export const KINDS = [
  { n: 'Buggy', t: 'Two seats. Hold Jump in a corner to drift, then let go for a burst of speed.', max: 20, acc: 13, turn: 1.95, grip: 6, climb: 0.95, r: 1.05, tall: 1.9, g: 15, hop: 4.2, ram: 2, eye: 1.7, back: 6.4 },
  { n: 'Jet bike', t: 'The fastest one. It hovers over water and lava, jumps high and glides.', max: 25, acc: 14, turn: 1.75, grip: 3.6, climb: 1.05, r: 0.75, tall: 1.5, g: 13, hop: 7.6, ram: 1.4, eye: 1.6, back: 5.6 },
  { n: 'Giant mech', t: 'Six metres tall. It shoots exploding jelly, and lands with a mighty stomp.', max: 8.5, acc: 16, turn: 3, grip: 5, climb: 1.5, r: 1.15, tall: 5.4, g: 17, hop: 6, ram: 3, eye: 4.6, back: 11 },
];
const cars = new Map(); let G, me = 0, cool = 0, honk = 0, sayT = 0, rideT = 0, yawT = 0, was = '', hitT = 0, tip = {}, UP = new THREE.Vector3(0, 1, 0), v = new THREE.Vector3(), w = new THREE.Vector3();
const say = (...a) => { if (net.crew.size) sendCrew({ t: 'act', a: [17, ...a] }); }, act = (...a) => { if (net.crew.size) sendCrew({ t: 'act', a: [16, ...a] }); }, idOf = (h) => { for (const [id] of others) if (num(id) === h) return id; return null; };
export const driving = () => !!G?.P.car, seat = () => G?.P.car?.seat ?? -1, mine = () => cars.get(me);
// Is a vehicle allowed here? Not on the ghost ship, in the stadium or on board.
const where = () => { const { S, W } = G; return !S.out ? 'Vehicles need open ground. Go outside on a world first.' : W.loc === 'ghost' ? 'There is no room to drive on a ghost ship.' : onStage() ? 'No driving in the stadium.' : battling() || seeking() || sneaking() || onMission() ? 'Finish the game you are playing first.' : ''; };

export function setupVehicles(game) { G = game; G.driving = driving; G.racing = race.playing; G.busy = () => battling() || seeking() || sneaking() || onMission(); G.leaveCar = () => leave(true); race.setupRace(G, { cars, KINDS, num, spawn, sit, leave, call, mine, spin, say, dress, spotOn }); }

// ---------- making, parking and getting in
const solidsNear = (V, x, z, r) => { const a = V.at(x - r, z - r), l = new Set([a, V.at(x + r, z - r), V.at(x - r, z + r), V.at(x + r, z + r)]); return l; };
export function bump(V, x, y, z, K) { for (const l of solidsNear(V, x, z, K.r)) for (const c of l) if (c.on && x + K.r > c.x0 && x - K.r < c.x1 && z + K.r > c.z0 && z - K.r < c.z1 && y + K.tall > c.y0 && y + 0.55 < c.y1) { const px = clamp(x, c.x0, c.x1), pz = clamp(z, c.z0, c.z1); if (Math.hypot(px - x, pz - z) < K.r) return c; } return null; }
function floorAt(V, x, y, z, kind) { let f = V.height(x, z); if (V.LAVA !== undefined) f = Math.max(f, kind === 2 ? V.LAVA - 0.5 : V.LAVA + 0.2); else f = Math.max(f, kind === 2 ? V.WATER - 2.4 : kind ? V.WATER : V.WATER - 0.35); for (const c of V.at(x, z)) if (c.on && c.y1 <= y + 0.56 && c.y1 > f && x + 0.3 > c.x0 && x - 0.3 < c.x1 && z + 0.3 > c.z0 && z - 0.3 < c.z1) f = c.y1; return f; }
export function spawn(h, kind, x, y, z, yaw, tint) {
  scrap(h); const m = makeVehicle(kind, tint); G.people.add(m.g); const c = { h, kind, m, x, y, z, yaw, vx: 0, vy: 0, vz: 0, v: 0, turn: 0, steer: 0, ground: true, up: 0, energy: 1, turbo: 0, drift: 0, spin: 0, goo: 0, roll: 0, pitch: 0, bob: 0, step: 0, look: yaw, dip: 0, loc: G.W.loc, seen: 0, driven: false, fuel: 1 }; cars.set(h, c); return c;
}
function scrap(h) { const c = cars.get(h); if (!c) return; if (G.P.car?.c === c) leave(true); dropVehicle(c.m); cars.delete(h); }
export function dismiss() { if (!mine()) return; const c = mine(); burst(c.x, c.y + 1, c.z, '#8fe3ff', 26, { speed: 4, up: 3 }); scrap(me); act(-1, 0, 0, 0, 0, 0, 0); sfx.air(); }
// a clear, level place in front of you
function room(kind) { const { P } = G, V = G.world(), K = KINDS[kind]; for (const d of [4.2, 5.5, 7, 3]) for (const a of [0, 0.5, -0.5, 1.1, -1.1, 1.9, -1.9, 3.1]) { const x = P.pos.x - Math.sin(P.yaw + a) * d, z = P.pos.z - Math.cos(P.yaw + a) * d, y = floorAt(V, x, P.pos.y + 0.6, z, kind); if (V.inBounds(x, z) && Math.abs(y - P.pos.y) < 2.2 && !bump(V, x, y, z, { ...K, r: K.r + 0.35 })) return [x, y, z]; } return null; }
export function call(kind) {
  const { P, S } = G, no = where(); if (no) return G.toast(no); if (S.seat || P.fly || S.down) return G.toast('Not right now.'); if (P.car) leave(true); const at = room(kind); if (!at) return G.toast('There is no room for it here. Step into the open and try again.');
  const c = spawn(me, kind, ...at, P.yaw, SUITS[G.save.suit].c); burst(at[0], at[1] + 1, at[2], '#8fe3ff', 40, { speed: 5, up: 4 }); burst(at[0], at[1] + 0.2, at[2], '#ffffff', 16, { glow: false, speed: 5, up: 1, size: 0.4 }); sfx.arrive(); sit(c); mischief.count('called');
}
export function sit(c, place = 0) {
  const { P, S } = G; if (!c || S.down || P.fly) return; G.unflop(); G.setBoard(false); G.dance(false); G.stuff()?.drop(); P.car = { c, seat: place }; S.seat = null; P.yaw = c.yaw; P.pitch = -0.16; P.stun = 0; P.vel.set(0, 0, 0); if (place === 0) { c.driven = true; c.v = 0; c.fuel = 1; } else { say(2, c.h); rideT = 0; }
  sfx.clonk(1.4); document.body.classList.add('driving'); was = ''; if (!tip[c.kind] && place === 0) { tip[c.kind] = 1; const j = G.isTouch ? 'Jump' : 'Space', b = G.isTouch ? 'Sprint' : 'Shift'; G.toast([`${b} is turbo. Hold ${j} in a corner to drift.`, `${b} is turbo. Tap ${j} to leap, and hold it to glide.`, `Hold ${j} to fly up, then stomp down on things. ${G.isTouch ? 'Zap' : 'F'} fires jelly.`][c.kind]); }
}
export function leave(quiet) {
  const { P } = G, q = P.car; if (!q) return; const { c } = q, K = KINDS[c.kind]; P.car = null; document.body.classList.remove('driving'); audio.motor(0); G.$('carbar').hidden = true; if (q.seat === 0) { c.driven = false; c.v = 0; sayT = 0; } else say(3, 0);
  const V = G.S.out && G.world(); if (V) for (const [s, d] of [[-1, 0.9], [1, 0.9], [-1, 2], [1, 2], [0, 3], [0, -3]]) { const x = c.x + Math.cos(c.yaw) * s * (K.r + d) - Math.sin(c.yaw) * (s ? 0 : d), z = c.z - Math.sin(c.yaw) * s * (K.r + d) - Math.cos(c.yaw) * (s ? 0 : d); if (!V.inBounds(x, z) || G.hits(x, Math.max(c.y, V.height(x, z)), z)) continue; P.pos.set(x, Math.max(c.y, V.height(x, z)), z); break; }
  P.vel.set(0, quiet ? 0 : 3, 0); P.ground = false; P.face = P.yaw = c.yaw; P.pitch = 0; P.speed = 0; if (!quiet) sfx.clonk(1);
}
// what you could get into, for the label in the middle of the screen
export function offer(eye, dir) {
  const { P } = G; if (P.car) return race.playing() ? { label: () => 'Back onto the track', act: () => race.rescue() } : { label: () => 'Get out', act: () => leave() }; if (!G.S.out || G.S.seat || P.flop || P.fly || G.S.down) return null;
  for (const c of cars.values()) { if (c.loc !== G.W.loc || !c.m.g.visible) continue; const d = Math.hypot(c.x - P.pos.x, c.z - P.pos.z), K = KINDS[c.kind]; if (d > K.r + 2.3 || Math.abs(c.y - P.pos.y) > 3) continue; v.set(c.x, P.pos.y + 1.1, c.z).sub(eye).normalize(); if (d > 1.6 && v.x * dir.x + v.z * dir.z < 0.5) continue; const n = KINDS[c.kind].n.toLowerCase(), who = idOf(c.h);
    if (c.h === me) return { soft: true, label: () => `Get in the ${n}`, act: () => sit(c) }; if (c.h > 9973 || !who) continue; const o = others.get(who);
    if (c.driven) { if (taken(c)) continue; return { soft: true, label: () => `Ride with ${o.name}`, act: () => { if (!where()) sit(c, 1); } }; }
    return { soft: true, label: () => `Drive ${o.name}'s ${n}`, act: () => { const no = where(); if (no) return G.toast(no); say(1, c.h); const { kind, x, y, z, yaw } = c; scrap(c.h); sit(spawn(me, kind, x, y, z, yaw, SUITS[G.save.suit].c)); } }; }
  return null;
}
const taken = (c) => [...others.values()].some((o) => o.rides === c.h);

// ---------- driving. Called instead of walking
export function drive(dt, mx, mz, hold, press, run) {
  const { P, S } = G, { c, seat: place } = P.car, V = G.world(), K = KINDS[c.kind]; if (place) { const [x, y, z] = spotOn(c, 1); void y; P.pos.set(x, c.y, z); P.ground = true; P.speed = c.v; P.vel.set(c.vx, 0, c.vz); turnHead(dt, c); return; }
  c.turbo = Math.max(0, c.turbo - dt); c.goo = Math.max(0, c.goo - dt); if (race.frozen()) mx = mz = run = hold = press = 0; if (c.spin > 0) { c.spin -= dt; mx = mz = run = press = hold = 0; }
  if (c.kind === 2) mech(dt, c, K, V, mx, mz, hold, press, run); else wheels(dt, c, K, V, mx, mz, hold, press, run);
  P.pos.set(c.x, c.y, c.z); P.vel.set(c.vx, c.vy, c.vz); P.speed = Math.hypot(c.vx, c.vz); P.ground = c.ground; P.face = c.yaw; P.floor = c.floor; S.lowG = 0;
  if (c.vy <= 0 && c.y < V.height(c.x, c.z) + 1.2) for (const b of V.bouncers) if (b.on !== false && Math.hypot(b.x - c.x, b.z - c.z) < K.r + 1.4 && Math.abs(c.y - b.y) < 1.3) { c.vy = b.v * 1.05; c.ground = false; b.t = 1; sfx.boing(); }
  smash(c, K, V);
}
function turnHead(dt, c) { // the view swings round behind the vehicle, unless you are looking about
  const { P } = G; const moved = Math.abs(near(P.yaw - (P.yawWas ?? P.yaw))) > 0.0005; yawT = moved ? 1.1 : yawT - dt; const d = near(c.yaw - (c.yawWas ?? c.yaw)); c.yawWas = c.yaw; P.yaw += d; if (yawT <= 0 && Math.abs(c.v) > 2) P.yaw += near(c.yaw - P.yaw) * Math.min(1, dt * 3.2); P.yawWas = P.yaw;
}
function wheels(dt, c, K, V, mx, mz, hold, press, run) {
  const touch = G.isTouch, l = Math.hypot(mx, mz), gas = touch ? (l < 0.15 ? 0 : mz > 0.55 ? -Math.min(1, l) : Math.min(1, l * 1.15)) : clamp(-mz * 1.45, -1, 1), want = clamp(mx * (touch ? 1.15 : 1.45), -1, 1); c.steer += (want - c.steer) * Math.min(1, dt * (want ? 6 : 9));
  const quick = run && gas > 0 && c.energy > 0.02 && !c.empty; if (quick) { c.energy -= dt * 0.42; if (c.energy <= 0.02) c.empty = true; } else { c.energy = Math.min(1, c.energy + dt * 0.16); if (c.energy > 0.25) c.empty = false; } c.fast = quick || c.turbo > 0;
  const top = K.max * (c.turbo > 0 ? 1.45 : quick ? 1.28 : 1) * (c.goo > 0 ? 0.4 : 1) * race.pace(c), slipping = V.slip?.(c.x, c.y, c.z);
  // drifting: hold Jump while steering at speed
  const corner = Math.abs(want) > 0.35 && c.v > 8 && c.ground; if (c.kind === 0 && hold && (corner || (c.drift > 0 && c.v > 6))) { if (!c.drift) { c.side = Math.sign(want) || 1; sfx.thump(0.5); } c.drift = Math.min(2.4, c.drift + dt * (0.5 + Math.abs(want))); if (Math.random() < dt * 60) for (const s of [-1, 1]) { const [x, z] = side(c, s * 0.95, 1.2); burst(x, c.y + 0.12, z, c.drift > 1.5 ? '#ffb04a' : c.drift > 0.7 ? '#6fd8ff' : '#e8e0f8', 1, c.drift > 0.7 ? { speed: 2, up: 2, t: 0.35 } : { glow: false, speed: 1, up: 0.8, size: 0.4, t: 0.5 }); } }
  else if (c.drift > 0) { if (c.drift > 0.7) { c.turbo = Math.max(c.turbo, c.drift > 1.5 ? 1.5 : 0.8); sfx.jet(); mischief.count('drift'); mischief.score(c.drift > 1.5 ? 'Super drift' : 'Drift', Math.round(c.drift * 25)); } c.drift = 0; }
  const s = c.steer * (c.drift ? 1 : 1) + (c.drift ? c.side * 0.55 : 0); if (c.spin > 0) c.yaw += dt * 12; else c.yaw -= s * K.turn * dt * clamp(c.v / 7, -1, 1) * (c.drift ? 1.18 : 1) * (c.ground ? 1 : 0.55);
  const fx = -Math.sin(c.yaw), fz = -Math.cos(c.yaw); let f = c.vx * fx + c.vz * fz; const a = c.ground || c.kind ? 1 : 0.25; if (gas > 0) f += (top * gas > f ? K.acc * (c.fast ? 1.7 : 1) * a : -K.acc * 0.8 * a) * dt * (top * gas - f > 0 ? Math.min(1, (top * gas - f) / 4 + 0.15) : Math.min(1, (f - top * gas) / 3)); else if (gas < 0) f += (f > 0.5 ? -K.acc * 2.1 : Math.max(-K.acc, (-K.max * 0.4 - f) * 3)) * dt; else f *= Math.exp(-dt * (c.ground ? 0.75 : 0.15)); if (c.spin > 0) f *= Math.exp(-dt * 2.4);
  const lx = c.vx - (c.vx * fx + c.vz * fz) * fx, lz = c.vz - (c.vx * fx + c.vz * fz) * fz, k = Math.exp(-dt * (c.ground ? K.grip * (c.drift ? 0.3 : slipping ? 0.35 : 1) : 0.6)); c.vx = fx * f + lx * k; c.vz = fz * f + lz * k; c.v = f;
  if (press && c.ground && !(c.kind === 0 && corner)) { c.vy = K.hop + Math.max(0, Math.min(5, c.up)); c.ground = false; c.kind ? sfx.jet() : sfx.thump(0.5); } c.glide = c.kind === 1 && hold && !c.ground && c.vy < -1.6; roll(dt, c, K, V, c.glide);
  turnHead(dt, c); if (c.ground && Math.abs(f) > 5 && Math.random() < dt * (c.kind ? 26 : 34)) { const [x, z] = side(c, (Math.random() - 0.5) * 1.8, 1.4), wet = V.LAVA === undefined && c.y < V.WATER + 0.1; burst(x, c.y + 0.12, z, wet ? '#d4f6ff' : c.kind ? '#8fe3ff' : '#d8ccc0', wet ? 3 : 1, { glow: !!c.kind && !wet, speed: 1.6, up: wet ? 3 : 1.1, size: c.kind && !wet ? 0.12 : 0.42, t: 0.5 }); }
}
const side = (c, x, z) => [c.x + Math.cos(c.yaw) * x + Math.sin(c.yaw) * z, c.z - Math.sin(c.yaw) * x + Math.cos(c.yaw) * z];
function mech(dt, c, K, V, mx, mz, hold, press, run) {
  const { P } = G, s = Math.sin(P.yaw), q = Math.cos(P.yaw), top = K.max * (run ? 1.4 : 1) * (c.turbo > 0 ? 1.5 : 1) * (c.goo > 0 ? 0.4 : 1) * race.pace(c), tx = (mx * q + mz * s) * top, tz = (mz * q - mx * s) * top, k = 1 - Math.exp(-dt * (c.ground ? 5 : 1.6)); c.fast = run || c.turbo > 0; c.vx += (tx - c.vx) * k; c.vz += (tz - c.vz) * k; c.v = Math.hypot(c.vx, c.vz); if (c.spin > 0) c.yaw += dt * 9; else if (Math.hypot(mx, mz) > 0.15) c.yaw += clamp(near(Math.atan2(-c.vx, -c.vz) - c.yaw), -K.turn * dt, K.turn * dt); c.look = P.yaw; c.steer = 0;
  if (press && c.ground) { c.vy = K.hop; c.ground = false; c.peak = c.y; sfx.jet(); } c.jet = hold && !c.ground && c.fuel > 0; if (c.jet) { c.fuel -= dt * 0.62; c.vy = Math.min(8.5, c.vy + 32 * dt); if (Math.random() < dt * 50) { const [x, z] = side(c, Math.random() < 0.5 ? -0.44 : 0.44, 1.4); burst(x, c.y + 2, z, Math.random() < 0.5 ? '#8fe3ff' : '#ffffff', 1, { speed: 1, up: -7, g: 0, t: 0.4, size: 0.4 }); } if (Math.random() < dt * 7) sfx.jet(); } else if (c.ground) c.fuel = Math.min(1, c.fuel + dt * 0.8); c.energy = c.fuel;
  const air = !c.ground, high = (c.peak = c.ground ? c.y : Math.max(c.peak ?? c.y, c.y)); roll(dt, c, K, V); if (air && c.ground) { const drop = high - c.y; if (drop > 2.2) { stomp(c.x, c.y, c.z, drop > 6 ? 8 : 5.5, true); say(10, r2(c.x), r2(c.y), r2(c.z)); mischief.count('stomp'); } else { sfx.thump(1); G.S.shake = Math.max(G.S.shake, 0.2); } c.peak = c.y; }
}
export function stomp(x, y, z, R, by) { const { P } = G, d = Math.hypot(P.pos.x - x, P.pos.z - z); for (let i = 0; i < 26; i++) { const a = i / 26 * TAU; burst(x + Math.cos(a) * 1.8, y + 0.2, z + Math.sin(a) * 1.8, i % 2 ? '#ffffff' : '#ffd04a', 1, { glow: i % 2 === 0, speed: 1, up: 2, size: 0.5, t: 0.6 }); } sfx.boom(Math.max(0.1, 0.6 - d / 60)); G.S.shake = Math.max(G.S.shake, 0.7 * Math.max(0, 1 - d / 30)); if (!by) return; const st = G.stuff(); for (const p of st.all) { const dx = p.x - x, dz = p.z - z, e = Math.hypot(dx, dz) || 1; if (p.gone > 0 || e > R || Math.abs(p.y - y) > 3) continue; const f = (1 - e / R) * 13 + 5; st.knock(p, dx / e * f * p.K.m ** 0.5, (4 + f * 0.6) * p.K.m ** 0.5, dz / e * f * p.K.m ** 0.5, true); } for (const f of G.world().foes || []) if (!f.dead && Math.hypot(f.x - x, f.z - z) < R) G.hurtFoe(f, 4); }
// moving, bumping, hills, jumping and landing
function roll(dt, c, K, V, glide) {
  const go = Math.hypot(c.vx, c.vz) * dt, h0 = V.height(c.x, c.z), onland = c.y < h0 + 0.35, x0 = c.x, z0 = c.z, was = bump(V, x0, c.y, z0, K), crash = (s, nx, nz) => { if (s < 7 || hitT > 0) return; hitT = 0.4; sfx.bonk(); G.S.shake = Math.max(G.S.shake, Math.min(0.5, s * 0.022)); burst(c.x - nx * K.r, c.y + 0.8, c.z - nz * K.r, '#ffe08a', 10, { speed: 4, up: 3, t: 0.4 }); };
  const steep = (x, z) => { if (!V.inBounds(x, z)) return true; const h = V.height(x, z), d = Math.hypot(x - c.x, z - c.z); return onland ? h - h0 > d * K.climb + 0.02 : h > c.y + 0.6; };
  for (const [k, vk] of [['x', 'vx'], ['z', 'vz']]) { const to = c[k] + c[vk] * dt; if (k === 'x' ? steep(to, c.z) : steep(c.x, to)) { crash(Math.abs(c[vk]) * 0.7, 0, 0); c[vk] *= -0.05; } else c[k] = to; }
  // glance off solid things instead of stopping dead
  let hit = null; for (let i = 0; i < 4 && (hit = bump(V, c.x, c.y, c.z, K)); i++) {
    const px = clamp(c.x, hit.x0, hit.x1), pz = clamp(c.z, hit.z0, hit.z1); let nx = c.x - px, nz = c.z - pz, d = Math.hypot(nx, nz), out = K.r - d; if (d < 0.001) { const g = [[c.x - hit.x0, -1, 0], [hit.x1 - c.x, 1, 0], [c.z - hit.z0, 0, -1], [hit.z1 - c.z, 0, 1]].sort((a, b) => a[0] - b[0])[0]; nx = g[1]; nz = g[2]; out = g[0] + K.r; } else { nx /= d; nz /= d; }
    if (was && out > 0.5) break; c.x += nx * (out + 0.005); c.z += nz * (out + 0.005); const into = -(c.vx * nx + c.vz * nz); if (into > 0) { crash(into, nx, nz); const b = into > 8 ? 1.25 : 1; c.vx += nx * into * b; c.vz += nz * into * b; }
  }
  if (hit && !was) { c.x = x0; c.z = z0; c.vx *= -0.2; c.vz *= -0.2; }
  const f = (c.floor = floorAt(V, c.x, c.y, c.z, c.kind)); if (c.ground) { const rate = (f - c.y) / Math.max(dt, 0.004); if (c.v > 9 && c.kind < 2 && c.up > 2.2 && rate < c.up - 3.5) { c.vy = Math.min(12, c.up * 1.15); c.ground = false; } else if (f < c.y - 0.45 - go * 0.9) { c.vy = Math.min(0, c.up); c.ground = false; } else { c.y += (f - c.y) * Math.min(1, dt * (f > c.y ? 24 : 18)); c.up += (clamp(rate, -20, 20) - c.up) * Math.min(1, dt * 14); c.air = 0; c.vy = 0; } }
  if (!c.ground) { c.vy -= K.g * dt; if (glide) c.vy = Math.max(c.vy, -2.6); c.y += c.vy * dt; c.air = (c.air || 0) + dt; if (c.y <= f && c.vy <= 0) { c.y = f; c.dip = Math.min(0.3, -c.vy * 0.025); if (c.vy < -5) { sfx.land(); burst(c.x, f + 0.1, c.z, '#ffffff', 12, { glow: false, speed: 4, up: 1, size: 0.4, t: 0.5 }); G.S.shake = Math.max(G.S.shake, 0.15); } if (c.air > 1.1 && c.kind < 2 && c.driven && c.h === me) mischief.score('Big air', Math.round(c.air * 24)); mischief.best('carair', c.air); c.ground = true; c.up = 0; c.vy = 0; } } hitT -= dt;
}
// ramming things, creatures and each other
function smash(c, K, V) {
  const s = Math.hypot(c.vx, c.vz), st = G.stuff(); if (s > 1.5) for (const p of st.all) { if (p.gone > 0 || p.cool > 0) continue; const dx = p.x - c.x, dz = p.z - c.z, d = Math.hypot(dx, dz); if (d > K.r + p.K.r + 0.35 || p.y - p.K.r > c.y + K.tall || p.y + p.K.r < c.y) continue; const q = Math.max(0.6, p.K.m) ** 0.75; st.knock(p, (dx / (d || 1) * s * 0.7 + c.vx * 0.75) * q, (2 + s * 0.3) * q, (dz / (d || 1) * s * 0.7 + c.vz * 0.75) * q, true); if (p.K.m > 2) { c.vx *= 0.9; c.vz *= 0.9; } mischief.count('ram'); }
  if (s > 5) for (const f of V.foes || []) { if (f.dead || !f.g.visible || (f.ram ||= 0) > performance.now()) continue; if (Math.hypot(f.x - c.x, f.z - c.z) < K.r + 1 && Math.abs(f.y - c.y) < K.tall + 0.5) { f.ram = performance.now() + 700; G.hurtFoe(f, K.ram * Math.min(2, s / 9)); sfx.bonk(); G.S.shake = Math.max(G.S.shake, 0.25); mischief.score('Ram', 25); } }
  for (const o of [...cars.values(), ...race.robots()]) { if (o === c || o.loc !== c.loc) continue; const dx = c.x - o.x, dz = c.z - o.z, d = Math.hypot(dx, dz) || 0.01, R = K.r + KINDS[o.kind].r + 0.15; if (d > R || Math.abs(c.y - o.y) > 2.2) continue; const x = c.x + dx / d * (R - d), z = c.z + dz / d * (R - d); if (!bump(V, x, c.y, z, K) && V.inBounds(x, z)) { c.x = x; c.z = z; } const into = -(c.vx * dx + c.vz * dz) / d; if (into > 0) { c.vx += dx / d * into * 1.25; c.vz += dz / d * into * 1.25; if (into > 5 && hitT <= 0) { hitT = 0.4; sfx.thump(0.8); } } }
}
export function spin(c, t = 1.1) { if (c.spin > 0) return; c.spin = t; c.drift = 0; if (c.h === me) { G.S.shake = 0.4; sfx.yelp(); } }
// the Zap button: jelly from the mech, a horn from the rest
export function trigger() {
  const { P, S, dir, eye } = G, q = P.car; if (!q || cool > 0) return; if (race.use()) { cool = 0.35; return; } const { c } = q; if (q.seat || c.kind < 2 || race.playing()) { cool = 0.5; if (honk <= 0) { honk = 0.45; horn(c.kind, 1); say(11, c.kind); } return; }
  cool = 0.42; c.kick = 1; const g = 13, sp = 24, x = c.x + Math.cos(P.yaw) * 2 - Math.sin(P.yaw) * 1.7, z = c.z - Math.sin(P.yaw) * 2 - Math.cos(P.yaw) * 1.7, y = c.y + 3.5; w.copy(eye).addScaledVector(dir, 24); let best = 0.9; for (const f of G.world().foes || []) if (!f.dead && f.g.visible) { v.set(f.x, f.y + 1, f.z).sub(eye); const d = v.length(); if (d < 32 && v.dot(dir) / d > best) { best = v.dot(dir) / d; w.set(f.x, f.y + 0.6, f.z); } } const V = G.world(), gy = V.height(w.x, w.z); if (w.y < gy) { for (let i = 4; i < 24; i++) { v.copy(eye).addScaledVector(dir, i); if (v.y < V.height(v.x, v.z)) { w.copy(v); break; } } }
  v.set(w.x - x, w.y - y, w.z - z); const t = v.length() / sp; v.y += 0.5 * g * t * t; v.normalize(); shot(x, y, z, v, 1, true, 6); burst(x, y, z, '#ffffff', 10, { glow: false, speed: 2, up: 1, size: 0.4, t: 0.4 }); S.shake = Math.max(S.shake, 0.12); sendCrew({ t: 'act', a: [1, r2(x), r2(y), r2(z), r2(v.x), r2(v.y), r2(v.z), 25] });
}
const horn = (kind, g) => { if (kind === 2) return sfx.gong(); audio.note(kind ? 660 : 392, 0.1 * g); audio.note(kind ? 880 : 494, 0.1 * g); };

// ---------- friends' vehicles: [16, kind, x, y, z, yaw, steer, speed] and [17, what, ...]
export function hearCar(a, id) {
  const h = num(id), [, k, x, y, z, yaw, steer, sp] = a; let c = cars.get(h); if (k < 0) { if (c) scrap(h); return; } if (a.length < 8 || !KINDS[k % 4] || Math.hypot(x - 100, z) > 260 || Math.abs(y) > 200) return; const driven = k >= 4; if (!c || c.kind !== k % 4 || c.loc !== G.W.loc) { c = spawn(h, k % 4, x, y, z, yaw, SUITS[net.crew.get(id)?.suit || 0]?.c || '#ff6f52'); }
  c.driven = driven; c.to = { x, y, z, yaw, sp, t: 0 }; c.steer = clamp(steer % 10, -1, 1); c.fast = Math.abs(steer) >= 10; c.seen = 0;
}
export function hear(a, id, name, close) {
  const h = num(id), [, k, x, y, z] = a, o = others.get(id); if (k >= 20) return race.hear(a, id, name); if (!o || !close) return;
  if (k === 1 && x === me) { const c = mine(); if (c && !c.driven && !race.playing()) { scrap(me); act(-1, 0, 0, 0, 0, 0, 0); G.toast(`${name} is driving your ${KINDS[c.kind].n.toLowerCase()}!`); } } else if (k === 1 && cars.has(x) && !cars.get(x).driven) scrap(x);
  else if (k === 2) { if (x === me && o.rides !== me && mine()) { G.toast(`${name} is riding with you.`); mischief.count('passenger'); } o.rides = x; o.ridesT = 5; } else if (k === 3) o.rides = 0; else if (k === 10 && a.length > 4) stomp(x, y, z, 5, false); else if (k === 11 && Math.hypot(o.pos.x - G.P.pos.x, o.pos.z - G.P.pos.z) < 45) { horn(x, 0.5); } void h;
}

// ---------- every frame
export function spotOn(c, place) { const p = SEATS[c.kind][place]; w.set(...p); if (c.kind === 2) w.applyAxisAngle(UP, c.look - c.yaw); w.y += c.m.tilt.position.y; w.applyEuler(c.m.tilt.rotation).applyAxisAngle(UP, c.yaw); return [c.x + w.x, c.y + w.y, c.z + w.z]; }
export function dress(c, dt, T) {                       // wheels, lean, legs and flames
  const V = G.world(), m = c.m, K = KINDS[c.kind], sp = c.v; m.g.position.set(c.x, c.y, c.z); m.g.rotation.y = c.yaw; const f = (x, z) => { const [a, b] = side(c, x, z); return floorAt(V, a, c.y, b, c.kind); }; c.dip *= Math.exp(-dt * 7);
  if (c.kind < 2) { const flat = Math.abs(c.y - (c.floor ?? c.y)) < 0.6; let p = 0, r = 0; if (flat) { const F = f(0, -1.1), B = f(0, 1.1), L = f(-0.8, 0), R = f(0.8, 0); p = Math.atan2(F - B, 2.2); r = Math.atan2(R - L, 1.6); if (Math.abs(p) > 0.8) p = 0.8 * Math.sign(p); if (Math.abs(r) > 0.7) r = 0.7 * Math.sign(r); } else p = clamp((c.vy || 0) * 0.035, -0.4, 0.5);
    const lean = c.kind ? -c.steer * Math.min(1, Math.abs(sp) / 12) * 0.5 : c.steer * Math.min(1, Math.abs(sp) / 14) * 0.09, k = 1 - Math.exp(-dt * 9); c.pitch += (p + (c.fast ? 0.05 : 0) - c.pitch) * k; c.roll += (r + lean - c.roll) * k; m.tilt.rotation.x = c.pitch; m.tilt.rotation.z = c.roll; m.tilt.position.y = (c.kind ? 0.28 + Math.sin(T * 2.6 + c.h) * 0.045 : Math.abs(sp) > 3 ? Math.sin(T * 31) * 0.008 : 0) - c.dip; if (c.drift) m.tilt.rotation.y = -c.side * 0.3; else m.tilt.rotation.y *= Math.exp(-dt * 8); c.bob += sp * dt / 0.55; for (const [p2, w2, front] of m.wheels) { w2.rotation.x = -c.bob; if (front) p2.rotation.y = -c.steer * 0.5; } m.jets.forEach((j, i) => { j.visible = !!c.fast && c.driven; j.scale.set(1, 0.9 + Math.sin(T * 47 + i * 2) * 0.35, 1); }); return; }
  const go = Math.min(1, sp / 4), old = Math.floor(c.step / Math.PI), air = !c.ground && Math.abs(c.vy || 0) > 0.5; c.step += sp * dt * 0.98; c.look = c.h === me && G.P.car?.c === c && G.P.car.seat === 0 ? c.look : c.look + near(c.yaw - c.look) * Math.min(1, dt * 5); if (Math.floor(c.step / Math.PI) !== old && !air && sp > 1) { const d = Math.hypot(G.P.pos.x - c.x, G.P.pos.z - c.z); if (d < 34) { sfx.thump(0.7 * (1 - d / 36)); G.S.shake = Math.max(G.S.shake, 0.13 * (1 - d / 34)); } const s = Math.floor(c.step / Math.PI) % 2 ? 1 : -1, [x, z] = side(c, s * 0.7, -0.6); burst(x, c.y + 0.1, z, '#ffffff', 5, { glow: false, speed: 2, up: 0.8, size: 0.4, t: 0.5 }); }
  m.legs.forEach(([hip, knee], i) => { const q = c.step + i * Math.PI, sw = Math.sin(q) * 0.55 * go, lift = Math.max(0, Math.cos(q)) * go, a = air ? 0.55 : 0.16 + c.dip, k = Math.min(1, dt * 16); hip.rotation.x += (sw + lift * 0.35 + a * 0.5 - hip.rotation.x) * k; knee.rotation.x += (-lift * 0.95 - a - knee.rotation.x) * k; });
  m.top.rotation.y = near(c.look - c.yaw); m.top.position.y = 2.6 - Math.abs(Math.sin(c.step)) * 0.0 + Math.cos(c.step * 2) * 0.09 * go + Math.sin(T * 1.7) * 0.03 - c.dip * 1.6; m.tilt.rotation.z = Math.sin(c.step) * 0.045 * go; c.kick = Math.max(0, (c.kick || 0) - dt * 4); m.arms[0].rotation.x = -Math.sin(c.step) * 0.35 * go + Math.sin(T * 1.7) * 0.03; m.arms[1].rotation.x = 1.15 - (c.kick || 0) * 0.35; m.jets.forEach((j, i) => { j.visible = air && (c.jet || c.h !== me); j.scale.set(1.7, 1.6 + Math.sin(T * 47 + i * 2) * 0.5, 1.7); });
}
export function tickVehicles(dt, T) {
  me = num(myId); const { S, P, W } = G; cool -= dt; honk -= dt; const old = [...cars.keys()].find((h) => cars.get(h).own && h !== me); if (old !== undefined) { const c = cars.get(old); cars.delete(old); c.h = me; cars.set(me, c); }
  if (P.car && (!S.out || onStage() || S.down || P.fly || S.jump)) leave(true); const m = mine(); if (m) { m.own = true; if (m.loc !== W.loc) { scrap(me); act(-1, 0, 0, 0, 0, 0, 0); } }
  race.tick(dt, T); if (P.car && P.car.seat === 1 && (!cars.has(P.car.c.h) || !P.car.c.driven || !others.size)) { leave(); G.toast('The ride is over.'); }
  for (const c of [...cars.values()]) {
    if (c.h !== me) { c.seen += dt; if (c.seen > 8 || c.loc !== W.loc) { scrap(c.h); continue; } const t = c.to; if (t) { t.t += dt; const ahead = c.driven ? Math.min(0.35, t.t) : 0, x = t.x - Math.sin(t.yaw) * t.sp * ahead, z = t.z - Math.cos(t.yaw) * t.sp * ahead, k = 1 - Math.exp(-dt * 9); if (Math.hypot(x - c.x, z - c.z) > 14) { c.x = x; c.z = z; c.y = t.y; } const y0 = c.y; c.x += (x - c.x) * k; c.z += (z - c.z) * k; c.y += (t.y - c.y) * k; c.yaw += near(t.yaw - c.yaw) * k; c.v += (t.sp - c.v) * k; c.vx = -Math.sin(c.yaw) * c.v; c.vz = -Math.cos(c.yaw) * c.v; c.vy = (c.y - y0) / Math.max(dt, 0.004); if (S.out) { c.floor = floorAt(G.world(), c.x, c.y, c.z, c.kind); c.ground = c.y < c.floor + 0.4; } } }
    c.m.g.visible = S.out; if (!S.out) continue; if (c.h === me && !(P.car && P.car.c === c && P.car.seat === 0)) { c.v = c.vx = c.vz = 0; c.fast = false; c.steer *= Math.exp(-dt * 5); const f = floorAt(G.world(), c.x, c.y, c.z, c.kind); c.floor = f; if (c.y > f) { c.vy -= 13 * dt; c.y = Math.max(f, c.y + c.vy * dt); } c.ground = c.y <= f + 0.02; } dress(c, dt, T); shadow(c.x, Math.max(G.world().height(c.x, c.z), (c.floor ?? -99)), c.z, [1.9, 1.2, 2.2][c.kind], G.world().height);
  }
  // put everybody in their seats
  for (const o of others.values()) { if ((o.ridesT -= dt) < 0) o.rides = 0; } for (const [id, o] of others) { const h = num(id), own = cars.get(h), c = o.rides ? cars.get(o.rides) : own?.driven ? own : null; if (!c || !(o.flags & 2)) continue; const [x, y, z] = spotOn(c, o.rides ? 1 : 0); o.pos.set(x, y, z); o.av.group.rotation.y = c.kind === 2 && !o.rides ? c.look : c.yaw; }
  const q = P.car, bar = G.$('carbar'); if (!q) { audio.motor(0); if (m && S.out && (sayT -= dt) < 0) { sayT = 2.5; tellCar(m, 0); } return; } const { c, seat: at } = q, [x, y, z] = spotOn(c, at); G.avatar.group.position.set(x, y, z); G.avatar.group.rotation.set(0, c.kind === 2 && !at ? c.look : c.yaw, 0); audio.motor(c.kind + 1, Math.min(1.3, Math.abs(c.v) / KINDS[c.kind].max), c.fast);
  if (at) { if ((rideT -= dt) < 0) { rideT = 1.5; say(2, c.h); } } else if ((sayT -= dt) < 0) { sayT = 0.13; tellCar(c, 4); } if (S.mode === 'play' && G.firing()) trigger();
  bar.hidden = S.mode !== 'play'; const k = Math.round(c.energy * 40); if (was !== `${k}${c.empty}${at}`) { was = `${k}${c.empty}${at}`; bar.firstElementChild.textContent = at ? 'Passenger' : c.kind === 2 ? 'Jets' : 'Turbo'; bar.lastElementChild.firstElementChild.style.width = `${at ? 100 : k * 2.5}%`; bar.classList.toggle('low', !!c.empty); }
  void confetti;
}
const tellCar = (c, d) => act(c.kind + d, r2(c.x), r2(c.y), r2(c.z), r2(near(c.kind === 2 ? c.yaw : c.yaw)), r2(clamp(c.steer, -1, 1)) + (c.fast ? 10 * (c.steer < 0 ? -1 : 1) : 0), r2(c.v));
export const camera = () => { const q = G.P.car; if (!q) return null; const K = KINDS[q.c.kind]; return { eye: K.eye, back: K.back + (q.c.fast ? 0.8 : 0) }; };
export const gone = () => { for (const h of [...cars.keys()]) if (h !== me) scrap(h); };

// ---------- choosing one
export function openGarage(pick = mine()?.kind ?? 0) {
  if (G.build?.('list')) return;
  const { el, closePanel } = G; if (race.playing() || race.waiting()) return race.panel(); G.panel('Vehicles and races', (b) => { const row = el('div', '', 'pickrow'), say2 = el('p'); let kind = pick; const set = (i) => { kind = i; [...row.children].forEach((e, k) => e.classList.toggle('sel', k === i)); say2.textContent = KINDS[i].t; }; KINDS.forEach((k, i) => { const e = el('button', k.n); e.onclick = () => set(i); row.append(e); });
    const add = (t, f, cls = 'wide') => { const e = el('button', t, cls); e.onclick = () => { closePanel(); f(); }; b.append(e); }; b.append(row, say2); set(pick); const no = where(); add('Drive it', () => call(kind), 'main wide'); if (mine()) add('Send my vehicle away', dismiss); b.append(el('h3', 'Race'), el('p', 'Two laps through the arches. Grab spinning boxes for tricks.')); add('Race against robots', () => race.solo(kind)); if (net.crew.size) add(`Race everyone (${net.crew.size + 1})`, () => race.invite(kind), 'main wide'); if (no && !no.startsWith('Vehicles')) b.append(el('p', no, 'note')); }); G.$('panel').className = 'seek';
}
export const debug = () => ({ cars, spin, stomp, offer, race: race.debug() });
