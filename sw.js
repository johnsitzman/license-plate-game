/* The License Plate Game service worker: caches the whole app for offline use.
 * To ship an update: change VERSION (and APP_VERSION in app.js), then deploy.
 * The new worker installs in the background; the app shows an "Update" toast.
 *
 * Street map tiles (OpenFreeMap) and aerial photos (USGS) are kept in their own caches,
 * which survive app updates:
 *   ofm-saved-v1   areas the user saved in Offline Maps (never trimmed)
 *   ofm-recent-v1  map tiles seen recently (trimmed to the newest few thousand)
 *   ofm-assets-v1  map style, icons and fonts
 *   sat-recent-v1  aerial photos seen recently (trimmed) */
const VERSION = '1.7.6';
const CACHE = 'plate-spotter-' + VERSION;
const ASSETS = [
  './',
  './index.html',
  './styles.css',
  './app.js',
  './mapdata.js',
  './maplibre-gl.mjs',
  './maplibre-gl-worker.mjs',
  './maplibre-gl.css',
  './manifest.webmanifest',
  './icon.svg',
  './favicon-32.png',
  './apple-touch-icon.png',
  './icon-192.png',
  './icon-512.png',
  './icon-maskable-512.png',
];

const SAVED = 'ofm-saved-v1';
const RECENT = 'ofm-recent-v1';
const MAP_ASSETS = 'ofm-assets-v1';
const SAT = 'sat-recent-v1';
const LIMITS = { [RECENT]: 4000, [SAT]: 1500 };

// The tile address changes weekly (it includes the data version), so tiles are stored under a stable key.
const OFM_TILE = /^https:\/\/tiles\.openfreemap\.org\/planet\/[^/]+\/(\d+)\/(\d+)\/(\d+)\.pbf$/;
const tileKey = (m) => 'https://ofm.saved/tile/' + m[1] + '/' + m[2] + '/' + m[3];

self.addEventListener('install', (event) => {
  event.waitUntil(
    caches.open(CACHE).then((cache) =>
      // cache: 'reload' skips the browser's HTTP cache so we always store fresh files.
      cache.addAll(ASSETS.map((url) => new Request(url, { cache: 'reload' }))))
  );
});

self.addEventListener('activate', (event) => {
  event.waitUntil((async () => {
    const keys = await caches.keys();
    // Only old copies of the app itself are removed; map caches are kept.
    await Promise.all(keys.filter((k) => k.startsWith('plate-spotter-') && k !== CACHE).map((k) => caches.delete(k)));
    await self.clients.claim();
  })());
});

self.addEventListener('message', (event) => {
  if (event.data && event.data.type === 'SKIP_WAITING') self.skipWaiting();
});

const putCount = {};
async function putTrimmed(name, key, res) {
  const cache = await caches.open(name);
  await cache.put(key, res);
  putCount[name] = (putCount[name] || 0) + 1;
  if (putCount[name] % 200 === 0) {
    const keys = await cache.keys();
    const extra = keys.length - LIMITS[name];
    if (extra > 0) await Promise.all(keys.slice(0, extra).map((k) => cache.delete(k)));
  }
}

async function mapTile(req, m, save) {
  const key = tileKey(m);
  const saved = await (await caches.open(SAVED)).match(key);
  if (saved) return saved;
  if (!save) {
    const recent = await (await caches.open(RECENT)).match(key);
    if (recent) return recent;
  }
  const res = await fetch(req.url.split('?')[0], { mode: 'cors', credentials: 'omit' });
  if (res.ok) {
    const copy = res.clone();
    if (save) await (await caches.open(SAVED)).put(key, copy);
    else putTrimmed(RECENT, key, copy).catch(() => {});
  }
  return res;
}

async function staleWhileRevalidate(req, name) {
  const cache = await caches.open(name);
  const hit = await cache.match(req.url);
  const update = fetch(req).then((res) => {
    if (res.ok) cache.put(req.url, res.clone()).catch(() => {});
    return res;
  });
  if (hit) { update.catch(() => {}); return hit; }
  return update;
}

async function networkThenCache(req, name) {
  try {
    const res = await fetch(req);
    if (res.ok) putTrimmed(name, req.url, res.clone()).catch(() => {});
    return res;
  } catch (e) {
    const hit = await (await caches.open(name)).match(req.url);
    if (hit) return hit;
    throw e;
  }
}

self.addEventListener('fetch', (event) => {
  const req = event.request;
  if (req.method !== 'GET') return;
  const url = new URL(req.url);

  if (url.hostname === 'tiles.openfreemap.org') {
    const m = OFM_TILE.exec(url.origin + url.pathname);
    if (m) { event.respondWith(mapTile(req, m, url.searchParams.has('ps-save'))); return; }
    event.respondWith(staleWhileRevalidate(req, MAP_ASSETS));
    return;
  }
  if (url.hostname === 'basemap.nationalmap.gov') {
    event.respondWith(networkThenCache(req, SAT));
    return;
  }
  if (url.origin !== self.location.origin) return;

  event.respondWith((async () => {
    const cache = await caches.open(CACHE);
    // Cache first: the app never needs the network once installed.
    const hit = await cache.match(req, { ignoreSearch: true });
    if (hit) return hit;
    try {
      return await fetch(req);
    } catch (err) {
      if (req.mode === 'navigate') {
        const shell = await cache.match('./index.html');
        if (shell) return shell;
      }
      throw err;
    }
  })());
});
