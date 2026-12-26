// Playing with friends, without a server of our own.
//
// Every player has a key pair, and their crew code is a short fingerprint of the public half. Each player listens to a
// private mailbox topic, where messages are locked to the two players involved. To visit a ship you knock on its owner's
// mailbox. Their game answers with the ship's current secret, which locks everything said on board. The owner can remove
// someone by changing the secret for everyone else. Positions go straight between the games (WebRTC) when possible.
import { BROKERS, ICE } from './config.js';
import { link } from './mqtt.js';
import { SUITS, BOARDS, GUNS, clean } from './gear.js';

const ALPHA = '23456789ABCDEFGHJKLMNPQRSTUVWXYZ', MAX_CREW = 8, MAX_FRIENDS = 40, MAX_ASKS = 20;
export const net = { muted: new Set(), quiet: new Set(), reported: new Set(), on: false, code: '', friends: [], asks: [], crew: new Map(), mine: true, shipName: '', host: '', realm: -1 };
export const REALMS = ['Comet', 'Nebula', 'Aurora', 'Meteor', 'Eclipse', 'Quasar'], REALM_MAX = 8;
export const tidyCode = (s) => s.toUpperCase().replace(/[^0-9A-Z]/g, '').slice(0, 8);
export const showCode = (c) => c.slice(0, 4) + '-' + c.slice(4);

let H = {}, me = null, links = [], started = false, clock = 0;
let book = { friends: {}, asks: {}, sent: {}, blocked: {}, rel: {} };          // all keyed by public key
const id = hex(crypto.getRandomValues(new Uint8Array(6))), seen = new Set();
export const myId = id;
let ship = null;                                                              // { secret, key, topic, host, world }
let eph = null;                                                               // a key pair for this visit only. It locks friend requests, so nobody else on a realm's ship can read who is asking
let knocking = null, guests = new Map();                                       // guests: public key -> their id, while hosting

// ---------- small tools
const te = new TextEncoder(), td = new TextDecoder(), EC = { name: 'ECDH', namedCurve: 'P-256' };
function hex(b) { return [...b].map((x) => x.toString(16).padStart(2, '0')).join(''); }
const b64 = (b) => btoa(String.fromCharCode(...b)), un64 = (s) => Uint8Array.from(atob(s), (c) => c.charCodeAt(0));
const cat = (...a) => { const o = new Uint8Array(a.reduce((n, x) => n + x.length, 0)); let i = 0; for (const x of a) { o.set(x, i); i += x.length; } return o; };
const sha = async (...a) => new Uint8Array(await crypto.subtle.digest('SHA-256', cat(...a.map((x) => (typeof x === 'string' ? te.encode(x) : x)))));
const aes = (b) => crypto.subtle.importKey('raw', b, 'AES-GCM', false, ['encrypt', 'decrypt']);
const seal = async (key, o) => { const iv = crypto.getRandomValues(new Uint8Array(12)); return cat(iv, new Uint8Array(await crypto.subtle.encrypt({ name: 'AES-GCM', iv }, key, te.encode(JSON.stringify(o))))); };
const unseal = async (key, b) => { try { const o = JSON.parse(td.decode(await crypto.subtle.decrypt({ name: 'AES-GCM', iv: b.slice(0, 12) }, key, b.slice(12)))); return o && typeof o === 'object' ? o : null; } catch { return null; } };
const codeOf = async (pub) => [...(await sha('starship-code', un64(pub))).slice(0, 8)].map((b) => ALPHA[b & 31]).join('');
const topicOf = async (kind, x) => 'starship-crew/' + kind + '/' + hex((await sha('starship-' + kind, x)).slice(0, 16));
const tick = () => (clock = Math.max(Date.now(), clock + 1));
const once = (k) => { if (seen.has(k)) return false; seen.add(k); if (seen.size > 1500) for (const x of [...seen].slice(0, 700)) seen.delete(x); return true; };
const cleanName = (n) => (typeof n === 'string' ? n.replace(/[^\p{L}\p{N} _.-]/gu, '').replace(/\s+/g, ' ').trim().slice(0, 14) : '') || 'Crewmate';
export const cleanText = (s) => (typeof s === 'string' ? s.replace(/[\p{C}\u2028\u2029]/gu, ' ').replace(/\s+/g, ' ').trim().slice(0, 140) : '');
const cleanSuit = (s) => clean(SUITS, s), cleanBoard = (s) => clean(BOARDS, s), cleanGun = (s) => clean(GUNS, s);
const cleanWorld = (w) => ({ e: Number.isFinite(w?.e) ? w.e : 0, cells: [0, 1, 2].map((i) => (w?.cells?.[i] ? 1 : 0)), powered: w?.powered === true, loc: LOCS.includes(w?.loc) ? w.loc : 'space', ln: Number.isFinite(w?.ln) ? w.ln : 0, flags: Object.fromEntries(Object.keys(w?.flags || {}).filter((k) => FLAG.test(k)).slice(0, 80).map((k) => [k, 1])) });
const LOCS = ['space', 'verdant', 'cinder', 'frost', 'echo', 'home'], FLAG = /^[a-z][a-z0-9.]{0,11}$/;
const pubOk = (p) => typeof p === 'string' && /^[A-Za-z0-9+/]{87}=$/.test(p);
const load = (k) => { try { return JSON.parse(localStorage.getItem(k)); } catch { return null; } }, save = (k, v) => { try { localStorage.setItem(k, JSON.stringify(v)); } catch { /* kept for this visit only */ } };
// Strangers never see a typed name. In a realm everyone gets a made-up one.
const A = ['Cosmic', 'Lunar', 'Solar', 'Brave', 'Lucky', 'Quiet', 'Zippy', 'Sunny', 'Mighty', 'Fuzzy', 'Happy', 'Swift'], B = ['Otter', 'Fox', 'Panda', 'Koala', 'Gecko', 'Puffin', 'Badger', 'Moth', 'Whale', 'Robin', 'Yak', 'Newt'];
const alias = A[parseInt(id.slice(0, 2), 16) % 12] + ' ' + B[parseInt(id.slice(2, 4), 16) % 12];
const who = () => (net.realm >= 0 ? { ...my(), n: alias } : my());
const saveBook = () => { save('starship-crew-friends', book); list(); };
const my = () => { const p = H.profile(); return { n: cleanName(p.name), s: cleanSuit(p.suit), bo: cleanBoard(p.board), gu: cleanGun(p.gun) }; };

