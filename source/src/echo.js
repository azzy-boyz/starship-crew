// The Unknown Signal: a floor of stars, and a ship that looks exactly like ours. Its flags start with "e."
import * as THREE from 'three';
import { makeLand, GROUND, far, paint, cyl, ball, box, hash } from './land.js';
import { makeHull } from './hull.js';
import { makeAvatar } from './avatar.js';

const FOG = ['#1c1244', 0.0085], BOX = [62, 0], TWIN = [112, 0], TONES = [[196, '#ffd166'], [185, '#58b8ff'], [233, '#ff7a8a'], [175, '#7dffb0']];
export function makeEcho(low) {
  const L = makeLand({ low, seed: 31, style: 'star', edge: '#c8b0ff', fog: FOG, shape: () => GROUND, clear: (x, z, r) => far(x, z, BOX) > 14 + r && Math.abs(x - TWIN[0]) > 16 + r });
  const { group, solid, prop, lamp, glow, beam, plant, scatter, base } = L;
  const shard = [[], [paint(new THREE.OctahedronGeometry(0.5), '#8a7aff', 0.9, [0, 2.4, 0], null, [0.7, 1.6, 0.7]), paint(ball(0.09, 0), '#ffffff', 1.5, [0.7, 1.2, 0])]]; const shards = scatter(120, 3, 0.7, 2.4); plant(shard, shards); for (const [x, z, s] of shards) lamp(x, z, '#7a6aff', 7 * s, 0.7);
  plant([[], [paint(ball(0.07, 0), '#ffffff', 1.3, [0, 0.12, 0])]], scatter(low ? 500 : 1400, 0.3, 0.6, 2.2), true);
  const twin = makeHull(true); twin.userData.tick(0, true); twin.position.set(TWIN[0], 0, TWIN[1]); twin.rotation.y = Math.PI; group.add(twin); solid(TWIN[0], GROUND + 3.4, TWIN[1] + 4, 24, 14, 100); const lit = []; twin.traverse((o) => { if (o.material?.isMeshBasicMaterial) { o.material = o.material.clone(); lit.push([o.material, o.material.color.clone()]); } });
  for (const [x, z] of [[-7, -24], [7, -24], [-9, 20], [9, 20]]) { prop([paint(cyl(0.5, 0.7, 6, 7), '#6d6a92', 1, [0, 3, 0]), paint(cyl(1.8, 2.1, 0.4, 9), '#37345a', 1, [0, 0.2, 0])], [], TWIN[0] + x, GROUND, z); solid(TWIN[0] + x, GROUND, z, 1.5, 5, 1.5); }
  // the music box and its four pillars
  prop([paint(cyl(2.6, 3, 0.4, 12), '#5a5296', 1, [0, 0.1, 0]), paint(box(2.2, 1.2, 1.6), '#2c2550', 1, [0, 0.9, 0]), paint(box(2.3, 0.12, 1.7), '#8a7ad8', 1, [0, 1.5, 0]), paint(box(2.2, 1.4, 0.14), '#3a3268', 1, [0, 2.1, 0.85], [0.35, 0, 0])], [paint(box(1.6, 0.08, 0.08), '#ffd890', 1.6, [0, 1.6, -0.3])], BOX[0], GROUND, BOX[1]); solid(BOX[0], GROUND, BOX[1], 2.4, 1.6, 2); lamp(BOX[0], BOX[1], '#ffd890', 14, 1.2);
  const drum = glow(cyl(0.3, 0.3, 1.5, 9).rotateZ(Math.PI / 2), '#ffd890', BOX[0], GROUND + 1.75, BOX[1]), call = beam(BOX[0], GROUND + 2, BOX[1], '#d79aff', 1.6);
  const pillars = [2, 0, 3, 1].map((n, i) => { const a = i * 1.571 + 0.785, x = BOX[0] + Math.cos(a) * 7, z = BOX[1] + Math.sin(a) * 7, m = new THREE.MeshBasicMaterial({ color: TONES[n][1] }); prop([paint(cyl(0.65, 0.8, 2.1, 6), '#6a60b0', 1, [0, 1, 0]), paint(cyl(0.95, 0.95, 0.25, 6), '#8a7ad8', 1, [0, 2.1, 0])], [], x, GROUND, z); const orb = new THREE.Mesh(ball(0.42), m); orb.position.set(x, GROUND + 2.75, z); group.add(orb); solid(x, GROUND, z, 1.4, 3.3, 1.4); lamp(x, z, TONES[n][1], 6, 0.9); return { n, x, z, m, lit: 0, c: new THREE.Color(TONES[n][1]) }; });
  // the people who left the clues, as light
  const ghosts = ['#ffb09a', '#a8c8ff', '#a8f0b8', '#ffe6a0', '#d0b8ff'].map((c, i) => { const a = makeAvatar(c), x = BOX[0] + 9.5 + Math.abs(i - 2) * -0.7, z = BOX[1] + (i - 2) * 2.4; a.group.position.set(x, GROUND, z); a.group.rotation.y = Math.PI / 2; a.group.traverse((o) => { if (o.isMesh) o.material = new THREE.MeshBasicMaterial({ color: new THREE.Color(c).multiplyScalar(0.75), transparent: true, opacity: 0.5, blending: THREE.AdditiveBlending, depthWrite: false }); }); group.add(a.group); return a; });
  void hash; const floor = new THREE.Color('#151038'), glade = new THREE.Color('#241a5c'); L.ground((q, x, y, z) => { q.copy(floor).lerp(glade, 0.5 + 0.5 * Math.sin(Math.hypot(x - BOX[0], z) * 0.22)); }, [-0.3, 0.8, 0.2], 0.5, (x, y, z) => (far(x, z, BOX) < 12 || (Math.abs(x - TWIN[0]) < 14 && Math.abs(z) < 42) ? 0 : 0.6));
  L.makeSky('#3a1f6a', '#07051a', `float r=length(v.xz),a=atan(v.z,v.x);float s=sin(a*3.+log(y+.06)*6.-t*.05);c+=smoothstep(.2,1.,s)*smoothstep(.05,.3,y)*vec3(.35,.16,.55)*(.6+wake*.7);c+=pow(y,14.)*vec3(1.,.85,.7);c+=smoothstep(.3,1.,-s)*smoothstep(.1,.4,y)*vec3(.04,.14,.32);`, 1.3);
  L.makeDots('#c8b0ff', 300, [0.1, 0.5, 0.1], 36);
  let k = 0;
  return { ...base, keep: [[...BOX, 24], [TWIN[0], 0, 46]], sites: [['The Music Box', ...BOX, 22]], pillars, NOTES: TONES, BOX, TWIN, ghosts, light: { sky: '#a898ff', floor: '#4a3a9a', i: 2.2, sun: '#ffe0d0', si: 1.4, at: [-30, 80, 20] }, fog: FOG,
    region: (x, z) => (far(x, z, BOX) < 13 ? 'The Music Box' : x > 90 && Math.abs(z) < 48 ? 'The Other Ship' : Math.hypot(x, z) < 40 ? 'Landing Site' : 'The Unknown Signal'),
    update(dt, T, has, eye, outside, px, P) { const on = has('e.song'), end = has('e.done'); base.tickBase(dt, T, on ? 1 : 0, eye, outside, px, [], P); drum.rotation.x = T * (on ? 1.2 : 0.2); call.visible = !on; call.material.opacity = 0.22 + Math.sin(T * 1.6) * 0.1; pillars.forEach((p) => { p.lit = Math.max(0, p.lit - dt * 1.4); p.m.color.copy(p.c).multiplyScalar(on ? 1.3 : 0.35 + p.lit * 1.9); });
      ghosts.forEach((g, i) => { g.group.visible = on; g.update(dt, 0, {}); g.group.position.y = GROUND + 0.1 + Math.sin(T + i) * 0.06; }); k += ((end ? 1 : 0.06) - k) * Math.min(1, dt * 0.7); lit.forEach(([m, c]) => m.color.copy(c).multiplyScalar(k)); } };
}
