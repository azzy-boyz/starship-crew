// Crew missions, played on the ship out in open space. One person flies, others shoot from the turrets, and the rest put out
// fires and mend things on board. Robots take the jobs nobody has. The ship never really moves: everything outside comes
// towards it, and flying slides all of that up, down and sideways.
//
// Everyone works out the same rocks and pirates from one number, so little has to be sent. The pilot's game decides what
// hits the ship, the gunner's game what they hit, and the player with the lowest number keeps the clock and starts trouble.
import * as THREE from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { ball, box, cone, cyl, detail, Lit } from './detail.js';
import { polish, burst, confetti } from './fx.js';
import { paint } from './land.js';
import { others } from './crew.js';
import { net, myId, sendCrew } from './net.js';
import { askCard, dropAsk } from './chat.js';
import { addDust } from './action.js';
import { freeSpot, playing as seeking } from './seek.js';
import { playing as sneaking } from './gremlin.js';
import * as mischief from './mischief.js';
import * as audio from './audio.js';

const { sfx } = audio, TAU = Math.PI * 2, clamp = (v, a, b) => Math.max(a, Math.min(b, v)), pick = (a) => a[Math.floor(Math.random() * a.length)];
const num = (s) => { let h = 7; for (const c of s) h = (h * 31 + c.charCodeAt(0)) % 9973; return h; };
const V = 105, FAR = 900, WX = 125, WY = 62, FIRM = 100;       // speed of what comes at you, how far away it appears, how far you can fly to each side, hull
const FIX = 0, FLY = 1, GUN = 2, GUN2 = 3, JOB = ['Fix', 'Fly', 'Shoot', 'Shoot'];
export const MISSIONS = [
  ['The Long Belt', 'Fly through the thickest asteroid belt anyone has ever found. Star rings on the way fix the hull.', 95, 'Reach the other side of the asteroid belt'],
  ['Rescue Run', 'A cruise ship broke down in a minefield. Scoop up at least 6 escape pods.', 100, 'Fly into the escape pods. Shoot the mines'],
  ['Pirate Ambush', 'Three waves of pirates, and then their enormous flagship, the Grumpy Kraken.', 0, 'Shoot down the pirates'],
  ['Deep Space', 'Everything at once, and it never stops. How far can your crew get?', 0, 'Get as far as you can'],
];
let G, me = 0, g = null, out = null, pools = null, spare = null, faults = [], kit = [], cool = 0, sent = 0, cockpit = false, ringing = {}, jobEls = [], markEls = [], flash = 0;

// ---------- what is coming: the same list on every device
function plan(kind, seed) {
  let s = seed * 7919 + 13, id = 0; const R = () => ((s = (s * 16807) % 2147483647) / 2147483647), all = [], len = MISSIONS[kind][2];
  const add = (type, t, x, y, r, o = {}) => all.push({ id: id++, type, t, x, y, r, spin: R() * 9, hp: 1, ...o });
  const rock = (t, x, y, r = 5 + R() * R() * 17) => add('rock', t, x, y, r, { hp: Math.ceil(r / 3.5) }), at = (k) => (R() * 2 - 1) * k;
  const field = (a, b, per) => { for (let t = a; t < b; t += (0.6 + R() * 0.8) / per(t)) rock(t, at(WX + 25), at(WY + 20)); };
  // a wall of rocks with one gap to find
  const wall = (t) => { const gx = at(WX - 30), gy = at(WY - 15); for (let x = -150; x <= 150; x += 25) for (let y = -80; y <= 80; y += 25) if (Math.hypot((x - gx) / 1.5, y - gy) > 34 && R() < 0.8) rock(t + at(0.12), x + at(6), y + at(6), 8 + R() * 7); add('ring', t + 0.05, gx, gy, 12); };
  const trail = (t, n) => { let x = at(80), y = at(35); for (let i = 0; i < n; i++) { add('ring', t + i * 0.8, x, y, 9); x = clamp(x + at(34), -WX + 12, WX - 12); y = clamp(y + at(22), -WY + 8, WY - 8); } };
  const pirate = (t, i = 0) => add('pirate', t, 0, 0, 8, { hp: 5, p: R() * TAU, w: 0.35 + R() * 0.3, gap: 2.6 + R() * 1.6, side: i % 2 ? -1 : 1 }), mine = (t) => add('mine', t, at(WX), at(WY), 5, { hp: 2 });
  if (kind === 0) { field(7, len - 4, (t) => 1.2 + t / 40); [24, 45, 66, 86].forEach(wall); [12, 33, 54, 75].forEach((t) => trail(t, 5)); }
  if (kind === 1) { field(8, len - 4, () => 0.9); for (let i = 0; i < 11; i++) add('pod', 10 + i * 7.8 + at(1.5), at(WX - 25), at(WY - 12), 6); for (let t = 9; t < len - 4; t += 0.75 + R() * 0.7) mine(t); [38, 72].forEach((t) => pirate(t)); trail(50, 4); }
  if (kind === 2) { [[4, 2], [30, 3], [60, 4]].forEach(([t, n]) => { for (let i = 0; i < n; i++) pirate(t + i * 1.6, i); }); field(12, 86, () => 0.7); trail(24, 4); trail(54, 4); trail(82, 4); add('boss', 92, 0, 0, 40, { hp: 1e6, p: 0, gap: 3.2 }); for (let i = 0; i < 3; i++) add('core', 92, [-26, 0, 26][i], [6, -9, 6][i], 7, { hp: 14 }); }
  if (kind === 3) for (let k = 0; k < 30; k++) { const a = 6 + k * 30, hard = 1 + k * 0.32; field(a, a + 28, () => hard); trail(a + 6, 4); if (k) wall(a + 20); for (let i = 0; i < Math.min(5, k); i++) pirate(a + 3 + i * 3, i); if (k > 1) for (let i = 0; i < k * 3; i++) mine(a + R() * 28); if (k > 0) add('pod', a + 14 + R() * 5, at(80), at(40), 6); }
  return all.sort((a, b) => a.t - b.t || a.id - b.id);
}
// where something is, measured from the ship. Pirates and their flagship keep up with it.
const at = new THREE.Vector3(), tmp = new THREE.Vector3(), tmp2 = new THREE.Vector3(), bossAt = new THREE.Vector3();
function where(i, t, v = at) {
  const L = t - i.t;
  if (i.type === 'pirate') { const k = clamp(L / 3.5, 0, 1), e = 1 - (1 - k) ** 3, off = L > 45 ? (L - 45) ** 2 * 6 : 0; return v.set(Math.sin(L * i.w + i.p) * 82 - g.vx * 0.35, i.side * (13 + Math.cos(L * i.w * 1.3 + i.p) * 22) + 6 - g.vy * 0.3 + off * i.side, -FAR + (FAR - 150 - Math.sin(L * 0.45 + i.p) * 70) * e); }
  if (i.type === 'boss') { const e = 1 - (1 - clamp(L / 6, 0, 1)) ** 3; return v.set(Math.sin(L * 0.3) * 60 - g.vx * 0.4, 18 + Math.sin(L * 0.47) * 16 - g.vy * 0.35, -1500 + 1265 * e); }
  if (i.type === 'core') { const b = g.boss; where(b, t, v); const a = Math.sin(L * 0.3) * 0.15; return v.set(v.x + i.x * Math.cos(a), v.y + i.y, v.z + 30 + i.x * Math.sin(a)); }
  return v.set(i.x - g.px + (i.type === 'mine' ? Math.sin(t + i.spin) * 6 : 0), i.y - g.py + (i.type === 'mine' ? Math.cos(t * 0.8 + i.spin) * 5 : 0), (t - i.t) * V);
}
const alive = (i) => !g.dead.has(i.id), foe = (i) => i.type === 'pirate' || i.type === 'core', target = (i) => foe(i) || i.type === 'rock' || i.type === 'mine';

