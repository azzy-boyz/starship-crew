// Building kit: rooms are made of simple shapes whose lighting is baked into
// vertex colours at load time, so the ship looks lit but costs almost nothing to draw.
import * as THREE from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';

import { detail, edges, isRound } from './detail.js';

export const rand = (() => { let s = 1337; return () => ((s = (s * 16807) % 2147483647) / 2147483647); })();
export const colliders = [];       // {x0,x1,y0,y1,z0,z1,on}
const col = (c) => new THREE.Color(c);
const T = 0.2;                      // wall thickness

// Floors are a little glossy: each lamp shows up in them as a soft streak, stronger when you look along the floor.
const SHINE = `if(vE.z<0.){vec3 v=normalize(vO-cameraPosition);float t=lampH/max(.02,-v.y);vec2 h=vO.xz+v.xz*t;float fr=.05+.55*pow(1.-abs(v.y),3.),bl=.1+t*.03;for(int i=0;i<6;i++){vec2 o=max(vec2(0.),abs(h-lampAt[i].xy)-lampAt[i].zw)/bl;diffuseColor.rgb+=diffuse*lampC[i]*exp(-dot(o,o))*fr*(.75+.5*dn(vO*9.));}}`;
const DIRS = [];
for (let i = 0; i < 16; i++) {      // even spread of directions for soft shading
  const y = 1 - (2 * i + 1) / 16, r = Math.sqrt(1 - y * y), a = i * 2.39996;
  DIRS.push([Math.cos(a) * r, y, Math.sin(a) * r]);
}

function trace(occ, ox, oy, oz, dx, dy, dz, max, any) {
  let best = max;
  const ix = 1 / (dx || 1e-9), iy = 1 / (dy || 1e-9), iz = 1 / (dz || 1e-9);
  for (let i = 0; i < occ.length; i += 6) {
    let a = (occ[i] - ox) * ix, b = (occ[i + 1] - ox) * ix;
    let lo = a < b ? a : b, hi = a < b ? b : a;
    a = (occ[i + 2] - oy) * iy; b = (occ[i + 3] - oy) * iy;
    if (a > b) { const t = a; a = b; b = t; }
    if (a > lo) lo = a; if (b < hi) hi = b;
    a = (occ[i + 4] - oz) * iz; b = (occ[i + 5] - oz) * iz;
    if (a > b) { const t = a; a = b; b = t; }
    if (a > lo) lo = a; if (b < hi) hi = b;
    if (lo > 0 && lo <= hi && lo < best) { best = lo; if (any) return lo; }
  }
  return best;
}

export class Room {
  constructor(d) {
    Object.assign(this, { ambient: '#8fa6d8', ambientI: 0.34, lights: [], openings: [], parts: [], glow: [], occ: [] }, d);
    this.power = 0; this.powerTarget = 0;
  }
  contains(x, z) { return x >= this.x0 && x <= this.x1 && z >= this.z0 && z <= this.z1; }

  collide(cx, cy, cz, sx, sy, sz) {
    const c = { x0: cx - sx / 2, x1: cx + sx / 2, y0: cy - sy / 2, y1: cy + sy / 2, z0: cz - sz / 2, z1: cz + sz / 2, on: true };
    colliders.push(c); return c;
  }
  occlude(cx, cy, cz, sx, sy, sz) {
    this.occ.push(cx - sx / 2, cx + sx / 2, cy - sy / 2, cy + sy / 2, cz - sz / 2, cz + sz / 2);
  }

