// The map: the ship's rooms or the world you are on, with you and everyone you are playing with. A small one sits in
// the corner of a computer screen, the big one opens with M. Friends who are further away get a pointer at the edge.
import * as THREE from 'three';
import { SUITS } from './gear.js';
import { net } from './net.js';
import { others, nearby } from './crew.js';
import { secret } from './seek.js';

const LOOK = { home: ['#4f9a4a', '#7cc85a', '#c4e88a', '#3f9fe0'], verdant: ['#1d4a55', '#2f9f86', '#8fe0b0', '#2a7fc0'], cinder: ['#4a2430', '#8a4a44', '#e09a70', '#ff8a2a'], frost: ['#6a86c4', '#c4d4f4', '#ffffff', '#7ac4ea'], echo: ['#332a66', '#6a5ab4', '#b8a8ff', '#241c4d'], ghost: ['#1c2834', '#3a4c5a', '#6a8090', '#1a3a4a'] };
const MID = 100, HALF = 172, SHIP = { x: -3, z: 8, half: 42 };
let G, small, smallT = 0, goalPin = null; const pics = {}, pins = new Map(), v = new THREE.Vector3();
const colorOf = (id) => SUITS[net.crew.get(id)?.suit || 0].c;

// A world seen from above, shaded by its hills. Made once for each world.
function picture(loc, V) {
  if (pics[loc]) return pics[loc]; const N = 176, c = (pics[loc] = document.createElement('canvas')); c.width = c.height = N; const x = c.getContext('2d'), im = x.createImageData(N, N), step = (HALF * 2) / N, H = new Float32Array(N * N), look = LOOK[loc].map((k) => new THREE.Color(k).convertLinearToSRGB()), col = new THREE.Color(), wet = V.LAVA !== undefined ? V.LAVA + 0.3 : V.WATER;
  let lo = 1e9, hi = -1e9; for (let j = 0; j < N; j++) for (let i = 0; i < N; i++) { const wx = MID - HALF + i * step, wz = -HALF + j * step, h = (H[j * N + i] = V.height(wx, wz)); if (Math.hypot(wx - MID, wz) < 160) { lo = Math.min(lo, h); hi = Math.max(hi, h); } }
  hi = Math.max(lo + 4, Math.min(hi, lo + 26)); if (hi - lo < 5) lo -= 2; for (let j = 0; j < N; j++) for (let i = 0; i < N; i++) {
    const k = j * N + i, h = H[k], t = Math.max(0, Math.min(1, (h - lo) / (hi - lo))), s = 1 + Math.max(-0.35, Math.min(0.35, ((H[k + 1] ?? h) - (H[k - 1] ?? h) + (H[k + N] ?? h) - (H[k - N] ?? h)) * 0.07)), d = Math.hypot(MID - HALF + i * step - MID, -HALF + j * step);
    if (h < wet) col.copy(look[3]); else if (t < 0.5) col.copy(look[0]).lerp(look[1], t * 2).multiplyScalar(s); else col.copy(look[1]).lerp(look[2], t * 2 - 1).multiplyScalar(s);
    im.data.set([col.r * 255, col.g * 255, col.b * 255, d > 168 ? 0 : 255], k * 4);
  }
  x.putImageData(im, 0, 0); return c;
}
function text(x, t, px, py, size, bold = 700) { x.font = `${bold} ${size}px Oxanium, "Avenir Next", "Segoe UI", Roboto, sans-serif`; x.textAlign = 'center'; x.textBaseline = 'middle'; x.lineJoin = 'round'; x.lineWidth = size / 4; x.strokeStyle = '#120b30d0'; x.strokeText(t, px, py); x.fillStyle = '#fff'; x.fillText(t, px, py); }
function arrow(x, px, py, yaw, color, r) { x.save(); x.translate(px, py); x.rotate(-yaw); x.beginPath(); x.moveTo(0, -r * 1.35); x.lineTo(r, r); x.lineTo(0, r * 0.5); x.lineTo(-r, r); x.closePath(); x.fillStyle = color; x.strokeStyle = '#fff'; x.lineWidth = r / 3.2; x.lineJoin = 'round'; x.stroke(); x.fill(); x.restore(); }

