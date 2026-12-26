// A ball you can kick about, with friends too.
import * as THREE from 'three';
import { Lit } from './detail.js';
import { polish, shadow, confetti } from './fx.js';
import { others } from './crew.js';
import { sendCrew } from './net.js';
import * as audio from './audio.js';
export function makeBall(parent, G, home, solids, height, goal) {
  const c = document.createElement('canvas'); c.width = 64; c.height = 32; const x = c.getContext('2d'); ['#ff6f52', '#fff', '#4d9bff', '#fff', '#ffd04a', '#fff'].forEach((k, i) => { x.fillStyle = k; x.fillRect(i * 10.7, 0, 11, 32); }); const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace;
  const R = 0.34, m = new THREE.Mesh(new THREE.SphereGeometry(R, 18, 12), polish(new Lit({ map: t }))), p = m.position, v = new THREE.Vector3(), ax = new THREE.Vector3(); p.set(...home); parent.add(m); let cool = 0, goalT = 0, still = 0;
  const kick = (a, b, d, up) => { v.set(a, up, b); cool = 0.25; void d; audio.sfx.kick(); sendCrew({ t: 'act', a: [5, r(p.x), r(p.y), r(p.z), r(v.x), r(v.y), r(v.z)] }); }, r = (n) => Math.round(n * 100) / 100;
  return {
    m, reset: () => { p.set(...home); v.set(0, 0, 0); }, hear: (a) => { p.set(a[1], a[2], a[3]); v.set(a[4], a[5], a[6]).clampLength(0, 22); }, throwUp: (rim) => { if (rim) { const dx = rim[0] - p.x, dz = rim[2] - p.z, d = Math.hypot(dx, dz), a = Math.atan2(-dx, -dz), off = Math.atan2(Math.sin(G.P.yaw - a), Math.cos(G.P.yaw - a)); if (d > 0.9 && d < 9 && Math.abs(off) < 0.35 && G.P.pitch > -0.15) { p.y = Math.max(p.y, G.P.pos.y + 1.5); const top = rim[1] + 0.7 + d * 0.16, up = Math.sqrt(23 * (top - p.y)), t = up / 11.5 + Math.sqrt(2 * (top - rim[1]) / 11.5), b = a + off * 0.6; kick(-Math.sin(b) * d / t, -Math.cos(b) * d / t, 1, up); return; } } const q = Math.max(-0.3, Math.min(1.2, G.P.pitch)), f = 6 * Math.cos(q); p.y = Math.max(p.y, G.P.pos.y + 0.9); kick(-Math.sin(G.P.yaw) * f, -Math.cos(G.P.yaw) * f, 1, 6.2 + Math.sin(q) * 4.5); },
    tick(dt) {
      const { P } = G; cool -= dt; goalT -= dt; const dx = p.x - P.pos.x, dz = p.z - P.pos.z, d = Math.hypot(dx, dz); if (d < 0.75 && cool <= 0 && p.y - P.pos.y < 1.9 && p.y > P.pos.y - 0.4) { const s = 3 + P.speed * 1.35; kick((dx / (d || 1)) * s, (dz / (d || 1)) * s, d, 1.6 + P.speed * 0.45); }
      const n = Math.ceil(v.length() * dt / 0.25) || 1, q = dt / n; for (let i = 0; i < n; i++) {
        v.y -= 11.5 * q; for (const [k, a0, a1] of [['x', 'x0', 'x1'], ['z', 'z0', 'z1'], ['y', 'y0', 'y1']]) { p[k] += v[k] * q; for (const c of solids()) if (c.on && p.x + R > c.x0 && p.x - R < c.x1 && p.y + R > c.y0 && p.y - R < c.y1 && p.z + R > c.z0 && p.z - R < c.z1) { p[k] = v[k] > 0 ? c[a0] - R - 0.001 : c[a1] + R + 0.001; if (Math.abs(v[k]) > 2.5) audio.sfx.bounce(); v[k] *= -0.62; break; } }
        const h = height(p.x, p.z) + R; if (p.y < h) { p.y = h; if (v.y < -2.5) audio.sfx.bounce(); v.y = v.y < -1 ? -v.y * 0.62 : 0; const f = 1 - q * 1.4; const gx = height(p.x + 0.3, p.z) - height(p.x - 0.3, p.z), gz = height(p.x, p.z + 0.3) - height(p.x, p.z - 0.3); v.x = v.x * f - gx * 9 * q; v.z = v.z * f - gz * 9 * q; }
      }
      const s = Math.hypot(v.x, v.z); if (s > 0.05) { ax.set(v.z, 0, -v.x).normalize(); m.rotateOnWorldAxis(ax, (s / R) * dt); still = 0; } else still += dt; shadow(p.x, p.y - R < height(p.x, p.z) + 3 ? height(p.x, p.z) : p.y - R, p.z, R * 1.3);
      if (goal && goalT <= 0 && goal(p, v)) { goalT = 2; confetti(p.x, p.y, p.z); audio.sfx.win(); return true; } if (Math.hypot(p.x - home[0], p.z - home[2]) > 60 || p.y < -60 || (still > 60 && Math.hypot(p.x - home[0], p.z - home[2]) > 6 && ![...others.values()].length)) { p.set(...home); v.set(0, 0, 0); still = 0; }
    },
  };
}
