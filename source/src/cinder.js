// Cinder Reach: lava rivers, moving platforms, steam vents and an old mine. Its flags start with "c."
import * as THREE from 'three';
import { makeLand, GROUND, CENTRE, lerp, sm, noise, far, mesa, paint, cone, cyl, ball, box, hash } from './land.js';

const DRILL = [125, 0], MESA = [105, -98], LAKE = [92, 95], MINE = [196, -42], VAULT = [208, 78], LAVA = GROUND - 1.7, YARD = [172, -42];
const FOG = ['#4a2030', 0.0105];
const riverX = (z) => 66 + Math.sin(z / 31) * 9;
const LAMPS = [[37, -48], [150, 48], [158, -78], [60, 60]], ways = [[[20, 0], DRILL], [DRILL, LAKE], [DRILL, YARD], [[80, 0], MESA], [YARD, VAULT], [DRILL, VAULT]];
const nearWay = (x, z, w) => ways.some(([p, q]) => { const dx = q[0] - p[0], dz = q[1] - p[1], t = Math.min(1, Math.max(0, ((x - p[0]) * dx + (z - p[1]) * dz) / (dx * dx + dz * dz))); return Math.hypot(x - p[0] - dx * t, z - p[1] - dz * t) < w; });

function shape(x, z) {
  let h = GROUND + 1.2 + (noise(x / 30 + 4, z / 30) - 0.4) * 8 + (noise(x / 11, z / 11 + 7) - 0.5) * 2.2;
  const flat = (p, r0, r1, y) => { h = lerp(y, h, sm(r0, r1, far(x, z, p))); };
  flat(DRILL, 30, 44, GROUND + 1); flat(LAKE, 36, 48, GROUND + 1); flat(YARD, 16, 30, GROUND + 2); flat(MINE, 26, 40, GROUND + 2);
  const r = Math.abs(x - riverX(z)); h = lerp(LAVA - 2.5, Math.max(h, LAVA + 1), sm(4, 10, r));
  const m = far(x, z, DRILL); if (m < 30) h = m < 12 ? GROUND + 2 : m < 15 ? lerp(GROUND + 2, LAVA - 2.5, (m - 12) / 3) : m < 24 ? LAVA - 2.5 : lerp(LAVA - 2.5, GROUND + 1, (m - 24) / 5);
  const l = far(x, z, LAKE); if (l < 36) h = l < 5 ? GROUND + 1 : l < 9 ? lerp(GROUND + 1, LAVA - 2.5, (l - 5) / 4) : l < 29 ? LAVA - 2.5 : lerp(LAVA - 2.5, GROUND + 1, (l - 29) / 6);
  h = mesa(x, z, MESA, h);
  const g = far(x, z, VAULT); if (g < 26) { h = lerp(GROUND + 1, h, sm(20, 26, g)); if (g > 9.5) h += 13 * sm(9.5, 13, g) * (1 - sm(18, 24, g)); if (z < VAULT[1] && g > 6) h = lerp(Math.min(h, GROUND + 1.2), h, sm(4.2, 6.5, Math.abs(x - VAULT[0]))); }
  return h;
}