const live = {};                                                              // public key -> { at, seen }: friends who are online
function list() {
  net.friends = Object.entries(book.friends).map(([p, f]) => ({ code: f.code, name: f.name, online: !!live[p], at: live[p]?.at || '', realm: live[p]?.realm ?? -1, loc: live[p]?.loc || '', here: live[p]?.host === me?.code }));
  net.asks = Object.entries(book.asks).map(([, a]) => ({ code: a.code, name: a.name })); H.changed();
}
const pubFor = (code, where) => Object.keys(book[where]).find((p) => book[where][p].code === code);

// ---------- mailboxes
const pair = new Map();
async function pairKey(pub) {
  if (!pair.has(pub)) pair.set(pub, (async () => { const k = await crypto.subtle.importKey('raw', un64(pub), EC, false, []); return aes(await sha('starship-pair', new Uint8Array(await crypto.subtle.deriveBits({ name: 'ECDH', public: k }, me.priv, 256)))); })());
  return pair.get(pub);
}
async function mail(pub, o, keep) {
  try {
    const b = cat(un64(me.pub), await seal(await pairKey(pub), { ...o, f: me.code, m: tick() })), box = await topicOf('box', un64(pub));
    const t = box + '/' + (keep ? 'k' + hex((await sha(un64(me.pub))).slice(0, 8)) : 'x'); links.forEach((l) => l.pub(t, b, keep));
  } catch { /* a broken key, nothing to send to */ }
}
async function openMail(topic, b) {
  if (b.length < 100 || b.length > 6000) return; const pub = b64(b.slice(0, 65)); if (pub === me.pub) return;
  let o; try { o = await unseal(await pairKey(pub), b.slice(65)); } catch { return; }
  if (!o || !Number.isFinite(o.m) || !once(pub.slice(0, 24) + o.m) || o.f !== (await codeOf(pub))) return;
  const name = cleanName(o.n), code = o.f, friend = book.friends[pub];
  if (o.t === 'rel') {                                                         // how the sender feels about being friends
    if (o.m <= (book.rel[pub] || 0)) return; book.rel[pub] = o.m; if (book.blocked[pub]) return saveBook();
    if (o.st === 'ask') { if (friend || book.sent[pub]) befriend(pub, code, name, true); else if (Object.keys(book.asks).length < MAX_ASKS) { const fresh = !book.asks[pub]; book.asks[pub] = { code, name }; saveBook(); if (fresh) H.asked({ code, name }); } }
    else if (o.st === 'ok') { if (book.sent[pub] || Date.now() - hoping < 600000) befriend(pub, code, name); }
    else if (o.st === 'bye') { delete book.friends[pub]; delete book.asks[pub]; delete live[pub]; saveBook(); }
  } else if (o.t === 'here' && friend) {
    const was = live[pub]; live[pub] = { loc: LOCS.includes(o.l) ? o.l : '', realm: Number.isInteger(o.r) && REALMS[o.r] ? o.r : -1, at: o.at ? cleanName(o.at) : '', host: typeof o.h === 'string' ? o.h : '', seen: Date.now() }; if (friend.name !== name) { friend.name = name; saveBook(); }
    list(); if (!was) { here(pub); if (Date.now() - (met.get(pub) || 0) > 8000) H.online({ code, name }); }
  } else if (o.t === 'gone' && friend) { if (live[pub]) { delete live[pub]; list(); } }
  else if (o.t === 'say' && friend) { const s = cleanText(o.s); if (s && spare(friend, 'say')) H.said(s, { code, name }); }
  else if (o.t === 'invite' && friend) H.invited({ code, name });
  else if (o.t === 'knock') answerKnock(pub, o);
  else if (knocking && pub === knocking.pub && o.k === knocking.k) {
    const k = knocking; if (o.t === 'no') { endKnock(); H.refused(String(o.why)); if (!ship) goHome(false); } else if (o.t === 'welcome' && /^[0-9a-f]{64}$/.test(o.key)) { endKnock(); board(o.key, { host: pub, code: k.code, name, world: cleanWorld(o.world), hostId: typeof o.i === 'string' ? o.i : '' }); }
  } else if (ship && !net.mine && pub === ship.host && o.m > ship.at) {        // orders only the ship's owner can give
    ship.at = o.m; if (o.t === 'kicked') { goHome(true); H.refused('kicked'); } else if (o.t === 'rekey' && /^[0-9a-f]{64}$/.test(o.key)) await setSecret(o.key); else if (o.t === 'world') { ship.world = cleanWorld(o.world); H.event({ t: 'world', world: ship.world }); }
  }
}
const met = new Map();                                                         // friends made just now need no "is online" alert
function befriend(pub, code, name, reply) { met.set(pub, Date.now()); if (!book.friends[pub] && Object.keys(book.friends).length >= MAX_FRIENDS) return H.added('full'); const fresh = !book.friends[pub]; book.friends[pub] = { code, name }; delete book.asks[pub]; delete book.sent[pub]; delete book.blocked[pub]; saveBook(); if (reply) mail(pub, { t: 'rel', st: 'ok', n: my().n }, true); if (fresh) { H.added('friends'); here(pub); } }
const here = (pub) => mail(pub, { t: 'here', n: my().n, at: net.mine || net.realm >= 0 ? '' : net.shipName, h: net.realm >= 0 ? '' : net.host, r: net.realm, l: H.loc() });
export const tellFriends = () => { for (const p in book.friends) here(p); };

