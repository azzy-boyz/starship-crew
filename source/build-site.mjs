// Makes site/: the installable web version, with the whole game in one page so an update can never be half old, half new.
import { buildSync } from 'esbuild';
import { createHash } from 'node:crypto';
import { cpSync, mkdirSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
const { version } = JSON.parse(readFileSync('package.json', 'utf8'));
const js = buildSync({ entryPoints: ['src/main.js'], bundle: true, minify: true, format: 'iife', target: 'es2021', write: false }).outputFiles[0].text.replace(/<\/script/gi, '<\\/script');
const head = `<script>window.installOffer={ask:null};addEventListener("beforeinstallprompt",function(e){e.preventDefault();installOffer.ask=e});</script><link rel="manifest" href="manifest.webmanifest"><link rel="apple-touch-icon" href="captain-180.png"><link rel="icon" href="captain-192.png">
<meta property="og:type" content="website"><meta property="og:title" content="Starship Crew"><meta property="og:description" content="Fly a giant spaceship with your friends and take on wild worlds. Free, on a computer or a phone."><meta property="og:url" content="https://azzy-boyz.github.io/starship-crew/"><meta property="og:image" content="https://azzy-boyz.github.io/starship-crew/share.jpg"><meta property="og:image:width" content="1200"><meta property="og:image:height" content="630"><meta name="twitter:card" content="summary_large_image">
<meta name="mobile-web-app-capable" content="yes"><meta name="apple-mobile-web-app-capable" content="yes"><meta name="apple-mobile-web-app-title" content="Starship Crew"><meta name="apple-mobile-web-app-status-bar-style" content="black-translucent"><meta name="theme-color" content="#0d0922">
<style>#hud,#touch,#menu,#pause,#panel{box-sizing:border-box;inset:env(safe-area-inset-top) env(safe-area-inset-right) env(safe-area-inset-bottom) env(safe-area-inset-left)}#menu,#pause,#panel{inset:0;padding-left:max(5vw,env(safe-area-inset-left));padding-right:max(16px,env(safe-area-inset-right));padding-bottom:max(22px,env(safe-area-inset-bottom))}</style>
</head>`;
let html = readFileSync('app/index.html', 'utf8').replace('maximum-scale=1"', 'maximum-scale=1,viewport-fit=cover"').replace('</head>', () => head).replace('url(oxanium.woff2)', `url(data:font/woff2;base64,${readFileSync('app/oxanium.woff2').toString('base64')})`).replace('<script src="game.js"></script>', () => `<script>${js}</script>`);
const V = `${version}-${createHash('sha256').update(html).digest('hex').slice(0, 8)}`;
html = html.replace('<html lang="en">', `<html lang="en" data-v="${V}">`);
rmSync('site', { recursive: true, force: true }); mkdirSync('site'); cpSync('icons', 'site', { recursive: true }); for (const f of ['cover.jpg', 'cover-tall.jpg']) cpSync(`app/${f}`, `site/${f}`);
writeFileSync('site/index.html', html); writeFileSync('site/.nojekyll', '');
const icon = (n, s, purpose) => ({ src: `captain-${n}.png`, sizes: `${s}x${s}`, type: 'image/png', purpose });
writeFileSync('site/manifest.webmanifest', JSON.stringify({ id: '/starship-crew/', name: 'Starship Crew', short_name: 'Starship', description: 'Fly a giant spaceship with your friends and take on wild worlds', start_url: './', scope: './', display: 'standalone', background_color: '#0d0922', theme_color: '#0d0922', categories: ['games'], related_applications: [{ platform: 'webapp', url: 'manifest.webmanifest', id: 'https://azzy-boyz.github.io/starship-crew/' }], icons: [icon(192, 192, 'any'), icon(512, 512, 'any'), icon('mask', 512, 'maskable')] }, null, 1));
writeFileSync('site/sw.js', `// Keeps the game on the device so it opens with no internet, and swaps in new versions
const V = '${V}', C = 'starship-' + V;
self.addEventListener('install', (e) => e.waitUntil((async () => {
  const c = await caches.open(C), page = await fetch('./', { cache: 'reload' });
  // GitHub can serve the old page for a few minutes after an update. Wait for the matching one.
  if (!page.ok || !(await page.clone().text()).includes('data-v="' + V + '"')) { await caches.delete(C); throw new Error('new page not ready'); }
  await c.put('./', page);
  await c.addAll(['manifest.webmanifest', 'captain-180.png', 'captain-192.png', 'captain-512.png', 'captain-mask.png', 'cover.jpg', 'cover-tall.jpg'].map((u) => new Request(u, { cache: 'reload' })));
  await self.skipWaiting();
})()));
self.addEventListener('activate', (e) => e.waitUntil(caches.keys().then((k) => Promise.all(k.filter((n) => n.startsWith('starship-') && n !== C).map((n) => caches.delete(n)))).then(() => self.clients.claim())));
// Opening the game asks the internet for the newest page first, and uses the saved one if there is no answer in time
const newest = () => new Promise((ok, no) => { setTimeout(no, 4000); fetch('./', { cache: 'no-cache' }).then((r) => (r.ok ? ok(r) : no()), no); });
self.addEventListener('fetch', (e) => { if (e.request.method !== 'GET' || new URL(e.request.url).origin !== location.origin) return; const nav = e.request.mode === 'navigate';
  const saved = () => caches.open(C).then((c) => c.match(nav ? './' : e.request, { ignoreSearch: true })).then((r) => r || fetch(e.request)); e.respondWith(nav ? newest().catch(saved) : saved()); });
`);
console.log(V);
