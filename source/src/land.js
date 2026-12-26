// Shared tools for building open worlds: ground, plants, props, sky, drifting sparks or snow, and the spot under the ship.
import * as THREE from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { polish } from './fx.js';
import { PARTS } from './hull.js';
import { detail, edges, isRound, FINE } from './detail.js';
import { catcher, shadeMap, groundMaterial, makeGrass } from './terrain.js';

export const LIFT = [17, 0], GROUND = -9, CENTRE = [100, 0], EDGE = 172;
const X0 = -78, Z0 = -180, CELL = 3, NX = 119, NZ = 120;
export const lerp = (a, b, t) => a + (b - a) * t, sm = (a, b, x) => { const t = Math.min(1, Math.max(0, (x - a) / (b - a))); return t * t * (3 - 2 * t); };
export const hash = (x, y) => { const s = Math.sin(x * 127.1 + y * 311.7) * 43758.5453; return s - Math.floor(s); };
export const noise = (x, y) => { const X = Math.floor(x), Y = Math.floor(y), u = sm(0, 1, x - X), v = sm(0, 1, y - Y); return lerp(lerp(hash(X, Y), hash(X + 1, Y), u), lerp(hash(X, Y + 1), hash(X + 1, Y + 1), u), v); };
export const far = (x, z, p) => Math.hypot(x - p[0], z - p[1]);
export const rim = (x, z) => 46 * sm(EDGE - 8, EDGE + 26, far(x, z, CENTRE));     // hills all round, so nobody walks off the edge
export const mesa = (x, z, p, h) => { const c = far(x, z, p); return c >= 42 ? h : c < 19 ? GROUND + 16 : c < 23 ? lerp(GROUND + 16, GROUND + 7, (c - 19) / 4) : c < 33 ? GROUND + 7 : c < 37 ? lerp(GROUND + 7, GROUND, (c - 33) / 4) : lerp(GROUND, h, sm(37, 42, c)); };
export const cone = (r, h, s) => new THREE.ConeGeometry(r, h, s), cyl = (a, b, h, s) => new THREE.CylinderGeometry(a, b, h, s), ball = (r, d = FINE ? 2 : 1) => new THREE.IcosahedronGeometry(r, d), box = (a, b, c) => new THREE.BoxGeometry(a, b, c);
export function paint(g, c, k = 1, at = [0, 0, 0], rot, sc) {
  const round = isRound(g); edges(g); g = g.index ? g.toNonIndexed() : g; if (sc) g.scale(...sc); if (rot) g.applyMatrix4(new THREE.Matrix4().makeRotationFromEuler(new THREE.Euler(...rot))); g.translate(...at); if (!round) g.computeVertexNormals(); g.deleteAttribute('uv');
  const n = g.attributes.position.count, C = new Float32Array(n * 3), q = new THREE.Color(c); for (let i = 0; i < n; i += 3) { const v = k * (round ? 1 : 0.94 + 0.12 * hash(i, 3)); for (let j = 0; j < 3; j++) C.set([q.r * v, q.g * v, q.b * v], (i + j) * 3); }
  g.setAttribute('color', new THREE.BufferAttribute(C, 3)); return g;
}