// ---------- the crew: who does what
const crewOn = () => [me, ...[...others].filter(([id, o]) => g.crew.has(num(id)) && !(o.flags & 4)).map(([id]) => num(id))].sort((a, b) => a - b);
const nameOf = (h) => (h === me ? 'You' : [...others].find(([id]) => num(id) === h)?.[1].name || 'Someone');
const hold = (j) => crewOn().find((h) => g.jobs.get(h) === j), host = () => crewOn()[0] === me, captain = () => { const p = hold(FLY); return p === undefined ? host() : p === me; };
const say = (...a) => { if (net.crew.size) sendCrew({ t: 'act', a: [11, ...a] }); };
const SEAT = { [FLY]: [[-3.2, 1.35, -28.9], [-3.2, 0, -28.0]], [GUN]: [[3.2, 1.35, -28.9], [3.2, 0, -28.0]], [GUN2]: [[0, 1.55, -21.9], [0, 0.22, -23.0]] };
function take(j, quiet) {
  if (!g) return; if (j === GUN && hold(GUN) !== undefined && hold(GUN) !== me && hold(GUN2) === undefined) j = GUN2; const h = hold(j); if (j && h !== undefined && h !== me) { sfx.wrong(); return G.toast(`${nameOf(h)} is already doing that job.`); }
  const { S, P } = G, was = g.jobs.get(me); g.jobs.set(me, j); say(4, g.round, j); P.vel.set(0, 0, 0); P.duck = false; S.third = false; cockpit = false;
  if (j) { const [e, s] = SEAT[j]; S.seat = { hold: true, eye: new THREE.Vector3(...e), stand: new THREE.Vector3(...s) }; P.pos.set(e[0], e[1] - 1.25, e[2]); P.yaw = P.face = 0; P.pitch = 0; } else if (S.seat || was === undefined) { S.seat = null; P.pos.set(0, 0, -13); P.yaw = P.face = Math.PI; P.pitch = 0; }
  if (!quiet) sfx.click(); if (was !== j) G.toast(j === FLY ? (G.isTouch ? 'You are flying! Use the stick to steer, and tap Roll to dodge.' : 'You are flying! Steer with W A S D, and press Space to roll out of the way.') : j ? (G.isTouch ? 'You are on the turret! Drag to aim, and hold Zap.' : 'You are on the turret! Aim with the mouse and hold the button.') : 'You are the engineer! Run to the orange markers and fix what is broken.'); G.objective(); buttons();
}

// ---------- starting and stopping
export const active = () => !!g, busy = () => (g ? 'Finish the mission first.' : sneaking() ? 'Finish the imposter game first.' : '');
const ready = () => { const { S, W } = G; const no = g ? 'You are already on a mission.' : !W.powered ? 'The ship needs power first. Put the three power cells in the reactor.' : S.jump ? 'Wait until the ship has arrived.' : seeking() ? 'Finish hide and seek first.' : sneaking() ? 'Finish the imposter game first.' : ''; if (no) G.toast(no); return !no; };
const stars = (n) => '★'.repeat(n) + '☆'.repeat(3 - n);
export function openMissions() {
  const { el, closePanel, W, S, save } = G; G.panel('Crew missions', (b) => {
    if (g) { b.append(el('p', 'You are on a mission right now.')); const q = el('button', 'Leave the mission', 'wide'); q.onclick = () => { closePanel(); quit(); }; return b.append(q); }
    if (W.loc !== 'space' || S.out) { b.append(el('p', 'Missions happen out in open space. Fly there first, then pick one.')); const q = el('button', 'Fly to open space', 'main wide'); q.onclick = () => { closePanel(); G.askJump('space'); }; return b.append(q); }
    b.append(el('p', net.crew.size ? `Everyone on the ship (${net.crew.size + 1}) gets asked to join. One flies, one or two shoot, and the rest fix the ship.` : 'Fly, shoot or fix the ship. Robots do the other jobs, and you can swap whenever you like. It is even better with friends on board!'));
    MISSIONS.forEach(([name, what], i) => { const q = el('button', '', 'mission'), top = el('b', name), best = save.best[`m${i}`]; const s = el('span', i === 3 ? (best ? `Best: ${best} km` : '') : best ? stars(best) : '☆☆☆'); q.append(top, s, el('em', what)); q.onclick = () => { closePanel(); launch(i); }; b.append(q); });
  }); G.$('panel').className = 'seek missions';
}
function launch(kind) {
  if (!ready()) return; const round = 1 + Math.floor(Math.random() * 9000); if (!net.crew.size) return begin(kind, round, new Set([me]));
  spare = { kind, round, crew: new Set([me]), t: 0, mine: true }; say(0, round, kind); sfx.horn(); G.toast(`Asking everyone to join ${MISSIONS[kind][0]}.`);
}
function begin(kind, round, crew, late) {
  spare = null; dropAsk('mission'); G.$('task').hidden = true; dropAsk('mission9'); const { S, P } = G; if (S.out) return; build(); const all = plan(kind, round);
  g = { kind, round, crew, t: late ?? -4, hull: FIRM, shield: 0, score: 0, px: 0, py: 0, vx: 0, vy: 0, roll: 0, rollT: 0, side: 1, hits: 0, all, boss: all.find((i) => i.type === 'boss'), dead: new Set(), hp: new Map(all.map((i) => [i.id, i.hp])), jobs: new Map(), shots: new Map(), lo: 0, bolts: [], owe: new Map(), next: 9, snap: 0, robot: 0, mend: 0, charge: 0, felled: 0, pods: 0, fixed: 0, was: S.third };
  const order = [...crew].sort((a, b) => a - b); if (order.length === 1) g.jobs.set(me, undefined); order.forEach((h, i) => { if (h !== me) g.jobs.set(h, [FLY, GUN, FIX, GUN2][i] ?? FIX); }); g.jobs.delete(me);
  P.pitch = 0; G.setBoard(false); G.dance(false); out.visible = true; for (const f of faults) f.on = false; take(late === undefined ? [FLY, GUN, FIX, GUN2][order.indexOf(me)] ?? FIX : hold(FLY) === undefined ? FLY : hold(GUN) === undefined ? GUN : FIX, true);
  G.$('mission').hidden = false; document.body.classList.add('onmission'); sfx.horn(); audio.engine(0.9); G.objective(); mischief.count('missions');
}
function quit() { say(10, g.round); finish(null, 'You left the mission.'); }
function finish(win, why) {
  if (!g) return; const { S, P, save } = G, d = g, j = g.jobs.get(me), km = Math.round(d.t * 0.4 * 10) / 10; g = null; out.visible = false; G.inside.visible = true; G.hull.visible = false; G.hull.rotation.set(0, 0, 0); G.hull.position.set(0, 0, 0); faults.forEach((f) => { f.on = false; }); kit.forEach((k) => k.hide()); G.$('mission').hidden = true; document.body.classList.remove('onmission', 'm-fly', 'm-gun'); marks([]); jumpName('Jump'); audio.engine(0.42); S.third = false;
  if (j) { P.pos.set(...SEAT[j][1]); S.seat = null; P.yaw = P.face = 0; P.pitch = 0; } G.cam.near = 0.05; G.cam.updateProjectionMatrix(); G.objective(); if (win === null) { if (why) G.toast(why); return; }
  const n = d.kind === 3 ? 0 : !win ? 0 : 1 + (d.hull > 45 ? 1 : 0) + (d.hull > 75 || (d.kind === 1 && d.pods >= 10) ? 1 : 0), pals = d.crew.size > 1, dust = Math.round((d.kind === 3 ? Math.min(70, km * 1.1) : win ? 14 + n * 9 : Math.min(10, Math.max(0, d.t) / 12)) * (pals ? 1.5 : 1)); addDust(dust);
  const k = `m${d.kind}`, mark = d.kind === 3 ? km : n, top = mark > (save.best[k] || 0); if (top) save.best[k] = mark; if (win) mischief.count('missionwin'); if (win && pals) mischief.count('missionpals'); if (n === 3) mischief.count('mission3'); G.store(); win || (d.kind === 3 && top) ? sfx.win() : sfx.wrong();
  setTimeout(() => { if (g || S.mode !== 'play') return; G.panel(d.kind === 3 ? `You got ${km} km` : win ? 'Mission complete!' : 'So close!', (b) => { const { el } = G; if (d.kind !== 3) b.append(el('p', stars(n), 'bigstars')); b.append(el('p', why)); const l = el('p', '', 'note'); l.textContent = [`Hull ${Math.max(0, Math.round(d.hull))}%`, d.felled && `${d.felled} pirate${d.felled > 1 ? 's' : ''} beaten`, d.pods && `${d.pods} pods saved`, d.fixed && `${d.fixed} things fixed`].filter(Boolean).join(', ') + '.'; b.append(l, el('p', `You earned ${dust} stardust${pals ? ', with a bonus for playing together' : ''}.${top && d.kind === 3 ? ' That is a new best!' : ''}`)); const q = el('button', 'Pick another mission', 'main wide'); q.onclick = () => { G.closePanel(); setTimeout(openMissions, 60); }; b.append(q); }); G.$('panel').className = 'seek'; }, 900);
}

