import * as THREE from 'three';
import { EffectComposer } from 'three/addons/postprocessing/EffectComposer.js';
import { UnrealBloomPass } from 'three/addons/postprocessing/UnrealBloomPass.js';
import { OutputPass } from 'three/addons/postprocessing/OutputPass.js';
import { colliders } from './kit.js';
import { rooms, doors, screens, spots, layout, furnish } from './ship.js';
import { makeSky, makeStars, makeSpace, SUN } from './space.js';
import { makeHull } from './hull.js';
import { detail, edges, InkPass, setupSun, tickSun, shade, Lit, isLit } from './detail.js';
import { makeAvatar } from './avatar.js';
import { SUITS, BOARDS, GUNS } from './gear.js';
import { setupShop, wardrobe, stopTrying, trying } from './shop.js';
import { setupFlop, flop, tickFlop, bonk, tickBonk, hearBonk } from './flop.js';
import * as mischief from './mischief.js';
import { screenMat, tickScreens, signTexture } from './screens.js';
import { setupInstall } from './install.js';
import { ONLINE } from './config.js';
import { net, connect, visit, sendCrew, sendMe, tidyCode, REALMS, joinRealm, watchRealms, canAsk, answerAsk, tellFriends, LOCS } from './net.js';
import { others, addOther, removeOther, moveOther, tickOthers, emote, crewPanel, closeCrew, refreshPanel, realmPanel, refreshRealms, EMOTES, people as peopleList, nearby, online as together, setHere } from './crew.js';
import { TALES } from './quests.js';
import { setupVoyage, tick, place, goOut, goIn, askJump, fastTo, arrive, landed, goal, heard, heardNote, crateAct, has, world, shut, pieces, part, target, fits, LABEL } from './voyage.js';
import { setupFx, tickFx, burst } from './fx.js';
import { setupAction, tickAction, up, shot, isArmed, canZap, getTargets } from './action.js';
import * as Action from './action.js';
import { setupFoes, hear as hearFoe, hurtFoe } from './foes.js';
import { setupShip, tickShip } from './shipfun.js';
import { EGGS } from './home.js';
import { setupMap, tickMap, mapPanel, closeMap, whereIs } from './map.js';
import { setupDecks, tickDecks, sortRooms } from './decks.js';
import { debug as arcadeDebug } from './arcade.js';
import * as mission from './mission.js';
import * as gremlin from './gremlin.js';
import * as battle from './battle.js';
import * as vehicles from './vehicles.js';
import * as race from './race.js';
import * as base from './base.js';
import * as levels from './levels.js';
import * as giants from './giants.js';
import * as pets from './pets.js';
import * as photo from './photo.js';
import { setupSeek, tickSeek, openSeek, hear as hearSeek, doorNear, debug as seekDebug, secret } from './seek.js';
import { setupChat, openChat, closeChat, heard as heardChat, heardFriend, askCard, dropAsk, answer, tickChat, chatOn, setChat, newShip } from './chat.js';
import * as audio from './audio.js';
const { sfx } = audio;

const $ = (id) => document.getElementById(id);
const isTouch = matchMedia('(pointer: coarse)').matches;
const TEST = location.hash === '#test';

// ---------- saved settings and progress
const save = { suit: 0, sens: 1, vol: 0.7, gfx: isTouch ? 'low' : 'high', powered: false, mapped: false, cells: [0, 0, 0], flags: {}, loc: 'space', name: '', dust: 0, up: {}, got: {}, relics: [], best: {}, fish: {}, boss: {}, pats: {}, tips: {}, board: 0, gun: 0, own: {}, fun: {}, did: {}, eggs: {} };
try { Object.assign(save, JSON.parse(localStorage.getItem('starship-crew') || '{}')); } catch { /* storage can be blocked */ }
// The ship you are aboard right now. It is your own unless you are visiting a friend.
const W = { powered: !!save.powered, cells: [...(save.cells || [0, 0, 0])], flags: { ...save.flags }, loc: save.loc || 'space' };
const keep = () => { if (net.mine) { save.powered = W.powered; save.cells = [...W.cells]; save.flags = { ...W.flags }; save.loc = W.loc; store(); } else if (net.realm >= 0) { save.flags = { ...save.flags, ...W.flags }; store(); } };
const setFlag = (k) => { if (W.flags[k]) return; W.flags[k] = 1; keep(); sendCrew({ t: 'flag', k }); objective(); };
let toldLoc = ''; const tellLoc = () => { if (toldLoc !== W.loc) { toldLoc = W.loc; if (net.on) tellFriends(); } };
const store = () => { try { localStorage.setItem('starship-crew', JSON.stringify(save)); } catch { /* fine without it */ } };

// ---------- renderer
let renderer;
try { renderer = new THREE.WebGLRenderer({ canvas: $('view'), antialias: true, powerPreference: 'high-performance' }); }
catch { $('loadtext').textContent = 'This device could not start 3D graphics. Try another browser or update your graphics driver.'; throw new Error('no webgl'); }
renderer.toneMapping = THREE.ACESFilmicToneMapping; renderer.toneMappingExposure = 1.12;
const scene = new THREE.Scene(), cam = new THREE.PerspectiveCamera(72, 1, 0.05, 2000);
cam.rotation.order = 'YXZ';
let shadeT = 0, quiet = 5, tries = 0, composer, ink, cut = 0;   // cut: how much this device had to give up to stay smooth, 0 is nothing
const CUTS = { high: [1, 1, 1, 0.86, 0.75], low: [1, 0.9, 0.8, 0.72, 0.66] };
function setupGraphics() {
  const w = innerWidth, h = innerHeight, hi = save.gfx === 'high';
  renderer.setPixelRatio(Math.min(devicePixelRatio, hi ? 2 : 1.5) * CUTS[hi ? 'high' : 'low'][cut]); renderer.setSize(w, h, false);
  cam.aspect = w / h; cam.fov = cam.aspect < 0.8 ? 84 : 72; cam.updateProjectionMatrix();
  composer?.dispose(); composer = null; quiet = 2.5;
  if (hi && cut < 4) {
    const pr = renderer.getPixelRatio();
    composer = new EffectComposer(renderer, new THREE.WebGLRenderTarget(w * pr, h * pr, { type: THREE.HalfFloatType }));
    ink?.dispose(); composer.addPass(ink = new InkPass(scene, cam, w * pr, h * pr, cut < 2 ? 4 : 2)); ink.shadeOn = cut < 1; composer.addPass(new UnrealBloomPass(new THREE.Vector2(w / 2, h / 2), 0.34, 0.5, 1.2)); composer.addPass(new OutputPass());
  }
  for (const m of glows) m.opacity = m.userData.o * glowScale();
  stars.material.uniforms.k.value = renderer.getPixelRatio();
}
const stars = makeStars(); scene.add(stars); setupFx(scene);
const hemi = new THREE.HemisphereLight('#dfe6ff', '#6a5a80', 1.7), sunL = new THREE.DirectionalLight('#fff0dc', 2.2);
sunL.position.copy(SUN).multiplyScalar(100); scene.add(hemi, sunL, sunL.target); setupSun(renderer, sunL, isTouch);

// ---------- world
const inside = new THREE.Group(), people = new THREE.Group(), dyn = {}; inside.visible = false; scene.add(inside, people);
let space, hull, avatar, G;
const things = [];                       // interactable objects
const thing = (at, label, act, o = {}) => { const t = { p: new THREE.Vector3(...at), label, act, r: 2.3, ...o }; things.push(t); return t; };
const basic = (c, k = 1, o = {}) => new THREE.MeshBasicMaterial({ color: new THREE.Color(c).multiplyScalar(k), ...o });
const glows = [];                        // see-through glowing things; toned down when bloom is off
const holo = (c, k, o) => { const m = basic(c, k, { transparent: true, blending: THREE.AdditiveBlending, depthWrite: false, side: THREE.DoubleSide, ...o }); m.userData.o = m.opacity; glows.push(m); return m; };
const glowScale = () => (save.gfx === 'high' ? 1 : 0.4);
const crisp = (g, m) => { if (g.type === 'BoxGeometry' && isLit(m)) { if (!g.attributes.e) edges(g); if (!m.userData.crisp) { m.userData.crisp = 1; detail(m, { grain: 0.08 }); } } };
const mesh = (g, m, x = 0, y = 0, z = 0, parent = inside) => { crisp(g, m); const o = new THREE.Mesh(g, m); o.position.set(x, y, z); parent.add(o); return o; };

function buildDoors() {
  for (const d of doors) {
    const alongX = d.axis === 'z', g = new THREE.Group(); g.position.set(d.x, 0, d.z); if (!alongX) g.rotation.y = Math.PI / 2; inside.add(g);
    const M = (c) => new Lit({ color: c }), leafM = M('#8d92b8'), acc = basic(d.color, 1.3);
    d.leaves = [-1, 1].map((s) => {
      const l = new THREE.Group(); l.userData.s = s; g.add(l);
      mesh(new THREE.BoxGeometry(d.w / 2, d.top, 0.12), leafM, 0, d.top / 2, 0, l);
      mesh(new THREE.BoxGeometry(d.w / 2 - 0.24, 0.7, 0.15), M('#5f6390'), 0, 0.7, 0, l);
      mesh(new THREE.BoxGeometry(d.w / 2 - 0.24, 0.55, 0.15), M('#2b3b66'), 0, 1.72, 0, l);
      mesh(new THREE.BoxGeometry(0.05, d.top - 0.3, 0.14), acc, -s * (d.w / 4 - 0.07), d.top / 2, 0, l);
      return l;
    });
    const fr = M('#4a4a78');
    for (const s of [-1, 1]) mesh(new THREE.BoxGeometry(0.16, d.top + 0.1, 0.56), fr, s * (d.w / 2 + 0.06), d.top / 2, 0, g);
    mesh(new THREE.BoxGeometry(d.w + 0.28, 0.16, 0.56), fr, 0, d.top + 0.06, 0, g); mesh(new THREE.BoxGeometry(d.w, 0.02, 0.44), fr, 0, 0.005, 0, g);
    d.col = { x0: d.x - (alongX ? d.w / 2 : 0.12), x1: d.x + (alongX ? d.w / 2 : 0.12), z0: d.z - (alongX ? 0.12 : d.w / 2), z1: d.z + (alongX ? 0.12 : d.w / 2), y0: 0, y1: d.top, on: true };
    colliders.push(d.col);
    // name signs over the door, one per side
    const [a, b] = d.id === 'inner' ? ['corridor', 'airlock'] : d.id === 'outer' || d.id === 'secret' ? [null, null] : d.id.split('-');
    for (const [to, s] of [[b, -1], [a, 1]]) {
      const from = s < 0 ? a : b; if (!to || !from) continue;
      const m = mesh(new THREE.PlaneGeometry(1.9, 0.3), new THREE.MeshBasicMaterial({ map: signTexture(rooms[to].name, rooms[to].accent) }), 0, d.top + 0.38, s * 0.33, g); if (s < 0) m.rotation.y = Math.PI;
    }
  }
}

