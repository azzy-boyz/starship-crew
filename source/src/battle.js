// Team battles in the Splat Stadium: capture the flag, paintball, and paint the floor. Two teams, orange and blue. Robots fill the
// gaps, so it works alone too. Whoever started the battle (or, if they leave, the lowest number) moves the robots and the flags,
// and keeps the score. Everybody decides for themselves when they have been hit enough, and tells the rest.
import * as THREE from 'three';
import { AX, AY, AZ, HX, HZ, BOXES, SPOTS, TEAM, TEAMS, topAt, within, sight } from './arena.js';
import { busy as onMission } from './mission.js';
import { playing as seeking } from './seek.js';
import { playing as sneaking } from './gremlin.js';
import { burst, confetti, shadow } from './fx.js';
import { others, label } from './crew.js';
import { net, myId, sendCrew } from './net.js';
import { askCard, dropAsk } from './chat.js';
import { addDust, setTargets } from './action.js';
import { makeAvatar } from './avatar.js';
import * as mischief from './mischief.js';
import * as audio from './audio.js';

const { sfx } = audio, BOT = 9980, FULL = 6, HP = 3, REST = 2.6, SAFE = 2.2, FLAGS = 3, SPLATS = 20, TAU = Math.PI * 2, NX = HX * 2, NZ = HZ * 2, SPEED = 27, FALL = 9, BIG = 3.4;
export const MODES = [['Capture the flag', 'Take their flag and run it home. Three flags win.', 240], ['Paintball', `Splat the other team. First to ${SPLATS} wins.`, 240], ['Paint the floor', 'Cover the floor in your colour before the time runs out.', 120]];
const NAMES = ['Pip-Pop', 'Clank', 'Beeps', 'Toggle', 'Widget'], num = (s) => { let h = 7; for (const c of s) h = (h * 31 + c.charCodeAt(0)) % 9973; return h; }, clamp = (v, a, b) => Math.max(a, Math.min(b, v)), r2 = (v) => Math.round(v * 100) / 100, pick = (l) => l[Math.floor(Math.random() * l.length)];
let G, V, A, me = 0, g = null, wait = null, bots = [], bolts = [], balls, live = null, back = null, flags = [], bucket, grid = null, last = false, ui = {}, roster = null;
const O = new THREE.Object3D(), isBot = (h) => h >= BOT, foe = (t) => 1 - t, dist = (a, b) => Math.hypot(a.x - b.x, a.z - b.z);
const other = (h) => { for (const [id, o] of others) if (num(id) === h) return o; return null; };
const nameOf = (h) => (h === me ? 'You' : isBot(h) ? NAMES[h - BOT] : g?.names.get(h) || other(h)?.name || 'Someone'), say = (...a) => { if (net.crew.size) sendCrew({ t: 'act', a: [14, ...a] }); };
const here = (h) => h === me || isBot(h) || !!other(h), at = (h) => (h === me ? G.P.pos : isBot(h) ? bots[h - BOT]?.pos : other(h)?.pos), humans = () => [...g.team.keys()].filter((h) => !isBot(h) && here(h)), host = () => (here(g.boss) ? g.boss === me : Math.min(...humans()) === me);
const up = (h) => g.team.has(h) && here(h) && !(g.gone.get(h) > 0), pack = (p) => Math.floor(clamp(p.x - AX + HX, 0, NX) * 100) + Math.round(clamp(p.z - AZ + HZ, 0, NZ) * 100) / 1e4, open = (n) => { const a = Math.floor(n + 1e-6); return { x: a / 100 - HX + AX, z: (n - a) * 100 - HZ + AZ }; };
export const playing = () => !!g, onStage = () => !!V && G.S.out && G.W.loc === 'home' && G.P.pos.y > AY - 6;
// paint under your feet: your own makes you quick, theirs is sticky
export const pace = () => { if (!g || !G.P.ground) return 1; const o = A.owner(G.P.pos.x, G.P.pos.z), t = g.team.get(me), f = g.flags.some((q) => q.st === 1 && q.h === me) ? 0.95 : 1; return (o === t ? 1.22 : o >= 0 ? 0.74 : 1) * f; };

