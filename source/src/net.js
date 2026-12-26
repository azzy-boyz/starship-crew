// Connection to the live server: one socket for you and your friends, one for the ship you are aboard.
import { SERVER } from './config.js';
const ALPHA = '23456789ABCDEFGHJKLMNPQRSTUVWXYZ';
export const net = { on: false, code: '', friends: [], asks: [], crew: new Map(), ship: null, mine: true, shipName: '', you: '' };
let secret = '', me = null, crew = null, target = '', hooks = {}, tries = { me: 0, crew: 0 }, want = false;

export const tidyCode = (s) => s.toUpperCase().replace(/[^0-9A-Z]/g, '').slice(0, 8);
export const showCode = (c) => c.slice(0, 4) + '-' + c.slice(4);

export async function connect(h) {
  hooks = h; if (!SERVER || want || !crypto.subtle) return; want = true;
  try { secret = localStorage.getItem('starship-crew-id') || ''; } catch { /* a new identity each visit */ }
  if (!/^[0-9a-f]{32}$/.test(secret)) { secret = [...crypto.getRandomValues(new Uint8Array(16))].map((b) => b.toString(16).padStart(2, '0')).join(''); try { localStorage.setItem('starship-crew-id', secret); } catch { /* same */ } }
  const d = new Uint8Array(await crypto.subtle.digest('SHA-256', new TextEncoder().encode('starship:' + secret)));
  net.code = [...d.slice(0, 8)].map((b) => ALPHA[b % 32]).join(''); target ||= net.code; openMe();
}
function open(role, code, onmsg, onlost) {
  const ws = new WebSocket(`${SERVER}/ws/${role}/${code}`); let beat;
  ws.onopen = () => { ws.send(JSON.stringify({ t: 'hello', secret, ...hooks.hello(role) })); beat = setInterval(() => ws.readyState === 1 && ws.send('ping'), 25000); };
  ws.onmessage = (e) => { if (e.data === 'pong') return; tries[role] = 0; onmsg(JSON.parse(e.data)); };
  ws.onclose = (e) => { clearInterval(beat); onlost(ws, e); };
  return ws;
}
const later = (role, f) => setTimeout(f, Math.min(30000, 800 * 2 ** tries[role]++) * (0.7 + Math.random() * 0.6));
function openMe() {
  me = open('me', net.code, (m) => {
    if (m.t === 'me') { net.on = true; if (!crew) openCrew(); }
    else if (m.t === 'friends') { net.friends = m.friends; net.asks = m.asks; }
    else if (m.t === 'friend') { const f = net.friends.find((x) => x.code === m.code); if (f) { const was = f.online; Object.assign(f, m); if (!was && f.online) hooks.online(f); } }
    else if (m.t === 'gone') net.friends = net.friends.filter((f) => f.code !== m.code);
    else if (m.t === 'ask') { net.asks = net.asks.filter((a) => a.code !== m.code).concat({ code: m.code, name: m.name }); hooks.asked(m); }
    else if (m.t === 'invite') hooks.invited(m); else if (m.t === 'added') hooks.added(m.why);
    hooks.changed();
  }, (ws, e) => { if (ws !== me) return; net.on = false; hooks.changed(); if (e.reason !== 'identity') later('me', openMe); });
}
function openCrew() {
  let refused = '';
  crew = open('crew', target, (m) => {
    if (Array.isArray(m)) return hooks.moved(m);
    if (m.t === 'no') { refused = m.why; return; }
    if (m.t === 'ship') { const moved = net.ship === null ? !m.mine : net.ship !== target; net.ship = target; net.you = m.you; net.mine = m.mine; net.shipName = m.name; net.crew = new Map(m.crew.map((p) => [p.id, p])); hooks.boarded(m, moved); sendMe({ t: 'at', at: m.mine ? '' : m.name }); }
    else if (m.t === 'in') { net.crew.set(m.p.id, m.p); hooks.joined(m.p, m.again); } else if (m.t === 'out') { const p = net.crew.get(m.id); net.crew.delete(m.id); hooks.left(m.id, p); }
    else if (m.t === 'added') hooks.added(m.why); else hooks.event(m, net.crew.get(m.id)?.name);
    hooks.changed();
  }, (ws, e) => {
    if (ws !== crew) return; for (const [id, p] of net.crew) hooks.left(id, p, true); net.crew.clear(); hooks.changed();
    if (e.reason === 'replaced') return hooks.replaced();
    if (refused) { hooks.refused(refused); if (target !== net.code) { target = net.code; openCrew(); } return; }
    later('crew', () => { if (ws === crew) openCrew(); });
  });
}
export function visit(code) { target = code; if (!net.on) return; const old = crew; crew = null; old?.close(); for (const [id, p] of net.crew) hooks.left(id, p, true); net.crew.clear(); openCrew(); }
const send = (ws, o) => { if (ws?.readyState === 1) ws.send(JSON.stringify(o)); };
export const sendMe = (o) => send(me, o);
export const sendCrew = (o) => send(crew, o);
addEventListener('online', () => { tries.me = tries.crew = 0; });
