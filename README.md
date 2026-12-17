# The License Plate Game

A license plate spotting game (50 US states + DC, Ontario, Québec and Mexico) built as an
offline-first Progressive Web App for iPhone. Plain HTML/CSS/JavaScript, no
dependencies, no build step.

| File | Purpose |
| --- | --- |
| `index.html` | App shell and iOS meta tags |
| `styles.css` | The look from the app icon: flat colors, navy ink outlines, cream plates and crisp sticker shadows; light (cream) and dark (night navy) modes; safe areas |
| `app.js` | All logic: plate data, name matching, storage, sharing, QR codes, location, maps, recap, UI |
| `mapdata.js` | Built-in outline map: state/province outlines, lakes and ~1,000 cities, from Natural Earth (public domain). Used when the street map can't load. |
| `maplibre-gl.mjs`, `maplibre-gl-worker.mjs`, `maplibre-gl.css` | MapLibre GL JS 6.22.0, the open-source library that draws the street map (BSD-3-Clause, see `maplibre-LICENSE.txt`) |
| `maplibre-LICENSE.txt` | MapLibre's license |
| `sw.js` | Service worker: caches the app for offline use, plus map tiles (saved areas, recent tiles, aerial photos) |
| `manifest.webmanifest` | Install metadata (standalone display, icons) |
| `icon*.png`, `apple-touch-icon.png`, `favicon-32.png` | App icons (SVG source plus PNG renders) |
| `tests.html` | Open in a browser to run the test suite |

## Layout

- **Tab bar:** Plates, Map, Trips, More. The quick-add field sits just above it, within thumb reach.
- **Plates:** teal progress card with the license-plate mascot (whose face changes as you find more plates) and milestone stars, To Find / Found / All switch, and a grid of plate tiles colored by region (West, Midwest, South, Northeast, Canada). Tap a tile to find or un-find it; touch and hold a found tile for its details.
- **Map:** full-screen trip map with a summary card and Play Trip.
- **Trips:** the current trip (recap, timeline, stats, share) and past trips.
- **Trip Wrapped:** finishing a trip plays a full-screen story on every phone in the trip: the finish line, the count, the route drawing itself on the map, first and last plates, highlights, an awards ceremony for the spotters, and a postcard picture to share. Tap the sides to step through, hold to pause, swipe down or tap X to close. Replay it from the trip banner, the recap or the trip's page.
- **More:** sharing, While Driving options, settings, backups, and Reset Game.

## Shipping an update

1. Edit the files.
2. Bump `VERSION` in `sw.js` (and `APP_VERSION` in `app.js`).
3. Push. Open the app; an "A new version is ready · Update" toast appears.

Saved data carries a `schema` number. If you change the data shape, increase
`SCHEMA_VERSION` in `app.js` and add a step to `MIGRATIONS` so existing progress
is upgraded instead of wiped.

**Never reorder `PLATE_DATA`**: share links refer to plates by position.

## Map sources