// ---------- starting
const cannot = () => { const { S, W } = G; return g || wait ? 'You are already playing.' : !S.out && !W.powered ? 'The ship needs power first. Put the three power cells in the reactor.' : S.jump || S.leave ? 'Wait until the ship has arrived.' : seeking() ? 'Finish hide and seek first.' : sneaking() ? 'Finish the imposter game first.' : onMission() ? 'Finish the mission first.' : G.racing() ? 'Finish the race first.' : ''; };
export function openBattle() {
  const { el, closePanel } = G; if (g) return G.panel('Team battle', (b) => { b.append(el('p', `You are on the ${TEAMS[g.team.get(me)]} team.`)); const q = el('button', 'Leave the battle', 'wide'); q.onclick = () => { closePanel(); leave(); }; b.append(q); }); const no = cannot(); if (no) return G.toast(no);
  let who = net.crew.size ? 1 : 0; G.panel('Team battles', (b) => {
    if (live && performance.now() - live.at < 5000) { const q = el('button', 'Join the battle that is on now', 'main wide'); q.onclick = () => { closePanel(); if (cannot()) return; live.asked = live.h; say(11, me + 1); G.toast('Asking to join...'); }; b.append(q); }
    b.append(el('p', 'Three against three in the Splat Stadium. Your zapper shoots paint here. Three hits and you are splatted.'));
    if (net.crew.size) { const row = el('div', '', 'pickrow'), set = (i) => { who = i; [...row.children].forEach((c, k) => c.classList.toggle('sel', k === i)); }; ['With robots', `With everyone (${net.crew.size + 1})`].forEach((t, i) => { const q = el('button', t); q.onclick = () => set(i); row.append(q); }); b.append(row); set(1); }
    MODES.forEach(([n, d], i) => { const q = el('button', n, `wide${i ? '' : ' main'}`); q.onclick = () => { closePanel(); who ? invite(i) : solo(i); }; b.append(q, el('p', d, 'note')); });
    if (!onStage()) { const q = el('button', 'Just visit the stadium', 'wide'); q.onclick = () => { closePanel(); travel(); stand(Math.random() < 0.5 ? 0 : 1); }; b.append(q); }
  }); G.$('panel').className = 'seek';
}
const dice = () => 1 + Math.floor(Math.random() * 9000);
function solo(mode) { const no = cannot(); if (no) return G.toast(no); begin(dice(), mode, new Map([[me, Math.random() < 0.5 ? 0 : 1]]), me); }
function invite(mode) { const no = cannot(); if (no) return G.toast(no); const round = dice(); wait = { round, mode, host: true, in: new Set([me]), t: 0 }; say(0, round, mode); sfx.horn(); G.toast('Asking everyone to play.'); }
// robots take the empty places. The same on every device, because it only depends on who is on which team
function fill(team) { const n = [0, 0]; for (const t of team.values()) n[t]++; const all = new Map(team), size = Math.max(FULL / 2, ...n); let i = 0; while (i < NAMES.length && (n[0] < size || n[1] < size)) { const t = n[0] < n[1] || (n[0] === n[1]) ? 0 : 1; if (n[t] >= size) break; all.set(BOT + i++, t); n[t]++; } return all; }
function tellRoster() { const l = [...g.team].filter(([h]) => !isBot(h)); for (let i = 0; i < l.length; i += 5) say(9, g.round, ...l.slice(i, i + 5).map(([h, t]) => (h + 1) * (t ? -1 : 1))); say(2, g.round, g.mode, l.length, Math.ceil(g.t)); }
function travel() { const { S, W, P } = G; if (!back && !onStage()) back = { loc: W.loc, out: S.out, x: P.pos.x, y: P.pos.y, z: P.pos.z, yaw: P.yaw }; if (S.out && W.loc !== 'home') G.goIn(true); if (W.loc !== 'home') G.arrive('home'); if (!S.out) G.goOut(true); V = G.world(); A = V.arena; ready(); G.blink(); }
function goBack() { const { P } = G, b = back; back = null; G.blink(); if (!b) return down(); if (b.loc !== 'home' || !b.out) G.goIn(true); if (G.W.loc !== b.loc) G.arrive(b.loc); if (b.out && !G.S.out) G.goOut(true); P.pos.set(b.x, b.y, b.z); P.vel.set(0, 0, 0); P.yaw = P.face = b.yaw; G.objective(); }
function down() { const { P } = G; back = null; P.pos.set(66, G.world().height(66, -12) + 0.2, -12); P.vel.set(0, 0, 0); G.blink(); sfx.air(); }
function stand(t, i = 0) { const { P } = G, s = t ? 1 : -1; P.pos.set(AX + s * 23, AY + 0.4, AZ + [0, -2.2, 2.2, -4.5, 4.5][i % 5]); P.vel.set(0, 0, 0); P.yaw = P.face = s * Math.PI / 2; P.pitch = 0; P.fly = null; P.flop = null; }
function ready() {
  if (flags.length) return; balls = new THREE.InstancedMesh(new THREE.SphereGeometry(0.13, 12, 9), new THREE.MeshBasicMaterial(), 70); balls.frustumCulled = false; balls.count = 0; balls.setColorAt(0, new THREE.Color()); V.group.add(balls);
  for (const t of [0, 1]) { const o = new THREE.Group(), pole = new THREE.Mesh(new THREE.CylinderGeometry(0.05, 0.05, 2.5, 10).translate(0, 1.25, 0), new THREE.MeshBasicMaterial({ color: '#f3f1ee' })), geo = new THREE.PlaneGeometry(1.3, 0.8, 10, 1).translate(0.68, 2.05, 0), cloth = new THREE.Mesh(geo, new THREE.MeshBasicMaterial({ color: new THREE.Color(TEAM[t]).multiplyScalar(1.1), side: THREE.DoubleSide })), knob = new THREE.Mesh(new THREE.SphereGeometry(0.1, 12, 9).translate(0, 2.55, 0), new THREE.MeshBasicMaterial({ color: '#ffd04a' })); o.add(pole, cloth, knob); o.visible = false; V.group.add(o); const beam = new THREE.Mesh(new THREE.CylinderGeometry(0.5, 0.5, 24, 16, 1, true).translate(0, 12, 0), new THREE.MeshBasicMaterial({ color: TEAM[t], transparent: true, opacity: 0.22, depthWrite: false, side: THREE.DoubleSide, blending: THREE.AdditiveBlending, fog: false })); o.add(beam); flags.push({ o, cloth, beam, base: geo.attributes.position.array.slice() }); }
  bucket = new THREE.Group(); const b = new THREE.Mesh(new THREE.CylinderGeometry(0.42, 0.32, 0.62, 20), new THREE.MeshBasicMaterial({ color: '#ffd04a' })), c = new THREE.Mesh(new THREE.CylinderGeometry(0.38, 0.38, 0.06, 20).translate(0, 0.32, 0), new THREE.MeshBasicMaterial({ color: '#ff5ab0' })), h = new THREE.Mesh(new THREE.TorusGeometry(0.4, 0.03, 8, 20, Math.PI).translate(0, 0.3, 0), new THREE.MeshBasicMaterial({ color: '#f3f1ee' })); bucket.add(b, c, h); bucket.visible = false; V.group.add(bucket);
}
function begin(round, mode, team, boss, left) {
  // the same round again means that somebody joined or left: keep everything else
  const again = g?.round === round; if (!again) { wait = null; dropAsk('battle'); G.$('task').hidden = true; const { P } = G; if (!G.$('panel').hidden) G.closePanel(); travel(); P.duck = false; G.setBoard(false); G.dance(false); A.wipe(); bolts = []; for (const f of flags) f.o.visible = mode === 0;
    g = { round, mode, boss, t: left ?? MODES[mode][2], score: [0, 0], flags: [0, 1].map(() => ({ st: 0, h: 0, x: 0, z: 0, t: 0 })), gone: new Map(), safe: new Map(), names: new Map(), tally: new Map(), hp: HP, hurtT: 0, tick: 0, moves: 0, bucket: 12, big: false, count: left === undefined || left > MODES[mode][2] - 4 ? 3.4 : 0 }; for (const [id, o] of others) g.names.set(num(id), o.name); }
  g.team = fill(team); g.boss = boss; const keep = new Map(bots.map((b) => [b.h, b])); const now = [...g.team].filter(([h]) => isBot(h)); for (const b of bots) if (again === false || !now.some(([h, t]) => h === b.h && t === b.t)) { b.o.removeFromParent(); keep.delete(b.h); }
  const seat = [0, 0]; for (const [h, t] of [...g.team].sort((a, b) => a[0] - b[0])) { const n = seat[t]++; if (h === me && !again) { stand(t, n); g.seat = n; } if (isBot(h) && !keep.has(h)) { const av = makeAvatar(TEAM[t]), tag = label(NAMES[h - BOT]); tag.position.y = 2.02; av.group.add(tag); G.people.add(av.group); const b = { h, t, av, o: av.group, pos: av.group.position, way: [], think: 0, cool: 1 + Math.random(), hp: HP, face: t ? Math.PI / 2 : -Math.PI / 2, look: 0, speed: 0, seat: n, aimT: 0, foe: 0, side: 1, role: n }; put(b); keep.set(h, b); } }
  bots = now.map(([h]) => keep.get(h)).sort((a, b) => a.h - b.h); if (again) { hud(true); return; }
  const t = g.team.get(me); G.avatar.tint(TEAM[t]); G.$('battle').hidden = false; document.body.classList.add('onbattle'); hud(true); G.objective(); card(`${TEAMS[t]} team!`, MODES[mode][1], TEAM[t]); mischief.count('battles');
}
const put = (b) => { const s = b.t ? 1 : -1; b.pos.set(AX + s * 23, AY + 0.35, AZ + [0, -2.2, 2.2, -4.5, 4.5][b.seat % 5]); b.way = []; b.hp = HP; };
function card(a, b, c) { const e = G.$('splash'); e.style.setProperty('--c', c); e.children[0].textContent = a; e.children[1].textContent = b; e.hidden = false; e.classList.remove('on'); void e.offsetWidth; e.classList.add('on'); clearTimeout(card.t); card.t = setTimeout(() => { e.hidden = true; }, 3400); }
function leave() { if (!g) return; say(4, g.round); stop(); goBack(); G.toast('You left the battle.'); }
export function stop() {
  if (!g) return; g = null; bots.forEach((b) => b.o.removeFromParent()); bots = []; bolts = []; if (balls) balls.count = 0; flags.forEach((f) => { f.o.visible = false; }); if (bucket) bucket.visible = false; for (const [id, o] of others) { o.gone = false; o.av.setSuit(net.crew.get(id)?.suit || 0); } G.avatar.setSuit(G.save.suit); setTargets([]); G.marks([]); G.$('battle').hidden = true; G.$('task').hidden = true; G.$('splash').hidden = true; document.body.classList.remove('onbattle'); G.P.stun = 0; G.objective();
}