// ---------- finding a player by code
const cards = new Map();
async function lookUp(code) {
  for (const w of ['friends', 'asks']) { const p = pubFor(code, w); if (p) return p; }
  const t = await topicOf('card', code), key = await aes(await sha('starship-card-key', code)); links.forEach((l) => l.unsub(t));
  return new Promise((done) => {
    const end = (p) => { cards.delete(t); links.forEach((l) => l.unsub(t)); done(p); }; const timer = setTimeout(() => end(''), 6000);
    cards.set(t, async (b) => { const o = await unseal(key, b); if (o && pubOk(o.p) && (await codeOf(o.p)) === code) { clearTimeout(timer); end(o.p); } }); links.forEach((l) => l.sub(t));
  });
}
async function showCard() { const t = await topicOf('card', me.code), b = await seal(await aes(await sha('starship-card-key', me.code)), { p: me.pub }); links.forEach((l) => l.pub(t, b, true)); }

// ---------- ships
async function setSecret(secret) {
  if (ship?.topic) links.forEach((l) => l.unsub(ship.topic));
  const s = un64(btoa(secret.replace(/../g, (h) => String.fromCharCode(parseInt(h, 16))))); const [topic, key] = await Promise.all([topicOf('ship', s), sha('starship-ship-key', s).then(aes)]);
  Object.assign(ship, { secret, topic, key }); links.forEach((l) => l.sub(topic)); hello(); setTimeout(hello, 700);
}
const newSecret = () => hex(crypto.getRandomValues(new Uint8Array(32)));
function empty() { for (const [i, p] of net.crew) { closePc(p); H.left(i, p, true); } net.crew.clear(); guests.clear(); }
async function board(secret, { host, code, name, world, realm = -1, hostId = '' }) {
  if (ship) room({ k: 'bye' }); if (net.realm >= 0) lobbySay(true); empty(); net.realm = realm; net.mine = host === me.pub; net.shipName = name; net.host = code; if (ship?.topic) links.forEach((l) => l.unsub(ship.topic));
  ship = { host, world, at: 0, hostId }; H.boarded({ mine: net.mine, realm, name, world, crew: [] }, true); await setSecret(secret); H.changed(); tellFriends();
}
const goHome = (move) => { if (move || !ship) { const w = cleanWorld(H.ownWorld()); w.e = Date.now(); board(newSecret(), { host: me.pub, code: me.code, name: my().n, world: w }); } };
function endKnock() { clearInterval(knocking?.timer); knocking = null; }
export async function visit(code) {
  if (!net.on) { visit.next = code; return; } if (code === me.code) { endKnock(); if (!net.mine) goHome(true); return; }
  H.looking(); endKnock(); const k = hex(crypto.getRandomValues(new Uint8Array(6))), my_ = (knocking = { k, code, pub: '' }), pub = await lookUp(code); if (knocking !== my_) return;
  if (!pub) { endKnock(); return H.refused('nobody'); }
  my_.pub = pub; let n = 0; const go = () => { if (n++ > 6) { endKnock(); return H.refused('offline'); } mail(pub, { t: 'knock', k, id, ...my() }); }; go(); my_.timer = setInterval(go, 1500);
}
function answerKnock(pub, o) {
  const no = (why) => mail(pub, { t: 'no', k: o.k, why }); if (typeof o.id !== 'string' || !ship) return;
  if (book.blocked[pub]) return no('blocked'); if (!net.mine) return no('away'); if (net.crew.size >= MAX_CREW - 1 && !net.crew.has(o.id)) return no('full');
  guests.set(pub, o.id); mail(pub, { t: 'welcome', k: o.k, key: ship.secret, i: id, n: my().n, world: ship.world });
}

