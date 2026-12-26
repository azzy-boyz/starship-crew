// The quests: who to talk to, what to do, and what happens. One function for each world.
// Each gets the game (G), the world it plays on (V) and T(), which adds something you can press E on.
import * as THREE from 'three';
import { others, nearby } from './crew.js';
import { sendCrew } from './net.js';
import { GROUND } from './land.js';
import * as audio from './audio.js';
const { sfx } = audio;
const count = (G, k, n) => { let c = 0; for (let i = 0; i < n; i++) if (G.has(k + i)) c++; return c; };
const lit = (V) => (n) => { const p = V.pillars.find((q) => q.n === n); if (p) { p.lit = 1; audio.note(V.NOTES[n][0]); } };

export function verdant(G, V, T) {
  const { has } = G, light = lit(V), seeds = () => count(G, 'v.g', 5), stones = () => count(G, 'v.s', 3), walkAt = () => { for (let i = 6; i > 0; i--) if (has('v.w' + i)) return i; return 0; };
  function wake(i) { G.setFlag('v.s' + i); sfx.wake(); G.toast(stones() === 3 ? 'All three stones are singing! Go to the Heart Tree.' : `The stone sings! ${stones()} of 3 are awake.`); }
  function bloom() { sfx.wake(); setTimeout(sfx.wake, 900); G.S.shake = 0.5; }
  function moss() {
    const d = has('v.talk'), n = stones(), first = !d; G.setFlag('v.talk'); sfx.beep();
    G.log('Moss, the gardener', has('v.done') ? ['Listen to that! The whole hollow is humming again.', has('v.box') ? 'You opened a black crate? With a map in it? I think I drew that map. I do not remember why.' : 'If a purple tree looks at you, look away for a moment. It is shy, and it wants to show you something.']
      : has('v.heart') ? ['You woke the Heart Tree! That Star Seed is a present. Plant it in your ship\'s reactor and it will help you fly further.', 'And do not mind the purple tree. It only moves when you are not looking.']
        : n === 3 ? ['All three stones are singing. The Heart Tree is the giant one in the middle. Go and wake it!']
          : first ? ['Oh! Visitors! I am Moss. I have looked after this jungle for four hundred years.', 'The Heart Tree is falling asleep, because its three singing stones have gone quiet. Can you wake them?', 'One is up on the cliffs. The blue mushrooms are very bouncy. One is in the lagoon, and it is hungry for glow seeds. One is in the old ruins, and it wants to hear its song.', 'Follow the beams of light. And do not mind the trees. They only move when you are not looking.']
            : [`${n} of 3 stones are singing. Follow the blue, green and pink beams of light.`, 'Cliffs: jump on the blue mushrooms. Lagoon: collect five glow seeds. Ruins: listen to the stone, then play the pillars.', 'There is a purple tree near the Heart Tree. I never planted it.']);
  }
  T([29, GROUND + 1, -7], () => 'Talk to Moss', moss, { r: 4.2 });
  const song = [0, 1, 2, 3]; let step = 0;
  T([V.stones[0].x, V.stones[0].y + 1.7, V.stones[0].z], () => 'Wake the singing stone', () => wake(0), { r: 3.2, when: () => has('v.talk') && !has('v.s0') });
  T([V.stones[1].x, V.stones[1].y + 1.7, V.stones[1].z], () => (seeds() < 5 ? `The stone is hungry for light (${seeds()} of 5 glow seeds)` : 'Feed the stone the glow seeds'), () => (seeds() < 5 ? G.toast('It needs five glow seeds. They float around the edge of the lagoon.') : wake(1)), { r: 3.2, when: () => has('v.talk') && !has('v.s1') });
  T([V.stones[2].x, V.stones[2].y + 1.7, V.stones[2].z], () => 'Listen to the stone', () => { step = 0; G.toast('It hums four slow notes. Play them back on the four pillars.'); song.forEach((n, i) => setTimeout(() => light(n), 400 + i * 750)); }, { r: 3, when: () => has('v.talk') && !has('v.s2') });
  for (const p of V.pillars) T([p.x, GROUND + 4.2, p.z], () => 'Play this pillar', () => {
    light(p.n); sendCrew({ t: 'note', n: p.n }); if (p.n === song[step]) { if (++step === 4) { step = 0; setTimeout(() => wake(2), 500); } } else { step = p.n === song[0] ? 1 : 0; setTimeout(() => { sfx.wrong(); G.toast('That was not the song. Listen to the stone again.'); }, 350); }
  }, { r: 3, when: () => has('v.talk') && !has('v.s2') });
  T([V.HEART[0] - 5.4, V.hy + 2, V.HEART[1]], () => (stones() < 3 ? 'Touch the Heart Tree' : 'Wake the Heart Tree'), () => {
    if (stones() < 3) return G.toast('It is cold and very quiet. Three stones should be singing.'); G.setFlag('v.heart'); bloom(); G.toast('The Heart Tree wakes! A Star Seed drops into your hands.');
  }, { r: 4.2, when: () => !has('v.heart') });
  T([V.GROVE[0], V.gy + 1.4, V.GROVE[1]], () => 'Read the pod log', () => { const first = !has('v.key'); G.setFlag('v.key'); sfx.odd(); G.log('Escape pod 3', ['We got away before the jump. The jungle is kind. A tree brought us water.', 'The paint on this pod says it belongs to our ship. I counted the pods before we left, and pod 3 was still on board. It had never been launched.', 'If you find this, we have not left yet. Please take the key. It opens the black crate. Do not open it alone.', ...(first ? ['You take a strange key. It is humming four slow notes.'] : [])]); }, { r: 3.6 });
  const seen = { was: false, away: 0 }, to = new THREE.Vector3();
  return {
    enter() { V.placeWalker(walkAt()); }, note: light,
    goal() {
      if (has('v.done')) return has('v.box') ? 'You found a piece of the map here. Use the star map to fly on.' : has('v.key') ? 'The strange key fits the black crate in the Cargo Bay.' : 'Verdant Hollow is awake. But a purple tree still moves when nobody is looking.';
      if (has('v.heart')) return 'Plant the Star Seed in the reactor, in the Engine Room.';
      if (!G.S.out) return 'You have landed! Go outside through the Airlock.';
      if (!has('v.talk')) return 'Talk to Moss, the gardener robot by the orange tent.';
      if (stones() === 3) return 'Wake the Heart Tree. Follow the golden beam.';
      const g = seeds(); return `Wake the singing stones (${stones()} of 3). Follow the beams of light.${g && !has('v.s1') ? ` Glow seeds: ${g} of 5.` : ''}`;
    },
    heard(k, name) {
      if (/^v\.g/.test(k)) { sfx.pick(); G.toast(`${name} found a glow seed (${seeds()} of 5)`); } else if (/^v\.s/.test(k)) { sfx.wake(); G.toast(`${name} woke a singing stone! ${stones()} of 3`); }
      else if (k === 'v.heart') { bloom(); G.toast(`${name} woke the Heart Tree!`); } else if (k === 'v.done') { sfx.power(); G.toast(`${name} planted the Star Seed!`); } else if (/^v\.w/.test(k)) { V.placeWalker(walkAt()); sfx.creak(); } else if (k === 'v.box') { sfx.odd(); G.toast(`${name} opened the black crate!`); }
    },
    tick(dt, T, eye, dir) {
      const { P } = G;
      if (has('v.talk')) V.seeds.forEach((s, i) => { if (!has('v.g' + i) && Math.hypot(s.x - P.pos.x, s.z - P.pos.z) < 1.7 && Math.abs(s.y - P.pos.y) < 2.6) { G.setFlag('v.g' + i); sfx.pick(); G.toast(`Glow seed ${seeds()} of 5`); G.objective(); } });
      const i = walkAt(); if (i < 6) {                 // the purple tree moves on once it has been seen and everyone has looked away
        const w = V.walker.position; to.set(w.x, w.y + 2, w.z).sub(eye); const d = to.length(), view = d < 34 && to.dot(dir) / d > 0.5; if (view) { seen.was = true; seen.away = 0; }
        const watched = [...others.values()].some((o) => { if (!(o.flags & 4) || !nearby(o)) return false; const x = w.x - o.pos.x, z = w.z - o.pos.z, q = Math.hypot(x, z), a = o.av.group.rotation.y; return q < 34 && (-Math.sin(a) * x - Math.cos(a) * z) / q > 0.5; });
        if (!view && seen.was && d < 42 && !watched) { if ((seen.away += dt) > 0.6) { seen.was = false; seen.away = 0; G.setFlag('v.w' + (i + 1)); V.placeWalker(i + 1); sfx.creak(); if (!i) G.toast('Something creaked behind you.'); } } else if (watched) seen.away = 0;
      }
    },
  };
}