export function makeLand({ low, seed, shape, clear, metal = '#6d6a92', style = 'grass', sway = 0, edge, fog }) {
  const rnd = () => ((seed = (seed * 16807) % 2147483647) / 2147483647);
  let seed2 = 7; const loose = () => ((seed2 = (seed2 * 16807) % 2147483647) / 2147483647);   // for small things, whose number depends on the device
  const group = new THREE.Group(), H = new Float32Array(NX * NZ), solids = [], bouncers = [], lamps = []; group.visible = false;
  for (let j = 0; j < NZ; j++) for (let i = 0; i < NX; i++) { const x = X0 + i * CELL, z = Z0 + j * CELL; H[j * NX + i] = lerp(GROUND, shape(x, z), sm(46, 62, Math.hypot(x, z))) + rim(x, z); }
  const height = (x, z) => {                     // matches the triangles that are drawn
    const u = Math.min(NX - 1.001, Math.max(0, (x - X0) / CELL)), v = Math.min(NZ - 1.001, Math.max(0, (z - Z0) / CELL)), i = Math.floor(u), j = Math.floor(v), a = u - i, b = v - j, k = j * NX + i;
    const h00 = H[k], h10 = H[k + 1], h01 = H[k + NX], h11 = H[k + NX + 1]; return a + b < 1 ? h00 + (h10 - h00) * a + (h01 - h00) * b : h11 + (h01 - h11) * (1 - a) + (h10 - h11) * (1 - b);
  };
  const solid = (x, y, z, w, h, d) => { const c = { x0: x - w / 2, x1: x + w / 2, y0: y, y1: y + h, z0: z - d / 2, z1: z + d / 2, on: true }; solids.push(c); return c; };
  const bodyM = detail(polish(new THREE.MeshLambertMaterial({ vertexColors: true }), { rim: edge, sway })), glowM = polish(new THREE.MeshBasicMaterial({ vertexColors: true }), { sway }), shades = [];
  const prop = (parts, glows, x, y, z) => { const o = new THREE.Group(); o.position.set(x, y, z); if (parts.length) o.add(new THREE.Mesh(mergeGeometries(parts), bodyM)); if (glows.length) o.add(new THREE.Mesh(mergeGeometries(glows), glowM)); group.add(o); return o; };
  const lamp = (x, z, c, r, k = 1) => lamps.push([x, z, new THREE.Color(c), r, k]);
  const glow = (geo, c, x, y, z, o = {}) => { const m = new THREE.Mesh(geo, new THREE.MeshBasicMaterial({ color: c, ...o })); m.position.set(x, y, z); group.add(m); return m; };
  const beam = (x, y, z, c, r = 0.8, h = 150) => glow(new THREE.CylinderGeometry(r, r, h, 10, 1, true).translate(0, h / 2, 0), c, x, y, z, { transparent: true, opacity: 0.25, blending: THREE.AdditiveBlending, depthWrite: false, side: THREE.DoubleSide, fog: false });
  const dummy = new THREE.Object3D(), small = [], taken = [];
  const plant = ([b, g], at, tiny, shade = 1.3) => { if (!tiny) for (const [x, z, s] of at) shades.push([x, z, shade * s * 1.5]); for (const [parts, m] of [[b, bodyM], [g, glowM]]) { if (!parts.length || !at.length) continue; const I = new THREE.InstancedMesh(mergeGeometries(parts), m, at.length); at.forEach(([x, z, s, y], i) => { dummy.position.set(x, y ?? height(x, z) - 0.12 * s, z); dummy.rotation.set(0, hash(x, z) * 6.28, 0); dummy.scale.setScalar(s); dummy.updateMatrix(); I.setMatrixAt(i, dummy.matrix); }); I.frustumCulled = false; I.userData.soft = !!tiny; group.add(I); if (tiny) small.push(I); } };
  const scatter = (n, r, s0, s1, extra) => { const o = [], R = r >= 1 ? rnd : loose; for (let t = 0; t < n * 14 && o.length < n; t++) { const a = R() * 6.283, d = Math.sqrt(R()) * EDGE, x = CENTRE[0] + Math.cos(a) * d, z = CENTRE[1] + Math.sin(a) * d; if (far(x, z, CENTRE) > EDGE - 4 || Math.hypot(x, z) < 48 + r || !clear(x, z, r) || (extra && !extra(x, z)) || (r >= 1 && taken.some((p) => far(x, z, p) < r + p[2]))) continue; if (r >= 1) taken.push([x, z, r]); o.push([x, z, lerp(s0, s1, R())]); } return o; };
  const bouncer = (x, z, v, o, y = height(x, z)) => { const b = { x, z, y, v, o, t: 0 }; bouncers.push(b); return b; };

  // ---- the ship's lift, and the legs it stands on
  const lift = beam(LIFT[0], GROUND, LIFT[1], '#8fe3ff', 1.7, 8); lift.material.fog = true;
  prop([paint(cyl(2, 2.2, 0.14, 16), metal, 1, [0, 0.05, 0])], [paint(new THREE.TorusGeometry(1.8, 0.07, 5, 24).rotateX(Math.PI / 2), '#8fe3ff', 1.6, [0, 0.16, 0])], LIFT[0], GROUND, LIFT[1]); lamp(LIFT[0], LIFT[1], '#8fe3ff', 11, 1.6);
  for (const [x, z] of [[-7, -20], [7, -20], [-9, 24], [9, 24]]) { prop([paint(cyl(0.5, 0.7, 6, 7), '#6d6a92', 1, [0, 3, 0]), paint(cyl(1.8, 2.1, 0.4, 9), '#37345a', 1, [0, 0.2, 0])], [], x, GROUND, z); solid(x, GROUND, z, 1.5, 5, 1.5); }
  solid(0, GROUND + 3.4, -4, 24, 14, 100); for (const p of PARTS) solid(...p);

  // ---- ground: tint(q, x, y, z, n) picks the colour, then light from the sky and every lamp nearby is baked in
  let grass; function ground(tint, sun = [-0.35, 0.8, -0.45], base = 0.42, lush = () => 1) {
    const pic = new Uint8Array(NX * NZ * 4);
    const P = [], C = [], v = (i, j) => [X0 + i * CELL, H[j * NX + i], Z0 + j * CELL], n = new THREE.Vector3(), e1 = new THREE.Vector3(), e2 = new THREE.Vector3(), dir = new THREE.Vector3(...sun).normalize(), q = new THREE.Color();
    for (let j = 0; j < NZ - 1; j++) for (let i = 0; i < NX - 1; i++) for (const t of [[[i, j], [i, j + 1], [i + 1, j]], [[i + 1, j], [i, j + 1], [i + 1, j + 1]]]) {
      const [a, b, c] = t.map((p) => v(...p)); n.crossVectors(e1.set(b[0] - a[0], b[1] - a[1], b[2] - a[2]), e2.set(c[0] - a[0], c[1] - a[1], c[2] - a[2])).normalize(); const x = (a[0] + b[0] + c[0]) / 3, y = (a[1] + b[1] + c[1]) / 3, z = (a[2] + b[2] + c[2]) / 3;
      tint(q, x, y, z, n); const l = (base + 0.75 * Math.max(0, n.dot(dir))) * (0.9 + hash(i, j) * 0.2);
      let r = q.r * l, g = q.g * l, bl = q.b * l; for (const [lx, lz, lc, reach, k] of lamps) { if (Math.abs(lx - x) > reach || Math.abs(lz - z) > reach) continue; const d = Math.hypot(lx - x, lz - z); if (d < reach) { const f = (1 - d / reach) ** 2 * k * 0.55; r += lc.r * f * (0.35 + q.r); g += lc.g * f * (0.35 + q.g); bl += lc.b * f * (0.35 + q.b); } }
      if (t[0][0] === i) { const o = (j * NX + i) * 4; [r, g, bl].forEach((v, k) => { pic[o + k] = Math.min(255, Math.sqrt(Math.max(0, v)) * 255); }); pic[o + 3] = n.y < 0.8 || Math.hypot(x, z) < 21 || Math.hypot(x - 17, z) < 5 ? 0 : 255 * Math.max(0, Math.min(1, lush(x, y, z))); }
      P.push(...a, ...b, ...c); for (let k = 0; k < 3; k++) C.push(r, g, bl); }
    const G = new THREE.BufferGeometry(); G.setAttribute('position', new THREE.Float32BufferAttribute(P, 3)); G.setAttribute('color', new THREE.Float32BufferAttribute(C, 3)); const w = (NX - 1) * CELL, d = (NZ - 1) * CELL; group.add(new THREE.Mesh(G, groundMaterial(style, shadeMap(low, shades, X0, Z0, w, d, [-sun[0], -sun[2]]), X0, Z0, w, d))); G.computeVertexNormals(); group.add(catcher(G)); grass = makeGrass(style, low, H, pic, NX, NZ, X0, Z0, CELL); group.add(grass);
  }

  // ---- sky. extra: shader lines that may add to colour c, with v = direction, y = height, t = time, k = wake
  let skyM, sky, dots, dotM;
  const vec = (c) => { const q = new THREE.Color(c); return `vec3(${q.r.toFixed(3)},${q.g.toFixed(3)},${q.b.toFixed(3)})`; };
  function makeSky(horizon, top, extra, stars = 0.8) {
    skyM = new THREE.ShaderMaterial({ side: THREE.BackSide, depthWrite: false, fog: false, uniforms: { t: { value: 0 }, wake: { value: 0 } }, vertexShader: 'varying vec3 d;void main(){d=position;vec4 p=projectionMatrix*mat4(mat3(viewMatrix))*vec4(position,1.);gl_Position=p.xyww;}',
      fragmentShader: `varying vec3 d;uniform float t,wake;float h(vec3 p){return fract(sin(dot(p,vec3(12.9,78.2,37.7)))*43758.5);}
        void main(){vec3 v=normalize(d);float y=max(v.y,0.);vec3 c=mix(${vec(horizon)},${vec(top)},smoothstep(0.,.55,y));
        ${extra}
        c+=step(.9975,h(floor(v*190.)))*smoothstep(.05,.3,y)*vec3(.8,.85,1.)*${stars.toFixed(2)};gl_FragColor=vec4(c,1.);
        #include <tonemapping_fragment>
        #include <colorspace_fragment>
        }` });
    sky = new THREE.Mesh(new THREE.SphereGeometry(500, 24, 14), skyM); sky.frustumCulled = false; sky.renderOrder = -10; group.add(sky);
  }
  // ---- sparks, snow or fireflies that surround the player. drift is metres a second
  function makeDots(color, count, drift, size = 40, twinkle = 1) {
    const N = low ? Math.round(count * 0.45) : count, fp = new Float32Array(N * 3); for (let i = 0; i < N * 3; i++) fp[i] = loose(); const fg = new THREE.BufferGeometry(); fg.setAttribute('position', new THREE.BufferAttribute(fp, 3));
    dotM = new THREE.ShaderMaterial({ transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, uniforms: { t: { value: 0 }, c: { value: new THREE.Vector3() }, k: { value: 1 } }, vertexShader: `uniform float t,k;uniform vec3 c;varying float a;void main(){vec3 s=vec3(50.,18.,50.);vec3 p=position*s+vec3(${drift.map((q) => q.toFixed(2)).join(',')})*t*(.6+.8*fract(position.x*37.))+vec3(sin(t*.7+position.y*40.),0.,cos(t*.6+position.z*44.));p=mod(p-c+s*.5,s)-s*.5+c;a=mix(1.,.5+.5*sin(t*3.+position.x*90.),${twinkle.toFixed(2)});vec4 q=viewMatrix*vec4(p,1.);gl_Position=projectionMatrix*q;gl_PointSize=k*${size.toFixed(1)}/max(1.,-q.z);}`,
      fragmentShader: `varying float a;void main(){float d=length(gl_PointCoord-.5)*2.;gl_FragColor=vec4(${vec(color)}*smoothstep(1.,0.,d)*a,1.);}` });
    dots = new THREE.Points(fg, dotM); dots.frustumCulled = false; group.add(dots);
  }
  // A small round robot, in the shape of Moss, painted to order.
  const robot = (x, z, body, band, eyes, extra = [], glows = []) => { const y = height(x, z), o = prop([paint(ball(0.62, 1), body, 1, [0, 0.95, 0], null, [1, 0.95, 0.9]), paint(cyl(0.66, 0.66, 0.16, 10), band, 1, [0, 0.8, 0]), paint(box(0.24, 0.34, 0.3), '#4c5468', 1, [-0.28, 0.17, 0]), paint(box(0.24, 0.34, 0.3), '#4c5468', 1, [0.28, 0.17, 0]), paint(cyl(0.06, 0.06, 0.7, 5), '#4c5468', 1, [0.72, 0.8, -0.1], [0.5, 0, 0.3]), paint(cyl(0.06, 0.06, 0.7, 5), '#4c5468', 1, [-0.72, 0.8, -0.1], [0.5, 0, -0.3]), ...extra], [paint(ball(0.12), eyes, 1.7, [-0.2, 1.1, -0.52]), paint(ball(0.12), eyes, 1.7, [0.2, 1.1, -0.52]), ...glows], x, y, z); solid(x, y, z, 1, 1.8, 1); return { o, x, y, z }; };
  const base = {
    group, height, solids, bouncers, WATER: -999, inBounds: (x, z) => far(x, z, CENTRE) < EDGE + 6, glowM, bodyM,
    tickBase(dt, T, wake, eye, outside, px, folk = [], P) {
      if (grass) { grass.visible = outside; grass.update(P || { pos: eye }, fog); }
      if (skyM) { skyM.uniforms.t.value = T; skyM.uniforms.wake.value += (wake - skyM.uniforms.wake.value) * Math.min(1, dt); sky.position.copy(eye); }
      if (dotM) { dotM.uniforms.t.value = T; dotM.uniforms.c.value.copy(eye); dotM.uniforms.k.value = px; dots.visible = outside; }
      small.forEach((p) => { p.visible = outside; }); lift.material.opacity = 0.22 + Math.sin(T * 3) * 0.06;
      for (const f of folk) { f.o.position.y = f.y + Math.abs(Math.sin(T * 1.6)) * 0.05; f.o.rotation.y = Math.atan2(-(eye.x - f.x), -(eye.z - f.z)); }
      for (const b of bouncers) { b.t = Math.max(0, b.t - dt * 2.2); }
    },
  };
  return { group, height, solid, solids, prop, lamp, glow, beam, plant, scatter, bouncer, ground, makeSky, makeDots, robot, base, shades, rnd, bodyM, glowM };
}
