# Starship Crew

A 3D spaceship exploration game for computers and phones, built with Three.js.

- `npm install`, then `npm run build` makes `app/game.js`. Open `app/index.html` to play.
- `npm run package:win` makes the Windows app in `dist/`.
- `server/worker.js` is the live server for playing with friends. It runs on Cloudflare, which deploys it from `wrangler.jsonc` in the top folder. `src/config.js` holds its address.
- `src/ship.js` has the rooms and furniture, `src/kit.js` builds and lights them, `src/main.js` has the player, quests and controls, `src/space.js` has the planets and the outside of the ship.