function buildProps() {
  for (const s of screens) { const m = mesh(new THREE.PlaneGeometry(s.w, s.h), screenMat(s.kind), s.x, s.y, s.z); m.rotation.set(s.rx || 0, s.ry || 0, 0);
    const b = mesh(new THREE.BoxGeometry(s.w + 0.1, s.h + 0.1, 0.05), new Lit({ color: '#2b2f4a' }), 0, 0, -0.035, m); b.name = 'case'; }
  // reactor core
  const core = (dyn.core = new THREE.Group()); core.position.set(0, 3.3, 21.5); inside.add(core);
  dyn.coreM = basic('#4fe3ff', 0.1); mesh(new THREE.IcosahedronGeometry(0.85, 1), dyn.coreM, 0, 0, 0, core);
  dyn.ringM = basic('#ffb0d0', 0.2); dyn.rings = [1.15, 1.32, 1.5].map((r) => mesh(new THREE.TorusGeometry(r, 0.045, 6, 40), dyn.ringM, 0, 0, 0, core));
  dyn.beam = mesh(new THREE.CylinderGeometry(0.4, 0.4, 4.6, 12, 1, true), holo('#4fe3ff', 0.35), 0, 3.35, 21.5);
  dyn.slots = [-0.4, 0, 0.4].map((x) => { const m = mesh(new THREE.CylinderGeometry(0.11, 0.11, 0.34, 8), basic('#5dffb0', 1.6), x, 1.22, 18.35); m.visible = false; return m; });
  // star map hologram
  const map = (dyn.map = new THREE.Group()); map.position.set(0, 2.0, -24.6); inside.add(map);
  dyn.mapCone = mesh(new THREE.CylinderGeometry(1.35, 0.9, 1.5, 24, 1, true), holo('#2bbfe8', 0.13), 0, -0.2, 0, map);
  mesh(new THREE.IcosahedronGeometry(0.17, 1), holo('#ffd9a0', 1.3), 0, 0, 0, map);
  dyn.orbs = [[0.45, 0.07, '#5dffb0'], [0.7, 0.1, '#ff7a59'], [0.95, 0.085, '#9fe6ff'], [1.2, 0.05, '#ff5fd0']].map(([r, s, c], i) => {
    const ring = mesh(new THREE.TorusGeometry(r, 0.006, 4, 60), holo('#7fdcff', 0.6), 0, 0, 0, map); ring.rotation.x = Math.PI / 2;
    return { r, i, m: mesh(new THREE.IcosahedronGeometry(s, 1), holo(c, 1.3), 0, 0, 0, map) };
  });
  // creature tanks
  dyn.blobs = spots.tanks.map(([x, c], i) => {
    const g = mesh(new THREE.CylinderGeometry(0.52, 0.52, 2.05, 14, 1, true), holo(c, 0.16), x, 1.55, 1.0); g.renderOrder = 2;
    const b = new THREE.Group(); b.position.set(x, 1.5, 1.0); inside.add(b);
    const m = basic(c, 0.8); mesh(new THREE.IcosahedronGeometry(0.2, 1), m, 0, 0, 0, b); for (let k = 0; k < 5; k++) { const a = k * 1.257, t = mesh(new THREE.ConeGeometry(0.045, 0.5, 4), m, Math.cos(a) * 0.11, -0.32, Math.sin(a) * 0.11, b); t.rotation.x = Math.PI; }
    for (const s of [-1, 1]) mesh(new THREE.SphereGeometry(0.035, 6, 5), basic('#101028'), s * 0.075, 0.04, 0.18, b);
    return { b, i };
  });
  // power cells to find
  dyn.cells = [[-6.35, 1.2, 5.1, 'lab'], [8.3, 1.45, 4.6, 'cargo'], [-7.4, 0.68, -0.85, 'lookout']].map(([x, y, z, room], i) => {
    const g = new THREE.Group(); g.position.set(x, y, z); inside.add(g);
    mesh(new THREE.CylinderGeometry(0.1, 0.1, 0.24, 8), basic('#5dffb0', 1.7), 0, 0, 0, g); for (const s of [-1, 1]) mesh(new THREE.CylinderGeometry(0.13, 0.13, 0.07, 8), new Lit({ color: '#f3f1ee' }), 0, s * 0.15, 0, g);
    mesh(new THREE.SphereGeometry(0.34, 12, 8), holo('#5dffb0', 0.09), 0, 0, 0, g);
    const c = { g, room, y, get got() { return W.powered || !!W.cells[i]; } };
    thing([x, y, z], () => 'Take power cell', () => { W.cells[i] = 1; keep(); sendCrew({ t: 'cell', i }); showWorld(); sfx.pick(); toast(`Power cell ${S.cells} of 3`); objective(); }, { when: () => !c.got });
    g.visible = !c.got; return c;
  });
  // airlock force field
  dyn.field = mesh(new THREE.PlaneGeometry(1.8, 2.5), holo('#6fd0ff', 0.25), 9.02, 1.25, -2.5); dyn.field.rotation.y = Math.PI / 2;
  colliders.push({ x0: 8.95, x1: 9.3, y0: 0, y1: 3.4, z0: -3.4, z1: -1.6, on: true });
  dyn.steam = Array.from({ length: 26 }, () => { const m = mesh(new THREE.IcosahedronGeometry(0.16, 0), holo('#ffffff', 0.35), 0, -5, 0); m.userData = { l: 0, v: new THREE.Vector3() }; return m; });
  dyn.star = mesh(new THREE.OctahedronGeometry(0.22), holo('#d79aff', 1.4, { opacity: 0.8 }), 6.6, 1.65, 0.7); dyn.star.visible = false;
  // Dusty, the cleaning robot
  const bot = (dyn.bot = new THREE.Group()); bot.position.set(-0.9, 0, 9); inside.add(bot); const L = (c) => new Lit({ color: c });
  mesh(new THREE.CylinderGeometry(0.27, 0.32, 0.2, 10), L('#f3f1ee'), 0, 0.16, 0, bot); mesh(new THREE.CylinderGeometry(0.33, 0.33, 0.07, 10), L('#ff6f52'), 0, 0.12, 0, bot); mesh(new THREE.SphereGeometry(0.17, 8, 5, 0, 7, 0, 1.6), L('#34315a'), 0, 0.25, 0, bot);
  for (const s of [-1, 1]) mesh(new THREE.SphereGeometry(0.035, 6, 5), basic('#8ff5ff', 1.8), s * 0.07, 0.32, -0.13, bot);
  dyn.botT = thing([0, 0.3, 0], () => 'Pat Dusty', () => { sfx.beep(); botHop = 1; toast(pickLine(['Dusty beeps happily.', 'Dusty spins around. You are its favourite.', 'Dusty found a crumb and is very proud.'])); }, { r: 2 });
}
let botHop = 0, lineN = 0; const pickLine = (a) => a[lineN++ % a.length];

// ---------- game state
const S = { mode: 'load', shake: 0, cells: 0, third: false, seat: null, lock: 'in', lockT: 0, room: '', prog: 0 };
const P = { pos: new THREE.Vector3(-7.2, 0, -11.9), vel: new THREE.Vector3(), yaw: -1.9, pitch: 0, ground: true, speed: 0, face: -1.9, board: false, duck: false, boxed: false, fly: null, boost: 0, stun: 0, floor: 0 };
const keys = {}, stick = { x: 0, y: 0 };

function objective() {
  { const p = W.powered || S.out ? part() : null, t = p ? (p.done ? `${p.title}: finished` : `${p.title}, part ${p.n} of ${p.of}`) : ''; if ($('part').textContent !== t) { $('part').textContent = t; $('part').hidden = !t; } }
  const left = dyn.cells.filter((c) => !c.got).map((c) => rooms[c.room].name);
  { const m = mission.goal() || gremlin.goal() || battle.goal() || race.goal(); if (m) { $('part').textContent = m[0]; $('part').hidden = false; $('goal').textContent = m[1]; return; } }
  $('goal').textContent = W.powered || S.out ? (save.mapped || W.loc !== 'space' || net.realm >= 0 ? goal() : 'Power is back! Use the star map on the Bridge.')
    : S.cells < 3 ? `The power is out. Find 3 power cells (${S.cells} of 3). Look in: ${left.join(', ')}.` : 'Put the power cells into the reactor in the Engine Room.';
}
let toastT;
function toast(t) { const e = $('toast'); e.textContent = t; e.classList.add('on'); clearTimeout(toastT); toastT = setTimeout(() => e.classList.remove('on'), 3600); }

// make rooms, cells and reactor match W
function showWorld(instant) {
  S.cells = W.cells.filter(Boolean).length; dyn.cells.forEach((c) => (c.g.visible = !c.got));
  if (W.powered && !rooms.engine.powerTarget) powerUp(instant);
  if (!W.powered) { for (const id in rooms) rooms[id].power = rooms[id].powerTarget = 0; dyn.slots.forEach((x) => (x.visible = false)); S.lock = 'in'; audio.engine(0.1); }
  objective();
}
function powerUp(instant) {
  for (const id in rooms) { const r = rooms[id], z = (r.z0 + r.z1) / 2; r.delay = instant ? 0 : 0.8 + Math.max(0, 21 - z) * 0.075; r.powerTarget = 1; if (instant) r.power = 1; }
  dyn.slots.forEach((s) => (s.visible = true)); audio.engine(0.42);
}

const seat = (at, label, eye, yaw, stand) => thing(at, () => label, () => { S.seat = { eye: new THREE.Vector3(...eye), stand: new THREE.Vector3(...stand) }; P.yaw = yaw; P.pitch = 0; P.pos.set(eye[0], eye[1] - 1.25, eye[2]); P.vel.set(0, 0, 0); toast(isTouch ? 'Move to stand up.' : 'Press W, A, S or D to stand up.'); });
function wireUp() {
  thing(spots.reactor, () => (seed() ? seed()[1] : W.powered ? 'Check the reactor' : S.cells < 3 ? `Reactor needs power cells (${S.cells} of 3)` : 'Insert power cells'), () => {
    const plant = seed(); if (plant) { setFlag(plant[0]); sfx.power(); S.shake = 0.4; return toast(plant[2]); }
    if (W.powered) return toast('Reactor steady. It hums a tune you almost recognise.');
    if (S.cells < 3) { sfx.click(); return toast('The slots are empty. Three power cells are missing.'); }
    W.powered = true; W.cells = [1, 1, 1]; keep(); sendCrew({ t: 'power' }); sfx.power(); showWorld(); toast('Reactor online!');
  });
  thing(spots.nav, () => (W.powered ? 'Open the star map' : 'Star map (no power)'), () => { if (!W.powered) return toast('The star map is dark. It needs power.'); starMap(); }, { r: 2.9 });
  seat(spots.captain, "Sit in the captain's chair", [0, 1.55, -21.9], 0, [0, 0.22, -23.0]);
  seat([-3.2, 0.7, -28.9], 'Sit at the pilot station', [-3.2, 1.35, -28.9], 0, [-3.2, 0, -28.0]);
  seat([3.2, 0.7, -28.9], 'Sit at the science station', [3.2, 1.35, -28.9], 0, [3.2, 0, -28.0]);
  seat(spots.couch, 'Sit and watch the asteroids', [-11.0, 1.35, -2.5], Math.PI / 2, [-9.9, 0, -2.5]);
  thing(spots.locker, () => 'Change your suit', lockers);
  thing(spots.bed, () => 'Take a nap', () => { $('fade').classList.add('on'); setTimeout(() => { $('fade').classList.remove('on'); toast(pickLine(['You dreamed of a door that was not on any map.', 'You slept well. Someone tucked you in. There is nobody else aboard.', 'You dreamed of snow falling upwards.'])); }, 1500); });
  thing(spots.food, () => 'Make a snack', () => { if (!W.powered) return toast('The snack machine is asleep. No power.'); sfx.beep(); const p = (a) => a[Math.floor(Math.random() * a.length)]; toast(`You got ${p(['fizzy', 'glowing', 'crunchy', 'upside-down', 'invisible', 'singing'])} ${p(['moon', 'nebula', 'comet', 'pickle', 'star-fruit', 'jelly'])} ${p(['noodles', 'pancakes', 'soup', 'pudding', 'tacos', 'ice cream'])}.`); });
  thing(spots.log1, () => "Read the crew log", () => log("Captain's log, day 212", ['We picked up the signal again last night. Four slow notes, always the same.', 'I asked the star map where it comes from. It showed me a point in empty space, and then our own ship.', 'I am switching the reactor off so it cannot find us. The cells are hidden in three rooms. If you are reading this, decide for yourself.']));
  thing(spots.log2, () => 'Read the lab notes', () => log('Lab notes', ['The three jellies in the tanks were quiet for months. Since the signal began, they all turn to face the same wall.', 'I checked the plans. On the other side of that wall, across the hall, is the Cargo Bay.', 'I am not going to look in the black crate again.']));
  thing(spots.tank, () => 'Look at the jellies', () => { sfx.odd(); toast(W.powered ? 'They sway together, humming four slow notes.' : 'They glow faintly in the dark. They seem to be watching the wall.'); });
  thing(spots.box, () => (has('v.box') ? 'Look in the black crate' : has('v.key') ? 'Use the strange key' : 'Touch the black crate'), crateAct);
  thing(spots.airlock, () => (S.lock === 'in' ? 'Open the outer door' : 'Close the outer door'), cycleLock, { when: () => S.lock !== 'busy' && !landed() });
  thing(spots.airlockHall, () => 'Airlock controls', () => (S.lock === 'out' ? cycleLock() : toast(W.powered ? 'The airlock is ready. The door opens when you walk up to it.' : 'The airlock has no power.'))); 
}
function cycleLock(to) {
  if (!W.powered) return toast('The airlock has no power.');
  if (landed()) return toast('The air outside is good. The doors open by themselves here.'); if (S.jump) return;
  const remote = typeof to === 'string'; S.next = remote ? to : S.lock === 'in' ? 'out' : 'in'; S.lock = 'busy'; S.lockT = 2.6; sfx.air(); toast(S.next === 'out' ? 'Letting the air out...' : 'Filling with air...');
}