// messages from the others: [11, what, round, ...]
export function hear(a, id, name) {
  const h = num(id), [, k, round, x, y, z, w, u] = a, { S, W } = G;
  if (k === 0 || k === 9) {                                                    // an invitation, or news of a mission that is already going
    if (k === 9 && g?.round === round) { g.crew.add(h); if (crewOn()[0] === h) { if (Math.abs(g.t - y / 10) > 0.35) g.t += (y / 10 - g.t) * (Math.abs(g.t - y / 10) > 2 ? 1 : 0.5); g.hull = z; g.score = Math.max(g.score, w); g.shield = u || 0; } return; }
    if (g || S.out || spare?.mine || W.loc !== 'space' || S.jump || !MISSIONS[x] || ringing[round * 10 + k]) return; ringing[round * 10 + k] = 1; const late = k === 9 ? y / 10 : undefined, t0 = performance.now();
    dropAsk('mission'); askCard({ key: k ? 'mission9' : 'mission', title: 'Join a crew mission?', name, note: `${name} ${k ? 'is on a mission right now' : 'is starting a mission'}: ${MISSIONS[x][0]}.`, yes: () => { if (g || S.out || S.jump) return; if (k) { begin(x, round, new Set([me, h]), late + (performance.now() - t0) / 1000); say(1, round); } else { spare = { kind: x, round, crew: new Set([h, me]), t: 0 }; say(1, round); G.toast('You are in. It starts in a few seconds.'); } }, no: () => { ringing[round * 10 + 9] = 1; } }); if (!k) setTimeout(() => dropAsk('mission'), 12500); return;
  }
  if (spare?.round === round) { if (k === 1) { spare.crew.add(h); if (spare.mine) G.toast(`${name} is in!`); return; } if (k === 2) return begin(spare.kind, round, new Set([...spare.crew, h])); }
  if (!g || g.round !== round) return; if (k === 1) { g.crew.add(h); if (!g.jobs.has(h)) g.jobs.set(h, FIX); say(4, round, g.jobs.get(me)); G.toast(`${name} joined the mission!`); buttons(); return; }
  if (k === 3) damage(g.all.find((i) => i.id === x), y, h); else if (k === 4 && x >= 0 && x < 4) { g.crew.add(h); g.jobs.set(h, x); if (x && g.jobs.get(me) === x && h < me) { G.toast(`${name} took that job.`); take(FIX, true); } buttons(); } else if (k === 5) hurtShip(x, y);
  else if (k === 6) breakAt(x, y, z, w); else if (k === 7) mended(faults[x], name); else if (k === 8) collect(g.all.find((i) => i.id === x)); else if (k === 10) { g.crew.delete(h); g.jobs.delete(h); buttons(); G.toast(`${name} left the mission.`); } else if (k === 11) over(!!x); else if (k === 12) { g.shield = 30; sfx.power(); G.toast(`${name} charged the shield!`); }
}
export function hearPilot(a, id) { if (!g || hold(FLY) !== num(id)) return; [, g.tx, g.ty, g.vx, g.vy] = a; if (a[5] && g.roll <= 0) { g.roll = 0.75; g.side = a[5]; sfx.jet(); } }

// ---------- things that happen
function damage(i, n, by) {
  if (!i || !alive(i)) return; const hp = g.hp.get(i.id) - n; g.hp.set(i.id, hp); where(i, g.t, tmp); if (by !== me) for (const s of [-1, 1]) laser(tmp2.set(s * 8, 9, -6), tmp, '#ffd04a'); if (hp > 0) { burst(tmp.x, tmp.y, tmp.z, '#ffe6a0', 5, { size: 2, speed: 18, up: 6, g: 0, t: 0.35, spread: 4 }); return; }
  g.dead.add(i.id); const big = i.type === 'core' ? 3 : i.type === 'pirate' ? 2 : 1, near = tmp.length() < 420; boom(tmp.x, tmp.y, tmp.z, big, i.type === 'rock' ? '#c9b8d8' : '#ffb04a'); if (near || big > 1) sfx.boom(big > 1 ? 0.7 : 0.3);
  if (i.type === 'pirate') { g.felled++; if (by === me) { mischief.count('pirate'); G.toast(pick(['Pirate down!', 'Good shot! They are running home.', 'The pirates ejected. Their parachutes have skulls on.'])); } } if (i.type === 'core' && !g.all.some((q) => q.type === 'core' && alive(q))) { where(g.boss, g.t, bossAt); g.dead.add(g.boss.id); g.felled++; const b = bossAt.clone(); for (let k = 0; k < 9; k++) setTimeout(() => { boom(b.x + (Math.random() - 0.5) * 80, b.y + (Math.random() - 0.5) * 30, b.z + (Math.random() - 0.5) * 60, 4, pick(['#ffb04a', '#ff6a4a', '#fff0c0'])); sfx.boom(0.8); }, k * 170); }
}
const boom = (x, y, z, k, c) => { burst(x, y, z, c, 16 * k, { size: 3.2 * k, speed: 26 * k, up: 10 * k, g: 8 * k, t: 0.9, spread: 5 * k }); burst(x, y, z, '#ffffff', 5 * k, { size: 6 * k, speed: 6, up: 1, g: 0, t: 0.3, spread: 3 * k }); };
function hurtShip(id, dmg) {
  const i = id >= 0 && g.all.find((q) => q.id === id); if (i) { if (g.dead.has(id)) return; g.dead.add(id); where(i, g.t, tmp); boom(tmp.x, tmp.y, Math.min(30, tmp.z), 2, '#ffb04a'); } if (g.shield > 0) { const s = Math.min(g.shield, dmg); g.shield -= s; dmg -= s; } g.hull = Math.max(0, g.hull - dmg); g.hits++; G.S.shake = Math.max(G.S.shake, 0.5 + dmg * 0.04); flash = 0.5; sfx.boom(0.6); const e = G.$('hurt'); e.classList.remove('on'); void e.offsetWidth; e.classList.add('on');
  if (host() && Math.random() < (dmg > 7 ? 0.7 : 0.3)) g.next = Math.min(g.next, g.t + 0.4);
}
function collect(i) { if (!i || !alive(i)) return; g.dead.add(i.id); g.score++; if (i.type === 'pod') { g.pods++; sfx.chest(); G.toast(g.kind === 1 ? `Pod aboard! ${g.pods} saved.` : pick(['Pod aboard! They say thank you.', 'Pod aboard! They brought sandwiches.'])); } else { sfx.ring(g.score % 14); g.hull = Math.min(FIRM, g.hull + 1.5); } where(i, g.t, tmp); burst(tmp.x, tmp.y, Math.min(20, tmp.z), i.type === 'pod' ? '#7dffb0' : '#ffe06a', 26, { size: 2.4, speed: 30, up: 14, g: 10, t: 0.8, spread: 14 }); }
function over(win) { if (!g) return; const m = MISSIONS[g.kind][0], k = g.kind; if (win) confetti(G.P.pos.x, G.P.pos.y + 1.6, G.P.pos.z); finish(win, win ? [`You made it through ${m}!`, 'Everyone is safe. They have named a sandwich after your ship.', 'The Grumpy Kraken is beaten. The pirates say sorry and would like their hats back.'][k] : k === 3 ? 'The tow robots picked you up and brought you home.' : k === 1 && G ? 'The mission is over. The tow robots brought the ship home for another try.' : 'The ship had enough. The tow robots brought you home for another try.'); }

