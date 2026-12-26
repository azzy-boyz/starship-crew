// "Get the app": lets the web page be installed on phones and computers. Only the hosted copy turns this on.
export function setupInstall({ button, howTo, canReload, toast }) {
  if (!document.querySelector('link[rel=manifest]') || !('serviceWorker' in navigator)) return;
  const installed = matchMedia('(display-mode: standalone), (display-mode: fullscreen)').matches || navigator.standalone;
  // The browser may offer the install before the game has loaded, so the page itself listens for it from the very start.
  const hold = (window.installOffer ||= { ask: null }); button.hidden = !!installed; let busy = false, tried = false;
  addEventListener('beforeinstallprompt', (e) => { e.preventDefault(); hold.ask = e; });
  const done = () => { button.hidden = true; toast('Installed! Look for Starship Crew with your other apps.'); };
  addEventListener('appinstalled', done);
  const have = async () => { try { return (await navigator.getInstalledRelatedApps()).length > 0; } catch { return false; } };
  const offer = async () => { const a = hold.ask; hold.ask = null; await a.prompt(); await a.userChoice.catch(() => {}); };
  button.onclick = async () => {
    if (busy) return; busy = true;
    try {
      if (hold.ask) return await offer();
      if (await Promise.race([have(), new Promise((r) => setTimeout(r, 800))])) return howTo(already(), true);
      if (navigator.install && !tried && !IOS) { tried = true; setTimeout(() => { busy = false; }, 2500); try { await navigator.install(); return; } catch (e) { if (e.name === 'AbortError') return; } }
      for (let i = 0; i < 10 && !hold.ask && !IOS; i++) await new Promise((r) => setTimeout(r, 100));       // it may be just about to offer
      if (hold.ask) return await offer();
      howTo(steps());
    } catch { howTo(steps()); } finally { busy = false; }
  };
  const tag = document.getElementById('ver'); if (tag) tag.textContent = `Version ${document.documentElement.dataset.v.split('-')[0]}`;
  const had = !!navigator.serviceWorker.controller;
  navigator.serviceWorker.register('sw.js').then((r) => { const look = () => { if (!document.hidden) r.update().catch(() => {}); }; look(); setInterval(look, 300000); document.addEventListener('visibilitychange', look); }).catch(() => {});
  navigator.serviceWorker.addEventListener('controllerchange', () => { if (!had || navigator.serviceWorker.controller === null) return; const now = document.documentElement.dataset.v; fetch('./', { cache: 'no-cache' }).then((r) => r.text()).then((t) => { if (t.includes(`data-v="${now}"`)) return; if (canReload()) location.reload(); else toast('A new version is ready. It opens next time you start the game.'); }).catch(() => {}); });
}

const UA = navigator.userAgent, ANDROID = /Android/.test(UA), IOS = /iPhone|iPad|iPod/.test(UA) || (/Mac/.test(UA) && navigator.maxTouchPoints > 1);
const already = () => (ANDROID ? ['Starship Crew is already on this phone.', 'Look for the Starship icon with your other apps.'] : ['Starship Crew is already installed on this computer.', 'Search for Starship Crew where you find your other apps, such as the Start menu.', 'You can also open it from the icon at the right end of the address bar.']);
// Steps for the browser the player is really using.
function steps() {
  if (/Electron|Claude\/|GSA\/|FBAN|FBAV|Instagram|Snapchat|TikTok|musical_ly|; wv\)/.test(UA)) return ['This page is open inside another app, and that app cannot install games.', `Copy this address: ${location.host + location.pathname}`, IOS ? 'Open it in Safari, then press Get the app again.' : ANDROID ? 'Open it in the Chrome app, then press Get the app again.' : 'Open it in a normal Chrome or Edge window, then press Get the app again.'];
  if (IOS) return ['Tap the Share button, the square with an arrow pointing up. If you cannot see it, tap the three dots first.', 'Scroll down and tap Add to Home Screen.', 'Tap Add.'];
  if (/Firefox\//.test(UA) && !ANDROID) return ['Firefox cannot install this game.', 'Open this page in Chrome or Edge, then press Get the app again.'];
  if (ANDROID) return [/SamsungBrowser/.test(UA) ? 'Tap the menu with three lines.' : 'Tap the menu with three dots.', 'Tap Add to Home screen, or Install app.', 'Tap Install.', 'If you only see Open, you already have the app. Look for it with your other apps.'];
  if (/Edg\//.test(UA)) return ['Click the three dots at the top right of Edge.', 'Choose More tools, then Apps, then Install this site as an app.', 'Click Install.', 'If it is not in the list, you may already have the app. Search for Starship Crew in the Start menu.'];
  if (/Chrome\//.test(UA)) return ['Click the three dots at the top right of Chrome.', 'Choose Cast, save, and share, then Install page as app.', 'Click Install.', 'If you see Open in Starship Crew instead, you already have the app. Click that. Incognito and guest windows cannot install apps.'];
  if (/Macintosh.*Safari/.test(UA)) return ['Open the File menu at the top of the screen.', 'Choose Add to Dock, then click Add.'];
  return ['This browser cannot install the game.', 'Open this page in Chrome or Edge, then press Get the app again.'];
}
