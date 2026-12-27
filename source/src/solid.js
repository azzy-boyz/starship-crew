// Makes everything you can see in a world solid. Trees, buildings and big props already come with their own boxes. This looks
// at whatever is left at body height, such as fences, bushes, lamp posts and tables, and puts boxes there too.
import * as THREE from 'three';
import { LIFT } from './land.js';
const CELL = 0.5, LOW = 0.42, HIGH = 1.6, PART = 6, REACH = 5, M = new THREE.Matrix4(), A = new THREE.Vector3(), B = new THREE.Vector3(), C = new THREE.Vector3();

// calls f(x, y, z) for points spread over every triangle of a shape
function points(geo, mat, gap, f) {
  const P = geo.attributes.position, I = geo.index, n = I ? I.count : P.count;
  for (let i = 0; i < n; i += 3) {
    A.fromBufferAttribute(P, I ? I.getX(i) : i).applyMatrix4(mat); B.fromBufferAttribute(P, I ? I.getX(i + 1) : i + 1).applyMatrix4(mat); C.fromBufferAttribute(P, I ? I.getX(i + 2) : i + 2).applyMatrix4(mat);
    const L = Math.max(A.distanceTo(B), B.distanceTo(C), A.distanceTo(C)), S = Math.min(60, Math.max(1, Math.ceil(L / gap)));
    for (let s = 0; s <= S; s++) for (let t = 0; t <= S - s; t++) { const u = s / S, v = t / S, w = 1 - u - v; f(A.x * w + B.x * u + C.x * v, A.y * w + B.y * u + C.y * v, A.z * w + B.z * u + C.z * v); }
  }
}

