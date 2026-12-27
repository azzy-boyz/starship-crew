// Zapping, getting hurt, stardust and the things you can buy with it.
import * as THREE from 'three';
import { Lit } from './detail.js';
import { makeZapper, makeBit, ZAP } from './avatar.js';
import { burst, shadow, confetti } from './fx.js';
import { hurtFoe, tickFoes, clearShots, HIT } from './foes.js';
import { sendCrew } from './net.js';
import { GUNS, SHOTS } from './gear.js';
import * as mischief from './mischief.js';
import * as audio from './audio.js';
const { sfx } = audio;

let G, gun, bit, bolts = [], targets = [], extra = [], gemsM, loose = [], cool = 0, kick = 0, safe = 0, calm = 0, armed = 0, foe = null, foeT = 0, combo = 0, comboT = 0, hud = '', aimV = new THREE.Vector3(), v = new THREE.Vector3(), side = new THREE.Vector3(), O = new THREE.Object3D(), blue = new THREE.Color('#7fdcff').multiplyScalar(1.35), gold = new THREE.Color('#ffc83a').multiplyScalar(1.5);
const POWER = [1, 1.5, 2.2, 3], RATE = [1, 0.92, 0.83, 0.71], shapes = {}, PARTY = ['#ff5a7a', '#6fd8ff', '#ffe06a', '#7dffa0', '#d79aff'];
export const wield = (i) => { gun.userData.z.userData.kind(i); };
export const SHOP = [
  ['zap', 'Stronger zapper', 'Your zaps do more and fly faster.', [30, 70, 140]], ['heart', 'Extra heart', 'You can take one more hit.', [25, 60, 120]], ['jets', 'Jump jets', 'Jump again in mid-air, and hold jump to glide.', [40]], ['turbo', 'Turbo hoverboard', 'Your hoverboard goes much faster.', [50]], ['bit', 'Bit, the companion', 'A little drone that follows you and pulls in stardust.', [35]],
];
export const up = (k) => G.save.up[k] || 0;
export const hearts = () => 4 + up('heart') ;
export const state = { hearts: 4 };

export function setupAction(game) {
  G = game; gun = new THREE.Group(); const z = makeZapper(up('zap')); z.userData.kind(G.save.gun); gun.add(z); gun.userData.z = z; const glove = new THREE.Mesh(new THREE.SphereGeometry(0.06, 12, 9), new Lit({ color: '#34315a' })), arm = new THREE.Mesh(new THREE.CylinderGeometry(0.055, 0.075, 0.4, 12).rotateX(1.35).translate(0.02, -0.17, 0.24), new Lit({ color: '#ff6f52' })); glove.position.set(0, -0.12, 0.05); gun.add(glove, arm); gun.userData.arm = arm; gun.visible = false; gun.traverse((o) => { if (o.material) o.material.fog = false; }); G.cam.add(gun); G.scene.add(G.cam);
  bit = makeBit(); bit.visible = false; G.scene.add(bit); for (const k in SHOTS) shapes[k] = SHOTS[k]();
  for (let i = 0; i < 48; i++) { const m = new THREE.Mesh(shapes.bolt, new THREE.MeshBasicMaterial({ transparent: true })); m.visible = false; G.scene.add(m); bolts.push({ m, v: new THREE.Vector3(), t: 0 }); }
  gemsM = new THREE.InstancedMesh(new THREE.OctahedronGeometry(0.2).scale(0.8, 1.25, 0.8), new THREE.MeshBasicMaterial(), 150); gemsM.frustumCulled = false; gemsM.setColorAt(0, blue); gemsM.count = 0; G.scene.add(gemsM); state.hearts = hearts();
}