  // y is the BOTTOM of the shape, which makes furniture easy to stack.
  box(x, y, z, sx, sy, sz, color, o = {}) {
    const seg = o.seg || 0.6, n = (s) => Math.min(40, Math.max(1, Math.ceil(s / seg)));
    const g = new THREE.BoxGeometry(sx, sy, sz, n(sx), n(sy), n(sz));
    const m = new THREE.Matrix4().makeRotationFromEuler(new THREE.Euler(o.rx || 0, o.ry || 0, o.rz || 0)).setPosition(x, y + sy / 2, z);
    edges(g); g.applyMatrix4(m);
    const c = Math.abs(Math.cos(o.ry || 0)), s = Math.abs(Math.sin(o.ry || 0));
    const ex = sx * c + sz * s, ez = sx * s + sz * c;
    // anything you can see and could bump into is solid, unless it is marked thin (small or soft) or open
    if (o.solid || (!o.glow && !o.thin && !o.open && y < 1.65 && y + sy > 0.42)) this.collide(x, y + sy / 2, z, o.rz || o.rx ? Math.max(ex, 0.1) : ex, sy, ez);
    if (!o.glow && !o.thin && !o.rx && !o.rz && sx * sy * sz > 0.01) this.occlude(x, y + sy / 2, z, ex, sy, ez);
    (o.glow ? this.glow : this.parts).push({ g, c: col(color), k: o.glow || 1 });
    return this;
  }
  shape(geo, x, y, z, color, o = {}) {
    const flat = !isRound(geo) && geo.type !== 'BoxGeometry'; edges(geo); let g = geo.index ? geo.toNonIndexed() : geo;
    if (o.rx || o.ry || o.rz) g.applyMatrix4(new THREE.Matrix4().makeRotationFromEuler(new THREE.Euler(o.rx || 0, o.ry || 0, o.rz || 0)));
    if (o.scale) g.scale(...o.scale);
    g.translate(x, y, z); if (flat) g.computeVertexNormals();
    g.computeBoundingBox();
    const b = g.boundingBox, s = b.getSize(new THREE.Vector3()), m = b.getCenter(new THREE.Vector3());
    if (o.solid || (!o.glow && !o.thin && !o.open && b.min.y < 1.65 && b.max.y > 0.42)) this.collide(m.x, m.y, m.z, s.x * 0.9, s.y, s.z * 0.9);
    if (!o.glow && !o.thin && s.x * s.y * s.z > 0.02) this.occlude(m.x, m.y, m.z, s.x * 0.7, s.y * 0.95, s.z * 0.7);
    (o.glow ? this.glow : this.parts).push({ g, c: col(color), k: o.glow || 1 });
    return this;
  }
  // y is the bottom here too
  cyl(x, y, z, r0, r1, h, color, o = {}) {
    return this.shape(new THREE.CylinderGeometry(r1, r0, h, o.sides || 20, Math.max(1, Math.ceil(h / 0.6)), !!o.open), x, y + h / 2, z, color, o);
  }

  onWall(side, along, y, depth, len, h, thick, color, o) {   // depth = distance in from the wall plane
    const d = depth + thick / 2;
    if (side === 'n') return this.box(along, y, this.z0 + d, len, h, thick, color, o);
    if (side === 's') return this.box(along, y, this.z1 - d, len, h, thick, color, o);
    if (side === 'w') return this.box(this.x0 + d, y, along, thick, h, len, color, o);
    return this.box(this.x1 - d, y, along, thick, h, len, color, o);
  }