export function makeCinder(low) {
  const L = makeLand({ low, seed: 4242, shape, metal: '#7a5a52', style: 'ash', edge: '#ff9a6a', fog: FOG, clear: (x, z, r) => far(x, z, DRILL) > 31 + r && far(x, z, LAKE) > 37 + r && far(x, z, MINE) > 27 + r && far(x, z, YARD) > 15 + r && far(x, z, VAULT) > 25 && (far(x, z, MESA) > 43 || r < 1) && Math.abs(x - riverX(z)) > 11 + r && far(x, z, CENTRE) < 168 });
  const { group, height, solid, prop, lamp, glow, beam, plant, scatter, bouncer, base } = L, ROCK = '#6b4a56', DARK = '#4a3444', IRON = '#8a7f92', RUST = '#b0603f';

  // ---- rocks, crystals and burnt trees
  const spire = [[paint(cone(1.1, 5.5, 5), ROCK, 1, [0, 2.4, 0], [0.06, 0, 0.08]), paint(cone(0.7, 3, 5), DARK, 1, [1.1, 1.2, 0.4], [0, 0, -0.2]), paint(cone(0.6, 2.2, 5), DARK, 1, [-0.9, 0.9, -0.5], [0.1, 0, 0.25])], []];
  const crystal = [[paint(ball(0.7, 0), DARK, 1, [0, 0.1, 0], null, [1.4, 0.6, 1.2])], [paint(cone(0.28, 1.7, 5), '#ff9a4a', 1.4, [0, 0.9, 0], [0, 0, 0.1]), paint(cone(0.2, 1.1, 5), '#ffd06a', 1.4, [0.4, 0.6, 0.1], [0, 0, -0.4]), paint(cone(0.18, 0.9, 5), '#ff6a4a', 1.4, [-0.35, 0.5, -0.1], [0.2, 0, 0.5])]];
  const snag = [[paint(cyl(0.16, 0.42, 4, 5), '#3d2c3c', 1, [0, 2, 0], [0, 0, 0.08]), paint(cyl(0.06, 0.16, 2, 4), '#3d2c3c', 1, [0.75, 3.6, 0], [0, 0, -0.9]), paint(cyl(0.05, 0.13, 1.7, 4), '#3d2c3c', 1, [-0.75, 3, 0.2], [0.2, 0, 1])], [0, 1, 2, 3, 4].map((i) => paint(ball(0.11, 0), '#ff8a3a', 1.7, [Math.cos(i * 1.3) * 1.2, 3.1 + (i % 3) * 0.5, Math.sin(i * 1.3) * 0.5]))];
  const spires = scatter(150, 3.4, 0.7, 2.1, (x, z) => !nearWay(x, z, 5)), snags = scatter(90, 2.4, 0.8, 1.5, (x, z) => !nearWay(x, z, 4)), gems = scatter(130, 1.4, 0.7, 1.7, (x, z) => !nearWay(x, z, 3));
  for (let i = 0; i < 12; i++) { const a = i * 0.524 + 0.2, d = 50 + (i % 3) * 2; if (Math.abs(Math.sin(a)) > 0.4 || Math.cos(a) < 0) spires.push([Math.cos(a) * d, Math.sin(a) * d, 1.5]); }
  plant(spire, spires, false, 1.8); plant(snag, snags, false, 1); plant(crystal, gems, false, 0.8);
  plant([[paint(ball(0.35, 0), ROCK, 1, [0, 0.08, 0], null, [1.3, 0.7, 1])], []], scatter(low ? 260 : 650, 0.3, 0.5, 1.6), true);
  for (const [x, z, s] of spires) solid(x, height(x, z) - 1, z, 1.5 * s, 5 * s, 1.5 * s); for (const [x, z, s] of snags) { solid(x, height(x, z) - 1, z, 0.6 * s, 5 * s, 0.6 * s); lamp(x, z, '#ff8a3a', 5 * s, 0.4); } for (const [x, z, s] of gems) { solid(x, height(x, z) - 1, z, 0.9 * s, 1.8 * s, 0.9 * s); lamp(x, z, '#ff9a4a', 6 * s, 1); }

  // ---- lava, which glows and slowly moves
  const lavaM = new THREE.ShaderMaterial({ fog: false, uniforms: { t: { value: 0 }, calm: { value: 0 } }, vertexShader: 'varying vec3 w;varying float d;void main(){w=position;vec4 q=modelViewMatrix*vec4(position,1.);d=-q.z;gl_Position=projectionMatrix*q;}',
    fragmentShader: `varying vec3 w;varying float d;uniform float t,calm;float h(vec2 p){return fract(sin(dot(p,vec2(127.1,311.7)))*43758.5);}float n(vec2 p){vec2 i=floor(p),f=fract(p);f=f*f*(3.-2.*f);return mix(mix(h(i),h(i+vec2(1,0)),f.x),mix(h(i+vec2(0,1)),h(i+vec2(1,1)),f.x),f.y);}
      void main(){vec2 p=w.xz*.22;float a=n(p+vec2(t*.05,t*.09)),b=n(p*2.3-vec2(t*.07,0.)+a*2.);float k=abs(a*.6+b*.4-.5)*2.;vec3 c=mix(vec3(1.7,.62,.12),vec3(.62,.07,.05),smoothstep(.02,.34,k));c=mix(c,vec3(.16,.04,.07),smoothstep(.34,.62,k)*(.75+.2*calm));
      c=mix(c,vec3(.13,.035,.055),1.-exp(-d*d*.000045));gl_FragColor=vec4(c,1.);
      #include <tonemapping_fragment>
      #include <colorspace_fragment>
      }` });
  const lava = new THREE.Mesh(new THREE.PlaneGeometry(380, 380).rotateX(-Math.PI / 2).translate(100, LAVA, 0), lavaM); lava.frustumCulled = false; group.add(lava);
  for (let z = -165; z <= 165; z += 9) lamp(riverX(z), z, '#ff6a2a', 19, 1.05); for (let i = 0; i < 10; i++) { const a = i * 0.628; lamp(DRILL[0] + Math.cos(a) * 20, DRILL[1] + Math.sin(a) * 20, '#ff6a2a', 14, 0.9); lamp(LAKE[0] + Math.cos(a) * 26, LAKE[1] + Math.sin(a) * 26, '#ff6a2a', 17, 0.9); }

  // ---- bridges over the river, wide and safe
  const slab = (x, z, w, d, top, c = ROCK, h = 1) => { prop([paint(box(w, h, d), c, 1, [0, -h / 2, 0]), paint(box(w * 0.7, h, d * 0.7), DARK, 1, [0, -h * 1.2, 0])], [], x, top, z); return solid(x, top - h, z, w, h, d); };
  for (const z of [0, 142, -70]) { const x = riverX(z); for (let i = -4; i <= 4; i++) slab(x + i * 3, z, 3.05, 5, GROUND + 0.75 - i * i * 0.02 + 0.3, i % 2 ? ROCK : '#75525e'); for (const s of [-1, 1]) for (const e of [-13, 13]) { prop([paint(cyl(0.12, 0.16, 2.6, 5), IRON, 1, [0, 1.3, 0])], [paint(ball(0.24, 0), '#ffc46a', 1.7, [0, 2.7, 0])], x + e, height(x + e, z + s * 3), z + s * 3); lamp(x + e, z + s * 3, '#ffc46a', 7, 0.9); } }

  // ---- moving platforms. They follow the clock, so everyone sees them in about the same place.
  const movers = [], mover = (w, d, path) => { const o = prop([paint(box(w, 0.5, d), IRON, 1, [0, -0.25, 0]), paint(box(w * 0.6, 0.5, d * 0.6), '#5a5268', 1, [0, -0.65, 0])], [paint(box(w + 0.06, 0.1, d + 0.06), '#ffb04a', 1.3, [0, -0.12, 0])], 0, 0, 0), c = solid(0, -50, 0, w, 0.5, d); const m = { o, c, path, w, d, x: 0, y: 0, z: 0, dx: 0, dy: 0, dz: 0 }; movers.push(m); return m; };
  const put = (m, x, y, z) => { m.dx = x - m.x; m.dy = y - m.y; m.dz = z - m.z; m.x = x; m.y = y; m.z = z; m.o.position.set(x, y, z); Object.assign(m.c, { x0: x - m.w / 2, x1: x + m.w / 2, z0: z - m.d / 2, z1: z + m.d / 2, y0: y - 0.5, y1: y }); };
  // stepping route across the lava lake: solid rock, sliding raft, solid rock, sliding raft, island
  const dir = [Math.cos(-0.9), Math.sin(-0.9)], L2 = (d, s = 0) => [LAKE[0] + dir[0] * d - dir[1] * s, LAKE[1] + dir[1] * d + dir[0] * s], TOP = GROUND + 0.7;
  for (const d of [33.4, 30, 26.5, 17.3, 7.7, 4.6]) { const [x, z] = L2(d); slab(x, z, 3.6, 3.6, TOP, '#75525e', 3); }
  mover(4.2, 4.2, (T) => { const [x, z] = L2(21.9, Math.sin(T * 0.7) * 3.8); return [x, TOP, z]; });
  mover(4.2, 4.2, (T) => { const [x, z] = L2(12.4, Math.sin(T * 0.8 + 1.5) * 3.8); return [x, TOP, z]; });
  // ---- valves
  const valve = (p, c) => { const y = height(p[0], p[1]), o = prop([paint(cyl(1.3, 1.6, 0.5, 8), '#5a5268', 1, [0, 0.1, 0]), paint(cyl(0.45, 0.55, 2, 8), IRON, 1, [0, 1, 0]), paint(cyl(0.7, 0.7, 0.2, 8), RUST, 1, [0, 1.6, 0])], [], p[0], y, p[1]); solid(p[0], y - 1, p[1], 1.3, 3.4, 1.3); lamp(p[0], p[1], c, 11, 1.3); const wheel = glow(new THREE.TorusGeometry(0.75, 0.12, 6, 12).rotateX(Math.PI / 2), c, p[0], y + 2.15, p[1]); return { x: p[0], y, z: p[1], c, wheel, beam: beam(p[0], y + 2, p[1], c), spin: 0 }; };
  const valves = [valve(LAKE, '#ff5f8a'), valve(MESA, '#ffd04a'), valve([MINE[0] + 17, MINE[1]], '#5fd0ff')];

  // ---- steam vents up the mesa. They blow in turns; wait on one for a ride.
  const steamM = new THREE.MeshBasicMaterial({ color: '#ffe6d8', transparent: true, opacity: 0.3, depthWrite: false, side: THREE.DoubleSide });
  const vent = (x, z, v, at) => { const y = height(x, z), o = prop([paint(cyl(1.5, 2.1, 0.5, 9), DARK, 1, [0, 0.12, 0]), paint(cyl(1.1, 1.2, 0.3, 9), '#2a1c28', 1, [0, 0.32, 0])], [paint(new THREE.TorusGeometry(1.3, 0.08, 5, 14).rotateX(Math.PI / 2), '#ffc46a', 1.5, [0, 0.42, 0])], x, y, z), m = new THREE.Mesh(new THREE.CylinderGeometry(1.7, 0.7, 9, 9, 1, true).translate(0, 4.8, 0), steamM); m.position.set(x, y, z); group.add(m); lamp(x, z, '#ffc46a', 8, 1.2); const b = bouncer(x, z, v, o); b.steam = m; b.at = at; b.on = false; };
  const dc = [Math.cos(2.3), Math.sin(2.3)]; vent(MESA[0] + dc[0] * 39.5, MESA[1] + dc[1] * 39.5, 17.6, 0); vent(MESA[0] + dc[0] * 26, MESA[1] + dc[1] * 26, 17, 1.6);

  // ---- the mine: a corridor of stampers
  const my = GROUND + 2; for (const s of [-1, 1]) { const zz = MINE[1] + s * 4.6; for (let i = 0; i < 9; i++) prop([paint(box(3.7, 5 + hash(i, s) * 1.6, 1.6), i % 2 ? ROCK : '#5e4150', 1, [0, 2.4, 0], [0, hash(i, 3) * 0.1, 0])], [], MINE[0] - 15 + i * 3.6, my, zz); solid(MINE[0] - 0.6, my - 1, zz, 33, 8, 1.8); }
  prop([paint(box(1.2, 5.6, 1.2), RUST, 1, [0, 2.8, -4.2]), paint(box(1.2, 5.6, 1.2), RUST, 1, [0, 2.8, 4.2]), paint(box(1.4, 1.2, 10), RUST, 1, [0, 5.8, 0])], [paint(ball(0.3), '#5fd0ff', 1.7, [-0.8, 5.8, 0]), ...[-3, 3].map((z) => paint(ball(0.18), '#ffc46a', 1.7, [-0.8, 5.8, z]))], MINE[0] - 17.4, my, MINE[1]);
  solid(MINE[0] - 17.4, my, MINE[1] - 4.2, 1.2, 6, 1.2); solid(MINE[0] - 17.4, my, MINE[1] + 4.2, 1.2, 6, 1.2); solid(MINE[0] + 21, my - 1, MINE[1], 1.6, 8, 11); prop([paint(box(1.6, 6, 11), '#5e4150', 1, [0, 3, 0])], [], MINE[0] + 21, my, MINE[1]); solid(MINE[0] + 18.5, my - 1, MINE[1] - 4.6, 6, 8, 1.8); solid(MINE[0] + 18.5, my - 1, MINE[1] + 4.6, 6, 8, 1.8); for (const s of [-1, 1]) prop([paint(box(6, 5.4, 1.6), ROCK, 1, [0, 2.6, 0])], [], MINE[0] + 18.5, my, MINE[1] + s * 4.6);
  const stampers = [0, 1, 2, 3].map((i) => { const x = MINE[0] - 10.5 + i * 7, o = prop([paint(box(2.6, 2.6, 7), IRON, 1, [0, 1.3, 0]), paint(box(1.2, 6, 1.2), '#5a5268', 1, [0, 5.4, 0])], [paint(box(2.7, 0.3, 7.02), '#ff5a3a', 1.4, [0, 0.2, 0])], x, my, MINE[1]); lamp(x, MINE[1], '#ff5a3a', 6, 0.9); for (const s of [-1, 1]) prop([paint(box(1, 7.4, 0.8), RUST, 1, [0, 3.7, 0])], [], x, my, MINE[1] + s * 3.7); return { o, x, i, y: 0 }; });
  for (let i = 0; i < 3; i++) prop([paint(box(2.2, 1, 1.4), RUST, 1, [0, 0.9, 0], [0, 0.2 * i, 0]), ...[-0.7, 0.7].flatMap((x) => [-0.7, 0.7].map((z) => paint(cyl(0.3, 0.3, 0.16, 8), '#3a3444', 1, [x, 0.3, z], [Math.PI / 2, 0, 0])))], [paint(ball(0.4, 0), '#ffb04a', 1.4, [0.3, 1.5, 0]), paint(ball(0.3, 0), '#ff7a4a', 1.4, [-0.5, 1.45, 0.2])], YARD[0] - 4 + i * 4, my, YARD[1] + 9 - i), solid(YARD[0] - 4 + i * 4, my, YARD[1] + 9 - i, 2.2, 1.5, 1.4);

  // ---- the great drill on its island, with a bridge that needs all three valves
  const dy = GROUND + 2; { const b = [paint(cyl(3.6, 4.6, 1.4, 10), '#5a5268', 1, [0, 0.6, 0])]; for (let i = 0; i < 4; i++) { const a = i * 1.571 + 0.785; b.push(paint(box(0.7, 21, 0.7), RUST, 1, [Math.cos(a) * 4, 10.5, Math.sin(a) * 4], [Math.sin(a) * -0.09, 0, Math.cos(a) * 0.09])); } for (const y of [5, 10.5, 16]) for (let i = 0; i < 4; i++) { const a = i * 1.571, r = 3.1 - y * 0.05; b.push(paint(box(0.35, 0.35, r * 2), i % 2 ? IRON : RUST, 1, [Math.cos(a) * r, y, Math.sin(a) * r], [0, -a, 0])); } b.push(paint(cyl(2.6, 3.2, 2.6, 8), IRON, 1, [0, 21.5, 0]), paint(box(8, 0.8, 0.8), RUST, 1, [2, 23.4, 0])); prop(b, [paint(ball(0.45), '#ff5a3a', 2, [6, 23.4, 0]), paint(box(5.4, 0.3, 0.3), '#ffc46a', 1.3, [0, 20.1, 2.4])], DRILL[0], dy, DRILL[1]); solid(DRILL[0], dy - 1, DRILL[1], 5.6, 26, 5.6); }
  const bit = prop([paint(cyl(0.5, 0.5, 14, 8), IRON, 1, [0, 13.5, 0]), paint(cone(1.9, 6, 7), '#a89cb4', 1, [0, 4, 0], [Math.PI, 0, 0]), ...[0, 1, 2, 3, 4, 5, 6].map((i) => paint(box(2.6 - i * 0.3, 0.3, 0.5), RUST, 1, [0, 6.4 - i * 0.75, 0], [0, i * 0.8, 0.2]))], [], DRILL[0], dy, DRILL[1]);
  const bridge = [0, 1, 2, 3, 4, 5, 6].map((i) => { const x = DRILL[0] - 12.6 - i * 2.5, o = prop([paint(box(2.45, 0.6, 4), IRON, 1, [0, -0.3, 0])], [paint(box(2.45, 0.12, 0.16), '#7dffb0', 1.5, [0, 0.06, 1.8]), paint(box(2.45, 0.12, 0.16), '#7dffb0', 1.5, [0, 0.06, -1.8])], x, LAVA - 4, DRILL[1]); const top = dy + 0.02 - i * 0.13, c = solid(x, top - 0.6, DRILL[1], 2.5, 0.6, 4); c.on = false; return { o, c, y: 0, top }; });
  const stopM = glow(cyl(0.55, 0.55, 0.3, 12), '#ff4a3a', DRILL[0] - 5.6, dy + 1.35, 0); prop([paint(box(1.3, 1.2, 1.3), '#5a5268', 1, [0, 0.6, 0]), paint(box(1.5, 0.16, 1.5), '#ffc84a', 1, [0, 1.2, 0])], [], DRILL[0] - 5.6, dy, 0); solid(DRILL[0] - 5.6, dy, 0, 1.4, 1.3, 1.4);
  const ember = glow(ball(0.7, 1), '#ffb04a', DRILL[0] - 5.6, dy + 3.4, 0), topBeam = beam(DRILL[0], dy + 23, 0, '#ffc46a', 1.8);

  // ---- Rivet, the old foreman
  const rivet = L.robot(29, -7, '#d08a4a', '#5a5268', '#fff0b0', [paint(cyl(0.45, 0.62, 0.35, 8), '#ffc84a', 1, [0, 1.55, 0]), paint(cyl(0.78, 0.78, 0.07, 10), '#ffc84a', 1, [0, 1.42, 0])], [paint(ball(0.13), '#ffffff', 2, [0, 1.6, -0.5])]); lamp(29, -7, '#ffd8a0', 9, 1.2);
  prop([paint(box(3.6, 2.6, 2.6), RUST, 1, [0, 1.3, 0]), paint(box(4, 0.25, 3), '#5a5268', 1, [0, 2.7, 0], [0.08, 0, 0]), paint(cyl(0.2, 0.2, 1.4, 6), '#5a5268', 1, [1.2, 3.3, 0.5])], [paint(box(0.9, 0.8, 0.1), '#ffd88a', 1.5, [-0.8, 1.5, -1.3])], 34, GROUND, -9); solid(34, GROUND, -9, 3.6, 4, 2.6);

  // ---- four lamps, and what waits in the dark
  const lamps4 = LAMPS.map(([x, z], i) => { const y = height(x, z); prop([paint(cyl(0.14, 0.24, 4.4, 6), IRON, 1, [0, 2.2, 0]), paint(box(1.1, 0.14, 1.1), RUST, 1, [0, 4.9, 0]), paint(box(0.6, 0.7, 0.3), RUST, 1, [0, 1.3, -0.25])], [], x, y, z); solid(x, y - 1, z, 0.6, 5, 0.6); lamp(x, z, '#ffe08a', 9, 1); return { x, y, z, m: glow(ball(0.42), '#ffe8a8', x, y + 4.5, z), halo: beam(x, y, z, '#ffe08a', 2.4, 4.4), i }; });
  const vy = GROUND + 1, door = prop([paint(box(13, 9, 1.8), DARK, 1, [0, 3.6, 0]), paint(box(9, 7, 2.2), '#5e4150', 1, [0, 3, 0])], [], VAULT[0], vy, VAULT[1] - 12), doorC = solid(VAULT[0], vy - 1, VAULT[1] - 12, 13, 10, 2);
  const eyeM = new THREE.MeshBasicMaterial({ color: '#d79aff' }), eyes = new THREE.Group(); [[-1.6, 2.2], [-0.5, 3], [0.6, 1.9], [1.7, 2.7]].forEach(([x, y], i) => { const e = new THREE.Mesh(ball(0.26 + (i % 2) * 0.08, 0), eyeM); e.position.set(x, y, 0); eyes.add(e); }); eyes.position.set(VAULT[0], vy, VAULT[1] - 13.2); group.add(eyes); const hint = beam(VAULT[0], vy + 8, VAULT[1] - 12, '#c878ff', 1.4);
  prop([paint(box(1.6, 0.9, 1), '#5a5268', 1, [0, 0.45, 0]), paint(box(0.9, 0.05, 0.7), '#f0e6d0', 1, [0, 0.94, 0], [0, 0.3, 0])], [paint(box(0.5, 0.06, 0.06), '#ff7a6a', 1.4, [0, 0.98, 0.05], [0, 0.5, 0])], VAULT[0], vy, VAULT[1] + 2); solid(VAULT[0], vy, VAULT[1] + 2, 1.6, 0.9, 1); lamp(VAULT[0], VAULT[1], '#c878ff', 15, 1.7);
  prop([paint(new THREE.CylinderGeometry(0.33, 0.33, 0.7, 9), '#ff6f52', 1, [0, 0.35, 0]), paint(ball(0.32), '#e6e4f2', 1, [0.8, 0.3, 0.2])], [], VAULT[0] - 2.4, vy, VAULT[1] + 2.4);

  const c0 = new THREE.Color('#c06a4a'), c1 = new THREE.Color('#7a4a62'), cl = new THREE.Color('#8a4a52'), hot = new THREE.Color('#ff7a3a'), path = new THREE.Color('#c08a76');
  L.ground((q, x, y, z, n) => { q.copy(c0).lerp(c1, noise(x / 13, z / 13)).multiplyScalar(0.8); if (nearWay(x, z, 3)) q.lerp(path, 0.5); if (n.y < 0.72) q.copy(cl); if (y < LAVA + 1) q.lerp(hot, 0.5); }, [0.5, 0.6, 0.4], 0.38, (x, y, z) => (y < LAVA + 2 ? 0 : nearWay(x, z, 3) ? 0.15 : sm(0.4, 0.75, noise(x / 9, z / 9 + 5))));
  L.makeSky('#7a2f3a', '#1a0f2a', `c+=pow(1.-y,6.)*vec3(.38,.12,.05);float a=sin(v.x*7.+sin(v.z*5.+t*.05)*1.4+y*9.);c=mix(c,vec3(.05,.03,.06),smoothstep(.1,.9,a)*smoothstep(.03,.2,y)*(1.-smoothstep(.35,.8,y))*.55);
    vec3 m=normalize(vec3(.5,.42,.4));float k=dot(v,m);c+=smoothstep(.985,.9868,k)*vec3(1.,.5,.3)*(.75+.25*h(floor(v*30.)));c+=pow(max(k,0.),24.)*vec3(.35,.12,.06);`, 0.5);
  L.makeDots('#ff9a4a', 340, [0.5, 1.6, 0.2], 34);

  const rides = (P) => { for (const m of movers) if (P.ground && Math.abs(P.pos.y - (m.y - m.dy)) < 0.25 && Math.abs(P.pos.x - m.x + m.dx) < m.w / 2 + 0.25 && Math.abs(P.pos.z - m.z + m.dz) < m.d / 2 + 0.25) { P.pos.x += m.dx; P.pos.z += m.dz; } };
  let calm = 0;
  return {
    ...base, keep: [[...DRILL, 33], [...LAKE, 40], [...MINE, 29], [...VAULT, 27], [...MESA, 42], [...YARD, 15], [29, -7, 10], ...LAMPS.map((p) => [...p, 6])], sites: [['Lake of Fire', ...LAKE, 42], ['Steam Mesa', ...MESA, 46], ['Stamper Mine', ...YARD, 12], ['The Great Drill', ...DRILL, 34]], LAVA, movers, valves, lamps: lamps4, stampers, rivet, DRILL, dy, VAULT, vy, MINE, my, MESA, LAKE, L2,
    light: { sky: '#ffb08a', floor: '#7a3a4a', i: 2.0, sun: '#ffb890', si: 1.6, at: [50, 60, 40] }, fog: FOG,
    region: (x, z) => (far(x, z, VAULT) < 11 ? 'The dark room' : far(x, z, DRILL) < 32 ? 'The Great Drill' : far(x, z, MESA) < 46 ? 'Steam Mesa' : far(x, z, LAKE) < 42 ? 'Lake of Fire' : far(x, z, MINE) < 28 ? 'Stamper Mine' : Math.hypot(x, z) < 50 ? 'Landing Site' : 'Cinder Reach'),
    // Returns true if a stamper is coming down on the player.
    squash: (P) => stampers.some((s) => s.y < 1.5 && s.falling && Math.abs(P.pos.x - s.x) < 1.55 && Math.abs(P.pos.z - MINE[1]) < 3.8 && P.pos.y < my + 1.5),
    update(dt, T, has, eye, outside, px, P) {
      const W = (Date.now() / 1000) % 86400, off = has('c.heart'), ready = [0, 1, 2].every((i) => has('c.v' + i)), dark = [0, 1, 2, 3].every((i) => has('c.l' + i));
      base.tickBase(dt, T, off ? 1 : 0, eye, outside, px, [rivet], P); lavaM.uniforms.t.value = T; calm += ((off ? 1 : 0) - calm) * Math.min(1, dt); lavaM.uniforms.calm.value = calm;
      for (const m of movers) put(m, ...m.path(W)); if (outside && P) rides(P);
      for (const b of base.bouncers) { if (!b.steam) continue; const f = (W + b.at) % 3.2; b.on = f < 1.1; b.steam.scale.set(1, b.on ? 0.4 + Math.min(1, f * 5) * 0.8 : 0.08, 1); b.steam.visible = b.on || f > 2.7; }
      for (const s of stampers) { const f = (W * 0.9 + s.i * 0.62) % 2.6, y = f < 1.5 ? 4.1 : f < 1.68 ? 4.1 * (1 - (f - 1.5) / 0.18) : f < 1.95 ? 0 : 4.1 * (f - 1.95) / 0.65; s.falling = f >= 1.5 && f < 1.95; s.hit = s.y > 0.05 && y <= 0.05; s.y = y; s.o.position.y = my + y; }
      valves.forEach((v, i) => { const on = has('c.v' + i), p = 0.7 + Math.sin(T * 2 + i) * 0.3; v.spin += dt * (on ? 1.4 : 0); v.wheel.rotation.y = v.spin; v.wheel.material.color.set(on ? '#7dffb0' : v.c).multiplyScalar(on ? 1.5 : 0.5 + p * 0.6); v.beam.visible = has('c.talk') || on; v.beam.material.color.set(on ? '#7dffb0' : v.c); v.beam.material.opacity = on ? 0.12 : 0.2 + p * 0.12; });
      bridge.forEach((b, i) => { b.y += ((ready ? 1 : 0) - b.y) * Math.min(1, dt * (2.2 - i * 0.18)); b.o.position.y = lerp(LAVA - 4, b.top, b.y); b.c.on = b.y > 0.9; });
      bit.rotation.y += dt * (off ? 0 : 3.4); bit.position.y = dy + (off ? 1.5 : Math.sin(T * 1.1) * 1.1); stopM.material.color.set(off ? '#7dffb0' : '#ff4a3a').multiplyScalar(ready || off ? 1.4 : 0.45); ember.visible = off && !has('c.done'); ember.rotation.y = T; ember.position.y = dy + 3.2 + Math.sin(T * 2) * 0.2; topBeam.visible = ready; topBeam.material.opacity = off ? 0.12 : 0.3;
      lamps4.forEach((l, i) => { const o = has('c.l' + i); l.m.material.color.set(o ? '#3a3040' : '#ffe8a8').multiplyScalar(o ? 1 : 1.6 + Math.sin(T * 9 + i) * 0.06); l.halo.visible = !o; });
      eyes.visible = hint.visible = dark; eyeM.color.set('#d79aff').multiplyScalar(1 + Math.sin(T * 3) * 0.5); doorC.on = !dark; door.position.y += ((dark ? vy - 11 : vy) - door.position.y) * Math.min(1, dt * 0.9);
    },
  };
}
