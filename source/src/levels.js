// Levels, and three challenges a day. Nearly everything earns experience. Some suits, boards and zappers can only be had by levelling up.
import { SUITS, BOARDS, GUNS } from './gear.js';
import { wearAll } from './shop.js';
import { confetti, burst } from './fx.js';
import { gift } from './base.js';
import * as audio from './audio.js';
const { sfx } = audio, DAY = 864e5, clamp = (v, a, b) => Math.max(a, Math.min(b, v));
let G, wait = [], waitT = 0, shownAt = '';
export const TOP = 99, need = (l) => 40 + Math.min(l, 25) * 20;            // experience from level l to the next
// Challenges: [what to do, how many, what is counted, 1 if it is one go rather than a total]. Everyone gets the same three. Only add to the end of a list
const EASY = [['Knock over 40 things', 40, 'knock'], ['Bonk 12 things with your helmet', 12, 'bonk'], ['Flop onto the ground 6 times', 6, 'flop'], ['Pick up and throw 8 things', 8, 'toss'], ['Splat 8 breakable things', 8, 'splat'], ['Set off 4 fizz barrels', 4, 'boom'], ['Open 2 parcels', 2, 'parcel'], ['Ram 25 things with a vehicle', 25, 'ram'], ['Look under 5 cardboard boxes on the ship', 5, 'boxes']];
const MID = [['Drift around 6 corners in the buggy', 6, 'drift'], ['Stomp 8 times in the giant mech', 8, 'stomp'], ['Finish a race', 1, 'races'], ['Use 4 tricks in races', 4, 'tricks'], ['Shoot down 5 pirates in crew missions', 5, 'pirate'], ['Fix 5 broken things in crew missions', 5, 'fixed'], ['Splat 6 players or robots in team battles', 6, 'splats'], ['Do 4 jobs in imposter games', 4, 'jobs'], ['Find 4 players or robots in hide and seek', 4, 'found'], ['Flop 30 metres in one go', 30, 'roll', 1], ['Get a 12 thing combo', 12, 'combo', 1], ['Do a double spin on your hoverboard', 720, 'spin', 1]];
const BIG = [['Win a race', 1, 'racewin'], ['Win a team battle', 1, 'bwin'], ['Finish a crew mission', 1, 'missionwin'], ['Win a game of imposter as the crew', 1, 'gwin'], ['Get 5 in a row at Copy Cat in the Games Room', 5, 'copycat', 1], ['Score 700 points in one combo', 700, 'big', 1], ['Finish a hoverboard lap of the Hangar', 1, 'lap'], ['Collect all the stars in the Zero-G Gym', 1, 'climb'], ['Bring home 2 flags in team battles', 2, 'flags'], ['Finish 3 races', 3, 'races'], ['Help beat a giant', 1, 'giant']];
const XP = [30, 45, 75], today = () => Math.floor(Date.now() / DAY);
// steps that share nothing with the length of a list go through the whole list before anything comes back
export const picks = (d = today()) => [EASY[(d * 4 + 1) % EASY.length], MID[(d * 5 + 2) % MID.length], BIG[(d * 3) % BIG.length]].map((q, i, l) => (i === 2 && l[1][2] === q[2] ? BIG[(d * 3 + 1) % BIG.length] : q));
const roll = () => { const s = G.save, d = today(); if (s.daily?.day !== d) s.daily = { day: d, n: [0, 0, 0], done: [0, 0, 0], all: 0, days: s.daily?.days || 0 }; return s.daily; };
export function setupLevels(game) {
  G = game; G.xp = { did, best, gain }; const s = G.save, l = s.level;
  // somebody who played before there were levels starts with what they have done so far
  if (!l || !(l.n >= 1) || !(l.xp >= 0)) { s.level = { n: 1, xp: 0 }; let had = Math.min(1500, Object.keys(s.did || {}).length * 22 + Math.floor((s.fun?.points || 0) / 60)); while (had >= need(s.level.n)) { had -= need(s.level.n); s.level.n++; } s.level.xp = Math.floor(had); if (s.level.n > 1) wait.push([`Levels are here! You start at level ${s.level.n} for all you have done.`, 0]); } s.level.n = clamp(Math.floor(s.level.n), 1, TOP); roll(); draw();
}
export const levelNow = () => G?.save.level?.n || 1;
const at = (n) => [['suit', SUITS], ['board', BOARDS], ['gun', GUNS]].flatMap(([k, l]) => l.map((q, i) => ({ k, i, n: q.n, l: q.lvl })).filter((q) => q.l === n)), WHAT = { suit: 'suit', board: 'hoverboard', gun: 'zapper' };
export function gain(n) {
  const s = G.save.level; G.pets?.xp(n * 0.3); if (!(n > 0) || s.n >= TOP) return; s.xp += n; let up = false; while (s.n < TOP && s.xp >= need(s.n)) { s.xp -= need(s.n); s.n++; up = true; const got = at(s.n); if (!got.length) G.save.dust += 20; wait.push([got.length ? `Level ${s.n}! You unlocked the ${got.map((q) => `${q.n} ${WHAT[q.k]}`).join(' and the ')}.` : `Level ${s.n}! +20 stardust`, 1]); } G.store(); if (up) G.sendProfile(); draw();
}
function did(k, by) { tally(k, (n) => n + by); } function best(k, v) { tally(k, (n) => Math.max(n, Math.floor(v)), 1); }
function tally(k, f, one = 0) {
  const d = roll(), l = picks(d.day); l.forEach((q, i) => { if (q[2] !== k || !!q[3] !== !!one || d.done[i]) return; d.n[i] = f(d.n[i]); if (d.n[i] >= q[1]) { d.done[i] = 1; wait.push([`Challenge done: ${q[0]}!`, 2]); G.save.dust += 10; gain(XP[i]); if (d.done.every(Boolean) && !d.all) { d.all = 1; d.days++; const what = gift(); wait.push([`All of today's challenges done! You get a ${what} for your base.`, 1]); } } });
}
// one line at a time, so that nothing is missed
export function tickLevels(dt) { if ((waitT -= dt) > 0 || !wait.length || G.S.mode !== 'play') return; const [t, k] = wait.shift(); waitT = 3.4; G.toast(t); if (k) sfx.win(); if (k === 1) { const p = G.P.pos; confetti(p.x, p.y + 2.2, p.z); burst(p.x, p.y + 0.4, p.z, '#ffd04a', 50, { speed: 3, up: 6 }); } }
function draw() { const s = G.save.level, t = `${s.n}/${s.xp}`; if (t === shownAt) return; shownAt = t; G.$('lvl').firstChild.textContent = s.n; G.$('lvl').style.setProperty('--xp', `${Math.round(s.xp / need(s.n) * 100)}%`); }
// at the top of the list of quests
export function rows(b) {
  const { el } = G, s = G.save.level, d = roll(), left = Math.ceil((DAY - Date.now() % DAY) / 36e5), top = el('div', '', 'lvbar'), bar = el('i'), n = need(s.n); bar.style.width = `${s.xp / n * 100}%`; top.append(el('b', `Level ${s.n}`), bar, el('span', s.n >= TOP ? 'The very top' : `${s.xp} of ${n}`)); const go = el('button', 'What you can unlock', 'wide'); go.onclick = () => { G.closePanel(); setTimeout(road, 0); }; go.style.margin = '0 0 14px';
  b.append(top, go, el('h3', 'Challenges for today'), el('p', d.all ? `All done! New ones in ${left} hour${left === 1 ? '' : 's'}.` : `Finish all three for a rare decoration. New ones in ${left} hour${left === 1 ? '' : 's'}.`)); picks(d.day).forEach((q, i) => { const r = el('div', '', 'person'), w = el('div'); w.append(el('b', q[0]), el('span', d.done[i] ? 'Done' : q[1] > 1 ? `${Math.min(d.n[i], q[1])} of ${q[1]}` : 'Not yet')); r.append(w, el('span', d.done[i] ? 'Paid' : `${XP[i]} XP, 10 stardust`)); if (d.done[i]) r.classList.add('online'); b.append(r); });
}
export function road() {
  const { el, save } = G; G.panel('Unlocks', (b) => { b.append(el('p', `You are level ${save.level.n}. Quests, challenges, games and stardust all help you level up.`)); const l = []; for (let n = 2; n <= 40; n++) l.push(...at(n)); for (const q of l) { const r = el('div', '', 'person'), w = el('div'), has = save.level.n >= q.l; w.append(el('b', q.n), el('span', `Level ${q.l} ${WHAT[q.k]}`)); const dot = el('i', '', 'dot'), it = { suit: SUITS, board: BOARDS, gun: GUNS }[q.k][q.i]; dot.style.background = it.c || it.trail || it.glow; r.append(dot, w); if (has) { r.classList.add('online'); const u = el('button', save[q.k] === q.i ? 'On' : 'Use'); u.disabled = save[q.k] === q.i; u.onclick = () => { save[q.k] = q.i; G.store(); wearAll(); G.sendProfile(); sfx.pick(); G.closePanel(); G.toast(`You are using the ${q.n} ${WHAT[q.k]}.`); }; r.append(u); } else r.append(el('span', 'Locked')); b.append(r); } });
}
