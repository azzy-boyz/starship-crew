// Travelling between worlds and going outside. What happens in each world is in quests.js.
import * as THREE from 'three';
import { busy as onMission } from './mission.js';
import { makeVerdant, LIFT, GROUND } from './verdant.js';
import { makeCinder } from './cinder.js';
import { makeFrost } from './frost.js';
import { makeEcho } from './echo.js';
import { makeGhost } from './ghost.js';
import { makeHome } from './home.js';
import * as quests from './quests.js';
import { makeExtras } from './extras.js';
import { solidify } from './solid.js';
import { shade } from './detail.js';
import { clearLoot } from './action.js';
import { clearShots } from './foes.js';
import { spots } from './ship.js';
import { others, online } from './crew.js';
import * as audio from './audio.js';
const { sfx } = audio;

const END = new THREE.Color('#bfe8ff'); const MAKE = { verdant: makeVerdant, cinder: makeCinder, frost: makeFrost, echo: makeEcho, home: makeHome, ghost: makeGhost }, built = {}, Q = {}, safe = new THREE.Vector3();
const mark = new THREE.Mesh(new THREE.CylinderGeometry(0.75, 0.75, 130, 14, 1, true).translate(0, 65, 0), new THREE.MeshBasicMaterial({ color: '#ffd04a', transparent: true, opacity: 0.25, blending: THREE.AdditiveBlending, depthWrite: false, side: THREE.DoubleSide, fog: false })); mark.visible = false;
let G, V = null, warp = null, zoneName = '', safeT = 0;
export const has = (k) => !!G.W.flags[k];
export const world = () => V;
export const landed = () => G.W.loc !== 'space' && !G.S.jump;

export function setupVoyage(game) {
  G = Object.assign(game, { has, blink });
  const M = new THREE.ShaderMaterial({ side: THREE.BackSide, depthWrite: false, uniforms: { t: { value: 0 }, k: { value: 0 } }, vertexShader: 'varying vec2 u;varying float z;void main(){u=uv;z=position.z;gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);}',
    fragmentShader: `varying vec2 u;varying float z;uniform float t,k;float h(float n){return fract(sin(n*91.7)*43758.5);}
      void main(){float a=u.x*150.,i=floor(a),f=fract(a)-.5;float s=fract(z*.0035*(.6+h(i))-t*(1.1+h(i+7.))+h(i+3.));float l=smoothstep(.62,1.,s)*smoothstep(.5,.1,abs(f))*step(.35,h(i+11.));
      vec3 c=mix(vec3(.35,.75,1.),vec3(.95,.45,.9),h(i+5.));gl_FragColor=vec4(vec3(.012,.02,.07)+c*l*1.7*k+vec3(.1,.2,.5)*k*.18*smoothstep(100.,300.,abs(z)),1.);
      #include <tonemapping_fragment>
      #include <colorspace_fragment>
      }` });
  warp = new THREE.Mesh(new THREE.CylinderGeometry(46, 46, 620, 60, 1, true).rotateX(Math.PI / 2), M); warp.visible = false; warp.frustumCulled = false; G.scene.add(warp, mark);
}

function build(loc) {
  if (!MAKE[loc]) return; if (!built[loc]) {
    const w = built[loc] = MAKE[loc](G.isTouch), T = (p, l, a, o = {}) => G.thing(p, l, a, { ...o, out: true, when: () => G.W.loc === loc && (!o.when || o.when()) }); w.group.visible = false; G.scene.add(w.group); w.fogO = new THREE.FogExp2(...(w.fog || ['#16324f', 0.0135]));
    T([LIFT[0], GROUND + 1.2, LIFT[1]], () => 'Ride the light up to the ship', () => goIn(), { r: 3.2 }); Q[loc] = quests[loc]?.(G, w, T) || { goal: () => '' }; w.x = makeExtras(loc, w, G, T); w.setup?.(G, T, w.x); w.stuff.done(); solidify(w, [w.bodyM, w.glowM, ...w.x.mats]); w.snap = [...w.solids, ...w.extraSolids].map((c) => ({ ...c }));
  }
  if (V && V !== built[loc]) V.group.visible = false; V = built[loc];
}

