// Frostfall: a frozen sea with a city under the ice, a dark lighthouse, and a trail of snow people. Its flags start with "f."
import * as THREE from 'three';
import { makeLand, GROUND, CENTRE, lerp, sm, noise, far, mesa, paint, cone, cyl, ball, box, hash } from './land.js';

const SEA = [112, 0], R = 64, ICE = GROUND - 1, DEEP = -27, HOUSE = [62, -80], TOWER = [128, -118], POND = [92, 118], MAZE = [212, -38];
const MIRRORS = [[77, -45], [147, -45], [147, 35]], RIGHT = [0, 2, 5];
const FOLK = [[37, 34], [50, 72], [34, 108], [56, 136], [80, 150]], BURIED = [106, 156];
const FOG = ['#b4bfe8', 0.0085];
const ways = [[[20, 0], SEA], [[50, -30], HOUSE], [[20, 0], HOUSE], [HOUSE, TOWER], [[176, -20], MAZE], [[95, 60], POND], [[40, 30], POND]];
const nearWay = (x, z, w) => ways.some(([p, q]) => { const dx = q[0] - p[0], dz = q[1] - p[1], t = Math.min(1, Math.max(0, ((x - p[0]) * dx + (z - p[1]) * dz) / (dx * dx + dz * dz))); return Math.hypot(x - p[0] - dx * t, z - p[1] - dz * t) < w; });

function shape(x, z) {
  let h = GROUND + 0.8 + Math.max(0, noise(x / 32 + 2, z / 32 + 5) - 0.3) * 8 + noise(x / 12, z / 12 + 3) * 1.6;
  const flat = (p, r0, r1, y) => { h = lerp(y, h, sm(r0, r1, far(x, z, p))); };
  flat(HOUSE, 9, 22, GROUND + 5); flat(POND, 11, 20, GROUND); flat(MAZE, 23, 32, GROUND + 1); flat(BURIED, 7, 16, GROUND + 2);
  const s = far(x, z, SEA); if (s < R + 14) { h = lerp(GROUND + 0.5, h, sm(R, R + 14, s)); if (s < R) h = s < 34 ? DEEP : s < 44 ? lerp(DEEP, -15, (s - 34) / 10) : lerp(-15, GROUND + 0.5, sm(48, R, s)); }
  return mesa(x, z, TOWER, h);
}

