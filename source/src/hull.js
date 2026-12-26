// The outside of your ship, at its real size: a long body with a glass bridge at the front, swept wings, two big engines and
// a hangar at the back. It is one smooth skin with panels, plus a handful of parts, all joined into three meshes.
import * as THREE from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { detail, edges } from './detail.js';

const V = (x, y, z) => new THREE.Vector3(x, y, z), hash = (a, b) => { const s = Math.sin(a * 127.1 + b * 311.7) * 43758.5453; return s - Math.floor(s); }, sm = (a, b, x) => { const t = Math.min(1, Math.max(0, (x - a) / (b - a))); return t * t * (3 - 2 * t); };
const WHITE = '#eceaf4', PALE = '#c9c8dc', GREY = '#74729a', DARK = '#36345a', CORAL = '#ff6a4c', GOLD = '#ffc04a';
// where the body is: place along the ship, half width, height above and below the middle, height of the middle
const BODY = [[-63, 0.3, 0.3, 0.3, 0.1], [-61, 1.7, 1.0, 0.9, 0.2], [-55, 4.4, 2.3, 1.9, 0.5], [-46, 7.4, 3.6, 2.9, 0.8], [-34, 10, 5, 4, 1], [-18, 11.6, 5.8, 4.8, 1.2], [2, 13, 6.2, 5.1, 1.3], [22, 13.6, 6.4, 5.2, 1.4], [38, 12.2, 5.9, 4.8, 1.5], [48, 10, 5, 4.2, 1.6], [51, 9.2, 4.6, 3.9, 1.6]];
const at = (z) => { let i = 0; while (i < BODY.length - 2 && z > BODY[i + 1][0]) i++; const g = (k) => BODY[Math.max(0, Math.min(BODY.length - 1, k))], a = g(i - 1), b = g(i), c = g(i + 1), d = g(i + 2), t = (z - b[0]) / (c[0] - b[0]); return [1, 2, 3, 4].map((k) => { const m0 = (c[k] - a[k]) / Math.max(0.01, c[0] - a[0]) * (c[0] - b[0]), m1 = (d[k] - b[k]) / Math.max(0.01, d[0] - b[0]) * (c[0] - b[0]), t2 = t * t, t3 = t2 * t; return b[k] * (2 * t3 - 3 * t2 + 1) + m0 * (t3 - 2 * t2 + t) + c[k] * (3 * t2 - 2 * t3) + m1 * (t3 - t2); }); };
const pw = (v, n) => Math.sign(v) * Math.abs(v) ** n;
// a point on the skin. a: 0 is starboard, a quarter turn is the top. out: metres above the skin
const skinAt = (z, a, out = 0) => { const [w, u, d, y] = at(z), c = Math.cos(a), s = Math.sin(a), n = 0.78; return V(pw(c, n) * (w + out), y + pw(s, n) * ((s > 0 ? u : d) + out), z); };

