// Hide and seek on the ship. Alone you play against robots. With a crew, or in a realm, one person seeks and everyone
// else hides. Ducking and keeping still puts a cardboard box over you, and lockers can be hidden in too.
import * as THREE from 'three';
import { busy as onMission } from './mission.js';
import { hides, botDoor } from './gremlin.js';
import { Lit } from './detail.js';
import { burst, confetti, polish, shadow } from './fx.js';
import { others } from './crew.js';
import { net, myId, sendCrew } from './net.js';
import { askCard, dropAsk } from './chat.js';
import { addDust } from './action.js';
import { makeBox } from './avatar.js';
import { FAKES } from './decks.js';
import * as mischief from './mischief.js';
import * as audio from './audio.js';
const { sfx } = audio, X0 = -33, Z0 = -33, CELL = 0.5, NX = 120, NZ = 164, HIDE = 25, SEEK = 180;
const num = (s) => { let h = 7; for (const c of s) h = (h * 31 + c.charCodeAt(0)) % 9973; return h; };
let me = 0, tipT = 0;
let G, g = null, grid = null, bots = [], scout = null, still = 0, boxes = [], pool = [], peek = [], dark = 0;

// ---------- where you can walk
const cell = (x, z) => Math.floor((x - X0) / CELL) + Math.floor((z - Z0) / CELL) * NX;
export const spot = (k) => [X0 + ((k % NX) + 0.5) * CELL, Z0 + (Math.floor(k / NX) + 0.5) * CELL];
function chart() {
  grid = new Uint8Array(NX * NZ); const doors = new Set(G.doors.map((d) => d.col)); for (const id in G.rooms) { if (id === 'den') continue; const r = G.rooms[id]; for (let k = cell(r.x0 + 0.1, r.z0 + 0.1), n = 0; n < Math.round((r.z1 - r.z0) / CELL); n++, k += NX) grid.fill(1, k, k + Math.round((r.x1 - r.x0) / CELL)); }
  const was = [...doors].map((c) => c.on); for (const c of doors) c.on = false; for (let k = 0; k < grid.length; k++) if (grid[k]) { const [x, z] = spot(k); if (G.hits(x, 0, z, 1.7)) grid[k] = 0; } [...doors].forEach((c, i) => { c.on = was[i]; });
  // keep only what can be reached from the corridor
  const seen = new Uint8Array(NX * NZ), q = [near(0, 0)]; seen[q[0]] = 1; for (let h = 0; h < q.length; h++) for (const d of [1, -1, NX, -NX]) { const k = q[h] + d; if (grid[k] && !seen[k]) { seen[k] = 1; q.push(k); } } grid = seen;
}
export const nearCell = (x, z) => { if (!grid) chart(); return near(x, z); }, open = (x, z) => { if (!grid) chart(); return !!grid[cell(x, z)]; };
function near(x, z) { const k = cell(x, z); if (grid[k]) return k; for (let r = 1; r < 8; r++) for (let i = -r; i <= r; i++) for (let j = -r; j <= r; j++) { const n = k + i + j * NX; if (Math.max(Math.abs(i), Math.abs(j)) === r && grid[n]) return n; } return k; }
export function path(ax, az, bx, bz) {
  const a = near(ax, az), b = near(bx, bz), from = new Int32Array(NX * NZ).fill(-1), q = [b]; from[b] = b; for (let h = 0; h < q.length && from[a] < 0; h++) for (const d of [1, -1, NX, -NX, NX + 1, NX - 1, -NX + 1, -NX - 1]) { const k = q[h] + d; if (!grid[k] || from[k] >= 0 || (Math.abs(d) !== 1 && Math.abs(d) !== NX && (!grid[q[h] + (d > 0 ? NX : -NX)] || !grid[k + (d > 0 ? -NX : NX)]))) continue; from[k] = q[h]; q.push(k); }
  if (from[a] < 0) return []; const o = []; for (let k = a; k !== b; k = from[k]) o.push(spot(k)); o.push(spot(b)); return o;
}
const O = new THREE.Vector3(), D = new THREE.Vector3();
export function clear(x, y, z, a, b, c) {               // is there anything solid between two points?
  O.set(x, y, z); D.set(a - x, b - y, c - z); for (const q of G.colliders) { if (!q.on) continue; let lo = 0.001, hi = 0.999; for (const [s, e, p, d] of [[q.x0, q.x1, x, D.x], [q.y0, q.y1, y, D.y], [q.z0, q.z1, z, D.z]]) { if (Math.abs(d) < 1e-6) { if (p < s || p > e) { hi = -1; break; } continue; } const u = (s - p) / d, v = (e - p) / d; lo = Math.max(lo, Math.min(u, v)); hi = Math.min(hi, Math.max(u, v)); } if (lo < hi) return false; } return true;
}
// good places to hide: tucked in, hard to see from far away, and spread over different rooms
function hidingPlaces(n, away) {
  const all = []; for (let t = 0; t < 700; t++) { const k = Math.floor(Math.random() * NX * NZ); if (!grid[k]) continue; const [x, z] = spot(k), r = Object.values(G.rooms).find((q) => q.contains(x, z)); if (!r || r.id === 'corridor' || Math.hypot(x - away.x, z - away.z) < 9 || G.doors.some((d) => Math.hypot(d.x - x, d.z - z) < 1.6)) continue; let open = 0; for (let i = 0; i < 12; i++) for (const d of [1.5, 3.5, 6]) if (clear(x, 0.5, z, x + Math.cos(i * 0.5236) * d, 0.9, z + Math.sin(i * 0.5236) * d)) open += 1; all.push({ x, z, room: r.id, s: open + Math.random() * 5 }); }
  all.sort((a, b) => a.s - b.s); const out = [], used = {}; for (const a of all) { if (out.length >= n) break; if ((used[a.room] || 0) >= 1 || out.some((o) => Math.hypot(o.x - a.x, o.z - a.z) < 5)) continue; used[a.room] = 1; out.push(a); } return out;
}

