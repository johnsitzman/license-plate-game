# The License Plate Game

A license plate spotting game (50 US states + DC, Ontario, Québec) built as an
offline-first Progressive Web App for iPhone. Plain HTML/CSS/JavaScript, no
dependencies, no build step.

| File | Purpose |
| --- | --- |
| `index.html` | App shell and iOS meta tags |
| `styles.css` | The Plate Pal look from the app icon: flat colors, navy ink outlines, cream plates and crisp sticker shadows; light (cream) and dark (night navy) modes; safe areas |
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
- **Plates:** teal progress card with Plate Pal (the mascot, whose face changes as you find more plates) and milestone stars, To Find / Found / All switch, and a grid of plate tiles colored by region (West, Midwest, South, Northeast, Canada). Tap a tile to find or un-find it; touch and hold a found tile for its details.
- **Map:** full-screen trip map with a summary card and Play Trip.
- **Trips:** the current trip (recap, timeline, stats, share) and past trips.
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
