// Two small games played on a flat screen in the Games Room: air hockey against a robot, and Star Dodger.
import { addDust } from './action.js';
import * as audio from './audio.js';
const { sfx } = audio, W = 300, H = 420; let G, run = null;
export function setupArcade(game) { G = game; }

function screen(title, note, step) {
  G.panel(title, (b) => {
    const c = document.createElement('canvas'), k = Math.min(2, window.devicePixelRatio || 1); c.width = W * k; c.height = H * k; c.className = 'arcade'; const x = c.getContext('2d'), at = { x: W / 2, y: H - 60 }; x.scale(k, k);
    const move = (e) => { const r = c.getBoundingClientRect(); at.x = ((e.clientX - r.left) / r.width) * W; at.y = ((e.clientY - r.top) / r.height) * H; e.preventDefault(); }; c.addEventListener('pointermove', move); c.addEventListener('pointerdown', move); b.append(G.el('p', note, 'note'), c); let last = performance.now(); const me = {}; run = me;
    const loop = (t) => { if (run !== me || !c.isConnected || G.$('panel').hidden) return; const dt = Math.min(0.04, (t - last) / 1000); last = t; if (step(x, dt, at) !== 'end') requestAnimationFrame(loop); }; me.step = (dt) => step(x, dt, at); me.at = at; requestAnimationFrame(loop);
  }); G.$('panel').className = 'play';
}
const dot = (x, a, b, r, c) => { x.fillStyle = c; x.beginPath(); x.arc(a, b, r, 0, 7); x.fill(); }, text = (x, s, y, size = 22, c = '#fff') => { x.fillStyle = c; x.font = `700 ${size}px sans-serif`; x.textAlign = 'center'; x.fillText(s, W / 2, y); };
const pay = (n) => { if (n) { addDust(n); G.store(); } };

export function hockey() {
  const me = { x: W / 2, y: H - 60, vx: 0, vy: 0 }, bot = { x: W / 2, y: 60, vx: 0, vy: 0 }, puck = { x: W / 2, y: H / 2 + 40, vx: 0, vy: 0 }, R = 24, r = 14; let a = 0, z = 0, wait = 0.6, end = 0, slow = 0;
  const serve = (d) => { Object.assign(puck, { x: W / 2, y: H / 2 + d * 50, vx: 0, vy: 0 }); wait = 0.7; }, hit = (m) => { const dx = puck.x - m.x, dy = puck.y - m.y, d = Math.hypot(dx, dy) || 1; if (d > R + r) return; const nx = dx / d, ny = dy / d; puck.x = m.x + nx * (R + r); puck.y = m.y + ny * (R + r); const v = (puck.vx - m.vx) * nx + (puck.vy - m.vy) * ny; if (v < 0) { puck.vx -= 1.8 * v * nx; puck.vy -= 1.8 * v * ny; sfx.click(); } const s = Math.hypot(puck.vx, puck.vy); if (s > 620) { puck.vx *= 620 / s; puck.vy *= 620 / s; } };
  const go = (m, tx, ty, max, dt) => { const dx = tx - m.x, dy = ty - m.y, d = Math.hypot(dx, dy), k = d ? Math.min(1, (max * dt) / d) : 0; m.vx = (dx * k) / dt; m.vy = (dy * k) / dt; m.x += dx * k; m.y += dy * k; };
  screen('Air hockey', G.isTouch ? 'Drag to move your red paddle. First to 5 wins.' : 'Move the mouse to move your red paddle. First to 5 wins.', (x, dt, at) => {
    if (dt <= 0) return; const cx = (v) => Math.max(R, Math.min(W - R, v)); go(me, cx(at.x), Math.max(H / 2 + R, Math.min(H - R, at.y)), 900, dt); const near = puck.y < H / 2 + 10; go(bot, cx(near ? puck.x + Math.sin(puck.y * 0.05) * 14 : W / 2 + (puck.x - W / 2) * 0.4), near && puck.y > bot.y ? Math.min(H / 2 - R, puck.y - 6) : 50, near ? 190 : 130, dt);
    if (wait > 0) wait -= dt; else if (!end) for (let i = 0; i < 3; i++) { puck.x += (puck.vx * dt) / 3; puck.y += (puck.vy * dt) / 3; hit(me); hit(bot); if (puck.x < r || puck.x > W - r) { puck.x = Math.max(r, Math.min(W - r, puck.x)); puck.vx *= -0.92; sfx.click(); } if (puck.y < r || puck.y > H - r) { if (Math.abs(puck.x - W / 2) < 52) { if (puck.y < r) { a++; sfx.pick(); serve(-1); } else { z++; sfx.wrong(); serve(1); } if (a === 5 || z === 5) { end = 1; if (a === 5) { sfx.win(); pay(8); } } break; } puck.y = Math.max(r, Math.min(H - r, puck.y)); puck.vy *= -0.92; sfx.click(); } }
    slow = Math.hypot(puck.vx, puck.vy) < 25 && puck.y < H / 2 + 20 ? slow + dt : 0; if (slow > 3) { slow = 0; serve(1); }
    puck.vx *= 1 - dt * 0.22; puck.vy *= 1 - dt * 0.22;
    x.fillStyle = '#e8f4ff'; x.fillRect(0, 0, W, H); x.strokeStyle = '#ff8a9a'; x.lineWidth = 3; x.beginPath(); x.moveTo(0, H / 2); x.lineTo(W, H / 2); x.stroke(); x.beginPath(); x.arc(W / 2, H / 2, 44, 0, 7); x.stroke(); x.fillStyle = '#4d9bff'; x.fillRect(W / 2 - 52, 0, 104, 7); x.fillStyle = '#ff5a6a'; x.fillRect(W / 2 - 52, H - 7, 104, 7); text(x, z, H / 2 - 14, 34, '#4d9bff60'); text(x, a, H / 2 + 38, 34, '#ff5a6a60');
    dot(x, puck.x, puck.y, r, '#241c4d'); for (const [m, c] of [[me, '#ff5a6a'], [bot, '#4d9bff']]) { dot(x, m.x, m.y, R, c); dot(x, m.x, m.y, 10, '#ffffffb0'); } if (end) { x.fillStyle = '#1a1438d0'; x.fillRect(0, H / 2 - 50, W, 100); text(x, a === 5 ? 'You win!' : 'The robot wins!', H / 2 + 2, 28); text(x, a === 5 ? '8 stardust for you' : 'Close it and try again', H / 2 + 30, 15); return 'end'; }
  });
}