// ---------- what a world looks like from here
export function place(menu) {
  const at = !menu && G.W.loc !== 'space' && !G.S.jump?.go; if (at) build(G.W.loc); const j = !menu && G.S.jump?.go;
  if (V) V.group.visible = at; if (at) Q[G.W.loc].enter?.(); G.space.visible = G.stars.visible = !at && !j; warp.visible = !!j; G.scene.fog = at ? V.fogO : null; G.scene.background = j ? END : at ? null : G.sky;
  if (V && at) shade(V.group); G.inside.visible = !menu && !G.S.out; G.hull.visible = !!(menu || G.S.out); G.people.visible = !menu; audio.wild(at && G.S.out ? G.W.loc : ''); audio.engine(!G.W.powered ? 0.1 : G.S.out ? 0.03 : 0.2);
}
const blink = () => { const f = G.$('fade'); f.style.transition = 'none'; f.classList.add('on'); void f.offsetWidth; f.style.transition = ''; setTimeout(() => f.classList.remove('on'), 120); };
export function goOut(quiet) { const { S, P } = G; build(G.W.loc); P.fly = null; P.flop = null; clearShots(); S.out = true; S.seat = null; const a = Math.random() * 1.6 - 0.8; P.pos.set(LIFT[0] + 3.2 * Math.cos(a), GROUND, 3.2 * Math.sin(a)); P.vel.set(0, 0, 0); P.yaw = P.face = -Math.PI / 2; P.pitch = 0; zoneName = ''; safe.copy(P.pos); if (!quiet) { blink(); sfx.air(); } place(); G.objective(); }
export function goIn(quiet) { const { S, P } = G; S.out = false; P.fly = null; P.flop = null; V?.stuff?.drop(); V?.leave?.(); Q[G.W.loc]?.leave?.(); mark.visible = false; G.setBoard(false); clearLoot(); clearShots(); V?.x?.stop(); P.pos.set(6.3, 0, -2.5); P.vel.set(0, 0, 0); P.yaw = P.face = Math.PI / 2; P.pitch = 0; S.room = ''; if (!quiet) { blink(); sfx.air(); } place(); G.objective(); }

// ---------- jumping
export function askJump(to) { const { S, W } = G; if (S.jump || W.loc === to) return; if (G.battle?.playing()) return G.toast('Finish the team battle first.'); if (G.racing()) return G.toast('Finish the race first.'); const no = onMission() || shut(to); if (no) return G.toast(no); jump(to); }
export function jump(to) { const { S } = G; if (S.out) goIn(); S.lock = 'in'; S.jump = { t: 0, to, go: false, n: 0 }; sfx.jump(); G.toast(`Course set for ${LABEL[to]}. Hold on!`); }
// Straight to where another player is: their world, or the ship if they are on board.
export function fastTo(id) {
  const { S, P } = G, o = others.get(id); if (!o?.init) return; if (S.jump) return G.toast('Your ship is already on its way somewhere.'); const out = !!(o.flags & 4), a = o.av.group.rotation.y, at = o.pos.clone();
  if (S.out) goIn(true); S.seat = null; if (out) { if (G.W.loc !== o.loc) arrive(o.loc); goOut(true); let x = at.x + Math.sin(a) * 1.8, z = at.z + Math.cos(a) * 1.8; if (!V.inBounds(x, z)) { x = at.x; z = at.z; } P.pos.set(x, Math.max(V.height(x, z), at.y), z); safe.copy(P.pos); } else { P.pos.copy(at); P.pos.y = 0; }
  P.vel.set(0, 0, 0); P.yaw = P.face = a; P.pitch = 0; blink(); sfx.arrive(); G.toast(`Here you are, right next to ${o.name}!`); G.objective();
}
export const LABEL = { space: 'open space', home: 'Wobbleton', verdant: 'Verdant Hollow', cinder: 'Cinder Reach', frost: 'Frostfall', echo: 'the Unknown Signal', ghost: 'the Midnight Lantern' };
export const pieces = () => ['v.box', 'c.map', 'f.map'].filter(has).length;
// Why a world cannot be reached yet, or nothing if it can. Worlds unlock one by one in Story Mode, and online they are all open.
export function shut(to) {
  if (online()) return '';
  if (to === 'echo') return has('f.done') && pieces() === 3 ? '' : `The star map cannot find it yet. ${has('f.done') ? '' : 'It needs the Frost Pearl from Frostfall, and '}${has('f.done') ? 'You have' : 'you have'} ${pieces()} of 3 hidden map pieces.`;
  if (to === 'cinder' && !has('v.done')) return 'Your reactor is not strong enough yet. Finish the quest on Verdant Hollow first.'; if (to === 'frost' && !has('c.done')) return 'It is too cold to land there yet. Finish the quest on Cinder Reach first.'; return '';
}
export function arrive(loc) { G.S.jump = null; G.W.loc = loc; if (loc === 'space' && G.S.out) goIn(true); G.keep(); place(); G.objective(); }

