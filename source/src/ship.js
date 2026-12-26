// The ship itself: rooms, furniture and doors. Forward is -Z.
import * as THREE from 'three';
import { Room, colliders, rand } from './kit.js';
import { layoutDecks, furnishDecks } from './decks.js';

const WARM = '#ffe2b8', COOL = '#cfe4ff';
export const rooms = {};
export const doors = [];
export const screens = [];      // {x,y,z,ry,w,h,kind,rx}
export const spots = {};        // named places that game.js makes interactive

const add = (d) => (rooms[d.id] = new Room(d));

export function layout() {
  add({ id: 'bridge', name: 'Bridge', x0: -8, x1: 8, z0: -32, z1: -18, h: 5.5, floor: '#4a5a86', wallC: '#7d92c4', trim: '#2f3a5c', accent: '#35d6ff', ceil: '#3d4a72',
    lights: [{ x: -4, z: -22, color: COOL, i: 3.2, w: 3 }, { x: 4, z: -22, color: COOL, i: 3.2, w: 3 }, { x: 0, z: -28, color: '#7fd4ff', i: 2.6, w: 4 }, { x: 0, y: 1.6, z: -23, color: '#35d6ff', i: 1.1, w: 0.5, bare: true }] });
  add({ id: 'corridor', name: 'Main Corridor', x0: -2, x1: 2, z0: -18, z1: 14, h: 3.4, floor: '#66708f', wallC: '#c3cbe0', trim: '#4a5475', accent: '#ff9d3c', ceil: '#7a86a8',
    lights: [-16, -12, -8, -2.5, 2, 6, 11].map((z) => ({ x: 0, z, color: WARM, i: 1.9, w: 1.4 })) });
  add({ id: 'quarters', name: 'Crew Quarters', x0: -13, x1: -2, z0: -15, z1: -5, h: 3.4, floor: '#7a5a6e', wallC: '#d9a98f', trim: '#5e3f5a', accent: '#ffd166', ceil: '#8d6f80', ambient: '#c79ab0',
    lights: [{ x: -5, z: -10, color: '#ffcf9a', i: 3.2 }, { x: -10, z: -10, color: '#ffcf9a', i: 3.2 }] });
  add({ id: 'galley', name: 'Galley', x0: 2, x1: 13, z0: -15, z1: -5, h: 3.4, floor: '#5d8a80', wallC: '#b9e0cf', trim: '#33635f', accent: '#ff7a59', ceil: '#6fa396', ambient: '#9fd0c0',
    lights: [{ x: 5, z: -10, color: WARM, i: 2.5 }, { x: 10, z: -10, color: WARM, i: 2.5 }] });
  add({ id: 'lookout', name: 'Lookout', x0: -13, x1: -2, z0: -5, z1: 0, h: 3.4, floor: '#62588f', wallC: '#8f84c4', trim: '#2a2350', accent: '#c58bff', ceil: '#3a3263', ambient: '#b9aee6',
    lights: [{ x: -4.5, z: -2.5, color: '#ecdcff', i: 2.5 }, { x: -10, z: -2.5, color: '#cbb8ff', i: 2.5 }] });
  add({ id: 'airlock', name: 'Airlock', x0: 2, x1: 9, z0: -5, z1: 0, h: 3.4, floor: '#6b6f7c', wallC: '#d8d3c4', trim: '#3c404e', accent: '#ffb300', ceil: '#6d7280',
    lights: [{ x: 5.5, z: -2.5, color: '#fff1d0', i: 3, w: 2.4 }] });
  add({ id: 'lab', name: 'Science Lab', x0: -13, x1: -2, z0: 0, z1: 10, h: 3.8, floor: '#4c7a99', wallC: '#cfeaf5', trim: '#2f5673', accent: '#5dffb0', ceil: '#6c9ab5', ambient: '#a5d5ea',
    lights: [{ x: -5, z: 5, color: '#e4f6ff', i: 2.1 }, { x: -10, z: 5, color: '#e4f6ff', i: 2.0 }, { x: -11.5, y: 1.6, z: 1.8, color: '#5dffb0', i: 1.3, w: 0.4, bare: true }] });
  add({ id: 'cargo', name: 'Cargo Bay', x0: 2, x1: 13, z0: 0, z1: 10, h: 4.6, floor: '#6f6552', wallC: '#b8a27c', trim: '#574a36', accent: '#ffcc33', ceil: '#7a6d57', ambient: '#c2ad88',
    lights: [{ x: 5, z: 5, color: '#ffdca0', i: 3.4 }, { x: 10.5, z: 5, color: '#ffdca0', i: 3.4 }] });
  add({ id: 'engine', name: 'Engine Room', x0: -8, x1: 8, z0: 14, z1: 28, h: 7, floor: '#4b4a63', wallC: '#7d6f93', trim: '#33304a', accent: '#ff5fa2', ceil: '#3e3b56', ambient: '#8a7fc0',
    lights: [{ x: -5.5, z: 18, color: '#ffc9a0', i: 3.4 }, { x: 5.5, z: 18, color: '#ffc9a0', i: 3.4 }, { x: 0, y: 2.6, z: 21.5, color: '#4fe3ff', i: 3.4, w: 0.6, bare: true }] });

  const door = (axis, x, z, a, b, o = {}) => {
    const w = o.w || 1.8, top = 2.5, hz = axis === 'z';
    const R = rooms[a], S = rooms[b];
    // a is on the low side of the wall, b on the high side
    R && R.openings.push({ side: hz ? 's' : 'e', at: hz ? x : z, w, top });
    S && S.openings.push({ side: hz ? 'n' : 'w', at: hz ? x : z, w, top });
    doors.push({ id: o.id || `${a}-${b}`, axis, x, z, w, top, open: 0, want: 0, auto: !o.locked, always: o.always, color: (S || R).accent });
  };
  door('z', 0, -18, 'bridge', 'corridor', { w: 2.4 });
  door('x', -2, -10, 'quarters', 'corridor');
  door('x', 2, -10, 'corridor', 'galley');
  door('x', -2, -2.5, 'lookout', 'corridor');
  door('x', 2, -2.5, 'corridor', 'airlock', { id: 'inner', locked: true });
  door('x', 9, -2.5, 'airlock', null, { id: 'outer', locked: true });
  door('x', -2, 5, 'lab', 'corridor');
  door('x', 2, 5, 'corridor', 'cargo');
  door('z', 0, 14, 'corridor', 'engine', { w: 2.4 });
  layoutDecks(add, door);

  const win = (r, side, at, w, bottom, top, bars) => rooms[r].openings.push({ side, at, w, bottom, top, bars });
  win('bridge', 'n', 0, 14.4, 1.0, 4.7, 5);
  win('bridge', 'w', -28, 5, 1.0, 4.2, 2); win('bridge', 'e', -28, 5, 1.0, 4.2, 2);
  win('lookout', 'w', -2.5, 4.2, 0.6, 3.0, 1);
  win('quarters', 'w', -10, 3, 1.3, 2.6, 1);
  win('galley', 'e', -10, 4, 1.1, 2.7, 2);
  win('lab', 'w', 6.5, 3, 1.2, 2.9, 1);
  layoutDecks.windows(win);
}