// ---------- trouble on board
const ROOMS = ['corridor', 'quarters', 'lab', 'cargo', 'engine', 'lookout', 'port', 'star', 'garden', 'games', 'library', 'foyer', 'backstage'], NEED = [5, 1, 3, 1], WHAT = ['Fire', 'Loose wires', 'Steam leak', 'Gremlin'];
function trouble() {
  const slot = faults.findIndex((f) => !f.on), many = faults.filter((f) => f.on).length, hands = crewOn().filter((h) => g.jobs.get(h) === FIX).length; if (slot < 0 || many >= 3 + hands) return; let best = null, bd = 1e9; const fix = hands && g.jobs.get(me) === FIX ? G.P.pos : [...others].find(([id]) => g.jobs.get(num(id)) === FIX)?.[1].pos;
  for (let k = 0; k < (fix ? 3 : 1); k++) { const s = freeSpot(ROOMS); if (!s || faults.some((f) => f.on && Math.hypot(f.x - s[0], f.z - s[1]) < 4)) continue; const d = fix ? Math.hypot(s[0] - fix.x, s[1] - fix.z) : k; if (d < bd && d > 3) { bd = d; best = s; } } if (!best) return;
  const kind = Math.floor(Math.random() * 4), x = Math.round(best[0] * 10) / 10, z = Math.round(best[1] * 10) / 10; say(6, g.round, slot, kind, x, z); breakAt(slot, kind, x, z);
}
function breakAt(slot, kind, x, z) { const f = faults[slot]; if (!f || !NEED[kind]) return; Object.assign(f, { on: true, kind, x, z, left: NEED[kind], hx: x, hz: z, hop: 1.2, age: 0 }); f.thing.p.set(x, kind === 1 ? 1.2 : 0.6, z); if (g.jobs.get(me) === FIX) { sfx.beep(); const r = Object.values(G.rooms).find((q) => q.contains(x, z)); G.toast(`${WHAT[kind]} in the ${r ? r.name : 'ship'}!`); } }
function mend(f) {
  if (!f.on || !g) return; const { x, z } = f; if (f.kind === 1) return wires(f); f.left--; if (f.kind === 0) { sfx.pfft(); burst(x, 0.7, z, '#eaf6ff', 26, { glow: false, speed: 2.4, up: 1.6, size: 0.4, t: 0.6, spread: 0.8 }); } else if (f.kind === 2) { sfx.creak(); burst(x, 1.1, z, '#ffffff', 10, { glow: false, speed: 1.4, up: 1.2, size: 0.3, t: 0.4 }); } else { sfx.yelp(); }
  if (f.left <= 0) { say(7, g.round, faults.indexOf(f)); mended(f); }
}
function mended(f, name) { if (!f?.on) return; f.on = false; if (name === undefined || name) g.hull = Math.min(FIRM, g.hull + 3); burst(f.x, 1, f.z, '#7dffb0', 20, { speed: 2.5, up: 2.5, size: 0.14 }); if (!name && name !== '') { g.fixed++; sfx.wake(); mischief.count('fixed'); addDust(1); G.toast(['The fire is out! Nice spraying.', 'The lights are back on!', 'The leak is shut.', 'Got it! The gremlin goes into the naughty jar.'][f.kind]); } }
// three wires to join up, by colour
const wires = (f) => matchWires(() => { if (g && f.on) { say(7, g.round, faults.indexOf(f)); mended(f); } }, () => burst(f.x, 1.2, f.z, '#ffe06a', 12, { speed: 3 }));
export function matchWires(done, oops) {
  const C = [['#ff5a6a', 'Red'], ['#4d9bff', 'Blue'], ['#ffd04a', 'Yellow'], ['#5dffa0', 'Green']], mix = (a) => [...a].sort(() => Math.random() - 0.5), use = mix(C).slice(0, 3); let from = null, n = 0;
  G.panel('Join the wires', (b) => { const { el } = G; b.append(el('p', 'Tap a wire on the left, then the same colour on the right.')); const w = el('div', '', 'wires'), L = mix(use), k = 1 + Math.floor(Math.random() * 2), R = L.map((_, i) => L[(i + k) % 3]); for (let i = 0; i < 3; i++) for (const [s, [c, t]] of [[0, L[i]], [1, R[i]]]) { const q = el('button', t); q.style.setProperty('--w', c); q.onclick = () => { if (!s) { from = c; w.querySelectorAll('.sel').forEach((e) => e.classList.remove('sel')); q.classList.add('sel'); sfx.click(); } else if (from === c) { from = null; w.querySelectorAll('button').forEach((e) => { if (e.style.getPropertyValue('--w') === c) { e.disabled = true; e.classList.remove('sel'); } }); sfx.pick(); if (++n === 3) { G.closePanel(); done(); } } else if (from) { sfx.wrong(); oops?.(); } }; w.append(q); } b.append(w); }); G.$('panel').className = 'seek';
}