export function solidify(V, mats) {
  const { group, solids, height } = V, extra = [], follow = [], loose = V.stuff?.all || [], covered = (x, y, z) => solids.some((c) => x > c.x0 - 0.1 && x < c.x1 + 0.1 && z > c.z0 - 0.1 && z < c.z1 + 0.1 && y > c.y0 - 0.2 && y < c.y1 + 0.2);
  const keepOut = (x, z) => Math.hypot(x - LIFT[0], z - LIFT[1]) < 4.5 || V.bouncers.some((b) => Math.hypot(b.x - x, b.z - z) < 2.4) || (V.open || []).some(([a, b, r]) => Math.hypot(a - x, b - z) < r);
  const add = (x0, x1, y0, y1, z0, z1, o) => { if (loose.some((p) => p.hx > x0 - 0.3 && p.hx < x1 + 0.3 && p.hz > z0 - 0.3 && p.hz < z1 + 0.3)) return; const c = { x0, x1, y0, y1, z0, z1, on: true }; extra.push(c); o?.push(c); };
  const soft = (o) => { for (let q = o; q && q !== group; q = q.parent) if (q.userData.soft || !q.visible) return true; return false; };
  group.updateMatrixWorld(true); const list = []; group.traverse((o) => { if (o.isMesh && mats.includes(o.material) && !soft(o)) list.push(o); });
  for (const o of list) {
    if (o.isInstancedMesh) {
      // one shape used many times: find its outline once, then place a box for every copy
      const bins = []; points(o.geometry, M.identity(), 0.2, (x, y, z) => { const k = Math.floor(y * 5); if (k < 0 || k > 24) return; const b = (bins[k] ||= [1e9, -1e9, 1e9, -1e9]); b[0] = Math.min(b[0], x); b[1] = Math.max(b[1], x); b[2] = Math.min(b[2], z); b[3] = Math.max(b[3], z); });
      const p = new THREE.Vector3(), q = new THREE.Quaternion(), s = new THREE.Vector3();
      for (let i = 0; i < o.count; i++) {
        o.getMatrixAt(i, M); M.premultiply(o.matrixWorld).decompose(p, q, s); const g = height(p.x, p.z), a = Math.max(0, Math.floor(((g + LOW - p.y) / s.y) * 5)), z = Math.floor(((g + HIGH - p.y) / s.y) * 5), u = [1e9, -1e9, 1e9, -1e9]; let top = 0;
        for (let k = a; k <= z; k++) { const b = bins[k]; if (!b) continue; top = k + 1; u[0] = Math.min(u[0], b[0]); u[1] = Math.max(u[1], b[1]); u[2] = Math.min(u[2], b[2]); u[3] = Math.max(u[3], b[3]); }
        if (!top) continue; A.set((u[0] + u[1]) / 2, 0, (u[2] + u[3]) / 2).multiply(s).applyQuaternion(q); const x = p.x + A.x, w = p.z + A.z, r = Math.min(1.7, Math.min(u[1] - u[0], u[3] - u[2]) * s.x * 0.41); if (r < 0.07 || keepOut(x, w)) continue;
        if ([[1, 0], [-1, 0], [0, 1], [0, -1]].every(([m, n]) => covered(x + m * r * 0.85, g + 1, w + n * r * 0.85))) continue; add(x - r, x + r, g - 1, Math.min(p.y + (top / 5) * s.y, g + 2.2), w - r, w + r);
      }
      continue;
    }
    const cells = new Map(); points(o.geometry, o.matrixWorld, 0.25, (x, y, z) => { const g = height(x, z); if (y < g + LOW || y > g + HIGH) return; const i = Math.floor(x / CELL), j = Math.floor(z / CELL), k = i * 4096 + j; let c = cells.get(k); if (!c) cells.set(k, (c = { i, j, x0: x, x1: x, y0: y, y1: y, z0: z, z1: z })); c.x0 = Math.min(c.x0, x); c.x1 = Math.max(c.x1, x); c.y0 = Math.min(c.y0, y); c.y1 = Math.max(c.y1, y); c.z0 = Math.min(c.z0, z); c.z1 = Math.max(c.z1, z); });
    const mine = []; for (const [k, c] of cells) if (keepOut((c.x0 + c.x1) / 2, (c.z0 + c.z1) / 2) || covered((c.x0 + c.x1) / 2, (c.y0 + c.y1) / 2, (c.z0 + c.z1) / 2)) cells.delete(k);
    const near = (a, b) => Math.abs(a.y0 - b.y0) < 0.35 && Math.abs(a.y1 - b.y1) < 0.35, join = (a, b) => { a.x0 = Math.min(a.x0, b.x0); a.x1 = Math.max(a.x1, b.x1); a.z0 = Math.min(a.z0, b.z0); a.z1 = Math.max(a.z1, b.z1); a.y0 = Math.min(a.y0, b.y0); a.y1 = Math.max(a.y1, b.y1); };
    for (const c of [...cells.values()].sort((a, b) => a.j - b.j || a.i - b.i)) {     // rows first, then rows that line up
      if (c.used) continue; let n, w = 1; while ((n = cells.get((c.i + w) * 4096 + c.j)) && !n.used && near(c, n) && Math.abs(n.z0 - c.z0) < 0.3 && Math.abs(n.z1 - c.z1) < 0.3) { join(c, n); n.used = 1; w++; }
      for (let h = 1; h < 40; h++) { const row = []; for (let q = 0; q < w; q++) { const m = cells.get((c.i + q) * 4096 + c.j + h); if (!m || m.used || !near(c, m) || (w === 1 && (Math.abs(m.x0 - c.x0) > 0.3 || Math.abs(m.x1 - c.x1) > 0.3))) break; row.push(m); } if (row.length < w) break; row.forEach((m) => { join(c, m); m.used = 1; }); }
      add(c.x0 - 0.02, c.x1 + 0.02, c.y0 - 0.02, c.y1 + 0.02, c.z0 - 0.02, c.z1 + 0.02, mine);
    }
    if (mine.length) { const e = o.matrixWorld.elements, r = Math.max(...mine.map((c) => Math.hypot((c.x0 + c.x1) / 2 - e[12], (c.z0 + c.z1) / 2 - e[14]))); follow.push({ o, e: [...e], r, at: [0, 0, 0], boxes: mine }); }
  }
  // the few boxes near a place, found quickly
  const parts = new Map(); for (const c of extra) for (let i = Math.floor((c.x0 - REACH) / PART); i <= Math.floor((c.x1 + REACH) / PART); i++) for (let j = Math.floor((c.z0 - REACH) / PART); j <= Math.floor((c.z1 + REACH) / PART); j++) { const k = i * 4096 + j; parts.has(k) ? parts.get(k).push(c) : parts.set(k, [c]); }
  let many = solids.length; const memo = new Map(); V.stir = () => memo.clear(); V.at = (x, z) => { if (solids.length !== many) { many = solids.length; memo.clear(); } const k = Math.floor(x / PART) * 4096 + Math.floor(z / PART); let l = memo.get(k); if (!l) { const e = parts.get(k); memo.set(k, (l = e ? [...solids, ...e] : solids)); } return l; };
  V.extraSolids = extra;
  // things that move, open or vanish take their boxes with them
  V.followSolids = (P) => { for (const f of follow) { if (Math.hypot(f.o.matrixWorld.elements[12] - P.x, f.o.matrixWorld.elements[14] - P.z) > 45 + f.r) continue; f.o.updateWorldMatrix(true, false); const e = f.o.matrixWorld.elements, dx = e[12] - f.e[12], dy = e[13] - f.e[13], dz = e[14] - f.e[14], turned = (Math.abs(e[0] - f.e[0]) + Math.abs(e[2] - f.e[2]) + Math.abs(e[5] - f.e[5])) * f.r > 0.35; let seen = true; for (let q = f.o; q && q !== group; q = q.parent) if (!q.visible) { seen = false; break; } const on = seen && !turned && Math.hypot(dx, dz) < REACH - 1.5, [ax, ay, az] = f.at, move = Math.abs(dx - ax) + Math.abs(dy - ay) + Math.abs(dz - az) > 0.01; if (on !== f.on || move) { f.on = on; for (const c of f.boxes) { c.on = on; c.x0 += dx - ax; c.x1 += dx - ax; c.y0 += dy - ay; c.y1 += dy - ay; c.z0 += dz - az; c.z1 += dz - az; } f.at = [dx, dy, dz]; } } };
}
