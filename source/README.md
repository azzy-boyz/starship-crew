# Starship Crew

A 3D spaceship exploration game for computers and phones, built with Three.js.

- `npm install`, then `npm run build` makes `app/game.js`. Open `app/index.html` to play.
- `npm run package:win` makes the Windows app in `dist/`.
- `src/net.js` lets friends play together. There is no server to run: free public message servers introduce players, then their games connect directly. `src/config.js` lists them.
- `src/ship.js` has the rooms and furniture, `src/kit.js` builds and lights them, `src/main.js` has the player, quests and controls, `src/space.js` has the planets and the outside of the ship.
