// "Get the app": lets the web page be installed on phones and computers. Only the hosted copy turns this on.
export function setupInstall({ button, howTo, canReload, toast }) {
  if (!document.querySelector('link[rel=manifest]') || !('serviceWorker' in navigator)) return;
  const installed = matchMedia('(display-mode: standalone), (display-mode: fullscreen)').matches || navigator.standalone;
  let ask = null; button.hidden = !!installed;
  addEventListener('beforeinstallprompt', (e) => { e.preventDefault(); ask = e; });
  addEventListener('appinstalled', () => { button.hidden = true; toast('Installed! Look for Starship Crew with your other apps.'); });
  button.onclick = async () => {
    if (ask) { const a = ask; ask = null; a.prompt(); await a.userChoice.catch(() => {}); return; }
    const ua = navigator.userAgent, ios = /iPhone|iPad|iPod/.test(ua) || (/Mac/.test(ua) && navigator.maxTouchPoints > 1);
    howTo(ios ? ['Open this page in Safari.', 'Tap the Share button.', 'Tap Add to Home Screen, then Add.']
      : /Android/.test(ua) ? ['Open this page in Chrome.', 'Tap the menu with three dots.', 'Tap Add to Home screen, then Install.']
        : ['Open this page in Chrome or Edge.', 'Click the install icon at the right end of the address bar.', 'Click Install.']);
  };
  const had = !!navigator.serviceWorker.controller;
  navigator.serviceWorker.register('sw.js').then((r) => { document.addEventListener('visibilitychange', () => { if (!document.hidden) r.update().catch(() => {}); }); }).catch(() => {});
  navigator.serviceWorker.addEventListener('controllerchange', () => { if (!had) return; if (canReload()) location.reload(); else toast('A new version is ready. It opens next time you start the game.'); });
}