// ---------- pictures
function build() {
  if (out) return; out = new THREE.Group(); G.scene.add(out); const mat = detail(polish(new Lit({ vertexColors: true }), { rim: '#ffb0a0', k: 0.7 }), { bevel: 0.06, groove: 0.03, size: 0.5 }), glow = new THREE.MeshBasicMaterial({ vertexColors: true, fog: false }); mat.fog = false;
  const model = (a, b) => { const o = new THREE.Group(); if (a.length) o.add(new THREE.Mesh(mergeGeometries(a), mat)); if (b.length) o.add(new THREE.Mesh(mergeGeometries(b), glow)); o.visible = false; out.add(o); return o; }, many = (n, f) => Array.from({ length: n }, f);
  const src = G.space.userData.rocks, rm = src.material.clone(), rocks = new THREE.InstancedMesh(src.geometry, rm, 110); rm.color.set('#d8b8a8'); rm.fog = false; for (let i = 0; i < 110; i++) rocks.setColorAt(i, new THREE.Color(['#ffffff', '#ffd9b8', '#d8c8ff'][i % 3])); rocks.frustumCulled = false; rocks.count = 0; out.add(rocks);
  const spikes = many(14, (_, i) => { const y = 1 - (2 * i + 1) / 14, r = Math.sqrt(1 - y * y), a = i * 2.4, q = new THREE.Euler().setFromQuaternion(new THREE.Quaternion().setFromUnitVectors(new THREE.Vector3(0, 1, 0), new THREE.Vector3(Math.cos(a) * r, y, Math.sin(a) * r))); return paint(cone(0.9, 2.6, 8), '#8d86b0', 1, [Math.cos(a) * r * 4.6, y * 4.6, Math.sin(a) * r * 4.6], [q.x, q.y, q.z]); });
  const mine = () => model([paint(ball(3.9, 3), '#2c2850', 1), ...spikes.map((q) => q.clone())], [paint(new THREE.TorusGeometry(3.95, 0.35, 8, 28), '#ff4a5a', 1.6), paint(new THREE.TorusGeometry(3.95, 0.35, 8, 28).rotateY(1.57), '#ff4a5a', 1.6)]);
  const ring = () => model([], [paint(new THREE.TorusGeometry(10.5, 0.75, 10, 40), '#ffd04a', 1.35), paint(new THREE.TorusGeometry(8.6, 0.25, 8, 36), '#fff2c0', 1.5), paint(new THREE.OctahedronGeometry(2.6), '#8fe3ff', 1.6)]);
  const pod = () => model([paint(new THREE.CapsuleGeometry(3, 4.2, 8, 20), '#f3f1ee', 1), paint(cyl(3.25, 3.25, 1.3, 20), '#ff6f52', 1), paint(ball(2.1, 3), '#2f6fb0', 1, [0, 1.8, 1.7]), ...[-1, 1].map((s) => paint(cyl(0.8, 1.2, 2.4, 10), '#5a5688', 1, [s * 2, -4.6, 0]))], [paint(ball(0.7, 2), '#7dffb0', 2, [0, 5.6, 0]), paint(new THREE.TorusGeometry(8.4, 0.28, 8, 36), '#7dffb0', 1.3)]);
  const pirate = () => model([paint(ball(3.6, 3), '#3a2f4e', 1, [0, 0, 0], null, [1, 0.72, 2]), paint(ball(2.1, 3), '#7a1f3a', 1, [0, 1.5, -0.4], null, [1, 0.8, 1.5]), ...[-1, 1].flatMap((s) => [paint(box(9, 0.7, 5), '#5a2a44', 1, [s * 6.4, 0.2, -1], [0, s * 0.35, s * 0.22]), paint(cone(0.9, 7, 8), '#c8b9a0', 1, [s * 10.6, 1.4, 2.6], [1.57, 0, 0]), paint(cyl(1.1, 1.5, 3.4, 12), '#8f86a8', 1, [s * 3, -0.3, -6.4], [1.57, 0, 0])]), paint(box(0.4, 5, 3.4), '#c03048', 1, [0, 3.9, -3.6], [-0.3, 0, 0]), paint(ball(1.1, 2), '#f3ecd8', 1, [0, 5.2, -3.2])], [...[-1, 1].flatMap((s) => [paint(ball(0.62, 2), '#ffe04a', 2, [s * 1.25, 0.8, 6.3]), paint(cyl(1.0, 0.4, 2, 10), '#ff6a3a', 2.2, [s * 3, -0.3, -8.6], [-1.57, 0, 0])])]);
  const flag = () => model([paint(ball(20, 4), '#33283f', 1, [0, 0, 0], null, [1.9, 0.62, 2.5]), paint(ball(12, 4), '#5a2438', 1, [0, 11, -14], null, [1.3, 0.8, 1.6]), paint(box(26, 5, 20), '#43314a', 1, [0, 17, -30]), ...[-1, 1].flatMap((s) => [paint(box(46, 4, 26), '#5a2438', 1, [s * 40, 0, -14], [0, s * 0.3, s * 0.12]), paint(cone(4, 40, 12), '#d8c8a8', 1, [s * 21, -3, 52], [1.57, 0, s * -0.18]), paint(cyl(6.5, 8, 26, 20), '#6b6480', 1, [s * 27, -3, -46], [1.57, 0, 0]), paint(cone(2.4, 14, 10), '#d8c8a8', 1, [s * 9, 22, 2], [0.5, 0, s * -0.3])]), paint(cyl(0.7, 0.9, 34, 8), '#8f7a5a', 1, [0, 33, -26]), paint(box(0.4, 14, 22), '#1a1626', 1, [0, 42, -37]), ...[-1, 1].map((s) => paint(ball(3.2, 2), '#f3ecd8', 1, [s * 0.4, 43, -37]))], [...[-1, 1].flatMap((s) => [paint(ball(3.4, 3), '#ffd04a', 2, [s * 9, 7, 46], null, [1.3, 0.7, 0.6]), paint(cyl(6, 3, 8, 16), '#ff6a3a', 2, [s * 27, -3, -62], [-1.57, 0, 0])]), ...[-3, -2, -1, 0, 1, 2, 3].map((k) => paint(ball(1.1, 1), '#ffb04a', 1.8, [k * 8, -9, 34 - Math.abs(k) * 5]))]);
  const core = () => model([paint(new THREE.TorusGeometry(6.4, 1.5, 12, 30), '#d8c8a8', 1)], [paint(ball(4.8, 3), '#ff3a6a', 1.8)]), stripe = (c, r, l) => { const m = new THREE.Mesh(new THREE.CylinderGeometry(r, r, 1, 8).rotateX(Math.PI / 2), new THREE.MeshBasicMaterial({ color: new THREE.Color(c).multiplyScalar(2), fog: false })); m.visible = false; m.l = l; out.add(m); return m; };
  const N = G.isTouch ? 90 : 170, dust = new THREE.LineSegments(new THREE.BufferGeometry(), new THREE.LineBasicMaterial({ color: '#cfdcff', transparent: true, opacity: 0.5, fog: false })); dust.geometry.setAttribute('position', new THREE.BufferAttribute(new Float32Array(N * 6), 3)); dust.frustumCulled = false; dust.at = many(N, () => [(Math.random() - 0.5) * 460, (Math.random() - 0.5) * 300, -Math.random() * 640 + 60]); out.add(dust);
  // the turret you look out from
  const gun = new THREE.Group(); for (const s of [-1, 1]) { const a = new THREE.Mesh(mergeGeometries([paint(cyl(0.16, 0.2, 2.6, 16), '#e8e5f2', 1, [0, 0, -1.7], [-1.57, 0, 0]), paint(cyl(0.24, 0.24, 0.35, 16), '#ff6a4c', 1, [0, 0, -2.7], [-1.57, 0, 0]), paint(box(0.7, 0.6, 1.2), '#4a4678', 1, [0, -0.05, -0.2])]), detail(new Lit({ vertexColors: true }))); a.position.set(s * 1.5, -1.0, -0.6); a.rotation.y = s * 0.05; gun.add(a); } gun.visible = false; out.add(gun);
  const bubble = new THREE.Mesh(new THREE.SphereGeometry(1, 40, 24), polish(new THREE.MeshBasicMaterial({ color: '#4aa8ff', transparent: true, opacity: 0.07, depthWrite: false, blending: THREE.AdditiveBlending, fog: false }))); bubble.scale.set(52, 22, 74); out.add(bubble);
  // two frames in front of the ship show where it is heading
  const aims = [150, 330].map((z, i) => { const m = new THREE.Mesh(new THREE.RingGeometry(i ? 9 : 13, i ? 10.6 : 14.4, 4, 1, Math.PI / 4), new THREE.MeshBasicMaterial({ color: new THREE.Color('#7dffb0').multiplyScalar(1.4), transparent: true, opacity: 0.75, depthWrite: false, fog: false })); m.position.set(0, 1, -z); out.add(m); return m; });
  pools = { aims, rocks, mine: many(16, mine), ring: many(12, ring), pod: many(3, pod), pirate: many(8, pirate), boss: [flag()], core: many(3, core), bolt: many(24, () => stripe('#ff4a5a', 0.9, 14)), laser: many(16, () => stripe('#8fe3ff', 0.32)), dust, gun, bubble }; for (const o of out.children) o.traverse((q) => { q.castShadow = q.receiveShadow = false; q.userData.shadeSet = 1; });
}
function laser(a, b, c) { const m = pools.laser.find((q) => !q.visible) || pools.laser[0]; m.visible = true; m.life = 0.09; m.material.color.set(c || '#8fe3ff').multiplyScalar(2); m.position.copy(a).add(b).multiplyScalar(0.5); m.scale.set(1, 1, a.distanceTo(b)); m.lookAt(b); }
function trimmings() {                                                          // what a broken thing looks like, one of each kind for every slot
  const basic = (c, k = 1.5, o = {}) => new THREE.MeshBasicMaterial({ color: new THREE.Color(c).multiplyScalar(k), fog: false, ...o }), inside = G.inside, solid = new Lit({ vertexColors: true });
  return faults.map(() => { const kinds = [new THREE.Group(), new THREE.Group(), new THREE.Group(), new THREE.Group()]; const flames = [0, 1, 2, 3, 4].map((i) => { const m = new THREE.Mesh(new THREE.ConeGeometry(0.3, 1.1, 10).translate(0, 0.5, 0), basic(['#ff6a2a', '#ffb04a', '#ff8a3a', '#ffd86a', '#ff5a2a'][i], 1.4, { transparent: true, opacity: 0.9 })); m.position.set(Math.cos(i * 1.6) * 0.32 * (i ? 1 : 0), 0, Math.sin(i * 1.6) * 0.32 * (i ? 1 : 0)); kinds[0].add(m); return m; });
    kinds[1].add(new THREE.Mesh(mergeGeometries([paint(box(0.8, 1.5, 0.35), '#5a5688', 1, [0, 0.75, 0]), paint(box(0.62, 0.8, 0.06), '#1d1a3f', 1, [0, 1.0, 0.18]), paint(box(0.62, 0.8, 0.06), '#1d1a3f', 1, [0, 1.0, -0.18])]), solid)); ['#ff5a6a', '#4d9bff', '#ffd04a'].forEach((c, i) => { const m = new THREE.Mesh(new THREE.TorusGeometry(0.16, 0.025, 6, 14, 4), basic(c, 1.2)); m.position.set(-0.18 + i * 0.18, 0.95, 0.22); m.rotation.z = i * 1.3; kinds[1].add(m); const b = m.clone(); b.position.z = -0.22; kinds[1].add(b); });
    kinds[2].add(new THREE.Mesh(mergeGeometries([paint(cyl(0.16, 0.16, 1.1, 12), '#8a86a8', 1, [0, 0.55, 0]), paint(new THREE.TorusGeometry(0.34, 0.05, 8, 20).rotateX(1.57), '#ff5a4a', 1, [0, 1.14, 0]), paint(box(0.62, 0.05, 0.06), '#ff5a4a', 1, [0, 1.14, 0])]), solid));
    kinds[3].add(new THREE.Mesh(mergeGeometries([paint(ball(0.26, 2), '#5dc86a', 1, [0, 0.36, 0], null, [1, 1.05, 0.9]), paint(ball(0.13, 1), '#d8f5c0', 1, [0, 0.3, -0.16]), ...[-1, 1].flatMap((s) => [paint(cone(0.1, 0.42, 6), '#4aa858', 1, [s * 0.32, 0.62, 0], [0, 0, -s * 1.1]), paint(ball(0.08, 1), '#ffffff', 1, [s * 0.1, 0.48, -0.2]), paint(ball(0.04, 1), '#1a1030', 1, [s * 0.1, 0.48, -0.27]), paint(ball(0.08, 1), '#4aa858', 1, [s * 0.12, 0.07, -0.03])])]), solid));
    kinds.forEach((k) => { k.visible = false; inside.add(k); }); return { kinds, flames, hide: () => kinds.forEach((k) => { k.visible = false; }) }; });
}

// ---------- the buttons for the three jobs, and pointers to what matters
function buttons() { if (!g) return; const j = g.jobs.get(me); [FLY, GUN, FIX].forEach((k, i) => { const e = jobEls[i], who = crewOn().filter((h) => (k === GUN ? [GUN, GUN2].includes(g.jobs.get(h)) : g.jobs.get(h) === k)); const t = who.length ? who.map(nameOf).join(', ') : 'Robot'; if (e.lastChild.textContent !== t) e.lastChild.textContent = t; e.classList.toggle('sel', k === (j === GUN2 ? GUN : j)); }); document.body.classList.toggle('m-fly', j === FLY); jumpName(j === FLY ? 'Roll' : 'Jump'); document.body.classList.toggle('m-gun', j === GUN || j === GUN2); }
const mv = new THREE.Vector3();
export function marks(list) { list.slice(0, 7).forEach((m, i) => { let e = markEls[i]; if (!e) { e = markEls[i] = G.el('div'); e.append(G.el('i'), G.el('span')); G.$('marks').append(e); } e.hidden = false; e.firstChild.style.background = m.c; if (e.lastChild.textContent !== m.t) e.lastChild.textContent = m.t; mv.set(m.x, m.y, m.z).project(G.cam); let px = mv.x, py = mv.y; if (mv.z > 1) { px = -(Math.sign(px) || 1) * 2; py = -py; } const k = 1 - 90 / innerWidth; px = clamp(px, -k, k); py = clamp(py, -0.55, 0.4); e.style.transform = `translate(${((px + 1) / 2) * innerWidth}px,${((1 - py) / 2) * innerHeight}px) translate(-50%,-50%)`; }); for (let i = Math.min(7, list.length); i < markEls.length; i++) markEls[i].hidden = true; }