// ---------- the zapper
export const canZap = () => (G.S.out || targets.length > 0) && !G.S.seat && !G.P.fly && !G.P.car && !G.building?.();
export const isArmed = () => armed > 0 && canZap();
export const setTargets = (t) => { targets = t; };
export const getTargets = () => (extra.length && G.S.out ? [...targets, ...extra] : targets), setExtra = (t) => { extra = t; };
export function zap() {
  if (cool > 0 || !canZap() || G.S.mode !== 'play') return; const { S, P, eye, dir } = G, l = up('zap'), kind = G.save.gun, g = GUNS[kind]; cool = g.rate * RATE[l]; kick = 1; armed = 5; aimV.copy(dir); let best = G.isTouch ? 0.955 : 0.985;
  // lean towards whatever you are nearly pointing at
  const consider = (x, y, z, vz = 0) => { v.set(x, y, z).sub(eye); if (vz) v.z += (vz * v.length()) / g.v; const d = v.length(); if (d > Math.min(34, g.v * g.life)) return; v.divideScalar(d); const q = v.dot(dir) + (d < 5 ? 0.03 : 0); if (q > best) { best = q; aimV.copy(v); } };
  if (S.out) for (const f of G.world().foes || []) if (!f.dead && f.g.visible) consider(f.x, f.y + (f.kind === 2 ? 0 : HIT.TALL[f.kind] * 0.55), f.z); for (const t of getTargets()) if (!t.soft) consider(t.p.x, t.p.y, t.p.z, t.vz); if (S.out && best < 0.99) for (const p of G.stuff().all) if (p.gone <= 0 && (p.K.pop || p.K.boom)) { const b = best; if (best < 0.993) best = 0.993; consider(p.x, p.y, p.z); if (best === 0.993) best = b; }
  side.set(Math.cos(P.yaw), 0, -Math.sin(P.yaw)); v.copy(eye).addScaledVector(side, 0.2).addScaledVector(aimV, 0.5); v.y -= 0.18; if (S.third) v.copy(P.pos).addScaledVector(side, 0.36).addScaledVector(aimV, 0.7).setY(P.pos.y + 1.3); const far = v.clone(); v.copy(eye).addScaledVector(aimV, 26).sub(far).normalize();
  if (G.battle?.playing()) { if (G.battle.fire(far, v)) { cool = 0.27; burst(far.x, far.y, far.z, '#ffffff', 2, { speed: 1, up: 0.6, t: 0.16, size: 0.1, g: 0 }); if (S.third) P.face = P.yaw; } else cool = 0.1; return; }
  if (g.up < 0) v.y += Math.min(0.22, 26 * -g.up / (g.v * g.v) * 0.28); shot(far.x, far.y, far.z, v, l, true, kind); burst(far.x, far.y, far.z, kind ? g.glow : ZAP[l], 3, { speed: 1, up: 0.6, t: 0.16, size: 0.1, g: 0 }); if (S.third) P.face = P.yaw; const r = (n) => Math.round(n * 100) / 100; sendCrew({ t: 'act', a: [1, r(far.x), r(far.y), r(far.z), r(v.x), r(v.y), r(v.z), l + kind * 4] });
}
const BANG = [(l, g) => sfx.zap(l, g), () => sfx.bubble(), () => sfx.pfft(), () => sfx.sproing(), () => sfx.slap(), () => sfx.snow(), () => sfx.toss(), (l, g) => { sfx.zap(3, g * 0.7); }];
export function shot(x, y, z, d, level, mine, kind = 0) {
  const g = GUNS[kind]; for (let i = 0; i < (g.n2 || 1); i++) {
    const b = bolts.find((q) => q.t <= 0) || bolts[0], w = g.wide || 0; b.t = g.life * (0.85 + Math.random() * 0.15); b.mine = mine; b.level = level; b.g = g; b.hops = g.hop || 0; b.v.copy(d).normalize(); b.v.x += (Math.random() - 0.5) * w * 2; b.v.y += (Math.random() - 0.5) * w * 2; b.v.z += (Math.random() - 0.5) * w * 2; b.v.normalize().multiplyScalar(g.v + level * 4 * (g.v > 30 ? 1 : 0.4)); b.m.geometry = shapes[g.shape || 'bolt']; b.m.position.set(x, y, z); b.m.lookAt(x + b.v.x, y + b.v.y, z + b.v.z); b.m.scale.setScalar(1);
    b.m.material.color.set(g.party ? PARTY[i % 5] : kind ? g.glow : ZAP[level] || ZAP[0]).multiplyScalar(g.shape === 'fish' || g.shape === 'ball' ? 1.1 : 1.6); b.m.material.opacity = g.shape === 'bubble' ? 0.4 : 1; b.m.visible = true;
  }
  const far = Math.hypot(x - G.P.pos.x, z - G.P.pos.z); if (far < 26) BANG[kind](level, mine ? 1 : 0.4);
}
function tickBolts(dt) {
  const V = G.S.out ? G.world() : null, stuff = V && G.stuff();
  for (const b of bolts) {
    if (b.t <= 0) continue; b.t -= dt; const q = b.m.position, g = b.g, size = g.size || 0; b.v.y += g.up * dt; if (g.shape === 'bubble') { b.v.multiplyScalar(Math.exp(-dt * 0.9)); b.m.scale.setScalar(Math.min(1.2, 0.4 + (g.life - b.t) * 3)); } const len = b.v.length() * dt, n = Math.max(1, Math.ceil(len / 0.5)), sx = b.v.x * dt / n, sy = b.v.y * dt / n, sz = b.v.z * dt / n; let done = false;
    for (let i = 0; i < n && !done; i++) {
      const ox = q.x, oy = q.y, oz = q.z; q.x += sx; q.y += sy; q.z += sz;
      if (V) for (const f of V.foes || []) { if (f.dead || !f.g.visible) continue; const h = HIT.TALL[f.kind], c = f.kind === 2 ? f.y : Math.max(f.y + 0.3, Math.min(f.y + h - 0.3, q.y)); if (Math.hypot(q.x - f.x, q.z - f.z) < HIT.R[f.kind] + 0.25 + size && Math.abs(q.y - c) < (f.kind === 2 ? 0.75 : 0.5) + size) { done = true; if (b.mine) { sfx.hit(); if (g.slow) f.slow = 1.6; hurtFoe(f, POWER[b.level] * g.dmg); } break; } }
      if (!done && b.mine) for (const t of getTargets()) if (q.distanceTo(t.p) < t.r + 0.2 + size) { done = true; t.hit(t, POWER[b.level] * g.dmg); break; }
      if (!done && b.mine && stuff) { const p = stuff.hit(q.x, q.y, q.z, 0.12 + size); if (p) { done = true; const k = g.kick * (1 + b.level * 0.12) * Math.max(0.6, p.K.m) ** 0.6, s = b.v.length() || 1; stuff.knock(p, b.v.x / s * k, g.lift ? g.lift * Math.max(0.6, p.K.m) ** 0.6 : k * 0.35 + 1.5, b.v.z / s * k, true); if (p.K.boom) p.fuse ||= 0.35; if (p.K.pop && !g.lift && g.kick > 6) stuff.knock(p, b.v.x / s * 20, 4, b.v.z / s * 20, true); } }
      if (!done) { const under = V && q.y < V.height(q.x, q.z), wall = !under && G.solids(q).find((c) => c.on && q.x > c.x0 && q.x < c.x1 && q.y > c.y0 && q.y < c.y1 && q.z > c.z0 && q.z < c.z1); if (under || wall) { if (b.hops-- > 0) { if (under || oy > wall.y1 || oy < wall.y0) b.v.y = Math.abs(b.v.y) * (oy < (wall?.y0 ?? -99) ? -0.8 : 0.8) + (under ? 1.5 : 0); else if (ox < wall.x0 || ox > wall.x1) b.v.x *= -0.9; else b.v.z *= -0.9; q.set(ox, oy, oz); sfx.bounce(); break; } done = true; } }
      if (!done && !V && q.y < 0.05) { if (b.hops-- > 0) { b.v.y = Math.abs(b.v.y) * 0.8; q.y = 0.06; break; } done = true; }
    }
    if (g.shape && g.shape !== 'bubble') { if (g.shape === 'fish') { b.m.lookAt(q.x - b.v.x, q.y - b.v.y, q.z - b.v.z); b.m.rotateY(Math.sin(b.t * 30) * 0.4); } else { b.m.rotation.x += dt * 9; b.m.rotation.y += dt * 7; } }
    if (done || (b.t <= 0 && g.blast)) { b.t = 0; if (g.blast) { if (V) stuff.blast(q.x, q.y, q.z, g.blast, b.mine ? true : undefined); else { sfx.splat(); burst(q.x, q.y, q.z, g.glow, 30, { speed: 5, up: 4 }); } } else burst(q.x, q.y, q.z, b.m.material.color, g.wet ? 14 : 8, { speed: 3, up: 2, t: 0.35, size: 0.11 }); if (g.wet) sfx.splash(); } if (b.t <= 0) b.m.visible = false;
  }
}

