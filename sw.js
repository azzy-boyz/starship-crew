// Keeps the game on the device so it opens with no internet, and swaps in new versions
const V = '0.3.0-1dde2748', C = 'starship-' + V;
self.addEventListener('install', (e) => e.waitUntil((async () => {
  const c = await caches.open(C), page = await fetch('./', { cache: 'reload' });
  // GitHub can serve the old page for a few minutes after an update. Wait for the matching one.
  if (!page.ok || !(await page.clone().text()).includes('data-v="' + V + '"')) { await caches.delete(C); throw new Error('new page not ready'); }
  await c.put('./', page);
  await c.addAll(['manifest.webmanifest', 'icon-180.png', 'icon-192.png', 'icon-512.png', 'icon-mask.png'].map((u) => new Request(u, { cache: 'reload' })));
  await self.skipWaiting();
})()));
self.addEventListener('activate', (e) => e.waitUntil(caches.keys().then((k) => Promise.all(k.filter((n) => n.startsWith('starship-') && n !== C).map((n) => caches.delete(n)))).then(() => self.clients.claim())));
self.addEventListener('fetch', (e) => { if (e.request.method === 'GET' && new URL(e.request.url).origin === location.origin) e.respondWith(caches.open(C).then(async (c) => (await c.match(e.request.mode === 'navigate' ? './' : e.request, { ignoreSearch: true })) || fetch(e.request))); });