  shell() {
    const { x0, x1, z0, z1, h } = this, w = x1 - x0, d = z1 - z0, cx = (x0 + x1) / 2, cz = (z0 + z1) / 2;
    // floor tiles
    const base = col(this.floor);
    const q = this.tile || 1, nx = Math.round(w / q), nz = Math.round(d / q);
    for (let i = 0; i < nx; i++) for (let j = 0; j < nz; j++) {
      const g = new THREE.PlaneGeometry(w / nx, d / nz, 3, 3).rotateX(-Math.PI / 2).translate(x0 + (i + 0.5) * w / nx, 0, z0 + (j + 0.5) * d / nz);
      { const uv = g.attributes.uv, n = uv.count, E = new Float32Array(n * 4); for (let v = 0; v < n; v++) E.set([uv.getX(v) * w / nx, uv.getY(v) * d / nz, -w / nx, d / nz], v * 4); g.setAttribute('e', new THREE.BufferAttribute(E, 4)); }
      const k = 0.9 + rand() * 0.16 + ((i + j) % 2 ? 0.05 : 0);
      this.parts.push({ g, c: base.clone().multiplyScalar(k), k: 1 });
    }
    this.occlude(cx, -0.25, cz, w, 0.5, d);
    this.box(cx, h, cz, w, 0.2, d, this.ceil || '#5b6684', { seg: 0.8 });
    for (const s of ['n', 's', 'w', 'e']) this.wall(s);
    for (const l of this.lights) {
      const lw = l.w ?? 1.6, ld = l.d ?? 0.35;
      if (!l.bare) {
        this.box(l.x, h - 0.1, l.z, lw + 0.16, 0.1, ld + 0.16, '#3b4560', { thin: true });
        this.box(l.x, h - 0.12, l.z, lw, 0.04, ld, l.color, { glow: 1.7 });
      }
    }
  }
  wall(side) {
    const hz = side === 'n' || side === 's', a = hz ? this.x0 : this.z0, b = hz ? this.x1 : this.z1, h = this.h;
    const ops = this.openings.filter((o) => o.side === side).sort((p, q) => p.at - q.at);
    let cur = a;
    const solid = (p, q) => {
      if (q - p < 0.02) return;
      const m = (p + q) / 2, len = q - p;
      this.onWall(side, m, 0, 0, len, h, T, this.wallC, { solid: true });
      this.onWall(side, m, 0, T, len, 0.22, 0.05, this.trim, { thin: true });
      this.onWall(side, m, 1.05, T, len, 0.12, 0.03, this.accent, { thin: true });
      this.onWall(side, m, h - 0.3, T, len, 0.3, 0.07, this.trim, { thin: true });
      const n = Math.max(1, Math.round(len / 2.2));
      for (let i = 0; i <= n; i++) {
        const at = Math.min(q - 0.08, Math.max(p + 0.08, p + (len * i) / n));
        this.onWall(side, at, 0, T, 0.16, h, 0.1, this.trim, { thin: true });
      }
    };
    for (const o of ops) {
      const p = o.at - o.w / 2, q = o.at + o.w / 2, top = o.top, bot = o.bottom || 0;
      solid(cur, p); cur = q;
      if (top < h) this.onWall(side, o.at, top, 0, o.w, h - top, T, this.wallC, { solid: true });
      if (bot > 0) {
        this.onWall(side, o.at, 0, 0, o.w, bot, T, this.wallC, {});
        this.onWall(side, o.at, bot, 0, o.w, 0.08, T + 0.12, this.trim, { thin: true });
        // invisible glass
        const t = 0.2, z = (p + q) / 2;
        const wx = side === 'w' ? this.x0 + t / 2 : this.x1 - t / 2, wz = side === 'n' ? this.z0 + t / 2 : this.z1 - t / 2;
        hz ? this.collide(z, h / 2, wz, o.w, h, t) : this.collide(wx, h / 2, z, t, h, o.w);
        const bars = o.bars ?? Math.round(o.w / 2.5);
        for (let i = 0; i <= bars; i++) this.onWall(side, p + 0.06 + ((o.w - 0.12) * i) / Math.max(1, bars), bot, 0, 0.12, top - bot, T + 0.05, this.trim, { thin: true });
        this.onWall(side, o.at, top - 0.1, 0, o.w, 0.1, T + 0.1, this.trim, { thin: true });
      }
    }
    solid(cur, b);
  }

