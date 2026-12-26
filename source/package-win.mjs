// Makes the Windows app in dist/. Set ELECTRON_ZIPS to a folder of already downloaded Electron zips to work offline.
import { packager } from '@electron/packager';
import { readdirSync, rmSync } from 'node:fs';
import { join } from 'node:path';
const [platform = 'win32'] = process.argv.slice(2);
const [out] = await packager({
  dir: '.', out: 'dist', platform, arch: 'x64', overwrite: true, asar: true, prune: true, icon: 'app/icon',
  executableName: 'Starship Crew', name: 'Starship Crew', ignore: [/^\/src/, /^\/dist/, /^\/package-win\.mjs/, /^\/\.git/, /^\/README/],
  ...(process.env.ELECTRON_ZIPS ? { electronZipDir: process.env.ELECTRON_ZIPS } : {}),
});
for (const f of readdirSync(join(out, 'locales'))) if (f !== 'en-US.pak') rmSync(join(out, 'locales', f));
console.log(out);
