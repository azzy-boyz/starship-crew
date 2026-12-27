// The shop in Wobbleton, and the locker on the ship: suits, hoverboards and zappers, tried on before you choose.
import { SUITS, BOARDS, GUNS, clean } from './gear.js';
import { wield } from './action.js';
import * as audio from './audio.js';
const { sfx } = audio, SETS = { suit: ['Suits', SUITS, 's'], board: ['Hoverboards', BOARDS, 'b'], gun: ['Zappers', GUNS, 'g'] };
let G; export const trying = { suit: null, board: null, gun: null, tab: '' };
export function setupShop(game) { G = game; const s = G.save; s.own ||= {}; for (const k in SETS) s[k] = clean(SETS[k][1], s[k]); wearAll(); }
export const owns = (k, i) => { const it = SETS[k][1][i]; return it.pet ? false : it.lvl ? (G.save.level?.n || 1) >= it.lvl : it.won ? (it.won === 'gold' ? !!G.save.gold : !!G.save.own[SETS[k][2] + i]) : !it.cost || !!G.save.own[SETS[k][2] + i]; };
export function wearAll() { const { save, avatar } = G; avatar.setSuit(trying.suit ?? save.suit); avatar.setBoard(trying.board ?? G.petRide ?? save.board); avatar.setGun(trying.gun ?? save.gun); wield(save.gun); }
export const stopTrying = () => { trying.suit = trying.board = trying.gun = null; trying.tab = ''; wearAll(); };
// shop: things can be bought here. Otherwise only what you own is shown
export function wardrobe(shop, tab = 'suit') {
  const { save, el, S } = G; S.locker = true; G.panel(shop ? 'Wobble Wares' : 'Your locker', (b) => {
    const tabs = el('div', '', 'tabs'), list = el('div', '', 'wares'), info = el('p', '', 'note'), act = el('button', '', 'main wide'), money = el('p', '', 'purse'); let cur = tab, pick = save[tab];
    const draw = (jump) => {
      const [, all, key] = SETS[cur]; money.textContent = `You have ${save.dust} stardust`; [...tabs.children].forEach((q, i) => q.classList.toggle('sel', Object.keys(SETS)[i] === cur)); const top = list.scrollTop;
      list.replaceChildren(...all.map((it, i) => { if (!shop && !owns(cur, i)) return null; if (it.pet || (it.won || it.lvl > (save.level?.n || 1) + 12) && !owns(cur, i)) return null; const q = el('button', '', 'ware' + (i === pick ? ' sel' : '')), dot = el('i'); dot.style.background = it.c || it.trail || it.glow; q.append(dot, el('b', it.n), el('span', i === save[cur] ? 'On' : owns(cur, i) ? 'Yours' : it.lvl ? `Level ${it.lvl}` : `${it.cost}`)); q.onclick = () => { pick = i; sfx.click(); draw(); }; return q; }).filter(Boolean)); list.scrollTop = top; if (jump) list.querySelector('.sel')?.scrollIntoView({ block: 'nearest' });
      trying[cur] = pick; trying.tab = cur; wearAll(); const it = all[pick], mine = owns(cur, pick), poor = !mine && (!!it.lvl || save.dust < it.cost); info.textContent = `${it.t || (it.won === 'eggs' ? 'For finding every golden egg.' : cur === 'suit' ? 'Friends see you in this.' : '')}${cur === 'board' && pick ? ` Speed ${Math.round(it.speed * 100)}%, jump ${Math.round(it.jump * 100)}%.` : ''}${poor && it.lvl ? ` Reach level ${it.lvl} to unlock this.` : poor ? ` You need ${it.cost - save.dust} more stardust. Mini-games pay well.` : ''}`;
      act.disabled = poor || pick === save[cur]; act.textContent = pick === save[cur] ? 'You have this on' : mine ? 'Use this' : it.lvl ? `Unlocks at level ${it.lvl}` : `Buy for ${it.cost} stardust`; act.onclick = () => { if (!owns(cur, pick)) { if (it.lvl || save.dust < it.cost) return; save.dust -= it.cost; save.own[key + pick] = 1; sfx.win(); } else sfx.pick(); save[cur] = pick; G.store(); G.sendProfile(); draw(); };
    };
    for (const k in SETS) { const q = el('button', SETS[k][0]); q.onclick = () => { trying[cur] = null; cur = k; pick = save[k]; sfx.click(); draw(true); }; tabs.append(q); }
    b.append(money, tabs, list, info, act); if (!shop) b.append(el('p', 'There is a shop on your home world, Wobbleton, with many more.', 'note')); setTimeout(() => draw(true), 0); draw();
  }); G.$('panel').className = 'side shop';
}
