import * as THREE from 'three';
import { EffectComposer } from 'three/addons/postprocessing/EffectComposer.js';
import { RenderPass } from 'three/addons/postprocessing/RenderPass.js';
import { UnrealBloomPass } from 'three/addons/postprocessing/UnrealBloomPass.js';
import { OutputPass } from 'three/addons/postprocessing/OutputPass.js';
import { colliders } from './kit.js';
import { rooms, doors, screens, spots, layout, furnish } from './ship.js';
import { makeSky, makeStars, makeSpace, makeHull, SUN } from './space.js';
import { makeAvatar, SUITS } from './avatar.js';
import { screenMat, tickScreens, signTexture } from './screens.js';
import { setupInstall } from './install.js';
import { ONLINE } from './config.js';
import { net, connect, visit, sendCrew, sendMe, tidyCode, REALMS, joinRealm, watchRealms } from './net.js';
import { others, addOther, removeOther, moveOther, tickOthers, emote, crewPanel, closeCrew, refreshPanel, realmPanel, refreshRealms, EMOTES } from './crew.js';
import { setupVoyage, tick, place, goOut, goIn, askJump, departure, jump, arrive, landed, goal, heard, heardNote, crateAct, has, world } from './voyage.js';
import * as audio from './audio.js';
const { sfx } = audio;

const $ = (id) => document.getElementById(id);
const isTouch = matchMedia('(pointer: coarse)').matches;
const TEST = location.hash === '#test';

// ---------- saved settings and progress
const save = { suit: 0, sens: 1, vol: 0.7, gfx: isTouch ? 'low' : 'high', powered: false, mapped: false, cells: [0, 0, 0], flags: {}, loc: 'space', name: '' };
try { Object.assign(save, JSON.parse(localStorage.getItem('starship-crew') || '{}')); } catch { /* storage can be blocked */ }
// The ship you are aboard right now. It is your own unless you are visiting a friend.
const W = { powered: !!save.powered, cells: [...(save.cells || [0, 0, 0])], flags: { ...save.flags }, loc: save.loc || 'space' };
const keep = () => { if (net.mine) { save.powered = W.powered; save.cells = [...W.cells]; save.flags = { ...W.flags }; save.loc = W.loc; store(); } else if (net.realm >= 0) { save.flags = { ...save.flags, ...W.flags }; store(); } };
const setFlag = (k) => { if (W.flags[k]) return; W.flags[k] = 1; keep(); sendCrew({ t: 'flag', k }); objective(); };
const store = () => { try { localStorage.setItem('starship-crew', JSON.stringify(save)); } catch { /* fine without it */ } };

// ---------- renderer
let renderer;
try { renderer = new THREE.WebGLRenderer({ canvas: $('view'), antialias: true, powerPreference: 'high-performance' }); }
catch { $('loadtext').textContent = 'This device could not start 3D graphics. Try another browser or update your graphics driver.'; throw new Error('no webgl'); }
renderer.toneMapping = THREE.ACESFilmicToneMapping; renderer.toneMappingExposure = 1.12;
const scene = new THREE.Scene(), cam = new THREE.PerspectiveCamera(72, 1, 0.05, 2000);
cam.rotation.order = 'YXZ';
let composer, scaleDown = 1;
function setupGraphics() {
  const w = innerWidth, h = innerHeight, hi = save.gfx === 'high';
  renderer.setPixelRatio(Math.min(devicePixelRatio, hi ? 2 : 1.4) * scaleDown); renderer.setSize(w, h, false);
  cam.aspect = w / h; cam.fov = cam.aspect < 0.8 ? 84 : 72; cam.updateProjectionMatrix();
  composer?.dispose(); composer = null;
  if (hi) {
    const pr = renderer.getPixelRatio();
    composer = new EffectComposer(renderer, new THREE.WebGLRenderTarget(w * pr, h * pr, { type: THREE.HalfFloatType, samples: 4 }));
    composer.addPass(new RenderPass(scene, cam)); composer.addPass(new UnrealBloomPass(new THREE.Vector2(w / 2, h / 2), 0.34, 0.5, 1.2)); composer.addPass(new OutputPass());
  }
  for (const m of glows) m.opacity = m.userData.o * glowScale();
  stars.material.uniforms.k.value = renderer.getPixelRatio();
}
const stars = makeStars(); scene.add(stars);
const hemi = new THREE.HemisphereLight('#dfe6ff', '#6a5a80', 1.7), sunL = new THREE.DirectionalLight('#fff0dc', 2.2);
sunL.position.copy(SUN).multiplyScalar(100); scene.add(hemi, sunL);

// ---------- world
const inside = new THREE.Group(), people = new THREE.Group(), dyn = {}; inside.visible = false; scene.add(inside, people);
let space, hull, avatar;
const things = [];                       // interactable objects
const thing = (at, label, act, o = {}) => { const t = { p: new THREE.Vector3(...at), label, act, r: 2.3, ...o }; things.push(t); return t; };
const basic = (c, k = 1, o = {}) => new THREE.MeshBasicMaterial({ color: new THREE.Color(c).multiplyScalar(k), ...o });
const glows = [];                        // see-through glowing things; toned down when bloom is off
const holo = (c, k, o) => { const m = basic(c, k, { transparent: true, blending: THREE.AdditiveBlending, depthWrite: false, side: THREE.DoubleSide, ...o }); m.userData.o = m.opacity; glows.push(m); return m; };
const glowScale = () => (save.gfx === 'high' ? 1 : 0.4);
const mesh = (g, m, x = 0, y = 0, z = 0, parent = inside) => { const o = new THREE.Mesh(g, m); o.position.set(x, y, z); parent.add(o); return o; };

