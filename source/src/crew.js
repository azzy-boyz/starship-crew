// Other players: their astronauts, name tags and speech bubbles, plus the crew panel.
import * as THREE from 'three';
import { makeAvatar } from './avatar.js';
import { shadow } from './fx.js';
import { BOARDS } from './gear.js';
import { net, sendMe, sendCrew, visit, tidyCode, showCode, REALMS, REALM_MAX, realmCount, joinRealm, mute, isFriend, canAsk, answerAsk, quiet, report, LOCS } from './net.js';

export const EMOTES = ['Hello!', 'Follow me!', 'Look at this!', 'Nice!', 'Wait for me!', 'Ready to go?'];
export const others = new Map();
// Everyone flies where they like, so two people only meet on the ship, or outside on the same world.
let HERE = () => ({ out: false, loc: 'space' }); export const setHere = (f) => { HERE = f; };
export const nearby = (o) => { const h = HERE(), out = !!(o.flags & 4); return out === !!h.out && (!out || o.loc === h.loc); };
export const online = () => net.realm >= 0 || !net.mine || net.crew.size > 0;

export function label(text, bubble) {
  const c = document.createElement('canvas'), x = c.getContext('2d'), font = `700 ${bubble ? 44 : 40}px Oxanium, "Avenir Next", "Segoe UI", Roboto, sans-serif`;
  x.font = font; c.width = Math.ceil(x.measureText(text).width) + 48; c.height = 72; x.font = font;
  x.fillStyle = bubble ? '#fff' : '#1d1a3fd8'; x.beginPath(); x.roundRect(0, 0, c.width, 72, bubble ? 24 : 14); x.fill();
  x.fillStyle = bubble ? '#241c4d' : '#fff'; x.textAlign = 'center'; x.textBaseline = 'middle'; x.fillText(text, c.width / 2, 38);
  const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace;
  const s = new THREE.Sprite(new THREE.SpriteMaterial({ map: t, transparent: true, depthWrite: false })); s.scale.set(c.width / 72 * 0.21, 0.21, 1); return s;
}
const drop = (o) => { o?.removeFromParent(); o?.material.map.dispose(); o?.material.dispose(); };

const dress = (av, p) => { av.setSuit(p.suit); av.setBoard(p.board || 0); av.setGun(p.gun || 0); };
const tagText = (p) => (p.level ? `Lv ${p.level}  ${p.name}` : p.name);
export function addOther(p, parent) {
  const old = others.get(p.id);
  if (old) { dress(old.av, p); old.pet = p.pet; old.pr = !!BOARDS[p.board]?.pet; if (old.name !== p.name || old.level !== p.level) { drop(old.tag); old.name = p.name; old.level = p.level; old.tag = label(tagText(p)); old.tag.position.y = 2.02; old.av.group.add(old.tag); } return; }
  const av = makeAvatar(p.suit), tag = label(tagText(p)); tag.position.y = 2.02; av.group.add(tag); av.group.visible = false; parent.add(av.group);
  dress(av, p); others.set(p.id, { av, tag, name: p.name, level: p.level, pet: p.pet, pr: !!BOARDS[p.board]?.pet, buf: [], pos: av.group.position, speed: 0, face: 0, look: 0, flags: 0 });
}
export function removeOther(id) {
  const o = others.get(id); if (!o) return; drop(o.tag); drop(o.bubble); o.av.group.removeFromParent();
  o.av.group.traverse((m) => { if (!m.geometry?.userData.keep) m.geometry?.dispose(); m.material?.dispose?.(); }); others.delete(id);
}
export function moveOther([id, ...v]) { const o = others.get(id); if (!o) return; o.buf.push([performance.now(), ...v]); if (o.buf.length > 20) o.buf.shift(); }
export function emote(id, k) { const o = others.get(id); if (!o) return; drop(o.bubble); o.bubble = label(EMOTES[k], true); o.bubble.position.y = 2.32; o.av.group.add(o.bubble); o.bubbleT = 4; if (k === 0) o.av.wave(); }

export function say(id, text) { const o = others.get(id); if (!o) return; drop(o.bubble); o.bubble = label(text.length > 42 ? `${text.slice(0, 40)}...` : text, true); o.bubble.position.y = 2.32; o.av.group.add(o.bubble); o.bubbleT = 6; }

