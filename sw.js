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
const VERSION = '2.2.0';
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

/* ---------- Trip-end alerts ----------
 * When someone finishes a live trip, the game's sync server pushes its encrypted "trip finished"
 * message here, even while the app is closed. The trip key the app left in the plate-push
 * cache unlocks it. Every push shows a notification (iPhone requires that), and the news is
 * kept so the app can finish the trip and play Trip Wrapped when it opens. */
const BOX = 'plate-push-v1';
const KEYS_URL = './__push/keys';
const INBOX_URL = './__push/inbox';

function b64urlBytes(s) {
  const b = atob(s.replace(/-/g, '+').replace(/_/g, '/') + '==='.slice((s.length + 3) % 4));
  const out = new Uint8Array(b.length);
  for (let i = 0; i < b.length; i++) out[i] = b.charCodeAt(i);
  return out;
}
async function unseal(k, text) {
  if (typeof text !== 'string' || !text.startsWith('L1.')) return null;
  try {
    const key = await crypto.subtle.importKey('raw', b64urlBytes(k), 'AES-GCM', false, ['decrypt']);
    const buf = b64urlBytes(text.slice(3));
    const plain = new Uint8Array(await crypto.subtle.decrypt({ name: 'AES-GCM', iv: buf.slice(0, 12) }, key, buf.slice(12)));
    let data = plain.slice(1);
    if (plain[0] === 1) data = new Uint8Array(await new Response(new Blob([data]).stream().pipeThrough(new DecompressionStream('deflate-raw'))).arrayBuffer());
    return JSON.parse(new TextDecoder().decode(data));
  } catch (e) { return null; }
}
async function readBox(url) {
  try { const r = await (await caches.open(BOX)).match(url); return r ? await r.json() : null; } catch (e) { return null; }
}
async function keepNews(item) {
  const box = (await readBox(INBOX_URL)) || { items: [] };
  box.items = (Array.isArray(box.items) ? box.items : []).filter((x) => x && x.topic !== item.topic).concat(item).slice(-10);
  await (await caches.open(BOX)).put(INBOX_URL, new Response(JSON.stringify(box), { headers: { 'Content-Type': 'application/json' } }));
}
const notify = (title, body, extra) => self.registration.showNotification(title, Object.assign({
  body, icon: './icon-192.png', badge: './icon-192.png', data: { wrap: 1 },
}, extra || {}));

self.addEventListener('push', (event) => {
  event.waitUntil((async () => {
    let data = {};
    try { data = event.data ? event.data.json() : {}; } catch (e) { data = {}; }
    if (data.event === 'subscription_expiring') {
      return notify('Trip alerts need a quick refresh', 'Open Plate Game to keep getting a heads-up when your trip ends.', { tag: 'expiring' });
    }
    const m = data.message || {};
    const keys = (await readBox(KEYS_URL)) || {};
    const trip = keys.trips && typeof m.topic === 'string' ? keys.trips[m.topic] : null;
    const msg = trip ? await unseal(trip.k, m.message) : null;
    if (msg && msg.k === 'end') {
      const total = msg.t || keys.total || 54;
      await keepNews({ topic: m.topic.replace(/-end$/, ''), e: msg.e, em: msg.em, c: msg.c, at: Date.now() });
      try { if (self.navigator.setAppBadge) await self.navigator.setAppBadge(1); } catch (e) { /* ignore */ }
      const name = (msg.n || trip.n || '').trim();
      const who = (msg.w || '').trim();
      return notify('🏁 ' + (name || 'Your trip') + ' is a wrap!',
        (who ? who + ' finished the trip' : 'The trip is finished') + ' with ' + msg.c + ' of ' + total + ' plates. Tap to watch your Trip Wrapped.',
        { tag: 'end-' + m.topic });
    }
    return notify('Plate Game', 'Your trip has news. Open the app to see it.', { tag: 'news' });
  })());
});

self.addEventListener('notificationclick', (event) => {
  event.notification.close();
  event.waitUntil((async () => {
    const wins = await self.clients.matchAll({ type: 'window', includeUncontrolled: true });
    for (const c of wins) {
      try { await c.focus(); c.postMessage({ type: 'TRIP_INBOX' }); return; } catch (e) { /* try the next */ }
    }
    await self.clients.openWindow('./');
  })());
});