// ---------- on board: everything here is locked with the ship's secret
const upMask = () => links.reduce((m, l, i) => m | (l.up ? 1 << i : 0), 0);
async function room(o, only) { const s = ship; if (!s?.key) return; const b = await seal(s.key, { f: id, m: tick(), ...o }); links.forEach((l, i) => { if (only === undefined || i === only) l.pub(s.topic, b); }); }
function shout(o) { const m = tick(), s = JSON.stringify({ f: id, m, ...o }); for (const p of net.crew.values()) if (p.direct) try { p.dc.send(s); } catch { /* the message servers carry it too */ } room({ ...o, m }); }
let parting = null, closing = false;                                                            // a goodbye made ready in advance, because a closing page has no time to lock one
const hello = () => { if (closing) return; const S = ship; if (S?.key) seal(S.key, { f: id, m: tick(), k: 'bye' }).then((b) => { parting = { topic: S.topic, b }; }); return room({ k: 'hi', b: upMask(), h: document.hidden ? 1 : 0, ...(net.realm >= 0 ? { w: { loc: ship?.world.loc, ln: ship?.world.ln } } : { w: ship?.world }), e: eph?.pub, ...(net.realm >= 0 && net.reported.size ? { r: [...net.reported].slice(-6) } : {}), ...who() }); };
function hear(o, via) {
  if (!o || typeof o.f !== 'string' || o.f === id || !/^[0-9a-f]{12}$/.test(o.f) || (via && via.id !== o.f) || (o.to && o.to !== id) || net.muted.has(o.f)) return; const open = net.realm >= 0;
  let p = net.crew.get(o.f);
  if (o.k === 'p') { if (p && (via || !p.direct)) { p.seen = Date.now(); if (Array.isArray(o.p) && o.p.length === 6 && o.p.every((v) => typeof v === 'number' && Math.abs(v) < 1e4)) H.moved([o.f, ...o.p]); } return; }
  if (!once(o.f + o.m)) return;
  if (o.k === 'bye') { if (p) dropCrew(p); return; }
  if (!p) { if (o.k !== 'hi' || net.crew.size >= (open ? 11 : MAX_CREW - 1)) return; p = { id: o.f, name: cleanName(o.n), suit: cleanSuit(o.s), board: cleanBoard(o.bo), gun: cleanGun(o.gu), tries: 0, next: 0, b: 0, seen: Date.now() }; net.crew.set(p.id, p); H.joined(p); H.changed(); hello(); }
  p.seen = Date.now();
  if (o.k === 'hi') {
    if (open && Array.isArray(o.r)) o.r.slice(0, 6).forEach((i) => voteOff(i, p.id));
    if (!p.e && pubOk(o.e)) { p.e = o.e; H.changed(); }                 // the first key we see from someone is the one we keep
    p.b = o.b | 0; p.hid = !!o.h; const n = cleanName(o.n), s = cleanSuit(o.s), bo = cleanBoard(o.bo), gu = cleanGun(o.gu); if (n !== p.name || s !== p.suit || bo !== p.board || gu !== p.gun) { p.name = n; p.suit = s; p.board = bo; p.gun = gu; H.joined(p, true); H.changed(); }
    if (!o.w) return; const w = cleanWorld(o.w), W = ship.world; if (!open && w.e !== W.e) return;
    if (w.ln > W.ln && lnOk(w.ln)) { W.ln = w.ln; W.loc = w.loc; H.event({ t: 'arrive', loc: w.loc }); } if (open) return;                 // a realm shares only where the ship is
    if (Object.keys(w.flags).some((k) => !W.flags[k])) { Object.assign(W.flags, w.flags); H.event({ t: 'world', world: W }); }
    if ((w.powered && !W.powered) || w.cells.some((c, i) => c && !W.cells[i])) { W.powered ||= w.powered; W.cells = W.cells.map((c, i) => c || w.cells[i]); H.event({ t: 'world', world: W }); }
  } else if (o.k === 'flag' && FLAG.test(o.g)) { if (open || !ship.world.flags[o.g]) { if (!open) ship.world.flags[o.g] = 1; H.event({ t: 'flag', k: o.g, id: p.id }, p.name); } }
  else if (o.k === 'act') { if (!Array.isArray(o.a) || o.a.length > 8 || o.a.length < 2 || !o.a.every((v) => typeof v === 'number' && Math.abs(v) < 1e4)) return; const t = Date.now(); p.aT = Math.min(40, (p.aT ?? 40) + (t - (p.aL || t)) * 0.03); p.aL = t; if (p.aT < 1) return; p.aT--; H.event({ t: 'act', a: o.a, id: p.id }, p.name); }
  else if (o.k === 'fa' || o.k === 'fy' || o.k === 'fz' || o.k === 'fn') { if (o.to === id) friendTalk(p, o); }
  else if (open && !['emote', 'lock', 'note', 'jump', 'leave', 'say', 'rep'].includes(o.k)) return;             // no shared ship, friend requests or direct links between strangers
  else if (o.k === 'note' && Number.isInteger(o.n)) H.event({ t: 'note', n: o.n, id: p.id }, p.name);
  else if (o.k === 'leave' && LOCS.includes(o.loc)) H.event({ t: 'leave', to: o.loc, id: p.id }, p.name);
  else if (o.k === 'jump' && LOCS.includes(o.loc) && o.ln > ship.world.ln && lnOk(o.ln)) { ship.world.ln = o.ln; ship.world.loc = o.loc; H.event({ t: 'jump', to: o.loc }, p.name); }
  else if (o.k === 'cell' && [0, 1, 2].includes(o.i)) { if (!ship.world.cells[o.i]) { ship.world.cells[o.i] = 1; H.event({ t: 'cell', i: o.i }, p.name); } }
  else if (o.k === 'power') { if (!ship.world.powered) { ship.world.powered = true; ship.world.cells = [1, 1, 1]; H.event({ t: 'power' }, p.name); } }
  else if (o.k === 'lock' && (o.to2 === 'in' || o.to2 === 'out')) H.event({ t: 'lock', to: o.to2 }, p.name);
  else if (o.k === 'emote' && Number.isInteger(o.e) && o.e >= 0 && o.e < 6) H.event({ t: 'emote', id: p.id, k: o.e }, p.name);
  else if (o.k === 'rep') voteOff(o.i, p.id);
  else if (o.k === 'say') { const s = cleanText(o.s); if (s && !net.quiet.has(p.id) && !p.off && s !== p.last && spare(p, 'say')) { p.last = s; setTimeout(() => { if (p.last === s) p.last = ''; }, 5000); } else return; H.event({ t: 'say', s, id: p.id }, p.name); }
  else if (o.k === 'befriend' && pubOk(o.u)) codeOf(o.u).then((code) => { if (book.blocked[o.u] || o.u === me.pub) return; if (book.friends[o.u] || book.sent[o.u]) befriend(o.u, code, p.name, true); else if (!book.asks[o.u] && Object.keys(book.asks).length < MAX_ASKS) { book.asks[o.u] = { code, name: p.name }; saveBook(); H.asked({ code, name: p.name }); } }).catch(() => {});
  else if (o.k === 'offer') answer(p, o); else if (o.k === 'answer' && p.pc && o.n === p.n) p.pc.setRemoteDescription({ type: 'answer', sdp: String(o.s) }).catch(() => {});
}
// How many messages someone may still send: a few at once, then one a second.
const spare = (o, k) => { const t = Date.now(), n = Math.min(6, (o[k + 'N'] ?? 6) + (t - (o[k + 'T'] || t)) / 1000); o[k + 'T'] = t; if (n < 1) { o[k + 'N'] = n; return false; } o[k + 'N'] = n - 1; return true; };