// ---------- panels
function panel(title, build) {
  S.mode = 'panel'; $('toast').classList.remove('on'); const b = $('panelbody'); b.replaceChildren(); $('paneltitle').textContent = title; build(b); $('panel').hidden = false; $('panel').firstElementChild.scrollTop = 0; document.exitPointerLock?.(); sfx.click(); hud();
}
function closePanel() { const after = S.after; S.after = null; if (after) setTimeout(after, 50); $('panel').hidden = true; $('panel').className = ''; closeCrew(); closeMap(); if (S.locker) stopTrying(); S.locker = false; watchRealms(false); if (S.back === 'menu') { S.back = null; S.mode = 'menu'; return; } play(); }
const el = (t, txt, cls) => { const e = document.createElement(t); if (txt) e.textContent = txt; if (cls) e.className = cls; return e; };
const howTo = (steps, plain) => { const from = S.mode; panel('Get the app', (b) => { const l = el(plain ? 'div' : 'ol'); steps.forEach((s) => l.append(el(plain ? 'p' : 'li', s))); b.append(l); }); S.back = from; };
const log = (title, paras, after) => { panel(title, (b) => paras.forEach((p) => b.append(el('p', p)))); S.after = after; };
const finale = () => setTimeout(() => { if (S.mode === 'play') log('The ship knows its way home', ['You solved the mystery of the Unknown Signal. Thank you for playing, Captain!', 'A golden suit is waiting in the locker in the Crew Quarters. Every world stays open, and so do your friends\' ships and the realms.']); }, 6500);
const IDS = ['home', 'verdant', 'cinder', 'frost', 'echo', 'ghost'], WORLDS = [['Wobbleton', '#8fe06a', 'Your home world. Sunshine, mini-games, a shop, and nobody is quite sure who hides all the eggs.'], ['Verdant Hollow', '#5dffb0', 'A jungle that glows at night. The trees rearrange themselves when nobody is watching.'], ['Cinder Reach', '#ff7a59', 'Rivers of lava and an old mine. The machines inside are still running.'], ['Frostfall', '#9fe6ff', 'A frozen sea with a city under the ice. Its lights came on last week.'], ['Unknown signal', '#ff8fe0', 'Four slow notes, repeating. The map says it is very far away. The map also says it is here.'], ['The Midnight Lantern', '#8fa8ff', 'A haunted ghost ship, lost in the fog. Puzzles, secrets, and something that knocks back. Bring a friend.']];
function starMap() {
  if (has('f.heart') && !has('f.done')) { setFlag('f.done'); sfx.power(); toast('The Frost Pearl sinks into the star map, and it can see much further.'); }
  panel('Star map', (b) => {
    const list = el('div', '', 'worlds'), info = el('p', '', 'info');
    WORLDS.forEach(([n, c, d], i) => { const w = el('button', '', 'world'), dot = el('i'); dot.style.background = c; w.append(dot, el('span', n)); w.onclick = () => { [...list.children].forEach((k) => k.classList.toggle('sel', k === w)); info.textContent = d; i === 4 ? sfx.odd() : sfx.click(); }; list.append(w); });
    const note = el('p', '', 'note'), go = el('button', '', 'main wide'), show = list.children; go.style.marginTop = 0;
    const paint = (i) => { const to = IDS[i], here = W.loc === to, why = here ? '' : shut(to), can = !why && !S.jump; go.hidden = !can; go.textContent = here ? 'Fly back to open space' : 'Set course'; go.onclick = () => { closePanel(); askJump(here ? 'space' : to); }; { const id = IDS[i], n = Object.keys(save.got[id] || {}).length, bits = [n && `Chests opened: ${n} of ${id === 'echo' ? 4 : 8}.`, id === 'home' && `Golden eggs: ${Object.keys(save.eggs).length} of ${EGGS}.`, save.best[id] && `Best race: ${save.best[id].toFixed(1)} s.`, save.boss[id] && 'Boss beaten.'].filter(Boolean); if (bits.length) info.textContent = `${WORLDS[i][2]} ${bits.join(' ')}`; }
      note.textContent = S.jump ? 'You are already on your way.' : why || (here ? 'You are here.' : 'Everyone on board travels together.'); if (i === 4 && pieces() === 3) info.textContent = has('e.done') ? 'The place where the song led. Your crew is there.' : 'Three pieces of paper, one map. The line ends exactly where the song begins.'; };
    [...show].forEach((w, i) => { const f = w.onclick; w.onclick = () => { f(); paint(i); }; });
    b.append(list, info, note, go); { const next = ['v.done', 'c.done', 'f.done'].findIndex((k) => !has(k)); list.children[W.loc !== 'space' ? IDS.indexOf(W.loc) : next < 0 ? (pieces() === 3 ? 4 : 0) : next + 1].onclick(); }
  });
  if (!save.mapped) { save.mapped = true; store(); objective(); }
}
const seed = () => (has('v.heart') && !has('v.done') ? ['v.done', 'Plant the Star Seed', 'The Star Seed takes root! Your ship can reach Cinder Reach now.'] : has('c.heart') && !has('c.done') ? ['c.done', 'Put in the Ember Core', 'The Ember Core roars to life! Your ship is warm enough for Frostfall now.'] : null);
// The story quests at the top of the quest list, with the parts you have done and the one you are on.
const story = () => TALES.map(([w, name, parts]) => { const n = parts.findIndex(([k]) => !has(k)), done = n < 0, now = done ? parts.length : n, box = el('section', '', `quest${done ? ' done' : ''}`), list = el('ol'); parts.forEach(([, t], i) => list.append(el('li', i <= now ? t : '???', i < now ? 'ok' : i === now ? 'now' : ''))); const place = LABEL[w][0].toUpperCase() + LABEL[w].slice(1); box.append(el('h3', name), el('p', `${place}. ${done ? 'Finished!' : shut(w) ? 'Locked in Story Mode for now.' : `${now} of ${parts.length} parts done.`}`, 'note'), list); return box; });
const lockers = () => wardrobe(false);