- **Street map:** [OpenFreeMap](https://openfreemap.org) vector tiles (free, no key), map data © OpenStreetMap contributors, © OpenMapTiles. Styles: Liberty (light) and Dark (recoloured in app.js).
- **Satellite:** USGS The National Map, USGSImageryOnly (US government work, public domain). Online only; US coverage.
- **Offline Maps** follows OpenFreeMap's terms: each download is at most 3,000 tiles and 50 MB, at most 4 requests at a time, and each part is started by a tap. Browsers don't let a web page set its own User-Agent, so requests identify the app by its address (Origin/Referer) instead.
- **Road gap fill:** while the app is closed nothing is recorded, so gaps are filled with the driving route between the two ends, from the [OSRM server run by FOSSGIS e.V.](https://routing.openstreetmap.de/about.html) (free for light, non-commercial use; at most 1 request per second, which the app enforces). Data © OpenStreetMap contributors (ODbL). Their terms ask for a contact email on the site: johnsitzman@gmail.com. The server address is the `ROUTE_SERVER` constant in app.js.
- **Keep Screen On** uses the Screen Wake Lock API. iPhone web apps can't use location in the background, so this keeps the route recording in a mounted, plugged-in phone.

## What's saved with each find

Every find keeps a record (`game.info[plate]`) so new details can be shown later without old plates being blank:

- **At the moment of the find:** how it was entered (tile tap, typed, suggestion, or from another phone in a live trip), the text typed, who tapped it, which phone, app version, time zone, whether the phone was online, and the GPS fix (accuracy, altitude, speed, heading, how fresh it was, or whether it arrived a little later).
- **Worked out from the trip, then kept as it was:** the plate's number in the trip, trip day, the plate before it and the time between them, distance driven so far, the state or province you were in, the nearest town, and how far the plate was from home.

Plates found before 1.7.9 get the second group filled in once, marked `later: 1`. Removing a plate keeps the sighting in `game.past[plate]` (the last 5). Records are stored on the phone and in backups; they aren't sent in share links or live-trip messages.

## Moving pins, trip start and destination

- **Move Pin** (on a plate's page) opens a street map with the pin fixed in the middle. Saving puts the pin there and sets the plate's time to when the recorded route passed that spot (within 2 km of the route; otherwise the time stays). Every plate's number, previous plate and distance so far are worked out again. The phone's GPS spot and the original time stay in the plate's record, and **GPS Spot** puts both back.
- **Trip Start** and **Destination** (Trips tab) join the route: the drive from the start to the first recorded point, and from the last point to the destination once the trip is finished, are filled in along roads and count toward distance. Both sync in live trips.

## Address search

The pin mover's search box looks up addresses with [OpenStreetMap Nominatim](https://nominatim.openstreetmap.org/), following its [usage policy](https://operations.osmfoundation.org/policies/nominatim/): a lookup only happens when you tap Search (never while typing), at most one per second, results are remembered on the phone for 30 days, and the source is credited. `search-config.json` names the service, so it can be switched (or turned off with `"addressSearch": ""`) by editing that file on the website, with no app update. Town names also match instantly from the built-in map data, with no signal.

## Live trips

- Sharing a trip (Share Game, or Trips › Make This Trip Live) gives it a private channel. The link and QR code carry `&live=<topic>.<key>`; anyone who imports or merges it joins, and every find, un-find, rename or finish reaches the other phones within about a second.
- **Sync server:** the game's own free Cloudflare Worker (repository `plate-game-sync`: `worker.js` + `wrangler.jsonc`), one Durable Object per trip. `sync-config.json` on the website holds its address (`{"server": "https://plate-game-sync.<name>.workers.dev"}`); the app reads it on start and remembers it. Phones listen over a WebSocket (`/t/<topic>/ws`, then `{"since": <id>}` to catch up) and send with a plain POST to `/t/<topic>`. The server only accepts requests from the game's website (`ALLOWED_ORIGINS`). (Until December 2026 the app used ntfy.sh, which now blocks publishing from other websites.) Tests can pin a server with `localStorage['plateSpotter.relay']`.
- **Encryption:** each message is AES-GCM sealed with a 128-bit key that only exists in the share link. The server sees the channel name, IP addresses and message times, never plates, names or places. It keeps messages for two weeks (at most 3,000 per trip).
- **Merging:** each plate keeps the time of its last change; the newest change wins, and if two phones both found a plate the earliest sighting is kept. Phones that missed something reply with their full trip, so everyone converges.
- **Trip-end alerts:** when anyone finishes a live trip, the other phones get one notification even with the app closed (Home Screen app, notifications allowed). Each phone signs up with the sync server (`POST /push`, using the server's own notification key from `/vapid`) for a private `<channel>-end` topic; the finishing phone posts one encrypted message there and the server sends it as a Web Push notification (VAPID-signed, aes128gcm-encrypted). The service worker unlocks it with the trip key (kept in the `plate-push-v1` cache), shows the notification, and keeps the news so the app finishes the trip and plays Trip Wrapped on its next open. Phones sign off once the trip is finished. A sign-up made for the old relay's key is replaced automatically.
- **Limits:** iPhone web apps only sync while open. A phone that was closed catches up when reopened. Cloudflare's free plan allows about 100,000 requests a day, far more than a family trip uses, and never charges: if a limit were hit, sends fail until the next day. Changes are batched for a few seconds; a refused send is retried with growing waits, and Live Trip › Last sent says why (for example "Not sent yet: refused by the server"). Sync Now starts over.
- **Shared route:** the GPS route travels in encrypted chunks (up to 380 points, as differences from the point before). Every message also carries a digest of the route (count and checksum per hour, last 7 days); a phone that has points the other lacks sends those hours. Both phones end up with the same route, every point either recorded. At most 40 route messages per half hour.
- Reset or Stop Live Sync affects only that phone.
