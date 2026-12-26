// Live server for Starship Crew.
// Every player gets one Player object, named by their crew code. It holds their friends list, tells friends
// when they come online, and hosts their ship. A game keeps two sockets: "me" to its own object, and
// "crew" to whichever ship the player is aboard. There is no free text chat, only names and preset phrases.
import { DurableObject } from 'cloudflare:workers';

const ALPHA = '23456789ABCDEFGHJKLMNPQRSTUVWXYZ', CODE = /^[2-9A-HJ-NP-Z]{8}$/;
const MAX_CREW = 8, MAX_FRIENDS = 40, MAX_ASKS = 20, MAX_SOCKETS = 30;

export default {
  async fetch(req, env) {
    const m = new URL(req.url).pathname.match(/^\/ws\/(me|crew)\/([^/]+)$/);
    if (!m) return new Response('Starship Crew server is running.');
    if (!CODE.test(m[2]) || req.headers.get('Upgrade') !== 'websocket') return new Response('Bad request', { status: 400 });
    if (!env.ORIGINS.split(',').includes(req.headers.get('Origin'))) return new Response('Not allowed', { status: 403 });
    return env.PLAYER.get(env.PLAYER.idFromName(m[2])).fetch(req);
  },
};

async function identify(secret) {
  if (typeof secret !== 'string' || !/^[0-9a-f]{32}$/.test(secret)) return null;
  const h = new Uint8Array(await crypto.subtle.digest('SHA-256', new TextEncoder().encode('starship:' + secret)));
  return { code: [...h.slice(0, 8)].map((b) => ALPHA[b % 32]).join(''), proof: [...h].map((b) => b.toString(16).padStart(2, '0')).join('') };
}
const cleanName = (n) => (typeof n === 'string' ? n.replace(/[^\p{L}\p{N} _.-]/gu, '').replace(/\s+/g, ' ').trim().slice(0, 14) : '') || 'Crewmate';
const cleanSuit = (s) => (Number.isInteger(s) && s >= 0 && s < 6 ? s : 0);
const say = (ws, o) => { try { ws.send(JSON.stringify(o)); } catch { /* already gone */ } };

export class Player extends DurableObject {
  constructor(ctx, env) {
    super(ctx, env); this.rate = new Map();
    ctx.setWebSocketAutoResponse(new WebSocketRequestResponsePair('ping', 'pong'));
    ctx.blockConcurrencyWhile(async () => {
      const s = await ctx.storage.list();
      this.d = { code: '', proof: '', name: '', suit: 0, at: '', friends: {}, asks: {}, blocked: {}, world: { cells: [0, 0, 0], powered: false }, ...Object.fromEntries(s) };
    });
  }
  set(k, v) { this.d[k] = v; return this.ctx.storage.put(k, v); }
  other(code) { return this.env.PLAYER.get(this.env.PLAYER.idFromName(code)); }
  socks(role, not) { return this.ctx.getWebSockets(role).filter((w) => w !== not && w.readyState === 1 && w.deserializeAttachment()?.ok); }
  tell(role, o, not) { const s = JSON.stringify(o); for (const w of this.socks(role, not)) try { w.send(s); } catch { /* already gone */ } }

  // ---- called by other players' objects
  verify(proof) { return !!this.d.proof && this.d.proof === proof; }
  status() { return { name: this.d.name, online: this.socks('me').length > 0, at: this.d.at }; }
  async ask(code, name) {                       // someone wants to be friends
    if (!this.d.proof) return 'nobody';
    if (this.d.blocked[code]) return 'sent';    // do not reveal the block
    if (this.d.friends[code]) return 'already';
    if (Object.keys(this.d.asks).length >= MAX_ASKS && !this.d.asks[code]) return 'full';
    await this.set('asks', { ...this.d.asks, [code]: name }); this.tell('me', { t: 'ask', code, name }); return 'sent';
  }
  async befriended(code, name) {
    if (Object.keys(this.d.friends).length >= MAX_FRIENDS) return false;
    const asks = { ...this.d.asks }; delete asks[code]; await this.set('asks', asks); await this.set('friends', { ...this.d.friends, [code]: name });
    await this.sendFriends(); return true;
  }
  async unfriended(code) { const f = { ...this.d.friends }; delete f[code]; await this.set('friends', f); this.tell('me', { t: 'gone', code }); }
  friendIs(code, st) { if (this.d.friends[code]) this.tell('me', { t: 'friend', code, ...st }); }
  invited(code, name) { if (this.d.friends[code]) this.tell('me', { t: 'invite', code, name }); }