// ---------- modes and input
let locked = false, wantLock = 0;
function grab() { if (isTouch || TEST) return; wantLock = performance.now(); try { const r = $('view').requestPointerLock?.(); r?.catch?.(() => {}); } catch { /* the page can still be played by dragging */ } }
function play() { S.mode = 'play'; $('menu').hidden = $('pause').hidden = true; audio.start(save.vol); audio.pause(false); place(); $('view').focus(); grab(); hud(); }
const modeName = () => (net.realm >= 0 ? `Online: ${REALMS[net.realm]} realm` : !net.mine ? `Online with ${net.shipName}` : net.crew.size ? 'Online with friends' : 'Story Mode');
function pause() { if (S.mode !== 'play') return; S.mode = 'pause'; gfxNote(); $('pause').classList.remove('frommenu'); $('pausetitle').textContent = modeName(); $('pause').firstElementChild.scrollTop = 0; $('ponline').hidden = !ONLINE; $('pause').hidden = false; for (const k in keys) keys[k] = false; stick.x = stick.y = 0; document.exitPointerLock?.(); audio.pause(true); hud(); }
function hud() { const on = S.mode === 'play'; $('hud').hidden = !on && S.mode !== 'chat'; $('touch').hidden = !(on && isTouch); }
document.addEventListener('pointerlockchange', () => { const was = locked; locked = document.pointerLockElement === $('view'); if (was && !locked && S.mode === 'play') pause(); });
document.addEventListener('visibilitychange', () => { if (document.hidden) pause(); });
addEventListener('blur', () => { for (const k in keys) keys[k] = false; fire = false; });
addEventListener('keydown', (e) => {
  if (S.mode === 'photo') { if (!e.repeat && photo.key(e.code)) e.preventDefault(); return; }
  if (S.mode === 'menu') return;
  if (S.mode === 'chat') { if (e.code === 'Escape') { e.preventDefault(); closeChat(); } return; }
  if (S.mode === 'panel' && !e.repeat && (e.code === 'Escape' || ((e.code === 'KeyE' || (e.code === 'KeyM' && $('panel').className === 'map')) && e.target.tagName !== 'INPUT'))) { e.preventDefault(); return closePanel(); }
  if (S.mode === 'pause' && e.code === 'Escape' && !e.repeat) return play(); if (S.mode === 'settings' && e.code === 'Escape') return settings(false);
  if (S.mode !== 'play') return;
  if (/^(Arrow|Space)/.test(e.code)) e.preventDefault();
  if (e.repeat) return; keys[e.code] = true;
  if (e.code === 'KeyE') use(); if (e.code === 'KeyC' && ONLINE) openCrew(); if (/^Digit[1-6]$/.test(e.code) && !mission.key(+e.code[5]) && !gremlin.key(+e.code[5])) shout(+e.code[5] - 1); if (e.code === 'KeyV' && !mission.viewKey()) view(); if (e.code === 'KeyM') openMap(); if (e.code === 'KeyP') { e.preventDefault(); photo.open(); } if (ONLINE && (e.code === 'KeyT' || e.code === 'Enter')) { e.preventDefault(); openChat(); } if (e.code === 'KeyY') answer(true); if (e.code === 'KeyN') answer(false); if (e.code === 'KeyQ') vehicles.openGarage(); if (e.code === 'KeyH') setBoard(!P.board, true); if (e.code === 'KeyB') dance(!S.dance); if (e.code === 'KeyR') bonk(); if (e.code === 'KeyG') grabIt(); if (e.code === 'KeyX') limp(); if (e.code === 'KeyJ') mischief.panel(); if (e.code === 'Escape') pause();
});
addEventListener('keyup', (e) => { keys[e.code] = false; });
const look = (dx, dy, k) => { P.yaw -= dx * k * save.sens; P.pitch = Math.max(-1.45, Math.min(1.45, P.pitch - dy * k * save.sens)); };
const view = () => { S.third = !S.third; sfx.click(); };
let fire = false, sprintOn = false, sprintK = 0;
const firing = () => fire || keys.KeyF;
const limp = () => { if (base.tool('stop')) return; if (!S.out) return duck(); if (P.flop) G.unflop(); else { const r = Math.min(P.speed, 9); flop(P.vel.x * 0.35, P.ground ? 2.2 + r * 0.3 : 1, P.vel.z * 0.35, true); } }, grabIt = () => { if (base.tool('take')) return; if (S.out && !S.seat && !P.fly && !P.car && !P.flop) G.stuff().grab(); };
function setBoard(on, say) { if (on && base.building()) return; if (on && ((!S.out && S.room !== 'hangar') || S.seat || P.fly || P.car || P.flop)) { if (say) toast(S.out ? 'Not right now.' : 'The hoverboard is for outside, and for the Hangar.'); return; } P.duck = false; if (P.board === on) return; P.board = on; $('bboard').classList.toggle('sel', on); if (S.mode === 'play') sfx.board(); if (on) dance(false); }
function dance(on) { if (on && (S.seat || P.board || P.fly || P.car || P.flop)) return; if (!!S.dance === on) return; if (on) { S.wasThird = S.third; S.third = true; } else S.third = !!S.wasThird; S.dance = on; }
let near = null; const use = () => { if (near && S.mode === 'play') near.act(); };
const V = $('view'); let drag = null;
V.addEventListener('mousedown', (e) => { if (S.mode === 'play' && !isTouch) { if (!locked) { drag = [e.clientX, e.clientY]; grab(); } else if (e.button === 0) { if (S.out && G.stuff().held) grabIt(); else if (near && !near.soft && !P.car && !base.building()) use(); else fire = true; } } });
addEventListener('mousemove', (e) => { if (S.mode !== 'play') return; if (locked) look(Math.max(-180, Math.min(180, e.movementX)), Math.max(-180, Math.min(180, e.movementY)), 0.0021); else if (drag) { look(e.clientX - drag[0], e.clientY - drag[1], 0.004); drag = [e.clientX, e.clientY]; } });
addEventListener('mouseup', () => { drag = null; fire = false; });
// touch: left thumb moves, right thumb looks
const fingers = {};
V.addEventListener('pointerdown', (e) => {
  if (e.pointerType !== 'touch' || S.mode !== 'play') return;
  const left = e.clientX < innerWidth * 0.42 && !Object.values(fingers).some((f) => f.left); fingers[e.pointerId] = { left, x: e.clientX, y: e.clientY };
  try { V.setPointerCapture(e.pointerId); } catch { /* not fatal */ }
  if (left) { $('stick').style.cssText = `left:${e.clientX}px;top:${e.clientY}px;bottom:auto`; $('stick').classList.add('on'); }
});
V.addEventListener('pointermove', (e) => {
  const f = fingers[e.pointerId]; if (!f) return;
  if (f.left) { const dx = e.clientX - f.x, dy = e.clientY - f.y, l = Math.hypot(dx, dy) || 1, m = Math.min(l, 52); stick.x = (dx / l) * m / 52; stick.y = (dy / l) * m / 52; $('knob').style.transform = `translate(${stick.x * 52}px,${stick.y * 52}px)`; }
  else { look(e.clientX - f.x, e.clientY - f.y, 0.0058); f.x = e.clientX; f.y = e.clientY; }
});
const lift = (e) => { const f = fingers[e.pointerId]; if (!f) return; delete fingers[e.pointerId]; if (f.left) { stick.x = stick.y = 0; $('knob').style.transform = ''; $('stick').style.cssText = ''; $('stick').classList.remove('on'); } };
V.addEventListener('pointerup', lift); V.addEventListener('pointercancel', lift);
let jumpTap = false;
let jumpHeld = false; $('bjump').onpointerdown = (e) => { e.preventDefault(); jumpTap = jumpHeld = true; }; $('bjump').onpointerup = $('bjump').onpointercancel = $('bjump').onpointerleave = () => { jumpHeld = false; };
$('bzap').onpointerdown = (e) => { e.preventDefault(); fire = true; }; $('bzap').onpointerup = $('bzap').onpointercancel = $('bzap').onpointerleave = () => { fire = false; };
$('brun').onpointerdown = (e) => { e.preventDefault(); sprintOn = !sprintOn; $('brun').classList.toggle('sel', sprintOn); sfx.click(); }; $('bboard').onclick = () => setBoard(!P.board, true); $('info').onclick = () => { if (S.mode === 'play') mischief.panel(); }; $('buse').onclick = use; $('bview').onclick = () => mission.viewKey() || view(); $('bbonk').onpointerdown = (e) => { e.preventDefault(); bonk(); }; $('bgrab').onpointerdown = (e) => { e.preventDefault(); grabIt(); }; $('bflop').onpointerdown = (e) => { e.preventDefault(); limp(); }; $('pcars').onclick = $('bcar').onclick = () => { if (S.mode === 'pause') play(); vehicles.openGarage(); }; $('pphoto').onclick = () => { play(); photo.open(); }; $('pbase').onclick = () => { play(); base.openBase(); }; $('pbattle').onclick = () => { play(); battle.openBattle(); }; $('pgremlin').onclick = () => { play(); gremlin.openGremlin(); }; $('pmission').onclick = () => { play(); mission.openMissions(); }; $('pseek').onclick = () => { play(); openSeek(); }; $('silly').onclick = () => { play(); mischief.panel(); }; $('nobonk').checked = !save.nobonk; $('nobonk').onchange = (e) => { save.nobonk = !e.target.checked; store(); }; $('bcrew').onclick = () => openCrew(); $('bmap').onclick = () => openMap(); $('bchat').onclick = () => openChat(); $('bpause').onclick = pause;
const settings = (on) => { S.mode = on ? 'settings' : 'menu'; $('pause').hidden = !on; $('menu').hidden = on; $('pause').classList.toggle('frommenu', on); $('pausetitle').textContent = 'Settings'; if (on) gfxNote(); }; { const k = el('button', 'Done', 'main'); k.id = 'done'; k.onclick = () => settings(false); $('full').before(k); }
$('start').onclick = (e, quiet) => { if (ONLINE) { save.name = $('name').value.trim().slice(0, 14); store(); connect(online); } play(); if (!quiet && !W.powered && !W.quiet && !$('start').dataset.join) toast('You wake up. It is dark, and the ship is silent.'); }; $('realms').onclick = () => { $('start').onclick(null, true); openCrew(); }; $('ponline').onclick = () => { play(); openCrew(); }; $('settings').onclick = () => settings(true); $('resume').onclick = () => play(); $('home').onclick = () => { $('start').onclick(); goHome(); }; $('phome').onclick = goHome; $('close').onclick = closePanel;
$('restart').onclick = () => {
  if (!net.mine) { toast('You can only restart your own ship.'); return play(); }
  W.powered = save.mapped = false; W.cells = [0, 0, 0]; W.flags = {}; W.loc = 'space'; S.jump = null; S.out = false; keep(); sendCrew({ t: 'reset' }); P.pos.set(-7.2, 0, -11.9); P.yaw = -1.9; S.seat = null; S.room = ''; showWorld(); play();
};
$('sens').value = save.sens; $('sens').oninput = (e) => { save.sens = +e.target.value; store(); };
$('vol').value = save.vol; $('vol').oninput = (e) => { save.vol = +e.target.value; audio.volume(save.vol); store(); };
$('gfx').value = save.gfx; $('gfx').onchange = (e) => { save.gfx = e.target.value; cut = 0; tries = 0; setupGraphics(); store(); gfxNote(); };
$('full').onclick = () => { try { (document.fullscreenElement ? document.exitFullscreen() : document.documentElement.requestFullscreen())?.catch?.(() => {}); } catch { /* not supported here */ } };
if (!document.documentElement.requestFullscreen) $('full').hidden = true;
// While trying things on, slide the picture so the shop panel never covers you.
let framed = ''; function frameShop() {
  const w = innerWidth, h = innerHeight, c = $('panel').querySelector('.card').getBoundingClientRect(); if (!c.width) return;
  const wide = c.left > w * 0.25, x = wide ? Math.round((w - c.left) / 2) : 0, y = wide ? 0 : Math.round((h - c.top) / 2), key = [w, h, x, y].join();
  if (key !== framed || !cam.view?.enabled) { framed = key; cam.setViewOffset(w, h, x, y, w, h); }
}
let rz; addEventListener('resize', () => { clearTimeout(rz); rz = setTimeout(setupGraphics, 60); });