// ---------- paint in the air
// the zapper calls this instead of shooting a zap
export function fire(from, v) { if (g.count > 0 || g.over || (g.gone.get(me) > 0)) return false; const big = g.big ? 1 : 0; g.big = false; const yaw = Math.atan2(-v.x, -v.z), p = Math.asin(clamp(v.y / v.length(), -1, 1)) + 0.035; g.safe.delete(me); ball(me, from.x, from.y, from.z, yaw, p, big); say(1, r2(from.x), r2(from.y), r2(from.z), r2(yaw), r2(p), big); if (big) hud(true); return true; }
function ball(h, x, y, z, yaw, p, big) { const t = g.team.get(h); if (t === undefined || bolts.length > 66) return; const c = Math.cos(p); bolts.push({ h, team: t, own: h === me || (isBot(h) && host()), big, x, y, z, vx: -Math.sin(yaw) * c * SPEED, vy: Math.sin(p) * SPEED, vz: -Math.cos(yaw) * c * SPEED, t: 0, drip: 0.05 }); const d = Math.hypot(x - G.P.pos.x, z - G.P.pos.z); if (d < 24) sfx.bubble?.(); }
function land(b, x, y, z, nx, nz, floor) {
  const c = TEAM[b.team]; burst(x, y + 0.1, z, c, b.big ? 60 : 12, { glow: false, speed: b.big ? 8 : 3, up: b.big ? 6 : 2.4, size: b.big ? 0.32 : 0.2, t: 0.6 }); if (floor || b.big) A.splat(x, z, b.big ? BIG : 1.15, b.team); if (!floor) { A.mark(x, clamp(y, AY + 0.4, AY + 9), z, nx, nz, b.big ? 1.4 : 0.62, b.team); if (!b.big && y < AY + 3) A.splat(x + nx * 0.6, z + nz * 0.6, 0.7, b.team); }
  if (b.big) { sfx.splat(); if (dist({ x, z }, G.P.pos) < 16) G.S.shake = 0.35; if (b.own) for (const [h, t] of g.team) if (t !== b.team && up(h)) { const p = at(h); if (Math.hypot(p.x - x, p.z - z) < BIG && Math.abs(p.y - y) < 3) strike(h, b.h, 3); } }
}
function fly(dt) {
  for (const b of bolts) { const n = 2; for (let i = 0; i < n && !b.dead; i++) { const s = dt / n, ox = b.x, oy = b.y, oz = b.z; b.vy -= FALL * s; b.x += b.vx * s; b.y += b.vy * s; b.z += b.vz * s; b.t += s;
    if (b.y < AY + 4 && (b.drip -= s) < 0) { b.drip = 0.085; if (topAt(b.x, b.z) < b.y) A.splat(b.x, b.z, 0.55, b.team); }
    for (const [h, t] of g.team) { if (t === b.team || !up(h)) continue; const p = at(h); if (p && Math.hypot(p.x - b.x, p.z - b.z) < 0.62 && b.y > p.y - 0.1 && b.y < p.y + 2) { b.dead = true; land(b, b.x, b.y, b.z, 0, 0, b.big); burst(b.x, b.y, b.z, TEAM[b.team], 16, { glow: false, speed: 3, up: 3, size: 0.22 }); if (b.own && !b.big) strike(h, b.h, 1); break; } }
    if (b.dead) break; if (b.y < AY + 0.02 || !within(b.x, b.z, 0.05) || b.t > 2.4) { b.dead = true; if (b.y < AY + 0.1) land(b, b.x, AY, b.z, 0, 0, true); else if (b.t <= 2.4) land(b, clamp(b.x, AX - HX, AX + HX), b.y, clamp(b.z, AZ - HZ, AZ + HZ), 0, 0, b.y < AY + 2); break; }
    for (const c of BOXES) if (b.x > c.x0 && b.x < c.x1 && b.z > c.z0 && b.z < c.z1 && b.y < c.y1) { b.dead = true; if (oy >= c.y1) land(b, b.x, c.y1, b.z, 0, 0, true); else { const w = ox <= c.x0 ? [c.x0, oz, -1, 0] : ox >= c.x1 ? [c.x1, oz, 1, 0] : oz <= c.z0 ? [ox, c.z0, 0, -1] : [ox, c.z1, 0, 1]; land(b, w[0], oy, w[1], w[2], w[3], false); } break; }
  } }
  bolts = bolts.filter((b) => !b.dead); let i = 0; for (const b of bolts) { O.position.set(b.x, b.y, b.z); O.rotation.set(0, 0, 0); O.scale.setScalar(b.big ? 3 : 1); O.updateMatrix(); balls.setMatrixAt(i, O.matrix); balls.setColorAt(i++, tint[b.team]); } balls.count = i; balls.instanceMatrix.needsUpdate = true; balls.instanceColor.needsUpdate = true;
}
const tint = TEAM.map((c) => new THREE.Color(c).multiplyScalar(1.15));