  bake() {
    const amb = col(this.ambient).multiplyScalar(this.ambientI);
    const occ = new Float32Array(this.occ), L = this.lights.map((l) => ({ ...l, c: col(l.color), y: l.y ?? this.h - 0.22 }));
    // only the things close to a part, or between it and a lamp, can put it in the shade
    const some = (x0, x1, y0, y1, z0, z1) => { const o = []; for (let i = 0; i < occ.length; i += 6) if (occ[i] < x1 && occ[i + 1] > x0 && occ[i + 2] < y1 && occ[i + 3] > y0 && occ[i + 4] < z1 && occ[i + 5] > z0) for (let k = 0; k < 6; k++) o.push(occ[i + k]); return new Float32Array(o); };
    const geos = this.parts.map((p) => {
      p.g.computeBoundingBox(); const { min: a, max: b } = p.g.boundingBox, near = some(a.x - 1.65, b.x + 1.65, a.y - 1.65, b.y + 1.65, a.z - 1.65, b.z + 1.65), way = L.map((l) => { const lw = (l.w ?? 1.6) * 0.4, ld = (l.d ?? 0.35) * 0.4; return some(Math.min(a.x - 0.05, l.x - lw), Math.max(b.x + 0.05, l.x + lw), Math.min(a.y - 0.05, l.y), Math.max(b.y + 0.05, l.y), Math.min(a.z - 0.05, l.z - ld), Math.max(b.z + 0.05, l.z + ld)); });
      const P = p.g.attributes.position.array, N = p.g.attributes.normal.array, C = new Float32Array(P.length);
      for (let i = 0; i < P.length; i += 3) {
        const nx = N[i], ny = N[i + 1], nz = N[i + 2];
        const x = P[i] + nx * 0.03, y = P[i + 1] + ny * 0.03, z = P[i + 2] + nz * 0.03;
        let ao = 0;
        for (const d of DIRS) {
          let dx = nx + d[0] * 0.98, dy = ny + d[1] * 0.98, dz = nz + d[2] * 0.98;
          const l = 1 / (Math.hypot(dx, dy, dz) || 1);
          ao += trace(near, x, y, z, dx * l, dy * l, dz * l, 1.6, false) / 1.6;
        }
        ao = Math.pow(ao / DIRS.length, 1.25);
        const hemi = (0.8 + 0.2 * ny) * ao;
        let r = amb.r * hemi, g = amb.g * hemi, b = amb.b * hemi;
        for (const [li, l] of L.entries()) {
          const lw = (l.w ?? 1.6) * 0.4, ld = (l.d ?? 0.35) * 0.4;
          for (let s = -1; s <= 1; s++) {
            const dx = l.x + lw * s - x, dy = l.y - y, dz = l.z + ld * s - z, d2 = dx * dx + dy * dy + dz * dz;
            if (d2 > 260) continue;
            const d = Math.sqrt(d2) || 1, nd = (dx * nx + dy * ny + dz * nz) / d;
            const wrap = (nd + 0.15) / 1.15;       // slight wrap keeps shadows friendly
            if (wrap <= 0) continue;
            if (trace(way[li], x, y, z, dx / d, dy / d, dz / d, d - 0.25, true) < d - 0.25) continue;
            const e = (l.i * wrap) / (1 + d2 * 0.14) / 3 * (0.4 + 0.6 * ao);
            r += l.c.r * e; g += l.c.g * e; b += l.c.b * e;
          }
        }
        C[i] = p.c.r * r; C[i + 1] = p.c.g * g; C[i + 2] = p.c.b * b;
      }
      return finish(p.g, C);
    });
    const glow = this.glow.map((p) => {
      const n = p.g.attributes.position.count, C = new Float32Array(n * 3);
      for (let i = 0; i < n; i++) { C[i * 3] = p.c.r * p.k; C[i * 3 + 1] = p.c.g * p.k; C[i * 3 + 2] = p.c.b * p.k; }
      return finish(p.g, C);
    });
    const group = new THREE.Group();
    const lm = L.filter((l) => !l.bare).slice(0, 6), pad = (f, e) => Array.from({ length: 6 }, (_, i) => (lm[i] ? f(lm[i]) : e()));
    this.mat = detail(new THREE.MeshBasicMaterial({ vertexColors: true, fog: false }), { grain: 0.08, extra: SHINE, head: 'uniform vec4 lampAt[6];uniform vec3 lampC[6];uniform float lampH;', uniforms: { lampAt: { value: pad((l) => new THREE.Vector4(l.x, l.z, (l.w ?? 1.6) / 2, (l.d ?? 0.35) / 2), () => new THREE.Vector4(0, 0, 0, 0)) }, lampC: { value: pad((l) => l.c, () => new THREE.Color(0, 0, 0)) }, lampH: { value: this.h } } });
    this.glowMat = new THREE.MeshBasicMaterial({ vertexColors: true, fog: false });
    group.add(new THREE.Mesh(mergeGeometries(geos), this.mat));
    if (glow.length) group.add(new THREE.Mesh(mergeGeometries(glow), this.glowMat));
    this.parts = this.glow = null; this.group = group;
    return group;
  }
}
function finish(g, C) {
  if (!g.index) g.setIndex([...Array(g.attributes.position.count).keys()]);
  const o = new THREE.BufferGeometry();
  o.setAttribute('position', g.attributes.position); o.setAttribute('color', new THREE.BufferAttribute(C, 3)); o.setAttribute('e', g.attributes.e); o.setIndex(g.index);
  return o;
}