// near: how many metres to show around the player, or 0 for the whole place
function draw(c, near) {
  const { P, S, W } = G, x = c.getContext('2d'), n = c.width, u = n / 100; x.setTransform(1, 0, 0, 1, 0, 0); x.clearRect(0, 0, n, n);
  const half = near || (S.out ? HALF : SHIP.half), cx = near ? P.pos.x : S.out ? MID : SHIP.x, cz = near ? P.pos.z : S.out ? 0 : SHIP.z, k = n / (half * 2), X = (a) => (a - cx) * k + n / 2, Y = (b) => (b - cz) * k + n / 2, big = !near;
  if (S.out) {
    const V = G.world(); x.imageSmoothingEnabled = true; x.drawImage(picture(W.loc, V), X(MID - HALF), Y(-HALF), HALF * 2 * k, HALF * 2 * k);
    const dot = (a, b, color, r) => { x.beginPath(); x.arc(X(a), Y(b), r, 0, 7); x.fillStyle = color; x.fill(); x.lineWidth = u * 0.5; x.strokeStyle = '#120b30'; x.stroke(); };
    dot(20, 0, '#ff7a59', u * (big ? 1.7 : 4)); if (big) text(x, 'Your ship', X(20), Y(0) - u * 4, u * 3.1);
    if (V.x?.race) { dot(V.x.race.x, V.x.race.z, '#ffd04a', u * (big ? 1.2 : 3)); if (big) text(x, 'Race', X(V.x.race.x), Y(V.x.race.z) + u * 3.6, u * 2.6); }
    if (big) for (const [name, a, b] of V.sites) text(x, name, X(a), Y(b), u * 3.1);
    for (const [name, a, b, color] of G.basePins?.() || []) { dot(a, b, color, u * (big ? 1.7 : 4)); if (big) text(x, name, X(a), Y(b) - u * 4, u * 2.8); }
    const to = G.target(); if (to) { let px = X(to[0]), py = Y(to[1]); if (near) { const dx = px - n / 2, dy = py - n / 2, d = Math.hypot(dx, dy), m = n * 0.42; if (d > m) { px = n / 2 + (dx / d) * m; py = n / 2 + (dy / d) * m; } } const r = u * (big ? 2.4 : 6); x.beginPath(); for (let i = 0; i < 10; i++) { const a = i * 0.6283 - 1.5708, q = i % 2 ? r * 0.45 : r; x.lineTo(px + Math.cos(a) * q, py + Math.sin(a) * q); } x.closePath(); x.fillStyle = '#ffd04a'; x.strokeStyle = '#120b30'; x.lineWidth = u * (big ? 0.6 : 1.4); x.stroke(); x.fill(); if (big) text(x, 'Quest', px, py + u * 4.2, u * 3); }
  } else for (const pass of [0, 1]) for (const id in G.rooms) {
    if (id === 'den' && !G.save.den) continue; const r = G.rooms[id]; if (!pass) { x.beginPath(); x.roundRect(X(r.x0) + 1, Y(r.z0) + 1, (r.x1 - r.x0) * k - 2, (r.z1 - r.z0) * k - 2, u * 0.8); x.fillStyle = r === G.roomAt() ? '#6354b8' : '#3d3273'; x.fill(); x.lineWidth = u * 0.6; x.strokeStyle = r.accent; x.stroke(); continue; }
    if (big) { const w = r.name.split(' '), l = id === 'corridor' ? ['Main', 'Corridor'] : w; l.forEach((q, i) => text(x, q, X((r.x0 + r.x1) / 2), Y((r.z0 + r.z1) / 2) + (i - (l.length - 1) / 2) * u * 2.5, id === 'corridor' || r.x1 - r.x0 < 9 ? u * 1.7 : u * 2.3)); }
  }
  for (const [id, o] of others) {
    if (!o.init || !nearby(o) || secret(id)) continue; let px = X(o.pos.x), py = Y(o.pos.z); if (near) { const dx = px - n / 2, dy = py - n / 2, d = Math.hypot(dx, dy), m = n * 0.45; if (d > m) { px = n / 2 + (dx / d) * m; py = n / 2 + (dy / d) * m; } }
    arrow(x, px, py, o.av.group.rotation.y, colorOf(id), u * (big ? 1.9 : 5)); if (big) text(x, o.name, px, py - u * 4, u * 3);
  }
  arrow(x, X(P.pos.x), Y(P.pos.z), P.yaw, '#8fe4ff', u * (big ? 2.2 : 5.5)); if (big) text(x, 'You', X(P.pos.x), Y(P.pos.z) + u * 4.4, u * 3.2);
}