// ---------- being hit
function strike(h, by, n) { if (g.over) return; if (h === me) wound(by, n); else if (isBot(h) && host()) botHit(h, by, n); else say(5, h, by, n); if (by === me) { sfx.hit(); g.mark = 0.18; } }
function wound(by, n) { if (g.gone.get(me) > 0 || g.safe.get(me) > 0 || g.over) return; g.hp -= n; g.hurtT = 0; G.S.shake = 0.3; sfx.ouch(); const f = G.$('hurt'); f.classList.remove('on'); void f.offsetWidth; f.classList.add('on'); hud(true); if (g.hp <= 0) { const p = pack(G.P.pos); say(7, me, by, p); out(me, by, p); } }
function botHit(h, by, n) { const b = bots[h - BOT]; if (!b || g.gone.get(h) > 0 || g.safe.get(h) > 0) return; b.hp -= n; b.heal = 0; if (Math.random() < 0.7) b.foe = by; if (b.hp <= 0) { const p = pack(b.pos); say(7, h, by, p); out(h, by, p); } }
function out(h, by, where) {
  const t = g.team.get(h), w = open(where), y = topAt(w.x, w.z); if (t === undefined || g.gone.get(h) > 0) return; g.gone.set(h, REST); g.safe.delete(h); burst(w.x, y + 0.9, w.z, TEAM[foe(t)], 70, { glow: false, speed: 6, up: 6, size: 0.34, t: 0.9 }); A.splat(w.x, w.z, 2, foe(t)); if (Math.hypot(w.x - G.P.pos.x, w.z - G.P.pos.z) < 26) sfx.splat(); const k = g.tally.get(by) || { s: 0, f: 0 }; k.s++; g.tally.set(by, k);
  if (host()) { const f = g.flags[foe(t)]; if (g.mode === 0 && f.st === 1 && f.h === h) { f.st = 2; f.x = w.x; f.z = w.z; f.t = 12; g.tick = 0; } if (g.mode === 1) { g.score[foe(t)]++; g.tick = 0; } }
  if (h === me) { stand(t, g.seat); g.hp = HP; g.big = false; G.blink(); G.P.stun = REST; G.toast(`${nameOf(by)} splatted you!`); } else if (isBot(h)) { put(bots[h - BOT]); } if (by === me) { mischief.count('splats'); addDust(1); G.toast(`You splatted ${nameOf(h)}!`); } hud(true);
}