// ---------- playing with friends
const sendProfile = () => { const p = { t: 'profile', name: save.name, suit: save.suit, board: G.petRide ?? save.board, gun: save.gun, level: save.level?.n || 1, pet: G.pets?.badge() || 0 }; sendMe(p); sendCrew(p); };
// Fast travel to someone, or nothing when they are already here, still arriving, or hiding.
const goTo = (id) => { const o = others.get(id); return o?.init && !secret(id) && !(nearby(o) && Math.hypot(o.pos.x - P.pos.x, o.pos.z - P.pos.z) < 15) ? () => fastTo(id) : null; };
// One window for everything online: realms anyone can join, friends, and your crew code.
function openCrew() {
  const g = { toast, close: closePanel, chatOn, setChat, where: whereIs, go: goTo }, realm = net.realm >= 0;
  panel(realm ? `Online: ${REALMS[net.realm]} realm` : 'Play online', (b) => {
    if (net.crew.size) { const s = el('div', '', 'shouts'); EMOTES.forEach((t, i) => { const k = el('button', t); k.onclick = () => { shout(i); closePanel(); }; s.append(k); }); b.append(s); }
    if (realm) { crewPanel(b, g); b.append(el('h3', 'Other realms')); realmPanel(b, g, true); } else { b.append(el('h3', 'Realms')); realmPanel(b, g); b.append(el('h3', 'Play with friends')); crewPanel(b, g); }
  }); $('panel').className = 'crew'; $('news').hidden = true; watchRealms(true);
}
const openRealms = openCrew;
// The quick way to Wobbleton, from the menu, the pause menu or the map. It works even before the ship has power.
function goHome() {
  if (S.mode === 'panel') closePanel(); if (S.mode !== 'play') play(); if (S.jump) return toast('The ship is already on its way somewhere.');
  if (W.loc === 'home') { if (!S.out) goOut(); return; }
  if (S.out) goIn(true); arrive('home'); goOut(); sfx.arrive(); toast('Welcome to Wobbleton! Your ship is right behind you.');
}
// Buttons to fly to any world that is open to you. The planets are locked one by one in Story Mode only.
const flyTo = () => {
  if (!together() && !save.mapped) return W.loc !== 'home' || !S.out ? [homeButton()] : []; const box = el('div', '', 'flyto');
  WORLDS.forEach(([n, c], i) => { const id = IDS[i], b = el('button', '', W.loc === id ? 'main' : ''), dot = el('i'); dot.style.background = c; b.append(dot, el('span', n)); if (W.loc === id) { if (S.out) return; b.onclick = () => { closePanel(); if (!S.jump) goOut(); }; } else if (shut(id)) { b.innerHTML += '<svg class="i" aria-hidden="true"><use href="#i-lock"/></svg>'; b.style.opacity = 0.6; b.onclick = () => toast(shut(id)); } else b.onclick = () => (id === 'home' ? goHome() : (closePanel(), askJump(id))); box.append(b); });
  return [el('h3', 'Fly to'), box];
};
const homeButton = () => { const b = el('button', 'Go to Wobbleton', 'main wide'); b.onclick = goHome; return b; };
function openMap() { if (S.mode !== 'play') return; panel(S.out ? 'Map' : 'Map of the ship', (b) => { b.append(...flyTo()); { const k = el('button', 'Crew missions', 'wide'); k.onclick = () => { closePanel(); mission.openMissions(); }; const q = el('button', 'Team battles', 'wide'); q.onclick = () => { closePanel(); battle.openBattle(); }; b.append(k, q); const v = el('button', 'Vehicles and races', 'wide'); v.onclick = () => { closePanel(); vehicles.openGarage(); }; const w = el('button', 'Your base', 'wide'); w.onclick = () => { closePanel(); base.openBase(); }; const g = el('button', 'Giants', 'wide'); g.onclick = () => { closePanel(); giants.open(); }; const p = el('button', 'Pets', 'wide'); p.onclick = () => { closePanel(); pets.open(); }; const f = el('button', 'Photo mode', 'wide'); f.onclick = () => { closePanel(); photo.open(); }; b.append(p, v, w, g, f); } if (!S.out) { const k = el('button', 'Play hide and seek', 'wide'); k.onclick = () => { closePanel(); openSeek(); }; const q = el('button', 'Play imposter', 'wide'); q.onclick = () => { closePanel(); gremlin.openGremlin(); }; b.append(q, k); } mapPanel(b, (box) => { if (ONLINE) peopleList(box, { where: whereIs, go: goTo, close: closePanel }); }); }); $('panel').className = 'map'; }
let shoutT = 0;
function shout(k) { if (!net.crew.size) return; const n = performance.now(); if (n - shoutT < 700) return; shoutT = n; sendCrew({ t: 'emote', k }); if (k === 0) avatar.wave(); sfx.click(); toast(`You: ${EMOTES[k]}`); }
let shareT = 0, locT = 0, lastPos = '', lastSent = 0;
function share(dt) {
  if (!net.crew.size || (shareT += dt) < 0.1) return; shareT = 0; const r2 = (v) => Math.round(v * 100) / 100, seat = S.seat;
  const m = [r2(P.pos.x), r2(seat ? seat.eye.y - 1.25 : P.pos.y), r2(P.pos.z), r2(seat ? P.yaw : P.face), r2(P.pitch), (P.ground ? 0 : 1) + (seat ? 2 : 0) + (S.out ? 4 : 0) + (P.board ? 8 : 0) + (P.ride || P.car ? 2 : 0) * (seat ? 0 : 1) + (isArmed() ? 16 : 0) + (S.dance ? 32 : 0) + (P.jet > 0 ? 64 : 0) + (up('bit') ? 128 : 0) + (P.flop ? 256 : 0) + (P.bonk > 0 ? 512 : 0) + (P.duck ? 1024 : 0) + (P.boxed ? 2048 : 0) + Math.max(0, LOCS.indexOf(W.loc)) * 4096], k = m.join(), n = performance.now();
  if (k !== lastPos || n - lastSent > 2000) { lastPos = k; lastSent = n; sendCrew(m); }
}
const news = () => { if (S.mode !== 'panel') $('news').hidden = false; }, alerted = {};
const crewKey = isTouch ? 'Tap Crew' : 'Press C';
const WHY = { offline: 'They do not have the game open right now.', away: 'They are visiting another ship right now.', nobody: 'No crew has that code. Check it and try again.', full: 'That ship is full.', blocked: 'You cannot visit that ship.', kicked: 'You were sent back to your own ship.',  };
const ADDED = { no: 'They said no this time.', sent: 'Friend request sent.', already: 'You are already friends.', friends: 'You are now friends!', nobody: 'No crew has that code. Check it and try again.', full: 'That friends list is full.', self: 'That is your own code.' };
const tellMode = () => { $('aboard').textContent = together() ? `${modeName()}, ${net.crew.size + 1} playing` : 'Story Mode'; };
let away = false, arrived = -1e4;
const online = {
  profile: () => ({ name: save.name, suit: save.suit, board: G.petRide ?? save.board, gun: save.gun, level: save.level?.n || 1, pet: G.pets?.badge() || 0 }), ownWorld: () => ({ cells: save.cells, powered: save.powered, flags: save.flags, loc: save.loc }), looking: () => toast('Knocking on their airlock...'),
  loc: () => W.loc, said: (s, f) => heardFriend(s, f),
  wants: (p) => askCard({ key: p.id, name: p.name, note: 'Friends can see your crew name and visit your ship.', yes: () => answerAsk(p.id, true), no: () => answerAsk(p.id, false) }),
  changed: () => { $('bchat').hidden = !net.on; refreshPanel(); refreshRealms(); tellMode(); objective(); },
  boarded: (m, moved) => {
    newShip();
    if (m.mine && !away) return; away = !m.mine; arrived = away ? performance.now() : -1e4;
    const realm = m.realm >= 0; S.jump = null; S.out = false; W.powered = realm || m.world.powered; W.cells = realm ? [1, 1, 1] : [...m.world.cells]; W.flags = realm ? { ...save.flags } : { ...m.world.flags }; W.loc = m.world.loc;
    for (const id in rooms) rooms[id].powerTarget = 0; showWorld(true); m.crew.forEach((p) => addOther(p, people)); lastPos = '';
    if (moved) { S.seat = null; S.lock = 'in'; P.vel.set(0, 0, 0); P.pos.set(-0.6 + Math.random() * 1.2, 0, -5 + Math.random() * 1.5); P.yaw = P.face = 0; P.pitch = 0; const f = $('fade'); f.style.transition = 'none'; f.classList.add('on'); void f.offsetWidth; f.style.transition = ''; setTimeout(() => f.classList.remove('on'), 150); sfx.air(); S.room = ''; place(); objective(); toast(realm ? `Welcome to the ${m.name} realm! Every world is unlocked. Open the map to fly anywhere.` : m.mine ? 'Back in Story Mode.' : `Welcome aboard ${m.name}'s ship!`); }
  },
  joined: (p, again) => { addOther(p, people); lastPos = ''; if (!again && performance.now() - arrived > 4000) { sfx.pick(); toast(net.realm >= 0 ? `${p.name} joined the realm!` : `${p.name} joined you! Every world is unlocked while you play together.`); } },
  left: (id, p, quiet) => { dropAsk(id); removeOther(id); if (!quiet && p) toast(net.realm >= 0 ? `${p.name} left the realm` : `${p.name} left the ship.`); },
  moved: moveOther,
  event: (m, name) => {
    if (m.t === 'cell') { W.cells[m.i] = 1; keep(); showWorld(); sfx.pick(); toast(`${name} found a power cell (${S.cells} of 3)`); }
    else if (m.t === 'power') { W.powered = true; W.cells = [1, 1, 1]; keep(); sfx.power(); showWorld(); toast(`${name} restarted the reactor!`); }
    else if (m.t === 'world') { W.powered = m.world.powered; W.cells = [...m.world.cells]; W.flags = { ...m.world.flags }; keep(); showWorld(); place(); }
    else if (m.t === 'flag') { const o = others.get(m.id); if (W.flags[m.k] || (net.realm >= 0 && !(fits(m.k) && S.out && o && nearby(o) && Math.hypot(o.pos.x - P.pos.x, o.pos.z - P.pos.z) < (W.loc === 'ghost' ? 80 : 40)))) return; W.flags[m.k] = 1; keep(); objective(); heard(m.k, name); }
    else if (m.t === 'act') hearAct(m, name); else if (m.t === 'say') heardChat(m.s, name, m.id);
    else if (m.t === 'note') { const o = others.get(m.id); if (o && S.out && nearby(o)) heardNote(m.n); }
    else if (m.t === 'emote') { emote(m.id, m.k); sfx.click(); }
  },
  online: (f) => { const n = Date.now(); if (n - (alerted[f.code] || 0) < 60000) return; alerted[f.code] = n; sfx.beep(); news(); toast(`${f.name} is online! ${crewKey} to visit.`); },
  asked: (a) => { askCard({ key: a.code, name: a.name, note: 'Friends can see when you are online and visit your ship.', yes: () => sendMe({ t: 'accept', code: a.code }), no: () => sendMe({ t: 'decline', code: a.code }) }); },
  invited: (a) => { sfx.beep(); news(); toast(`${a.name} invites you to their ship! ${crewKey} to visit.`); },
  added: (why) => toast(ADDED[why] || 'That did not work. Try again.'),
  refused: (why) => toast(WHY[why] || 'Could not reach that ship.'),
};
const actV = new THREE.Vector3();
function hearAct({ a, id }, name) {
  const o = others.get(id), out = !!(o?.flags & 4); if (a[0] === 6 && a[1] < 100) { if (!S.out && !out && o) { if (a[1] >= 20) G.shipActs[a[1]]?.(a[2]); else G.shipAct(a[1], a[2]); } return; } if (a[0] === 10) { if (a.length > 2) hearSeek(a, id, name); return; } if (a[0] === 11) { if (a.length > 2) mission.hear(a, id, name); return; } if (a[0] === 13) { if (a.length > 2) gremlin.hear(a, id, name); return; } if (a[0] === 14) { battle.hear(a, id, name); return; } if (a[0] === 15) { battle.hearBots(a, id); return; } if (a[0] === 20) { if (a.length > 2) photo.hear(a, id, name); return; } if (a[0] === 19) { giants.hear(a, id, name); return; } if (a[0] === 18) { if (a.length > 2) base.hear(a, id, name); return; } if (a[0] === 17) { if (a.length > 2) vehicles.hear(a, id, name, S.out && !!o && nearby(o)); return; } if (a[0] === 12) { if (a.length > 5) mission.hearPilot(a, id); return; } if (!o || !nearby(o)) return; if (a[0] === 16) { if (S.out && a.length > 2) vehicles.hearCar(a, id); return; }
  if (a[0] === 1 && a.length > 6) shot(a[1], a[2], a[3], actV.set(a[4], a[5], a[6]), (a[7] | 0) & 3, false, Math.max(0, (a[7] | 0) >> 2) % GUNS.length); else if (a[0] === 9) { if (S.out) hearBonk(a, name); } else if (a[0] === 7 || a[0] === 8) { if (S.out) G.stuff().hear(a, id); } else if (a[0] === 5 && a.length > 6) (S.out ? world().x.ball : G.shipBall).hear(a); else if (S.out && a[0] === 6) world().x.hear(a); else if (S.out && a[0] < 5) hearFoe(world(), a, id, name);
}
function setupOnline() {
  if (!ONLINE) return; $('realms').hidden = $('namebox').hidden = $('bcrew').hidden = $('crewkey').hidden = false; $('name').value = save.name || '';
  const c = tidyCode(location.hash.slice(1)); if (c.length === 8) { visit(c); $('start').dataset.join = 1; history.replaceState(null, '', location.pathname); }
}

