// Combo points: knocking things about in a row builds a combo that pays out in stardust, and there is a list of
// quests to try.
import * as audio from './audio.js';
let G, pts = 0, n = 0, t = 0, last = '', seen = {};
// [id, what to do, how many, reward, what is counted]
export const LIST = [
  ['knock1', 'Knock over 25 things', 25, 8, 'knock'], ['knock2', 'Knock over 250 things', 250, 40, 'knock'], ['bonk', 'Bonk 20 things with your helmet', 20, 10, 'bonk'], ['flop', 'Flop onto the ground 5 times', 5, 6, 'flop'],
  ['blown', 'Get blown up by a fizz barrel', 1, 10, 'blown'], ['boom', 'Set off 10 fizz barrels', 10, 18, 'boom'], ['splat', 'Splat 15 breakable things', 15, 12, 'splat'], ['gnome', 'Bother 20 gnomes', 20, 15, 'gnome'],
  ['gnomefly', 'Send a gnome flying 20 metres', 1, 15, 'gnomefly'], ['duck', 'Make 15 rubber ducks squeak', 15, 12, 'duck'], ['splash', 'Knock 5 things into water', 5, 10, 'splash'], ['toss', 'Pick up and throw 15 things', 15, 10, 'toss'],
  ['combo', 'Get a 15 thing combo', 15, 15, 'combo', 1], ['big', 'Score 1000 points in one combo', 1000, 25, 'big', 1], ['air', 'Stay in the air for 4 seconds while flopping', 4, 15, 'air', 1], ['roll', 'Flop 60 metres in one go', 60, 20, 'roll', 1],
  ['spin', 'Do a full spin on your hoverboard', 360, 12, 'spin', 1], ['spin2', 'Do a triple spin', 1080, 35, 'spin', 1], ['foe', 'Bonk a troublemaker', 1, 8, 'bonkfoe'], ['friend', 'Bonk another player', 1, 10, 'bonkpal'], ['zip', 'Ride 3 different zip lines', 3, 15, 'zip'],
  ['domino', 'Topple all the giant dominoes', 1, 12, 'domino'], ['geyser', 'Ride a gust of air up high', 1, 8, 'gust'], ['strike', 'Knock down all 10 pins with one ball', 1, 20, 'strike'], ['games', 'Win a gold medal in 3 games in Wobbleton', 3, 30, 'golds'], ['eggs', 'Find 5 golden eggs in Wobbleton', 5, 25, 'eggs'],
  ['seek1', 'Find 10 players or robots in hide and seek', 10, 20, 'found'], ['hide1', 'Stay hidden for a whole game of hide and seek', 1, 25, 'hidden'], ['climb', 'Collect all the stars in the Zero-G Gym', 1, 15, 'climb'], ['copy', 'Get 6 in a row at Copy Cat in the Games Room', 6, 15, 'copycat', 1], ['garden', 'Water every sprout in the Garden', 1, 10, 'garden'],
  ['laps', 'Finish a hoverboard lap of the Hangar', 1, 12, 'lap'], ['song', 'Play the four slow notes in the Music Room', 1, 20, 'song'], ['den', 'Find the secret room on the ship', 1, 25, 'den'], ['mission', 'Finish a crew mission', 1, 15, 'missionwin'], ['pirates', 'Shoot down 25 pirates', 25, 25, 'pirate'], ['fixer', 'Fix 20 broken things on the ship', 20, 20, 'fixed'], ['ace', 'Finish a crew mission with 3 stars', 1, 30, 'mission3'], ['pals', 'Finish a crew mission with a friend', 1, 25, 'missionpals'],
  ['gwin', 'Win a game of imposter as the crew', 1, 20, 'gwin'], ['gwinbad', 'Win a game of imposter as the gremlin', 1, 25, 'gwinbad'], ['bwin', 'Win a team battle', 1, 25, 'bwin'], ['bflag', 'Bring home 5 flags in capture the flag', 5, 25, 'flags'], ['bsplat', 'Splat 30 players or robots', 30, 25, 'splats'], ['gjobs', 'Finish 20 jobs in imposter games', 20, 20, 'jobs'],
  ['drive', 'Call a vehicle', 1, 8, 'called'], ['drift', 'Drift around 15 corners in the buggy', 15, 15, 'drift'], ['ram', 'Ram 60 things with a vehicle', 60, 18, 'ram'], ['stomp', 'Stomp 10 times in the giant mech', 10, 18, 'stomp'], ['carair', 'Stay in the air for 3 seconds in a vehicle', 3, 15, 'carair', 1], ['race1', 'Win a race', 1, 25, 'racewin'], ['race2', 'Win a race against a friend', 1, 30, 'racepals'], ['tricks', 'Use 15 tricks in races', 15, 18, 'tricks'], ['ride', 'Give a friend a ride', 1, 15, 'passenger'],
  ['base', 'Build your own base', 1, 15, 'base'], ['placed', 'Put 20 things in your base', 20, 20, 'placed'], ['cosy', 'Make your base wonderful', 4, 40, 'cosy', 1], ['parcel', 'Open 10 parcels', 10, 25, 'parcel'], ['visit', 'Visit a friend\'s base', 1, 15, 'visit'], ['heart', 'Get a heart for your base', 1, 15, 'hearts'],
  ['giant', 'Help beat a giant', 1, 30, 'giant'], ['giant5', 'Help beat 5 giants', 5, 60, 'giant'], ['headbonk', 'Bonk a giant on the head', 1, 20, 'headbonk'],
  ['petgot', 'Get a pet', 1, 15, 'petgot'], ['petall', 'Get 4 different pets', 4, 50, 'petgot'], ['petlevel', 'Raise a pet to level 5', 5, 30, 'petlevel', 1], ['petride', 'Ride your pet', 1, 12, 'petride'], ['petdig', 'Let your pet dig up 10 treasures', 10, 25, 'petdig'],
  ['photo', 'Take 5 photos', 5, 12, 'photo'], ['photosilly', 'Take a silly photo with a filter, sticker or frame', 1, 10, 'photosilly'], ['photopals', 'Take a photo with a friend', 1, 20, 'photopals'],
  ['boxes', 'Look under 12 cardboard boxes', 12, 10, 'boxes'],
];
export function setupMischief(game) { G = game; G.save.fun ||= {}; G.save.did ||= {}; }
const pay = () => LIST.filter(([id, , need, , k]) => !G.save.did[id] && (G.save.fun[k] || 0) >= need).forEach(([id, what, , dust]) => { G.save.did[id] = 1; G.save.dust += dust; G.xp?.gain(dust * 2); G.store(); setTimeout(() => { audio.sfx.win(); G.toast(`Quest done: ${what}! +${dust} stardust`); }, 700); });
export function count(k, by = 1) { G.save.fun[k] = (G.save.fun[k] || 0) + by; G.xp?.did(k, by); pay(); }
export function best(k, v) { G.xp?.best(k, v); if (v > (G.save.fun[k] || 0)) { G.save.fun[k] = Math.floor(v); pay(); } }
// A new kind of thing within a combo is worth more than the same thing again.
export function score(name, p) { if (!p || !G.S.out) return; const same = (seen[name] = (seen[name] || 0) + 1); n++; pts += Math.max(1, Math.round(p / Math.min(4, 1 + (same - 1) * 0.25))); last = name; t = 2.8; best('combo', n); const e = G.$('combo'); e.hidden = false; e.firstChild.textContent = `${pts}`; e.lastChild.textContent = n > 1 ? `${name}, ${n} in a row` : name; e.classList.remove('bump'); void e.offsetWidth; e.classList.add('bump'); }
export function tick(dt) {
  if (!n || (t -= dt) > 0) return; const total = Math.round(pts * (1 + Math.min(n, 30) * 0.05)), dust = Math.min(20, Math.floor(total / 90)); best('big', total); G.save.fun.points = (G.save.fun.points || 0) + total; n = pts = 0; seen = {}; last = '';
  const e = G.$('combo'); if (dust) { G.save.dust += dust; audio.sfx.pick(); e.firstChild.textContent = `+${dust} stardust`; e.lastChild.textContent = `${total} points`; setTimeout(() => { if (!n) e.hidden = true; }, 1600); } else e.hidden = true; G.store();
}
export function panel() {
  const { el, save } = G; G.panel('Quests', (b) => { G.levelRows(b); b.append(el('h3', 'Main quests'), ...G.story(), el('h3', 'Side quests')); const done = LIST.filter((q) => save.did[q[0]]).length; b.append(el('p', `${done} of ${LIST.length} done. You have ${save.fun.points || 0} points in all.`)); for (const [id, what, need, dust, k] of [...LIST].sort((a, c) => (save.did[a[0]] || 0) - (save.did[c[0]] || 0))) { const r = el('div', '', 'person'), w = el('div'), have = Math.min(need, save.fun[k] || 0); w.append(el('b', what), el('span', save.did[id] ? 'Done' : need > 1 ? `${have} of ${need}` : 'Not yet')); r.append(w, el('span', save.did[id] ? 'Paid' : `${dust} stardust`)); if (save.did[id]) r.classList.add('online'); b.append(r); } });
}
export const showing = () => n > 0; void last;