export function makeFrost(low) {
  const L = makeLand({ low, seed: 909, shape, metal: '#8f9cc8', style: 'snow', sway: 0.0016, edge: '#ffe0f0', fog: FOG, clear: (x, z, r) => far(x, z, SEA) > R + 3 + r && far(x, z, HOUSE) > 13 + r && far(x, z, POND) > 13 + r && far(x, z, MAZE) > 25 + r && far(x, z, BURIED) > 6 + r && (far(x, z, TOWER) > 43 || r < 1) && FOLK.every((p) => far(x, z, p) > 3 + r) && far(x, z, CENTRE) < 168 });
  const { group, height, solid, prop, lamp, glow, beam, plant, scatter, bouncer, base, rnd } = L, STONE = '#8c98c4', WOOD = '#6a5a7c';

  // ---- snowy pines, ice spikes, boulders
  const pine = [[paint(cyl(0.25, 0.4, 1.6, 6), WOOD, 1, [0, 0.7, 0]), ...[[2.1, 2.6, 2.2], [1.7, 2.3, 3.7], [1.2, 2, 5.1], [0.7, 1.5, 6.3]].flatMap(([r, h, y]) => [paint(cone(r, h, 7), '#3f7f94', 1, [0, y, 0]), paint(cone(r * 0.82, h * 0.72, 7), '#eef4ff', 1, [0, y + h * 0.2, 0])])], []];
  const spike = [[paint(ball(0.8, 0), '#dfe9ff', 1, [0, 0, 0], null, [1.6, 0.4, 1.4])], [paint(cone(0.5, 3.4, 5), '#8fdcff', 1.05, [0, 1.6, 0], [0.05, 0, 0.08]), paint(cone(0.32, 2, 5), '#b8f0ff', 1.05, [0.6, 0.9, 0.1], [0, 0, -0.3]), paint(cone(0.28, 1.6, 5), '#6fc0ff', 1.05, [-0.5, 0.7, -0.3], [0.2, 0, 0.35])]];
  const lump = [[paint(ball(1, 1), '#b4c2ec', 1, [0, 0.2, 0], [0.3, 0.4, 0], [1.3, 0.75, 1]), paint(ball(0.95, 1), '#f4f8ff', 1, [0, 0.42, 0], [0.3, 0.4, 0], [1.2, 0.6, 0.95])], []];
  const pines = scatter(230, 3.2, 0.8, 1.7, (x, z) => !nearWay(x, z, 5)), spikes = scatter(110, 2, 0.6, 1.8, (x, z) => !nearWay(x, z, 4)), lumps = scatter(100, 2, 0.6, 1.8, (x, z) => !nearWay(x, z, 3));
  for (let i = 0; i < 12; i++) { const a = i * 0.524 + 0.2, d = 50 + (i % 3) * 2; if ((Math.abs(Math.sin(a)) > 0.4 || Math.cos(a) < 0) && FOLK.every((p) => far(Math.cos(a) * d, Math.sin(a) * d, p) > 9)) pines.push([Math.cos(a) * d, Math.sin(a) * d, 1.4]); }
  plant(pine, pines, false, 1.9); plant(spike, spikes, false, 0.9); plant(lump, lumps); plant([[paint(ball(0.3, 0), '#eef4ff', 1, [0, 0.05, 0], null, [1.5, 0.5, 1.2])], []], scatter(low ? 200 : 500, 0.3, 0.6, 1.8), true);
  for (const [x, z, s] of pines) solid(x, height(x, z) - 1, z, 0.9 * s, 8 * s, 0.9 * s); for (const [x, z, s] of spikes) { solid(x, height(x, z) - 1, z, 1.1 * s, 3.6 * s, 1.1 * s); lamp(x, z, '#7fd8ff', 6 * s, 0.7); } for (const [x, z, s] of lumps) solid(x, height(x, z) - 1, z, 1.8 * s, 1 + 0.9 * s, 1.5 * s);

  // ---- the ice. You can see the city lights through it.
  const hole = 3, sheet = new THREE.Shape(); sheet.absarc(0, 0, R + 1, 0, Math.PI * 2); const cut = new THREE.Path(); cut.moveTo(-hole, -hole); cut.lineTo(-hole, hole); cut.lineTo(hole, hole); cut.lineTo(hole, -hole); sheet.holes.push(cut);
  const iceM = new THREE.ShaderMaterial({ transparent: true, side: THREE.DoubleSide, uniforms: { t: { value: 0 } }, vertexShader: 'varying vec2 w;varying vec3 v;void main(){w=position.xz;vec4 q=modelMatrix*vec4(position,1.);v=cameraPosition-q.xyz;gl_Position=projectionMatrix*viewMatrix*q;}',
    fragmentShader: `varying vec2 w;varying vec3 v;uniform float t;float h(vec2 p){return fract(sin(dot(p,vec2(127.1,311.7)))*43758.5);}float n(vec2 p){vec2 i=floor(p),f=fract(p);f=f*f*(3.-2.*f);return mix(mix(h(i),h(i+vec2(1,0)),f.x),mix(h(i+vec2(0,1)),h(i+vec2(1,1)),f.x),f.y);}
      void main(){float s=n(w*.09)*.6+n(w*.3)*.4,k=abs(n(w*.16+9.)-.5)*2.,k2=abs(n(w*.35+3.)-.5)*2.;float line=smoothstep(.05,.0,k)*.8+smoothstep(.035,.0,k2)*.5;float g=1.-abs(normalize(v).y);
      vec3 c=mix(vec3(.23,.50,.80),vec3(.70,.86,1.),smoothstep(.5,.72,s));c+=line*vec3(.4,.5,.55);float a=mix(.36,.9,smoothstep(.5,.74,s));a=max(a,line*.8);a=mix(a,.93,pow(g,5.));gl_FragColor=vec4(c,a);
      #include <tonemapping_fragment>
      #include <colorspace_fragment>
      }` });
  const ice = new THREE.Mesh(new THREE.ShapeGeometry(sheet, 48).rotateX(-Math.PI / 2), iceM); ice.position.set(SEA[0], ICE, SEA[1]); group.add(ice);
  for (const [x, z, w, d] of [[-(R + hole) / 2, 0, R - hole, R * 2], [(R + hole) / 2, 0, R - hole, R * 2], [0, -(R + hole) / 2, hole * 2, R - hole], [0, (R + hole) / 2, hole * 2, R - hole]]) solid(SEA[0] + x, ICE - 0.7, SEA[1] + z, w, 0.7, d);
  const lid = glow(box(hole * 2, 0.6, hole * 2), '#cfeaff', SEA[0], ICE - 0.28, SEA[1]), lidC = solid(SEA[0], ICE - 0.7, SEA[1], hole * 2, 0.7, hole * 2), frame = prop([paint(box(7.2, 0.5, 0.6), STONE, 1, [0, 0.1, 3.3]), paint(box(7.2, 0.5, 0.6), STONE, 1, [0, 0.1, -3.3]), paint(box(0.6, 0.5, 7.2), STONE, 1, [3.3, 0.1, 0]), paint(box(0.6, 0.5, 7.2), STONE, 1, [-3.3, 0.1, 0])], [[3.3, 3.3], [-3.3, 3.3], [3.3, -3.3], [-3.3, -3.3]].map(([x, z]) => paint(ball(0.35, 0), '#ffd88a', 1.4, [x, 0.7, z])), SEA[0], ICE, SEA[1]);
  void frame;

  // ---- the city under the ice
  { const B = [], G = [], hues = ['#5a78b8', '#6a6fb4', '#4f8ab0', '#7a78c0'], put = []; for (let t = 0; t < 700 && put.length < 26; t++) { const a = rnd() * 6.283, d = 11 + rnd() * 21, x = Math.cos(a) * d, z = Math.sin(a) * d, w = 3 + rnd() * 2.4; if (Math.abs(x) < 3.4 || (z > 8 && Math.abs(x) < 6) || put.some((p) => Math.hypot(p[0] - x, p[1] - z) < (w + p[2]) * 0.72 + 0.9)) continue; put.push([x, z, w]); const h = 5 + rnd() * 7.5, c = hues[put.length % 4];
      B.push(paint(box(w, h, w), c, 1, [x, h / 2, z]), paint(cone(w * 0.76, 2, 4), '#8fb0e8', 1, [x, h + 0.95, z], [0, 0.785, 0])); solid(SEA[0] + x, DEEP, SEA[1] + z, w, h, w); lamp(SEA[0] + x, SEA[1] + z, '#ffc878', 9, 1.1);
      for (let y = 1.4; y < h - 0.8; y += 1.7) for (let s = 0; s < 4; s++) for (const o of [-0.26, 0.26]) if (rnd() < 0.72) { const q = box(w * 0.2, 0.8, 0.12); q.translate(o * w, y, w / 2 + 0.02); q.rotateY(s * Math.PI / 2); q.translate(x, 0, z); G.push(paint(q, rnd() < 0.75 ? '#ffd890' : '#8ff0ff', 1.5)); } }
    for (let i = 0; i < 10; i++) { const s = i % 2 ? 1 : -1, z = -14 + Math.floor(i / 2) * 6.5; B.push(paint(cyl(0.08, 0.12, 2.6, 5), '#4a5688', 1, [s * 2.7, 1.3, z])); G.push(paint(ball(0.26, 0), '#ffe0a0', 1.7, [s * 2.7, 2.7, z])); lamp(SEA[0] + s * 2.7, SEA[1] + z, '#ffe0a0', 7, 1.2); }
    prop(B, G, SEA[0], DEEP, SEA[1]); }
  // the Tide Bell, and the bubble that carries you back up
  prop([paint(cyl(2.8, 3.2, 0.5, 10), STONE, 1, [0, 0.2, 0]), paint(box(0.5, 6, 0.5), STONE, 1, [-2.3, 3, 0]), paint(box(0.5, 6, 0.5), STONE, 1, [2.3, 3, 0]), paint(box(5.4, 0.6, 0.7), STONE, 1, [0, 6.1, 0])], [], SEA[0], DEEP, SEA[1] + 21); solid(SEA[0], DEEP, SEA[1] + 21, 5.4, 0.45, 5); solid(SEA[0] - 2.3, DEEP, SEA[1] + 21, 0.5, 6, 0.5); solid(SEA[0] + 2.3, DEEP, SEA[1] + 21, 0.5, 6, 0.5);
  const bell = new THREE.Group(); const bellM = new THREE.MeshLambertMaterial({ color: '#ffc86a', flatShading: true, emissive: '#ff9a3a', emissiveIntensity: 0.15 }); bell.add(new THREE.Mesh(new THREE.CylinderGeometry(0.6, 1.5, 2.3, 9).translate(0, -1.4, 0), bellM), new THREE.Mesh(ball(0.62).translate(0, -0.3, 0), bellM), new THREE.Mesh(ball(0.35).translate(0, -2.7, 0), bellM)); bell.position.set(SEA[0], DEEP + 5.7, SEA[1] + 21); group.add(bell); lamp(SEA[0], SEA[1] + 21, '#ffc86a', 11, 1.5);
  const pearl = glow(ball(0.55, 1), '#c8f4ff', SEA[0], DEEP + 2.2, SEA[1] + 17), bubble = glow(ball(1.6, 2), '#a8ecff', SEA[0], DEEP + 1.7, SEA[1] - 12, { transparent: true, opacity: 0.35, depthWrite: false }); lamp(SEA[0], SEA[1] - 12, '#a8ecff', 9, 1.4); const shaft = beam(SEA[0], DEEP, SEA[1], '#ffe8b0', 2.6, 17);

  // ---- the lighthouse
  const hy = height(...HOUSE), LAMP = [HOUSE[0], hy + 15.4, HOUSE[1]]; prop([paint(cyl(2.4, 3.4, 13, 10), '#f0f2ff', 1, [0, 6.5, 0]), paint(cyl(2.97, 3.14, 2.4, 10), '#ff7a6a', 1, [0, 5.6, 0]), paint(cyl(2.6, 2.77, 2.2, 10), '#ff7a6a', 1, [0, 10.4, 0]), paint(cyl(3.1, 3.1, 0.4, 10), '#5a6298', 1, [0, 13.2, 0]), paint(cone(2.6, 2.2, 10), '#ff7a6a', 1, [0, 18.2, 0]), ...[0, 1, 2, 3, 4, 5].map((i) => paint(cyl(0.1, 0.1, 3.8, 4), '#5a6298', 1, [Math.cos(i * 1.047) * 2.1, 15.2, Math.sin(i * 1.047) * 2.1])), paint(box(1.5, 2.5, 0.5), WOOD, 1, [0, 1.2, 3.2])], [paint(box(0.5, 0.6, 0.2), '#ffd890', 1.4, [0, 4, 3.1])], HOUSE[0], hy, HOUSE[1]); solid(HOUSE[0], hy - 1, HOUSE[1], 5.6, 20, 5.6); lamp(HOUSE[0], HOUSE[1] + 4, '#ffd890', 9, 1);
  const lens = glow(ball(1.25, 1), '#ffe6a0', ...LAMP), houseBeam = beam(HOUSE[0], hy + 19, HOUSE[1], '#ffe0a0', 1.3);
  // ---- three mirrors, each turned by hand. The light leaves in the direction the mirror points.
  const lightM = new THREE.MeshBasicMaterial({ color: '#ffe9a8', transparent: true, opacity: 0.6, blending: THREE.AdditiveBlending, depthWrite: false, fog: false }), ray = () => { const m = new THREE.Mesh(new THREE.CylinderGeometry(0.16, 0.16, 1, 6).rotateX(Math.PI / 2).translate(0, 0, 0.5), lightM); m.visible = false; m.frustumCulled = false; group.add(m); return m; }, rays = [ray(), ray(), ray(), ray()], a3 = new THREE.Vector3(), b3 = new THREE.Vector3();
  const shine = (m, a, b) => { m.visible = true; a3.set(...a); b3.set(...b); m.position.copy(a3); m.scale.set(1, 1, a3.distanceTo(b3)); m.lookAt(b3); };
  const mirrors = MIRRORS.map(([x, z], i) => { prop([paint(cyl(1.2, 1.5, 0.4, 8), STONE, 1, [0, 0.15, 0]), paint(cyl(0.18, 0.25, 1.5, 6), '#5a6298', 1, [0, 0.9, 0])], [paint(ball(0.16, 0), ['#ff8fb8', '#8fffb8', '#8fc8ff'][i], 1.5, [0, 0.5, 1.2])], x, ICE, z); solid(x, ICE, z, 1.2, 1.8, 1.2); const o = new THREE.Group(); o.add(new THREE.Mesh(mergeDisc(), new THREE.MeshLambertMaterial({ color: '#ffd06a', flatShading: true })), new THREE.Mesh(new THREE.CircleGeometry(0.85, 14).rotateY(Math.PI / 2).translate(0.13, 0, 0), new THREE.MeshBasicMaterial({ color: '#dff6ff' })), new THREE.Mesh(cone(0.22, 0.7, 5).rotateZ(-Math.PI / 2).translate(1.1, -0.95, 0), new THREE.MeshBasicMaterial({ color: '#ffd06a' }))); o.position.set(x, ICE + 2.3, z); group.add(o); return { x, z, y: ICE + 2.3, o, k: [3, 6, 1][i], r: null, lit: false }; });
  function mergeDisc() { return new THREE.CylinderGeometry(1, 1, 0.2, 14).rotateZ(Math.PI / 2); }

  // ---- three pieces of the lens: on the ice tower, under the pond, inside the maze
  const updraft = (x, z, v) => { const y = height(x, z), o = prop([paint(cyl(1.6, 2, 0.4, 9), STONE, 1, [0, 0.1, 0])], [paint(new THREE.TorusGeometry(1.3, 0.09, 5, 14).rotateX(Math.PI / 2), '#9ff0ff', 1.4, [0, 0.36, 0]), paint(new THREE.TorusGeometry(0.8, 0.07, 5, 12).rotateX(Math.PI / 2), '#9ff0ff', 1.4, [0, 0.36, 0])], x, y, z); beam(x, y, z, '#bff4ff', 1.5, 8); lamp(x, z, '#9ff0ff', 8, 1.2); bouncer(x, z, v, o); };
  const dc = [Math.cos(2.3), Math.sin(2.3)]; updraft(TOWER[0] + dc[0] * 39.5, TOWER[1] + dc[1] * 39.5, 17.6); updraft(TOWER[0] + dc[0] * 26, TOWER[1] + dc[1] * 26, 17);
  for (const s of [14, 9, 4.5]) { const gap = s === 14 ? 0 : s === 9 ? 2 : 1, my = height(...MAZE); for (let side = 0; side < 4; side++) { const len = s * 2 + 1.2, cutAt = side === gap ? (s === 14 ? 0.18 : s === 9 ? -0.25 : 0) * s * 2 : null; const parts = cutAt === null ? [[0, len]] : [[(-len / 2 + cutAt - 1.6) / 2, len / 2 + cutAt - 1.6], [(len / 2 + cutAt + 1.6) / 2, len / 2 - cutAt - 1.6]]; for (const [o, l] of parts) { const alongX = side % 2 === 1, off = side < 2 ? -s : s, x = MAZE[0] + (alongX ? o : off), z = MAZE[1] + (alongX ? off : o); prop([paint(box(alongX ? l : 1.2, 3.6, alongX ? 1.2 : l), '#9cc8f4', 1, [0, 1.7, 0]), paint(box(alongX ? l : 1.4, 0.4, alongX ? 1.4 : l), '#f4f8ff', 1, [0, 3.6, 0])], [], x, my, z); solid(x, my - 1, z, alongX ? l : 1.2, 6, alongX ? 1.2 : l); } } }
  { const my = height(...MAZE); for (const [x, z, w, d] of [[-11.5, 9.5, 4, 1.2], [11.5, 2, 4, 1.2], [3, 11.5, 1.2, 4], [-3, 6.7, 1.2, 3.6]]) { prop([paint(box(w, 3.6, d), '#8fbcec', 1, [0, 1.7, 0])], [], MAZE[0] + x, my, MAZE[1] + z); solid(MAZE[0] + x, my - 1, MAZE[1] + z, w, 6, d); } lamp(MAZE[0], MAZE[1], '#9fe0ff', 20, 0.6); }
  const pondY = height(...POND); const pond = glow(new THREE.CircleGeometry(9, 20).rotateX(-Math.PI / 2), '#5fb4e8', POND[0], pondY + 0.06, POND[1], { transparent: true, opacity: 0.8 }), cracks = [0, 1, 2].map((n) => { const g = []; for (let i = 0; i < 5; i++) { const a = i * 1.257 + n * 0.5; g.push(box(1.2 + n * 0.9, 0.03, 0.12).translate(0.7 + n * 0.4, 0, 0).rotateY(a)); } const p = g.map((q) => paint(q, '#ffffff', 1.2)); const m = prop([], p, POND[0], pondY + 0.1 + n * 0.01, POND[1]); return m; }); void pond; lamp(POND[0], POND[1], '#7fd0ff', 14, 1);
  const spots = [[TOWER[0], height(...TOWER) + 1.6, TOWER[1]], [POND[0], pondY + 1.6, POND[1]], [MAZE[0], height(...MAZE) + 1.6, MAZE[1]]], bits = spots.map(([x, y, z], i) => { const m = prop([], [paint(new THREE.OctahedronGeometry(0.6), '#ffe6a0', 1.5, [0, 0, 0], null, [0.6, 1.2, 0.6]), paint(new THREE.TorusGeometry(0.75, 0.06, 5, 14), '#ffb87a', 1.4)], x, y, z); if (i !== 1) lamp(x, z, '#ffe0a0', 9, 1.2); return { o: m, x, y, z, beam: beam(x, y, z, ['#ff8fb8', '#8fffd0', '#c8a0ff'][i]) }; });

  // ---- the snow people. Each one looks at the next.
  const suit = ['#ff6f52', '#4d9bff', '#4fcf6a', '#ffd04a', '#a874ff']; FOLK.forEach(([x, z], i) => { const [nx, nz] = FOLK[i + 1] || BURIED, y = height(x, z), o = prop([paint(ball(0.75, 1), '#f4f8ff', 1, [0, 0.55, 0]), paint(ball(0.55, 1), '#f4f8ff', 1, [0, 1.45, 0]), paint(ball(0.4, 1), '#f4f8ff', 1, [0, 2.15, 0]), paint(new THREE.SphereGeometry(0.47, 9, 5, 0, 6.283, 0, 1.6), suit[i], 1, [0, 2.2, 0]), paint(cone(0.09, 0.5, 5), '#ff9a4a', 1, [0, 2.12, -0.55], [-Math.PI / 2, 0, 0]), paint(cyl(0.04, 0.05, 1.1, 4), WOOD, 1, [0, 1.6, -0.85], [-1.35, 0, 0]), paint(cyl(0.04, 0.05, 0.9, 4), WOOD, 1, [0.7, 1.5, 0], [0, 0, -1])], [paint(ball(0.07, 0), '#2a3050', 1, [-0.15, 2.25, -0.37]), paint(ball(0.07, 0), '#2a3050', 1, [0.15, 2.25, -0.37])], x, y, z); o.rotation.y = Math.atan2(-(nx - x), -(nz - z)); solid(x, y - 1, z, 1.1, 3.4, 1.1); });
  const by = height(...BURIED), mound = prop([paint(ball(1.1, 1), '#f4f8ff', 1, [0, 0.05, 0], null, [1.4, 0.5, 1.2]), paint(new THREE.SphereGeometry(0.3, 8, 4, 0, 6.283, 0, 1.6), '#ff7fb8', 1, [0.3, 0.42, 0.2], [0.4, 0, 0.3])], [], BURIED[0], by, BURIED[1]), found = prop([paint(cyl(0.5, 0.5, 1.3, 8), '#e6e4f2', 1, [0, 0.35, 0], [Math.PI / 2, 0.5, 0]), paint(cyl(0.53, 0.53, 0.3, 8), '#ff6f52', 1, [0, 0.35, 0], [Math.PI / 2, 0.5, 0])], [paint(ball(0.14, 0), '#c03bff', 2, [0, 0.95, 0])], BURIED[0], by, BURIED[1]);

  // ---- Pip, who keeps the lighthouse
  const pip = L.robot(29, -7, '#f4f6ff', '#ff7a6a', '#a8f0ff', [paint(cyl(0.7, 0.72, 0.2, 9), '#ff7a6a', 1, [0, 1.33, 0]), paint(cone(0.42, 0.7, 7), '#5a78d0', 1, [0, 1.85, 0], [0, 0, 0.15]), paint(box(0.24, 0.7, 0.1), '#ff7a6a', 1, [0.35, 0.95, 0.55])], [paint(ball(0.13), '#ffffff', 1.6, [-0.06, 2.22, 0])]); lamp(29, -7, '#ffd8a0', 9, 0.9);
  prop([paint(new THREE.SphereGeometry(2.4, 10, 5, 0, 6.283, 0, 1.57), '#e8f0ff', 1), paint(cyl(0.95, 0.95, 1.6, 9), '#d0dcfa', 1, [-1.9, 0.6, 1.1], [Math.PI / 2, 0, 1.0])], [paint(ball(0.5, 1), '#ffb86a', 1.4, [-2.2, 0.6, 1.4], null, [1, 1, 1])], 34, GROUND, -10); solid(34, GROUND, -10, 3.6, 2.4, 3.6);

  const snow = new THREE.Color('#d4e2ff'), blue = new THREE.Color('#8fabea'), cliff = new THREE.Color('#8fa8e0'), deep = new THREE.Color('#2f4a80'), path = new THREE.Color('#c4d0f4');
  L.ground((q, x, y, z, n) => { q.copy(snow).lerp(blue, noise(x / 14, z / 14) * 0.7); if (nearWay(x, z, 2.5)) q.lerp(path, 0.8); if (n.y < 0.72) q.copy(cliff); if (y < ICE - 0.6) q.copy(deep); }, [-0.6, 0.5, -0.35], 0.42, (x, y, z) => (y < ICE + 0.6 || far(x, z, POND) < 11 || nearWay(x, z, 2.5) ? 0 : 0.75 * sm(0.45, 0.7, noise(x / 8, z / 8))));
  L.makeSky('#ffc4b4', '#4a62c0', `c=mix(c,vec3(.95,.62,.72),exp(-pow((y-.16)*8.,2.))*.45);float a=sin(v.x*4.+sin(v.z*3.+t*.08)*1.6);c+=smoothstep(.6,1.,a)*smoothstep(.2,.45,y)*(1.-smoothstep(.5,.9,y))*vec3(.05,.35,.32);
    vec3 m=normalize(vec3(-.6,.17,-.35));float k=dot(v,m);c+=smoothstep(.9965,.9972,k)*vec3(1.,.9,.7);c+=pow(max(k,0.),30.)*vec3(.5,.3,.15);`, 0.35);
  L.makeDots('#ffffff', 420, [0.9, -1.5, 0.4], 30, 0);

  const light = { sky: '#dfe8ff', floor: '#8a94d8', i: 2.3, sun: '#ffd8bc', si: 1.7, at: [-60, 45, -35] }; let ring = 0, meltT = 0;
  const out = {
    ...base, keep: [[...SEA, R + 5], [...HOUSE, 16], [...POND, 16], [...MAZE, 27], [...BURIED, 11], [...TOWER, 42], [29, -7, 10], ...FOLK.map((p) => [...p, 6])], sites: [['Ice Tower', ...TOWER, 46], ['Thin Ice', ...POND, 17], ['Mirror Maze', ...MAZE, 29], ['The Lighthouse', ...HOUSE, 16]], ICE, DEEP, SEA, HOUSE, hy, mirrors, bits, bell, BURIED, by, POND, pondY, MAZE, TOWER, pip, light, fog: FOG, stomps: 0,
    region: (x, z, y) => (y < ICE - 4 && far(x, z, SEA) < R ? 'The City Under the Ice' : far(x, z, SEA) < R ? 'The Frozen Sea' : far(x, z, HOUSE) < 20 ? 'The Lighthouse' : far(x, z, TOWER) < 44 ? 'Ice Tower' : far(x, z, MAZE) < 25 ? 'Mirror Maze' : far(x, z, POND) < 16 ? 'Thin Ice' : Math.hypot(x, z) < 50 ? 'Landing Site' : 'Frostfall'),
    slip: (x, y, z) => (Math.abs(y - ICE) < 0.15 && far(x, z, SEA) < R) || (Math.abs(y - pondY) < 0.2 && far(x, z, POND) < 9),
    turn(i, k) { mirrors[i].k = k % 8; }, ringBell() { ring = 1; },
    // Follows the light from mirror to mirror. True when it reaches the gate.
    trace() { let i = 0; for (; i < 3; i++) if (mirrors[i].k !== RIGHT[i]) return i; return 3; },
    update(dt, T, has, eye, outside, px, P) {
      const lit = has('f.lens'), gate = has('f.gate'), under = eye.y < ICE - 1; base.tickBase(dt, T, 0, eye, outside, px, [pip], P); iceM.uniforms.t.value = T; light.i = under ? 1.5 : 2.3; light.si = under ? 0.5 : 1.7;
      const all = [0, 1, 2].every((i) => has('f.l' + i)); lens.material.color.set('#ffe6a0').multiplyScalar(lit ? 1.7 + Math.sin(T * 3) * 0.1 : 0.22); houseBeam.visible = all && !lit; houseBeam.material.opacity = 0.35;
      bits.forEach((b, i) => { const got = has('f.l' + i), hidden = i === 1 && !has('f.ice'); b.o.visible = !got && !hidden; b.o.rotation.y = T * 1.2; b.o.position.y = b.y + Math.sin(T * 2 + i) * 0.15; b.beam.visible = has('f.talk') && !got; b.beam.material.opacity = 0.24 + Math.sin(T * 2 + i) * 0.06; });
      cracks.forEach((c, i) => { c.visible = has('f.ice') || out.stomps > i || i === 0; });
      const reach = lit ? (gate ? 3 : out.trace()) : -1; rays.forEach((r) => { r.visible = false; });
      mirrors.forEach((m, i) => { if (gate) m.k = RIGHT[i]; const want = -m.k * Math.PI / 4; if (m.r === null) m.r = want; const d = Math.atan2(Math.sin(want - m.r), Math.cos(want - m.r)); m.r += d * Math.min(1, dt * 7); m.o.rotation.y = m.r; m.lit = reach >= i; });
      if (lit) { shine(rays[0], LAMP, [mirrors[0].x, mirrors[0].y, mirrors[0].z]); for (let i = 0; i <= Math.min(2, reach); i++) { const m = mirrors[i], a = m.k * Math.PI / 4, n = mirrors[i + 1]; const end = reach > i ? (n ? [n.x, n.y, n.z] : [SEA[0], ICE + 0.2, SEA[1]]) : [m.x + Math.cos(a) * 34, m.y, m.z + Math.sin(a) * 34]; shine(rays[i + 1], [m.x, m.y, m.z], end); } lightM.opacity = 0.5 + Math.sin(T * 5) * 0.06; }
      meltT += ((gate ? 1 : 0) - meltT) * Math.min(1, dt * 1.2); lid.scale.setScalar(Math.max(0.01, 1 - meltT)); lid.visible = meltT < 0.95; lidC.on = !gate; shaft.visible = gate; shaft.material.opacity = 0.16;
      ring = Math.max(0, ring - dt * 0.25); bell.rotation.x = Math.sin(T * 5) * 0.5 * ring; bellM.emissiveIntensity += ((has('f.heart') ? 0.75 : 0.15) - bellM.emissiveIntensity) * dt; pearl.visible = has('f.heart') && !has('f.done'); pearl.position.y = DEEP + 2.2 + Math.sin(T * 2) * 0.2; bubble.position.y = DEEP + 1.8 + Math.sin(T * 1.4) * 0.25; mound.visible = !has('f.map'); found.visible = has('f.map');
    },
  };
  return out;
}