// ---------- asking someone on board to be friends
// "fa" asks, and says nothing about who is asking. "fy" says yes and "fn" no. Only after a yes do both sides swap the
// public keys that make them friends, locked so that only the other one can read them.
async function between(p) { return (p.k ??= (async () => { const k = await crypto.subtle.importKey('raw', un64(p.e), EC, false, []); return aes(await sha('starship-friend', new Uint8Array(await crypto.subtle.deriveBits({ name: 'ECDH', public: k }, eph.priv, 256)))); })()); }
async function giveMe(p, k) { try { room({ k, to: p.id, x: b64(await seal(await between(p), { u: me.pub, n: my().n })) }); } catch { /* a broken key */ } }
export function isFriend(p) { const pub = p.pub || [...guests].find(([, i]) => i === p.id)?.[0] || (ship && p.id === ship.hostId ? ship.host : ''); return !!(pub && book.friends[pub]); }
export const canAsk = (p) => !!p.e && !isFriend(p) && !(p.asked && Date.now() - p.asked < 60000);
async function friendTalk(p, o) {
  if (!p.e || !eph) return; const t = Date.now();
  if (o.k === 'fa') { if (p.no || isFriend(p) || (p.askT && t - p.askT < 20000)) return; p.askT = t; if (p.asked) return sayYes(p); p.wants = true; H.changed(); H.wants(p); return; }      // both asked, so nobody has to answer
  if (o.k === 'fn') { if (p.asked) { p.asked = t; H.added('no'); } return; }
  if ((o.k === 'fy' ? !p.asked : !p.yes) || p.pub || typeof o.x !== 'string' || o.x.length > 600) return; let q; try { q = await unseal(await between(p), un64(o.x)); } catch { return; }
  if (!q || !pubOk(q.u) || q.u === me.pub || p.pub) return; if (book.blocked[q.u] && o.k === 'fz') return; p.pub = q.u; const old = !!book.friends[q.u]; befriend(q.u, await codeOf(q.u), cleanName(q.n)); if (old) H.added('already');
  if (o.k === 'fy') for (const ms of [0, 1500, 4000]) setTimeout(() => net.crew.has(p.id) && giveMe(p, 'fz'), ms); H.changed();
}
function sayYes(p) { p.yes = true; p.wants = false; giveMe(p, 'fy'); setTimeout(() => { if (!p.pub && net.crew.has(p.id)) giveMe(p, 'fy'); }, 2500); H.changed(); }
export function answerAsk(i, yes) { const p = net.crew.get(i); if (!p?.wants) return; if (yes) return sayYes(p); p.wants = false; p.no = true; room({ k: 'fn', to: p.id }); H.changed(); }
function askFriend(p) { if (!p) return; if (isFriend(p)) return H.added('already'); if (p.wants) return sayYes(p); if (!p.e) { if (net.realm < 0) { room({ k: 'befriend', to: p.id, u: me.pub }); toSent(); } return; } if (!canAsk(p)) return H.added('sent'); p.asked = Date.now(); room({ k: 'fa', to: p.id }); setTimeout(() => { if (!p.pub && net.crew.has(p.id)) room({ k: 'fa', to: p.id }); }, 21000); H.added('sent'); H.changed(); }

