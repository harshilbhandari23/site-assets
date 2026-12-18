// Service worker: lets the tour run with no internet after it has been opened once.
//  - app files (html/js/css/library) are cached on install and refreshed whenever the device is online
//  - the 360° photos are saved in the background when the page asks (headsets and installed apps)
//  - controller models fetched from the CDN are remembered the first time they load
const VERSION = 'v16';
const CORE = `dau-core-${VERSION}`;
const PANOS = 'dau-panos-v5';          // new photos: bump this so devices re-download them (old copies are removed on activate)
const RUNTIME = 'dau-runtime-v1';
const BASE = new URL('./', self.location).pathname;   // the folder the tour is served from
// The GitHub Pages copy now forwards visitors to dau-campus-tour.harshilbhandari.com, so there this worker
// removes its saved files and itself instead of caching the tour.
const RETIRED = /^(www\.)?harshilbhandari\.com$|\.github\.io$/.test(self.location.hostname);

const CORE_FILES = [
  './', 'manifest.webmanifest',               // paths are relative to this file, so the tour works in a sub-folder
  'css/glass.css',
  'js/main.js', 'js/viewer.js', 'js/xr.js', 'js/editor.js', 'js/store.js', 'js/defaults.js', 'js/util.js', 'js/level.js',
  'assets/campus-map.jpg', 'assets/dau-logo.png', 'assets/icons/icon-192.png', 'assets/icons/icon-512.png', 'assets/icons/maskable-512.png',
  'vendor/three/three.module.min.js',
  'vendor/three/addons/webxr/XRControllerModelFactory.js', 'vendor/three/addons/webxr/XRHandModelFactory.js',
  'vendor/three/addons/webxr/XRHandPrimitiveModel.js', 'vendor/three/addons/webxr/XRHandMeshModel.js',
  'vendor/three/addons/loaders/GLTFLoader.js', 'vendor/three/addons/utils/BufferGeometryUtils.js',
  'vendor/three/addons/libs/motion-controllers.module.js',
];

self.addEventListener('install', (e) => {
  if (RETIRED) { e.waitUntil(self.skipWaiting()); return; }
  e.waitUntil((async () => {
    const cache = await caches.open(CORE);
    await cache.addAll(CORE_FILES.map((u) => new Request(u, { cache: 'reload' })));
    await self.skipWaiting();
  })());
});

self.addEventListener('activate', (e) => {
  if (RETIRED) {
    e.waitUntil((async () => {
      for (const k of await caches.keys()) if (k.startsWith('dau-')) await caches.delete(k);
      await self.registration.unregister();
    })());
    return;
  }
  e.waitUntil((async () => {
    for (const k of await caches.keys()) if ((k.startsWith('dau-core-') && k !== CORE) || (k.startsWith('dau-panos-') && k !== PANOS)) await caches.delete(k);
    await self.clients.claim();
  })());
});

const timeout = (ms) => new Promise((_, rej) => setTimeout(() => rej(new Error('timeout')), ms));

// A browser refuses a page answer that arrived through a redirect (the visit dies with ERR_FAILED),
// so hand back a plain copy of it.
async function unredirected(res) {
  if (!res.redirected) return res;
  return new Response(await res.blob(), { status: res.status, statusText: res.statusText, headers: res.headers });
}

// network first (so updates arrive when online), cache when the network is down or too slow
async function networkFirst(req, cacheName, ms = 4000) {
  const cache = await caches.open(cacheName);
  try {
    const res = await Promise.race([fetch(req), timeout(ms)]);
    if (res && res.ok) cache.put(req, res.clone());
    return res;
  } catch (err) {
    const hit = await cache.match(req, { ignoreSearch: true });
    if (hit) return hit;
    throw err;
  }
}

async function cacheFirst(req, cacheName) {
  const cache = await caches.open(cacheName);
  const hit = await cache.match(req, { ignoreSearch: true });
  if (hit) return hit;
  const res = await fetch(req);
  if (res && res.ok) cache.put(req, res.clone());
  return res;
}

self.addEventListener('fetch', (e) => {
  const req = e.request;
  if (RETIRED || req.method !== 'GET') return;
  const url = new URL(req.url);

  if (url.origin === location.origin) {
    if (url.pathname.startsWith(BASE + 'panos/')) { e.respondWith(cacheFirst(req, PANOS)); return; }
    if (req.mode === 'navigate') {
      e.respondWith(networkFirst(new Request(BASE), CORE).then(unredirected));   // any page address opens the app shell
      return;
    }
    e.respondWith(networkFirst(req, CORE));
    return;
  }
  // controller models from the WebXR input-profiles CDN: remember after first load
  if (url.hostname === 'cdn.jsdelivr.net' && url.pathname.includes('/@webxr-input-profiles/')) {
    e.respondWith(cacheFirst(req, RUNTIME));
  }
});

// The page asks us to save the photos; we report progress back.
self.addEventListener('message', (e) => {
  const msg = e.data || {};
  if (RETIRED || msg.type !== 'cache-panos') return;
  e.waitUntil((async () => {
    const cache = await caches.open(PANOS);
    const urls = msg.urls || [];
    let done = 0;
    const broadcast = async (m) => { for (const c of await self.clients.matchAll()) c.postMessage(m); };
    const need = [];
    for (const u of urls) if (!(await cache.match(u, { ignoreSearch: true }))) need.push(u); else done++;
    if (!need.length) { await broadcast({ type: 'offline-ready', total: urls.length, fresh: false }); return; }
    await broadcast({ type: 'offline-start', total: urls.length, done });
    for (const u of need) {
      try {
        const res = await fetch(u, { cache: 'no-cache' });
        if (res.ok) { await cache.put(u, res); done++; }
      } catch (err) { /* offline or missing: try again next visit */ }
      await broadcast({ type: 'offline-progress', done, total: urls.length });
    }
    await broadcast({ type: done >= urls.length ? 'offline-ready' : 'offline-partial', total: urls.length, done, fresh: true });
  })());
});