const crate = (r, x, y, z, s, c, ry = 0) => {
  r.box(x, y, z, s, s, s, c, { solid: true, ry, seg: 0.4 });
  const d = '#3f3a33', e = s + 0.05;
  for (const [a, b] of [[-1, -1], [1, -1], [-1, 1], [1, 1]]) {
    const k = s / 2 - 0.04, cx = a * k, cz = b * k, C = Math.cos(ry), S = Math.sin(ry);
    r.box(x + cx * C + cz * S, y, z - cx * S + cz * C, 0.12, e, 0.12, d, { thin: true, ry });
  }
};
const chair = (r, x, z, ry, c, y = 0) => {
  const f = (dx, dz) => [x + dx * Math.cos(ry) + dz * Math.sin(ry), z - dx * Math.sin(ry) + dz * Math.cos(ry)];
  r.cyl(x, y, z, 0.3, 0.12, 0.42, '#30364d');
  r.box(x, y + 0.42, z, 0.62, 0.14, 0.62, c, { ry, solid: true, seg: 0.3 });
  const [bx, bz] = f(0, 0.3); r.box(bx, y + 0.5, bz, 0.6, 0.85, 0.12, c, { ry, seg: 0.3 });
  for (const s of [-1, 1]) { const [ax, az] = f(s * 0.36, 0.02); r.box(ax, y + 0.68, az, 0.1, 0.08, 0.5, '#30364d', { ry }); }
};
const plant = (r, x, y, z, s = 1, c = '#4fcf6a') => {
  r.cyl(x, y, z, 0.16 * s, 0.24 * s, 0.32 * s, '#d0714f', { sides: 7 });
  for (let i = 0; i < 6; i++) {
    const a = i * 1.05, g = new THREE.ConeGeometry(0.11 * s, 0.75 * s, 4);
    g.translate(0, 0.37 * s, 0); g.rotateX(0.35 + rand() * 0.45); g.rotateY(a);
    r.shape(g, x, y + 0.3 * s, z, i % 2 ? c : '#37a86a', { thin: true });
  }
};

