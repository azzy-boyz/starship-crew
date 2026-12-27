// Keeps the game on the device so it opens with no internet, and swaps in new versions
const V = '1.3.1-259033c1', C = 'starship-' + V;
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
