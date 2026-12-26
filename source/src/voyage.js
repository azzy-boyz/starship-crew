// Travelling between worlds, going outside, and the Verdant Hollow quest.
import * as THREE from 'three';
import { makeVerdant, LIFT, GROUND } from './verdant.js';
import { spots } from './ship.js';
import { others } from './crew.js';
import { net, sendCrew, shipLoc } from './net.js';
import * as audio from './audio.js';
const { sfx } = audio;

const END = new THREE.Color('#bfe8ff'); let G, V = null, warp = null, fog = null, zoneName = '';
export const has = (k) => !!G.W.flags[k];
export const world = () => V;
export const landed = () => G.W.loc !== 'space' && !G.S.jump;

export function setupVoyage(game) {
  G = game; fog = new THREE.FogExp2('#16324f', 0.0135);
  const M = new THREE.ShaderMaterial({ side: THREE.BackSide, depthWrite: false, uniforms: { t: { value: 0 }, k: { value: 0 } }, vertexShader: 'varying vec2 u;varying float z;void main(){u=uv;z=position.z;gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);}',
    fragmentShader: `varying vec2 u;varying float z;uniform float t,k;float h(float n){return fract(sin(n*91.7)*43758.5);}
      void main(){float a=u.x*150.,i=floor(a),f=fract(a)-.5;float s=fract(z*.0035*(.6+h(i))-t*(1.1+h(i+7.))+h(i+3.));float l=smoothstep(.62,1.,s)*smoothstep(.5,.1,abs(f))*step(.35,h(i+11.));
      vec3 c=mix(vec3(.35,.75,1.),vec3(.95,.45,.9),h(i+5.));gl_FragColor=vec4(vec3(.012,.02,.07)+c*l*1.7*k+vec3(.1,.2,.5)*k*.18*smoothstep(100.,300.,abs(z)),1.);
      #include <tonemapping_fragment>
      #include <colorspace_fragment>
      }` });
  warp = new THREE.Mesh(new THREE.CylinderGeometry(46, 46, 620, 60, 1, true).rotateX(Math.PI / 2), M); warp.visible = false; warp.frustumCulled = false; G.scene.add(warp);
}

