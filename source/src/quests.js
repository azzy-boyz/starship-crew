// The main quests, one for each world. Each one has its own story and its own things to do.
export { verdant } from './tale-verdant.js';
export { cinder } from './tale-cinder.js';
export { frost } from './tale-frost.js';
export { echo } from './tale-echo.js';
export { ghost } from './tale-ghost.js';
import { PARTS as v } from './tale-verdant.js';
import { PARTS as c } from './tale-cinder.js';
import { PARTS as f } from './tale-frost.js';
import { PARTS as e } from './tale-echo.js';
import { PARTS as g } from './tale-ghost.js';
// for the quest log: world, name of the quest, its parts
export const TALES = [['verdant', 'The Little Giant', v], ['cinder', 'The Last Shift', c], ['frost', 'Who Stole the Light?', f], ['echo', 'Your Echo', e], ['ghost', 'The Good Night Bell', g]];
