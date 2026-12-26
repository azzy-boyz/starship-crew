// Other players: their astronauts, name tags and speech bubbles, plus the crew panel.
import * as THREE from 'three';
import { makeAvatar, SUITS } from './avatar.js';
import { shadow } from './fx.js';
import { net, sendMe, sendCrew, visit, tidyCode, showCode, REALMS, REALM_MAX, realmCount, joinRealm, mute } from './net.js';

export const EMOTES = ['Hello!', 'Follow me!', 'Look at this!', 'Nice!', 'Wait for me!', 'Ready to go?'];
export const others = new Map();

function label(text, bubble) {
  const c = document.createElement('canvas'), x = c.getContext('2d'), font = `700 ${bubble ? 44 : 40}px Bahnschrift, "Avenir Next", "Segoe UI", Roboto, sans-serif`;
  x.font = font; c.width = Math.ceil(x.measureText(text).width) + 48; c.height = 72; x.font = font;
  x.fillStyle = bubble ? '#fff' : '#241c4dcc'; x.beginPath(); x.roundRect(0, 0, c.width, 72, 24); x.fill();
  x.fillStyle = bubble ? '#241c4d' : '#fff'; x.textAlign = 'center'; x.textBaseline = 'middle'; x.fillText(text, c.width / 2, 38);
  const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace;
  const s = new THREE.Sprite(new THREE.SpriteMaterial({ map: t, transparent: true, depthWrite: false })); s.scale.set(c.width / 72 * 0.21, 0.21, 1); return s;
}
const drop = (o) => { o?.removeFromParent(); o?.material.map.dispose(); o?.material.dispose(); };

export function addOther(p, parent) {
  const old = others.get(p.id);
  if (old) { old.av.setColor(SUITS[p.suit][1]); if (old.name !== p.name) { drop(old.tag); old.name = p.name; old.tag = label(p.name); old.tag.position.y = 2.02; old.av.group.add(old.tag); } return; }
  const av = makeAvatar(SUITS[p.suit][1]), tag = label(p.name); tag.position.y = 2.02; av.group.add(tag); av.group.visible = false; parent.add(av.group);
  others.set(p.id, { av, tag, name: p.name, buf: [], pos: av.group.position, speed: 0, face: 0, look: 0, flags: 0 });
}
export function removeOther(id) {
  const o = others.get(id); if (!o) return; drop(o.tag); drop(o.bubble); o.av.group.removeFromParent();
  o.av.group.traverse((m) => { if (!m.geometry?.userData.keep) m.geometry?.dispose(); m.material?.dispose?.(); }); others.delete(id);
}
export function moveOther([id, ...v]) { const o = others.get(id); if (!o) return; o.buf.push([performance.now(), ...v]); if (o.buf.length > 20) o.buf.shift(); }
export function emote(id, k) { const o = others.get(id); if (!o) return; drop(o.bubble); o.bubble = label(EMOTES[k], true); o.bubble.position.y = 2.32; o.av.group.add(o.bubble); o.bubbleT = 4; if (k === 0) o.av.wave(); }

// Shown slightly in the past, so movement stays smooth when messages arrive unevenly.
export function tickOthers(dt, out, ground) {
  const now = performance.now();
  for (const [id, o] of others) {
    const t = now - (net.crew.get(id)?.direct ? 150 : 330), b = o.buf; if (!b.length) continue; while (b.length > 2 && b[1][0] <= t) b.shift();
    const p = b[0], q = b[1] || p, k = q === p ? 1 : Math.min(1, Math.max(0, (t - p[0]) / (q[0] - p[0] || 1))), px = o.pos.x, pz = o.pos.z;
    const first = !o.init, L = (i) => p[i] + (q[i] - p[i]) * k; o.init = true; o.av.group.visible = !!(o.flags & 4) === !!out; o.pos.set(L(1), L(2), L(3));
    const d = Math.atan2(Math.sin(q[4] - p[4]), Math.cos(q[4] - p[4])); o.av.group.rotation.y = p[4] + d * k; o.look = L(5); o.flags = q[6];
    const v = first || dt <= 0 ? 0 : Math.min(8, Math.hypot(o.pos.x - px, o.pos.z - pz) / dt); o.speed += (v - o.speed) * Math.min(1, dt * 10);
    const f = o.flags; o.av.update(dt, o.speed, { air: !!(f & 1), look: o.look, sit: !!(f & 2), board: !!(f & 8), aim: !!(f & 16), dance: !!(f & 32), jet: !!(f & 64), bit: !!(f & 128) }); if (o.av.group.visible && !(f & 2)) shadow(o.pos.x, f & 1 && ground ? ground(o.pos.x, o.pos.z) : o.pos.y, o.pos.z, 0.6, out ? ground : null); if (o.bubble && (o.bubbleT -= dt) <= 0) { drop(o.bubble); o.bubble = null; }
  }
}

