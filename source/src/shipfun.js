// Things to do on the ship between trips: workbench, target practice, arcade, jukebox, hoop, gravity dial and trophies.
import * as THREE from 'three';
import { Lit } from './detail.js';
import { polish, burst, confetti, hearts } from './fx.js';
import { makeBall } from './ball.js';
import { shop, addDust, setTargets } from './action.js';
import { RELICS } from './extras.js';
import { sendCrew } from './net.js';
import * as audio from './audio.js';
const { sfx } = audio, BOSS = { verdant: 'Old Thornback', cinder: 'The Furnace King', frost: 'Grandfather Glacier' }, HUE = ['#ff6f7a', '#ffa04a', '#ffe06a', '#7dffa0', '#6fd8ff', '#8f9aff', '#e08fff'];
let G, ball, tiles, range = null, song = 0, shelf = [], hoop, score = 0;

export function setupShip(game) {
  G = game; const { inside, thing, spots, colliders, save, toast, S, P } = G, B = (c, k = 1) => new THREE.MeshBasicMaterial({ color: new THREE.Color(c).multiplyScalar(k), fog: false }), L = (c) => polish(new Lit({ color: c })), mesh = (g, m, x, y, z, p = inside) => { const o = new THREE.Mesh(g, m); o.position.set(x, y, z); p.add(o); return o; }, tell = (id, v = 0) => sendCrew({ t: 'act', a: [6, id, v] }), powered = (f) => () => (G.W.powered ? f() : toast('Nothing happens. There is no power.'));
  thing(spots.bench, () => 'Use the workbench', () => shop(), { r: 2.6 });

  // ---- target practice
  const T = []; for (let i = 0; i < 3; i++) { const g = new THREE.Group(); mesh(new THREE.CylinderGeometry(0.42, 0.42, 0.08, 24).rotateZ(Math.PI / 2), L('#ffffff'), 0, 0, 0, g); mesh(new THREE.CylinderGeometry(0.29, 0.29, 0.1, 20).rotateZ(Math.PI / 2), L('#ff5d5d'), 0, 0, 0, g); mesh(new THREE.CylinderGeometry(0.13, 0.13, 0.12, 16).rotateZ(Math.PI / 2), B('#ffe06a', 1.3), 0, 0, 0, g); g.visible = false; inside.add(g); T.push({ g, p: g.position, r: 0.45, t: 0, hit: (q) => { if (!range) return; const s = q.fast ? 3 : 1; range.score += s; burst(q.p.x, q.p.y, q.p.z, q.fast ? '#ffd04a' : '#ff5d5d', 16, { speed: 4, up: 3 }); sfx.ring(Math.min(12, range.n++)); place(q); } }); }
  const place = (q) => { q.fast = Math.random() < 0.25; q.a = Math.random() * 6.28; q.x = 9.6 + Math.random() * 2.2; q.y = 1.9 + Math.random() * 1.9; q.z = 2.4 + Math.random() * 5.4; q.g.scale.setScalar(q.fast ? 0.7 : 1); q.t = 0; };
  thing(spots.range, () => (save.best.range ? `Target practice (best ${save.best.range})` : 'Start target practice'), powered(() => { if (range) return; range = { t: 30, score: 0, n: 0 }; T.forEach((q) => { place(q); q.g.visible = true; }); setTargets(T); sfx.beep(); toast(`Zap the targets! ${G.isTouch ? 'Hold Zap.' : 'Click, or hold F.'} Small ones are worth 3.`); }), { when: () => !range });

  // ---- jukebox and dance floor
  tiles = []; for (let i = 0; i < 3; i++) for (let j = 0; j < 3; j++) tiles.push(mesh(new THREE.BoxGeometry(0.94, 0.03, 0.94), B('#2a2350'), 3.35 + i, 0.015, -11 + j)); const NAMES = ['off', 'Orbit Bounce', 'Slow Comet', 'Robot Disco'];
  G.setSong = (n) => { song = n; audio.music(n); }; thing(spots.jukebox, () => (song ? `Next song (now: ${NAMES[song]})` : 'Play the jukebox'), powered(() => { G.setSong((song + 1) % 4); tell(1, song); toast(song ? `Now playing: ${NAMES[song]}` : 'The music stops.'); }), { r: 2.6 });
  thing([4.35, 0.3, -10], () => 'Dance!', () => G.dance(true), { r: 2.3, when: () => !S.dance });

  // ---- low gravity
  const float = () => { S.lowG = 40; sfx.odd(); toast('The gravity is turned down for 40 seconds. Jump!'); }; thing([5.4, 1.15, 15.3], () => 'Turn down the gravity', powered(() => { float(); tell(2); }), { when: () => !(S.lowG > 0) });
  const horn = () => { sfx.horn(); S.shake = Math.max(S.shake || 0, 0.25); }; thing([-6.83, 1.25, -21.5], () => 'Sound the ship\'s horn', powered(() => { horn(); tell(3); }), { r: 2.4 });
  const paint = () => { S.party = (S.party || 0) > 0 ? 0 : 30; sfx.beep(); }; thing([-5.4, 1.15, 15.3], () => (S.party > 0 ? 'Turn off the party lights' : 'Turn on the party lights'), powered(() => { paint(); tell(4); }));
  G.shipAct = (id, v) => { if (id === 1) { G.setSong(((v | 0) + 4) % 4); } else if (id === 2) float(); else if (id === 3) horn(); else if (id === 4) paint(); };

  // ---- telescope
  thing([-6.6, 1.35, -3.9], () => 'Look through the telescope', () => { S.seat = { eye: new THREE.Vector3(-7.6, 1.55, -2.6), stand: new THREE.Vector3(-6.6, 0, -2.6) }; P.pos.set(-7.6, 0.3, -2.6); P.yaw = Math.PI / 2; P.pitch = 0.05; S.zoom = 13; toast(`Look around. ${G.isTouch ? 'Move' : 'Press W, A, S or D'} to stop.`); });

  // ---- ball and hoop
  hoop = [7.2, 2.95, 9.15]; mesh(new THREE.BoxGeometry(1.5, 1, 0.06), L('#f3f1ee'), 7.2, 3.45, 9.74); mesh(new THREE.BoxGeometry(0.55, 0.4, 0.02), L('#ff6f52'), 7.2, 3.3, 9.7); mesh(new THREE.TorusGeometry(0.47, 0.035, 8, 24).rotateX(Math.PI / 2), B('#ff7a4a', 1.2), ...hoop); const net = mesh(new THREE.CylinderGeometry(0.46, 0.3, 0.55, 12, 3, true), new THREE.MeshBasicMaterial({ color: '#ffffff', wireframe: true, transparent: true, opacity: 0.45, fog: false }), hoop[0], hoop[1] - 0.29, hoop[2]); void net; colliders.push({ x0: 6.45, x1: 7.95, y0: 2.95, y1: 3.95, z0: 9.7, z1: 9.8, on: true });
  let py = 0; ball = makeBall(inside, G, [6.6, 0.4, 5.2], () => colliders, () => 0, (p, v) => { const down = py > hoop[1] && p.y <= hoop[1] && v.y < 0 && Math.hypot(p.x - hoop[0], p.z - hoop[2]) < 0.45; py = p.y; return down; }); G.shipBall = ball; ball.at = thing([0, 0, 0], () => 'Throw the ball', () => ball.throwUp(hoop), { r: 2.2 });

  // ---- the shelf in the Lookout
  const cup = (x, y, z, c) => { const g = new THREE.Group(); g.position.set(x, y, z); mesh(new THREE.CylinderGeometry(0.13, 0.06, 0.16, 12), L(c), 0, 0.22, 0, g); mesh(new THREE.CylinderGeometry(0.02, 0.02, 0.1, 6), L(c), 0, 0.1, 0, g); mesh(new THREE.CylinderGeometry(0.09, 0.1, 0.05, 12), L('#34315a'), 0, 0.03, 0, g); for (const s of [-1, 1]) mesh(new THREE.TorusGeometry(0.05, 0.013, 5, 12), L(c), s * 0.13, 0.23, 0, g); inside.add(g); return g; };
  Object.keys(BOSS).forEach((k, i) => shelf.push([cup(-5.1 + i * 0.6, 1.98, -0.4, ['#5dffb0', '#ff9a4a', '#9fe6ff'][i]), () => save.boss[k]])); const shapes = [new THREE.IcosahedronGeometry(0.11, 0), new THREE.OctahedronGeometry(0.13), new THREE.CylinderGeometry(0.07, 0.09, 0.2, 7), new THREE.TorusKnotGeometry(0.07, 0.025, 30, 5)]; let n = 0; for (const w in RELICS) RELICS[w].forEach((r, i) => { shelf.push([mesh(shapes[n % 4], B({ verdant: '#7dffc8', cinder: '#ff9a4a', frost: '#9fe6ff', echo: '#d79aff' }[w], 1.2), -5.35 + (n % 6) * 0.42, n < 6 ? 1.46 : 0.86, -0.4), () => save.relics.includes(w + i)]); n++; });
  G.shelf = () => shelf.forEach(([o, f]) => { o.visible = !!f(); }); G.shelf();
  thing(spots.shelf, () => 'Look at your collection', () => G.panel('Your collection', (b) => { const { el } = G, rel = Object.entries(RELICS).flatMap(([w, a]) => a.map((r, i) => [w + i, r])), have = rel.filter(([k]) => save.relics.includes(k)), fish = Object.values(save.fish).reduce((s, q) => s + Object.keys(q).length, 0), beat = Object.keys(save.boss); b.append(el('p', `Treasures ${have.length} of ${rel.length}. Kinds of fish ${fish} of 15. Trophies ${beat.length} of 3.`)); for (const k of beat) if (BOSS[k]) b.append(line(el, BOSS[k], save.boss[k] === 1 ? 'Beaten once' : `Beaten ${save.boss[k]} times`)); for (const [, r] of have) b.append(line(el, r[0], r[1])); if (!have.length) b.append(el('p', 'Treasures are hidden in chests on every world.', 'note')); }), { r: 2.8 });
  thing(spots.arcade, () => (save.best.arcade ? `Play Meteor Dodge (best ${save.best.arcade})` : 'Play Meteor Dodge'), powered(arcade), { r: 2.4 });
  void hearts;
}
const line = (el, a, b) => { const r = el('div', '', 'person'), w = el('div'); w.append(el('b', a), el('span', b)); r.append(w); return r; };