export function cinder(G, V, T) {
  const { has, toast } = G, valves = () => count(G, 'c.v', 3), dark = () => count(G, 'c.l', 4), NAMES = ['Lake of Fire', 'Steam Mesa', 'Stamper Mine'];
  T([V.rivet.x, V.rivet.y + 1, V.rivet.z], () => 'Talk to Rivet', () => {
    const first = !has('c.talk'), n = valves(); G.setFlag('c.talk'); sfx.beep();
    G.log('Rivet, the foreman', has('c.done') ? ['Quiet at last. Two hundred years, and I can finally hear the lava.', has('c.map') ? 'You found the room behind the lamps? Then you know more than I do. The person who built it wore a helmet like yours.' : 'Please leave the four mine lamps on. When it is dark, the wall by the south-east hills looks back at me.']
      : has('c.heart') ? ['You stopped it! And you have the Ember Core. Put it in your ship\'s reactor. It burns hot enough to melt a path through the ice at Frostfall.', 'Oh, and please leave the four mine lamps on. The wall looks back when it is dark.']
        : n === 3 ? ['All the coolant is flowing, so the bridge is up. Go to the Great Drill and press the big red button!']
          : first ? ['Visitors! Hard hats on. Oh, you have helmets. Good.', 'The Great Drill has been digging since everyone left, and nobody told it to stop. If it goes any deeper, this whole world will crack.', 'The bridge to it only rises when three coolant valves are open. One is on the island in the Lake of Fire, so ride the rafts. One is on top of Steam Mesa, so let the steam lift you. One is at the end of the Stamper Mine. Run when the stampers go up.', 'The lava will not hurt you much. It just throws you back. And leave the lamps on, please. The wall looks back when it is dark.']
            : [`${n} of 3 valves are open. Look for the beams of light.`, 'Lake of Fire: ride the rafts. Steam Mesa: stand on a vent and wait for the steam. Stamper Mine: run while the stampers are going up.', 'And leave the lamps on.']);
  }, { r: 4.2 });
  V.valves.forEach((v, i) => T([v.x, v.y + 1.8, v.z], () => 'Open the coolant valve', () => { G.setFlag('c.v' + i); sfx.air(); sfx.wake(); toast(valves() === 3 ? 'All three valves are open. The bridge to the Great Drill is rising!' : `Coolant is flowing! ${valves()} of 3 valves are open.`); }, { r: 3.4, when: () => has('c.talk') && !has('c.v' + i) }));
  T([V.DRILL[0] - 5.6, V.dy + 1.4, 0], () => 'Press the big red button', () => { G.setFlag('c.heart'); stop(); toast('The Great Drill stops. It coughs up something bright: an Ember Core!'); }, { r: 3.2, when: () => valves() === 3 && !has('c.heart') });
  V.lamps.forEach((l, i) => T([l.x, l.y + 1.5, l.z], () => 'Switch off the mine lamp', () => { G.setFlag('c.l' + i); sfx.click(); const n = dark(); if (n === 4) { sfx.odd(); toast('It is dark now. Far away, something opens its eyes.'); } else toast(`The lamp goes out. ${4 - n} still ${4 - n === 1 ? 'shines' : 'shine'}.`); }, { r: 2.9, when: () => !has('c.l' + i) }));
  T([V.VAULT[0], V.vy + 1, V.VAULT[1] + 2], () => (has('c.map') ? 'Read the note again' : 'Look at the table'), () => { const first = !has('c.map'); G.setFlag('c.map'); sfx.odd(); G.log('The dark room', ['A note, in very neat handwriting: "Day 211. We painted the wall so that only someone brave enough to turn off the lights would find this."', '"The signal is not calling to us. It is calling for the ship. It has the same four notes the engine hummed on the day it was built."', '"One of us has to forget all of this, or it will never work. We drew straws. The captain drew the short one."', ...(first ? ['Under the note is a piece of a star map, one of three.'] : [])]); }, { r: 3.4, when: () => dark() === 4 });
  const stop = () => { sfx.arrive(); setTimeout(sfx.wake, 1400); G.S.shake = 0.9; }; void NAMES; let warm = 0;
  return {
    goal() {
      if (has('c.done')) return has('c.map') ? 'Cinder Reach is safe, and you found its piece of the map.' : 'Cinder Reach is safe. But why does Rivet want the lamps left on?';
      if (has('c.heart')) return 'Put the Ember Core in the reactor, in the Engine Room.';
      if (!G.S.out) return 'You have landed! Go outside through the Airlock.';
      if (!has('c.talk')) return 'Talk to Rivet, the foreman robot by the rusty cabin.';
      return valves() === 3 ? 'Cross the bridge and stop the Great Drill.' : `Open the coolant valves (${valves()} of 3). Follow the beams of light.`;
    },
    heard(k, name) {
      if (/^c\.v/.test(k)) { sfx.air(); toast(`${name} opened a coolant valve! ${valves()} of 3`); } else if (k === 'c.heart') { stop(); toast(`${name} stopped the Great Drill!`); } else if (k === 'c.done') { sfx.power(); toast(`${name} put the Ember Core in the reactor!`); } else if (/^c\.l/.test(k)) { sfx.click(); if (dark() === 4) { sfx.odd(); toast('It is dark now. Far away, something opens its eyes.'); } } else if (k === 'c.map') { sfx.odd(); toast(`${name} found a piece of the star map!`); }
    },
    tick(dt) {
      const { P } = G; if (V.squash(P)) { sfx.land(); G.S.shake = 0.5; P.pos.set(V.MINE[0] - 20, V.my, V.MINE[1]); P.vel.set(0, 0, 0); P.yaw = -Math.PI / 2; G.blink(); toast('Squashed flat! Run when the stamper goes up.'); }
      for (const s of V.stampers) if (s.hit && Math.hypot(s.x - P.pos.x, V.MINE[1] - P.pos.z) < 22) { audio.thud(); G.S.shake = Math.max(G.S.shake, 0.12); } warm += dt;
    },
  };
}