// ---------- hearts
export function hurt(n, x, z) {
  const { P, S } = G; if (safe > 0 || S.down || P.car || P.flop || S.mode !== 'play' || P.fly || S.jump) return; safe = 1.1; calm = 0; state.hearts -= n; const dx = P.pos.x - x, dz = P.pos.z - z, d = Math.hypot(dx, dz) || 1; P.vel.x = (dx / d) * 8; P.vel.z = (dz / d) * 8; P.vel.y = 3; P.ground = false; P.stun = 0.25; S.shake = 0.5; sfx.ouch(); const f = G.$('hurt'); f.classList.remove('on'); void f.offsetWidth; f.classList.add('on');
  if (state.hearts <= 0) { state.hearts = 0; S.down = true; G.unflop(); G.setBoard(false); G.$('fade').classList.add('on'); setTimeout(() => { S.down = false; state.hearts = hearts(); safe = 3; if (S.out) G.goOut(true); clearShots(); G.$('fade').classList.remove('on'); G.toast('Your suit beamed you back to the landing site. Your stardust is safe.'); }, 900); }
}
export const heal = () => { state.hearts = hearts(); };

// ---------- stardust
export function loot(x, y, z, n) { while (n > 0) { const worth = n >= 9 ? 5 : 1; n -= worth; const a = Math.random() * 6.283, s = 1.5 + Math.random() * 3; loose.push({ x, y, z, vx: Math.cos(a) * s, vy: 4 + Math.random() * 3, vz: Math.sin(a) * s, w: worth, t: 0 }); } if (loose.length > 80) loose.splice(0, loose.length - 80); }
export function addDust(n) { G.save.dust += n; G.xp?.gain(n); comboT = 1.4; combo = Math.min(14, combo + 1); sfx.gem(combo); G.store(); const e = G.$('dust'); e.classList.remove('bump'); void e.offsetWidth; e.classList.add('bump'); }
function tickGems(dt, T) {
  const { P, S } = G, V = S.out ? G.world() : null, reach = up('bit') ? 7 : 3.4; let n = 0; const px = P.pos.x, py = P.pos.y + 0.9, pz = P.pos.z;
  const put = (x, y, z, w) => { if (n >= 150) return; O.position.set(x, y, z); O.rotation.set(0, T * 2.4 + x, 0); O.scale.setScalar(w > 1 ? 1.5 : 1); O.updateMatrix(); gemsM.setMatrixAt(n, O.matrix); gemsM.setColorAt(n++, w > 1 ? gold : blue); };
  if (V?.gems) for (const g of V.gems) { if (g.t > 0) { g.t -= dt; continue; } const dx = px - g.x, dy = py - g.y, dz = pz - g.z, d = Math.hypot(dx, dy, dz); if (d > 85) continue; if (d < reach && !S.down) { g.t = 420; loose.push({ x: g.x, y: g.y, z: g.z, vx: 0, vy: 1, vz: 0, w: g.w || 1, t: 1 }); continue; } put(g.x, g.y + Math.sin(T * 2 + g.x) * 0.1, g.z, g.w || 1); }
  for (let i = loose.length - 1; i >= 0; i--) {
    const g = loose[i]; g.t += dt; const dx = px - g.x, dy = py - g.y, dz = pz - g.z, d = Math.hypot(dx, dy, dz); if (d < 0.75) { loose.splice(i, 1); addDust(g.w); burst(g.x, g.y, g.z, g.w > 1 ? gold : blue, 4, { speed: 1.5, up: 1.5, t: 0.3, size: 0.08 }); continue; } if (g.t > 40) { loose.splice(i, 1); continue; }
    if (g.t > 0.7 && d < reach + 1.5) { const s = 7 + g.t * 3; g.vx = (dx / d) * s; g.vy = (dy / d) * s; g.vz = (dz / d) * s; } else { g.vy -= 12 * dt; const f = (V ? V.height(g.x, g.z) : 0) + 0.35; if (g.y < f && g.vy < 0) { g.y = f; g.vy *= -0.45; g.vx *= 0.6; g.vz *= 0.6; } } g.x += g.vx * dt; g.y += g.vy * dt; g.z += g.vz * dt; put(g.x, g.y, g.z, g.w);
  }
  gemsM.count = n; gemsM.instanceMatrix.needsUpdate = true; if (gemsM.instanceColor) gemsM.instanceColor.needsUpdate = true;
}
export const clearLoot = () => { loose.length = 0; };

