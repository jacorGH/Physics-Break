// Bump VERSION on every push so installed copies pick up the update.
const VERSION = 'physicsbreak-v0.4.0';
const FILES = [
  './', 'index.html', 'style.css', 'manifest.webmanifest',
  'js/main.js', 'js/game.js', 'js/render.js', 'js/physics.js', 'js/map.js', 'js/data.js', 'js/net.js',
  'js/input.js', 'js/ring.js', 'js/hud.js', 'js/bots.js', 'js/audio.js', 'js/icons.js', 'js/campaign.js',
  'vendor/three.module.min.js', 'vendor/peerjs.min.js',
  'icons/icon-180.png', 'art/keyart.jpg', 'icons/icon-192.png', 'icons/icon-512.png',
];
self.addEventListener('install', e => {
  e.waitUntil(caches.open(VERSION).then(c => c.addAll(FILES)).then(() => self.skipWaiting()));
});
self.addEventListener('activate', e => {
  e.waitUntil(caches.keys().then(keys => Promise.all(keys.filter(k => k !== VERSION).map(k => caches.delete(k)))).then(() => self.clients.claim()));
});
self.addEventListener('fetch', e => {
  const url = new URL(e.request.url);
  if (e.request.method !== 'GET' || url.origin !== location.origin) return;
  e.respondWith(caches.match(e.request, { ignoreSearch: true }).then(r => r || fetch(e.request)));
});