function dropCrew(p, quiet) { closePc(p); net.crew.delete(p.id); H.left(p.id, p, quiet); H.changed(); }

// ---------- straight connections, for smooth movement
function closePc(p) { const c = p.pc; p.pc = p.dc = null; p.direct = false; if (c) { c.onconnectionstatechange = null; try { c.close(); } catch { /* closed */ } } }
function newPc(p) {
  closePc(p); const c = (p.pc = new RTCPeerConnection({ iceServers: ICE })), dc = (p.dc = c.createDataChannel('g', { negotiated: true, id: 0, ordered: false, maxRetransmits: 0 }));
  const bad = () => { if (p.dc === dc) { closePc(p); p.next = Date.now() + 1500; } }; dc.onopen = () => { if (p.dc === dc) { p.direct = true; p.tries = 0; } }; dc.onclose = bad;
  dc.onmessage = (e) => { if (p.dc !== dc || typeof e.data !== 'string' || e.data.length > 4000) return; try { hear(JSON.parse(e.data), p); } catch { /* not ours */ } }; c.onconnectionstatechange = () => { if (c.connectionState === 'failed') bad(); }; return c;
}
const gathered = (c) => new Promise((r) => { if (c.iceGatheringState === 'complete') return r(); c.addEventListener('icegatheringstatechange', () => c.iceGatheringState === 'complete' && r()); setTimeout(r, 1800); });
async function offer(p) { p.next = Date.now() + 9000 + ++p.tries * 6000; try { const c = newPc(p), n = (p.n = (Math.random() * 1e9) | 0); await c.setLocalDescription(await c.createOffer()); await gathered(c); if (p.pc === c) room({ k: 'offer', to: p.id, n, s: c.localDescription.sdp }); } catch { closePc(p); } }
async function answer(p, o) { if (!window.RTCPeerConnection) return; try { const c = newPc(p); await c.setRemoteDescription({ type: 'offer', sdp: String(o.s) }); await c.setLocalDescription(await c.createAnswer()); await gathered(c); if (p.pc === c) room({ k: 'answer', to: p.id, n: o.n, s: c.localDescription.sdp }); } catch { closePc(p); } }

