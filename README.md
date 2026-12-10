# The License Plate Game

A license plate spotting game (50 US states + DC, Ontario, Québec) built as an
offline-first Progressive Web App for iPhone. Plain HTML/CSS/JavaScript, no
dependencies, no build step.

| File | Purpose |
| --- | --- |
| `index.html` | App shell and iOS meta tags |
| `styles.css` | iOS-style design, light/dark mode, safe areas |
| `app.js` | All logic: plate data, name matching, storage, sharing, QR codes, location, maps, recap, UI |
| `mapdata.js` | Offline map: state/province outlines, lakes and ~1,000 cities, from Natural Earth (public domain) |
| `sw.js` | Service worker: caches everything for offline use |
| `manifest.webmanifest` | Install metadata (standalone display, icons) |
| `icon*.png`, `apple-touch-icon.png`, `favicon-32.png` | App icons (SVG source plus PNG renders) |
| `tests.html` | Open in a browser to run the test suite |

## Shipping an update

1. Edit the files.
2. Bump `VERSION` in `sw.js` (and `APP_VERSION` in `app.js`).
3. Push. Open the app; an "A new version is ready · Update" toast appears.

Saved data carries a `schema` number. If you change the data shape, increase
`SCHEMA_VERSION` in `app.js` and add a step to `MIGRATIONS` so existing progress
is upgraded instead of wiped.

**Never reorder `PLATE_DATA`**: share links refer to plates by position.
