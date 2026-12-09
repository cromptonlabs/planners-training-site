// Install as an app: registers the service worker and shows an "Install app" button when the browser offers it.
(function () {
  'use strict';
  if ('serviceWorker' in navigator && location.protocol === 'https:') {
    window.addEventListener('load', () => navigator.serviceWorker.register('sw.js').catch(err => console.warn('App install not available:', err)));
  }
  let deferred = null;
  function button() {
    let b = document.getElementById('install-app-btn');
    if (b) return b;
    const nav = document.getElementById('nav-links');
    if (!nav) return null;
    b = document.createElement('button');
    b.id = 'install-app-btn';
    b.type = 'button';
    b.className = 'hidden w-full mt-2 px-3 py-2 rounded-lg bg-teal-700 hover:bg-teal-600 text-white text-xs font-bold';
    b.textContent = '📱 Install as an app';
    b.addEventListener('click', async () => {
      if (!deferred) return;
      deferred.prompt();
      await deferred.userChoice.catch(() => {});
      deferred = null;
      b.classList.add('hidden');
    });
    nav.appendChild(b);
    return b;
  }
  window.addEventListener('beforeinstallprompt', e => {
    e.preventDefault();
    deferred = e;
    const b = button();
    if (b) b.classList.remove('hidden');
  });
  window.addEventListener('appinstalled', () => { const b = document.getElementById('install-app-btn'); if (b) b.classList.add('hidden'); });
})();