// ---------- robots
function robot(c, big) {
  const o = new THREE.Group(), L = (k) => polish(new Lit({ color: k })), B = (k) => new THREE.MeshBasicMaterial({ color: k, fog: false }), add = (geo, m, x, y, z) => { const q = new THREE.Mesh(geo, m); q.position.set(x, y, z); o.add(q); return q; }; add(new THREE.CylinderGeometry(0.2, 0.25, 0.36, 12), L(c), 0, 0.28, 0); add(new THREE.SphereGeometry(0.2, 14, 10), L('#f3f1ee'), 0, 0.56, 0); add(new THREE.SphereGeometry(0.16, 12, 8).scale(1, 0.7, 0.6), L('#241c4d'), 0, 0.57, -0.11); for (const s of [-1, 1]) { add(new THREE.SphereGeometry(0.035, 8, 6), B('#8ff5ff'), s * 0.06, 0.58, -0.205); add(new THREE.SphereGeometry(0.07, 8, 6), L('#34315a'), s * 0.13, 0.08, 0); } add(new THREE.CylinderGeometry(0.012, 0.012, 0.2, 5), L('#34315a'), 0, 0.83, 0); add(new THREE.SphereGeometry(0.04, 8, 6), B(c), 0, 0.94, 0);
  if (big) { o.scale.setScalar(1.75); const m = new THREE.MeshBasicMaterial({ color: '#ffe06a', transparent: true, opacity: 0.16, depthWrite: false, blending: THREE.AdditiveBlending, side: THREE.DoubleSide, fog: false }), beam = add(new THREE.ConeGeometry(1.15, 2.7, 18, 1, true).translate(0, -1.35, 0).rotateX(Math.PI / 2 - 0.16), m, 0, 0.6, -0.2); o.userData.beam = beam; } G.inside.add(o); return o;
}
const NAMES = ['Pip-Pop', 'Clank', 'Beeps', 'Toggle', 'Widget', 'Sprocket'], HUES = ['#ff6f7a', '#4d9bff', '#5dffa0', '#ffd04a', '#d79aff', '#ff9ac0'];
const task = (t) => { const e = G.$('task'); e.hidden = !t; if (t && e.textContent !== t) e.textContent = t; };
const left = (s) => `${Math.floor(Math.max(0, s) / 60)}:${String(Math.ceil(Math.max(0, s)) % 60).padStart(2, '0')}`;

