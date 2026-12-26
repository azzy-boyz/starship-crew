// Verdant Hollow: an open jungle at night. This file builds the land, plants and places, and runs its quest.
// Progress is kept as named flags (all starting with "v.") that are shared with everyone on the crew.
import * as THREE from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { polish, wind } from './fx.js';
import { PARTS } from './hull.js';
import { detail, edges, isRound, FINE } from './detail.js';
import { catcher, shadeMap, groundMaterial, makeGrass } from './terrain.js';

export const LIFT = [17, 0], GROUND = -9;
const HEART = [125, 0], CLIFF = [105, -98], LAKE = [92, 92], RUINS = [192, -42], GROVE = [208, 78], CENTRE = [100, 0], EDGE = 172;
const X0 = -78, Z0 = -180, CELL = 3, NX = 119, NZ = 120, WATER = GROUND - 1.5;
let seed = 77; const rnd = () => ((seed = (seed * 16807) % 2147483647) / 2147483647);
const lerp = (a, b, t) => a + (b - a) * t, sm = (a, b, x) => { const t = Math.min(1, Math.max(0, (x - a) / (b - a))); return t * t * (3 - 2 * t); };
const hash = (x, y) => { const s = Math.sin(x * 127.1 + y * 311.7) * 43758.5453; return s - Math.floor(s); };
const noise = (x, y) => { const X = Math.floor(x), Y = Math.floor(y), u = sm(0, 1, x - X), v = sm(0, 1, y - Y); return lerp(lerp(hash(X, Y), hash(X + 1, Y), u), lerp(hash(X, Y + 1), hash(X + 1, Y + 1), u), v); };
const far = (x, z, p) => Math.hypot(x - p[0], z - p[1]);

function shapeOf(x, z) {
  let h = GROUND + (noise(x / 34, z / 34) - 0.45) * 9 + (noise(x / 13 + 9, z / 13) - 0.5) * 2.4;
  const flat = (p, r0, r1, y) => { h = lerp(y, h, sm(r0, r1, far(x, z, p))); };
  flat([0, 0], 46, 66, GROUND); flat(RUINS, 17, 28, GROUND + 2); flat(HEART, 15, 34, GROUND + 6);
  flat(LAKE, 10, 40, GROUND - 3); const isle = far(x, z, LAKE); if (isle < 9) h = Math.max(h, lerp(GROUND - 0.6, GROUND - 3, sm(4, 9, isle)));
  const c = far(x, z, CLIFF); if (c < 42) h = c < 19 ? GROUND + 16 : c < 23 ? lerp(GROUND + 16, GROUND + 7, (c - 19) / 4) : c < 33 ? GROUND + 7 : c < 37 ? lerp(GROUND + 7, GROUND, (c - 33) / 4) : lerp(GROUND, h, sm(37, 42, c));
  const g = far(x, z, GROVE), a = Math.atan2(z - GROVE[1], x - GROVE[0]), gap = Math.abs(Math.atan2(Math.sin(a + 2.5), Math.cos(a + 2.5)));
  if (g < 26) { h = lerp(GROUND + 1, h, sm(20, 26, g)); if (g > 11 && gap > 0.3) h += 11 * sm(11, 14, g) * (1 - sm(18, 24, g)); }
  return h + 46 * sm(EDGE - 8, EDGE + 26, far(x, z, CENTRE));
}

