// Typed chat with the people on your ship and with friends, and the small card that asks "do you want to be friends?".
// In realms the others are strangers, so typed chat is off until you turn it on, and the filter is stricter.
import { net, sendCrew, sendMe } from './net.js';
import { say } from './crew.js';
import { starOut, tooPrivate, WHY_NOT } from './filter.js';
import * as audio from './audio.js';
const { sfx } = audio;
let G, lines = [], to = '', sentT = 0, asks = [], askT = 0;
const LONG = 140;
export const chatOn = () => net.realm < 0 || G.save.realmChat === true;
export const setChat = (on) => { G.save.realmChat = on; G.store(); G.toast(on ? 'Typed chat is on.' : 'Typed chat is off. You will not see what others type.'); };
let told = -1e6, picked = '';
export const newShip = () => { to = picked = ''; };

function add(name, text, note, cls = '') {
  const { $, el } = G, l = $('chatlog'), e = el('p', '', cls); e.append(el('b', name), note ? el('i', ` ${note}`) : '', `: ${text}`); l.append(e); lines.push(e); while (lines.length > 40) lines.shift().remove();
  setTimeout(() => e.classList.add('old'), 11000); l.scrollTop = l.scrollHeight;
}
export function heard(text, name, id) {
  if (!chatOn()) { if (G.save.realmChat === undefined && performance.now() - told > 120000) { told = performance.now(); G.toast(`Players here are typing. ${G.isTouch ? 'Tap Chat' : 'Press T'} if you want to join in.`); } return; }
  if (net.realm >= 0 && tooPrivate(text)) return; text = starOut(text); add(name, text); ear?.(name, text); if (id) say(id, text); sfx.beep(); }
export function heardFriend(text, f) { text = starOut(text); add(f.name, text, '(friend)', 'dm'); sfx.beep(); if (!to && !net.crew.size) to = f.code; }

function targets() {
  const s = G.$('chatto'), list = []; if (net.crew.size) list.push(['', net.realm >= 0 ? 'Everyone in this realm' : 'Everyone on board']); for (const f of net.friends) if (f.online) list.push([f.code, `Friend: ${f.name}`]);
  s.replaceChildren(...list.map(([v, t]) => { const o = G.el('option', t); o.value = v; return o; })); if (!list.some(([v]) => v === to)) to = list[0]?.[0] || ''; s.value = to; s.hidden = list.length < 2; return list.length;
}
function askRules() {
  G.panel('Chat with strangers?', (b) => {
    for (const t of ['The people in realms are strangers. What you type is seen by everyone on this ship, and nobody checks it.', 'Never share your real name, age, school, address, phone number or other accounts. The game blocks many of these and stars out bad words, but it cannot catch everything.', 'If someone is unkind, open Crew to mute, hide or report them. Tell an adult you trust if anything worries you.']) b.append(G.el('p', t));
    const r = G.el('div', '', 'row'), y = G.el('button', 'Turn on chat', 'main'), n = G.el('button', 'Keep it off'); y.onclick = () => { setChat(true); G.closePanel(); setTimeout(openChat, 60); }; n.onclick = () => { G.save.realmChat = false; G.store(); G.closePanel(); }; r.append(y, n); b.append(r);
  });
}
export function openChat() {
  const { S, $, toast } = G; if (S.mode !== 'play') return; if (net.crew.size) to = picked;      // everyone on board, unless a friend was chosen on purpose
  if (!net.on) return toast('Connecting. Try again in a moment.'); if (!chatOn()) return askRules(); if (!targets()) return toast(net.realm >= 0 ? 'Nobody else is in this realm right now.' : 'Nobody to chat with yet. Invite a friend to your ship first.');
  S.mode = 'chat'; for (const k in G.keys) G.keys[k] = false; G.stick.x = G.stick.y = 0; document.exitPointerLock?.(); $('chat').classList.add('open'); $('chatform').hidden = false; $('chatin').value = ''; $('chatin').focus(); $('chatlog').scrollTop = 1e6; $('chatin').placeholder = net.realm >= 0 ? 'Everyone here can read this' : 'Say something'; G.hud();
}
export function closeChat(play = true) { const { S, $ } = G; if (S.mode !== 'chat') return; $('chat').classList.remove('open'); $('chatform').hidden = true; $('chatin').blur(); $('chatlog').scrollTop = 1e6; if (play) G.play(); }
// for the meetings in imposter mode, which have their own place to type
let ear = null; export const onHeard = (f) => { ear = f; };
export function sayText(raw) { const text = starOut(raw.replace(/\s+/g, ' ').trim().slice(0, LONG)), t = performance.now(); if (!text || !net.crew.size || t - sentT < 1200) return ''; const why = net.realm >= 0 && tooPrivate(text); if (why) { G.toast(WHY_NOT[why]); return ''; } sentT = t; sendCrew({ t: 'say', s: text }); return text; }
function send() {
  const text = starOut(G.$('chatin').value.replace(/\s+/g, ' ').trim().slice(0, LONG)); if (!text) return closeChat(); const t = performance.now(); if (t - sentT < (net.realm >= 0 && !to ? 1500 : 600)) return; const why = net.realm >= 0 && !to && tooPrivate(text); if (why) return G.toast(WHY_NOT[why]); sentT = t;
  if (to) { const f = net.friends.find((q) => q.code === to); if (!f?.online) { targets(); return G.toast('They just went offline.'); } sendMe({ t: 'say', code: to, s: text }); add('You', text, `to ${f.name}`, 'dm'); } else { if (!net.crew.size) return G.toast('Nobody else is on board now.'); sendCrew({ t: 'say', s: text }); add('You', text); }
  G.$('chatin').value = ''; if (!G.isTouch) closeChat();
}

// ---------- someone asks to be friends
export function askCard(a) { if (asks.some((q) => q.key === a.key)) return; asks.push(a); if (asks.length === 1) showAsk(); }
export function dropAsk(key) { const i = asks.findIndex((q) => q.key === key); if (i < 0) return; asks.splice(i, 1); if (!i) showAsk(); }
function showAsk() { const a = asks[0], c = G.$('ask'); c.hidden = !a; askT = 25; if (a) { G.$('askname').textContent = a.title || `${a.name} wants to be friends.`; G.$('asknote').textContent = a.note; sfx.beep(); } }
export function answer(yes) { const a = asks[0]; if (!a) return false; asks.shift(); yes ? a.yes() : a.no(); showAsk(); return true; }
export function tickChat(dt) { if (asks.length && (askT -= dt) < 0) { asks.shift(); showAsk(); G.$('news').hidden = false; } }

export function setupChat(game) {
  G = game; const { $ } = G; $('chatform').onsubmit = (e) => { e.preventDefault(); send(); }; $('chatto').onchange = (e) => { to = picked = e.target.value; $('chatin').focus(); }; $('chatx').onclick = () => closeChat(); $('askyes').onclick = () => answer(true); $('askno').onclick = () => answer(false);
}
