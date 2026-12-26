// The astronaut you see in third-person view. Friends will use the same model later.
import * as THREE from 'three';
export const SUITS = [['Coral', '#ff6f52'], ['Sky', '#4d9bff'], ['Leaf', '#4fcf6a'], ['Sun', '#ffd04a'], ['Violet', '#a874ff'], ['Rose', '#ff7fb8']];

export function makeAvatar(color) {
  const g = new THREE.Group(), M = (c) => new THREE.MeshLambertMaterial({ color: c, flatShading: true });
  const suit = M(color), white = M('#f3f1ee'), dark = M('#34315a'), visor = new THREE.MeshBasicMaterial({ color: '#17305c' }), shine = new THREE.MeshBasicMaterial({ color: '#9fe6ff' });
  const box = (p, m, w, h, d, x, y, z, taper = 1) => {
    const b = new THREE.BoxGeometry(w, h, d); const a = b.attributes.position;
    for (let i = 0; i < a.count; i++) if (a.getY(i) < 0) { a.setX(i, a.getX(i) * taper); a.setZ(i, a.getZ(i) * taper); }
    const o = new THREE.Mesh(b, m); o.position.set(x, y, z); p.add(o); return o;
  };
  const body = new THREE.Group(); g.add(body);
  box(body, white, 0.52, 0.56, 0.32, 0, 1.03, 0, 0.82); box(body, suit, 0.54, 0.14, 0.34, 0, 1.24, 0); box(body, dark, 0.45, 0.09, 0.29, 0, 0.77, 0);
  box(body, suit, 0.2, 0.14, 0.05, 0, 1.03, -0.16); box(body, suit, 0.42, 0.5, 0.2, 0, 1.08, 0.25, 0.9); box(body, white, 0.26, 0.1, 0.05, 0, 1.18, 0.36);
  const head = new THREE.Group(); head.position.y = 1.36; body.add(head);
  const helm = new THREE.Mesh(new THREE.IcosahedronGeometry(0.265, 2), white); helm.position.y = 0.17; head.add(helm);
  const vis = new THREE.Mesh(new THREE.IcosahedronGeometry(0.215, 2), visor); vis.scale.set(1.02, 0.78, 0.8); vis.position.set(0, 0.17, -0.12); head.add(vis);
  const s = new THREE.Mesh(new THREE.BoxGeometry(0.1, 0.03, 0.02), shine); s.position.set(-0.07, 0.25, -0.265); s.rotation.set(0.3, 0.3, 0.3); head.add(s);
  for (const k of [-1, 1]) box(head, suit, 0.06, 0.15, 0.15, k * 0.265, 0.17, 0);
  const limb = (x, y, up, w) => {
    const top = new THREE.Group(); top.position.set(x, y, 0); body.add(top); box(top, white, w, up, w, 0, -up / 2, 0, 0.88);
    const low = new THREE.Group(); low.position.y = -up; top.add(low); box(low, suit, w * 0.95, up * 0.95, w * 0.95, 0, -up / 2, 0, 0.9);
    return { top, low };
  };
  const aL = limb(-0.34, 1.26, 0.27, 0.15), aR = limb(0.34, 1.26, 0.27, 0.15), lL = limb(-0.135, 0.76, 0.35, 0.19), lR = limb(0.135, 0.76, 0.35, 0.19);
  for (const a of [aL, aR]) box(a.low, dark, 0.15, 0.12, 0.15, 0, -0.29, 0);
  for (const l of [lL, lR]) box(l.low, dark, 0.2, 0.1, 0.3, 0, -0.35, -0.04);
  let ph = 0, waveT = 0;
  return {
    group: g, wave: () => { waveT = 2.2; }, setColor: (c) => suit.color.set(c),
    update(dt, speed, air, look, sit) {
      ph += dt * (3.2 + speed * 1.55) * (speed > 0.2 ? 1 : 0);
      const k = Math.min(1, speed / 3.5), a = Math.sin(ph) * 0.62 * k, mix = 1 - Math.exp(-dt * 14);
      const to = (o, v) => { o.rotation.x += (v - o.rotation.x) * mix; };
      if (sit) { to(lL.top, 1.5); to(lR.top, 1.5); to(lL.low, -1.5); to(lR.low, -1.5); to(aL.top, 0.5); to(aR.top, 0.5); to(aL.low, 0.5); to(aR.low, 0.5); body.position.y = -0.3; }
      else if (air) { to(lL.top, 0.7); to(lR.top, -0.1); to(lL.low, -0.9); to(lR.low, -0.5); to(aL.top, -0.5); to(aR.top, 0.5); }
      else {
        to(lL.top, a); to(lR.top, -a); to(lL.low, -Math.max(0, -Math.cos(ph)) * 0.95 * k); to(lR.low, -Math.max(0, Math.cos(ph)) * 0.95 * k);
        to(aL.top, -a * 0.9); to(aR.top, a * 0.9); to(aL.low, 0.25 + k * 0.5); to(aR.low, 0.25 + k * 0.5);
        body.position.y = Math.abs(Math.cos(ph)) * 0.045 * k + Math.sin(performance.now() / 700) * 0.006;
      }
      if (waveT > 0) { waveT -= dt; aR.top.rotation.x = 2.7; aR.low.rotation.x = 0.3; aR.top.rotation.z = Math.sin(waveT * 11) * 0.35; } else aR.top.rotation.z = 0;
      if (!sit) body.position.y = Math.max(body.position.y, 0);
      body.rotation.x = -0.09 * k; head.rotation.x = look * 0.6;
    },
  };
}