export function frost(G, V, T) {
  const { has, toast } = G, bits = () => count(G, 'f.l', 3); let ground = true, inside = false;
  T([V.pip.x, V.pip.y + 1, V.pip.z], () => 'Talk to Pip', () => {
    const first = !has('f.talk'), n = bits(); G.setFlag('f.talk'); sfx.beep();
    G.log('Pip, the lighthouse keeper', has('f.done') ? ['The bell rings every evening now. The whole city can hear it.', has('f.map') ? 'You followed the snow people all the way? I never built them. I just thought someone was being friendly.' : 'Have you seen the snow people? I did not build them. They are all looking at something.']
      : has('f.heart') ? ['I heard the Tide Bell! Then the city is awake. Take that Frost Pearl to the star map on your ship. It can see very, very far.', 'By the way, did you build those snow people? Somebody did. They are all looking at something.']
        : has('f.gate') ? ['The gate is melting! Jump in, the air down there is fine. Find the Tide Bell and ring it.']
          : has('f.lens') ? ['The light works! Now turn the three mirrors on the ice until the light reaches the gate in the middle of the sea.', 'Each mirror sends the light the way its golden arrow points.']
            : n === 3 ? ['You have all three pieces! Take them to my lighthouse, the one with red stripes.']
              : first ? ['Oh good, warm people! I am Pip. I keep the lighthouse. Well, I did, before the lens broke.', 'There is a city under this ice. Last week its lights came on, all by themselves, but the gate is frozen shut. Only my lighthouse can melt it.', 'The lens is in three pieces. One is on the Ice Tower, so ride the wind. One is in the Mirror Maze. One is under the Thin Ice. If you jump on it enough, it will break.', 'Careful on the sea. It is slippery! And did you build those snow people?']
                : [`${n} of 3 lens pieces found. Look for the beams of light.`, 'Ice Tower: stand on the glowing rings. Mirror Maze: walk. Thin Ice: jump on the crack, again and again.']);
  }, { r: 4.2 });
  T([V.HOUSE[0], V.hy + 1.5, V.HOUSE[1] + 3], () => (bits() < 3 ? `The lens is broken (${bits()} of 3 pieces)` : 'Repair the lighthouse lens'), () => { if (bits() < 3) return toast('It needs all three pieces of the lens.'); G.setFlag('f.lens'); sfx.wake(); sfx.power(); toast('The lighthouse shines! Now turn the mirrors on the ice.'); }, { r: 4, when: () => has('f.talk') && !has('f.lens') });
  V.mirrors.forEach((m, i) => T([m.x, m.y - 0.4, m.z], () => 'Turn the mirror', () => { V.turn(i, m.k + 1); sfx.click(); sendCrew({ t: 'note', n: 100 + i * 10 + m.k }); if (V.trace() === 3) open(); }, { r: 3.2, when: () => has('f.lens') && !has('f.gate') }));
  const open = () => { G.setFlag('f.gate'); sfx.wake(); setTimeout(sfx.splash, 700); toast('The light hits the gate, and the ice melts away! Jump in.'); };
  T([V.SEA[0], V.DEEP + 1.8, V.SEA[1] + 18.4], () => 'Ring the Tide Bell', () => { const first = !has('f.heart'); G.setFlag('f.heart'); toll(); if (first) toast('The whole city hums along. A Frost Pearl floats into your hands!'); }, { r: 4 });
  T([V.SEA[0], V.DEEP + 1.8, V.SEA[1] - 12], () => 'Ride the bubble up', () => { const { P } = G; G.blink(); sfx.splash(); P.pos.set(V.SEA[0] + 6, V.ICE, V.SEA[1] - 6); P.vel.set(0, 0, 0); }, { r: 3.4 });
  T([V.BURIED[0], V.by + 0.6, V.BURIED[1]], () => (has('f.map') ? 'Read the message again' : 'Dig in the snow'), () => { const first = !has('f.map'); G.setFlag('f.map'); sfx.odd(); G.log('A message tube', ['Inside is a drawing of six people in space suits, building snow people. One of them is you.', 'On the back: "Day 210. Five of us will go ahead in pod 3 and hide the map. You will stay asleep on the ship. You will not remember us, and we are sorry."', '"The ship lost its way home the first time it jumped. It can only find it again if someone follows the song with fresh ears. Play the song at the place where the map ends."', ...(first ? ['Folded inside is a piece of a star map, one of three.'] : [])]); }, { r: 2.8 });
  const toll = () => { V.ringBell(); [196, 185, 233, 175].forEach((f, i) => setTimeout(() => audio.note(f / 2, 0.24), i * 650)); G.S.shake = 0.25; };
  return {
    note(n) { if (n >= 100) { V.turn(Math.floor((n - 100) / 10) % 3, (n - 100) % 10); sfx.click(); } },
    goal() {
      if (has('f.done')) return has('f.map') ? 'Frostfall is awake, and you found its piece of the map.' : 'Frostfall is awake. But what are the snow people looking at?';
      if (has('f.heart')) return 'Take the Frost Pearl to the star map, on the Bridge.';
      if (!G.S.out) return 'You have landed! Go outside through the Airlock.';
      if (!has('f.talk')) return 'Talk to Pip, the lighthouse keeper by the snow hut.';
      if (has('f.gate')) return 'Go down through the gate in the frozen sea and find the Tide Bell.';
      if (has('f.lens')) return 'Turn the three mirrors on the ice until the light reaches the gate.';
      return bits() === 3 ? 'Take the lens to the lighthouse with the red stripes.' : `Find the pieces of the lens (${bits()} of 3). Follow the beams of light.`;
    },
    heard(k, name) {
      if (/^f\.l\d/.test(k)) { sfx.pick(); toast(`${name} found a piece of the lens! ${bits()} of 3`); } else if (k === 'f.lens') { sfx.wake(); toast(`${name} repaired the lighthouse!`); } else if (k === 'f.gate') { sfx.wake(); toast('The gate in the frozen sea has melted!'); } else if (k === 'f.heart') { toll(); toast(`${name} rang the Tide Bell!`); } else if (k === 'f.done') { sfx.power(); toast(`${name} put the Frost Pearl in the star map!`); } else if (k === 'f.map') { sfx.odd(); toast(`${name} found a piece of the star map!`); } else if (k === 'f.ice') sfx.wake();
    },
    tick() {
      const { P } = G; if (!has('f.ice') && P.ground && !ground && P.drop < -3.4 && Math.hypot(P.pos.x - V.POND[0], P.pos.z - V.POND[1]) < 2.6) { V.stomps++; sfx.crack(); G.S.shake = 0.2; if (V.stomps > 2) { G.setFlag('f.ice'); sfx.splash(); toast('The ice breaks, and something floats up!'); } else toast(V.stomps === 1 ? 'Crack! Jump again.' : 'It is about to break!'); } ground = P.ground;
      if (has('f.talk')) V.bits.forEach((b, i) => { if (!has('f.l' + i) && (i !== 1 || has('f.ice')) && Math.hypot(b.x - P.pos.x, b.z - P.pos.z) < 1.8 && Math.abs(b.y - P.pos.y) < 3) { G.setFlag('f.l' + i); sfx.pick(); toast(bits() === 3 ? 'That is the whole lens! Take it to the lighthouse.' : `A piece of the lens! ${bits()} of 3`); } });
      const u = P.pos.y < V.ICE - 5; if (u !== inside) { inside = u; if (u) toast('There is air down here, and it is warm.'); }
    },
  };
}