// ---------- the one who keeps the score
function referee(dt) {
  const F = g.flags; if (g.mode === 0) for (const t of [0, 1]) { const f = F[t]; if (f.st === 1 && !up(f.h)) { const p = at(f.h); f.st = p ? 2 : 0; if (p) { f.x = p.x; f.z = p.z; f.t = 12; } g.tick = 0; } if (f.st === 2 && (f.t -= dt) < 0) { f.st = 0; g.tick = 0; }
    for (const [h, w] of g.team) { if (!up(h)) continue; const p = at(h), q = f.st === 2 ? f : { x: AX + SPOTS[t][0], z: AZ }; if (p.y < AY - 3) continue; if (w !== t && f.st !== 1 && dist(p, q) < 1.5) { f.st = 1; f.h = h; g.tick = 0; } else if (w === t && f.st === 2 && dist(p, f) < 1.5) { f.st = 0; g.tick = 0; } else if (w !== t && f.st === 1 && f.h === h && dist(p, { x: AX + SPOTS[w][0], z: AZ }) < 2.4) { f.st = 0; g.score[w]++; const k = g.tally.get(h) || { s: 0, f: 0 }; k.f++; g.tally.set(h, k); say(10, h, w); scored(h, w); g.tick = 0; } } }
  if (g.mode === 2) g.score = A.count.map((n) => Math.min(99, Math.round((n / A.total) * 100)));
  g.bucket -= dt; if (g.bucket <= 0) for (const h of g.team.keys()) if (up(h) && dist(at(h), { x: AX, z: AZ }) < 1.5 && at(h).y > AY + 0.8) { g.bucket = 26; say(8, h); bigFor(h); g.tick = 0; break; }
  if ((g.tick -= dt) <= 0) { g.tick = 1; say(6, g.score[0] * 100 + g.score[1], Math.max(0, Math.ceil(g.t)) + (g.bucket <= 0 ? 1000 : 0), F[0].st, F[0].st === 1 ? F[0].h : F[0].st ? pack(F[0]) : 0, F[1].st, F[1].st === 1 ? F[1].h : F[1].st ? pack(F[1]) : 0); show(); }
  const need = [FLAGS, SPLATS, 1e3][g.mode]; if (g.t <= 0 || g.score.some((s) => s >= need)) { say(12, g.score[0] * 100 + g.score[1]); end(); }
}
function scored(h, t) { const p = { x: AX + SPOTS[t][0], z: AZ }; confetti(p.x, AY + 2.5, p.z); A.cheer(); const mine = g.team.get(me) === t; mine ? sfx.win() : sfx.wrong(); G.toast(h === me ? 'You scored a flag! 5 stardust.' : `${nameOf(h)} scored a flag for ${TEAMS[t]}!`); if (h === me) { addDust(5); mischief.count('flags'); } }
function bigFor(h) { if (h === me) { g.big = true; sfx.power(); G.toast('Giant paint bucket! Your next shot is a HUGE splat.'); } else if (isBot(h)) bots[h - BOT].big = true; hud(true); }
// notices what changed since last time, and says it
let seen = ''; function show() { if (g.mode !== 0) return; const now = g.flags.map((f) => `${f.st}${f.st === 1 ? `:${f.h}` : ''}`), was = seen.split('|'); if (now.join('|') === seen) return; seen = now.join('|'); const my = g.team.get(me); now.forEach((s, t) => { if (s === was[t] || !was[t]) return; const f = g.flags[t]; if (f.st === 1) { sfx.pick(); G.toast(f.h === me ? 'You have their flag! Run home!' : t === my ? `${nameOf(f.h)} took your flag! Stop them!` : `${nameOf(f.h)} has their flag. Protect them!`); if (t === my) sfx.horn(); } else if (f.st === 2) G.toast(t === my ? 'Your flag was dropped. Touch it to send it home!' : 'Their flag was dropped. Grab it!'); else if (was[t][0] === '2') G.toast(t === my ? 'Your flag is safe at home.' : 'Their flag went home.'); }); hud(true); }
function end() {
  if (g.over) return; g.over = 1; const [a, b] = g.score, t = g.team.get(me), w = a === b ? -1 : a > b ? 0 : 1, won = w === t; A.cheer(); won ? sfx.win() : sfx.horn(); for (let i = 0; i < 4; i++) confetti(AX + (Math.random() - 0.5) * 20, AY + 4, AZ + (Math.random() - 0.5) * 10); card(w < 0 ? 'A draw!' : `${TEAMS[w]} wins!`, g.mode === 2 ? `${a}% orange, ${b}% blue` : `${a} to ${b}`, w < 0 ? '#8a5fd0' : TEAM[w]);
  const dust = won ? 15 : w < 0 ? 10 : 6; addDust(dust); if (won) mischief.count('bwin'); const rows = [...g.team].map(([h, q]) => ({ n: nameOf(h), t: q, ...(g.tally.get(h) || { s: 0, f: 0 }) })).sort((x, y) => y.f * 4 + y.s - x.f * 4 - x.s), mode = g.mode, boss = host(), all = humans().length > 1;
  setTimeout(() => { if (!g?.over) return; const { el, closePanel } = G; stop(); G.panel(w < 0 ? 'A draw!' : won ? 'Your team wins!' : `${TEAMS[w]} wins!`, (p) => { p.append(el('p', `You earned ${dust} stardust.`)); for (const r of rows) { const d = el('div', '', 'person'), q = el('div'), dot = el('i', '', 'dot'); dot.style.background = TEAM[r.t]; q.append(el('b', r.n), el('span', `${r.s} splat${r.s === 1 ? '' : 's'}${mode === 0 ? `, ${r.f} flag${r.f === 1 ? '' : 's'}` : ''}`)); d.append(dot, q); p.append(d); } const x = el('button', 'Leave the stadium', 'wide'); x.onclick = () => { closePanel(); goBack(); }; if (boss || !all) { const y = el('button', 'Play again', 'main wide'); y.onclick = () => { closePanel(); all && net.crew.size ? invite(mode) : solo(mode); }; p.append(y); } p.append(x); }); G.$('panel').className = 'seek'; }, 3800);
}

// ---------- messages: [14, what, ...]
export function hear(a, id, name) {
  const h = num(id), [, k, x, y, z, w, u, v] = a;
  if (k === 0) { if (cannot()) return; askCard({ key: 'battle', title: 'Join a team battle?', name, note: `${name} is starting ${MODES[y]?.[0].toLowerCase() || 'a battle'} in the Splat Stadium.`, yes: () => { if (cannot()) return; wait = { round: x, t: 0, boss: h }; say(3, x); G.toast('You are in. It starts in a few seconds.'); }, no: () => {} }); setTimeout(() => dropAsk('battle'), 11500); return; }
  if (k === 3) { if (wait?.host && wait.round === x) { wait.in.add(h); G.toast(`${name} is in!`); } return; }
  if (k === 9) { if (roster?.round !== x || roster.h !== h) roster = { round: x, h, team: new Map() }; for (const n of a.slice(3)) if (n) roster.team.set(Math.abs(n) - 1, n < 0 ? 1 : 0); return; }
  if (k === 2) { const r = roster; if (r?.round !== x || r.h !== h || r.team.size < z || !MODES[y]) return; roster = null; if (!r.team.has(me)) return; if (g ? g.round !== x : !(wait?.round === x || live?.asked === h)) return; begin(x, y, r.team, h, w); return; }
  if (k === 6 && !g) { live = { at: performance.now(), h, asked: live?.asked }; return; }
  if (k === 11) { if (!g || !host() || g.over || g.team.has(x - 1) || x - 1 !== h) return; const n = [0, 0]; const real = new Map([...g.team].filter(([q]) => !isBot(q) && here(q))); for (const t of real.values()) n[t]++; real.set(h, n[0] <= n[1] ? 0 : 1); g.names.set(h, name); G.toast(`${name} joined the battle!`); begin(g.round, g.mode, real, me); tellRoster(); g.tick = 0; return; }
  if (!g || !g.team.has(h)) return; const boss = h === g.boss || !here(g.boss);
  if (k === 1) ball(h, x, y, z, w, u, v); else if (k === 13 && boss) ball(BOT + Math.floor(x / 2), open(y).x, z, open(y).z, w, u, x % 2); else if (k === 4) gone(h, name); else if (k === 5) { if (x === me) wound(y, z); else if (isBot(x) && host()) botHit(x, y, z); } else if (k === 7) { if (x === h || (isBot(x) && boss)) out(x, y, z); } else if (k === 8 && boss) bigFor(x);
  else if (k === 10 && boss) { const q = g.tally.get(x) || { s: 0, f: 0 }; q.f++; g.tally.set(x, q); scored(x, y); } else if (k === 12 && boss) { g.score = [Math.floor(x / 100), x % 100]; end(); }
  else if (k === 6 && boss && !host()) { g.score = [Math.floor(x / 100), x % 100]; const left = y % 1000; if (Math.abs(left - g.t) > 1.5) g.t = left; g.bucket = y >= 1000 ? 0 : 5; [[z, w], [u, v]].forEach(([s, n], t) => { const f = g.flags[t]; f.st = s; if (s === 1) f.h = n; else if (s === 2) Object.assign(f, open(n)); }); show(); hud(true); }
}
// where the robots are, sent often: [15, robot, robot, ...]
export function hearBots(a, id) { if (!g || num(id) !== g.boss || host()) return; a.slice(1).forEach((n, i) => { const b = bots[i]; if (b) { const p = open(n); b.to = p; if (dist(b.pos, p) > 5) b.pos.set(p.x, topAt(p.x, p.z), p.z); } }); }
function gone(h, name) { if (!g.team.has(h)) return; G.toast(`${name || nameOf(h)} left the battle.`); g.team.delete(h); if (g.boss === h) g.boss = Math.min(...humans()); if (host() && !g.over) { begin(g.round, g.mode, new Map([...g.team].filter(([q]) => !isBot(q) && here(q))), me); tellRoster(); g.tick = 0; } }