export function dodger() {
  let t = 0, px = W / 2, next = 0, over = 0, got = 0; const rocks = [], gold = [];
  screen('Star Dodger', G.isTouch ? 'Drag to fly. Miss the rocks and catch the stars.' : 'Move the mouse to fly. Miss the rocks and catch the stars.', (x, dt, at) => {
    if (over) return 'end'; t += dt; px += (Math.max(14, Math.min(W - 14, at.x)) - px) * Math.min(1, dt * 14); const v = 130 + t * 5, py = H - 46; if ((next -= dt) < 0) { next = Math.max(0.17, 0.55 - t * 0.008); (Math.random() < 0.18 ? gold : rocks).push({ x: 15 + Math.random() * (W - 30), y: -20, r: 9 + Math.random() * 13, a: Math.random() * 6 }); }
    x.fillStyle = '#0c0a24'; x.fillRect(0, 0, W, H); for (let i = 0; i < 40; i++) dot(x, (i * 83) % W, (i * 57 + t * v * (0.3 + (i % 3) * 0.2)) % H, 1, '#ffffff80');
    for (const l of [rocks, gold]) for (let i = l.length; i--;) { const q = l[i]; q.y += v * dt * (l === gold ? 0.8 : 1); const d = Math.hypot(q.x - px, q.y - py); if (l === gold) { dot(x, q.x, q.y, 9, '#ffe06a'); dot(x, q.x, q.y, 4, '#fff'); if (d < 26) { got++; l.splice(i, 1); sfx.pick(); continue; } } else { dot(x, q.x, q.y, q.r, '#8a7aa8'); dot(x, q.x - q.r * 0.3, q.y - q.r * 0.2, q.r * 0.3, '#6a5a88'); if (d < q.r + 9) over = 1; } if (q.y > H + 30) l.splice(i, 1); }
    x.fillStyle = '#ff6f52'; x.beginPath(); x.moveTo(px, py - 18); x.lineTo(px + 14, py + 12); x.lineTo(px, py + 5); x.lineTo(px - 14, py + 12); x.fill(); dot(x, px, py - 3, 4, '#cfeaff'); const s = Math.floor(t) + got * 5; text(x, s, 30, 22);
    if (over) { const best = s > (G.save.best.dodger || 0), dust = Math.min(12, Math.floor(s / 10)); if (best) G.save.best.dodger = s; pay(dust); G.store(); sfx.crack(); x.fillStyle = '#1a1438d0'; x.fillRect(0, H / 2 - 50, W, 100); text(x, `${s} points`, H / 2 + 2, 28); text(x, `${best ? 'A new best!' : `Best: ${G.save.best.dodger}`}${dust ? `  +${dust} stardust` : ''}`, H / 2 + 30, 15); return 'end'; }
  });
}
export const debug = () => run;