export function goal() {
  const { W, S } = G; if (S.jump) return `Jumping to ${LABEL[S.jump.to]}.`;
  if (W.loc !== 'space') return W.loc === 'home' ? 'Welcome home! Play games, visit the shop, and look for golden eggs.' : Q[W.loc]?.goal() || ''; if (online()) return 'Every world is unlocked. Open the map to fly anywhere, or fast travel to a friend.'; if (has('e.done')) { const l = quests.TALES.filter(([, , p]) => !has(p[p.length - 1][0])).map(([w]) => LABEL[w]); return l.length ? `New quests are waiting on ${l.length > 1 ? `${l.slice(0, -1).join(', ')} and ${l[l.length - 1]}` : l[0]}.` : 'The ship knows its way home. Every world is open, so go and explore.'; }
  if (has('f.heart') && !has('f.done')) return 'Take the Frost Pearl to the star map, on the Bridge.'; if ((has('v.heart') && !has('v.done')) || (has('c.heart') && !has('c.done'))) return 'Put what you found in the reactor, in the Engine Room.';
  if (!has('v.done')) return 'Set a course for Verdant Hollow on the star map, on the Bridge. Or start at your home world, Wobbleton.'; if (!has('c.done')) return 'Set a course for Cinder Reach on the star map.'; if (!has('f.done')) return 'Set a course for Frostfall on the star map.';
  if (pieces() === 3) return 'The map is whole. Follow the Unknown Signal on the star map.'; const at = [['v.box', 'Verdant Hollow'], ['c.map', 'Cinder Reach'], ['f.map', 'Frostfall']].filter(([k]) => !has(k)).map(([, n]) => n); return `A secret is still hidden on ${at.join(' and ')}. You have ${pieces()} of 3 map pieces.`;
}

// which part of the quest you are on, for the panel in the corner
export function part() { const q = V && G.W.loc !== 'space' && !G.S.jump && Q[G.W.loc]; if (!q?.parts) return null; const n = q.now(); return { title: q.title, n: Math.min(n + 1, q.parts.length), of: q.parts.length, name: q.parts[n]?.[1], done: n >= q.parts.length }; }
// where to go next, as [x, z], or nothing
export const target = () => { const m = V && G.S.out && G.W.loc !== 'space' && Q[G.W.loc]?.mark?.(); return m && G.S.mode !== 'menu' ? m : null; };
// Strangers in a realm can help with the part you are on, but cannot skip parts for you.
export const fits = (k) => { const q = Q[HOME[k[0]]]; if (!q?.parts) return true; const n = q.now(), cur = q.parts[n]?.[0], i = q.parts.findIndex(([p]) => k.startsWith(p)); if (/\.(heart|done)$/.test(k)) return k.endsWith('heart') && n >= q.parts.length; return i < 0 || (!!cur && k.startsWith(cur)); };
const HOME = { v: 'verdant', c: 'cinder', f: 'frost', e: 'echo', g: 'ghost' };
export const heard = (k, name) => { const w = { 'v.done': 'planted the Star Seed!', 'c.done': 'put the Ember Core in the reactor!', 'f.done': 'put the Frost Pearl in the star map!' }[k]; if (w) { sfx.power(); return G.toast(`${name} ${w}`); } if (/map$/.test(k)) { sfx.odd(); return G.toast(`${name} found a piece of the star map!`); } Q[HOME[k[0]]]?.heard(k, name); };
export const heardNote = (n) => { if (V && G.S.out && G.W.loc !== 'space') Q[G.W.loc].note?.(n); };
// Lava throws you back to the last safe place you stood.
function hazards(dt) {
  const { P } = G; if (V.LAVA === undefined) return; const y = V.height(P.pos.x, P.pos.z); if ((safeT -= dt) < 0 && P.ground && P.pos.y > V.LAVA + 1.1 && (Math.abs(P.pos.y - y) < 0.1 && y > V.LAVA + 1.3) && !V.stampers.some((s) => Math.abs(s.x - P.pos.x) < 2.5 && Math.abs(P.pos.z - V.MINE[1]) < 5)) { safeT = 0.4; safe.copy(P.pos); }
  if (P.pos.y < V.LAVA + 0.35) { P.flop = null; P.pos.copy(safe); P.vel.set(0, 3.5, 0); P.ground = false; G.setBoard(false); blink(); sfx.sizzle(); G.S.shake = 0.35; G.toast('Hot, hot, hot! The lava throws you back.'); }
}

