// Your Echo, the quest at the Unknown Signal. Work together with a copy of yourself, outrun your own footsteps, and climb a
// stairway of light to the crew that is waiting for you.
import * as THREE from 'three';
import { makeTale, wrap, burst } from './tale.js';
import { paint, cyl, box, GROUND } from './land.js';
import { shadow } from './fx.js';
import { makeAvatar } from './avatar.js';
import { others, nearby } from './crew.js';
import { hurt } from './action.js';

export const PARTS = [['e.q1', 'A voice in the box'], ['e.q2', 'In two places at once'], ['e.q3', 'Outrun yourself'], ['e.fin', 'The stairway of light']];

export function echo(G, V, T) {
  const t = makeTale(G, V, { title: 'Your Echo', parts: PARTS, rim: '#d0b8ff' }), { has, on, sfx, P, S, model, light, task, finish } = t, { toast } = G, [BX, BZ] = V.BOX, Y = GROUND;
  const spirit = (c, k = 0.75) => { const a = makeAvatar(c); a.group.traverse((o) => { if (o.isMesh) o.material = new THREE.MeshBasicMaterial({ color: new THREE.Color(c).multiplyScalar(k), transparent: true, opacity: 0.55, blending: THREE.AdditiveBlending, depthWrite: false }); }); a.group.userData.soft = true; a.group.visible = false; V.group.add(a.group); return a; };
  const song = () => [196, 185, 233, 175].forEach((f, i) => setTimeout(() => t.sound.note(f), 300 + i * 750));

  // ---- the box, and the pad next to it that makes an echo
  T([BX, Y + 1.5, BZ], () => (on('e.q1') ? 'Open the music box' : 'Listen to the music box'), () => { song(); if (!on('e.q1')) return; sfx.odd(); G.log('A voice in the box', ['Four slow notes. Then somebody clears their throat, and you hear a voice that you know very well. It is yours.', '"Hello, me. If you are hearing this, the plan worked, and you do not remember it. The crew is up there, above the other ship, but one person alone cannot open the way."', '"So do not be alone. Stand on the round pad and walk. This place will remember every step, and your echo will do it again."'], () => finish('e.q1', 'Use the round pad next to the music box to make an echo of yourself.')); }, { r: 3.4 });
  const PAD = [BX - 7, BZ]; const pad = model([paint(cyl(1.5, 1.7, 0.16, 28), '#5a5296', 1, [0, 0.08, 0])], [paint(new THREE.TorusGeometry(1.4, 0.07, 8, 36).rotateX(1.57), '#ffd890', 1.6, [0, 0.18, 0]), paint(new THREE.TorusGeometry(0.7, 0.05, 8, 28).rotateX(1.57), '#ffd890', 1.3, [0, 0.18, 0])]); pad.position.set(PAD[0], Y, PAD[1]);
  const LONG = 8, echoes = [spirit('#8fe3ff'), spirit('#ffb0e0')].map((a) => ({ a, tape: [], t: 0, on: false, x: 0, z: 0 })); let rec = null, turn = 0;
  T([PAD[0], Y + 0.9, PAD[1]], () => 'Make an echo', () => { const e = echoes[turn % need()]; turn++; e.on = false; e.a.group.visible = false; e.tape = []; rec = { e, t: 0 }; sfx.beep(); toast('Go! Walk to a glowing plate and wait there. Your echo will copy you.'); }, { r: 3, when: () => on('e.q2') && !rec });
  const need = () => (has('e.q2a') ? 2 : 1);

  // ---- the plates that all have to be pressed at the same time
  const SETS = [[[BX, BZ - 13], [BX, BZ + 13]], [[BX - 14, BZ - 13], [BX + 12, BZ - 12], [BX, BZ + 15]]], plates = [0, 1, 2].map((i) => { const c = ['#8fe3ff', '#ffb0e0', '#a8f0b8'][i], o = model([paint(box(3, 0.14, 3), '#3a3268', 1, [0, 0.07, 0])]), m = light(new THREE.BoxGeometry(2.6, 0.1, 2.6), c), b = light(new THREE.CylinderGeometry(1.2, 1.2, 9, 20, 1, true).translate(0, 4.5, 0), c, { transparent: true, opacity: 0.2, blending: THREE.AdditiveBlending, depthWrite: false, side: THREE.DoubleSide }); return { i, c, o, m, b, down: false }; });
  const setNow = () => SETS[has('e.q2a') ? 1 : 0];

  // ---- the path of stars, walked with your own echoes right behind you
  const STARS = [[BX + 2, BZ - 9], [BX + 17, BZ - 17], [BX + 20, BZ + 3], [BX + 4, BZ + 9], [BX - 13, BZ + 18], [BX - 17, BZ - 2], [BX - 4, BZ - 20], [BX + 11, BZ + 1], [BX - 9, BZ + 7]], stars = STARS.map(([x, z]) => { const m = light(new THREE.OctahedronGeometry(0.6), '#ffe6a0'); m.position.set(x, Y + 1.2, z); m.visible = false; return m; }), bars = STARS.slice(1).map(([x, z], i) => { const [a, b] = STARS[i], m = light(new THREE.BoxGeometry(0.16, 0.05, Math.hypot(x - a, z - b)), '#ffe6a0', { transparent: true, opacity: 0.8 }); m.position.set((x + a) / 2, Y + 0.06, (z + b) / 2); m.rotation.y = Math.atan2(x - a, z - b); m.visible = false; return m; });
  const hunters = ['#ff6a8a', '#c07aff'].map((c) => spirit(c, 1)); let trail = [], got = 0, clock = 0;
  const again = () => { got = 0; trail = []; clock = 0; hunters.forEach((h) => { h.group.visible = false; }); };

  // ---- the stairway, which only appears a few steps ahead of you
  const TOP = [BX + 31, 8.2], STEPS = 25, stairs = [...Array(STEPS)].map((_, i) => { const a = Math.PI + (i / (STEPS - 1)) * Math.PI * 2, r = 11 + i * 0.05, o = model([], [paint(box(2.5, 0.16, 2.5), '#e8dcff', 1.1, [0, -0.08, 0]), paint(box(2.7, 0.08, 2.7), '#b79aff', 1.5, [0, -0.14, 0])]), x = BX + Math.cos(a) * r, z = BZ + Math.sin(a) * r, y = Y + 0.5 + i * 0.68; o.position.set(x, y, z); o.rotation.y = -a; o.visible = false; const c = t.box(x, y - 0.4, z, 2.6, 0.4, 2.6); c.on = false; return { o, c, x, y, z, k: 0 }; });
  { const s = stairs[STEPS - 1]; for (let i = 1; i <= 17; i++) { const x = s.x + i * 2.5, y = s.y + (TOP[1] - s.y) * Math.min(1, i / 15); const o = model([], [paint(box(2.3, 0.16, 2.6), '#e8dcff', 1.1, [0, -0.08, 0]), paint(box(2.5, 0.08, 2.8), '#b79aff', 1.5, [0, -0.14, 0])]); o.position.set(x, y, BZ); o.visible = false; const c = t.box(x, y - 0.4, BZ, 2.5, 0.4, 2.6); c.on = false; stairs.push({ o, c, x, y, z: BZ, k: 0 }); if (x > TOP[0] - 5) break; } }
  const deck = model([], [paint(cyl(6, 6, 0.16, 40), '#d8c8ff', 0.85, [0, -0.1, 0]), paint(new THREE.TorusGeometry(6, 0.1, 8, 60).rotateX(1.57), '#ffd890', 1.6)]); deck.position.set(TOP[0], TOP[1], BZ); deck.visible = false; const deckC = t.box(TOP[0], TOP[1] - 0.4, BZ, 9.6, 0.4, 9.6); deckC.on = false; let best = -1, done = false;
  T([TOP[0] + 2.5, TOP[1] + 1.4, BZ], () => 'Talk to your crew', () => {
    G.log('Your crew', ['"Hello, Captain. You found all of it. We knew you would."', '"On its very first jump, the ship got lost. Every jump after that brought it back to the same empty place. So it began to sing, hoping someone would hear and lead it home."', '"We could all remember the way, so we could only ever go in circles. It needed one person who had forgotten everything, and who would come looking anyway. You chose to be that person. You switched the reactor off yourself."', '"The signal was never a warning, Captain. It was the ship, humming to you while you slept. Now it knows the way, and so do we. That ship over there is ours. We are coming home with you."'], () => { if (!finish('e.fin')) return; G.setFlag('e.done'); end(); });
  }, { r: 5.5, when: () => on('e.fin') && deck.visible });
  T([BX + 9.5, Y + 1.4, BZ], () => 'Talk to your crew', () => G.log('Your crew', ['"We are right behind you, Captain. Go anywhere you like. The ship will always find its way home now."', '"And keep the golden suit. It was always yours."']), { r: 5, when: () => has('e.fin') });
  const end = () => { sfx.power(); setTimeout(sfx.wake, 1500); S.shake = 0.5; G.unlock(); song(); G.finale(); };

  return {
    ...t, heard(k, name) { const r = t.heard(k, name); if (k === 'e.fin') end(); return r; },
    enter() { again(); rec = null; best = -1; done = false; echoes.forEach((e) => { e.on = false; e.a.group.visible = false; }); }, leave() { t.leave(); rec = null; again(); best = -1; },
    goal() { if (on('e.q1')) return 'Somebody left a music box on the stars. Open it.'; if (on('e.q2')) return `Press all ${setNow().length} plates at the same time. Make ${need() === 1 ? 'an echo of yourself' : 'two echoes of yourself'} at the round pad, or bring friends.`; if (on('e.q3')) return `Collect the stars in order (${got} of ${STARS.length}), and do not let your own echoes catch you.`; return has('e.fin') ? 'Your crew is home.' : 'Climb the stairway of light. The steps appear in front of you.'; },
    mark() { if (on('e.q1')) return V.BOX; if (on('e.q2')) return rec ? null : PAD; if (on('e.q3')) return STARS[got] || null; if (on('e.fin')) return best < 0 ? [stairs[0].x, stairs[0].z] : [TOP[0], BZ]; return null; },
    tick(dt, T2) {
      const n = t.now(), me = P.pos, play = S.mode === 'play'; pad.visible = n <= 1;
      // recording and playing back
      if (rec && play) { rec.t += dt; const tp = rec.e.tape; if (!tp.length || rec.t - tp[tp.length - 1][0] > 0.07) tp.push([rec.t, me.x, me.y, me.z, P.face, P.speed]); task(`Your echo is learning: ${Math.max(0, Math.ceil(LONG - rec.t))}`); if (rec.t >= LONG) { rec.e.on = true; rec.e.t = 0; rec = null; sfx.wake(); toast('Here comes your echo! It will wait on its last spot.'); task(''); } }
      for (const e of echoes) { const show = e.on && n === 1; e.a.group.visible = show; if (!show) continue; e.t += dt; if (e.t > LONG + 16) e.t = 0; let i = 0; const k = Math.min(e.t, LONG); while (i < e.tape.length - 2 && e.tape[i + 1][0] < k) i++; const a = e.tape[i], b = e.tape[i + 1] || a, f = Math.min(1, Math.max(0, (k - a[0]) / Math.max(0.01, b[0] - a[0]))), end2 = e.t > LONG; e.x = a[1] + (b[1] - a[1]) * f; e.z = a[3] + (b[3] - a[3]) * f; e.y = a[2] + (b[2] - a[2]) * f; e.a.group.position.set(e.x, e.y, e.z); e.a.group.rotation.y = a[4]; e.a.update(dt, end2 ? 0 : a[5], { air: e.y > Y + 0.15 }); shadow(e.x, Y, e.z, 0.5); }
      // plates
      const L = setNow(), step = (x, z) => Math.hypot(me.x - x, me.z - z) < 1.9 && me.y < Y + 1.5 || echoes.some((e) => e.on && Math.hypot(e.x - x, e.z - z) < 1.9) || [...others.values()].some((o) => o.init && nearby(o) && o.flags & 4 && Math.hypot(o.pos.x - x, o.pos.z - z) < 1.9); let all = n === 1;
      plates.forEach((p) => { const at = L[p.i], show = n === 1 && !!at; p.o.visible = p.m.visible = p.b.visible = show; if (!show) return; p.o.position.set(at[0], Y, at[1]); const d = step(...at); if (d !== p.down) { p.down = d; if (d) { t.sound.note([262, 330, 392][p.i], 0.18); burst(at[0], Y + 0.3, at[1], p.c, 16, { speed: 3, up: 4 }); } } p.m.position.set(at[0], Y + (d ? 0.11 : 0.19), at[1]); p.m.material.color.set(p.c).multiplyScalar(d ? 0.95 : 0.5 + Math.sin(T2 * 3 + p.i) * 0.15); p.b.position.set(at[0], Y, at[1]); p.b.material.opacity = d ? 0.26 : 0.12; if (!d) all = false; });
      if (all && !rec) { echoes.forEach((e) => { e.on = false; }); turn = 0; plates.forEach((p) => { p.down = false; }); if (!has('e.q2a')) { G.setFlag('e.q2a'); sfx.wake(); toast('It worked! Now there are three plates, so you need two echoes.'); G.objective(); } else { finish('e.q2', 'You make a great team. Now the stars are waking up...'); again(); } }
      // stars and hunters
      stars.forEach((m, i) => { m.visible = n === 2 && i <= got + 1 && i >= got; m.rotation.y = T2 * 2; m.material.color.set(i === got ? '#ffe6a0' : '#8a7aff').multiplyScalar(i === got ? 1.6 : 0.6); m.scale.setScalar(i === got ? 1.2 + Math.sin(T2 * 6) * 0.15 : 0.7); }); bars.forEach((m, i) => { m.visible = (n === 2 && i < got - 1) || n >= 3; });
      if (n === 2 && play) {
        if (got > 0) { if (P.board) { G.setBoard(false); toast('No hoverboard on the stars. Run!'); } clock += dt; const l = trail[trail.length - 1]; if (!l || clock - l[0] > 0.06) trail.push([clock, me.x, me.y, me.z, P.face, P.speed]); if (trail.length > 400) trail.splice(0, 100); }
        const q = STARS[got]; if (q && Math.hypot(me.x - q[0], me.z - q[1]) < 1.9 && me.y < Y + 3) { got++; t.sound.note(262 * 2 ** (got / 6), 0.16); burst(q[0], Y + 1.2, q[1], '#ffe6a0', 26, { speed: 5, up: 4 }); G.objective(); if (got === 1) toast('Something copies your steps. Do not let it touch you, and do not cross its path!'); if (got === 5) toast('A second echo! Keep running!'); if (got === STARS.length) { finish('e.q3', 'You are faster than yourself! A stairway of light begins to grow.'); again(); best = -1; } }
        hunters.forEach((h, j) => { const at = clock - (j ? 4.6 : 2.3), show = got > (j ? 4 : 0) && at > 0; h.group.visible = show; if (!show) return; let i = trail.length - 1; while (i > 0 && trail[i][0] > at) i--; const a = trail[i], b = trail[i + 1] || a, f = Math.min(1, (at - a[0]) / Math.max(0.01, b[0] - a[0])), x = a[1] + (b[1] - a[1]) * f, z = a[3] + (b[3] - a[3]) * f, y = a[2] + (b[2] - a[2]) * f; h.group.position.set(x, y, z); h.group.rotation.y += wrap(a[4] - h.group.rotation.y) * Math.min(1, dt * 12); h.update(dt, a[5], {}); shadow(x, Y, z, 0.5); if (Math.random() < dt * 20) burst(x, y + 0.8, z, '#ff6a8a', 1, { speed: 0.6, up: 0.6, g: 0, t: 0.6 }); if (Math.hypot(me.x - x, me.z - z) < 0.75 && Math.abs(me.y - y) < 1.4) { hurt(1, x, z); sfx.wrong(); again(); toast('Your echo caught you! Start again at the first star, and do not stand still.'); G.objective(); } });
        if (got > 0 && Math.hypot(me.x - BX, me.z - BZ) > 45) { again(); G.objective(); }
      } else hunters.forEach((h) => { h.group.visible = false; });
      // stairs
      const climb = n === 3, on2 = climb ? stairs.findIndex((s) => Math.abs(me.x - s.x) < 1.6 && Math.abs(me.z - s.z) < 1.6 && me.y > s.y - 0.3 && me.y < s.y + 2.2) : -1; if (on2 > best && P.ground) { best = on2; t.sound.note(220 * 2 ** ((best % 12) / 12) * (best > 11 ? 2 : 1), 0.1); }
      stairs.forEach((s, i) => { const want = climb && i <= best + 3 && (i >= best - 3 || done) ? 1 : 0; s.k += (want - s.k) * Math.min(1, dt * 6); s.o.visible = s.k > 0.03; s.o.scale.setScalar(Math.max(0.01, s.k)); s.c.on = s.k > 0.5; });
      const top = climb && best > stairs.length - 6; deck.visible = deckC.on = top; if (climb && best > 1 && P.ground && me.y < Y + 0.4) { const s = stairs[Math.max(0, best - 1)]; G.blink(); me.set(s.x, s.y + 0.05, s.z); P.vel.set(0, 0, 0); sfx.odd(); toast('An echo of you catches your hand and pulls you back up.'); }
      // the crew: up on the deck during the climb, and next to the music box afterwards
      V.ghosts.forEach((g, i) => { const up = climb && top, home = n > 3; g.group.visible = up || home; if (!g.group.visible) return; const o = i - 2; if (up) g.group.position.set(TOP[0] + 3.6 - Math.abs(o) * 0.6, TOP[1] + 0.1 + Math.sin(T2 + i) * 0.06, BZ + o * 1.7); else g.group.position.set(BX + 9.5 - Math.abs(o) * 0.7, Y + 0.1 + Math.sin(T2 + i) * 0.06, BZ + o * 2.4); g.group.rotation.y = Math.PI / 2; g.update(dt, 0, {}); }); if (n !== 1 || !rec) if (n !== 1) task('');
    },
  };
}