export function setupMission(game) {
  G = game; me = num(myId); for (let i = 0; i < 6; i++) { const f = { on: false, kind: 0, x: 0, z: 0 }; faults.push(f); f.thing = G.thing([0, -9, 0], () => [`Spray the fire${f.left < 5 ? ` (${f.left} more)` : ''}`, 'Mend the wires', `Turn the valve${f.left < 3 ? ` (${f.left} more)` : ''}`, 'Catch the gremlin'][f.kind], () => mend(f), { r: 3, when: () => f.on && !!g }); }
  kit = trimmings(); jobEls = [...G.$('jobs').children]; jobEls.forEach((e, i) => { e.onclick = () => take([FLY, GUN, FIX][i]); }); G.thing(G.spots.missions, () => 'Crew missions', openMissions, { r: 2.6 }); G.thing([0, 1.15, 18.35], () => (g?.charge > 0 ? `Shield generator (ready in ${Math.ceil(g.charge)})` : 'Charge the shield'), () => { if (g.charge > 0) return sfx.wrong(); g.charge = 28; g.shield = 30; say(12, g.round); sfx.power(); G.toast('Shield up! It soaks up the next few hits.'); }, { r: 3.2, when: () => !!g });
}
export const key = (n) => { if (!g || n > 3) return false; take([FLY, GUN, FIX][n - 1]); return true; };
export const viewKey = () => { if (!g || g.jobs.get(me) !== FLY) return !!g && g.jobs.get(me) > 1; cockpit = !cockpit; sfx.click(); return true; };
export const goal = () => (g ? [MISSIONS[g.kind][0], g.jobs.get(me) === FIX ? 'Run to the orange markers and fix things. Charge the shield in the Engine Room.' : `${MISSIONS[g.kind][3]}${g.jobs.get(me) > 1 && g.kind !== 2 ? '. Clear the way with your turret' : ''}.`] : null);
export const gunner = () => !!g && (g.jobs.get(me) === GUN || g.jobs.get(me) === GUN2);
const jumpName = (t) => { const e = G.$('bjump').lastElementChild; if (e.textContent !== t) e.textContent = t; };
const outside = () => g && (gunner() || (g.jobs.get(me) === FLY && !cockpit));

// ---------- the camera, when you look at the ship from outside
let lagX = 0, lagY = 0;
export function camera(dt) {
  if (!out || !g) return false; const o = outside(); G.inside.visible = !o; G.hull.visible = !!o; pools.gun.visible = !!(o && gunner()); if (!o) { if (G.cam.near !== 0.05) { G.cam.near = 0.05; G.cam.updateProjectionMatrix(); } return false; }
  const { cam, P, S } = G, fly = g.jobs.get(me) === FLY, fov = (cam.aspect < 0.8 ? 84 : 68); if (cam.fov !== fov || cam.near !== 0.4) { cam.fov = fov; cam.near = 0.4; cam.updateProjectionMatrix(); } if (cam.view?.enabled) cam.clearViewOffset(); G.avatar.group.visible = false;
  if (fly) { const k = 1 - Math.exp(-dt * 4); lagX += (g.vx - lagX) * k; lagY += (g.vy - lagY) * k; cam.position.set(-lagX * 0.42, 27 - lagY * 0.3, cam.aspect < 0.8 ? 132 : 104); cam.up.set(0, 1, 0); cam.lookAt(-lagX * 0.1, 7 - lagY * 0.05, -160); cam.rotateZ(-lagX * 0.0012); } else { P.pitch = clamp(P.pitch, -0.55, 1.3); cam.position.set(g.jobs.get(me) === GUN2 ? 0 : 0, g.jobs.get(me) === GUN2 ? 16 : 13.5, g.jobs.get(me) === GUN2 ? 16 : -26); cam.rotation.set(P.pitch, P.yaw, 0); const q = pools.gun; q.position.copy(cam.position); q.quaternion.copy(cam.quaternion); q.children.forEach((m, i) => { m.position.z = -0.6 + (g.kick > 0 && (g.barrel || 0) === i ? g.kick * 3 : 0); }); }
  if (S.shake) { const s = S.shake * (fly ? 3 : 0.9); cam.position.x += (Math.random() - 0.5) * s; cam.position.y += (Math.random() - 0.5) * s; } cam.getWorldDirection(G.dir); G.eye.copy(cam.position); return true;
}

// ---------- the pilot: you, or a robot
function steer(dt) {
  const { keys, stick } = G, mine = hold(FLY) === me && G.S.mode === 'play'; let mx = 0, my = 0;
  if (hold(FLY) === me) { if (mine) { mx = (keys.KeyD || keys.ArrowRight ? 1 : 0) - (keys.KeyA || keys.ArrowLeft ? 1 : 0) + stick.x; my = (keys.KeyW || keys.ArrowUp ? 1 : 0) - (keys.KeyS || keys.ArrowDown ? 1 : 0) - stick.y; const l = Math.hypot(mx, my); if (l > 1) { mx /= l; my /= l; } if (G.wantJump(true) && g.rollT <= 0) { g.roll = 0.75; g.rollT = 3.5; g.side = mx < 0 ? -1 : 1; g.rolled = g.side; sfx.jet(); } } }
  else { if ((g.robot -= dt) < 0) { g.robot = 0.3; let best = 1e9; for (let i = -4; i <= 4; i++) for (let j = -3; j <= 3; j++) { const x = i * 28, y = j * 19, d = Math.hypot(x - g.px, y - g.py), eta = d / 50; let c = d * 0.05; for (let k = g.lo; k < g.all.length; k++) { const q = g.all[k], w = q.t - g.t; if (w > 5.5) break; if (w < 0 || !alive(q)) continue; if (q.type === 'rock' || q.type === 'mine') { const m = q.r + 20, e = Math.hypot(q.x - x, (q.y - y) * 1.2); if (e < m && eta < w + 1) c += (m - e) * (6 - w); } else if ((q.type === 'ring' || q.type === 'pod') && eta < w) { const e = Math.hypot(q.x - x, q.y - y); if (e < 26) c -= (q.type === 'pod' ? 90 : 14) * (1 - w / 7); } } if (c < best) { best = c; g.gx = x; g.gy = y; } } } const fight = g.bolts.length ? Math.sin(g.t * 1.7) * 42 : 0; mx = clamp((g.gx + fight - g.px) / 16, -1, 1) * 0.85; my = clamp((g.gy - g.py) / 16, -1, 1) * 0.85; }
  const k = 1 - Math.exp(-dt * 4.2), sp = 62 * (g.roll > 0 ? 1.9 : 1); g.vx += (mx * sp - g.vx) * k; g.vy += (my * sp * 0.85 - g.vy) * k; g.px += g.vx * dt; g.py += g.vy * dt; if (Math.abs(g.px) > WX) { g.px = clamp(g.px, -WX, WX); g.vx *= 0.5; } if (Math.abs(g.py) > WY) { g.py = clamp(g.py, -WY, WY); g.vy *= 0.5; }
  if (net.crew.size && (sent += dt) > 0.13) { sent = 0; sendCrew({ t: 'act', a: [12, ...[g.px, g.py, g.vx, g.vy].map((v) => Math.round(v * 10) / 10), g.rolled || 0] }); g.rolled = 0; }
  // what the ship runs into
  for (let i = g.lo; i < g.all.length; i++) { const q = g.all[i]; if (q.t - g.t > 0.6) break; if (!alive(q) || foe(q) || q.type === 'boss') continue; const p = where(q, g.t), x = Math.abs(p.x), y = Math.abs(p.y - 1); if (p.z < -46 || p.z > 48) continue; if (q.type === 'ring' || q.type === 'pod') { if (x < q.r + 22 && y < q.r + 14 && p.z > -20) { say(8, g.round, q.id); collect(q); } } else if (g.roll <= 0 && ((x < q.r * 0.85 + 12 && y < q.r * 0.85 + 6) || (x < q.r * 0.8 + 30 && y < q.r * 0.7 + 2 && p.z > 4))) { const d = q.type === 'mine' ? 12 : Math.round(5 + q.r * 0.6); say(5, g.round, q.id, d); hurtShip(q.id, d); if (!g) return; } }
}
// a pirate's shot flies to where the ship was, so keep moving
function bolts(dt) {
  for (const b of g.bolts) { b.t += dt; if (b.t > 1.5 && !b.done) { b.done = true; if (captain() && Math.hypot(g.px - b.x, (g.py - b.y) * 1.4) < 17 && g.roll <= 0) { say(5, g.round, -1, b.d); hurtShip(-1, b.d); if (!g) return; } } } g.bolts = g.bolts.filter((b) => b.t < 1.9);
}
function shoot(dt) {
  cool -= dt; g.kick = Math.max(0, (g.kick || 0) - dt); const { cam, dir } = G; if (G.firing() && cool <= 0 && G.S.mode === 'play') {
    cool = 0.15; g.barrel = 1 - (g.barrel || 0); g.kick = 0.08; let hit = null, best = 1e9; for (let i = g.lo; i < g.all.length; i++) { const q = g.all[i]; if (q.t - g.t > (foe(q) ? 0 : 8)) { if (q.t - g.t > 8) break; continue; } if (!alive(q) || !target(q)) continue; where(q, g.t, tmp).sub(cam.position); const d = tmp.length(), a = tmp.angleTo(dir), room = Math.atan((q.r * 1.15) / d) + (foe(q) ? 0.022 : 0.008) * (G.isTouch ? 1.9 : 1); if (a < room && d - (foe(q) ? 300 : 0) < best && d < 880) { best = d - (foe(q) ? 300 : 0); hit = q; } }
    tmp2.set(g.barrel ? 1.5 : -1.5, -1, -4).applyQuaternion(cam.quaternion).add(cam.position); if (hit) where(hit, g.t, tmp); else tmp.copy(cam.position).addScaledVector(dir, 600); laser(tmp2, tmp); sfx.zap(1, 0.5); if (hit) { g.owe.set(hit.id, (g.owe.get(hit.id) || 0) + 1); damage(hit, 1, me); if (hit.type === 'pirate' || hit.type === 'core') sfx.hit(); }
  }
  if ((g.sendT = (g.sendT || 0) - dt) < 0) { g.sendT = 0.25; for (const [id, n] of g.owe) say(3, g.round, id, n); g.owe.clear(); }
}
// robots shoot, and mend things slowly
function robots(dt) {
  if (hold(GUN) === undefined && hold(GUN2) === undefined && (g.aim = (g.aim ?? 1) - dt) < 0) { g.aim = 0.33; let q = null, bs = 1e9; for (let i = g.lo; i < g.all.length; i++) { const e = g.all[i], w = e.t - g.t; if (w > 4) break; if (!alive(e) || !target(e) || (foe(e) && w > -2)) continue; where(e, g.t); if (at.z > -20) continue; const s = foe(e) ? 400 - at.z * 0.1 : Math.hypot(at.x, at.y) * 9 - at.z * 0.4; if (s < bs) { bs = s; q = e; } } if (q && Math.random() < 0.62) { say(3, g.round, q.id, 1); damage(q, 1, -1); } }
  if (hold(FIX) === undefined) { const f = faults.find((q) => q.on); if (f && (g.mend += dt) > 9) { g.mend = 0; say(7, g.round, faults.indexOf(f)); mended(f, ''); } }
}