  async sendFriends() {
    const f = await Promise.all(Object.entries(this.d.friends).map(async ([code, name]) => ({ code, name, online: false, at: '', ...(await this.other(code).status().catch(() => ({}))) })));
    this.tell('me', { t: 'friends', friends: f, asks: Object.entries(this.d.asks).map(([code, name]) => ({ code, name })) });
  }
  announce() { const st = this.status(); return Promise.allSettled(Object.keys(this.d.friends).map((c) => this.other(c).friendIs(this.d.code, st))); }

  // ---- sockets
  async fetch(req) {
    const [, , role, code] = new URL(req.url).pathname.split('/');
    if (this.ctx.getWebSockets().length >= MAX_SOCKETS) return new Response('Busy', { status: 503 });
    const pair = new WebSocketPair(); this.ctx.acceptWebSocket(pair[1], [role]); pair[1].serializeAttachment({ role, host: code, ok: false });
    return new Response(null, { status: 101, webSocket: pair[0] });
  }
  async webSocketMessage(ws, raw) {
    if (typeof raw !== 'string' || raw.length > 600) return ws.close(1009, 'too big');
    const now = Date.now(), r = this.rate.get(ws) || { n: 40, t: now }; r.n = Math.min(40, r.n + (now - r.t) * 0.025); r.t = now; this.rate.set(ws, r); if (--r.n < 0) return;
    let m; try { m = JSON.parse(raw); } catch { return; } if (!m || typeof m !== 'object') return;
    const a = ws.deserializeAttachment();
    if (!a.ok) return m.t === 'hello' ? (a.role === 'me' ? this.helloMe(ws, a, m) : this.helloCrew(ws, a, m)) : undefined;
    return a.role === 'me' ? this.onMe(ws, m) : this.onCrew(ws, a, m);
  }
  refuse(ws, why) { say(ws, { t: 'no', why }); ws.close(4000, why); }

  async helloMe(ws, a, m) {
    const id = await identify(m.secret); if (!id || id.code !== a.host || (this.d.proof && this.d.proof !== id.proof)) return this.refuse(ws, 'identity');
    const first = !this.socks('me').length;
    ws.serializeAttachment({ ...a, ok: true });
    if (!this.d.proof) { await this.set('code', id.code); await this.set('proof', id.proof); }
    await this.profile(m); say(ws, { t: 'me', code: id.code }); await this.sendFriends(); if (first) await this.announce();
  }
  async profile(m) { const name = cleanName(m.name), suit = cleanSuit(m.suit); if (name !== this.d.name) await this.set('name', name); if (suit !== this.d.suit) await this.set('suit', suit); }

  async onMe(ws, m) {
    const code = typeof m.code === 'string' && CODE.test(m.code) ? m.code : '', { friends, asks } = this.d;
    if (m.t === 'profile') return this.profile(m);
    if (m.t === 'at') { this.d.at = m.at ? cleanName(m.at) : ''; await this.set('at', this.d.at); return this.announce(); }
    if (!code || code === this.d.code) return m.t === 'add' ? say(ws, { t: 'added', why: 'self' }) : undefined;
    if (m.t === 'add') return say(ws, { t: 'added', why: await this.request(code) });
    if (m.t === 'accept' && asks[code]) return this.pairUp(code);
    if (m.t === 'decline') { const k = { ...asks }; delete k[code]; await this.set('asks', k); return this.sendFriends(); }
    if (m.t === 'remove' && friends[code]) { await this.unfriended(code); return this.other(code).unfriended(this.d.code); }
    if (m.t === 'invite' && friends[code]) return this.other(code).invited(this.d.code, this.d.name);
  }
  async request(code) {
    if (this.d.friends[code]) return 'already';
    if (Object.keys(this.d.friends).length >= MAX_FRIENDS) return 'full';
    if (this.d.asks[code]) { await this.pairUp(code); return 'friends'; }
    return this.other(code).ask(this.d.code, this.d.name);
  }
  async pairUp(code) {
    const st = await this.other(code).status(), blocked = { ...this.d.blocked }; delete blocked[code]; await this.set('blocked', blocked);
    if (await this.befriended(code, st.name)) { if (!(await this.other(code).befriended(this.d.code, this.d.name))) await this.unfriended(code); }
  }