// Rough boxes for the engines and wings, so nobody flies through them: [middle x, bottom, middle z, width, height, length]
export const PARTS = [-1, 1].flatMap((s) => [[s * 25, -3.6, 31, 8.6, 9.4, 46], [s * 17, -0.4, 22, 8, 2, 32], [s * 34, -0.6, 33, 10, 1.6, 18], [s * 42, -0.9, 37, 7, 1.6, 11]]);
export function makeHull(low) {
  const g = new THREE.Group(), solid = [], glow = [], glass = [], col = (c, k = 1) => new THREE.Color(c).multiplyScalar(k);
  const tint = (geo, c, k = 1) => { const n = geo.attributes.position.count, C = new Float32Array(n * 3), q = col(c, k); for (let i = 0; i < n; i++) C.set([q.r, q.g, q.b], i * 3); geo.setAttribute('color', new THREE.BufferAttribute(C, 3)); return geo; };
  const M4 = (x, y, z, r = [0, 0, 0]) => new THREE.Matrix4().makeRotationFromEuler(new THREE.Euler(...r)).setPosition(x, y, z);
  const put = (geo, c, x, y, z, r, to = solid, k = 1) => { edges(geo); geo = geo.index ? geo.toNonIndexed() : geo; geo.applyMatrix4(M4(x, y, z, r)); geo.deleteAttribute('uv'); to.push(tint(geo, c, k)); return geo; };
  const box = (w, h, d) => new THREE.BoxGeometry(w, h, d), cyl = (a, b, h, s = 24, open) => new THREE.CylinderGeometry(a, b, h, s, 1, !!open);
  // a smooth skin from any f(u, v), cut into panels of pu by pv cells
  const skin = (f, nu, nv, color, [pu, pv] = [2, 2], flip = 1, to = solid) => {
    const P = [], N = [], C = [], E = [], e = 0.004, pt = Array.from({ length: nu + 1 }, (_, i) => Array.from({ length: nv + 1 }, (_, j) => f(i / nu, j / nv))), nm = pt.map((r, i) => r.map((_, j) => { const u = Math.min(1 - e, Math.max(e, i / nu)), v = j / nv; return f(u + e, v).sub(f(u - e, v)).cross(f(u, v + e).sub(f(u, v - e))).normalize().multiplyScalar(flip); }));
    for (let i = 0; i < nu; i++) for (let j = 0; j < nv; j++) {
      const row = Math.floor(i / pu), a = pt[i][j], lu = a.distanceTo(pt[i + 1][j]), lv = a.distanceTo(pt[i][j + 1]), J = (j + (row % 2) * Math.floor(pv / 2)) % pv, q = col(color((i + 0.5) / nu, (j + 0.5) / nv, a)).multiplyScalar(0.93 + 0.12 * hash(row, Math.floor((j + (row % 2) * Math.floor(pv / 2)) / pv)));
      const k = flip > 0 ? [[0, 0], [1, 0], [1, 1], [0, 0], [1, 1], [0, 1]] : [[0, 0], [1, 1], [1, 0], [0, 0], [0, 1], [1, 1]]; for (const [x, y] of k) { const p = pt[i + x][j + y], n = nm[i + x][j + y]; P.push(p.x, p.y, p.z); N.push(n.x, n.y, n.z); C.push(q.r, q.g, q.b); E.push((i % pu + x) * lu, (J + y) * lv, -pu * lu, pv * lv); }
    }
    const b = new THREE.BufferGeometry(); for (const [n, d, s] of [['position', P, 3], ['normal', N, 3], ['color', C, 3], ['e', E, 4]]) b.setAttribute(n, new THREE.Float32BufferAttribute(d, s)); to.push(b); return b;
  };
  const TAU = Math.PI * 2, NU = low ? 58 : 76, NV = 48, Z0 = -63, LEN = 114;

  // ---- the body
  skin((u, v) => skinAt(Z0 + LEN * u, v * TAU), NU, NV, (u, v) => { const z = Z0 + LEN * u, s = Math.sin(v * TAU), side = Math.abs(Math.cos(v * TAU)) > 0.72; if (z < -58.5) return DARK; if (z < -55.5) return CORAL; if (s < -0.62) return DARK; if (s < -0.28) return GREY; if (side && s < 0.06 && s > -0.28) return CORAL; if (z > 32 && z < 36) return CORAL; if (z > 47) return GREY; if (s > 0.93 && z > -26) return PALE; return WHITE; }, [2, 3], -1);
  // the raised deck along the back, with vents and domes
  skin((u, v) => { const z = -25 + 64 * u, k = Math.sin(Math.PI * Math.min(1, Math.max(0, u * 0.94 + 0.03))) ** 0.35, w = 5.4 * k, h = 1.9 * k, a = Math.PI * v, [, up, , y] = at(z); return V(pw(Math.cos(a), 0.6) * w, y + up - 0.7 + pw(Math.sin(a), 0.6) * h, z); }, 26, 16, (u, v) => (v > 0.3 && v < 0.7 ? (Math.floor(u * 13) % 4 === 1 ? CORAL : PALE) : GREY), [2, 4], -1);
  // the bridge: a long glass canopy with ribs, right behind the nose
  const can = (u, v, o = 0) => { const z = -51 + 21 * u, k = Math.sin(Math.PI * (0.04 + 0.92 * u)) ** 0.62, a = Math.PI * v, [, up, , y] = at(z); return V(Math.cos(a) * (4.5 * k + o), y + up * 0.72 + Math.sin(a) * (3.4 * k + o), z); };
  skin((u, v) => can(u, v), 24, 18, () => '#16305e', [6, 6], -1, glass); for (const u of [0.02, 0.2, 0.4, 0.6, 0.8, 0.98]) skin((q, v) => can(Math.min(0.999, Math.max(0.001, u + (q - 0.5) * 0.022)), v, 0.12), 2, 18, () => WHITE, [2, 18], -1); for (const v of [0.24, 0.5, 0.76]) skin((u, q) => can(u, v + (q - 0.5) * 0.03, 0.1), 24, 2, () => WHITE, [24, 2], -1);
  // lit windows along each side, two decks of them, and running lights under the edge
  const win = (z, a, w, h, c, k) => { const p = skinAt(z, a, 0.05), s = Math.sign(Math.cos(a)), t = skinAt(z, a + 0.02 * s, 0.05).sub(p).normalize(), f = skinAt(z + 0.3, a, 0.05).sub(p).normalize(), n = t.clone().cross(f).multiplyScalar(-s).normalize(); for (const [W, H, D, to, cc, kk] of [[w + 0.24, h + 0.24, 0.03, solid, DARK, 1], [w, h, 0.07, glow, c, k]]) { const b = put(box(W, H, D), cc, 0, 0, 0, [0, 0, 0], to, kk); b.applyMatrix4(new THREE.Matrix4().makeBasis(f, t, n.clone()).setPosition(p.x, p.y, p.z)); } };
  for (const s of [0, 1]) for (let i = 0; i < 34; i++) { const z = -40 + i * 2.05, up = (x) => (s ? Math.PI - x : x); if (z > -4 && z < 4 && !s) continue; if (hash(i, s) > 0.12) win(z, up(0.32), 1.15, 0.62, hash(i, s + 3) > 0.8 ? '#8fe3ff' : '#ffdca0', 1.5); if (i % 2 && z < 28 && hash(i, s + 5) > 0.2) win(z, up(0.62), 0.7, 0.5, '#ffdca0', 1.35); }
  // hatches, vents and small machinery on the skin
  for (let i = 0; i < 26; i++) { const z = -4 + hash(i, 1) * 48, a = 0.95 + hash(i, 2) * 0.35, s = i % 2 ? 1 : -1, p = skinAt(z, a); put(box(1 + hash(i, 3) * 1.6, 0.35 + hash(i, 4) * 0.5, 1.2 + hash(i, 5) * 2), [GREY, PALE, DARK][i % 3], p.x * s, p.y + 0.05, p.z, [0, 0, s * -0.32]); }
  for (let i = 0; i < 9; i++) { const z = -24 + i * 7; put(box(5, 0.5, 2.6), i % 2 ? GREY : DARK, 0, at(z)[3] - at(z)[2] - 0.05, z); put(box(1.2, 0.14, 0.4), '#8fe3ff', 0, at(z)[3] - at(z)[2] - 0.32, z, [0, 0, 0], glow, 1.5); }

  // ---- wings, tail fins, and the two big engines
  // a flat swept blade: root and tip are [x, y, front z, back z, thickness]
  const blade = (root, tip, c, n = 16, band = 0.8) => { const mid = (t) => root.map((q, i) => q + (tip[i] - q) * t), f = (u, v) => { const [x, y, a, b, h] = mid(u), t = v * TAU, k = (1 - Math.cos(t)) / 2; return V(x, y + Math.sin(t) * h * (0.35 + 0.65 * Math.sin(Math.PI * k ** 0.6)), a + (b - a) * k); }; return [f, n, band, c]; };
  const wing = (s) => { const r = [s * 9, 0.9, -2, 38, 1.5], t = [s * 45, -0.6, 32, 43, 0.35], [f, n] = blade(r, t); skin(f, n, 28, (u, v) => (v < 0.09 || v > 0.91 ? CORAL : u > 0.88 ? CORAL : v > 0.5 ? GREY : u > 0.5 && u < 0.56 ? GOLD : WHITE), [2, 4], -s); };
  const fin = (s) => { const f = (u, v) => { const x = s * (6 + u * 4.4), y = 6.4 + u * 10, a = 29 + u * 13, b = 48 + u * 4, k = (1 - Math.cos(v * TAU)) / 2; return V(x + Math.sin(v * TAU) * (0.55 - u * 0.35), y, a + (b - a) * k); }; skin(f, 8, 20, (u, v) => (u > 0.78 ? GOLD : v < 0.12 || v > 0.88 ? WHITE : CORAL), [2, 5], s); put(box(0.5, 0.25, 9), DARK, s * 10.45, 16.45, 47.4, [0, 0, 0]); put(new THREE.SphereGeometry(0.28, 10, 8), '#ff5a5a', s * 10.45, 16.75, 51, [0, 0, 0], glow, 2.4); };
  const POD = [[0, 3.1], [0.02, 3.9], [0.06, 4.35], [0.2, 4.7], [0.5, 4.75], [0.74, 4.3], [0.88, 3.7], [0.9, 3.95], [1, 3.4]], pr = (u) => { let i = 0; while (i < POD.length - 2 && u > POD[i + 1][0]) i++; const [a, b] = [POD[i], POD[i + 1]]; return b[1] * sm(a[0], b[0], u) + a[1] * (1 - sm(a[0], b[0], u)); };
  for (const s of [-1, 1]) {
    wing(s); fin(s); const px = s * 25, py = 0.9, z0 = 8, L = 46;
    skin((u, v) => V(px + Math.cos(v * TAU) * pr(u), py + Math.sin(v * TAU) * pr(u), z0 + L * u), 36, 28, (u, v) => (u < 0.05 ? DARK : u < 0.12 ? CORAL : u > 0.88 ? DARK : u > 0.7 && u < 0.74 ? CORAL : Math.sin(v * TAU) < -0.6 ? GREY : u > 0.28 && u < 0.46 && Math.sin(v * TAU) > 0.75 ? PALE : WHITE), [3, 4], -1);
    // the fan at the front of the engine
    put(cyl(3.1, 2.2, 2.2, 28, true).scale(-1, 1, 1), DARK, px, py, z0 + 1.1, [-Math.PI / 2, 0, 0]); put(cyl(3.05, 3.05, 0.1, 28), '#1b1938', px, py, z0 + 2.2, [Math.PI / 2, 0, 0]); for (let i = 0; i < 12; i++) put(box(0.5, 2.7, 0.12), GREY, px + Math.sin(i * 0.5236) * 1.6, py + Math.cos(i * 0.5236) * 1.6, z0 + 1.7, [0.45 * 0, 0.5, -i * 0.5236]); put(new THREE.SphereGeometry(0.75, 16, 10), CORAL, px, py, z0 + 1.5); put(new THREE.TorusGeometry(3.0, 0.1, 8, 36), '#8fe3ff', px, py, z0 + 0.35, [0, 0, 0], glow, 1.3);
    // the exhaust: rings going in, with the fire at the end
    for (const [r, z, c] of [[3.35, 46, DARK], [2.9, 45.6, GREY]]) put(new THREE.TorusGeometry(r, 0.28, 8, 36), c, px, py, z0 + z); for (let i = 0; i < 16; i++) put(box(0.35, 0.16, 3), DARK, px + Math.cos(i * 0.3927) * 3.8, py + Math.sin(i * 0.3927) * 3.8, z0 + 43, [0, 0, i * 0.3927 + Math.PI / 2]);
    for (let i = 0; i < 5; i++) put(box(0.18, 0.5, 2.6), '#8fe3ff', px + s * (pr(0.4) + 0.02), py, z0 + 12 + i * 4, [0, 0, 0], glow, 1.3); put(box(2, 1.1, 16), GREY, px, py + 4.9, z0 + 22, [0, 0, 0]); put(box(1.2, 0.5, 12), DARK, px, py + 5.6, z0 + 22, [0, 0, 0]);
    // wing tips with coloured lights, flaps, and a cannon under each wing
    put(box(0.45, 2, 6.5), WHITE, s * 45.1, 0.1, 38.6, [0, 0, s * -0.12]); put(new THREE.SphereGeometry(0.34, 12, 8), s < 0 ? '#ff4a4a' : '#4dff8a', s * 45.1, 1.2, 35.6, [0, 0, 0], glow, 2.4);
    put(cyl(0.7, 0.8, 9, 14), GREY, s * 16.4, -1.6, 14, [Math.PI / 2, 0, 0]); put(cyl(0.32, 0.32, 5, 12), DARK, s * 16.4, -1.6, 7.6, [Math.PI / 2, 0, 0]); put(cyl(0.45, 0.45, 0.6, 12), CORAL, s * 16.4, -1.6, 5.2, [Math.PI / 2, 0, 0]);
    put(cyl(1.7, 1.9, 2.6, 20), DARK, s * 6.2, 4.4, 51.4, [Math.PI / 2, 0, 0]); put(cyl(1.35, 1.35, 0.1, 20), '#7fc8ff', s * 6.2, 4.4, 52.8, [Math.PI / 2, 0, 0], glow, 2.2);
  }
  // ---- the back: a flat plate with the hangar door in it
  put(cyl(1, 1, 0.6, 40).scale(9.1, 1, 4.25), DARK, 0, 1.95, 51.1, [Math.PI / 2, 0, 0]); put(box(12.4, 5, 0.5), GREY, 0, 0.6, 51.6); put(box(11.2, 4.1, 0.3), '#5d7fc4', 0, 0.55, 51.85); for (let i = 0; i < 4; i++) put(box(11.2, 0.12, 0.2), DARK, 0, -0.9 + i * 0.95, 51.98); for (const [x, y, w, h] of [[0, 2.85, 11.9, 0.2], [0, -1.75, 11.9, 0.2], [-5.9, 0.55, 0.2, 4.7], [5.9, 0.55, 0.2, 4.7]]) put(box(w, h, 0.2), GOLD, x, y, 52, [0, 0, 0], glow, 1.3);
  // ---- the boarding arm over the landing light, a dish, masts, and guns that never fire
  put(new THREE.CapsuleGeometry(1.9, 5, 8, 20), WHITE, 14.6, 0, 0, [0, 0, Math.PI / 2]); put(cyl(2.3, 2.3, 0.7, 28), CORAL, 17, -1.3, 0); put(cyl(1.9, 1.9, 0.5, 28), DARK, 17, -1.75, 0); put(new THREE.TorusGeometry(1.95, 0.12, 8, 32), '#8fe3ff', 17, -2, 0, [Math.PI / 2, 0, 0], glow, 1.7);
  put(cyl(0.3, 0.5, 2.4, 12), GREY, 0, 10.1, 24); put(new THREE.SphereGeometry(2.1, 24, 8, 0, TAU, 0, 1.15), WHITE, 0, 11.5, 23.2, [Math.PI - 0.6, 0, 0]); put(cyl(0.06, 0.06, 2, 6), DARK, 0, 12.2, 22.6, [-0.6, 0, 0]); put(cyl(0.09, 0.2, 7, 8), GREY, 0, 12.2, -10); put(box(2.6, 0.1, 0.1), GREY, 0, 13.4, -10); put(box(1.6, 0.1, 0.1), GREY, 0, 14.4, -10);
  for (const [x, z] of [[-3.2, -18], [3.2, -18], [-3.2, 8], [3.2, 8]]) { const y = at(z)[3] + at(z)[1] + 0.8; put(new THREE.SphereGeometry(1, 16, 8, 0, TAU, 0, 1.6), GREY, x, y, z); for (const s of [-0.3, 0.3]) put(cyl(0.12, 0.12, 2.6, 8), DARK, x + s, y + 0.7, z - 1.2, [Math.PI / 2 - 0.2, 0, 0]); }

  // ---- the ship's name down each side
  const c = document.createElement('canvas'); c.width = 1024; c.height = 128; const q = c.getContext('2d'); q.fillStyle = '#36345a'; q.font = '900 104px "Arial Black", Arial, sans-serif'; q.textAlign = 'center'; q.textBaseline = 'middle'; q.fillText('STARSHIP CREW', 512, 68, 1000); const map = new THREE.CanvasTexture(c); map.colorSpace = THREE.SRGBColorSpace; map.anisotropy = 8;
  for (const s of [0, 1]) { const P = [], U = [], I = [], n = 24, m = 5; for (let i = 0; i <= n; i++) for (let j = 0; j <= m; j++) { const z = -34 + 27 * (i / n), a = 0.86 + 0.24 * (j / m), p = skinAt(z, s ? Math.PI - a : a, 0.07); P.push(p.x, p.y, p.z); U.push(s ? i / n : 1 - i / n, j / m); } for (let i = 0; i < n; i++) for (let j = 0; j < m; j++) { const k = i * (m + 1) + j; I.push(k, k + 1, k + m + 1, k + 1, k + m + 2, k + m + 1); } const b = new THREE.BufferGeometry(); b.setAttribute('position', new THREE.Float32BufferAttribute(P, 3)); b.setAttribute('uv', new THREE.Float32BufferAttribute(U, 2)); b.setIndex(I); b.computeVertexNormals(); const o = new THREE.Mesh(b, new THREE.MeshLambertMaterial({ map, transparent: true, side: THREE.DoubleSide, depthWrite: false, polygonOffset: true, polygonOffsetFactor: -2 })); g.add(o); }

  const look = { bevel: 0.09, groove: 0.045, grain: 0.1, size: 0.6 }, skinM = detail(new THREE.MeshPhongMaterial({ vertexColors: true, specular: '#5a5a78', shininess: 38 }), look), glassM = new THREE.MeshPhongMaterial({ vertexColors: true, specular: '#cfe6ff', shininess: 120, emissive: '#0d2a5c' });
  g.add(new THREE.Mesh(mergeGeometries(solid), skinM), new THREE.Mesh(mergeGeometries(glow), new THREE.MeshBasicMaterial({ vertexColors: true })), new THREE.Mesh(mergeGeometries(glass), glassM));
  // engine fire, which dies down once the ship has landed
  const fire = new THREE.MeshBasicMaterial({ color: col('#7fc8ff', 2.6) }), flame = new THREE.ShaderMaterial({ transparent: true, depthWrite: false, side: THREE.DoubleSide, blending: THREE.AdditiveBlending, uniforms: { t: { value: 0 }, k: { value: 1 } }, vertexShader: 'varying vec2 u;varying float f;void main(){u=uv;vec4 p=modelViewMatrix*vec4(position,1.);f=abs(dot(normalize(normalMatrix*normal),normalize(-p.xyz)));gl_Position=projectionMatrix*p;}', fragmentShader: 'varying vec2 u;varying float f;uniform float t,k;void main(){float a=pow(u.y,1.7)*pow(f,1.4)*(.8+.2*sin(t*50.+u.y*30.));gl_FragColor=vec4(mix(vec3(.15,.4,1.),vec3(.8,.95,1.),u.y*u.y)*a*k,1.);}' });
  for (const [x, y, z, r, l] of [[-25, 0.9, 53.4, 2.75, 20], [25, 0.9, 53.4, 2.75, 20], [-6.2, 4.4, 52.9, 1.2, 8], [6.2, 4.4, 52.9, 1.2, 8]]) { const d = new THREE.Mesh(new THREE.CircleGeometry(r, 32), fire); d.position.set(x, y, z); const f = new THREE.Mesh(new THREE.CylinderGeometry(r, r * 0.12, l, 24, 1, true).rotateX(-Math.PI / 2).translate(0, 0, l / 2), flame); f.position.copy(d.position); f.userData.flame = 1; g.add(d, f); }
  const beacon = new THREE.Mesh(new THREE.SphereGeometry(0.4, 12, 8), new THREE.MeshBasicMaterial({ color: col('#ff5a5a', 3) })); beacon.position.set(0, 15.9, -10); g.add(beacon);
  g.userData.beacon = beacon; g.userData.tick = (T, landed) => { flame.uniforms.t.value = T; fire.color.copy(col('#7fc8ff', landed ? 0.35 : 2.6)); for (const o of g.children) if (o.userData.flame) o.visible = !landed; }; return g;
}