// ---------- the arcade machine
function arcade() {
  G.panel('Meteor Dodge', (b) => {
    const { el, save } = G, c = el('canvas', '', 'arcade'), note = el('p', G.isTouch ? 'Slide your finger to steer. Grab stars, dodge meteors.' : 'Steer with the mouse or the arrow keys. Grab stars, dodge meteors.', 'note'), again = el('button', 'Play again', 'main wide'); c.width = 420; c.height = 460; again.hidden = true; b.append(c, note, again); const x = c.getContext('2d'), W = 420, H = 460; let s, last = 0; const held = {};
    const reset = () => { s = { x: W / 2, to: W / 2, t: 0, pts: 0, rocks: [], sky: Array.from({ length: 50 }, () => [Math.random() * W, Math.random() * H, 0.5 + Math.random()]), next: 0, over: false }; again.hidden = true; }; reset(); again.onclick = reset;
    const aim = (e) => { const r = c.getBoundingClientRect(); s.to = Math.max(16, Math.min(W - 16, ((e.clientX - r.left) / r.width) * W)); }; c.onpointermove = aim; c.onpointerdown = aim; const key = (e) => { held[e.code] = e.type === 'keydown'; if (/Arrow/.test(e.code)) e.preventDefault(); }; addEventListener('keydown', key); addEventListener('keyup', key);
    const frame = (t) => { if (!c.isConnected || G.S.mode !== 'panel') { removeEventListener('keydown', key); removeEventListener('keyup', key); return; } requestAnimationFrame(frame); const dt = Math.min(0.05, (t - last) / 1000 || 0); last = t; x.fillStyle = '#0d0922'; x.fillRect(0, 0, W, H); x.fillStyle = '#ffffffb0'; for (const q of s.sky) { q[1] += q[2] * 90 * dt * (s.over ? 0.2 : 1); if (q[1] > H) q[1] = 0; x.fillRect(q[0], q[1], q[2] * 2, q[2] * 2); }
      if (!s.over) { s.t += dt; const k = (held.ArrowRight || held.KeyD ? 1 : 0) - (held.ArrowLeft || held.KeyA ? 1 : 0); if (k) s.to = Math.max(16, Math.min(W - 16, s.to + k * 420 * dt)); s.x += (s.to - s.x) * Math.min(1, dt * 14); s.next -= dt; if (s.next < 0) { s.next = Math.max(0.16, 0.6 - s.t * 0.011); const star = Math.random() < 0.28; s.rocks.push({ star, x: 20 + Math.random() * (W - 40), y: -30, r: star ? 12 : 13 + Math.random() * 19, v: 130 + s.t * 5 + Math.random() * 90, a: 0 }); } }
      for (let i = s.rocks.length - 1; i >= 0; i--) { const q = s.rocks[i]; q.y += q.v * dt * (s.over ? 0.2 : 1); q.a += dt * 2; if (!s.over && Math.hypot(q.x - s.x, q.y - (H - 48)) < q.r + 13) { if (q.star) { s.pts += 5; sfx.gem(Math.min(12, s.pts / 5)); s.rocks.splice(i, 1); continue; } s.over = true; sfx.pop(); const sc = s.pts + Math.floor(s.t), win = Math.min(15, Math.floor(sc / 8)); const best = sc > (save.best.arcade || 0); if (best) save.best.arcade = sc; if (win) addDust(win); G.store(); s.end = `${sc} points`; note.textContent = `${best ? 'New best! ' : `Best: ${save.best.arcade}. `}You won ${win} stardust.`; again.hidden = false; } if (q.y > H + 40) { s.rocks.splice(i, 1); continue; }
        x.save(); x.translate(q.x, q.y); x.rotate(q.a); x.beginPath(); if (q.star) { x.fillStyle = '#ffd04a'; for (let k = 0; k < 10; k++) { const r = k % 2 ? q.r * 0.45 : q.r, a = k * 0.628; x.lineTo(Math.cos(a) * r, Math.sin(a) * r); } } else { x.fillStyle = '#a06a7c'; for (let k = 0; k < 8; k++) { const r = q.r * (0.82 + ((k * 7) % 5) * 0.07), a = k * 0.785; x.lineTo(Math.cos(a) * r, Math.sin(a) * r); } } x.closePath(); x.fill(); x.restore(); }
      if (!s.over) { x.save(); x.translate(s.x, H - 48); x.rotate((s.to - s.x) * 0.006); x.fillStyle = '#8fe3ff'; x.beginPath(); x.moveTo(-5, 14); x.lineTo(0, 26 + Math.random() * 12); x.lineTo(5, 14); x.fill(); x.fillStyle = '#f3f1ee'; x.beginPath(); x.moveTo(0, -20); x.lineTo(13, 14); x.lineTo(-13, 14); x.closePath(); x.fill(); x.fillStyle = '#ff6f52'; x.fillRect(-13, 8, 26, 6); x.restore(); } x.fillStyle = '#fff'; x.textAlign = 'center'; x.font = '700 24px sans-serif'; x.fillText(s.over ? s.end : String(s.pts + Math.floor(s.t)), W / 2, s.over ? H / 2 : 34); }; requestAnimationFrame(frame);
  });
}