// ---------- what the game calls
let far = 0;
export function sendCrew(o) {
  if (!ship) return;
  if (Array.isArray(o)) {
    let need = -1, any = false; const s = JSON.stringify({ f: id, k: 'p', p: o });
    for (const p of net.crew.values()) if (p.direct) { try { if (p.dc.bufferedAmount < 20000) p.dc.send(s); } catch { /* next one */ } } else { any = true; need &= p.b; }
    const t = Date.now(); if (any && t - far > 190) { far = t; const both = upMask() & need; room({ k: 'p', p: o }, both ? 31 - Math.clz32(both & -both) : undefined); } return;
  }
  if (o.t === 'act') {                                // zaps and moving foes can be missed, so they take the quickest single road
    if (!net.crew.size) return; if (o.a[0] > 2) return shout({ k: 'act', a: o.a }); let need = -1, any = false; const m = tick(), s = JSON.stringify({ f: id, m, k: 'act', a: o.a }); for (const p of net.crew.values()) if (p.direct) { try { if (p.dc.bufferedAmount < 20000) p.dc.send(s); } catch { /* next one */ } } else { any = true; need &= p.b; }
    if (any) { const both = upMask() & need; room({ k: 'act', a: o.a, m }, both ? 31 - Math.clz32(both & -both) : undefined); } return;
  }
  if (o.t === 'befriend') return askFriend(net.crew.get(o.id)); if (o.t === 'say') { return shout({ k: 'say', s: cleanText(o.s) }); }
  const w = ship.world;
  if (o.t === 'flag') { w.flags[o.k] = 1; shout({ k: 'flag', g: o.k }); } else if (o.t === 'note') shout({ k: 'note', n: o.n }); else if (net.realm >= 0 && !['emote', 'lock', 'jump', 'leave'].includes(o.t)) return;
  else if (o.t === 'leave') shout({ k: 'leave', loc: o.to });
  else if (o.t === 'jump') { w.loc = o.to; w.ln = net.realm >= 0 ? Math.max(Date.now(), w.ln + 1) : w.ln + 1; shout({ k: 'jump', loc: w.loc, ln: w.ln }); }
  else if (o.t === 'cell') { w.cells[o.i] = 1; shout({ k: 'cell', i: o.i }); } else if (o.t === 'power') { w.powered = true; w.cells = [1, 1, 1]; shout({ k: 'power' }); }
  else if (o.t === 'lock') shout({ k: 'lock', to2: o.to }); else if (o.t === 'emote') shout({ k: 'emote', e: o.k });
  else if (o.t === 'reset' && net.mine) { ship.world = cleanWorld({ e: Date.now() }); for (const p of guests.keys()) mail(p, { t: 'world', world: ship.world }); }
  else if (o.t === 'kick' && net.mine) { const p = net.crew.get(o.id); if (p) kick(p); }
}
// We asked someone on board without knowing their key yet, so remember to accept whoever answers.
let hoping = 0; const toSent = () => { hoping = Date.now(); H.added('sent'); };
async function kick(p) {
  const pub = [...guests].find(([, i]) => i === p.id)?.[0]; if (pub) { guests.delete(pub); book.blocked[pub] = 1; if (book.friends[pub]) { delete book.friends[pub]; delete live[pub]; mail(pub, { t: 'rel', st: 'bye' }, true); } saveBook(); mail(pub, { t: 'kicked' }); }
  const key = newSecret(); await Promise.all([...guests.keys()].map((g) => mail(g, { t: 'rekey', key }))); await setSecret(key); dropCrew(p);
}
export async function sendMe(o) {
  if (!me) return;
  if (o.t === 'profile') { hello(); tellFriends(); if (net.mine) net.shipName = my().n; return; }
  if (o.t === 'add') { if (o.code === me.code) return H.added('self'); if (pubFor(o.code, 'friends')) return H.added('already'); const pub = await lookUp(o.code); if (!pub) return H.added('nobody'); if (book.asks[pub]) return befriend(pub, o.code, book.asks[pub].name, true); delete book.blocked[pub]; book.sent[pub] = 1; saveBook(); mail(pub, { t: 'rel', st: 'ask', n: my().n }, true); return H.added('sent'); }
  const ask = pubFor(o.code, 'asks'), fr = pubFor(o.code, 'friends');
  if (o.t === 'accept' && ask) befriend(ask, o.code, book.asks[ask].name, true); else if (o.t === 'decline' && ask) { delete book.asks[ask]; saveBook(); }
  else if (o.t === 'remove' && fr) { delete book.friends[fr]; delete live[fr]; saveBook(); mail(fr, { t: 'rel', st: 'bye' }, true); } else if (o.t === 'invite' && fr) mail(fr, { t: 'invite', n: my().n }); else if (o.t === 'say' && fr) mail(fr, { t: 'say', n: my().n, s: cleanText(o.s) });
}