  async helloCrew(ws, a, m) {
    const id = await identify(m.secret); if (!id || !(await this.other(id.code).verify(id.proof))) return this.refuse(ws, 'identity');
    const mine = id.code === a.host;
    if (!this.d.proof) return this.refuse(ws, 'nobody');
    if (!mine && this.d.blocked[id.code]) return this.refuse(ws, 'blocked');
    if (!mine && !this.d.friends[id.code] && !this.socks('me').length) return this.refuse(ws, 'offline');
    for (const w of this.socks('crew', ws)) if (w.deserializeAttachment().code === id.code) { this.left(w); w.close(4001, 'replaced'); }
    if (this.socks('crew', ws).length >= MAX_CREW) return this.refuse(ws, 'full');
    const me = { id: crypto.randomUUID().slice(0, 8), name: cleanName(m.name), suit: cleanSuit(m.suit) };
    if (mine && m.world?.powered === true && !this.d.world.powered) { await this.set('world', { cells: [1, 1, 1], powered: true }); this.tell('crew', { t: 'world', world: this.d.world }); }
    const crew = this.socks('crew', ws).map((w) => { const b = w.deserializeAttachment(); return { id: b.id, name: b.name, suit: b.suit }; });
    ws.serializeAttachment({ ...a, ...me, code: id.code, mine, ok: true });
    say(ws, { t: 'ship', you: me.id, mine, name: this.d.name, world: this.d.world, crew }); this.tell('crew', { t: 'in', p: me }, ws);
  }
  async onCrew(ws, a, m) {
    if (Array.isArray(m)) {                     // position: [x, y, z, facing, look, flags]
      if (m.length === 6 && m.every((v) => typeof v === 'number' && Math.abs(v) < 1e4)) this.tell('crew', [a.id, ...m], ws); return;
    }
    const w = this.d.world, find = (id) => this.socks('crew', ws).find((s) => s.deserializeAttachment().id === id);
    if (m.t === 'cell' && [0, 1, 2].includes(m.i) && !w.cells[m.i]) { const cells = [...w.cells]; cells[m.i] = 1; await this.set('world', { ...w, cells }); this.tell('crew', { t: 'cell', i: m.i, id: a.id }, ws); }
    else if (m.t === 'power' && !w.powered && w.cells.every(Boolean)) { await this.set('world', { ...w, powered: true }); this.tell('crew', { t: 'power', id: a.id }, ws); }
    else if (m.t === 'lock' && (m.to === 'in' || m.to === 'out')) this.tell('crew', { t: 'lock', to: m.to }, ws);
    else if (m.t === 'emote' && Number.isInteger(m.k) && m.k >= 0 && m.k < 6) this.tell('crew', { t: 'emote', id: a.id, k: m.k }, ws);
    else if (m.t === 'profile') { const p = { id: a.id, name: cleanName(m.name), suit: cleanSuit(m.suit) }; ws.serializeAttachment({ ...a, ...p }); this.tell('crew', { t: 'in', p, again: 1 }, ws); }
    else if (m.t === 'reset' && a.mine) { await this.set('world', { cells: [0, 0, 0], powered: false }); this.tell('crew', { t: 'world', world: this.d.world }, ws); }
    else if (m.t === 'befriend') { const s = find(m.id); if (s) say(ws, { t: 'added', why: await this.other(a.code).request(s.deserializeAttachment().code) }); }
    else if (m.t === 'kick' && a.mine) { const s = find(m.id); if (s) { const b = s.deserializeAttachment(); await this.set('blocked', { ...this.d.blocked, [b.code]: 1 }); if (this.d.friends[b.code]) { await this.unfriended(b.code); await this.other(b.code).unfriended(this.d.code); } this.left(s); this.refuse(s, 'kicked'); } }
  }
  left(ws) { const a = ws.deserializeAttachment(); if (a?.ok && a.role === 'crew') { ws.serializeAttachment({ ...a, ok: false }); this.tell('crew', { t: 'out', id: a.id }, ws); } }
  async webSocketClose(ws) {
    this.rate.delete(ws); const a = ws.deserializeAttachment(); if (!a?.ok) return;
    if (a.role === 'crew') return this.left(ws);
    ws.serializeAttachment({ ...a, ok: false }); if (!this.socks('me', ws).length) await this.announce();
  }
  webSocketError(ws) { return this.webSocketClose(ws); }
}