function build() {
  if (V) return; V = makeVerdant(G.isTouch); G.scene.add(V.group); const T = (p, l, a, o) => G.thing(p, l, a, { out: true, ...o });
  T([29, GROUND + 1, -7], () => 'Talk to Moss', moss, { r: 4.2 });
  T([LIFT[0], GROUND + 1.2, LIFT[1]], () => 'Ride the light up to the ship', () => goIn(), { r: 3.2 });
  const song = [0, 1, 2, 3]; let step = 0;
  T([V.stones[0].x, V.stones[0].y + 1.7, V.stones[0].z], () => 'Wake the singing stone', () => wake(0), { r: 3.2, when: () => has('v.talk') && !has('v.s0') });
  T([V.stones[1].x, V.stones[1].y + 1.7, V.stones[1].z], () => (seeds() < 5 ? `The stone is hungry for light (${seeds()} of 5 glow seeds)` : 'Feed the stone the glow seeds'), () => (seeds() < 5 ? G.toast('It needs five glow seeds. They float around the edge of the lagoon.') : wake(1)), { r: 3.2, when: () => has('v.talk') && !has('v.s1') });
  T([V.stones[2].x, V.stones[2].y + 1.7, V.stones[2].z], () => 'Listen to the stone', () => { step = 0; G.toast('It hums four slow notes. Play them back on the four pillars.'); song.forEach((n, i) => setTimeout(() => light(n), 400 + i * 750)); }, { r: 3, when: () => has('v.talk') && !has('v.s2') });
  for (const p of V.pillars) T([p.x, GROUND + 4.2, p.z], () => 'Play this pillar', () => {
    light(p.n); sendCrew({ t: 'note', n: p.n }); if (p.n === song[step]) { if (++step === 4) { step = 0; setTimeout(() => wake(2), 500); } } else { step = p.n === song[0] ? 1 : 0; setTimeout(() => { sfx.wrong(); G.toast('That was not the song. Listen to the stone again.'); }, 350); }
  }, { r: 3, when: () => has('v.talk') && !has('v.s2') });
  T([V.HEART[0] - 5.4, V.hy + 2, V.HEART[1]], () => (stones() < 3 ? 'Touch the Heart Tree' : 'Wake the Heart Tree'), () => {
    if (stones() < 3) return G.toast('It is cold and very quiet. Three stones should be singing.'); G.setFlag('v.heart'); bloom(); G.toast('The Heart Tree wakes! A Star Seed drops into your hands.');
  }, { r: 4.2, when: () => !has('v.heart') });
  T([V.GROVE[0], V.gy + 1.4, V.GROVE[1]], () => 'Read the pod log', () => { const first = !has('v.key'); G.setFlag('v.key'); sfx.odd(); G.log('Escape pod 3', ['We got away before the jump. The jungle is kind. A tree brought us water.', 'The paint on this pod says it belongs to our ship. I counted the pods before we left, and pod 3 was still on board. It had never been launched.', 'If you find this, we have not left yet. Please take the key. It opens the black crate. Do not open it alone.', ...(first ? ['You take a strange key. It is humming four slow notes.'] : [])]); }, { r: 3.6 });
  place();
}
const light = (n) => { const p = V.pillars.find((q) => q.n === n); p.lit = 1; audio.note(V.NOTES[n][0]); };
const seeds = () => [0, 1, 2, 3, 4].filter((i) => has('v.g' + i)).length, stones = () => [0, 1, 2].filter((i) => has('v.s' + i)).length;
const walkAt = () => { for (let i = 6; i > 0; i--) if (has('v.w' + i)) return i; return 0; };
function wake(i) { G.setFlag('v.s' + i); sfx.wake(); G.toast(stones() === 3 ? 'All three stones are singing! Go to the Heart Tree.' : `The stone sings! ${stones()} of 3 are awake.`); }
function bloom() { sfx.wake(); setTimeout(sfx.wake, 900); G.S.shake = 0.5; }
function moss() {
  const d = has('v.talk'), n = stones(), first = !d; G.setFlag('v.talk'); sfx.beep();
  G.log('Moss, the gardener', has('v.done') ? ['Listen to that! The whole hollow is humming again.', has('v.box') ? 'You opened a black crate? With a map in it? I think I drew that map. I do not remember why.' : 'If a purple tree looks at you, look away for a moment. It is shy, and it wants to show you something.']
    : has('v.heart') ? ['You woke the Heart Tree! That Star Seed is a present. Plant it in your ship\'s reactor and it will help you fly further.', 'And do not mind the purple tree. It only moves when you are not looking.']
      : n === 3 ? ['All three stones are singing. The Heart Tree is the giant one in the middle. Go and wake it!']
        : first ? ['Oh! Visitors! I am Moss. I have looked after this jungle for four hundred years.', 'The Heart Tree is falling asleep, because its three singing stones have gone quiet. Can you wake them?', 'One is up on the cliffs. The blue mushrooms are very bouncy. One is in the lagoon, and it is hungry for glow seeds. One is in the old ruins, and it wants to hear its song.', 'Follow the beams of light. And do not mind the trees. They only move when you are not looking.']
          : [`${n} of 3 stones are singing. Follow the blue, green and pink beams of light.`, 'Cliffs: jump on the blue mushrooms. Lagoon: collect five glow seeds. Ruins: listen to the stone, then play the pillars.', 'There is a purple tree near the Heart Tree. I never planted it.']);
}

// ---------- what a world looks like from here
export function place(menu) {
  const at = !menu && G.W.loc !== 'space' && !G.S.jump; if (at && !V) return build(); const j = !menu && G.S.jump?.go;
  if (V) { V.group.visible = at; V.placeWalker(walkAt()); } G.space.visible = G.stars.visible = !at && !j; warp.visible = !!j; G.scene.fog = at ? fog : null; G.scene.background = j ? END : at ? null : G.sky;
  G.inside.visible = !menu && !G.S.out; G.hull.visible = !!(menu || G.S.out); G.people.visible = !menu; audio.wild(at && G.S.out); audio.engine(!G.W.powered ? 0.1 : G.S.out ? 0.03 : 0.42);
}
const blink = () => { const f = G.$('fade'); f.style.transition = 'none'; f.classList.add('on'); void f.offsetWidth; f.style.transition = ''; setTimeout(() => f.classList.remove('on'), 120); };
export function goOut(quiet) { const { S, P } = G; if (!V) build(); S.out = true; S.seat = null; const a = Math.random() * 1.6 - 0.8; P.pos.set(LIFT[0] + 3.2 * Math.cos(a), GROUND, 3.2 * Math.sin(a)); P.vel.set(0, 0, 0); P.yaw = P.face = -Math.PI / 2; P.pitch = 0; zoneName = ''; if (!quiet) { blink(); sfx.air(); } place(); G.objective(); }
export function goIn(quiet) { const { S, P } = G; S.out = false; P.pos.set(6.3, 0, -2.5); P.vel.set(0, 0, 0); P.yaw = P.face = Math.PI / 2; P.pitch = 0; S.room = ''; if (!quiet) { blink(); sfx.air(); } place(); G.objective(); }