// ---------- starting and stopping
export const playing = () => !!g;
export const freeSpot = (ids) => { if (!grid) chart(); for (let t = 0; t < 300; t++) { const k = Math.floor(Math.random() * NX * NZ); if (!grid[k] || !grid[k + 1] || !grid[k - 1] || !grid[k + NX] || !grid[k - NX]) continue; const [x, z] = spot(k); if (ids.some((id) => G.rooms[id]?.contains(x, z)) && !G.doors.some((d) => Math.hypot(d.x - x, d.z - z) < 1.8)) return [x, z]; } return null; };
export function openSeek() {
  if (onMission()) return G.toast(onMission());
  G.$('toast').hidden = true;
  const { S, el, closePanel } = G; if (S.out) return G.toast('Hide and seek is played on the ship.'); if (g) return G.panel('Hide and seek', (b) => { b.append(el('p', 'You are already playing.')); const q = el('button', 'Stop playing', 'wide'); q.onclick = () => { closePanel(); stop('You left the game.'); if (net.crew.size) sendCrew({ t: 'act', a: [10, 4, g?.round || 0] }); }; b.append(q); });
  G.panel('Hide and seek', (b) => { const go = (t, note, f, c) => { const q = el('button', t, `wide${c || ''}`); q.onclick = () => { closePanel(); f(); }; b.append(q, el('p', note, 'note')); };
    if (net.crew.size) go(`Play with everyone on the ship (${net.crew.size + 1})`, 'One of you seeks, picked at random. The others get 25 seconds to hide.', invite, ' main'); go('Find the robots', 'Five little robots hide around the ship. Find them all before the time runs out.', soloSeek, net.crew.size ? '' : ' main'); go('Hide from Scout', 'Scout the robot counts to 20, then comes looking. Stay hidden for a minute and a half.', soloHide);
    b.append(el('p', `${G.isTouch ? 'Tap Duck' : 'Press X'} to duck. Duck and keep still, and a cardboard box covers you. You can hide in lockers too.`)); }); G.$('panel').className = 'seek';
}
const ready = () => { const { S } = G; if (S.jump || S.leave) { G.toast('Wait until the ship has arrived.'); return false; } if (!grid) chart(); return true; };
function soloSeek() { if (!ready()) return; const at = hidingPlaces(5, G.P.pos); g = { mode: 'bots', t: 0, len: SEEK, seek: true, found: 0 }; bots = at.map((a, i) => { const o = robot(HUES[i]); o.position.set(a.x, 0, a.z); o.rotation.y = Math.random() * 6; return { o, ...a, name: NAMES[i], got: 0, t: 6 + Math.random() * 10 }; }); g.of = bots.length; sfx.beep(); G.toast('The robots are hidden. Listen for giggling, and look behind things!'); }
function soloHide() { if (!ready()) return; g = { mode: 'scout', t: -20, len: 90, hide: true }; const o = robot('#ff6f52', true); o.position.set(0, 0, -20.6); scout = { o, way: [], look: 0, see: 0, chase: 0, yaw: 0, mood: 0, step: 0 }; sfx.horn(); G.toast('Scout is counting to 20 on the Bridge. Go and hide!'); }
function invite() { if (!ready()) return; const round = 1 + Math.floor(Math.random() * 9000); g = { mode: 'wait', round, host: true, in: new Set([me]), t: 0 }; sendCrew({ t: 'act', a: [10, 0, round] }); sfx.beep(); G.toast('Asking everyone on the ship to play.'); }
function begin(round, seeker, all) {
  g = { mode: 'crew', round, t: -HIDE, len: SEEK, seekers: new Set([seeker]), players: new Set(all), out: new Set(), seek: seeker === me, hide: seeker !== me, first: seeker }; if (!grid) chart(); G.S.seat = null; const { P } = G; P.duck = false; if (g.seek) { P.pos.set(0, 0, -19.4); P.vel.set(0, 0, 0); P.yaw = P.face = 0; G.toast('You are the seeker! Count to 25 with your eyes shut.'); } else G.toast(`${nameOf(seeker)} is the seeker. You have 25 seconds to hide!`); sfx.horn();
}
const nameOf = (h) => (h === me ? 'You' : [...others].find(([id]) => num(id) === h)?.[1].name || 'Someone'), here = (h) => h === me || [...others].some(([id, o]) => num(id) === h && !(o.flags & 4));
export function stop(why) { if (!g) return; const m = g.mode; if (m !== 'wait') G.S.seat = G.S.seat?.locker ? null : G.S.seat; g = null; bots.forEach((b) => b.o.removeFromParent()); bots = []; scout?.o.removeFromParent(); scout = null; task(''); G.P.boxed = false; dark = 0; G.$('count').hidden = true; dropAsk('seek'); if (why) G.toast(why); }