const WORLD = { home: 'On Wobbleton', verdant: 'On Verdant Hollow', cinder: 'On Cinder Reach', frost: 'On Frostfall', echo: 'At the Unknown Signal', ghost: 'At the Midnight Lantern' };
// Where a player is, in words.
export function whereIs(id) {
  const o = others.get(id), { P, S } = G; if (!o?.init) return 'On this ship'; if (secret(id)) return 'Hiding!'; const out = !!(o.flags & 4), far = Math.round(Math.hypot(o.pos.x - P.pos.x, o.pos.z - P.pos.z));
  if (out) return `${WORLD[o.loc] || 'Outside'}${nearby(o) ? `, ${G.world()?.region(o.pos.x, o.pos.z, o.pos.y) || 'Landing Site'}, ${far} m away` : ''}`;
  const r = Object.values(G.rooms).find((q) => q.contains(o.pos.x, o.pos.z)); return r?.id === 'den' && !G.save.den ? 'Somewhere on the ship' : `In the ${r ? r.name : 'ship'}`;
}

let open = null;
export function mapPanel(body, list) {
  const c = document.createElement('canvas'), who = G.el('div', '', 'live'); c.width = c.height = 760; c.className = 'bigmap'; c.setAttribute('role', 'img'); c.setAttribute('aria-label', 'Map of where you and your friends are'); body.append(c, who); open = { c, who, list, t: 0, w: 0 }; draw(c, 0); list(who);
}
export const closeMap = () => { open = null; };
export function setupMap(game) { G = game; small = G.$('mini'); small.width = small.height = 300; }

export function tickMap(dt) {
  const { S, cam } = G; if (open) { if ((open.t += dt) > 0.1) { open.t = 0; draw(open.c, 0); } if ((open.w += dt) > 1) { open.w = 0; open.list(open.who); } }
  if (S.mode !== 'play' && S.mode !== 'chat') return; const show = !G.isTouch && innerWidth > 1100 && innerHeight > 560 && !S.locker; small.hidden = !show; if (show && (smallT += dt) > 0.08) { smallT = 0; draw(small, S.out ? 42 : 13); }
  // pointers to people who are far away on the same world
  const box = G.$('pins'), W2 = innerWidth, H2 = innerHeight;
  for (const [id, o] of others) {
    const d = o.init && S.out && nearby(o) ? Math.hypot(o.pos.x - G.P.pos.x, o.pos.z - G.P.pos.z) : 0; let e = pins.get(id); if (d < 14) { if (e) { e.remove(); pins.delete(id); } continue; }
    if (!e) { e = G.el('div'); e.append(G.el('i'), G.el('span')); pins.set(id, e); box.append(e); } e.firstChild.style.background = colorOf(id); const l = `${o.name} ${Math.round(d)} m`; if (e.lastChild.textContent !== l) e.lastChild.textContent = l;
    v.set(o.pos.x, o.pos.y + 2.6, o.pos.z).project(cam); let px = v.x, py = v.y; if (v.z > 1) { px = -px; py = -0.5; px = (Math.sign(px) || 1) * 2; } const m = 1 - 130 / W2; px = Math.max(-m, Math.min(m, px)); py = Math.max(-0.3, Math.min(0.62, py)); e.style.transform = `translate(${((px + 1) / 2) * W2}px,${((1 - py) / 2) * H2}px) translate(-50%,-50%)`;
  }
  // and one to the next part of the quest
  const to = G.target(), far = to ? Math.hypot(to[0] - G.P.pos.x, to[1] - G.P.pos.z) : 0; if (to && far > 9 && !S.locker) { if (!goalPin) { goalPin = G.el('div', '', 'goalpin'); goalPin.append(G.el('i'), G.el('span')); box.append(goalPin); } goalPin.hidden = false; const l = `Quest ${Math.round(far)} m`; if (goalPin.lastChild.textContent !== l) goalPin.lastChild.textContent = l; v.set(to[0], G.world().height(...to) + 3, to[1]); const y0 = G.P.pos.y; if (v.y < y0 - 12) v.y = y0; v.project(cam); let px = v.x, py = v.y; if (v.z > 1) { px = -(Math.sign(px) || 1) * 2; py = -0.1; } const m = 1 - 110 / W2; px = Math.max(-m, Math.min(m, px)); py = Math.max(-0.25, Math.min(0.55, py)); goalPin.style.transform = `translate(${((px + 1) / 2) * W2}px,${((1 - py) / 2) * H2}px) translate(-50%,-50%)`; } else if (goalPin) goalPin.hidden = true;
  for (const [id, e] of pins) if (!others.has(id)) { e.remove(); pins.delete(id); }
}