export function tick(dt, T, eye, dir, px) {
  const { S, P, W } = G; S.shake = Math.max(0, (S.shake || 0) - dt * 0.35);
  if (S.jump) {
    const j = S.jump; j.t += dt; S.shake = Math.max(S.shake, j.t < 3 ? j.t * 0.06 : 0.07); const c = 3 - Math.floor(j.t); if (c !== j.n && c > 0 && j.t > 0.8) { j.n = c; sfx.click(); G.toast(`Jump in ${c}`); }
    if (j.t > 3 && !j.go) { j.go = true; blink(); place(); G.toast('Watch the windows!'); setTimeout(() => { if (j.to !== 'space' && G.S.jump === j) { build(j.to); V.group.visible = false; } }, 900); }
    warp.material.uniforms.t.value = j.t; warp.material.uniforms.k.value = Math.min(1, Math.max(0, (j.t - 3) * 0.8)) * (j.t > 9 ? Math.max(0, 10 - j.t) : 1);
    if (j.t > 10) { const loc = j.to; blink(); arrive(loc); S.shake = 0.7; sfx.arrive(); G.toast(loc === 'space' ? 'Back in open space.' : loc === 'echo' ? 'The jump ends. Outside, very close, is another ship.' : loc === 'ghost' ? 'Fog everywhere. Something big creaks in the dark. Go out through the Airlock.' : loc === 'home' ? 'Welcome to Wobbleton! Your ship is right behind you.' : `You have landed on ${LABEL[loc]}. Go out through the Airlock.`); if (loc === 'home') goOut(true); }
  }
  if (!V?.group.visible) return; V.update(dt, T, has, eye, S.out, px, P); if (!S.out) return; V.followSolids(P);
  const name = V.region(P.pos.x, P.pos.z, P.pos.y); if (name !== zoneName) { zoneName = name; S.room = ''; G.$('room').textContent = name; }
  { const m = target(); mark.visible = !!m; if (m) { const d = Math.hypot(m[0] - P.pos.x, m[1] - P.pos.z); mark.position.set(m[0], V.height(m[0], m[1]) - 1, m[1]); mark.material.opacity = Math.min(0.3, Math.max(0, d - 5) * 0.03) * (0.85 + Math.sin(T * 2.4) * 0.15); } } if (!P.fly && !P.ride && !P.car) hazards(dt); Q[W.loc].tick?.(dt, T, eye, dir); if (S.mode !== 'menu') V.x.tick(dt);
}
export const crateAct = () => {
  if (has('v.box')) return G.log('The black crate', ['A small music box turns slowly. Four slow notes.', 'Beside it is a piece of a star map, one of three. The other two are hidden on other worlds.']);
  if (has('v.key')) { G.setFlag('v.box'); sfx.wake(); setTimeout(sfx.odd, 900); return G.log('The black crate', ['The key turns by itself. Inside, a small music box begins to play. Four slow notes. This is where the signal has been coming from.', 'Under it is a piece of a star map, one of three. Someone has drawn a circle around your ship and written: "Start here."']); }
  sfx.odd(); G.toast(G.mapped() ? 'Four slow notes. The lock is shaped for a key you do not have.' : 'It is warm, and it is humming. The lock will not open yet.');
};
export { spots };
