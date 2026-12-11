// Bump VERSION on every push so installed copies pick up the update.
const VERSION = 'physicsbreak-v0.8.1';
const FILES = [
  './', 'index.html', 'style.css', 'manifest.webmanifest',
  'js/main.js', 'js/game.js', 'js/render.js', 'js/physics.js', 'js/map.js', 'js/data.js', 'js/net.js',
  'js/input.js', 'js/ring.js', 'js/hud.js', 'js/bots.js', 'js/audio.js', 'js/icons.js', 'js/campaign.js', 'js/props.js',
  'vendor/three.module.min.js', 'vendor/peerjs.min.js',
  'icons/icon-180.png', 'art/keyart.jpg',
  'art/city/f_alley.jpg', 'art/city/f_banner.jpg', 'art/city/f_door.jpg', 'art/city/f_door2.jpg', 'art/city/f_neon.jpg', 'art/city/f_shutter.jpg', 'art/city/f_sysop.jpg', 'art/city/f_windows.jpg', 'art/city/g1.jpg', 'art/city/g2.jpg', 'art/city/g3.jpg', 'art/city/n_arrow.png', 'art/city/n_cube.png', 'art/city/n_cyan.png', 'art/city/n_pink.png', 'art/city/n_tri.png', 'art/city/p_ac.png', 'art/city/p_barrel_b.png', 'art/city/p_barrel_r.png', 'art/city/p_barrier.png', 'art/city/p_bench.png', 'art/city/p_bollard_b.png', 'art/city/p_bollard_r.png', 'art/city/p_cone.png', 'art/city/p_crate.png', 'art/city/p_dumpster.png', 'art/city/p_hydrant.png', 'art/city/p_trash.png', 'art/city/p_wetsign.png', 'art/city/s_arrow.jpg', 'art/city/s_chev.jpg', 'art/city/s_cross.jpg', 'art/city/s_curb.jpg', 'art/city/s_diag.jpg', 'art/city/s_grille.jpg', 'art/city/s_hazard.jpg', 'art/city/s_hazroad.jpg', 'art/city/s_lanes.jpg', 'art/city/s_manhole.jpg', 'art/city/s_moss.jpg', 'art/city/s_panel.jpg', 'art/city/s_plate.jpg', 'art/city/s_tactile.jpg', 'art/city/s_tile.jpg', 'art/city/s_vent.jpg', 'art/city/s_wet.jpg',
  'art/tex/c_dark.jpg', 'art/tex/crate_dk.jpg', 'art/tex/crate_or.jpg', 'art/tex/door_bars.jpg', 'art/tex/door_red.jpg', 'art/tex/g1.jpg', 'art/tex/g2.jpg', 'art/tex/g3.jpg', 'art/tex/g4.jpg', 'art/tex/g5.jpg', 'art/tex/g6.jpg', 'art/tex/graffiti.jpg', 'art/tex/grate.jpg', 'art/tex/hazard.jpg', 'art/tex/light.jpg', 'art/tex/light2.jpg', 'art/tex/logo_sysop.jpg', 'art/tex/p_cyan.jpg', 'art/tex/p_light.jpg', 'art/tex/p_oct.jpg', 'art/tex/p_slot.jpg', 'art/tex/screen.jpg', 'art/tex/strip.jpg', 'art/tex/strip_y.jpg', 'art/tex/vent_strip.jpg', 'art/tex/w_cross.jpg', 'art/tex/w_hatch.jpg', 'art/tex/w_inset.jpg', 'art/tex/w_oct.jpg', 'art/tex/w_plain.jpg', 'art/tex/w_plain2.jpg', 'art/tex/w_quad.jpg', 'art/tex/w_slots.jpg', 'art/tex/w_stripe.jpg', 'art/tex/w_vent.jpg', 'art/tex/w_x.jpg', 'art/tex/w_yellow.jpg', 'art/tex/window.jpg', 'art/icons/ammo.png', 'art/icons/bandwidth.png', 'art/icons/health.png', 'art/icons/key.png', 'art/icons/shield.png', 'icons/icon-192.png', 'icons/icon-512.png',
];
self.addEventListener('install', e => {
  // cache: 'reload' skips the browser's own cache (GitHub Pages lets it keep files 10 minutes), so a new
  // version never stores an old copy of a file
  e.waitUntil(caches.open(VERSION).then(c => c.addAll(FILES.map(f => new Request(f, { cache: 'reload' })))).then(() => self.skipWaiting()));
});
self.addEventListener('activate', e => {
  e.waitUntil(caches.keys().then(keys => Promise.all(keys.filter(k => k !== VERSION).map(k => caches.delete(k)))).then(() => self.clients.claim()));
});
self.addEventListener('fetch', e => {
  const url = new URL(e.request.url);
  if (e.request.method !== 'GET' || url.origin !== location.origin) return;
  e.respondWith(caches.match(e.request, { ignoreSearch: true }).then(r => r || fetch(e.request)));
});