// messages from the others: [10, what, round, ...]
export function hear(a, id, name) {
  const h = num(id), [, k, round, x] = a; if (!grid) chart(); if (k === 0) { if (g || G.S.out) return; const key = 'seek'; askCard({ key, title: 'Play hide and seek?', name, note: `${name} is starting a game on the ship.`, yes: () => { if (G.S.out || g) return; g = { mode: 'wait', round, in: new Set([h, me]), t: 0 }; sendCrew({ t: 'act', a: [10, 1, round] }); G.toast('You are in. It starts in a few seconds.'); }, no: () => {} }); setTimeout(() => dropAsk(key), 11000); peek[round] = new Set([h]); return; }
  if (k === 1) { (peek[round] ||= new Set()).add(h); if (g?.round === round) { g.in?.add(h); if (g.host) G.toast(`${name} is in!`); } return; }
  if (!g || g.round !== round) return; if (k === 2) { if (g.mode === 'wait' && g.in.has(h)) begin(round, x, [...new Set([...(peek[round] || []), ...g.in])]); return; } if (g.mode !== 'crew') return;
  if (k === 3 && g.seekers.has(h)) caught(x, h); else if (k === 4) { g.players.delete(h); g.seekers.delete(h); check(); }
}
function caught(h, by) {
  if (!g || g.seekers.has(h) || !g.players.has(h)) return; g.seekers.add(h); g.out.add(h); sfx.pop(); if (h === me) { g.hide = false; g.seek = true; g.found ||= 0; G.P.boxed = G.P.duck = false; if (G.S.seat?.locker) { G.P.pos.copy(G.S.seat.stand); G.S.seat = null; } G.S.shake = 0.3; sfx.wrong(); G.toast(`${nameOf(by)} found you after ${left(g.t)}! Now help find the others.`); } else if (by === me) { g.found = (g.found || 0) + 1; mischief.count('found'); addDust(3); G.toast(`You found ${nameOf(h)}! 3 stardust for you.`); } else G.toast(`${nameOf(by)} found ${nameOf(h)}!`); check();
}
function check() {
  if (g?.mode !== 'crew' || g.t < 0) return; const hid = [...g.players].filter((h) => !g.seekers.has(h) && here(h)); if (hid.length && g.t < g.len && [...g.seekers].some(here)) return; const won = g.hide && !g.seekers.has(me), first = g.first === me;
  if (won) { mischief.count('hidden'); addDust(10); sfx.win(); confetti(G.P.pos.x, 1.8, G.P.pos.z); stop('You were never found! You won 10 stardust.'); } else if (!hid.length) { if (first) addDust(5); sfx.win(); stop(first ? 'You found everyone! 5 more stardust.' : 'Everyone has been found. Good game!'); } else { sfx.horn(); stop(`Time is up! ${hid.map(nameOf).join(' and ')} stayed hidden.`); }
}
// what the seeker does to catch somebody
const tag = (h) => { sendCrew({ t: 'act', a: [10, 3, g.round, h] }); caught(h, me); };
function got(b) { b.got = 1; g.found++; mischief.count('found'); addDust(2); sfx.pick(); confetti(b.x, 1, b.z); if (g.found < g.of) G.toast(`You found ${b.name}! ${g.of - g.found} to go.`); else { const t = g.t; sfx.win(); addDust(8); const best = !G.save.best.seek || t < G.save.best.seek; if (best) G.save.best.seek = t; G.store(); setTimeout(() => stop(), 0); G.toast(`You found all five in ${left(t)}!${best ? ' A new best!' : ''} 8 more stardust.`); } }