// ---------- jumping
export function askJump(to) {
  const { S, W } = G; if (S.jump || W.loc === to) return;
  if (net.realm >= 0 && net.crew.size) {           // strangers get a warning first, and nobody can hold the ship back by staying outside
    if (S.leave) return G.toast(`The ship is already leaving for ${LABEL[S.leave.to]}.`); const wait = Math.ceil((rested - performance.now()) / 1000);
    if (wait > 0) return G.toast(`The engine is cooling down. Try again in ${wait} seconds.`); sendCrew({ t: 'leave', to }); return departure(to);
  }
  if ([...others.values()].some((o) => o.flags & 4)) return G.toast('Someone is still outside. Wait until everyone is back on board.');
  sendCrew({ t: 'jump', to }); jump(to);
}
let rested = 0; const LEAVE = 15;
export function departure(to, name, id) { const { S } = G; if (S.jump || S.leave) return; S.leave = { to, id, t: LEAVE, said: false }; sfx.beep(); G.toast(`${name || 'You'} set a course for ${LABEL[to]}. Leaving in ${LEAVE} seconds.${S.out ? ' Get back to the ship!' : ''}`); G.objective(); }
export function jump(to, name) { const { S } = G; S.leave = null; if (S.out) goIn(); S.lock = 'in'; S.jump = { t: 0, to, go: false, n: 0 }; sfx.jump(); G.toast(name ? `${name} set a course for ${LABEL[to]}. Hold on!` : `Course set for ${LABEL[to]}. Hold on!`); }
export const LABEL = { space: 'open space', verdant: 'Verdant Hollow' };
export function arrive(loc) { rested = performance.now() + 45000; G.S.jump = null; G.W.loc = loc; if (loc === 'space' && G.S.out) goIn(true); G.keep(); place(); G.objective(); }

export function goal() {
  const { W, S } = G; if (S.jump) return `Jumping to ${LABEL[S.jump.to]}.`; if (S.leave) return `Leaving for ${LABEL[S.leave.to]} in a few seconds.${S.out ? ' Get back to the ship!' : ''}`;
  if (W.loc === 'space') return has('v.done') ? 'Verdant Hollow is awake. Fly back any time, or look for what is still hidden.' : 'Set a course for Verdant Hollow on the star map, on the Bridge.';
  if (has('v.done')) return has('v.box') ? 'You found the first piece of the map. More worlds are coming.' : has('v.key') ? 'The strange key fits the black crate in the Cargo Bay.' : 'Verdant Hollow is awake. But a purple tree still moves when nobody is looking.';
  if (has('v.heart')) return 'Plant the Star Seed in the reactor, in the Engine Room.';
  if (!S.out) return 'You have landed! Go outside through the Airlock.';
  if (!has('v.talk')) return 'Talk to Moss, the gardener robot by the orange tent.';
  if (stones() === 3) return 'Wake the Heart Tree. Follow the golden beam.';
  const g = seeds(); return `Wake the singing stones (${stones()} of 3). Follow the beams of light.${g && !has('v.s1') ? ` Glow seeds: ${g} of 5.` : ''}`;
}

// What to show when someone else moves the story on.
export function heard(k, name) {
  if (/^v\.g/.test(k)) { sfx.pick(); G.toast(`${name} found a glow seed (${seeds()} of 5)`); } else if (/^v\.s/.test(k)) { sfx.wake(); G.toast(`${name} woke a singing stone! ${stones()} of 3`); }
  else if (k === 'v.heart') { bloom(); G.toast(`${name} woke the Heart Tree!`); } else if (k === 'v.done') { sfx.power(); G.toast(`${name} planted the Star Seed!`); } else if (/^v\.w/.test(k)) { V?.placeWalker(walkAt()); sfx.creak(); } else if (k === 'v.box') { sfx.odd(); G.toast(`${name} opened the black crate!`); }
}
export const heardNote = (n) => { if (V && G.S.out) light(n); };