// ---------- beating the big ones
export const showFoe = (f) => { foe = f; foeT = f.kind === 3 ? 9 : 3; };
export function beat(f, from) { const loc = G.W.loc, first = !G.save.boss[loc]; G.save.boss[loc] = (G.save.boss[loc] || 0) + 1; G.store(); setTimeout(() => G.toast(`${from ? `${from} and you beat` : 'You beat'} ${f.name}!${first ? ' A trophy is waiting in the Lookout.' : ''}`), 400); sfx.win(); G.shelf?.(); }

// ---------- the workbench on the ship
export function shop() {
  const el = (t, txt, cls) => { const e = document.createElement(t); if (txt) e.textContent = txt; if (cls) e.className = cls; return e; };
  G.panel('Workbench', (b) => { const list = el('div'), head = el('p'); const draw = () => { head.textContent = `You have ${G.save.dust} stardust. Find more on the worlds, in chests and from the creatures you beat.`; list.replaceChildren(...SHOP.map(([k, n, d, cost]) => { const l = up(k), r = el('div', '', 'person'), w = el('div'); w.append(el('b', cost.length > 1 && l ? `${n} (${l} of ${cost.length})` : n), el('span', d)); r.append(w); if (l >= cost.length) r.append(el('span', 'Yours')); else { const q = el('button', `${cost[l]} stardust`, G.save.dust >= cost[l] ? 'main' : ''); q.disabled = G.save.dust < cost[l]; q.onclick = () => { if (G.save.dust < cost[l]) return; G.save.dust -= cost[l]; G.save.up[k] = l + 1; G.store(); sfx.power(); if (k === 'heart') state.hearts = hearts(); if (k === 'zap') { gun.userData.z.userData.level(l + 1); G.avatar.zap.userData.level(l + 1); } draw(); }; r.append(q); } return r; })); }; draw(); b.append(head, list); });
}