export function setupSeek(game) {
  G = game; me = num(myId); const { thing, spots, S, P } = G; thing(spots.seek, () => (g ? 'Hide and seek' : 'Play hide and seek'), openSeek, { r: 2.6 }); for (const [x, z] of FAKES) { const b = makeBox(); b.position.set(x, 0, z); b.rotation.y = x * 3; G.inside.add(b); const c = { x0: x - 0.45, x1: x + 0.45, y0: 0, y1: 0.86, z0: z - 0.45, z1: z + 0.45, on: true }; G.colliders.push(c); boxes.push({ b, x, z, c, up: 0 }); }
  // looking under boxes, real ones and the ones with somebody inside
  boxes.forEach((q) => thing([q.x, 0.6, q.z], () => 'Look under the box', () => { q.up = 1; sfx.pfft(); mischief.count('boxes'); G.toast(['Nobody. Just a very small sock.', 'Empty. It smells of biscuits.', 'Nobody here. There is another, smaller box inside.', 'Nothing. The box looks a bit offended.'][Math.floor(Math.random() * 4)]); }, { r: 2.4, when: () => q.up <= 0 }));
  for (let i = 0; i < 8; i++) { const q = { id: '' }; pool.push(q); q.t = thing([0, -9, 0], () => 'Look under the box', () => { const h = num(q.id); if (g?.seek && g.t > 0 && g.players?.has(h)) tag(h); else G.toast('Somebody is in there! They look very comfortable.'); }, { r: 2.1, when: () => !!q.id }); }
  for (const h of spots.hideouts) thing([h.x + h.fx * 0.5, 1.45, h.z + h.fz * 0.5], () => (g?.seek ? 'Look in the locker' : 'Hide in the locker'), () => { const full = [...others].find(([, o]) => !(o.flags & 4) && Math.hypot(o.pos.x - h.x, o.pos.z - h.z) < 0.6); if (full) { const n = num(full[0]); if (g?.seek && g.t > 0 && g.players?.has(n)) return tag(n); return G.toast(`${full[1].name} is already in there!`); } if (g?.seek) { sfx.creak(); return G.toast('Empty. It was worth a look.'); } sfx.door(); P.duck = false; S.third = false; S.seat = { locker: h, eye: new THREE.Vector3(h.x + h.fx * 0.53, 1.72, h.z + h.fz * 0.53), stand: new THREE.Vector3(h.x + h.fx * 1.05, 0, h.z + h.fz * 1.05) }; P.pos.set(h.x, 0.47, h.z); P.vel.set(0, 0, 0); P.yaw = P.face = Math.atan2(-h.fx, -h.fz); P.pitch = 0; G.toast(G.isTouch ? 'Move to step out.' : 'Press W, A, S or D to step out.'); }, { r: 2.1 });
}