function buildDoors() {
  for (const d of doors) {
    const alongX = d.axis === 'z', g = new THREE.Group(); g.position.set(d.x, 0, d.z); if (!alongX) g.rotation.y = Math.PI / 2; inside.add(g);
    const M = (c) => new THREE.MeshLambertMaterial({ color: c }), leafM = M('#8d92b8'), acc = basic(d.color, 1.3);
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
    const [a, b] = d.id === 'inner' ? ['corridor', 'airlock'] : d.id === 'outer' ? ['airlock', null] : d.id.split('-');
    for (const [to, s] of [[b, -1], [a, 1]]) {
      const from = s < 0 ? a : b; if (!to || !from) continue;
      const m = mesh(new THREE.PlaneGeometry(1.9, 0.3), new THREE.MeshBasicMaterial({ map: signTexture(rooms[to].name, rooms[to].accent) }), 0, d.top + 0.38, s * 0.33, g); if (s < 0) m.rotation.y = Math.PI;
    }
  }
}

function buildProps() {
  for (const s of screens) { const m = mesh(new THREE.PlaneGeometry(s.w, s.h), screenMat(s.kind), s.x, s.y, s.z); m.rotation.set(s.rx || 0, s.ry || 0, 0);
    const b = mesh(new THREE.BoxGeometry(s.w + 0.1, s.h + 0.1, 0.05), new THREE.MeshLambertMaterial({ color: '#2b2f4a' }), 0, 0, -0.035, m); b.name = 'case'; }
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
    mesh(new THREE.CylinderGeometry(0.1, 0.1, 0.24, 8), basic('#5dffb0', 1.7), 0, 0, 0, g); for (const s of [-1, 1]) mesh(new THREE.CylinderGeometry(0.13, 0.13, 0.07, 8), new THREE.MeshLambertMaterial({ color: '#f3f1ee' }), 0, s * 0.15, 0, g);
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
  const bot = (dyn.bot = new THREE.Group()); bot.position.set(-0.9, 0, 9); inside.add(bot); const L = (c) => new THREE.MeshLambertMaterial({ color: c, flatShading: true });
  mesh(new THREE.CylinderGeometry(0.27, 0.32, 0.2, 10), L('#f3f1ee'), 0, 0.16, 0, bot); mesh(new THREE.CylinderGeometry(0.33, 0.33, 0.07, 10), L('#ff6f52'), 0, 0.12, 0, bot); mesh(new THREE.SphereGeometry(0.17, 8, 5, 0, 7, 0, 1.6), L('#34315a'), 0, 0.25, 0, bot);
  for (const s of [-1, 1]) mesh(new THREE.SphereGeometry(0.035, 6, 5), basic('#8ff5ff', 1.8), s * 0.07, 0.32, -0.13, bot);
  dyn.botT = thing([0, 0.3, 0], () => 'Pat Dusty', () => { sfx.beep(); botHop = 1; toast(pickLine(['Dusty beeps happily.', 'Dusty spins around. You are its favourite.', 'Dusty found a crumb and is very proud.'])); }, { r: 2 });
}
let botHop = 0, lineN = 0; const pickLine = (a) => a[lineN++ % a.length];

// ---------- game state
const S = { mode: 'load', cells: 0, third: false, seat: null, lock: 'in', lockT: 0, room: '', prog: 0 };
const P = { pos: new THREE.Vector3(-7.2, 0, -11.9), vel: new THREE.Vector3(), yaw: -1.9, pitch: 0, ground: true, speed: 0, face: -1.9 };
const keys = {}, stick = { x: 0, y: 0 };