// ---------- realms: open places anyone can join. Nobody hosts them, so they carry on whoever leaves.
const lobby = new Map(), LOBBY = 'starship-crew/lobby/3'; let watching = 0;
const lobbySay = (gone) => { const b = te.encode(JSON.stringify({ f: id, r: gone ? -1 : net.realm })); links.forEach((l) => l.pub(LOBBY, b)); };
function lobbyHear(b) { if (b.length > 60) return; try { const o = JSON.parse(td.decode(b)); if (!/^[0-9a-f]{12}$/.test(o.f) || lobby.size > 400) return; if (REALMS[o.r]) lobby.set(o.f, { r: o.r, t: Date.now() }); else lobby.delete(o.f); H.changed(); } catch { /* not ours */ } }
export const watchRealms = (on) => { watching = on; links.forEach((l) => (on ? l.sub(LOBBY) : l.unsub(LOBBY))); };
// In a realm the newest trip wins, and trips are numbered by the clock, so nobody can claim one from the far future.
const lnOk = (n) => net.realm < 0 || n < Date.now() + 300000;
export const shipLoc = () => ship?.world.loc;
export const realmCount = (r) => { let n = 0; for (const x of lobby.values()) if (x.r === r) n++; return n; };
export async function joinRealm(r) {
  if (!net.on || !REALMS[r]) return; if (r !== net.realm && realmCount(r) >= REALM_MAX) return H.refused('full'); endKnock();
  await board(hex(await sha('starship-open-realm-3', String(r))), { host: 'realm', code: 'realm' + r, name: REALMS[r], world: cleanWorld({ powered: true }), realm: r }); lobbySay();
}
// Nobody runs the realms, so a report is a vote: once two different players on the ship have reported someone, every game
// there stops showing what that person types.
function voteOff(i, by) { const p = net.crew.get(i); if (!p || i === by || (by !== id && !net.crew.has(by))) return; (p.votes ??= new Set()).add(by); if (p.votes.size >= 2 && !p.off) { p.off = true; H.changed(); } }
export function report(i) { if (!net.crew.has(i)) return; net.reported.add(i); voteOff(i, id); room({ k: 'rep', i }); mute(i); }
export function quiet(i) { net.quiet.has(i) ? net.quiet.delete(i) : net.quiet.add(i); H.changed(); }
export function mute(i) { net.muted.add(i); const p = net.crew.get(i); if (p) dropCrew(p, true); }

export async function connect(hooks) {
  H = hooks; if (started) return; started = true;
  try {
    let j = load('starship-crew-key'); if (!j?.d) { const k = await crypto.subtle.generateKey(EC, true, ['deriveBits']), e = await crypto.subtle.exportKey('jwk', k.privateKey); j = { kty: e.kty, crv: e.crv, x: e.x, y: e.y, d: e.d }; save('starship-crew-key', j); }
    const u = (s) => un64(s.replace(/-/g, '+').replace(/_/g, '/') + '='), pub = b64(cat([4], u(j.x), u(j.y)));
    me = { pub, priv: await crypto.subtle.importKey('jwk', { ...j, ext: true }, EC, false, ['deriveBits']), code: await codeOf(pub) };
    const t = await crypto.subtle.generateKey(EC, true, ['deriveBits']); eph = { priv: t.privateKey, pub: b64(new Uint8Array(await crypto.subtle.exportKey('raw', t.publicKey))) };
  } catch { return; }
  book = { ...book, ...(load('starship-crew-friends') || {}) }; net.code = me.code; const box = (await topicOf('box', un64(me.pub))) + '/';
  const got = (t, b) => { if (t === LOBBY) lobbyHear(b); else if (t.startsWith(box)) openMail(t, b); else if (cards.has(t)) cards.get(t)(b); else if (ship && t === ship.topic && b.length > 30 && b.length < 9000) { const s = ship; unseal(s.key, b).then((o) => { if (ship === s) hear(o); }); } };
  let greet; const changed = () => {
    net.on = links.some((l) => l.up); H.changed(); if (!net.on) return;
    if (!ship) goHome(false); clearTimeout(greet); greet = setTimeout(() => { showCard(); tellFriends(); hello(); for (const p in book.sent) mail(p, { t: 'rel', st: 'ask', n: my().n }, true); if (visit.next) { const c = visit.next; visit.next = ''; visit(c); } }, 250);
  };
  links = BROKERS.map((url) => link(url, got, changed)); links.forEach((l) => l.sub(box + '+')); if (watching) watchRealms(true); list();
  let n = 0; setInterval(() => {
    n++; if (!net.on) return; const t = Date.now();
    for (const p of [...net.crew.values()]) { if (t - p.seen > (p.hid ? 100000 : 17000)) dropCrew(p); else if (net.realm < 0 && !p.direct && window.RTCPeerConnection && id < p.id && t > p.next && p.tries < 6) offer(p); }
    if (n % 4 === 0 && (net.crew.size || net.realm >= 0)) hello(); if (net.realm >= 0 && n % 4 === 1) lobbySay();
    for (const [f, x] of lobby) if (t - x.t > 13000) lobby.delete(f); if (n % 25 === 0) tellFriends();
    for (const p in live) if (t - live[p].seen > 80000) { delete live[p]; list(); }
  }, 1000);
  document.addEventListener('visibilitychange', () => { if (net.on && !closing) { hello(); if (!document.hidden) tellFriends(); } });
  addEventListener('pageshow', () => { closing = false; }); addEventListener('pagehide', () => { if (!net.on) return; closing = true; if (parting && parting.topic === ship?.topic) links.forEach((l) => l.pub(parting.topic, parting.b)); else room({ k: 'bye' }); if (net.realm >= 0) lobbySay(true); for (const p in book.friends) mail(p, { t: 'gone' }); });
}