// ---------- robots
const cellOf = (x, z) => clamp(Math.floor(x - AX + HX), 0, NX - 1) + clamp(Math.floor(z - AZ + HZ), 0, NZ - 1) * NX, spotOf = (k) => [AX - HX + (k % NX) + 0.5, AZ - HZ + Math.floor(k / NX) + 0.5];
function chart() { grid = new Float32Array(NX * NZ); for (let k = 0; k < NX * NZ; k++) { const [x, z] = spotOf(k); grid[k] = Math.max(topAt(x, z, 0.12), topAt(x - 0.3, z - 0.3), topAt(x + 0.3, z + 0.3), topAt(x + 0.3, z - 0.3), topAt(x - 0.3, z + 0.3)) - AY; } }
function path(p, x, z) {
  const a = cellOf(p.x, p.z), b = cellOf(x, z), from = new Int32Array(NX * NZ).fill(-1), q = [b]; from[b] = b; for (let n = 0; n < q.length && from[a] < 0; n++) { const c = q[n], cx = c % NX; for (const [dx, dz] of [[1, 0], [-1, 0], [0, 1], [0, -1], [1, 1], [1, -1], [-1, 1], [-1, -1]]) { const nx = cx + dx, k = c + dx + dz * NX; if (nx < 0 || nx >= NX || k < 0 || k >= NX * NZ || from[k] >= 0 || Math.abs(grid[k] - grid[c]) > 0.45 || (dx && dz && (Math.abs(grid[c + dx] - grid[c]) > 0.1 || Math.abs(grid[c + dz * NX] - grid[c]) > 0.1))) continue; from[k] = c; q.push(k); } }
  if (from[a] < 0) return []; const o = []; for (let k = a; k !== b; k = from[k]) if (k !== a) o.push(spotOf(k)); o.push(spotOf(b)); return o;
}
const floorSpot = () => { for (let i = 0; i < 60; i++) { const k = Math.floor(Math.random() * NX * NZ); if (grid[k] < 0.5) return spotOf(k); } return [AX, AZ + 6]; };
function decide(b) {
  const F = g.flags, home = SPOTS[b.t], theirs = F[foe(b.t)], ours = F[b.t]; let to = null; b.aimAt = null;
  if (g.mode === 0) { if (theirs.st === 1 && theirs.h === b.h) to = [AX + home[0], AZ]; else if (ours.st === 2 && dist(b.pos, ours) < 16) to = [ours.x, ours.z]; else if (ours.st === 1 && (b.role !== 1 || Math.random() < 0.4) && at(ours.h)) { const p = at(ours.h); to = [p.x, p.z]; b.foe = ours.h; } else if (b.role === 2 && Math.random() < 0.75) to = [AX + home[0] * (0.55 + Math.random() * 0.3), AZ + (Math.random() - 0.5) * 18]; else if (theirs.st !== 1) to = theirs.st === 2 ? [theirs.x, theirs.z] : Math.random() < 0.2 ? [AX - home[0] * Math.random() * 0.8, AZ + (Math.random() - 0.5) * 26] : [AX - home[0], AZ]; else { const p = at(theirs.h); to = p ? [p.x + (Math.random() - 0.5) * 5, p.z + (Math.random() - 0.5) * 5] : floorSpot(); } }
  else if (g.mode === 2) { let s = 1e9; for (let i = 0; i < 26; i++) { const c = floorSpot(), d = dist(b.pos, { x: c[0], z: c[1] }) + (A.owner(...c) === b.t ? 60 : 0) + (A.owner(...c) < 0 ? 3 : 0); if (d < s) { s = d; to = c; } } }
  else { let s = 1e9; for (const [h, t] of g.team) if (t !== b.t && up(h)) { const p = at(h), d = dist(b.pos, p) + Math.random() * 14; if (d < s) { s = d; to = [p.x, p.z]; } } to = Math.random() < 0.3 || !to ? floorSpot() : [clamp(to[0] + (Math.random() - 0.5) * 9, AX - HX + 1, AX + HX - 1), clamp(to[1] + (Math.random() - 0.5) * 9, AZ - HZ + 1, AZ + HZ - 1)]; }
  if (g.bucket <= 0 && !b.big && dist(b.pos, { x: AX, z: AZ }) < 13 && Math.random() < 0.6) to = [AX, AZ]; b.way = path(b.pos, to[0], to[1]); if (!b.way.length) b.way = path(b.pos, ...floorSpot()); b.think = 1.4 + Math.random() * 1.8;
}
function brain(b, dt) {
  if (g.gone.get(b.h) > 0 || g.count > 0 || g.over) { b.speed = 0; return; } b.heal = (b.heal || 0) + dt; if (b.heal > 4 && b.hp < HP) { b.hp = HP; }
  if ((b.think -= dt) < 0 || (!b.way.length && b.think < 1)) decide(b);
  // who can it see?
  if ((b.lookT = (b.lookT || 0) - dt) < 0) { b.lookT = 0.35; let best = null, s = 17; for (const [h, t] of g.team) { if (t === b.t || !up(h) || g.safe.get(h) > 0) continue; const p = at(h), d = dist(b.pos, p) - (h === b.foe ? 5 : 0); if (d < s && sight(b.pos.x, b.pos.y + 1.4, b.pos.z, p.x, p.y + 1.1, p.z)) { s = d; best = h; } } if (best !== b.sees) { b.sees = best; b.cool = Math.max(b.cool, 0.45 + Math.random() * 0.4); } if (Math.random() < 0.15) b.side = -b.side; }
  const w = b.way[0], own = A.owner(b.pos.x, b.pos.z), carry = g.flags[foe(b.t)].st === 1 && g.flags[foe(b.t)].h === b.h, sp = 4.3 * (own === b.t ? 1.18 : own >= 0 ? 0.76 : 1) * (carry ? 1.04 : 1); let mx = 0, mz = 0; if (w) { const dx = w[0] - b.pos.x, dz = w[1] - b.pos.z, d = Math.hypot(dx, dz); if (d < 0.45) b.way.shift(); else { mx = dx / d; mz = dz / d; } }
  b.pos.x += mx * sp * dt; b.pos.z += mz * sp * dt; b.speed += ((mx || mz ? sp : 0) - b.speed) * Math.min(1, dt * 9); b.pos.y += (topAt(b.pos.x, b.pos.z) - b.pos.y) * Math.min(1, dt * 14); b.cool -= dt;
  const p = b.sees !== null && b.sees !== undefined && up(b.sees) ? at(b.sees) : null; if (p) { const d = Math.max(1, dist(b.pos, p)), miss = 0.085 + 0.03 * Math.random(), yaw = Math.atan2(-(p.x - b.pos.x), -(p.z - b.pos.z)); b.want = yaw; if (b.cool < 0) { b.cool = (0.75 + Math.random() * 0.6) * (g.mode ? 1 : 1.5); const e = () => (Math.random() + Math.random() - 1) * miss * 2.2; shoot(b, yaw + e(), Math.atan2(p.y + 1 - b.pos.y - 1.35, d) + (FALL * d) / (2 * SPEED * SPEED) + e() * 0.6); } }
  else { b.want = mx || mz ? Math.atan2(-mx, -mz) : b.face; if (b.cool < 0 && (mx || mz)) { b.cool = g.mode === 2 ? 0.42 + Math.random() * 0.25 : 1.1 + Math.random(); shoot(b, b.want + (Math.random() - 0.5) * 0.7, g.mode === 2 ? -0.12 - Math.random() * 0.2 : -0.1); } }
}
function shoot(b, yaw, p) { const big = b.big ? 1 : 0; b.big = false; b.shotT = 1; const x = b.pos.x - Math.sin(yaw) * 0.6, z = b.pos.z - Math.cos(yaw) * 0.6, y = b.pos.y + 1.3; ball(b.h, x, y, z, yaw, p, big); say(13, (b.h - BOT) * 2 + big, pack({ x, z }), r2(y), r2(Math.atan2(Math.sin(yaw), Math.cos(yaw))), r2(p)); }
function drawBot(b, dt, boss) { if (!boss && b.to) { const dx = b.to.x - b.pos.x, dz = b.to.z - b.pos.z, d = Math.hypot(dx, dz), v = Math.min(8, d * 6), k = d > 0.01 ? Math.min(1, (v * dt) / d) : 0; b.pos.x += dx * k; b.pos.z += dz * k; b.pos.y += (topAt(b.pos.x, b.pos.z) - b.pos.y) * Math.min(1, dt * 14); b.speed += (v - b.speed) * Math.min(1, dt * 6); if (d > 0.15) b.want = Math.atan2(-dx, -dz); }
  b.shotT = Math.max(0, (b.shotT || 0) - dt); if (b.want !== undefined) b.face += Math.atan2(Math.sin(b.want - b.face), Math.cos(b.want - b.face)) * Math.min(1, dt * 9); b.o.rotation.y = b.face; b.o.visible = !(g.gone.get(b.h) > 0) && (G.S.third || dist(b.pos, G.P.pos) > 0.85 || Math.abs(b.pos.y - G.P.pos.y) > 1.5); b.av.update(dt, b.speed, { aim: b.shotT > 0 || b.sees != null }); if (b.o.visible) shadow(b.pos.x, b.pos.y, b.pos.z, 0.6, null); }