export function makeVerdant(low) {
  const group = new THREE.Group(), H = new Float32Array(NX * NZ), solids = [], places = {}; group.visible = false;
  for (let j = 0; j < NZ; j++) for (let i = 0; i < NX; i++) H[j * NX + i] = shapeOf(X0 + i * CELL, Z0 + j * CELL);
  const height = (x, z) => {                     // matches the triangles that are drawn
    const u = Math.min(NX - 1.001, Math.max(0, (x - X0) / CELL)), v = Math.min(NZ - 1.001, Math.max(0, (z - Z0) / CELL)), i = Math.floor(u), j = Math.floor(v), a = u - i, b = v - j, k = j * NX + i;
    const h00 = H[k], h10 = H[k + 1], h01 = H[k + NX], h11 = H[k + NX + 1]; return a + b < 1 ? h00 + (h10 - h00) * a + (h01 - h00) * b : h11 + (h01 - h11) * (1 - a) + (h10 - h11) * (1 - b);
  };
  const solid = (x, y, z, w, h, d) => { const c = { x0: x - w / 2, x1: x + w / 2, y0: y, y1: y + h, z0: z - d / 2, z1: z + d / 2, on: true }; solids.push(c); return c; };

  // ---- materials and tiny modelling kit
  const bodyM = detail(polish(new THREE.MeshLambertMaterial({ vertexColors: true }), { rim: '#8fe0ff', k: 0.5, sway: 0.0022 })), glowM = polish(new THREE.MeshBasicMaterial({ vertexColors: true }), { sway: 0.0022 });
  const paint = (g, c, k = 1, at = [0, 0, 0], rot, sc) => {
    const round = isRound(g); edges(g); g = g.index ? g.toNonIndexed() : g; if (sc) g.scale(...sc); if (rot) g.applyMatrix4(new THREE.Matrix4().makeRotationFromEuler(new THREE.Euler(...rot))); g.translate(...at); if (!round) g.computeVertexNormals(); g.deleteAttribute('uv');
    const n = g.attributes.position.count, C = new Float32Array(n * 3), q = new THREE.Color(c); for (let i = 0; i < n; i += 3) { const v = k * (round ? 1 : 0.94 + 0.12 * hash(i, 3)); for (let j = 0; j < 3; j++) C.set([q.r * v, q.g * v, q.b * v], (i + j) * 3); }
    g.setAttribute('color', new THREE.BufferAttribute(C, 3)); return g;
  };
  const cone = (r, h, s) => new THREE.ConeGeometry(r, h, s), cyl = (a, b, h, s) => new THREE.CylinderGeometry(a, b, h, s), ball = (r, d = FINE ? 2 : 1) => new THREE.IcosahedronGeometry(r, d), box = (a, b, c) => new THREE.BoxGeometry(a, b, c);
  const prop = (parts, glows, x, y, z, parent = group) => { const o = new THREE.Group(); o.position.set(x, y, z); if (parts.length) o.add(new THREE.Mesh(mergeGeometries(parts), bodyM)); if (glows.length) o.add(new THREE.Mesh(mergeGeometries(glows), glowM)); parent.add(o); return o; };
  const lamps = [];                              // glowing things that tint the ground: x, z, colour, reach
  const lamp = (x, z, c, r, k = 1) => lamps.push([x, z, new THREE.Color(c), r, k]);

  const kinds = {
    tree: () => { const b = [paint(cyl(0.35, 0.75, 5.2, 6), '#5a4a86', 1, [0, 2.6, 0]), paint(cyl(0.25, 0.4, 3.4, 5), '#5a4a86', 1, [0.5, 6.3, 0], [0, 0, -0.3])], g = [];
      for (let i = 0; i < 4; i++) { const a = i * 1.57; b.push(paint(cone(0.35, 1.8, 4), '#4d3f77', 1, [Math.cos(a) * 0.7, 0.5, Math.sin(a) * 0.7], [Math.sin(a) * 0.7, 0, -Math.cos(a) * 0.7])); }
      for (const [x, y, z, r, c] of [[0.6, 8.6, 0, 3.0, '#2f9a8f'], [-1.6, 7.2, 1.1, 2.1, '#2a7f8c'], [2.5, 7.3, -1.0, 2.2, '#37ad92'], [0.2, 7.0, -2.1, 1.8, '#2a7f8c']]) b.push(paint(ball(r), c, 1, [x, y, z], null, [1, 0.62, 1]));
      for (let i = 0; i < 6; i++) { const a = i * 1.05 + 0.4, r = 1.6 + (i % 3) * 0.6, y = 4.6 + (i % 2) * 0.8; b.push(paint(cyl(0.02, 0.02, 2, 3), '#3c6d86', 1, [Math.cos(a) * r, y + 1.1, Math.sin(a) * r])); g.push(paint(ball(0.2, 0), i % 2 ? '#7dffc8' : '#58d6ff', 1.5, [Math.cos(a) * r, y, Math.sin(a) * r], null, [1, 1.5, 1])); }
      return [b, g]; },
    palm: () => { const b = [paint(cyl(0.2, 0.42, 4.4, 5), '#7a4d86', 1, [0, 2.2, 0], [0, 0, 0.06])], g = [paint(ball(0.42), '#ff8fd8', 1.4, [-0.13, 4.6, 0])];
      for (let i = 0; i < 8; i++) { const a = i * 0.785; const q = cone(0.5, 3.4, 4); q.scale(1, 1, 0.2); q.translate(0, 1.7, 0); q.rotateX(1.25 + (i % 2) * 0.35); q.rotateY(a); b.push(paint(q, i % 2 ? '#a34ba6' : '#c25fa8', 1, [-0.13, 4.5, 0])); } return [b, g]; },
    shroom: () => [[paint(cyl(0.22, 0.42, 3, 7), '#cfc3ea', 1, [0, 1.5, 0]), paint(new THREE.SphereGeometry(1.7, 9, 4, 0, 6.2832, 0, 1.5), '#e8577e', 1, [0, 2.75, 0], null, [1, 0.62, 1])],
      [paint(cone(1.6, 0.35, 9), '#ffb46a', 1.15, [0, 2.8, 0], [Math.PI, 0, 0]), ...[0, 1, 2, 3, 4].map((i) => paint(ball(0.17, 0), '#ffe0a8', 1.4, [Math.cos(i * 1.257) * 1.05, 3.55, Math.sin(i * 1.257) * 1.05]))]],
    fern: () => { const b = []; for (let i = 0; i < 6; i++) { const q = cone(0.16, 1.25, 3); q.translate(0, 0.6, 0); q.rotateX(0.55 + (i % 3) * 0.2); q.rotateY(i * 1.05); b.push(paint(q, i % 2 ? '#2f9f86' : '#3fbf8d')); } return [b, [paint(ball(0.08, 0), '#a8ffd8', 1.4, [0, 0.7, 0])]]; },
    flower: () => [[paint(cyl(0.03, 0.05, 0.7, 4), '#3fae7f', 1, [0, 0.35, 0])], [paint(cone(0.26, 0.3, 6), '#8fd0ff', 1.25, [0, 0.8, 0], [Math.PI, 0, 0]), paint(ball(0.09, 0), '#fff0b0', 1.7, [0, 0.95, 0])]],
    rock: () => [[paint(ball(1, 1), '#6d6aa0', 1, [0, 0.35, 0], [0.4, 0.8, 0], [1.2, 0.8, 1])], []],
  };
  const dummy = new THREE.Object3D(), plants = [];
  const plant = (kind, spots) => { const [b, g] = kinds[kind](); for (const [parts, m] of [[b, bodyM], [g, glowM]]) { if (!parts.length) continue; const I = new THREE.InstancedMesh(mergeGeometries(parts), m, spots.length); spots.forEach(([x, z, s, y], i) => { dummy.position.set(x, y ?? height(x, z) - 0.12 * s, z); dummy.rotation.set(0, hash(x, z) * 6.28, 0); dummy.scale.setScalar(s); dummy.updateMatrix(); I.setMatrixAt(i, dummy.matrix); }); I.frustumCulled = false; I.userData.soft = kind === 'fern' || kind === 'flower'; group.add(I); plants.push(I); if (kind === 'fern' || kind === 'flower') I.userData.small = true; } };
  const taken = [];
  const clear = (x, z, r) => far(x, z, [0, 0]) > 48 + r && far(x, z, HEART) > 19 + r && far(x, z, RUINS) > 17 + r && far(x, z, GROVE) > 26 && far(x, z, LAKE) > 26 + r && (far(x, z, CLIFF) > 44 || r < 1) && far(x, z, CENTRE) < EDGE - 4;
  const scatter = (n, r, s0, s1, extra) => { const o = []; for (let t = 0; t < n * 14 && o.length < n; t++) { const a = rnd() * 6.283, d = Math.sqrt(rnd()) * EDGE, x = CENTRE[0] + Math.cos(a) * d, z = CENTRE[1] + Math.sin(a) * d; if (!clear(x, z, r) || (extra && !extra(x, z)) || (r >= 1 && taken.some((p) => far(x, z, p) < r + p[2]))) continue; if (r >= 1) taken.push([x, z, r]); o.push([x, z, lerp(s0, s1, rnd())]); } return o; };
  // keep walking routes open between the main places
  const nearPath = (x, z, w) => [[[20, 0], HEART], [HEART, LAKE], [HEART, RUINS], [[60, 0], CLIFF], [RUINS, GROVE], [[40, 0], LAKE]].some(([p, q]) => { const dx = q[0] - p[0], dz = q[1] - p[1], t = Math.min(1, Math.max(0, ((x - p[0]) * dx + (z - p[1]) * dz) / (dx * dx + dz * dz))); return Math.hypot(x - p[0] - dx * t + Math.sin(t * 9) * 5, z - p[1] - dz * t) < w; });
  const trees = scatter(230, 4, 0.9, 1.7, (x, z) => !nearPath(x, z, 5)), palms = scatter(110, 3, 0.8, 1.5, (x, z) => !nearPath(x, z, 4)), shrooms = scatter(80, 2.5, 0.6, 1.6, (x, z) => !nearPath(x, z, 3.5)), rocks = scatter(80, 2, 0.6, 2.1, (x, z) => !nearPath(x, z, 3));
  for (let i = 0; i < 12; i++) { const a = i * 0.524 + 0.2, d = 49 + (i % 3) * 3; if (Math.abs(Math.sin(a)) > 0.35 || Math.cos(a) < 0) trees.push([Math.cos(a) * d, Math.sin(a) * d, 1.2]); }
  plant('tree', trees); plant('palm', palms); plant('shroom', shrooms); plant('rock', rocks);
  const few = low ? 0.45 : 1; plant('fern', scatter(900 * few, 0.3, 0.7, 1.7)); plant('flower', scatter(420 * few, 0.3, 0.8, 1.6, (x, z) => nearPath(x, z, 8) || rnd() < 0.3));
  for (const [x, z, s] of trees) { solid(x, height(x, z) - 1, z, 1.1 * s, 7 * s, 1.1 * s); lamp(x, z, '#3fd0c0', 6 * s, 0.35); } for (const [x, z, s] of palms) { solid(x, height(x, z) - 1, z, 0.6 * s, 6 * s, 0.6 * s); lamp(x, z, '#e070d0', 5 * s, 0.3); }
  for (const [x, z, s] of shrooms) { solid(x, height(x, z) - 1, z, 0.6 * s, 4 * s, 0.6 * s); lamp(x, z, '#ff9a5a', 5.5 * s, 0.9); } for (const [x, z, s] of rocks) solid(x, height(x, z) - 1, z, 1.7 * s, 1 + 1 * s, 1.5 * s);

  // ---- bouncy mushrooms
  const bouncers = []; const dirC = [Math.cos(2.3), Math.sin(2.3)];
  const bouncer = (x, z, v) => { const y = height(x, z), o = prop([paint(cyl(0.6, 0.8, 0.5, 8), '#cfc3ea', 1, [0, 0.2, 0]), paint(new THREE.SphereGeometry(1.8, 10, 4, 0, 6.2832, 0, 1.5), '#3f8fff', 1, [0, 0.35, 0], null, [1, 0.45, 1])], [0, 1, 2, 3, 4, 5].map((i) => paint(ball(0.2, 0), '#c8f4ff', 1.5, [Math.cos(i * 1.047) * 1.15, 0.92, Math.sin(i * 1.047) * 1.15])), x, y - 0.05, z); lamp(x, z, '#5aa8ff', 9, 1.6); bouncers.push({ x, z, y, v, o, t: 0 }); };
  bouncer(CLIFF[0] + dirC[0] * 39.5, CLIFF[1] + dirC[1] * 39.5, 17.6); bouncer(CLIFF[0] + dirC[0] * 26, CLIFF[1] + dirC[1] * 26, 17); bouncer(CLIFF[0] + dirC[0] * 40 + 5, CLIFF[1] + dirC[1] * 40 + 4, 17.6);
  bouncer(60, 14, 14); bouncer(150, 40, 14); bouncer(LAKE[0] - 24, LAKE[1] - 12, 13);

  // ---- singing stones
  const stone = (p, c) => { const y = height(p[0], p[1]); const o = prop([paint(cyl(1.5, 1.9, 0.5, 8), '#8d88bd', 1, [0, 0.1, 0]), paint(box(1.0, 3.2, 0.7), '#a9a4d8', 1, [0, 1.8, 0], [0, 0, 0.05]), paint(cone(0.72, 0.9, 4), '#a9a4d8', 1, [-0.08, 3.8, 0], [0, 0.785, 0.05], [1, 1, 0.7])], [], p[0], y, p[1]); solid(p[0], y - 1, p[1], 1.4, 5, 1.2); lamp(p[0], p[1], c, 12, 1.4);
    const m = new THREE.MeshBasicMaterial({ color: c }), run = new THREE.Mesh(mergeGeometries([[0, 2.9], [0.18, 2.3], [-0.18, 1.8], [0.05, 1.2]].map(([x, h]) => box(0.28, 0.28, 0.8).rotateZ(0.785).translate(x, h, 0))), m); o.add(run); return { o, m, c, x: p[0], y, z: p[1] }; };
  const stones = [stone(CLIFF, '#58b8ff'), stone(LAKE, '#5dffb0'), stone(RUINS, '#ff8fd8')];
  const beamM = (c) => new THREE.MeshBasicMaterial({ color: c, transparent: true, opacity: 0.3, blending: THREE.AdditiveBlending, depthWrite: false, side: THREE.DoubleSide, fog: false });
  const beam = (x, y, z, c, r = 0.8) => { const m = new THREE.Mesh(cyl(r, r, 150, 10).translate(0, 75, 0), beamM(c)); m.geometry = new THREE.CylinderGeometry(r, r, 150, 10, 1, true).translate(0, 75, 0); m.position.set(x, y, z); group.add(m); return m; };
  stones.forEach((s) => { s.beam = beam(s.x, s.y + 2, s.z, s.c); });
  // glow seeds around the lake
  const waterM = new THREE.ShaderMaterial({ transparent: true, depthWrite: false, uniforms: { t: wind }, vertexShader: 'varying vec3 w;void main(){vec4 q=modelMatrix*vec4(position,1.);w=q.xyz;gl_Position=projectionMatrix*viewMatrix*q;}',
    fragmentShader: `varying vec3 w;uniform float t;float h(vec2 p){return fract(sin(dot(p,vec2(127.1,311.7)))*43758.5);}float n(vec2 p){vec2 i=floor(p),f=fract(p);f=f*f*(3.-2.*f);return mix(mix(h(i),h(i+vec2(1,0)),f.x),mix(h(i+vec2(0,1)),h(i+vec2(1,1)),f.x),f.y);}
      void main(){vec2 p=w.xz;float a=n(p*.7+vec2(t*.3,t*.18)),b=n(p*1.3-vec2(t*.22,-t*.3));vec3 m=normalize(vec3((a-.5)*.5,1.,(b-.5)*.5)),v=normalize(cameraPosition-w),r=reflect(-v,m);float f=pow(1.-max(dot(v,m),0.),3.);vec3 c=mix(vec3(.02,.26,.32),vec3(.10,.24,.42),f);float k=max(dot(r,normalize(vec3(-.35,.5,-.45))),0.);c+=pow(k,60.)*vec3(1.1,1.,1.2)+pow(k,8.)*vec3(.06,.1,.18);c+=smoothstep(.06,.0,abs(a-b))*vec3(.10,.32,.30)*.6;gl_FragColor=vec4(c,.62+f*.3);
      #include <tonemapping_fragment>
      #include <colorspace_fragment>
      }` });
  const water = new THREE.Mesh(new THREE.CircleGeometry(38, 40).rotateX(-Math.PI / 2), waterM); water.position.set(LAKE[0], WATER, LAKE[1]); group.add(water); lamp(LAKE[0], LAKE[1], '#38e0d0', 34, 0.9);
  const seeds = [0, 1, 2, 3, 4].map((i) => { const a = i * 1.257 + 0.5, d = [24, 17, 30, 20, 27][i], x = LAKE[0] + Math.cos(a) * d, z = LAKE[1] + Math.sin(a) * d, y = Math.max(WATER, height(x, z)) + 0.7; const o = prop([], [paint(ball(0.26, 1), '#c8ff7a', 1.7), paint(cone(0.1, 0.5, 4), '#7dffc8', 1.4, [0, 0.4, 0])], x, y, z); return { o, x, y, z }; });
  for (let i = 0; i < 9; i++) { const a = i * 0.7 + 0.2, d = 13 + (i % 4) * 5, x = LAKE[0] + Math.cos(a) * d, z = LAKE[1] + Math.sin(a) * d; prop([paint(cyl(1.5, 1.4, 0.12, 9), '#2f9a7f')], i % 2 ? [paint(cone(0.35, 0.5, 6), '#ffa8e8', 1.3, [0.4, 0.3, 0])] : [], x, WATER + 0.02, z); }
  // ruins and their four pillars
  const NOTES = [[196, '#ffd166'], [185, '#58b8ff'], [233, '#ff7a8a'], [175, '#7dffb0']], ry = height(...RUINS);
  const pillars = [2, 0, 3, 1].map((n, i) => { const a = i * 1.571 + 0.785, x = RUINS[0] + Math.cos(a) * 6.5, z = RUINS[1] + Math.sin(a) * 6.5, o = prop([paint(cyl(0.65, 0.8, 2.1, 6), '#8d88bd', 1, [0, 1, 0]), paint(cyl(0.95, 0.95, 0.25, 6), '#a9a4d8', 1, [0, 2.1, 0])], [], x, ry, z), m = new THREE.MeshBasicMaterial({ color: NOTES[n][1] }), orb = new THREE.Mesh(ball(0.42), m); orb.position.y = 2.75; o.add(orb); solid(x, ry - 1, z, 1.4, 3.3, 1.4); return { n, x, z, m, lit: 0, c: new THREE.Color(NOTES[n][1]) }; });
  for (let i = 0; i < 11; i++) { const a = i * 0.571 + 0.1, x = RUINS[0] + Math.cos(a) * 13.5, z = RUINS[1] + Math.sin(a) * 13.5, h = 1.2 + hash(i, 5) * 4; prop([paint(box(1.5, h, 1.2), '#7d78ac', 1, [0, h / 2, 0], [0, -a, hash(i, 9) * 0.16])], [], x, ry - 0.2, z); solid(x, ry - 1, z, 1.5, h + 1, 1.5); }
  for (let i = 0; i < 3; i++) prop([paint(box(6.5 - i, 0.7, 1.4), '#8d88bd', 1, [0, 0.3, 0])], [], RUINS[0] - 14 - i, ry - 0.1, RUINS[1] + 6 + i * 3).rotation.y = i;
  lamp(RUINS[0], RUINS[1], '#ff9ad8', 15, 0.7);
  // ---- the Heart Tree
  const hy = height(...HEART), heart = new THREE.Group(); heart.position.set(HEART[0], hy, HEART[1]); group.add(heart); solid(HEART[0], hy - 1, HEART[1], 6.6, 30, 6.6);
  { const b = [paint(cyl(2.4, 4.4, 17, 9), '#8a78b8', 1, [0, 8, 0]), paint(cyl(1.6, 2.5, 9, 8), '#8a78b8', 1, [0.8, 20, 0], [0, 0, -0.14])];
    for (let i = 0; i < 9; i++) { const a = i * 0.698; b.push(paint(cone(1.3, 9, 5), '#7868a8', 1, [Math.cos(a) * 4.8, 0.7, Math.sin(a) * 4.8], [Math.sin(a) * 1.15, 0, -Math.cos(a) * 1.15])); }
    for (let i = 0; i < 6; i++) { const a = i * 1.047 + 0.3; b.push(paint(cyl(0.4, 1.1, 11, 6), '#8a78b8', 1, [Math.cos(a) * 5, 18 + (i % 2) * 3, Math.sin(a) * 5], [Math.sin(a) * 0.95, 0, -Math.cos(a) * 0.95])); }
    heart.add(new THREE.Mesh(mergeGeometries(b), bodyM)); }
  const leafM = new THREE.MeshLambertMaterial({ vertexColors: true, flatShading: true, emissive: '#ffb0e0', emissiveIntensity: 0 }), leaf = []; for (let i = 0; i < 15; i++) { const a = i * 2.4, r = 3 + (i % 5) * 2.1; leaf.push(paint(ball(3.3 + (i % 3) * 0.9), ['#4fa8b8', '#6f7fd0', '#58c0a8'][i % 3], 1, [Math.cos(a) * r, 23 + (i % 4) * 1.9, Math.sin(a) * r], null, [1, 0.6, 1])); } heart.add(new THREE.Mesh(mergeGeometries(leaf), leafM));
  const heartM = new THREE.MeshBasicMaterial({ color: '#ffcf7a' }), core = new THREE.Mesh(ball(1.0), heartM); core.position.set(-3.9, 2.6, 0); core.scale.set(0.6, 1.3, 1); heart.add(core);
  const podM = new THREE.MeshBasicMaterial({ color: '#ffd8a0' }), pods = []; for (let i = 0; i < 34; i++) { const a = i * 2.4, r = 3 + (i % 8) * 1.25; pods.push(ball(0.3, 0).translate(Math.cos(a) * r, 13 + (i % 7) * 1.1, Math.sin(a) * r)); } const podsO = new THREE.Mesh(mergeGeometries(pods), podM); heart.add(podsO);
  lamp(HEART[0], HEART[1], '#ffb868', 30, 1.1); const heartBeam = beam(HEART[0], hy + 24, HEART[1], '#ffd890', 2.2);

  // ---- Moss, the gardener robot
  const moss = prop([paint(ball(0.62, 1), '#8fae8a', 1, [0, 0.95, 0], null, [1, 0.95, 0.9]), paint(cyl(0.66, 0.66, 0.16, 10), '#ff9d5c', 1, [0, 0.8, 0]), paint(box(0.24, 0.34, 0.3), '#5c6a7a', 1, [-0.28, 0.17, 0]), paint(box(0.24, 0.34, 0.3), '#5c6a7a', 1, [0.28, 0.17, 0]), paint(ball(0.35, 0), '#4fbf6a', 1, [0.1, 1.5, 0.1], null, [1.2, 0.4, 1]), paint(cone(0.12, 0.6, 4), '#6fe08a', 1, [0.02, 1.85, 0], [0, 0, 0.2]), paint(cyl(0.06, 0.06, 0.7, 5), '#5c6a7a', 1, [0.72, 0.8, -0.1], [0.5, 0, 0.3]), paint(cyl(0.06, 0.06, 0.7, 5), '#5c6a7a', 1, [-0.72, 0.8, -0.1], [0.5, 0, -0.3])], [paint(ball(0.12), '#c8fbff', 1.7, [-0.2, 1.1, -0.52]), paint(ball(0.12), '#c8fbff', 1.7, [0.2, 1.1, -0.52])], 29, GROUND, -7); solid(29, GROUND, -7, 1, 1.8, 1); lamp(29, -7, '#ffd8a0', 9, 1.2);
  prop([paint(box(2.6, 0.16, 1.2), '#a8794f', 1, [0, 0.9, 0]), paint(box(0.2, 0.9, 1), '#7a5a48', 1, [-1.1, 0.45, 0]), paint(box(0.2, 0.9, 1), '#7a5a48', 1, [1.1, 0.45, 0]), paint(cyl(0.2, 0.15, 0.35, 7), '#d0714f', 1, [-0.7, 1.15, 0]), paint(cyl(0.2, 0.15, 0.35, 7), '#d0714f', 1, [0.1, 1.15, 0.1]), paint(cone(3, 2.2, 4), '#e8a04f', 1, [0, 3.7, 0], [0, 0.785, 0]), ...[[-1.9, -1.9], [1.9, -1.9], [-1.9, 1.9], [1.9, 1.9]].map(([x, z]) => paint(cyl(0.07, 0.07, 2.8, 5), '#7a5a48', 1, [x, 1.4, z]))], [paint(ball(0.2), '#ffe0a0', 1.8, [0, 2.6, 0]), paint(cone(0.15, 0.4, 5), '#8fd0ff', 1.3, [-0.7, 1.5, 0]), paint(cone(0.15, 0.4, 5), '#ff9ad8', 1.3, [0.1, 1.5, 0.1])], 33, GROUND, -9); solid(33, GROUND, -9, 2.6, 1, 1.2);
  // ---- lift beam under the ship, and its landing legs
  const lift = new THREE.Mesh(new THREE.CylinderGeometry(1.4, 1.9, 8, 16, 1, true).translate(0, 4, 0), beamM('#8fe3ff')); lift.position.set(LIFT[0], GROUND, LIFT[1]); lift.material.fog = true; group.add(lift);
  const liftParts = [paint(cyl(2, 2.2, 0.14, 16), '#6d6a92', 1, [0, 0.05, 0])]; const liftO = prop(liftParts, [paint(new THREE.TorusGeometry(1.8, 0.07, 5, 24).rotateX(Math.PI / 2), '#8fe3ff', 1.6, [0, 0.16, 0])], LIFT[0], GROUND, LIFT[1]); lamp(LIFT[0], LIFT[1], '#8fe3ff', 11, 1.6);
  for (const [x, z] of [[-7, -20], [7, -20], [-9, 24], [9, 24]]) { const o = prop([paint(cyl(0.5, 0.7, 6, 7), '#6d6a92', 1, [0, 3, 0]), paint(cyl(1.8, 2.1, 0.4, 9), '#37345a', 1, [0, 0.2, 0])], [], x, GROUND, z); solid(x, GROUND, z, 1.5, 5, 1.5); liftO.userData.legs = o; }
  solid(0, GROUND + 3.4, -4, 24, 14, 100); for (const p of PARTS) solid(...p);

  // ---- the hidden grove: an escape pod that should not be here
  const gy = height(...GROVE); prop([paint(new THREE.CapsuleGeometry(1.5, 2.6, 3, 9), '#e6e4f2', 1, [0, 0.9, 0], [1.25, 0.5, 0.2]), paint(cyl(1.56, 1.56, 0.5, 9), '#ff6f52', 1, [0.1, 0.9, 0.1], [1.25, 0.5, 0.2]), paint(box(1.3, 1.9, 0.15), '#5f6390', 1, [1.5, 0.7, 1.5], [0.5, 0.7, 0.3]), ...[0, 1, 2, 3].map((i) => paint(ball(0.5, 0), '#4fae7a', 1, [Math.cos(i * 1.6) * 1.8, 0.1, Math.sin(i * 1.6) * 1.8], null, [1.4, 0.5, 1]))], [paint(box(0.4, 0.4, 0.1), '#c03bff', 2, [-1.25, 1.5, 0.95], [0, -0.8, 0.78])], GROVE[0], gy, GROVE[1]); solid(GROVE[0], gy - 1, GROVE[1], 3, 3, 3); lamp(GROVE[0], GROVE[1], '#c878ff', 16, 1.8);
  for (let i = 0; i < 7; i++) { const a = i * 0.9 + 1.3; prop([], [paint(cone(0.2, 0.9, 4), '#d79aff', 1.3, [0, 0.4, 0])], GROVE[0] + Math.cos(a) * 7.5, gy, GROVE[1] + Math.sin(a) * 7.5); }
  // ---- the tree that walks when nobody looks
  const WALK = [[104, 24], [122, 36], [141, 47], [160, 52], [176, 55], [189, 62], [188.5, 73]];
  const walker = prop([paint(cyl(0.4, 0.7, 3, 6), '#7a68a8', 1, [0, 1.6, 0]), paint(ball(1.5), '#8f6fe0', 1, [0, 3.7, 0], null, [1, 0.75, 1]), paint(ball(0.9), '#a98bf0', 1, [0.9, 3.2, 0.3], null, [1, 0.7, 1]), ...[0, 1, 2, 3, 4].map((i) => paint(cone(0.2, 1.2, 4), '#6a5898', 1, [Math.cos(i * 1.257) * 0.6, 0.35, Math.sin(i * 1.257) * 0.6], [Math.sin(i * 1.257) * 0.9, 0, -Math.cos(i * 1.257) * 0.9]))], [paint(ball(0.12), '#fff3a8', 1.7, [-0.2, 2.1, -0.52]), paint(ball(0.12), '#fff3a8', 1.7, [0.2, 2.1, -0.52])], WALK[0][0], height(...WALK[0]), WALK[0][1]);

  let turf;
  // ---- ground, coloured by height, moonlight and every glowing thing nearby
  { const pic = new Uint8Array(NX * NZ * 4), P = [], C = [], v = (i, j) => [X0 + i * CELL, H[j * NX + i], Z0 + j * CELL], n = new THREE.Vector3(), e1 = new THREE.Vector3(), e2 = new THREE.Vector3(), moon = new THREE.Vector3(-0.35, 0.8, -0.45).normalize();
    const grass = new THREE.Color('#2c6f74'), moss2 = new THREE.Color('#3a5c94'), cliff = new THREE.Color('#6a5f9c'), sand = new THREE.Color('#6d8fae'), path = new THREE.Color('#6f6fae'), q = new THREE.Color();
    for (let j = 0; j < NZ - 1; j++) for (let i = 0; i < NX - 1; i++) for (const t of [[[i, j], [i, j + 1], [i + 1, j]], [[i + 1, j], [i, j + 1], [i + 1, j + 1]]]) {
      const [a, b, c] = t.map((p) => v(...p)); n.crossVectors(e1.set(b[0] - a[0], b[1] - a[1], b[2] - a[2]), e2.set(c[0] - a[0], c[1] - a[1], c[2] - a[2])).normalize(); const x = (a[0] + b[0] + c[0]) / 3, y = (a[1] + b[1] + c[1]) / 3, z = (a[2] + b[2] + c[2]) / 3;
      q.copy(grass).lerp(moss2, noise(x / 11, z / 11)); if (y < WATER + 0.6) q.copy(sand); else if (nearPath(x, z, 3)) q.lerp(path, 0.55); if (n.y < 0.72) q.copy(cliff); const l = (0.42 + 0.75 * Math.max(0, n.dot(moon))) * (0.9 + hash(i, j) * 0.2);
      let r = q.r * l, g = q.g * l, bl = q.b * l; for (const [lx, lz, lc, reach, k] of lamps) { const d = Math.abs(lx - x) > reach || Math.abs(lz - z) > reach ? 9e9 : Math.hypot(lx - x, lz - z); if (d < reach) { const f = (1 - d / reach) ** 2 * k * 0.55; r += lc.r * f * (0.35 + q.r); g += lc.g * f * (0.35 + q.g); bl += lc.b * f * (0.35 + q.b); } }
      if (t[0][0] === i) { const o = (j * NX + i) * 4; [r, g, bl].forEach((e, k) => { pic[o + k] = Math.min(255, Math.sqrt(e) * 255); }); pic[o + 3] = n.y < 0.8 || y < WATER + 0.7 || Math.hypot(x, z) < 21 || far(x, z, LIFT) < 5 ? 0 : 255 * (nearPath(x, z, 3) || far(x, z, RUINS) < 13 ? 0.12 : 0.95); }
      P.push(...a, ...b, ...c); for (let k = 0; k < 3; k++) C.push(r, g, bl); }
    const G = new THREE.BufferGeometry(); G.setAttribute('position', new THREE.Float32BufferAttribute(P, 3)); G.setAttribute('color', new THREE.Float32BufferAttribute(C, 3)); const w = (NX - 1) * CELL, d = (NZ - 1) * CELL, shades = [...trees.map(([x, z, s]) => [x, z, 5 * s, 0.7]), ...palms.map(([x, z, s]) => [x, z, 3.2 * s]), ...shrooms.map(([x, z, s]) => [x, z, 2.4 * s, 0.5]), ...rocks.map(([x, z, s]) => [x, z, 2 * s]), [...HEART, 22, 0.75]]; group.add(new THREE.Mesh(G, groundMaterial('grass', shadeMap(low, shades, X0, Z0, w, d), X0, Z0, w, d))); G.computeVertexNormals(); group.add(catcher(G)); turf = makeGrass('grass', low, H, pic, NX, NZ, X0, Z0, CELL); group.add(turf); }

  // ---- sky and fireflies
  const skyM = new THREE.ShaderMaterial({ side: THREE.BackSide, depthWrite: false, fog: false, uniforms: { t: { value: 0 }, wake: { value: 0 } }, vertexShader: 'varying vec3 d;void main(){d=position;vec4 p=projectionMatrix*mat4(mat3(viewMatrix))*vec4(position,1.);gl_Position=p.xyww;}',
    fragmentShader: `varying vec3 d;uniform float t,wake;float h(vec3 p){return fract(sin(dot(p,vec3(12.9,78.2,37.7)))*43758.5);}
      void main(){vec3 v=normalize(d);float y=max(v.y,0.);vec3 c=mix(vec3(.075,.17,.30),vec3(.035,.03,.11),smoothstep(0.,.55,y));
      float a=sin(v.x*5.+sin(v.z*4.+t*.1)*1.5+t*.07);float b=smoothstep(.55,1.,a)*smoothstep(.08,.3,y)*(1.-smoothstep(.4,.8,y));c+=b*mix(vec3(.05,.42,.32),vec3(.5,.16,.45),.5+.5*sin(v.z*3.+t*.05))*(.55+wake*.8);
      vec3 m=normalize(vec3(-.35,.5,-.45));float k=dot(v,m);c+=smoothstep(.9905,.992,k)*vec3(.95,.9,1.)*(.8+.2*h(floor(v*40.)));c+=pow(max(k,0.),40.)*vec3(.16,.16,.3);
      vec3 g=floor(v*190.);float s=step(.9975,h(g))*smoothstep(.05,.3,y);c+=s*vec3(.8,.85,1.)*.8;gl_FragColor=vec4(c,1.);
      #include <tonemapping_fragment>
      #include <colorspace_fragment>
      }` });
  const sky = new THREE.Mesh(new THREE.SphereGeometry(500, 24, 14), skyM); sky.frustumCulled = false; sky.renderOrder = -10; group.add(sky);
  const N = low ? 160 : 380, fp = new Float32Array(N * 3); for (let i = 0; i < N * 3; i++) fp[i] = rnd(); const fg = new THREE.BufferGeometry(); fg.setAttribute('position', new THREE.BufferAttribute(fp, 3));
  const flyM = new THREE.ShaderMaterial({ transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, uniforms: { t: { value: 0 }, c: { value: new THREE.Vector3() }, k: { value: 1 } }, vertexShader: 'uniform float t,k;uniform vec3 c;varying float a;void main(){vec3 s=vec3(56.,9.,56.);vec3 p=position*s+vec3(sin(t*.6+position.y*40.),sin(t*.9+position.x*50.)*.6,cos(t*.5+position.z*44.));p=mod(p-c+s*.5,s)-s*.5+c;a=.5+.5*sin(t*2.+position.x*90.);vec4 q=viewMatrix*vec4(p,1.);gl_Position=projectionMatrix*q;gl_PointSize=k*46./max(1.,-q.z);}',
    fragmentShader: 'varying float a;void main(){float d=length(gl_PointCoord-.5)*2.;gl_FragColor=vec4(vec3(.85,1.,.5)*smoothstep(1.,0.,d)*a,1.);}' }); const flies = new THREE.Points(fg, flyM); flies.frustumCulled = false; group.add(flies);
  // floating jelly-moths
  const mothM = new THREE.MeshBasicMaterial({ color: '#9fe8ff', transparent: true, opacity: 0.75, side: THREE.DoubleSide }), moths = []; for (let i = 0; i < 9; i++) { const o = new THREE.Group(); o.add(new THREE.Mesh(ball(0.22), mothM)); o.w = [-1, 1].map((s) => { const m = new THREE.Mesh(new THREE.CircleGeometry(0.7, 5, 0, Math.PI).scale(s, 0.6, 1).rotateX(-1.57), mothM); o.add(m); return m; }); o.c = [60 + rnd() * 110, -60 + rnd() * 120, 12 + rnd() * 16, rnd() * 6]; group.add(o); moths.push(o); }

  let glow = 0.75;
  return {
    group, height, solids, bouncers, bodyM, glowM, keep: [[...HEART, 22], [...LAKE, 32], [...RUINS, 21], [...GROVE, 27], [...CLIFF, 42], [29, -7, 10], ...WALK.map((p) => [...p, 5])], sites: [['The Heart Tree', ...HEART, 22], ['Singing Cliffs', ...CLIFF, 47], ['Glass Lagoon', ...LAKE, 33], ['Old Ruins', ...RUINS, 21]], WALK, walker, stones, seeds, pillars, NOTES, moss, HEART, hy, GROVE, gy, RUINS, WATER, LAKE,
    inBounds: (x, z) => far(x, z, CENTRE) < EDGE + 6,
    region: (x, z) => (far(x, z, GROVE) < 13 ? 'The place that is not on the map' : far(x, z, HEART) < 32 ? 'The Heart Tree' : far(x, z, CLIFF) < 46 ? 'Singing Cliffs' : far(x, z, LAKE) < 42 ? 'Glass Lagoon' : far(x, z, RUINS) < 26 ? 'Old Ruins' : far(x, z, [0, 0]) < 50 ? 'Landing Site' : 'Verdant Hollow'),
    placeWalker(i) { const [x, z] = WALK[i]; walker.position.set(x, height(x, z) - 0.05, z); },
    update(dt, T, has, eye, outside, px, P) {
      turf.visible = outside; turf.update(P, ['#16324f', 0.0135]);
      skyM.uniforms.t.value = flyM.uniforms.t.value = T; skyM.uniforms.wake.value += ((has('v.heart') ? 1 : 0) - skyM.uniforms.wake.value) * dt; flyM.uniforms.c.value.copy(eye); flyM.uniforms.k.value = px; flies.visible = outside; sky.position.copy(eye);
      plants.forEach((p) => { if (p.userData.small) p.visible = outside; });
      glow += ((has('v.heart') ? 1.25 : 0.75) - glow) * Math.min(1, dt * 0.8); glowM.color.setScalar(glow + Math.sin(T * 1.3) * 0.06);
      stones.forEach((s, i) => { const on = has('v.s' + i), p = 0.7 + Math.sin(T * 2 + i) * 0.3; s.m.color.set(on ? '#ffd890' : s.c).multiplyScalar(on ? 1.7 : 0.4 + p * 0.5); s.beam.visible = has('v.talk') || on; s.beam.material.color.set(on ? '#ffd890' : s.c); s.beam.material.opacity = on ? 0.13 : 0.2 + p * 0.12; });
      const ready = [0, 1, 2].every((i) => has('v.s' + i)), woke = has('v.heart'), hb = 0.5 + 0.5 * Math.sin(T * (ready ? 2.6 : 1)); heartM.color.set('#ffb860').multiplyScalar(woke ? 2 : ready ? 0.8 + hb : 0.28 + hb * 0.12); podM.color.set('#ffd8a0').multiplyScalar(woke ? 1.8 : 0.35); leafM.emissiveIntensity += ((woke ? 0.4 : 0) - leafM.emissiveIntensity) * dt; heartBeam.visible = ready; heartBeam.material.opacity = woke ? 0.16 : 0.2 + hb * 0.2;
      seeds.forEach((s, i) => { s.o.visible = !has('v.g' + i); s.o.position.y = s.y + Math.sin(T * 2 + i) * 0.15; s.o.rotation.y = T; });
      pillars.forEach((p) => { p.lit = Math.max(0, p.lit - dt * 1.4); p.m.color.copy(p.c).multiplyScalar(has('v.s2') ? 1.3 : 0.35 + p.lit * 1.9); });
      bouncers.forEach((b) => { b.t = Math.max(0, b.t - dt * 2.2); const k = Math.sin(b.t * 14) * b.t * 0.35; b.o.scale.set(1 + k * 0.4, 1 - k, 1 + k * 0.4); });
      moths.forEach((o, i) => { const a = T * 0.12 + o.c[3], x = o.c[0] + Math.cos(a) * o.c[2], z = o.c[1] + Math.sin(a) * o.c[2]; o.position.set(x, height(x, z) + 5 + Math.sin(T * 0.7 + i) * 1.4, z); o.rotation.y = -a; o.w.forEach((w, k) => { w.rotation.z = (k ? 1 : -1) * Math.sin(T * 4 + i) * 0.7; }); });
      moss.position.y = GROUND + Math.abs(Math.sin(T * 1.6)) * 0.05; moss.rotation.y = Math.atan2(-(eye.x - 29), -(eye.z + 7)); lift.material.opacity = 0.22 + Math.sin(T * 3) * 0.06;
    },
  };
}