export function tickSeek(dt, T) {
  const { S, P } = G; const alive = !S.out && S.room;
  for (const q of boxes) { q.up = Math.max(0, q.up - dt * 0.6); const k = Math.sin(Math.min(1, q.up * 1.3) * Math.PI / 2); q.b.position.y = k * 0.5; q.b.rotation.x = k * 0.5; }
  // the box over you: duck, keep still
  const round = g && g.hide && g.mode !== 'wait'; still = P.duck && P.speed < 0.2 && !S.seat ? still + dt : 0; const box = !S.out && !!P.duck && still > (round ? 0.9 : 2.5) && !(g?.seek); if (box !== !!P.boxed) { P.boxed = box; sfx.pfft(); if (box && !G.save.tips.box) { G.save.tips.box = 1; G.toast('You are now a cardboard box. Nobody will ever know.'); } }
  G.$('slats').hidden = !S.seat?.locker;
  let i = 0; for (const [id, o] of others) { const hid = g?.mode === 'crew' && g.players.has(num(id)) && !g.seekers.has(num(id)); o.hidden = hid && g.t > -HIDE; o.tag.visible = !(o.hidden || (o.flags & 2048)); if (!S.out && !(o.flags & 4) && o.flags & 2048 && i < 8) { pool[i].id = id; pool[i++].t.p.set(o.pos.x, 0.6, o.pos.z); } } for (; i < 8; i++) pool[i].id = '';
  if (!S.out && S.mode === 'play' && !onMission() && !G.save.tips.decks && G.W.powered && (tipT += dt) > 5) { G.save.tips.decks = 1; G.store(); G.toast(`The ship has new rooms to explore, and hide and seek! ${G.isTouch ? 'Tap Map' : 'Press M for the map'} to find them.`); }
  if (!g) return; if (S.jump || (S.out && g.mode !== 'wait')) { if (g.mode === 'crew') sendCrew({ t: 'act', a: [10, 4, g.round] }); return stop('Hide and seek is over, because you left the ship.'); }
  g.t += dt; if (g.mode === 'wait') { task(`Hide and seek starts in ${Math.max(1, Math.ceil(12 - g.t))}`); if (g.host && g.t > 12) { const all = [...g.in].filter(here); if (all.length < 2) return stop('Nobody joined this time. You can still play with the robots.'); const s = all[Math.floor(Math.random() * all.length)]; sendCrew({ t: 'act', a: [10, 2, g.round, s] }); begin(g.round, s, all); } else if (g.t > 17) stop('The game did not start.'); return; }
  if (g.mode === 'bots') {
    task(`${left(g.len - g.t)}   ${g.found} of ${g.of} found`); for (const b of bots) { const d = Math.hypot(P.pos.x - b.x, P.pos.z - b.z); if (b.got) { b.got += dt; b.o.position.y = Math.abs(Math.sin(b.got * 9)) * 0.35; b.o.rotation.y += dt * 7; if (b.got > 3) b.o.visible = false; continue; } b.o.position.y = Math.abs(Math.sin(T * 3 + b.x)) * 0.02; shadow(b.x, 0, b.z, 0.35); if ((b.t -= dt) < 0) { b.t = 7 + Math.random() * 9 - Math.min(5, g.t / 30); if (d < 16) { audio.giggle(Math.max(0.12, 1 - d / 16)); b.o.rotation.y += 0.6; } } const e = P.pos.y + (P.duck ? 0.8 : 1.5); if (d < 2.3 && (clear(P.pos.x, e, P.pos.z, b.x, 0.6, b.z) || clear(P.pos.x, e, P.pos.z, b.x, 0.95, b.z))) got(b); if (!g) return; } if (g.t > g.len) { sfx.wrong(); const l = bots.find((b) => !b.got); stop(`Time is up. You found ${g.found} of ${g.of}. ${l.name} was in the ${G.rooms[l.room].name}.`); } return;
  }
  if (g.mode === 'scout') return tickScout(dt, T);
  // with a crew
  if (g.t < 0) { task(g.seek ? '' : `Hide!   ${Math.ceil(-g.t)}`); const c = G.$('count'); c.hidden = !g.seek; if (g.seek) { P.stun = 0.1; P.vel.set(0, 0, 0); c.textContent = Math.ceil(-g.t); } if (Math.ceil(-g.t) !== g.beep) { g.beep = Math.ceil(-g.t); if (g.beep <= 5) sfx.click(); } return; }
  if (!g.go) { g.go = true; G.$('count').hidden = true; sfx.horn(); G.toast(g.seek ? 'Ready or not, here you come!' : 'The seeker is coming!'); } const hid = [...g.players].filter((h) => !g.seekers.has(h) && here(h)); task(`${left(g.len - g.t)}   ${hid.length} hiding`);
  if (g.seek) for (const [id, o] of others) { const h = num(id); if (!g.players.has(h) || g.seekers.has(h) || o.flags & 4 || o.flags & 2048 || !o.init) continue; const d = Math.hypot(o.pos.x - P.pos.x, o.pos.y - P.pos.y, o.pos.z - P.pos.z), low = o.flags & 1024; if (d < 2.1 && clear(P.pos.x, P.pos.y + 1.4, P.pos.z, o.pos.x, o.pos.y + (low ? 0.7 : 1.3), o.pos.z)) { tag(h); if (!g) return; } }
  check(); void alive;
}