export function tickShip(dt, T) {
  const { S, P, rooms, W, save } = G; S.lowG = Math.max(0, (S.lowG || 0) - dt); S.party = Math.max(0, (S.party || 0) - dt); const on = song > 0 && (W.powered || S.out); if (song && !W.powered && !S.out) G.setSong(0); audio.musicGain(!on ? 0 : S.out ? G.boxGain || 0 : Math.max(0.08, 1 - Math.hypot(P.pos.x - 6, P.pos.z + 6) / 24)); if (S.out) return;
  const beat = Math.floor(T * 2.1); tiles.forEach((m, i) => m.material.color.set(on ? HUE[(i * 3 + beat) % 7] : '#2a2350').multiplyScalar(on ? (i + beat) % 2 ? 1.15 : 0.35 : 1));
  if (S.party > 0 || (on && S.room === 'galley')) { const c = new THREE.Color().setHSL((T * 0.25) % 1, 0.75, 0.62); for (const id in rooms) if (S.party > 0 || id === 'galley') { const r = rooms[id]; if (r.power > 0.9) r.mat.color.copy(c).multiplyScalar(1.25 + Math.sin(T * 13) * 0.15); } }
  ball.at.p.copy(ball.m.position); if (ball.tick(dt)) { score++; addDust(1); G.toast(score === 1 ? 'What a throw!' : `What a throw! ${score} in total.`); }
  if (range) { range.t -= dt; G.$('task').hidden = false; G.$('task').textContent = `${Math.ceil(range.t)} s   ${range.score} points`; if (S.room !== 'cargo' && S.room) range.t -= dt * 3; T_(dt); if (range.t <= 0) { const s = range.score, best = s > (save.best.range || 0), win = Math.min(20, Math.floor(s / 3)); range = null; setTargets([]); targetsOff(); G.$('task').hidden = true; if (best) save.best.range = s; if (win) addDust(win); G.store(); sfx.win(); if (best && s) confetti(P.pos.x, 2.4, P.pos.z); G.toast(`${s} points!${best && s ? ' A new best!' : ''} You won ${win} stardust.`); } }
}
let live = []; const T_ = (dt) => { live = G.targets(); for (const q of live) { q.t += dt; q.a += dt * (q.fast ? 3 : 1.4); q.p.set(q.x, q.y + Math.sin(q.a) * 0.4, q.z + Math.cos(q.a * 0.8) * 0.9); q.g.rotation.x = Math.sin(q.t * 3) * 0.1; if (q.t > 4.5) { q.t = 0; q.x = 9.6 + Math.random() * 2.2; q.z = 2.4 + Math.random() * 5.4; } } }, targetsOff = () => live.forEach((q) => { q.g.visible = false; });