// ---------- every frame
export function tickAction(dt, T, eye) {
  const { S, P, $ } = G; cool -= dt; safe -= dt; armed -= dt; kick = Math.max(0, kick - dt * 6); comboT -= dt; if (comboT < 0) combo = 0; calm += dt; mischief.tick(dt); if (calm > 6 && state.hearts < hearts() && !S.down) { calm = 4; state.hearts++; }
  if (S.mode === 'play' && G.firing()) zap(); if (S.out) { const V = G.world(); if (V.foes) tickFoes(dt, T, V, eye); } tickBolts(dt); tickGems(dt, T);
  gun.visible = canZap() && !S.third && !S.locker && !P.board && !P.car && !P.flop && !(P.bonk > 0) && S.mode === 'play'; if (gun.visible) { const b = G.bob(), m = Math.min(1, P.speed / 5); gun.scale.setScalar(0.72); gun.position.set(0.25 + Math.sin(b / 2) * 0.014 * m, -0.225 + Math.abs(Math.cos(b / 2)) * 0.014 * m + Math.sin(T * 1.6) * 0.003 - G.sprint() * 0.05, -0.44 + kick * 0.08); gun.rotation.set(kick * 0.16 - G.sprint() * 0.35, 0.09 + G.sprint() * 0.3, Math.sin(b / 2) * 0.02 * m); gun.userData.arm.material.color.set(G.suit()); }
  bit.visible = !!up('bit') && !S.third && !S.locker && S.mode !== 'menu'; if (bit.visible) { v.set(P.pos.x - Math.sin(P.yaw - 0.7) * 2.2, P.pos.y + 1.75 + Math.sin(T * 2.1) * 0.08, P.pos.z - Math.cos(P.yaw - 0.7) * 2.2); if (bit.position.distanceTo(v) > 12) bit.position.copy(v); v.addScaledVector(P.vel, 0.1), bit.position.lerp(v, Math.min(1, dt * 9)); bit.rotation.y += Math.atan2(Math.sin(P.yaw - bit.rotation.y), Math.cos(P.yaw - bit.rotation.y)) * Math.min(1, dt * 5); }
  if (S.out && S.third && !P.car) shadow(P.pos.x, G.world().height(P.pos.x, P.pos.z) > P.pos.y - 6 ? Math.max(G.world().height(P.pos.x, P.pos.z), P.floor ?? -99) : P.pos.y, P.pos.z, 0.62, P.floor > G.world().height(P.pos.x, P.pos.z) + 0.05 ? null : G.world().height); else if (S.third && !S.seat) shadow(P.pos.x, P.floor || 0, P.pos.z, 0.55);
  foeT -= dt; const fb = $('foe'), show = foeT > 0 && foe && S.out; fb.hidden = !show; if (show) { $('foename').textContent = foe.name; $('foebar').style.width = `${Math.max(0, foe.hp / foe.max) * 100}%`; }
  const s = `${state.hearts}/${hearts()}/${G.save.dust}`; if (s !== hud) { hud = s; $('hearts').replaceChildren(...Array.from({ length: hearts() }, (_, i) => { const e = document.createElement('i'); if (i >= state.hearts) e.className = 'off'; return e; })); $('dust').textContent = G.save.dust; }
}
export { confetti };