// ---------- Scout: wanders from room to room, chases what it can see, and gets bored enough to open lockers
function tickScout(dt, T) {
  const { P, S } = G, s = scout, o = s.o, p = o.position; if (g.t < 0) { task(`Hide!   ${Math.ceil(-g.t)}`); o.rotation.y = Math.PI * 0 + Math.sin(T * 2) * 0.1; if (Math.ceil(-g.t) !== g.beep) { g.beep = Math.ceil(-g.t); if (g.beep <= 5) sfx.click(); } return; }
  if (!g.go) { g.go = true; sfx.horn(); G.toast('Scout: "Ready or not, here I come!"'); } task(`${left(g.len - g.t)}   Stay hidden`); const d = Math.hypot(P.pos.x - p.x, P.pos.z - p.z), inside = S.seat?.locker, ey = P.pos.y + (P.duck ? 0.7 : 1.4), ang = Math.atan2(-(P.pos.x - p.x), -(P.pos.z - p.z)), off = Math.abs(Math.atan2(Math.sin(ang - o.rotation.y), Math.cos(ang - o.rotation.y)));
  const sees = !inside && d < (P.boxed ? 1.3 : P.duck ? 7 : 11) && (off < 0.85 || d < 1.6) && clear(p.x, 1.3, p.z, P.pos.x, ey, P.pos.z); if (sees) { s.see += dt * (d < 4 ? 3 : 1.5); s.last = [P.pos.x, P.pos.z]; } else s.see = Math.max(0, s.see - dt * 0.7);
  if (s.see > 0.7 && s.chase <= 0) { s.chase = 1; s.way = []; sfx.chirp?.(); G.toast('Scout has seen you. Run!'); } if (s.chase > 0) { if (sees) { s.chase = 4; if ((s.re = (s.re || 0) - dt) < 0) { s.re = 0.4; s.way = path(p.x, p.z, P.pos.x, P.pos.z).slice(1); } } else if ((s.chase -= dt) <= 0) { s.way = []; G.toast('Scout has lost you. Keep still...'); } else if (!s.way.length && s.last) { s.way = path(p.x, p.z, ...s.last).slice(1); s.last = null; } }
  o.userData.beam.material.color.set(s.chase > 0 ? '#ff5a4a' : '#ffe06a'); if (d < 1.15 && !inside && (sees || s.chase > 0) && clear(p.x, 1.1, p.z, P.pos.x, ey, P.pos.z)) return lose();
  if (s.look > 0) { s.look -= dt; o.rotation.y = s.yaw + Math.sin((2 - s.look) * 2.6) * 1.3; if (s.open && s.look < 1) { const h = s.open; s.open = null; sfx.creak(); if (inside === h) return lose(); } return; }
  if (!s.way.length) { const list = G.spots.hideouts, r = Math.random(); let to; if (s.arrived) { s.arrived = false; s.look = 2; s.yaw = o.rotation.y; return; } if (r < 0.3) { const h = list[Math.floor(Math.random() * list.length)]; to = [h.x + h.fx, h.z + h.fz]; s.want = h; } else { const rs = Object.values(G.rooms).filter((q) => q.id !== 'den').sort((a, b) => Math.hypot((a.x0 + a.x1) / 2 - p.x, (a.z0 + a.z1) / 2 - p.z) - Math.hypot((b.x0 + b.x1) / 2 - p.x, (b.z0 + b.z1) / 2 - p.z)), warm = r > 0.8 && G.roomAt(), q = warm || rs[Math.floor(Math.random() * 9)]; to = [q.x0 + 1 + Math.random() * (q.x1 - q.x0 - 2), q.z0 + 1 + Math.random() * (q.z1 - q.z0 - 2)]; s.want = null; } s.way = path(p.x, p.z, ...to).slice(1); return; }
  const [x, z] = s.way[0], a = Math.atan2(-(x - p.x), -(z - p.z)), v = (s.chase > 0 ? 4.5 : 3.1) * dt, k = Math.hypot(x - p.x, z - p.z); const turn = Math.atan2(Math.sin(a - o.rotation.y), Math.cos(a - o.rotation.y)); o.rotation.y += turn * Math.min(1, dt * 9); if (k <= v) { p.x = x; p.z = z; s.way.shift(); if (!s.way.length && s.chase <= 0) { s.arrived = true; if (s.want) { s.open = s.want; s.look = 2; s.yaw = Math.atan2(s.want.fx, s.want.fz); s.arrived = false; s.want = null; } } } else { p.x += ((x - p.x) / k) * v; p.z += ((z - p.z) / k) * v; } p.y = Math.abs(Math.sin(T * 9)) * 0.05; shadow(p.x, 0, p.z, 0.6); if ((s.step -= dt) < 0) { s.step = s.chase > 0 ? 0.28 : 0.42; if (d < 14) audio.patter(1 - d / 14); }
  if (g.t > g.len) { mischief.count('hidden'); addDust(12); sfx.win(); confetti(P.pos.x, P.pos.y + 1.6, P.pos.z); stop('Scout gives up! You stayed hidden and won 12 stardust.'); }
}
function lose() { const t = g.t; sfx.wrong(); G.S.shake = 0.4; const dust = Math.floor(t / 15); if (dust) addDust(dust); if (G.S.seat?.locker) { G.P.pos.copy(G.S.seat.stand); G.S.seat = null; } stop(`Scout found you after ${left(t)}.${dust ? ` You won ${dust} stardust for trying.` : ' Try ducking behind something.'}`); burst(G.P.pos.x, 1.4, G.P.pos.z, '#ffe06a', 16, { speed: 3 }); }
// while a round is on, the map does not give anyone away
export const secret = (id) => hides() || g?.mode === 'crew' && !!others.get(id)?.hidden;
export const doorNear = (d) => botDoor(d) || !!scout && Math.hypot(scout.o.position.x - d.x, scout.o.position.z - d.z) < 1.7;
export const debug = () => ({ g, bots, scout, grid, path, hidingPlaces, near, spot, hear, NX, num });