// ---------- movement
const RAD = 0.3;
const solids = (q = P.pos) => (S.out ? world().at(q.x, q.z) : colliders);
const hits = (x, y, z, tall = P.duck ? 1.0 : 1.7) => { for (const c of solids()) if (c.on && x + RAD > c.x0 && x - RAD < c.x1 && z + RAD > c.z0 && z - RAD < c.z1 && y + tall > c.y0 && y + 0.4 < c.y1) return true; return false; };
// Ducking, on the ship: you are lower, slower and much harder to spot.
function duck(on = !P.duck) { if (on && (S.out || S.seat || P.board)) return; if (!on && P.duck && hits(P.pos.x, P.pos.y, P.pos.z, 1.7)) return toast('There is no room to stand up here.'); P.duck = on; if (on) { dance(false); sprintOn = false; } }
function floorAt(x, y, z) { let f = S.out ? world().height(x, z) : 0; for (const c of solids()) if (c.on && c.y1 <= y + 0.41 && c.y1 > f && x + 0.2 > c.x0 && x - 0.2 < c.x1 && z + 0.2 > c.z0 && z - 0.2 < c.z1) f = c.y1; return f; }
let stepD = 0, bob = 0;
let jumped = false, twice = false, climb = 0, floor0 = 0;
// spins and long jumps on the hoverboard
let spun = 0, airT = 0, yaw1 = 0; const turned = () => { const d = Math.atan2(Math.sin(P.yaw - yaw1), Math.cos(P.yaw - yaw1)); yaw1 = P.yaw; return d; };
function tricks(dt, ride) {
  const d = turned(); if (!ride) { spun = airT = 0; return; } if (!P.ground) { spun += d; airT += dt; return; } if (airT > 0.35) { const deg = Math.floor((Math.abs(spun) * 57.3 + 50) / 180) * 180; if (deg >= 180) { mischief.score(`${deg} spin`, deg / 6); mischief.best('spin', deg); sfx.ring(deg / 90); } if (airT > 1) mischief.score('Big air', Math.round(airT * 20)); if (deg >= 180 || airT > 1) G.trick?.(deg, airT); } spun = airT = 0;
}
function move(dt) {
  if (P.fly) {                                        // shot out of a star cannon: follow the arc, then land
    const f = P.fly; f.t += dt; const u = Math.min(1, f.t / f.T), y = f.y0 + (f.y1 - f.y0) * u + f.h * 4 * u * (1 - u); P.vel.set((f.x1 - f.x0) / f.T, (y - P.pos.y) / Math.max(dt, 0.001), (f.z1 - f.z0) / f.T); P.pos.set(f.x0 + (f.x1 - f.x0) * u, y, f.z0 + (f.z1 - f.z0) * u); P.ground = false; P.speed = 5; if (Math.random() < 0.5) burst(P.pos.x, P.pos.y + 0.6, P.pos.z, '#ffe6a0', 2, { speed: 0.6, up: 0.4, t: 0.7 });
    if (u >= 1) { P.fly = null; P.vel.set(0, 0, 0); P.ground = true; S.shake = 0.3; sfx.land(); burst(P.pos.x, P.pos.y + 0.1, P.pos.z, '#ffffff', 18, { glow: false, speed: 4, up: 1.6, size: 0.35, t: 0.5 }); } return;
  }
  P.boardK = pets.boardOf(); tickBonk(dt);
  let mx = (keys.KeyD || keys.ArrowRight ? 1 : 0) - (keys.KeyA || keys.ArrowLeft ? 1 : 0) + stick.x, mz = (keys.KeyS || keys.ArrowDown ? 1 : 0) - (keys.KeyW || keys.ArrowUp ? 1 : 0) + stick.y;
  let l = Math.hypot(mx, mz); if (l > 1) { mx /= l; mz /= l; } if ((P.stun -= dt) > 0) { mx = mz = l = 0; } if (l > 0.4 && S.dance) dance(false); if (l > 0.4) S.zoom = 0;
  if (P.car) { const w = !!(keys.Space || jumpTap), press = w && !jumped; jumped = w; jumpTap = false; vehicles.drive(dt, mx, mz, !!(keys.Space || jumpHeld), press, !!(keys.ShiftLeft || keys.ShiftRight || sprintOn)); sprintK += (0 - sprintK) * Math.min(1, dt * 7); return; }
  if (P.flop) { const s = Math.sin(P.yaw), c = Math.cos(P.yaw), w = !!(keys.Space || jumpTap); jumpTap = false; tickFlop(dt, mx * c + mz * s, mz * c - mx * s, w && !jumped, solids(), floorAt); jumped = w || (jumped && P.flop); return; }
  if (P.ride) { const w = !!(keys.Space || jumpTap); jumpTap = false; P.ride(dt, mx, w && !jumped); jumped = w; return; }        // a quest has put you on something that moves by itself
  if (S.seat) { if (l > 0.4 && !S.seat.hold) { P.pos.copy(S.seat.stand); S.seat = null; } P.speed = 0; return; }
  if (sprintOn && l < 0.05 && P.ground && P.speed < 0.3) { sprintOn = false; $('brun').classList.remove('sel'); }
  const run = (keys.ShiftLeft || keys.ShiftRight || sprintOn) && l > 0.3, wet = S.out && P.pos.y < world().WATER - 0.25, ride = P.board, s = Math.sin(P.yaw), c = Math.cos(P.yaw); P.boost = Math.max(0, P.boost - dt); if (!S.out && P.board && S.room !== 'hangar') setBoard(false);
  const sp = (ride ? (up('turbo') ? 16.5 : 13) * P.boardK.speed * (run ? 1.12 : 1) : P.duck ? 2.1 : run ? (S.out ? 8.8 : 6.8) : S.out ? 4.7 : 3.7) * (wet && !ride ? 0.62 : 1) * (P.boost > 0 ? 1.3 : 1) * battle.pace(); sprintK += ((run && P.speed > 5 ? 1 : 0) - sprintK) * Math.min(1, dt * 7);
  const tx = (mx * c + mz * s) * sp, tz = (mz * c - mx * s) * sp, k = P.stun > 0 || P.bonk > 0 ? 0 : 1 - Math.exp(-dt * (P.ground ? (ride ? 3.2 * (P.boardK.slide || 1) : S.out && world().slip?.(P.pos.x, P.pos.y, P.pos.z) ? 1.5 : 13) : ride ? 2 : 4));
  P.vel.x += (tx - P.vel.x) * k; P.vel.z += (tz - P.vel.z) * k;
  let slip = false; if (S.out && P.ground && !world().ramp?.(P.pos.x, P.pos.z)) {          // too steep to stand on: slide back down
    const V = world(), x = P.pos.x, z = P.pos.z, gx = (V.height(x + 0.3, z) - V.height(x - 0.3, z)) / 0.6, gz = (V.height(x, z + 0.3) - V.height(x, z - 0.3)) / 0.6, g = Math.hypot(gx, gz);
    if (g > 0.95 && P.pos.y < V.height(x, z) + 0.15) { slip = true; P.vel.x = -gx / g * 4; P.vel.z = -gz / g * 4; }
  }
  const want = !!(keys.Space || jumpTap), press = want && !jumped, hold = keys.Space || jumpHeld; jumped = want; jumpTap = false; P.jet = Math.max(0, (P.jet || 0) - dt); if (P.ground) twice = false;
  if (want && P.duck) { if (press) duck(false); } else if (want && P.ground && !slip) { P.vel.y = ride ? 5.4 * P.boardK.jump : 4.6; if (ride && climb > 2) P.vel.y += climb * 0.8; climb = 0; P.ground = false; dance(false); } else if (press && !P.ground && up('jets') && !twice) { twice = true; P.vel.y = 5.6; P.jet = 0.35; sfx.jet(); burst(P.pos.x, P.pos.y + 0.7, P.pos.z, '#8fe3ff', 14, { speed: 1.5, up: -3, t: 0.4 }); }
  if (hold && !P.ground && up('jets') && twice && P.vel.y < -2.4) { P.vel.y = -2.4; P.jet = 0.1; }
  const stuck = hits(P.pos.x, P.pos.y, P.pos.z);   // should not happen, but never trap the player
  const free = (x, z) => stuck && (S.out || Object.values(rooms).some((r) => x > r.x0 + 0.55 && x < r.x1 - 0.55 && z > r.z0 + 0.55 && z < r.z1 - 0.55));
  const steep = (x, z) => { if (!S.out) return false; const V = world(), h = V.height(x, z), d = Math.hypot(x - P.pos.x, z - P.pos.z); return !V.inBounds(x, z) || (P.ground && P.pos.y < V.height(P.pos.x, P.pos.z) + 0.3 ? h - V.height(P.pos.x, P.pos.z) > d * 0.8 : h > P.pos.y + 0.35); };
  const nx = P.pos.x + P.vel.x * dt; if (!steep(nx, P.pos.z) && (free(nx, P.pos.z) || !hits(nx, P.pos.y, P.pos.z))) P.pos.x = nx; else P.vel.x = 0;
  const nz = P.pos.z + P.vel.z * dt; if (!steep(P.pos.x, nz) && (free(P.pos.x, nz) || !hits(P.pos.x, P.pos.y, nz))) P.pos.z = nz; else P.vel.z = 0;
  P.vel.y -= 11.5 * (S.lowG > 0 ? (S.out ? 0.35 : 0.2) : S.float && !S.out ? 0.36 : 1) * dt; const f = (P.floor = floorAt(P.pos.x, P.pos.y, P.pos.z)); if (P.vel.y > 0 && hits(P.pos.x, P.pos.y + P.vel.y * dt, P.pos.z)) P.vel.y = 0; P.pos.y += P.vel.y * dt;
  const rate = P.ground ? (f - floor0) / Math.max(dt, 0.004) : 0; floor0 = f; if (ride && P.ground && climb > 3 && rate < climb - 1.5) { P.vel.y = Math.min(13, climb * 1.3); P.ground = false; P.pos.y = Math.max(P.pos.y, floor0) + P.vel.y * dt; sfx.jet(); climb = 0; }     // off the top of a ramp or a hill
  if (S.out && P.vel.y < -21 && P.pos.y <= f) { flop(0, 5, 0); return; }
  P.drop = P.vel.y; if ((P.pos.y <= f && P.vel.y <= 0.01) || (P.pos.y < f - 0.2) || (P.ground && P.pos.y - f < 0.3 && P.vel.y <= 0)) { if (!P.ground && P.vel.y < -2) { sfx.land(); dip = Math.min(0.32, -P.vel.y * 0.022); if (S.out && P.vel.y < -4) burst(P.pos.x, f + 0.1, P.pos.z, '#ffffff', 9, { glow: false, speed: 2.5, up: 0.8, size: 0.26, t: 0.4 }); } P.pos.y += (f - P.pos.y) * (f > P.pos.y ? Math.min(1, dt * 22) : 1); if (Math.abs(P.pos.y - f) < 0.01) P.pos.y = f; P.vel.y = 0; P.ground = true; climb = P.speed > 4 && Math.abs(rate) < 25 ? climb + (rate - climb) * Math.min(1, dt * 22) : 0; } else P.ground = false; tricks(dt, ride);
  P.speed = Math.hypot(P.vel.x, P.vel.z);
  if (S.out && P.vel.y <= 0) for (const b of world().bouncers) if (b.on !== false && Math.hypot(b.x - P.pos.x, b.z - P.pos.z) < 1.9 && P.pos.y < b.y + 1.3 && P.pos.y > b.y - 1) { P.vel.y = b.v; P.ground = false; b.t = 1; sfx.boing(); }
  if (!S.out && landed() && P.pos.x > 8.3 && doors.find((d) => d.id === 'outer').open > 0.6) goOut();
  if (ride && P.speed > 3 && Math.random() < dt * 40) burst(P.pos.x - P.vel.x * 0.06, P.pos.y + 0.12, P.pos.z - P.vel.z * 0.06, P.boardK.trail, 1, { speed: 0.5, up: 0.5, g: 0, t: 0.5 });
  if (P.ground && P.speed > 0.6 && !ride) { stepD += P.speed * dt; bob += P.speed * dt * 2.1; if (stepD > (run ? 2.3 : 1.7)) { stepD = 0; wet ? sfx.splash() : sfx.step(); if (S.out && run) burst(P.pos.x, P.pos.y + 0.08, P.pos.z, wet ? '#8ff0ff' : '#cfc3ea', 3, { glow: false, speed: 1, up: 0.9, size: 0.22, t: 0.4 }); } }
  if (P.speed > 0.4) { const want = Math.atan2(-P.vel.x, -P.vel.z); let d = want - P.face; d = Math.atan2(Math.sin(d), Math.cos(d)); P.face += d * Math.min(1, dt * 11); }
}
function rayHit(o, d, max) { let best = max; for (const c of solids()) { if (!c.on) continue; let lo = 0, hi = best; for (const [a, b, p, q] of [[c.x0, c.x1, o.x, d.x], [c.y0, c.y1, o.y, d.y], [c.z0, c.z1, o.z, d.z]]) { const i = 1 / (q || 1e-9), u = (a - p) * i, v = (b - p) * i; lo = Math.max(lo, Math.min(u, v)); hi = Math.min(hi, Math.max(u, v)); } if (lo <= hi && lo > 0 && lo < best) best = lo; } return best; }