// ---------- on the screen
function hud(now) { if (!g || (!now && (ui.t = (ui.t || 0) - 1) > 0)) return; ui.t = 10; const $ = G.$, s = Math.max(0, Math.ceil(g.t)), pc = g.mode === 2 ? '%' : ''; $('bora').textContent = g.score[0] + pc; $('bblu').textContent = g.score[1] + pc; $('btime').textContent = `${Math.floor(s / 60)}:${String(s % 60).padStart(2, '0')}`; $('btime').classList.toggle('hot', s <= 10); const t = g.team.get(me); $('battle').dataset.t = t; const e = $('bpips'), k = `${g.hp}${g.big}`; if (e.dataset.k !== k) { e.dataset.k = k; e.replaceChildren(...Array.from({ length: HP }, (_, i) => { const q = document.createElement('i'); if (i >= g.hp) q.className = 'off'; return q; })); if (g.big) { const q = document.createElement('b'); q.textContent = 'GIANT SPLAT'; e.append(q); } } }
export const goal = () => { if (!g) return onStage() ? ['Splat Stadium', 'Start a team battle at the blue screen by the edge, or take the lift down.'] : null; const f = g.flags[foe(g.team.get(me))], mine = g.flags[g.team.get(me)]; return ['Team battle', g.mode === 0 ? (f.st === 1 && f.h === me ? 'Run back to your own base with the flag!' : mine.st === 1 ? 'They have your flag! Splat the one who carries it.' : 'Take their flag and bring it back to your base.') : g.mode === 1 ? `Splat the other team. First to ${SPLATS} wins.` : 'Paint as much of the floor as you can.']; };

export function setupBattle(game) { G = game; me = num(myId); G.battle = { playing, fire, onStage }; const s = G.spots.battle; if (s) G.thing(s, () => (g ? 'Team battle' : 'Team battles'), openBattle, { r: 2.6 }); }
// called when Wobbleton is built
export function stageThings(T, world) { const y = AY + 1.5; for (const s of [-1, 1]) { T([AX + s * 25.4, y, AZ + s * 6], () => 'Start a team battle', openBattle, { r: 3, when: () => !g }); T([AX + s * 25.4, y, AZ + s * -6], () => 'Take the lift down', () => { back = null; down(); }, { r: 3, when: () => !g }); } T([62, world.height(62, -13) + 1.4, -13], () => 'Go up to the Splat Stadium', () => { V = world; A = V.arena; ready(); stand(Math.random() < 0.5 ? 0 : 1); G.blink(); sfx.jet(); G.objective(); }, { r: 3 }); }