export function furnish() {
  const { bridge: B, corridor: C, quarters: Q, galley: G, lookout: O, airlock: A, lab: L, cargo: K, engine: E } = rooms;

  // ---- Bridge
  B.box(0, 0, -24.2, 9, 0.22, 6.4, '#5f73a8', { solid: true });
  B.box(0, 0.2, -20.98, 9.05, 0.04, 0.06, '#35d6ff', { glow: 1.5 }); B.box(0, 0.2, -27.42, 9.05, 0.04, 0.06, '#35d6ff', { glow: 1.5 });
  chair(B, 0, -21.9, 0, '#e2574c', 0.22);
  B.cyl(0, 0.22, -24.6, 1.25, 1.0, 0.75, '#2f3a5c', { sides: 12, solid: true });
  B.cyl(0, 0.97, -24.6, 1.35, 1.35, 0.1, '#8fa4d8', { sides: 12, solid: true });
  B.cyl(0, 1.06, -24.6, 1.05, 1.05, 0.03, '#2bbfe8', { sides: 12, glow: 0.9 });
  spots.nav = [0, 1.3, -24.6]; spots.captain = [0, 1.0, -21.9];
  for (const s of [-1, 1]) {
    B.box(s * 3.2, 0, -30.4, 4.4, 0.85, 1.0, '#3a4770', { solid: true });
    B.box(s * 3.2, 0.8, -30.35, 4.4, 0.1, 1.15, '#8fa4d8', { rx: 0.18 });
    for (let i = 0; i < 9; i++) B.box(s * 3.2 - 1.8 + i * 0.45, 0.93, -30.05, 0.2, 0.05, 0.12, ['#ff5d5d', '#ffd166', '#5dffb0', '#35d6ff'][i % 4], { glow: 1.3 });
    chair(B, s * 3.2, -28.9, 0, '#4d8fe8');
    screens.push({ x: s * 3.2 - 1, y: 1.22, z: -30.55, w: 1.5, h: 0.62, rx: -0.3, kind: s > 0 ? 'radar' : 'graph' }, { x: s * 3.2 + 1, y: 1.22, z: -30.55, w: 1.5, h: 0.62, rx: -0.3, kind: s > 0 ? 'bars' : 'map' });
    B.box(s * 7.3, 0, -21.5, 0.9, 1.9, 4, '#3a4770', { solid: true });
    screens.push({ x: s * 6.83, y: 1.25, z: -22.5, w: 1.6, h: 0.9, ry: -s * Math.PI / 2, kind: 'graph' }, { x: s * 6.83, y: 1.25, z: -20.5, w: 1.6, h: 0.9, ry: -s * Math.PI / 2, kind: 'bars' });
    B.box(s * 7.6, 0, -24.8, 0.35, 5.5, 0.5, '#56689c', {}); B.box(s * 7.4, 0.3, -24.8, 0.06, 4.6, 0.12, '#35d6ff', { glow: 1.6 });
  }
  spots.pilot = [-3.2, 1.0, -30.2];

  // ---- Corridor
  for (const z of [-15.35, -6.6, 0.8, 8.4, 13.5]) {
    for (const s of [-1, 1]) {
      C.box(s * 1.68, 0, z, 0.28, 3.4, 0.4, '#5a6488', {});
      C.box(s * 1.53, 0.3, z, 0.04, 2.3, 0.1, '#ff9d3c', { glow: 1.5 });
      C.box(s * 1.3, 2.86, z, 0.9, 0.2, 0.4, '#5a6488', { rz: -s * 0.75, thin: true });
    }
  }
  for (const s of [-1, 1]) for (const [a, b] of [[-18, -11], [-9, -3.5], [-1.5, 4], [6, 14]]) {
    C.box(s * 1.55, 3.05, (a + b) / 2, 0.16, 0.16, b - a, s > 0 ? '#e2574c' : '#4d8fe8', { thin: true });
  }
  C.box(0, 0.002, -2, 0.5, 0.012, 31.6, '#ffb75e', { thin: true });
  plant(C, -1.45, 0, 10.3, 1.1); plant(C, 1.45, 0, -13.6, 1.1);
  C.box(1.62, 0, 10.2, 0.45, 0.9, 1.2, '#e2574c', { solid: true }); C.box(1.38, 0.35, 10.2, 0.03, 0.3, 0.3, '#ffffff', { thin: true });

  // ---- Crew quarters: four bunks, table, lockers
  const bunk = (x, z, c) => {
    for (const y of [0.35, 1.75]) {
      Q.box(x, y, z, 2.3, 0.14, 1.15, '#5e3f5a', { solid: y < 1 });
      Q.box(x, y + 0.14, z, 2.2, 0.18, 1.05, '#efe3d6', { solid: y < 1, seg: 0.35 });
      Q.box(x + 0.35, y + 0.2, z, 1.5, 0.17, 1.12, c, { seg: 0.35 });
      Q.box(x - 0.85, y + 0.32, z, 0.4, 0.14, 0.75, '#ffffff', { seg: 0.3 });
    }
    for (const [a, b] of [[-1, -1], [1, -1], [-1, 1], [1, 1]]) Q.box(x + a * 1.12, 0, z + b * 0.55, 0.1, 2.3, 0.1, '#5e3f5a', { solid: true });
  };
  bunk(-11.3, -14.1, '#4d8fe8'); bunk(-8.2, -14.1, '#e2574c'); bunk(-11.3, -5.9, '#4fcf6a'); bunk(-8.2, -5.9, '#ffd166');
  spots.bed = [-8.2, 0.8, -13.8];
  for (let i = 0; i < 4; i++) {
    const x = -5.9 + i * 0.85, c = ['#4d8fe8', '#e2574c', '#4fcf6a', '#ffd166'][i];
    Q.box(x, 0, -14.4, 0.8, 2.2, 0.75, c, { solid: true });
    Q.box(x + 0.25, 1.05, -14.0, 0.06, 0.25, 0.05, '#30364d', { thin: true });
    for (let k = 0; k < 3; k++) Q.box(x, 1.8 + k * 0.1, -14.01, 0.4, 0.03, 0.03, '#5e3f5a', { thin: true });
  }
  spots.locker = [-4.6, 1.2, -14.1];
  Q.cyl(-8, 0, -10, 1.5, 1.5, 0.03, '#a24f6b', { sides: 16, thin: true });
  Q.cyl(-8, 0, -10, 0.35, 0.15, 0.7, '#5e3f5a'); Q.cyl(-8, 0.7, -10, 0.85, 0.85, 0.08, '#f2d3b0', { solid: true, sides: 12 });
  Q.box(-8.2, 0.78, -10.2, 0.3, 0.04, 0.4, '#4d8fe8', { ry: 0.4, thin: true }); Q.cyl(-7.7, 0.78, -9.8, 0.07, 0.08, 0.14, '#ffffff', { thin: true });
  for (const a of [0.5, 2.6, 4.6]) Q.cyl(-8 + Math.cos(a) * 1.35, 0, -10 + Math.sin(a) * 1.35, 0.26, 0.3, 0.45, '#ffd166', { solid: true, sides: 8 });
  Q.box(-3.6, 0, -5.75, 2.0, 0.75, 0.9, '#8a5f78', { solid: true }); plant(Q, -4.3, 0.75, -5.7, 0.8);
  screens.push({ x: -3.4, y: 1.2, z: -5.42, w: 0.95, h: 0.6, ry: Math.PI, kind: 'text' });
  Q.box(-3.4, 0.75, -5.38, 0.3, 0.2, 0.1, '#30364d', { thin: true });
  spots.log1 = [-3.4, 1.15, -5.6];

  // ---- Galley
  G.box(7.5, 0, -14.35, 8.4, 0.92, 0.95, '#3f7d74', { solid: true }); G.box(7.5, 0.92, -14.33, 8.5, 0.08, 1.02, '#f4efe2', {});
  for (let i = 0; i < 6; i++) { G.box(4 + i * 1.4, 0.15, -13.86, 1.2, 0.65, 0.04, '#59a093', { thin: true }); G.box(4 + i * 1.4, 0.68, -13.82, 0.4, 0.05, 0.04, '#f4efe2', { thin: true }); }
  G.box(9, 2.0, -14.55, 5, 0.85, 0.55, '#59a093', {}); G.box(9, 1.96, -14.4, 4.8, 0.04, 0.1, '#ffe2b8', { glow: 1.6 });
  G.box(4.7, 1.0, -14.45, 1.3, 1.25, 0.6, '#ff7a59', {}); G.box(4.7, 1.12, -14.13, 0.7, 0.55, 0.03, '#2b2f40', { thin: true });
  G.box(4.7, 1.95, -14.12, 0.8, 0.08, 0.03, '#5dffb0', { glow: 1.5 });
  spots.food = [4.7, 1.45, -14.1];
  for (let i = 0; i < 5; i++) G.cyl(7 + i * 0.28, 1.0, -14.45, 0.09, 0.1, 0.2, ['#ff5d5d', '#ffd166', '#5dffb0', '#35d6ff', '#c58bff'][i], { thin: true });
  G.shape(new THREE.SphereGeometry(0.22, 8, 4, 0, 7, Math.PI / 2, Math.PI / 2), 9.8, 1.22, -14.2, '#ffffff', { thin: true });
  for (const [i, c] of ['#ff5d5d', '#ffa53c', '#8fdc5a'].entries()) G.shape(new THREE.IcosahedronGeometry(0.09, 1), 9.72 + i * 0.09, 1.24, -14.24 + (i % 2) * 0.1, c, { thin: true });
  G.box(8.2, 0.68, -9.6, 4.2, 0.1, 1.3, '#f4efe2', { solid: true }); for (const s of [-1, 1]) G.box(8.2 + s * 1.5, 0, -9.6, 0.2, 0.7, 0.9, '#33635f', { solid: true });
  for (const s of [-1, 1]) { G.box(8.2, 0.36, -9.6 + s * 1.15, 3.8, 0.1, 0.45, '#ff7a59', { solid: true }); for (const t of [-1, 1]) G.box(8.2 + t * 1.4, 0, -9.6 + s * 1.15, 0.15, 0.36, 0.35, '#33635f', {}); }
  for (let i = 0; i < 4; i++) G.cyl(6.9 + i * 0.9, 0.78, -9.6 + (i % 2 ? 0.3 : -0.3), 0.17, 0.2, 0.04, ['#4d8fe8', '#e2574c', '#4fcf6a', '#ffd166'][i], { thin: true, sides: 12 });
  G.box(3.3, 0, -6.0, 1.5, 2.1, 1.1, '#dfe9f2', { solid: true }); G.box(3.3, 0.9, -6.58, 1.3, 0.04, 0.04, '#33635f', { thin: true }); G.box(3.85, 1.1, -6.6, 0.06, 0.6, 0.06, '#33635f', { thin: true });
  plant(G, 12.3, 0, -5.8, 1.6); plant(G, 12.3, 0, -14.0, 0.01);
  G.box(9, 0, -5.7, 3.4, 0.45, 0.9, '#ff7a59', { solid: true }); G.box(9, 0.45, -5.42, 3.4, 0.55, 0.25, '#ff9d7f', {});

  // ---- Lookout
  O.box(-11.0, 0, -2.5, 1.0, 0.42, 3.0, '#8f6fe0', { solid: true, seg: 0.4 }); O.box(-10.55, 0.42, -2.5, 0.2, 0.5, 3.0, '#a98bf0', { solid: true });
  O.box(-7.4, 0, -0.75, 2.6, 0.42, 0.9, '#8f6fe0', { solid: true }); O.box(-7.4, 0.42, -0.4, 2.6, 0.5, 0.2, '#a98bf0', {});
  O.cyl(-6.6, 0, -3.9, 0.35, 0.2, 0.9, '#2a2350', { solid: true }); O.cyl(-6.6, 1.0, -3.9, 0.12, 0.16, 1.2, '#ffd166', { rz: 0, thin: true });
  plant(O, -12.3, 0, -4.4, 1.4, '#b06fff'); plant(O, -12.3, 0, -0.6, 1.4, '#b06fff');
  for (const z of [-4.76, -0.24]) O.box(-7.5, 0.1, z, 10, 0.05, 0.05, '#c58bff', { glow: 1.5 });
  spots.couch = [-11.1, 0.8, -2.5];

  // ---- Airlock
  for (let i = 0; i < 3; i++) {
    const x = 3.6 + i * 1.2, c = ['#4d8fe8', '#e2574c', '#ffd166'][i];
    A.box(x, 0, -4.6, 1.0, 2.5, 0.35, '#3c404e', { solid: true });
    A.box(x, 0.95, -4.3, 0.5, 0.7, 0.3, '#f1f1ee', {}); A.box(x, 0.35, -4.3, 0.45, 0.6, 0.25, c, {}); A.box(x, 1.35, -4.14, 0.3, 0.16, 0.06, c, { thin: true });
    A.shape(new THREE.IcosahedronGeometry(0.27, 1), x, 1.92, -4.28, '#f1f1ee', {}); A.shape(new THREE.IcosahedronGeometry(0.2, 1), x, 1.92, -4.15, '#ffb300', { thin: true });
  }
  for (let i = 0; i < 9; i++) for (const s of [0, 1]) A.box(2.7 + s * 5.6, 0.004, -4.6 + i * 0.52, 0.55, 0.014, 0.26, i % 2 ? '#30333d' : '#ffb300', { thin: true });
  A.box(5.5, 1.0, -0.32, 0.8, 0.9, 0.2, '#3c404e', {}); A.box(5.5, 1.25, -0.44, 0.34, 0.34, 0.06, '#ff4d4d', { glow: 1.6 });
  spots.airlock = [5.5, 1.4, -0.45];
  A.box(3.7, 0, -0.6, 1.2, 0.5, 0.7, '#ffb300', { solid: true });
  C.box(1.76, 1.1, -0.95, 0.08, 0.5, 0.35, '#3c404e', { thin: true }); C.box(1.7, 1.25, -0.95, 0.06, 0.2, 0.2, '#ffb300', { glow: 1.5 });
  spots.airlockHall = [1.7, 1.35, -0.95];

  // ---- Lab
  L.box(-7.5, 0, 5, 3.4, 0.9, 1.4, '#3f7596', { solid: true }); L.box(-7.5, 0.9, 5, 3.6, 0.07, 1.6, '#ffffff', {});
  L.box(-8.4, 0.97, 5.0, 0.35, 0.1, 0.45, '#30364d', {}); L.box(-8.4, 1.05, 5.15, 0.1, 0.4, 0.1, '#30364d', {}); L.cyl(-8.4, 1.3, 4.98, 0.06, 0.08, 0.35, '#8fa4d8', { rx: 0, thin: true });
  for (let i = 0; i < 4; i++) L.cyl(-7.3 + i * 0.24, 0.97, 4.8 + (i % 2) * 0.2, 0.09, 0.04, 0.26, ['#ff5fa2', '#5dffb0', '#35d6ff', '#ffd166'][i], { glow: 0.85 });
  for (const [i, c] of [['#5dffb0'], ['#35d6ff'], ['#ff5fa2']].entries()) {
    const x = -11.9 + i * 1.7;
    L.cyl(x, 0, 1.0, 0.68, 0.62, 0.5, '#2f5673', { sides: 12, solid: true }); L.cyl(x, 2.55, 1.0, 0.55, 0.65, 0.4, '#2f5673', { sides: 12 });
    L.cyl(x, 0.5, 1.0, 0.5, 0.5, 0.05, c[0], { glow: 1.6, sides: 12 }); L.collide(x, 1.5, 1.0, 1.1, 3, 1.1);
  }
  spots.tanks = [[-11.9, '#5dffb0'], [-10.2, '#35d6ff'], [-8.5, '#ff5fa2']]; spots.tank = [-10.2, 1.4, 1.5];
  L.box(-4.3, 0, 0.65, 3.0, 0.85, 0.85, '#3f7596', { solid: true }); L.box(-4.3, 0.85, 0.65, 3.1, 0.06, 0.95, '#ffffff', {});
  screens.push({ x: -4.9, y: 1.4, z: 0.42, w: 1.3, h: 0.8, kind: 'dna' }, { x: -3.5, y: 1.4, z: 0.42, w: 1.3, h: 0.8, kind: 'text' }); spots.log2 = [-3.5, 1.3, 0.7];
  for (let i = 0; i < 4; i++) { L.box(-11 + i * 1.7, 0, 9.35, 1.5, 0.7, 0.8, '#3f7596', { solid: true }); L.box(-11 + i * 1.7, 0.7, 9.35, 1.4, 0.1, 0.7, '#6b4a35', {}); L.box(-11 + i * 1.7, 2.3, 9.4, 1.4, 0.05, 0.2, '#ff8fd0', { glow: 1.5 });
    for (let k = 0; k < 3; k++) L.shape(new THREE.ConeGeometry(0.17, 0.5 + rand() * 0.5, 5), -11.4 + i * 1.7 + k * 0.4, 1.1, 9.3 + rand() * 0.15, ['#4fcf6a', '#8fdc5a', '#37a86a', '#e8a0ff'][(i + k) % 4], { thin: true }); }

  // ---- Cargo bay
  [[12.1, 0, 1.0, 1.5, '#d98a3d'], [10.5, 0, 0.95, 1.4, '#4d8fe8'], [11.6, 1.5, 1.0, 1.1, '#e2574c'], [12.1, 0, 9.0, 1.5, '#4fcf6a'], [12.15, 0, 7.3, 1.4, '#d98a3d'], [12.1, 1.5, 8.6, 1.2, '#ffcc33'], [10.4, 0, 9.1, 1.3, '#e2574c'], [3.1, 0, 9.0, 1.4, '#4d8fe8'], [4.8, 0, 9.1, 1.2, '#d98a3d'], [3.2, 1.4, 9.0, 1.0, '#d98a3d'], [3.0, 0, 1.0, 1.3, '#4fcf6a'], [8.3, 0, 4.6, 1.2, '#ffcc33']]
    .forEach(([x, y, z, s, c], i) => crate(K, x, y, z, s, c, y ? 0.2 : i === 11 ? 0.35 : 0));
  for (let i = 0; i < 3; i++) K.cyl(6.2 + i * 0.85, 0, 9.2, 0.36, 0.36, 1.05, ['#e2574c', '#35a7c9', '#e2574c'][i], { solid: true, sides: 10 });
  K.box(6.6, 0, 0.7, 2.2, 1.15, 1.1, '#262338', { solid: true }); K.box(6.6, 0.5, 1.26, 2.0, 0.05, 0.03, '#c03bff', { glow: 2 }); K.box(6.6, 1.15, 0.7, 0.05, 0.02, 1.0, '#c03bff', { glow: 2 });
  spots.box = [6.6, 0.9, 1.1];
  for (let i = 0; i < 14; i++) K.box(5.9 + 0.35 * i, 0.004, 3.1, 0.2, 0.012, 0.16, '#ffcc33', { thin: true });

  K.box(2.65, 0, 7.05, 0.85, 0.9, 1.5, '#5e6f96', { solid: true }); K.box(2.65, 0.9, 7.05, 0.95, 0.07, 1.6, '#f4efe2', {}); K.box(2.3, 1.15, 7.05, 0.06, 0.9, 1.5, '#3f4f78', { thin: true }); K.box(2.36, 1.95, 7.05, 0.05, 0.06, 1.4, '#8fe3ff', { glow: 1.5 });
  for (let i = 0; i < 4; i++) K.box(2.35, 1.3 + (i % 2) * 0.25, 6.5 + i * 0.36, 0.05, 0.3, 0.07, ['#ff6f52', '#ffd04a', '#4fcf6a', '#4d9bff'][i], { thin: true }); K.box(2.75, 0.97, 6.7, 0.35, 0.18, 0.3, '#ff6f52', { ry: 0.3, thin: true }); K.cyl(2.7, 0.97, 7.4, 0.1, 0.12, 0.22, '#7dffb0', { glow: 1.1 });
  spots.bench = [2.8, 1.1, 7.05]; K.box(4.4, 0, 2.2, 0.5, 1.0, 0.4, '#5e6f96', { solid: true }); K.box(4.4, 1.0, 2.2, 0.56, 0.06, 0.5, '#f4efe2', {}); K.cyl(4.4, 1.06, 2.2, 0.13, 0.13, 0.05, '#ff5d5d', { glow: 1.5 }); spots.range = [4.4, 1.15, 2.2];
  // ---- jukebox, arcade machine and trophy shelf
  G.box(6.1, 0, -5.55, 1.1, 1.5, 0.6, '#8f4fc0', { solid: true }); G.shape(new THREE.CylinderGeometry(0.55, 0.55, 0.6, 14, 1, false, 0, Math.PI).rotateZ(Math.PI / 2).rotateY(Math.PI / 2), 6.1, 1.5, -5.55, '#8f4fc0', {}); G.box(6.1, 0.75, -5.87, 0.8, 0.5, 0.04, '#ffd04a', { glow: 1.1 }); G.box(6.1, 0.2, -5.87, 0.8, 0.4, 0.03, '#2a2350', { thin: true }); for (const [i, c] of ['#ff5fa2', '#5dffb0', '#35d6ff'].entries()) G.box(5.8 + i * 0.3, 1.4, -5.87, 0.18, 0.18, 0.04, c, { glow: 1.5 }); for (const s of [-1, 1]) G.box(6.1 + s * 0.52, 0.1, -5.86, 0.07, 1.5, 0.06, '#ff8fd0', { glow: 1.5 });
  spots.jukebox = [6.1, 1.2, -5.8];
  O.box(-4.3, 0, -4.45, 0.9, 1.95, 0.7, '#3f6fd8', { solid: true }); O.box(-4.3, 1.62, -4.06, 0.8, 0.24, 0.05, '#ffd04a', { glow: 1.4 }); O.box(-4.3, 0.95, -3.95, 0.86, 0.08, 0.34, '#2a2350', { thin: true }); O.cyl(-4.5, 1.03, -3.95, 0.02, 0.02, 0.12, '#ffffff', { thin: true }); O.shape(new THREE.IcosahedronGeometry(0.05, 1), -4.5, 1.18, -3.95, '#ff5d5d', { thin: true }); for (const i of [0, 1]) O.cyl(-4.2 + i * 0.15, 1.03, -3.95, 0.04, 0.04, 0.03, ['#5dffb0', '#ffd04a'][i], { glow: 1.4 }); screens.push({ x: -4.3, y: 1.33, z: -4.07, w: 0.7, h: 0.5, kind: 'radar' }); spots.arcade = [-4.3, 1.3, -4.0];
  for (const y of [0.7, 1.3, 1.9]) O.box(-4.3, y, -0.4, 2.7, 0.05, 0.4, '#a98bf0', {}); for (const s of [-1, 1]) O.box(-4.3 + s * 1.35, 0.5, -0.4, 0.06, 1.9, 0.42, '#2a2350', {}); O.collide(-4.3, 1.4, -0.4, 2.7, 1.9, 0.5); O.box(-4.3, 2.36, -0.4, 2.6, 0.03, 0.1, '#ffe06a', { glow: 1.4 }); spots.shelf = [-4.3, 1.4, -0.5];

  // ---- Engine room
  E.cyl(0, 0, 21.5, 2.7, 2.5, 0.4, '#5c5678', { sides: 16, solid: true }); E.cyl(0, 0.4, 21.5, 1.9, 1.5, 0.7, '#33304a', { sides: 12, solid: true });
  E.cyl(0, 5.6, 21.5, 1.5, 2.2, 1.4, '#33304a', { sides: 12 }); E.collide(0, 3, 21.5, 2.2, 6, 2.2);
  E.cyl(0, 0.36, 21.5, 2.35, 2.35, 0.06, '#4fe3ff', { sides: 16, glow: 1.2 });
  for (let i = 0; i < 4; i++) { const a = Math.PI / 4 + i * Math.PI / 2, x = Math.cos(a) * 1.75, z = 21.5 + Math.sin(a) * 1.75; E.box(x, 0.4, z, 0.28, 6.6, 0.28, '#7d6f93', { ry: -a, solid: true }); }
  for (const s of [-1, 1]) {
    E.shape(new THREE.CylinderGeometry(0.95, 0.95, 8, 10, 12).rotateX(Math.PI / 2), s * 6.2, 1.5, 22.5, '#a3506f', { solid: true });
    for (let i = 0; i < 4; i++) E.shape(new THREE.CylinderGeometry(1.08, 1.08, 0.3, 10).rotateX(Math.PI / 2), s * 6.2, 1.5, 19.3 + i * 2.1, '#33304a', { thin: true });
    E.box(s * 6.2, 0, 22.5, 1.2, 0.7, 7, '#33304a', { solid: true });
    E.shape(new THREE.CylinderGeometry(0.28, 0.28, 14, 8, 20).rotateX(Math.PI / 2), s * 7.2, 5.6, 21, '#e08a3c', { thin: true }); E.shape(new THREE.CylinderGeometry(0.2, 0.2, 14, 8, 20).rotateX(Math.PI / 2), s * 6.5, 6.1, 21, '#4d8fe8', { thin: true });
    E.box(s * 3.6, 0, 27.4, 3.4, 2.4, 0.9, '#5c5678', { solid: true }); screens.push({ x: s * 3.6, y: 1.5, z: 26.93, w: 2.4, h: 1.2, ry: Math.PI, kind: s > 0 ? 'graph' : 'bars' });
    E.box(s * 5.4, 0, 15.2, 2.2, 1.0, 0.8, '#5c5678', { solid: true }); for (let i = 0; i < 5; i++) E.box(s * 5.4 - 0.7 + i * 0.35, 1.0, 15.3, 0.16, 0.06, 0.16, ['#ff5d5d', '#ffd166', '#5dffb0'][i % 3], { glow: 1.4 });
  }
  E.box(0, 0, 18.35, 1.3, 1.0, 0.5, '#3f3b58', { solid: true }); E.box(0, 1.0, 18.35, 1.4, 0.08, 0.62, '#8f86b8', {});
  spots.reactor = [0, 1.15, 18.35];
  furnishDecks({ rooms, spots, screens, crate, chair, plant });
  void colliders;
}