const eye = new THREE.Vector3(), dir = new THREE.Vector3(), tmp = new THREE.Vector3(); let eyeY = 1.6, camD = 0, dip = 0, fovK = 0;
function camera(dt) {
  const car = vehicles.camera();
  dip *= Math.exp(-dt * 9); fovK += ((S.zoom ? S.zoom - 72 : sprintK * 7 + (P.board ? Math.min(12, P.speed * 0.75) : 0) + (P.fly || P.ride ? 12 : 0) + (P.car ? Math.min(14, P.speed * 0.5) + (P.car.c.fast ? 6 : 0) : 0) + (P.boost > 0 ? 5 : 0)) - fovK) * Math.min(1, dt * 6); const fov = (cam.aspect < 0.8 ? 84 : 72) + fovK; if (Math.abs(fov - cam.fov) > 0.05) { cam.fov = fov; cam.updateProjectionMatrix(); }
  if (S.seat) eye.copy(S.seat.eye); else { const y = P.pos.y + (car ? car.eye : P.duck ? 0.82 : 1.6); eyeY += (y - eyeY) * Math.min(1, dt * 18); if (Math.abs(y - eyeY) > 1) eyeY = y; eye.set(P.pos.x, eyeY + (S.third || car ? 0 : Math.sin(bob) * (P.board ? 0 : 0.022 + sprintK * 0.03) * Math.min(1, P.speed / 3) - dip + (P.board ? 0.3 + Math.sin(T * 3) * 0.03 : 0)), P.pos.z); }
  { const side = P.speed > 0.5 ? (P.vel.x * Math.cos(P.yaw) - P.vel.z * Math.sin(P.yaw)) : 0; roll += (-side * (P.board ? 0.011 : 0.003) - roll) * Math.min(1, dt * 7); } cam.rotation.set(P.pitch, P.yaw, S.third || car ? 0 : roll); cam.getWorldDirection(dir); cam.position.copy(eye);
  const third = !!(car || S.third || S.locker || P.flop || P.fly?.show || (P.bonk > 0 && S.third)); avatar.group.visible = third;
  if (third) { tmp.copy(dir).negate(); if (S.locker) { tmp.y = 0.05; tmp.normalize(); } const d = Math.max(0.35, rayHit(eye, tmp, car ? car.back : P.board || P.fly || P.ride || P.flop ? 4.6 : S.locker ? 3.4 : 3.1) - 0.2); camD = d < camD ? d : camD + (d - camD) * Math.min(1, dt * 6); cam.position.addScaledVector(tmp, camD); if (S.locker) { cam.rotation.x = -0.05; frameShop(); } else if (cam.view?.enabled) cam.clearViewOffset(); const r = S.out ? null : roomAt(); if (S.out) cam.position.y = Math.max(cam.position.y, world().height(cam.position.x, cam.position.z) + 0.35); if (r) cam.position.y = Math.min(Math.max(cam.position.y, 0.2), r.h - 0.35); if (camD < 0.6) avatar.group.visible = false; } else camD = 0;
  avatar.group.position.copy(P.pos); avatar.group.rotation.y = S.locker ? P.yaw + Math.PI : S.seat ? P.yaw : P.face; if (S.seat) avatar.group.position.y = S.seat.eye.y - 1.25;
  if (S.shake) { cam.position.x += (Math.random() - 0.5) * S.shake * 0.12; cam.position.y += (Math.random() - 0.5) * S.shake * 0.12; }
}
let roll = 0;
const roomAt = () => Object.values(rooms).find((r) => r.contains(P.pos.x, P.pos.z));

function findNear() {
  { const v = vehicles.offer(eye, dir); if (v && P.car) { near = v; prompt(); return; } offered = v || base.offer(eye, dir); if (base.building()) { near = offered = null; prompt(); return; } }
  let best = null, score = 0.8;
  for (const t of things) { if (!!t.out !== !!S.out || (t.when && !t.when())) continue; tmp.copy(t.p).sub(eye); const d = tmp.length(); if (d > t.r) continue; const dot = d < 0.5 ? 1 : tmp.dot(dir) / d; const s = dot + (t.r - d) * 0.03; if (dot > 0.8 && s > score) { best = t; score = s; } }
  // looking at someone you play with, close by, lets you ask them to be friends
  if (!best && !offered && ONLINE && !S.seat) for (const [id, o] of others) { const p = net.crew.get(id); if (!p || !o.av.group.visible || !(p.wants || canAsk(p))) continue; tmp.copy(o.pos).setY(o.pos.y + 1.3).sub(eye); const d = tmp.length(); if (d < 2.8 && tmp.dot(dir) / d > 0.9) { best = { soft: true, label: () => (p.wants ? `Be friends with ${o.name}` : `Ask ${o.name} to be friends`), act: () => { dropAsk(id); sendCrew({ t: 'befriend', id }); } }; break; } }
  near = S.seat ? null : best || offered; prompt();
}
let offered = null; function prompt() {
  const p = $('prompt'); p.classList.toggle('on', !!near); $('buse').hidden = !near;
  if (near) { const l = near.label(); if ($('ptext').textContent !== l) $('ptext').textContent = l; }
}

// ---------- every frame
const NIGHT = { sky: '#8fb4e8', floor: '#6a4a98', i: 2.3, sun: '#c2ccff', si: 1.5, at: [-35, 80, -45] }, DIM = new THREE.Color(0.2, 0.23, 0.36), WHITE = new THREE.Color(1, 1, 1); let T = 0, scrT = 0;
function step(dt) {
  T += dt; if (S.mode === 'menu' && !S.onMenu) { S.onMenu = true; place(true); } else if (S.mode === 'play' && S.onMenu !== false) { S.onMenu = false; place(); } const u = space.userData; u.home.userData.body.rotation.y = T * 0.006; u.giant.userData.body.rotation.y = T * 0.01; u.moon.userData.body.rotation.y = T * 0.008; u.rocks.position.z = Math.sin(T * 0.02) * 20;
  if (S.mode === 'menu' || S.mode === 'settings' || S.back === 'menu') {
    const a = 2.3 + Math.sin(T * 0.06) * 0.45, wide = cam.aspect > 1; cam.position.set(Math.sin(a) * 100, 27 + Math.sin(T * 0.1) * 3, Math.cos(a) * 100); cam.lookAt(0, 0, 0); if (wide) cam.rotateY(0.24); else cam.rotateX(-0.12); if (!wide) cam.position.multiplyScalar(1.5);
    hull.userData.beacon.visible = T % 1.6 < 0.8; hull.userData.tick(T, S.mode !== 'menu'); tickSun(renderer, sunL, NIGHT.at, P, false); sunL.position.copy(SUN).multiplyScalar(100);
  } else {
    if (S.mode === 'play' && !S.down) { const k = P.speed > 9 && dt > 0.02 ? 2 : 1; for (let i = 0; i < k; i++) move(dt / k); }
    photo.tick(dt); if (!photo.camera(cam, avatar, rayHit) && !mission.camera(dt)) camera(dt); if (S.mode === 'play') findNear();
    tickOthers(dt, S.out, S.out ? world().height : null); share(dt); if ((locT += dt) > 1) { locT = 0; tellLoc(); } tick(dt, T, eye, dir, renderer.getPixelRatio()); tickAction(dt, T, eye);
    avatar.update(dt, S.mode === 'play' ? P.speed : 0, { pose: photo.pose(), air: !P.ground, look: S.locker ? 0 : P.pitch, sit: !!S.seat || !!P.ride || !!P.car, board: P.board || (S.locker && trying.tab === 'board'), flop: !!P.flop, duck: P.duck, box: P.boxed, bonk: P.bonk > 0, aim: isArmed() || (S.locker && trying.tab === 'gun') || !!(S.out && G.stuff()?.held), dance: S.dance, jet: P.jet > 0, bit: up('bit') }); if (S.third && isArmed()) P.face = P.yaw; $('bzap').hidden = !canZap() && !P.car && !base.building() && !mission.gunner(); $('bboard').hidden = $('hb').hidden = (!S.out && S.room !== 'hangar') || !!P.car; $('bbonk').hidden = $('bgrab').hidden = $('hf').hidden = !S.out || !!P.car; $('hd').hidden = S.out; $('bflop').hidden = !!P.car; $('hq').hidden = !S.out || !!P.car; $('hbuild').hidden = !base.building(); $('hc').hidden = !P.car; $('buse').lastChild.textContent = !P.car ? 'Use' : race.playing() ? 'Track' : 'Get out'; if (P.car) $('hout').textContent = race.playing() ? 'Back to track' : 'Get out'; $('bcar').hidden = !S.out || !!P.car; { const t = S.out ? 'Flop' : P.duck ? 'Stand' : 'Duck', b = $('bflop'); if (b.lastChild.textContent !== t) { b.lastChild.textContent = t; b.querySelector('use').setAttribute('href', { Flop: '#i-flop', Duck: '#i-down', Stand: '#i-jump' }[t]); } } if (S.out) P.duck = false; if (S.out) $('bgrab').lastChild.textContent = G.stuff()?.held ? 'Throw' : 'Grab'; $('hz').hidden = !canZap();
    let bridgeOn = 0;
    for (const id in rooms) { const r = rooms[id]; if (r.powerTarget) { r.delay -= dt; if (r.delay <= 0) r.power = Math.min(1, r.power + dt * 0.9); } let k = r.power; if (k > 0 && k < 1) k *= 0.55 + 0.45 * Math.sin(k * 40); k *= gremlin.lights(); r.mat.color.copy(DIM).lerp(WHITE, k); r.glowMat.color.setScalar(0.07 + 0.93 * k); if (id === 'bridge') bridgeOn = k; if (!S.out && r === roomAt()) { hemi.intensity = 0.6 + 1.2 * k; sunL.intensity = 0.35 + 1.1 * k; } }
    tickShip(dt, T); tickDecks(dt, T); tickSeek(dt, T); mission.tickMission(dt, T); gremlin.tickGremlin(dt, T); battle.tickBattle(dt, T); vehicles.tickVehicles(dt, T); base.tickBase(dt, T); levels.tickLevels(dt); giants.tickGiants(dt, T); pets.tickPets(dt, T);
    if (S.out) { const q = world().light || NIGHT; hemi.intensity = q.i; sunL.intensity = q.si; hemi.color.set(q.sky); hemi.groundColor.set(q.floor); sunL.color.set(q.sun); } else { hemi.color.set('#dfe6ff'); hemi.groundColor.set('#6a5a80'); sunL.color.set('#fff0dc'); sunL.position.copy(SUN).multiplyScalar(100); }
    if ((shadeT -= dt) < 0) { shadeT = 1.5; if (S.out) { shade(world().group); shade(people); } } tickSun(renderer, sunL, (world()?.light || NIGHT).at, P, S.out && cut < (save.gfx === 'high' ? 3 : 2), isTouch);
    if (!S.out) scrT += dt; if (scrT > 0.12) { scrT = 0; tickScreens(T, W.powered ? Math.max(rooms.engine.power, 0) : 0); }
    for (const d of doors) {
      let want = false;
      const inner = d.id === 'inner', outer = d.id === 'outer', nearD = (!S.out && Math.hypot(P.pos.x - d.x, P.pos.z - d.z) < 2.3) || [...others.values()].some((o) => !(o.flags & 4) && Math.hypot(o.pos.x - d.x, o.pos.z - d.z) < 2.3);
      if ((inner || outer) && landed()) want = nearD; else if (outer) want = S.lock === 'out'; else if (inner) want = S.lock === 'in' && W.powered && nearD; else if (d.id === 'secret') want = d.told > 0; else want = nearD || doorNear(d) || Math.hypot(dyn.bot.position.x - d.x, dyn.bot.position.z - d.z) < 0.5;
      if (want !== d.was) { if (d.was !== undefined) sfx.door(); d.was = want; }
      d.open += Math.sign((want ? 1 : 0) - d.open) * Math.min(Math.abs((want ? 1 : 0) - d.open), dt * 3.4); const e = d.open * d.open * (3 - 2 * d.open);
      for (const l of d.leaves) l.position.x = l.userData.s * (d.w / 4 + e * (d.w / 2 - 0.05)); const c = d.col, inWay = P.pos.x + 0.35 > c.x0 && P.pos.x - 0.35 < c.x1 && P.pos.z + 0.35 > c.z0 && P.pos.z - 0.35 < c.z1; d.col.on = d.open < 0.6 && !inWay;
    }
    if (S.lock === 'busy') { S.lockT -= dt; for (const m of dyn.steam) if (m.userData.l <= 0) { m.userData.l = 0.6 + Math.random(); m.position.set(3 + Math.random() * 5.5, 0.1, Math.random() < 0.5 ? -4.2 : -0.7); m.userData.v.set((Math.random() - 0.5) * 0.7, 1.4 + Math.random(), m.position.z < -2 ? 0.7 : -0.7); } if (S.lockT <= 0) S.lock = S.next; }
    for (const m of dyn.steam) { m.userData.l -= dt; m.visible = m.userData.l > 0; m.position.addScaledVector(m.userData.v, dt); m.scale.setScalar(Math.max(0.01, m.userData.l) * 1.7); }
    dyn.field.visible = doors.find((d) => d.id === 'outer').open > 0.05; dyn.field.material.opacity = (0.16 + Math.sin(T * 4) * 0.06) * glowScale();
    const e = rooms.engine.power; const planted = has('v.done'); dyn.star.visible = has('v.box'); dyn.star.rotation.y = T; dyn.coreM.color.set(has('c.done') ? '#ff9a4a' : planted ? '#ffe07a' : '#4fe3ff').multiplyScalar(0.12 + e * (1.7 + Math.sin(T * 3) * 0.35)); dyn.ringM.color.set(planted ? '#7dffb0' : '#ff8fc0').multiplyScalar(0.25 + e * 1.1); dyn.beam.visible = e > 0.5; dyn.core.children[0].scale.setScalar(0.8 + e * 0.2 + Math.sin(T * 3) * 0.03 * e);
    dyn.rings.forEach((r, i) => { r.rotation.x += dt * e * (0.9 + i * 0.4); r.rotation.y += dt * e * (1.2 - i * 0.3); });
    dyn.map.visible = bridgeOn > 0.5; dyn.orbs.forEach((o) => { const a = T * (0.7 - o.i * 0.13) + o.i * 1.9; o.m.position.set(Math.cos(a) * o.r, 0, Math.sin(a) * o.r); if (o.i === 3) o.m.scale.setScalar(1 + Math.max(0, Math.sin(T * 5)) * 0.8); });
    dyn.blobs.forEach(({ b, i }) => { b.position.y = 1.5 + Math.sin(T * 0.8 + i * 2) * 0.28; b.scale.set(1 + Math.sin(T * 2.4 + i) * 0.08, 1 - Math.sin(T * 2.4 + i) * 0.1, 1 + Math.sin(T * 2.4 + i) * 0.08); });
    dyn.cells.forEach((c, i) => { c.g.position.y = c.y + Math.sin(T * 2 + i) * 0.05; c.g.rotation.y = T; });
    const b = dyn.bot, ph = ((Date.now() / 1000) * 0.055) % 2, z = -16 + 28 * (ph < 1 ? ph : 2 - ph), blocked = Math.hypot(P.pos.x - b.position.x, P.pos.z - b.position.z) < 1.1;
    if (!blocked) { const dz = z - b.position.z; b.position.z += Math.sign(dz) * Math.min(Math.abs(dz), dt * 1.7); b.position.x = -0.9 + Math.sin(b.position.z * 0.8) * 0.25; b.rotation.y = dz > 0 ? Math.PI : 0; }
    botHop = Math.max(0, botHop - dt * 1.6); b.position.y = Math.sin(botHop * Math.PI) * 0.35; if (botHop) b.rotation.y += botHop * 6; dyn.botT.p.copy(b.position).setY(0.4);
    const r = S.out ? null : roomAt(); if (r && r.id !== S.room) { S.room = r.id; $('room').textContent = r.name; }
  }
  tickMap(dt); tickChat(dt); tickFx(dt, renderer.domElement.height / (2 * Math.tan(cam.fov * Math.PI / 360))); stars.position.copy(cam.position);
}
const render = () => { composer ? composer.render() : renderer.render(scene, cam); photo.paint(); };