function objective() {
  const left = dyn.cells.filter((c) => !c.got).map((c) => rooms[c.room].name);
  $('goal').textContent = W.powered ? (save.mapped || net.realm >= 0 ? goal() : 'Power is back! Use the star map on the Bridge.')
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

function wireUp() {
  thing(spots.reactor, () => (has('v.heart') && !has('v.done') ? 'Plant the Star Seed' : W.powered ? 'Check the reactor' : S.cells < 3 ? `Reactor needs power cells (${S.cells} of 3)` : 'Insert power cells'), () => {
    if (has('v.heart') && !has('v.done')) { setFlag('v.done'); sfx.power(); S.shake = 0.4; return toast('The Star Seed takes root! Your ship can reach further worlds now.'); }
    if (W.powered) return toast('Reactor steady. It hums a tune you almost recognise.');
    if (S.cells < 3) { sfx.click(); return toast('The slots are empty. Three power cells are missing.'); }
    W.powered = true; W.cells = [1, 1, 1]; keep(); sendCrew({ t: 'power' }); sfx.power(); showWorld(); toast('Reactor online!');
  });
  thing(spots.nav, () => (W.powered ? 'Open the star map' : 'Star map (no power)'), () => { if (!W.powered) return toast('The star map is dark. It needs power.'); starMap(); }, { r: 2.9 });
  const seat = (at, label, eye, yaw, stand) => thing(at, () => label, () => { S.seat = { eye: new THREE.Vector3(...eye), stand: new THREE.Vector3(...stand) }; P.yaw = yaw; P.pitch = 0; P.pos.set(eye[0], eye[1] - 1.25, eye[2]); P.vel.set(0, 0, 0); toast(isTouch ? 'Move to stand up.' : 'Press W, A, S or D to stand up.'); });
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
  const remote = typeof to === 'string'; S.next = remote ? to : S.lock === 'in' ? 'out' : 'in'; if (!remote) sendCrew({ t: 'lock', to: S.next }); S.lock = 'busy'; S.lockT = 2.6; sfx.air(); toast(S.next === 'out' ? 'Letting the air out...' : 'Filling with air...');
}

// ---------- panels
function panel(title, build) {
  S.mode = 'panel'; $('toast').classList.remove('on'); const b = $('panelbody'); b.replaceChildren(); $('paneltitle').textContent = title; build(b); $('panel').hidden = false; document.exitPointerLock?.(); sfx.click(); hud();
}
function closePanel() { $('panel').hidden = true; $('panel').className = ''; closeCrew(); if (S.locker) sendProfile(); S.locker = false; watchRealms(false); if (S.back === 'menu') { S.back = null; S.mode = 'menu'; return; } play(); }
const el = (t, txt, cls) => { const e = document.createElement(t); if (txt) e.textContent = txt; if (cls) e.className = cls; return e; };
const howTo = (steps, plain) => { const from = S.mode; panel('Get the app', (b) => { const l = el(plain ? 'div' : 'ol'); steps.forEach((s) => l.append(el(plain ? 'p' : 'li', s))); b.append(l); }); S.back = from; };
const log = (title, paras) => panel(title, (b) => paras.forEach((p) => b.append(el('p', p))));
const WORLDS = [['Verdant Hollow', '#5dffb0', 'A jungle that glows at night. The trees rearrange themselves when nobody is watching.'], ['Cinder Reach', '#ff7a59', 'Rivers of lava and an old mine. The machines inside are still running.'], ['Frostfall', '#9fe6ff', 'A frozen sea with a city under the ice. Its lights came on last week.'], ['Unknown signal', '#ff8fe0', 'Four slow notes, repeating. The map says it is very far away. The map also says it is here.']];
function starMap() {
  panel('Star map', (b) => {
    const list = el('div', '', 'worlds'), info = el('p', '', 'info');
    WORLDS.forEach(([n, c, d], i) => { const w = el('button', '', 'world'), dot = el('i'); dot.style.background = c; w.append(dot, el('span', n)); w.onclick = () => { [...list.children].forEach((k) => k.classList.toggle('sel', k === w)); info.textContent = d; i === 3 ? sfx.odd() : sfx.click(); }; list.append(w); });
    const note = el('p', '', 'note'), go = el('button', '', 'main wide'), show = list.children; go.style.marginTop = 0;
    const paint = (i) => { const here = W.loc === 'verdant', can = i === 0 && !S.jump; go.hidden = !can; go.textContent = here ? 'Fly back to open space' : 'Set course'; go.onclick = () => { closePanel(); askJump(here ? 'space' : 'verdant'); }; note.textContent = can ? (here ? 'You are here.' : 'Everyone on board travels together.') : S.jump ? 'You are already on your way.' : 'This world is coming in a later update.'; };
    [...show].forEach((w, i) => { const f = w.onclick; w.onclick = () => { f(); paint(i); }; });
    b.append(list, info, note, go); list.children[0].onclick();
  });
  if (!save.mapped) { save.mapped = true; store(); objective(); }
}
function lockers() {
  S.locker = true; panel('Pick your suit', (b) => { const l = el('div', '', 'suits'); SUITS.forEach(([n, c], i) => { const s = el('button', '', 'suit' + (i === save.suit ? ' sel' : '')); s.style.background = c; s.setAttribute('aria-label', n); s.onclick = () => { save.suit = i; store(); avatar.setColor(c); sfx.click(); [...l.children].forEach((k, j) => k.classList.toggle('sel', j === i)); }; l.append(s); }); b.append(l, el('p', 'Your friends will see you in this suit when they join.', 'note')); }); $('panel').className = 'side';
}

// ---------- modes and input
let locked = false, wantLock = 0;
function grab() { if (isTouch || TEST) return; wantLock = performance.now(); try { const r = $('view').requestPointerLock?.(); r?.catch?.(() => {}); } catch { /* the page can still be played by dragging */ } }
function play() { S.mode = 'play'; $('menu').hidden = $('pause').hidden = true; audio.start(save.vol); audio.pause(false); place(); $('view').focus(); grab(); hud(); }
function pause() { if (S.mode !== 'play') return; S.mode = 'pause'; $('pause').hidden = false; for (const k in keys) keys[k] = false; stick.x = stick.y = 0; document.exitPointerLock?.(); audio.pause(true); hud(); }
function hud() { const on = S.mode === 'play'; $('hud').hidden = !on; $('touch').hidden = !(on && isTouch); }
document.addEventListener('pointerlockchange', () => { const was = locked; locked = document.pointerLockElement === $('view'); if (was && !locked && S.mode === 'play') pause(); });
document.addEventListener('visibilitychange', () => { if (document.hidden) pause(); });
addEventListener('blur', () => { for (const k in keys) keys[k] = false; });
addEventListener('keydown', (e) => {
  if (S.mode === 'menu') return;
  if (S.mode === 'panel' && !e.repeat && (e.code === 'Escape' || (e.code === 'KeyE' && e.target.tagName !== 'INPUT'))) { e.preventDefault(); return closePanel(); }
  if (S.mode === 'pause' && e.code === 'Escape' && !e.repeat) return play();
  if (S.mode !== 'play') return;
  if (/^(Arrow|Space)/.test(e.code)) e.preventDefault();
  if (e.repeat) return; keys[e.code] = true;
  if (e.code === 'KeyE') use(); if (e.code === 'KeyC' && ONLINE) openCrew(); if (/^Digit[1-6]$/.test(e.code)) shout(+e.code[5] - 1); if (e.code === 'KeyV') view(); if (e.code === 'Escape') pause();
});
addEventListener('keyup', (e) => { keys[e.code] = false; });
const look = (dx, dy, k) => { P.yaw -= dx * k * save.sens; P.pitch = Math.max(-1.45, Math.min(1.45, P.pitch - dy * k * save.sens)); };
const view = () => { S.third = !S.third; sfx.click(); };
let near = null; const use = () => { if (near && S.mode === 'play') near.act(); };
const V = $('view'); let drag = null;
V.addEventListener('mousedown', (e) => { if (S.mode === 'play' && !isTouch) { if (!locked) { drag = [e.clientX, e.clientY]; grab(); } else if (e.button === 0) use(); } });
addEventListener('mousemove', (e) => { if (S.mode !== 'play') return; if (locked) look(Math.max(-180, Math.min(180, e.movementX)), Math.max(-180, Math.min(180, e.movementY)), 0.0021); else if (drag) { look(e.clientX - drag[0], e.clientY - drag[1], 0.004); drag = [e.clientX, e.clientY]; } });
addEventListener('mouseup', () => (drag = null));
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
$('bjump').onpointerdown = (e) => { e.preventDefault(); jumpTap = true; }; $('buse').onclick = use; $('bview').onclick = view; $('bcrew').onclick = () => openCrew(); $('bpause').onclick = pause;
$('start').onclick = () => { if (ONLINE) { save.name = $('name').value.trim().slice(0, 14); store(); connect(online); } play(); if (!W.powered && !W.quiet && !$('start').dataset.join) toast('You wake up. It is dark, and the ship is silent.'); }; $('realms').onclick = () => { $('start').onclick(); openRealms(); }; $('resume').onclick = play; $('close').onclick = closePanel;
$('restart').onclick = () => {
  if (!net.mine) { toast('You can only restart your own ship.'); return play(); }
  W.powered = save.mapped = false; W.cells = [0, 0, 0]; W.flags = {}; W.loc = 'space'; S.jump = null; S.out = false; keep(); sendCrew({ t: 'reset' }); P.pos.set(-7.2, 0, -11.9); P.yaw = -1.9; S.seat = null; S.room = ''; showWorld(); play();
};
$('sens').value = save.sens; $('sens').oninput = (e) => { save.sens = +e.target.value; store(); };
$('vol').value = save.vol; $('vol').oninput = (e) => { save.vol = +e.target.value; audio.volume(save.vol); store(); };
$('gfx').value = save.gfx; $('gfx').onchange = (e) => { save.gfx = e.target.value; scaleDown = 1; setupGraphics(); store(); };
$('full').onclick = () => { try { (document.fullscreenElement ? document.exitFullscreen() : document.documentElement.requestFullscreen())?.catch?.(() => {}); } catch { /* not supported here */ } };
if (!document.documentElement.requestFullscreen) $('full').hidden = true;
let rz; addEventListener('resize', () => { clearTimeout(rz); rz = setTimeout(setupGraphics, 60); });

// ---------- playing with friends
const sendProfile = () => { const p = { t: 'profile', name: save.name, suit: save.suit }; sendMe(p); sendCrew(p); };
function openRealms() { panel('Online realms', (b) => realmPanel(b, { toast, close: closePanel })); $('panel').className = 'crew'; watchRealms(true); }
function openCrew() { panel(net.realm >= 0 ? `${REALMS[net.realm]} realm` : 'Your crew', (b) => { if (net.crew.size) { const s = el('div', '', 'shouts'); EMOTES.forEach((t, i) => { const k = el('button', t); k.onclick = () => { shout(i); closePanel(); }; s.append(k); }); b.append(s); } crewPanel(b, { toast, close: closePanel, realms: () => { closeCrew(); openRealms(); } }); }); $('panel').className = 'crew'; $('news').hidden = true; }
let shoutT = 0;
function shout(k) { if (!net.crew.size) return; const n = performance.now(); if (n - shoutT < 700) return; shoutT = n; sendCrew({ t: 'emote', k }); if (k === 0) avatar.wave(); sfx.click(); toast(`You: ${EMOTES[k]}`); }
let shareT = 0, lastPos = '', lastSent = 0;
function share(dt) {
  if (!net.crew.size || (shareT += dt) < 0.1) return; shareT = 0; const r2 = (v) => Math.round(v * 100) / 100, seat = S.seat;
  const m = [r2(P.pos.x), r2(seat ? seat.eye.y - 1.25 : P.pos.y), r2(P.pos.z), r2(seat ? P.yaw : P.face), r2(P.pitch), (P.ground ? 0 : 1) + (seat ? 2 : 0) + (S.out ? 4 : 0)], k = m.join(), n = performance.now();
  if (k !== lastPos || n - lastSent > 2000) { lastPos = k; lastSent = n; sendCrew(m); }
}
const news = () => { if (S.mode !== 'panel') $('news').hidden = false; }, alerted = {};
const crewKey = isTouch ? 'Tap Crew' : 'Press C';
const WHY = { offline: 'They do not have the game open right now.', away: 'They are visiting another ship right now.', nobody: 'No crew has that code. Check it and try again.', full: 'That ship is full.', blocked: 'You cannot visit that ship.', kicked: 'You were sent back to your own ship.',  };
const ADDED = { sent: 'Friend request sent.', already: 'You are already friends.', friends: 'You are now friends!', nobody: 'No crew has that code. Check it and try again.', full: 'That friends list is full.', self: 'That is your own code.' };
let away = false, arrived = -1e4;
const online = {
  profile: () => ({ name: save.name, suit: save.suit }), ownWorld: () => ({ cells: save.cells, powered: save.powered, flags: save.flags, loc: save.loc }), looking: () => toast('Knocking on their airlock...'),
  changed: () => { refreshPanel(); refreshRealms(); $('aboard').textContent = net.realm >= 0 ? `${REALMS[net.realm]} realm, ${net.crew.size + 1} playing` : net.mine ? (net.crew.size ? `${net.crew.size + 1} aboard your ship` : '') : `Visiting ${net.shipName}'s ship`; },
  boarded: (m, moved) => {
    if (m.mine && !away) return; away = !m.mine; arrived = away ? performance.now() : -1e4;
    const realm = m.realm >= 0; S.jump = S.leave = null; S.out = false; W.powered = realm || m.world.powered; W.cells = realm ? [1, 1, 1] : [...m.world.cells]; W.flags = realm ? { ...save.flags } : { ...m.world.flags }; W.loc = m.world.loc;
    for (const id in rooms) rooms[id].powerTarget = 0; showWorld(true); m.crew.forEach((p) => addOther(p, people)); lastPos = '';
    if (moved) { S.seat = null; S.lock = 'in'; P.vel.set(0, 0, 0); P.pos.set(-0.6 + Math.random() * 1.2, 0, -5 + Math.random() * 1.5); P.yaw = P.face = 0; P.pitch = 0; const f = $('fade'); f.style.transition = 'none'; f.classList.add('on'); void f.offsetWidth; f.style.transition = ''; setTimeout(() => f.classList.remove('on'), 150); sfx.air(); S.room = ''; place(); objective(); toast(realm ? `Welcome aboard the ${m.name} realm's ship!` : m.mine ? 'Welcome home.' : `Welcome aboard ${m.name}'s ship!`); }
  },
  joined: (p, again) => { addOther(p, people); lastPos = ''; if (!again && performance.now() - arrived > 4000) { sfx.pick(); toast(net.realm >= 0 ? `${p.name} came aboard the realm's ship!` : `${p.name} came aboard!`); } },
  left: (id, p, quiet) => { removeOther(id); if (S.leave?.id === id) S.leave = null; if (!quiet && p) toast(net.realm >= 0 ? `${p.name} left the realm` : `${p.name} left the ship.`); },
  moved: moveOther,
  event: (m, name) => {
    if (m.t === 'cell') { W.cells[m.i] = 1; keep(); showWorld(); sfx.pick(); toast(`${name} found a power cell (${S.cells} of 3)`); }
    else if (m.t === 'power') { W.powered = true; W.cells = [1, 1, 1]; keep(); sfx.power(); showWorld(); toast(`${name} restarted the reactor!`); }
    else if (m.t === 'world') { W.powered = m.world.powered; W.cells = [...m.world.cells]; W.flags = { ...m.world.flags }; keep(); showWorld(); if (W.loc !== m.world.loc && !S.jump) arrive(m.world.loc); else place(); }
    else if (m.t === 'flag') { const o = others.get(m.id); if (W.flags[m.k] || (net.realm >= 0 && !(S.out && o && o.flags & 4 && Math.hypot(o.pos.x - P.pos.x, o.pos.z - P.pos.z) < 40))) return; W.flags[m.k] = 1; keep(); objective(); heard(m.k, name); }
    else if (m.t === 'note') heardNote(m.n); else if (m.t === 'leave') departure(m.to, name, m.id); else if (m.t === 'jump') jump(m.to, name); else if (m.t === 'arrive') { if (!S.jump && W.loc !== m.loc) arrive(m.loc); }
    else if (m.t === 'lock') { if (S.lock !== m.to) cycleLock(m.to); } else if (m.t === 'emote') { emote(m.id, m.k); sfx.click(); }
  },
  online: (f) => { const n = Date.now(); if (n - (alerted[f.code] || 0) < 60000) return; alerted[f.code] = n; sfx.beep(); news(); toast(`${f.name} is online! ${crewKey} to visit.`); },
  asked: (a) => { sfx.beep(); news(); toast(`${a.name} wants to be friends. ${crewKey} to answer.`); },
  invited: (a) => { sfx.beep(); news(); toast(`${a.name} invites you to their ship! ${crewKey} to visit.`); },
  added: (why) => toast(ADDED[why] || 'That did not work. Try again.'),
  refused: (why) => toast(WHY[why] || 'Could not reach that ship.'),
};
function setupOnline() {
  if (!ONLINE) return; $('realms').hidden = $('namebox').hidden = $('bcrew').hidden = $('crewkey').hidden = false; $('name').value = save.name || '';
  const c = tidyCode(location.hash.slice(1)); if (c.length === 8) { visit(c); $('start').dataset.join = 1; history.replaceState(null, '', location.pathname); }
}

// ---------- movement
const RAD = 0.3;
const solids = () => (S.out ? world().solids : colliders);
const hits = (x, y, z) => { for (const c of solids()) if (c.on && x + RAD > c.x0 && x - RAD < c.x1 && z + RAD > c.z0 && z - RAD < c.z1 && y + 1.7 > c.y0 && y + 0.4 < c.y1) return true; return false; };
function floorAt(x, y, z) { let f = S.out ? world().height(x, z) : 0; for (const c of solids()) if (c.on && c.y1 <= y + 0.41 && c.y1 > f && x + 0.2 > c.x0 && x - 0.2 < c.x1 && z + 0.2 > c.z0 && z - 0.2 < c.z1) f = c.y1; return f; }
let stepD = 0, bob = 0;
function move(dt) {
  let mx = (keys.KeyD || keys.ArrowRight ? 1 : 0) - (keys.KeyA || keys.ArrowLeft ? 1 : 0) + stick.x, mz = (keys.KeyS || keys.ArrowDown ? 1 : 0) - (keys.KeyW || keys.ArrowUp ? 1 : 0) + stick.y;
  const l = Math.hypot(mx, mz); if (l > 1) { mx /= l; mz /= l; }
  if (S.seat) { if (l > 0.4) { P.pos.copy(S.seat.stand); S.seat = null; } P.speed = 0; return; }
  const run = keys.ShiftLeft || keys.ShiftRight || Math.hypot(stick.x, stick.y) > 0.97, wet = S.out && P.pos.y < world().WATER - 0.25, sp = (run ? (S.out ? 7.6 : 6.2) : S.out ? 4.4 : 3.7) * (wet ? 0.62 : 1), s = Math.sin(P.yaw), c = Math.cos(P.yaw);
  const tx = (mx * c + mz * s) * sp, tz = (mz * c - mx * s) * sp, k = 1 - Math.exp(-dt * (P.ground ? 13 : 4));
  P.vel.x += (tx - P.vel.x) * k; P.vel.z += (tz - P.vel.z) * k;
  let slip = false; if (S.out && P.ground) {          // too steep to stand on: slide back down
    const V = world(), x = P.pos.x, z = P.pos.z, gx = (V.height(x + 0.3, z) - V.height(x - 0.3, z)) / 0.6, gz = (V.height(x, z + 0.3) - V.height(x, z - 0.3)) / 0.6, g = Math.hypot(gx, gz);
    if (g > 0.95 && P.pos.y < V.height(x, z) + 0.15) { slip = true; P.vel.x = -gx / g * 4; P.vel.z = -gz / g * 4; }
  }
  if ((keys.Space || jumpTap) && P.ground && !slip) { P.vel.y = 4.3; P.ground = false; } jumpTap = false;
  const stuck = hits(P.pos.x, P.pos.y, P.pos.z);   // should not happen, but never trap the player
  const free = (x, z) => stuck && (S.out || Object.values(rooms).some((r) => x > r.x0 + 0.55 && x < r.x1 - 0.55 && z > r.z0 + 0.55 && z < r.z1 - 0.55));
  const steep = (x, z) => { if (!S.out) return false; const V = world(), h = V.height(x, z), d = Math.hypot(x - P.pos.x, z - P.pos.z); return !V.inBounds(x, z) || (P.ground ? h - V.height(P.pos.x, P.pos.z) > d * 0.8 : h > P.pos.y + 0.35); };
  const nx = P.pos.x + P.vel.x * dt; if (!steep(nx, P.pos.z) && (free(nx, P.pos.z) || !hits(nx, P.pos.y, P.pos.z))) P.pos.x = nx; else P.vel.x = 0;
  const nz = P.pos.z + P.vel.z * dt; if (!steep(P.pos.x, nz) && (free(P.pos.x, nz) || !hits(P.pos.x, P.pos.y, nz))) P.pos.z = nz; else P.vel.z = 0;
  P.vel.y -= 11.5 * dt; const f = floorAt(P.pos.x, P.pos.y, P.pos.z); if (P.vel.y > 0 && hits(P.pos.x, P.pos.y + P.vel.y * dt, P.pos.z)) P.vel.y = 0; P.pos.y += P.vel.y * dt;
  if (P.pos.y <= f || (P.ground && P.pos.y - f < 0.3 && P.vel.y <= 0)) { if (!P.ground && P.vel.y < -2) sfx.land(); P.pos.y += (f - P.pos.y) * (f > P.pos.y ? Math.min(1, dt * 22) : 1); if (Math.abs(P.pos.y - f) < 0.01) P.pos.y = f; P.vel.y = 0; P.ground = true; } else P.ground = false;
  P.speed = Math.hypot(P.vel.x, P.vel.z);
  if (S.out && P.vel.y <= 0) for (const b of world().bouncers) if (Math.hypot(b.x - P.pos.x, b.z - P.pos.z) < 1.9 && P.pos.y < b.y + 1.3 && P.pos.y > b.y - 1) { P.vel.y = b.v; P.ground = false; b.t = 1; sfx.boing(); }
  if (!S.out && landed() && P.pos.x > 8.3 && doors.find((d) => d.id === 'outer').open > 0.6) goOut();
  if (P.ground && P.speed > 0.6) { stepD += P.speed * dt; bob += P.speed * dt * 2.1; if (stepD > (run ? 2.3 : 1.7)) { stepD = 0; wet ? sfx.splash() : sfx.step(); } }
  if (P.speed > 0.4) { const want = Math.atan2(-P.vel.x, -P.vel.z); let d = want - P.face; d = Math.atan2(Math.sin(d), Math.cos(d)); P.face += d * Math.min(1, dt * 11); }
}
function rayHit(o, d, max) { let best = max; for (const c of solids()) { if (!c.on) continue; let lo = 0, hi = best; for (const [a, b, p, q] of [[c.x0, c.x1, o.x, d.x], [c.y0, c.y1, o.y, d.y], [c.z0, c.z1, o.z, d.z]]) { const i = 1 / (q || 1e-9), u = (a - p) * i, v = (b - p) * i; lo = Math.max(lo, Math.min(u, v)); hi = Math.min(hi, Math.max(u, v)); } if (lo <= hi && lo > 0 && lo < best) best = lo; } return best; }

const eye = new THREE.Vector3(), dir = new THREE.Vector3(), tmp = new THREE.Vector3(); let eyeY = 1.6, camD = 0;
function camera(dt) {
  if (S.seat) eye.copy(S.seat.eye); else { const y = P.pos.y + 1.6; eyeY += (y - eyeY) * Math.min(1, dt * 18); if (Math.abs(y - eyeY) > 0.6) eyeY = y; eye.set(P.pos.x, eyeY + (S.third ? 0 : Math.sin(bob) * 0.022 * Math.min(1, P.speed / 3)), P.pos.z); }
  cam.rotation.set(P.pitch, P.yaw, 0); cam.getWorldDirection(dir); cam.position.copy(eye);
  const third = !!(S.third || S.locker); avatar.group.visible = third;
  if (third) { tmp.copy(dir).negate(); if (S.locker) { tmp.y = 0.05; tmp.normalize(); } const d = Math.max(0.35, rayHit(eye, tmp, 3.1) - 0.2); camD = d < camD ? d : camD + (d - camD) * Math.min(1, dt * 6); cam.position.addScaledVector(tmp, camD); if (S.locker) cam.rotation.x = -0.05; const r = S.out ? null : roomAt(); if (S.out) cam.position.y = Math.max(cam.position.y, world().height(cam.position.x, cam.position.z) + 0.35); if (r) cam.position.y = Math.min(Math.max(cam.position.y, 0.2), r.h - 0.35); if (camD < 0.6) avatar.group.visible = false; } else camD = 0;
  avatar.group.position.copy(P.pos); avatar.group.rotation.y = S.locker ? P.yaw + Math.PI : S.seat ? P.yaw : P.face; if (S.seat) avatar.group.position.y = S.seat.eye.y - 1.25;
  if (S.shake) { cam.position.x += (Math.random() - 0.5) * S.shake * 0.12; cam.position.y += (Math.random() - 0.5) * S.shake * 0.12; }
}
const roomAt = () => Object.values(rooms).find((r) => r.contains(P.pos.x, P.pos.z));

function findNear() {
  let best = null, score = 0.8;
  for (const t of things) { if (!!t.out !== !!S.out || (t.when && !t.when())) continue; tmp.copy(t.p).sub(eye); const d = tmp.length(); if (d > t.r) continue; const dot = d < 0.5 ? 1 : tmp.dot(dir) / d; const s = dot + (t.r - d) * 0.03; if (dot > 0.8 && s > score) { best = t; score = s; } }
  near = S.seat ? null : best; const p = $('prompt'); p.classList.toggle('on', !!near); $('buse').hidden = !near;
  if (near) { const l = near.label(); if ($('ptext').textContent !== l) $('ptext').textContent = l; }
}

// ---------- every frame
const DIM = new THREE.Color(0.2, 0.23, 0.36), WHITE = new THREE.Color(1, 1, 1); let T = 0, scrT = 0;
function step(dt) {
  T += dt; if (S.mode === 'menu' && !S.onMenu) { S.onMenu = true; place(true); } else if (S.mode === 'play' && S.onMenu !== false) { S.onMenu = false; place(); } const u = space.userData; u.home.userData.body.rotation.y = T * 0.006; u.giant.userData.body.rotation.y = T * 0.01; u.moon.userData.body.rotation.y = T * 0.008; u.rocks.position.z = Math.sin(T * 0.02) * 20;
  if (S.mode === 'menu' || S.back === 'menu') {
    const a = 2.3 + Math.sin(T * 0.06) * 0.45, wide = cam.aspect > 1; cam.position.set(Math.sin(a) * 78, 21 + Math.sin(T * 0.1) * 3, Math.cos(a) * 78); cam.lookAt(0, 0, 0); if (wide) cam.rotateY(0.24); else cam.rotateX(-0.12); if (!wide) cam.position.multiplyScalar(1.5);
    hull.userData.beacon.visible = T % 1.6 < 0.8;
  } else {
    if (S.mode === 'play') move(dt);
    camera(dt); if (S.mode === 'play') findNear();
    tickOthers(dt, S.out); share(dt); tick(dt, T, eye, dir, renderer.getPixelRatio());
    avatar.update(dt, S.mode === 'play' ? P.speed : 0, !P.ground, P.pitch, !!S.seat);
    let bridgeOn = 0;
    for (const id in rooms) { const r = rooms[id]; if (r.powerTarget) { r.delay -= dt; if (r.delay <= 0) r.power = Math.min(1, r.power + dt * 0.9); } let k = r.power; if (k > 0 && k < 1) k *= 0.55 + 0.45 * Math.sin(k * 40); r.mat.color.copy(DIM).lerp(WHITE, k); r.glowMat.color.setScalar(0.07 + 0.93 * k); if (id === 'bridge') bridgeOn = k; if (!S.out && r === roomAt()) { hemi.intensity = 0.6 + 1.2 * k; sunL.intensity = 0.35 + 1.1 * k; } }
    if (S.out) { hemi.intensity = 2.3; sunL.intensity = 1.5; hemi.color.set('#8fb4e8'); hemi.groundColor.set('#6a4a98'); sunL.color.set('#c2ccff'); sunL.position.set(-35, 80, -45); } else { hemi.color.set('#dfe6ff'); hemi.groundColor.set('#6a5a80'); sunL.color.set('#fff0dc'); sunL.position.copy(SUN).multiplyScalar(100); }
    if (!S.out) scrT += dt; if (scrT > 0.12) { scrT = 0; tickScreens(T, W.powered ? Math.max(rooms.engine.power, 0) : 0); }
    for (const d of doors) {
      let want = false;
      const inner = d.id === 'inner', outer = d.id === 'outer', nearD = (!S.out && Math.hypot(P.pos.x - d.x, P.pos.z - d.z) < 2.3) || [...others.values()].some((o) => !(o.flags & 4) && Math.hypot(o.pos.x - d.x, o.pos.z - d.z) < 2.3);
      if ((inner || outer) && landed()) want = nearD; else if (outer) want = S.lock === 'out'; else if (inner) want = S.lock === 'in' && W.powered && nearD; else want = nearD || Math.hypot(dyn.bot.position.x - d.x, dyn.bot.position.z - d.z) < 0.5;
      if (want !== d.was) { if (d.was !== undefined) sfx.door(); d.was = want; }
      d.open += Math.sign((want ? 1 : 0) - d.open) * Math.min(Math.abs((want ? 1 : 0) - d.open), dt * 3.4); const e = d.open * d.open * (3 - 2 * d.open);
      for (const l of d.leaves) l.position.x = l.userData.s * (d.w / 4 + e * (d.w / 2 - 0.05)); const c = d.col, inWay = P.pos.x + 0.35 > c.x0 && P.pos.x - 0.35 < c.x1 && P.pos.z + 0.35 > c.z0 && P.pos.z - 0.35 < c.z1; d.col.on = d.open < 0.6 && !inWay;
    }
    if (S.lock === 'busy') { S.lockT -= dt; for (const m of dyn.steam) if (m.userData.l <= 0) { m.userData.l = 0.6 + Math.random(); m.position.set(3 + Math.random() * 5.5, 0.1, Math.random() < 0.5 ? -4.2 : -0.7); m.userData.v.set((Math.random() - 0.5) * 0.7, 1.4 + Math.random(), m.position.z < -2 ? 0.7 : -0.7); } if (S.lockT <= 0) S.lock = S.next; }
    for (const m of dyn.steam) { m.userData.l -= dt; m.visible = m.userData.l > 0; m.position.addScaledVector(m.userData.v, dt); m.scale.setScalar(Math.max(0.01, m.userData.l) * 1.7); }
    dyn.field.visible = doors.find((d) => d.id === 'outer').open > 0.05; dyn.field.material.opacity = (0.16 + Math.sin(T * 4) * 0.06) * glowScale();
    const e = rooms.engine.power; const planted = has('v.done'); dyn.star.visible = has('v.box'); dyn.star.rotation.y = T; dyn.coreM.color.set(planted ? '#ffe07a' : '#4fe3ff').multiplyScalar(0.12 + e * (1.7 + Math.sin(T * 3) * 0.35)); dyn.ringM.color.set(planted ? '#7dffb0' : '#ff8fc0').multiplyScalar(0.25 + e * 1.1); dyn.beam.visible = e > 0.5; dyn.core.children[0].scale.setScalar(0.8 + e * 0.2 + Math.sin(T * 3) * 0.03 * e);
    dyn.rings.forEach((r, i) => { r.rotation.x += dt * e * (0.9 + i * 0.4); r.rotation.y += dt * e * (1.2 - i * 0.3); });
    dyn.map.visible = bridgeOn > 0.5; dyn.orbs.forEach((o) => { const a = T * (0.7 - o.i * 0.13) + o.i * 1.9; o.m.position.set(Math.cos(a) * o.r, 0, Math.sin(a) * o.r); if (o.i === 3) o.m.scale.setScalar(1 + Math.max(0, Math.sin(T * 5)) * 0.8); });
    dyn.blobs.forEach(({ b, i }) => { b.position.y = 1.5 + Math.sin(T * 0.8 + i * 2) * 0.28; b.scale.set(1 + Math.sin(T * 2.4 + i) * 0.08, 1 - Math.sin(T * 2.4 + i) * 0.1, 1 + Math.sin(T * 2.4 + i) * 0.08); });
    dyn.cells.forEach((c, i) => { c.g.position.y = c.y + Math.sin(T * 2 + i) * 0.05; c.g.rotation.y = T; });
    const b = dyn.bot, ph = ((Date.now() / 1000) * 0.055) % 2, z = -16 + 28 * (ph < 1 ? ph : 2 - ph), blocked = Math.hypot(P.pos.x - b.position.x, P.pos.z - b.position.z) < 1.1;
    if (!blocked) { const dz = z - b.position.z; b.position.z += Math.sign(dz) * Math.min(Math.abs(dz), dt * 1.7); b.position.x = -0.9 + Math.sin(b.position.z * 0.8) * 0.25; b.rotation.y = dz > 0 ? Math.PI : 0; }
    botHop = Math.max(0, botHop - dt * 1.6); b.position.y = Math.sin(botHop * Math.PI) * 0.35; if (botHop) b.rotation.y += botHop * 6; dyn.botT.p.copy(b.position).setY(0.4);
    const r = S.out ? null : roomAt(); if (r && r.id !== S.room) { S.room = r.id; $('room').textContent = r.name; }
  }
  stars.position.copy(cam.position);
}
const render = () => (composer ? composer.render() : renderer.render(scene, cam));

let last = 0, slow = 0, n = 0;
function loop(t) {
  requestAnimationFrame(loop); const raw = (t - last) / 1000; last = t; if (S.mode === 'pause' && !others.size) return;
  step(Math.min(raw, 0.05)); render();
  // if this device struggles, draw fewer pixels instead of stuttering
  if (raw < 0.3 && S.mode === 'play') { slow += raw; if (++n >= 90) { if (slow / n > 1 / 38 && scaleDown > 0.5) { scaleDown *= 0.82; setupGraphics(); } slow = n = 0; } }
}

async function boot() {
  const bar = (k, t) => { $('bar').style.width = `${k * 100}%`; $('loadtext').textContent = t; return new Promise((r) => setTimeout(r, 0)); };
  await bar(0.05, 'Painting the stars'); scene.background = makeSky(renderer, isTouch ? 512 : 1024);
  await bar(0.15, 'Shaping planets'); space = makeSpace(isTouch); scene.add(space); hull = makeHull(); scene.add(hull);
  layout(); const list = Object.values(rooms); list.forEach((r) => r.shell()); furnish();
  for (const [i, r] of list.entries()) { await bar(0.3 + (0.65 * i) / list.length, `Lighting the ${r.name}`); inside.add(r.bake()); }
  buildDoors(); buildProps(); avatar = makeAvatar(SUITS[save.suit][1]); setupVoyage({ $, S, P, W, scene, space, stars, hull, inside, people, sky: scene.background, isTouch, thing, toast, log, setFlag, keep, objective, mapped: () => save.mapped });
  inside.traverse((o) => { if (o.material && 'fog' in o.material) o.material.fog = false; }); people.add(avatar.group); wireUp(); if (W.powered) powerUp(true); showWorld(true); setupOnline(); setupGraphics();
  S.mode = 'menu'; $('load').hidden = true; $('menu').hidden = false; $('start').textContent = $('start').dataset.join ? 'Join the ship' : W.powered ? 'Continue' : 'Wake up'; $('start').focus();
  setupInstall({ button: $('getapp'), howTo, toast, canReload: () => S.mode === 'menu' || S.mode === 'load' });
  document.body.classList.toggle('touch', isTouch);
  if (TEST) window.game = { cam, has, setFlag, askJump, goOut, goIn, world, joinRealm, openRealms, scene, net, others, W, openCrew, shout, S, P, step, render, play, use, things, rooms, colliders, doors, keys, renderer, powerUp, save, hits, near: () => near, stick, setupGraphics }; else requestAnimationFrame((t) => { last = t; loop(t); });
}
boot();