export function tickMission(dt, T) {
  const { S, P } = G; if (spare) { spare.t += dt; const e = G.$('task'); e.hidden = false; e.textContent = `${MISSIONS[spare.kind][0]} starts in ${Math.max(1, Math.ceil(12 - spare.t))}`; if (S.out || S.jump) spare = null; else if (spare.mine && spare.t > 12) { const { kind, round, crew } = spare; e.hidden = true; say(2, round); begin(kind, round, crew); } else if (spare.t > 17) { spare = null; G.toast('The mission did not start.'); } if (!spare) e.hidden = true; }
  if (!g) return; if (S.jump || S.out || G.W.loc !== 'space') return quit(); g.t += dt; g.charge = Math.max(0, g.charge - dt); g.roll -= dt; g.rollT -= dt; const ex = G.$('mission'), boss = host(), cap = captain();
  if (g.t < 0) { const c = Math.ceil(-g.t); if (c !== g.beep) { g.beep = c; sfx.click(); } } else if (!g.go) { g.go = true; sfx.launch(); G.toast('Here we go!'); }
  while (g.lo < g.all.length && g.all[g.lo].t < g.t - 60) g.lo++; if (cap) steer(dt); else { g.px += g.vx * dt; g.py += g.vy * dt; if (g.tx !== undefined) { const k = Math.min(1, dt * 5); g.tx += g.vx * dt; g.ty += g.vy * dt; g.px += (g.tx - g.px) * k; g.py += (g.ty - g.py) * k; } } if (!g) return;
  for (let i = g.lo; i < g.all.length; i++) { const q = g.all[i]; if (q.t > g.t) break; if ((q.type !== 'pirate' && q.type !== 'boss') || !alive(q)) continue; const L = g.t - q.t - (q.type === 'boss' ? 7 : 4.5); if (q.type === 'pirate' && L > 40) { if (L > 44) g.dead.add(q.id); continue; } const n = Math.floor(L / q.gap); if (L > 0 && n !== (g.shots.get(q.id) ?? -1)) { g.shots.set(q.id, n); where(q, g.t); for (const o of q.type === 'boss' ? [[0, 0], [30, 0], [-30, 0]] : [[0, 0]]) g.bolts.push({ t: 0, from: at.clone(), x: g.px + o[0], y: g.py + o[1], px: g.px, py: g.py, d: 5 }); if (at.length() < 500) sfx.orb(); } }
  bolts(dt); if (!g) return; if (gunner()) shoot(dt); const on = faults.filter((f) => f.on); g.hull -= on.length * 0.42 * dt; if (boss) { robots(dt); if (!g) return; if (g.t > g.next && g.t > 4) { trouble(); g.next = g.t + Math.max(5, 13 - crewOn().length - (g.kind === 3 ? g.t / 40 : 0)) + Math.random() * 5; } if ((g.snap -= dt) < 0) { g.snap = 1.5; say(9, g.round, g.kind, Math.round(clamp(g.t, -9, 990) * 10), Math.max(0, Math.round(g.hull)), g.score, Math.round(g.shield)); }
    const len = MISSIONS[g.kind][2], win = g.kind < 2 ? g.t > len + 2 && (g.kind === 0 || g.pods >= 6) : g.kind === 2 && g.dead.has(g.boss.id) && (g.endT ??= g.t + 2.5) < g.t, lose = g.hull <= 0 || (g.kind === 1 && g.t > len + 2 && g.pods < 6) || (g.kind === 2 && g.t > 300) || g.t > 900; if (win || lose) { say(11, g.round, win ? 1 : 0); return over(win); } }
  if (g.jobs.get(me) === FIX && G.keys.KeyE && (g.hold = (g.hold || 0) + dt) > 0.28 && S.mode === 'play') { g.hold = 0; const f = faults.find((q) => q.on && (q.kind === 0 || q.kind === 2) && G.near() === q.thing); if (f) mend(f); }
  draw(dt, T, on); void ex; void P;
}

