// Precache everything, serve cache-first. Bump CACHE on every change: that is
// how installed phones get updates (live on the launch after next open).
const CACHE = 'food-log-v11';
const ASSETS = [
  './', './index.html', './manifest.webmanifest', './css/app.css',
  './vendor/standalone.mjs', './vendor/zxing/share.js', './vendor/zxing/reader/index.js', './vendor/zxing/reader/zxing_reader.wasm',
  './data/common-foods.json',
  './js/app.js', './js/ui.js', './js/db.js', './js/state.js', './js/nutrients.js', './js/foods.js',
  './js/lookup.js', './js/scanner.js', './js/aiexport.js', './js/backup.js',
  './js/views/Today.js', './js/views/AddFood.js', './js/views/Scan.js', './js/views/Amount.js',
  './js/views/Label.js', './js/views/DayNutrients.js', './js/views/NutrientTable.js', './js/views/History.js', './js/views/Settings.js',
  './icons/apple-touch-icon.png', './icons/icon-192.png', './icons/icon-512.png',
];

self.addEventListener('install', (e) => {
  // cache: 'reload' skips the browser's own cache, so a new version never mixes old files in
  e.waitUntil(caches.open(CACHE).then((c) => c.addAll(ASSETS.map((u) => new Request(u, { cache: 'reload' })))).then(() => self.skipWaiting()));
});
self.addEventListener('activate', (e) => {
  // Only this app's caches: the other apps share the same github.io origin.
  e.waitUntil(caches.keys()
    .then((keys) => Promise.all(keys.filter((k) => k.startsWith('food-log-') && k !== CACHE).map((k) => caches.delete(k))))
    .then(() => self.clients.claim()));
});
self.addEventListener('fetch', (e) => {
  // Food lookups on other sites go straight to the network.
  if (e.request.method !== 'GET' || new URL(e.request.url).origin !== self.location.origin) return;
  // A miss is stored again: the sibling apps on this origin clear every cache
  // when they update, and this lets the offline copy rebuild itself.
  e.respondWith(caches.open(CACHE).then(async (c) => {
    const hit = await c.match(e.request, { ignoreSearch: true });
    if (hit) return hit;
    const res = await fetch(e.request);
    if (res.ok) e.waitUntil(c.put(e.request, res.clone()));
    return res;
  }));
});
// Asked for by the page at every launch, so a cleared cache is refilled in one go.
self.addEventListener('message', (e) => {
  if (e.data !== 'check-cache') return;
  e.waitUntil(caches.open(CACHE).then(async (c) => {
    for (const u of ASSETS) if (!(await c.match(u))) await c.add(u).catch(() => {});
  }));
});