// Says in plain words how the picture is being drawn, and warns when the browser is not using the graphics card.
const slowGpu = (() => { try { const g = renderer.getContext(), x = g.getExtension('WEBGL_debug_renderer_info'); return /swiftshader|llvmpipe|basic render|software/i.test(x ? g.getParameter(x.UNMASKED_RENDERER_WEBGL) : ''); } catch { return false; } })();
function gfxNote() { $('gfxnote').textContent = slowGpu ? 'Your browser is not using your graphics card, so the picture is slow and simple. Turn on hardware acceleration in the browser settings, then open the game again.' : `${fps} frames a second${cut ? `, eased ${cut} of 4 steps to keep it smooth` : ', everything switched on'}.`; }
let last = 0, bad = 0, good = 0, fps = 60; const spans = [];
function loop(t) {
  requestAnimationFrame(loop); const raw = (t - last) / 1000; last = t; if (S.mode === 'pause' && !others.size) return;
  step(Math.min(raw, 0.05)); render();
  // If this device struggles, give up the costly extras first and a little sharpness last. Hiccups while a world loads do not count,
  // and it tries the better look again once things run well.
  if (raw > 0.5 || S.mode !== 'play') { quiet = Math.max(quiet, 1.5); spans.length = 0; return; } if ((quiet -= raw) > 0) return;
  spans.push(raw); if (spans.length < 90) return; const mid = spans.sort((p, q) => p - q)[45]; spans.length = 0; fps = Math.round(1 / mid);
  if (mid > 1 / 36) { good = 0; if (++bad > 1 && cut < 4) { bad = 0; cut++; setupGraphics(); } } else { bad = 0; if (mid < 1 / 52 && cut > 0 && tries < 3 && ++good > 12) { good = 0; tries++; cut--; setupGraphics(); } }
}

async function boot() {
  setHere(() => ({ out: S.out, loc: W.loc })); await Promise.race([document.fonts.load('700 40px Oxanium'), new Promise((r) => setTimeout(r, 1500))]).catch(() => {});
  const bar = (k, t) => { $('bar').style.width = `${k * 100}%`; $('loadtext').textContent = t; return new Promise((r) => setTimeout(r, 0)); };
  await bar(0.05, 'Painting the stars'); scene.background = makeSky(renderer, isTouch ? 512 : 1024);
  await bar(0.15, 'Shaping planets'); space = makeSpace(isTouch); scene.add(space); hull = makeHull(isTouch); shade(hull); scene.add(hull);
  layout(); const list = Object.values(rooms); list.forEach((r) => r.shell()); furnish();
  for (const [i, r] of list.entries()) { await bar(0.3 + (0.65 * i) / list.length, `Lighting the ${r.name}`); inside.add(r.bake()); }
  buildDoors(); buildProps(); avatar = makeAvatar(0); G = { $, S, P, W, scene, space, stars, hull, inside, people, sky: scene.background, isTouch, thing, toast, log, setFlag, keep, objective, unlock: () => { save.gold = true; store(); }, finale, mapped: () => save.mapped, cam, eye, dir, keys, save, store, panel, closePanel, el, avatar, colliders, rooms, spots, solids, setBoard, dance, firing, goOut, world, roomAt, stick, hud, doors, seat, crisp, hits: (...a) => hits(...a), play, openCrew, sprint: () => sprintK, bob: () => bob, suit: () => SUITS[save.suit].c, targets: getTargets, stuff: () => world()?.stuff, loot: Action.loot, hurtFoe, sendProfile, wardrobe, addDust: Action.addDust, heal: Action.heal, tell: (a) => sendCrew({ t: 'act', a }), story, target, wantJump: (tap) => { const w = keys.Space || jumpHeld || (tap && jumpTap); if (tap) jumpTap = false; return !!w; }, askJump, goIn, arrive, near: () => near }; mischief.setupMischief(G); setupVoyage(G); setupAction(G); avatar.zap.userData.level(up('zap')); setupFoes(G, Action); setupFlop(G); setupShop(G); setupShip(G); const loose = inside.children.length; setupDecks(G); setupSeek(G); G.marks = mission.marks; mission.setupMission(G); gremlin.setupGremlin(G); battle.setupBattle(G); vehicles.setupVehicles(G); base.setupBase(G); levels.setupLevels(G); G.levelRows = levels.rows; G.basePins = () => [...base.pins(), ...giants.pins()]; giants.setupGiants(G); pets.setupPets(G); G.placeNow = () => (S.out ? G.placeName(W.loc) : 'the Starship'); photo.setupPhoto(G, { cam, hud, play, render: () => render(), avatar: () => avatar }); G.shut = shut; G.placeName = (l) => WORLDS[IDS.indexOf(l)]?.[0] || 'another world'; sortRooms(loose); setupMap(G); setupChat(G);
  inside.traverse((o) => { if (o.material && 'fog' in o.material) o.material.fog = false; }); people.add(avatar.group); wireUp(); if (W.powered) powerUp(true); showWorld(true); setupOnline(); setupGraphics();
  S.mode = 'menu'; $('load').hidden = true; $('menu').hidden = false; tellMode(); if ($('start').dataset.join) { $('starttitle').textContent = 'Join the ship'; $('startnote').textContent = 'Your friend is waiting on board'; } else $('startnote').textContent = !W.powered ? 'Wake up on a dark, silent ship' : TALES.every(([, , p]) => has(p[p.length - 1][0])) ? 'Finished! Every world is yours to explore' : has('e.done') ? 'New quests are waiting for you' : `Continue ${W.loc === 'space' ? 'your journey' : `at ${LABEL[W.loc]}`}`; $('home').hidden = !!$('start').dataset.join; $('start').focus();
  setupInstall({ button: $('getapp'), howTo, toast, canReload: () => S.mode === 'menu' || S.mode === 'load' });
  $("vig").hidden = false; document.body.classList.toggle('touch', isTouch);
  if (TEST) window.game = { duck, openSeek, seek: seekDebug, gremlin: { ...gremlin, ...gremlin.debug() }, battle: { ...battle, ...battle.debug() }, base: { ...base, dbg: base.debug() }, levels, giants: giants.debug(), photo: { ...photo, dbg: photo.debug() }, pets: { ...pets, dbg: pets.debug() }, vehicles: { ...vehicles, ...vehicles.debug() }, race, mission: { ...mission, ...mission.debug() },  arcade: arcadeDebug, bonk, limp, grabIt, mischief, wardrobe, openMap, openChat, cam, has, setFlag, askJump, goOut, goIn, world, joinRealm, openRealms, scene, net, others, W, openCrew, shout, S, P, step, render, play, use, things, rooms, colliders, doors, keys, renderer, G, Action, setBoard, dance, sprintTap: () => { sprintOn = !sprintOn; }, powerUp, save, hits, near: () => near, stick, setupGraphics }; else requestAnimationFrame((t) => { last = t; loop(t); });
}
boot();