const seen = { was: false, away: 0 }, to = new THREE.Vector3();
export function tick(dt, T, eye, dir, px) {
  const { S, P, W } = G; S.shake = Math.max(0, (S.shake || 0) - dt * 0.35);
  if (S.leave) { const l = S.leave; l.t -= dt; if (l.t < 5 && !l.said) { l.said = true; sfx.beep(); if (S.out) G.toast('Leaving in 5 seconds. You will be beamed aboard.'); }
    if (l.t <= 0 && !l.id) { S.leave = null; if (W.loc !== l.to) { sendCrew({ t: 'jump', to: l.to }); jump(l.to); } } else if (l.t < -4) { S.leave = null; G.objective(); } }
  else if (net.realm >= 0 && !S.jump && shipLoc() && shipLoc() !== W.loc) arrive(shipLoc());
  if (S.jump) {
    const j = S.jump; j.t += dt; S.shake = Math.max(S.shake, j.t < 3 ? j.t * 0.06 : 0.07); const c = 3 - Math.floor(j.t); if (c !== j.n && c > 0 && j.t > 0.8) { j.n = c; sfx.click(); G.toast(`Jump in ${c}`); }
    if (j.t > 3 && !j.go) { j.go = true; blink(); place(); G.toast('Watch the windows!'); setTimeout(() => { if (j.to !== 'space' && !V) build(); }, 900); }
    warp.material.uniforms.t.value = j.t; warp.material.uniforms.k.value = Math.min(1, Math.max(0, (j.t - 3) * 0.8)) * (j.t > 9 ? Math.max(0, 10 - j.t) : 1);
    if (j.t > 10) { const loc = j.to; blink(); arrive(loc); S.shake = 0.7; sfx.arrive(); G.toast(loc === 'space' ? 'Back in open space.' : `You have landed on ${LABEL[loc]}. Go out through the Airlock.`); }
  }
  if (!V?.group.visible) return; V.update(dt, T, has, eye, S.out, px); if (!S.out) return;
  const name = V.region(P.pos.x, P.pos.z); if (name !== zoneName) { zoneName = name; S.room = ''; G.$('room').textContent = name; }
  if (has('v.talk')) V.seeds.forEach((s, i) => { if (!has('v.g' + i) && Math.hypot(s.x - P.pos.x, s.z - P.pos.z) < 1.7 && Math.abs(s.y - P.pos.y) < 2.6) { G.setFlag('v.g' + i); sfx.pick(); G.toast(`Glow seed ${seeds()} of 5`); G.objective(); } });
  const i = walkAt(); if (i < 6) {                 // the purple tree moves on once it has been seen and everyone has looked away
    const w = V.walker.position; to.set(w.x, w.y + 2, w.z).sub(eye); const d = to.length(), view = d < 34 && to.dot(dir) / d > 0.5; if (view) { seen.was = true; seen.away = 0; }
    const watched = [...others.values()].some((o) => { if (!(o.flags & 4)) return false; const x = w.x - o.pos.x, z = w.z - o.pos.z, q = Math.hypot(x, z), a = o.av.group.rotation.y; return q < 34 && (-Math.sin(a) * x - Math.cos(a) * z) / q > 0.5; });
    if (!view && seen.was && d < 42 && !watched) { if ((seen.away += dt) > 0.6) { seen.was = false; seen.away = 0; G.setFlag('v.w' + (i + 1)); V.placeWalker(i + 1); sfx.creak(); if (!i) G.toast('Something creaked behind you.'); } } else if (watched) seen.away = 0;
  }
}
export const crateAct = () => {
  if (has('v.box')) return G.log('The black crate', ['A small music box turns slowly. Four slow notes.', 'Beside it is a piece of a star map, one of three. The other two are on worlds you have not visited yet.']);
  if (has('v.key')) { G.setFlag('v.box'); sfx.wake(); setTimeout(sfx.odd, 900); return G.log('The black crate', ['The key turns by itself. Inside, a small music box begins to play. Four slow notes. This is where the signal has been coming from.', 'Under it is a piece of a star map, one of three. Someone has drawn a circle around your ship and written: "Start here."']); }
  sfx.odd(); G.toast(G.mapped() ? 'Four slow notes. The lock is shaped for a key you do not have.' : 'It is warm, and it is humming. The lock will not open yet.');
};
export { spots };