// Shown slightly in the past, so movement stays smooth when messages arrive unevenly.
export function tickOthers(dt, out, ground) {
  const now = performance.now();
  for (const [id, o] of others) {
    const t = now - (net.crew.get(id)?.direct ? 150 : 330), b = o.buf; if (!b.length) continue; while (b.length > 2 && b[1][0] <= t) b.shift();
    const p = b[0], q = b[1] || p, k = q === p ? 1 : Math.min(1, Math.max(0, (t - p[0]) / (q[0] - p[0] || 1))), px = o.pos.x, pz = o.pos.z;
    const first = !o.init, L = (i) => p[i] + (q[i] - p[i]) * k; o.init = true; o.flags = q[6] & 4095; o.loc = LOCS[q[6] >> 12] || 'space'; o.av.group.visible = nearby(o) && !o.gone; o.pos.set(L(1), L(2), L(3));
    const d = Math.atan2(Math.sin(q[4] - p[4]), Math.cos(q[4] - p[4])); o.av.group.rotation.y = p[4] + d * k; o.look = L(5);
    const v = first || dt <= 0 ? 0 : Math.min(8, Math.hypot(o.pos.x - px, o.pos.z - pz) / dt); o.speed += (v - o.speed) * Math.min(1, dt * 10);
    const f = o.flags; o.av.update(dt, o.speed, { air: !!(f & 1), look: o.look, sit: !!(f & 2), board: !!(f & 8), aim: !!(f & 16), dance: !!(f & 32), jet: !!(f & 64), bit: !!(f & 128), flop: !!(f & 256), bonk: !!(f & 512), duck: !!(f & 1024), box: !!(f & 2048), pose: o.pose }); if (o.av.group.visible && !(f & 2)) shadow(o.pos.x, f & 1 && ground ? ground(o.pos.x, o.pos.z) : o.pos.y, o.pos.z, 0.6, out ? ground : null); if (o.bubble && (o.bubbleT -= dt) <= 0) { drop(o.bubble); o.bubble = null; }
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
  form.append(input, join, add); form.hidden = net.realm >= 0; body.append(top, form, low); live = { top, low, g }; refreshPanel();
}
export function closeCrew() { live = realms = null; }
let realms = null;
export function realmPanel(body, g, brief) { const l = el('div', '', 'live'); if (!brief) body.append(el('p', `Join anyone, no code needed. You all start on one big ship, up to ${REALM_MAX} at a time, and every world is unlocked. Fly wherever you like, whenever you like, and fast travel to each other. Nobody sees your real name.`, 'note')); body.append(l); realms = { l, g }; refreshRealms(); }
export function refreshRealms() {
  if (!realms) return; const { l, g } = realms; l.replaceChildren(); if (!net.on) return l.append(el('p', 'Connecting. If this takes long, check your internet.', 'note'));
  REALMS.forEach((n, i) => { const c = realmCount(i), here = net.realm === i, r = row(n, here ? 'You are here' : c ? `${c} playing` : 'Empty', ...(here ? [] : [btn(c >= REALM_MAX ? 'Full' : 'Join', () => { g.close(); joinRealm(i); }, c && c < REALM_MAX ? 'main' : '')])); r.classList.toggle('online', c > 0); l.append(r); });
}
const PLACE = { space: 'in open space', home: 'at Wobbleton', verdant: 'at Verdant Hollow', cinder: 'at Cinder Reach', frost: 'at Frostfall', echo: 'at the Unknown Signal', ghost: 'at the Midnight Lantern' };
export const status = (f) => (!f.online ? 'Offline' : `Online${f.realm >= 0 ? `, in the ${REALMS[f.realm]} realm` : f.here ? ', on your ship' : f.at ? `, on ${f.at}'s ship` : ''}${f.loc ? `, ${PLACE[f.loc]}` : ''}`);
// The friend button for someone on board, whatever stage the two of you are at.
const friendly = (p) => (isFriend(p) || (!p.e && net.realm >= 0) ? [] : p.wants ? [btn('Accept', () => answerAsk(p.id, true), 'main'), btn('No', () => answerAsk(p.id, false))] : canAsk(p) || !p.asked ? [btn('Add friend', () => sendCrew({ t: 'befriend', id: p.id }))] : [Object.assign(btn('Asked', () => {}), { disabled: true })]);
// Everyone you know, for the list under the map.
export function people(box, g) {
  const rows = [...net.crew.values()].map((p) => { const r = row(p.name, g.where(p.id), ...(g.go(p.id) ? [btn('Fast travel', () => { g.close(); g.go(p.id)(); }, 'main')] : []), ...friendly(p)); r.classList.add('online'); return r; }), away = net.friends.filter((f) => f.online && !f.here && !(net.host === f.code && !net.mine));
  for (const f of away) { const r = row(f.name, status(f), f.realm >= 0 ? btn('Join realm', () => { g.close(); joinRealm(f.realm); }, 'main') : btn('Visit', () => { g.close(); visit(f.code); }, 'main')); r.classList.add('online'); rows.push(r); }
  const k = rows.map((r) => r.textContent).join(); if (box.dataset.k === k && box.children.length) return; box.dataset.k = k; box.replaceChildren(el('h3', 'Friends and crew'), ...(rows.length ? rows : [el('p', net.on ? 'Nobody else is here right now. When friends are online, you can see where they are.' : 'Connecting.', 'note')]));
}
const row = (name, note, ...b) => { const r = el('div', '', 'person'), w = el('div'); w.append(el('b', name), el('span', note)); r.append(w, ...b); return r; };
export function refreshPanel() {
  if (!live) return; const { top, low, g } = live; top.replaceChildren(); low.replaceChildren();
  if (!net.on) { top.append(el('p', 'Connecting. If this takes long, check your internet. You can keep playing meanwhile.', 'note')); return; }
  if (net.realm >= 0) {
    top.append(el('p', `You are on the ${REALMS[net.realm]} realm's ship with everyone else who joined it. Names here are made up. Every world is unlocked, so open the map and fly anywhere. The others stay where they are unless they fast travel to you.`)); low.append(btn('Back to Story Mode', () => { g.close(); visit(net.code); }, 'wide'));
    if (net.crew.size) low.append(el('h3', 'Playing in this realm')); for (const p of net.crew.values()) low.append(row(p.name, `${isFriend(p) ? 'Your friend. ' : p.wants ? 'Wants to be friends. ' : ''}${g.where(p.id)}`, ...(g.go(p.id) ? [btn('Fast travel', () => { g.close(); g.go(p.id)(); }, 'main')] : []), ...friendly(p), btn(net.quiet.has(p.id) ? 'Unmute' : 'Mute', () => quiet(p.id)), sure('Hide', () => mute(p.id)), sure('Report', () => { report(p.id); g.toast(`${p.name} is hidden from you. If someone else here reports them too, their chat stops for everyone on this ship.`); }))); if (net.crew.size) low.append(el('p', 'Friends can see your crew name, see when you are online and visit your ship. Only say yes to people you know or like playing with.', 'note'), el('p', 'Mute stops their chat for you. Hide makes them disappear for you. Report hides them, and if two players report the same person, their chat stops for everyone on this ship. Nobody runs the realms, so reports do not go to a person.', 'note'));
    { const b = btn(g.chatOn() ? 'Turn typed chat off' : 'Turn typed chat on', () => { g.setChat(!g.chatOn()); refreshPanel(); }, 'wide'); low.append(b); } return;
  }
  const mine = el('div', '', 'mycode'); mine.append(el('span', 'Your crew code'), el('strong', showCode(net.code)), btn('Copy invite link', async (e) => { const b = e.currentTarget, url = location.origin + location.pathname + '#' + net.code; try { await navigator.clipboard.writeText(url); b.textContent = 'Copied'; } catch { g.toast(url); } }));
  top.append(mine, el('p', 'Anyone with your code can visit while you are online. Friends can see when you are online and drop in.', 'note'));
  if (!net.mine) low.append(btn('Back to Story Mode', () => { g.close(); visit(net.code); }, 'wide'));
  if (net.crew.size) {
    low.append(el('h3', net.mine ? 'Playing with you now' : `Playing with ${net.shipName}`));
    for (const p of net.crew.values()) low.append(row(p.name, `${isFriend(p) ? 'Your friend. ' : p.wants ? 'Wants to be friends. ' : ''}${g.where(p.id)}`, ...(g.go(p.id) ? [btn('Fast travel', () => { g.close(); g.go(p.id)(); }, 'main')] : []), ...friendly(p), net.mine ? sure('Remove', () => sendCrew({ t: 'kick', id: p.id })) : sure('Hide player', () => mute(p.id))));
  }
  if (net.asks.length) { low.append(el('h3', 'Friend requests')); for (const a of net.asks) low.append(row(a.name, '', btn('Accept', () => sendMe({ t: 'accept', code: a.code }), 'main'), btn('No', () => sendMe({ t: 'decline', code: a.code })))); }
  low.append(el('h3', 'Friends'));
  if (!net.friends.length) low.append(el('p', 'No friends yet. Send someone your invite link, or type their code above.', 'note'));
  for (const f of [...net.friends].sort((a, b) => b.online - a.online || a.name.localeCompare(b.name))) {
    const here = !net.mine && net.host === f.code, r = row(f.name, status(f), ...(here || f.here || !f.online ? [] : [f.realm >= 0 ? btn('Join realm', () => { g.close(); joinRealm(f.realm); }, 'main') : btn('Visit', () => { g.close(); visit(f.code); }, 'main')]), ...(f.online && net.mine && !f.here ? [btn('Invite', (e) => { sendMe({ t: 'invite', code: f.code }); e.currentTarget.textContent = 'Invited'; })] : []), sure('Unfriend', () => sendMe({ t: 'remove', code: f.code })));
    r.classList.toggle('online', f.online); low.append(r);
  }
}
const sure = (txt, f) => btn(txt, (e) => { const b = e.currentTarget; if (b.dataset.ok) return f(); b.dataset.ok = 1; b.textContent = 'Sure?'; });