// ---------- the crew panel
const el = (t, txt, cls) => { const e = document.createElement(t); if (txt) e.textContent = txt; if (cls) e.className = cls; return e; };
const btn = (txt, f, cls) => { const b = el('button', txt, cls); b.onclick = f; return b; };
let live = null;
export function crewPanel(body, g) {
  const top = el('div', '', 'live'), form = el('form', '', 'codeform'), input = el('input'), low = el('div', '', 'live');
  input.id = 'joincode'; input.placeholder = "Friend's crew code"; input.setAttribute('aria-label', "Friend's crew code"); input.autocomplete = 'off'; input.spellcheck = false; input.maxLength = 12;
  const code = () => { const c = tidyCode(input.value); if (c.length !== 8) { g.toast('A crew code has 8 letters and numbers.'); return ''; } if (c === net.code) { g.toast('That is your own code. Give it to a friend.'); return ''; } return c; };
  form.onsubmit = (e) => { e.preventDefault(); const c = code(); if (c) { g.close(); visit(c); } };
  const join = el('button', 'Visit', 'main'), add = btn('Add friend', () => { const c = code(); if (c) sendMe({ t: 'add', code: c }); }); join.type = 'submit'; add.type = 'button';
  form.append(input, join, add); form.hidden = net.realm >= 0; body.append(...(net.realm >= 0 ? [] : [btn('Online realms: share a ship with anyone', g.realms, 'wide realmbtn')]), top, form, low); live = { top, low, g }; refreshPanel();
}
export function closeCrew() { live = realms = null; }
let realms = null;
export function realmPanel(body, g) { const l = el('div', '', 'live'); body.append(el('p', `Each realm is one big ship that everyone in it shares, up to ${REALM_MAX} at a time. You all start on board, and anyone can use the star map to fly the whole crew to a world. You talk with set phrases, and nobody sees your real name.`), l); realms = { l, g }; refreshRealms(); }
export function refreshRealms() {
  if (!realms) return; const { l, g } = realms; l.replaceChildren(); if (!net.on) return l.append(el('p', 'Connecting. If this takes long, check your internet.', 'note'));
  REALMS.forEach((n, i) => { const c = realmCount(i), here = net.realm === i, r = row(n, here ? 'You are here' : c ? `${c} playing` : 'Empty', ...(here ? [] : [btn(c >= REALM_MAX ? 'Full' : 'Join', () => { g.close(); joinRealm(i); }, c && c < REALM_MAX ? 'main' : '')])); r.classList.toggle('online', c > 0); l.append(r); });
}
const row = (name, note, ...b) => { const r = el('div', '', 'person'), w = el('div'); w.append(el('b', name), el('span', note)); r.append(w, ...b); return r; };
export function refreshPanel() {
  if (!live) return; const { top, low, g } = live; top.replaceChildren(); low.replaceChildren();
  if (!net.on) { top.append(el('p', 'Connecting. If this takes long, check your internet. You can keep playing meanwhile.', 'note')); return; }
  if (net.realm >= 0) {
    top.append(el('p', `You are on the ${REALMS[net.realm]} realm's ship with everyone else who joined it. Names here are made up. Use the star map on the Bridge to fly somewhere together.`)); low.append(btn('Go back to my ship', () => { g.close(); visit(net.code); }, 'wide'));
    if (net.crew.size) low.append(el('h3', 'On this ship')); for (const p of net.crew.values()) low.append(row(p.name, '', btn('Hide player', () => mute(p.id)))); return;
  }
  const mine = el('div', '', 'mycode'); mine.append(el('span', 'Your crew code'), el('strong', showCode(net.code)), btn('Copy invite link', async (e) => { const b = e.currentTarget, url = location.origin + location.pathname + '#' + net.code; try { await navigator.clipboard.writeText(url); b.textContent = 'Copied'; } catch { g.toast(url); } }));
  top.append(mine, el('p', 'Anyone with your code can visit while you are online. Friends can see when you are online and drop in.', 'note'));
  if (!net.mine) low.append(btn('Go back to my ship', () => { g.close(); visit(net.code); }, 'wide'));
  if (net.crew.size) {
    low.append(el('h3', net.mine ? 'On your ship now' : `On ${net.shipName}'s ship`));
    for (const p of net.crew.values()) low.append(row(p.name, '', btn('Add friend', () => sendCrew({ t: 'befriend', id: p.id })), ...(net.mine ? [sure('Remove', () => sendCrew({ t: 'kick', id: p.id }))] : [])));
  }
  if (net.asks.length) { low.append(el('h3', 'Friend requests')); for (const a of net.asks) low.append(row(a.name, '', btn('Accept', () => sendMe({ t: 'accept', code: a.code }), 'main'), btn('No', () => sendMe({ t: 'decline', code: a.code })))); }
  low.append(el('h3', 'Friends'));
  if (!net.friends.length) low.append(el('p', 'No friends yet. Send someone your invite link, or type their code above.', 'note'));
  for (const f of [...net.friends].sort((a, b) => b.online - a.online || a.name.localeCompare(b.name))) {
    const here = !net.mine && net.host === f.code, r = row(f.name, f.online ? (f.realm >= 0 ? `Online, in the ${REALMS[f.realm]} realm` : f.here ? 'On your ship' : f.at ? `Online, on ${f.at}'s ship` : 'Online') : 'Offline', ...(here || f.here || !f.online ? [] : [f.realm >= 0 ? btn('Join realm', () => { g.close(); joinRealm(f.realm); }, 'main') : btn('Visit', () => { g.close(); visit(f.code); }, 'main')]), ...(f.online && net.mine && !f.here ? [btn('Invite', (e) => { sendMe({ t: 'invite', code: f.code }); e.currentTarget.textContent = 'Invited'; })] : []), sure('Unfriend', () => sendMe({ t: 'remove', code: f.code })));
    r.classList.toggle('online', f.online); low.append(r);
  }
}
const sure = (txt, f) => btn(txt, (e) => { const b = e.currentTarget; if (b.dataset.ok) return f(); b.dataset.ok = 1; b.textContent = 'Sure?'; });