const M4 = new THREE.Matrix4(), Q = new THREE.Quaternion(), EU = new THREE.Euler(), SC = new THREE.Vector3();
function draw(dt, T, on) {
  const n = { mine: 0, ring: 0, pod: 0, pirate: 0, boss: 0, core: 0 }; let r = 0; const list = [], job = g.jobs.get(me), ext = outside();
  for (let i = g.lo; i < g.all.length; i++) {
    const q = g.all[i], w = q.t - g.t; if (w > FAR / V) break; if (!alive(q)) continue; const p = where(q, g.t); if (p.z > 170 && !foe(q)) continue; const grow = clamp((p.z + FAR) / 120, 0, 1);
    if (q.type === 'rock') { if (r < 110 && w > -1.6) pools.rocks.setMatrixAt(r++, M4.compose(p, Q.setFromEuler(EU.set(T * 0.5 + q.spin, q.spin * 2 + T * 0.3, 0)), SC.set(q.r, q.r * 0.86, q.r * 1.05).multiplyScalar(1.12 * Math.max(0.01, grow)))); if (ext && job === FLY && w > 0.2 && w < 2.2 && Math.abs(p.x) < q.r * 0.85 + 26 && Math.abs(p.y - 1) < q.r * 0.8 + 6) list.push({ c: '#ff5a6a', t: 'Watch out!', x: p.x, y: p.y + q.r, z: p.z, d: w * 10 }); continue; }
    const o = pools[q.type][n[q.type]++]; if (!o) continue; if (w > 0 && foe(q)) { n[q.type]--; continue; } o.visible = true; o.position.copy(p); o.scale.setScalar(Math.max(0.01, grow)); if (q.type === 'mine') { o.rotation.set(T + q.spin, T * 0.7, 0); o.children[1].visible = (T * 2 + q.spin) % 1 < 0.55; } else if (q.type === 'ring') { o.rotation.z = T * 1.5; } else if (q.type === 'pod') o.rotation.set(0.3, T + q.spin, 0.4); else if (q.type === 'pirate') { o.rotation.set(0, Math.sin(T + q.spin) * 0.12, clamp(-Math.cos((g.t - q.t) * q.w + q.p) * 0.7, -0.7, 0.7)); o.scale.setScalar(1.15); } else if (q.type === 'boss') { o.rotation.y = Math.sin((g.t - q.t) * 0.3) * 0.15; o.scale.setScalar(1); } else { const s = 1 + Math.sin(T * 6 + q.x) * 0.06; o.scale.setScalar(s); }
    if (ext && p.z < 10) { const d = Math.round(p.length()); if (q.type === 'pod' && w < 7) list.push({ c: '#7dffb0', t: 'Pod', x: p.x, y: p.y + 12, z: p.z, d }); if (job > 1 && foe(q)) list.push({ c: '#ff5a6a', t: q.type === 'core' ? 'Weak spot' : 'Pirate', x: p.x, y: p.y + (q.type === 'core' ? 16 : 13), z: p.z, d: d - 900 }); if (job === FLY && q.type === 'ring' && w < 4.5) list.push({ c: '#ffd04a', t: 'Ring', x: p.x, y: p.y + 14, z: p.z, d: d + 200 }); }
  }
  for (const k in n) for (let i = n[k]; i < pools[k].length; i++) pools[k][i].visible = false; pools.rocks.count = r; pools.rocks.instanceMatrix.needsUpdate = true;
  pools.bolt.forEach((m, i) => { const b = g.bolts[i]; m.visible = !!b; if (!b) return; const u = b.t / 1.5; tmp.set(b.x - g.px, b.y - g.py, 0); at.copy(b.from).lerp(tmp, u); m.position.copy(at); m.scale.set(1, 1, 16); tmp.sub(b.from); if (tmp.lengthSq() > 1) m.lookAt(tmp2.copy(at).add(tmp)); }); for (const m of pools.laser) if (m.visible && (m.life -= dt) < 0) m.visible = false;
  { const a = pools.dust.geometry.attributes.position; pools.dust.at.forEach((p, i) => { p[0] -= g.vx * dt; p[1] -= g.vy * dt; p[2] += V * 2.2 * dt; if (p[2] > 150) { p[0] = (Math.random() - 0.5) * 460; p[1] = (Math.random() - 0.5) * 300; p[2] = -600; } a.setXYZ(i * 2, p[0], p[1], p[2]); a.setXYZ(i * 2 + 1, p[0], p[1], p[2] - 9); }); a.needsUpdate = true; }
  pools.aims.forEach((m, i) => { m.visible = !!ext && job === FLY; m.position.x = g.vx * (i ? 0.5 : 0.22); m.position.y = 1 + g.vy * (i ? 0.5 : 0.22); });
  pools.bubble.visible = g.shield > 0 && !!ext && job === FLY; pools.bubble.material.opacity = 0.05 + g.shield * 0.002; const roll = g.roll > 0 ? (1 - g.roll / 0.75) * TAU * g.side : 0; G.hull.rotation.set(g.vy * 0.0035, -g.vx * 0.0016, -g.vx * 0.0062 - roll); G.hull.userData.tick(T, false); G.hull.userData.beacon.visible = T % 1.6 < 0.8;
  // trouble on board
  faults.forEach((f, i) => { const k = kit[i]; k.kinds.forEach((o, j) => { o.visible = f.on && f.kind === j; }); if (!f.on) return; f.age += dt; const o = k.kinds[f.kind]; o.position.set(f.x, 0, f.z); if (f.kind === 0) { const s = 0.45 + f.left * 0.13; k.flames.forEach((m, j) => { m.scale.set(s, s * (0.9 + Math.sin(T * 13 + j * 2) * 0.25), s); }); if (Math.random() < dt * 14) burst(f.x, 0.9 * s, f.z, '#ffb04a', 1, { speed: 0.6, up: 1.8, g: -0.5, t: 0.9, size: 0.13, spread: 0.6 }); } else if (f.kind === 1) { if (Math.random() < dt * 4) burst(f.x, 1.1, f.z, '#ffe98a', 10, { speed: 2.4, up: 1.6, g: 9, t: 0.4, size: 0.07 }); } else if (f.kind === 2) { o.rotation.y = f.left * 0.9; if (Math.random() < dt * 30) burst(f.x, 1.15, f.z, '#ffffff', 1, { glow: false, speed: 1.3, up: 1.9, g: -0.6, t: 1, size: 0.35, spread: 0.2 }); }
    else { f.hop -= dt; const d = Math.hypot(f.x - G.P.pos.x, f.z - G.P.pos.z); if (f.hop < 0) { f.hop = d < 5 ? 0.75 : 1.6; for (let t = 0; t < 8; t++) { const a = Math.random() * TAU, nx = f.x + Math.cos(a) * 1.7, nz = f.z + Math.sin(a) * 1.7; if (!G.hits(nx, 0, nz) && Object.values(G.rooms).some((q) => q.contains(nx, nz)) && Math.hypot(nx - f.hx, nz - f.hz) < 4) { f.gx = nx; f.gz = nz; break; } } if (d < 9) audio.giggle(0.5); } if (f.gx !== undefined) { const kx = Math.min(1, dt * 4), dx = f.gx - f.x, dz = f.gz - f.z; f.x += dx * kx; f.z += dz * kx; if (Math.hypot(dx, dz) > 0.1) o.rotation.y = Math.atan2(-dx, -dz); o.position.set(f.x, Math.min(0.5, Math.hypot(dx, dz) * 0.4) + Math.abs(Math.sin(T * 7)) * 0.06, f.z); } f.thing.p.set(f.x, 0.4, f.z); }
    if (job === FIX) { const d = Math.hypot(f.x - G.P.pos.x, f.z - G.P.pos.z); if (d > 2.5) list.push({ c: '#ff9d3c', t: `${WHAT[f.kind]} ${Math.round(d)} m`, x: f.x, y: 1.7, z: f.z, d }); } }); if (job === FIX && g.charge <= 0 && g.shield <= 0) { const d = Math.hypot(G.P.pos.x, G.P.pos.z - 18.35); if (d > 4) list.push({ c: '#5db8ff', t: `Shield ${Math.round(d)} m`, x: 0, y: 1.9, z: 18.35, d: 999 }); }
  marks(G.S.mode === 'play' ? list.sort((a, b) => a.d - b.d) : []); G.$('dot').classList.toggle('cross', gunner()); hudText(on.length);
}
function hudText(broken) {
  const e = G.$('mission'), k = g.kind, len = MISSIONS[k][2], waves = g.all.filter((q) => q.type === 'pirate' && g.t > q.t && alive(q)).length, cores = k === 2 && g.t > g.boss.t ? g.all.filter((q) => q.type === 'core' && alive(q)).length : 0;
  const t = g.t < 0 ? `Starts in ${Math.ceil(-g.t)}` : k === 0 ? `${Math.max(0, Math.ceil(len + 2 - g.t))} s to go` : k === 1 ? `Pods ${g.pods} of 6   ${Math.max(0, Math.ceil(len + 2 - g.t))} s` : k === 3 ? `${(g.t * 0.4).toFixed(1)} km` : cores ? `The Grumpy Kraken: ${cores} weak spots left` : waves ? `${waves} pirates left` : g.t < 90 ? 'More pirates are coming' : 'Something big is coming...'; const s = e.querySelector('#mtext'); if (s.textContent !== t) s.textContent = t;
  e.querySelector('#mhull').style.width = `${clamp(g.hull, 0, 100)}%`; e.querySelector('#mhull').style.background = g.hull < 30 ? '#ff5f7a' : g.hull < 60 ? '#ffc04a' : '#7dffb0'; e.querySelector('#mshield').style.width = `${clamp(g.shield * 3.33, 0, 100)}%`; const b = `Hull ${Math.max(0, Math.ceil(g.hull))}%${broken ? `, ${broken} broken` : ''}`, h = e.querySelector('#mnote'); if (h.textContent !== b) h.textContent = b; if ((g.bt = (g.bt || 0) - 1) < 0) { g.bt = 30; buttons(); }
}
export const debug = () => ({ now: () => g, faults, plan, begin, take, launch, hear, where, host, captain, trouble, mend, me, pools, num, damage });