export function tickBattle(dt, T) {
  const { S, P } = G;
  if (wait) { wait.t += dt; const e = G.$('task'), w = wait; e.hidden = false; e.textContent = `The battle starts in ${Math.max(1, Math.ceil(12 - w.t))}`; if (S.jump) { wait = null; e.hidden = true; } else if (w.host && w.t > 12) { e.hidden = true; const ppl = [...w.in].filter(here).sort(() => Math.random() - 0.5); wait = null; if (ppl.length < 2) G.toast('Nobody joined this time, so robots will play with you.'); begin(w.round, w.mode, new Map(ppl.map((h, i) => [h, i % 2])), me); if (ppl.length > 1) tellRoster(); } else if (w.t > 18) { wait = null; e.hidden = true; G.toast('The battle did not start.'); } }
  if (!V && G.W.loc === 'home' && S.out) { V = G.world(); A = V.arena; } if (A && onStage()) { A.tick(dt, T, P); if (!grid) chart(); }
  const stage = onStage(); if (stage !== !!last) { last = stage; G.objective(); if (stage && P.board) G.setBoard(false); } if (!g) return;
  if (!S.out || G.W.loc !== 'home' || S.jump) { say(4, g.round); stop(); back = null; return G.toast('You left the battle.'); }
  if (P.board) G.setBoard(false); if (P.pos.y < AY - 3 || !within(P.pos.x, P.pos.z, -1.5)) { stand(g.team.get(me), g.seat); G.blink(); }
  const boss = host(); for (const [h, v] of g.gone) if (v > 0) { const n = v - dt; g.gone.set(h, n); if (n <= 0) { g.safe.set(h, SAFE); if (h === me) { G.$('task').hidden = true; P.stun = 0; } } } for (const [h, v] of g.safe) { if (v - dt > 0) g.safe.set(h, v - dt); else g.safe.delete(h); }
  if (g.gone.get(me) > 0) { P.stun = Math.max(P.stun, 0.1); P.vel.x = P.vel.z = 0; const e = G.$('task'); e.hidden = false; e.textContent = `Back in ${Math.ceil(g.gone.get(me))}`; }
  if (g.count > 0) { const c = Math.ceil(g.count); g.count -= dt; P.stun = 0.1; P.vel.x = P.vel.z = 0; const e = G.$('task'); if (g.count > 0) { e.hidden = false; e.textContent = c > 3 ? 'Get ready!' : String(c); if (Math.ceil(g.count) !== c) audio.note(520, 0.1); } else { e.hidden = true; sfx.horn(); } } else if (!g.over) g.t -= dt;
  for (const [id, o] of others) { const h = num(id), t = g.team.get(h); if (t === undefined) continue; o.gone = g.gone.get(h) > 0; if (o.tinted !== g.round) { o.tinted = g.round; o.av.tint(TEAM[t]); } }
  // hits heal when you keep out of trouble, quicker on your own paint
  g.hurtT += dt * (A.owner(P.pos.x, P.pos.z) === g.team.get(me) ? 1.6 : 1); if (g.hurtT > 4 && g.hp < HP) { g.hp++; g.hurtT = 2.6; hud(true); }
  for (const b of bots) { if (boss) { brain(b, dt); if (!g) return; } drawBot(b, dt, boss); } if (boss && net.crew.size && bots.length && (g.moves -= dt) < 0) { g.moves = 0.15; sendCrew({ t: 'act', a: [15, ...bots.map((b) => pack(b.pos))] }); }
  fly(dt); if (boss && !g.over && g.count <= 0) { referee(dt); if (!g) return; } g.mark = Math.max(0, (g.mark || 0) - dt); G.$('dot').classList.toggle('hit', g.mark > 0);
  // what the zapper leans towards
  const mine = g.team.get(me), list = []; for (const [h, t] of g.team) if (t !== mine && up(h)) { const p = at(h); if (p) list.push({ p: { x: p.x, y: p.y + 1.1, z: p.z }, r: 0.5 }); } setTargets(list);
  const dots = []; if (g.mode === 0) g.flags.forEach((f, t) => { const F = flags[t], p = f.st === 1 ? at(f.h) : f.st === 2 ? f : null, x = p ? p.x : AX + SPOTS[t][0], z = p ? p.z : AZ, y = f.st === 1 ? (p?.y ?? AY) + 0.5 : topAt(x, z); F.o.visible = true; F.o.position.set(x, y, z); F.o.rotation.y = f.st === 1 ? T * 0.8 : 0.4; F.beam.visible = !(f.st === 1 && f.h === me); F.o.children[0].visible = F.o.children[1].visible = !(f.st === 1 && f.h === me && !S.third); F.o.children[2].visible = F.o.children[1].visible; const a = F.cloth.geometry.attributes.position; for (let i = 0; i < a.count; i++) a.setZ(i, Math.sin(F.base[i * 3] * 4 - T * 7) * 0.12 * F.base[i * 3]); a.needsUpdate = true; const d = Math.hypot(P.pos.x - x, P.pos.z - z); if (d > 3) dots.push({ c: TEAM[t], t: `${t === mine ? 'Your flag' : 'Their flag'} ${Math.round(d)} m`, x, y: y + 2.2, z, d }); }); if (g.flags[foe(mine)].st === 1 && g.flags[foe(mine)].h === me) { dots.length = 0; dots.push({ c: TEAM[mine], t: `Home ${Math.round(dist(P.pos, { x: AX + SPOTS[mine][0], z: AZ }))} m`, x: AX + SPOTS[mine][0], y: AY + 2, z: AZ, d: 1 }); }
  bucket.visible = g.bucket <= 0; bucket.position.set(AX, AY + 2 + Math.sin(T * 2.4) * 0.15, AZ); bucket.rotation.y = T * 1.5; if (g.bucket <= 0 && !g.big) { const d = dist(P.pos, { x: AX, z: AZ }); if (d > 3) dots.push({ c: '#ffd04a', t: `Bucket ${Math.round(d)} m`, x: AX, y: AY + 2.2, z: AZ, d }); } G.marks(S.mode === 'play' ? dots : []); hud();
}
export const debug = () => ({ now: () => g, bots: () => bots, bolts: () => bolts, solo, begin, invite, strike, out, end, host, goBack, live: () => live, waiting: () => wait, at, arena: () => A, me, AX, AY, AZ, topAt, path, sight });