export function echo(G, V, T) {
  const { has, toast } = G, light = lit(V), song = [0, 1, 2, 3]; let step = 0;
  const play = () => song.forEach((n, i) => setTimeout(() => light(n), 300 + i * 750));
  T([V.BOX[0], GROUND + 1.5, V.BOX[1]], () => (has('e.song') ? 'Listen to the music box' : 'Open the music box'), () => { step = 0; play(); if (!has('e.song')) toast('Four slow notes. The pillars are waiting for you to play them.'); }, { r: 3.4 });
  for (const p of V.pillars) T([p.x, GROUND + 2.2, p.z], () => 'Play this pillar', () => { light(p.n); sendCrew({ t: 'note', n: p.n }); if (p.n === song[step]) { if (++step === 4) { step = 0; setTimeout(() => { G.setFlag('e.song'); wake(); }, 600); } } else { step = p.n === song[0] ? 1 : 0; setTimeout(sfx.wrong, 350); } }, { r: 3, when: () => !has('e.song') });
  const wake = () => { sfx.wake(); setTimeout(sfx.wake, 800); G.S.shake = 0.4; toast('The song fills the sky. Five people made of light step out of it.'); };
  T([V.BOX[0] + 9.5, GROUND + 1.4, V.BOX[1]], () => (has('e.done') ? 'Talk to your crew' : 'Talk to the people of light'), () => {
    const first = !has('e.done');
    G.log('Your crew', first ? ['"Hello, Captain. You found all of it. We knew you would."', '"On its very first jump, the ship got lost. Every jump after that brought it back to the same empty place. So it began to sing, hoping someone would hear and lead it home."', '"We could all remember the way, so we could only ever go in circles. It needed one person who had forgotten everything, and who would come looking anyway. You chose to be that person. You switched the reactor off yourself."', '"The signal was never a warning, Captain. It was the ship, humming to you while you slept. Now it knows the way, and so do we. That ship over there is ours. We are coming home with you."'] : ['"We are right behind you, Captain. Go anywhere you like. The ship will always find its way home now."', '"And keep the golden suit. It was always yours."'],
      first ? () => { G.setFlag('e.done'); end(); } : null);
  }, { r: 5.5, when: () => has('e.song') });
  const end = () => { sfx.power(); setTimeout(sfx.wake, 1500); G.S.shake = 0.5; G.unlock(); play(); G.finale(); };
  return {
    note: light,
    goal() { if (has('e.done')) return 'The ship knows its way home. Every world is open, so go and explore.'; if (!G.S.out) return 'There is another ship outside, exactly like yours. Go out through the Airlock.'; return has('e.song') ? 'Talk to the people of light.' : 'Open the music box, then play its song on the four pillars.'; },
    heard(k, name) { if (k === 'e.song') wake(); else if (k === 'e.done') { toast(`${name} led the ship home!`); end(); } },
  };
}
